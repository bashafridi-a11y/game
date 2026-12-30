import { SPEAKERS } from '../../entities/campaign';
import { DEFAULT_DIFFICULTY } from '../../entities/difficulty';
import { KINDS, type EntityKind } from '../../entities/types';
import { findPath, nearestFreeTiles } from '../../engine/pathfinding';
import { removeEntity, sayAs, spawn, type EntityId, type GameState, type MissionState, type StoryPlace } from '../../engine/state';
import { maxHpFor, renewTowers } from '../../engine/stats';
import { findSpot } from '../ai';
import { applyCommand } from '../commands';
import { kill } from '../combat';
import { available } from '../unlocks';
import { passableFn } from '../movement';
import { canPlace, longerRoad, regionLabels } from '../../engine/world';
import { ResourceKind, Terrain, idx, inBounds } from '../../engine/map';

/**
 * The parts every chapter script is built from: placing towns, camps and
 * squads, roads, assaults that follow one another, story choices and the usual
 * goal checks. The scripts are in partOne.ts and partTwo.ts, the runner is
 * systems/mission.ts.
 *
 * BASH's rule: no chapter is won or lost on a clock. A goal is something the
 * player does; ticks may only space out dialogue and the next assault.
 */

/** `void`: a goal of the road not taken. It is not shown and does not count. */
export const GOAL = { hidden: 0, open: 1, done: 2, failed: 3, void: 4 } as const;

/** The human player in story missions, and the opponent. */
export const P = 0;
export const E = 1;
export const MIN = 20 * 60;

export interface Script {
  /** Build the opening position (runs once, after createGame). */
  setup(s: GameState, m: MissionState): void;
  /** Goal checks, run while a goal is open: return GOAL.done or GOAL.failed to settle it. */
  checks: Record<string, Check>;
  /** Scripted events, once a second. */
  events(s: GameState, m: MissionState): void;
  /** What the open goals send the player to, worked out from the position, so older saves show it too. */
  marks?(s: GameState, m: MissionState): StoryPlace[];
  /** The opponent is a full computer player (otherwise it only does what the script says). */
  ai?: boolean;
  /** AI difficulty relative to the chosen one (default 0). */
  aiOffset?: number;
}

// --- Helpers -----------------------------------------------------------------

export const isBuilding = (s: GameState, id: EntityId) => KINDS[s.c.kind[id]].isBuilding;
export function own(s: GameState, p: number, kind?: EntityKind): EntityId[] {
  return s.entities.filter((id) => s.c.owner[id] === p && (!kind || s.c.kind[id] === kind));
}
export function built(s: GameState, p: number, kind: EntityKind): EntityId[] {
  return own(s, p, kind).filter((id) => s.c.construction[id] === undefined);
}
/** Fighting units (not workers or buildings). */
export function armyOf(s: GameState, p: number): EntityId[] {
  return own(s, p).filter((id) => !isBuilding(s, id) && !s.c.worker[id] && s.c.combat[id] && s.c.kind[id] !== 'healer');
}
export function standing(s: GameState, p: number): EntityId[] {
  return own(s, p).filter((id) => isBuilding(s, id) && !KINDS[s.c.kind[id]].fortification);
}
export const aliveIn = (s: GameState, ids: EntityId[] | undefined) => (ids ?? []).filter((id) => s.c.kind[id] !== undefined);
export const level = (m: MissionState) => m.vars.level ?? DEFAULT_DIFFICULTY;
/** Enemy force multiplier by difficulty. */
export const scale = (m: MissionState) => [0.7, 1, 1.35, 1.6][level(m)] ?? 1;
export const n = (m: MissionState, base: number) => Math.max(1, Math.round(base * scale(m)));

export function centre(s: GameState, id: EntityId): { x: number; y: number } {
  const p = s.c.position[id];
  const size = KINDS[s.c.kind[id]].size;
  return isBuilding(s, id) ? { x: p.x + size / 2, y: p.y + size / 2 } : { x: p.x, y: p.y };
}

