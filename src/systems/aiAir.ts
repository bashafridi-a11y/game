import { populationOf, populationWithQueued, type EntityId, type GameState, type Resources } from '../engine/state';
import { canAfford, distToEntity } from '../engine/world';
import { idx, inBounds } from '../engine/map';
import { maxHpFor, rangeFor } from '../engine/stats';
import { KINDS, WING_KINDS, type EntityKind, type ProductionItem } from '../entities/types';
import { available, nextEra } from './unlocks';
import { difficulty } from '../entities/difficulty';
import { applyCommand } from './commands';
import { blockReason, costOf, itemCost } from './production';
import { airportOf, baysFree } from './airport';
import { carrierOf } from './flight';

/**
 * The computer's air war. Bombers raid enemy buildings with fighters flying
 * escort, away from the flak it has seen; fighters otherwise guard the home
 * sky. On the ground it answers the aircraft it has seen (or expects, in the
 * later eras) with flak batteries. Acts only through Commands.
 */

/** Fighters go after enemy aircraft this close to home. */
const HOME_SKY = 18;
/** A raid is over after this long. */
const RAID_TIME = 60 * 20;

export interface AirContext {
  home: [number, number];
  /** Unit vector from home toward the enemy. */
  toFoe: [number, number];
  saving: boolean;
  /** Put up a building near a point; false if there is no room, builder or money. */
  build: (kind: EntityKind, near: [number, number], minR: number, maxR: number) => boolean;
}

/** Is the ground at a building known to this player (seen now or before)? */
function known(s: GameState, p: number, id: EntityId): boolean {
  const pos = s.c.position[id];
  const x = Math.floor(pos.x + KINDS[s.c.kind[id]].size / 2);
  const y = Math.floor(pos.y + KINDS[s.c.kind[id]].size / 2);
  return inBounds(s.map, x, y) && (s.fog[p]?.[idx(s.map, x, y)] ?? 0) > 0;
}

/** Enemy buildings this player knows of that shoot at aircraft. */
function knownFlak(s: GameState, p: number): EntityId[] {
  return s.entities.filter((id) => s.c.owner[id] !== p && KINDS[s.c.kind[id]].isBuilding && KINDS[s.c.kind[id]].antiAir && s.c.construction[id] === undefined && known(s, p, id));
}

/** What to bomb: the enemy's works, preferring those out of reach of the anti-air guns seen so far. */
export function bombTarget(s: GameState, p: number, home: [number, number]): EntityId {
  const guns = knownFlak(s, p);
  // What losing it costs them, in "tiles of detour".
  const WORTH: Partial<Record<EntityKind, number>> = { silo: 30, airfield: 22, factory: 18, workshop: 14, repairshop: 10, barracks: 12, stable: 12, academy: 10, mint: 14, market: 6, dock: 8, storehouse: 6, quarry: 6, lumberyard: 6, bombard: 8, capital: 6 };
  let best = 0;
  let bestScore = -Infinity;
  for (const id of s.entities) {
    const o = s.c.owner[id];
    const def = KINDS[s.c.kind[id]];
    if (o === p || s.players[o]?.defeated || !def.isBuilding || def.fortification || s.c.kind[id] === 'farm') continue;
    const pos = s.c.position[id];
    const cx = pos.x + def.size / 2;
    const cy = pos.y + def.size / 2;
    const danger = guns.reduce((n, g) => n + (distToEntity(s, cx, cy, g) <= rangeFor(s, g) ? (s.c.kind[g] === 'flak' ? 14 : 5) : 0), 0);
    const score = (WORTH[s.c.kind[id]] ?? 0) - danger - Math.hypot(cx - home[0], cy - home[1]) * 0.3 - (known(s, p, id) ? 0 : 10);
    if (score > bestScore) {
      bestScore = score;
      best = id;
    }
  }
  return best;
}

/** One think of the air war. Returns what the next aircraft (or the airfield) costs while it waits for the money. */
export function airThink(s: GameState, p: number, ctx: AirContext): Partial<Resources> | null {
  if (!(['flak', 'airfield'] as const).some((k) => available(s, p, k))) return null;
  const wish = wingAndFlak(s, p, ctx);
  flyWing(s, p, ctx.home);
  return wish;
}

