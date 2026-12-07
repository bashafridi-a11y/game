import type { CommandQueue } from '../engine/commands';
import type { GameState } from '../engine/state';
import { canPlace } from '../engine/world';
import { KINDS, type EntityKind } from '../entities/types';
import type { Camera } from '../render/camera';
import type { SelectionController } from './selection';

/** Building placement mode: a ghost follows the cursor, snapped to the grid. */
export class Placement {
  kind: EntityKind | null = null;

  constructor(
    private s: GameState,
    private cam: Camera,
    private sel: SelectionController,
    private cmds: CommandQueue,
    private player: number,
  ) {}

  start(kind: EntityKind): void {
    this.kind = kind;
    this.sel.override = {
      click: (wx, wy, shift) => this.place(wx, wy, shift),
      cancel: () => this.stop(),
    };
  }

  stop(): void {
    this.kind = null;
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
    return { kind: this.kind, x, y, valid: canPlace(this.s, this.kind, x, y), player: this.player };
  }

  private place(wx: number, wy: number, shift: boolean): void {
    if (!this.kind) return;
    const [x, y] = this.anchor(wx, wy);
    if (!canPlace(this.s, this.kind, x, y)) return;
    const workers = this.sel.ownSelected().filter((id) => this.s.c.worker[id]);
    if (!workers.length) return this.stop();
    this.cmds.push({ type: 'build', player: this.player, ids: workers, kind: this.kind, x, y });
    if (!shift) this.stop();
  }
}
