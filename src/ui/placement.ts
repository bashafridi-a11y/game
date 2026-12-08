import type { CommandQueue } from '../engine/commands';
import type { GameState } from '../engine/state';
import { canPlace } from '../engine/world';
import { KINDS, type EntityKind } from '../entities/types';
import { lineTiles } from '../systems/commands';
import type { Camera } from '../render/camera';
import type { SelectionController } from './selection';

/** Building placement mode: a ghost follows the cursor, snapped to the grid. */
export class Placement {
  kind: EntityKind | null = null;
  /** Walls are laid in lines: the first click sets this start tile, the second lays the line. */
  private lineStart: [number, number] | null = null;

  constructor(
    private s: GameState,
    private cam: Camera,
    private sel: SelectionController,
    private cmds: CommandQueue,
    private player: number,
  ) {}

  start(kind: EntityKind): void {
    this.kind = kind;
    this.lineStart = null;
    this.sel.override = {
      click: (wx, wy, shift) => this.place(wx, wy, shift),
      cancel: () => this.stop(),
    };
  }

  stop(): void {
    this.kind = null;
    this.lineStart = null;
    this.sel.override = null;
  }

  /** Top-left tile for a footprint centred on the cursor. */
  private anchor(wx: number, wy: number): [number, number] {
    const size = KINDS[this.kind!].size;
    return [Math.floor(wx - size / 2 + 0.5), Math.floor(wy - size / 2 + 0.5)];
  }

  ghost(mouseX: number, mouseY: number) {
    if (!this.kind) return null;
    const w = this.cam.viewToWorld(mouseX, mouseY);
    const [x, y] = this.anchor(w.x, w.y);
    const valid = canPlace(this.s, this.kind, x, y);
    if (this.lineStart) {
      const line = lineTiles(this.lineStart[0], this.lineStart[1], x, y).map(([tx, ty]) => [tx, ty, canPlace(this.s, this.kind!, tx, ty)] as [number, number, boolean]);
      return { kind: this.kind, x, y, valid, player: this.player, line };
    }
    return { kind: this.kind, x, y, valid, player: this.player };
  }

  private place(wx: number, wy: number, shift: boolean): void {
    if (!this.kind) return;
    const [x, y] = this.anchor(wx, wy);
    const workers = this.sel.ownSelected().filter((id) => this.s.c.worker[id]);
    if (!workers.length) return this.stop();
    if (this.kind === 'wall') {
      // Two clicks: start, then end of the line.
      if (!this.lineStart) {
        this.lineStart = [x, y];
        return;
      }
      this.cmds.push({ type: 'buildLine', player: this.player, ids: workers, kind: this.kind, x0: this.lineStart[0], y0: this.lineStart[1], x1: x, y1: y });
      this.lineStart = null;
      if (!shift) this.stop();
      return;
    }
    if (!canPlace(this.s, this.kind, x, y)) return;
    this.cmds.push({ type: 'build', player: this.player, ids: workers, kind: this.kind, x, y });
    if (!shift) this.stop();
  }
}
