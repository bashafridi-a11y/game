import type { GameState } from '../engine/state';
import { KINDS } from '../entities/types';

/** A player with no buildings left is defeated; the last one standing wins. */
export function victorySystem(s: GameState): void {
  if (s.tick % 20 !== 0) return;
  for (const p of s.players) {
    if (p.defeated) continue;
    const hasBuilding = s.entities.some((id) => s.c.owner[id] === p.id && KINDS[s.c.kind[id]].isBuilding);
    if (!hasBuilding) p.defeated = true;
  }
  const alive = s.players.filter((p) => !p.defeated);
  if (alive.length === 1) s.winner = alive[0].id;
}
