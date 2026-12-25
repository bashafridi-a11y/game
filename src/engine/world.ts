import { KINDS, type EntityKind } from '../entities/types';
import { RESOURCE_NAME } from './resources';
import { ResourceKind, SEA_MIN, buildableTerrain, idx, inBounds, isPassable, isSailable, startSpots, Terrain } from './map';
import { onFrontier } from './frontier';
import type { EntityId, GameState, ResourceName, Resources } from './state';

/** Read-only world queries shared by systems, AI and UI. */

/** Distance from a point to an entity's footprint (0 if inside). Units are points. */
export function distToEntity(s: GameState, x: number, y: number, id: EntityId): number {
  const p = s.c.position[id];
  const def = KINDS[s.c.kind[id]];
  if (!def.isBuilding) return Math.hypot(x - p.x, y - p.y);
  return distToRect(x, y, p.x, p.y, def.size, def.size);
}

export function distToRect(x: number, y: number, rx: number, ry: number, w: number, h: number): number {
  const dx = Math.max(rx - x, 0, x - (rx + w));
  const dy = Math.max(ry - y, 0, y - (ry + h));
  return Math.hypot(dx, dy);
}

export function canAfford(r: Resources, cost: Partial<Resources>): boolean {
  return (['wood', 'food', 'gold', 'stone'] as const).every((k) => r[k] >= (cost[k] ?? 0));
}

export function pay(r: Resources, cost: Partial<Resources>): void {
  for (const k of ['wood', 'food', 'gold', 'stone'] as const) r[k] -= cost[k] ?? 0;
}

export function refund(r: Resources, cost: Partial<Resources>): void {
  for (const k of ['wood', 'food', 'gold', 'stone'] as const) r[k] += cost[k] ?? 0;
}

/** Can a building of `kind` be placed with its top tile at (x, y)? Ground under `self`, the building being moved, counts as free. */
export function canPlace(s: GameState, kind: EntityKind, x: number, y: number, self: EntityId = 0): boolean {
  const size = KINDS[kind].size;
  if (!inBounds(s.map, x, y)) return false;
  // Level ground only: no cliffs, ramps, water, fords or bridges.
  const h = s.map.elev[idx(s.map, x, y)];
  if (h & 1) return false;
  for (let ty = y; ty < y + size; ty++) {
    for (let tx = x; tx < x + size; tx++) {
      if (!inBounds(s.map, tx, ty)) return false;
      const i = idx(s.map, tx, ty);
      if (!buildableTerrain(s.map.terrain[i]) || s.map.elev[i] !== h || s.map.resource[i] !== ResourceKind.None || (s.map.occupant[i] !== 0 && s.map.occupant[i] !== self) || onFrontier(s, tx, ty)) return false;
    }
  }
  return !KINDS[kind].coastal || onCoast(s, x, y, size);
}

/** Has the player as many buildings of this kind as anyone may own? */
export function limitReached(s: GameState, player: number, kind: EntityKind): boolean {
  const { limit } = KINDS[kind];
  return limit !== undefined && s.entities.filter((id) => s.c.kind[id] === kind && s.c.owner[id] === player).length >= limit;
}

/** Docks: at least two water tiles of a sailable sea (not a pond) touch the footprint's sides. */
export function onCoast(s: GameState, x: number, y: number, size: number): boolean {
  const lab = regionLabels(s, SEA);
  const sizes = regionSizes(s, SEA);
  let n = 0;
  for (let k = 0; k < size; k++) {
    for (const [tx, ty] of [[x + k, y - 1], [x + k, y + size], [x - 1, y + k], [x + size, y + k]]) {
      if (!isSailable(s.map, tx, ty)) continue;
      const r = lab[idx(s.map, tx, ty)];
      if (r >= 0 && sizes[r] >= SEA_MIN) n++;
    }
  }
  return n >= 2;
}

/** Does a kind of building take in this resource? (Lumber yards take wood, quarries stone and gold, the rest everything.) */
export function takes(kind: EntityKind, res: ResourceName | null | undefined): boolean {
  const d = KINDS[kind];
  return !!d.dropSite && (!d.accepts || !res || d.accepts.includes(res));
}

/** Nearest completed drop site owned by `player` that takes `res` (with `kind`, only that kind: fishing boats unload at docks). */
export function nearestDropSite(s: GameState, player: number, x: number, y: number, res: ResourceName | null, kind?: EntityKind): EntityId | null {
  let best: EntityId | null = null;
  let bestD = Infinity;
  for (const id of s.entities) {
    if (s.c.owner[id] !== player || !takes(s.c.kind[id], res) || s.c.construction[id] !== undefined) continue;
    if (kind && s.c.kind[id] !== kind) continue;
    const d = distToEntity(s, x, y, id);
    if (d < bestD) {
      bestD = d;
      best = id;
    }
  }
  return best;
}