export function home(s: GameState, p: number): { x: number; y: number } {
  const cap = own(s, p, 'capital')[0] ?? standing(s, p)[0] ?? own(s, p)[0];
  return cap !== undefined ? centre(s, cap) : { x: s.map.width / 2, y: s.map.height / 2 };
}

/** Nothing tall (a wood, a building) stands between this tile and the camera, which looks from +x +y. */
export function inPlainView(s: GameState, x: number, y: number): boolean {
  for (let a = 0; a <= 4; a++)
    for (let b = Math.max(0, a - 1); b <= Math.min(4, a + 1); b++) {
      if (!inBounds(s.map, x + a, y + b)) continue;
      const i = idx(s.map, x + a, y + b);
      if (s.map.resource[i] === ResourceKind.Tree || s.map.occupant[i]) return false;
    }
  return true;
}

/** Spawn a squad on free ground near a point. */
export function squad(s: GameState, owner: number, x: number, y: number, kinds: Array<[EntityKind, number]>): EntityId[] {
  const total = kinds.reduce((a, [, c]) => a + c, 0);
  const tiles = nearestFreeTiles(s.map, x, y, total, passableFn(s), 14);
  const ids: EntityId[] = [];
  let k = 0;
  for (const [kind, count] of kinds)
    for (let i = 0; i < count; i++) {
      const t = tiles[k++ % Math.max(1, tiles.length)] ?? [Math.floor(x), Math.floor(y)];
      ids.push(spawn(s, kind, owner, t[0] + 0.5, t[1] + 0.5));
    }
  return ids;
}

/** Place a finished building near a point; null if there is no room. */
export function place(s: GameState, kind: EntityKind, owner: number, x: number, y: number, minR = 2, maxR = 12): EntityId | null {
  const spot = findSpot(s, kind, x, y, minR, maxR);
  return spot ? spawn(s, kind, owner, spot[0], spot[1]) : null;
}

export function attackMove(s: GameState, owner: number, ids: EntityId[], to: { x: number; y: number }): void {
  if (ids.length) applyCommand(s, { type: 'attackMove', player: owner, ids, x: to.x, y: to.y });
}

export function line(s: GameState, who: keyof typeof SPEAKERS, text: string): void {
  const sp = SPEAKERS[who];
  sayAs(s, sp.name, sp.color, text);
}

/** Put a player in an era. */
export function setEra(s: GameState, p: number, era: number): void {
  const pl = s.players[p];
  pl.era = era;
  renewTowers(s, p);
  for (const id of own(s, p)) s.c.health[id] = maxHpFor(s, id);
}

/** Run `run` once, the first time `when` holds. */
export function once(s: GameState, m: MissionState, id: string, when: boolean, run: () => void): void {
  if (m.fired[id] !== undefined || !when) return;
  m.fired[id] = s.tick;
  run();
}

export function reveal(m: MissionState, ...ids: string[]): void {
  for (const id of ids) if (m.goals[id] === GOAL.hidden) m.goals[id] = GOAL.open;
}

export const isDone = (m: MissionState, id: string) => m.goals[id] === GOAL.done;
export const secs = (s: GameState) => s.tick / 20;
/** Take the opponent's default start (capital and workers) off the map. */
export function clearStart(s: GameState, p: number): { x: number; y: number } {
  const at = home(s, p);
  for (const id of own(s, p)) removeEntity(s, id);
  return at;
}

/** Add houses round the capital until there is room for everyone plus a few more. */
export function housing(s: GameState, p: number, spare = 6): void {
  const h = home(s, p);
  for (let i = 0; i < 12; i++) {
    const pop = own(s, p).reduce((a, id) => a + KINDS[s.c.kind[id]].pop, 0);
    const cap = own(s, p).reduce((a, id) => a + KINDS[s.c.kind[id]].popCap, 0);
    if (cap >= pop + spare || place(s, 'house', p, h.x, h.y, 3, 14) === null) return;
  }
}

