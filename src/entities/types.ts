import type { Resources } from '../engine/state';

/**
 * Entity kinds and their static stats. Data only, no behaviour.
 * Display names change per era (see eras.ts); `name` is the fallback.
 * Unit hit points and damage scale with the owner's era (see statsFor).
 */
export type EntityKind = 'capital' | 'house' | 'storehouse' | 'barracks' | 'farm' | 'worker' | 'melee' | 'ranged';
export type ProductionItem = EntityKind | 'advance';

export interface AttackDef {
  damage: number;
  /** Reach in tiles, measured edge to edge. */
  range: number;
  /** Seconds between attacks. */
  cooldown: number;
}

export interface KindDef {
  name: string;
  /** Footprint in tiles (buildings); units use 1. */
  size: number;
  maxHp: number;
  isBuilding: boolean;
  /** Population capacity this entity provides (when complete). */
  popCap: number;
  /** Population this entity consumes. */
  pop: number;
  /** Line of sight in tiles. */
  sight: number;
  /** Movement speed in tiles per second (0 = static). */
  speed: number;
  cost: Partial<Resources>;
  /** Seconds to train (units) or to construct with one worker (buildings). */
  buildTime: number;
  /** What this building can produce. */
  trains?: ProductionItem[];
  /** Workers can drop resources here. */
  dropSite?: boolean;
  attack?: AttackDef;
  /** Workers can construct it. */
  buildable?: boolean;
}

export const KINDS: Record<EntityKind, KindDef> = {
  capital: { name: 'Capital', size: 3, maxHp: 2400, isBuilding: true, popCap: 5, pop: 0, sight: 8, speed: 0, cost: { wood: 300, stone: 100 }, buildTime: 120, trains: ['worker', 'advance'], dropSite: true, attack: { damage: 4, range: 6, cooldown: 2 } },
  house: { name: 'House', size: 2, maxHp: 550, isBuilding: true, popCap: 5, pop: 0, sight: 3, speed: 0, cost: { wood: 30 }, buildTime: 15, buildable: true },
  storehouse: { name: 'Storehouse', size: 2, maxHp: 800, isBuilding: true, popCap: 0, pop: 0, sight: 4, speed: 0, cost: { wood: 100 }, buildTime: 25, dropSite: true, buildable: true },
  barracks: { name: 'Barracks', size: 3, maxHp: 1200, isBuilding: true, popCap: 0, pop: 0, sight: 5, speed: 0, cost: { wood: 150 }, buildTime: 35, trains: ['melee', 'ranged'], buildable: true },
  farm: { name: 'Farm', size: 2, maxHp: 200, isBuilding: true, popCap: 0, pop: 0, sight: 1, speed: 0, cost: { wood: 60 }, buildTime: 10, buildable: true },
  worker: { name: 'Worker', size: 1, maxHp: 25, isBuilding: false, popCap: 0, pop: 1, sight: 4, speed: 1.6, cost: { food: 50 }, buildTime: 12, attack: { damage: 3, range: 0.6, cooldown: 1.5 } },
  melee: { name: 'Infantry', size: 1, maxHp: 45, isBuilding: false, popCap: 0, pop: 1, sight: 5, speed: 1.4, cost: { food: 45, wood: 15, gold: 5 }, buildTime: 15, attack: { damage: 6, range: 0.7, cooldown: 1.5 } },
  ranged: { name: 'Ranged', size: 1, maxHp: 30, isBuilding: false, popCap: 0, pop: 1, sight: 7, speed: 1.5, cost: { food: 20, wood: 40, gold: 5 }, buildTime: 16, attack: { damage: 4, range: 5, cooldown: 2 } },
};

/** Time to advance to the next era, in seconds. */
export const ADVANCE_TIME = 30;

/** Era multiplier for unit HP and damage: each era is a meaningful upgrade. */
export function eraScale(era: number): number {
  return 1 + 0.3 * era;
}

export function maxHpOf(kind: EntityKind, era: number): number {
  const d = KINDS[kind];
  return Math.round(d.isBuilding ? d.maxHp * (1 + 0.15 * era) : d.maxHp * eraScale(era));
}

export function damageOf(kind: EntityKind, era: number): number {
  return (KINDS[kind].attack?.damage ?? 0) * eraScale(era);
}
