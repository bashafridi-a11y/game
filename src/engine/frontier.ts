import { BASE_TILES } from '../entities/maptypes';
import { CACHE_PAIRS, FAR_CACHES, WAYSTONES, WAYSTONE_CLEAR, type CacheKind, type WaystoneId } from '../entities/frontier';
import { ResourceKind, buildableTerrain, idx, inBounds, isPassable } from './map';
import type { GameState } from './state';

/** A stone circle on the map. `hold` is how firmly `side` has claimed it (0..1); it is `owner`'s once full. */
export interface Waystone {
  id: WaystoneId;
  /** Centre, in world tiles. */
  x: number;
  y: number;
  owner: number;
  side: number;
  hold: number;
  /** Both sides have soldiers here. */
  contested: boolean;
}

export interface Cache {
  id: number;
  kind: CacheKind;
  x: number;
  y: number;
}

/** Present in skirmishes; absent in story missions and training. */
export interface Frontier {
  stones: Waystone[];
  caches: Cache[];
}

/** Distances below are for the smallest maps and grow with the land. */
const grow = (m: { width: number }) => Math.max(1, m.width / BASE_TILES);
/** Waystones stand at least this far apart. */
const STONE_GAP = 9;
/** And at least this many steps from either home, so nobody gets one for free. */
const STONE_WALK = 20;
/** Most steps of head start, over all stones, a further stone may leave one side with. */
const TILT = 24;

/** Walking distance in steps from a home to every tile (-1: cut off). */
export function walkFrom(s: GameState, home: { x: number; y: number }): Int32Array {
  const m = s.map;
  const dist = new Int32Array(m.width * m.height).fill(-1);
  // The start tile itself lies under the capital: begin beside it.
  let ring: number[] = [];
  for (let y = home.y - 3; y <= home.y + 3; y++)
    for (let x = home.x - 3; x <= home.x + 3; x++) {
      if (!inBounds(m, x, y) || !isPassable(m, x, y)) continue;
      dist[idx(m, x, y)] = 0;
      ring.push(idx(m, x, y));
    }
  for (let d = 1; ring.length; d++) {
    const next: number[] = [];
    for (const c of ring) {
      const x = c % m.width;
      const y = (c / m.width) | 0;
      for (const [nx, ny] of [[x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]]) {
        if (!inBounds(m, nx, ny) || dist[idx(m, nx, ny)] >= 0 || !isPassable(m, nx, ny)) continue;
        dist[idx(m, nx, ny)] = d;
        next.push(idx(m, nx, ny));
      }
    }
    ring = next;
  }
  return dist;
}

interface Search {
  /** Tiles of open, level ground needed all round. */
  clear: number;
  /** Farthest from the wished-for place. */
  within: number;
  /** Woods will do too (they get felled). */
  trees?: boolean;
  /** Weight on both sides having the same walk, against being near the wished-for place. */
  fair?: number;
  /** Head start (steps) the first home already has from earlier spots, to be evened out. */
  owed?: number;
  /** Fewest steps from either home. */
  walk?: number;
  /** Keep this far from waystones already placed. */
  apart?: number;
}

/** Best tile near (tx, ty) that both sides can walk to, with its score (lower is better). */
function clearing(s: GameState, walks: Int32Array[], tx: number, ty: number, o: Search): { x: number; y: number; score: number } | null {
  const m = s.map;
  const r = o.clear;
  let best: { x: number; y: number; score: number } | null = null;
  for (let y = Math.max(r, Math.floor(ty - o.within)); y <= Math.min(m.height - 1 - r, ty + o.within); y++) {
    for (let x = Math.max(r, Math.floor(tx - o.within)); x <= Math.min(m.width - 1 - r, tx + o.within); x++) {
      const [a, b] = walks.map((w) => w[idx(m, x, y)]);
      const off = Math.hypot(x + 0.5 - tx, y + 0.5 - ty);
      if (Math.min(a, b) < (o.walk ?? 0) || off > o.within) continue;
      const score = off + (o.fair ?? 0) * Math.abs(b - a + (o.owed ?? 0));
      if (best && score >= best.score) continue;
      if (o.apart && s.frontier!.stones.some((w) => Math.hypot(w.x - x, w.y - y) < o.apart!)) continue;
      const h = m.elev[idx(m, x, y)];
      let ok = !(h & 1);
      for (let yy = y - r; yy <= y + r && ok; yy++)
        for (let xx = x - r; xx <= x + r && ok; xx++) {
          const i = idx(m, xx, yy);
          const res = m.resource[i];
          if (!buildableTerrain(m.terrain[i]) || m.elev[i] !== h || (res !== ResourceKind.None && !(o.trees && res === ResourceKind.Tree)) || m.occupant[i]) ok = false;
        }
      if (ok) best = { x, y, score };
    }
  }
  return best;
}

