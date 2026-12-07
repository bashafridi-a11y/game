/**
 * Eras: the advancement ladder from the Stone Age to the Nuclear Era.
 * Data-driven so new eras can be inserted without touching systems. Each era
 * can rename era-flavoured entities (e.g. the capital) and, later, unlock
 * units, buildings and techs by id.
 */
export interface EraDef {
  id: string;
  name: string;
  /** Cost to advance INTO this era. */
  advanceCost: { food: number; wood: number; gold: number; stone: number };
  /** Display names that change per era, keyed by entity kind. */
  names: Partial<Record<string, string>>;
  /** Entity kinds unlocked in this era (filled in as content lands). */
  unlocks: string[];
}

export const ERAS: EraDef[] = [
  { id: 'stone', name: 'Stone Age', advanceCost: { food: 0, wood: 0, gold: 0, stone: 0 }, names: { capital: 'Hearth Camp', worker: 'Gatherer' }, unlocks: ['capital', 'worker'] },
  { id: 'bronze', name: 'Bronze Age', advanceCost: { food: 500, wood: 200, gold: 0, stone: 0 }, names: { capital: 'Longhouse', worker: 'Laborer' }, unlocks: [] },
  { id: 'iron', name: 'Iron Age', advanceCost: { food: 800, wood: 400, gold: 200, stone: 0 }, names: { capital: 'Stockade Hall' }, unlocks: [] },
  { id: 'medieval', name: 'Medieval Era', advanceCost: { food: 1000, wood: 500, gold: 400, stone: 200 }, names: { capital: 'Keep' }, unlocks: [] },
  { id: 'gunpowder', name: 'Gunpowder Era', advanceCost: { food: 1200, wood: 600, gold: 600, stone: 300 }, names: { capital: 'Citadel' }, unlocks: [] },
  { id: 'industrial', name: 'Industrial Era', advanceCost: { food: 1500, wood: 800, gold: 800, stone: 400 }, names: { capital: 'Town Hall', worker: 'Worker' }, unlocks: [] },
  { id: 'modern', name: 'Modern Era', advanceCost: { food: 2000, wood: 1000, gold: 1200, stone: 600 }, names: { capital: 'Command Post', worker: 'Engineer' }, unlocks: [] },
  { id: 'nuclear', name: 'Nuclear Era', advanceCost: { food: 2500, wood: 1200, gold: 2000, stone: 1000 }, names: { capital: 'Command Hub' }, unlocks: [] },
];

/** The display name of an entity kind in a given era (falls back to earlier eras). */
export function eraName(kind: string, era: number, fallback: string): string {
  for (let e = Math.min(era, ERAS.length - 1); e >= 0; e--) {
    const n = ERAS[e].names[kind];
    if (n) return n;
  }
  return fallback;
}
