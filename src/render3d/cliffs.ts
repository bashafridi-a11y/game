import { Terrain, surfaceHeight, vertexHeight, type TileMap } from '../engine/map';
import { noiseField, smooth } from './groundFields';
import { HSTEP } from './height';

/**
 * The shape of the drawn ground. The sim's land is flat levels joined by one-tile slopes; walkable
 * ground is drawn exactly so (units and buildings stand on it), while cliff tiles, where nothing
 * can stand, are carved into rock faces with ledges, a wandering foot and a broken lip.
 */
export interface Land {
  /** Is the tile (clamped to the map) carved rock? */
  rock(tx: number, ty: number): boolean;
  /** Drawn height (three.js Y) at a world point. */
  height(x: number, z: number): number;
}

/** Offsets averaged over to round off a ridge. */
const RING: Array<[number, number]> = Array.from({ length: 12 }, (_, i) => {
  const a = (i / 6) * Math.PI * 2;
  const r = i < 6 ? 0.45 : 0.85;
  return [Math.cos(a) * r, Math.sin(a) * r];
});

export function makeLand(m: TileMap, seed: number): Land {
  const n1 = noiseField(seed + 701);
  const n2 = noiseField(seed + 702);
  const cx = (x: number) => Math.min(m.width - 1, Math.max(0, x));
  const cy = (y: number) => Math.min(m.height - 1, Math.max(0, y));
  const rock = (tx: number, ty: number) => m.terrain[cy(ty) * m.width + cx(tx)] === Terrain.Cliff;

  // Vertices shared with a walkable slope keep the sim's height, so ramps join without a step.
  // The third state marks vertices surrounded by rock, where flat leftover pockets may rise.
  const W = m.width + 1;
  const free = new Uint8Array(W * (m.height + 1));
  const inner = new Uint8Array(W * (m.height + 1));
  for (let vy = 0; vy <= m.height; vy++)
    for (let vx = 0; vx <= m.width; vx++) {
      let ok = 1;
      let all = 1;
      for (let ty = vy - 1; ty <= vy; ty++)
        for (let tx = vx - 1; tx <= vx; tx++) {
          if (rock(tx, ty)) continue;
          all = 0;
          const [x, y] = [cx(tx), cy(ty)];
          const h = [vertexHeight(m, x, y), vertexHeight(m, x + 1, y), vertexHeight(m, x, y + 1), vertexHeight(m, x + 1, y + 1)];
          if (h[0] & 1 || h.some((v) => v !== h[0])) ok = 0;
        }
      free[vy * W + vx] = ok;
      inner[vy * W + vx] = all;
    }
  const blend = (f: Uint8Array, x: number, y: number) => {
    const x0 = Math.min(m.width - 1, Math.floor(x));
    const y0 = Math.min(m.height - 1, Math.floor(y));
    const u = x - x0;
    const v = y - y0;
    const i = y0 * W + x0;
    return (f[i] * (1 - u) + f[i + 1] * u) * (1 - v) + (f[i + W] * (1 - u) + f[i + W + 1] * u) * v;
  };

  /** Turn an even slope (t from foot to lip) into a stepped rock face. */
  const carve = (t: number, x: number, z: number): number => {
    const foot = 0.04 + 0.34 * n1(x * 1.3, z * 1.3);
    const lip = 0.98 - 0.42 * n2(x * 1.1 + 9, z * 1.1);
    const u = Math.min(1, Math.max(0, (t - foot) / (lip - foot)));
    const mid = 4 * u * (1 - u);
    const w = Math.min(1, Math.max(0, u + (n1(x * 2.1 + 5, z * 2.1) - 0.5) * 0.4 * mid));
    // Three beds of rock, each a steep face and a narrow sloping ledge.
    const s = w * 3;
    const k = Math.min(2, Math.floor(s));
    const ledge = (k + smooth(0, 0.5, s - k) * 0.82 + (s - k) * 0.18) / 3;
    return ledge + (Math.abs(n2(x * 3.7, z * 3.7) - 0.5) - 0.2) * 0.22 * mid;
  };

  return {
    rock,
    height(x, z) {
      const px = Math.min(m.width, Math.max(0, x));
      const pz = Math.min(m.height, Math.max(0, z));
      const h = surfaceHeight(m, px, pz);
      const tx = Math.floor(px);
      const ty = Math.floor(pz);
      // On a tile border any of the tiles sharing it may be rock.
      const near = rock(tx, ty) || (px === tx && rock(tx - 1, ty)) || (pz === ty && rock(tx, ty - 1)) || (px === tx && pz === ty && rock(tx - 1, ty - 1));
      if (!near) return h * HSTEP;
      // The sim's rims run in tile-sized stairs: soften them into flowing lines, but only between foot
      // and lip and deep inside the rock, so the ground still meets every walkable tile exactly.
      const deep = blend(inner, px, pz);
      const part = h / 2 - Math.floor(h / 2);
      let sum = h * 2;
      for (const [dx, dz] of RING) sum += surfaceHeight(m, px + dx, pz + dz);
      const soft = h + (sum / (RING.length + 2) - h) * Math.max(smooth(0, 0.6, 4 * part * (1 - part)), 0.7 * smooth(0, 0.5, deep));
      const base = Math.floor(soft / 2 + 1e-6) * 2;
      const t = Math.max(0, (soft - base) / 2);
      const s = smooth(0, 0.4, blend(free, px, pz));
      let y = h + s * (base + carve(t, x, z) * 2 - h);
      // Solid rock at one level (tops, sealed-off pockets) is a low broken crag, not a lawn.
      y += smooth(0.3, 1, deep) * s * (0.08 + 0.42 * n1(x * 1.7 + 30, z * 1.7)) * (t < 0.5 ? 1 - smooth(0.1, 0.4, t) : smooth(0.5, 0.75, t));
      return y * HSTEP;
    },
  };
}

