import { HALF_H, HALF_W, TILE_H, TILE_W } from '../engine/iso';
import { hash2 } from '../engine/rng';
import { PAL } from './palette';

/**
 * Procedural pixel-art sprite generator. Everything is drawn once into
 * offscreen canvases with image smoothing off; the renderer only blits.
 * Sprites have an anchor (ax, ay): the pixel that sits on the world point.
 */
export interface Sprite {
  canvas: HTMLCanvasElement;
  ax: number;
  ay: number;
}

export function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  ctx.imageSmoothingEnabled = false;
  return [c, ctx];
}

export function px(ctx: CanvasRenderingContext2D, x: number, y: number, color: string, w = 1, h = 1): void {
  ctx.fillStyle = color;
  ctx.fillRect(Math.round(x), Math.round(y), w, h);
}

/** True if pixel (x,y) of a TILE_W x TILE_H canvas lies inside the diamond. */
function inDiamond(x: number, y: number): boolean {
  return Math.abs(x + 0.5 - HALF_W) / HALF_W + Math.abs(y + 0.5 - HALF_H) / HALF_H <= 1;
}

function pick<T>(arr: T[], r: number): T {
  return arr[Math.floor(r * arr.length) % arr.length];
}

/** Fill a diamond tile pixel by pixel with a colour function. */
function diamondTile(colorAt: (x: number, y: number) => string): HTMLCanvasElement {
  const [c, ctx] = makeCanvas(TILE_W, TILE_H);
  for (let y = 0; y < TILE_H; y++) {
    for (let x = 0; x < TILE_W; x++) {
      if (inDiamond(x, y)) px(ctx, x, y, colorAt(x, y));
    }
  }
  return c;
}

export function grassTile(variant: number): HTMLCanvasElement {
  return diamondTile((x, y) => {
    const r = hash2(x, y, 100 + variant);
    // Pixel clumps rather than pure noise: 2x1 blocks read as grass blades.
    const clump = hash2(x >> 1, y, 200 + variant);
    if (r > 0.97) return PAL.grass[4];
    if (clump > 0.8) return PAL.grass[2];
    if (clump < 0.15) return PAL.grass[3];
    return r < 0.5 ? PAL.grass[0] : PAL.grass[1];
  });
}

export function shoreTile(variant: number): HTMLCanvasElement {
  return diamondTile((x, y) => {
    const r = hash2(x, y, 300 + variant);
    if (r > 0.94) return PAL.shore[3];
    if (r < 0.1) return PAL.shore[2];
    return r < 0.55 ? PAL.shore[0] : PAL.shore[1];
  });
}

/** Animated water: frame shifts the wave highlights. */
export function waterTile(frame: number): HTMLCanvasElement {
  return diamondTile((x, y) => {
    const wave = Math.sin((x + frame * 4) * 0.35 + y * 0.9) + Math.sin((x - frame * 2) * 0.17 - y * 0.5);
    if (wave > 1.6) return PAL.water[3];
    if (wave > 0.9) return PAL.water[2];
    if (wave < -1.2) return PAL.water[0];
    return PAL.water[1];
  });
}

/** Soft blob helper for canopies, bushes and rock piles. */
export function blob(ctx: CanvasRenderingContext2D, cx: number, cy: number, rx: number, ry: number, shade: (dx: number, dy: number, x: number, y: number) => string | null): void {
  for (let y = Math.floor(cy - ry); y <= cy + ry; y++) {
    for (let x = Math.floor(cx - rx); x <= cx + rx; x++) {
      const dx = (x - cx) / rx;
      const dy = (y - cy) / ry;
      if (dx * dx + dy * dy <= 1) {
        const col = shade(dx, dy, x, y);
        if (col) px(ctx, x, y, col);
      }
    }
  }
}

export function shadow(ctx: CanvasRenderingContext2D, cx: number, cy: number, rx: number, ry: number): void {
  ctx.fillStyle = 'rgba(0,0,0,0.28)';
  ctx.beginPath();
  ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
  ctx.fill();
}

