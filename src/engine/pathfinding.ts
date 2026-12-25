import { idx, inBounds, isPassable, type TileMap } from './map';

/**
 * Grid A* (8-directional, no corner cutting, octile heuristic) plus
 * line-of-sight path smoothing. Deterministic: ties break on insertion order.
 * Scratch buffers are module-level for speed; they hold no game state.
 */
export type Blocked = (x: number, y: number) => boolean;

let gScore = new Float32Array(0);
let parent = new Int32Array(0);
let closed = new Uint8Array(0);
let stamp = new Uint32Array(0);
let gen = 0;

function ensure(n: number): void {
  if (gScore.length >= n) return;
  gScore = new Float32Array(n);
  parent = new Int32Array(n);
  closed = new Uint8Array(n);
  stamp = new Uint32Array(n);
}

/** Binary heap of [f, seq, node] in flat arrays, reused from search to search. */
let hf = new Float64Array(1024);
let hs = new Int32Array(1024);
let hn = new Int32Array(1024);
let size = 0;
let seq = 0;

function push(f: number, node: number): void {
  if (size === hf.length) {
    const grown = <T extends Float64Array | Int32Array>(a: T, b: T): T => (b.set(a), b);
    hf = grown(hf, new Float64Array(size * 2));
    hs = grown(hs, new Int32Array(size * 2));
    hn = grown(hn, new Int32Array(size * 2));
  }
  let i = size++;
  // A later entry goes behind an equal one, so only a smaller f moves up.
  while (i > 0) {
    const p = (i - 1) >> 1;
    if (hf[p] <= f) break;
    hf[i] = hf[p];
    hs[i] = hs[p];
    hn[i] = hn[p];
    i = p;
  }
  hf[i] = f;
  hs[i] = seq++;
  hn[i] = node;
}

function pop(): number {
  const top = hn[0];
  size--;
  const f = hf[size];
  const q = hs[size];
  let i = 0;
  for (;;) {
    let c = i * 2 + 1;
    if (c >= size) break;
    const r = c + 1;
    if (r < size && (hf[r] < hf[c] || (hf[r] === hf[c] && hs[r] < hs[c]))) c = r;
    if (f < hf[c] || (f === hf[c] && q < hs[c])) break;
    hf[i] = hf[c];
    hs[i] = hs[c];
    hn[i] = hn[c];
    i = c;
  }
  hf[i] = f;
  hs[i] = q;
  hn[i] = hn[size];
  return top;
}

const DIRS = [
  [1, 0, 1],
  [-1, 0, 1],
  [0, 1, 1],
  [0, -1, 1],
  [1, 1, Math.SQRT2],
  [1, -1, Math.SQRT2],
  [-1, 1, Math.SQRT2],
  [-1, -1, Math.SQRT2],
] as const;

export interface Goal {
  /** Target rectangle in tiles [x0, y0, x1, y1) — a single tile is w=h=1. */
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  /** If true, reaching any passable tile adjacent to the rect counts (rect itself may be blocked). */
  adjacent: boolean;
}

function inGoal(g: Goal, x: number, y: number): boolean {
  if (g.adjacent) return x >= g.x0 - 1 && y >= g.y0 - 1 && x <= g.x1 && y <= g.y1;
  return x >= g.x0 && y >= g.y0 && x < g.x1 && y < g.y1;
}

function heuristic(g: Goal, x: number, y: number): number {
  const dx = x < g.x0 ? g.x0 - x : x >= g.x1 ? x - g.x1 + 1 : 0;
  const dy = y < g.y0 ? g.y0 - y : y >= g.y1 ? y - g.y1 + 1 : 0;
  return Math.max(dx, dy) + (Math.SQRT2 - 1) * Math.min(dx, dy);
}

/** Steps from which a goal counts as far. No walk on the smallest maps is. */
const FAR = 80;

/**
 * Find a tile path from (sx, sy) to the goal. Returns tile indices, start
 * excluded. If the goal is unreachable, returns a path to the closest reachable
 * tile. `passable` decides walkability (start tile is always allowed).
 */
