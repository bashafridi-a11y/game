import { describe, expect, it } from 'vitest';
import { createGame, deserialize, populationOf, serialize, spawn, type GameState } from '../src/engine/state';
import { walkFrom } from '../src/engine/frontier';
import { canPlace, canReach } from '../src/engine/world';
import { maxHpFor } from '../src/engine/stats';
import { DECREES } from '../src/entities/decrees';
import { CLAIM_TIME } from '../src/entities/frontier';
import { MAP_TYPES } from '../src/entities/maptypes';
import { applyCommand, step } from '../src/systems';
import { decreeOffer } from '../src/systems/decrees';
import { startMission } from '../src/systems/mission';
import { normalizeState } from '../src/save/format';

const game = (seed = 3, mapType?: string) => createGame(seed, 64, { ai: [false, false], frontier: true, mapType });
const run = (s: GameState, secs: number) => {
  for (let i = 0; i < secs * 20; i++) step(s, []);
};
const soldierOf = (s: GameState, p: number) => s.entities.find((id) => s.c.owner[id] === p && s.c.kind[id] === 'melee')!;

describe('frontier layout', () => {
  it.each(MAP_TYPES.map((m) => m.id))('%s: a fair spread that both sides can walk to', (type) => {
    for (const seed of [1, 7, 42, 1337]) {
      const s = game(seed, type);
      expect(s.frontier!.stones[0]?.id, `${type} ${seed}`).toBe('valour');
      const walks = [walkFrom(s, { x: 14, y: 14 }), walkFrom(s, { x: 49, y: 49 })];
      let tilt = 0;
      for (const w of s.frontier!.stones) {
        const [a, b] = walks.map((d) => d[Math.floor(w.y) * 64 + Math.floor(w.x)]);
        expect(Math.min(a, b), `${type} ${seed} ${w.id}`).toBeGreaterThanOrEqual(20);
        tilt += a - b;
      }
      expect(Math.abs(tilt), `${type} ${seed}: head start over all stones`).toBeLessThanOrEqual(24);
      for (const p of [0, 1]) expect(populationOf(s, p).max, 'room to train').toBeGreaterThan(populationOf(s, p).current);
      expect(s.frontier!.caches.length % 2).toBe(0);
      expect(s.frontier!.caches.length).toBeGreaterThanOrEqual(4);
      for (const p of [0, 1]) {
        const at = s.c.position[soldierOf(s, p)];
        for (const o of [...s.frontier!.stones, ...s.frontier!.caches]) {
          const [x, y] = [Math.floor(o.x), Math.floor(o.y)];
          expect(canReach(s, p, at.x, at.y, x, y, x + 1, y + 1)).toBe(true);
        }
      }
    }
  });
  it('keeps buildings off a waystone', () => {
    const s = game();
    const w = s.frontier!.stones[1];
    expect(canPlace(s, 'house', Math.floor(w.x), Math.floor(w.y))).toBe(false);
  });
  it('stays out of story missions and plain games', () => {
    expect(startMission('ford').frontier).toBeUndefined();
    expect(createGame(3).frontier).toBeUndefined();
  });
});

describe('waystones', () => {
  const stage = () => {
    const s = game();
    s.frontier!.caches = [];
    s.frontier!.stones[0].id = 'harvest'; // pays food, easy to measure
    const w = s.frontier!.stones[0];
    const a = soldierOf(s, 0);
    s.c.position[a] = { x: w.x, y: w.y };
    return { s, w, a };
  };
  it('are claimed by a lone soldier, pay the holder and stay held', () => {
    const { s, w, a } = stage();
    run(s, CLAIM_TIME / 2);
    expect(w.owner).toBe(-1);
    run(s, CLAIM_TIME / 2 + 1);
    expect(w.owner).toBe(0);
    s.c.position[a] = { x: 16, y: 20 };
    const food = s.players[0].resources.food;
    run(s, 10);
    expect(w.owner).toBe(0);
    expect(s.players[0].resources.food - food).toBeCloseTo(12, 0);
    expect(s.fog[0][Math.floor(w.y) * 64 + Math.floor(w.x)]).toBe(2);
  });
  it('do not change hands while contested', () => {
    const { s, w } = stage();
    const b = soldierOf(s, 1);
    s.c.position[b] = { x: w.x + 1, y: w.y };
    run(s, 1);
    expect(w.contested).toBe(true);
    expect(w.owner).toBe(-1);
    expect(w.hold).toBe(0);
  });
  it('have to be broken before the enemy can claim them', () => {
    const { s, w, a } = stage();
    run(s, CLAIM_TIME + 1);
    s.c.position[a] = { x: 16, y: 20 };
    s.c.position[soldierOf(s, 1)] = { x: w.x, y: w.y };
    run(s, CLAIM_TIME + 1);
    expect(w.owner).toBe(-1);
    run(s, CLAIM_TIME + 1);
    expect(w.owner).toBe(1);
  });
  it('ignore workers', () => {
    const s = game();
    const w = s.frontier!.stones[0];
    const id = s.entities.find((e) => s.c.worker[e] && s.c.owner[e] === 0)!;
    s.c.position[id] = { x: w.x, y: w.y };
    run(s, CLAIM_TIME + 2);
    expect(w.owner).toBe(-1);
  });
});

