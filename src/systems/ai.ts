import type { Command } from '../engine/commands';
import { ResourceKind, idx, inBounds, isPassable } from '../engine/map';
import { RESOURCE_NAME } from '../engine/resources';
import { garrisonOf, populationOf, populationWithQueued, say, type EntityId, type GameState, type ResourceName } from '../engine/state';
import { canAfford, canPlace, nearestDropSite, nearestResource, distToEntity } from '../engine/world';
import { ERAS } from '../entities/eras';
import { ARMY_KINDS, KINDS, unlocked, type EntityKind, type ProductionItem } from '../entities/types';
import { factionOf } from '../entities/factions';
import { blockReason, costOf, itemCost } from './production';
import { isResearch, lineOf, parseResearch, researchAt } from '../entities/upgrades';
import { applyCommand } from './commands';
import { difficulty } from '../entities/difficulty';
import { maxHpFor, rangeFor } from '../engine/stats';

/**
 * Computer opponent. Runs inside the deterministic simulation and acts only
 * by issuing the same Commands a human would. How often it thinks and how
 * well it plays come from its difficulty (entities/difficulty.ts).
 */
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

/** Free spot for a building near (cx, cy), keeping a one-tile walkway around it. */
export function findSpot(s: GameState, kind: EntityKind, cx: number, cy: number, minR: number, maxR: number): [number, number] | null {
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
      let ok = true;
      for (let yy = y - 1; yy <= y + size && ok; yy++)
        for (let xx = x - 1; xx <= x + size && ok; xx++) {
          if (yy >= y && yy < y + size && xx >= x && xx < x + size) continue;
          if (inBounds(s.map, xx, yy) && s.map.occupant[idx(s.map, xx, yy)] !== 0) ok = false;
        }
      if (ok) return [x, y];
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
      if (ok) return [x, y];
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

function think(s: GameState, p: number): void {
  const ai = s.ai[p];
  const lv = difficulty(ai.level);
  ai.thinkCount++;
  const pl = s.players[p];
  const res = pl.resources;
  const capital = mine(s, p, 'capital')[0];
  const home: [number, number] = capital ? center(s, capital) : mine(s, p).length ? center(s, mine(s, p)[0]) : [32, 32];
  const workers = mine(s, p, 'worker');
  const army = mine(s, p).filter((id) => ARMY_KINDS.includes(s.c.kind[id]) || s.c.kind[id] === 'unique' || s.c.kind[id] === 'hero' || s.c.kind[id] === 'healer');
  if (!ai.greeted && s.tick >= 20 * 4) {
    ai.greeted = true;
    say(s, p, -1, factionOf(pl.faction).taunts.start);
  }
  const pop = populationOf(s, p);
  const popQ = populationWithQueued(s, p);
  const sites = mine(s, p).filter((id) => s.c.construction[id] !== undefined);

  // --- Economy: put idle workers on the resource we're shortest of.
  const onRes: Record<ResourceName, number> = { food: 0, wood: 0, gold: 0, stone: 0 };
  for (const w of workers) {
    const job = s.c.worker[w];
    if (job.task === 'gather') onRes[RESOURCE_NAME[job.resKind as ResourceKind] ?? 'food']++;
  }
  const total = workers.length || 1;
  // Rebalance: pull one gatherer per think off a stockpiled resource when food or wood runs dry.
  const short = (['food', 'wood'] as ResourceName[]).find((k) => res[k] < 60);
  if (short) {
    const surplus = (['gold', 'stone'] as ResourceName[]).find((k) => res[k] > 300 && onRes[k] > 0);
    const w = surplus && workers.find((id) => {
      const job = s.c.worker[id];
      return job.task === 'gather' && RESOURCE_NAME[job.resKind as ResourceKind] === surplus;
    });
    if (w !== undefined && surplus) {
      issue(s, { type: 'stop', player: p, ids: [w] });
      onRes[surplus]--;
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
        const t = nearestResource(s, kind, (wx + home[0]) / 2, (wy + home[1]) / 2, 30);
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
    const spot = findSpot(s, kind, near[0], near[1], minR, maxR);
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
  const workerTarget = Math.min(lv.workers.max, lv.workers.base + pl.era * 2);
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
  const storehouses = mine(s, p, 'storehouse');
  if (storehouses.length < 3 && !sites.some((id) => s.c.kind[id] === 'storehouse') && res.wood >= 100 + 30) {
    for (const w of workers) {
      const job = s.c.worker[w];
      if (job.task !== 'gather') continue;
      const drop = nearestDropSite(s, p, job.resX, job.resY);
      if (drop !== null && distToEntity(s, job.resX + 0.5, job.resY + 0.5, drop) > 9) {
        if (build('storehouse', [job.resX + 0.5, job.resY + 0.5], 2, 6)) break;
      }
    }
  }

  // --- Military buildings, unlocked as eras arrive.
  const want: Array<[EntityKind, number, number]> = [
    ['barracks', pl.era >= 3 ? 2 : 1, 8],
    ['factory', 1, 14],
    ['airfield', 1, 16],
    ['silo', 1, 18],
  ];
  for (const [kind, count, minWorkers] of want) {
    if (!unlocked(kind, pl.era) || workers.length < minWorkers) continue;
    if (mine(s, p, kind).length >= count || sites.some((id) => s.c.kind[id] === kind)) continue;
    if (build(kind, home, 5, 16)) break;
  }

  // --- Defences: towers on the approaches, then a wall with a gate across the enemy's road.
  const [ex, ey] = enemyDir(s, p, home);
  const towers = mine(s, p, 'tower');
  const towerWant = Math.min(4, 1 + Math.floor(pl.era / 2));
  if (unlocked('tower', pl.era) && workers.length >= 12 && towers.length < towerWant && !sites.some((id) => s.c.kind[id] === 'tower') && res.stone >= 160) {
    const ang = [0, 0.8, -0.8, Math.PI][towers.length] ?? 0;
    const dx = ex * Math.cos(ang) - ey * Math.sin(ang);
    const dy = ex * Math.sin(ang) + ey * Math.cos(ang);
    build('tower', [home[0] + dx * 8, home[1] + dy * 8], 0, 4);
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
  const nextEra = ERAS[pl.era + 1];
  const saving = !!nextEra && army.length >= Math.round((6 + 2 * pl.era) * Math.min(1, lv.waveSize)) && workers.length >= 10 + pl.era + lv.advanceSlack;
  const roster = (b: EntityId): ProductionItem[] => {
    const k = s.c.kind[b];
    if (k === 'factory') return ['tank'];
    if (k === 'airfield') return ['aircraft'];
    // Barracks: a mix that leans on newer units as they unlock.
    const opts: ProductionItem[] = ['melee', 'melee', 'ranged'];
    if (unlocked('cavalry', pl.era)) opts.push('cavalry');
    if (unlocked('siege', pl.era) && ai.thinkCount % 4 === 0) opts.push('siege');
    if (unlocked('unique', pl.era)) opts.push('unique', 'unique');
    return opts;
  };
  const producers = mine(s, p).filter((id) => ['barracks', 'factory', 'airfield'].includes(s.c.kind[id]));

  // --- Upgrades: refit outdated lines right away; buy stat upgrades for lines
  // in use when there is money to spare. One research per building at a time.
  const inUse = new Set(army.map((id) => lineOf(s.c.kind[id])?.id));
  for (const b of producers) {
    const pr = s.c.production[b];
    if (s.c.construction[b] !== undefined || pr.queue.length >= 2 || pr.queue.some((q) => isResearch(q))) continue;
    const kinds = roster(b);
    const options = researchAt(s.c.kind[b]).filter((it) => {
      const r = parseResearch(it);
      return (inUse.has(r.line.id) || r.line.kinds.some((k) => kinds.includes(k))) && !blockReason(s, b, it);
    });
    const refit = options.find((it) => it.startsWith('refit.'));
    const techs = options.filter((it) => !it.startsWith('refit.'));
    let pick = refit;
    const studies = lv.research === 'eager' ? army.length >= 3 : lv.research === 'normal' ? !saving && army.length >= 5 : false;
    if (!pick && studies && techs.length) pick = techs[(ai.thinkCount + b) % techs.length];
    if (!pick) continue;
    const cost = itemCost(s, b, pick)!;
    const reserve = refit ? 50 : lv.research === 'eager' ? 120 : 200;
    if (res.food - (cost.food ?? 0) >= reserve && res.gold - (cost.gold ?? 0) >= (refit ? 0 : 60)) issue(s, { type: 'train', player: p, ids: [b], item: pick });
  }
  for (const b of producers) {
    if (saving) break;
    if (s.c.construction[b] !== undefined || s.c.production[b].queue.length >= 2 || popQ >= pop.max - 1 || army.length >= lv.armyCap) continue;
    const opts = roster(b);
    const item = opts[(ai.thinkCount + b) % opts.length];
    const cost = itemCost(s, b, item);
    if (cost && res.food - (cost.food ?? 0) >= 50 && canAfford(res, cost)) issue(s, { type: 'train', player: p, ids: [b], item });
  }
  if (capital && !saving && s.c.production[capital].queue.length < 2) {
    if (unlocked('hero', pl.era) && !blockReason(s, capital, 'hero') && res.food > 400) issue(s, { type: 'train', player: p, ids: [capital], item: 'hero' });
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

  // --- Advance eras when the economy can carry it.
  const next = ERAS[pl.era + 1];
  const advancing = mine(s, p).some((id) => s.c.production[id]?.queue.includes('advance'));
  if (capital && next && !advancing && workers.length >= 10 + pl.era + lv.advanceSlack && canAfford(res, next.advanceCost)) {
    issue(s, { type: 'train', player: p, ids: [capital], item: 'advance' });
  }

  // --- Defend home.
  const threats = s.entities.filter((id) => s.c.owner[id] !== p && KINDS[s.c.kind[id]].speed > 0 && s.c.inside[id] === undefined && distToEntity(s, home[0], home[1], id) < 14);
  // Raid bell: outnumbered at home, workers run for cover in the capital and towers; out again once clear.
  const fighters = threats.filter((id) => s.c.kind[id] !== 'worker');
  const guards = army.filter((id) => distToEntity(s, home[0], home[1], id) < 16);
  const bellAge = s.tick - ai.bellAt;
  if (fighters.length >= 3 && fighters.length > guards.length && !ai.bell && bellAge > BELL_COOLDOWN) {
    const shelters = mine(s, p).filter((id) => (KINDS[s.c.kind[id]].garrison ?? 0) > 0 && s.c.construction[id] === undefined);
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
    issue(s, { type: 'ungarrison', player: p, ids: mine(s, p).filter((id) => KINDS[s.c.kind[id]].garrison) });
  }
  if (lv.micro) micro(s, p, army, home);
  if (threats.length && army.length) {
    const [tx, ty] = center(s, threats[0]);
    const idleArmy = army.filter((id) => !s.c.combat[id].target);
    if (idleArmy.length) issue(s, { type: 'attackMove', player: p, ids: idleArmy, x: tx, y: ty });
    return;
  }
  // Hard: units left idle mid-wave (after a focused kill) keep pushing to the wave's target.
  if (lv.micro && ai.waveX >= 0) {
    const idle = army.filter((id) => !s.c.combat[id].target && !s.c.mover[id]?.path.length && distToEntity(s, home[0], home[1], id) > 14);
    if (idle.length) issue(s, { type: 'attackMove', player: p, ids: idle, x: ai.waveX, y: ai.waveY });
  }

  // --- Attack in waves.
  if (s.tick >= ai.nextAttack && army.length >= Math.max(3, Math.round(Math.min(5 + ai.waves * 2, 6 + 2 * pl.era) * lv.waveSize))) {
    const enemies = s.entities.filter((id) => s.c.owner[id] !== p && !s.players[s.c.owner[id]].defeated);
    const targetB = enemies.filter((id) => KINDS[s.c.kind[id]].isBuilding).sort((a, b) => (s.c.kind[a] === 'capital' ? -1 : 0) - (s.c.kind[b] === 'capital' ? -1 : 0) || a - b)[0] ?? enemies[0];
    if (targetB !== undefined) {
      const [tx, ty] = center(s, targetB);
      // Stage at a reachable tile next to the target.
      const gx = Math.floor(tx);
      const gy = Math.floor(ty);
      const x = isPassable(s.map, gx, gy) ? tx : tx + 2;
      issue(s, { type: 'attackMove', player: p, ids: army, x, y: ty });
      ai.waveX = x;
      ai.waveY = ty;
      ai.waves++;
      say(s, p, -1, factionOf(pl.faction).taunts.attack.replace('{n}', String(ai.waves)));
      ai.nextAttack = s.tick + lv.waveGap;
    }
  }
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
