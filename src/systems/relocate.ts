import { hiddenFrom } from '../engine/depth';
import { idx, isPassable } from '../engine/map';
import { SIM_DT, ejectAll, setOccupancy, type EntityId, type GameState } from '../engine/state';
import { canPlace, distToRect, regionLabels } from '../engine/world';
import { KINDS } from '../entities/types';
import { basedAt } from './airport';

/**
 * Moving a finished building or tower. It is taken down where it stands and
 * goes up again on the new spot by itself (`state.c.moving`, with
 * `state.c.construction` counting up as for any site); workers sent to help
 * make it quicker. It stays the same entity, so its level, damage, queue and
 * rally point come along. Until it stands again it shoots, trains and shelters
 * nothing. Moving is free: the time out of action is the price.
 */

/** Seconds to set up again: a share of the building time within limits, plus a little for every tile of the way. */
export const MOVE = { share: 0.4, min: 4, max: 40, perTile: 0.4 };
/** Nothing is moved from or to a place with enemies this close (tiles). */
export const MOVE_FOES = 9;

export function moveSeconds(s: GameState, id: EntityId, x: number, y: number): number {
  const p = s.c.position[id];
  const time = KINDS[s.c.kind[id]].buildTime * MOVE.share;
  return Math.max(MOVE.min, Math.min(MOVE.max, time)) + Math.hypot(x - p.x, y - p.y) * MOVE.perTile;
}

/** Can the owner see enemy fighters, or know of armed enemy buildings, near this footprint? */
function foesNear(s: GameState, player: number, x: number, y: number, size: number): boolean {
  const fog = s.fog[player];
  return s.entities.some((id) => {
    if (s.c.owner[id] === player || !s.c.combat[id] || s.c.worker[id] || s.c.inside[id] !== undefined || s.c.construction[id] !== undefined) return false;
    const half = KINDS[s.c.kind[id]].isBuilding ? KINDS[s.c.kind[id]].size / 2 : 0;
    const [ex, ey] = [s.c.position[id].x + half, s.c.position[id].y + half];
    if (distToRect(ex, ey, x, y, size, size) > MOVE_FOES + half) return false;
    return (fog?.[idx(s.map, Math.floor(ex), Math.floor(ey))] ?? 2) >= (half ? 1 : 2) && !hiddenFrom(s, id, player);
  });
}

/** Why a building can't be moved at all right now, or null if it can. */
export function moveBlock(s: GameState, id: EntityId): string | null {
  const def = KINDS[s.c.kind[id]];
  if (!def?.isBuilding) return 'Only buildings can be moved';
  if (s.mission?.places?.some((p) => p.building === id)) return 'The story needs it here';
  if (s.c.construction[id] !== undefined) return s.c.moving[id] ? 'Already moving' : 'Finish building it first';
  const p = s.c.position[id];
  return foesNear(s, s.c.owner[id], p.x, p.y, def.size) ? 'Enemies are too close' : null;
}

/** Open ground regions touching a footprint, for its owner. */
function regionsBeside(s: GameState, player: number, x: number, y: number, size: number): Set<number> {
  const lab = regionLabels(s, player);
  const out = new Set<number>();
  for (let ty = y - 1; ty <= y + size; ty++)
    for (let tx = x - 1; tx <= x + size; tx++) {
      const beside = tx < x || ty < y || tx >= x + size || ty >= y + size;
      if (beside && isPassable(s.map, tx, ty, player)) out.add(lab[idx(s.map, tx, ty)]);
    }
  return out;
}

/** Why a building can't go to the spot with its top tile at (x, y), or null if it can. */
export function moveSpotBlock(s: GameState, id: EntityId, x: number, y: number): string | null {
  const why = moveBlock(s, id);
  if (why) return why;
  const kind = s.c.kind[id];
  const size = KINDS[kind].size;
  const owner = s.c.owner[id];
  const p = s.c.position[id];
  if (p.x === x && p.y === y) return 'It stands here already';
  if (!canPlace(s, kind, x, y, id)) return KINDS[kind].coastal ? 'It needs level, free ground on the shore' : 'It needs level, free ground';
  const fog = s.fog[owner];
  for (let ty = y; fog && ty < y + size; ty++) for (let tx = x; tx < x + size; tx++) if (!fog[idx(s.map, tx, ty)]) return 'Explore this place first';
  // It goes by land: not over water or cliffs that nobody could walk round.
  const from = regionsBeside(s, owner, p.x, p.y, size);
  if (from.size && ![...regionsBeside(s, owner, x, y, size)].some((r) => from.has(r))) return 'There is no way there by land';
  return foesNear(s, owner, x, y, size) ? 'Enemies are too close to this place' : null;
}

/** Take a building down and start setting it up at (x, y). The caller has checked `moveSpotBlock`. */
export function relocate(s: GameState, id: EntityId, x: number, y: number): void {
  const time = moveSeconds(s, id, x, y);
  ejectAll(s, id);
  for (const u of s.entities) if (s.c.enter[u] === id) delete s.c.enter[u];
  // Aircraft take to the air and wait for their airport.
  for (const o of basedAt(s, id)) {
    const b = s.c.berth[o];
    if (!b) continue;
    b.phase = 'air';
    b.t = 0;
    b.due = true;
  }
  delete s.c.runway[id];
  const cb = s.c.combat[id];
  if (cb) {
    cb.target = 0;
    cb.lastShot = -999;
  }
  setOccupancy(s, id, 0);
  s.c.position[id] = { x, y };
  setOccupancy(s, id, id);
  s.c.construction[id] = 0;
  s.c.moving[id] = { time };
}

/** Moved buildings set themselves up; economySystem adds what workers do. */
export function relocateSystem(s: GameState): void {
  for (const id of s.entities) {
    const m = s.c.moving[id];
    if (!m) continue;
    const done = (s.c.construction[id] ?? 1) + SIM_DT / m.time;
    if (done < 1) s.c.construction[id] = done;
    else {
      delete s.c.construction[id];
      delete s.c.moving[id];
    }
  }
}
