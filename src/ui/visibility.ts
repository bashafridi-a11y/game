import { idx } from '../engine/map';
import { hiddenFrom } from '../engine/depth';
import type { EntityId, GameState } from '../engine/state';
import { KINDS } from '../entities/types';

/**
 * What the local player may see. Own entities always; enemy units only on
 * currently visible tiles; enemy buildings once spotted (remembered under the
 * shroud, like a map you have scouted). UI state, never read by the sim.
 */
export class Visibility {
  private seen = new Set<EntityId>();
  /** Debug/spectator switch: reveal everything. */
  revealAll = false;

  constructor(private s: GameState, private player: number) {}

  /** Forget spotted buildings (after loading a save). */
  reset(): void {
    this.seen.clear();
  }

  get fog(): Uint8Array | null {
    return this.revealAll ? null : this.s.fog[this.player];
  }

  tile(x: number, y: number): number {
    if (this.revealAll) return 2;
    return this.s.fog[this.player][idx(this.s.map, x, y)];
  }

  canSee = (id: EntityId): boolean => {
    const s = this.s;
    if (this.revealAll || s.c.owner[id] === this.player) return true;
    const p = s.c.position[id];
    if (!p) return false;
    if (hiddenFrom(s, id, this.player)) return false;
    const def = KINDS[s.c.kind[id]];
    if (!def.isBuilding) return this.tile(Math.floor(p.x), Math.floor(p.y)) === 2;
    if (this.seen.has(id)) return true;
    for (let y = p.y; y < p.y + def.size; y++)
      for (let x = p.x; x < p.x + def.size; x++)
        if (this.tile(x, y) === 2) {
          this.seen.add(id);
          return true;
        }
    return false;
  };
}
