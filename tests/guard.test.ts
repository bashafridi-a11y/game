import { describe, expect, it } from 'vitest';
import type { Command } from '../src/engine/commands';
import { ResourceKind, Terrain, idx } from '../src/engine/map';
import { alive, createGame, deserialize, serialize, spawn, type EntityId, type GameState } from '../src/engine/state';
import { distToEntity } from '../src/engine/world';
import { KINDS, type EntityKind } from '../src/entities/types';
import { step } from '../src/systems';
import { GUARD_LEASH, canGuard, guardsOf } from '../src/systems/guard';

const run = (s: GameState, seconds: number) => {
  for (let i = 0; i < seconds * 20; i++) step(s, []);
};

function arena(): GameState {
  const s = createGame(3, 64, { ai: [false, false] });
  s.map.terrain.fill(Terrain.Grass);
  s.map.resource.fill(ResourceKind.None);
  s.map.elev.fill(0);
  return s;
}

const guard = (ids: EntityId[], target: EntityId, x = 0, y = 0): Command => ({ type: 'guard', player: 0, ids, target, x, y });
const at = (s: GameState, id: EntityId) => s.c.position[id];
const off = (s: GameState, id: EntityId, x: number, y: number) => Math.hypot(at(s, id).x - x, at(s, id).y - y);
/** An enemy that takes a long time to kill and does no harm. */
const dummy = (s: GameState, x: number, y: number, kind: EntityKind = 'worker') => {
  const id = spawn(s, kind, 1, x, y);
  s.c.health[id] = 1e6;
  return id;
};

const ARMY: EntityKind[] = ['melee', 'ranged', 'cavalry', 'siege', 'tank', 'aircraft', 'healer', 'unique', 'hero'];

describe('guard: every kind of troop', () => {
  it.each(ARMY)('%s takes a post at a place, a building and a machine', (kind) => {
    const slack = KINDS[kind].flying ? 4 : 1;
    const s = arena();
    const u = spawn(s, kind, 0, 24.5, 30.5);
    expect(canGuard(s, u)).toBe(true);
    step(s, [guard([u], 0, 32.5, 30.5)]);
    run(s, 14);
    expect(off(s, u, 32.5, 30.5)).toBeLessThan(slack);

    const house = spawn(s, 'house', 0, 40, 29);
    step(s, [guard([u], house)]);
    run(s, 14);
    expect(distToEntity(s, at(s, u).x, at(s, u).y, house)).toBeLessThan(2 + slack);

    const gun = spawn(s, 'siege', 0, 46.5, 40.5);
    step(s, [guard([u], gun)]);
    run(s, 20);
    expect(off(s, u, 46.5, 40.5)).toBeLessThan(2 + slack);
  });

  it('ships guard a ship, a dock on the shore and a stretch of sea', () => {
    const s = arena();
    for (let y = 0; y < 64; y++) for (let x = 32; x < 64; x++) s.map.terrain[idx(s.map, x, y)] = Terrain.Water;
    const ship = spawn(s, 'warship', 0, 40.5, 20.5);
    step(s, [guard([ship], 0, 50.5, 20.5)]);
    run(s, 10);
    expect(off(s, ship, 50.5, 20.5)).toBeLessThan(1);
    const tower = spawn(s, 'tower', 0, 29, 30);
    step(s, [guard([ship], tower)]);
    run(s, 20);
    expect(distToEntity(s, at(s, ship).x, at(s, ship).y, tower)).toBeLessThan(5);
    const boat = spawn(s, 'transport', 0, 45.5, 40.5);
    step(s, [guard([ship], boat)]);
    run(s, 20);
    expect(off(s, ship, 45.5, 40.5)).toBeLessThan(3);
  });

  it('workers and buildings do not stand guard, and nobody guards the enemy', () => {
    const s = arena();
    const w = spawn(s, 'worker', 0, 30.5, 30.5);
    const m = spawn(s, 'melee', 0, 30.5, 32.5);
    const tower = spawn(s, 'tower', 0, 20, 20);
    const foe = dummy(s, 50.5, 50.5);
    step(s, [guard([w, tower], 0, 40, 40), guard([m], foe)]);
    expect(s.c.guard).toEqual({});
  });
});

