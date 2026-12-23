import type { ChapterDef } from '../entities/campaign';
import { h } from './modal';

/** A small padlock with the number of the campaign chapter that opens it. */
export function lockBadge(c: ChapterDef): HTMLElement {
  return h('span', 'lock-badge', c.number.replace('Chapter ', ''));
}
