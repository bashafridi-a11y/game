import type { Command } from '../engine/commands';
import { baysFree } from './airport';
import { ResourceKind, idx, inBounds, isPassable } from '../engine/map';
import { RESOURCE_NAME } from '../engine/resources';
import { defOf, garrisonOf, populationOf, populationWithQueued, say, type EntityId, type GameState, type ResourceName, type Resources } from '../engine/state';
import { canAfford, canPlace, canReach, nearestDropSite, nearestResource, distToEntity, longerRoad } from '../engine/world';
import { isStronghold } from '../entities/defences';
import { ERAS } from '../entities/eras';
import { BASE_TILES } from '../entities/maptypes';
import { available, nextEra } from './unlocks';
import { ARMY_KINDS, WING_KINDS, COUNTERS, KINDS, isSiege, motorised, isUnitItem, kindDef as kindDefOf, unlocked, type EntityKind, type ProductionItem, type UnitRole } from '../entities/types';
import { factionOf } from '../entities/factions';
import { blockReason, costOf, itemCost } from './production';
import { isTech, isResearch, lineOf, parseTech, researchAt } from '../entities/upgrades';
import { isStudy, studiesAt } from '../entities/studies';
import { applyCommand } from './commands';
import { canDigIn } from './digin';
import { canMend, isRepairShop } from './mend';
import { difficulty } from '../entities/difficulty';
import { cooldownTicks, damageFor, levelOf, maxHpFor, rangeFor, unitEra } from '../engine/stats';
import { navyThink } from './aiNavy';
import { airThink } from './aiAir';
import { decreeOffer } from './decrees';
import { canClaim } from './frontier';
import { MARKET, TRADE_GOODS } from '../entities/trade';
import { isMarket, tradeYield } from './trade';

/**
 * Computer opponent. Runs inside the deterministic simulation and acts only
 * by issuing the same Commands a human would. How often it thinks and how
 * well it plays come from its difficulty (entities/difficulty.ts).
 */
/** Soldiers a side wants before it sets money aside for aircraft. */
const AIR_GUARD = 10;
/** Enough to pay for either of two things. */
function dearer(a: Partial<Resources> | null, b: Partial<Resources> | null): Partial<Resources> {
  const out: Partial<Resources> = {};
  for (const r of ['food', 'wood', 'gold', 'stone'] as const) {
    const n = Math.max(a?.[r] ?? 0, b?.[r] ?? 0);
    if (n) out[r] = n;
  }
  return out;
}
/** Workers shelter at most this long per raid, and the bell rests this long between raids. */
const BELL_MAX = 20 * 30;
const BELL_COOLDOWN = 20 * 60;
const SPLIT: Record<ResourceName, number> = { food: 0.48, wood: 0.3, gold: 0.14, stone: 0.08 };
const KIND_OF: Record<ResourceName, ResourceKind[]> = {
  food: [ResourceKind.Berries, ResourceKind.Crop],
  wood: [ResourceKind.Tree],
  gold: [ResourceKind.Gold],
  stone: [ResourceKind.Stone],
};

function mine(s: GameState, p: number, kind?: EntityKind): EntityId[] {
  return s.entities.filter((id) => s.c.owner[id] === p && (!kind || s.c.kind[id] === kind));
}

function center(s: GameState, id: EntityId): [number, number] {
  const p = s.c.position[id];
  const d = KINDS[s.c.kind[id]];
  return d.isBuilding ? [p.x + d.size / 2, p.y + d.size / 2] : [p.x, p.y];
}

/**
 * Would a building here keep the land around it connected? The free tiles
 * touching its footprint must still reach each other by a short detour, so
 * a town never plugs the only gap in a forest or between a lake and a cliff
 * (which would wall its own people in, or keep every army out for good).
 */
export function keepsPaths(s: GameState, kind: EntityKind, x: number, y: number): boolean {
  const size = KINDS[kind].size;
  const m = s.map;
  const R = 10;
  const x0 = Math.max(0, x - R);
  const y0 = Math.max(0, y - R);
  const x1 = Math.min(m.width - 1, x + size - 1 + R);
  const y1 = Math.min(m.height - 1, y + size - 1 + R);
  const w = x1 - x0 + 1;
  const open = (tx: number, ty: number) => !(tx >= x && tx < x + size && ty >= y && ty < y + size) && isPassable(m, tx, ty);
  const ring: number[] = [];
  for (let ty = y - 1; ty <= y + size; ty++)
    for (let tx = x - 1; tx <= x + size; tx++) {
      if (tx >= x && tx < x + size && ty >= y && ty < y + size) continue;
      if (inBounds(m, tx, ty) && open(tx, ty)) ring.push((ty - y0) * w + (tx - x0));
    }
  if (ring.length <= 1) return ring.length === 1;
  const seen = new Uint8Array(w * (y1 - y0 + 1));
  const stack = [ring[0]];
  seen[ring[0]] = 1;
  while (stack.length) {
    const cur = stack.pop()!;
    const cx = (cur % w) + x0;
    const cy = Math.floor(cur / w) + y0;
    for (const [nx, ny] of [[cx + 1, cy], [cx - 1, cy], [cx, cy + 1], [cx, cy - 1]]) {
      if (nx < x0 || ny < y0 || nx > x1 || ny > y1) continue;
      const j = (ny - y0) * w + (nx - x0);
      if (!seen[j] && open(nx, ny)) {
        seen[j] = 1;
        stack.push(j);
      }
    }
  }
  return ring.every((i) => seen[i]);
}

/** Free spot for a building near (cx, cy), keeping a one-tile walkway around it. With `from`, only ground that builder can walk to. */
export function findSpot(s: GameState, kind: EntityKind, cx: number, cy: number, minR: number, maxR: number, from?: EntityId): [number, number] | null {
  const size = KINDS[kind].size;
  for (let r = minR; r <= maxR; r++) {
    for (let k = 0; k < r * 8; k++) {
      // Walk the ring deterministically, starting from a different side each radius.
      const side = Math.floor(k / (r * 2));
      const t = (k % (r * 2)) - r;
      const [dx, dy] = side === 0 ? [t, -r] : side === 1 ? [r, t] : side === 2 ? [-t, r] : [-r, -t];
      const x = Math.floor(cx + dx - size / 2);
      const y = Math.floor(cy + dy - size / 2);
      if (!canPlace(s, kind, x, y)) continue;
      if (from !== undefined && !canReach(s, s.c.owner[from], s.c.position[from].x, s.c.position[from].y, x, y, x + size, y + size)) continue;
      let ok = true;
      for (let yy = y - 1; yy <= y + size && ok; yy++)
        for (let xx = x - 1; xx <= x + size && ok; xx++) {
          if (yy >= y && yy < y + size && xx >= x && xx < x + size) continue;
          if (inBounds(s.map, xx, yy) && s.map.occupant[idx(s.map, xx, yy)] !== 0) ok = false;
        }
      if (ok && keepsPaths(s, kind, x, y)) return [x, y];
    }
  }
  return null;
}

/** Town lots: 5x5 cells around the capital, each a block of four 2x2 lots with a street on two sides. */
const CELL = 5;
const LOTS: Array<[number, number]> = [[0, 0], [2, 0], [0, 2], [2, 2]];

/** Next free house lot, nearest the capital first, so houses pack into dense blocks along streets. */
function townLot(s: GameState, capital: EntityId | undefined, home: [number, number]): [number, number] | null {
  const ox = capital ? s.c.position[capital].x : Math.floor(home[0]);
  const oy = capital ? s.c.position[capital].y : Math.floor(home[1]);
  const cells: Array<[number, number, number]> = [];
  for (let cy = -3; cy <= 3; cy++) for (let cx = -3; cx <= 3; cx++) cells.push([cx, cy, Math.hypot(cx * CELL + 2 - 1.5, cy * CELL + 2 - 1.5)]);
  cells.sort((a, b) => a[2] - b[2] || a[1] - b[1] || a[0] - b[0]);
  for (const [cx, cy] of cells) {
    for (const [lx, ly] of LOTS) {
      const x = ox + cx * CELL + lx;
      const y = oy + cy * CELL + ly;
      // Keep a lane around the capital for workers dropping off.
      if (x + 2 >= ox - 1 && x <= ox + 3 && y + 2 >= oy - 1 && y <= oy + 3) continue;
      if (!canPlace(s, 'house', x, y)) continue;
      // Don't press against non-house buildings (barracks, mills...).
      let ok = true;
      for (let yy = y - 1; yy <= y + 2 && ok; yy++)
        for (let xx = x - 1; xx <= x + 2 && ok; xx++) {
          if (!inBounds(s.map, xx, yy)) continue;
          const occ = s.map.occupant[idx(s.map, xx, yy)];
          if (occ && s.c.kind[occ] !== 'house') ok = false;
        }
      if (ok && keepsPaths(s, 'house', x, y)) return [x, y];
    }
  }
  return null;
}