describe('guard: duty', () => {
  it('spreads a company round a building, each on a post of its own', () => {
    const s = arena();
    const b = spawn(s, 'castle', 0, 30, 30);
    const ids = Array.from({ length: 12 }, (_, i) => spawn(s, i % 2 ? 'melee' : 'ranged', 0, 20.5 + (i % 4), 30.5 + Math.floor(i / 4)));
    step(s, [guard(ids, b)]);
    run(s, 25);
    for (const id of ids) expect(distToEntity(s, at(s, id).x, at(s, id).y, b)).toBeLessThan(3);
    for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) expect(ids.some((id) => (at(s, id).x - 32) * dx + (at(s, id).y - 32) * dy > 2)).toBe(true);
    for (const a of ids) for (const c of ids) if (a < c) expect(off(s, a, at(s, c).x, at(s, c).y)).toBeGreaterThan(0.8);
    expect(guardsOf(s, b).length).toBe(12);
  });

  it('fights an enemy who comes near, then goes back to its post', () => {
    const s = arena();
    const m = spawn(s, 'cavalry', 0, 30.5, 30.5);
    step(s, [guard([m], 0, 30.5, 30.5)]);
    const foe = spawn(s, 'worker', 1, 36.5, 30.5);
    let far = 0;
    for (let i = 0; i < 20 * 25; i++) {
      step(s, []);
      far = Math.max(far, off(s, m, 30.5, 30.5));
    }
    expect(alive(s, foe)).toBe(false);
    expect(far).toBeGreaterThan(3);
    expect(off(s, m, 30.5, 30.5)).toBeLessThan(1);
    expect(s.c.guard[m]).toBeDefined();
  });

  it('is not lured away: gives up the chase and returns', () => {
    const s = arena();
    const m = spawn(s, 'cavalry', 0, 20.5, 30.5);
    step(s, [guard([m], 0, 20.5, 30.5)]);
    const bait = dummy(s, 26.5, 30.5);
    step(s, [{ type: 'move', player: 1, ids: [bait], x: 60.5, y: 30.5 }]);
    let far = 0;
    for (let i = 0; i < 20 * 40; i++) {
      step(s, []);
      far = Math.max(far, off(s, m, 20.5, 30.5));
    }
    expect(far).toBeLessThan(GUARD_LEASH + 1.5);
    expect(off(s, m, 20.5, 30.5)).toBeLessThan(1);
  });

  it('answers whoever strikes what it guards, even from out of sight', () => {
    const s = arena();
    const b = spawn(s, 'castle', 0, 30, 30);
    s.c.construction[b] = 0.5; // it cannot defend itself yet
    const m = spawn(s, 'melee', 0, 28.5, 32.5);
    step(s, [guard([m], b)]);
    run(s, 3);
    const gun = spawn(s, 'siege', 1, 43.5, 32.5);
    s.c.health[gun] = 1e6;
    step(s, [{ type: 'attack', player: 1, ids: [gun], target: b }]);
    run(s, 6);
    expect(s.c.combat[m].target).toBe(gun);
  });

  it('leaves the fights of others alone', () => {
    const s = arena();
    const m = spawn(s, 'ranged', 0, 20.5, 20.5);
    step(s, [guard([m], 0, 20.5, 20.5)]);
    const house = spawn(s, 'house', 0, 38, 20);
    const foe = dummy(s, 41.5, 20.5, 'melee');
    step(s, [{ type: 'attack', player: 1, ids: [foe], target: house }]);
    run(s, 10);
    expect(off(s, m, 20.5, 20.5)).toBeLessThan(1);
  });

  it('escorts a cannon on the move and fights off a raider on the way', () => {
    const s = arena();
    const gun = spawn(s, 'siege', 0, 12.5, 30.5);
    const escort = [spawn(s, 'melee', 0, 11.5, 31.5), spawn(s, 'cavalry', 0, 11.5, 29.5), spawn(s, 'tank', 0, 10.5, 30.5)];
    step(s, [guard(escort, gun)]);
    step(s, [{ type: 'move', player: 0, ids: [gun], x: 42.5, y: 30.5 }]);
    run(s, 10);
    for (const id of escort) expect(off(s, id, at(s, gun).x, at(s, gun).y)).toBeLessThan(4);
    const raider = spawn(s, 'melee', 1, at(s, gun).x + 5, 33.5);
    run(s, 30);
    expect(alive(s, raider)).toBe(false);
    expect(alive(s, gun)).toBe(true);
    expect(off(s, gun, 42.5, 30.5)).toBeLessThan(1);
    for (const id of escort) expect(off(s, id, 42.5, 30.5)).toBeLessThan(3);
  });

  it('holds the spot when what it guards is lost', () => {
    const s = arena();
    const gun = spawn(s, 'siege', 0, 30.5, 30.5);
    const m = spawn(s, 'melee', 0, 28.5, 30.5);
    step(s, [guard([m], gun)]);
    run(s, 2);
    s.c.health[gun] = 1;
    const foe = spawn(s, 'ranged', 1, 34.5, 30.5);
    step(s, [{ type: 'attack', player: 1, ids: [foe], target: gun }]);
    run(s, 25);
    expect(alive(s, gun)).toBe(false);
    expect(alive(s, foe)).toBe(false);
    expect(s.c.guard[m].target).toBe(0);
    expect(off(s, m, 30.5, 30.5)).toBeLessThan(3);
  });

  it('healers guard too: they mend the wounded near their charge only', () => {
    const s = arena();
    const gun = spawn(s, 'siege', 0, 30.5, 30.5);
    const h = spawn(s, 'healer', 0, 29.5, 30.5);
    step(s, [guard([h], gun)]);
    s.c.health[gun] = 20;
    run(s, 10);
    expect(s.c.health[gun]).toBeGreaterThan(30);
    expect(off(s, h, 30.5, 30.5)).toBeLessThan(4.5);
  });

  it('any other order ends the watch; two units never guard each other', () => {
    const s = arena();
    const a = spawn(s, 'melee', 0, 30.5, 30.5);
    const b = spawn(s, 'siege', 0, 32.5, 30.5);
    step(s, [guard([a, b], b)]);
    expect(Object.keys(s.c.guard)).toEqual([String(a)]);
    step(s, [guard([b], a)]);
    expect(Object.keys(s.c.guard)).toEqual([String(b)]);
    step(s, [{ type: 'stop', player: 0, ids: [b] }]);
    expect(s.c.guard).toEqual({});
    step(s, [guard([a], b), { type: 'move', player: 0, ids: [a], x: 20, y: 20 }]);
    expect(s.c.guard).toEqual({});
  });

  it('survives save and load, tick for tick', () => {
    const s = arena();
    const b = spawn(s, 'house', 0, 30, 30);
    const ids = [spawn(s, 'melee', 0, 20.5, 30.5), spawn(s, 'aircraft', 0, 20.5, 33.5)];
    step(s, [guard(ids, b)]);
    run(s, 2);
    const t = deserialize(serialize(s));
    run(s, 5);
    run(t, 5);
    expect(serialize(t)).toEqual(serialize(s));
  });
});

describe('guard: escort pace', () => {
  it('walks in step with a slow cannon instead of stopping and starting', () => {
    const s = arena();
    const gun = spawn(s, 'siege', 0, 12.5, 30.5);
    const escort = (['melee', 'cavalry', 'tank', 'ranged', 'hero'] as EntityKind[]).map((k, i) => spawn(s, k, 0, 10.5, 28.5 + i));
    step(s, [guard(escort, gun)]);
    run(s, 5);
    step(s, [{ type: 'move', player: 0, ids: [gun], x: 50.5, y: 40.5 }]);
    let stops = 0;
    const was = new Map(escort.map((id) => [id, true]));
    while (s.c.mover[gun]) {
      const before = escort.map((id) => ({ ...at(s, id) }));
      step(s, []);
      escort.forEach((id, i) => {
        const still = off(s, id, before[i].x, before[i].y) < 0.01;
        if (still && !was.get(id)) stops++;
        was.set(id, still);
      });
    }
    expect(stops).toBeLessThanOrEqual(escort.length);
    for (const id of escort) expect(off(s, id, at(s, gun).x, at(s, gun).y)).toBeLessThan(3.5);
  });
});
