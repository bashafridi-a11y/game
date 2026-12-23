import { nearestFreeTiles } from '../engine/pathfinding';
import { SIM_DT, populationOf, say, spawn, type EntityId, type GameState, type Resources } from '../engine/state';
import { canAfford, pay, refund } from '../engine/world';
import { ERAS } from '../entities/eras';
import { displayName, factionOf } from '../entities/factions';
import { decreeSpeed } from '../entities/decrees';
import { ADVANCE_TIME, KINDS, SCAN, STRIKE, isUnitItem, kindDef, unlocked, type EntityKind, type ProductionItem } from '../entities/types';
import { REFIT_TIME, TECH_LEVELS, isResearch, parseResearch, refitCost, researchAt, techCost, techEra, techTime, type ResearchItem } from '../entities/upgrades';
import { DEFENCE_LEVELS, MAX_DEFENCE_LEVEL, defenceCost, defenceEra, defenceTime } from '../entities/defences';
import { STUDY_LEVELS, isStudy, studyCost, studyLevel, studyMul, studyOf } from '../entities/studies';
import { keepHealthRatio, levelOf, techLevel, unitEra } from '../engine/stats';
import type { Player } from '../engine/state';
import { groupMove, passableFn, sailableFn } from './movement';
import { canGather, orderGather } from './economy';
import { startSurvey } from './recon';
import { baysFree, parkNew } from './airport';
import { idx, inBounds } from '../engine/map';

export const MAX_QUEUE = 5;

/** Cost of a kind for a faction (Tidewardens build with less wood). */
export function costOf(kind: EntityKind, faction: string): Partial<Resources> {
  const c = { ...kindDef(kind, faction).cost };
  if (KINDS[kind].isBuilding && c.wood) c.wood = Math.round(c.wood * factionOf(faction).buildingWood);
  return c;
}

export function itemCost(s: GameState, building: EntityId, item: ProductionItem): Partial<Resources> | null {
  const pl = s.players[s.c.owner[building]];
  if (item === 'advance') return ERAS[pl.era + 1]?.advanceCost ?? null;
  if (item === 'strike') return STRIKE.cost;
  if (item === 'scan') return SCAN.cost;
  if (item === 'fortify') return defenceCost(s.c.kind[building], levelOf(s, building) + 1, costOf(s.c.kind[building], pl.faction));
  if (isResearch(item)) return researchCost(pl, item);
  return costOf(item, pl.faction);
}

/** Next level a research item would reach for a player (refits: the target era). */
export function researchLevel(pl: Player, item: ResearchItem): number {
  if (isStudy(item)) return studyLevel(pl, studyOf(item).id) + 1;
  const r = parseResearch(item);
  return r.refit ? pl.era : techLevel(pl, r.line.id, r.stat!) + 1;
}

export function researchCost(pl: Player, item: ResearchItem): Partial<Resources> | null {
  if (isStudy(item)) {
    const n = researchLevel(pl, item);
    return n > STUDY_LEVELS ? null : studyCost(studyOf(item), n);
  }
  const r = parseResearch(item);
  if (r.refit) return refitCost(r.line, pl.era);
  const lvl = researchLevel(pl, item);
  return lvl > TECH_LEVELS ? null : techCost(r.line, r.stat!, lvl);
}

/** Why a research item can't be started by this player right now (ignoring cost and building), or null. */
export function researchBlock(s: GameState, player: number, item: ResearchItem): string | null {
  const pl = s.players[player];
  const queued = s.entities.some((id) => s.c.owner[id] === player && !!s.c.production[id]?.queue.includes(item));
  if (queued) return 'Already researching';
  if (isStudy(item)) {
    const n = researchLevel(pl, item);
    if (n > STUDY_LEVELS) return 'Fully upgraded';
    const need = studyOf(item).eras[n - 1];
    return pl.era < need ? `Requires ${ERAS[need].name}` : null;
  }
  const r = parseResearch(item);
  if (r.refit) {
    if (pl.era < r.line.minEra) return `Requires ${ERAS[r.line.minEra].name}`;
    if (unitEra(pl, r.line.kinds[0]) >= pl.era) return 'Line is up to date';
    return null;
  }
  const lvl = researchLevel(pl, item);
  if (lvl > TECH_LEVELS) return 'Fully upgraded';
  const era = techEra(r.line, lvl);
  if (pl.era < era) return `Requires ${ERAS[era].name}`;
  return null;
}

/** Seconds an item takes. `level` is the level a research or fortify item would reach; `kind` the building being fortified. */
export function itemTime(item: ProductionItem, faction = '', level = 1, kind: EntityKind = 'tower'): number {
  if (item === 'advance') return ADVANCE_TIME * factionOf(faction).advanceTime;
  if (item === 'strike') return STRIKE.time;
  if (item === 'scan') return SCAN.time;
  if (isResearch(item)) return item.startsWith('refit.') ? REFIT_TIME : techTime(level);
  if (item === 'fortify') return defenceTime(kind, level);
  return kindDef(item, faction).buildTime;
}

