import type { EntityId, GameState } from '../engine/state';
import { KINDS } from '../entities/types';
import type { RallyFlag } from '../render/rally';

/** Rally points of the player's own selected buildings; buildings sharing a point share its flag. */
export function rallyFlags(s: GameState, selected: Iterable<EntityId>, player: number): RallyFlag[] {
  const flags = new Map<string, RallyFlag>();
  for (const id of selected) {
    const pr = s.c.production[id];
    if (!pr || pr.rallyX < 0 || s.c.owner[id] !== player) continue;
    const key = `${pr.rallyX},${pr.rallyY}`;
    let f = flags.get(key);
    if (!f) flags.set(key, (f = { x: pr.rallyX, y: pr.rallyY, color: s.players[player].color, from: [] }));
    const p = s.c.position[id];
    const half = KINDS[s.c.kind[id]].size / 2;
    f.from.push({ x: p.x + half, y: p.y + half });
  }
  return [...flags.values()];
}
