import type { CommandQueue } from '../engine/commands';
import { TILE_H, worldToScreen } from '../engine/iso';
import { ResourceKind, idx, inBounds } from '../engine/map';
import type { EntityId, GameState } from '../engine/state';
import { flightAlt, hasRally, KINDS } from '../entities/types';
import { grounded } from '../systems/airport';
import { canFell, treeUnder } from '../systems/fell';
import type { Camera } from '../render/camera';
import { HEIGHT_PX } from '../render3d/camera3d';
import { settings } from './settings';
import { idleWorkers } from './workers';

const DRAG_THRESHOLD = 5;
/** On a Mac, Control-click is a right-click (one-button mice, trackpads). */
export const IS_MAC = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent);
/** Is this mouse event a secondary (right) click: right button, two-finger tap, or Control-click on a Mac? */
export function isSecondary(e: { button: number; ctrlKey: boolean }): boolean {
  return e.button === 2 || (e.button === 0 && e.ctrlKey && IS_MAC);
}

export interface MoveMarker {
  x: number;
  y: number;
  age: number;
}

/** Cmd on a Mac, Ctrl elsewhere (Ctrl-click is a right-click on a Mac). */
export function isCmd(e: { metaKey: boolean; ctrlKey: boolean }): boolean {
  return IS_MAC ? e.metaKey : e.ctrlKey;
}

/**
 * Mouse orders, classic RTS style. Left: click selects (Shift adds/removes),
 * drag draws a selection box (Shift adds), double-click selects every own unit
 * of that type on screen; left-click also places buildings. Right (or
 * two-finger click / Control-click on a Mac): context order, see orders.ts;
 * with only buildings selected it sets their rally point; during placement or
 * targeting it cancels. Selection is UI state; orders become Commands.
 * Control + click on trees with siege engines selected brings the trees down.
 * Cmd/Ctrl + double-click selects that kind across the whole map. With the
 * Alternate scheme, left-click also gives the context order (clicking your
 * own unit or building still selects it) and right-click clears the selection.
 */
export class SelectionController {
  readonly selected = new Set<EntityId>();
  box: { x0: number; y0: number; x1: number; y1: number } | null = null;
  marker: MoveMarker | null = null;
  /** Is the Control key held? With siege engines selected it aims them at trees. */
  ctrl = false;
  private down: { x: number; y: number; shift: boolean; cmd: boolean } | null = null;
  private lastClick = { t: -1e9, x: 0, y: 0 };
  /** When set, left/right clicks are routed here instead (e.g. building placement). */
  override: { click(wx: number, wy: number, shift: boolean): void; cancel(): void } | null = null;
  /** Called on right-click when the default move order doesn't apply. */
  rightClickHandler: ((wx: number, wy: number, target: EntityId | null) => boolean) | null = null;