/** Sides that open with a barracks also get the stables and siege workshop of their era. */
export function armsYards(s: GameState, p: number): void {
  if (!own(s, p, 'barracks').length) return;
  const h = home(s, p);
  for (const k of ['stable', 'workshop'] as EntityKind[])
    if (available(s, p, k) && !own(s, p, k).length) place(s, k, p, h.x, h.y, 3, 14);
}

export const hearth = (s: GameState) => (own(s, P, 'capital').length === 0 ? GOAL.failed : undefined);
export const allDead = (group: string) => (s: GameState, m: MissionState) => (m.groups[group]?.length && aliveIn(s, m.groups[group]).length === 0 ? GOAL.done : undefined);

export type Point = { x: number; y: number };

/** The walk from a to b, tile by tile (a straight line if there is none). Story sites lie along it, however far it winds round hills and lakes. */
export function roadTo(s: GameState, a: Point, b: Point): Point[] {
  const free = passableFn(s);
  const w = s.map.width;
  const labels = regionLabels(s, -1);
  const [to] = nearestFreeTiles(s.map, b.x, b.y, 1, free);
  const [from] = to ? nearestFreeTiles(s.map, a.x, a.y, 1, (x, y) => free(x, y) && labels[idx(s.map, x, y)] === labels[idx(s.map, to[0], to[1])]) : [];
  const path = from ? findPath(s.map, from[0], from[1], { x0: to[0], y0: to[1], x1: to[0] + 1, y1: to[1] + 1, adjacent: false }, free) : [];
  if (path.length > 1) return path.map((i) => ({ x: (i % w) + 0.5, y: Math.floor(i / w) + 0.5 }));
  const n = Math.max(1, Math.round(Math.hypot(b.x - a.x, b.y - a.y)));
  return Array.from({ length: n + 1 }, (_, i) => ({ x: a.x + ((b.x - a.x) * i) / n, y: a.y + ((b.y - a.y) * i) / n }));
}

/** A point part-way down a road (t 0..1), pushed sideways by `side` tiles. */
export function along(road: Point[], t: number, side = 0): Point {
  const last = road.length - 1;
  const i = Math.max(0, Math.min(last, Math.round(last * t)));
  // Which way the road runs here, taken over a stretch of it so that one bend does not decide.
  const a = road[Math.max(0, i - 12)];
  const b = road[Math.min(last, i + 12)];
  const len = Math.hypot(b.x - a.x, b.y - a.y) || 1;
  return { x: road[i].x - ((b.y - a.y) / len) * side, y: road[i].y + ((b.x - a.x) / len) * side };
}

/** The share t of a road, but no further out than on a road of 170 tiles: what the player has to look after stays within reach of home. */
export const closeBy = (road: Point[], t: number) => t * Math.min(1, 170 / road.length);

/** How far out (tiles of road) a column sent against the player is first seen: some two minutes' march. */
export const COLUMN = 190;
/** Extra ticks such a column marches compared with the smallest map. */
export const columnRoad = (s: GameState) => Math.min(longerRoad(s), 100 * 20);

/** Open ground `far` tiles down the road from `to` toward `from`, or further back if the player's people are about. */
export function muster(s: GameState, from: Point, to: Point, far = COLUMN): Point {
  const road = roadTo(s, to, from);
  const mine = own(s, P).map((id) => centre(s, id));
  for (let i = far; i < road.length; i += 10) if (!mine.some((c) => Math.hypot(c.x - road[i].x, c.y - road[i].y) < 16)) return road[i];
  return from;
}

