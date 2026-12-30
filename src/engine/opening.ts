import type { EntityKind } from '../entities/types';
import { KINDS } from '../entities/types';
import { idx, inBounds, isPassable } from './map';
import { nearestFreeTiles } from './pathfinding';
import { spawn, type GameState, type Resources } from './state';
import { canPlace } from './world';

/** What each side of a Part Two game owns when the Great War ends, on top of the usual start. */
const STORE: Resources = { wood: 700, food: 800, gold: 500, stone: 400 };
const TOWN: EntityKind[] = ['barracks', 'storehouse', 'house', 'house', 'house'];
const PEOPLE: EntityKind[] = ['worker', 'worker', 'worker', 'worker', 'worker', 'melee', 'melee', 'melee', 'ranged', 'ranged'];

/** Is there a free lane all round this footprint, so that nobody gets walled in? */
function roomy(s: GameState, kind: EntityKind, x: number, y: number): boolean {
  const size = KINDS[kind].size;
  for (let yy = y - 1; yy <= y + size; yy++)
    for (let xx = x - 1; xx <= x + size; xx++)
      if (!inBounds(s.map, xx, yy) || s.map.occupant[idx(s.map, xx, yy)] !== 0) return false;
  return true;
}

/** Nearest place for a building round (cx, cy), ring by ring. */
function siteFor(s: GameState, kind: EntityKind, cx: number, cy: number): [number, number] | null {
  const half = Math.floor(KINDS[kind].size / 2);
  for (let r = 4; r <= 14; r++)
    for (let dy = -r; dy <= r; dy++)
      for (let dx = -r; dx <= r; dx++) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
        const x = Math.floor(cx) + dx - half;
        const y = Math.floor(cy) + dy - half;
        if (canPlace(s, kind, x, y) && roomy(s, kind, x, y)) return [x, y];
      }
  return null;
}

/** The town, people and stores a side starts Part Two with. Its era must be set already. */
export function layTown(s: GameState, player: number, at: { x: number; y: number }): void {
  s.players[player].resources = { ...STORE };
  for (const kind of TOWN) {
    const site = siteFor(s, kind, at.x + 0.5, at.y + 0.5);
    if (site) spawn(s, kind, player, site[0], site[1]);
  }
  const spots = nearestFreeTiles(s.map, at.x + 3.5, at.y + 3.5, PEOPLE.length, (x, y) => isPassable(s.map, x, y, player));
  PEOPLE.forEach((kind, i) => spots[i] && spawn(s, kind, player, spots[i][0] + 0.5, spots[i][1] + 0.5));
}