  constructor(
    private s: GameState,
    private cam: Camera,
    private cmds: CommandQueue,
    private player: number,
    canvas: HTMLCanvasElement,
  ) {
    const held = (e: KeyboardEvent | MouseEvent) => (this.ctrl = e.ctrlKey);
    window.addEventListener('keydown', held);
    window.addEventListener('keyup', held);
    window.addEventListener('mousemove', held);
    window.addEventListener('blur', () => (this.ctrl = false));
    canvas.addEventListener('mousedown', (e) => {
      // Before anything else: on a Mac Control-click counts as a right-click.
      if (e.ctrlKey && e.button !== 1 && !this.override && this.fellOrder(e.clientX, e.clientY)) return;
      if (isSecondary(e)) {
        if (this.override) {
          this.override.cancel();
          return;
        }
        if (settings().scheme === 'alternate') this.selected.clear();
        else this.rightClick(e.clientX, e.clientY);
        return;
      }
      if (e.button === 0) {
        if (this.override) {
          const w = cam.viewToWorld(e.clientX, e.clientY);
          this.override.click(w.x, w.y, e.shiftKey);
          return;
        }
        this.down = { x: e.clientX, y: e.clientY, shift: e.shiftKey, cmd: isCmd(e) };
      }
    });
    window.addEventListener('mousemove', (e) => {
      if (!this.down) return;
      if (Math.hypot(e.clientX - this.down.x, e.clientY - this.down.y) > DRAG_THRESHOLD || this.box) {
        this.box = { x0: this.down.x, y0: this.down.y, x1: e.clientX, y1: e.clientY };
      }
    });
    window.addEventListener('mouseup', (e) => {
      if (e.button !== 0 || !this.down) return;
      const now = performance.now();
      const dbl = now - this.lastClick.t <= settings().dblClickMs && Math.hypot(e.clientX - this.lastClick.x, e.clientY - this.lastClick.y) < 8;
      this.lastClick = dbl ? { t: -1e9, x: 0, y: 0 } : { t: now, x: e.clientX, y: e.clientY };
      if (this.box) this.boxSelect(this.box, this.down.shift);
      else if (dbl) this.selectSameType(e.clientX, e.clientY, this.down.shift, this.down.cmd);
      else if (!this.down.shift && settings().scheme === 'alternate' && this.altOrder(e.clientX, e.clientY)) {
        /* order given */
      } else this.clickSelect(e.clientX, e.clientY, this.down.shift);
      this.box = null;
      this.down = null;
    });
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  }

  /** Drop dead entities from the selection. */
  prune(): void {
    for (const id of this.selected) if (this.s.c.kind[id] === undefined || this.s.c.inside[id] !== undefined) this.selected.delete(id);
  }

  ownSelected(): EntityId[] {
    return [...this.selected].filter((id) => this.s.c.owner[id] === this.player);
  }

  /** Entity under a world point: the unit whose body is nearest, else the front-most building. */
  pick(wx: number, wy: number): EntityId | null {
    const s = this.s;
    let unit: EntityId | null = null;
    let bestD = 0.7;
    let building: EntityId | null = null;
    let bestDepth = -Infinity;
    for (const id of s.entities) {
      if (!this.isVisible(id) || s.c.inside[id] !== undefined) continue;
      const p = s.c.position[id];
      const def = KINDS[s.c.kind[id]];
      if (def.isBuilding) {
        const depth = p.x + p.y + def.size;
        if (wx >= p.x && wy >= p.y && wx < p.x + def.size && wy < p.y + def.size && depth > bestDepth) {
          building = id;
          bestDepth = depth;
        }
        continue;
      }
      const height = flightAlt(s.c.kind[id]) * (s.c.berth[id]?.alt ?? 1);
      // An enemy's parked aircraft can't be hit: the airport under it can.
      if (s.c.owner[id] !== this.player && grounded(s, id)) continue;
      // The body stands above its foot point; an aircraft well above it, and it is a bigger mark. Ships lie low and long.
      const up = (def.naval ? 0.18 : 0.35) + (height * HEIGHT_PX) / TILE_H / 2;
      const d = Math.hypot(wx - p.x + up, wy - p.y + up) * (def.flying ? 0.75 : def.naval ? 0.72 : 1);
      if (d < bestD) {
        unit = id;
        bestD = d;
      }
    }
    return unit ?? building ?? this.pickWalls(wx, wy);
  }

  /** A castle, tower or capital whose walls (not its footprint) are under the point: they stand well above the ground they are on. */
  private pickWalls(wx: number, wy: number): EntityId | null {
    const s = this.s;
    const tx = Math.floor(wx);
    const ty = Math.floor(wy);
    if (inBounds(s.map, tx, ty) && s.map.resource[idx(s.map, tx, ty)] !== ResourceKind.None) return null;
    let best: EntityId | null = null;
    let bestDepth = -Infinity;
    for (const id of s.entities) {
      const def = KINDS[s.c.kind[id]];
      if (!def.isBuilding || !def.garrison || s.c.construction[id] !== undefined || !this.isVisible(id)) continue;
      const p = s.c.position[id];
      // A point h above the ground is drawn over the ground h * HEIGHT_PX further up the screen.
      const up = (this.heightOf(id) * HEIGHT_PX) / TILE_H;
      const inset = def.size * 0.12;
      const from = Math.max(p.x + inset - wx, p.y + inset - wy, 0);
      const to = Math.min(p.x + def.size - inset - wx, p.y + def.size - inset - wy, up);
      const depth = p.x + p.y + def.size;
      if (from <= to && depth > bestDepth) {
        best = id;
        bestDepth = depth;
      }
    }
    return best;
  }