/** Send a new enemy column against a place. It has been marching a while already: on a great map it joins the road part-way. */
export function column(s: GameState, kinds: Array<[EntityKind, number]>, to: Point, far = COLUMN, from: Point = home(s, E)): EntityId[] {
  const at = muster(s, from, to, far);
  const ids = squad(s, E, at === from ? at.x - 5 : at.x, at === from ? at.y - 5 : at.y, kinds);
  attackMove(s, E, ids, to);
  return ids;
}

/** Raise a line of wall square across a road at t, between two sideways offsets; skips tiles that can't take it. */
export function wallAcross(s: GameState, owner: number, road: Point[], t: number, from: number, to: number): EntityId[] {
  const ids: EntityId[] = [];
  for (let side = from; side <= to; side++) {
    const p = along(road, t, side);
    const x = Math.floor(p.x);
    const y = Math.floor(p.y);
    if (canPlace(s, 'wall', x, y)) ids.push(spawn(s, 'wall', owner, x, y));
  }
  return ids;
}

/** How many of `ids` stand within r tiles of a point. */
export function near(s: GameState, ids: EntityId[], x: number, y: number, r: number): number {
  return ids.filter((id) => !isBuilding(s, id) && Math.hypot(s.c.position[id].x - x, s.c.position[id].y - y) < r).length;
}

/** A named spot for goal `goal`, there while the goal is open. */
export function spot(m: MissionState, goal: string, name: string, x: number, y: number, r: number, more: Partial<StoryPlace> = {}): StoryPlace[] {
  return m.goals[goal] === GOAL.open ? [{ name, x, y, r, goal, plain: true, ...more }] : [];
}

/** Every standing building of a script group, named while its goal is open, and numbered when the group has several. */
export function targets(s: GameState, m: MissionState, goal: string, name: string, ids: EntityId[] | undefined, more: Partial<StoryPlace> = {}): StoryPlace[] {
  const all = ids ?? [];
  return all.flatMap((id, i) => {
    if (s.c.kind[id] === undefined) return [];
    const c = centre(s, id);
    const label = all.length > 1 ? `${name} ${i + 1}` : name;
    return spot(m, goal, label, c.x, c.y, 3, { building: id, title: label, ...(all.length > 1 ? { short: `${i + 1}` } : {}), ...more });
  });
}

/** One name for each cluster of buildings: a camp is marked once, on whichever part of it still stands. */
export function camps(s: GameState, m: MissionState, goal: string, name: string, ids: EntityId[] | undefined): StoryPlace[] {
  const heads: EntityId[] = [];
  for (const id of aliveIn(s, ids)) {
    const c = centre(s, id);
    if (heads.every((h) => Math.hypot(centre(s, h).x - c.x, centre(s, h).y - c.y) > 14)) heads.push(id);
  }
  return heads.flatMap((id) => targets(s, m, goal, name, [id]));
}

/** Open ground once any trees on it are felled. */
export function fellable(s: GameState, x: number, y: number): boolean {
  if (!inBounds(s.map, x, y)) return false;
  const i = idx(s.map, x, y);
  return s.map.resource[i] === ResourceKind.Tree && s.map.occupant[i] === 0 && (s.map.terrain[i] === Terrain.Grass || s.map.terrain[i] === Terrain.Shore);
}

export function fell(s: GameState, x: number, y: number): void {
  if (!fellable(s, x, y)) return;
  s.map.resource[idx(s.map, x, y)] = ResourceKind.None;
  s.map.amount[idx(s.map, x, y)] = 0;
}

/**
 * Walk outward from the player's seat. `seen(x, y)` tells whether soldiers can get to a tile;
 * with `throughWoods` trees count as passable but dear, and `back` leads home the way that fells fewest.
 */
