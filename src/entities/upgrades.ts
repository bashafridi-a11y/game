import type { Resources } from '../engine/state';
import { ERAS } from './eras';
import { isStudy, studiesAt, type StudyItem } from './studies';
import type { EntityKind, UnitRole } from './types';

/**
 * Soldier upgrades, two ways:
 *  1. Veterancy: units earn experience in battle and rank up automatically.
 *  2. Research: players buy stat upgrades per unit line at the building that
 *     trains it, and refit a line to the current era (its next-era version).
 * Trades and sciences are researched too: see studies.ts.
 * Data and pure lookups only; the sim applies them via engine/stats.ts.
 */

// ---------------------------------------------------------------- Veterancy

export interface RankDef {
  name: string;
  /** Experience needed, in "kills of an equal unit" (see XP below). */
  xp: number;
  /** Bonus fractions. */
  damage: number;
  hp: number;
  /** Fraction of incoming damage ignored. */
  armour: number;
  /** Fraction of max HP regenerated per second. */
  regen: number;
  /** Faster movement, as a fraction. */
  speed: number;
  /** Faster attacks (shorter cooldown), as a fraction. */
  rate: number;
}

/** Every promotion is a clear step up in attack and defence; gunners also lead moving targets better (LEAD in ballistics.ts). */
export const RANKS: RankDef[] = [
  { name: 'Recruit', xp: 0, damage: 0, hp: 0, armour: 0, regen: 0, speed: 0, rate: 0 },
  { name: 'Blooded', xp: 1.5, damage: 0.15, hp: 0.1, armour: 0.08, regen: 0, speed: 0.05, rate: 0.05 },
  { name: 'Hardened', xp: 4, damage: 0.35, hp: 0.2, armour: 0.16, regen: 0, speed: 0.1, rate: 0.1 },
  { name: 'Storied', xp: 8, damage: 0.6, hp: 0.35, armour: 0.25, regen: 0.01, speed: 0.15, rate: 0.15 },
];

/**
 * Battle moves. A unit learns its role's move at ABILITY_RANK and uses it on
 * its own when the moment is right; at the top rank it recharges faster.
 */
export type AbilityId = 'shieldWall' | 'volley' | 'charge' | 'bombard' | 'overdrive' | 'rapidFire' | 'triage';

export interface AbilityDef {
  name: string;
  blurb: string;
  /** Seconds to recharge. */
  cooldown: number;
  /** Seconds the effect lasts (0 = instant). */
  duration: number;
}

export const ABILITIES: Record<AbilityId, AbilityDef> = {
  shieldWall: { name: 'Shield Wall', blurb: 'when badly hurt, takes 40% less damage for 5s', cooldown: 25, duration: 5 },
  volley: { name: 'Volley', blurb: 'every 15s a shot also strikes two enemies beside the target', cooldown: 15, duration: 0 },
  charge: { name: 'Charge', blurb: 'every 12s a hit lands for double damage', cooldown: 12, duration: 0 },
  bombard: { name: 'Bombard', blurb: 'every 15s a shot splashes every enemy within a tile', cooldown: 15, duration: 0 },
  overdrive: { name: 'Overdrive', blurb: 'when badly hurt, 50% faster and 20% tougher for 6s', cooldown: 30, duration: 6 },
  rapidFire: { name: 'Rapid Fire', blurb: 'every 20s fires twice as fast for 4s', cooldown: 20, duration: 4 },
  triage: { name: 'Triage', blurb: 'every 20s heals every nearby ally by a quarter of their health', cooldown: 20, duration: 0 },
};

export const ABILITY_BY_ROLE: Partial<Record<UnitRole, AbilityId>> = {
  infantry: 'shieldWall',
  archer: 'volley',
  cavalry: 'charge',
  siege: 'bombard',
  vehicle: 'overdrive',
  air: 'rapidFire',
  support: 'triage',
  naval: 'volley',
};
export const ABILITY_RANK = 2;
/** Top-rank units recharge their move this much faster. */
export const TOP_RANK_RECHARGE = 0.6;
export const MAX_RANK = RANKS.length - 1;

/**
 * How experience is earned. Damage counts as a fraction of the target's max HP
 * times its worth (its population, buildings count as 1), so a unit that kills
 * one equal enemy earns 1 + KILL_BONUS.
 */
export const XP = {
  killBonus: 0.5,
  /** Taking hits (and surviving) teaches too: per own max HP of damage taken. */
  taken: 0.5,
  /** Healers learn from healing: per target max HP healed. */
  healed: 0.5,
};

