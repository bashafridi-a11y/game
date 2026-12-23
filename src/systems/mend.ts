import { inBounds } from '../engine/map';
import { SIM_DT, alive, say, type EntityId, type GameState, type ResourceName } from '../engine/state';
import { maxHpFor, unitEra } from '../engine/stats';
import { canReach, distToEntity, moveKey } from '../engine/world';
import { studyMul } from '../entities/studies';
import { KINDS, motorised } from '../entities/types';
import { groupMove, orderPath, passFor } from './movement';
import { costOf } from './production';

/**
 * The repair workshop. Damaged machines sent to one (the `mend` command) drive
 * to a parking place beside it, a few at a time are put right for part of what
 * they cost to build, and the rest wait their turn. State is `s.c.mend[id]`.
 */
export const MEND = {
  /** Machines one workshop works on at the same time. */
  bays: 4,
  /** Share of full health put back each second. */
  rate: 0.05,
  /** Price of mending from nothing to full health, as a share of the machine's own cost. */
  cost: 0.35,
};

/** Reach (tiles from the walls) of the workshop's crew. */
const REACH = 2;
/** A machine with no way to the workshop looks again only this often (ticks), and gives up after a few tries. */
const RETRY_EVERY = 40;
const TRIES = 5;

/** Is this a machine of the player's own that has something to repair? */
export function canMend(s: GameState, id: EntityId): boolean {
  return alive(s, id) && motorised(s.c.kind[id], unitEra(s.players[s.c.owner[id]], s.c.kind[id])) && s.c.inside[id] === undefined && s.c.health[id] < maxHpFor(s, id) - 0.5;
}

/** A finished repair workshop of this player? */
export function isRepairShop(s: GameState, id: EntityId, player: number): boolean {
  return s.c.kind[id] === 'repairshop' && s.c.owner[id] === player && s.c.construction[id] === undefined;
}

/** Machines sent to a workshop, whether on the way, waiting or under repair. */
export function mendingAt(s: GameState, shop: EntityId): EntityId[] {
  return s.entities.filter((id) => s.c.mend[id]?.shop === shop);
}

/** The workshop a machine should drive to: near, but not the one with a long queue. */
export function bestShop(s: GameState, id: EntityId): EntityId | null {
  const p = s.c.position[id];
  let best: EntityId | null = null;
  let bestD = Infinity;
  for (const b of s.entities) {
    if (!isRepairShop(s, b, s.c.owner[id])) continue;
    const at = s.c.position[b];
    const size = KINDS.repairshop.size;
    if (!canReach(s, moveKey(s, id), p.x, p.y, at.x, at.y, at.x + size, at.y + size)) continue;
    const queue = Math.max(0, mendingAt(s, b).filter((o) => o !== id).length + 1 - MEND.bays);
    const d = distToEntity(s, p.x, p.y, b) + queue * 6;
    if (d < bestD) {
      bestD = d;
      best = b;
    }
  }
  return best;
}

/** What a unit at the workshop is waiting for or having done to it. */
export type MendState = 'coming' | 'waiting' | 'broke' | 'mending';
export function mendState(s: GameState, id: EntityId): MendState | null {
  const m = s.c.mend[id];
  if (!m) return null;
  if (m.since >= 0) return m.broke ? 'broke' : 'mending';
  return atShop(s, id, m.shop) && !s.c.mover[id] ? 'waiting' : 'coming';
}

function atShop(s: GameState, id: EntityId, shop: EntityId): boolean {
  const p = s.c.position[id];
  return distToEntity(s, p.x, p.y, shop) <= REACH;
}

/** Send a machine to a workshop. The caller has cleared its other orders. */
export function orderMend(s: GameState, id: EntityId, shop: EntityId): void {
  s.c.mend[id] = { shop, since: -1, tries: 0 };
  park(s, id);
}

