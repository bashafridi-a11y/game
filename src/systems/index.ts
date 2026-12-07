import type { Command } from '../engine/commands';
import type { GameState } from '../engine/state';
import { groupMove, movementSystem } from './movement';

/**
 * Systems advance one aspect of the state by exactly one fixed tick, in a
 * fixed order. They must not read wall-clock time, Math.random, or anything
 * from src/render or src/ui.
 */
export type System = (s: GameState, cmds: Command[]) => void;

/** Apply player commands. Ignores orders for entities the player doesn't own. */
export function commandSystem(s: GameState, cmds: Command[]): void {
  for (const cmd of cmds) {
    const owned = (cmd.ids ?? []).filter((id) => s.c.owner[id] === cmd.player);
    switch (cmd.type) {
      case 'move':
        groupMove(s, owned, cmd.x, cmd.y);
        break;
      case 'stop':
        for (const id of owned) delete s.c.mover[id];
        break;
    }
  }
}

export const SYSTEMS: System[] = [commandSystem, (s) => movementSystem(s)];

/** Advance the simulation by one fixed tick. */
export function step(s: GameState, cmds: Command[]): void {
  for (const sys of SYSTEMS) sys(s, cmds);
  s.tick++;
}