export function walkFrom(s: GameState, throughWoods = false): { seen: (x: number, y: number) => boolean; back: (x: number, y: number) => Array<[number, number]> } {
  const { width: w, height: h } = s.map;
  const free = passableFn(s, P);
  const from = home(s, P);
  const dist = new Int32Array(w * h).fill(-1);
  const prev = new Int32Array(w * h).fill(-1);
  // Tiles by the number of trees felled to reach them.
  let ring = nearestFreeTiles(s.map, from.x, from.y, 1, free).map(([x, y]) => idx(s.map, x, y));
  for (const i of ring) dist[i] = 0;
  for (let cost = 0; ring.length; cost++) {
    const next: number[] = [];
    for (let k = 0; k < ring.length; k++) {
      const x = ring[k] % w;
      const y = (ring[k] / w) | 0;
      for (const [nx, ny] of [[x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]]) {
        if (!inBounds(s.map, nx, ny)) continue;
        const j = idx(s.map, nx, ny);
        const open = free(nx, ny);
        if (dist[j] >= 0 && !(open && dist[j] > cost)) continue;
        if (!open && !(throughWoods && fellable(s, nx, ny))) continue;
        dist[j] = open ? cost : cost + 1;
        prev[j] = ring[k];
        (open ? ring : next).push(j);
      }
    }
    ring = next;
  }
  return {
    seen: (x, y) => inBounds(s.map, x, y) && dist[idx(s.map, x, y)] >= 0,
    back: (x, y) => {
      const path: Array<[number, number]> = [];
      for (let i = idx(s.map, x, y); i >= 0; i = prev[i]) path.push([i % w, (i / w) | 0]);
      return path;
    },
  };
}

/**
 * The pen that holds the captives a chapter wants freed: a clearing near `stockX/Y` that
 * the camera can see into, and a road through the wood to it.
 */
export function stockade(s: GameState, m: MissionState): void {
  const { map } = s;
  const free = passableFn(s, P);
  const room = (x: number, y: number) => free(x, y) || fellable(s, x, y);
  // Nothing built on the pen or between it and the camera, and level ground under it.
  const fits = (x: number, y: number) => {
    for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) if (!room(x + dx, y + dy) || map.elev[idx(map, x + dx, y + dy)] !== map.elev[idx(map, x, y)]) return false;
    for (let a = 3; a <= 5; a++) for (let b = a - 2; b <= a + 2; b++) for (const [tx, ty] of [[x + a, y + b], [x + b, y + a]]) if (inBounds(map, tx, ty) && map.occupant[idx(map, tx, ty)]) return false;
    return true;
  };
  const [at] = nearestFreeTiles(map, m.vars.stockX, m.vars.stockY, 1, fits, 8);
  const [x, y] = at ?? [Math.floor(m.vars.stockX), Math.floor(m.vars.stockY)];
  m.vars.penX = x + 0.5;
  m.vars.penY = y + 0.5;
  for (const [tx, ty] of walkFrom(s, true).back(x, y)) for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) fell(s, tx + dx, ty + dy);
  for (let dy = -3; dy <= 3; dy++) for (let dx = -3; dx <= 3; dx++) fell(s, x + dx, y + dy);
  for (let a = 1; a <= 6; a++) for (let b = a - 3; b <= a + 3; b++) {
    fell(s, x + a, y + b);
    fell(s, x + b, y + a);
  }
  // Scouts have seen the pen: it shows on the map from the start.
  for (let dy = -8; dy <= 8; dy++) for (let dx = -8; dx <= 8; dx++) {
    if (!inBounds(map, x + dx, y + dy) || Math.hypot(dx, dy) > 8) continue;
    const i = idx(map, x + dx, y + dy);
    s.fog[P][i] = Math.max(s.fog[P][i], 1);
  }
}

// --- Building blocks ---------------------------------------------------------

export type Force = Array<[EntityKind, number]>;
/** A goal check, with how far along it is ("3 of 5") when that can be counted. */
export interface Check {
  (s: GameState, m: MissionState): number | undefined;
  count?: (s: GameState, m: MissionState) => [number, number];
}
export const counted = (count: (s: GameState, m: MissionState) => [number, number]): Check =>
  Object.assign((s: GameState, m: MissionState) => { const [have, need] = count(s, m); return have >= need ? GOAL.done : undefined; }, { count });

