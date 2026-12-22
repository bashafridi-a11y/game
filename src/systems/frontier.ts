import { maxHpFor } from '../engine/stats';
import { SIM_HZ, say, spawn, type EntityId, type GameState } from '../engine/state';
import { CACHES, CLAIM_TIME, MEND_REST, WAYSTONES, WAYSTONE_RADIUS } from '../entities/frontier';
import { KINDS } from '../entities/types';

/** Runs twice a second. */
const EVERY = 10;
const DT = EVERY / SIM_HZ;
/** A unit this close opens a cache. */
const CACHE_REACH = 1.3;

/** Soldiers on their feet can claim ground: not workers, healers, ships, aircraft or anyone fleeing or sheltered. */
export function canClaim(s: GameState, id: EntityId): boolean {
  const d = KINDS[s.c.kind[id]];
  return !d.isBuilding && !!d.attack && !d.heal && !d.flying && !d.naval && !s.c.worker[id] && s.c.inside[id] === undefined && !(s.c.vet[id]?.rout > 0);
}

/** Waystones change hands, pay their holders and mend their soldiers; caches go to whoever gets there first. */
export function frontierSystem(s: GameState): void {
  const f = s.frontier;
  if (!f || s.tick % EVERY !== 0) return;
  const walkers: EntityId[] = [];
  for (const id of s.entities) {
    const d = KINDS[s.c.kind[id]];
    if (!d.isBuilding && !d.flying && !d.naval && s.c.inside[id] === undefined) walkers.push(id);
  }

  for (const c of [...f.caches]) {
    const finder = walkers.find((id) => Math.hypot(s.c.position[id].x - c.x, s.c.position[id].y - c.y) <= CACHE_REACH);
    if (finder === undefined) continue;
    f.caches.splice(f.caches.indexOf(c), 1);
    const def = CACHES[c.kind];
    const p = s.c.owner[finder];
    const res = s.players[p].resources;
    for (const k of Object.keys(def.grant ?? {}) as Array<keyof typeof res>) res[k] += def.grant![k]!;
    for (let k = 0; k < (def.soldiers ?? 0); k++) spawn(s, k % 2 ? 'ranged' : 'melee', p, c.x + (k % 2 ? 0.35 : -0.35), c.y);
    say(s, -1, p, def.found);
  }

  const soldiers = walkers.filter((id) => canClaim(s, id));
  for (const w of f.stones) {
    const def = WAYSTONES.find((d) => d.id === w.id)!;
    const here = new Set<number>();
    for (const id of soldiers) if (Math.hypot(s.c.position[id].x - w.x, s.c.position[id].y - w.y) <= WAYSTONE_RADIUS) here.add(s.c.owner[id]);
    w.contested = here.size > 1;
    const step = DT / CLAIM_TIME;
    if (here.size === 1) {
      const p = [...here][0];
      if (w.side === p) w.hold = Math.min(1, w.hold + step);
      else {
        w.hold -= step;
        if (w.hold <= 0) {
          if (w.owner >= 0) {
            say(s, -1, w.owner, `The ${def.name} is lost!`);
            w.owner = -1;
          }
          w.side = p;
          w.hold = 0;
        }
      }
      if (w.hold >= 1 && w.owner !== p) {
        w.owner = p;
        say(s, -1, p, `The ${def.name} is yours: ${def.text}.`);
        for (const o of s.players) if (o.id !== p) say(s, -1, o.id, `${s.players[p].name} has claimed the ${def.name}.`);
      }
    } else if (!here.size && w.owner < 0) w.hold = Math.max(0, w.hold - step / 2); // a half-made claim fades
    else if (!here.size) w.hold = Math.min(1, w.hold + step / 2); // a held stone recovers
    const pl = s.players[w.owner];
    if (!pl || pl.defeated) continue;
    for (const k of Object.keys(def.income) as Array<keyof typeof def.income>) pl.resources[k] += def.income[k]! * DT;
    if (!def.mend) continue;
    for (const id of soldiers) {
      if (s.c.owner[id] !== w.owner || s.tick - (s.c.vet[id]?.hitAt ?? -1e9) < MEND_REST * SIM_HZ) continue;
      const max = maxHpFor(s, id);
      if (s.c.health[id] < max) s.c.health[id] = Math.min(max, s.c.health[id] + max * def.mend * DT);
    }
  }
}
