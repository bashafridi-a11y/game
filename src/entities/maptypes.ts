/**
 * Map types: the climate and shape of the land a game is played on.
 * Data only; `generateMap` in engine/map.ts reads these by id.
 */

/** Climate of a tile. Drives ground textures, tree species and clutter. */
export const enum Biome {
  Temperate = 0,
  Jungle = 1,
  Desert = 2,
  Snow = 3,
}

export const BIOME_NAME = ['Temperate', 'Jungle', 'Desert', 'Snow'] as const;

export interface MapTypeDef {
  id: string;
  name: string;
  blurb: string;
  /** Climate everywhere, or 'mixed' for regions of every climate. */
  climate: Biome | 'mixed';
  /** Lake noise threshold (higher = fewer lakes; > 1 = none). */
  lakes: number;
  /** A river between the players, crossed by bridges and fords. */
  river: boolean;
  /** Raised plateaus ringed by cliffs (0 = flat, 1 = some, 2 = many, with second tiers). */
  highlands: 0 | 1 | 2;
  /** Forest noise threshold (lower = denser woods). */
  forest: number;
  /** A wide sea between the players, with land bridges at both ends and shoals of fish. */
  sea?: boolean;
}

export const MAP_TYPES: MapTypeDef[] = [
  { id: 'greenvale', name: 'Greenvale', blurb: 'Meadows, lakes and rolling hills.', climate: Biome.Temperate, lakes: 0.68, river: false, highlands: 1, forest: 0.6 },
  { id: 'riverlands', name: 'Riverlands', blurb: 'A broad river splits the land. Hold the bridges and fords.', climate: Biome.Temperate, lakes: 0.78, river: true, highlands: 0, forest: 0.6 },
  { id: 'highlands', name: 'Highlands', blurb: 'Plateaus and cliffs. Archers on high ground hit harder.', climate: Biome.Temperate, lakes: 0.8, river: false, highlands: 2, forest: 0.62 },
  { id: 'wildwood', name: 'Wildwood', blurb: 'Steaming jungle, thick with trees and cut by a river.', climate: Biome.Jungle, lakes: 0.76, river: true, highlands: 0, forest: 0.52 },
  { id: 'dunesea', name: 'Dune Sea', blurb: 'Open desert, rocky mesas and green oases.', climate: Biome.Desert, lakes: 0.74, river: false, highlands: 1, forest: 0.7 },
  { id: 'frostmark', name: 'Frostmark', blurb: 'Snowfields, pine forests and frozen ridges.', climate: Biome.Snow, lakes: 0.72, river: false, highlands: 1, forest: 0.57 },
  { id: 'inlandsea', name: 'Inland Sea', blurb: 'A great sea between the realms, rich in fish. Land bridges at either end; fleets rule the middle.', climate: Biome.Temperate, lakes: 0.84, river: false, highlands: 0, forest: 0.56, sea: true },
  { id: 'fourwinds', name: 'Four Winds', blurb: 'Every climate at once, from jungle to tundra.', climate: 'mixed', lakes: 0.74, river: true, highlands: 1, forest: 0.6 },
];

export function mapTypeOf(id: string | undefined): MapTypeDef {
  return MAP_TYPES.find((m) => m.id === id) ?? MAP_TYPES[0];
}