/** Own this many finished buildings, or trained units, of a kind. */
export const have = (kind: EntityKind, need: number): Check => counted((s) => [built(s, P, kind).length, need]);
/** Have this much in store. */
export const store = (res: 'wood' | 'food' | 'gold' | 'stone', need: number): Check => counted((s) => [Math.floor(s.players[P].resources[res]), need]);
/** Muster this many soldiers. */
export const soldiers = (need: number): Check => counted((s) => [armyOf(s, P).length, need]);
/** Destroy a script group, whole or this many of it. */
export const razed = (group: string, need?: number): Check => counted((s, m) => {
  const all = m.groups[group]?.length ?? 0;
  return [all - aliveIn(s, m.groups[group]).length, all ? Math.min(need ?? all, all) : 1];
});
/** Beat this many assaults (see `assaults`). */
export const broken = (need: number): Check => counted((_s, m) => [m.vars.broke ?? 0, need]);
/** Bring this many of a group within r tiles of the spot `key`. */
export const brought = (group: string, key: string, need: number, r = 6): Check => counted((s, m) => [near(s, aliveIn(s, m.groups[group]), m.vars[`${key}x`], m.vars[`${key}y`], r), need]);
/** Fail once fewer than this many of a group are left. */
export const atLeast = (group: string, need: number) => (s: GameState, m: MissionState) => (m.groups[group]?.length && aliveIn(s, m.groups[group]).length < need ? GOAL.failed : undefined);
/** Take the site `key`: its buildings are down, soldiers stand on it and no enemy does. */
export const taken = (key: string, r = 8) => (s: GameState, m: MissionState) => {
  if (m.vars[`${key}x`] === undefined || aliveIn(s, m.groups[key]).length) return undefined;
  const { [`${key}x`]: x, [`${key}y`]: y } = m.vars;
  return near(s, armyOf(s, P), x, y, r) > 0 && near(s, armyOf(s, E), x, y, r) === 0 ? GOAL.done : undefined;
};
/** Free the captives in the pen (`stockade`): its guards are beaten and a soldier stands by it. */
export const freed = (guards: string, r = 5) => (s: GameState, m: MissionState) =>
  m.vars.penX !== undefined && aliveIn(s, m.groups[guards]).length === 0 && near(s, armyOf(s, P), m.vars.penX, m.vars.penY, r) > 0 ? GOAL.done : undefined;

/** Remember a spot as `<key>x`, `<key>y`. */
export function mark(m: MissionState, key: string, at: Point): void {
  m.vars[`${key}x`] = at.x;
  m.vars[`${key}y`] = at.y;
}
/** Remember a spot where a tower fits, near a point the story asks one for. */
export function towerSpot(s: GameState, m: MissionState, key: string, near: Point): void {
  const p = findSpot(s, 'tower', near.x, near.y, 0, 20);
  const half = KINDS.tower.size / 2;
  mark(m, key, p ? { x: p[0] + half, y: p[1] + half } : near);
}
export const at = (m: MissionState, key: string): Point => ({ x: m.vars[`${key}x`], y: m.vars[`${key}y`] });

/** The nearest spot to this one that the player can walk to from home. */
export function openAt(s: GameState, p: Point): Point {
  const lab = regionLabels(s, P);
  const h = home(s, P);
  const [from] = nearestFreeTiles(s.map, h.x, h.y, 1, (x, y) => lab[idx(s.map, x, y)] >= 0, 14);
  if (!from) return p;
  const land = lab[idx(s.map, from[0], from[1])];
  const [t] = nearestFreeTiles(s.map, p.x, p.y, 1, (x, y) => lab[idx(s.map, x, y)] === land, 40);
  return t ? { x: t[0] + 0.5, y: t[1] + 0.5 } : p;
}

