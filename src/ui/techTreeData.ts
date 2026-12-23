import type { Resources } from '../engine/state';
import { DEFENCE_LEVELS, MAX_DEFENCE_LEVEL, defenceCost, defenceEra, describeLevel } from '../entities/defences';
import { ERAS } from '../entities/eras';
import { displayName } from '../entities/factions';
import { STUDY_LEVELS, studiesAt, studyCost, type StudyId } from '../entities/studies';
import { COUNTERS, KINDS, unlocked, SCAN, STRIKE, isUnitItem, kindDef, type EntityKind, type UnitRole } from '../entities/types';
import { LINES, STATS, TECH_LEVELS, techCost, techEra, type TechStat } from '../entities/upgrades';
import { costOf } from '../systems/production';

/**
 * What every building unlocks, era by era, worked out from the game data (no
 * DOM, so it is testable). Nothing here lists a unit or building by name: a
 * new kind, study or upgrade line shows up on the tech tree by itself.
 */
interface Base {
  /** Era (index into ERAS) in which it becomes available. */
  era: number;
  name: string;
  cost: Partial<Resources>;
}
/** A unit or building, or a later era's version of one (`from` is what it was called before). */
export interface KindItem extends Base {
  type: 'kind';
  kind: EntityKind;
  from?: string;
}
/** Something a building does that is neither a unit nor research, e.g. charging a strike. */
export interface PowerItem extends Base {
  type: 'power';
  id: string;
  text: string;
}
/** One level of a study, a unit line's upgrade, or a tower's own level. */
export interface ResearchStep extends Base {
  type: 'research';
  icon: { study: StudyId } | { stat: TechStat } | { fortify: true };
  /** Key in `player.tech`; none for tower levels, which each building has of its own. */
  tech?: string;
  level: number;
  /** The unit line it belongs to, where a building looks after several. */
  line?: string;
  text: string;
}
export type TreeItem = KindItem | PowerItem | ResearchStep;

export interface TreeCell {
  /** The building itself: opening in this era, or getting a new name. */
  building: KindItem | null;
  makes: Array<KindItem | PowerItem>;
  research: ResearchStep[];
}
export type TreeGroup = 'town' | 'army' | 'defence';
export interface TreeRow {
  building: EntityKind;
  group: TreeGroup;
  /** Era in which it can first be built. */
  opens: number;
  /** One cell for each era. */
  cells: TreeCell[];
}

export const GROUP_NAME: Record<TreeGroup, string> = { town: 'Town and trade', army: 'Armies', defence: 'Defences' };
const GROUPS = Object.keys(GROUP_NAME) as TreeGroup[];

/** Words for the special jobs. One without an entry still appears, under its own id. */
const POWERS: Record<string, { name: string; text: string; cost: Partial<Resources> }> = {
  strike: { name: 'Strike', text: `Charges a strike that hits everything within ${STRIKE.radius} tiles, friend and foe.`, cost: STRIKE.cost },
  scan: { name: 'Satellite scan', text: `Shows everything within ${SCAN.radius} tiles of any spot for ${SCAN.seconds} seconds.`, cost: SCAN.cost },
};

const opensIn = (kind: EntityKind, faction: string): number => kindDef(kind, faction).minEra ?? 0;
const trainsAt = (b: EntityKind, faction: string) => kindDef(b, faction).trains ?? [];

function groupOf(kind: EntityKind, faction: string): TreeGroup {
  const d = kindDef(kind, faction);
  if (kind === 'capital') return 'town';
  if (d.fortification || d.attack) return 'defence';
  const fights = trainsAt(kind, faction).some((t) => (isUnitItem(t) ? kindDef(t, faction).role !== 'civilian' : t !== 'advance' && t !== 'fortify'));
  return fights ? 'army' : 'town';
}

/** Every building a people can own, by group and then by the era it opens in. */
function buildings(faction: string): EntityKind[] {
  const all = (Object.keys(KINDS) as EntityKind[]).filter((k) => KINDS[k].isBuilding);
  const rank = (k: EntityKind) => GROUPS.indexOf(groupOf(k, faction)) * 100 + opensIn(k, faction);
  return all.sort((a, b) => rank(a) - rank(b));
}

