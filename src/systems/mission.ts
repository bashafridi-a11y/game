import { CHAPTERS, SPEAKERS, chapterById, CAMPAIGN } from '../entities/campaign';
import { TOWER_KINDS } from '../entities/defences';
import { DEFAULT_DIFFICULTY, DIFFICULTIES } from '../entities/difficulty';
import { factionOf } from '../entities/factions';
import { STORY_TILES } from '../entities/maptypes';
import { KINDS, type EntityKind } from '../entities/types';
import { findPath, nearestFreeTiles } from '../engine/pathfinding';
import { createGame, removeEntity, revealAll, sayAs, spawn, type EntityId, type GameState, type MissionState, type StoryPlace } from '../engine/state';
import { maxHpFor, renewTowers } from '../engine/stats';
import { findSpot } from './ai';
import { applyCommand } from './commands';
import { kill } from './combat';
import { available } from './unlocks';
import { passableFn } from './movement';
import { canPlace, longerRoad, nearestResource, regionLabels } from '../engine/world';
import { ResourceKind, Terrain, idx, inBounds } from '../engine/map';

/**
 * Story missions. `startMission` builds a chapter's opening position; then
 * `missionSystem` runs its script once a second: it checks goals, fires
 * scripted events (dialogue, raids, reinforcements) and decides victory or
 * defeat. All progress lives in `GameState.mission`, so a mission saves and
 * loads like any game. The story text is in `entities/campaign.ts`.
 */

export const GOAL = { hidden: 0, open: 1, done: 2, failed: 3 } as const;

/** The human player in story missions, and the opponent. */
const P = 0;
const E = 1;
const MIN = 20 * 60;
/** Tiles from the market at Saltmouth within which a salt cart has arrived. */
const ARRIVE = 6;
/** Tiles from the stockade within which its captives are freed. */
const RESCUE = 5;
/** Tiles from a relay station within which Dara has reached it. */
const RELAY = 5;