  /** How tall an entity's model stands, in world units (0 until the 3D renderer says). */
  heightOf: (id: EntityId) => number = () => 0;

  /** Hook for fog of war; everything is visible until it exists. */
  isVisible: (id: EntityId) => boolean = () => true;

  private clickSelect(vx: number, vy: number, shift: boolean): void {
    const w = this.cam.viewToWorld(vx, vy);
    const id = this.pick(w.x, w.y);
    if (!shift) this.selected.clear();
    if (id === null) return;
    if (shift && this.selected.has(id)) this.selected.delete(id);
    else this.selected.add(id);
  }

  /** Alternate scheme: a left-click with own units selected gives the context order, unless it lands on something of ours. */
  private altOrder(vx: number, vy: number): boolean {
    const own = this.ownSelected().filter((id) => KINDS[this.s.c.kind[id]].speed > 0);
    if (!own.length) return false;
    const w = this.cam.viewToWorld(vx, vy);
    const target = this.pick(w.x, w.y);
    // Clicking our own unit or building selects it, unless the selection can act on it (build, repair, drop off).
    if (target !== null && this.s.c.owner[target] === this.player) {
      if (!this.rightClickHandler?.(w.x, w.y, target)) return false;
      this.marker = { x: w.x, y: w.y, age: 0 };
      return true;
    }
    this.orderAt(w.x, w.y, target);
    return true;
  }

  /** Is an entity on screen? */
  onScreen(id: EntityId): boolean {
    const p = this.s.c.position[id];
    const sp = worldToScreen(p.x, p.y);
    const ox = (sp.x - this.cam.x) * this.cam.zoom + this.cam.viewW / 2;
    const oy = (sp.y - this.cam.y) * this.cam.zoom + this.cam.viewH / 2;
    return ox >= 0 && ox <= this.cam.viewW && oy >= 0 && oy <= this.cam.viewH;
  }

  /** Double-click: every own unit (or building) of the clicked kind on screen, or on the whole map with Cmd/Ctrl. */
  private selectSameType(vx: number, vy: number, shift: boolean, wholeMap: boolean): void {
    const w = this.cam.viewToWorld(vx, vy);
    const id = this.pick(w.x, w.y);
    if (id === null || this.s.c.owner[id] !== this.player) return this.clickSelect(vx, vy, shift);
    this.selectKind(this.s.c.kind[id], wholeMap ? 'map' : 'screen', shift);
  }

  /** Select own entities of one kind, on screen or across the map. */
  selectKind(kind: string, scope: 'screen' | 'map', add = false): void {
    if (!add) this.selected.clear();
    for (const o of this.s.entities) {
      if (this.s.c.owner[o] !== this.player || this.s.c.kind[o] !== kind) continue;
      if (this.s.c.construction[o] !== undefined) continue;
      if (scope === 'map' || this.onScreen(o)) this.selected.add(o);
    }
  }

  /** Keep only (or, with remove, drop) one kind from the selection: the unit panel's filter. */
  filterKind(kind: string, remove = false): void {
    for (const id of [...this.selected]) if ((this.s.c.kind[id] === kind) === remove) this.selected.delete(id);
  }

  /** Every own fighting unit (not workers), across the map. */
  selectArmy(): void {
    this.selected.clear();
    for (const id of this.s.entities) {
      if (this.s.c.owner[id] !== this.player || KINDS[this.s.c.kind[id]].isBuilding || this.s.c.worker[id]) continue;
      if (this.s.c.combat[id] || this.s.c.kind[id] === 'healer') this.selected.add(id);
    }
  }