/** Farm plot in a ring outside the house blocks; fields pack edge to edge (crops are walkable). */
function farmSpot(s: GameState, home: [number, number]): [number, number] | null {
  for (let r = 7; r <= 14; r++) {
    for (let k = 0; k < r * 8; k++) {
      const side = Math.floor(k / (r * 2));
      const t = (k % (r * 2)) - r;
      const [dx, dy] = side === 0 ? [t, -r] : side === 1 ? [r, t] : side === 2 ? [-t, r] : [-r, -t];
      const x = Math.floor(home[0] + dx - 1);
      const y = Math.floor(home[1] + dy - 1);
      if (!canPlace(s, 'farm', x, y)) continue;
      // Not right against a building (keeps doors and streets open).
      let ok = true;
      for (let yy = y - 1; yy <= y + 2 && ok; yy++)
        for (let xx = x - 1; xx <= x + 2 && ok; xx++) if (inBounds(s.map, xx, yy) && s.map.occupant[idx(s.map, xx, yy)] !== 0) ok = false;
      if (ok) return [x, y];
    }
  }
  return null;
}

/** Crop tiles within 15 tiles of home. */
function countCrops(s: GameState, home: [number, number]): number {
  let n = 0;
  const r = 15;
  for (let y = Math.max(0, Math.floor(home[1] - r)); y < Math.min(s.map.height, home[1] + r); y++)
    for (let x = Math.max(0, Math.floor(home[0] - r)); x < Math.min(s.map.width, home[0] + r); x++)
      if (s.map.resource[idx(s.map, x, y)] === ResourceKind.Crop) n++;
  return n;
}

/** Unit vector from home toward the nearest enemy capital (or the map centre). */
function enemyDir(s: GameState, p: number, home: [number, number]): [number, number] {
  const foe = s.entities.find((id) => s.c.kind[id] === 'capital' && s.c.owner[id] !== p);
  const [tx, ty] = foe !== undefined ? center(s, foe) : [s.map.width / 2, s.map.height / 2];
  const d = Math.hypot(tx - home[0], ty - home[1]) || 1;
  return [(tx - home[0]) / d, (ty - home[1]) / d];
}

/**
 * What the AI wants in the bank: the next era's cost plus a running budget
 * for soldiers and buildings that grows with the era.
 */
function goalOf(era: number): Record<ResourceName, number> {
  const next = ERAS[era + 1]?.advanceCost ?? { food: 0, wood: 0, gold: 0, stone: 0 };
  return {
    food: next.food + 250 + 60 * era,
    wood: next.wood + 200 + 40 * era,
    gold: next.gold + 120 + 70 * era,
    stone: next.stone + 60 + 25 * era,
  };
}

/** Fighting strength of a unit: square root of health times damage per second (healers count a little). */
export function unitPower(s: GameState, id: EntityId): number {
  const d = defOf(s, id);
  if (d.isBuilding || s.c.kind[id] === 'worker') return 0;
  const dps = d.heal ? d.heal : damageFor(s, id) / (cooldownTicks(s, id) / 20);
  return Math.sqrt(Math.max(0, s.c.health[id]) * dps);
}

function powerOf(s: GameState, ids: EntityId[]): number {
  let t = 0;
  for (const id of ids) if (s.c.kind[id] !== undefined) t += unitPower(s, id);
  return t;
}

/** Is a tile in this player's sight right now? */
function sees(s: GameState, p: number, x: number, y: number): boolean {
  const fx = Math.floor(x);
  const fy = Math.floor(y);
  return inBounds(s.map, fx, fy) && s.fog[p]?.[idx(s.map, fx, fy)] === 2;
}

/**
 * Update what the AI knows about the enemy army from what it can see: role
 * counts and total strength, each fading slowly so old sightings matter less.
 */
function gatherIntel(s: GameState, p: number): void {
  const ai = s.ai[p];
  const now: Record<string, number> = {};
  let power = 0;
  for (const id of s.entities) {
    const o = s.c.owner[id];
    if (o === p || o === undefined || s.players[o]?.defeated) continue;
    const d = defOf(s, id);
    if (d.isBuilding || s.c.kind[id] === 'worker' || s.c.kind[id] === 'drone' || !d.role || s.c.inside[id] !== undefined) continue;
    const pos = s.c.position[id];
    if (!sees(s, p, pos.x, pos.y)) continue;
    now[d.role] = (now[d.role] ?? 0) + 1;
    power += unitPower(s, id);
  }
  for (const k of new Set([...Object.keys(ai.intel), ...Object.keys(now)])) {
    const v = Math.max(now[k] ?? 0, (ai.intel[k] ?? 0) * 0.985);
    if (v < 0.5) delete ai.intel[k];
    else ai.intel[k] = Math.round(v * 100) / 100;
  }
  ai.foePower = Math.round(Math.max(power, ai.foePower * 0.99) * 100) / 100;
}

/**
 * How good a pick a unit kind is against the enemy army the AI has seen:
 * the damage bonus it gets against each role, minus what those roles get
 * against it, weighted by how many of each were seen. Units that cannot
 * hit aircraft are poor picks against an air force.
 */
export function counterScore(s: GameState, p: number, kind: EntityKind): number {
  const own = kindDefOf(kind, s.players[p].faction);
  const role = own.role as UnitRole | undefined;
  if (!role) return 0;
  let score = 0;
  let seen = 0;
  for (const [r, n] of Object.entries(s.ai[p].intel)) {
    const theirs = r as UnitRole;
    seen += n;
    let give = (COUNTERS[role]?.[theirs] ?? 1) * (own.bonus?.[theirs] ?? 1);
    if (theirs === 'air' && !own.antiAir) give = 0;
    const take = theirs === 'air' && own.flying ? 1 : COUNTERS[theirs]?.[role] ?? 1;
    score += n * (give - take);
  }
  return seen ? score / seen : 0;
}

function issue(s: GameState, cmd: Command): void {
  applyCommand(s, cmd);
}

export function aiSystem(s: GameState): void {
  for (const pl of s.players) {
    if (!pl.ai || pl.defeated) continue;
    if ((s.tick + pl.id * 5) % difficulty(s.ai[pl.id]?.level).think !== 0) continue;
    think(s, pl.id);
  }
}

/** What the AI likes to have of everything, what it keeps when selling, and the least it takes for a lot. */
const SHORT = 150;
const HEAP = 300;
const FAIR = 45;

/** Sell a lot of whatever lies about in heaps for what is shortest, counting what the next era needs. */
function marketThink(s: GameState, p: number, need: Partial<Resources>): void {
  const market = mine(s, p, 'market').find((id) => isMarket(s, id, p));
  if (market === undefined) return;
  const res = s.players[p].resources;
  const want = (k: ResourceName) => Math.max(SHORT, need[k] ?? 0);
  const by = (score: (k: ResourceName) => number) => TRADE_GOODS.reduce((a, b) => (score(b) > score(a) ? b : a));
  const give = by((k) => res[k] - want(k));
  const get = by((k) => want(k) - res[k]);
  if (give === get || res[give] - want(give) < HEAP || res[get] >= want(get)) return;
  if (tradeYield(s, p, give, get, MARKET.lot) < FAIR) return;
  issue(s, { type: 'trade', player: p, ids: [market], give, get, amount: MARKET.lot });
}

