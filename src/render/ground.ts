import { BASE_TILES } from '../entities/maptypes';
import { HALF_H, HALF_W, TILE_H, TILE_W } from '../engine/iso';
import { ResourceKind, Terrain, idx, type TileMap } from '../engine/map';
import { hash2 } from '../engine/rng';
import { makeCanvas } from './sprites';

/**
 * Bakes the whole map's ground into one large canvas, pixel by pixel, from
 * continuous fields sampled in world space. Terrain types blend through
 * noisy shorelines (grass -> dry sand -> wet sand -> foam -> shallows -> deep
 * water), forests get a mossy floor, mines a gravel bed, and a low-frequency
 * height field adds soft hill shading. Pixel grain keeps the retro look.
 *
 * Canvas pixel (px, py) is zoom-1 screen point (px - offsetX, py).
 */
export interface Ground {
  canvas: HTMLCanvasElement;
  offsetX: number;
  /** Water tiles, for the animated glints drawn each frame. */
  water: Array<[number, number]>;
  /** Screen pixels to a canvas pixel. */
  shrink: number;
}

const LAT = 128;

function lattice(seed: number): Float32Array {
  const a = new Float32Array(LAT * LAT);
  for (let j = 0; j < LAT; j++) for (let i = 0; i < LAT; i++) a[j * LAT + i] = hash2(i, j, seed);
  return a;
}

function noise(l: Float32Array, x: number, y: number): number {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  let fx = x - xi;
  let fy = y - yi;
  fx = fx * fx * (3 - 2 * fx);
  fy = fy * fy * (3 - 2 * fy);
  const x0 = xi & (LAT - 1);
  const y0 = yi & (LAT - 1);
  const x1 = (x0 + 1) & (LAT - 1);
  const y1 = (y0 + 1) & (LAT - 1);
  const a = l[y0 * LAT + x0];
  const b = l[y0 * LAT + x1];
  const c = l[y1 * LAT + x0];
  const d = l[y1 * LAT + x1];
  return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy;
}

/** Smoothly interpolated per-tile field (value at tile centres). */
function field(vals: Float32Array, w: number, h: number, x: number, y: number): number {
  const u = x - 0.5;
  const v = y - 0.5;
  let i0 = Math.floor(u);
  let j0 = Math.floor(v);
  let fx = u - i0;
  let fy = v - j0;
  fx = fx * fx * (3 - 2 * fx);
  fy = fy * fy * (3 - 2 * fy);
  const cl = (n: number, m: number) => (n < 0 ? 0 : n >= m ? m - 1 : n);
  const i1 = cl(i0 + 1, w);
  const j1 = cl(j0 + 1, h);
  i0 = cl(i0, w);
  j0 = cl(j0, h);
  const a = vals[j0 * w + i0];
  const b = vals[j0 * w + i1];
  const c = vals[j1 * w + i0];
  const d = vals[j1 * w + i1];
  return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy;
}

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const clamp01 = (t: number) => (t < 0 ? 0 : t > 1 ? 1 : t);
const smooth = (e0: number, e1: number, x: number) => {
  const t = clamp01((x - e0) / (e1 - e0));
  return t * t * (3 - 2 * t);
};

type RGB = [number, number, number];
const mix = (a: RGB, b: RGB, t: number): RGB => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];

const GRASS_DARK: RGB = [58, 96, 34];
const GRASS: RGB = [82, 128, 44];
const GRASS_LIGHT: RGB = [112, 152, 58];
const GRASS_DRY: RGB = [138, 144, 66];
const MOSS: RGB = [46, 74, 32];
const LITTER: RGB = [92, 74, 44];
const GRAVEL: RGB = [122, 112, 94];
const SAND: RGB = [218, 196, 138];
const WET_SAND: RGB = [168, 144, 98];
const FOAM: RGB = [214, 232, 232];
const SHALLOW: RGB = [64, 146, 166];
const DEEP: RGB = [24, 66, 120];

/** Texels per tile when baking a top-down texture for the 3D renderer. */
export const TOPDOWN_PX = 32;