/** Rank reached with `xp` experience. */
export function rankForXp(xp: number): number {
  let r = 0;
  while (r < MAX_RANK && xp >= RANKS[r + 1].xp) r++;
  return r;
}

/** Kinds that gain experience: every fighting unit except workers. */
export function earnsXp(kind: EntityKind): boolean {
  return kind !== 'worker' && kind !== 'fisher' && kind !== 'transport' && kind !== 'drone' && kind !== 'carrier' && !['dock', 'satstation', 'capital', 'house', 'storehouse', 'lumberyard', 'quarry', 'barracks', 'stable', 'workshop', 'academy', 'farm', 'factory', 'airfield', 'silo', 'wall', 'gate', 'tower', 'repeater', 'bombard', 'firetower', 'flak', 'rocketpost', 'rockettower', 'missilesite', 'castle'].includes(kind);
}

// ---------------------------------------------------------------- Morale

/**
 * Morale (0..100) of fighting units. Heavy losses and comrades falling nearby
 * shake it; quiet moments, kills and a nearby hero restore it. Below
 * `waver` a unit hits softer; below `rout` it breaks and flees home for a
 * while, ignoring orders, then rallies. Veterans lose less per blow.
 */
export const MORALE = {
  max: 100,
  waver: 40,
  rout: 18,
  /** Attack multiplier while wavering. */
  waverDamage: 0.85,
  /** Morale lost per full max HP of damage taken. */
  perDamage: 60,
  /** Lost when an ally falls within `nearby` tiles; gained when an enemy does. */
  allyDeath: 7,
  enemyDeath: 3,
  nearby: 4,
  kill: 8,
  /** Recovery per second when not hit for `calmTicks`. */
  recover: 4,
  calmTicks: 60,
  /** Each rank shrugs off this much of every loss. */
  rankResist: 0.15,
  /** A hero within `heroRadius` tiles halves losses and doubles recovery. */
  heroRadius: 5,
  /** How long a rout lasts and the morale a unit rallies with. */
  routTicks: 120,
  rallyAt: 45,
};

/** Kinds that never rout (heroes are fearless; vehicle and aircraft crews are sealed in). */
export function fearless(kind: EntityKind): boolean {
  return kind === 'hero' || kind === 'tank' || kind === 'aircraft' || kind === 'fighter' || kind === 'bomber' || kind === 'flaktrack' || ['signature', 'salvotruck', 'missiletruck', 'warship', 'siegeship', 'submarine', 'destroyer', 'missileship'].includes(kind);
}

export function moraleState(morale: number, routing: boolean): 'Steady' | 'Wavering' | 'Routing' {
  return routing ? 'Routing' : morale < MORALE.waver ? 'Wavering' : 'Steady';
}

// ---------------------------------------------------------------- Research

export type LineId = 'foot' | 'missile' | 'mounted' | 'siege' | 'vehicle' | 'air' | 'naval';
export type TechStat = 'attack' | 'armour' | 'vitality' | 'range';
export type TechId = `${LineId}.${TechStat}`;
export type RefitId = `refit.${LineId}`;
/** Research on a unit line. */
export type LineItem = TechId | RefitId;
export type ResearchItem = LineItem | StudyItem;

export interface LineDef {
  id: LineId;
  name: string;
  kinds: EntityKind[];
  /** Where its research happens. */
  building: EntityKind;
  /** Era in which the line first appears. */
  minEra: number;
  stats: TechStat[];
  /** Research cost multiplier (late lines cost more). */
  costMul: number;
}

export const LINES: LineDef[] = [
  { id: 'foot', name: 'Foot', kinds: ['melee', 'unique'], building: 'barracks', minEra: 0, stats: ['attack', 'armour', 'vitality'], costMul: 1 },
  { id: 'missile', name: 'Missile', kinds: ['ranged'], building: 'barracks', minEra: 0, stats: ['attack', 'armour', 'vitality', 'range'], costMul: 1 },
  { id: 'mounted', name: 'Mounted', kinds: ['cavalry'], building: 'stable', minEra: 1, stats: ['attack', 'armour', 'vitality'], costMul: 1.2 },
  { id: 'siege', name: 'Siege', kinds: ['siege', 'signature'], building: 'workshop', minEra: 2, stats: ['attack', 'armour', 'vitality', 'range'], costMul: 1.3 },
  { id: 'vehicle', name: 'Vehicle', kinds: ['tank', 'flaktrack', 'salvotruck', 'missiletruck'], building: 'factory', minEra: 5, stats: ['attack', 'armour', 'vitality', 'range'], costMul: 1.6 },
  { id: 'air', name: 'Air', kinds: ['aircraft', 'fighter', 'bomber'], building: 'airfield', minEra: 5, stats: ['attack', 'armour', 'vitality', 'range'], costMul: 1.8 },
  { id: 'naval', name: 'Naval', kinds: ['warship', 'siegeship', 'submarine', 'destroyer', 'carrier', 'missileship'], building: 'dock', minEra: 1, stats: ['attack', 'armour', 'vitality', 'range'], costMul: 1.4 },
];

