/**
 * Entity kinds and their static stats. Data only, no behaviour.
 * Display names change per era (see eras.ts); `name` is the fallback.
 */
export type EntityKind = 'capital' | 'worker';

export interface KindDef {
  name: string;
  /** Footprint in tiles (buildings); units use 1. */
  size: number;
  maxHp: number;
  isBuilding: boolean;
  /** Population capacity this entity provides. */
  popCap: number;
  /** Population this entity consumes. */
  pop: number;
  /** Line of sight in tiles (used by fog of war later). */
  sight: number;
  /** Movement speed in tiles per second (0 = static). */
  speed: number;
}

export const KINDS: Record<EntityKind, KindDef> = {
  capital: { name: 'Capital', size: 3, maxHp: 2400, isBuilding: true, popCap: 5, pop: 0, sight: 8, speed: 0 },
  worker: { name: 'Worker', size: 1, maxHp: 25, isBuilding: false, popCap: 0, pop: 1, sight: 4, speed: 1.6 },
};
