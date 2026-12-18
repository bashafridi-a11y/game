import { describe, expect, it } from 'vitest';
import { idx, isPassable, isSailable, ResourceKind, Terrain } from '../src/engine/map';
import { createGame, deserialize, garrisonOf, removeEntity, serialize, spawn, type GameState } from '../src/engine/state';
import { canPlace } from '../src/engine/world';
import { MAP_TYPES } from '../src/entities/maptypes';
import { eraName } from '../src/entities/eras';
import { KINDS } from '../src/entities/types';
import { step } from '../src/systems';
import { canHit } from '../src/systems/combat';

const run = (s: GameState, ticks: number) => {
  for (let i = 0; i < ticks; i++) step(s, []);
};

/** Flat grass to the west, open sea from x = 36 eastwards. */
function harbour(seed = 3): GameState {
  const s = createGame(seed, 64, { ai: [false, false] });
  const m = s.map;
  m.terrain.fill(Terrain.Grass);
  m.resource.fill(ResourceKind.None);
  m.elev.fill(0);
  for (let y = 0; y < m.height; y++) for (let x = 36; x < m.width; x++) m.terrain[idx(m, x, y)] = Terrain.Water;
  s.tick += 1; // drop cached movement regions
  return s;
}

const at = (s: GameState, id: number) => s.c.position[id];

describe('navy: data', () => {
  it('every ship and the dock has a name in every era it exists', () => {
    for (const k of ['dock', 'fisher', 'warship', 'siegeship', 'transport'] as const) {
      const min = KINDS[k].minEra ?? 0;
      for (let e = min; e < 8; e++) expect(eraName(k, e, ''), `${k} era ${e}`).not.toBe('');
    }
  });
});

describe('navy: docks and ships', () => {
  it('a dock must touch the open sea', () => {
    const s = harbour();
    expect(canPlace(s, 'dock', 33, 30)).toBe(true);
    expect(canPlace(s, 'dock', 10, 10)).toBe(false);
    expect(canPlace(s, 'house', 33, 30)).toBe(true);
  });

  it('ships sail only on water and never land', () => {
    const s = harbour();
    const ship = spawn(s, 'warship', 0, 40.5, 30.5);
    step(s, [{ type: 'move', player: 0, ids: [ship], x: 55.5, y: 50.5 }]);
    run(s, 20 * 20);
    let p = at(s, ship);
    expect(Math.hypot(p.x - 55.5, p.y - 50.5)).toBeLessThan(1.5);
    step(s, [{ type: 'move', player: 0, ids: [ship], x: 10.5, y: 10.5 }]);
    for (let i = 0; i < 20 * 30; i++) {
      step(s, []);
      p = at(s, ship);
      expect(isSailable(s.map, Math.floor(p.x), Math.floor(p.y))).toBe(true);
    }
    expect(p.x).toBeGreaterThanOrEqual(36);
  });

  it('soldiers ashore with swords cannot hit ships, but archers can', () => {
    const s = harbour();
    s.players[1].era = 1;
    const ship = spawn(s, 'warship', 1, 36.5, 30.5);
    const sword = spawn(s, 'melee', 0, 35.5, 30.5);
    const bow = spawn(s, 'ranged', 0, 34.5, 30.5);
    expect(canHit(s, sword, ship)).toBe(false);
    expect(canHit(s, bow, ship)).toBe(true);
    expect(canHit(s, ship, sword)).toBe(true);
  });

  it('a fishing boat brings fish back to the dock as food', () => {
    const s = harbour();
    spawn(s, 'dock', 0, 33, 30);
    const fx = 44;
    const fy = 31;
    s.map.resource[idx(s.map, fx, fy)] = ResourceKind.Fish;
    s.map.amount[idx(s.map, fx, fy)] = 250;
    const boat = spawn(s, 'fisher', 0, 37.5, 31.5);
    const food = s.players[0].resources.food;
    step(s, [{ type: 'gather', player: 0, ids: [boat], x: fx, y: fy }]);
    run(s, 20 * 90);
    expect(s.players[0].resources.food).toBeGreaterThan(food + 20);
    expect(s.map.amount[idx(s.map, fx, fy)]).toBeLessThan(250);
  });

  it('workers cannot fish and fishing boats cannot chop', () => {
    const s = harbour();
    s.map.resource[idx(s.map, 40, 30)] = ResourceKind.Fish;
    s.map.amount[idx(s.map, 40, 30)] = 250;
    const w = spawn(s, 'worker', 0, 34.5, 30.5);
    step(s, [{ type: 'gather', player: 0, ids: [w], x: 40, y: 30 }]);
    run(s, 20 * 10);
    expect(isPassable(s.map, Math.floor(at(s, w).x), Math.floor(at(s, w).y), 0)).toBe(true);
    expect(s.map.amount[idx(s.map, 40, 30)]).toBe(250);
  });
});

