import type { CommandQueue } from '../engine/commands';
import type { EntityId, GameState } from '../engine/state';
import { levelOf } from '../engine/stats';
import { canPlace, limitReached } from '../engine/world';
import { KINDS, type EntityKind } from '../entities/types';
import { lineTiles } from '../systems/commands';
import { moveBlock, moveSeconds, moveSpotBlock } from '../systems/relocate';
import type { Camera } from '../render/camera';
import type { SelectionController } from './selection';

/** Building placement mode: a ghost follows the cursor, snapped to the grid. Places new buildings, or moves a finished one (`moving`). */
export class Placement {
  kind: EntityKind | null = null;
  /** The finished building being moved, 0 while placing a new one. */
  moving: EntityId = 0;
  /** Moving: how long it takes to the spot under the cursor, or why it can't go there. */
  note = '';
  /** Walls are laid in lines: the first click sets this start tile, the second lays the line. */
  private lineStart: [number, number] | null = null;

  constructor(
    private s: GameState,
    private cam: Camera,
    private sel: SelectionController,
    private cmds: CommandQueue,
    private player: number,
  ) {}

  /** Choose a new place for a finished building. */
  startMove(id: EntityId): void {
    if (moveBlock(this.s, id)) return;
    this.start(this.s.c.kind[id]);
    this.moving = id;
    this.note = 'Click where it should stand';
  }

  start(kind: EntityKind): void {
    this.kind = kind;
    this.moving = 0;
    this.note = '';
    this.lineStart = null;
    this.sel.override = {
      click: (wx, wy, shift) => this.place(wx, wy, shift),
      cancel: () => this.stop(),
    };
  }

  stop(): void {
    this.kind = null;
    this.moving = 0;
    this.note = '';
    this.lineStart = null;
    this.sel.override = null;
  }

  /** Top-left tile for a footprint centred on the cursor. */
  private anchor(wx: number, wy: number): [number, number] {
    const size = KINDS[this.kind!].size;
    return [Math.floor(wx - size / 2 + 0.5), Math.floor(wy - size / 2 + 0.5)];
  }

  ghost(mouseX: number, mouseY: number) {
    if (this.moving && this.s.c.kind[this.moving] === undefined) this.stop(); // it fell meanwhile
    if (!this.kind) return null;
    const w = this.cam.viewToWorld(mouseX, mouseY);
    const [x, y] = this.anchor(w.x, w.y);
    if (this.moving) {
      // It may have changed with the era since the order began.
      this.kind = this.s.c.kind[this.moving];
      const why = moveSpotBlock(this.s, this.moving, x, y);
      this.note = why ?? `Click to move it here: ready in ${Math.ceil(moveSeconds(this.s, this.moving, x, y))}s`;
      return { kind: this.kind, x, y, valid: !why, player: this.player, level: levelOf(this.s, this.moving) };
    }
    const valid = this.fits(x, y);
    if (this.lineStart) {
      const line = lineTiles(this.lineStart[0], this.lineStart[1], x, y).map(([tx, ty]) => [tx, ty, canPlace(this.s, this.kind!, tx, ty)] as [number, number, boolean]);
      return { kind: this.kind, x, y, valid, player: this.player, line };
    }
    return { kind: this.kind, x, y, valid, player: this.player };
  }

  /** Free ground, and not one more than the player may own. */
  private fits(x: number, y: number): boolean {
    return canPlace(this.s, this.kind!, x, y) && !limitReached(this.s, this.player, this.kind!);
  }

  private place(wx: number, wy: number, shift: boolean): void {
    if (!this.kind) return;
    const [x, y] = this.anchor(wx, wy);
    if (this.moving) {
      if (moveSpotBlock(this.s, this.moving, x, y)) return;
      this.cmds.push({ type: 'relocate', player: this.player, ids: [this.moving], x, y });
      return this.stop();
    }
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
    if (!this.fits(x, y)) return;
    this.cmds.push({ type: 'build', player: this.player, ids: workers, kind: this.kind, x, y });
    if (!shift) this.stop();
  }
}
