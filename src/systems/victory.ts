import type { GameState } from '../engine/state';
import { KINDS } from '../entities/types';
import { factionOf } from '../entities/factions';
import { say } from '../engine/state';

/** A player with no buildings left (walls and gates don't count) is defeated; the last one standing wins. */
export function victorySystem(s: GameState): void {
  if (s.tick % 20 !== 0) return;
  for (const p of s.players) {
    if (p.defeated) continue;
    const hasBuilding = s.entities.some((id) => s.c.owner[id] === p.id && KINDS[s.c.kind[id]].isBuilding && !KINDS[s.c.kind[id]].fortification);
    if (!hasBuilding) p.defeated = true;
  }
  const alive = s.players.filter((p) => !p.defeated);
  // Story missions decide victory themselves (systems/mission.ts).
  if (alive.length === 1 && !s.mission) {
    s.winner = alive[0].id;
    for (const p of s.players) if (p.ai) say(s, p.id, -1, p.id === s.winner ? factionOf(p.faction).taunts.win : factionOf(p.faction).taunts.lose);
  }
}
