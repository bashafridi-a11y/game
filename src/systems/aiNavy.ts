import { coastRange, ResourceKind, SEA_MIN, idx, isSailable } from '../engine/map';
import { populationOf, populationWithQueued, type EntityId, type GameState, type Resources } from '../engine/state';
import { SEA, canAfford, distToEntity, nearestResource, regionLabels, regionSizes } from '../engine/world';
import { hiddenFrom } from '../engine/depth';
import { maxHpFor } from '../engine/stats';
import { available, kindLock } from './unlocks';
import { FLEET_KINDS, KINDS, unlocked, type EntityKind, type ProductionItem } from '../entities/types';
import { difficulty } from '../entities/difficulty';
import { applyCommand } from './commands';
import { blockReason, costOf, hasNeeds, itemCost } from './production';
import { findSpot } from './ai';

/**
 * The computer's navy: a dock on the home coast, fishing boats on the shoals,
 * and, where the water reaches the enemy, a fleet of warships and siege
 * ships that guards home waters and sails against the enemy's shore. Acts
 * only through Commands, like the rest of the AI.
 */

/** How far from home the AI looks for a coast to build on. */
const COAST_RANGE = coastRange;
/** How far from the enemy's town their coast may be for a fleet to be worth it. */
const FOE_COAST_RANGE = (size: number) => coastRange(size) - 4;

function mine(s: GameState, p: number, kind: EntityKind): EntityId[] {
  return s.entities.filter((id) => s.c.owner[id] === p && s.c.kind[id] === kind);
}

/** Nearest sailable tile within `range` of (x, y) on a sea big enough to sail (optionally one particular sea). */
export function coastNear(s: GameState, x: number, y: number, range: number, region = -1): [number, number] | null {
  const lab = regionLabels(s, SEA);
  const sizes = regionSizes(s, SEA);
  let best: [number, number] | null = null;
  let bestD = range;
  for (let ty = Math.max(0, Math.floor(y - range)); ty <= Math.min(s.map.height - 1, Math.ceil(y + range)); ty++)
    for (let tx = Math.max(0, Math.floor(x - range)); tx <= Math.min(s.map.width - 1, Math.ceil(x + range)); tx++) {
      if (Math.abs(ty + 0.5 - y) >= bestD) break;
      if (Math.abs(tx + 0.5 - x) >= bestD || !isSailable(s.map, tx, ty)) continue;
      const r = lab[idx(s.map, tx, ty)];
      if (sizes[r] < SEA_MIN || (region >= 0 && r !== region)) continue;
      const d = Math.hypot(tx + 0.5 - x, ty + 0.5 - y);
      if (d < bestD) {
        bestD = d;
        best = [tx, ty];
      }
    }
  return best;
}

function seaOf(s: GameState, t: [number, number]): number {
  return regionLabels(s, SEA)[idx(s.map, t[0], t[1])];
}

function fishNear(s: GameState, x: number, y: number, r: number, region: number): number {
  const lab = regionLabels(s, SEA);
  let n = 0;
  for (let ty = Math.max(0, Math.floor(y - r)); ty < Math.min(s.map.height, y + r); ty++)
    for (let tx = Math.max(0, Math.floor(x - r)); tx < Math.min(s.map.width, x + r); tx++) {
      const i = idx(s.map, tx, ty);
      if (s.map.resource[i] === ResourceKind.Fish && s.map.amount[i] > 0 && lab[i] === region) n++;
    }
  return n;
}

export interface NavyContext {
  home: [number, number];
  /** Land workers not out scouting. */
  workers: EntityId[];
  /** Saving up for the next era. */
  saving: boolean;
  foeHome: [number, number] | null;
}

/** Fleet the AI aims for once the steel navies open, as shares of its fighting ships. */
const FLEET_MIX: Array<[EntityKind, number]> = [['destroyer', 0.25], ['submarine', 0.25], ['missileship', 0.15], ['siegeship', 0.15], ['warship', 0.2]];
/** Aeroplanes a carrier should have flying from it. */
const CARRIER_WING: Array<[EntityKind & ProductionItem, number]> = [['fighter', 2], ['bomber', 2]];
/** How far from the carrier its bombers look for work. */
const CARRIER_REACH = 15;

/** The kind of ship this fleet is shortest of. */
export function nextShip(era: number, have: (k: EntityKind) => number, total: number, subsAbout: boolean, can: (k: EntityKind) => boolean = () => true): EntityKind {
  if (era < 5) return unlocked('siegeship', era) && can('siegeship') && have('siegeship') * 3 < total ? 'siegeship' : 'warship';
  let best: EntityKind = 'warship';
  let most = -Infinity;
  for (const [k, share] of FLEET_MIX) {
    if (!unlocked(k, era) || !can(k)) continue;
    // Something of theirs is lurking below: hunters first.
    const want = (total + 1) * share * (k === 'destroyer' && subsAbout ? 2 : 1);
    if (want - have(k) > most) {
      most = want - have(k);
      best = k;
    }
  }
  return best;
}

