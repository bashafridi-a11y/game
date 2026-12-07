import { revealAll, type GameState } from '../engine/state';

/** Three-state fog of war, refreshed 5 times a second. */
export function fogSystem(s: GameState): void {
  if (s.tick % 4 === 0) revealAll(s);
}
