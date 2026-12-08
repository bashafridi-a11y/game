import type { Command } from '../engine/commands';
import { ResourceKind, idx, inBounds, isPassable } from '../engine/map';
import { RESOURCE_NAME } from '../engine/resources';
import { populationOf, populationWithQueued, say, type EntityId, type GameState, type ResourceName } from '../engine/state';
import { canAfford, canPlace, nearestDropSite, nearestResource, distToEntity } from '../engine/world';
import { ERAS } from '../entities/eras';
import { ARMY_KINDS, KINDS, unlocked, type EntityKind, type ProductionItem } from '../entities/types';
import { factionOf } from '../entities/factions';
import { blockReason, costOf, itemCost } from './production';
import { isResearch, lineOf, parseResearch, researchAt } from '../entities/upgrades';
import { applyCommand } from './commands';

/**
 * Computer opponent. Runs inside the deterministic simulation and acts only
 * by issuing the same Commands a human would. Thinks twice a second.
 */
const THINK_EVERY = 10;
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
function findSpot(s: GameState, kind: EntityKind, cx: number, cy: number, minR: number, maxR: number): [number, number] | null {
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

function issue(s: GameState, cmd: Command): void {
  applyCommand(s, cmd);
}

export function aiSystem(s: GameState): void {
  for (const pl of s.players) {
    if (!pl.ai || pl.defeated) continue;
    if ((s.tick + pl.id * 5) % THINK_EVERY !== 0) continue;
    think(s, pl.id);
  }
}

function think(s: GameState, p: number): void {
  const ai = s.ai[p];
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
        const spot = findSpot(s, 'farm', home[0], home[1], 3, 12);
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
  if (popQ >= pop.max - 2 && pop.max < 200 && !housesBuilding) build('house', home, 4, 12);

  // --- Workers.
  const workerTarget = Math.min(30, 16 + pl.era * 2);
  if (capital && workers.length < workerTarget && s.c.production[capital].queue.length < 2 && popQ < pop.max) {
    issue(s, { type: 'train', player: p, ids: [capital], item: 'worker' });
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

  // Save up for the next era once a small guard exists (unless under attack).
  const nextEra = ERAS[pl.era + 1];
  const saving = !!nextEra && army.length >= 6 + 2 * pl.era && workers.length >= 10 + pl.era;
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
    if (!pick && !saving && army.length >= 5 && techs.length) pick = techs[(ai.thinkCount + b) % techs.length];
    if (!pick) continue;
    const cost = itemCost(s, b, pick)!;
    const reserve = refit ? 50 : 200;
    if (res.food - (cost.food ?? 0) >= reserve && res.gold - (cost.gold ?? 0) >= (refit ? 0 : 60)) issue(s, { type: 'train', player: p, ids: [b], item: pick });
  }
  for (const b of producers) {
    if (saving) break;
    if (s.c.construction[b] !== undefined || s.c.production[b].queue.length >= 2 || popQ >= pop.max - 1 || army.length >= 45) continue;
    const opts = roster(b);
    const item = opts[(ai.thinkCount + b) % opts.length];
    const cost = itemCost(s, b, item);
    if (cost && res.food - (cost.food ?? 0) >= 50 && canAfford(res, cost)) issue(s, { type: 'train', player: p, ids: [b], item });
  }
  if (capital && !saving && s.c.production[capital].queue.length < 2) {
    if (unlocked('hero', pl.era) && !blockReason(s, capital, 'hero') && res.food > 400) issue(s, { type: 'train', player: p, ids: [capital], item: 'hero' });
    else if (army.length >= 6 && mine(s, p, 'healer').length < Math.floor(army.length / 8) && !blockReason(s, capital, 'healer')) issue(s, { type: 'train', player: p, ids: [capital], item: 'healer' });
  }

  // --- Strikes: charge the silo, launch at the biggest enemy building.
  for (const silo of mine(s, p, 'silo')) {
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
  if (capital && next && !advancing && workers.length >= 10 + pl.era && canAfford(res, next.advanceCost)) {
    issue(s, { type: 'train', player: p, ids: [capital], item: 'advance' });
  }

  // --- Defend home.
  const threats = s.entities.filter((id) => s.c.owner[id] !== p && KINDS[s.c.kind[id]].speed > 0 && distToEntity(s, home[0], home[1], id) < 14);
  if (threats.length && army.length) {
    const [tx, ty] = center(s, threats[0]);
    const idleArmy = army.filter((id) => !s.c.combat[id].target);
    if (idleArmy.length) issue(s, { type: 'attackMove', player: p, ids: idleArmy, x: tx, y: ty });
    return;
  }

  // --- Attack in waves.
  if (s.tick >= ai.nextAttack && army.length >= Math.min(5 + ai.waves * 2, 6 + 2 * pl.era)) {
    const enemies = s.entities.filter((id) => s.c.owner[id] !== p && !s.players[s.c.owner[id]].defeated);
    const targetB = enemies.filter((id) => KINDS[s.c.kind[id]].isBuilding).sort((a, b) => (s.c.kind[a] === 'capital' ? -1 : 0) - (s.c.kind[b] === 'capital' ? -1 : 0) || a - b)[0] ?? enemies[0];
    if (targetB !== undefined) {
      const [tx, ty] = center(s, targetB);
      // Stage at a reachable tile next to the target.
      const gx = Math.floor(tx);
      const gy = Math.floor(ty);
      const x = isPassable(s.map, gx, gy) ? tx : tx + 2;
      issue(s, { type: 'attackMove', player: p, ids: army, x, y: ty });
      ai.waves++;
      say(s, p, -1, factionOf(pl.faction).taunts.attack.replace('{n}', String(ai.waves)));
      ai.nextAttack = s.tick + 20 * 75;
    }
  }
}
