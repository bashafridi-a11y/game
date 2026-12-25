import { ResourceKind, Terrain, idx, inBounds, type TileMap } from '../engine/map';
import { noiseField } from './groundFields';

/**
 * Worn roads across the land (looks only: they do not change how fast anyone walks). A main road joins
 * the towns, and lesser tracks lead from it to the mines and up every ramp, so the way up a hill, over a
 * bridge or through a ford can be seen at a glance.
 */
export interface Tracks {
  /** Smoothed centre lines in tile units, with half width in tiles. `fades`: peters out in the open at its far end. */
  lines: Array<{ pts: Array<[number, number]>; half: number; fades: boolean }>;
  /** 1 on the crown of a road falling to 0 at its verge. */
  at(x: number, y: number): number;
}

type Spot = { x: number; y: number };

/** Can a road cross this tile? */
const open = (m: TileMap, i: number) => m.terrain[i] !== Terrain.Water && m.terrain[i] !== Terrain.Cliff && (m.resource[i] === ResourceKind.None || m.resource[i] === ResourceKind.Crop);

/** Tiles of one kind that touch, as groups of tile indices. */
function groups(m: TileMap, want: (i: number) => boolean): number[][] {
  const seen = new Uint8Array(m.width * m.height);
  const out: number[][] = [];
  for (let s = 0; s < seen.length; s++) {
    if (seen[s] || !want(s)) continue;
    const g = [s];
    seen[s] = 1;
    for (let k = 0; k < g.length; k++) {
      const x = g[k] % m.width;
      const y = Math.floor(g[k] / m.width);
      for (let dy = -1; dy <= 1; dy++)
        for (let dx = -1; dx <= 1; dx++) {
          if (!inBounds(m, x + dx, y + dy)) continue;
          const i = idx(m, x + dx, y + dy);
          if (!seen[i] && want(i)) seen[i] = 1, g.push(i);
        }
    }
    out.push(g);
  }
  return out;
}

/** Scratch layers for `route`, kept from search to search: a large map has hundreds of short roads. */
let dist = new Float32Array(0);
let prev = new Int32Array(0);
/** Which search a tile was last reached in, and last settled in. */
let reached = new Int32Array(0);
let settled = new Int32Array(0);
let search = 0;

/** Cheapest way over open tiles from any tile in `from` to one where `goal` holds, as tile indices. Gives up past a cost of `most`. */
function route(m: TileMap, cost: (i: number) => number, from: number[], goal: (i: number) => boolean, most = Infinity): number[] | null {
  const n = m.width * m.height;
  if (dist.length < n) {
    dist = new Float32Array(n);
    prev = new Int32Array(n);
    reached = new Int32Array(n);
    settled = new Int32Array(n);
  }
  search++;
  // Buckets of a tenth of a step: distances are small, and this needs no heap.
  const buckets: number[][] = [];
  const reach = (i: number, d: number, by: number) => {
    reached[i] = search;
    dist[i] = d;
    prev[i] = by;
    (buckets[Math.floor(d * 10)] ??= []).push(i);
  };
  for (const i of from) reach(i, 0, -1);
  for (let b = 0; b < buckets.length && b < most * 10; b++) {
    const list = buckets[b];
    if (!list) continue;
    for (let k = 0; k < list.length; k++) {
      const c = list[k];
      if (settled[c] === search) continue;
      settled[c] = search;
      if (goal(c)) {
        const path = [c];
        while (prev[path[path.length - 1]] >= 0) path.push(prev[path[path.length - 1]]);
        return path.reverse();
      }
      const here = cost(c);
      const x = c % m.width;
      const y = Math.floor(c / m.width);
      for (let dy = -1; dy <= 1; dy++)
        for (let dx = -1; dx <= 1; dx++) {
          if ((!dx && !dy) || !inBounds(m, x + dx, y + dy)) continue;
          const i = idx(m, x + dx, y + dy);
          const there = cost(i);
          if (!isFinite(there)) continue;
          // No squeezing diagonally past a cliff corner or into the water.
          if (dx && dy && (!isFinite(cost(idx(m, x + dx, y))) || !isFinite(cost(idx(m, x, y + dy))))) continue;
          const d = dist[c] + ((there + here) / 2) * (dx && dy ? 1.414 : 1);
          if (reached[i] !== search || d < dist[i] - 1e-4) reach(i, d, c);
        }
    }
  }
  return null;
}

