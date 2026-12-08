import { ResourceKind, idx, inBounds } from '../engine/map';
import type { EntityId, GameState } from '../engine/state';
import { KINDS } from '../entities/types';
import { needsRepair } from '../systems/economy';

/**
 * Context cursors: when the selection can act on what is under the mouse,
 * the cursor becomes a tool that says what a right-click will do (axe over
 * trees, pick over gold and stone, basket over berries, sickle over crops,
 * hammer to build or repair, sack to drop off, sword to attack). Icons are
 * drawn procedurally into 32 px PNG data URLs, which WebKit (the Mac app) and
 * Chromium both accept as CSS cursors.
 */
export type CursorTool = 'axe' | 'pick' | 'basket' | 'sickle' | 'hammer' | 'sack' | 'sword';

const SIZE = 32;
const INK = '#120a04';
const WOOD = '#9a6a38';
const STEEL = '#d8dce4';

function draw(tool: CursorTool, g: CanvasRenderingContext2D): void {
  g.lineCap = 'round';
  g.lineJoin = 'round';
  // Each stroke is drawn twice: a dark outline, then the colour.
  const line = (w: number, col: string, pts: number[]) => {
    for (const [lw, c] of [[w + 2.5, INK], [w, col]] as const) {
      g.beginPath();
      g.moveTo(pts[0], pts[1]);
      for (let i = 2; i < pts.length; i += 2) g.lineTo(pts[i], pts[i + 1]);
      g.lineWidth = lw;
      g.strokeStyle = c;
      g.stroke();
    }
  };
  const shape = (col: string, path: () => void) => {
    g.beginPath();
    path();
    g.closePath();
    g.fillStyle = col;
    g.fill();
    g.lineWidth = 1.5;
    g.strokeStyle = INK;
    g.stroke();
  };
  switch (tool) {
    case 'axe':
      line(3, WOOD, [27, 28, 9, 6]);
      shape(STEEL, () => {
        g.moveTo(8, 4);
        g.lineTo(15, 8);
        g.quadraticCurveTo(13, 15, 5, 16);
        g.quadraticCurveTo(2, 9, 8, 4);
      });
      break;
    case 'pick':
      line(3, WOOD, [27, 28, 13, 10]);
      shape(STEEL, () => {
        g.moveTo(3, 13);
        g.quadraticCurveTo(8, 4, 19, 3);
        g.lineTo(18, 6);
        g.quadraticCurveTo(10, 8, 6, 14);
      });
      break;
    case 'basket':
      shape('#c89a50', () => {
        g.moveTo(5, 14);
        g.lineTo(27, 14);
        g.lineTo(23, 28);
        g.lineTo(9, 28);
      });
      line(1.2, '#8a6230', [8, 19, 24, 19]);
      line(1.2, '#8a6230', [9, 24, 23, 24]);
      line(2, '#8a6230', [8, 14, 10, 6, 22, 6, 24, 14]);
      for (const [x, y] of [[12, 12], [17, 11], [21, 12]]) {
        g.beginPath();
        g.arc(x, y, 2.6, 0, Math.PI * 2);
        g.fillStyle = '#d43a52';
        g.fill();
        g.strokeStyle = INK;
        g.lineWidth = 1;
        g.stroke();
      }
      break;
    case 'sickle':
      line(3, WOOD, [26, 29, 19, 20]);
      for (const [lw, c] of [[5, INK], [2.6, STEEL]] as const) {
        g.beginPath();
        g.arc(12, 13, 9, Math.PI * 0.15, Math.PI * 1.35, true);
        g.lineWidth = lw;
        g.strokeStyle = c;
        g.stroke();
      }
      break;
    case 'hammer':
      line(3, WOOD, [27, 28, 12, 12]);
      shape('#9aa0aa', () => {
        g.moveTo(3, 10);
        g.lineTo(11, 2);
        g.lineTo(18, 9);
        g.lineTo(10, 17);
      });
      break;
    case 'sack':
      shape('#c8a870', () => {
        g.moveTo(12, 9);
        g.quadraticCurveTo(4, 14, 6, 24);
        g.quadraticCurveTo(16, 31, 26, 24);
        g.quadraticCurveTo(28, 14, 20, 9);
      });
      line(2, '#7a5a30', [11, 9, 21, 9]);
      shape('#e8c040', () => g.arc(16, 19, 3.5, 0, Math.PI * 2));
      break;
    case 'sword':
      line(3, STEEL, [4, 4, 20, 20]);
      line(3, '#c89040', [16, 25, 25, 16]);
      line(3, WOOD, [21, 21, 27, 27]);
      break;
  }
}

/** Where the click lands on each icon (its working edge). */
const HOTSPOT: Record<CursorTool, [number, number]> = {
  axe: [5, 10], pick: [4, 13], basket: [16, 16], sickle: [5, 14], hammer: [5, 9], sack: [16, 16], sword: [4, 4],
};

const cache = new Map<CursorTool, string>();

/** CSS `cursor` value for a tool (falls back to the normal arrow). */
export function cursorCss(tool: CursorTool): string {
  let css = cache.get(tool);
  if (!css) {
    const c = document.createElement('canvas');
    c.width = c.height = SIZE;
    draw(tool, c.getContext('2d')!);
    const [hx, hy] = HOTSPOT[tool];
    css = `url(${c.toDataURL('image/png')}) ${hx} ${hy}, pointer`;
    cache.set(tool, css);
  }
  return css;
}

/** A canvas of the tool (for previews and tests in the browser). */
export function cursorCanvas(tool: CursorTool, size = SIZE): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d')!;
  g.scale(size / SIZE, size / SIZE);
  draw(tool, g);
  return c;
}

/** Which tool fits what a right-click at (wx, wy) would do for the player's selection; null = normal cursor. */
export function contextTool(s: GameState, own: EntityId[], player: number, target: EntityId | null, wx: number, wy: number, tileVisible: boolean): CursorTool | null {
  if (!own.length) return null;
  const workers = own.filter((id) => s.c.worker[id]);
  const fighters = own.filter((id) => s.c.combat[id] && KINDS[s.c.kind[id]].speed > 0);
  if (target !== null) {
    if (s.c.owner[target] !== player) return fighters.length ? 'sword' : null;
    if (!workers.length || !KINDS[s.c.kind[target]].isBuilding) return null;
    if (s.c.construction[target] !== undefined || needsRepair(s, target)) return 'hammer';
    if (KINDS[s.c.kind[target]].dropSite && workers.some((id) => s.c.worker[id].carry > 0)) return 'sack';
    return null;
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