/** True if a resource tile has at least one walkable neighbour (fish: a ship can float on it). */
export function reachableResource(s: GameState, x: number, y: number): boolean {
  if (inBounds(s.map, x, y) && s.map.resource[idx(s.map, x, y)] === ResourceKind.Fish) return isSailable(s.map, x, y);
  for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if ((dx || dy) && isPassable(s.map, x + dx, y + dy)) return true;
  return false;
}

/**
 * Nearest resource tile of a given kind within `radius` of (x, y), or null.
 * With `player` (a movement key: a player id, or SEA for ships), only tiles
 * that unit at (x, y) can get to. `ok` can rule out further tiles.
 */
export function nearestResource(s: GameState, kind: ResourceKind, x: number, y: number, radius: number, player = -1, ok?: (x: number, y: number) => boolean): [number, number] | null {
  let best: [number, number] | null = null;
  let bestD = Infinity;
  const r = Math.ceil(radius);
  const cx = Math.floor(x);
  const cy = Math.floor(y);
  for (let ty = Math.max(0, cy - r); ty <= Math.min(s.map.height - 1, cy + r); ty++) {
    for (let tx = Math.max(0, cx - r); tx <= Math.min(s.map.width - 1, cx + r); tx++) {
      const i = idx(s.map, tx, ty);
      if (s.map.resource[i] !== kind || s.map.amount[i] === 0) continue;
      const d = Math.hypot(tx + 0.5 - x, ty + 0.5 - y);
      if (d < bestD && d <= radius && (!ok || ok(tx, ty)) && reachableResource(s, tx, ty) && (player === -1 || canReach(s, player, x, y, tx, ty, tx + 1, ty + 1))) {
        bestD = d;
        best = [tx, ty];
      }
    }
  }
  return best;
}

export function resourceNameAt(s: GameState, x: number, y: number) {
  if (!inBounds(s.map, x, y)) return null;
  return RESOURCE_NAME[s.map.resource[idx(s.map, x, y)] as ResourceKind] ?? null;
}

/**
 * Walkable regions for one player (gates open for their owner), labelled by a
 * 4-way flood fill; with the key SEA, the sailable regions ships move in.
 * Derived data, never stored in the state: looked at afresh each tick, but only
 * filled again when a tile has opened or closed since.
 */
interface Regions {
  tick: number;
  open: Uint8Array;
  labels: Int32Array;
  sizes: number[];
}
const regionCache = new WeakMap<GameState, Map<number, Regions>>();
let openNow = new Uint8Array(0);
let queue = new Int32Array(0);

/** Movement key for the open sea (regionLabels, canReach, nearestResource). */
export const SEA = -2;

/** Movement key of a unit: SEA for ships, else its owner (whose gates open for it). */
export function moveKey(s: GameState, id: EntityId): number {
  return KINDS[s.c.kind[id]]?.naval ? SEA : s.c.owner[id];
}

/** With this many tiles changed since the last look, all regions are filled anew. */
const PATCH = 200;
/** The eight tiles round a tile, in order, so that neighbours in the list share an edge. */
const AROUND: Array<[number, number]> = [[0, -1], [1, -1], [1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1]];

/**
 * Bring the regions up to date for a few tiles that opened or closed (a felled tree, a new building).
 * False if that may have joined or split regions: then they are filled anew.
 */
function patch(c: Regions, tiles: Int32Array, now: Uint8Array, w: number): boolean {
  const { open, labels, sizes } = c;
  const h = open.length / w;
  for (const i of tiles) {
    const x = i % w;
    const y = (i / w) | 0;
    // Runs of open tiles in the ring, and the region met across the edges.
    const ring = AROUND.map(([dx, dy]) => x + dx >= 0 && x + dx < w && y + dy >= 0 && y + dy < h && open[i + dy * w + dx] === 1);
    let label = -1;
    for (let k = 0; k < 8; k += 2) {
      if (!ring[k]) continue;
      const l = labels[i + AROUND[k][1] * w + AROUND[k][0]];
      if (label >= 0 && l !== label) return false;
      label = l;
    }
    if (now[i]) {
      open[i] = 1;
      if (label < 0) label = sizes.push(0) - 1;
      labels[i] = label;
      sizes[label]++;
      continue;
    }
    // Closed: the tiles beside it must still be joined round it.
    let parts = 0;
    for (let k = 0; k < 8; k += 2) if (ring[k] && !(ring[(k + 7) % 8] && ring[(k + 6) % 8])) parts++;
    if (parts > 1) return false;
    open[i] = 0;
    sizes[labels[i]]--;
    labels[i] = -1;
  }
  return true;
}