interface Script {
  /** Build the opening position (runs once, after createGame). */
  setup(s: GameState, m: MissionState): void;
  /** Goal checks, run while a goal is open: return GOAL.done or GOAL.failed to settle it. */
  checks: Record<string, (s: GameState, m: MissionState) => number | undefined>;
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

const isBuilding = (s: GameState, id: EntityId) => KINDS[s.c.kind[id]].isBuilding;
function own(s: GameState, p: number, kind?: EntityKind): EntityId[] {
  return s.entities.filter((id) => s.c.owner[id] === p && (!kind || s.c.kind[id] === kind));
}
function built(s: GameState, p: number, kind: EntityKind): EntityId[] {
  return own(s, p, kind).filter((id) => s.c.construction[id] === undefined);
}
/** Fighting units (not workers or buildings). */
export function armyOf(s: GameState, p: number): EntityId[] {
  return own(s, p).filter((id) => !isBuilding(s, id) && !s.c.worker[id] && s.c.combat[id] && s.c.kind[id] !== 'healer');
}
function standing(s: GameState, p: number): EntityId[] {
  return own(s, p).filter((id) => isBuilding(s, id) && !KINDS[s.c.kind[id]].fortification);
}
const aliveIn = (s: GameState, ids: EntityId[] | undefined) => (ids ?? []).filter((id) => s.c.kind[id] !== undefined);
const level = (m: MissionState) => m.vars.level ?? DEFAULT_DIFFICULTY;
/** Enemy force multiplier by difficulty. */
const scale = (m: MissionState) => [0.7, 1, 1.35, 1.6][level(m)] ?? 1;
const n = (m: MissionState, base: number) => Math.max(1, Math.round(base * scale(m)));

function centre(s: GameState, id: EntityId): { x: number; y: number } {
  const p = s.c.position[id];
  const size = KINDS[s.c.kind[id]].size;
  return isBuilding(s, id) ? { x: p.x + size / 2, y: p.y + size / 2 } : { x: p.x, y: p.y };
}

function home(s: GameState, p: number): { x: number; y: number } {
  const cap = own(s, p, 'capital')[0] ?? standing(s, p)[0] ?? own(s, p)[0];
  return cap !== undefined ? centre(s, cap) : { x: s.map.width / 2, y: s.map.height / 2 };
}

/** Spawn a squad on free ground near a point. */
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

function squad(s: GameState, owner: number, x: number, y: number, kinds: Array<[EntityKind, number]>): EntityId[] {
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
function place(s: GameState, kind: EntityKind, owner: number, x: number, y: number, minR = 2, maxR = 12): EntityId | null {
  const spot = findSpot(s, kind, x, y, minR, maxR);
  return spot ? spawn(s, kind, owner, spot[0], spot[1]) : null;
}

function attackMove(s: GameState, owner: number, ids: EntityId[], to: { x: number; y: number }): void {
  if (ids.length) applyCommand(s, { type: 'attackMove', player: owner, ids, x: to.x, y: to.y });
}

function line(s: GameState, who: keyof typeof SPEAKERS, text: string): void {
  const sp = SPEAKERS[who];
  sayAs(s, sp.name, sp.color, text);
}

/** Put a player in an era. */
function setEra(s: GameState, p: number, era: number): void {
  const pl = s.players[p];
  pl.era = era;
  renewTowers(s, p);
  for (const id of own(s, p)) s.c.health[id] = maxHpFor(s, id);
}

/** Run `run` once, the first time `when` holds. */
function once(s: GameState, m: MissionState, id: string, when: boolean, run: () => void): void {
  if (m.fired[id] !== undefined || !when) return;
  m.fired[id] = s.tick;
  run();
}

function reveal(m: MissionState, ...ids: string[]): void {
  for (const id of ids) if (m.goals[id] === GOAL.hidden) m.goals[id] = GOAL.open;
}

const isDone = (m: MissionState, id: string) => m.goals[id] === GOAL.done;
const secs = (s: GameState) => s.tick / 20;
/** Ticks until a countdown goal's deadline (the UI reads `timer:<goal>`). */
export function timeLeft(s: GameState, goal: string): number | null {
  const d = s.mission?.vars[`timer:${goal}`];
  return d === undefined ? null : Math.max(0, d - s.tick);
}

/** Take the opponent's default start (capital and workers) off the map. */
function clearStart(s: GameState, p: number): { x: number; y: number } {
  const at = home(s, p);
  for (const id of own(s, p)) removeEntity(s, id);
  return at;
}

/** Add houses round the capital until there is room for everyone plus a few more. */
function housing(s: GameState, p: number, spare = 6): void {
  const h = home(s, p);
  for (let i = 0; i < 12; i++) {
    const pop = own(s, p).reduce((a, id) => a + KINDS[s.c.kind[id]].pop, 0);
    const cap = own(s, p).reduce((a, id) => a + KINDS[s.c.kind[id]].popCap, 0);
    if (cap >= pop + spare || place(s, 'house', p, h.x, h.y, 3, 14) === null) return;
  }
}

/** Sides that open with a barracks also get the stables and siege workshop of their era. */
function armsYards(s: GameState, p: number): void {
  if (!own(s, p, 'barracks').length) return;
  const h = home(s, p);
  for (const k of ['stable', 'workshop'] as EntityKind[])
    if (available(s, p, k) && !own(s, p, k).length) place(s, k, p, h.x, h.y, 3, 14);
}

const hearth = (s: GameState) => (own(s, P, 'capital').length === 0 ? GOAL.failed : undefined);
const allDead = (group: string) => (s: GameState, m: MissionState) => (m.groups[group]?.length && aliveIn(s, m.groups[group]).length === 0 ? GOAL.done : undefined);

type Point = { x: number; y: number };

/** The walk from a to b, tile by tile (a straight line if there is none). Story sites lie along it, however far it winds round hills and lakes. */
function roadTo(s: GameState, a: Point, b: Point): Point[] {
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
function along(road: Point[], t: number, side = 0): Point {
  const last = road.length - 1;
  const i = Math.max(0, Math.min(last, Math.round(last * t)));
  // Which way the road runs here, taken over a stretch of it so that one bend does not decide.
  const a = road[Math.max(0, i - 12)];
  const b = road[Math.min(last, i + 12)];
  const len = Math.hypot(b.x - a.x, b.y - a.y) || 1;
  return { x: road[i].x - ((b.y - a.y) / len) * side, y: road[i].y + ((b.x - a.x) / len) * side };
}

/** The share t of a road, but no further out than on a road of 170 tiles: what the player has to look after stays within reach of home. */
const closeBy = (road: Point[], t: number) => t * Math.min(1, 170 / road.length);

/** How far out (tiles of road) a column sent against the player is first seen: some two minutes' march. */
const COLUMN = 190;
/** Extra ticks such a column marches compared with the smallest map. */
const columnRoad = (s: GameState) => Math.min(longerRoad(s), 100 * 20);

/** Open ground `far` tiles down the road from `to` toward `from`, or further back if the player's people are about. */
function muster(s: GameState, from: Point, to: Point, far = COLUMN): Point {
  const road = roadTo(s, to, from);
  const mine = own(s, P).map((id) => centre(s, id));
  for (let i = far; i < road.length; i += 10) if (!mine.some((c) => Math.hypot(c.x - road[i].x, c.y - road[i].y) < 16)) return road[i];
  return from;
}

/** Send a new enemy column against a place. It has been marching a while already: on a great map it joins the road part-way. */
function column(s: GameState, kinds: Array<[EntityKind, number]>, to: Point, far = COLUMN, from: Point = home(s, E)): EntityId[] {
  const at = muster(s, from, to, far);
  const ids = squad(s, E, at === from ? at.x - 5 : at.x, at === from ? at.y - 5 : at.y, kinds);
  attackMove(s, E, ids, to);
  return ids;
}

/** Raise a line of wall square across a road at t, between two sideways offsets; skips tiles that can't take it. */
function wallAcross(s: GameState, owner: number, road: Point[], t: number, from: number, to: number): EntityId[] {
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
function near(s: GameState, ids: EntityId[], x: number, y: number, r: number): number {
  return ids.filter((id) => !isBuilding(s, id) && Math.hypot(s.c.position[id].x - x, s.c.position[id].y - y) < r).length;
}

/** Locks and wells: the turret is down, then soldiers hold the ground with no enemy near for `need` seconds. */
const lockCheck = (i: number, need = 30) => (s: GameState, m: MissionState) => {
  if (aliveIn(s, m.groups[`lock${i}`]).length) return undefined;
  const x = m.vars[`lock${i}x`];
  const y = m.vars[`lock${i}y`];
  if (near(s, armyOf(s, P), x, y, 7) > 0 && near(s, armyOf(s, E), x, y, 8) === 0) m.vars[`hold${i}`] += 1;
  return m.vars[`hold${i}`] >= need ? GOAL.done : undefined;
};

/** The Romans finish their next road fort: a tower and its guards, nearer the village each time. */
function roadFort(s: GameState, m: MissionState): EntityId | null {
  const steps = [0.54, 0.45, 0.37, 0.3, 0.22];
  const i = m.vars.fort;
  if (i >= steps.length) {
    // Out of road: rebuild on the old sites, further from the village.
    m.vars.fort = 0;
    return roadFort(s, m);
  }
  m.vars.fort = i + 1;
  m.vars.nextFort = s.tick + ([4.5, 3.5, 3, 2.5][level(m)] ?? 3.5) * MIN + Math.round(longerRoad(s) * 0.4);
  const at = along(roadTo(s, home(s, P), home(s, E)), steps[i], i % 2 ? -3 : 3);
  const id = place(s, 'tower', E, at.x, at.y, 1, 8);
  if (id === null) return null;
  m.groups.forts.push(id);
  const c = centre(s, id);
  squad(s, E, c.x, c.y, [['melee', n(m, 2)], ['ranged', n(m, 1)]]);
  return id;
}

/** The finished tower guarding ruined stretch `i` of the Beacon Wall, if there is one. */
function beaconAt(s: GameState, m: MissionState, i: number): EntityId | undefined {
  return TOWER_KINDS.flatMap((k) => built(s, P, k)).find((id) => Math.hypot(centre(s, id).x - m.vars[`b${i}x`], centre(s, id).y - m.vars[`b${i}y`]) < 7);
}

/** A named spot for goal `goal`, there while the goal is open. */
function spot(m: MissionState, goal: string, name: string, x: number, y: number, r: number, more: Partial<StoryPlace> = {}): StoryPlace[] {
  return m.goals[goal] === GOAL.open ? [{ name, x, y, r, goal, plain: true, ...more }] : [];
}

/** Every standing building of a script group, named while its goal is open, and numbered when the group has several. */
function targets(s: GameState, m: MissionState, goal: string, name: string, ids: EntityId[] | undefined, more: Partial<StoryPlace> = {}): StoryPlace[] {
  const all = ids ?? [];
  return all.flatMap((id, i) => {
    if (s.c.kind[id] === undefined) return [];
    const c = centre(s, id);
    const label = all.length > 1 ? `${name} ${i + 1}` : name;
    return spot(m, goal, label, c.x, c.y, 3, { building: id, title: label, ...(all.length > 1 ? { short: `${i + 1}` } : {}), ...more });
  });
}

/** One name for each cluster of buildings: a camp is marked once, on whichever part of it still stands. */
function camps(s: GameState, m: MissionState, goal: string, name: string, ids: EntityId[] | undefined): StoryPlace[] {
  const heads: EntityId[] = [];
  for (const id of aliveIn(s, ids)) {
    const c = centre(s, id);
    if (heads.every((h) => Math.hypot(centre(s, h).x - c.x, centre(s, h).y - c.y) > 14)) heads.push(id);
  }
  return heads.flatMap((id) => targets(s, m, goal, name, [id]));
}

/** Open ground once any trees on it are felled. */
function fellable(s: GameState, x: number, y: number): boolean {
  if (!inBounds(s.map, x, y)) return false;
  const i = idx(s.map, x, y);
  return s.map.resource[i] === ResourceKind.Tree && s.map.occupant[i] === 0 && (s.map.terrain[i] === Terrain.Grass || s.map.terrain[i] === Terrain.Shore);
}

function fell(s: GameState, x: number, y: number): void {
  if (!fellable(s, x, y)) return;
  s.map.resource[idx(s.map, x, y)] = ResourceKind.None;
  s.map.amount[idx(s.map, x, y)] = 0;
}

/**
 * Walk outward from the player's seat. `seen(x, y)` tells whether soldiers can get to a tile;
 * with `throughWoods` trees count as passable but dear, and `back` leads home the way that fells fewest.
 */
function walkFrom(s: GameState, throughWoods = false): { seen: (x: number, y: number) => boolean; back: (x: number, y: number) => Array<[number, number]> } {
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
 * The pen that holds the captives of The Cinder Crown: a clearing near the stockade's tower that
 * the camera can see into, and a road through the wood to it. Also run on games saved before the
 * pen existed, where the stockade was shut in by forest.
 */
function stockade(s: GameState, m: MissionState): void {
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
  // The Admiral's scouts have seen the pen: it shows on the map from the start.
  for (let dy = -8; dy <= 8; dy++) for (let dx = -8; dx <= 8; dx++) {
    if (!inBounds(map, x + dx, y + dy) || Math.hypot(dx, dy) > 8) continue;
    const i = idx(map, x + dx, y + dy);
    s.fog[P][i] = Math.max(s.fog[P][i], 1);
  }
}

// --- Chapter scripts --------------------------------------------------------------

const SCRIPTS: Record<string, Script> = {
  flood: {
    setup(s, m) {
      s.players[P].resources = { wood: 200, food: 150, gold: 50, stone: 100 };
      const at = clearStart(s, E);
      // The raiders' camp: two huts and a war camp, with a few guards.
      for (const k of ['barracks', 'house', 'house'] as EntityKind[]) place(s, k, E, at.x, at.y, 1, 8);
      m.groups.guards = squad(s, E, at.x - 3, at.y - 3, [['melee', n(m, 2)], ['ranged', 1]]);
      m.vars.campX = at.x;
      m.vars.campY = at.y;
    },
    marks: (s, m) => camps(s, m, 'camp', 'Raiders’ Camp', standing(s, E)),
    checks: {
      huts: (s) => (built(s, P, 'house').length >= 2 ? GOAL.done : undefined),
      people: (s) => (own(s, P, 'worker').length >= 7 ? GOAL.done : undefined),
      food: (s) => (s.players[P].resources.food >= 250 ? GOAL.done : undefined),
      raid: allDead('raiders'),
      camp: (s) => (standing(s, E).length === 0 ? GOAL.done : undefined),
      hearth,
    },
    events(s, m) {
      once(s, m, 'intro', secs(s) >= 2, () => line(s, 'ama', 'Here. We build here. Huts first, then food. Winter does not wait for anybody.'));
      once(s, m, 'hint', secs(s) >= 25, () => line(s, 'maro', 'Select your gatherers and right-click trees and berry bushes. Your Hearth Camp trains more hands.'));
      once(s, m, 'camp', isDone(m, 'food') || secs(s) >= 4 * 60, () => line(s, 'ama', 'I keep seeing smoke to the east. Build a War Camp and train a few Clubmen. Just in case.'));
      const ready = isDone(m, 'huts') && isDone(m, 'people') && isDone(m, 'food');
      once(s, m, 'warn', ready || secs(s) >= 9 * 60, () => {
        line(s, 'scout', 'Raiders! Coming over the eastern ridge, and they are not here to trade!');
        m.vars.raidAt = s.tick + 20 * 25;
      });
      once(s, m, 'raid', m.vars.raidAt !== undefined && s.tick >= m.vars.raidAt, () => {
        m.groups.raiders = column(s, [['melee', n(m, 4)], ['ranged', n(m, 1)]], home(s, P), 80, { x: m.vars.campX, y: m.vars.campY });
        line(s, 'raider', 'Warm fire! Full baskets! Thank you for gathering it all for us!');
        line(s, 'ama', 'Everyone to the hearth! Clubs, slings, cooking pots, whatever you have!');
        reveal(m, 'raid');
      });
      once(s, m, 'counter', isDone(m, 'raid'), () => {
        line(s, 'ama', 'They will be back unless we go to them. Their camp is to the east. Burn it, and this valley is ours.');
        reveal(m, 'camp');
      });
    },
  },

  salt: {
    ai: true,
    aiOffset: -1,
    setup(s, m) {
      setEra(s, P, 1);
      setEra(s, E, 1);
      s.players[P].resources = { wood: 400, food: 400, gold: 200, stone: 300 };
      const h = home(s, P);
      squad(s, P, h.x + 3, h.y + 3, [['worker', 4]]);
      for (const k of ['barracks', 'house', 'house'] as EntityKind[]) place(s, k, P, h.x, h.y, 3, 9);
      const store = place(s, 'storehouse', P, h.x + 5, h.y + 5, 2, 9);
      m.groups.store = store !== null ? [store] : [];
      const e = home(s, E);
      for (const k of ['barracks', 'house', 'house'] as EntityKind[]) place(s, k, E, e.x, e.y, 3, 9);
      squad(s, E, e.x - 4, e.y - 4, [['melee', n(m, 3)], ['ranged', n(m, 2)]]);
      m.groups.longhouse = own(s, E, 'capital');
    },
    marks: (s, m) => [...targets(s, m, 'longhouse', 'Brannagh’s Longhouse', m.groups.longhouse), ...targets(s, m, 'store', 'Salt Store', m.groups.store, { wait: true })],
    checks: {
      towers: (s) => (TOWER_KINDS.flatMap((k) => built(s, P, k)).length >= 2 ? GOAL.done : undefined),
      army: (s) => (armyOf(s, P).length >= 10 ? GOAL.done : undefined),
      longhouse: allDead('longhouse'),
      store: (s, m) => (m.groups.store?.length && aliveIn(s, m.groups.store).length === 0 ? GOAL.failed : undefined),
      hearth,
    },
    events(s, m) {
      once(s, m, 'intro', secs(s) >= 2, () => line(s, 'tamsin', 'Brannagh wants half our salt and a statue. He got the statue. Now let’s guard the road before he comes for the salt.'));
      once(s, m, 'hint', secs(s) >= 20, () => line(s, 'maro', 'Watchtowers shoot anything that comes near. A worker can raise one from the build menu.'));
      once(s, m, 'march', isDone(m, 'army'), () => {
        line(s, 'tamsin', 'Ten spears and a lot of opinions. That will do. Brannagh’s Longhouse is across the river. Go and return his insult.');
        reveal(m, 'longhouse');
      });
      once(s, m, 'storeLost', m.goals.store === GOAL.failed, () => line(s, 'tamsin', 'The salt store! Do you know how long it takes to boil that much marsh?'));
    },
  },

  ford: {
    setup(s, m) {
      setEra(s, P, 2);
      setEra(s, E, 2);
      s.players[P].resources = { wood: 500, food: 600, gold: 300, stone: 600 };
      const h = home(s, P);
      const e = home(s, E);
      squad(s, P, h.x + 3, h.y + 3, [['worker', 5]]);
      for (const k of ['barracks', 'house', 'house'] as EntityKind[]) place(s, k, P, h.x, h.y, 3, 9);
      const road = roadTo(s, h, e);
      const watch = along(road, closeBy(road, 0.25));
      place(s, 'tower', P, watch.x, watch.y, 0, 8);
      squad(s, P, h.x + 6, h.y + 6, [['melee', 5], ['ranged', 4]]);
      for (const k of ['barracks', 'tower', 'tower', 'house'] as EntityKind[]) place(s, k, E, e.x, e.y, 3, 10);
      m.vars['timer:hold'] = 11 * MIN + columnRoad(s);
      m.vars.nextWave = 2 * MIN;
      m.vars.wave = 0;
    },
    checks: {
      wall: (s) => (built(s, P, 'wall').length + built(s, P, 'gate').length >= 8 ? GOAL.done : undefined),
      hold: (s, m) => (s.tick >= m.vars['timer:hold'] ? GOAL.done : undefined),
      hearth,
    },
    events(s, m) {
      once(s, m, 'intro', secs(s) >= 2, () => line(s, 'oren', 'Relief column’s coming "soon". Until then, Greyford is us. Get stone on that crossing, lads.'));
      once(s, m, 'hint', secs(s) >= 20, () => line(s, 'maro', 'Pick a worker, choose Wall, then click two points to lay a line. A gate lets your own people through.'));
      once(s, m, 'saffira', secs(s) >= 50, () => line(s, 'saffira', 'Little river fort, I have a dozen legions and a very tight schedule. Kindly fall over.'));
      if (s.tick >= m.vars.nextWave && s.tick < m.vars['timer:hold'] - 30 * 20 - columnRoad(s)) {
        const w = ++m.vars.wave;
        m.vars.nextWave = s.tick + 80 * 20;
        const kinds: Array<[EntityKind, number]> = [['melee', n(m, 2 + w)], ['ranged', n(m, 1 + w / 2)]];
        if (w >= 3) kinds.push(['cavalry', n(m, w / 2)]);
        if (w >= 5) kinds.push(['siege', w >= 8 ? 2 : 1]);
        column(s, kinds, home(s, P));
        if (w === 1) line(s, 'scout', 'Dominion banners on the far bank! First wave crossing!');
        if (w === 4) line(s, 'saffira', 'Wave four. I do hope you are enjoying the parade.');
        if (w === 7) line(s, 'saffira', 'Why is that fort still there? Somebody explain the fort to me.');
      }
      once(s, m, 'riders', s.tick >= 6 * MIN, () => {
        const h = home(s, P);
        squad(s, P, h.x - 4, h.y - 4, [['cavalry', 4], ['ranged', 2]]);
        line(s, 'oren', 'Riders from Hollowmere! Not the column, but I’ll take them. Halfway there, lads!');
      });
      once(s, m, 'relief', isDone(m, 'hold'), () => line(s, 'oren', 'There! The coast road, banners! Told you. Soon.'));
    },
  },

  crown: {
    ai: true,
    setup(s, m) {
      setEra(s, P, 3);
      setEra(s, E, 3);
      s.players[P].resources = { wood: 600, food: 600, gold: 400, stone: 300 };
      const h = home(s, P);
      const e = home(s, E);
      squad(s, P, h.x + 3, h.y + 3, [['worker', 1]]);
      place(s, 'house', P, h.x, h.y, 3, 8);
      m.groups.admiral = squad(s, P, h.x + 5, h.y + 5, [['hero', 1]]);
      squad(s, P, h.x + 6, h.y + 6, [['cavalry', 5], ['melee', 6], ['ranged', 4]]);
      // The stockade: off to one side of the road between the camps.
      const { x: sx, y: sy } = along(roadTo(s, h, e), 0.5, -13);
      const at = nearestFreeTiles(s.map, sx, sy, 1, passableFn(s), 16)[0] ?? [Math.floor(sx), Math.floor(sy)];
      m.vars.stockX = at[0] + 0.5;
      m.vars.stockY = at[1] + 0.5;
      place(s, 'tower', E, at[0], at[1], 2, 6);
      m.groups.guards = squad(s, E, at[0], at[1], [['melee', n(m, 4)], ['ranged', n(m, 2)]]);
      for (const k of ['barracks', 'house', 'house', 'tower'] as EntityKind[]) place(s, k, E, e.x, e.y, 3, 10);
      m.groups.keep = own(s, E, 'capital');
      stockade(s, m);
    },
    marks: (s, m) => [...(m.vars.penX === undefined ? [] : spot(m, 'rescue', 'Ashen Stockade', m.vars.penX, m.vars.penY, RESCUE, { pen: true })), ...targets(s, m, 'keep', 'Ashen Keep', m.groups.keep)],
    checks: {
      rescue: (s, m) => {
        if (aliveIn(s, m.groups.guards).length) return undefined;
        const near = armyOf(s, P).some((id) => Math.hypot(s.c.position[id].x - m.vars.penX, s.c.position[id].y - m.vars.penY) < RESCUE);
        return near ? GOAL.done : undefined;
      },
      keep: allDead('keep'),
      admiral: (s, m) => (aliveIn(s, m.groups.admiral).length === 0 ? GOAL.failed : undefined),
      hearth,
    },
    events(s, m) {
      if (m.goals.rescue === GOAL.open && m.vars.penX === undefined) stockade(s, m);
      once(s, m, 'intro', secs(s) >= 2, () => line(s, 'vane', 'On land. On LAND. Very well. Knights, mount up. The stockade first; our farmers are in there.'));
      once(s, m, 'hint', secs(s) >= 20, () => line(s, 'maro', 'The stockade is the gold ring on your map, off the road between the camps. Beat its guards and ride up to the pen to let the farmers out. Keep the Admiral close to the fight: soldiers near their hero hold their nerve.'));
      once(s, m, 'freed', isDone(m, 'rescue'), () => {
        m.groups.freed = squad(s, P, m.vars.penX, m.vars.penY, [['worker', 8]]);
        // The tower that watched them comes down too, or it would shoot them on the way out.
        for (const id of own(s, E, 'tower')) if (Math.hypot(centre(s, id).x - m.vars.penX, centre(s, id).y - m.vars.penY) < 9) kill(s, id);
        line(s, 'vane', 'Out you come, all of you. Yes, pull the tower down, you have earned it. Now head home and get the forges lit. As for me: about that crown.');
        line(s, 'brannagh', 'You took my farmers! They were MY stolen farmers!');
        reveal(m, 'keep');
      });
    },
  },

  smoke: {
    ai: true,
    setup(s, m) {
      setEra(s, P, 5);
      setEra(s, E, 5);
      s.players[P].resources = { wood: 1000, food: 800, gold: 800, stone: 500 };
      const h = home(s, P);
      const e = home(s, E);
      squad(s, P, h.x + 3, h.y + 3, [['worker', 7]]);
      for (const k of ['barracks', 'house', 'house', 'house', 'storehouse'] as EntityKind[]) place(s, k, P, h.x, h.y, 3, 10);
      squad(s, P, h.x + 6, h.y + 6, [['melee', 6], ['ranged', 4], ['siege', 2]]);
      m.groups.smelters = [];
      for (let i = 0; i < 3; i++) {
        const id = place(s, 'factory', E, e.x, e.y, 4 + i * 2, 14);
        if (id !== null) m.groups.smelters.push(id);
      }
      for (const k of ['barracks', 'tower', 'tower', 'house', 'house'] as EntityKind[]) place(s, k, E, e.x, e.y, 3, 12);
      squad(s, E, e.x - 5, e.y - 5, [['melee', n(m, 4)], ['ranged', n(m, 2)]]);
    },
    marks: (s, m) => targets(s, m, 'smelters', 'Smelter', m.groups.smelters),
    checks: {
      works: (s) => (built(s, P, 'factory').length >= 1 ? GOAL.done : undefined),
      landships: (s) => (own(s, P, 'tank').length >= 4 ? GOAL.done : undefined),
      smelters: allDead('smelters'),
      hearth,
    },
    events(s, m) {
      once(s, m, 'intro', secs(s) >= 2, () => line(s, 'pell', 'Right. A Motor Works, then Landships. Big, slow, angry ones. Odo likes machines; let’s show him some.'));
      once(s, m, 'odo', secs(s) >= 40, () => line(s, 'odo', 'Progress has a price, neighbour. Luckily, you are paying it.'));
      once(s, m, 'smelters', isDone(m, 'works'), () => {
        line(s, 'pell', 'The three smelters are around Odo’s Town Hall, upriver. Knock out all three and the river runs clean.');
        reveal(m, 'smelters');
      });
      const left = aliveIn(s, m.groups.smelters).length;
      once(s, m, 'firstDown', m.groups.smelters.length > 0 && left < m.groups.smelters.length, () => line(s, 'odo', 'That smelter was ahead of schedule! Do you know what a schedule IS?'));
      once(s, m, 'lastOne', left === 1, () => line(s, 'pell', 'One left. Listen: you can hear the river again.'));
    },
  },

  hunt: {
    setup(s, m) {
      s.players[P].resources = { wood: 150, food: 150, gold: 0, stone: 0 };
      const h = home(s, P);
      const at = clearStart(s, E);
      for (const k of ['barracks', 'house', 'house'] as EntityKind[]) place(s, k, E, at.x, at.y, 1, 8);
      squad(s, E, at.x - 2, at.y - 2, [['melee', n(m, 2)], ['ranged', 1]]);
      m.vars.campX = at.x;
      m.vars.campY = at.y;
      const road = roadTo(s, h, at);
      const mid = along(road, Math.min(0.55, 170 / road.length), 6);
      const q = nearestResource(s, ResourceKind.Stone, mid.x, mid.y, 50) ?? [Math.floor(mid.x), Math.floor(mid.y)];
      m.vars.qx = q[0] + 0.5;
      m.vars.qy = q[1] + 0.5;
      m.groups.qguards = squad(s, E, m.vars.qx, m.vars.qy, [['melee', n(m, 3)], ['ranged', 1]]);
      squad(s, P, h.x + 4, h.y + 4, [['melee', 3], ['worker', 2]]);
    },
    marks: (_s, m) => spot(m, m.goals.find === GOAL.open ? 'find' : 'claim', 'Flint Quarry', m.vars.qx, m.vars.qy, 7),
    checks: {
      find: (s, m) => (aliveIn(s, m.groups.qguards).length === 0 && near(s, own(s, P), m.vars.qx, m.vars.qy, 7) > 0 ? GOAL.done : undefined),
      claim: (s, m) => ([...built(s, P, 'storehouse'), ...built(s, P, 'quarry')].some((id) => Math.hypot(centre(s, id).x - m.vars.qx, centre(s, id).y - m.vars.qy) < 10) ? GOAL.done : undefined),
      stone: (s) => (s.players[P].resources.stone >= 200 ? GOAL.done : undefined),
      band: allDead('band'),
      hearth,
    },
    events(s, m) {
      once(s, m, 'intro', secs(s) >= 2, () => line(s, 'kell', 'Flint, in the eastern hills. Grandmother said it was there. Grandmother was right about everything, so: east.'));
      once(s, m, 'hint', secs(s) >= 25, () => line(s, 'maro', 'The quarry lies out past the woods, towards the Ashen camp. Send your Clubmen first, and keep the gatherers working at home.'));
      once(s, m, 'found', isDone(m, 'find'), () => line(s, 'kell', 'There! Grey stone, sharp as a bad joke. Get a cache pit dug beside it before the hunters come back.'));
      once(s, m, 'claimed', isDone(m, 'claim'), () => {
        line(s, 'scout', 'Hunters coming out of the frost woods! A whole band of them, heading for the quarry!');
        m.vars.bandAt = s.tick + 20 * 35;
      });
      once(s, m, 'band', m.vars.bandAt !== undefined && s.tick >= m.vars.bandAt, () => {
        m.groups.band = column(s, [['melee', n(m, 4)], ['ranged', n(m, 2)]], { x: m.vars.qx, y: m.vars.qy }, 80, { x: m.vars.campX, y: m.vars.campY });
        line(s, 'raider', 'Those are OUR rocks! We found them first! Well, second!');
        reveal(m, 'band');
      });
      once(s, m, 'won', isDone(m, 'band'), () => line(s, 'kell', 'And stay out! Right. Who wants to carry rocks?'));
    },
  },

  caravan: {
    setup(s, m) {
      setEra(s, P, 1);
      setEra(s, E, 1);
      s.players[P].resources = { wood: 200, food: 200, gold: 100, stone: 100 };
      const h = home(s, P);
      const at = clearStart(s, E);
      // Saltmouth: a market, its dock on the sea and a few homes, the road side left open.
      const market = place(s, 'storehouse', P, at.x, at.y, 0, 8);
      const mc = market !== null ? centre(s, market) : at;
      m.vars.mx = mc.x;
      m.vars.my = mc.y;
      if (market !== null) m.places = [{ name: 'Saltmouth', x: mc.x, y: mc.y, r: ARRIVE, goal: 'deliver', building: market, title: 'Saltmouth Market' }];
      // Three pairs of carts on the open grass below the Longhouse, the escort ahead of them on the road.
      m.groups.carts = [];
      for (let i = 0; i < 6; i++) m.groups.carts.push(...squad(s, P, h.x + 1 + (i % 3) * 2, h.y + 7 + Math.floor(i / 3) * 2, [['saltcart', 1]]));
      squad(s, P, h.x + 8, h.y + 10, [['melee', 4], ['ranged', 2], ['cavalry', 2]]);
      // Hollowmere's own houses first, or the homes at Saltmouth would stand in for them.
      housing(s, P);
      place(s, 'dock', P, mc.x - 9, mc.y + 5, 0, 6);
      for (const [dx, dy] of [[6, -3], [6, 1], [1, 6]]) place(s, 'house', P, mc.x + dx, mc.y + dy, 0, 3);
      const road = roadTo(s, h, mc);
      const a1 = along(road, 0.5, -4);
      const a2 = along(road, 0.7, 4);
      m.vars.a1x = a1.x;
      m.vars.a1y = a1.y;
      m.vars.a2x = a2.x;
      m.vars.a2y = a2.y;
      m.groups.ambush1 = squad(s, E, a1.x, a1.y, [['melee', n(m, 3)], ['ranged', n(m, 1)]]);
      m.groups.ambush2 = squad(s, E, a2.x, a2.y, [['melee', n(m, 3)], ['cavalry', n(m, 1)]]);
      const c = along(road, 0.5, 45);
      m.vars.cx = c.x;
      m.vars.cy = c.y;
      m.groups.camp = (['barracks', 'house'] as EntityKind[]).map((k) => place(s, k, E, c.x, c.y, 1, 10)).filter((id): id is EntityId => id !== null);
      squad(s, E, c.x, c.y, [['melee', n(m, 2)]]);
    },
    marks: (s, m) => camps(s, m, 'camp', 'Clanless Camp', m.groups.camp),
    checks: {
      deliver: (s, m) => (near(s, aliveIn(s, m.groups.carts), m.vars.mx, m.vars.my, ARRIVE) >= 4 ? GOAL.done : undefined),
      carts: (s, m) => (aliveIn(s, m.groups.carts).length < 4 ? GOAL.failed : undefined),
      camp: allDead('camp'),
      hearth,
    },
    events(s, m) {
      once(s, m, 'intro', secs(s) >= 2, () => line(s, 'bryn', 'Six carts, four hats, one road. How hard can it be? Don’t answer that.'));
      once(s, m, 'hint', secs(s) >= 15, () => line(s, 'maro', 'The six salt carts stand loaded below the Longhouse. Send the escort ahead and the carts close behind it, down the road to Saltmouth: the gold mark on your minimap. It is a long road, so be ready to turn back if riders come for the carts.'));
      const carts = aliveIn(s, m.groups.carts);
      for (const k of ['1', '2']) {
        const x = m.vars[`a${k}x`];
        const y = m.vars[`a${k}y`];
        once(s, m, `ambush${k}`, near(s, own(s, P), x, y, 8) > 0, () => {
          attackMove(s, E, aliveIn(s, m.groups[`ambush${k}`]), carts.length ? centre(s, carts[0]) : { x, y });
          line(s, 'clanless', k === '1' ? 'Toll road! The toll is everything!' : 'More salt! You lot never learn!');
        });
      }
      once(s, m, 'raid', s.tick >= 4 * MIN + Math.round(longerRoad(s) / 2) && carts.length > 0, () => {
        column(s, [['melee', n(m, 3)], ['cavalry', n(m, 1)]], centre(s, carts[0]), 80, { x: m.vars.cx, y: m.vars.cy });
        line(s, 'scout', 'Riders from the Clanless camp, coming for the carts!');
      });
      once(s, m, 'camp', isDone(m, 'camp'), () => line(s, 'bryn', 'Their camp is ash. I am counting that as a discount.'));
    },
  },

  sands: {
    ai: true,
    aiOffset: -1,
    setup(s, m) {
      setEra(s, P, 2);
      setEra(s, E, 2);
      s.players[P].resources = { wood: 500, food: 500, gold: 300, stone: 300 };
      const h = home(s, P);
      const e = home(s, E);
      squad(s, P, h.x + 3, h.y + 3, [['worker', 5]]);
      for (const k of ['barracks', 'house', 'house'] as EntityKind[]) place(s, k, P, h.x, h.y, 3, 9);
      squad(s, P, h.x + 6, h.y + 6, [['melee', 6], ['ranged', 4], ['cavalry', 3], ['siege', 1]]);
      m.groups.depots = [];
      const road = roadTo(s, h, e);
      for (const [t, side] of [[0.45, 12], [0.55, -12], [0.85, 0]] as Array<[number, number]>) {
        const at = along(road, t, side);
        const id = place(s, 'storehouse', E, at.x, at.y, 0, 10);
        if (id === null) continue;
        m.groups.depots.push(id);
        place(s, 'tower', E, at.x, at.y, 2, 8);
        squad(s, E, at.x, at.y, [['melee', n(m, 2)], ['ranged', n(m, 1)]]);
      }
      for (const k of ['barracks', 'house', 'house'] as EntityKind[]) place(s, k, E, e.x, e.y, 3, 10);
    },
    marks: (s, m) => targets(s, m, 'depots', 'Supply Camp', m.groups.depots),
    checks: {
      depots: allDead('depots'),
      hearth,
    },
    events(s, m) {
      once(s, m, 'intro', secs(s) >= 2, () => line(s, 'oren', 'Three supply camps, one oasis, and a lot of sand. Water the horses and let’s go and be a nuisance.'));
      once(s, m, 'hint', secs(s) >= 20, () => line(s, 'maro', 'Two camps guard the road on either side, the third sits near the Dominion stronghold. Siege engines make short work of storehouses.'));
      once(s, m, 'saffira', secs(s) >= 60, () => line(s, 'saffira', 'Someone is touching my supply road. I can feel it. Find them, and do something dramatic.'));
      const left = aliveIn(s, m.groups.depots).length;
      once(s, m, 'first', m.groups.depots.length > 0 && left < m.groups.depots.length, () => line(s, 'oren', 'One camp burning. Smell that? That is the smell of a very cross Empress.'));
      once(s, m, 'last', left === 1, () => line(s, 'oren', 'One more and the legions eat sand for supper.'));
    },
  },

  banner: {
    setup(s, m) {
      setEra(s, P, 3);
      setEra(s, E, 3);
      s.players[P].resources = { wood: 400, food: 400, gold: 300, stone: 300 };
      const h = home(s, P);
      const e = home(s, E);
      squad(s, P, h.x + 3, h.y + 3, [['worker', 6]]);
      place(s, 'barracks', P, h.x, h.y, 3, 8);
      squad(s, P, h.x + 5, h.y + 5, [['melee', 4], ['ranged', 4], ['cavalry', 2]]);
      m.groups.farms = [];
      const road = roadTo(s, h, e);
      for (const [t, side] of [[0.12, 10], [0.12, -10], [0.25, 4], [0.22, -5], [0.3, 12]] as Array<[number, number]>) {
        const at = along(road, closeBy(road, t), side);
        const id = place(s, 'house', P, at.x, at.y, 0, 6);
        if (id !== null) m.groups.farms.push(id);
      }
      for (const k of ['barracks', 'house', 'house', 'tower'] as EntityKind[]) place(s, k, E, e.x, e.y, 3, 10);
      squad(s, E, e.x - 3, e.y - 3, [['melee', n(m, 3)], ['ranged', n(m, 2)]]);
      m.vars.nextWave = 90 * 20;
      m.vars.wave = 0;
    },
    marks: (s, m) => [...targets(s, m, 'farms', 'Farmstead', m.groups.farms, { wait: true }), ...camps(s, m, 'camp', 'Ashen War Camp', standing(s, E))],
    checks: {
      farms: (s, m) => (aliveIn(s, m.groups.farms).length < 3 ? GOAL.failed : undefined),
      warlord: allDead('warlord'),
      camp: (s) => (standing(s, E).length === 0 ? GOAL.done : undefined),
      hearth,
    },
    events(s, m) {
      once(s, m, 'intro', secs(s) >= 2, () => line(s, 'rowan', 'Five farmsteads, one castle, and a harvest I will NOT be sharing. Guard the farms, all of them.'));
      once(s, m, 'hint', secs(s) >= 20, () => line(s, 'maro', 'The farmsteads are the houses spread out towards the moor. Keep riders close to them: raiders strike fast and run.'));
      const farms = aliveIn(s, m.groups.farms);
      if (m.fired.warlord === undefined && s.tick >= m.vars.nextWave && farms.length) {
        const w = ++m.vars.wave;
        m.vars.nextWave = s.tick + 100 * 20;
        column(s, [['melee', n(m, 2 + w)], ['cavalry', n(m, 1 + w / 2)]], centre(s, farms[w % farms.length]));
        if (w === 1) line(s, 'scout', 'Riders off the moor! Black banner! They’re going for the farms!');
        if (w === 3) line(s, 'brannagh', 'Your barns are very full, little warden. I am here to help you empty them.');
      }
      once(s, m, 'warlord', m.vars.wave >= 4 || s.tick >= 8 * MIN, () => {
        m.groups.warlord = column(s, [['hero', 1], ['melee', n(m, 4)], ['cavalry', n(m, 2)]], farms.length ? centre(s, farms[0]) : home(s, P)).slice(0, 1);
        line(s, 'brannagh', 'Enough sending boys! I will carry off your harvest MYSELF!');
        line(s, 'rowan', 'There he is. Bring him down and the rest will run.');
        reveal(m, 'warlord');
      });
      once(s, m, 'broken', isDone(m, 'warlord'), () => {
        line(s, 'rowan', 'Brannagh is down! Now up to the moor, and burn that war camp before they find another one.');
        reveal(m, 'camp');
      });
    },
  },

  guns: {
    ai: true,
    setup(s, m) {
      setEra(s, P, 4);
      setEra(s, E, 4);
      s.players[P].resources = { wood: 800, food: 800, gold: 700, stone: 400 };
      const h = home(s, P);
      const e = home(s, E);
      squad(s, P, h.x + 3, h.y + 3, [['worker', 6]]);
      for (const k of ['barracks', 'house', 'house', 'storehouse'] as EntityKind[]) place(s, k, P, h.x, h.y, 3, 10);
      squad(s, P, h.x + 6, h.y + 6, [['melee', 6], ['ranged', 6], ['cavalry', 3]]);
      m.groups.bastions = [];
      const road = roadTo(s, h, e);
      for (const [t, side] of [[0.62, 7], [0.62, -7], [0.85, 9], [0.85, -9]] as Array<[number, number]>) {
        const at = along(road, t, side);
        const id = place(s, 'tower', E, at.x, at.y, 0, 8);
        if (id !== null) m.groups.bastions.push(id);
      }
      for (const k of ['barracks', 'house', 'house'] as EntityKind[]) place(s, k, E, e.x, e.y, 3, 10);
      squad(s, E, e.x - 5, e.y - 5, [['melee', n(m, 5)], ['ranged', n(m, 4)], ['cavalry', n(m, 2)]]);
      m.groups.citadel = own(s, E, 'capital');
    },
    marks: (s, m) => [...targets(s, m, 'bastions', 'Bastion', m.groups.bastions), ...targets(s, m, 'citadel', 'Greyford Citadel', m.groups.citadel)],
    checks: {
      guns: (s) => (own(s, P, 'siege').length >= 4 ? GOAL.done : undefined),
      bastions: allDead('bastions'),
      citadel: allDead('citadel'),
      hearth,
    },
    events(s, m) {
      once(s, m, 'intro', secs(s) >= 2, () => line(s, 'wren', 'Oren held this ford with a wall. I’m taking it back with guns. Get me Bombards, four of them.'));
      once(s, m, 'hint', secs(s) >= 20, () => line(s, 'maro', 'Bombards are trained at the Cannon Foundry. They hit buildings hard, but keep soldiers in front of them.'));
      once(s, m, 'saffira', secs(s) >= 50, () => line(s, 'saffira', 'An Ashby? Again? Your family is a recurring inconvenience.'));
      once(s, m, 'bastions', isDone(m, 'guns') || s.tick >= 6 * MIN, () => {
        line(s, 'wren', 'Four bastions guard the crossing. Knock them down and the citadel is naked.');
        reveal(m, 'bastions');
      });
      once(s, m, 'citadel', isDone(m, 'bastions'), () => {
        line(s, 'wren', 'Bastions silent! Now the citadel. Greyford comes home today.');
        reveal(m, 'citadel');
      });
    },
  },

  engine: {
    ai: true,
    aiOffset: -1,
    setup(s) {
      setEra(s, P, 4);
      setEra(s, E, 4);
      s.players[P].resources = { wood: 500, food: 600, gold: 300, stone: 300 };
      const h = home(s, P);
      squad(s, P, h.x + 3, h.y + 3, [['worker', 6]]);
      for (const k of ['barracks', 'storehouse', 'house', 'house'] as EntityKind[]) place(s, k, P, h.x, h.y, 3, 10);
      squad(s, P, h.x + 6, h.y + 6, [['melee', 4], ['ranged', 3]]);
      const e = home(s, E);
      squad(s, E, e.x + 3, e.y + 3, [['worker', 4]]);
      for (const k of ['barracks', 'storehouse', 'house', 'house'] as EntityKind[]) place(s, k, E, e.x, e.y, 3, 10);
    },
    checks: {
      advance: (s) => (s.players[P].era >= 5 ? GOAL.done : undefined),
      first: (s) => (s.players[P].era >= 5 ? GOAL.done : s.players[E].era >= 5 ? GOAL.failed : undefined),
      hearth,
    },
    events(s, m) {
      once(s, m, 'intro', secs(s) >= 2, () => line(s, 'edda', 'Machines that breathe steam. I don’t like it. But if Ironmarch is building them, so are we. Fill the stores.'));
      once(s, m, 'hint', secs(s) >= 20, () => line(s, 'maro', 'Advancing an era is done at your Citadel, once the stores hold enough. More gatherers means a faster road.'));
      once(s, m, 'odo', secs(s) >= 60, () => line(s, 'odo', 'Neighbour! Our engine runs on coal, our coal runs on hard work, and our hard work runs on you not interfering.'));
      for (const [id, at] of [['raid1', 4], ['raid2', 8]] as Array<[string, number]>)
        once(s, m, id, s.tick >= at * MIN && m.goals.advance === GOAL.open, () => {
          column(s, [['melee', n(m, 3)], ['cavalry', n(m, 2)]], home(s, P));
          line(s, 'scout', 'Ironmarch raiders! Coming down the coal road!');
        });
      once(s, m, 'lost', m.goals.first === GOAL.failed, () => line(s, 'odo', 'Ironmarch first! Write it down! Engrave it! On something metal!'));
      once(s, m, 'won', isDone(m, 'advance'), () => line(s, 'edda', 'There. The engine works. Mostly. Stand back from the roof.'));
    },
  },

  locks: {
    ai: true,
    aiOffset: -1,
    setup(s, m) {
      setEra(s, P, 5);
      setEra(s, E, 5);
      s.players[P].resources = { wood: 1000, food: 800, gold: 800, stone: 500 };
      const h = home(s, P);
      const e = home(s, E);
      squad(s, P, h.x + 3, h.y + 3, [['worker', 7]]);
      for (const k of ['barracks', 'factory', 'house', 'house', 'storehouse'] as EntityKind[]) place(s, k, P, h.x, h.y, 3, 11);
      squad(s, P, h.x + 6, h.y + 6, [['melee', 6], ['ranged', 4], ['siege', 2], ['tank', 2]]);
      const road = roadTo(s, h, e);
      for (const [i, t, side] of [[1, 0.35, 8], [2, 0.5, -8], [3, 0.68, 6]] as Array<[number, number, number]>) {
        const at = along(road, t, side);
        const id = place(s, 'tower', E, at.x, at.y, 0, 12);
        const c = id !== null ? centre(s, id) : at;
        m.groups[`lock${i}`] = id !== null ? [id] : [];
        m.vars[`lock${i}x`] = c.x;
        m.vars[`lock${i}y`] = c.y;
        m.vars[`hold${i}`] = 0;
        squad(s, E, c.x, c.y, [['melee', n(m, 2)], ['ranged', n(m, 2)]]);
      }
      for (const k of ['barracks', 'house', 'house'] as EntityKind[]) place(s, k, E, e.x, e.y, 3, 10);
    },
    marks: (_s, m) => ['Lower Lock', 'Middle Lock', 'Upper Lock'].flatMap((name, i) => spot(m, `lock${i + 1}`, name, m.vars[`lock${i + 1}x`], m.vars[`lock${i + 1}y`], 7)),
    checks: { lock1: lockCheck(1), lock2: lockCheck(2), lock3: lockCheck(3), hearth },
    events(s, m) {
      once(s, m, 'intro', secs(s) >= 2, () => line(s, 'pell', 'Three locks, three doors, and Odo’s turrets sitting on every one. Let’s go and knock.'));
      once(s, m, 'hint', secs(s) >= 20, () => line(s, 'maro', 'Destroy a lock’s gun turret, then keep soldiers beside it with no enemy near for half a minute while the gates are opened.'));
      for (const i of [1, 2, 3]) {
        once(s, m, `hold${i}`, m.vars[`hold${i}`] > 0, () => line(s, 'pell', 'Turret down. Hold here while the lock-keepers wind the gates. Don’t let anyone near.'));
        once(s, m, `open${i}`, isDone(m, `lock${i}`), () => line(s, 'scout', i === 3 ? 'All three locks open! The barges are moving!' : 'Lock open! Water’s moving!'));
      }
      once(s, m, 'odo', secs(s) >= 90, () => line(s, 'odo', 'You are trespassing on my canal. I have a stern letter prepared. And turrets.'));
    },
  },

  skyfall: {
    ai: true,
    setup(s, m) {
      setEra(s, P, 6);
      setEra(s, E, 6);
      s.players[P].resources = { wood: 1500, food: 1000, gold: 1500, stone: 700 };
      const h = home(s, P);
      const e = home(s, E);
      squad(s, P, h.x + 3, h.y + 3, [['worker', 8]]);
      for (const k of ['barracks', 'factory', 'house', 'house', 'house', 'storehouse'] as EntityKind[]) place(s, k, P, h.x, h.y, 3, 12);
      squad(s, P, h.x + 6, h.y + 6, [['melee', 4], ['ranged', 4], ['tank', 3]]);
      for (const k of ['tower', 'tower', 'tower', 'tower', 'barracks', 'factory', 'house', 'house'] as EntityKind[]) place(s, k, E, e.x, e.y, 3, 12);
      squad(s, E, e.x - 5, e.y - 5, [['melee', n(m, 4)], ['ranged', n(m, 3)], ['tank', n(m, 2)]]);
      m.groups.post = own(s, E, 'capital');
    },
    marks: (s, m) => targets(s, m, 'post', 'Ironmarch Command Post', m.groups.post),
    checks: {
      strip: (s) => (built(s, P, 'airfield').length >= 1 ? GOAL.done : undefined),
      wing: (s) => (own(s, P, 'aircraft').length >= 5 ? GOAL.done : undefined),
      post: allDead('post'),
      hearth,
    },
    events(s, m) {
      once(s, m, 'intro', secs(s) >= 2, () => line(s, 'jory', 'Cliffs stop tanks. Cliffs do not stop gunships. Build me an Airport and I’ll show you.'));
      once(s, m, 'hint', secs(s) >= 20, () => line(s, 'maro', 'Engineers can build an Airport; it trains Gunships. Anti-air towers and Rocket Teams will shoot them down, so strike those first.'));
      once(s, m, 'odo', secs(s) >= 60, () => line(s, 'odo', 'Flying machines? How quaint. My towers have been looking forward to some company.'));
      once(s, m, 'post', isDone(m, 'wing'), () => {
        line(s, 'jory', 'Five birds fuelled and armed. The Command Post is behind those cliffs. Wheels up!');
        reveal(m, 'post');
      });
    },
  },

  longnight: {
    ai: true,
    aiOffset: -1,
    setup(s, m) {
      setEra(s, P, 6);
      setEra(s, E, 6);
      s.players[P].resources = { wood: 1200, food: 900, gold: 1000, stone: 700 };
      const h = home(s, P);
      const e = home(s, E);
      squad(s, P, h.x + 3, h.y + 3, [['worker', 8]]);
      for (const k of ['barracks', 'factory', 'airfield', 'house', 'house', 'house', 'storehouse'] as EntityKind[]) place(s, k, P, h.x, h.y, 3, 12);
      const road = roadTo(s, h, e);
      for (const side of [5, -5]) {
        const at = along(road, closeBy(road, 0.18), side);
        place(s, 'tower', P, at.x, at.y, 0, 6);
      }
      place(s, 'flak', P, h.x, h.y, 3, 10);
      squad(s, P, h.x + 6, h.y + 6, [['melee', 8], ['ranged', 6], ['tank', 4], ['aircraft', 2], ['fighter', 1]]);
      for (const k of ['barracks', 'factory', 'airfield', 'tower', 'house', 'house'] as EntityKind[]) place(s, k, E, e.x, e.y, 3, 12);
      m.vars['timer:dawn'] = 12 * MIN + columnRoad(s);
      m.vars.nextWave = 90 * 20;
      m.vars.wave = 0;
    },
    checks: {
      dawn: (s, m) => (s.tick >= m.vars['timer:dawn'] ? GOAL.done : undefined),
      hearth,
    },
    events(s, m) {
      once(s, m, 'intro', secs(s) >= 2, () => line(s, 'corin', 'Help comes at dawn. Until then, Fourways is ours and nobody else’s. Dig in.'));
      once(s, m, 'hint', secs(s) >= 20, () => line(s, 'maro', 'They will come in waves, heavier each time. Keep your workers repairing and your army near the town.'));
      if (s.tick >= m.vars.nextWave && s.tick < m.vars['timer:dawn'] - 40 * 20 - columnRoad(s)) {
        const w = ++m.vars.wave;
        m.vars.nextWave = s.tick + 75 * 20;
        const kinds: Array<[EntityKind, number]> = [['melee', n(m, 3 + w)], ['ranged', n(m, 2 + w / 2)]];
        if (w >= 2) kinds.push(['tank', n(m, w / 2)]);
        if (w >= 4) kinds.push(['aircraft', n(m, w / 3)]);
        if (w >= 6) kinds.push(['bomber', 1]);
        column(s, kinds, home(s, P));
        if (w === 1) line(s, 'scout', 'Contact north! First wave of the Push!');
        if (w === 4) line(s, 'odo', 'This is the Great Push, Marshal. Pushing is the whole idea.');
        if (w === 7) line(s, 'odo', 'Why is the town still THERE?');
      }
      // The friends of the road answer the Marshal's call through the night.
      const relief = (id: string, at: number, kinds: Array<[EntityKind, number]>, who: keyof typeof SPEAKERS, text: string) =>
        once(s, m, id, s.tick >= at * MIN, () => {
          const h = home(s, P);
          squad(s, P, h.x - 5, h.y - 5, kinds);
          line(s, who, text);
        });
      relief('romans', 3, [['melee', 4]], 'livia', 'Tribune Livia Varro, Roman engineers. My ancestor built you a road. I thought I had better use it.');
      relief('persians', 4.5, [['ranged', 3]], 'roshan', 'Persian column reporting. We would have been faster, but we stopped at all four relay stations. Tradition.');
      relief('reinforce', 6, [['tank', 3]], 'aylin', 'Major Demir, Ottoman armour. Halfway to dawn, Marshal, and we have brought the big guns. We always bring the big guns.');
      relief('chinese', 7.5, [['salvotruck', 1]], 'shen', 'Colonel Shen Bao. We saw your signal and lit ours. Rocket battery ready.');
      relief('saracens', 9, [['fighter', 1]], 'farid', 'Farid Zahir, one aeroplane, slightly on fire. Where would you like me?');
      once(s, m, 'dawn', isDone(m, 'dawn'), () => line(s, 'corin', 'Sunrise. Look at that. River banners on every road. We held.'));
    },
  },

  lastfire: {
    ai: true,
    setup(s, m) {
      setEra(s, P, 7);
      setEra(s, E, 7);
      m.vars.aiHoldStrikes = 1; // the silo's one great strike is the countdown
      s.players[P].resources = { wood: 1500, food: 1200, gold: 1500, stone: 800 };
      const h = home(s, P);
      const e = home(s, E);
      squad(s, P, h.x + 3, h.y + 3, [['worker', 9]]);
      for (const k of ['barracks', 'factory', 'house', 'house', 'house'] as EntityKind[]) place(s, k, P, h.x, h.y, 3, 11);
      squad(s, P, h.x + 6, h.y + 6, [['melee', 6], ['ranged', 6], ['tank', 4], ['siege', 2]]);
      const silo = place(s, 'silo', E, e.x - 4, e.y - 4, 2, 10);
      m.groups.silo = silo !== null ? [silo] : [];
      for (const k of ['tower', 'tower', 'tower', 'barracks', 'factory', 'house', 'house'] as EntityKind[]) place(s, k, E, e.x, e.y, 3, 12);
      squad(s, E, e.x - 6, e.y - 6, [['melee', n(m, 6)], ['ranged', n(m, 4)], ['tank', n(m, 3)]]);
      m.vars['timer:silo'] = ([18, 15, 13, 12][level(m)] ?? 15) * MIN + 2 * longerRoad(s);
    },
    marks: (s, m) => targets(s, m, 'silo', 'Doomsday Silo', m.groups.silo),
    checks: {
      silo: (s, m) => (allDead('silo')(s, m) ?? (s.tick >= m.vars['timer:silo'] ? GOAL.failed : undefined)),
      hearth,
    },
    events(s, m) {
      once(s, m, 'intro', secs(s) >= 2, () => line(s, 'ilse', 'Not this time. Every unit we have, aimed at that silo. We do not need to win the war. We need to win the next few minutes.'));
      once(s, m, 'odo', secs(s) >= 30, () => line(s, 'odo', 'The Doomsday Silo is a very persuasive argument, Director. I suggest you start agreeing with it.'));
      once(s, m, 'friends', s.tick >= 3 * MIN, () => {
        const h = home(s, P);
        squad(s, P, h.x - 5, h.y - 5, [['melee', 3], ['tank', 1], ['salvotruck', 1]]);
        line(s, 'shen', 'Hollowmere, this is Shen Bao, with friends from five nations. The beacons are lit. We are behind you.');
        line(s, 'ilse', 'Romans, Persians, Chinese, Saracens, Ottomans. The whole road came.');
      });
      const left = timeLeft(s, 'silo') ?? 0;
      once(s, m, 'five', left <= 5 * MIN, () => line(s, 'scout', 'Five minutes on the silo clock, Director.'));
      once(s, m, 'one', left <= MIN, () => line(s, 'ilse', 'One minute. Everything we have, NOW.'));
      once(s, m, 'fired', m.goals.silo === GOAL.failed, () => line(s, 'odo', 'Launch confirmed. I did warn you. Persuasively.'));
    },
  },

  kingsroad: {
    setup(s, m) {
      setEra(s, P, 2);
      setEra(s, E, 2);
      s.players[P].resources = { wood: 400, food: 600, gold: 450, stone: 200 };
      const h = home(s, P);
      const e = clearStart(s, E);
      squad(s, P, h.x + 3, h.y + 3, [['worker', 4]]);
      for (const k of ['barracks', 'house', 'house'] as EntityKind[]) place(s, k, P, h.x, h.y, 3, 9);
      m.groups.courier = squad(s, P, h.x + 5, h.y + 5, [['cavalry', 1]]);
      squad(s, P, h.x + 6, h.y + 6, [['melee', 4], ['ranged', 3]]);
      m.groups.stations = [];
      m.places = [];
      const road = roadTo(s, h, e);
      for (const [i, t, side] of [[1, 0.25, 6], [2, 0.48, -6], [3, 0.72, 6], [4, 0.95, 0]] as Array<[number, number, number]>) {
        const at = along(road, t, side);
        const id = place(s, 'storehouse', P, at.x, at.y, 1, 10);
        const c = id !== null ? centre(s, id) : at;
        if (id !== null) {
          m.groups.stations.push(id);
          m.places.push({ name: `Station ${i}`, short: `${i}`, x: c.x, y: c.y, r: RELAY, goal: 'ride', building: id, title: `Relay Station ${i}`, plain: true, wait: i > 1 });
        }
        m.vars[`s${i}x`] = c.x;
        m.vars[`s${i}y`] = c.y;
      }
      m.vars.stop = 0;
      m.groups.camps = [];
      for (const [i, t, side] of [[1, 0.42, 14], [2, 0.66, -14]] as Array<[number, number, number]>) {
        const at = along(road, t, side);
        for (const k of ['barracks', 'tower'] as EntityKind[]) {
          const id = place(s, k, E, at.x, at.y, 1, 10);
          if (id !== null) m.groups.camps.push(id);
        }
        m.vars[`c${i}x`] = at.x;
        m.vars[`c${i}y`] = at.y;
        squad(s, E, at.x, at.y, [['melee', n(m, 3)], ['ranged', n(m, 1)]]);
      }
    },
    marks: (s, m) => camps(s, m, 'camps', 'Robber Camp', m.groups.camps),
    checks: {
      riders: (s, m) => (own(s, P, 'cavalry').filter((id) => !m.groups.courier.includes(id)).length >= 4 ? GOAL.done : undefined),
      ride: (_s, m) => (m.vars.stop >= 4 ? GOAL.done : undefined),
      camps: allDead('camps'),
      courier: (s, m) => (aliveIn(s, m.groups.courier).length === 0 ? GOAL.failed : undefined),
      hearth,
    },
    events(s, m) {
      once(s, m, 'intro', secs(s) >= 2, () => line(s, 'parvaneh', 'My breakfast is here and my letters are not. Riders, please. Four will do. Good ones.'));
      once(s, m, 'hint', secs(s) >= 20, () => line(s, 'maro', 'Riders are trained at the Stables. Dara is the rider with the name overhead, waiting near the palace. Keep Dara at home until the escort is ready.'));
      once(s, m, 'go', isDone(m, 'riders'), () => {
        line(s, 'dara', 'Letter packed, horse fed. Four relay stations, in order, and I do not stop for tea.');
        line(s, 'maro', 'The relay stations are the storehouses along the road, numbered one to four on your map. Send the escort ahead of Dara, and stop close to each one.');
        reveal(m, 'ride');
      });
      const [courier] = aliveIn(s, m.groups.courier);
      const next = m.vars.stop + 1;
      if (courier === undefined || m.goals.ride !== GOAL.open || next > 4 || near(s, [courier], m.vars[`s${next}x`], m.vars[`s${next}y`], RELAY) === 0) {
        // Dara is still between stations.
      } else {
        m.vars.stop = next;
        for (const w of m.places ?? []) w.wait = w.short !== `${next + 1}`;
        s.c.health[courier] = maxHpFor(s, courier); // a fresh horse
        if (next === 1) line(s, 'dara', 'First station! Fresh horse, thank you, goodbye!');
        if (next === 2) {
          squad(s, P, m.vars.s2x, m.vars.s2y, [['cavalry', 2]]);
          line(s, 'dara', 'Second station! Two of the station riders are coming along. They heard about the robbers and got bored of waiting.');
        }
        if (next === 3) line(s, 'dara', 'Third station! I can see the end of the road. I can also see dust.');
        // The robbers ride for the courier after the first and third stations.
        if (next === 1 || next === 3) {
          const c = next === 1 ? 1 : 2;
          column(s, [['cavalry', n(m, 1 + c)], ['melee', n(m, 2)]], centre(s, courier), 25, { x: m.vars[`c${c}x`], y: m.vars[`c${c}y`] });
          line(s, 'scout', 'Dominion robbers, riding for the courier!');
        }
      }
      once(s, m, 'arrived', isDone(m, 'ride'), () => {
        line(s, 'dara', 'Delivered! Signed for! Somebody hold this horse, and somebody else hold me.');
        line(s, 'parvaneh', 'Good. Now nobody robs the next one. Two camps, one on each side of the road. Burn them.');
        reveal(m, 'camps');
      });
      once(s, m, 'saffira', secs(s) >= 90, () => line(s, 'saffira', 'I am not robbing the road. I am taxing it, quickly, at night.'));
    },
  },

  eagle: {
    ai: true,
    aiOffset: -1,
    setup(s, m) {
      setEra(s, P, 2);
      setEra(s, E, 2);
      s.players[P].resources = { wood: 600, food: 600, gold: 350, stone: 400 };
      const h = home(s, P);
      const e = home(s, E);
      squad(s, P, h.x + 3, h.y + 3, [['worker', 6]]);
      for (const k of ['barracks', 'house', 'house', 'storehouse'] as EntityKind[]) place(s, k, P, h.x, h.y, 3, 10);
      squad(s, P, h.x + 6, h.y + 6, [['melee', 5], ['ranged', 4], ['cavalry', 2], ['siege', 1]]);
      for (const k of ['barracks', 'house', 'house', 'tower'] as EntityKind[]) place(s, k, E, e.x, e.y, 3, 10);
      m.groups.fortress = own(s, E, 'capital');
      m.groups.forts = [];
      m.vars.fort = 0;
      m.vars.nextFort = 0;
      roadFort(s, m);
    },
    marks: (s, m) => [...targets(s, m, 'forts', 'Road Fort', m.groups.forts), ...targets(s, m, 'fortress', 'Legion Fortress', m.groups.fortress)],
    checks: {
      forts: (s, m) => (m.groups.forts.length - aliveIn(s, m.groups.forts).length >= 3 ? GOAL.done : undefined),
      mile: (s, m) => (aliveIn(s, m.groups.forts).length >= 3 ? GOAL.failed : undefined),
      fortress: allDead('fortress'),
      hearth,
    },
    events(s, m) {
      once(s, m, 'intro', secs(s) >= 2, () => line(s, 'mirren', 'It is a lovely road. I would like it to stop. Knock down the forts as fast as they build them, and hit the nearest one first.'));
      once(s, m, 'hint', secs(s) >= 20, () => line(s, 'maro', 'Each road fort is a tower with a few legionaries round it. A new one goes up every few minutes, closer each time. Siege engines bring them down fastest.'));
      once(s, m, 'varro', secs(s) >= 50, () => line(s, 'varro', 'Citizens of the future province! The road is on schedule. Please keep your goats off it.'));
      if (m.goals.forts === GOAL.open && s.tick >= m.vars.nextFort) {
        const id = roadFort(s, m);
        if (id !== null) line(s, 'scout', 'The Romans have finished another road fort!');
      }
      const down = m.groups.forts.length - aliveIn(s, m.groups.forts).length;
      once(s, m, 'first', down >= 1, () => line(s, 'varro', 'That fort had a plaque on it. The plaque had my NAME on it.'));
      once(s, m, 'mile', m.goals.mile === GOAL.failed, () => line(s, 'mirren', 'Three forts at once? At this rate we will wake up with a governor.'));
      once(s, m, 'stopped', isDone(m, 'forts'), () => {
        line(s, 'mirren', 'The hammering has stopped. Listen to that. Now for the legion’s fortress, before they find more nails.');
        reveal(m, 'fortress');
      });
    },
  },

  beacons: {
    setup(s, m) {
      setEra(s, P, 3);
      setEra(s, E, 3);
      s.players[P].resources = { wood: 700, food: 600, gold: 500, stone: 600 };
      const h = home(s, P);
      const e = home(s, E);
      squad(s, P, h.x + 3, h.y + 3, [['worker', 7]]);
      for (const k of ['barracks', 'workshop', 'house', 'house'] as EntityKind[]) place(s, k, P, h.x, h.y, 3, 10);
      squad(s, P, h.x + 6, h.y + 6, [['melee', 5], ['ranged', 5], ['unique', 2]]);
      // Three broken stretches of the old wall, each with room for a tower behind it.
      const road = roadTo(s, h, e);
      for (const [i, side] of [[1, -15], [2, 0], [3, 15]] as Array<[number, number]>) {
        const at = along(road, closeBy(road, 0.34), side);
        m.vars[`b${i}x`] = at.x;
        m.vars[`b${i}y`] = at.y;
        m.groups[`ruin${i}`] = [...wallAcross(s, P, road, closeBy(road, 0.4), side - 4, side - 2), ...wallAcross(s, P, road, closeBy(road, 0.4), side + 2, side + 4)];
      }
      for (const k of ['barracks', 'house', 'house', 'tower'] as EntityKind[]) place(s, k, E, e.x, e.y, 3, 10);
      m.vars.nextWave = 2.5 * MIN;
      m.vars.wave = 0;
    },
    marks: (s, m) => [1, 2, 3].flatMap((i) => (beaconAt(s, m, i) === undefined ? spot(m, 'beacons', `Ruined Wall ${i}`, m.vars[`b${i}x`], m.vars[`b${i}y`], 7, { short: `${i}` }) : [])),
    checks: {
      beacons: (s, m) => ([1, 2, 3].every((i) => beaconAt(s, m, i) !== undefined) ? GOAL.done : undefined),
      carts: (s) => (own(s, P, 'signature').length >= 3 ? GOAL.done : undefined),
      moon: (s, m) => (s.tick >= (m.vars['timer:moon'] ?? Infinity) ? GOAL.done : undefined),
      hearth,
    },
    events(s, m) {
      once(s, m, 'intro', secs(s) >= 2, () => line(s, 'yulan', 'Three gaps, three towers. Bring the bricks. The riders on that ridge are counting us, so please try to look like more people.'));
      once(s, m, 'hint', secs(s) >= 20, () => line(s, 'maro', 'Look for the three broken stretches of wall out towards the steppe. Build any kind of tower close behind each one.'));
      for (const i of [1, 2, 3])
        once(s, m, `lit${i}`, m.goals.beacons === GOAL.open && beaconAt(s, m, i) !== undefined, () =>
          line(s, 'linbao', ['The first beacon is ready. I have dusted it. It was very dusty.', 'Two beacons! I can nearly remember the signals.', 'All three! One fire for riders, two for many riders, three for "come at once".'][[1, 2, 3].filter((k) => beaconAt(s, m, k) !== undefined).length - 1]),
        );
      once(s, m, 'hold', isDone(m, 'beacons') && isDone(m, 'carts'), () => {
        m.vars['timer:moon'] = s.tick + 7 * MIN + columnRoad(s);
        m.vars.nextWave = Math.min(m.vars.nextWave, s.tick + 30 * 20);
        line(s, 'linbao', 'Beacons lit! The next tower has answered, and the next. The army of the south will be here by the autumn moon.');
        line(s, 'yulan', 'Then we hold until the autumn moon. Rocket carts behind the wall, lances in the gaps.');
        reveal(m, 'moon');
      });
      const holding = m.goals.moon === GOAL.open;
      if (s.tick >= m.vars.nextWave && !(holding && timeLeft(s, 'moon')! < 30 * 20 + columnRoad(s))) {
        const w = ++m.vars.wave;
        m.vars.nextWave = s.tick + (holding ? 75 : 150) * 20;
        // Scouting raids while the wall is mended, real assaults once the beacons call for help.
        const kinds: Array<[EntityKind, number]> = holding ? [['cavalry', n(m, 2 + w / 2)], ['melee', n(m, 2 + w)], ['ranged', n(m, 2)]] : [['cavalry', n(m, 1 + w / 2)], ['melee', n(m, 1)]];
        if (holding && w >= 6) kinds.push(['siege', 1]);
        const target = beaconAt(s, m, (w % 3) + 1);
        column(s, kinds, target !== undefined ? centre(s, target) : home(s, P));
        if (w === 1) line(s, 'brannagh', 'Two years we rode, to get away from walls! TWO YEARS!');
        if (holding) once(s, m, 'assault', true, () => line(s, 'scout', 'They have seen the beacons! The whole steppe is moving!'));
      }
      once(s, m, 'won', isDone(m, 'moon'), () => line(s, 'yulan', 'There is the moon, and there are the southern banners under it. Well held, everyone. Put the kettle on.'));
    },
  },

  lanterns: {
    setup(s, m) {
      setEra(s, P, 3);
      setEra(s, E, 3);
      s.players[P].resources = { wood: 600, food: 600, gold: 500, stone: 300 };
      const h = home(s, P);
      const e = clearStart(s, E);
      const house = place(s, 'academy', P, e.x, e.y, 1, 8);
      const hc = house !== null ? centre(s, house) : e;
      m.vars.hx = hc.x;
      m.vars.hy = hc.y;
      squad(s, P, h.x + 3, h.y + 3, [['worker', 3]]);
      m.groups.scholars = squad(s, P, h.x - 4, h.y - 4, [['worker', 6]]);
      for (const k of ['barracks', 'stable', 'workshop', 'house', 'house'] as EntityKind[]) place(s, k, P, h.x, h.y, 3, 10);
      squad(s, P, h.x + 6, h.y + 6, [['melee', 5], ['ranged', 3], ['unique', 3], ['signature', 1]]);
      const road = roadTo(s, h, e);
      for (const [i, t, side] of [[1, 0.45, 9], [2, 0.58, -9], [3, 0.76, 7]] as Array<[number, number, number]>) {
        const at = along(road, t, side);
        const id = place(s, 'tower', E, at.x, at.y, 1, 12);
        const c = id !== null ? centre(s, id) : at;
        m.groups[`lock${i}`] = id !== null ? [id] : [];
        m.vars[`lock${i}x`] = c.x;
        m.vars[`lock${i}y`] = c.y;
        m.vars[`hold${i}`] = 0;
        squad(s, E, c.x, c.y, [['melee', n(m, 1 + i)], ['ranged', n(m, 2)]]);
      }
      const camp = along(road, 0.6, 18);
      const mid = along(road, 0.5);
      m.vars.midx = mid.x;
      m.vars.midy = mid.y;
      m.vars.cx = camp.x;
      m.vars.cy = camp.y;
      for (const k of ['barracks', 'house'] as EntityKind[]) place(s, k, E, camp.x, camp.y, 1, 10);
      squad(s, E, camp.x, camp.y, [['melee', n(m, 2)], ['cavalry', n(m, 1)]]);
    },
    marks: (_s, m) => [...['Near Well', 'Middle Well', 'Far Well'].flatMap((name, i) => spot(m, `well${i + 1}`, name, m.vars[`lock${i + 1}x`], m.vars[`lock${i + 1}y`], 7)), ...spot(m, 'books', 'House of Lanterns', m.vars.hx, m.vars.hy, 6)],
    checks: {
      well1: lockCheck(1, 20),
      well2: lockCheck(2, 20),
      well3: lockCheck(3, 20),
      books: (s, m) => (near(s, aliveIn(s, m.groups.scholars), m.vars.hx, m.vars.hy, 6) >= 4 ? GOAL.done : undefined),
      scholars: (s, m) => (aliveIn(s, m.groups.scholars).length < 4 ? GOAL.failed : undefined),
      hearth,
    },
    events(s, m) {
      once(s, m, 'intro', secs(s) >= 2, () => line(s, 'zahir', 'A library is only a building until somebody carries it. Falcons first, then the foot. We take the wells, and then we take our time.'));
      once(s, m, 'hint', secs(s) >= 20, () => line(s, 'maro', 'Each well has a Dominion tower over it. Destroy the tower, then keep soldiers beside it with no enemy near for twenty seconds. The six scholars wait behind the Keep: leave them there for now.'));
      once(s, m, 'mirror', secs(s) >= 45, () => line(s, 'idris', 'The burning mirror is out of its box, Emir. Point it at towers. Do not point it at me. We have discussed this.'));
      once(s, m, 'saffira', secs(s) >= 80, () => line(s, 'saffira', 'I only want the blue ones! And perhaps the red ones! They would look divine in the east wing!'));
      for (const i of [1, 2, 3])
        once(s, m, `open${i}`, isDone(m, `well${i}`), () => {
          line(s, 'scout', 'The well is ours! Filling every skin we have!');
          column(s, [['cavalry', n(m, 2)], ['melee', n(m, 2)]], { x: m.vars[`lock${i}x`], y: m.vars[`lock${i}y`] }, 45, { x: m.vars.cx, y: m.vars.cy });
        });
      once(s, m, 'books', [1, 2, 3].every((i) => isDone(m, `well${i}`)), () => {
        line(s, 'zahir', 'Water all the way across. Master Idris, wake your scholars. Riders on both sides of them, and nobody walks alone.');
        line(s, 'idris', 'Six scholars, four hundred books, and Yusuf has brought the globe. Leave the globe, Yusuf. No? Very well.');
        line(s, 'maro', 'Lead the six scholars to the House of Lanterns, the academy at the far end of the desert.');
        reveal(m, 'books');
      });
      const scholars = aliveIn(s, m.groups.scholars);
      // (Games saved before roads wound: half-way as the crow flies.)
      const mid = { x: m.vars.midx ?? (home(s, P).x + m.vars.hx) / 2, y: m.vars.midy ?? (home(s, P).y + m.vars.hy) / 2 };
      once(s, m, 'ambush', m.goals.books === GOAL.open && near(s, scholars, mid.x, mid.y, 12) > 0, () => {
        column(s, [['cavalry', n(m, 3)], ['melee', n(m, 3)]], centre(s, scholars[0]), 30, { x: m.vars.cx, y: m.vars.cy });
        line(s, 'scout', 'Dominion lancers, coming for the scholars!');
      });
      once(s, m, 'won', isDone(m, 'books'), () => line(s, 'idris', 'Every book, and the globe. Nobody sleeps until they are on the shelves in the right order.'));
    },
  },

  greatgun: {
    ai: true,
    setup(s, m) {
      setEra(s, P, 4);
      setEra(s, E, 4);
      s.players[P].resources = { wood: 800, food: 900, gold: 800, stone: 400 };
      const h = home(s, P);
      const e = home(s, E);
      squad(s, P, h.x + 3, h.y + 3, [['worker', 7]]);
      for (const k of ['barracks', 'workshop', 'house', 'house', 'storehouse'] as EntityKind[]) place(s, k, P, h.x, h.y, 3, 11);
      m.groups.gun = squad(s, P, h.x + 5, h.y + 5, [['signature', 1]]);
      squad(s, P, h.x + 6, h.y + 6, [['melee', 6], ['ranged', 4], ['cavalry', 3]]);
      // The gate towers, with stretches of wall between them.
      m.groups.towers = [];
      const road = roadTo(s, h, e);
      for (const side of [-9, 0, 9]) {
        const at = along(road, 0.68, side);
        const id = place(s, 'tower', E, at.x, at.y, 1, 8);
        if (id !== null) m.groups.towers.push(id);
      }
      wallAcross(s, E, road, 0.64, -7, -3);
      wallAcross(s, E, road, 0.64, 3, 7);
      for (const k of ['barracks', 'house', 'house'] as EntityKind[]) place(s, k, E, e.x, e.y, 3, 10);
      squad(s, E, e.x - 5, e.y - 5, [['melee', n(m, 5)], ['ranged', n(m, 4)], ['cavalry', n(m, 2)]]);
      m.groups.citadel = own(s, E, 'capital');
    },
    marks: (s, m) => [...targets(s, m, 'towers', 'Gate Tower', m.groups.towers), ...targets(s, m, 'gate', 'Dominion Citadel', m.groups.citadel)],
    checks: {
      gunners: (s) => (own(s, P, 'unique').length >= 6 ? GOAL.done : undefined),
      towers: allDead('towers'),
      gate: allDead('citadel'),
      gun: (s, m) => (aliveIn(s, m.groups.gun).length === 0 ? GOAL.failed : undefined),
      hearth,
    },
    events(s, m) {
      once(s, m, 'intro', secs(s) >= 2, () => line(s, 'orhan', 'I asked politely. I asked twice. Now Nesrin will ask, and Nesrin’s question weighs eighteen tonnes.'));
      once(s, m, 'hint', secs(s) >= 20, () => line(s, 'maro', 'The Great Gun outranges any tower, but it is slow and cannot defend itself. Train Kapikulu Gunners at the Barracks and keep them in front of it.'));
      once(s, m, 'saffira', secs(s) >= 55, () => line(s, 'saffira', 'The gate is closed for polishing! It will be closed for polishing for ever!'));
      once(s, m, 'gunners', isDone(m, 'gunners'), () => line(s, 'orhan', 'Six Kapikulu, six good handguns, and not one of them blinks. Forward, at the speed of the gun.'));
      const left = aliveIn(s, m.groups.towers).length;
      once(s, m, 'first', left < m.groups.towers.length, () => line(s, 'nesrin', 'Ha! Did you SEE that? Swab, load, and somebody find my hat.'));
      once(s, m, 'lostGun', m.goals.gun === GOAL.failed, () => line(s, 'nesrin', 'My gun! Eight months of casting! Fine. Build the small ones, and I will be over here, grieving.'));
      once(s, m, 'breach', isDone(m, 'towers'), () => {
        line(s, 'orhan', 'The gate towers are down. The citadel next, and then this strait belongs to anyone with a boat.');
        reveal(m, 'gate');
      });
    },
  },
};

// --- Public API --------------------------------------------------------------------

export function hasScript(id: string): boolean {
  return id in SCRIPTS;
}

/** A chapter's goal ids that its script checks (for tests). */
export function scriptGoals(id: string): string[] {
  return Object.keys(SCRIPTS[id]?.checks ?? {});
}

/** Create a story mission's game: map, sides, opening position and mission state. */
export function startMission(id: string, difficultyLevel = DEFAULT_DIFFICULTY): GameState {
  const ch = chapterById(id);
  const script = SCRIPTS[id];
  if (!ch || !script) throw new Error(`Unknown mission ${id}`);
  const lvl = Math.max(0, Math.min(DIFFICULTIES.length - 1, difficultyLevel));
  const aiLevel = Math.max(0, Math.min(DIFFICULTIES.length - 1, lvl + (script.aiOffset ?? 0)));
  const enemyAi = !!script.ai;
  const homelands = ch.lands.map((l) => ({ start: l.side === 'home' ? P : E, biome: l.biome, reach: l.reach }));
  const s = createGame(ch.seed, STORY_TILES, { ai: [false, enemyAi], factions: [ch.people ?? CAMPAIGN.faction, ch.enemy], difficulty: aiLevel, mapType: ch.map, homelands });
  s.players[P].name = ch.people ? factionOf(ch.people).name : CAMPAIGN.home;
  s.players[E].name = factionOf(ch.enemy).name;
  const m: MissionState = { id, goals: {}, fired: {}, vars: { level: lvl }, groups: {}, result: '' };
  for (const g of ch.goals) m.goals[g.id] = g.hidden ? GOAL.hidden : GOAL.open;
  s.mission = m;
  script.setup(s, m);
  armsYards(s, P);
  if (enemyAi) armsYards(s, E);
  housing(s, P);
  if (enemyAi) housing(s, E);
  clearView(s);
  const walk = walkFrom(s);
  letOut(s, walk.seen);
  stepIntoView(s, walk.seen);
  for (const id of s.entities) s.c.health[id] = maxHpFor(s, id);
  revealAll(s);
  return s;
}

/** What the story calls a unit it turns on ("Dara"), if it is one. */
export function storyName(s: GameState, id: EntityId): { name: string; title: string } | undefined {
  const f = s.mission && chapterById(s.mission.id)?.follow;
  return f && s.mission!.groups[f.group]?.includes(id) ? f : undefined;
}

/** Whether the chapter still counts on this unit: it is one of those a goal of the same name keeps watch over (the courier, the salt carts). */
export function storyNeeds(s: GameState, id: EntityId): boolean {
  const m = s.mission;
  return !!m && Object.keys(m.groups).some((g) => (m.goals[g] === GOAL.open || m.goals[g] === GOAL.hidden) && m.groups[g].includes(id));
}

/** Every named spot of the chapter right now: the fixed ones and those the open goals point to. */
export function storyPlaces(s: GameState): StoryPlace[] {
  const m = s.mission;
  if (!m) return [];
  return [...(m.places ?? []), ...(SCRIPTS[m.id]?.marks?.(s, m) ?? [])];
}

/** The player's people start in the open: no tree between them and the camera, which looks from the lower side of the map. */
function clearView(s: GameState): void {
  for (const id of s.entities) {
    const def = KINDS[s.c.kind[id]];
    if (s.c.owner[id] !== P || def.isBuilding || def.flying || def.naval) continue;
    const p = s.c.position[id];
    for (let d = 0; d <= 3; d++)
      for (const [dx, dy] of [[0, 0], [1, 0], [0, 1]]) {
        const x = Math.floor(p.x) + d + dx;
        const y = Math.floor(p.y) + d + dy;
        if (!inBounds(s.map, x, y)) continue;
        const i = idx(s.map, x, y);
        if (s.map.resource[i] !== ResourceKind.Tree) continue;
        s.map.resource[i] = ResourceKind.None;
        s.map.amount[i] = 0;
      }
  }
}

/** Nobody starts walled in by woods or by the houses put up round them: they step out to ground that can be reached. */
function letOut(s: GameState, seen: (x: number, y: number) => boolean): void {
  const free = passableFn(s);
  for (const id of s.entities) {
    const def = KINDS[s.c.kind[id]];
    const p = s.c.position[id];
    if (def.isBuilding || def.flying || def.naval || seen(Math.floor(p.x), Math.floor(p.y))) continue;
    const [t] = nearestFreeTiles(s.map, p.x, p.y, 1, (x, y) => free(x, y) && seen(x, y), 14);
    if (!t) continue;
    p.x = t[0] + 0.5;
    p.y = t[1] + 0.5;
  }
}

/** Whoever the story turns on starts where the player can see them, not behind a wood or a roof. Runs once every building stands. */
function stepIntoView(s: GameState, seen: (x: number, y: number) => boolean): void {
  const free = passableFn(s);
  const at = (id: EntityId) => `${Math.floor(s.c.position[id].x)},${Math.floor(s.c.position[id].y)}`;
  const taken = new Set(s.entities.filter((id) => !isBuilding(s, id)).map(at));
  for (const id of storyUnits(s)) {
    const p = s.c.position[id];
    if (inPlainView(s, Math.floor(p.x), Math.floor(p.y))) continue;
    const [t] = nearestFreeTiles(s.map, p.x, p.y, 1, (x, y) => free(x, y) && seen(x, y) && !taken.has(`${x},${y}`) && inPlainView(s, x, y), 14);
    if (!t) continue;
    p.x = t[0] + 0.5;
    p.y = t[1] + 0.5;
    taken.add(at(id));
  }
}

/** The living units the story turns on. */
export function storyUnits(s: GameState): EntityId[] {
  const f = s.mission && chapterById(s.mission.id)?.follow;
  return f ? aliveIn(s, s.mission!.groups[f.group]) : [];
}

/** Run the mission script (once a second) and settle victory or defeat. */
export function missionSystem(s: GameState): void {
  const m = s.mission;
  if (!m || m.result || s.tick % 20 !== 0) return;
  const ch = chapterById(m.id);
  const script = SCRIPTS[m.id];
  if (!ch || !script) return;
  script.events(s, m);
  for (const g of ch.goals) {
    if (m.goals[g.id] !== GOAL.open) continue;
    const r = script.checks[g.id]?.(s, m);
    if (r === GOAL.done || r === GOAL.failed) m.goals[g.id] = r;
  }
  script.events(s, m); // react to goals settled this second
  const lost = s.players[P].defeated || standing(s, P).length === 0 || ch.goals.some((g) => !g.secondary && m.goals[g.id] === GOAL.failed);
  const won = ch.goals.every((g) => g.secondary || g.keep || m.goals[g.id] === GOAL.done);
  if (lost) {
    m.result = 'lost';
    s.winner = E;
  } else if (won) {
    m.result = 'won';
    s.winner = P;
  }
}

/** Ids of every chapter with a script, in story order. */
export const MISSIONS = CHAPTERS.filter((c) => c.id in SCRIPTS).map((c) => c.id);
