import type { EntityKind } from '../entities/types';
import { unitSprite } from './buildings';
import { PAL } from './palette';
import { blob, makeCanvas, px, shadeHex, shadow, type Sprite } from './sprites';

/**
 * Sprites for the specialised unit kinds (cavalry, healers, siege, vehicles,
 * aircraft, unique units and heroes). All original procedural pixel art.
 * Anchor (ax, ay) is the unit's foot point on the ground.
 */
type Ctx = CanvasRenderingContext2D;
const O = PAL.outline;

/** Small standing figure used as a rider/crew; returns nothing, draws at (x, y) = head top-left. */
function figure(ctx: Ctx, x: number, y: number, color: string, style: number, hat?: string): void {
  px(ctx, x + 1, y + 4, color, 6, 7);
  px(ctx, x + 5, y + 4, shadeHex(color, 0.7), 2, 7);
  px(ctx, x + 2, y, PAL.skin, 4, 4);
  px(ctx, x + 4, y + 1, O);
  const h = hat ?? (style === 0 ? '#3a2414' : style === 1 ? '#a8a8a8' : '#5a6440');
  px(ctx, x + 1, y - 1, h, 6, 2);
}

function horse(ctx: Ctx, x: number, y: number, coat: string): void {
  // Body facing right; legs; neck and head.
  px(ctx, x, y, coat, 16, 6);
  px(ctx, x, y + 5, shadeHex(coat, 0.75), 16, 1);
  for (const lx of [1, 4, 11, 14]) px(ctx, x + lx, y + 6, shadeHex(coat, 0.8), 2, 6);
  for (const lx of [1, 4, 11, 14]) px(ctx, x + lx, y + 12, O, 2, 1);
  px(ctx, x + 14, y - 5, coat, 4, 7);
  px(ctx, x + 16, y - 6, coat, 5, 4);
  px(ctx, x + 20, y - 5, O, 1, 1);
  px(ctx, x + 13, y - 6, '#2a1a0e', 2, 6); // mane
  px(ctx, x - 2, y + 1, '#2a1a0e', 2, 6); // tail
}

function cavalry(color: string, style: number): Sprite {
  const [c, ctx] = makeCanvas(32, 32);
  shadow(ctx, 15, 29, 10, 3);
  if (style === 2) {
    // Modern: light recon buggy / hover bike.
    px(ctx, 4, 20, '#3e4430', 22, 5);
    px(ctx, 4, 20, '#5a6440', 22, 1);
    px(ctx, 6, 18, color, 12, 3);
    for (const wx of [5, 21]) {
      px(ctx, wx, 24, '#1e1e1e', 5, 4);
      px(ctx, wx + 1, 25, '#5a5a5a', 2, 2);
    }
    figure(ctx, 9, 8, color, 2);
    px(ctx, 18, 15, '#2a2a2a', 9, 2); // mounted gun
    return { canvas: c, ax: 15, ay: 28 };
  }
  horse(ctx, 6, 16, style === 0 ? '#8a6234' : '#6e4a2e');
  // Saddle cloth in owner colour.
  px(ctx, 9, 15, color, 7, 4);
  figure(ctx, 9, 5, color, style);
  if (style === 0) px(ctx, 18, 2, '#a08050', 1, 14); // spear
  else {
    px(ctx, 18, 0, '#d8d8e0', 1, 16); // lance
    px(ctx, 17, 0, color, 3, 3); // pennant
  }
  return { canvas: c, ax: 15, ay: 28 };
}

function healer(color: string, style: number): Sprite {
  const [c, ctx] = makeCanvas(24, 28);
  shadow(ctx, 12, 25, 5, 2);
  const robe = style === 2 ? '#e8ece8' : '#e8dcc0';
  // Long robe to the ground.
  px(ctx, 8, 11, robe, 8, 13);
  px(ctx, 14, 11, shadeHex(robe, 0.75), 2, 13);
  px(ctx, 8, 15, color, 8, 2); // owner sash
  px(ctx, 10, 7, PAL.skin, 4, 4);
  px(ctx, 12, 8, O);
  px(ctx, 9, 5, style === 2 ? '#e8ece8' : '#7a9a5a', 6, 3); // hood/cap
  // Green leaf emblem and a satchel.
  px(ctx, 10, 18, '#3aa850', 3, 3);
  px(ctx, 11, 17, '#6ad080', 1, 1);
  px(ctx, 4, 15, '#8a6234', 4, 5);
  if (style < 2) px(ctx, 18, 3, '#6e4a28', 1, 21); // staff
  else px(ctx, 17, 13, '#c0c8d0', 3, 4); // med kit scanner
  return { canvas: c, ax: 12, ay: 24 };
}

