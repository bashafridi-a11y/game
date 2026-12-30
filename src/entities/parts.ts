import { ERAS } from './eras';

/**
 * The two parts of the game. Part One climbs from the Stone Age to the arms of
 * the First World War; Part Two opens the day that war ends and runs to today.
 * They meet in the Industrial Era: it closes the first part, and the second
 * starts with what it left behind.
 *
 * A skirmish belongs to one part (`GameState.part`). A game without one (saves
 * from before the split, tests, tools) climbs the whole ladder. The campaign's
 * chapters are shared out by their era; their own ceilings are in campaignTech.ts.
 */
export type PartId = 1 | 2;

export interface PartDef {
  id: PartId;
  name: string;
  title: string;
  blurb: string;
  /** Eras (index into ERAS) a skirmish starts in and ends at. */
  first: number;
  last: number;
}

export const PARTS: PartDef[] = [
  { id: 1, name: 'Part One', title: 'Stone Age to World War I', blurb: 'From the first fire through castles and gunpowder to the rifles, landships and first warplanes of the Great War.', first: 0, last: 5 },
  { id: 2, name: 'Part Two', title: 'After World War I to today', blurb: 'The Great War is over. Start with a town and its last riflemen, and build up to jets, missiles and the nuclear age.', first: 5, last: ERAS.length - 1 },
];

export function partOf(id: number | undefined | null): PartDef | undefined {
  return PARTS.find((p) => p.id === id);
}

/** The part of the story a chapter belongs to: the Industrial Era closes Part One. */
export function partOfEra(era: number): PartDef {
  return era <= PARTS[0].last ? PARTS[0] : PARTS[1];
}
/** The era a game starts in, and the last one it can reach. */
export function firstEra(s: { part?: number }): number {
  return partOf(s.part)?.first ?? 0;
}

export function lastEra(s: { part?: number }): number {
  return partOf(s.part)?.last ?? ERAS.length - 1;
}
