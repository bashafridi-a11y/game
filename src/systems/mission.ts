import { CHAPTERS, SPEAKERS, chapterById, CAMPAIGN, type ChapterDef } from '../entities/campaign';
import { DEFAULT_DIFFICULTY, DIFFICULTIES } from '../entities/difficulty';
import { KINDS, type EntityKind } from '../entities/types';
import { LINES } from '../entities/upgrades';
import { nearestFreeTiles } from '../engine/pathfinding';
import { createGame, removeEntity, revealAll, sayAs, spawn, type EntityId, type GameState, type MissionState } from '../engine/state';
import { maxHpFor } from '../engine/stats';
import { findSpot } from './ai';
import { applyCommand } from './commands';
import { passableFn } from './movement';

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

const hearth = (s: GameState) => (own(s, P, 'capital').length === 0 ? GOAL.failed : undefined);
const allDead = (group: string) => (s: GameState, m: MissionState) => (m.groups[group]?.length && aliveIn(s, m.groups[group]).length === 0 ? GOAL.done : undefined);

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
      towers: (s) => (built(s, P, 'tower').length >= 2 ? GOAL.done : undefined),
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