function siege(color: string, style: number): Sprite {
  const [c, ctx] = makeCanvas(36, 32);
  shadow(ctx, 18, 28, 13, 4);
  if (style === 0) {
    // Stone thrower: wooden frame, throwing arm, basket of rocks.
    px(ctx, 6, 22, '#6e4a28', 24, 3);
    px(ctx, 8, 25, '#4a3018', 4, 4);
    px(ctx, 24, 25, '#4a3018', 4, 4);
    px(ctx, 16, 12, '#5a3a1e', 3, 11);
    for (let k = 0; k < 14; k++) px(ctx, 6 + k, 8 + Math.floor(k * 0.4), '#8a6234', 2, 2);
    blob(ctx, 7, 7, 3, 3, () => '#858585');
    px(ctx, 20, 19, color, 6, 3);
    return { canvas: c, ax: 18, ay: 28 };
  }
  if (style === 1) {
    // Bombard: heavy barrel on a wheeled carriage.
    px(ctx, 6, 18, '#6e4a28', 22, 4);
    px(ctx, 8, 12, '#4a4a4e', 22, 7);
    px(ctx, 8, 12, '#6a6a70', 22, 2);
    px(ctx, 29, 11, '#2a2a2e', 3, 9);
    for (const wx of [6, 20]) {
      blob(ctx, wx + 4, 24, 5, 5, (dx, dy) => (dx * dx + dy * dy < 6 ? '#3a2414' : '#8a6234'));
    }
    px(ctx, 12, 19, color, 8, 2);
    return { canvas: c, ax: 18, ay: 28 };
  }
  // Modern: rocket battery truck.
  px(ctx, 3, 18, '#4e5a36', 30, 7);
  px(ctx, 3, 18, '#66744a', 30, 1);
  px(ctx, 26, 13, '#3e4830', 7, 6); // cab
  px(ctx, 28, 14, '#8ab0c8', 4, 2);
  for (let k = 0; k < 3; k++) px(ctx, 6, 8 + k * 3, '#3a3a3a', 18, 2); // rocket rack
  px(ctx, 5, 8, '#c8312b', 1, 8);
  px(ctx, 10, 19, color, 10, 2);
  for (const wx of [5, 15, 26]) px(ctx, wx, 24, '#1e1e1e', 5, 5);
  return { canvas: c, ax: 18, ay: 28 };
}

function tank(color: string, era: number): Sprite {
  const [c, ctx] = makeCanvas(40, 32);
  shadow(ctx, 20, 28, 15, 4);
  const hull = era >= 7 ? '#5a6a7a' : era >= 6 ? '#4e5a36' : '#6a6048';
  if (era <= 5) {
    // Landship: rhomboid riveted hull with side sponson guns.
    for (let k = 0; k < 10; k++) px(ctx, 4 + k, 22 - k, hull, 30 - k * 2, 2);
    px(ctx, 3, 18, shadeHex(hull, 0.7), 34, 8);
    for (let x = 5; x < 36; x += 4) px(ctx, x, 24, '#2a2a22', 2, 2); // track links
    px(ctx, 12, 12, shadeHex(hull, 1.2), 14, 6);
    px(ctx, 26, 15, '#2a2a2a', 8, 2);
    px(ctx, 14, 14, color, 8, 2);
    return { canvas: c, ax: 20, ay: 28 };
  }
  // Battle tank / fusion crawler: tracks, hull, turret, barrel.
  px(ctx, 3, 20, '#2a2a26', 34, 7);
  for (let x = 4; x < 37; x += 3) px(ctx, x, 22, '#4a4a44', 1, 4);
  px(ctx, 5, 15, hull, 30, 6);
  px(ctx, 5, 15, shadeHex(hull, 1.25), 30, 1);
  px(ctx, 12, 9, shadeHex(hull, 1.1), 14, 7);
  px(ctx, 12, 9, color, 14, 2);
  px(ctx, 26, 11, '#2a2a2a', 13, 2); // barrel
  if (era >= 7) {
    px(ctx, 16, 6, '#6ae0ff', 4, 3); // fusion core glow
    px(ctx, 17, 5, '#c8f6ff', 2, 1);
  }
  return { canvas: c, ax: 20, ay: 28 };
}

/** Aircraft are drawn ALTITUDE px above their ground point; the shadow stays on the ground. */
export const ALTITUDE = 26;
function aircraft(color: string, era: number): Sprite {
  const [c, ctx] = makeCanvas(40, 48);
  shadow(ctx, 20, 44, 11, 3);
  const y = 44 - ALTITUDE - 8;
  const body = era >= 7 ? '#7a8a9a' : '#5a6440';
  if (era >= 7) {
    // Skyhammer: delta wing jet.
    for (let k = 0; k < 10; k++) px(ctx, 10 + k, y + k - 3, body, 20 - k * 2 + 10, 1);
    px(ctx, 6, y + 2, shadeHex(body, 0.7), 28, 3);
    px(ctx, 28, y + 1, '#8ab0c8', 5, 2); // canopy
    px(ctx, 12, y + 3, color, 10, 2);
    px(ctx, 3, y + 2, '#ffb040', 3, 3); // exhaust
  } else {
    // Gunship: rotor craft.
    px(ctx, 2, y - 6, '#2a2a2a', 36, 1); // rotor blur
    px(ctx, 19, y - 6, '#1a1a1a', 2, 4);
    blob(ctx, 22, y + 2, 9, 5, (dx) => (dx > 3 ? '#8ab0c8' : body));
    px(ctx, 2, y, body, 14, 3); // tail boom
    px(ctx, 1, y - 4, body, 2, 6);
    px(ctx, 16, y + 2, color, 8, 2);
    px(ctx, 14, y + 7, '#2a2a2a', 18, 1); // skids
  }
  return { canvas: c, ax: 20, ay: 44 };
}

