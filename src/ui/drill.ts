import type { CommandQueue } from '../engine/commands';
import type { EntityId, GameState } from '../engine/state';
import type { Drill } from '../entities/formations';
import { KINDS } from '../entities/types';
import { settings } from './settings';

/**
 * The player's side of formations: what goes with each move order, and re-forming a group when another shape or
 * marching order is picked. UI memory only.
 */

/** An order a group was given, and which way it faces at the end. */
interface March {
  type: 'move' | 'attackMove';
  ids: EntityId[];
  x: number;
  y: number;
  faceX: number;
  faceY: number;
  /** Told to form up where it stood. */
  spot: boolean;
}
/** The latest group orders, newest last, so that a group on the road can change shape without a new click. */
const recent: March[] = [];
const REMEMBER = 12;

function remember(m: March): void {
  recent.push(m);
  if (recent.length > REMEMBER) recent.shift();
}

/** The formation the player has chosen, or false for everyone at their own pace. */
export function drill(): Drill | false {
  const st = settings();
  return st.formation && { shape: st.shape, order: [...st.order] };
}

/** Forget orders (a loaded game has other units under the same numbers). */
export function forgetMarches(): void {
  recent.length = 0;
}

/** Order a group to (x, y) in the chosen formation. */
export function sendMarch(s: GameState, cmds: CommandQueue, type: March['type'], player: number, ids: EntityId[], x: number, y: number): void {
  cmds.push({ type, player, ids, x, y, formation: drill() });
  const [cx, cy] = middle(s, ids);
  remember({ type, ids, x, y, faceX: x - cx, faceY: y - cy, spot: false });
}

function middle(s: GameState, ids: EntityId[]): [number, number] {
  let x = 0;
  let y = 0;
  for (const id of ids) {
    x += s.c.position[id].x / ids.length;
    y += s.c.position[id].y / ids.length;
  }
  return [x, y];
}

/** Units that take a place in a formation. */
export function formable(s: GameState, ids: EntityId[]): EntityId[] {
  return ids.filter((id) => KINDS[s.c.kind[id]].speed > 0 && !s.c.worker[id]);
}

/**
 * Take up the formation just chosen: a group on the road goes on in it, one that stands idle forms up on the
 * spot. Those fighting, dug in, on guard or otherwise busy are left alone until their next order.
 */
export function reform(s: GameState, cmds: CommandQueue, player: number, sel: EntityId[]): void {
  const f = drill();
  const ids = formable(s, sel);
  if (!f || ids.length < 2) return;
  const last = [...recent].reverse().find((r) => ids.every((id) => r.ids.includes(id)));
  if (ids.some((id) => s.c.combat[id]?.target || s.c.guard[id] || s.c.dug[id] !== undefined || s.c.mend[id] || s.c.enter[id] !== undefined || s.c.inside[id] !== undefined || s.c.survey[id] || s.c.fell[id] || s.c.berth[id])) return;
  let to: March;
  if (ids.some((id) => s.c.mover[id])) {
    // Only if they are still on the way they were last sent, not on some other errand.
    if (!last || ids.some((id) => s.c.mover[id] && Math.hypot(s.c.mover[id].goalX - last.x, s.c.mover[id].goalY - last.y) > 25)) return;
    to = { ...last, ids };
  } else {
    const [x, y] = middle(s, ids);
    // Without an earlier order to go by, they face the player.
    to = { type: 'move', ids, x, y, faceX: last?.faceX ?? 1, faceY: last?.faceY ?? 1, spot: true };
  }
  remember(to);
  cmds.push({ type: to.type, player, ids, x: to.x, y: to.y, formation: to.spot ? { ...f, faceX: to.faceX, faceY: to.faceY } : f });
}

/** How long the places of a group stay marked on the ground after an order (ms). */
const PLACES_MS = 2200;
let shown = { march: -1, since: 0 };

/** The places on the ground that the selected units were just sent to, for the renderer to mark. */
export function marchPlaces(s: GameState, selected: Iterable<EntityId>, now: number): { spots: Array<[number, number]>; fade: number } | null {
  let march = -1;
  const spots: Array<[number, number]> = [];
  for (const id of selected) {
    const mv = s.c.mover[id];
    if (mv?.march === undefined) continue;
    march = Math.max(march, mv.march);
    spots.push([mv.goalX, mv.goalY]);
  }
  if (march < 0) return null;
  if (march !== shown.march) shown = { march, since: now };
  const fade = 1 - (now - shown.since) / PLACES_MS;
  return fade > 0 ? { spots, fade } : null;
}
