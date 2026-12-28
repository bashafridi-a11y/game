import type { Command } from '../engine/commands';
import type { GameState } from '../engine/state';
import { aiSystem } from './ai';
import { combatSystem, strikeSystem } from './combat';
import { commandSystem } from './commands';
import { digInSystem } from './digin';
import { economySystem } from './economy';
import { fogSystem } from './fog';
import { frontierSystem } from './frontier';
import { alarmSystem } from './alarm';
import { garrisonSystem } from './garrison';
import { mendSystem } from './mend';
import { moraleSystem } from './morale';
import { marchSystem } from './march';
import { movementSystem } from './movement';
import { productionSystem } from './production';
import { victorySystem } from './victory';
import { missionSystem } from './mission';
import { relocateSystem } from './relocate';
import { reconSystem } from './recon';
import { missileSystem } from './missiles';
import { tradeSystem } from './trade';
import { shotSystem } from './shots';
import { sonarSystem } from '../engine/depth';

/**
 * Systems advance one aspect of the state by exactly one fixed tick, in a
 * fixed order. They must not read wall-clock time, Math.random, or anything
 * from src/render or src/ui.
 */
export type System = (s: GameState, cmds: Command[]) => void;

export { applyCommand, commandSystem } from './commands';

export const SYSTEMS: System[] = [
  commandSystem,
  (s) => aiSystem(s),
  (s) => economySystem(s),
  (s) => tradeSystem(s),
  (s) => relocateSystem(s),
  (s) => productionSystem(s),
  (s) => combatSystem(s),
  (s) => shotSystem(s),
  (s) => missileSystem(s),
  (s) => strikeSystem(s),
  (s) => moraleSystem(s),
  (s) => alarmSystem(s),
  (s) => garrisonSystem(s),
  (s) => digInSystem(s),
  (s) => mendSystem(s),
  (s) => marchSystem(s),
  (s) => movementSystem(s),
  (s) => frontierSystem(s),
  (s) => reconSystem(s),
  (s) => sonarSystem(s),
  (s) => fogSystem(s),
  (s) => missionSystem(s),
  (s) => victorySystem(s),
];

/** Advance the simulation by one fixed tick. */
export function step(s: GameState, cmds: Command[]): void {
  if (s.winner >= 0) return; // game over: the world freezes
  for (const sys of SYSTEMS) sys(s, cmds);
  s.tick++;
}
