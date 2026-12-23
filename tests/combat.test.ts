import { describe, expect, it } from 'vitest';
import { ResourceKind, Terrain } from '../src/engine/map';
import { createGame, serialize, spawn, type GameState } from '../src/engine/state';
import { step } from '../src/systems';

const run = (s: GameState, ticks: number) => {
  for (let i = 0; i < ticks; i++) step(s, []);
};

function arena(): GameState {
  const s = createGame(3, 64, { ai: [false, false] });
  s.map.terrain.fill(Terrain.Grass);
  s.map.resource.fill(ResourceKind.None);
  return s;
}

describe('combat', () => {
  it('soldiers ordered to attack kill their target', () => {
    const s = arena();
    const a = spawn(s, 'melee', 0, 30.5, 30.5);
    const b = spawn(s, 'worker', 1, 34.5, 30.5);
    step(s, [{ type: 'attack', player: 0, ids: [a], target: b }]);
    run(s, 20 * 20);
    expect(s.c.kind[b]).toBeUndefined();
    expect(s.c.kind[a]).toBe('melee');
  });

  it('idle soldiers engage enemies that come into sight', () => {
    const s = arena();
    const a = spawn(s, 'ranged', 0, 30.5, 30.5);
    const b = spawn(s, 'melee', 1, 35.5, 30.5);
    run(s, 20 * 30);
    // One of them must have died; both fought.
    expect(s.c.kind[a] === undefined || s.c.kind[b] === undefined).toBe(true);
  });

  it('idle soldiers come to defend a building under attack beyond their sight', () => {
    const s = arena();
    const tower = spawn(s, 'house', 0, 30, 30);
    const guard = spawn(s, 'melee', 0, 31, 40);
    const foe = spawn(s, 'melee', 1, 31, 29.4);
    step(s, [{ type: 'attack', player: 1, ids: [foe], target: tower }]);
    run(s, 20 * 3);
    expect(s.c.combat[guard].target).toBe(foe);
    // A soldier under orders to march keeps marching.
    const marcher = spawn(s, 'melee', 0, 38, 36);
    step(s, [{ type: 'move', player: 0, ids: [marcher], x: 55, y: 50 }]);
    run(s, 20 * 2);
    expect(s.c.combat[marcher].target).toBe(0);
  });

  it('a capital shoots enemies in range', () => {
    const s = arena();
    const cap = s.entities.find((id) => s.c.owner[id] === 0 && s.c.kind[id] === 'capital')!;
    const p = s.c.position[cap];
    const intruder = spawn(s, 'worker', 1, p.x + 5.5, p.y + 1.5);
    run(s, 20 * 30);
    expect(s.c.kind[intruder]).toBeUndefined();
  });

  it('attack-move fights along the way', () => {
    const s = arena();
    const army = [spawn(s, 'melee', 0, 20.5, 30.5), spawn(s, 'melee', 0, 20.5, 31.5), spawn(s, 'melee', 0, 20.5, 32.5)];
    const foe = spawn(s, 'worker', 1, 30.5, 31.5);
    step(s, [{ type: 'attackMove', player: 0, ids: army, x: 40, y: 31 }]);
    run(s, 20 * 25);
    expect(s.c.kind[foe]).toBeUndefined();
  });
});

describe('fog of war', () => {
  it('starts unexplored away from the base and remembers explored ground', () => {
    const s = createGame(1337, 64, { ai: [false, false] });
    // Open, flat ground so the walk doesn't depend on the generated layout.
    s.map.terrain.fill(0);
    s.map.elev.fill(0);
    s.map.resource.fill(0);
    const f = s.fog[0];
    expect(f[14 * 64 + 14]).toBe(2);
    expect(f[50 * 64 + 50]).toBe(0);
    const w = s.entities.find((id) => s.c.owner[id] === 0 && s.c.kind[id] === 'worker')!;
    step(s, [{ type: 'move', player: 0, ids: [w], x: 24.5, y: 26.5 }]);
    run(s, 20 * 12);
    expect(f[26 * 64 + 24]).toBe(2);
    step(s, [{ type: 'move', player: 0, ids: [w], x: 16.5, y: 17.5 }]);
    run(s, 20 * 12);
    expect(f[28 * 64 + 26]).toBe(1);
  });
});

describe('computer opponent', () => {
  it('builds an economy and an army, deterministically', () => {
    const play = () => {
      const s = createGame(1337, 64, { ai: [true, true] });
      run(s, 20 * 60 * 6);
      return s;
    };
    const a = play();
    for (const p of [0, 1]) {
      const own = a.entities.filter((id) => a.c.owner[id] === p);
      const count = (k: string) => own.filter((id) => a.c.kind[id] === k).length;
      expect(count('worker')).toBeGreaterThanOrEqual(10);
      expect(count('house')).toBeGreaterThanOrEqual(1);
      expect(count('barracks')).toBeGreaterThanOrEqual(1);
      expect(['melee', 'ranged', 'cavalry', 'siege', 'unique', 'hero', 'healer'].reduce((n, k) => n + count(k), 0)).toBeGreaterThanOrEqual(3);
    }
    expect(serialize(a)).toBe(serialize(play()));
  }, 60000);
});
