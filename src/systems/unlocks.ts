import type { EntityId, GameState } from '../engine/state';
import { levelOf, techLevel } from '../engine/stats';
import { CHAPTERS, type ChapterDef } from '../entities/campaign';
import { chapterIndex, eraChapter, kindChapter, researchChapter } from '../entities/campaignTech';
import { defenceEra } from '../entities/defences';
import { ERAS, type EraDef } from '../entities/eras';
import { lastEra } from '../entities/parts';
import { isStudy, studyLevel, studyOf } from '../entities/studies';
import { KINDS, isUnitItem, unlocked, type EntityKind, type ProductionItem } from '../entities/types';
import { isResearch, parseTech, techEra } from '../entities/upgrades';

/**
 * The campaign's ceiling on technology (entities/campaignTech.ts) applied to a
 * running game. Outside a story mission only the part of the game being played
 * (entities/parts.ts) sets a last era; nothing else is held back.
 */

/** The chapter a first appearance must wait for, if it is later than the one being played. */
function wait(s: GameState, chapter: (() => number)): ChapterDef | null {
  const now = chapterIndex(s.mission?.id);
  if (now < 0) return null;
  const first = chapter();
  return first > now ? CHAPTERS[first] : null;
}

/** The later chapter that brings this kind, or null if the story allows it now. */
export function kindLock(s: GameState, kind: EntityKind): ChapterDef | null {
  return wait(s, () => kindChapter(kind));
}

/** The later chapter that brings research needing this era, or null. */
export function researchLock(s: GameState, era: number): ChapterDef | null {
  return wait(s, () => researchChapter(era));
}

/** The later chapter in which this era can be reached, or null. */
export function eraLock(s: GameState, era: number): ChapterDef | null {
  return wait(s, () => eraChapter(era));
}

/** The era a player can advance to next: null at the last one of this part of the game, or at the chapter's ceiling. */
export function nextEra(s: GameState, player: number): EraDef | null {
  const era = s.players[player].era + 1;
  return era <= lastEra(s) && !eraLock(s, era) ? ERAS[era] : null;
}

/** Can this player build or train a kind, going by era and by story? */
export function available(s: GameState, player: number, kind: EntityKind): boolean {
  return unlocked(kind, s.players[player].era) && !kindLock(s, kind);
}

/** The later chapter that opens whatever a building would produce next with this item, or null. */
export function itemLock(s: GameState, building: EntityId, item: ProductionItem): ChapterDef | null {
  if (chapterIndex(s.mission?.id) < 0) return null;
  const pl = s.players[s.c.owner[building]];
  if (item === 'advance') return ERAS[pl.era + 1] ? eraLock(s, pl.era + 1) : null;
  if (isUnitItem(item)) return kindLock(s, item);
  if (item === 'fortify') return researchLock(s, defenceEra(s.c.kind[building], levelOf(s, building) + 1));
  if (!isResearch(item)) return null;
  if (isStudy(item)) {
    const need = studyOf(item).eras[studyLevel(pl, studyOf(item).id)];
    return need === undefined ? null : researchLock(s, Math.max(need, KINDS[s.c.kind[building]].minEra ?? 0));
  }
  const { line, stat } = parseTech(item);
  const level = techLevel(pl, line.id, stat) + 1;
  return level > 3 ? null : researchLock(s, techEra(line, level));
}

/** Why something that waits for a later era can't be had yet. */
export function needsEra(s: GameState, era: number): string {
  return era > lastEra(s) ? 'Comes in Part Two' : `Requires ${ERAS[era].name}`;
}

/** How a lock is worded on buttons and in the tech tree. */
export function lockText(c: ChapterDef): string {
  return `Unlocks in ${c.number}: ${c.title}`;
}
