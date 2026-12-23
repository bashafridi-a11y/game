import { describe, expect, it } from 'vitest';
import { createGame, deserialize, removeEntity, serialize, spawn, type EntityId, type GameState } from '../src/engine/state';
import { maxHpFor } from '../src/engine/stats';
import { idx } from '../src/engine/map';
import { bayCount } from '../src/entities/airport';
import { KINDS, type EntityKind } from '../src/entities/types';
import { normalizeState } from '../src/save/format';
import { step } from '../src/systems';
import { bayAt, baysFree } from '../src/systems/airport';
import { canHit } from '../src/systems/combat';
import { loose } from '../src/systems/shots';
import { blockReason } from '../src/systems/production';

/** Two capitals, plenty of houses' worth of room, and an airport for player 0 at (x, y). */
function base(era = 6, x = 28, y = 28): { s: GameState; field: EntityId } {
  const s = createGame(7, 64, { ai: [false, false] });
  for (const id of [...s.entities]) if (s.c.kind[id] !== 'capital') removeEntity(s, id);
  for (const id of s.entities) delete s.c.combat[id];
  for (const p of s.players) {
    p.era = era;
    p.resources = { food: 9999, wood: 9999, gold: 9999, stone: 9999 };
  }
  for (let i = 0; i < 6; i++) spawn(s, 'house', 0, 2 + i * 2, 60);
  return { s, field: spawn(s, 'airfield', 0, x, y) };
}
function run(s: GameState, n: number, until?: () => boolean): number {
  for (let i = 0; i < n; i++) {
    if (until?.()) return i;
    step(s, []);
  }
  return n;
}
function train(s: GameState, field: EntityId, item: 'fighter' | 'bomber' | 'aircraft'): EntityId {
  const before = new Set(s.entities);
  step(s, [{ type: 'train', player: 0, ids: [field], item }]);
  run(s, 20 * 60, () => s.entities.some((id) => !before.has(id)));
  return s.entities.find((id) => !before.has(id))!;
}
const parked = (s: GameState, id: EntityId) => s.c.berth[id]?.phase === 'parked';
/** A house that will not shoot back, with a given share of a real one's health. */
function mark(s: GameState, x: number, y: number, hp = 60): EntityId {
  const t = spawn(s, 'house', 1, x, y);
  s.c.health[t] = hp;
  return t;
}

