import { garrisonOf, type EntityId, type GameState } from '../engine/state';
import { distToEntity } from '../engine/world';
import { isStronghold } from '../entities/defences';
import { displayName } from '../entities/factions';
import { KINDS } from '../entities/types';
import { garrisonBoost } from '../systems/combat';
import { canBoard, canShelter } from '../systems/commands';
import type { CursorTool } from './cursors';
import { settings } from './settings';

/** What a garrison (or boarding) order on a building would do. */
export interface GarrisonPlan {
  /** Boarding a transport instead of entering a building. */
  ship: boolean;
  /** Who goes in: the nearest units, as many as fit. */
  go: EntityId[];
  /** Units that could go in if there were room for everyone. */
  able: number;
  /** Units already inside, places in total, and places neither filled nor promised to others on their way. */
  inside: number;
  cap: number;
  free: number;
}

/** Places left in a building, counting units already walking there (except `units`). */
function freeRoom(s: GameState, b: EntityId, units: EntityId[]): number {
  let n = KINDS[s.c.kind[b]].garrison ?? 0;
  for (const id of s.entities) if (s.c.inside[id] === b || (s.c.enter[id] === b && !units.includes(id))) n--;
  return Math.max(0, n);
}

function nearestFirst(s: GameState, units: EntityId[], b: EntityId): EntityId[] {
  const d = (id: EntityId) => distToEntity(s, s.c.position[id].x, s.c.position[id].y, b);
  return [...units].sort((x, y) => d(x) - d(y) || x - y);
}

/**
 * The garrison order for `units` on `target`, or null when it takes nobody in (not the player's,
 * unfinished, no room for people at all). The right-click, the cursor and the pointer tag all use it.
 * Workers only take cover in towers and castles; at the capital they drop off.
 */
export function planGarrison(s: GameState, player: number, units: EntityId[], target: EntityId): GarrisonPlan | null {
  const def = KINDS[s.c.kind[target]];
  const cap = def?.garrison ?? 0;
  if (!cap || s.c.owner[target] !== player || s.c.construction[target] !== undefined) return null;
  const ship = !def.isBuilding;
  const able = units.filter((id) => id !== target && s.c.inside[id] === undefined && (ship ? canBoard(s, id) : canShelter(s, id) && (!s.c.worker[id] || isStronghold(s.c.kind[target]))));
  const free = freeRoom(s, target, units);
  return { ship, go: nearestFirst(s, able, target).slice(0, free), able: able.length, inside: garrisonOf(s, target).length, cap, free };
}

/** Share units out over several buildings: the nearest one fills first, then the next. */
export function spreadGarrison(s: GameState, player: number, units: EntityId[], spots: EntityId[]): Array<[EntityId, EntityId[]]> {
  const out: Array<[EntityId, EntityId[]]> = [];
  let left = units;
  if (!left.length) return out;
  const p = s.c.position[left[0]];
  for (const b of [...spots].sort((x, y) => distToEntity(s, p.x, p.y, x) - distToEntity(s, p.x, p.y, y) || x - y)) {
    if (!left.length) break;
    if (s.c.owner[b] !== player) continue;
    const go = nearestFirst(s, left, b).slice(0, freeRoom(s, b, units));
    if (!go.length) continue;
    out.push([b, go]);
    left = left.filter((id) => !go.includes(id));
  }
  return out;
}

export interface TipText {
  title: string;
  detail: string;
  /** The order can be given (otherwise the tag says why not). */
  ok: boolean;
}

/** The pointer tag's words, or null when a garrison order makes no sense here. `tool` is the cursor shown. */
export function garrisonTipText(s: GameState, player: number, own: EntityId[], target: EntityId | null, tool: CursorTool | null): TipText | null {
  if (target === null) return null;
  const units = own.filter((id) => KINDS[s.c.kind[id]].speed > 0 && (!s.c.worker[id] || tool === 'garrison'));
  if (!units.length) return null;
  const plan = planGarrison(s, player, units, target);
  if (!plan) return null;
  const name = displayName(s.c.kind[target], s.players[player].era, s.players[player].faction);
  if (!plan.able) return plan.ship ? null : { title: 'Only units on foot can garrison', detail: `Riders and machines stay outside the ${name}`, ok: false };
  if (!plan.go.length) return { title: `${name} is full`, detail: `${plan.cap - plan.free} of ${plan.cap} places taken`, ok: false };
  const n = plan.go.length;
  const who = plan.go.every((id) => s.c.worker[id]) ? 'worker' : plan.go.some((id) => s.c.worker[id]) ? 'unit' : 'soldier';
  const count = n < plan.able ? `${n} of ${plan.able}` : String(n);
  const title = `${plan.ship ? 'Board' : 'Garrison'} ${count} ${who}${plan.able === 1 ? '' : 's'}`;
  const room = `Inside ${plan.inside} / ${plan.cap}`;
  const power = !plan.ship && KINDS[s.c.kind[target]].attack ? ` · Firepower ×${garrisonBoost(s, target).toFixed(1)} → ×${garrisonBoost(s, target, plan.go).toFixed(1)}` : '';
  return { title, detail: room + power, ok: true };
}

/** A small tag beside the pointer offering to garrison the building under it. */
export class GarrisonTip {
  private box = document.createElement('div');
  private title = document.createElement('b');
  private detail = document.createElement('span');
  private how = document.createElement('i');

  constructor(root: HTMLElement, private player: number) {
    this.box.className = 'garrison-tip';
    this.box.append(this.title, this.detail, this.how);
    root.append(this.box);
  }

  update(s: GameState, target: EntityId | null, own: EntityId[], tool: CursorTool | null, mouse: { x: number; y: number }): void {
    const text = garrisonTipText(s, this.player, own, target, tool);
    if (!text) return this.hide();
    const set = (e: HTMLElement, v: string) => {
      if (e.textContent !== v) e.textContent = v;
    };
    set(this.title, text.title);
    set(this.detail, text.detail);
    set(this.how, text.ok ? (settings().scheme === 'alternate' ? 'Click to send them in' : 'Right-click to send them in') : '');
    this.box.classList.toggle('no', !text.ok);
    this.box.classList.add('show');
    // Beside the pointer, on whichever side has room.
    const w = this.box.offsetWidth;
    const h = this.box.offsetHeight;
    const x = mouse.x + 22 + w > window.innerWidth ? mouse.x - 16 - w : mouse.x + 22;
    const y = Math.max(44, Math.min(window.innerHeight - h - 8, mouse.y - h / 2));
    this.box.style.transform = `translate(${Math.round(x)}px, ${Math.round(y)}px)`;
  }

  hide(): void {
    this.box.classList.remove('show');
  }
}
