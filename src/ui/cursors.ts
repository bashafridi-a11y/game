import { takes } from '../engine/world';
import { ResourceKind, idx, inBounds } from '../engine/map';
import type { EntityId, GameState } from '../engine/state';
import { KINDS } from '../entities/types';
import { drawTool, glyphCanvas, type ToolGlyph } from '../render/glyphs';
import { needsRepair } from '../systems/economy';
import { canFell, treeUnder } from '../systems/fell';
import { canMend, isRepairShop } from '../systems/mend';
import { planGarrison } from './garrison';

/**
 * Context cursors: when the selection can act on what is under the mouse,
 * the cursor becomes a tool that says what a right-click will do (axe over
 * trees, pick over gold and stone, basket over berries, sickle over crops,
 * hammer to build or repair, sack to drop off, sword to attack, tower door to garrison). Icons are
 * vector glyphs (`render/glyphs.ts`) rasterised into small PNG data URLs, which
 * WebKit (the Mac app) and Chromium both accept as CSS cursors.
 */
export type CursorTool = ToolGlyph;

/** Cursor size in CSS px: a little over a normal arrow, so it never hides its target. */
const SIZE = 24;
/** Image pixels per CSS px. */
const DENSITY = 4;

/** Where the click lands on each icon (its working edge). */
const HOTSPOT: Record<CursorTool, [number, number]> = {
  axe: [2, 11], pick: [2, 13], basket: [12, 12], sickle: [3, 10], hammer: [3, 9], sack: [12, 12], sword: [2, 2], garrison: [12, 12], guard: [12, 12], wrench: [4, 4],
};

const cache = new Map<CursorTool, string>();

/** CSS `cursor` value for a tool (falls back to the normal arrow). */
export function cursorCss(tool: CursorTool): string {
  let css = cache.get(tool);
  if (!css) {
    const url = (scale: number) => `url("${cursorCanvas(tool, SIZE * scale).toDataURL('image/png')}")`;
    const tail = `${HOTSPOT[tool].join(' ')}, pointer`;
    // One dense image, still SIZE px on screen: it covers Retina, and leaves detail to spare when
    // macOS is set to enlarge the pointer. Older WebKit only knows the prefixed form.
    const set = `image-set(${url(DENSITY)} ${DENSITY}x) ${tail}`;
    css = [set, `-webkit-${set}`].find((v) => CSS.supports('cursor', v)) ?? `${url(1)} ${tail}`;
    cache.set(tool, css);
  }
  return css;
}

/** A canvas of the tool, `size` px square (also used by the manual). */
export function cursorCanvas(tool: CursorTool, size: number): HTMLCanvasElement {
  return glyphCanvas((g) => drawTool(g, tool), size);
}

/** Which tool fits what a right-click at (wx, wy) would do for the player's selection; null = normal cursor. */
export function contextTool(s: GameState, own: EntityId[], player: number, target: EntityId | null, wx: number, wy: number, tileVisible: boolean, ctrl = false): CursorTool | null {
  if (!own.length) return null;
  // Control held: siege engines bring down trees.
  if (ctrl && target === null && tileVisible && treeUnder(s, wx, wy) && own.some((id) => canFell(s, id))) return 'axe';
  const workers = own.filter((id) => s.c.worker[id]);
  const fighters = own.filter((id) => s.c.combat[id] && KINDS[s.c.kind[id]].speed > 0 && !(target !== null && KINDS[s.c.kind[id]].seaOnly && !KINDS[s.c.kind[target]].naval && !KINDS[s.c.kind[target]].coastal));
  if (target !== null) {
    if (s.c.owner[target] !== player) return fighters.length ? 'sword' : null;
    if (isRepairShop(s, target, player) && own.some((id) => canMend(s, id))) return 'wrench';
    const inside = planGarrison(s, player, own, target)?.go.length ? 'garrison' : null;
    if (!workers.length || !KINDS[s.c.kind[target]].isBuilding) return inside;
    if (s.c.construction[target] !== undefined || needsRepair(s, target)) return 'hammer';
    if (workers.some((id) => s.c.worker[id].carry > 0 && takes(s.c.kind[target], s.c.worker[id].carryKind))) return 'sack';
    return inside;
  }
  const tx = Math.floor(wx);
  const ty = Math.floor(wy);
  if (!workers.length || !tileVisible || !inBounds(s.map, tx, ty)) return null;
  switch (s.map.resource[idx(s.map, tx, ty)] as ResourceKind) {
    case ResourceKind.Tree:
      return 'axe';
    case ResourceKind.Gold:
    case ResourceKind.Stone:
      return 'pick';
    case ResourceKind.Berries:
      return 'basket';
    case ResourceKind.Crop:
      return 'sickle';
    default:
      return null;
  }
}
