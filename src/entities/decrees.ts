import type { ResourceName, Resources } from '../engine/state';
import type { EntityKind, UnitRole } from './types';

/**
 * Decrees: on reaching each new era a player proclaims one of three. The
 * choice is permanent, so two games with the same people can play differently.
 * Data only; applied by systems/decrees.ts and read through decreeMul.
 */
export interface DecreeDef {
  id: string;
  name: string;
  /** What it does, in the player's words. */
  text: string;
  /** What sort of plan it serves (label and colour on the card). */
  path: 'Economy' | 'Army' | 'Defence';
  /** Multipliers while in force. */
  gather?: Partial<Record<ResourceName, number>>;
  /** Unit training speed. */
  train?: number;
  /** Construction speed. */
  build?: number;
  attack?: Partial<Record<UnitRole | 'building', number>>;
  hp?: Partial<Record<UnitRole | 'building', number>>;
  /** Given once, on the spot. */
  grant?: Partial<Resources>;
  units?: Array<[EntityKind, number]>;
}

/** Choices on arriving in ERAS[i]; the first era has none. */
export const DECREES: DecreeDef[][] = [
  [],
  [
    { id: 'granaries', name: 'Granary Law', path: 'Economy', text: 'Food is gathered 20% faster.', gather: { food: 1.2 } },
    { id: 'levy', name: 'Spear Levy', path: 'Army', text: 'Four foot soldiers join you at once.', units: [['melee', 4]] },
    { id: 'masons', name: 'Master Masons', path: 'Defence', text: 'Build 40% faster; buildings are 15% tougher.', build: 1.4, hp: { building: 1.15 } },
  ],
  [
    { id: 'seams', name: 'Deep Seams', path: 'Economy', text: 'Gold and stone are mined 25% faster.', gather: { gold: 1.25, stone: 1.25 } },
    { id: 'drill', name: 'Drill Yards', path: 'Army', text: 'Units train 25% faster.', train: 1.25 },
    { id: 'beacons', name: 'Beacon Watch', path: 'Defence', text: 'Towers and your capital hit 40% harder.', attack: { building: 1.4 } },
  ],
  [
    { id: 'chest', name: 'War Chest', path: 'Economy', text: '400 gold and 300 food arrive at once.', grant: { gold: 400, food: 300 } },
    { id: 'barding', name: 'Heavy Barding', path: 'Army', text: 'Mounted units have 25% more health.', hp: { cavalry: 1.25 } },
    { id: 'longsight', name: 'Long Watch', path: 'Defence', text: 'Missile soldiers deal 15% more damage.', attack: { archer: 1.15 } },
  ],
  [
    { id: 'markets', name: 'Open Markets', path: 'Economy', text: 'Everything is gathered 10% faster.', gather: { food: 1.1, wood: 1.1, gold: 1.1, stone: 1.1 } },
    { id: 'gunners', name: 'Guild of Gunners', path: 'Army', text: 'Siege engines deal 25% more damage.', attack: { siege: 1.25 } },
    { id: 'guard', name: 'Household Guard', path: 'Defence', text: 'Foot soldiers have 15% more health.', hp: { infantry: 1.15 } },
  ],
  [
    { id: 'steam', name: 'Steam Everywhere', path: 'Economy', text: 'Wood, gold and stone are gathered 15% faster.', gather: { wood: 1.15, gold: 1.15, stone: 1.15 } },
    { id: 'shifts', name: 'Night Shifts', path: 'Army', text: 'Units train 30% faster.', train: 1.3 },
    { id: 'plating', name: 'Riveted Plate', path: 'Defence', text: 'Vehicles have 20% more health.', hp: { vehicle: 1.2 } },
  ],
  [
    { id: 'bonds', name: 'Victory Bonds', path: 'Economy', text: '700 gold and 300 stone arrive at once.', grant: { gold: 700, stone: 300 } },
    { id: 'wings', name: 'Eagle Wing', path: 'Army', text: 'Aircraft deal 20% more damage.', attack: { air: 1.2 } },
    { id: 'bunkers', name: 'Deep Bunkers', path: 'Defence', text: 'Buildings are 25% tougher.', hp: { building: 1.25 } },
  ],
  [
    { id: 'reactor', name: 'Reactor Grid', path: 'Economy', text: 'Everything is gathered 20% faster.', gather: { food: 1.2, wood: 1.2, gold: 1.2, stone: 1.2 } },
    { id: 'reserve', name: 'Last Reserve', path: 'Army', text: 'Four tanks join you at once.', units: [['tank', 4]] },
    { id: 'exo', name: 'Exo Programme', path: 'Defence', text: 'Foot soldiers have 20% more health and hit 10% harder.', hp: { infantry: 1.2 }, attack: { infantry: 1.1 } },
  ],
];

const BY_ID = new Map(DECREES.flat().map((d) => [d.id, d]));

export function decreeById(id: string): DecreeDef | undefined {
  return BY_ID.get(id);
}

type Table = 'gather' | 'attack' | 'hp';

/** Combined multiplier of a player's decrees for one resource, role or 'building'. */
export function decreeMul(decrees: readonly string[] | undefined, table: Table, key: string | undefined): number {
  if (!decrees?.length || !key) return 1;
  let k = 1;
  for (const id of decrees) k *= (BY_ID.get(id)?.[table] as Record<string, number> | undefined)?.[key] ?? 1;
  return k;
}

/** Combined training or construction speed of a player's decrees. */
export function decreeSpeed(decrees: readonly string[] | undefined, what: 'train' | 'build'): number {
  let k = 1;
  for (const id of decrees ?? []) k *= BY_ID.get(id)?.[what] ?? 1;
  return k;
}
