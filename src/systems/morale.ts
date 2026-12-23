import { SIM_DT, alive, type EntityId, type GameState } from '../engine/state';
import { dugIn } from '../engine/stats';
import { DIG } from '../entities/digin';
import { KINDS } from '../entities/types';
import { MORALE, fearless } from '../entities/upgrades';
import { groupMove } from './movement';

/**
 * Morale: units shaken by losses waver, then break and run for home; they
 * recover when the fighting stops, faster near their hero. Pure sim data
 * (`s.c.vet[id].morale`, `.rout`, `.hitAt`).
 */

function heroNear(s: GameState, id: EntityId): boolean {
  const p = s.c.position[id];
  const owner = s.c.owner[id];
  for (const o of s.entities) {
    if (s.c.kind[o] !== 'hero' || s.c.owner[o] !== owner || o === id) continue;
    const q = s.c.position[o];
    if (Math.hypot(q.x - p.x, q.y - p.y) <= MORALE.heroRadius) return true;
  }
  return false;
}

/** Lower (or raise, with a negative amount) a unit's morale, scaled by rank and a nearby hero. */
export function shake(s: GameState, id: EntityId, amount: number): void {
  const v = s.c.vet[id];
  if (!v) return;
  if (amount > 0) {
    amount *= 1 - MORALE.rankResist * v.rank;
    if (heroNear(s, id)) amount *= 0.5;
    if (dugIn(s, id)) amount *= DIG.steady;
  }
  v.morale = Math.max(0, Math.min(MORALE.max, v.morale - amount));
  if (v.morale < MORALE.rout && !v.rout && !fearless(s.c.kind[id])) breakAndRun(s, id);
}

/** The unit breaks: drop its fight and run toward its capital (or away from danger). */
function breakAndRun(s: GameState, id: EntityId): void {
  const v = s.c.vet[id];
  v.rout = MORALE.routTicks;
  const cb = s.c.combat[id];
  if (cb) {
    cb.target = 0;
    cb.amX = -1;
    cb.forced = false;
    cb.passive = true;
  }
  const owner = s.c.owner[id];
  const home = s.entities.find((o) => s.c.owner[o] === owner && s.c.kind[o] === 'capital');
  const p = s.c.position[id];
  let tx = p.x;
  let ty = p.y;
  if (home !== undefined) {
    const h = s.c.position[home];
    const sz = KINDS.capital.size;
    tx = h.x + sz / 2;
    ty = h.y + sz + 1;
  }
  groupMove(s, [id], tx, ty);
}

/** A unit fell: nearby allies lose heart, nearby enemies take heart. */
export function moraleOnDeath(s: GameState, dead: EntityId): void {
  if (KINDS[s.c.kind[dead]].isBuilding) return;
  const p = s.c.position[dead];
  const owner = s.c.owner[dead];
  for (const o of s.entities) {
    if (o === dead || !s.c.vet[o] || s.c.inside[o] !== undefined) continue;
    const q = s.c.position[o];
    if (Math.hypot(q.x - p.x, q.y - p.y) > MORALE.nearby) continue;
    shake(s, o, s.c.owner[o] === owner ? MORALE.allyDeath : -MORALE.enemyDeath);
  }
}

/** Recovery and rallying, once per tick. */
export function moraleSystem(s: GameState): void {
  for (const id of s.entities) {
    const v = s.c.vet[id];
    if (!v || !alive(s, id)) continue;
    if (v.rout > 0) {
      v.rout--;
      if (v.rout === 0) {
        v.morale = Math.max(v.morale, MORALE.rallyAt);
        const cb = s.c.combat[id];
        if (cb) cb.passive = false;
      }
      continue;
    }
    if (s.tick - v.hitAt >= MORALE.calmTicks && v.morale < MORALE.max) {
      const rate = MORALE.recover * (heroNear(s, id) ? 2 : 1);
      v.morale = Math.min(MORALE.max, v.morale + rate * SIM_DT);
    }
  }
}
