import type { Resources } from '../engine/state';
import { ERAS } from './eras';
import { mintRate } from './trade';
import { KINDS, type EntityKind } from './types';

/**
 * Towers and castles: which kinds shoot from the walls, and the levels each
 * building can be raised to (one by one, at the building itself). The mint is
 * raised the same way and strikes coins faster instead of shooting. Data and
 * pure lookups only; engine/stats.ts applies the bonuses.
 */

/**
 * Everything that shoots from a plot of its own, in build-menu order. Guard towers come in two types only:
 * `tower` (arrows, then bullets) and `bombard` (stones, then shells), which becomes `rockettower` in the
 * Modern Era. The rest is air defence (`flak`) and launchers on the ground.
 */
export const TOWER_KINDS: EntityKind[] = ['tower', 'bombard', 'rockettower', 'flak', 'rocketpost', 'missilesite'];

export function isTower(kind: EntityKind): boolean {
  return TOWER_KINDS.includes(kind);
}

/** Towers and castles: buildings that take soldiers and workers in just to defend. */
export function isStronghold(kind: EntityKind): boolean {
  return kind === 'castle' || isTower(kind);
}

export interface DefenceLevel {
  name: string;
  /** Multipliers on the level I stats. */
  damage: number;
  hp: number;
  /** Extra reach in tiles. */
  range: number;
  /** Cost of raising to this level, as a share of the building's own cost, plus gold. */
  cost: number;
  gold: number;
  /** Seconds the work takes (castles take twice as long). */
  time: number;
}

/** Levels I to III (index = level - 1). */
export const DEFENCE_LEVELS: DefenceLevel[] = [
  { name: 'I', damage: 1, hp: 1, range: 0, cost: 0, gold: 0, time: 0 },
  { name: 'II', damage: 1.35, hp: 1.3, range: 0.5, cost: 0.6, gold: 50, time: 25 },
  { name: 'III', damage: 1.8, hp: 1.7, range: 1, cost: 1, gold: 120, time: 40 },
];
export const MAX_DEFENCE_LEVEL = DEFENCE_LEVELS.length;

/** Era needed for a level: level II one era after the building itself unlocks, level III two. */
export function defenceEra(kind: EntityKind, level: number): number {
  // A tower that took over from an older one counts from there, so nobody waits twice.
  const first = TOWER_KINDS.find((k) => KINDS[k].becomes?.kind === kind) ?? kind;
  return Math.min(ERAS.length - 1, (KINDS[first].minEra ?? 0) + level - 1);
}

/** Cost of raising a building to `level`, or null past the top level. `base` is the building's own cost. */
export function defenceCost(kind: EntityKind, level: number, base: Partial<Resources>): Partial<Resources> | null {
  const l = DEFENCE_LEVELS[level - 1];
  if (!l) return null;
  const out: Partial<Resources> = {};
  for (const [k, v] of Object.entries(base) as [keyof Resources, number][]) out[k] = Math.round((v * l.cost) / 5) * 5;
  out.gold = (out.gold ?? 0) + l.gold * (kind === 'castle' ? 2 : 1);
  return out;
}

export function defenceTime(kind: EntityKind, level: number): number {
  return (DEFENCE_LEVELS[level - 1]?.time ?? 0) * (kind === 'castle' ? 2 : 1);
}

/** The stat bonus every tower and castle gets at a level. */
export function levelBonus(level: number): string {
  const l = DEFENCE_LEVELS[level - 1];
  return `+${Math.round((l.damage - 1) * 100)}% damage, +${Math.round((l.hp - 1) * 100)}% hit points, +${l.range} range`;
}

/** What a level adds to one kind of building, for buttons. */
export function describeLevel(kind: EntityKind, level: number): string {
  if (kind === 'mint') return `${mintRate(level)} gold a minute, +${Math.round((DEFENCE_LEVELS[level - 1].hp - 1) * 100)}% hit points`;
  const bits = [levelBonus(level)];
  const d = KINDS[kind];
  const shots = d.shots?.[level - 1] ?? 1;
  if (shots > (d.shots?.[0] ?? 1)) bits.push(`${shots} shots at once`);
  const rockets = d.salvo?.rockets[level - 1] ?? 0;
  if (rockets > (d.salvo?.rockets[0] ?? 0)) bits.push(`${rockets} rockets a salvo`);
  if ((d.splash?.[level - 1] ?? 0) > (d.splash?.[0] ?? 0)) bits.push('wider blast');
  return bits.join(', ');
}