export function bakeGround(m: TileMap, seed: number, topDown = false): Ground {
  const w = m.width;
  const h = m.height;
  // The stand-in ground stays the same size in memory however large the map.
  const res = Math.max(4, Math.floor((TOPDOWN_PX * BASE_TILES) / Math.max(BASE_TILES, w)));
  // Seen from the side, a large map is baked coarser: browsers refuse canvases past about 16,000 pixels.
  const shrink = topDown ? 1 : Math.ceil(((w + h) * HALF_W) / 13000);
  const W = topDown ? w * res : Math.ceil(((w + h) * HALF_W) / shrink);
  const H = topDown ? h * res : Math.ceil(((w + h) * HALF_H) / shrink);
  const offsetX = topDown ? 0 : h * HALF_W;
  const waterV = new Float32Array(w * h);
  const forestV = new Float32Array(w * h);
  const rockV = new Float32Array(w * h);
  const water: Array<[number, number]> = [];
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = idx(m, x, y);
      if (m.terrain[i] === Terrain.Water) {
        waterV[y * w + x] = 1;
        water.push([x, y]);
      } else if (m.terrain[i] === Terrain.Shore) waterV[y * w + x] = 0.3;
      const r = m.resource[i];
      if (r === ResourceKind.Tree) forestV[y * w + x] = 1;
      if (r === ResourceKind.Gold || r === ResourceKind.Stone) rockV[y * w + x] = 1;
    }
  }
  // Deep water: distance into the water body (rough, from neighbours).
  const deepV = new Float32Array(w * h);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (!waterV[y * w + x] || waterV[y * w + x] < 1) continue;
      let n = 0;
      for (let dy = -2; dy <= 2; dy++)
        for (let dx = -2; dx <= 2; dx++) {
          const xx = x + dx;
          const yy = y + dy;
          n += xx >= 0 && yy >= 0 && xx < w && yy < h && waterV[yy * w + xx] === 1 ? 1 : 0;
        }
      deepV[y * w + x] = n / 25;
    }
  }

  const L1 = lattice(seed * 7 + 1);
  const L2 = lattice(seed * 7 + 2);
  const L3 = lattice(seed * 7 + 3);
  const [c, ctx] = makeCanvas(W, H);
  const img = ctx.createImageData(W, H);
  const d = img.data;

  for (let py = 0; py < H; py++) {
    for (let px = 0; px < W; px++) {
      let x: number;
      let y: number;
      if (topDown) {
        x = (px + 0.5) / res;
        y = (py + 0.5) / res;
      } else {
        const sx = px * shrink - offsetX;
        x = (py * shrink) / TILE_H + sx / TILE_W;
        y = (py * shrink) / TILE_H - sx / TILE_W;
      }
      if (x < 0 || y < 0 || x >= w || y >= h) continue;
      // Screen-space coordinates keep texture grain upright in either mode.
      const gx = topDown ? Math.round((x - y) * HALF_W) : px;
      const gy = topDown ? Math.round((x + y) * HALF_H) : py;
      // Wobble the shoreline with noise so it never follows tile edges.
      const wob = (noise(L1, x * 1.3, y * 1.3) - 0.5) * 0.34 + (noise(L2, x * 3.1, y * 3.1) - 0.5) * 0.12;
      const wf = field(waterV, w, h, x, y) + wob;
      const grain = hash2(px, py, 77);
      // Gentle hills: lighting from the top-left.
      const e = 0.35;
      const hx = noise(L3, (x - e) * 0.35, y * 0.35) - noise(L3, (x + e) * 0.35, y * 0.35);
      const hy = noise(L3, x * 0.35, (y - e) * 0.35) - noise(L3, x * 0.35, (y + e) * 0.35);
      const light = 1 + (hx * 0.9 + hy * 0.35) * (topDown ? 0.18 : 0.6);
      let col: RGB;
      if (wf >= 0.5) {
        const depth = clamp01(field(deepV, w, h, x, y) * 1.3 + (wf - 0.5) * 0.8);
        col = mix(SHALLOW, DEEP, smooth(0.05, 0.85, depth));
        // Ripples: soft bands.
        const rip = noise(L2, x * 2.2 + y * 0.8, y * 4.4);
        col = mix(col, [col[0] + 26, col[1] + 30, col[2] + 30], smooth(0.62, 0.8, rip) * 0.55);
        const foam = 1 - smooth(0.5, 0.56, wf);
        if (foam > 0 && grain > 0.25) col = mix(col, FOAM, foam * 0.85);
      } else if (wf > 0.36) {
        const t = smooth(0.36, 0.5, wf);
        col = mix(SAND, WET_SAND, t * t);
        if (grain > 0.92) col = mix(col, [250, 236, 190], 0.5);
        else if (grain < 0.06) col = mix(col, [140, 118, 80], 0.5);
        // Blend back into grass at the inland edge.
        const g = 1 - smooth(0.36, 0.41, wf);
        if (g > 0) col = mix(col, GRASS_DRY, g);
      } else {
        const p1 = noise(L1, x * 0.22, y * 0.22);
        const p2 = noise(L2, x * 0.7, y * 0.7);
        col = mix(GRASS_DARK, GRASS, smooth(0.2, 0.55, p1));
        col = mix(col, GRASS_LIGHT, smooth(0.55, 0.85, p2) * 0.8);
        col = mix(col, GRASS_DRY, smooth(0.62, 0.85, p1) * 0.6);
        // Blade texture: vertical streaks in screen space.
        const blade = noise(L3, gx * 0.9, gy * 0.28);
        const tone = (blade - 0.5) * 22 + (grain - 0.5) * 12;
        col = [col[0] + tone * 0.6, col[1] + tone, col[2] + tone * 0.4];
        const ff = field(forestV, w, h, x, y);
        if (ff > 0.05) {
          col = mix(col, MOSS, smooth(0.05, 0.6, ff) * 0.8);
          if (grain > 0.86 && ff > 0.4) col = mix(col, LITTER, 0.7);
        }
        const rf = field(rockV, w, h, x, y);
        if (rf > 0.1) {
          const t = smooth(0.1, 0.65, rf + (noise(L2, x * 2, y * 2) - 0.5) * 0.3);
          col = mix(col, GRAVEL, t * 0.9);
          if (t > 0.3 && grain > 0.8) col = mix(col, [168, 160, 146], 0.6);
          else if (t > 0.3 && grain < 0.12) col = mix(col, [74, 68, 58], 0.6);
        }
      }
      // Soft darkening at the map rim.
      const rim = Math.min(x, y, w - x, h - y);
      const fade = 0.55 + 0.45 * smooth(0, 2.2, rim);
      const k = light * fade;
      const o = (py * W + px) * 4;
      d[o] = col[0] * k;
      d[o + 1] = col[1] * k;
      d[o + 2] = col[2] * k;
      d[o + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  if (shrink === 1) decorate(ctx, m, seed, offsetX, topDown, res);
  return { canvas: c, offsetX, water, shrink };
}

/** Grass tufts, flowers and pebbles, scattered deterministically per tile. */
function decorate(ctx: CanvasRenderingContext2D, m: TileMap, seed: number, offsetX: number, topDown: boolean, res: number): void {
  const flowers = ['#f4f0e0', '#f2d24c', '#c88ad8', '#e86a5a'];
  for (let y = 0; y < m.height; y++) {
    for (let x = 0; x < m.width; x++) {
      const i = idx(m, x, y);
      if (m.terrain[i] !== Terrain.Grass || m.resource[i] !== ResourceKind.None) continue;
      const n = Math.floor(hash2(x, y, seed + 5) * 6);
      for (let k = 0; k < n; k++) {
        const u = hash2(x * 13 + k, y, seed + 11);
        const v = hash2(x, y * 17 + k, seed + 12);
        const sx = Math.round(topDown ? (x + u) * res : (x + u - (y + v)) * HALF_W + offsetX);
        const sy = Math.round(topDown ? (y + v) * res : (x + u + y + v) * HALF_H);
        const kind = hash2(x + k, y - k, seed + 13);
        if (kind < 0.6) {
          // Tuft: a few blades, dark base and a lit tip.
          for (let b = -2; b <= 2; b += 2) {
            const hgt = 2 + Math.floor(hash2(sx + b, sy, 3) * 3);
            ctx.fillStyle = '#3e6a24';
            ctx.fillRect(sx + b, sy - hgt, 1, hgt);
            ctx.fillStyle = '#8cbc52';
            ctx.fillRect(sx + b, sy - hgt, 1, 1);
          }
        } else if (kind < 0.8) {
          ctx.fillStyle = '#2e4a1c';
          ctx.fillRect(sx, sy + 1, 2, 1);
          ctx.fillStyle = flowers[Math.floor(hash2(sx, sy, 4) * flowers.length)];
          ctx.fillRect(sx, sy, 1, 1);
          ctx.fillRect(sx + 2, sy - 1, 1, 1);
        } else {
          ctx.fillStyle = '#5a5448';
          ctx.fillRect(sx, sy + 1, 3, 1);
          ctx.fillStyle = '#a8a294';
          ctx.fillRect(sx, sy, 2, 1);
        }
      }
    }
  }
}

/** Animated glints on water tiles; call per frame for visible tiles. */
export function drawWaterGlints(b: CanvasRenderingContext2D, ground: Ground, time: number, left: number, top: number, bw: number, bh: number): void {
  for (const [x, y] of ground.water) {
    for (let k = 0; k < 2; k++) {
      const u = hash2(x * 3 + k, y, 41);
      const v = hash2(x, y * 3 + k, 42);
      const sx = (x + u - (y + v)) * HALF_W - left;
      const sy = (x + u + y + v) * HALF_H - top;
      if (sx < -8 || sy < -4 || sx > bw + 8 || sy > bh + 4) continue;
      const phase = (time / 1400 + hash2(x, y, 43 + k)) % 1;
      const a = Math.sin(phase * Math.PI);
      if (a < 0.25) continue;
      const len = 2 + Math.round(a * 4);
      b.fillStyle = `rgba(220,240,255,${(a * 0.7).toFixed(2)})`;
      b.fillRect(Math.round(sx - len / 2), Math.round(sy + phase * 2), len, 1);
    }
  }
}
