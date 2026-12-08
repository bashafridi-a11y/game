import type { CommandQueue } from '../engine/commands';
import { worldToScreen } from '../engine/iso';
import type { EntityId, GameState } from '../engine/state';
import { KINDS } from '../entities/types';
import type { Camera } from '../render/camera';

const DRAG_THRESHOLD = 5;

export interface MoveMarker {
  x: number;
  y: number;
  age: number;
}

/**
 * Mouse orders: left-click / drag-box selection, right-click commands.
 * Selection is UI state; orders become Commands for the sim.
 */
export class SelectionController {
  readonly selected = new Set<EntityId>();
  box: { x0: number; y0: number; x1: number; y1: number } | null = null;
  marker: MoveMarker | null = null;
  private down: { x: number; y: number; shift: boolean } | null = null;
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
    canvas.addEventListener('mousedown', (e) => {
      if (e.button === 0) {
        if (this.override) {
          const w = cam.viewToWorld(e.clientX, e.clientY);
          this.override.click(w.x, w.y, e.shiftKey);
          return;
        }
        this.down = { x: e.clientX, y: e.clientY, shift: e.shiftKey };
      } else if (e.button === 2) {
        if (this.override) {
          this.override.cancel();
          return;
        }
        this.rightClick(e.clientX, e.clientY);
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
      if (this.box) this.boxSelect(this.box, this.down.shift);
      else this.clickSelect(e.clientX, e.clientY, this.down.shift);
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

  /** Front-most entity under a world point (units by distance, buildings by footprint). */
  pick(wx: number, wy: number): EntityId | null {
    const s = this.s;
    let best: EntityId | null = null;
    let bestDepth = -Infinity;
    for (const id of s.entities) {
      if (!this.isVisible(id) || s.c.inside[id] !== undefined) continue;
      const p = s.c.position[id];
      const def = KINDS[s.c.kind[id]];
      const hit = def.isBuilding
        ? wx >= p.x && wy >= p.y && wx < p.x + def.size && wy < p.y + def.size
        : Math.hypot(wx - p.x + 0.35, wy - p.y + 0.35) < 0.7; // sprite stands above its foot point
      const depth = p.x + p.y + (def.isBuilding ? def.size : 0);
      if (hit && depth > bestDepth) {
        best = id;
        bestDepth = depth;
      }
    }
    return best;
  }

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
      const vy = (sp.y - 10 - (this.cam.liftAt?.(p.x, p.y) ?? 0) - this.cam.y) * this.cam.zoom + this.cam.viewH / 2;
      if (vx >= minX && vx <= maxX && vy >= minY && vy <= maxY) hits.push(id);
    }
    if (!shift) this.selected.clear();
    for (const id of hits) this.selected.add(id);
  }

  private rightClick(vx: number, vy: number): void {
    const own = this.ownSelected();
    const units = own.filter((id) => KINDS[this.s.c.kind[id]].speed > 0);
    const w = this.cam.viewToWorld(vx, vy);
    if (!units.length) {
      // Buildings: set the rally point for new units.
      const producers = own.filter((id) => this.s.c.production[id]);
      if (producers.length) {
        this.cmds.push({ type: 'rally', player: this.player, ids: producers, x: w.x, y: w.y });
        this.marker = { x: w.x, y: w.y, age: 0 };
      }
      return;
    }
    const target = this.pick(w.x, w.y);
    if (this.rightClickHandler && this.rightClickHandler(w.x, w.y, target)) {
      this.marker = { x: w.x, y: w.y, age: 0 };
      return;
    }
    this.cmds.push({ type: 'move', player: this.player, ids: units, x: w.x, y: w.y });
    this.marker = { x: w.x, y: w.y, age: 0 };
  }
}
