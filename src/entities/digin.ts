import type { EntityKind, UnitRole } from './types';

/**
 * Digging in: soldiers on foot throw up cover round themselves and hold the
 * spot until told to move. Data only; the rules are in systems/digin.ts.
 */
export const DIG = {
  /** Ticks to throw up the cover (no protection until it stands). */
  ticks: 30,
  /** Bows, slings and guns fire from a rest: a little further and harder. */
  missile: { range: 1, damage: 1.2 },
  /** Hand weapons reach out over the cover. */
  hand: { range: 0.4, damage: 1.2 },
  /** From this era on, foot soldiers set up a machine gun: `rate` times the shots at `damage` each. */
  gunEra: 5,
  gun: { range: 4.5, damage: 0.3, rate: 3 },
  /** Morale lost under fire and to losses, relative to standing in the open. */
  steady: 0.6,
};

/** Share of a hit that gets past the cover, by who strikes. */
export const COVER = {
  /** Arrows, bullets, tower shots. */
  shot: 0.5,
  /** Someone right at the barrier, striking over it. */
  hand: 0.75,
  /** Engines, ships and vehicles smash through most of it; bombs and fire drop in from above. */
  role: { siege: 0.9, vehicle: 0.75, naval: 0.75, air: 1 } as Partial<Record<UnitRole, number>>,
  building: { bombard: 0.9, firetower: 1 } as Partial<Record<EntityKind, number>>,
};

export type CoverStyle = 'stakes' | 'shields' | 'gabions' | 'sandbags' | 'barrier';

/** What the cover is made of in each era. */
export const COVER_BY_ERA: Array<{ style: CoverStyle; name: string }> = [
  { style: 'stakes', name: 'sharpened stakes' },
  { style: 'stakes', name: 'sharpened stakes' },
  { style: 'shields', name: 'standing shields' },
  { style: 'shields', name: 'standing shields' },
  { style: 'gabions', name: 'earth-filled baskets' },
  { style: 'sandbags', name: 'sandbags' },
  { style: 'sandbags', name: 'sandbags' },
  { style: 'barrier', name: 'an energy barrier' },
];

export function coverOf(era: number): { style: CoverStyle; name: string } {
  return COVER_BY_ERA[Math.min(COVER_BY_ERA.length - 1, Math.max(0, era))];
}

/** Does this soldier set up a machine gun when dug in? */
export function gunsWhenDug(kind: EntityKind, era: number): boolean {
  return kind === 'melee' && era >= DIG.gunEra;
}