function unique(color: string, style: number, faction: string): Sprite {
  // Faction-flavoured elite soldier built on the base figure.
  const base = unitSprite(color, style, faction === 'tide' ? 2 : 1);
  const ctx = base.canvas.getContext('2d')!;
  const X = 4;
  if (faction === 'ashen') {
    px(ctx, X + 5, 3, '#ff7a20', 6, 2); // flaming crest
    px(ctx, X + 6, 1, '#ffd040', 4, 2);
    px(ctx, X + 13, 6, '#5a5a5a', 4, 4); // axe head
  } else if (faction === 'tide') {
    px(ctx, X + 4, 5, '#2a7a9a', 8, 2); // sea cap
    px(ctx, X + 13, 4, '#c0c8d0', 2, 12); // harpoon
    px(ctx, X + 12, 3, '#e8e8f0', 4, 2);
  } else if (faction === 'sun') {
    px(ctx, X + 5, 3, '#f2c94c', 6, 2); // sun crest
    px(ctx, X + 7, 1, '#fff1a6', 2, 2);
    px(ctx, X + 13, 0, '#f2c94c', 1, 16); // golden lance
  } else {
    px(ctx, X + 4, 4, '#4a4a4e', 8, 3); // iron helm
    px(ctx, X + 12, 12, '#2a2a2e', 6, 3); // hand bomb launcher
    px(ctx, X + 17, 11, '#c8312b', 2, 2);
  }
  return base;
}

function hero(color: string, style: number): Sprite {
  const [c, ctx] = makeCanvas(30, 36);
  shadow(ctx, 14, 33, 7, 2);
  // Bigger figure with a cape and golden trim.
  px(ctx, 6, 13, shadeHex(color, 0.6), 4, 18); // cape
  px(ctx, 9, 25, '#3a3a40', 3, 7);
  px(ctx, 14, 25, '#3a3a40', 3, 7);
  px(ctx, 8, 13, color, 12, 12);
  px(ctx, 17, 13, shadeHex(color, 0.7), 3, 12);
  px(ctx, 8, 13, '#f2c94c', 12, 1);
  px(ctx, 8, 19, '#f2c94c', 12, 1);
  px(ctx, 11, 7, PAL.skin, 6, 6);
  px(ctx, 14, 9, O);
  if (style === 2) px(ctx, 10, 6, '#3a3a3a', 8, 2); // beret
  else {
    px(ctx, 10, 5, '#f2c94c', 8, 2); // crown
    px(ctx, 10, 3, '#f2c94c', 1, 2);
    px(ctx, 13, 3, '#f2c94c', 2, 2);
    px(ctx, 17, 3, '#f2c94c', 1, 2);
  }
  if (style === 2) px(ctx, 18, 16, '#2a2a2a', 10, 2);
  else {
    px(ctx, 21, 2, '#e8e8f0', 2, 17); // great sword
    px(ctx, 19, 18, '#f2c94c', 6, 1);
  }
  return { canvas: c, ax: 14, ay: 32 };
}

/** Sprite for any mobile unit kind. */
export function unitSpriteFor(kind: EntityKind, color: string, style: number, era: number, faction: string): Sprite {
  switch (kind) {
    case 'cavalry':
      return cavalry(color, style);
    case 'healer':
      return healer(color, style);
    case 'siege':
      return siege(color, style);
    case 'tank':
      return tank(color, era);
    case 'aircraft':
      return aircraft(color, era);
    case 'unique':
      return unique(color, style, faction);
    case 'hero':
      return hero(color, style);
    default:
      return unitSprite(color, style, kind === 'worker' ? 0 : kind === 'melee' ? 1 : 2);
  }
}

/** Cache key component: which inputs change the sprite for this kind. */
export function unitSpriteKey(kind: EntityKind, style: number, era: number, faction: string): string {
  if (kind === 'tank' || kind === 'aircraft') return `${kind}|e${era >= 7 ? 7 : era >= 6 ? 6 : 5}`;
  if (kind === 'unique') return `${kind}|${style}|${faction}`;
  return `${kind}|${style}`;
}