function think(s: GameState, p: number): void {
  const ai = s.ai[p];
  const lv = difficulty(ai.level);
  ai.thinkCount++;
  const pl = s.players[p];
  const res = pl.resources;
  const capital = mine(s, p, 'capital')[0];
  const home: [number, number] = capital ? center(s, capital) : mine(s, p).length ? center(s, mine(s, p)[0]) : [s.map.width / 2, s.map.height / 2];
  // A worker out scouting is left alone by the economy.
  const workers = mine(s, p, 'worker').filter((w) => w !== ai.scout);
  const army = mine(s, p).filter((id) => ARMY_KINDS.includes(s.c.kind[id]) || s.c.kind[id] === 'unique' || s.c.kind[id] === 'hero' || s.c.kind[id] === 'healer');
  if (!ai.greeted && s.tick >= 20 * 4) {
    ai.greeted = true;
    say(s, p, -1, factionOf(pl.faction).taunts.start);
  }
  const pop = populationOf(s, p);
  const popQ = populationWithQueued(s, p);
  const sites = mine(s, p).filter((id) => s.c.construction[id] !== undefined);

  // Nearest source of a resource, near home first; once those run dry, anywhere on
  // the map we can walk to that isn't on the enemy's doorstep (a storehouse follows).
  const foeAt = enemyHome(s, p);
  const findRes = (kind: ResourceKind, wx: number, wy: number): [number, number] | null => {
    const near = nearestResource(s, kind, (wx + home[0]) / 2, (wy + home[1]) / 2, 30);
    if (near || kind === ResourceKind.Berries || kind === ResourceKind.Crop) return near;
    const far = nearestResource(s, kind, home[0], home[1], s.map.width, p);
    if (far && foeAt && Math.hypot(far[0] - foeAt[0], far[1] - foeAt[1]) < 14) return null;
    return far;
  };
  // --- Economy: put idle workers on the resource we're shortest of.
  const onRes: Record<ResourceName, number> = { food: 0, wood: 0, gold: 0, stone: 0 };
  for (const w of workers) {
    const job = s.c.worker[w];
    if (job.task === 'gather') onRes[RESOURCE_NAME[job.resKind as ResourceKind] ?? 'food']++;
  }
  const total = workers.length || 1;
  // Rebalance: every few thinks, move one gatherer from the resource with the
  // most to spare to the one furthest short of the next goal (era, army, buildings).
  if (lv.rebalance && ai.thinkCount % lv.rebalance === 0 && workers.length >= 8) {
    const goal = goalOf(pl.era);
    const names = Object.keys(onRes) as ResourceName[];
    // Target share of gatherers: mostly by what's missing, a little by the goal itself.
    const weight = (k: ResourceName) => Math.max(0, goal[k] - res[k]) + goal[k] * 0.15;
    const sum = names.reduce((a, k) => a + weight(k), 0) || 1;
    const gathering = names.reduce((a, k) => a + onRes[k], 0);
    const target = (k: ResourceName) => (weight(k) / sum) * gathering;
    const needy = [...names].sort((a, b) => target(b) - onRes[b] - (target(a) - onRes[a]))[0];
    const flush = [...names].sort((a, b) => onRes[b] - target(b) - (onRes[a] - target(a)))[0];
    const want = (k: ResourceName) => target(k) - onRes[k];
    if (flush !== needy && want(needy) >= 1 && -want(flush) >= 1) {
      const w = workers.find((id) => {
        const job = s.c.worker[id];
        return job.task === 'gather' && RESOURCE_NAME[job.resKind as ResourceKind] === flush && job.carry === 0;
      }) ?? workers.find((id) => {
        const job = s.c.worker[id];
        return job.task === 'gather' && RESOURCE_NAME[job.resKind as ResourceKind] === flush;
      });
      if (w !== undefined) {
        const [wx, wy] = center(s, w);
        for (const kind of KIND_OF[needy]) {
          const t = findRes(kind, wx, wy);
          if (!t) continue;
          issue(s, { type: 'gather', player: p, ids: [w], x: t[0], y: t[1] });
          onRes[flush]--;
          onRes[needy]++;
          break;
        }
      }
    }
  }
  for (const w of workers) {
    const job = s.c.worker[w];
    if (job.task !== 'idle') continue;
    const base = pl.era >= 2 ? { food: 0.4, wood: 0.28, gold: 0.22, stone: 0.1 } : SPLIT;
    // Lean away from resources we're already sitting on.
    const need = ERAS[pl.era + 1]?.advanceCost ?? { food: 0, wood: 0, gold: 0, stone: 0 };
    const split = { ...base };
    for (const k of Object.keys(split) as ResourceName[]) if (res[k] > Math.max(400, need[k] + 150)) split[k] *= 0.3;
    const order = (Object.keys(split) as ResourceName[]).sort((a, b) => onRes[a] - split[a] * total - (onRes[b] - split[b] * total));
    const [wx, wy] = center(s, w);
    let done = false;
    for (const name of order) {
      for (const kind of KIND_OF[name]) {
        const t = findRes(kind, wx, wy);
        if (t) {
          issue(s, { type: 'gather', player: p, ids: [w], x: t[0], y: t[1] });
          onRes[name]++;
          done = true;
          break;
        }
      }
      if (done) break;
      // Out of food sources: plant a farm.
      if (name === 'food' && canAfford(res, costOf('farm', pl.faction))) {
        const spot = farmSpot(s, home) ?? findSpot(s, 'farm', home[0], home[1], 3, 14);
        if (spot) {
          issue(s, { type: 'build', player: p, ids: [w], kind: 'farm', x: spot[0], y: spot[1] });
          done = true;
          break;
        }
      }
    }
  }

  // Idle helpers finish construction sites first.
  for (const site of sites) {
    const builders = workers.filter((w) => s.c.worker[w].task === 'build' && s.c.worker[w].buildId === site);
    if (!builders.length && workers.length) {
      const [sx, sy] = center(s, site);
      const nearest = [...workers].sort((a, b) => distToEntity(s, sx, sy, a) - distToEntity(s, sx, sy, b) || a - b)[0];
      issue(s, { type: 'help', player: p, ids: [nearest], target: site });
    }
  }

  const pickBuilder = (): EntityId | null => {
    const cands = workers.filter((w) => s.c.worker[w].task !== 'build');
    if (!cands.length) return null;
    return [...cands].sort((a, b) => distToEntity(s, home[0], home[1], a) - distToEntity(s, home[0], home[1], b) || a - b)[0];
  };
  const build = (kind: EntityKind, near: [number, number], minR: number, maxR: number): boolean => {
    if (!canAfford(res, costOf(kind, pl.faction))) return false;
    const b = pickBuilder();
    if (b === null) return false;
    const spot = findSpot(s, kind, near[0], near[1], minR, maxR, b);
    if (!spot) return false;
    issue(s, { type: 'build', player: p, ids: [b], kind, x: spot[0], y: spot[1] });
    return true;
  };

  // --- Housing.
  const housesBuilding = sites.some((id) => s.c.kind[id] === 'house');
  // Build ahead of need, and keep adding homes while wood is plentiful: a town should look lived in.
  const houses = mine(s, p, 'house').length;
  const growTown = houses < 4 + pl.era * 2 && res.wood > 250 && workers.length >= 8;
  if ((popQ >= pop.max - 3 - pl.era || growTown) && pop.max < 200 && !housesBuilding && canAfford(res, costOf('house', pl.faction))) {
    const lot = townLot(s, capital, home);
    const b = lot && pickBuilder();
    if (lot && b !== null) issue(s, { type: 'build', player: p, ids: [b], kind: 'house', x: lot[0], y: lot[1] });
    else build('house', home, 4, 14);
  }

  // --- Workers.
  const workerTarget = Math.min(lv.workers.max, lv.workers.base + pl.era * 4);
  if (capital && workers.length < workerTarget && s.c.production[capital].queue.length < 2 && popQ < pop.max) {
    issue(s, { type: 'train', player: p, ids: [capital], item: 'worker' });
  }

  // --- Fields: from the Bronze Age, ring the town with farms even before the berries run out.
  const fields = countCrops(s, home);
  const farmSites = sites.filter((id) => s.c.kind[id] === 'farm').length;
  if (pl.era >= 1 && !farmSites && fields < Math.min(40, workers.length * 1.5) && res.wood >= 60 + 80) {
    const spot = farmSpot(s, home);
    const b = spot && pickBuilder();
    if (spot && b !== null) issue(s, { type: 'build', player: p, ids: [b], kind: 'farm', x: spot[0], y: spot[1] });
  }

  // --- Drop-off points near distant resources.
  // Each trade gets its own yard: wood to a lumber yard, stone and gold to a quarry, food to a storehouse.
  // On a larger map the mines that matter lie further out, so more yards are worth having.
  const yards = 3 + Math.min(3, Math.floor((s.map.width - BASE_TILES) / 32));
  const DROPS: Partial<Record<EntityKind, { max: number; far: number }>> = { lumberyard: { max: yards, far: 6 }, quarry: { max: yards, far: 6 }, storehouse: { max: 2, far: 9 } };
  for (const w of workers) {
    const job = s.c.worker[w];
    const name = job.task === 'gather' ? RESOURCE_NAME[job.resKind as ResourceKind] : undefined;
    if (!name) continue;
    const kind: EntityKind = name === 'wood' ? 'lumberyard' : name === 'food' ? 'storehouse' : 'quarry';
    const { max, far } = DROPS[kind]!;
    if (res.wood < (KINDS[kind].cost.wood ?? 0) + 30 || mine(s, p, kind).length >= max || sites.some((id) => s.c.kind[id] === kind)) continue;
    const drop = nearestDropSite(s, p, job.resX, job.resY, name);
    if (drop !== null && distToEntity(s, job.resX + 0.5, job.resY + 0.5, drop) > far && build(kind, [job.resX + 0.5, job.resY + 0.5], 2, 6)) break;
  }

  // --- Military buildings, unlocked as eras arrive.
  const want: Array<[EntityKind, number, number]> = [
    ['barracks', pl.era >= 3 ? 2 : 1, 8],
    ['stable', 1, 12],
    ['workshop', 1, 14],
    ['repairshop', army.filter((id) => motorised(s.c.kind[id], unitEra(pl, s.c.kind[id]))).length >= 2 ? 1 : 0, 14],
    ['academy', lv.research === 'none' ? 0 : 1, 15],
    ['factory', 1, 14],
    // A second airport once the first is full.
    ['airfield', pl.era >= 7 && lv.research !== 'none' && mine(s, p, 'airfield').some((id) => baysFree(s, id) <= 0) ? 2 : 1, 16],
    ['silo', 1, 18],
    ['satstation', lv.research === 'none' ? 0 : 1, 18],
  ];
  for (const [kind, count, minWorkers] of want) {
    if (!available(s, p, kind) || workers.length < minWorkers) continue;
    if (mine(s, p, kind).length >= count || sites.some((id) => s.c.kind[id] === kind)) continue;
    if (build(kind, home, 5, 16)) break;
  }

  // --- Defences: towers on the approaches, then a wall with a gate across the enemy's road.
  const [ex, ey] = enemyDir(s, p, home);
  // (Flak batteries are the air wing's business, see aiAir.ts.)
  const GROUND_TOWERS: EntityKind[] = ['tower', unlocked('rockettower', pl.era) ? 'rockettower' : 'bombard'];
  const towers = mine(s, p).filter((id) => GROUND_TOWERS.includes(s.c.kind[id]));
  const towerWant = Math.min(4, 1 + Math.floor(pl.era / 2));
  if (available(s, p, 'tower') && workers.length >= 12 && towers.length < towerWant && !sites.some((id) => isStronghold(s.c.kind[id])) && res.stone >= 160) {
    // The two types in turn; a plain tower while the next type is locked or too dear.
    const next = GROUND_TOWERS[towers.length % GROUND_TOWERS.length];
    const kind = available(s, p, next) && canAfford(res, costOf(next, pl.faction)) ? next : 'tower';
    // Each tower watches another side; when that side is full of town, the next one will do.
    const sides = [0, 0.8, -0.8, Math.PI];
    for (let i = 0; i < sides.length; i++) {
      const ang = sides[(towers.length + i) % sides.length];
      const dx = ex * Math.cos(ang) - ey * Math.sin(ang);
      const dy = ex * Math.sin(ang) + ey * Math.cos(ang);
      if (build(kind, [home[0] + dx * 8, home[1] + dy * 8], 0, i ? 7 : 4)) break;
    }
  }
  // The Modern Era's launchers come on top: a rocket post by the road the enemy takes, a missile site behind.
  const launchers = lv.research === 'none' ? [] : (['rocketpost', 'missilesite'] as const);
  const nextLauncher = launchers.find((k) => available(s, p, k) && !mine(s, p, k).length && !sites.some((id) => s.c.kind[id] === k));
  if (nextLauncher && workers.length >= 12 && towers.length >= 2 && !sites.some((id) => isStronghold(s.c.kind[id])) && canAfford(res, costOf(nextLauncher, pl.faction))) {
    const out = nextLauncher === 'missilesite' ? -5 : 7;
    build(nextLauncher, [home[0] + ex * out, home[1] + ey * out], 0, 8);
  }
  if (!ai.walled && pl.era >= 2 && workers.length >= 14 && res.stone >= 150 && res.wood >= 100) {
    let gx = Math.floor(home[0] + ex * 11);
    let gy = Math.floor(home[1] + ey * 11);
    // Nudge the gate onto open ground nearby.
    for (let r = 0; r <= 2 && !canPlace(s, 'gate', gx, gy); r++)
      for (const [dx, dy] of [[r, 0], [-r, 0], [0, r], [0, -r], [r, r], [-r, -r]]) if (canPlace(s, 'gate', gx + dx, gy + dy)) {
        gx += dx;
        gy += dy;
        break;
      }
    const b = pickBuilder();
    if (b !== null && canPlace(s, 'gate', gx, gy)) {
      ai.walled = true;
      // Perpendicular to the enemy's direction, 7 tiles each way from the gate.
      const px = -ey;
      const py = ex;
      issue(s, { type: 'build', player: p, ids: [b], kind: 'gate', x: gx, y: gy });
      issue(s, { type: 'buildLine', player: p, ids: [b], kind: 'wall', x0: gx + px * 7, y0: gy + py * 7, x1: gx + px, y1: gy + py });
      issue(s, { type: 'buildLine', player: p, ids: [b], kind: 'wall', x0: gx - px * 7, y0: gy - py * 7, x1: gx - px, y1: gy - py });
      issue(s, { type: 'build', player: p, ids: [b], kind: 'gate', x: gx, y: gy });
    }
  }

  // Save up for the next era once a small guard exists (unless under attack).
  // At a story chapter's ceiling the same sum is still put by, once, and the army stays
  // near the size it has while saving, so the enemy does not turn the price of an era into soldiers.
  // (The last era of a part is no such ceiling: there the army grows to its full size.)
  const beyond = nextEra(s, p) || !s.mission ? null : ERAS[pl.era + 1];
  const ahead = nextEra(s, p) ?? (beyond && !canAfford(res, beyond.advanceCost) ? beyond : null);
  // A big enough army saves even while a few workers are missing, so several barracks cannot eat the next era.
  const guard = Math.round((6 + 2 * pl.era) * Math.min(1, lv.waveSize));
  const armyCap = beyond ? Math.min(lv.armyCap, Math.ceil(guard * 1.5)) : lv.armyCap;
  const saving = !!ahead && army.length >= guard && (workers.length >= Math.min(workerTarget, 10 + pl.era + lv.advanceSlack) || army.length >= guard * 2);

  // --- Strongholds, out of spare stone only (Easy sticks to plain towers): one
  // castle on the enemy's side of town, then raise the works a level at a time.
  if (lv.research !== 'none' && !saving && workers.length >= 14) {
    const spare = (c: Partial<Resources>) => res.wood - (c.wood ?? 0) >= 100 && res.gold - (c.gold ?? 0) >= 50 && res.stone - (c.stone ?? 0) >= 50;
    if (available(s, p, 'castle') && !mine(s, p, 'castle').length && !sites.some((id) => isStronghold(s.c.kind[id]))) {
      if (spare(costOf('castle', pl.faction))) build('castle', [home[0] + ex * 7, home[1] + ey * 7], 0, 9);
    } else {
      const works = mine(s, p).filter((id) => isStronghold(s.c.kind[id]) && s.c.construction[id] === undefined);
      if (!works.some((id) => s.c.production[id]?.queue.includes('fortify'))) {
        const pick = works.find((id) => !blockReason(s, id, 'fortify') && spare(itemCost(s, id, 'fortify')!));
        if (pick !== undefined) issue(s, { type: 'train', player: p, ids: [pick], item: 'fortify' });
      }
    }
  }
  // --- The mint: raised a level at a time from spare stock, and the market: what lies about in heaps buys what is short.
  if (lv.research !== 'none') {
    // While an era is being saved up for, its price stays out of reach, whatever else is in the store.
    const put: Partial<Resources> = saving ? (ahead?.advanceCost ?? {}) : {};
    const spare = (c: Partial<Resources>, keep: number) =>
      (['wood', 'food', 'gold', 'stone'] as const).every((r) => !c[r] || res[r] - c[r]! - (put[r] ?? 0) >= (r === 'wood' ? keep : keep / 2));
    // A market soon pays for itself where something lies in heaps, so then it does not wait for the savings.
    const heaps = (['wood', 'food', 'gold', 'stone'] as const).some((r) => res[r] >= HEAP + (ahead?.advanceCost[r] ?? 0));
    const ready = (k: EntityKind) => (k === 'market' && heaps) || spare(costOf(k, pl.faction), 60);
    const add = ([['market', 1], ['mint', pl.era >= 4 ? 2 : 1]] as const).find(([k, n]) => available(s, p, k) && mine(s, p, k).length < n);
    if (add && pl.era >= 2 && workers.length >= 14 && army.length >= 6 && sites.length < 2 && ready(add[0])) build(add[0], home, 5, 16);
    const rise = mine(s, p, 'mint').find((id) => !blockReason(s, id, 'fortify') && spare(itemCost(s, id, 'fortify')!, 150));
    if (rise !== undefined) issue(s, { type: 'train', player: p, ids: [rise], item: 'fortify' });
    marketThink(s, p, ahead?.advanceCost ?? {}); // the next era's price is not for sale
  }
  // --- The air: flak, fighters over home, bombing raids. Before the other arms, which would spend the gold first.
  // With a fair army on its feet, what the next aircraft (or the airfield) costs is kept back from the cheap troops.
  const wish = airThink(s, p, { home, toFoe: [ex, ey], saving, build });
  // --- Navy: a dock, fishing boats and, where the water reaches the enemy, a fleet. It saves up in the same way.
  const shipWish = navyThink(s, p, { home, workers, saving, foeHome: enemyHome(s, p) });
  const hold = !saving && lv.research !== 'none' && army.length >= AIR_GUARD ? dearer(wish, shipWish) : {};

  const roster = (b: EntityId): ProductionItem[] => {
    const k = s.c.kind[b];
    const opts = (kindDefOf(k, pl.faction).trains ?? []).filter((it) => isUnitItem(it) && available(s, p, it) && !WING_KINDS.includes(it));
    // Barracks: mostly foot, leaning on the elite once they unlock.
    if (k === 'barracks') opts.push('melee');
    if (opts.includes('unique')) opts.push('unique');
    return opts;
  };
  const producers = mine(s, p).filter((id) => ['barracks', 'stable', 'workshop', 'factory', 'airfield'].includes(s.c.kind[id]));
  // Every building trains its own arm now, so riders and engines are kept to a share of the army.
  const SHARE: Partial<Record<EntityKind, number>> = { cavalry: 0.3, siege: 0.12, signature: 0.12, aircraft: 0.25, salvotruck: 0.15, missiletruck: 0.1, flaktrack: (ai.intel.air ?? 0) >= 1 ? 0.2 : 0.08 };
  const enough = (item: ProductionItem): boolean => {
    const share = SHARE[item as EntityKind];
    return share !== undefined && army.filter((id) => s.c.kind[id] === item).length >= Math.max(1, Math.ceil((army.length + 1) * share));
  };

  // --- Upgrades: buy stat upgrades for lines in use when there is money to
  // spare. One research per building at a time.
  const inUse = new Set([...army, ...mine(s, p, 'fighter'), ...mine(s, p, 'bomber')].map((id) => lineOf(s.c.kind[id])?.id));
  for (const b of producers) {
    const pr = s.c.production[b];
    if (s.c.construction[b] !== undefined || pr.queue.length >= 2 || pr.queue.some((q) => isResearch(q))) continue;
    const kinds = roster(b);
    const techs = researchAt(s.c.kind[b]).filter(isTech).filter((it) => {
      const r = parseTech(it);
      return (inUse.has(r.line.id) || r.line.kinds.some((k) => kinds.includes(k))) && !blockReason(s, b, it);
    });
    const studies = lv.research === 'eager' ? army.length >= 3 : lv.research === 'normal' ? !saving && army.length >= 5 : false;
    if (!studies || !techs.length) continue;
    const pick = techs[(ai.thinkCount + b) % techs.length];
    const cost = itemCost(s, b, pick)!;
    const reserve = lv.research === 'eager' ? 120 : 200;
    if (res.food - (cost.food ?? 0) >= reserve && res.gold - (cost.gold ?? 0) >= 60 + (hold.gold ?? 0)) issue(s, { type: 'train', player: p, ids: [b], item: pick });
  }
  // --- Studies: better tools for the trades and the academy's sciences, one at a time, from spare stock.
  if (lv.research !== 'none' && !saving && workers.length >= 10 && army.length >= 3) {
    const schools = mine(s, p).filter((id) => s.c.construction[id] === undefined && s.c.production[id] && !s.c.production[id].queue.length && studiesAt(s.c.kind[id]).length > 0);
    const busyStudying = mine(s, p).some((id) => s.c.production[id]?.queue.some((q) => isStudy(q)));
    const reserve = lv.research === 'eager' ? 80 : 150;
    const options = busyStudying ? [] : schools.flatMap((id) => studiesAt(s.c.kind[id]).map((d) => ({ id, item: `study.${d.id}` as const }))).filter(({ id, item }) => {
      if (blockReason(s, id, item)) return false;
      const c = itemCost(s, id, item)!;
      return (['food', 'wood', 'gold', 'stone'] as const).every((k) => !c[k] || res[k] - c[k]! >= reserve + (hold[k] ?? 0));
    });
    if (options.length) {
      const o = options[ai.thinkCount % options.length];
      issue(s, { type: 'train', player: p, ids: [o.id], item: o.item });
    }
  }
  for (const b of producers) {
    if (saving) break;
    if (s.c.construction[b] !== undefined || s.c.production[b].queue.length >= (s.c.kind[b] === 'airfield' ? 1 : 2) || popQ >= pop.max - (workers.length < workerTarget ? 3 : 1) || army.length >= armyCap) continue;
    const opts = roster(b);
    if (!opts.length) continue;
    let item = opts[(ai.thinkCount + b) % opts.length];
    // Counter-pick: some of the time, train whatever does best against the army we've seen.
    if (lv.counter && Object.keys(ai.intel).length && ((ai.thinkCount * 7 + b) % 20) < lv.counter * 20) {
      let best = -Infinity;
      for (const k of new Set(opts)) {
        if (!(k in KINDS)) continue;
        const sc = counterScore(s, p, k as EntityKind);
        if (sc > best) {
          best = sc;
          item = k;
        }
      }
    }
    if (enough(item)) continue;
    const cost = itemCost(s, b, item);
    if (cost && res.food - (cost.food ?? 0) >= 50 && (['food', 'wood', 'gold', 'stone'] as const).every((k) => !cost[k] || res[k] - cost[k]! >= (hold[k] ?? 0))) issue(s, { type: 'train', player: p, ids: [b], item });
  }
  if (capital && !saving && s.c.production[capital].queue.length < 2) {
    if (available(s, p, 'hero') && !blockReason(s, capital, 'hero') && res.food > 400) issue(s, { type: 'train', player: p, ids: [capital], item: 'hero' });
    else if (army.length >= 6 && mine(s, p, 'healer').length < Math.floor(army.length / 8) && !blockReason(s, capital, 'healer')) issue(s, { type: 'train', player: p, ids: [capital], item: 'healer' });
  }

  // --- Strikes: charge the silo, launch at the biggest enemy building (a story mission may hold them back).
  for (const silo of s.mission?.vars.aiHoldStrikes ? [] : mine(s, p, 'silo')) {
    const pr = s.c.production[silo];
    if (s.c.construction[silo] !== undefined) continue;
    if (pr.ready > 0) {
      const target = s.entities
        .filter((id) => s.c.owner[id] !== p && KINDS[s.c.kind[id]].isBuilding)
        .sort((a, b) => (s.c.kind[b] === 'capital' ? 1 : 0) - (s.c.kind[a] === 'capital' ? 1 : 0) || a - b)[0];
      if (target !== undefined) {
        const [tx, ty] = center(s, target);
        issue(s, { type: 'strike', player: p, ids: [silo], x: tx, y: ty });
      }
    } else if (!pr.queue.length && !blockReason(s, silo, 'strike')) issue(s, { type: 'train', player: p, ids: [silo], item: 'strike' });
  }

  // --- Reconnaissance: a pair of drones on patrol, and a look at the enemy's home from orbit before each attack.
  for (const st of mine(s, p, 'satstation')) {
    const pr = s.c.production[st];
    if (s.c.construction[st] !== undefined) continue;
    const look = enemyHome(s, p);
    if (pr.ready > 0 && look && s.tick >= ai.nextAttack - 20 * 20 && !sees(s, p, look[0], look[1]) && !s.scans.some((k) => k.player === p)) issue(s, { type: 'scan', player: p, ids: [st], x: look[0], y: look[1] });
    if (saving || pr.queue.length) continue;
    if (mine(s, p, 'drone').length < 2) {
      if (!blockReason(s, st, 'drone')) issue(s, { type: 'train', player: p, ids: [st], item: 'drone' });
    } else if (pr.ready < 1 && res.gold >= 350 && !blockReason(s, st, 'scan')) issue(s, { type: 'train', player: p, ids: [st], item: 'scan' });
  }
  const grounded = mine(s, p, 'drone').filter((id) => !s.c.survey[id]);
  if (grounded.length) issue(s, { type: 'survey', player: p, ids: grounded });

  // --- Advance eras when the economy can carry it.
  const next = nextEra(s, p);
  const advancing = mine(s, p).some((id) => s.c.production[id]?.queue.includes('advance'));
  if (capital && next && !advancing && workers.length >= Math.min(workerTarget, 10 + pl.era + lv.advanceSlack) && canAfford(res, next.advanceCost)) {
    issue(s, { type: 'train', player: p, ids: [capital], item: 'advance' });
  }

  // --- Decrees: a new era, a new choice.
  const offer = decreeOffer(s, p);
  if (offer) issue(s, { type: 'decree', player: p, ids: [], decree: offer[(s.seed + p * 7 + pl.decrees.length * 5) % offer.length].id });

  gatherIntel(s, p);
  // Tidy the lists of units on special jobs.
  const live = (id: EntityId) => s.c.kind[id] !== undefined && s.c.owner[id] === p;
  ai.wave = ai.wave.filter(live);
  ai.raiders = ai.raiders.filter(live);
  ai.party = ai.party.filter(live);
  if (ai.scout && !live(ai.scout)) ai.scout = 0;
  // Those in for repairs stay out of everything until they are done.
  const mending = army.filter((id) => s.c.mend[id]);
  const busy = new Set<EntityId>([...mending, ...ai.wave, ...ai.raiders, ...ai.party, ai.scout]);
  const atHome = army.filter((id) => !busy.has(id));
  const foeHome = enemyHome(s, p);

  // --- Defend home.
  // (Enemy ships are the fleet's business: soldiers can't chase them. A recon drone is no threat: the towers see to it.)
  const threats = s.entities.filter((id) => s.c.owner[id] !== p && KINDS[s.c.kind[id]].speed > 0 && !KINDS[s.c.kind[id]].naval && s.c.kind[id] !== 'drone' && s.c.inside[id] === undefined && distToEntity(s, home[0], home[1], id) < 14);
  // Raid bell: outnumbered at home, workers run for cover in the capital and towers; out again once clear.
  const fighters = threats.filter((id) => s.c.kind[id] !== 'worker');
  const guards = army.filter((id) => distToEntity(s, home[0], home[1], id) < 16);
  const bellAge = s.tick - ai.bellAt;
  if (fighters.length >= 3 && fighters.length > guards.length && !ai.bell && bellAge > BELL_COOLDOWN) {
    const shelters = mine(s, p).filter((id) => KINDS[s.c.kind[id]].isBuilding && (KINDS[s.c.kind[id]].garrison ?? 0) > 0 && s.c.construction[id] === undefined);
    const free = new Map(shelters.map((id) => [id, (KINDS[s.c.kind[id]].garrison ?? 0) - garrisonOf(s, id).length]));
    for (const w of workers) {
      const [wx, wy] = center(s, w);
      const near = shelters.filter((b) => (free.get(b) ?? 0) > 0 && distToEntity(s, wx, wy, b) < 12).sort((a, b) => distToEntity(s, wx, wy, a) - distToEntity(s, wx, wy, b) || a - b)[0];
      if (near === undefined) continue;
      free.set(near, free.get(near)! - 1);
      issue(s, { type: 'garrison', player: p, ids: [w], target: near });
    }
    ai.bell = true;
    ai.bellAt = s.tick;
  } else if (ai.bell && (!fighters.length || fighters.length <= guards.length || bellAge > BELL_MAX)) {
    // All clear, the army is home, or it's been long enough: back to work.
    ai.bell = false;
    issue(s, { type: 'ungarrison', player: p, ids: mine(s, p).filter((id) => KINDS[s.c.kind[id]].isBuilding && KINDS[s.c.kind[id]].garrison) });
  }
  if (!ai.bell) {
    // Stragglers who reached shelter after the all-clear go back to work too.
    const held = new Set(workers.map((w) => s.c.inside[w]).filter((b): b is EntityId => b !== undefined));
    if (held.size) issue(s, { type: 'ungarrison', player: p, ids: [...held] });
  }
  if (lv.micro) micro(s, p, army.filter((id) => !s.c.mend[id]), home);
  // Damaged machines at home go to the repair workshop while it is quiet.
  if (!fighters.length && mine(s, p, 'repairshop').some((id) => isRepairShop(s, id, p))) {
    const worn = atHome.filter((id) => canMend(s, id) && s.c.health[id] < maxHpFor(s, id) * 0.7 && !s.c.combat[id]?.target);
    if (worn.length) issue(s, { type: 'mend', player: p, ids: worn, target: 0 });
  }

  // A beaten-off attack leaves the enemy weak: counter-attack soon.
  if (ai.homeThreat >= 4 && !fighters.length && lv.edge && atHome.length >= 6) ai.nextAttack = Math.min(ai.nextAttack, s.tick + 10 * 20);
  ai.homeThreat = fighters.length;

  if (threats.length && army.length) {
    const [tx, ty] = center(s, fighters[0] ?? threats[0]);
    // Home guard answers first; a wave comes back only if home is really in trouble.
    const homePower = powerOf(s, atHome);
    const threatPower = powerOf(s, fighters);
    const responders = atHome.filter((id) => !s.c.combat[id].target);
    if (ai.wave.length && fighters.length >= 4 && threatPower > homePower * 1.2 && lv.retreatAt) {
      issue(s, { type: 'attackMove', player: p, ids: ai.wave, x: tx, y: ty });
      ai.wave = [];
      ai.waveX = -1;
    }
    // Hard and up: gunners and bowmen with the enemy nearly in reach meet them from behind cover.
    const holds = (id: EntityId) => fighters.some((f) => distToEntity(s, s.c.position[f].x, s.c.position[f].y, id) <= rangeFor(s, id) + 2.5);
    const diggers = lv.micro ? responders.filter((id) => canDigIn(s, id) && s.c.kind[id] !== 'hero' && (defOf(s, id).attack?.range ?? 0) >= 2 && holds(id)) : [];
    if (diggers.length) issue(s, { type: 'dig', player: p, ids: diggers, on: true });
    const go = responders.filter((id) => !diggers.includes(id));
    if (go.length) issue(s, { type: 'attackMove', player: p, ids: go, x: tx, y: ty });
    if (ai.musterAt >= 0) ai.musterAt = -1;
    if (fighters.length) return;
  }

  // --- Scouting: one fast unit rides to the enemy base and back, to see their army.
  // (With waystones to fight over, the first few soldiers have better things to do.)
  if (ai.nextScout >= 0 && s.tick >= ai.nextScout && !ai.scout && foeHome && (!s.frontier || army.length >= 5)) {
    const pick = [...atHome].sort((a, b) => defOf(s, b).speed - defOf(s, a).speed || a - b).find((id) => !defOf(s, id).heal && s.c.kind[id] !== 'hero' && !isSiege(s.c.kind[id]));
    const scout = pick ?? (workers.length >= 12 ? workers.find((w) => s.c.worker[w].task === 'gather') : undefined);
    if (scout !== undefined) {
      ai.scout = scout;
      // Ride past their town on the side, not straight into the gate.
      const [ex2, ey2] = enemyDir(s, p, home);
      issue(s, { type: 'move', player: p, ids: [scout], x: foeHome[0] - ey2 * 5, y: foeHome[1] + ex2 * 5 });
      ai.nextScout = s.tick + lv.scoutEvery;
    } else ai.nextScout = s.tick + 20 * 20; // nobody to spare yet: look again shortly
  }
  if (ai.scout) {
    // Ride on until the path ends beside their town (or the scout is hurt), then go home.
    const stopped = !s.c.mover[ai.scout]?.path.length;
    const hurt = s.c.health[ai.scout] < maxHpFor(s, ai.scout) * 0.5;
    if (hurt || (stopped && s.tick > ai.nextScout - lv.scoutEvery + 20 * 5)) {
      // Seen enough: home again (workers go back to work).
      if (s.c.worker[ai.scout]) issue(s, { type: 'stop', player: p, ids: [ai.scout] });
      else issue(s, { type: 'move', player: p, ids: [ai.scout], x: home[0] + 3, y: home[1] + 3 });
      ai.scout = 0;
    }
  }

  // --- Raids: a few fast riders hit the enemy's gatherers away from their walls, then come home.
  if (ai.nextRaid >= 0 && s.tick >= ai.nextRaid && !ai.raiders.length && foeHome) {
    const riders = atHome.filter((id) => defOf(s, id).role === 'cavalry' && s.c.kind[id] !== 'hero' && s.c.health[id] > maxHpFor(s, id) * 0.7).slice(0, 5);
    const target = raidTarget(s, p, foeHome);
    if (riders.length >= 3 && target) {
      ai.raiders = riders;
      issue(s, { type: 'attackMove', player: p, ids: riders, x: target[0], y: target[1] });
      ai.nextRaid = s.tick + lv.raidEvery;
    } else ai.nextRaid = s.tick + 20 * 20;
  }
  if (ai.raiders.length) {
    // Pull out once hurt or after a minute and a half out (and the time a longer road takes).
    const hurt = ai.raiders.filter((id) => s.c.health[id] < maxHpFor(s, id) * 0.4);
    const done = s.tick > ai.nextRaid - lv.raidEvery + 90 * 20 + longerRoad(s);
    if (done || hurt.length * 2 >= ai.raiders.length) {
      issue(s, { type: 'move', player: p, ids: ai.raiders, x: home[0] + 3, y: home[1] - 3 });
      ai.raiders = [];
    }
  }

  partyThink(s, p, atHome, home);

  // --- The current wave: retreat when it's lost too much and is outmatched; keep idle units pushing.
  // A wave whose fighters all stand idle is either done or stuck at a wall: break through
  // the nearest enemy building (a wall or gate if that's what's in the way), else free it.
  const fightersOf = (ids: EntityId[]) => ids.filter((id) => !defOf(s, id).heal);
  if (ai.wave.length && fightersOf(ai.wave).every((id) => !s.c.combat[id]?.target && !s.c.mover[id]?.path.length && s.c.combat[id]?.amX === -1)) {
    const c = s.c.position[ai.wave[0]];
    const near = s.entities
      .filter((id) => s.c.owner[id] !== p && !s.players[s.c.owner[id]]?.defeated && KINDS[s.c.kind[id]].isBuilding && distToEntity(s, c.x, c.y, id) < 10 && walkable(s, p, c.x, c.y, id))
      .sort((a, b) => distToEntity(s, c.x, c.y, a) - distToEntity(s, c.x, c.y, b) || a - b)[0];
    if (near !== undefined && ai.waveX >= 0) issue(s, { type: 'attack', player: p, ids: fightersOf(ai.wave), target: near });
    else {
      ai.wave = [];
      ai.waveX = -1;
    }
  }
  if (ai.wave.length) {
    const left = powerOf(s, ai.wave);
    const c = s.c.position[ai.wave[0]];
    const nearFoes = s.entities.filter((id) => s.c.owner[id] !== p && !KINDS[s.c.kind[id]].isBuilding && s.c.kind[id] !== 'worker' && s.c.position[id] && Math.hypot(s.c.position[id].x - c.x, s.c.position[id].y - c.y) < 9 && s.c.inside[id] === undefined);
    // Towers, castles and the capital shoot too.
    const forts = s.entities
      .filter((id) => s.c.owner[id] !== p && KINDS[s.c.kind[id]].isBuilding && KINDS[s.c.kind[id]].attack && !KINDS[s.c.kind[id]].airOnly && s.c.construction[id] === undefined && distToEntity(s, c.x, c.y, id) < 9)
      .reduce((sum, id) => sum + (s.c.kind[id] === 'castle' ? 3 : 1) * levelOf(s, id), 0);
    const foePower = powerOf(s, nearFoes) + forts * 12;
    if (lv.retreatAt && left < ai.wavePower * lv.retreatAt && foePower > left * 1.1) {
      issue(s, { type: 'move', player: p, ids: ai.wave, x: home[0] + ex * 4, y: home[1] + ey * 4 });
      say(s, p, -1, factionOf(pl.faction).taunts.retreat);
      ai.wave = [];
      ai.waveX = -1;
      // Regroup, then try again a little sooner than usual.
      ai.nextAttack = s.tick + Math.round(lv.waveGap * 0.7);
    } else if (lv.micro && ai.waveX >= 0) {
      // Hard: units left idle mid-wave (after a focused kill) keep pushing to the wave's target.
      const idle = ai.wave.filter((id) => !s.c.combat[id]?.target && !s.c.mover[id]?.path.length);
      if (idle.length) issue(s, { type: 'attackMove', player: p, ids: idle, x: ai.waveX, y: ai.waveY });
    }
  }

  // --- Attack in waves: muster at a rally point toward the enemy, then go together.
  const need = Math.max(3, Math.round(Math.min(5 + ai.waves * 2, 6 + 2 * pl.era) * lv.waveSize));
  const ours = powerOf(s, atHome) + powerOf(s, ai.wave);
  // Higher levels wait to be stronger than what they've seen, but not forever.
  const strongEnough = !lv.edge || ours >= ai.foePower * lv.edge || s.tick >= ai.nextAttack + 120 * 20;
  // Far ahead of a beaten enemy (Hard and up): don't wait for a full wave, go and finish them.
  const crushing = !!lv.edge && atHome.length >= 6 && ours >= Math.max(60, ai.foePower * 3);
  if (ai.musterAt < 0 && !ai.wave.length && s.tick >= ai.nextAttack && (atHome.length >= need || crushing) && strongEnough) {
    if (lv.muster) {
      ai.musterAt = s.tick;
      issue(s, { type: 'move', player: p, ids: atHome, x: home[0] + ex * 9, y: home[1] + ey * 9, formation: true });
    } else launch(s, p, atHome);
  } else if (ai.musterAt >= 0) {
    const rx = home[0] + ex * 9;
    const ry = home[1] + ey * 9;
    const gathered = atHome.filter((id) => Math.hypot(s.c.position[id].x - rx, s.c.position[id].y - ry) < 5).length;
    if (gathered >= atHome.length * 0.8 || s.tick - ai.musterAt > 30 * 20) {
      ai.musterAt = -1;
      launch(s, p, atHome);
    }
  }
}

