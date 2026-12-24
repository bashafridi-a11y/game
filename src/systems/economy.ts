import { RESOURCE_AMOUNT, ResourceKind, idx, inBounds } from '../engine/map';
import { CARRY_CAP, FISH_CARRY, YARD_BONUS, GATHER_RATE, RESOURCE_NAME } from '../engine/resources';
import { SIM_DT, alive, removeEntity, type EntityId, type GameState, type ResourceName, type WorkerJob } from '../engine/state';
import { distToEntity, distToRect, nearestDropSite, nearestResource, canReach, moveKey, SEA } from '../engine/world';
import { KINDS } from '../entities/types';
import { maxHpFor } from '../engine/stats';
import { factionOf } from '../entities/factions';
import { CARRY_STUDY, GATHER_STUDY, studyAdd, studyMul } from '../entities/studies';
import { decreeMul, decreeSpeed } from '../entities/decrees';
import { orderPath, passFor } from './movement';

/** Within this distance (tiles) of a target's edge counts as "next to it". */
const REACH = 0.85;
const GIVE_UP_TICKS = 20 * 8;
const RESEEK_RADIUS = 8;
/** With nothing of the same kind close by, a gatherer looks this far for any other work. */
const NEW_WORK_RADIUS = 20;
/** It keeps this far (tiles) from enemy buildings its player knows of. */
const ENEMY_BERTH = 10;
/** When choosing what to switch to, each gatherer already on a resource counts as this much of it in store. */
const GATHERER_WORTH = 50;

/** How much a gatherer carries per trip of what it is gathering now. */
export function carryCap(s: GameState, id: EntityId): number {
  if (s.c.kind[id] === 'fisher') return FISH_CARRY;
  const name = RESOURCE_NAME[s.c.worker[id]?.resKind as ResourceKind];
  return CARRY_CAP + (name ? studyAdd(s.players[s.c.owner[id]], CARRY_STUDY[name]) : 0);
}

/** Can this gatherer work this resource? Fishing boats fish; workers do everything on land. */
export function canGather(s: GameState, id: EntityId, kind: ResourceKind): boolean {
  if (!s.c.worker[id] || kind === ResourceKind.None) return false;
  return (s.c.kind[id] === 'fisher') === (kind === ResourceKind.Fish);
}

/** Where a gatherer unloads: fishing boats only at docks. */
function dropFor(s: GameState, id: EntityId) {
  const p = s.c.position[id];
  return nearestDropSite(s, s.c.owner[id], p.x, p.y, s.c.worker[id].carryKind, s.c.kind[id] === 'fisher' ? 'dock' : undefined);
}

export function setIdle(w: WorkerJob): void {
  w.task = 'idle';
  w.stuck = 0;
}

/** A finished farm becomes planted crop tiles; its builders start harvesting. */
function plantFarm(s: GameState, site: EntityId): void {
  const p = s.c.position[site];
  const size = KINDS.farm.size;
  const owner = s.c.owner[site];
  const builders = s.entities.filter((id) => s.c.worker[id]?.task === 'build' && s.c.worker[id].buildId === site);
  removeEntity(s, site);
  for (let y = p.y; y < p.y + size; y++) {
    for (let x = p.x; x < p.x + size; x++) {
      const i = idx(s.map, x, y);
      s.map.resource[i] = ResourceKind.Crop;
      s.map.amount[i] = Math.round(RESOURCE_AMOUNT[ResourceKind.Crop] * factionOf(s.players[owner].faction).cropYield);
    }
  }
  builders.forEach((id, k) => orderGather(s, id, p.x + (k % size), p.y + ((k >> 1) % size)));
}

/** Send a worker to gather the resource on tile (x, y). */
export function orderGather(s: GameState, id: EntityId, x: number, y: number): void {
  const w = s.c.worker[id];
  if (!w || !inBounds(s.map, x, y)) return;
  const kind = s.map.resource[idx(s.map, x, y)] as ResourceKind;
  if (!canGather(s, id, kind)) return;
  w.task = 'gather';
  w.resX = x;
  w.resY = y;
  w.resKind = kind;
  w.stuck = 0;
  // Carrying something else: drop it (lost), as in most classic RTS games.
  if (w.carryKind && w.carryKind !== RESOURCE_NAME[kind]) {
    w.carry = 0;
    w.carryKind = null;
  }
  w.phase = w.carry >= carryCap(s, id) ? 'toDrop' : 'toRes';
  delete s.c.mover[id];
}