/** Lay out waystones and caches on a fresh map (no randomness beyond the map itself). */
export function layFrontier(s: GameState, starts: Array<{ x: number; y: number }>): Frontier {
  const m = s.map;
  const walks = starts.map((st) => walkFrom(s, st));
  const f: Frontier = { stones: [], caches: [] };
  s.frontier = f; // so later spots keep clear of earlier ones
  // What the lie of the land gives one side at one stone, the next stone gives back to the other.
  let owed = 0;
  const g = grow(m);
  for (const w of WAYSTONES) {
    const tx = w.at[0] * m.width;
    const ty = w.at[1] * m.height;
    // In dense forest the circle gets a glade of its own.
    // In dense forest the circle gets a glade of its own; between cliffs it makes do with less room.
    const want = { within: 26 * g, trees: true, fair: 2, owed, walk: STONE_WALK * g, apart: STONE_GAP * g };
    const roomy = clearing(s, walks, tx, ty, { ...want, clear: 2 });
    const tight = clearing(s, walks, tx, ty, { ...want, clear: 1 });
    const spot = roomy && tight && roomy.score > tight.score + 6 ? tight : roomy ?? tight;
    if (!spot) continue;
    const after = owed + walks[1][idx(m, spot.x, spot.y)] - walks[0][idx(m, spot.x, spot.y)];
    // Better two fair stones than three that favour one side.
    if (f.stones.length && Math.abs(after) > TILT * g && Math.abs(after) > Math.abs(owed)) continue;
    owed = after;
    for (let y = spot.y - 2; y <= spot.y + 2; y++)
      for (let x = spot.x - 2; x <= spot.x + 2; x++) {
        if (!inBounds(m, x, y) || m.resource[idx(m, x, y)] !== ResourceKind.Tree) continue;
        m.resource[idx(m, x, y)] = ResourceKind.None;
        m.amount[idx(m, x, y)] = 0;
      }
    f.stones.push({ id: w.id, x: spot.x + 0.5, y: spot.y + 0.5, owner: -1, side: -1, hold: 0, contested: false });
  }
  let id = 1;
  for (const [kind, fx, fy] of [...CACHE_PAIRS, ...(g > 1.5 ? FAR_CACHES : [])]) {
    const pair = [[fx, fy], [1 - fx, 1 - fy]].map(([ax, ay]) => clearing(s, walks, ax * m.width, ay * m.height, { clear: 0, within: 14 * g }));
    // Both or neither, so the land never favours one side.
    if (!pair[0] || !pair[1]) continue;
    for (const p of pair) f.caches.push({ id: id++, kind, x: p!.x + 0.5, y: p!.y + 0.5 });
  }
  return f;
}

/** Is this tile kept free of buildings (a waystone's circle or an unopened cache)? */
export function onFrontier(s: GameState, x: number, y: number): boolean {
  const f = s.frontier;
  if (!f) return false;
  return f.stones.some((w) => Math.max(Math.abs(x + 0.5 - w.x), Math.abs(y + 0.5 - w.y)) <= WAYSTONE_CLEAR) || f.caches.some((c) => Math.floor(c.x) === x && Math.floor(c.y) === y);
}
