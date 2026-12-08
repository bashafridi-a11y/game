import { KINDS, type EntityKind } from '../entities/types';
import { RESOURCE_NAME } from './resources';
import { ResourceKind, buildableTerrain, idx, inBounds, isPassable } from './map';
import type { EntityId, GameState, Resources } from './state';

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

/** Can a building of `kind` be placed with its top tile at (x, y)? */
export function canPlace(s: GameState, kind: EntityKind, x: number, y: number): boolean {
  const size = KINDS[kind].size;
  if (!inBounds(s.map, x, y)) return false;
  // Level ground only: no cliffs, ramps, water, fords or bridges.
  const h = s.map.elev[idx(s.map, x, y)];
  if (h & 1) return false;
  for (let ty = y; ty < y + size; ty++) {
    for (let tx = x; tx < x + size; tx++) {
      if (!inBounds(s.map, tx, ty)) return false;
      const i = idx(s.map, tx, ty);
      if (!buildableTerrain(s.map.terrain[i]) || s.map.elev[i] !== h || s.map.resource[i] !== ResourceKind.None || s.map.occupant[i] !== 0) return false;
    }
  }
  return true;
}

/** Nearest completed drop site owned by `player`, optionally accepting a resource kind. */
export function nearestDropSite(s: GameState, player: number, x: number, y: number): EntityId | null {
  let best: EntityId | null = null;
  let bestD = Infinity;
  for (const id of s.entities) {
    if (s.c.owner[id] !== player || !KINDS[s.c.kind[id]].dropSite || s.c.construction[id] !== undefined) continue;
    const d = distToEntity(s, x, y, id);
    if (d < bestD) {
      bestD = d;
      best = id;
    }
  }
  return best;
}

/** True if a resource tile has at least one walkable neighbour. */
export function reachableResource(s: GameState, x: number, y: number): boolean {
  for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if ((dx || dy) && isPassable(s.map, x + dx, y + dy)) return true;
  return false;
}

/** Nearest resource tile of a given kind within `radius` of (x, y), or null. */
/** With `player`, only tiles that player's unit at (x, y) can walk up to. */
export function nearestResource(s: GameState, kind: ResourceKind, x: number, y: number, radius: number, player = -1): [number, number] | null {
  let best: [number, number] | null = null;
  let bestD = Infinity;
  const r = Math.ceil(radius);
  const cx = Math.floor(x);
  const cy = Math.floor(y);
  for (let ty = cy - r; ty <= cy + r; ty++) {
    for (let tx = cx - r; tx <= cx + r; tx++) {
      if (!inBounds(s.map, tx, ty)) continue;
      const i = idx(s.map, tx, ty);
      if (s.map.resource[i] !== kind || s.map.amount[i] === 0) continue;
      const d = Math.hypot(tx + 0.5 - x, ty + 0.5 - y);
      if (d < bestD && d <= radius && reachableResource(s, tx, ty) && (player < 0 || canReach(s, player, x, y, tx, ty, tx + 1, ty + 1))) {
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
 * 4-way flood fill. Derived data, cached per tick and never stored in the state.
 */
const regionCache = new WeakMap<GameState, { tick: number; labels: Map<number, Int32Array> }>();

export function regionLabels(s: GameState, player: number): Int32Array {
  let c = regionCache.get(s);
  if (!c || c.tick !== s.tick) {
    c = { tick: s.tick, labels: new Map() };
    regionCache.set(s, c);
  }
  const hit = c.labels.get(player);
  if (hit) return hit;
  const m = s.map;
  const w = m.width;
  const n = w * m.height;
  const lab = new Int32Array(n).fill(-1);
  const stack: number[] = [];
  let next = 0;
  for (let i = 0; i < n; i++) {
    if (lab[i] >= 0 || !isPassable(m, i % w, (i / w) | 0, player)) continue;
    lab[i] = next;
    stack.push(i);
    while (stack.length) {
      const cur = stack.pop()!;
      const x = cur % w;
      const y = (cur / w) | 0;
      for (const [nx, ny] of [[x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]]) {
        if (nx < 0 || ny < 0 || nx >= w || ny >= m.height) continue;
        const j = ny * w + nx;
        if (lab[j] < 0 && isPassable(m, nx, ny, player)) {
          lab[j] = next;
          stack.push(j);
        }
      }
    }
    next++;
  }
  c.labels.set(player, lab);
  return lab;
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