/** Segments along each side of a carved tile. */
export const FINE = 7;

/**
 * Triangles for the whole land plus `pad` tiles past its edge: carved tiles as a fine grid, all others
 * as a fan round their centre that meets a carved neighbour point for point (so no cracks show).
 */
export function landMesh(m: TileMap, land: Land, pad: number): { pos: Float32Array; index: Uint32Array } {
  const pos: number[] = [];
  const index: number[] = [];
  const at = new Map<number, number>();
  const G = FINE * 2; // lattice with a point on every tile centre
  const row = (m.width + pad * 2) * G + 1;
  /** Vertex at lattice point (i, j), shared between tiles. */
  const v = (i: number, j: number): number => {
    const key = j * row + i;
    let k = at.get(key);
    if (k === undefined) {
      k = pos.length / 3;
      const x = i / G - pad;
      const z = j / G - pad;
      pos.push(x, land.height(x, z), z);
      at.set(key, k);
    }
    return k;
  };
  for (let ty = -pad; ty < m.height + pad; ty++)
    for (let tx = -pad; tx < m.width + pad; tx++) {
      const i0 = (tx + pad) * G;
      const j0 = (ty + pad) * G;
      if (land.rock(tx, ty)) {
        for (let b = 0; b < G; b += 2)
          for (let a = 0; a < G; a += 2) {
            const p = v(i0 + a, j0 + b);
            const q = v(i0 + a + 2, j0 + b);
            const r = v(i0 + a, j0 + b + 2);
            const s = v(i0 + a + 2, j0 + b + 2);
            // Alternate the diagonal so faces break up like rock instead of combing one way.
            if (((a + b) / 2) & 1) index.push(p, r, q, q, r, s);
            else index.push(p, r, s, p, s, q);
          }
        continue;
      }
      const c = v(i0 + FINE, j0 + FINE);
      const side = (fine: boolean, x0: number, y0: number, dx: number, dy: number) => {
        const step = fine ? 2 : G;
        for (let k = 0; k < G; k += step) index.push(c, v(x0 + dx * k, y0 + dy * k), v(x0 + dx * (k + step), y0 + dy * (k + step)));
      };
      // Anticlockwise seen from above.
      side(land.rock(tx - 1, ty), i0, j0, 0, 1);
      side(land.rock(tx, ty + 1), i0, j0 + G, 1, 0);
      side(land.rock(tx + 1, ty), i0 + G, j0 + G, 0, -1);
      side(land.rock(tx, ty - 1), i0 + G, j0, -1, 0);
    }
  return { pos: new Float32Array(pos), index: new Uint32Array(index) };
}

/** Sort a mesh's triangles into squares of `size` tiles, each with a sphere round its corners. */
export function cells(pos: Float32Array, index: Uint32Array, size: number): Array<{ index: Uint32Array; centre: [number, number, number]; radius: number }> {
  const lists = new Map<number, number[]>();
  for (let k = 0; k < index.length; k += 3) {
    const [a, b, c] = [index[k] * 3, index[k + 1] * 3, index[k + 2] * 3];
    const cx = Math.floor((pos[a] + pos[b] + pos[c]) / 3 / size) + 64;
    const cz = Math.floor((pos[a + 2] + pos[b + 2] + pos[c + 2]) / 3 / size) + 64;
    const key = cz * 1024 + cx;
    let l = lists.get(key);
    if (!l) lists.set(key, (l = []));
    l.push(index[k], index[k + 1], index[k + 2]);
  }
  return [...lists.values()].map((l) => {
    const lo = [Infinity, Infinity, Infinity];
    const hi = [-Infinity, -Infinity, -Infinity];
    for (const i of l)
      for (let d = 0; d < 3; d++) {
        lo[d] = Math.min(lo[d], pos[i * 3 + d]);
        hi[d] = Math.max(hi[d], pos[i * 3 + d]);
      }
    return {
      index: Uint32Array.from(l),
      centre: [(lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2, (lo[2] + hi[2]) / 2],
      radius: Math.hypot(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]) / 2,
    };
  });
}