/**
 * Waystones and caches: small parties go out to claim a stone the AI doesn't
 * hold, or to fetch a cache it has already spotted. They claim the stone, guard
 * it until the next party is due (or the army musters), then come home.
 */
function partyThink(s: GameState, p: number, atHome: EntityId[], home: [number, number]): void {
  const f = s.frontier;
  if (!f) return;
  const ai = s.ai[p];
  const lv = difficulty(ai.level);
  const far = (x: number, y: number) => Math.hypot(x - home[0], y - home[1]);
  if (ai.party.length) {
    // Still walking or fighting: leave them to it.
    if (ai.party.some((id) => s.c.mover[id]?.path.length || s.c.combat[id]?.target)) return;
    const at = s.c.position[ai.party[0]];
    const stone = f.stones.find((w) => Math.hypot(w.x - at.x, w.y - at.y) < 4);
    if (stone && (stone.owner !== p || (s.tick < ai.nextParty && ai.musterAt < 0))) return; // claim it, then stand guard a while
    issue(s, { type: 'move', player: p, ids: ai.party, x: home[0] + 3, y: home[1] + 3 });
    ai.party = [];
    return;
  }
  if (s.tick < ai.nextParty || ai.musterAt >= 0) return;
  ai.nextParty = s.tick + lv.partyGap;
  const fit = atHome.filter((id) => canClaim(s, id) && s.c.kind[id] !== 'hero' && !isSiege(s.c.kind[id]) && s.c.health[id] > maxHpFor(s, id) * 0.6);
  if (!fit.length) return;
  const cache = f.caches.filter((c) => s.fog[p][idx(s.map, Math.floor(c.x), Math.floor(c.y))] > 0).sort((a, b) => far(a.x, a.y) - far(b.x, b.y) || a.id - b.id)[0];
  // The one in the middle and any the enemy holds are worth a longer walk.
  const cost = (w: (typeof f.stones)[0]) => far(w.x, w.y) - (w.id === 'valour' ? 10 : 0) - (w.owner >= 0 ? 10 : 0);
  const stone = f.stones.filter((w) => w.owner !== p).sort((a, b) => cost(a) - cost(b))[0];
  // Some of the guard stays home.
  const size = Math.max(1, Math.min(lv.partySize, Math.ceil(fit.length * 0.6)));
  const goal = cache && (!stone || far(cache.x, cache.y) < far(stone.x, stone.y)) ? cache : stone;
  if (!goal) return;
  ai.party = fit.slice(0, goal === cache ? 1 : size);
  issue(s, { type: 'attackMove', player: p, ids: ai.party, x: goal.x, y: goal.y });
}