/** Can a worker repair this building (own, finished, damaged, not a farm)? */
export function needsRepair(s: GameState, site: EntityId): boolean {
  return alive(s, site) && KINDS[s.c.kind[site]].isBuilding && s.c.construction[site] === undefined && s.c.kind[site] !== 'farm' && s.c.health[site] < maxHpFor(s, site) - 0.5;
}

/** Repair speed relative to construction, and its wood cost as a fraction of the building's wood cost per full repair. */
export const REPAIR = { speed: 0.5, woodCost: 0.5 };

/** Send a carrying worker to drop off at the nearest drop site, then resume its gathering. */
export function orderDropOff(s: GameState, id: EntityId): void {
  const w = s.c.worker[id];
  if (!w || w.carry <= 0) return;
  w.task = 'gather';
  w.phase = 'toDrop';
  w.stuck = 0;
  delete s.c.mover[id];
}

/** Construct a site, or repair a finished damaged building. */
export function orderBuild(s: GameState, id: EntityId, site: EntityId): void {
  const w = s.c.worker[id];
  if (!w || s.c.kind[id] !== 'worker' || (s.c.construction[site] === undefined && !needsRepair(s, site))) return;
  w.task = 'build';
  w.phase = 'toSite';
  w.buildId = site;
  w.stuck = 0;
  delete s.c.mover[id];
}

/**
 * A gatherer whose source ran out (or can't be reached) finds other work by
 * itself: more of the same resource if there is any within a walk, else the
 * resource its player is shortest of. Only tiles the player has explored count.
 * Computer players leave their workers idle instead: their planner reassigns them.
 */
function findNewWork(s: GameState, id: EntityId): void {
  const w = s.c.worker[id];
  const owner = s.c.owner[id];
  const pl = s.players[owner];
  const fog = s.fog[owner];
  if (pl.ai) return setIdle(w);
  const seen = (x: number, y: number) => !fog || fog[idx(s.map, x, y)] > 0;
  const foes = s.entities.filter((e) => {
    if (s.c.owner[e] === owner || !KINDS[s.c.kind[e]].isBuilding) return false;
    const q = s.c.position[e];
    return seen(Math.floor(q.x), Math.floor(q.y));
  });
  const ok = (x: number, y: number) =>
    seen(x, y) && (x !== w.resX || y !== w.resY) && !foes.some((e) => distToEntity(s, x + 0.5, y + 0.5, e) < ENEMY_BERTH);

  const store: Record<ResourceName, number> = { ...pl.resources };
  for (const e of s.entities) {
    const job = s.c.worker[e];
    const name = job?.task === 'gather' && e !== id && s.c.owner[e] === owner ? RESOURCE_NAME[job.resKind as ResourceKind] : undefined;
    if (name) store[name] += GATHERER_WORTH;
  }
  const same = RESOURCE_NAME[w.resKind as ResourceKind];
  const order = (Object.keys(store) as ResourceName[]).sort((a, b) => Number(b === same) - Number(a === same) || store[a] - store[b]);

  const p = s.c.position[id];
  const kinds = (Object.keys(RESOURCE_NAME).map(Number) as ResourceKind[]).filter((k) => canGather(s, id, k));
  for (const name of order) {
    let best: [number, number] | null = null;
    let bestD = Infinity;
    for (const kind of kinds) {
      if (RESOURCE_NAME[kind] !== name) continue;
      const t = nearestResource(s, kind, p.x, p.y, NEW_WORK_RADIUS, moveKey(s, id), ok);
      const d = t ? Math.hypot(t[0] + 0.5 - p.x, t[1] + 0.5 - p.y) : Infinity;
      if (d < bestD) {
        bestD = d;
        best = t;
      }
    }
    if (best) return orderGather(s, id, best[0], best[1]);
  }
  setIdle(w);
}

