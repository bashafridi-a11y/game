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

/** Minimal binary heap of [f, seq, node]. */
class Heap {
  private f: number[] = [];
  private s: number[] = [];
  private n: number[] = [];
  private seq = 0;
  get size(): number {
    return this.n.length;
  }
  push(f: number, node: number): void {
    this.f.push(f);
    this.s.push(this.seq++);
    this.n.push(node);
    let i = this.n.length - 1;
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (this.less(i, p)) {
        this.swap(i, p);
        i = p;
      } else break;
    }
  }
  pop(): number {
    const top = this.n[0];
    const last = this.n.length - 1;
    this.swap(0, last);
    this.f.pop();
    this.s.pop();
    this.n.pop();
    let i = 0;
    for (;;) {
      const l = i * 2 + 1;
      const r = l + 1;
      let m = i;
      if (l < this.n.length && this.less(l, m)) m = l;
      if (r < this.n.length && this.less(r, m)) m = r;
      if (m === i) break;
      this.swap(i, m);
      i = m;
    }
    return top;
  }
  private less(a: number, b: number): boolean {
    return this.f[a] < this.f[b] || (this.f[a] === this.f[b] && this.s[a] < this.s[b]);
  }
  private swap(a: number, b: number): void {
    [this.f[a], this.f[b]] = [this.f[b], this.f[a]];
    [this.s[a], this.s[b]] = [this.s[b], this.s[a]];
    [this.n[a], this.n[b]] = [this.n[b], this.n[a]];
  }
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
  const open = new Heap();
  stamp[start] = gen;
  gScore[start] = 0;
  parent[start] = -1;
  closed[start] = 0;
  open.push(heuristic(goal, sx, sy), start);
  let best = start;
  let bestH = heuristic(goal, sx, sy);
  let expanded = 0;
  while (open.size && expanded < maxNodes) {
    const cur = open.pop();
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
      open.push(g + heuristic(goal, nx, ny) * 1.001, ni);
    }
  }
  const path: number[] = [];
  for (let c = best; c !== start && c !== -1; c = parent[c]) path.push(c);
  path.reverse();
  return path;
}

/** True if a unit can walk in a straight line between two tile centres. */
export function lineClear(m: TileMap, x0: number, y0: number, x1: number, y1: number, passable: Blocked): boolean {
  const dist = Math.hypot(x1 - x0, y1 - y0);
  const steps = Math.ceil(dist / 0.2);
  // Sample along the segment with a small sideways margin so units don't clip corners.
  for (let i = 1; i <= steps; i++) {
    const t = i / steps;
    const x = x0 + (x1 - x0) * t;
    const y = y0 + (y1 - y0) * t;
    for (const [ox, oy] of [[0, 0], [0.25, 0.25], [-0.25, -0.25], [0.25, -0.25], [-0.25, 0.25]]) {
      const tx = Math.floor(x + ox);
      const ty = Math.floor(y + oy);
      if (!inBounds(m, tx, ty) || !passable(tx, ty)) return false;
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