  private idleCursor = -1;
  /** Next idle worker (cycles on repeat). Returns it so the camera can jump there. */
  nextIdleWorker(): EntityId | null {
    const idle = idleWorkers(this.s, this.player);
    if (!idle.length) return null;
    const next = idle.find((id) => id > this.idleCursor) ?? idle[0];
    this.idleCursor = next;
    this.selected.clear();
    this.selected.add(next);
    return next;
  }

  private boxSelect(b: { x0: number; y0: number; x1: number; y1: number }, shift: boolean): void {
    const minX = Math.min(b.x0, b.x1);
    const maxX = Math.max(b.x0, b.x1);
    const minY = Math.min(b.y0, b.y1);
    const maxY = Math.max(b.y0, b.y1);
    const s = this.s;
    const hits: EntityId[] = [];
    for (const id of s.entities) {
      if (s.c.owner[id] !== this.player || KINDS[s.c.kind[id]].isBuilding || s.c.inside[id] !== undefined) continue;
      const p = s.c.position[id];
      // Test the unit's on-screen body centre (a little above its feet, lifted with the ground).
      const sp = worldToScreen(p.x, p.y);
      const vx = (sp.x - this.cam.x) * this.cam.zoom + this.cam.viewW / 2;
      const vy = (sp.y - 10 - flightAlt(s.c.kind[id]) * (s.c.berth[id]?.alt ?? 1) * HEIGHT_PX - (this.cam.liftAt?.(p.x, p.y) ?? 0) - this.cam.y) * this.cam.zoom + this.cam.viewH / 2;
      if (vx >= minX && vx <= maxX && vy >= minY && vy <= maxY) hits.push(id);
    }
    if (!shift) this.selected.clear();
    for (const id of hits) this.selected.add(id);
  }

  /** Control + click on trees: the selected siege engines bring them down, workers chop there, everyone else stays put. */
  private fellOrder(vx: number, vy: number): boolean {
    const own = this.ownSelected();
    const engines = own.filter((id) => canFell(this.s, id));
    if (!engines.length) return false;
    const w = this.cam.viewToWorld(vx, vy);
    const tree = treeUnder(this.s, w.x, w.y);
    if (!tree || !this.s.fog[this.player][idx(this.s.map, tree[0], tree[1])] || this.pick(w.x, w.y) !== null) return false;
    const [x, y] = [tree[0] + 0.5, tree[1] + 0.5];
    this.cmds.push({ type: 'fell', player: this.player, ids: engines, x, y });
    const workers = own.filter((id) => this.s.c.kind[id] === 'worker');
    if (workers.length) this.cmds.push({ type: 'gather', player: this.player, ids: workers, x, y });
    this.marker = { x, y, age: 0 };
    return true;
  }

  private rightClick(vx: number, vy: number): void {
    const w = this.cam.viewToWorld(vx, vy);
    this.orderAt(w.x, w.y, this.pick(w.x, w.y));
  }

  /** Issue the context order for the selection at a world point (also used by the minimap). */
  orderAt(wx: number, wy: number, target: EntityId | null): void {
    const own = this.ownSelected();
    const units = own.filter((id) => KINDS[this.s.c.kind[id]].speed > 0);
    const w = { x: wx, y: wy };
    if (!units.length) {
      // Buildings: set the rally point for new units.
      const producers = own.filter((id) => this.s.c.production[id] && hasRally(this.s.c.kind[id]));
      if (producers.length) {
        this.cmds.push({ type: 'rally', player: this.player, ids: producers, x: w.x, y: w.y });
        this.marker = { x: w.x, y: w.y, age: 0 };
      }
      return;
    }
    if (this.rightClickHandler && this.rightClickHandler(w.x, w.y, target)) {
      this.marker = { x: w.x, y: w.y, age: 0 };
      return;
    }
    this.cmds.push({ type: 'move', player: this.player, ids: units, x: w.x, y: w.y, formation: settings().formation });
    this.marker = { x: w.x, y: w.y, age: 0 };
  }
}
