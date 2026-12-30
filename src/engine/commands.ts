import type { Drill } from '../entities/formations';
import type { EntityKind, ProductionItem } from '../entities/types';
import type { EntityId, ResourceName } from './state';

/**
 * Player intents. The only way input reaches the simulation. Commands are
 * queued by the UI and applied at the start of the next tick, which keeps the
 * sim deterministic (and later, replayable / lockstep-networkable).
 */
export type Command =
  /** `formation`: true for plain ranks, or a drill (shape and marching order). */
  | { type: 'move'; player: number; ids: EntityId[]; x: number; y: number; formation?: boolean | Drill }
  | { type: 'stop'; player: number; ids: EntityId[] }
  | { type: 'gather'; player: number; ids: EntityId[]; x: number; y: number }
  | { type: 'build'; player: number; ids: EntityId[]; kind: EntityKind; x: number; y: number }
  | { type: 'help'; player: number; ids: EntityId[]; target: EntityId }
  | { type: 'train'; player: number; ids: EntityId[]; item: ProductionItem }
  | { type: 'cancel'; player: number; ids: EntityId[] }
  | { type: 'rally'; player: number; ids: EntityId[]; x: number; y: number }
  | { type: 'attack'; player: number; ids: EntityId[]; target: EntityId }
  | { type: 'attackMove'; player: number; ids: EntityId[]; x: number; y: number; formation?: boolean | Drill }
  /** Siege engines throw at the trees round (x, y) until they are gone. */
  | { type: 'fell'; player: number; ids: EntityId[]; x: number; y: number }
  | { type: 'strike'; player: number; ids: EntityId[]; x: number; y: number }
  /** Spend a satellite pass: lift the fog round a spot for a while. */
  | { type: 'scan'; player: number; ids: EntityId[]; x: number; y: number }
  /** Recon drones patrol by themselves, looking at whatever nobody has seen lately. */
  | { type: 'survey'; player: number; ids: EntityId[] }
  /** Stand guard over an own building or unit (`target`), or over the spot (x, y) when target is 0. */
  | { type: 'guard'; player: number; ids: EntityId[]; target: EntityId; x: number; y: number }
  /** Damaged machines drive to an own repair workshop (`target`), or each to the best one when target is 0. */
  | { type: 'mend'; player: number; ids: EntityId[]; target: EntityId }
  /** Submarines go under water, or (`down` false) come up. */
  | { type: 'dive'; player: number; ids: EntityId[]; down: boolean }
  /** Aeroplanes make a carrier their base (they circle it, follow it and come back to it); aircraft return to an airport and take a bay there if one is free. */
  | { type: 'base'; player: number; ids: EntityId[]; target: EntityId }
  /** Lay a line of wall (or other 1-tile fortification) sites from (x0, y0) to (x1, y1). */
  | { type: 'buildLine'; player: number; ids: EntityId[]; kind: EntityKind; x0: number; y0: number; x1: number; y1: number }
  /** Take a finished building (the first of `ids`) down and set it up again with its top tile at (x, y). */
  | { type: 'relocate'; player: number; ids: EntityId[]; x: number; y: number }
  /** Soldiers on foot dig in where they stand (`on`), or pack up again. */
  | { type: 'dig'; player: number; ids: EntityId[]; on: boolean }
  /** Units walk into a friendly building and shelter there. */
  | { type: 'garrison'; player: number; ids: EntityId[]; target: EntityId }
  /** Buildings let out everyone sheltering inside. */
  | { type: 'ungarrison'; player: number; ids: EntityId[] }
  /** The player kills their own units (see systems/putDown.ts). */
  | { type: 'putDown'; player: number; ids: EntityId[] }
  /** Swap `amount` of one resource for another at an own market (see systems/trade.ts). */
  | { type: 'trade'; player: number; ids: EntityId[]; give: ResourceName; get: ResourceName; amount: number }
  /** Answer the story chapter's decision: 1 for the first option, 2 for the second. */
  | { type: 'choose'; player: number; ids: EntityId[]; option: number }
  /** Proclaim one of the decrees on offer (see entities/decrees.ts). */
  | { type: 'decree'; player: number; ids: EntityId[]; decree: string }
  /** Town alarm, rung at the capital (`ids`): on sends workers to the nearest shelter, off (all clear) back to work. */
  | { type: 'alarm'; player: number; ids: EntityId[]; on: boolean };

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