/** An enemy post: its buildings are the group `key`, its garrison `<key>G`, its place `<key>x/y`. */
export function site(s: GameState, m: MissionState, key: string, where: Point, kinds: EntityKind[], guards: Force = [], maxR = 14): void {
  where = openAt(s, where);
  const ids = kinds.map((k) => place(s, k, E, where.x, where.y, 1, maxR)).filter((id): id is EntityId => id !== null);
  m.groups[key] = ids;
  const c = ids.length ? centre(s, ids[0]) : where;
  mark(m, key, c);
  if (guards.length) m.groups[`${key}G`] = squad(s, E, c.x, c.y, guards.map(([k, c]) => [k, n(m, c)]));
}

/** A captives' pen with its guards (`guards`) and a tower that comes down when they are freed. One to a chapter. */
export function captives(s: GameState, m: MissionState, where: Point, guards: Force, tower = false): void {
  where = openAt(s, where);
  const [t] = nearestFreeTiles(s.map, where.x, where.y, 1, passableFn(s), 16);
  const [x, y] = t ?? [Math.floor(where.x), Math.floor(where.y)];
  m.vars.stockX = x + 0.5;
  m.vars.stockY = y + 0.5;
  if (tower) place(s, 'tower', E, x, y, 2, 6);
  m.groups.guards = squad(s, E, x, y, guards.map(([k, c]) => [k, n(m, c)]));
  stockade(s, m);
}

/** The captives walk out, and the tower that watched them falls. */
export function letGo(s: GameState, m: MissionState, kinds: Force): void {
  m.groups.freed = squad(s, P, m.vars.penX, m.vars.penY, kinds);
  for (const id of own(s, E, 'tower')) if (Math.hypot(centre(s, id).x - m.vars.penX, centre(s, id).y - m.vars.penY) < 9) kill(s, id);
}
export const penMark = (m: MissionState, goal: string, name: string): StoryPlace[] => (m.vars.penX === undefined ? [] : spot(m, goal, name, m.vars.penX, m.vars.penY, 5, { pen: true }));

/** Give a side its town: era, stores, buildings round the capital and people beside it. */
export function town(s: GameState, m: MissionState, p: number, o: { era: number; res?: [number, number, number, number]; build?: EntityKind[]; workers?: number; army?: Force }): Point {
  setEra(s, p, o.era);
  const h = home(s, p);
  if (o.res) s.players[p].resources = { wood: o.res[0], food: o.res[1], gold: o.res[2], stone: o.res[3] };
  if (o.workers) squad(s, p, h.x + 3, h.y + 3, [['worker', o.workers]]);
  for (const k of o.build ?? []) place(s, k, p, h.x, h.y, 3, 14);
  const side = p === P ? 6 : -5;
  if (o.army) squad(s, p, h.x + side, h.y + side, p === P ? o.army : o.army.map(([k, c]) => [k, n(m, c)]));
  return h;
}

/** Friends arrive beside the player's home (or somewhere else). */
export function joins(s: GameState, kinds: Force, where: Point = home(s, P)): EntityId[] {
  return squad(s, P, where.x - 4, where.y - 4, kinds);
}

/** Enemies change sides where they stand. */
export function defect(s: GameState, ids: EntityId[] | undefined): EntityId[] {
  return aliveIn(s, ids).filter((id) => !isBuilding(s, id)).map((id) => {
    const { x, y } = s.c.position[id];
    const kind = s.c.kind[id];
    removeEntity(s, id);
    return spawn(s, kind, P, x, y);
  });
}

/**
 * Assaults on the player, one after another: the next one sets out only when the
 * last is broken, so whoever defends well is never hurried. `wave` counts those sent
 * and `broke` those beaten; the group `wave` is the one on its way. Call it every
 * second while the assaults last.
 */