/** Runs the navy for one think; returns the price of the ship it is saving for, if any. */
export function navyThink(s: GameState, p: number, ctx: NavyContext): Partial<Resources> | null {
  const ai = s.ai[p];
  const lv = difficulty(ai.level);
  const pl = s.players[p];
  const res = pl.resources;
  const { home, workers, saving, foeHome } = ctx;
  const issue = (cmd: Parameters<typeof applyCommand>[1]) => applyCommand(s, cmd);
  const coast = coastNear(s, home[0], home[1], COAST_RANGE(s.map.width));
  if (!coast) return null;
  const sea = seaOf(s, coast);
  const docks = mine(s, p, 'dock');
  const ready = docks.filter((d) => s.c.construction[d] === undefined);

  // A dock on the home coast once the town has found its feet.
  if (!docks.length && workers.length >= 9 && canAfford(res, { wood: (costOf('dock', pl.faction).wood ?? 0) + 60 })) {
    const spot = findSpot(s, 'dock', coast[0] + 0.5, coast[1] + 0.5, 1, 14);
    const builder = spot && [...workers].filter((w) => s.c.worker[w].task !== 'build').sort((a, b) => distToEntity(s, spot[0], spot[1], a) - distToEntity(s, spot[0], spot[1], b) || a - b)[0];
    if (spot && builder !== undefined && builder !== null) issue({ type: 'build', player: p, ids: [builder], kind: 'dock', x: spot[0], y: spot[1] });
    return null;
  }
  const dock = ready[0];
  if (dock === undefined) return null;
  const dp = s.c.position[dock];
  const dc: [number, number] = [dp.x + 1.5, dp.y + 1.5];
  const pr = s.c.production[dock];
  const pop = populationOf(s, p);
  const popQ = populationWithQueued(s, p);
  const queued = (k: EntityKind) => pr.queue.filter((q) => q === k).length;

  // Enemy ships near the dock or the fishing grounds.
  const raiders = s.entities.filter((id) => s.c.owner[id] !== p && KINDS[s.c.kind[id]].naval && s.c.inside[id] === undefined && !hiddenFrom(s, id, p) && distToEntity(s, dc[0], dc[1], id) < 16);

  // Fishing boats on the shoals near the dock, but not into the guns of a blockade.
  const fishers = mine(s, p, 'fisher');
  const shoals = fishNear(s, dc[0], dc[1], 16, sea);
  const fisherWant = Math.min(shoals, 2 + pl.era, Math.ceil(lv.workers.max / 6));
  if (!raiders.length && fishers.length + queued('fisher') < fisherWant && pr.queue.length < 2 && popQ < pop.max && !blockReason(s, dock, 'fisher') && res.wood >= 120) {
    issue({ type: 'train', player: p, ids: [dock], item: 'fisher' });
  }
  for (const f of fishers) {
    if (s.c.worker[f].task !== 'idle') continue;
    const fp = s.c.position[f];
    const t = nearestResource(s, ResourceKind.Fish, fp.x, fp.y, 20, SEA);
    if (t) issue({ type: 'gather', player: p, ids: [f], x: t[0], y: t[1] });
  }

  // A fleet, if this sea reaches the enemy's shore.
  const foeCoast = foeHome && coastNear(s, foeHome[0], foeHome[1], FOE_COAST_RANGE(s.map.width), sea);
  if (!foeCoast || !available(s, p, 'warship')) return null;
  const ships = s.entities.filter((id) => s.c.owner[id] === p && FLEET_KINDS.includes(s.c.kind[id]));
  const shipWant = Math.min(10, Math.round((2 + pl.era) * lv.waveSize));
  const building = FLEET_KINDS.reduce((n, k) => n + queued(k), 0);
  const have = (k: EntityKind) => ships.filter((id) => s.c.kind[id] === k).length + queued(k);
  // Enemy submarines heard lately.
  const subsAbout = s.entities.some((id) => s.c.owner[id] !== p && (s.c.sub[id]?.seen[p] ?? 0) > s.tick - 90 * 20);
  const carriers = mine(s, p, 'carrier');
  // One carrier, once there is a fleet to screen it; the next ship waits while its price is put by.
  let wish: Partial<Resources> | null = null;
  const wantCarrier = !saving && lv.research !== 'none' && available(s, p, 'carrier') && hasNeeds(s, p, 'carrier') && !carriers.length && !queued('carrier') && ships.length >= 3 && popQ < pop.max - 6;
  if (wantCarrier && pr.queue.length < 2) {
    const cost = itemCost(s, dock, 'carrier')!;
    wish = cost;
    if (!blockReason(s, dock, 'carrier') && res.wood - (cost.wood ?? 0) >= 60) issue({ type: 'train', player: p, ids: [dock], item: 'carrier' });
  }
  for (const c of carriers) flyCarrier(s, p, c, saving);
  if (!wantCarrier && (!saving || ships.length < 2) && ships.length + building < shipWant && pr.queue.length < 2 && popQ < pop.max - 2) {
    const item = nextShip(pl.era, have, ships.length + building, subsAbout, (k) => hasNeeds(s, p, k) && !kindLock(s, k));
    const cost = itemCost(s, dock, item);
    if (cost) wish = cost;
    if (cost && !blockReason(s, dock, item) && res.food >= 100 && res.wood - (cost.wood ?? 0) >= 60) issue({ type: 'train', player: p, ids: [dock], item });
  }
  // Keep the fleet's gear current.

  // Guard home waters.
  if (raiders.length && ships.length) {
    const rp = s.c.position[raiders[0]];
    const free = ships.filter((id) => !s.c.combat[id]?.target);
    if (free.length) issue({ type: 'attackMove', player: p, ids: free, x: rp.x, y: rp.y });
    return wish;
  }
  // Sail against their coast in waves.
  const idle = ships.filter((id) => !s.c.mover[id] && !s.c.combat[id]?.target);
  if (s.tick >= ai.nextFleet && idle.length >= Math.max(3, Math.round(shipWant * 0.6))) {
    issue({ type: 'attackMove', player: p, ids: idle, x: foeCoast[0] + 0.5, y: foeCoast[1] + 0.5 });
    ai.nextFleet = s.tick + lv.waveGap;
    // The carrier lies off, well short of their guns.
    const dx = home[0] - foeCoast[0];
    const dy = home[1] - foeCoast[1];
    const back = Math.min(1, CARRIER_STAND_OFF / (Math.hypot(dx, dy) || 1));
    const berth = coastNear(s, foeCoast[0] + dx * back, foeCoast[1] + dy * back, 8, sea);
    const free = carriers.filter((id) => !s.c.mover[id] && s.c.health[id] > maxHpFor(s, id) * 0.6);
    if (berth && free.length) issue({ type: 'move', player: p, ids: free, x: berth[0] + 0.5, y: berth[1] + 0.5 });
  }
  // A badly hurt carrier, or one without a fleet, comes home.
  const lost = carriers.filter((id) => !s.c.mover[id] && (s.c.health[id] < maxHpFor(s, id) * 0.5 || ships.length < 2) && distToEntity(s, dc[0], dc[1], id) > 8);
  if (lost.length) issue({ type: 'move', player: p, ids: lost, x: coast[0] + 0.5, y: coast[1] + 0.5 });
  return wish;
}