function regionsOf(s: GameState, player: number): Regions {
  let byKey = regionCache.get(s);
  if (!byKey) regionCache.set(s, (byKey = new Map()));
  const m = s.map;
  const w = m.width;
  const n = w * m.height;
  let c = byKey.get(player);
  if (c && c.tick === s.tick && c.open.length === n) return c;
  if (openNow.length < n) {
    openNow = new Uint8Array(n);
    queue = new Int32Array(n);
  }
  // The same rules as isSailable and isPassable, read straight from the layers: a large map has 230,000 tiles.
  const { terrain, resource, occupant, gate } = m;
  const old = c && c.open.length === n ? c : null;
  let changed = 0;
  for (let i = 0; i < n; i++) {
    const t = terrain[i];
    let o: number;
    if (player === SEA) o = t === Terrain.Water || t === Terrain.Ford || t === Terrain.Bridge ? 1 : 0;
    else {
      const r = resource[i];
      o = t !== Terrain.Water && t !== Terrain.Cliff && (r === ResourceKind.None || r === ResourceKind.Crop) && (occupant[i] === 0 || (player >= 0 && gate[i] === player + 1)) ? 1 : 0;
    }
    openNow[i] = o;
    if (old && old.open[i] !== o && changed < PATCH) queue[changed++] = i;
  }
  if (old && changed < PATCH && patch(old, queue.slice(0, changed), openNow, w)) {
    old.tick = s.tick;
    return old;
  }
  const open = openNow.slice(0, n);
  const labels = new Int32Array(n).fill(-1);
  const sizes: number[] = [];
  for (let i = 0; i < n; i++) {
    if (!open[i] || labels[i] >= 0) continue;
    const l = sizes.length;
    let head = 0;
    let size = 1;
    queue[0] = i;
    labels[i] = l;
    while (head < size) {
      const cur = queue[head++];
      const x = cur % w;
      if (x < w - 1 && open[cur + 1] && labels[cur + 1] < 0) labels[(queue[size++] = cur + 1)] = l;
      if (x > 0 && open[cur - 1] && labels[cur - 1] < 0) labels[(queue[size++] = cur - 1)] = l;
      if (cur + w < n && open[cur + w] && labels[cur + w] < 0) labels[(queue[size++] = cur + w)] = l;
      if (cur >= w && open[cur - w] && labels[cur - w] < 0) labels[(queue[size++] = cur - w)] = l;
    }
    sizes.push(size);
  }
  c = { tick: s.tick, open, labels, sizes };
  byKey.set(player, c);
  return c;
}

export function regionLabels(s: GameState, player: number): Int32Array {
  return regionsOf(s, player).labels;
}

/** Tile count of each region of `regionLabels(s, player)`. */
export function regionSizes(s: GameState, player: number): number[] {
  return regionsOf(s, player).sizes;
}

/**
 * Is any tile that `open` accepts within `r` tiles of an entity's footprint?
 * Ships use it to tell whether they can sail within range of a target on land,
 * and soldiers whether they can stand within range of a ship.
 */
export function within(s: GameState, target: EntityId, r: number, open: (x: number, y: number) => boolean): boolean {
  const p = s.c.position[target];
  const def = KINDS[s.c.kind[target]];
  const w = def.isBuilding ? def.size : 0;
  const x0 = p.x;
  const y0 = p.y;
  for (let ty = Math.floor(y0 - r - 1); ty <= Math.ceil(y0 + w + r); ty++)
    for (let tx = Math.floor(x0 - r - 1); tx <= Math.ceil(x0 + w + r); tx++) {
      if (!inBounds(s.map, tx, ty) || !open(tx, ty)) continue;
      if (distToRect(tx + 0.5, ty + 0.5, x0, y0, w, w) <= r + 0.3) return true;
    }
  return false;
}

/**
 * Can `player`'s unit standing at (x, y) walk up to the rectangle [x0, x1) × [y0, y1)?
 * Answers true when unsure (the unit stands on a blocked tile), so callers fall back to A*.
 */
export function canReach(s: GameState, player: number, x: number, y: number, x0: number, y0: number, x1: number, y1: number): boolean {
  const m = s.map;
  const sx = Math.floor(x);
  const sy = Math.floor(y);
  if (!inBounds(m, sx, sy)) return true;
  const lab = regionLabels(s, player);
  const r = lab[idx(m, sx, sy)];
  if (r < 0) return true;
  for (let ty = y0 - 1; ty <= y1; ty++) {
    for (let tx = x0 - 1; tx <= x1; tx++) {
      if (!inBounds(m, tx, ty)) continue;
      if (lab[idx(m, tx, ty)] === r) return true;
    }
  }
  return false;
}

/** Did a building that is gone finish as a field (a farm turned into crops), not fall? (x, y) is any spot on it. */
export function becameField(s: GameState, kind: EntityKind, x: number, y: number): boolean {
  return kind === 'farm' && s.map.resource[idx(s.map, Math.floor(x), Math.floor(y))] === ResourceKind.Crop;
}

/** Distance between two homes on the smallest map, and the pace of a foot soldier (tiles a second). */
const SHORT_ROAD = 35 * Math.SQRT2;
const MARCH = 1.4;

/** Extra ticks a march from home to home takes on this map compared with the smallest one (0 there). */
export function longerRoad(s: GameState): number {
  const [a, b] = startSpots(s.map.width);
  return Math.round(((Math.hypot(b.x - a.x, b.y - a.y) - SHORT_ROAD) / MARCH) * 20);
}
