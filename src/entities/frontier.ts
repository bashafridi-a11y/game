import type { Resources } from '../engine/state';

/**
 * The frontier: things worth leaving home for. Waystones are ancient stone
 * circles that pay whoever holds them; caches are one-off finds.
 */
export type WaystoneId = 'harvest' | 'valour' | 'fortune';

export interface WaystoneDef {
  id: WaystoneId;
  name: string;
  /** What holding it does. */
  text: string;
  color: string;
  /** Resources per second for the holder. */
  income: Partial<Resources>;
  /** Share of max health per second that the holder's soldiers mend once out of a fight. */
  mend?: number;
  /** Where it stands: fractions of the map, equally far from both homes. */
  at: [number, number];
}

export const WAYSTONES: WaystoneDef[] = [
  { id: 'valour', name: 'Waystone of Valour', text: 'your soldiers mend 1% a second when out of a fight, +0.4 gold a second', color: '#ff8f5a', income: { gold: 0.4 }, mend: 0.01, at: [0.5, 0.5] },
  { id: 'harvest', name: 'Waystone of Harvest', text: '+1.2 food and +0.8 wood a second', color: '#9bd35a', income: { food: 1.2, wood: 0.8 }, at: [0.3, 0.7] },
  { id: 'fortune', name: 'Waystone of Fortune', text: '+1 gold and +0.5 stone a second', color: '#ffd75e', income: { gold: 1, stone: 0.5 }, at: [0.7, 0.3] },
];

/** Soldiers this close (tiles) to a waystone hold or contest it. */
export const WAYSTONE_RADIUS = 3;
/** Seconds one side needs to claim a free waystone (and as long again to break the enemy's hold first). */
export const CLAIM_TIME = 8;
/** Tiles kept clear of buildings round a waystone. */
export const WAYSTONE_CLEAR = 2;
/** Seconds without being hit before Valour mends a soldier. */
export const MEND_REST = 6;

export type CacheKind = 'food' | 'wood' | 'gold' | 'wanderers';

/** What a cache holds, and how the finder is told. */
export const CACHES: Record<CacheKind, { name: string; grant?: Partial<Resources>; soldiers?: number; found: string }> = {
  food: { name: 'Buried stores', grant: { food: 120 }, found: 'Buried stores found: +120 food.' },
  wood: { name: 'Seasoned timber', grant: { wood: 120 }, found: 'Seasoned timber found: +120 wood.' },
  gold: { name: 'Lost strongbox', grant: { gold: 80 }, found: 'A lost strongbox found: +80 gold.' },
  wanderers: { name: 'Wanderers\' camp', soldiers: 2, found: 'Wanderers join you: two soldiers at your command!' },
};

/** Caches come in mirrored pairs so neither side is favoured: kind and place (map fractions) of one of each pair. */
export const CACHE_PAIRS: Array<[CacheKind, number, number]> = [
  ['food', 0.24, 0.46],
  ['wood', 0.46, 0.2],
  ['wanderers', 0.12, 0.62],
  ['gold', 0.42, 0.42],
];

/** More of them on larger maps, out in the wilds away from the straight road. */
export const FAR_CACHES: Array<[CacheKind, number, number]> = [
  ['gold', 0.1, 0.84],
  ['food', 0.34, 0.3],
  ['wood', 0.2, 0.74],
  ['wanderers', 0.36, 0.62],
];

/** And on the largest, a ring of finds within a scout's reach of each home, or there would be none for the first minutes. */
export const NEAR_CACHES: Array<[CacheKind, number, number]> = [
  ['food', 0.19, 0.13],
  ['wood', 0.11, 0.22],
  ['gold', 0.24, 0.24],
  ['wanderers', 0.3, 0.12],
  ['gold', 0.1, 0.36],
  ['food', 0.32, 0.44],
  ['wood', 0.58, 0.1],
  ['wanderers', 0.5, 0.32],
];