/** Where a unit can be made, the earliest building first. */
export function madeAt(kind: EntityKind, faction: string): EntityKind[] {
  return buildings(faction)
    .filter((b) => trainsAt(b, faction).includes(kind))
    .sort((a, b) => opensIn(a, faction) - opensIn(b, faction));
}

/** A kind in the era it first appears, then once for every era that gives it a new name. */
function versions(kind: EntityKind, faction: string, start: number): KindItem[] {
  const out: KindItem[] = [];
  for (let era = start; era < ERAS.length && (era === start || unlocked(kind, era)); era++) {
    const name = displayName(kind, era, faction);
    const last = out[out.length - 1];
    if (last?.name !== name) out.push({ type: 'kind', kind, era, name, cost: costOf(kind, faction), from: last?.name });
  }
  return out;
}

function researchOf(b: EntityKind, faction: string): ResearchStep[] {
  const opens = opensIn(b, faction);
  const out: ResearchStep[] = [];
  for (const d of studiesAt(b))
    for (let level = 1; level <= STUDY_LEVELS; level++)
      out.push({ type: 'research', icon: { study: d.id }, tech: `study.${d.id}`, level, era: Math.max(opens, d.eras[level - 1]), name: d.names[level - 1], cost: studyCost(d, level), text: `${d.label} ${DEFENCE_LEVELS[level - 1]?.name ?? level}: ${d.describe(Math.round(level * d.perLevel * 100) / 100)}` });
  for (const line of LINES) {
    if (line.building !== b) continue;
    for (const stat of line.stats)
      for (let level = 1; level <= TECH_LEVELS; level++)
        out.push({ type: 'research', icon: { stat }, tech: `${line.id}.${stat}`, line: line.name, level, era: Math.max(opens, techEra(line, level)), name: STATS[stat].names[level - 1], cost: techCost(line, stat, level), text: `${line.name} units: ${STATS[stat].describe(Math.round(level * STATS[stat].perLevel * 100) / 100)}` });
  }
  if (trainsAt(b, faction).includes('fortify'))
    for (let level = 2; level <= MAX_DEFENCE_LEVEL; level++)
      out.push({ type: 'research', icon: { fortify: true }, level, era: Math.max(opens, defenceEra(b, level)), name: `Level ${DEFENCE_LEVELS[level - 1].name}`, cost: defenceCost(b, level, costOf(b, faction)) ?? {}, text: describeLevel(b, level) });
  return out;
}

/** The whole tree for one people. */
export function techTree(faction: string): TreeRow[] {
  return buildings(faction).map((b) => {
    const opens = opensIn(b, faction);
    const cells: TreeCell[] = ERAS.map(() => ({ building: null, makes: [], research: [] }));
    for (const v of versions(b, faction, opens)) cells[v.era].building = v;
    for (const item of trainsAt(b, faction)) {
      if (isUnitItem(item)) {
        const all = versions(item, faction, Math.max(opens, opensIn(item, faction)));
        // Later versions are listed once, at the unit's own building; a second one (a castle) only says it makes them.
        const home = madeAt(item, faction)[0] === b;
        for (const v of home ? all : all.slice(0, 1)) cells[v.era].makes.push(v);
      } else if (item !== 'advance' && item !== 'fortify') {
        // Moving up an era stands in the column heads, tower levels with the research.
        const p = POWERS[item];
        cells[opens].makes.push({ type: 'power', id: item, era: opens, name: p?.name ?? item[0].toUpperCase() + item.slice(1), cost: p?.cost ?? {}, text: p?.text ?? '' });
      }
    }
    for (const r of researchOf(b, faction)) cells[r.era].research.push(r);
    return { building: b, group: groupOf(b, faction), opens, cells };
  });
}

/** Classes a unit hits harder than usual, and those that hit it harder. */
export function matchups(kind: EntityKind, faction: string): { strong: UnitRole[]; weak: UnitRole[] } {
  const d = kindDef(kind, faction);
  const role = d.role;
  if (!role || d.isBuilding) return { strong: [], weak: [] };
  const mine = { ...COUNTERS[role], ...d.bonus };
  const roles = Object.keys(COUNTERS) as UnitRole[];
  return {
    strong: d.attack?.damage ? (Object.keys(mine) as UnitRole[]).filter((r) => mine[r]! > 1) : [],
    weak: roles.filter((r) => (COUNTERS[r]?.[role] ?? 1) > 1),
  };
}