/** How far short of the enemy's coast the carrier stops. */
const CARRIER_STAND_OFF = 11;

/** Keep a carrier's wing up to strength and send its bombers at known enemy buildings within reach. */
function flyCarrier(s: GameState, p: number, ship: EntityId, saving: boolean): void {
  const wing = s.entities.filter((id) => s.c.base[id] === ship);
  const pr = s.c.production[ship];
  if (!saving && !pr.queue.length)
    for (const [k, n] of CARRIER_WING) {
      if (wing.filter((id) => s.c.kind[id] === k).length >= n || blockReason(s, ship, k)) continue;
      applyCommand(s, { type: 'train', player: p, ids: [ship], item: k });
      break;
    }
  const idle = wing.filter((id) => s.c.kind[id] === 'bomber' && !s.c.combat[id].target && s.c.health[id] >= maxHpFor(s, id) * 0.7);
  if (!idle.length) return;
  const at = s.c.position[ship];
  let best = 0;
  let bestD = CARRIER_REACH;
  for (const id of s.entities) {
    const def = KINDS[s.c.kind[id]];
    if (s.c.owner[id] === p || !def.isBuilding || def.fortification || s.c.kind[id] === 'farm') continue;
    const pos = s.c.position[id];
    if (!s.fog[p]?.[idx(s.map, Math.floor(pos.x + def.size / 2), Math.floor(pos.y + def.size / 2))]) continue;
    const d = distToEntity(s, at.x, at.y, id);
    if (d < bestD) {
      bestD = d;
      best = id;
    }
  }
  if (best) applyCommand(s, { type: 'attack', player: p, ids: idle, target: best });
}
