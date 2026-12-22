import { alive, defOf, ejectAll, garrisonOf, type EntityId, type GameState } from '../engine/state';
import { canReach, distToEntity, moveKey } from '../engine/world';
import { KINDS } from '../entities/types';
import { setIdle } from './economy';

/**
 * The town alarm: workers drop what they do and run to the nearest building
 * with room; at the all clear they go back to the job they left. A worker the
 * alarm called in has a `recall` record (its old job) until it is released or
 * given another order.
 */

/** Own finished buildings that take people in, with the room left (people on their way count as inside). */
export function shelterRoom(s: GameState, player: number): Map<EntityId, number> {
  const room = new Map<EntityId, number>();
  for (const b of s.entities) {
    if (s.c.owner[b] !== player || !KINDS[s.c.kind[b]].isBuilding || s.c.construction[b] !== undefined) continue;
    const cap = defOf(s, b).garrison ?? 0;
    if (cap) room.set(b, cap - garrisonOf(s, b).length);
  }
  for (const id of s.entities) {
    const b = s.c.enter[id];
    if (b !== undefined && room.has(b)) room.set(b, room.get(b)! - 1);
  }
  return room;
}

/** Workers on foot that the alarm would call in (fishing boats stay at sea). */
export function alarmWorkers(s: GameState, player: number): EntityId[] {
  return s.entities.filter((id) => s.c.owner[id] === player && s.c.kind[id] === 'worker' && s.c.inside[id] === undefined && s.c.enter[id] === undefined);
}

/** Has the player's alarm called in workers who are not released yet? */
export function alarmOn(s: GameState, player: number): boolean {
  return calledIn(s, player).length > 0;
}

/** Workers still answering the player's alarm (sheltering or on their way). */
export function calledIn(s: GameState, player: number): EntityId[] {
  return s.entities.filter((id) => s.c.recall[id] !== undefined && s.c.owner[id] === player);
}

/** Pair workers with shelters, closest pairs first, so each goes to its nearest building that still has room. */
export function assignShelter(s: GameState, player: number, workers: EntityId[]): Array<[EntityId, EntityId]> {
  const room = shelterRoom(s, player);
  const pairs: Array<{ w: EntityId; b: EntityId; d: number }> = [];
  for (const w of workers) {
    const p = s.c.position[w];
    for (const [b, free] of room) {
      if (free <= 0) continue;
      const bp = s.c.position[b];
      const size = KINDS[s.c.kind[b]].size;
      if (canReach(s, moveKey(s, w), p.x, p.y, bp.x, bp.y, bp.x + size, bp.y + size)) pairs.push({ w, b, d: distToEntity(s, p.x, p.y, b) });
    }
  }
  pairs.sort((a, c) => a.d - c.d || a.w - c.w || a.b - c.b);
  const out: Array<[EntityId, EntityId]> = [];
  const placed = new Set<EntityId>();
  for (const { w, b } of pairs) {
    if (placed.has(w) || room.get(b)! <= 0) continue;
    placed.add(w);
    room.set(b, room.get(b)! - 1);
    out.push([w, b]);
  }
  return out;
}

/** Send a called-in worker back to the job it left. Does nothing for anyone else. */
export function resumeWork(s: GameState, id: EntityId): void {
  const job = s.c.recall[id];
  const w = s.c.worker[id];
  if (!job) return;
  delete s.c.recall[id];
  if (!w) return;
  delete s.c.mover[id];
  setIdle(w);
  // Walk back first; if the site or resource is gone, the worker's own logic finds the next one.
  if (job.task === 'gather') Object.assign(w, job, { phase: job.phase === 'toDrop' ? 'toDrop' : 'toRes', stuck: 0 });
  else if (job.task === 'build') Object.assign(w, job, { phase: 'toSite', stuck: 0 });
}

/** Let people out of a building; workers the alarm called in return to work. */
export function letOut(s: GameState, building: EntityId, units: EntityId[] = garrisonOf(s, building)): void {
  ejectAll(s, building, units);
  for (const id of units) if (s.c.inside[id] === undefined) resumeWork(s, id);
}

/** All clear: every worker the alarm called in goes back to work. Soldiers stay in their towers. */
export function allClear(s: GameState, player: number): void {
  const byBuilding = new Map<EntityId, EntityId[]>();
  for (const id of calledIn(s, player)) {
    const b = s.c.inside[id];
    if (b === undefined) {
      delete s.c.enter[id];
      resumeWork(s, id);
    } else byBuilding.set(b, [...(byBuilding.get(b) ?? []), id]);
  }
  for (const [b, units] of byBuilding) letOut(s, b, units);
}

/** Called-in workers who lost their shelter (destroyed, or full on arrival) try the next one, else go back to work. */
export function alarmSystem(s: GameState): void {
  for (const id of s.entities) {
    if (!s.c.recall[id] || s.c.inside[id] !== undefined || s.c.enter[id] !== undefined || !alive(s, id)) continue;
    const next = assignShelter(s, s.c.owner[id], [id])[0];
    if (next) {
      s.c.enter[id] = next[1];
      delete s.c.mover[id];
    } else resumeWork(s, id);
  }
}
