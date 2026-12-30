import { CHAPTERS, type ChapterDef } from './campaign';
import { ERAS } from './eras';
import { KINDS, type EntityKind } from './types';

/**
 * What the story campaign lets the player use, chapter by chapter. Every
 * chapter has a ceiling: the era its people may reach, the buildings and units
 * known by then, and how far research may go. Finishing a chapter opens the
 * next, and with it the next piece of the ladder. Both sides of a mission live
 * under the same ceiling. Skirmishes and Training have none.
 *
 * A kind or a research level not named here opens with the first chapter of its
 * era, so new content needs no entry. Pure lookups; the sim asks through
 * systems/unlocks.ts.
 */

/** Chapters whose people may climb past the era they start in. */
const CEILING: Record<string, number> = { engine: 5 };

/** Kinds held back past the first chapter of their era, by the chapter that brings them. */
const DEBUT: Record<string, EntityKind[]> = {
  hunt: ['quarry', 'dock', 'fisher'],
  caravan: ['academy', 'healer', 'warship', 'transport'],
  ford: ['wall', 'gate'],
  sands: ['workshop', 'siege'],
  eagle: ['repairshop', 'siegeship'],
  crown: ['hero'],
  beacons: ['castle', 'signature'],
  smoke: ['factory', 'tank'],
  armistice: ['flak', 'flaktrack'],
  lamps: ['submarine', 'destroyer'],
  falseflag: ['airfield', 'fighter', 'bomber'],
  skyfall: ['aircraft'],
  quake: ['satstation', 'drone'],
  longnight: ['salvotruck', 'missiletruck', 'rocketpost'],
  watchers: ['missilesite'],
  lastfire: ['carrier', 'missileship'],
};

/** The chapter that opens each era's research (studies, unit upgrades and tower levels), by era. */
const RESEARCH_DEBUT = ['hunt', 'caravan', 'kingsroad', 'lanterns', 'greatgun', 'locks', 'quake', 'vault'];

const INDEX = new Map(CHAPTERS.map((c, i) => [c.id, i]));
const at = (id: string): number => INDEX.get(id)!;
const DEBUT_AT = new Map(Object.entries(DEBUT).flatMap(([id, kinds]) => kinds.map((k) => [k, at(id)] as const)));

/** Position of a chapter in the story, or -1. */
export function chapterIndex(id: string | undefined): number {
  return id === undefined ? -1 : INDEX.get(id) ?? -1;
}

/** Highest era the people of a chapter may reach. */
export function eraCeiling(c: ChapterDef): number {
  return CEILING[c.id] ?? c.era;
}

const ERA_AT = ERAS.map((_, era) => CHAPTERS.findIndex((c) => eraCeiling(c) >= era));

/** First chapter (index) in which an era can be reached. */
export function eraChapter(era: number): number {
  return ERA_AT[era] ?? CHAPTERS.length - 1;
}

/** First chapter (index) in which a kind can be built or trained. */
export function kindChapter(kind: EntityKind): number {
  return Math.max(eraChapter(KINDS[kind].minEra ?? 0), DEBUT_AT.get(kind) ?? 0);
}

/** First chapter (index) in which research that needs this era can be done. */
export function researchChapter(era: number): number {
  return Math.max(eraChapter(era), at(RESEARCH_DEBUT[era]));
}

/** What a chapter adds to the one before it. */
export interface Unlocks {
  /** A newly reachable era. */
  era: number | null;
  /** Buildings first, then units. */
  kinds: EntityKind[];
  /** The era whose research opens. */
  research: number | null;
}

export function unlocksOf(chapter: number): Unlocks {
  const kinds = (Object.keys(KINDS) as EntityKind[]).filter((k) => !KINDS[k].story && kindChapter(k) === chapter);
  const era = ERAS.findIndex((_, e) => eraChapter(e) === chapter);
  const research = ERAS.findIndex((_, e) => researchChapter(e) === chapter);
  return {
    era: era < 0 ? null : era,
    kinds: [...kinds.filter((k) => KINDS[k].isBuilding), ...kinds.filter((k) => !KINDS[k].isBuilding)],
    research: research < 0 ? null : research,
  };
}