/** The enemy home: their capital, or their first building. */
function enemyHome(s: GameState, p: number): [number, number] | null {
  const foes = s.entities.filter((id) => s.c.owner[id] !== p && !s.players[s.c.owner[id]].defeated && KINDS[s.c.kind[id]].isBuilding);
  const cap = foes.find((id) => s.c.kind[id] === 'capital') ?? foes[0];
  return cap !== undefined ? center(s, cap) : null;
}

/** Where to raid: the enemy drop site or field farthest from their capital (gatherers work there), else their capital. */
function raidTarget(s: GameState, p: number, foeHome: [number, number]): [number, number] | null {
  let best: [number, number] | null = null;
  let far = 5;
  for (const id of s.entities) {
    const o = s.c.owner[id];
    if (o === p || s.players[o]?.defeated) continue;
    const k = s.c.kind[id];
    if (k !== 'storehouse' && k !== 'farm') continue;
    const c = center(s, id);
    const d = Math.hypot(c[0] - foeHome[0], c[1] - foeHome[1]);
    if (d > far) {
      far = d;
      best = c;
    }
  }
  return best;
}

/** Can this player's unit at (x, y) walk up to a building (gates of its own let it through)? */
function walkable(s: GameState, p: number, x: number, y: number, b: EntityId): boolean {
  const bp = s.c.position[b];
  const size = KINDS[s.c.kind[b]].size;
  return canReach(s, p, x, y, bp.x, bp.y, bp.x + size, bp.y + size);
}