/** Drive to a free place along the walls, the open front (+x and +y sides) first. */
function park(s: GameState, id: EntityId): void {
  const m = s.c.mend[id];
  const b = s.c.position[m.shop];
  const size = KINDS[s.c.kind[m.shop]].size;
  const p = s.c.position[id];
  const open = passFor(s, id);
  const key = moveKey(s, id);
  // Places others stand on or are heading for.
  const taken: Array<[number, number]> = [];
  for (const o of s.entities) {
    if (o === id || KINDS[s.c.kind[o]].speed <= 0 || KINDS[s.c.kind[o]].flying || s.c.inside[o] !== undefined) continue;
    const mv = s.c.mover[o];
    if (mv && s.c.mend[o]) taken.push([mv.goalX, mv.goalY]);
    else if (!mv) taken.push([s.c.position[o].x, s.c.position[o].y]);
  }
  let spot: [number, number] | null = null;
  let best = Infinity;
  for (let ty = b.y - 2; ty < b.y + size + 2; ty++)
    for (let tx = b.x - 2; tx < b.x + size + 2; tx++) {
      if (!inBounds(s.map, tx, ty) || !open(tx, ty) || !canReach(s, key, p.x, p.y, tx, ty, tx + 1, ty + 1)) continue;
      const [cx, cy] = [tx + 0.5, ty + 0.5];
      const ring = distToEntity(s, cx, cy, m.shop);
      if (ring > REACH - 0.3) continue;
      const crowd = taken.reduce((n, [x, y]) => n + Math.max(0, 1.2 - Math.hypot(x - cx, y - cy)), 0);
      const front = tx >= b.x + size || ty >= b.y + size ? 0 : 3;
      const score = Math.hypot(cx - p.x, cy - p.y) * 0.5 + ring * 1.5 + front + crowd * 12;
      if (score < best) {
        best = score;
        spot = [tx, ty];
      }
    }
  const going = spot && orderPath(s, id, { x0: spot[0], y0: spot[1], x1: spot[0] + 1, y1: spot[1] + 1, adjacent: false }, spot[0] + 0.5, spot[1] + 0.5);
  if (!going && ++m.tries >= TRIES) delete s.c.mend[id];
}

export function mendSystem(s: GameState): void {
  const busy = new Map<EntityId, number>();
  for (const id of s.entities) {
    const m = s.c.mend[id];
    if (!m) continue;
    if (!isRepairShop(s, m.shop, s.c.owner[id])) {
      delete s.c.mend[id];
      continue;
    }
    // Pushed away or running for its life: it has to come back first.
    if (m.since >= 0 && (s.c.vet[id]?.rout > 0 || !atShop(s, id, m.shop))) m.since = -1;
    if (m.since >= 0) busy.set(m.shop, (busy.get(m.shop) ?? 0) + 1);
  }
  for (const id of s.entities) {
    const m = s.c.mend[id];
    if (!m || s.c.vet[id]?.rout > 0) continue;
    // Mended on the way (a healer, or a rank earned): nothing left to do.
    if (!canMend(s, id)) {
      leave(s, id, m.shop);
      continue;
    }
    if (m.since < 0) {
      if (s.c.mover[id]) continue;
      if (!atShop(s, id, m.shop)) {
        if (m.tries === 0 || (s.tick + id) % RETRY_EVERY === 0) park(s, id);
        continue;
      }
      const n = busy.get(m.shop) ?? 0;
      if (n >= MEND.bays) continue;
      busy.set(m.shop, n + 1);
      m.since = s.tick;
      m.tries = 0;
    }
    const pl = s.players[s.c.owner[id]];
    const max = maxHpFor(s, id);
    const fix = Math.min(max - s.c.health[id], max * MEND.rate * studyMul(pl, 'overhaul') * SIM_DT);
    const cost = costOf(s.c.kind[id], pl.faction);
    const names = Object.keys(cost) as ResourceName[];
    const share = (MEND.cost * fix) / max;
    if (names.some((r) => pl.resources[r] < cost[r]! * share)) {
      m.broke = true;
      continue;
    }
    delete m.broke;
    for (const r of names) pl.resources[r] -= cost[r]! * share;
    s.c.health[id] += fix;
    if (!canMend(s, id)) {
      s.c.health[id] = max;
      leave(s, id, m.shop);
    }
  }
}

/** Good as new: off to the workshop's flag if it has one, else it stays where it stands (the next one parks beside it). */
function leave(s: GameState, id: EntityId, shop: EntityId): void {
  const served = s.c.mend[id].since >= 0;
  delete s.c.mend[id];
  const pr = s.c.production[shop];
  if (served && pr && pr.rallyX >= 0) groupMove(s, [id], pr.rallyX, pr.rallyY);
  if (served && !mendingAt(s, shop).length) say(s, -1, s.c.owner[id], 'Repairs finished at the workshop.');
}