/** Round the corners of a tile path into a road's curve. */
function curve(pts: Array<[number, number]>): Array<[number, number]> {
  let p = pts;
  // Average neighbours first, so stair-steps between two directions become one slanting line.
  for (let r = 0; r < 7; r++) p = p.map((q, i) => (i === 0 || i === p.length - 1 ? q : [(p[i - 1][0] + q[0] * 2 + p[i + 1][0]) / 4, (p[i - 1][1] + q[1] * 2 + p[i + 1][1]) / 4]));
  for (let r = 0; r < 2 && p.length > 2; r++) {
    const o: Array<[number, number]> = [p[0]];
    for (let i = 0; i < p.length - 1; i++) {
      const [a, b] = [p[i], p[i + 1]];
      o.push([a[0] * 0.75 + b[0] * 0.25, a[1] * 0.75 + b[1] * 0.25], [a[0] * 0.25 + b[0] * 0.75, a[1] * 0.25 + b[1] * 0.75]);
    }
    o.push(p[p.length - 1]);
    p = o;
  }
  return p;
}

const ROAD = 0.62;
const TRACK = 0.44;

export function makeTracks(m: TileMap, seed: number, towns: Spot[]): Tracks {
  const n = m.width * m.height;
  const wander = noiseField(seed + 808);
  const cost = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    if (!open(m, i)) {
      cost[i] = Infinity;
      continue;
    }
    const x = i % m.width;
    const y = Math.floor(i / m.width);
    let c = 1 + wander(x * 0.3, y * 0.3) * 1.6;
    if (m.terrain[i] === Terrain.Ford) c += 2;
    if (m.terrain[i] === Terrain.Shore) c += 1;
    // Keep clear of rock, water, woods and the map's edge.
    for (let dy = -1; dy <= 1; dy++)
      for (let dx = -1; dx <= 1; dx++) {
        if (!dx && !dy) continue;
        if (!inBounds(m, x + dx, y + dy) || !open(m, idx(m, x + dx, y + dy))) c += 0.35;
      }
    cost[i] = c;
  }
  const pay = (i: number) => cost[i];
  const lines: Tracks['lines'] = [];
  const onRoad = new Uint8Array(n);
  const lay = (path: number[] | null, half: number, fades = false) => {
    if (!path || path.length < 3) return;
    lines.push({ pts: curve(path.map((i) => [(i % m.width) + 0.5, Math.floor(i / m.width) + 0.5])), half, fades });
    // Later roads would rather join this one than run beside it.
    for (const i of path) if (!onRoad[i]) (onRoad[i] = 1), (cost[i] *= 0.3);
  };
  const near = (t: Spot, r: number) => {
    const out: number[] = [];
    for (let y = Math.floor(t.y - r); y <= t.y + r; y++) for (let x = Math.floor(t.x - r); x <= t.x + r; x++) if (inBounds(m, x, y) && isFinite(cost[idx(m, x, y)]) && Math.hypot(x + 0.5 - t.x, y + 0.5 - t.y) <= r) out.push(idx(m, x, y));
    return out;
  };

  // The high road from town to town.
  const homes = towns.map((t) => near(t, 1.6)).filter((h) => h.length);
  for (let k = 1; k < homes.length; k++) {
    const goal = new Set(homes[k]);
    lay(route(m, pay, homes[0], (i) => goal.has(i)), ROAD);
  }
  for (const h of homes) for (const i of h) onRoad[i] = 1;
  /** The way from the nearest road to a group of tiles, searched from the group: most lie close to one. */
  const fromRoad = (g: number[], most?: number) => route(m, pay, g, (i) => onRoad[i] === 1 && isFinite(cost[i]), most)?.reverse() ?? null;
  if (!onRoad.some((v, i) => v === 1 && isFinite(cost[i]))) return { lines, at: () => 0 };

  // Up every ramp and a little way on over the high ground.
  for (const g of groups(m, (i) => (m.elev[i] & 1) === 1 && open(m, i))) {
    const mine = new Set(g);
    const path = fromRoad(g);
    if (!path) continue;
    // Cross the ramp to the side the road did not come from, and never wander back round by it: on to
    // the next road there if one is near, else a few steps out into the open.
    const foot = path[path.length - 1];
    const base = m.elev[foot];
    const rising = path.length > 1 ? m.elev[path[path.length - 2]] < base : m.elev[foot] < 2;
    const beyond = (i: number) => (rising ? m.elev[i] > base : m.elev[i] < base);
    const ahead = (i: number) => (mine.has(i) || beyond(i) ? cost[i] : Infinity);
    const join = route(m, ahead, [foot], (i) => beyond(i) && onRoad[i] === 1);
    const over = join && join.length < 16 ? join : (route(m, ahead, [foot], (i) => beyond(i) && steps(m, i, foot) >= 5) ?? route(m, ahead, [foot], beyond));
    lay(over ? [...path, ...over.slice(1)] : path, TRACK, over !== join);
  }
  // Over every bridge the roads so far have missed.
  for (const g of groups(m, (i) => m.terrain[i] === Terrain.Bridge)) {
    if (g.some((i) => onRoad[i])) continue;
    const span = new Set(g);
    const path = fromRoad(g);
    if (!path) continue;
    const foot = path[path.length - 1];
    const long = Math.max(...g.map((i) => steps(m, i, foot)));
    const seen = new Set(path);
    // Straight across the deck and off the far end, not back the way it came.
    const deck = (i: number) => (span.has(i) || (!seen.has(i) && steps(m, i, foot) > long * 0.8) ? cost[i] : Infinity);
    const join = route(m, deck, [foot], (i) => !span.has(i) && onRoad[i] === 1);
    const over = join && join.length < long + 14 ? join : route(m, deck, [foot], (i) => !span.has(i) && steps(m, i, foot) >= long + 3);
    if (over) lay([...path, ...over.slice(1)], TRACK, over !== join);
  }
  // Out to the mines.
  for (const g of groups(m, (i) => m.resource[i] === ResourceKind.Gold || m.resource[i] === ResourceKind.Stone)) {
    const edge = new Set<number>();
    for (const i of g)
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const x = (i % m.width) + dx;
        const y = Math.floor(i / m.width) + dy;
        if (inBounds(m, x, y) && isFinite(cost[idx(m, x, y)])) edge.add(idx(m, x, y));
      }
    // A mine far out in the wilds has no road yet.
    const path = fromRoad([...edge], 90);
    if (path && path.length < 22) lay(path, TRACK);
  }

  // Bake the lines into a field: closeness to the nearest crown.
  const RES = 8;
  const W = m.width * RES;
  const H = m.height * RES;
  // Roads cover few tiles, so only those they touch keep a patch of the field (1-based; 0: no road here).
  const patch = new Int32Array(n);
  const patches: Float32Array[] = [];
  const patchAt = (px: number, py: number) => patch[Math.floor(py / RES) * m.width + Math.floor(px / RES)];
  for (const l of lines) {
    const [ex, ey] = l.pts[l.pts.length - 1];
    for (let k = 0; k < l.pts.length - 1; k++) {
      const [ax, ay] = l.pts[k];
      const [bx, by] = l.pts[k + 1];
      const L2 = (bx - ax) ** 2 + (by - ay) ** 2 || 1e-6;
      const r = l.half;
      for (let py = Math.max(0, Math.floor((Math.min(ay, by) - r) * RES)); py <= Math.min(H - 1, Math.ceil((Math.max(ay, by) + r) * RES)); py++)
        for (let px = Math.max(0, Math.floor((Math.min(ax, bx) - r) * RES)); px <= Math.min(W - 1, Math.ceil((Math.max(ax, bx) + r) * RES)); px++) {
          const x = (px + 0.5) / RES;
          const y = (py + 0.5) / RES;
          const t = Math.min(1, Math.max(0, ((x - ax) * (bx - ax) + (y - ay) * (by - ay)) / L2));
          let v = 1 - Math.hypot(x - ax - (bx - ax) * t, y - ay - (by - ay) * t) / r;
          if (l.fades) v *= Math.min(1, Math.hypot(x - ex, y - ey) / 2.5);
          if (v <= 0) continue;
          const tile = Math.floor(py / RES) * m.width + Math.floor(px / RES);
          const f = patches[(patch[tile] ||= patches.push(new Float32Array(RES * RES))) - 1];
          const at = (py % RES) * RES + (px % RES);
          if (v > f[at]) f[at] = v;
        }
    }
  }
  return {
    lines,
    at(x, y) {
      const px = Math.floor(x * RES);
      const py = Math.floor(y * RES);
      if (px < 0 || py < 0 || px >= W || py >= H) return 0;
      const k = patchAt(px, py);
      return k ? patches[k - 1][(py % RES) * RES + (px % RES)] : 0;
    },
  };
}

const steps = (m: TileMap, a: number, b: number) => Math.hypot((a % m.width) - (b % m.width), Math.floor(a / m.width) - Math.floor(b / m.width));