describe('the airport', () => {
  it('has 4 bays in the Industrial, 6 in the Modern and 8 in the Nuclear Era, each with its own aircraft', () => {
    for (const era of [5, 6, 7]) {
      const { s, field } = base(era);
      for (let i = 0; i < bayCount(era); i++) expect(parked(s, train(s, field, 'fighter'))).toBe(true);
      expect(blockReason(s, field, 'fighter')).toMatch(/bay/);
      const spots = new Set(s.entities.filter((id) => s.c.kind[id] === 'fighter').map((id) => `${s.c.position[id].x},${s.c.position[id].y}`));
      expect(spots.size).toBe([4, 6, 8][era - 5]);
    }
  }, 30_000);

  it('counts aircraft still in the queue, and frees the bay of one that is lost', () => {
    const { s, field } = base(5);
    step(s, Array.from({ length: 5 }, () => ({ type: 'train' as const, player: 0, ids: [field], item: 'fighter' as const })));
    expect(s.c.production[field].queue.length).toBe(4);
    expect(baysFree(s, field)).toBe(0);
    s.c.production[field].queue = [];
    const f = train(s, field, 'fighter');
    expect(baysFree(s, field)).toBe(3);
    removeEntity(s, f);
    expect(baysFree(s, field)).toBe(4);
  });

  for (const kind of ['fighter', 'bomber', 'aircraft'] as const) {
    it(`a ${kind} takes off, attacks, and comes back to its own bay`, () => {
      const { s, field } = base();
      const a = train(s, field, kind);
      const home = bayAt(s, field, s.c.berth[a].bay);
      const t = mark(s, 48, 30);
      step(s, [{ type: 'attack', player: 0, ids: [a], target: t }]);
      let far = 0;
      run(s, 20 * 90, () => {
        far = Math.max(far, Math.hypot(s.c.position[a].x - home.x, s.c.position[a].y - home.y));
        return s.c.kind[t] === undefined;
      });
      expect(s.c.kind[t]).toBeUndefined();
      expect(far).toBeGreaterThan(12);
      const ticks = run(s, 20 * 60, () => parked(s, a));
      expect(ticks).toBeLessThan(20 * 30);
      run(s, 40);
      expect(s.c.position[a]).toEqual({ x: home.x, y: home.y });
      expect(s.c.berth[a].alt).toBe(0);
    });
  }

  it('a whole wing goes out and comes back, wherever the airport and the target are', () => {
    for (const [x, y, tx, ty] of [[28, 28, 50, 45], [1, 30, 20, 30], [58, 20, 40, 10], [30, 1, 30, 20], [25, 58, 8, 40]]) {
      const { s, field } = base(7, x, y);
      const wing: EntityId[] = [];
      for (let i = 0; i < 8; i++) wing.push(train(s, field, (['fighter', 'bomber', 'aircraft'] as const)[i % 3]));
      const t = mark(s, tx, ty, 900);
      step(s, [{ type: 'attack', player: 0, ids: wing, target: t }]);
      run(s, 20 * 90, () => s.c.kind[t] === undefined);
      expect(s.c.kind[t], `target at ${tx},${ty}`).toBeUndefined();
      run(s, 20 * 60, () => wing.every((id) => parked(s, id)));
      expect(wing.map((id) => s.c.berth[id].phase), `airport at ${x},${y}`).toEqual(wing.map(() => 'parked'));
    }
  }, 60_000);

  it('moves smoothly: no jumps between flying, landing, taxiing and parking', () => {
    const { s, field } = base();
    const f = train(s, field, 'fighter');
    const t = mark(s, 45, 40);
    step(s, [{ type: 'attack', player: 0, ids: [f], target: t }]);
    let p = { ...s.c.position[f] };
    let alt = s.c.berth[f].alt;
    for (let i = 0; i < 20 * 60; i++) {
      step(s, []);
      const q = s.c.position[f];
      expect(Math.hypot(q.x - p.x, q.y - p.y)).toBeLessThan(0.5);
      expect(Math.abs(s.c.berth[f].alt - alt)).toBeLessThan(0.12);
      p = { ...q };
      alt = s.c.berth[f].alt;
    }
    expect(parked(s, f)).toBe(true);
  });

  it('breaks off when its target is gone, even with more of the enemy in sight', () => {
    const { s, field } = base();
    const b = train(s, field, 'bomber');
    const [t, other] = [mark(s, 48, 28), mark(s, 48, 32, 5000)];
    step(s, [{ type: 'attack', player: 0, ids: [b], target: t }]);
    run(s, 20 * 90, () => s.c.kind[t] === undefined);
    run(s, 20 * 30, () => parked(s, b));
    expect(parked(s, b)).toBe(true);
    expect(s.c.kind[other]).toBe('house');
  });

  it('sent to a spot it patrols there; a right-click on the airport calls it home', () => {
    const { s, field } = base();
    const f = train(s, field, 'fighter');
    step(s, [{ type: 'move', player: 0, ids: [f], x: 45, y: 12 }]);
    run(s, 20 * 40);
    expect(Math.hypot(s.c.position[f].x - 45, s.c.position[f].y - 12)).toBeLessThan(4);
    step(s, [{ type: 'base', player: 0, ids: [f], target: field }]);
    run(s, 20 * 30, () => parked(s, f));
    expect(parked(s, f)).toBe(true);
  });

  it('aircraft in their bays go up against enemies in sight, are mended, and only the airport can be hit', () => {
    const { s, field } = base();
    const f = train(s, field, 'fighter');
    const foe = spawn(s, 'aircraft', 1, 50, 50);
    expect(canHit(s, foe, f)).toBe(false);
    expect(canHit(s, foe, field)).toBe(true);
    removeEntity(s, foe);
    s.c.health[f] = 10;
    run(s, 20 * 20);
    expect(s.c.health[f]).toBe(maxHpFor(s, f));
    const near = spawn(s, 'drone', 1, 36, 32);
    run(s, 20 * 30, () => s.c.kind[near] === undefined);
    expect(s.c.kind[near]).toBeUndefined();
    run(s, 20 * 30, () => parked(s, f));
    expect(parked(s, f)).toBe(true);
  });

  it('when the airport falls they stay up, and move into the next one', () => {
    const { s, field } = base();
    const wing = (['fighter', 'aircraft'] as EntityKind[]).map((k) => train(s, field, k as 'fighter'));
    removeEntity(s, field);
    run(s, 100);
    for (const id of wing) {
      expect(s.c.base[id]).toBeUndefined();
      expect(s.c.berth[id].alt).toBe(1);
    }
    const next = spawn(s, 'airfield', 0, 40, 20);
    run(s, 20 * 40, () => wing.every((id) => parked(s, id)));
    for (const id of wing) expect([s.c.base[id], s.c.berth[id].phase]).toEqual([next, 'parked']);
  });

  it('saves and loads in the middle of a sortie', () => {
    const { s, field } = base();
    const wing = [train(s, field, 'fighter'), train(s, field, 'bomber'), train(s, field, 'aircraft')];
    const t = mark(s, 44, 40);
    step(s, [{ type: 'attack', player: 0, ids: wing, target: t }]);
    for (let i = 0; i < 6; i++) {
      run(s, 90);
      const copy = normalizeState(deserialize(serialize(s)));
      const twin = deserialize(serialize(s));
      run(copy, 60);
      run(twin, 60);
      expect(serialize(copy)).toBe(serialize(twin));
    }
  });

  it('an older save gets the larger airport, without covering its neighbours', () => {
    const { s, field } = base();
    // As it was: three tiles wide, with a house right beside it and an aircraft circling.
    for (let i = 0; i < s.map.occupant.length; i++) if (s.map.occupant[i] === field) s.map.occupant[i] = 0;
    for (let y = 28; y < 31; y++) for (let x = 28; x < 31; x++) s.map.occupant[idx(s.map, x, y)] = field;
    const house = spawn(s, 'house', 0, 31, 28);
    const f = spawn(s, 'fighter', 0, 30, 34);
    const raw = JSON.parse(serialize(s));
    delete raw.c.berth;
    delete raw.c.runway;
    const old = normalizeState(deserialize(JSON.stringify(raw)));
    const n = old.map.occupant.filter((v) => v === field).length;
    expect(n).toBe(KINDS.airfield.size ** 2);
    expect(old.map.occupant.filter((v) => v === house).length).toBe(4);
    run(old, 20 * 40, () => parked(old, f));
    expect(parked(old, f)).toBe(true);
  });

  it('a shell still in the air does not hurt an aircraft that has landed meanwhile', () => {
    const { s, field } = base();
    const f = train(s, field, 'fighter');
    const gun = spawn(s, 'flak', 1, 40, 28);
    const hp = s.c.health[f];
    loose(s, gun, f, 500, { blast: 2 });
    run(s, 40);
    expect(s.shots.length).toBe(0);
    expect(s.c.health[f]).toBe(hp);
  });
});