describe('caches', () => {
  it('go once to the first unit there', () => {
    const s = game();
    const c = s.frontier!.caches.find((k) => k.kind === 'gold')!;
    const n = s.frontier!.caches.length;
    const gold = s.players[0].resources.gold;
    s.c.position[soldierOf(s, 0)] = { x: c.x, y: c.y };
    run(s, 2);
    expect(s.players[0].resources.gold).toBe(gold + 80);
    expect(s.frontier!.caches.length).toBe(n - 1);
  });
  it('wanderers join the finder', () => {
    const s = game();
    const c = s.frontier!.caches.find((k) => k.kind === 'wanderers')!;
    const before = s.entities.length;
    s.c.position[soldierOf(s, 0)] = { x: c.x, y: c.y };
    run(s, 1);
    expect(s.entities.length).toBe(before + 2);
  });
});

describe('decrees', () => {
  it('offer three choices for every era after the first, with unique ids', () => {
    expect(DECREES.slice(1).every((d) => d.length === 3)).toBe(true);
    const ids = DECREES.flat().map((d) => d.id);
    expect(new Set(ids).size).toBe(ids.length);
  });
  it('are offered per era reached, one choice each', () => {
    const s = game();
    expect(decreeOffer(s, 0)).toBeNull();
    s.players[0].era = 1;
    expect(decreeOffer(s, 0)).toBe(DECREES[1]);
    applyCommand(s, { type: 'decree', player: 0, ids: [], decree: 'reactor' }); // not on offer
    expect(s.players[0].decrees).toEqual([]);
    applyCommand(s, { type: 'decree', player: 0, ids: [], decree: 'masons' });
    applyCommand(s, { type: 'decree', player: 0, ids: [], decree: 'levy' }); // already chose
    expect(s.players[0].decrees).toEqual(['masons']);
    expect(decreeOffer(s, 0)).toBeNull();
  });
  it('toughen buildings and keep their health ratio', () => {
    const s = game();
    const cap = s.entities.find((id) => s.c.kind[id] === 'capital' && s.c.owner[id] === 0)!;
    s.players[0].era = 1;
    s.c.health[cap] = maxHpFor(s, cap) / 2;
    const before = maxHpFor(s, cap);
    applyCommand(s, { type: 'decree', player: 0, ids: [], decree: 'masons' });
    expect(maxHpFor(s, cap)).toBe(Math.round(before * 1.15));
    expect(s.c.health[cap] / maxHpFor(s, cap)).toBeCloseTo(0.5, 2);
  });
  it('a levy brings soldiers at once', () => {
    const s = game();
    s.players[0].era = 1;
    const n = s.entities.filter((id) => s.c.kind[id] === 'melee' && s.c.owner[id] === 0).length;
    applyCommand(s, { type: 'decree', player: 0, ids: [], decree: 'levy' });
    expect(s.entities.filter((id) => s.c.kind[id] === 'melee' && s.c.owner[id] === 0).length).toBe(n + 4);
  });
});

describe('computer player', () => {
  it('sends a party for a waystone and picks its decrees', () => {
    const s = createGame(3, 64, { ai: [false, true], frontier: true });
    s.frontier!.caches = [];
    for (let k = 0; k < 3; k++) spawn(s, 'melee', 1, 45 + k, 45);
    s.players[1].era = 1;
    for (let i = 0; i < 20 * 60 * 5 && !s.frontier!.stones.some((w) => w.owner === 1); i++) step(s, []);
    expect(s.frontier!.stones.some((w) => w.owner === 1)).toBe(true);
    expect(s.players[1].decrees).toHaveLength(1);
  });
});

describe('saves', () => {
  it('round-trip mid-claim and stay deterministic', () => {
    const a = createGame(5, 64, { ai: [true, true], frontier: true });
    for (let i = 0; i < 1200; i++) step(a, []);
    const b = deserialize(serialize(a));
    for (let i = 0; i < 1200; i++) {
      step(a, []);
      step(b, []);
    }
    expect(serialize(b)).toBe(serialize(a));
  });
  it('older saves without a frontier still load', () => {
    const s = createGame(5, 64, { ai: [false, true] });
    delete (s.players[0] as Partial<(typeof s.players)[0]>).decrees;
    delete (s.ai[1] as Partial<(typeof s.ai)[1]>).party;
    const n = normalizeState(s);
    expect(n.frontier).toBeUndefined();
    expect(n.players[0].decrees).toEqual([]);
    for (let i = 0; i < 200; i++) step(n, []);
  });
});