export function treeSprite(variant: number): Sprite {
  const w = 40;
  const h = 64;
  const [c, ctx] = makeCanvas(w, h);
  const cx = 20;
  const base = 58;
  shadow(ctx, cx + 3, base, 14, 5);
  // Trunk.
  for (let y = base - 18; y <= base; y++) {
    px(ctx, cx - 2, y, PAL.bark[2]);
    px(ctx, cx - 1, y, PAL.bark[0], 2);
    px(ctx, cx + 1, y, PAL.bark[1]);
  }
  // Layered canopy: conifer for odd variants, round broadleaf otherwise.
  const conifer = variant % 2 === 1;
  const shade = (dx: number, dy: number, x: number, y: number): string => {
    const l = -dx * 0.6 - dy * 0.8 + (hash2(x, y, variant) - 0.5) * 0.6;
    if (l > 0.7) return PAL.leaf[3];
    if (l > 0.1) return PAL.leaf[2];
    if (l > -0.5) return PAL.leaf[1];
    return PAL.leaf[0];
  };
  if (conifer) {
    for (let tier = 0; tier < 4; tier++) {
      const ty = base - 14 - tier * 9;
      const half = 13 - tier * 3;
      for (let y = 0; y < 12; y++) {
        const span = Math.floor((half * y) / 12);
        for (let x = -span; x <= span; x++) {
          px(ctx, cx + x, ty - 12 + y, shade(x / (half + 1), (y - 6) / 8, cx + x, ty + y));
        }
      }
    }
  } else {
    const jitter = (k: number) => (hash2(variant, k, 9) - 0.5) * 6;
    blob(ctx, cx + jitter(1), base - 26, 13, 10, shade);
    blob(ctx, cx - 6 + jitter(2), base - 34, 9, 8, shade);
    blob(ctx, cx + 6 + jitter(3), base - 36, 9, 8, shade);
    blob(ctx, cx + jitter(4), base - 44, 8, 7, shade);
  }
  return { canvas: c, ax: cx, ay: base };
}

export function berrySprite(variant: number): Sprite {
  const [c, ctx] = makeCanvas(32, 24);
  shadow(ctx, 17, 19, 12, 4);
  blob(ctx, 16, 13, 12, 8, (dx, dy, x, y) => {
    const l = -dx * 0.5 - dy * 0.8 + (hash2(x, y, 40 + variant) - 0.5) * 0.5;
    return l > 0.4 ? PAL.leaf[3] : l > -0.3 ? PAL.leaf[2] : PAL.leaf[1];
  });
  for (let k = 0; k < 9; k++) {
    const bx = 7 + Math.floor(hash2(k, variant, 41) * 18);
    const by = 8 + Math.floor(hash2(variant, k, 42) * 9);
    px(ctx, bx, by, PAL.berry[0], 2, 2);
    px(ctx, bx, by, PAL.berry[1]);
    px(ctx, bx + 1, by + 1, PAL.berry[2]);
  }
  return { canvas: c, ax: 16, ay: 18 };
}

function rockPile(variant: number, nugget: string[] | null, salt: number): Sprite {
  const [c, ctx] = makeCanvas(44, 30);
  shadow(ctx, 23, 24, 17, 5);
  const rocks = [
    [14, 18, 9, 7],
    [28, 19, 10, 7],
    [21, 12, 9, 8],
    [33, 13, 6, 5],
    [10, 11, 5, 5],
  ];
  rocks.forEach(([x, y, rx, ry], k) => {
    blob(ctx, x + (hash2(k, variant, salt) - 0.5) * 3, y, rx, ry, (dx, dy, X, Y) => {
      const l = -dx * 0.7 - dy * 0.7;
      const n = hash2(X, Y, salt + variant);
      if (nugget && n > 0.86) return n > 0.95 ? nugget[2] : nugget[l > 0 ? 1 : 0];
      if (l > 0.75) return PAL.rock[4];
      if (l > 0.2) return PAL.rock[2];
      if (l > -0.4) return PAL.rock[1];
      return dx * dx + dy * dy > 0.8 ? PAL.rock[3] : PAL.rock[0];
    });
  });
  return { canvas: c, ax: 22, ay: 22 };
}

