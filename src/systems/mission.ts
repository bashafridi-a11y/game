import { CHAPTERS, SPEAKERS, chapterById, CAMPAIGN, type ChapterDef } from '../entities/campaign';
import { TOWER_KINDS } from '../entities/defences';
import { DEFAULT_DIFFICULTY, DIFFICULTIES } from '../entities/difficulty';
import { KINDS, unlocked, type EntityKind } from '../entities/types';
import { LINES } from '../entities/upgrades';
import { nearestFreeTiles } from '../engine/pathfinding';
import { createGame, removeEntity, revealAll, sayAs, spawn, type EntityId, type GameState, type MissionState } from '../engine/state';
import { maxHpFor } from '../engine/stats';
import { findSpot } from './ai';
import { applyCommand } from './commands';
import { passableFn } from './movement';
import { nearestResource } from '../engine/world';
import { ResourceKind } from '../engine/map';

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

interface Script {
  /** Build the opening position (runs once, after createGame). */
  setup(s: GameState, m: MissionState): void;
  /** Goal checks, run while a goal is open: return GOAL.done or GOAL.failed to settle it. */
  checks: Record<string, (s: GameState, m: MissionState) => number | undefined>;
  /** Scripted events, once a second. */
  events(s: GameState, m: MissionState): void;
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
const scale = (m: MissionState) => [0.7, 1, 1.35][level(m)] ?? 1;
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

/** Put a player in an era with every unit line refitted to it. */
function setEra(s: GameState, p: number, era: number): void {
  const pl = s.players[p];
  pl.era = era;
  for (const l of LINES) pl.lineEra[l.id] = Math.max(l.minEra, era);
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
    if (unlocked(k, s.players[p].era) && !own(s, p, k).length) place(s, k, p, h.x, h.y, 3, 14);
}

const hearth = (s: GameState) => (own(s, P, 'capital').length === 0 ? GOAL.failed : undefined);
const allDead = (group: string) => (s: GameState, m: MissionState) => (m.groups[group]?.length && aliveIn(s, m.groups[group]).length === 0 ? GOAL.done : undefined);

/** A point part-way from a to b (t 0..1), pushed sideways by `side` tiles. */
function along(a: { x: number; y: number }, b: { x: number; y: number }, t: number, side = 0): { x: number; y: number } {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len = Math.hypot(dx, dy) || 1;
  return { x: a.x + dx * t - (dy / len) * side, y: a.y + dy * t + (dx / len) * side };
}

/** How many of `ids` stand within r tiles of a point. */
function near(s: GameState, ids: EntityId[], x: number, y: number, r: number): number {
  return ids.filter((id) => !isBuilding(s, id) && Math.hypot(s.c.position[id].x - x, s.c.position[id].y - y) < r).length;
}

/** Locks: the turret is down, then soldiers hold the ground with no enemy near for 30 s. */
const lockCheck = (i: number) => (s: GameState, m: MissionState) => {
  if (aliveIn(s, m.groups[`lock${i}`]).length) return undefined;
  const x = m.vars[`lock${i}x`];
  const y = m.vars[`lock${i}y`];
  if (near(s, armyOf(s, P), x, y, 7) > 0 && near(s, armyOf(s, E), x, y, 8) === 0) m.vars[`hold${i}`] += 1;
  return m.vars[`hold${i}`] >= 30 ? GOAL.done : undefined;
};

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
        const from = { x: (m.vars.campX + home(s, P).x) / 2 + 6, y: (m.vars.campY + home(s, P).y) / 2 + 6 };
        m.groups.raiders = squad(s, E, from.x, from.y, [['melee', n(m, 4)], ['ranged', n(m, 1)]]);
        attackMove(s, E, m.groups.raiders, home(s, P));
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
      place(s, 'tower', P, h.x + (e.x - h.x) * 0.25, h.y + (e.y - h.y) * 0.25, 0, 8);
      squad(s, P, h.x + 6, h.y + 6, [['melee', 5], ['ranged', 4]]);
      for (const k of ['barracks', 'tower', 'tower', 'house'] as EntityKind[]) place(s, k, E, e.x, e.y, 3, 10);
      m.vars['timer:hold'] = 11 * MIN;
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
      if (s.tick >= m.vars.nextWave && s.tick < m.vars['timer:hold'] - 30 * 20) {
        const w = ++m.vars.wave;
        m.vars.nextWave = s.tick + 80 * 20;
        const e = home(s, E);
        const kinds: Array<[EntityKind, number]> = [['melee', n(m, 2 + w)], ['ranged', n(m, 1 + w / 2)]];
        if (w >= 3) kinds.push(['cavalry', n(m, w / 2)]);
        if (w >= 5) kinds.push(['siege', w >= 8 ? 2 : 1]);
        const ids = squad(s, E, e.x - 5, e.y - 5, kinds);
        attackMove(s, E, ids, home(s, P));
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
      const sx = (h.x + e.x) / 2 + 10;
      const sy = (h.y + e.y) / 2 - 8;
      const at = nearestFreeTiles(s.map, sx, sy, 1, passableFn(s), 16)[0] ?? [Math.floor(sx), Math.floor(sy)];
      m.vars.stockX = at[0] + 0.5;
      m.vars.stockY = at[1] + 0.5;
      place(s, 'tower', E, at[0], at[1], 2, 6);
      m.groups.guards = squad(s, E, at[0], at[1], [['melee', n(m, 4)], ['ranged', n(m, 2)]]);
      for (const k of ['barracks', 'house', 'house', 'tower'] as EntityKind[]) place(s, k, E, e.x, e.y, 3, 10);
      m.groups.keep = own(s, E, 'capital');
    },
    checks: {
      rescue: (s, m) => {
        if (aliveIn(s, m.groups.guards).length) return undefined;
        const near = armyOf(s, P).some((id) => Math.hypot(s.c.position[id].x - m.vars.stockX, s.c.position[id].y - m.vars.stockY) < 5);
        return near ? GOAL.done : undefined;
      },
      keep: allDead('keep'),
      admiral: (s, m) => (aliveIn(s, m.groups.admiral).length === 0 ? GOAL.failed : undefined),
      hearth,
    },
    events(s, m) {
      once(s, m, 'intro', secs(s) >= 2, () => line(s, 'vane', 'On land. On LAND. Very well. Knights, mount up. The stockade first; our farmers are in there.'));
      once(s, m, 'hint', secs(s) >= 20, () => line(s, 'maro', 'The stockade lies between the camps, off the road. Keep the Admiral close to the fight: soldiers near their hero hold their nerve.'));
      once(s, m, 'freed', isDone(m, 'rescue'), () => {
        m.groups.freed = squad(s, P, m.vars.stockX, m.vars.stockY, [['worker', 8]]);
        line(s, 'vane', 'Out you come, all of you. Head home and get the forges lit. Now, about that crown.');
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
      const mid = along(h, at, 0.55, 6);
      const q = nearestResource(s, ResourceKind.Stone, mid.x, mid.y, 18) ?? [Math.floor(mid.x), Math.floor(mid.y)];
      m.vars.qx = q[0] + 0.5;
      m.vars.qy = q[1] + 0.5;
      m.groups.qguards = squad(s, E, m.vars.qx, m.vars.qy, [['melee', n(m, 3)], ['ranged', 1]]);
      squad(s, P, h.x + 4, h.y + 4, [['melee', 3], ['worker', 2]]);
    },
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
        m.groups.band = squad(s, E, m.vars.campX - 3, m.vars.campY - 3, [['melee', n(m, 4)], ['ranged', n(m, 2)]]);
        attackMove(s, E, m.groups.band, { x: m.vars.qx, y: m.vars.qy });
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
      const market = place(s, 'storehouse', P, at.x, at.y, 0, 8);
      const mc = market !== null ? centre(s, market) : at;
      m.vars.mx = mc.x;
      m.vars.my = mc.y;
      m.groups.carts = squad(s, P, h.x + 4, h.y + 4, [['worker', 6]]);
      squad(s, P, h.x + 6, h.y + 6, [['melee', 4], ['ranged', 2], ['cavalry', 2]]);
      const a1 = along(h, mc, 0.5, -4);
      const a2 = along(h, mc, 0.78, 4);
      m.vars.a1x = a1.x;
      m.vars.a1y = a1.y;
      m.vars.a2x = a2.x;
      m.vars.a2y = a2.y;
      m.groups.ambush1 = squad(s, E, a1.x, a1.y, [['melee', n(m, 3)], ['ranged', n(m, 1)]]);
      m.groups.ambush2 = squad(s, E, a2.x, a2.y, [['melee', n(m, 3)], ['cavalry', n(m, 1)]]);
      const c = along(h, mc, 0.5, 16);
      m.vars.cx = c.x;
      m.vars.cy = c.y;
      m.groups.camp = (['barracks', 'house'] as EntityKind[]).map((k) => place(s, k, E, c.x, c.y, 1, 10)).filter((id): id is EntityId => id !== null);
      squad(s, E, c.x, c.y, [['melee', n(m, 2)]]);
    },
    checks: {
      deliver: (s, m) => (near(s, aliveIn(s, m.groups.carts), m.vars.mx, m.vars.my, 6) >= 4 ? GOAL.done : undefined),
      carts: (s, m) => (aliveIn(s, m.groups.carts).length < 4 ? GOAL.failed : undefined),
      camp: allDead('camp'),
      hearth,
    },
    events(s, m) {
      once(s, m, 'intro', secs(s) >= 2, () => line(s, 'bryn', 'Six carts, four hats, one road. How hard can it be? Don’t answer that.'));
      once(s, m, 'hint', secs(s) >= 15, () => line(s, 'maro', 'The salt carts are the six Laborers by the Longhouse. Send the escort ahead, then bring the carts down the road to the market at Saltmouth.'));
      const carts = aliveIn(s, m.groups.carts);
      for (const k of ['1', '2']) {
        const x = m.vars[`a${k}x`];
        const y = m.vars[`a${k}y`];
        once(s, m, `ambush${k}`, near(s, own(s, P), x, y, 8) > 0, () => {
          attackMove(s, E, aliveIn(s, m.groups[`ambush${k}`]), carts.length ? centre(s, carts[0]) : { x, y });
          line(s, 'clanless', k === '1' ? 'Toll road! The toll is everything!' : 'More salt! You lot never learn!');
        });
      }
      once(s, m, 'raid', s.tick >= 4 * MIN && carts.length > 0, () => {
        const ids = squad(s, E, m.vars.cx, m.vars.cy, [['melee', n(m, 3)], ['cavalry', n(m, 1)]]);
        attackMove(s, E, ids, centre(s, carts[0]));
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
      for (const [t, side] of [[0.45, 12], [0.55, -12], [0.85, 0]] as Array<[number, number]>) {
        const at = along(h, e, t, side);
        const id = place(s, 'storehouse', E, at.x, at.y, 0, 10);
        if (id === null) continue;
        m.groups.depots.push(id);
        place(s, 'tower', E, at.x, at.y, 2, 8);
        squad(s, E, at.x, at.y, [['melee', n(m, 2)], ['ranged', n(m, 1)]]);
      }
      for (const k of ['barracks', 'house', 'house'] as EntityKind[]) place(s, k, E, e.x, e.y, 3, 10);
    },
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
      for (const [t, side] of [[0.12, 10], [0.12, -10], [0.25, 4], [0.22, -5], [0.3, 12]] as Array<[number, number]>) {
        const at = along(h, e, t, side);
        const id = place(s, 'house', P, at.x, at.y, 0, 6);
        if (id !== null) m.groups.farms.push(id);
      }
      for (const k of ['barracks', 'house', 'house', 'tower'] as EntityKind[]) place(s, k, E, e.x, e.y, 3, 10);
      squad(s, E, e.x - 3, e.y - 3, [['melee', n(m, 3)], ['ranged', n(m, 2)]]);
      m.vars.nextWave = 90 * 20;
      m.vars.wave = 0;
    },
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
        const e = home(s, E);
        const ids = squad(s, E, e.x - 4, e.y - 4, [['melee', n(m, 2 + w)], ['cavalry', n(m, 1 + w / 2)]]);
        attackMove(s, E, ids, centre(s, farms[w % farms.length]));
        if (w === 1) line(s, 'scout', 'Riders off the moor! Black banner! They’re going for the farms!');
        if (w === 3) line(s, 'brannagh', 'Your barns are very full, little warden. I am here to help you empty them.');
      }
      once(s, m, 'warlord', m.vars.wave >= 4 || s.tick >= 8 * MIN, () => {
        const e = home(s, E);
        const ids = squad(s, E, e.x - 4, e.y - 4, [['hero', 1], ['melee', n(m, 4)], ['cavalry', n(m, 2)]]);
        m.groups.warlord = ids.slice(0, 1);
        attackMove(s, E, ids, farms.length ? centre(s, farms[0]) : home(s, P));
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
      for (const [t, side] of [[0.62, 7], [0.62, -7], [0.85, 9], [0.85, -9]] as Array<[number, number]>) {
        const at = along(h, e, t, side);
        const id = place(s, 'tower', E, at.x, at.y, 0, 8);
        if (id !== null) m.groups.bastions.push(id);
      }
      for (const k of ['barracks', 'house', 'house'] as EntityKind[]) place(s, k, E, e.x, e.y, 3, 10);
      squad(s, E, e.x - 5, e.y - 5, [['melee', n(m, 5)], ['ranged', n(m, 4)], ['cavalry', n(m, 2)]]);
      m.groups.citadel = own(s, E, 'capital');
    },
    checks: {
      guns: (s) => (own(s, P, 'siege').length >= 4 ? GOAL.done : undefined),
      bastions: allDead('bastions'),
      citadel: allDead('citadel'),
      hearth,
    },
    events(s, m) {
      once(s, m, 'intro', secs(s) >= 2, () => line(s, 'wren', 'Oren held this ford with a wall. I’m taking it back with guns. Get me Bombards, four of them.'));
      once(s, m, 'hint', secs(s) >= 20, () => line(s, 'maro', 'Bombards are trained at the Barracks. They hit buildings hard, but keep soldiers in front of them.'));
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
          const e = home(s, E);
          const ids = squad(s, E, e.x - 4, e.y - 4, [['melee', n(m, 3)], ['cavalry', n(m, 2)]]);
          attackMove(s, E, ids, home(s, P));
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
      for (const [i, t, side] of [[1, 0.35, 8], [2, 0.5, -8], [3, 0.68, 6]] as Array<[number, number, number]>) {
        const at = along(h, e, t, side);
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
    checks: {
      strip: (s) => (built(s, P, 'airfield').length >= 1 ? GOAL.done : undefined),
      wing: (s) => (own(s, P, 'aircraft').length >= 5 ? GOAL.done : undefined),
      post: allDead('post'),
      hearth,
    },
    events(s, m) {
      once(s, m, 'intro', secs(s) >= 2, () => line(s, 'jory', 'Cliffs stop tanks. Cliffs do not stop gunships. Build me an Airstrip and I’ll show you.'));
      once(s, m, 'hint', secs(s) >= 20, () => line(s, 'maro', 'Engineers can build an Airstrip; it trains Gunships. Anti-air towers and Rocket Teams will shoot them down, so strike those first.'));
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
      for (const side of [5, -5]) {
        const at = along(h, e, 0.18, side);
        place(s, 'tower', P, at.x, at.y, 0, 6);
      }
      place(s, 'flak', P, h.x, h.y, 3, 10);
      squad(s, P, h.x + 6, h.y + 6, [['melee', 8], ['ranged', 6], ['tank', 4], ['aircraft', 2], ['fighter', 1]]);
      for (const k of ['barracks', 'factory', 'airfield', 'tower', 'house', 'house'] as EntityKind[]) place(s, k, E, e.x, e.y, 3, 12);
      m.vars['timer:dawn'] = 12 * MIN;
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
      if (s.tick >= m.vars.nextWave && s.tick < m.vars['timer:dawn'] - 40 * 20) {
        const w = ++m.vars.wave;
        m.vars.nextWave = s.tick + 75 * 20;
        const e = home(s, E);
        const kinds: Array<[EntityKind, number]> = [['melee', n(m, 3 + w)], ['ranged', n(m, 2 + w / 2)]];
        if (w >= 2) kinds.push(['tank', n(m, w / 2)]);
        if (w >= 4) kinds.push(['aircraft', n(m, w / 3)]);
        if (w >= 6) kinds.push(['bomber', 1]);
        attackMove(s, E, squad(s, E, e.x - 5, e.y - 5, kinds), home(s, P));
        if (w === 1) line(s, 'scout', 'Contact north! First wave of the Push!');
        if (w === 4) line(s, 'odo', 'This is the Great Push, Marshal. Pushing is the whole idea.');
        if (w === 7) line(s, 'odo', 'Why is the town still THERE?');
      }
      once(s, m, 'reinforce', s.tick >= 6 * MIN, () => {
        const h = home(s, P);
        squad(s, P, h.x - 5, h.y - 5, [['tank', 3], ['melee', 4]]);
        line(s, 'corin', 'Armour from the river cities, early! Halfway to dawn, everyone!');
      });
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
      m.vars['timer:silo'] = [18, 15, 13][level(m)] * MIN;
    },
    checks: {
      silo: (s, m) => (allDead('silo')(s, m) ?? (s.tick >= m.vars['timer:silo'] ? GOAL.failed : undefined)),
      hearth,
    },
    events(s, m) {
      once(s, m, 'intro', secs(s) >= 2, () => line(s, 'ilse', 'Not this time. Every unit we have, aimed at that silo. We do not need to win the war. We need to win the next few minutes.'));
      once(s, m, 'odo', secs(s) >= 30, () => line(s, 'odo', 'The Doomsday Silo is a very persuasive argument, Director. I suggest you start agreeing with it.'));
      const left = timeLeft(s, 'silo') ?? 0;
      once(s, m, 'five', left <= 5 * MIN, () => line(s, 'scout', 'Five minutes on the silo clock, Director.'));
      once(s, m, 'one', left <= MIN, () => line(s, 'ilse', 'One minute. Everything we have, NOW.'));
      once(s, m, 'fired', m.goals.silo === GOAL.failed, () => line(s, 'odo', 'Launch confirmed. I did warn you. Persuasively.'));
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
  const s = createGame(ch.seed, 64, { ai: [false, enemyAi], factions: [CAMPAIGN.faction, ch.enemy], difficulty: aiLevel, mapType: ch.map, homelands });
  s.players[P].name = 'Hollowmere';
  s.players[E].name = enemyName(ch);
  const m: MissionState = { id, goals: {}, fired: {}, vars: { level: lvl }, groups: {}, result: '' };
  for (const g of ch.goals) m.goals[g.id] = g.hidden ? GOAL.hidden : GOAL.open;
  s.mission = m;
  script.setup(s, m);
  armsYards(s, P);
  if (enemyAi) armsYards(s, E);
  housing(s, P);
  if (enemyAi) housing(s, E);
  for (const id of s.entities) s.c.health[id] = maxHpFor(s, id);
  revealAll(s);
  return s;
}

function enemyName(ch: ChapterDef): string {
  return { ashen: 'Ashen Clans', sun: 'Sunspire Dominion', iron: 'Ironmarch League', tide: 'Tidewardens' }[ch.enemy] ?? 'Enemy';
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