function pathTo(s: GameState, id: EntityId, x0: number, y0: number, size: number, w: WorkerJob): void {
  if (s.c.mover[id]) return;
  // Walled off (trees, cliffs, buildings): give up now instead of searching the whole map.
  const at = s.c.position[id];
  if (!canReach(s, moveKey(s, id), at.x, at.y, x0, y0, x0 + size, y0 + size)) {
    w.stuck = GIVE_UP_TICKS + 1;
    return;
  }
  if (!orderPath(s, id, { x0, y0, x1: x0 + size, y1: y0 + size, adjacent: true })) {
    // Already beside the footprint (e.g. diagonally) but not within reach: step up to its edge.
    const p = s.c.position[id];
    const cx = Math.max(x0, Math.min(x0 + size, p.x));
    const cy = Math.max(y0, Math.min(y0 + size, p.y));
    const d = Math.hypot(p.x - cx, p.y - cy);
    const tx = d > 0 ? cx + ((p.x - cx) / d) * 0.5 : 0;
    const ty = d > 0 ? cy + ((p.y - cy) / d) * 0.5 : 0;
    if (d > 0 && d < 2 && passFor(s, id)(Math.floor(tx), Math.floor(ty))) {
      s.c.mover[id] = { path: [tx, ty], goalX: tx, goalY: ty, stuckTicks: 0 };
      w.stuck += 4;
    } else w.stuck += 10;
  }
  w.stuck++;
}

/** Builders look this far for another site to work on after finishing one. */
const NEXT_SITE_RADIUS = 7;

function nextSite(s: GameState, owner: number, x: number, y: number): EntityId | 0 {
  let best: EntityId | 0 = 0;
  let bestD = NEXT_SITE_RADIUS;
  for (const id of s.entities) {
    if (s.c.owner[id] !== owner || s.c.construction[id] === undefined) continue;
    const d = distToEntity(s, x, y, id);
    if (d < bestD) {
      bestD = d;
      best = id;
    }
  }
  return best;
}