export const goldSprite = (v: number) => rockPile(v, PAL.gold, 60);
export const stoneSprite = (v: number) => rockPile(v, null, 70);

/** Shade a hex colour by a factor (<1 darker, >1 lighter). */
export function shadeHex(hex: string, f: number): string {
  const n = parseInt(hex.slice(1), 16);
  const ch = (s: number) => Math.max(0, Math.min(255, Math.round(((n >> s) & 255) * f)));
  return `rgb(${ch(16)},${ch(8)},${ch(0)})`;
}

/**
 * Keep: a 3x3-tile stone fortress drawn as an isometric box with
 * crenellations, a central tower and a banner in the owner's colour.
 */
export function keepSprite(color: string): Sprite {
  const size = 3;
  const fw = size * TILE_W; // footprint width in px
  const fh = size * TILE_H;
  const wallH = 44;
  const towerH = 40;
  const w = fw + 4;
  const h = fh + wallH + towerH + 30;
  const [c, ctx] = makeCanvas(w, h);
  const ox = w / 2; // screen x of footprint's top corner
  const oy = wallH + towerH + 26; // screen y of footprint's top corner

  // Footprint corners (relative): top, right, bottom, left.
  const T = { x: ox, y: oy };
  const R = { x: ox + fw / 2, y: oy + fh / 2 };
  const B = { x: ox, y: oy + fh };
  const L = { x: ox - fw / 2, y: oy + fh / 2 };

  const inset = 10;
  const isoBox = (cx: number, cy: number, halfW: number, halfH: number, height: number, wallCols: string[], top: string) => {
    // Left face.
    for (let x = cx - halfW; x <= cx; x++) {
      const t = (x - (cx - halfW)) / halfW;
      const yBottom = cy + t * halfH;
      for (let y = yBottom - height; y <= yBottom; y++) {
        const brick = ((Math.floor((y - yBottom) / 4) & 1) === 0 ? Math.floor(x / 8) : Math.floor((x + 4) / 8)) & 1;
        const mortar = Math.floor(y - yBottom) % 4 === 0;
        px(ctx, x, y, mortar ? wallCols[3] : brick ? wallCols[1] : wallCols[0]);
      }
    }
    // Right face (darker).
    for (let x = cx; x <= cx + halfW; x++) {
      const t = (cx + halfW - x) / halfW;
      const yBottom = cy + t * halfH;
      for (let y = yBottom - height; y <= yBottom; y++) {
        const brick = ((Math.floor((y - yBottom) / 4) & 1) === 0 ? Math.floor(x / 8) : Math.floor((x + 4) / 8)) & 1;
        const mortar = Math.floor(y - yBottom) % 4 === 0;
        px(ctx, x, y, mortar ? wallCols[3] : brick ? wallCols[2] : shadeHex(wallCols[2], 0.85));
      }
    }
    // Top diamond.
    ctx.fillStyle = top;
    ctx.beginPath();
    ctx.moveTo(cx, cy - halfH - height);
    ctx.lineTo(cx + halfW, cy - height);
    ctx.lineTo(cx, cy + halfH - height);
    ctx.lineTo(cx - halfW, cy - height);
    ctx.closePath();
    ctx.fill();
    // Crenellations along the two front edges.
    for (let x = cx - halfW; x < cx + halfW; x += 6) {
      const t = Math.abs(x - cx) / halfW;
      const yTop = cy + (1 - t) * halfH - height;
      px(ctx, x, yTop - 4, x < cx ? wallCols[1] : wallCols[2], 3, 4);
    }
    // Outline the silhouette edges.
    ctx.strokeStyle = PAL.outline;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(cx - halfW + 0.5, cy - height);
    ctx.lineTo(cx - halfW + 0.5, cy);
    ctx.lineTo(cx + 0.5, cy + halfH);
    ctx.lineTo(cx + halfW + 0.5, cy);
    ctx.lineTo(cx + halfW + 0.5, cy - height);
    ctx.moveTo(cx + 0.5, cy + halfH);
    ctx.lineTo(cx + 0.5, cy + halfH - height);
    ctx.stroke();
  };

  // Ground: packed dirt courtyard under the footprint.
  ctx.fillStyle = '#7a6444';
  ctx.beginPath();
  ctx.moveTo(T.x, T.y);
  ctx.lineTo(R.x, R.y);
  ctx.lineTo(B.x, B.y);
  ctx.lineTo(L.x, L.y);
  ctx.closePath();
  ctx.fill();

  const midY = oy + fh / 2;
  // Curtain wall block.
  isoBox(ox, midY + fh / 2 - inset, fw / 2 - inset * 2, fh / 2 - inset, wallH, PAL.wall, '#8a8070');
  // Central tower.
  isoBox(ox, midY + 6, fw / 5, fh / 5, wallH + towerH, PAL.wall, '#958b7a');
  // Conical roof.
  const roofBaseY = midY + 6 - (wallH + towerH);
  const rw = fw / 5 + 4;
  for (let y = 0; y < 26; y++) {
    const span = (rw * y) / 26;
    for (let x = -span; x <= span; x++) {
      px(ctx, ox + x, roofBaseY - 26 + y, x < -span / 3 ? PAL.roof[1] : x > span / 3 ? PAL.roof[2] : PAL.roof[0]);
    }
  }
  // Door.
  const doorX = ox - fw / 4 + 4;
  const doorY = midY + fh / 2 - inset - fh / 4 + 8;
  px(ctx, doorX, doorY - 14, '#2a1a10', 8, 14);
  px(ctx, doorX + 1, doorY - 13, '#4a2e18', 6, 12);
  // Banner pole + flag.
  px(ctx, ox, roofBaseY - 44, '#3a2a1a', 1, 20);
  px(ctx, ox + 1, roofBaseY - 44, color, 12, 7);
  px(ctx, ox + 1, roofBaseY - 38, shadeHex(color, 0.7), 12, 1);
  px(ctx, ox + 9, roofBaseY - 44, shadeHex(color, 1.25), 3, 2);
  return { canvas: c, ax: ox, ay: oy };
}

