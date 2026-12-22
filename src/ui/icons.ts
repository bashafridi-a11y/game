import { drawResource, glyphCanvas, type ResourceGlyph } from '../render/glyphs';

/** Resource icons for the top bar, drawn at three times their size so they stay sharp on Retina screens. */
const icon = (kind: ResourceGlyph): string => glyphCanvas((g) => drawResource(g, kind), 54).toDataURL();

export const ICONS: Record<ResourceGlyph, string> = {
  wood: icon('wood'), food: icon('food'), gold: icon('gold'), stone: icon('stone'), pop: icon('pop'),
};
