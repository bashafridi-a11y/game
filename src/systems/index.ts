import type { Command } from '../engine/commands';
import type { GameState } from '../engine/state';

/**
 * A system is a pure-ish function that advances one aspect of the state by
 * exactly one fixed tick. Systems run in a fixed order; they must not read
 * wall-clock time, Math.random, or anything from src/render or src/ui.
 */
export type System = (s: GameState, cmds: Command[]) => void;

const commandSystem: System = (_s, _cmds) => {
  // Movement / orders arrive in Step 3 (selection + pathfinding).
};

export const SYSTEMS: System[] = [commandSystem];

/** Advance the simulation by one fixed tick. */
export function step(s: GameState, cmds: Command[]): void {
  for (const sys of SYSTEMS) sys(s, cmds);
  s.tick++;
}