/** Seconds the item at the front of a building's queue takes. */
export function frontTime(s: GameState, building: EntityId): number {
  const pl = s.players[s.c.owner[building]];
  const item = s.c.production[building].queue[0];
  if (item === 'fortify') return itemTime(item, pl.faction, levelOf(s, building) + 1, s.c.kind[building]);
  const speed = isUnitItem(item) ? decreeSpeed(pl.decrees, 'train') * studyMul(pl, 'drill') : isResearch(item) ? studyMul(pl, 'scholarship') : item === 'strike' ? studyMul(pl, 'charging') : item === 'scan' ? studyMul(pl, 'constellation') : 1;
  return itemTime(item, pl.faction, isResearch(item) ? researchLevel(pl, item) : 1) / speed;
}

/** Why an item can't be queued right now, or null if it can. */
/** Does the player own the finished building this kind calls for (if any)? */
export function hasNeeds(s: GameState, player: number, kind: EntityKind): boolean {
  const need = KINDS[kind].needs;
  return !need || s.entities.some((id) => s.c.owner[id] === player && s.c.kind[id] === need && s.c.construction[id] === undefined);
}

export function blockReason(s: GameState, building: EntityId, item: ProductionItem): string | null {
  const pr = s.c.production[building];
  if (!pr || s.c.construction[building] !== undefined) return 'Not ready';
  const research = isResearch(item);
  if (research ? !researchAt(s.c.kind[building]).includes(item) : !kindDef(s.c.kind[building], s.players[s.c.owner[building]].faction).trains?.includes(item)) return 'Not trained here';
  if (pr.queue.length >= MAX_QUEUE) return 'Queue full';
  const player = s.players[s.c.owner[building]];
  if (research) {
    const why = researchBlock(s, player.id, item);
    if (why) return why;
  }
  const mine = (pred: (id: EntityId) => boolean) => s.entities.some((id) => s.c.owner[id] === player.id && pred(id));
  if (item === 'advance') {
    if (!ERAS[player.era + 1]) return 'Final era reached';
    if (mine((id) => !!s.c.production[id]?.queue.includes('advance'))) return 'Already advancing';
  } else if (item === 'fortify') {
    const lvl = levelOf(s, building) + 1;
    if (lvl > MAX_DEFENCE_LEVEL) return 'Fully upgraded';
    if (pr.queue.includes('fortify')) return 'Already upgrading';
    const era = defenceEra(s.c.kind[building], lvl);
    if (player.era < era) return `Requires ${ERAS[era].name}`;
  } else if (isUnitItem(item)) {
    if (!unlocked(item, player.era)) return `Requires ${ERAS[KINDS[item].minEra ?? 0].name}`;
    if (!hasNeeds(s, player.id, item)) return `Requires ${displayName(KINDS[item].needs!, player.era, player.faction)}`;
    if (s.c.kind[building] === 'airfield' && baysFree(s, building) <= 0) return 'Every bay is taken: build another airport';
    if (KINDS[item].maxOne && mine((id) => s.c.kind[id] === item || !!s.c.production[id]?.queue.includes(item))) return 'Only one at a time';
  }
  const cost = itemCost(s, building, item);
  if (!cost || !canAfford(player.resources, cost)) return 'Not enough resources';
  return null;
}

/** Validate, charge and enqueue. Returns false if not allowed. */
export function enqueue(s: GameState, building: EntityId, item: ProductionItem): boolean {
  if (blockReason(s, building, item)) return false;
  const player = s.players[s.c.owner[building]];
  pay(player.resources, itemCost(s, building, item)!);
  s.c.production[building].queue.push(item);
  return true;
}

export function cancelLast(s: GameState, building: EntityId): void {
  const pr = s.c.production[building];
  if (!pr || !pr.queue.length) return;
  const item = pr.queue[pr.queue.length - 1];
  const cost = itemCost(s, building, item);
  pr.queue.pop();
  if (cost) refund(s.players[s.c.owner[building]].resources, cost);
  if (!pr.queue.length) pr.progress = 0;
}

function advanceEra(s: GameState, player: number): void {
  const pl = s.players[player];
  if (!ERAS[pl.era + 1]) return;
  // Buildings, workers, healers and heroes upgrade in place (keeping their
  // health ratio); soldier lines wait for a refit at their building.
  keepHealthRatio(s, s.entities.filter((id) => s.c.owner[id] === player), () => pl.era++);
  for (const other of s.players) {
    if (other.id === player) continue;
    const taunts = factionOf(pl.faction).taunts;
    if (pl.ai) say(s, player, -1, taunts.era.replace('{era}', ERAS[pl.era].name));
    else if (other.ai) say(s, other.id, -1, factionOf(other.faction).taunts.playerEra.replace('{era}', ERAS[pl.era].name));
  }
}