/** Worker state machines: gather -> carry -> drop off -> repeat; build sites. */
export function economySystem(s: GameState): void {
  for (const id of s.entities) {
    const w = s.c.worker[id];
    if (!w || w.task === 'idle') continue;
    const p = s.c.position[id];
    const owner = s.c.owner[id];

    if (w.task === 'build') {
      const site = w.buildId;
      const repairing = alive(s, site) && s.c.construction[site] === undefined;
      if (!alive(s, site) || (repairing && !needsRepair(s, site))) {
        // Done: move on to the next unfinished site close by (wall lines, town blocks).
        const next = nextSite(s, owner, p.x, p.y);
        if (next) orderBuild(s, id, next);
        else setIdle(w);
        continue;
      }
      if (repairing && distToEntity(s, p.x, p.y, site) <= REACH) {
        delete s.c.mover[id];
        w.phase = 'work';
        w.stuck = 0;
        const def = KINDS[s.c.kind[site]];
        const max = maxHpFor(s, site);
        const heal = Math.min(max - s.c.health[site], (max * REPAIR.speed * SIM_DT) / def.buildTime);
        const wood = ((def.cost.wood ?? 0) * REPAIR.woodCost * heal) / max;
        const res = s.players[owner].resources;
        if (res.wood < wood) {
          setIdle(w); // out of wood
          continue;
        }
        res.wood -= wood;
        s.c.health[site] += heal;
        if (s.c.health[site] >= max - 0.5) setIdle(w);
        continue;
      }
      if (distToEntity(s, p.x, p.y, site) <= REACH) {
        delete s.c.mover[id];
        w.phase = 'work';
        w.stuck = 0;
        const def = KINDS[s.c.kind[site]];
        const work = (SIM_DT * decreeSpeed(s.players[owner].decrees, 'build') * studyMul(s.players[owner], 'construction')) / def.buildTime;
        const done = Math.min(1, s.c.construction[site] + work);
        const max = maxHpFor(s, site);
        // A building being moved keeps the damage it had.
        const moved = !!s.c.moving[site];
        if (!moved) s.c.health[site] = Math.min(max, s.c.health[site] + max * work);
        s.c.construction[site] = done;
        if (done >= 1) {
          delete s.c.construction[site];
          delete s.c.moving[site];
          if (!moved) s.c.health[site] = max;
          if (s.c.kind[site] === 'farm') plantFarm(s, site);
          else {
            const next = nextSite(s, owner, p.x, p.y);
            if (next) orderBuild(s, id, next);
            else setIdle(w);
          }
        }
      } else {
        const sp = s.c.position[site];
        pathTo(s, id, sp.x, sp.y, KINDS[s.c.kind[site]].size, w);
        if (w.stuck > GIVE_UP_TICKS) setIdle(w);
      }
      continue;
    }

    // Gathering.
    if (w.phase === 'toDrop') {
      const drop = dropFor(s, id);
      if (drop === null) {
        setIdle(w);
        continue;
      }
      if (distToEntity(s, p.x, p.y, drop) <= REACH) {
        delete s.c.mover[id];
        if (w.carryKind) s.players[owner].resources[w.carryKind] += w.carry * (KINDS[s.c.kind[drop]].accepts ? YARD_BONUS : 1);
        w.carry = 0;
        w.stuck = 0;
        w.phase = 'toRes';
      } else {
        const dp = s.c.position[drop];
        pathTo(s, id, dp.x, dp.y, KINDS[s.c.kind[drop]].size, w);
        if (w.stuck > GIVE_UP_TICKS) setIdle(w);
      }
      continue;
    }

    const i = idx(s.map, w.resX, w.resY);
    const kind = s.map.resource[i] as ResourceKind;
    if (kind === ResourceKind.None || s.map.amount[i] === 0) {
      // Depleted: look for more of the same nearby.
      const next = nearestResource(s, w.resKind as ResourceKind, w.resX + 0.5, w.resY + 0.5, RESEEK_RADIUS, s.c.kind[id] === 'fisher' ? SEA : -1);
      if (next) {
        w.resX = next[0];
        w.resY = next[1];
        w.phase = 'toRes';
      } else if (w.carry > 0) w.phase = 'toDrop';
      else findNewWork(s, id);
      continue;
    }
    const name = RESOURCE_NAME[kind]!;
    if (distToRect(p.x, p.y, w.resX, w.resY, 1, 1) <= REACH) {
      delete s.c.mover[id];
      w.phase = 'work';
      w.stuck = 0;
      if (w.carryKind !== name) {
        w.carryKind = name;
        w.carry = 0;
      }
      w.work += GATHER_RATE[name] * (factionOf(s.players[owner].faction).gather[name] ?? 1) * decreeMul(s.players[owner].decrees, 'gather', name) * studyMul(s.players[owner], kind === ResourceKind.Fish ? 'nets' : GATHER_STUDY[name]) * SIM_DT;
      while (w.work >= 1 && s.map.amount[i] > 0) {
        w.work -= 1;
        w.carry += 1;
        s.map.amount[i] -= 1;
      }
      if (s.map.amount[i] === 0) {
        s.map.resource[i] = ResourceKind.None;
        // Keep carryKind so the re-seek finds the same resource type.
      }
      if (w.carry >= carryCap(s, id)) w.phase = 'toDrop';
    } else {
      w.phase = 'toRes';
      pathTo(s, id, w.resX, w.resY, 1, w);
      if (w.stuck > GIVE_UP_TICKS) {
        // Can't reach this tile (crowded or walled off): try another nearby.
        const next = nearestResource(s, kind, p.x, p.y, RESEEK_RADIUS, moveKey(s, id));
        if (next && (next[0] !== w.resX || next[1] !== w.resY)) {
          w.resX = next[0];
          w.resY = next[1];
          w.stuck = 0;
        } else if (w.carry > 0) {
          w.phase = 'toDrop'; // bring the load home first
          w.stuck = 0;
        } else findNewWork(s, id);
      }
    }
  }
}
