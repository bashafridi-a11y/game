import { alive, defOf, garrisonOf, type GameState } from '../engine/state';
import { maxHpFor } from '../engine/stats';
import { distToEntity } from '../engine/world';
import { KINDS } from '../entities/types';
import { resumeWork } from './alarm';
import { setIdle } from './economy';
import { orderPath, passFor } from './movement';
import { nearestFreeTiles } from '../engine/pathfinding';

/** Reach (tiles from the footprint edge) at which a unit steps inside. */
const DOOR = 0.9;
/** A transport takes on passengers from this far (it lies off the shore). */
const GANGWAY = 1.6;
/** Share of max HP regained per second while sheltering. */
export const SHELTER_HEAL = 0.02;

/** Units walk to the building they were sent to and step inside; sheltering units mend. */
export function garrisonSystem(s: GameState): void {
  for (const id of s.entities) {
    const b = s.c.enter[id];
    if (b === undefined) continue;
    if (!alive(s, b) || s.c.owner[b] !== s.c.owner[id] || s.c.construction[b] !== undefined) {
      delete s.c.enter[id];
      continue;
    }
    if (garrisonOf(s, b).length >= (defOf(s, b).garrison ?? 0)) {
      delete s.c.enter[id];
      delete s.c.mover[id];
      continue;
    }
    const p = s.c.position[id];
    const ship = !KINDS[s.c.kind[b]].isBuilding;
    if (distToEntity(s, p.x, p.y, b) <= (ship ? GANGWAY : DOOR)) {
      delete s.c.enter[id];
      delete s.c.mover[id];
      s.c.inside[id] = b;
      const bp = s.c.position[b];
      const size = KINDS[s.c.kind[b]].size;
      s.c.position[id] = ship ? { x: bp.x, y: bp.y } : { x: bp.x + size / 2, y: bp.y + size / 2 };
      if (s.c.worker[id]) setIdle(s.c.worker[id]);
      const cb = s.c.combat[id];
      if (cb) {
        cb.target = 0;
        cb.amX = -1;
        cb.passive = false;
      }
      continue;
    }
    if (!s.c.mover[id]) {
      const bp = s.c.position[b];
      const size = KINDS[s.c.kind[b]].size;
      if (ship) {
        // Walk to the shore tile nearest the transport.
        const spot = nearestFreeTiles(s.map, bp.x, bp.y, 1, passFor(s, id), 2)[0];
        // No shore beside it yet: wait while it sails in, give up once it has stopped out at sea.
        if (!spot) {
          if (!s.c.mover[b]) delete s.c.enter[id];
        } else if (!orderPath(s, id, { x0: spot[0], y0: spot[1], x1: spot[0] + 1, y1: spot[1] + 1, adjacent: false })) delete s.c.enter[id];
      } else if (!orderPath(s, id, { x0: bp.x, y0: bp.y, x1: bp.x + size, y1: bp.y + size, adjacent: true })) {
        delete s.c.enter[id];
        resumeWork(s, id); // the alarm called it, but there is no way in
      }
    }
  }
  // Passengers ride along with their transport.
  for (const id of s.entities) {
    const b = s.c.inside[id];
    if (b === undefined || KINDS[s.c.kind[b]].isBuilding) continue;
    const bp = s.c.position[b];
    const p = s.c.position[id];
    p.x = bp.x;
    p.y = bp.y;
  }
  if (s.tick % 20 !== 0) return;
  for (const id of s.entities) {
    if (s.c.inside[id] === undefined) continue;
    const max = maxHpFor(s, id);
    s.c.health[id] = Math.min(max, s.c.health[id] + max * SHELTER_HEAL);
  }
}