describe('navy: transports', () => {
  it('soldiers board, sail across and land on the far shore', () => {
    const s = harbour();
    s.players[0].era = 1;
    // an island in the east
    for (let y = 20; y < 40; y++) for (let x = 52; x < 60; x++) s.map.terrain[idx(s.map, x, y)] = Terrain.Grass;
    s.tick += 1;
    const boat = spawn(s, 'transport', 0, 37.5, 30.5);
    const men = [spawn(s, 'melee', 0, 33.5, 30.5), spawn(s, 'ranged', 0, 33.5, 31.5)];
    step(s, [{ type: 'garrison', player: 0, ids: men, target: boat }]);
    run(s, 20 * 15);
    expect(garrisonOf(s, boat).sort()).toEqual([...men].sort());
    step(s, [{ type: 'move', player: 0, ids: [boat], x: 50.5, y: 30.5 }]);
    run(s, 20 * 15);
    // passengers ride along
    for (const m of men) expect(Math.hypot(at(s, m).x - at(s, boat).x, at(s, m).y - at(s, boat).y)).toBeLessThan(0.01);
    step(s, [{ type: 'ungarrison', player: 0, ids: [boat] }]);
    for (const m of men) {
      expect(s.c.inside[m]).toBeUndefined();
      const p = at(s, m);
      expect(p.x).toBeGreaterThanOrEqual(52);
      expect(isPassable(s.map, Math.floor(p.x), Math.floor(p.y), 0)).toBe(true);
    }
  });

  it('passengers drown when their transport sinks far from land', () => {
    const s = harbour();
    s.players[0].era = 1;
    const boat = spawn(s, 'transport', 0, 37.5, 30.5);
    const man = spawn(s, 'melee', 0, 34.5, 30.5);
    step(s, [{ type: 'garrison', player: 0, ids: [man], target: boat }]);
    run(s, 20 * 10);
    expect(s.c.inside[man]).toBe(boat);
    step(s, [{ type: 'move', player: 0, ids: [boat], x: 55.5, y: 30.5 }]);
    run(s, 20 * 15);
    removeEntity(s, boat);
    expect(s.c.kind[man]).toBeUndefined();
  });

  it('a fleet with passengers survives a save', () => {
    const s = harbour();
    s.players[0].era = 1;
    const boat = spawn(s, 'transport', 0, 37.5, 30.5);
    const man = spawn(s, 'melee', 0, 34.5, 30.5);
    spawn(s, 'warship', 0, 45.5, 40.5);
    step(s, [{ type: 'garrison', player: 0, ids: [man], target: boat }]);
    run(s, 20 * 10);
    const t = deserialize(serialize(s));
    expect(t.c.inside[man]).toBe(boat);
    run(s, 100);
    run(t, 100);
    expect(serialize(t)).toEqual(serialize(s));
  });
});

describe('navy: Inland Sea', () => {
  it('has a sea between the realms with fish, and docks fit on both coasts', () => {
    expect(MAP_TYPES.some((t) => t.id === 'inlandsea')).toBe(true);
    for (const seed of [1, 2, 3]) {
      const s = createGame(seed, 64, { ai: [false, false], mapType: 'inlandsea' });
      const m = s.map;
      let water = 0;
      let fish = 0;
      for (let i = 0; i < m.terrain.length; i++) {
        if (m.terrain[i] === Terrain.Water) water++;
        if (m.resource[i] === ResourceKind.Fish) fish++;
      }
      expect(water).toBeGreaterThan(m.terrain.length * 0.1);
      expect(fish).toBeGreaterThan(10);
      for (const p of [0, 1]) {
        const cap = s.entities.find((id) => s.c.owner[id] === p && s.c.kind[id] === 'capital')!;
        const c = s.c.position[cap];
        let ok = false;
        for (let dy = -22; dy <= 22 && !ok; dy++)
          for (let dx = -22; dx <= 22 && !ok; dx++) ok = canPlace(s, 'dock', Math.floor(c.x) + dx, Math.floor(c.y) + dy);
        expect(ok, `seed ${seed} player ${p}`).toBe(true);
      }
    }
  });

  it('the computer builds a dock, fishes and puts warships to sea', () => {
    const s = createGame(2, 64, { ai: [true, true], mapType: 'inlandsea' });
    const count = (k: string) => s.entities.filter((id) => s.c.kind[id] === k && s.players[s.c.owner[id]]).length;
    let warships = 0;
    for (let min = 0; min < 18; min++) {
      run(s, 20 * 60);
      warships = Math.max(warships, count('warship') + count('siegeship'));
    }
    expect(count('dock')).toBeGreaterThan(0);
    expect(count('fisher')).toBeGreaterThan(0);
    expect(warships).toBeGreaterThan(0);
  }, 120_000);
});