export interface StatDef {
  label: string;
  /** Names of levels 1..3 (each a separate research). */
  names: [string, string, string];
  /** Effect per level: damage / armour / HP as a fraction, range in tiles. */
  perLevel: number;
  /** Level 1 cost; level n costs LEVEL_COST_MUL[n - 1] times this. */
  cost: Partial<Resources>;
  describe: (total: number) => string;
}

export const STATS: Record<TechStat, StatDef> = {
  attack: { label: 'Attack', names: ['Whetted Points', 'Tempered Arms', 'Precision Munitions'], perLevel: 0.12, cost: { food: 100, gold: 60 }, describe: (t) => `+${Math.round(t * 100)}% damage` },
  armour: { label: 'Armour', names: ['Hardened Hides', 'Riveted Plate', 'Composite Plating'], perLevel: 0.08, cost: { food: 80, wood: 40, gold: 50 }, describe: (t) => `-${Math.round(t * 100)}% damage taken` },
  vitality: { label: 'Vitality', names: ['Field Rations', 'Drill Yards', 'Combat Medicine'], perLevel: 0.12, cost: { food: 140, gold: 40 }, describe: (t) => `+${Math.round(t * 100)}% hit points` },
  range: { label: 'Range', names: ['Keen Sighting', 'Ballistic Tables', 'Guided Targeting'], perLevel: 0.5, cost: { wood: 100, gold: 70 }, describe: (t) => `+${t} range` },
};

export const TECH_LEVELS = 3;
const LEVEL_ERA = [1, 3, 5];
const LEVEL_COST_MUL = [1, 2, 3.5];

export function lineDef(id: LineId): LineDef {
  return LINES.find((l) => l.id === id)!;
}

/** The line a unit kind belongs to, if any (workers, healers and heroes have none). */
export function lineOf(kind: EntityKind): LineDef | undefined {
  return LINES.find((l) => l.kinds.includes(kind));
}

export function isResearch(item: string): item is ResearchItem {
  return item.includes('.');
}

export function isLineItem(item: string): item is LineItem {
  return isResearch(item) && !isStudy(item);
}

export function parseResearch(item: LineItem): { refit: boolean; line: LineDef; stat?: TechStat } {
  const [a, b] = item.split('.');
  if (a === 'refit') return { refit: true, line: lineDef(b as LineId) };
  return { refit: false, line: lineDef(a as LineId), stat: b as TechStat };
}

/** Era needed to research level `level` (1-based) of a stat for a line. */
export function techEra(line: LineDef, level: number): number {
  return Math.min(ERAS.length - 1, Math.max(LEVEL_ERA[level - 1], line.minEra + level - 1));
}

export function techCost(line: LineDef, stat: TechStat, level: number): Partial<Resources> {
  const out: Partial<Resources> = {};
  const m = LEVEL_COST_MUL[level - 1] * line.costMul;
  for (const [k, v] of Object.entries(STATS[stat].cost) as [keyof Resources, number][]) out[k] = Math.round((v * m) / 5) * 5;
  return out;
}

export function techTime(level: number): number {
  return 20 + 10 * level;
}

export function techName(line: LineDef, stat: TechStat, level: number): string {
  return `${STATS[stat].names[level - 1]} (${line.name})`;
}

/** Refitting a line brings every unit in it, and all new ones, up to `era`. */
export function refitCost(line: LineDef, era: number): Partial<Resources> {
  const m = line.costMul;
  return { food: Math.round(((100 + 60 * era) * m) / 5) * 5, gold: Math.round(((60 + 55 * era) * m) / 5) * 5 };
}
export const REFIT_TIME = 25;

/** Research items a building offers (its studies, then stat techs and refits), in button order. */
export function researchAt(building: EntityKind): ResearchItem[] {
  const out: ResearchItem[] = studiesAt(building).map((d): StudyItem => `study.${d.id}`);
  for (const l of LINES) {
    if (l.building !== building) continue;
    for (const st of l.stats) out.push(`${l.id}.${st}`);
    out.push(`refit.${l.id}`);
  }
  return out;
}

/** Lines researched at a building. */
export function linesAt(building: EntityKind): LineDef[] {
  return LINES.filter((l) => l.building === building);
}
