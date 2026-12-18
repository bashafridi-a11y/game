import { ResourceKind, SEA_MIN, idx, inBounds, isSailable } from '../engine/map';
import { populationOf, populationWithQueued, type EntityId, type GameState } from '../engine/state';
import { SEA, canAfford, distToEntity, nearestResource, regionLabels, regionSizes } from '../engine/world';
import { FLEET_KINDS, KINDS, unlocked, type EntityKind } from '../entities/types';
import { difficulty } from '../entities/difficulty';
import { applyCommand } from './commands';
import { blockReason, costOf, itemCost } from './production';
import { findSpot } from './ai';

/**
 * The computer's navy: a dock on the home coast, fishing boats on the shoals,
 * and, where the water reaches the enemy, a fleet of warships and siege
 * ships that guards home waters and sails against the enemy's shore. Acts
 * only through Commands, like the rest of the AI.
 */

/** How far from home the AI looks for a coast to build on. */
const COAST_RANGE = 24;
/** How far from the enemy's town their coast may be for a fleet to be worth it. */
const FOE_COAST_RANGE = 20;

function mine(s: GameState, p: number, kind: EntityKind): EntityId[] {
  return s.entities.filter((id) => s.c.owner[id] === p && s.c.kind[id] === kind);
}

/** Nearest sailable tile within `range` of (x, y) on a sea big enough to sail (optionally one particular sea). */
export function coastNear(s: GameState, x: number, y: number, range: number, region = -1): [number, number] | null {
  const lab = regionLabels(s, SEA);
  const sizes = regionSizes(s, SEA);
  let best: [number, number] | null = null;
  let bestD = range;
  for (let ty = Math.floor(y - range); ty <= Math.ceil(y + range); ty++)
    for (let tx = Math.floor(x - range); tx <= Math.ceil(x + range); tx++) {
      if (!inBounds(s.map, tx, ty) || !isSailable(s.map, tx, ty)) continue;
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

export function navyThink(s: GameState, p: number, ctx: NavyContext): void {
  const ai = s.ai[p];
  const lv = difficulty(ai.level);
  const pl = s.players[p];
  const res = pl.resources;
  const { home, workers, saving, foeHome } = ctx;
  const issue = (cmd: Parameters<typeof applyCommand>[1]) => applyCommand(s, cmd);
  const coast = coastNear(s, home[0], home[1], COAST_RANGE);
  if (!coast) return;
  const sea = seaOf(s, coast);
  const docks = mine(s, p, 'dock');
  const ready = docks.filter((d) => s.c.construction[d] === undefined);

  // A dock on the home coast once the town has found its feet.
  if (!docks.length && workers.length >= 9 && canAfford(res, { wood: (costOf('dock', pl.faction).wood ?? 0) + 60 })) {
    const spot = findSpot(s, 'dock', coast[0] + 0.5, coast[1] + 0.5, 1, 7);
    const builder = spot && [...workers].filter((w) => s.c.worker[w].task !== 'build').sort((a, b) => distToEntity(s, spot[0], spot[1], a) - distToEntity(s, spot[0], spot[1], b) || a - b)[0];
    if (spot && builder !== undefined && builder !== null) issue({ type: 'build', player: p, ids: [builder], kind: 'dock', x: spot[0], y: spot[1] });
    return;
  }
  const dock = ready[0];
  if (dock === undefined) return;
  const dp = s.c.position[dock];
  const dc: [number, number] = [dp.x + 1.5, dp.y + 1.5];
  const pr = s.c.production[dock];
  const pop = populationOf(s, p);
  const popQ = populationWithQueued(s, p);
  const queued = (k: EntityKind) => pr.queue.filter((q) => q === k).length;

  // Fishing boats on the shoals near the dock.
  const fishers = mine(s, p, 'fisher');
  const shoals = fishNear(s, dc[0], dc[1], 16, sea);
  const fisherWant = Math.min(shoals, 2 + pl.era, Math.ceil(lv.workers.max / 6));
  if (fishers.length + queued('fisher') < fisherWant && pr.queue.length < 2 && popQ < pop.max && !blockReason(s, dock, 'fisher') && res.wood >= 120) {
    issue({ type: 'train', player: p, ids: [dock], item: 'fisher' });
  }
  for (const f of fishers) {
    if (s.c.worker[f].task !== 'idle') continue;
    const fp = s.c.position[f];
    const t = nearestResource(s, ResourceKind.Fish, fp.x, fp.y, 20, SEA);
    if (t) issue({ type: 'gather', player: p, ids: [f], x: t[0], y: t[1] });
  }

  // A fleet, if this sea reaches the enemy's shore.
  const foeCoast = foeHome && coastNear(s, foeHome[0], foeHome[1], FOE_COAST_RANGE, sea);
  if (!foeCoast || !unlocked('warship', pl.era)) return;
  const ships = s.entities.filter((id) => s.c.owner[id] === p && FLEET_KINDS.includes(s.c.kind[id]));
  const shipWant = Math.min(10, Math.round((2 + pl.era) * lv.waveSize));
  const building = queued('warship') + queued('siegeship');
  if ((!saving || ships.length < 2) && ships.length + building < shipWant && pr.queue.length < 2 && popQ < pop.max - 2) {
    const sieges = ships.filter((id) => s.c.kind[id] === 'siegeship').length + queued('siegeship');
    const item: EntityKind = unlocked('siegeship', pl.era) && sieges * 3 < ships.length ? 'siegeship' : 'warship';
    const cost = itemCost(s, dock, item);
    if (cost && !blockReason(s, dock, item) && res.food >= 100 && res.wood - (cost.wood ?? 0) >= 60) issue({ type: 'train', player: p, ids: [dock], item });
  }
  // Keep the fleet's gear current.
  if (ships.length >= 2 && !pr.queue.length && !blockReason(s, dock, 'refit.naval')) issue({ type: 'train', player: p, ids: [dock], item: 'refit.naval' });

  // Guard home waters: enemy ships near the dock or the fishing grounds.
  const raiders = s.entities.filter((id) => s.c.owner[id] !== p && KINDS[s.c.kind[id]].naval && s.c.inside[id] === undefined && distToEntity(s, dc[0], dc[1], id) < 16);
  if (raiders.length && ships.length) {
    const rp = s.c.position[raiders[0]];
    const free = ships.filter((id) => !s.c.combat[id]?.target);
    if (free.length) issue({ type: 'attackMove', player: p, ids: free, x: rp.x, y: rp.y });
    return;
  }
  // Sail against their coast in waves.
  const idle = ships.filter((id) => !s.c.mover[id] && !s.c.combat[id]?.target);
  if (s.tick >= ai.nextFleet && idle.length >= Math.max(3, Math.round(shipWant * 0.6))) {
    issue({ type: 'attackMove', player: p, ids: idle, x: foeCoast[0] + 0.5, y: foeCoast[1] + 0.5 });
    ai.nextFleet = s.tick + lv.waveGap;
  }
}
