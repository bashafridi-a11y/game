import { ResourceKind, Terrain, idx, inBounds, isPassable } from '../engine/map';
import { nearestFreeTiles } from '../engine/pathfinding';
import { defOf, type EntityId, type GameState } from '../engine/state';
import { dugIn, routing } from '../engine/stats';
import { COVER } from '../entities/digin';
import { KINDS, kindDef, reachOf, type EntityKind } from '../entities/types';
import { setPassive } from './combat';
import { orderPath } from './movement';

/**
 * Digging in (`state.c.dug`): a soldier walks to the middle of a free tile
 * (-1), throws up cover (the tick it began), and stays put until it gets any
 * order that moves it. Stats of dug-in soldiers are in engine/stats.ts.
 */

/** Foot soldiers and bowmen, gunners and their heroes; not workers, healers, riders or machines. */
export function canDigIn(s: GameState, id: EntityId): boolean {
  const role = defOf(s, id).role;
  return !KINDS[s.c.kind[id]].isBuilding && !!s.c.combat[id] && (role === 'infantry' || role === 'archer');
}

/** Open, dry ground with nothing growing on it. */
function diggable(s: GameState, x: number, y: number, owner: number): boolean {
  if (!inBounds(s.map, x, y) || !isPassable(s.map, x, y, owner)) return false;
  const i = idx(s.map, x, y);
  const t = s.map.terrain[i];
  return (t === Terrain.Grass || t === Terrain.Shore) && s.map.occupant[i] === 0 && s.map.resource[i] === ResourceKind.None;
}

/** Send soldiers to dig in where they stand, one to a tile. The caller has cleared their orders. */
export function digIn(s: GameState, ids: EntityId[]): void {
  const diggers = ids.filter((id) => canDigIn(s, id));
  const going = new Set(diggers);
  const taken = new Set<number>();
  // Cover that is already up, or that someone else is on the way to raise, keeps its tile.
  for (const id of s.entities) {
    if (s.c.dug[id] === undefined || going.has(id)) continue;
    const m = s.c.mover[id];
    const p = s.c.position[id];
    taken.add(idx(s.map, Math.floor(m?.goalX ?? p.x), Math.floor(m?.goalY ?? p.y)));
  }
  const free = (owner: number) => (x: number, y: number) => diggable(s, x, y, owner) && !taken.has(idx(s.map, x, y));
  const place = (id: EntityId, x: number, y: number) => {
    taken.add(idx(s.map, x, y));
    const p = s.c.position[id];
    s.c.dug[id] = -1;
    if (Math.hypot(p.x - x - 0.5, p.y - y - 0.5) < 0.05) return;
    if (!orderPath(s, id, { x0: x, y0: y, x1: x + 1, y1: y + 1, adjacent: false }, x + 0.5, y + 0.5)) {
      delete s.c.dug[id];
      return;
    }
    setPassive(s, id);
  };
  // Whoever stands on good ground keeps it; the rest take the nearest free tile.
  const rest: EntityId[] = [];
  for (const id of diggers) {
    const p = s.c.position[id];
    const x = Math.floor(p.x);
    const y = Math.floor(p.y);
    if (free(s.c.owner[id])(x, y)) place(id, x, y);
    else rest.push(id);
  }
  for (const id of rest) {
    const p = s.c.position[id];
    const spot = nearestFreeTiles(s.map, p.x, p.y, 1, free(s.c.owner[id]), 6)[0];
    if (spot) place(id, spot[0], spot[1]);
  }
}

/** Those who have reached their spot start on the cover; anyone who moves or breaks leaves it behind. */
export function digInSystem(s: GameState): void {
  for (const id of s.entities) {
    const at = s.c.dug[id];
    if (at === undefined) continue;
    if (routing(s, id) || s.c.inside[id] !== undefined || (at >= 0 && s.c.mover[id])) delete s.c.dug[id];
    else if (at < 0 && !s.c.mover[id]) s.c.dug[id] = s.tick;
  }
}

/** Share of a hit by a `player`'s `kind` (`gun`: from its own dug-in machine gun) that reaches `b` through its cover (1 = no cover). */
export function throughCover(s: GameState, kind: EntityKind, player: number, b: EntityId, gun = false): number {
  if (!dugIn(s, b)) return 1;
  const def = kindDef(kind, s.players[player].faction);
  if (def.isBuilding) return COVER.building[kind] ?? COVER.shot;
  return (def.role && COVER.role[def.role]) ?? (reachOf(def, s.players[player].era) < 2 && !gun ? COVER.hand : COVER.shot);
}