/** Apply a finished research item (to every unit of its line, or for a study to everything owned), keeping health ratios. */
export function completeResearch(s: GameState, player: number, item: ResearchItem): void {
  const pl = s.players[player];
  if (isStudy(item)) {
    const d = studyOf(item);
    const lvl = Math.min(STUDY_LEVELS, studyLevel(pl, d.id) + 1);
    keepHealthRatio(s, s.entities.filter((id) => s.c.owner[id] === player), () => (pl.tech[item] = lvl));
    say(s, -1, player, `${d.names[lvl - 1]} learned: ${d.describe(lvl * d.perLevel)}.`);
    return;
  }
  const r = parseResearch(item);
  const units = s.entities.filter((id) => s.c.owner[id] === player && r.line.kinds.includes(s.c.kind[id]));
  keepHealthRatio(s, units, () => {
    if (r.refit) pl.lineEra[r.line.id] = pl.era;
    else pl.tech[item] = techLevel(pl, r.line.id, r.stat!) + 1;
  });
}

/** Raise a tower or castle one level, keeping its health ratio. */
export function fortify(s: GameState, id: EntityId): void {
  const lvl = levelOf(s, id) + 1;
  if (lvl > MAX_DEFENCE_LEVEL) return;
  keepHealthRatio(s, [id], () => (s.c.level[id] = lvl));
  const kind = s.c.kind[id];
  const owner = s.players[s.c.owner[id]];
  say(s, -1, owner.id, `${displayName(kind, owner.era, owner.faction)} raised to level ${DEFENCE_LEVELS[lvl - 1].name}.`);
}

/** Training queues, era research, upgrades and silo charging. */
export function productionSystem(s: GameState): void {
  for (const id of [...s.entities]) {
    const pr = s.c.production[id];
    if (!pr || !pr.queue.length || s.c.construction[id] !== undefined) continue;
    const item = pr.queue[0];
    const owner = s.c.owner[id];
    if (isUnitItem(item)) {
      const pop = populationOf(s, owner);
      if (pop.current + KINDS[item].pop > pop.max) continue; // housed out: wait
    }
    pr.progress += SIM_DT;
    if (pr.progress < frontTime(s, id)) continue;
    pr.progress = 0;
    pr.queue.shift();
    if (isResearch(item)) {
      completeResearch(s, owner, item);
      continue;
    }
    if (item === 'advance') {
      advanceEra(s, owner);
      continue;
    }
    if (item === 'strike') {
      pr.ready++;
      say(s, -1, owner, 'Strike charged and ready to launch.');
      continue;
    }
    if (item === 'scan') {
      pr.ready++;
      say(s, -1, owner, 'Satellite in position: a scan is ready.');
      continue;
    }
    if (item === 'fortify') {
      fortify(s, id);
      continue;
    }
    const bp = s.c.position[id];
    const size = KINDS[s.c.kind[id]].size;
    // Ships are launched on the nearest water beside the dock.
    const pass = KINDS[item].flying ? () => true : KINDS[item].naval ? sailableFn(s) : passableFn(s, owner);
    const spot = KINDS[item].naval
      ? nearestFreeTiles(s.map, bp.x + size / 2, bp.y + size / 2, 1, pass, size + 4)[0]
      : nearestFreeTiles(s.map, bp.x + size / 2, bp.y + size + 0.5, 1, pass)[0];
    if (!spot) continue;
    // From a carrier an aeroplane takes off along the deck.
    const deck = !!KINDS[s.c.kind[id]].deck;
    const unit = spawn(s, item, owner, deck ? bp.x : spot[0] + 0.5, deck ? bp.y : spot[1] + 0.5);
    if (s.c.kind[id] === 'airfield') parkNew(s, unit, id);
    if (pr.rallyX >= 0) {
      // Workers rallied onto a resource go straight to work.
      const rx = Math.floor(pr.rallyX);
      const ry = Math.floor(pr.rallyY);
      if (s.c.worker[unit] && inBounds(s.map, rx, ry) && canGather(s, unit, s.map.resource[idx(s.map, rx, ry)])) orderGather(s, unit, rx, ry);
      else groupMove(s, [unit], pr.rallyX, pr.rallyY);
    } else if (item === 'drone') startSurvey(s, unit);
    else if (KINDS[s.c.kind[id]].deck && KINDS[item].winged) s.c.base[unit] = id;
  }
}
