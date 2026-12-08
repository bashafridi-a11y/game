import type { EntityKind, ProductionItem } from '../entities/types';
import type { EntityId } from './state';

/**
 * Player intents. The only way input reaches the simulation. Commands are
 * queued by the UI and applied at the start of the next tick, which keeps the
 * sim deterministic (and later, replayable / lockstep-networkable).
 */
export type Command =
  | { type: 'move'; player: number; ids: EntityId[]; x: number; y: number; formation?: boolean }
  | { type: 'stop'; player: number; ids: EntityId[] }
  | { type: 'gather'; player: number; ids: EntityId[]; x: number; y: number }
  | { type: 'build'; player: number; ids: EntityId[]; kind: EntityKind; x: number; y: number }
  | { type: 'help'; player: number; ids: EntityId[]; target: EntityId }
  | { type: 'train'; player: number; ids: EntityId[]; item: ProductionItem }
  | { type: 'cancel'; player: number; ids: EntityId[] }
  | { type: 'rally'; player: number; ids: EntityId[]; x: number; y: number }
  | { type: 'attack'; player: number; ids: EntityId[]; target: EntityId }
  | { type: 'attackMove'; player: number; ids: EntityId[]; x: number; y: number; formation?: boolean }
  | { type: 'strike'; player: number; ids: EntityId[]; x: number; y: number };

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