/** Send a wave at the enemy's capital (or any building left). */
function launch(s: GameState, p: number, ids: EntityId[]): void {
  const ai = s.ai[p];
  const pl = s.players[p];
  const army = ids.filter((id) => s.c.kind[id] !== undefined);
  if (!army.length) return;
  const from = s.c.position[army[0]];
  // Their capital first, else any building the army can walk up to; behind walls, march
  // on the capital anyway and break in where the wall stops them.
  const buildings = s.entities
    .filter((id) => s.c.owner[id] !== p && !s.players[s.c.owner[id]].defeated && KINDS[s.c.kind[id]].isBuilding && !KINDS[s.c.kind[id]].fortification)
    .sort((a, b) => (s.c.kind[a] === 'capital' ? -1 : 0) - (s.c.kind[b] === 'capital' ? -1 : 0) || a - b);
  const targetB = buildings.find((id) => walkable(s, p, from.x, from.y, id)) ?? buildings[0];
  if (targetB === undefined) return;
  const [tx, ty] = center(s, targetB);
  // Stage at a reachable tile next to the target.
  const x = isPassable(s.map, Math.floor(tx), Math.floor(ty)) ? tx : tx + 2;
  issue(s, { type: 'attackMove', player: p, ids: army, x, y: ty, formation: true });
  ai.wave = army;
  ai.wavePower = powerOf(s, army);
  ai.waveX = x;
  ai.waveY = ty;
  ai.waves++;
  say(s, p, -1, factionOf(pl.faction).taunts.attack.replace('{n}', String(ai.waves)));
  ai.nextAttack = s.tick + difficulty(ai.level).waveGap;
}

