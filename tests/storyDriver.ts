import { expect, it } from 'vitest';
import type { ChapterDef } from '../src/entities/campaign';
import type { EntityKind } from '../src/entities/types';
import { KINDS } from '../src/entities/types';
import { nearestFreeTiles } from '../src/engine/pathfinding';
import { deserialize, removeEntity, serialize, spawn, type EntityId, type GameState } from '../src/engine/state';
import { step } from '../src/systems';
import { passableFn } from '../src/systems/movement';
import { GOAL, armyOf, openChoice, startMission, storyPlaces } from '../src/systems/mission';

/**
 * Plays a chapter by its goals, the short way: enemies at a named spot are
 * taken off the map, people are put where they are wanted and what must be
 * built is there. It checks that the story runs from the first goal to the end
 * on either road, not that a chapter is easy or hard (tools/balance/story.sim.ts
 * plays them for real).
 */
export const own = (s: GameState, p: number, kind?: EntityKind) => s.entities.filter((id) => s.c.owner[id] === p && (!kind || s.c.kind[id] === kind));
export const kill = (s: GameState, ids: EntityId[] = []) => [...ids].forEach((id) => s.c.kind[id] !== undefined && removeEntity(s, id));
export const run = (s: GameState, sec: number, until?: () => boolean) => {
  for (let i = 0; i < sec * 20 && !until?.(); i++) step(s, []);
};
export function put(s: GameState, ids: EntityId[], x: number, y: number): void {
  const tiles = nearestFreeTiles(s.map, x, y, ids.length, passableFn(s, 0), 14);
  ids.forEach((id, i) => {
    if (s.c.kind[id] === undefined || !tiles.length) return;
    const t = tiles[i % tiles.length];
    Object.assign(s.c.position[id], { x: t[0] + 0.5, y: t[1] + 0.5 });
    delete s.c.mover[id];
  });
}
const capital = (s: GameState) => s.c.position[own(s, 0, 'capital')[0]];
export function make(s: GameState, kind: EntityKind, count: number): void {
  const c = capital(s);
  for (let i = own(s, 0, kind).length; i < count; i++) {
    if (!KINDS[kind].isBuilding) spawn(s, kind, 0, c.x + 5 + (i % 4), c.y + 5 + Math.floor(i / 4));
    else spawn(s, kind, 0, 4 + (i % 10) * 6, 4 + Math.floor(i / 10) * 6);
  }
}
/** Clear a spot of enemies and stand soldiers on it. */
export function storm(s: GameState, x: number, y: number, r = 13): void {
  kill(s, own(s, 1).filter((id) => Math.hypot(s.c.position[id].x - x, s.c.position[id].y - y) < r));
  const free = () => armyOf(s, 0).filter((id) => !Object.values(s.mission!.groups).some((g) => g.includes(id)));
  if (free().length < 3) make(s, 'melee', own(s, 0, 'melee').length + 3);
  put(s, free().slice(0, 3), x, y);
}

/** Goals that want something made, by chapter and goal. */
const MADE: Record<string, Array<[EntityKind, number]>> = {
  'flood.huts': [['house', 6]], 'flood.people': [['worker', 7]], 'salt.towers': [['tower', 2]], 'salt.army': [['melee', 12]], 'ford.wall': [['wall', 8]],
  'kingsroad.riders': [['cavalry', 5]], 'beacons.carts': [['signature', 3]], 'guns.guns': [['siege', 4]], 'greatgun.gunners': [['unique', 6]],
  'smoke.works': [['factory', 1]], 'smoke.landships': [['tank', 4]], 'armistice.flak': [['flak', 1]], 'lamps.escorts': [['destroyer', 3]], 'convoy.army': [['melee', 14]],
  'skyfall.strip': [['airfield', 1]], 'skyfall.wing': [['aircraft', 4]], 'quake.homes': [['house', 40]], 'longnight.works': [['flak', 1]], 'watchers.station': [['satstation', 1]],
};
/** Script groups that have to be brought to the goal's own spot. */
const BRING: Record<string, [string, string]> = {
  'caravan.deliver': ['carts', 'm'], 'sands.village': ['village', 'home'], 'lanterns.books': ['scholars', 'h'], 'armistice.guns': ['guns', 'home'], 'lamps.lamps': ['freed', 'dark'],
  'convoy.bread': ['engineers', 'town'], 'vault.enter': ['contessa', 'vault'], 'vault.escape': ['contessa', 'home'],
};

