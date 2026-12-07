import type { Command } from '../engine/commands';
import { ResourceKind, idx, inBounds, isPassable } from '../engine/map';
import { RESOURCE_NAME } from '../engine/resources';
import { populationOf, populationWithQueued, type EntityId, type GameState, type ResourceName } from '../engine/state';
import { canAfford, canPlace, nearestDropSite, nearestResource, distToEntity } from '../engine/world';
import { ERAS } from '../entities/eras';
import { KINDS, type EntityKind } from '../entities/types';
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
  const army = mine(s, p).filter((id) => s.c.kind[id] === 'melee' || s.c.kind[id] === 'ranged');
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
      if (name === 'food' && canAfford(res, KINDS.farm.cost)) {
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
    if (!canAfford(res, KINDS[kind].cost)) return false;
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

  // --- Military.
  const barracks = mine(s, p, 'barracks');
  const wantBarracks = pl.era >= 3 ? 2 : 1;
  if (barracks.length < wantBarracks && workers.length >= 8 && !sites.some((id) => s.c.kind[id] === 'barracks')) build('barracks', home, 5, 14);
  // Save up for the next era once a small guard exists (unless under attack).
  const nextEra = ERAS[pl.era + 1];
  const saving = !!nextEra && army.length >= 6 + 2 * pl.era && workers.length >= 10 + pl.era;
  for (const b of barracks) {
    if (saving) break;
    if (s.c.construction[b] !== undefined || s.c.production[b].queue.length >= 2 || popQ >= pop.max || army.length >= 40) continue;
    const item = (ai.thinkCount + b) % 3 === 0 ? 'ranged' : 'melee';
    const reserve = { food: 50 };
    const cost = KINDS[item].cost;
    if (res.food - (cost.food ?? 0) >= reserve.food && canAfford(res, cost)) issue(s, { type: 'train', player: p, ids: [b], item });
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
      ai.nextAttack = s.tick + 20 * 75;
    }
  }
}