/**
 * Hard AI fight micro, through normal commands: missile units focus the
 * weakest enemy in reach, and badly hurt units (not heroes, tanks or
 * aircraft) step back toward home when an enemy is close.
 */
function micro(s: GameState, p: number, army: EntityId[], home: [number, number]): void {
  const enemies = s.entities.filter((id) => s.c.owner[id] !== p && !KINDS[s.c.kind[id]].isBuilding && s.c.health[id] > 0);
  if (!enemies.length) return;
  const near = (id: EntityId, r: number) => {
    const a = s.c.position[id];
    return enemies.filter((e) => Math.hypot(s.c.position[e].x - a.x, s.c.position[e].y - a.y) <= r);
  };
  const retreat: EntityId[] = [];
  const focus = new Map<EntityId, EntityId[]>();
  for (const id of army) {
    const kind = s.c.kind[id];
    const def = KINDS[kind];
    const hurt = s.c.health[id] / maxHpFor(s, id) < 0.3;
    if (hurt && kind !== 'hero' && kind !== 'tank' && !def.flying && near(id, 2.5).length) {
      retreat.push(id);
      continue;
    }
    if (def.role !== 'archer' || !s.c.combat[id].target) continue;
    const inReach = near(id, rangeFor(s, id) + 0.5).filter((e) => !KINDS[s.c.kind[e]].flying || def.antiAir);
    if (inReach.length < 2) continue;
    const weakest = inReach.reduce((a, b) => (s.c.health[b] < s.c.health[a] || (s.c.health[b] === s.c.health[a] && b < a) ? b : a));
    if (weakest !== s.c.combat[id].target) focus.set(weakest, [...(focus.get(weakest) ?? []), id]);
  }
  for (const [target, ids] of focus) issue(s, { type: 'attack', player: p, ids, target });
  if (retreat.length) {
    const c = s.c.position[retreat[0]];
    const dx = home[0] - c.x;
    const dy = home[1] - c.y;
    const d = Math.hypot(dx, dy) || 1;
    const step = Math.min(5, d);
    issue(s, { type: 'move', player: p, ids: retreat, x: c.x + (dx / d) * step, y: c.y + (dy / d) * step });
  }
}