function solve(s: GameState, goal: string): void {
  const m = s.mission!;
  const key = `${m.id}.${goal}`;
  for (const [kind, count] of MADE[key] ?? []) make(s, kind, count);
  if (key === 'flood.food') s.players[0].resources.food = 260;
  if (key === 'hunt.stone') s.players[0].resources.stone = 260;
  if (key === 'hunt.claim') spawn(s, 'storehouse', 0, Math.floor(m.vars.qx) + 3, Math.floor(m.vars.qy) + 3);
  if (key === 'engine.advance') s.players[0].era = 5;
  if (key === 'kingsroad.ride') put(s, m.groups.courier, m.vars[`s${m.vars.stop + 1}x`], m.vars[`s${m.vars.stop + 1}y`]);
  if (key === 'eagle.miles' || key === 'beacons.beacons') for (const k of ['b1', 'b2', 'b3']) spawn(s, 'tower', 0, Math.floor(m.vars[`${k}x`]), Math.floor(m.vars[`${k}y`]));
  if (m.id === 'quake' && ['east', 'west', 'north'].includes(goal)) put(s, own(s, 0, 'worker').slice(0, 4), m.vars[`${goal}x`], m.vars[`${goal}y`]);
  if (key === 'watchers.found') for (const k of [1, 2, 3, 4, 5]) put(s, [armyOf(s, 0)[k]], m.vars[`warm${k}x`] - 4, m.vars[`warm${k}y`] - 4);
  if (key === 'caravan.deliver') {
    kill(s, m.groups.ambush1);
    spawn(s, 'melee', 0, m.vars.a1x, m.vars.a1y);
  }
  const bring = BRING[key];
  if (bring) put(s, m.groups[bring[0]] ?? [], m.vars[`${bring[1]}x`], m.vars[`${bring[1]}y`]);
  // Assaults: whoever is on the way falls, and the next does not dawdle.
  if (m.vars.nextWave !== undefined) {
    kill(s, m.groups.wave);
    m.vars.nextWave = Math.min(m.vars.nextWave, s.tick + 20);
  }
  for (const g of ['raiders', 'band', 'warlord', 'khan', 'general', 'colossus']) if (m.groups[g] && goalOf(g) === goal) kill(s, m.groups[g]);
  if (!bring) for (const p of storyPlaces(s)) if (p.goal === goal && !p.wait) storm(s, p.x, p.y);
}
const goalOf = (group: string) => (group === 'raiders' ? 'raid' : group);

/** Play a chapter to its end, taking the first or second option of its decision. Returns the goals in the order they were settled. */
export function playThrough(s: GameState, option: number, maxSeconds = 2400): string[] {
  const m = s.mission!;
  const order: string[] = [];
  const settled = new Set<string>();
  for (let t = 0; t < maxSeconds && !m.result; t += 2) {
    if (openChoice(s)) step(s, [{ type: 'choose', player: 0, ids: [], option }]);
    for (const [g, st] of Object.entries(m.goals)) if (st === GOAL.open && !['hearth', 'peace'].includes(g)) solve(s, g);
    run(s, 2, () => !!m.result);
    for (const [g, st] of Object.entries(m.goals)) if (st === GOAL.done && !settled.has(g)) (settled.add(g), order.push(g));
  }
  return order;
}

/** The tests every chapter of a part has to pass. */
export function chapterTests(chapters: ChapterDef[]): void {
  for (const ch of chapters) {
    it(`${ch.id}: sets up a playable opening and runs`, { timeout: 60_000 }, () => {
      const s = startMission(ch.id, 1);
      expect(s.players[0].era).toBe(ch.era);
      expect(own(s, 0, 'capital').length).toBe(1);
      expect(own(s, 1).filter((id) => KINDS[s.c.kind[id]].isBuilding).length).toBeGreaterThan(0);
      for (const [g, ids] of Object.entries(s.mission!.groups)) if (g !== 'guns') expect(ids.length, g).toBeGreaterThan(0);
      // Nobody is dragged into a fight before an order is given, at the hardest level either.
      for (const g of [s, startMission(ch.id, 3)]) {
        const health = () => own(g, 0).filter((e) => g.c.combat[e]).reduce((a, e) => a + g.c.health[e], 0);
        const before = health();
        run(g, 60);
        expect(health()).toBeGreaterThanOrEqual(before);
      }
      run(s, 30);
      expect(s.mission!.result).toBe('');
      expect(deserialize(serialize(s)).mission).toEqual(s.mission);
    });

    for (const option of [1, 2])
      it(`${ch.id}: can be won with decision ${option}`, { timeout: 120_000 }, () => {
        const s = startMission(ch.id, 1);
        const order = playThrough(s, option);
        const open = Object.entries(s.mission!.goals).filter(([, v]) => v === GOAL.open || v === GOAL.hidden).map(([k]) => k);
        expect(s.mission!.result, `${order.join(' ')} | still open: ${open.join(' ')}`).toBe('won');
        expect(s.mission!.vars.pick).toBe(option);
        expect(s.entities.filter((id) => !(s.c.position[id].x >= 0 && s.c.position[id].y >= 0)).map((id) => s.c.kind[id]), 'standing nowhere').toEqual([]);
        expect(s.mission!.goals.leaf).toBe(GOAL.done);
      });
  }
}
