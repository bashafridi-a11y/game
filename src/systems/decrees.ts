import { isPassable } from '../engine/map';
import { nearestFreeTiles } from '../engine/pathfinding';
import { say, spawn, type GameState } from '../engine/state';
import { keepHealthRatio } from '../engine/stats';
import { firstEra } from '../entities/parts';
import { DECREES, decreeById, type DecreeDef } from '../entities/decrees';

/**
 * The decrees a player may choose from now, or null. One per era reached since the start, in
 * order: whoever puts a choice off gets the older era's offer first.
 */
export function decreeOffer(s: GameState, player: number): DecreeDef[] | null {
  const pl = s.players[player];
  if (!s.frontier || !pl || pl.defeated) return null;
  const next = firstEra(s) + pl.decrees.length + 1;
  return next <= pl.era ? DECREES[next] ?? null : null;
}

export function proclaim(s: GameState, player: number, id: string): void {
  const def = decreeById(id);
  if (!def || !decreeOffer(s, player)?.includes(def)) return;
  const pl = s.players[player];
  keepHealthRatio(s, s.entities.filter((e) => s.c.owner[e] === player), () => pl.decrees.push(id));
  for (const k of Object.keys(def.grant ?? {}) as Array<keyof typeof pl.resources>) pl.resources[k] += def.grant![k]!;
  const home = s.entities.find((e) => s.c.owner[e] === player && s.c.kind[e] === 'capital') ?? s.entities.find((e) => s.c.owner[e] === player);
  if (def.units && home !== undefined) {
    const at = s.c.position[home];
    const n = def.units.reduce((a, [, k]) => a + k, 0);
    const spots = nearestFreeTiles(s.map, at.x + 1.5, at.y + 4, n, (x, y) => isPassable(s.map, x, y, player));
    let i = 0;
    for (const [kind, count] of def.units) for (let k = 0; k < count; k++, i++) if (spots[i]) spawn(s, kind, player, spots[i][0] + 0.5, spots[i][1] + 0.5);
  }
  say(s, -1, player, `${def.name} proclaimed. ${def.text}`);
  for (const o of s.players) if (o.id !== player) say(s, -1, o.id, `${pl.name} proclaims ${def.name}: ${def.text.charAt(0).toLowerCase()}${def.text.slice(1)}`);
}