/** Laborer: small peasant figure with tunic in owner colour. */
export function laborerSprite(color: string): Sprite {
  const [c, ctx] = makeCanvas(16, 26);
  shadow(ctx, 8, 23, 5, 2);
  const o = PAL.outline;
  // Legs.
  px(ctx, 5, 17, '#4a3a28', 2, 5);
  px(ctx, 9, 17, '#4a3a28', 2, 5);
  px(ctx, 4, 22, o, 3, 1);
  px(ctx, 9, 22, o, 3, 1);
  // Tunic.
  px(ctx, 4, 9, color, 8, 9);
  px(ctx, 10, 9, shadeHex(color, 0.7), 2, 9);
  px(ctx, 4, 13, '#5a3d20', 8, 1); // belt
  // Arms.
  px(ctx, 3, 10, shadeHex(color, 0.85), 1, 5);
  px(ctx, 12, 10, shadeHex(color, 0.6), 1, 5);
  px(ctx, 3, 15, PAL.skin);
  px(ctx, 12, 15, PAL.skin);
  // Head + straw hat.
  px(ctx, 6, 5, PAL.skin, 4, 4);
  px(ctx, 8, 6, o);
  px(ctx, 4, 4, '#c8a656', 8, 1);
  px(ctx, 6, 2, '#d9b866', 4, 2);
  return { canvas: c, ax: 8, ay: 22 };
}

/** Planted field; `growth` 0..3 (more = fuller crop). */
export function cropTile(growth: number): HTMLCanvasElement {
  return diamondTile((x, y) => {
    const furrow = (x + y * 2) % 8 < 2;
    if (furrow) return '#6a4e2c';
    const sprout = hash2(x, y, 90) < 0.25 + growth * 0.18;
    if (sprout) return hash2(x, y, 91) > 0.5 ? (growth >= 2 ? '#d8c048' : '#7aa83a') : '#5e8a2c';
    return '#8a6a3e';
  });
}

/** Translucent filled diamond (placement ghost tiles). */
export function tileFill(color: string): HTMLCanvasElement {
  return diamondTile(() => color);
}

