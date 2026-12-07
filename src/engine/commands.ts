import type { EntityId } from './state';

/**
 * Player intents. The only way input reaches the simulation. Commands are
 * queued by the UI and applied at the start of the next tick, which keeps the
 * sim deterministic (and later, replayable / lockstep-networkable).
 */
export type Command =
  | { type: 'move'; player: number; ids: EntityId[]; x: number; y: number }
  | { type: 'stop'; player: number; ids: EntityId[] };

export class CommandQueue {
  private pending: Command[] = [];
  push(cmd: Command): void {
    this.pending.push(cmd);
  }
  drain(): Command[] {
    const out = this.pending;
    this.pending = [];
    return out;
  }
}
