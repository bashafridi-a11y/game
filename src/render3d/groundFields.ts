import { hash2 } from '../engine/rng';

/** Smooth value noise in [0, 1], repeating every 64 cells. */
export function noiseField(seed: number): (x: number, y: number) => number {
  const L = 64;
  const a = new Float32Array(L * L);
  for (let j = 0; j < L; j++) for (let i = 0; i < L; i++) a[j * L + i] = hash2(i, j, seed);
  return (x, y) => {
    const xi = Math.floor(x);
    const yi = Math.floor(y);
    let fx = x - xi;
    let fy = y - yi;
    fx = fx * fx * (3 - 2 * fx);
    fy = fy * fy * (3 - 2 * fy);
    const x0 = xi & (L - 1);
    const y0 = yi & (L - 1);
    const x1 = (x0 + 1) & (L - 1);
    const y1 = (y0 + 1) & (L - 1);
    const p = a[y0 * L + x0] + (a[y0 * L + x1] - a[y0 * L + x0]) * fx;
    const q = a[y1 * L + x0] + (a[y1 * L + x1] - a[y1 * L + x0]) * fx;
    return p + (q - p) * fy;
  };
}

export const smooth = (a: number, b: number, x: number): number => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/**
 * What grows where on open meadow, 0 to 1 at a world point. The ground shader's splat maps and the
 * planting in `scatter.ts` both read these, so grass thins out on bare earth and flowers stand in lush grass.
 */
export interface Meadow {
  /** Bare trodden earth. */
  bare(x: number, y: number): number;
  /** Deep green, well-watered grass. */
  lush(x: number, y: number): number;
  /** Sun-bleached straw. */
  dry(x: number, y: number): number;
  /** Drifts of wild flowers. */
  bloom(x: number, y: number): number;
}

export function meadow(seed: number): Meadow {
  const a = noiseField(seed + 101);
  const b = noiseField(seed + 202);
  const c = noiseField(seed + 404);
  const lush = (x: number, y: number) => smooth(0.45, 0.68, b(x * 0.13 + 3, y * 0.13 + 5) * 0.75 + c(x * 0.45, y * 0.45) * 0.25);
  return {
    bare: (x, y) => smooth(0.68, 0.86, a(x * 0.31 + 7, y * 0.31) * 0.6 + c(x * 0.8 + 9, y * 0.8) * 0.4),
    lush,
    dry: (x, y) => smooth(0.52, 0.78, a(x * 0.1 + 2, y * 0.1 + 9) * 0.75 + c(x * 0.5 + 31, y * 0.5) * 0.25),
    bloom: (x, y) => smooth(0.6, 0.78, c(x * 0.21 + 17, y * 0.21 + 40)) * (0.35 + 0.65 * lush(x, y)),
  };
}

/** Height of the gentle swell of the land (looks only: it shades the ground, nothing stands on it). */
export function swell(seed: number): { meadow(x: number, y: number): number; dunes(x: number, y: number): number; drifts(x: number, y: number): number } {
  const a = noiseField(seed + 505);
  const b = noiseField(seed + 606);
  return {
    meadow: (x, y) => a(x * 0.22, y * 0.22) * 1.1 + b(x * 0.6, y * 0.6) * 0.3,
    // Wind-blown crests: a long slope up, a short steep one down, wandering and breaking up.
    dunes: (x, y) => {
      const p = (x * 0.86 + y * 0.5) * 0.3 + a(x * 0.13, y * 0.13) * 2.6 + b(x * 0.4, y * 0.4) * 0.35;
      const f = p - Math.floor(p);
      const crest = f < 0.72 ? smooth(0, 0.72, f) : 1 - smooth(0.72, 1, f);
      return crest * (0.25 + 0.75 * smooth(0.3, 0.7, b(x * 0.11 + 5, y * 0.11))) * 0.75 + a(x * 0.3 + 8, y * 0.3) * 0.3;
    },
    // Soft drifts drawn out along the wind.
    drifts: (x, y) => {
      const u = x * 0.8 + y * 0.6;
      const v = y * 0.8 - x * 0.6;
      return a(u * 0.16, v * 0.5) * 0.85 + b(u * 0.5 + 20, v * 0.9) * 0.28;
    },
  };
}