/** Build flak and train the wing. */
function wingAndFlak(s: GameState, p: number, ctx: AirContext): Partial<Resources> | null {
  const ai = s.ai[p];
  const lv = difficulty(ai.level);
  const pl = s.players[p];
  const { home, toFoe, saving, build } = ctx;
  const own = (kind: EntityKind) => s.entities.filter((id) => s.c.owner[id] === p && s.c.kind[id] === kind && !carrierOf(s, id));
  const seen = ai.intel.air ?? 0;

  // --- Flak: one battery on the enemy's side of town, more when their aircraft have been seen.
  const flak = own('flak');
  const flakWant = lv.research === 'none' ? (seen >= 1 ? 1 : 0) : Math.min(3, (seen > 0 || pl.era >= 6 ? 1 : 0) + Math.floor(seen / 3));
  if (available(s, p, 'flak') && flak.length < flakWant && !flak.some((id) => s.c.construction[id] !== undefined) && (!saving || seen >= 1) && canAfford(pl.resources, costOf('flak', pl.faction))) {
    const turn = [0, 2.2, -2.2][flak.length];
    const dx = toFoe[0] * Math.cos(turn) - toFoe[1] * Math.sin(turn);
    const dy = toFoe[0] * Math.sin(turn) + toFoe[1] * Math.cos(turn);
    build('flak', [home[0] + dx * 6, home[1] + dy * 6], 0, 8);
  }

  // --- The wing: a pair of bombers and their escort, more fighters against an air force.
  const bombers = own('bomber');
  const fighters = own('fighter');
  const fields = own('airfield').filter((id) => s.c.construction[id] === undefined);
  const field = fields.find((id) => baysFree(s, id) > 0) ?? fields[0];
  if (field === undefined) return own('airfield').length || !available(s, p, 'airfield') ? null : costOf('airfield', pl.faction);
  if (baysFree(s, field) <= 0) return null;
  const queue = s.c.production[field].queue;
  const count = (k: EntityKind, have: EntityId[]) => have.length + queue.filter((q) => q === k).length;
  const bomberWant = Math.max(1, Math.round((pl.era - 3) * lv.waveSize));
  const fighterWant = Math.min(6, 1 + Math.ceil(seen * 0.6) + Math.floor(bombers.length / 2));
  const popQ = populationWithQueued(s, p);
  const buy = (item: EntityKind & ProductionItem) => {
    const cost = itemCost(s, field, item)!;
    if (queue.length >= 2 || popQ + KINDS[item].pop > populationOf(s, p).max) return null;
    if (!canAfford(pl.resources, cost)) return cost;
    if (!blockReason(s, field, item)) applyCommand(s, { type: 'train', player: p, ids: [field], item });
    return null;
  };
  // Money beyond what the next era costs may go into bombers.
  const era = nextEra(s, p)?.advanceCost;
  const spare = (item: EntityKind & ProductionItem) => (['wood', 'gold'] as const).every((k) => pl.resources[k] >= (era?.[k] ?? 0) + (itemCost(s, field, item)![k] ?? 0));
  // Enemies in the air are answered even while saving for the next era.
  if (count('fighter', fighters) < fighterWant && (!saving || seen >= 1)) return buy('fighter');
  if (count('bomber', bombers) < bomberWant && (!saving || spare('bomber'))) return buy('bomber');
  return null;
}

/** Guard the home sky and send out bombing raids. */
function flyWing(s: GameState, p: number, home: [number, number]): void {
  const ai = s.ai[p];
  const lv = difficulty(ai.level);
  const wing = s.entities.filter((id) => s.c.owner[id] === p && WING_KINDS.includes(s.c.kind[id]) && !carrierOf(s, id)); // a carrier's planes have their own work
  if (!wing.length) return;
  const issue = (cmd: Parameters<typeof applyCommand>[1]) => applyCommand(s, cmd);
  const bombers = wing.filter((id) => s.c.kind[id] === 'bomber');
  const fighters = wing.filter((id) => s.c.kind[id] === 'fighter');
  const field = s.entities.find((id) => s.c.owner[id] === p && s.c.kind[id] === 'airfield' && s.c.construction[id] === undefined);

  // --- Guard the home sky.
  const intruders = s.entities.filter((id) => s.c.owner[id] !== p && KINDS[s.c.kind[id]].flying && distToEntity(s, home[0], home[1], id) < HOME_SKY);
  if (intruders.length) {
    const free = fighters.filter((id) => !ai.airRaid.includes(id) && !s.c.combat[id].target);
    if (free.length) issue({ type: 'attack', player: p, ids: free, target: intruders[0] });
  }

  // --- Bombing raids.
  const base = field !== undefined ? s.c.position[field] : undefined;
  const nest: [number, number] = base ? [base.x + KINDS.airfield.size / 2, base.y + KINDS.airfield.size / 2] : home;
  const fit = (id: EntityId) => s.c.health[id] >= maxHpFor(s, id) * 0.7;
  ai.airRaid = ai.airRaid.filter((id) => s.c.kind[id] !== undefined);
  if (ai.airRaid.length) {
    // Anyone badly shot up limps home; once the bombers are gone, spent or out of time, so does the rest.
    const back = ai.airRaid.filter((id) => s.c.health[id] < maxHpFor(s, id) * 0.4);
    ai.airRaid = ai.airRaid.filter((id) => !back.includes(id));
    const over = !ai.airRaid.some((id) => s.c.kind[id] === 'bomber') || s.c.kind[ai.airTarget] === undefined || s.tick > ai.nextAirRaid - lv.waveGap + RAID_TIME;
    if (over) {
      back.push(...ai.airRaid);
      ai.airRaid = [];
      ai.airTarget = 0;
    }
    // Back to their bays; those without one circle at home.
    for (const b of new Set(back.map((id) => airportOf(s, id)))) {
      const ids = back.filter((id) => airportOf(s, id) === b);
      if (b) issue({ type: 'base', player: p, ids, target: b });
      else issue({ type: 'move', player: p, ids, x: nest[0], y: nest[1] });
    }
    return;
  }
  const ready = bombers.filter(fit);
  if (ready.length < 2 || s.tick < ai.nextAirRaid || s.mission?.vars.aiHoldStrikes) return;
  const target = bombTarget(s, p, home);
  if (!target) return;
  // Half the fighters stay to guard the sky.
  const escort = fighters.filter(fit).slice(0, Math.ceil(fighters.length / 2));
  const tp = s.c.position[target];
  const half = KINDS[s.c.kind[target]].size / 2;
  issue({ type: 'attack', player: p, ids: ready, target });
  if (escort.length) issue({ type: 'attackMove', player: p, ids: escort, x: tp.x + half, y: tp.y + half });
  ai.airRaid = [...ready, ...escort];
  ai.airTarget = target;
  ai.nextAirRaid = s.tick + lv.waveGap;
}