export function findPath(m: TileMap, sx: number, sy: number, goal: Goal, passable: Blocked, maxNodes = Math.max(6000, m.width * m.height)): number[] {
  const n = m.width * m.height;
  ensure(n);
  gen++;
  if (gen === 0xffffffff) {
    stamp.fill(0);
    gen = 1;
  }
  const start = idx(m, sx, sy);
  if (inGoal(goal, sx, sy)) return [];
  size = 0;
  seq = 0;
  stamp[start] = gen;
  gScore[start] = 0;
  parent[start] = -1;
  closed[start] = 0;
  let best = start;
  let bestH = heuristic(goal, sx, sy);
  push(bestH, start);
  // Far goals lean harder on the direction of the goal: a slightly longer road, found many times sooner.
  const lean = 1.001 + Math.min(0.2, Math.max(0, bestH - FAR) / 400);
  let expanded = 0;
  while (size && expanded < maxNodes) {
    const cur = pop();
    if (closed[cur] && stamp[cur] === gen) continue;
    closed[cur] = 1;
    expanded++;
    const cx = cur % m.width;
    const cy = (cur / m.width) | 0;
    if (inGoal(goal, cx, cy)) {
      best = cur;
      break;
    }
    const h = heuristic(goal, cx, cy);
    if (h < bestH) {
      bestH = h;
      best = cur;
    }
    for (const [dx, dy, cost] of DIRS) {
      const nx = cx + dx;
      const ny = cy + dy;
      if (!inBounds(m, nx, ny) || !passable(nx, ny)) continue;
      if (dx && dy && (!passable(cx + dx, cy) || !passable(cx, cy + dy))) continue;
      const ni = ny * m.width + nx;
      const g = gScore[cur] + cost;
      if (stamp[ni] !== gen) {
        stamp[ni] = gen;
        closed[ni] = 0;
        gScore[ni] = Infinity;
      }
      if (closed[ni] || g >= gScore[ni]) continue;
      gScore[ni] = g;
      parent[ni] = cur;
      push(g + heuristic(goal, nx, ny) * lean, ni);
    }
  }
  const path: number[] = [];
  for (let c = best; c !== start && c !== -1; c = parent[c]) path.push(c);
  path.reverse();
  return path;
}

/** Small sideways margins at which a straight line is tested, so units don't clip corners. */
const MARGIN = [0, 0, 0.25, 0.25, -0.25, -0.25, 0.25, -0.25, -0.25, 0.25];
/** The tile last tested at each margin: samples lie much closer than tiles. */
const tested = new Int32Array(5);

/** True if a unit can walk in a straight line between two tile centres. */
export function lineClear(m: TileMap, x0: number, y0: number, x1: number, y1: number, passable: Blocked): boolean {
  const dist = Math.hypot(x1 - x0, y1 - y0);
  const steps = Math.ceil(dist / 0.2);
  tested.fill(-1);
  for (let i = 1; i <= steps; i++) {
    const t = i / steps;
    const x = x0 + (x1 - x0) * t;
    const y = y0 + (y1 - y0) * t;
    for (let k = 0; k < 5; k++) {
      const tx = Math.floor(x + MARGIN[k * 2]);
      const ty = Math.floor(y + MARGIN[k * 2 + 1]);
      if (!inBounds(m, tx, ty)) return false;
      const at = ty * m.width + tx;
      if (tested[k] === at) continue;
      if (!passable(tx, ty)) return false;
      tested[k] = at;
    }
  }
  return true;
}

/** Tiles ahead that smoothing looks for a straight line: long roads are straightened a stretch at a time. */
const LOOK_AHEAD = 48;

/** Turn a tile path into world waypoints (tile centres), dropping ones in line of sight. */
export function smoothPath(m: TileMap, fromX: number, fromY: number, tiles: number[], passable: Blocked): number[] {
  const pts: number[] = [];
  for (const t of tiles) pts.push((t % m.width) + 0.5, ((t / m.width) | 0) + 0.5);
  const out: number[] = [];
  let ax = fromX;
  let ay = fromY;
  let i = 0;
  while (i < pts.length / 2) {
    // Furthest point visible from the anchor.
    let j = Math.min(i + LOOK_AHEAD, pts.length / 2 - 1);
    while (j > i && !lineClear(m, ax, ay, pts[j * 2], pts[j * 2 + 1], passable)) j--;
    out.push(pts[j * 2], pts[j * 2 + 1]);
    ax = pts[j * 2];
    ay = pts[j * 2 + 1];
    i = j + 1;
  }
  return out;
}

/** Passable tiles nearest a point, in spiral order, for spreading a group. */
export function nearestFreeTiles(m: TileMap, cx: number, cy: number, count: number, passable: Blocked, maxR = 12): Array<[number, number]> {
  const out: Array<[number, number, number]> = [];
  const tx = Math.floor(cx);
  const ty = Math.floor(cy);
  for (let r = 0; r <= maxR && out.length < count * 3; r++) {
    for (let dy = -r; dy <= r; dy++) {
      for (let dx = -r; dx <= r; dx++) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
        const x = tx + dx;
        const y = ty + dy;
        if (inBounds(m, x, y) && passable(x, y)) out.push([x, y, Math.hypot(dx, dy)]);
      }
    }
  }
  out.sort((a, b) => a[2] - b[2] || a[1] - b[1] || a[0] - b[0]);
  return out.slice(0, count).map(([x, y]) => [x, y]);
}

export { isPassable };