export function assaults(s: GameState, m: MissionState, o: { total: number; force: (w: number) => Force; to: (w: number) => Point; from?: Point; pause?: number; sent?: (w: number) => void; beaten?: (w: number) => void }): void {
  const v = m.vars;
  v.wave ??= 0;
  v.broke ??= 0;
  v.nextWave ??= s.tick + 20 * 20;
  if (v.wave > v.broke) {
    const left = aliveIn(s, m.groups.wave);
    if (left.length <= Math.floor((m.groups.wave?.length ?? 0) * 0.15)) {
      v.broke = v.wave;
      v.nextWave = s.tick + (o.pause ?? 45) * 20;
      o.beaten?.(v.broke);
    } else if (s.tick >= (v.urge ?? 0)) {
      // Nobody may sit an assault out: whoever has stopped is sent on, so there is always somebody to beat.
      v.urge = s.tick + 25 * 20;
      attackMove(s, E, left.filter((id) => !s.c.mover[id] && !s.c.combat[id]?.target), o.to(v.wave));
    }
  } else if (v.wave < o.total && s.tick >= v.nextWave) {
    v.wave++;
    m.groups.wave = column(s, o.force(v.wave).map(([k, c]) => [k, n(m, c)]), o.to(v.wave), COLUMN, o.from);
    v.urge = s.tick + 60 * 20;
    o.sent?.(v.wave);
  }
}
/** Where the last few of an assault are, so nobody has to hunt for them. */
export function strays(s: GameState, m: MissionState, goal: string): StoryPlace[] {
  const left = aliveIn(s, m.groups.wave);
  if (!left.length || left.length > 3 || (m.vars.wave ?? 0) <= (m.vars.broke ?? 0)) return [];
  const c = centre(s, left[0]);
  return spot(m, goal, 'Last of the assault', c.x, c.y, 3);
}

/** Put the chapter's choice (ChapterDef.choice) before the player. */
export function ask(m: MissionState): void {
  m.vars.asked = 1;
}
/** What the player chose: 0 not yet, 1 the first option, 2 the second. */
export const pick = (m: MissionState): number => m.vars.pick ?? 0;
/** What was chosen in an earlier chapter, if it was played. */
export const was = (m: MissionState, chapter: string): number => m.vars[`was:${chapter}`] ?? 0;
/** Close the goals of the road not taken. */
export function skip(m: MissionState, ...ids: string[]): void {
  for (const id of ids) if (m.goals[id] !== GOAL.done) m.goals[id] = GOAL.void;
}

/** The grey tent of the Counting House somewhere off the road, with this chapter's leaf of the Ledger in it (goal `leaf`). */
export function greyTent(s: GameState, m: MissionState, where: Point, guards: Force): void {
  site(s, m, 'leaf', where, ['house'], guards, 16);
}
export const leafMark = (s: GameState, m: MissionState, name = 'Grey Tent'): StoryPlace[] => targets(s, m, 'leaf', name, m.groups.leaf);
/** Finding the leaf: a purse of gold, and a line from whoever reads it. */
export function leafFound(s: GameState, m: MissionState, who: keyof typeof SPEAKERS, text: string): void {
  once(s, m, 'leafFound', isDone(m, 'leaf'), () => {
    s.players[P].resources.gold += 150;
    line(s, who, text);
  });
}
/** Add to the player's stores. */
export function gain(s: GameState, r: Partial<Record<'wood' | 'food' | 'gold' | 'stone', number>>): void {
  for (const [k, v] of Object.entries(r)) s.players[P].resources[k as 'wood'] += v;
}
/** Lines spoken on the way in: at two seconds, and after. */
export function opening(s: GameState, m: MissionState, lines: Array<[number, keyof typeof SPEAKERS, string]>): void {
  lines.forEach(([t, who, text], i) => once(s, m, `open${i}`, secs(s) >= t, () => line(s, who, text)));
}