/** Diamond outline used for the hover cursor. */
export function tileOutline(color: string): HTMLCanvasElement {
  const [c, ctx] = makeCanvas(TILE_W, TILE_H);
  for (let y = 0; y < TILE_H; y++) {
    for (let x = 0; x < TILE_W; x++) {
      if (inDiamond(x, y) && (!inDiamond(x - 1, y) || !inDiamond(x + 1, y) || !inDiamond(x, y - 1) || !inDiamond(x, y + 1))) {
        px(ctx, x, y, color);
      }
    }
  }
  return c;
}

export { pick };

/**
 * Hearth Camp (Stone/Bronze/Iron capital placeholder): hide huts around a
 * fire pit on a 3x3 footprint, with an owner-coloured totem banner.
 */
export function hearthCampSprite(color: string): Sprite {
  const fw = 3 * TILE_W;
  const fh = 3 * TILE_H;
  const w = fw + 4;
  const h = fh + 80;
  const [c, ctx] = makeCanvas(w, h);
  const ox = w / 2;
  const oy = 70;
  // Trampled earth.
  ctx.fillStyle = '#7d6a48';
  ctx.beginPath();
  ctx.moveTo(ox, oy);
  ctx.lineTo(ox + fw / 2, oy + fh / 2);
  ctx.lineTo(ox, oy + fh);
  ctx.lineTo(ox - fw / 2, oy + fh / 2);
  ctx.closePath();
  ctx.fill();
  for (let k = 0; k < 160; k++) {
    const x = ox + (hash2(k, 1, 5) - 0.5) * fw * 0.8;
    const y = oy + fh / 2 + (hash2(k, 2, 5) - 0.5) * fh * 0.6;
    px(ctx, x, y, hash2(k, 3, 5) > 0.5 ? '#6a583a' : '#8e7a56');
  }
  const hut = (cx: number, by: number, r: number, hgt: number, salt: number) => {
    shadow(ctx, cx + 4, by, r + 4, r / 2.4);
    for (let y = 0; y < hgt; y++) {
      const span = r * Math.sqrt(1 - Math.pow(1 - y / hgt, 2)) ;
      for (let x = -span; x <= span; x++) {
        const stripe = Math.floor((x + r) / 5) & 1;
        const lit = x < -span / 4;
        const base = lit ? (stripe ? '#c79a62' : '#b5874f') : stripe ? '#9a7040' : '#875f33';
        const n = hash2(Math.round(x + cx), y, salt);
        px(ctx, cx + x, by - hgt + y, n > 0.93 ? '#5e4024' : base);
      }
    }
    // Poles poking out the top + door.
    px(ctx, cx - 2, by - hgt - 5, '#4a3018', 1, 6);
    px(ctx, cx + 2, by - hgt - 4, '#4a3018', 1, 5);
    px(ctx, cx - 3, by - 9, '#2a1a0e', 6, 9);
  };
  const midY = oy + fh / 2;
  hut(ox, midY - 14, 20, 30, 1);
  hut(ox - 52, midY + 4, 17, 26, 2);
  hut(ox + 52, midY + 4, 17, 26, 3);
  // Fire pit.
  const fy = midY + 22;
  blob(ctx, ox, fy, 9, 4, (_dx, _dy, x, y) => (hash2(x, y, 8) > 0.5 ? PAL.rock[1] : PAL.rock[3]));
  px(ctx, ox - 3, fy - 6, '#e0571a', 6, 5);
  px(ctx, ox - 1, fy - 9, '#f5a623', 3, 5);
  px(ctx, ox, fy - 11, '#fff1a6', 1, 3);
  // Totem with banner.
  const tx = ox + 30;
  const ty = midY + 26;
  px(ctx, tx, ty - 40, '#4a3018', 2, 40);
  px(ctx, tx + 2, ty - 40, color, 10, 8);
  px(ctx, tx + 2, ty - 33, shadeHex(color, 0.7), 10, 1);
  px(ctx, tx - 2, ty - 42, '#e8dcc0', 6, 3); // skull-white cap
  return { canvas: c, ax: ox, ay: oy };
}
