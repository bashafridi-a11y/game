import { describe, expect, it } from 'vitest';
import { idx, isPassable, ResourceKind, Terrain } from '../src/engine/map';
import { createGame, deserialize, garrisonOf, removeEntity, serialize, spawn, type GameState } from '../src/engine/state';
import { FORD_SPEED, speedFor } from '../src/engine/stats';
import { MAP_TYPES } from '../src/entities/maptypes';
import { step } from '../src/systems';
import { garrisonBoost, hitDamage, HIGH_GROUND } from '../src/systems/combat';
import { canReach } from '../src/engine/world';

const run = (s: GameState, ticks: number) => {
  for (let i = 0; i < ticks; i++) step(s, []);
};

function flat(seed = 5): GameState {
  const s = createGame(seed, 64, { ai: [false, false] });
  s.map.terrain.fill(Terrain.Grass);
  s.map.resource.fill(ResourceKind.None);
  s.map.elev.fill(0);
  return s;
}

const capitalOf = (s: GameState, p: number) => s.entities.find((id) => s.c.owner[id] === p && s.c.kind[id] === 'capital')!;

/** Tiles reachable on foot from (x, y), ignoring buildings. */
function reach(s: GameState, x: number, y: number): Uint8Array {
  const m = s.map;
  const seen = new Uint8Array(m.width * m.height);
  const open = (i: number) => {
    const t = m.terrain[i];
    return t !== Terrain.Water && t !== Terrain.Cliff;
  };
  const q = [idx(m, x, y)];
  seen[q[0]] = 1;
  while (q.length) {
    const i = q.pop()!;
    const cx = i % m.width;
    const cy = (i / m.width) | 0;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = cx + dx;
      const ny = cy + dy;
      if (nx < 0 || ny < 0 || nx >= m.width || ny >= m.height) continue;
      const j = idx(m, nx, ny);
      if (seen[j] || !open(j)) continue;
      seen[j] = 1;
      q.push(j);
    }
  }
  return seen;
}

describe('map types', () => {
  for (const t of MAP_TYPES) {
    it(`${t.id}: deterministic, and every open tile is reachable from both starts`, () => {
      for (const seed of [7, 1337]) {
        const a = createGame(seed, 64, { ai: [false, false], mapType: t.id });
        const b = createGame(seed, 64, { ai: [false, false], mapType: t.id });
        expect(Array.from(a.map.terrain)).toEqual(Array.from(b.map.terrain));
        expect(Array.from(a.map.elev)).toEqual(Array.from(b.map.elev));
        const c0 = a.c.position[capitalOf(a, 0)];
        const c1 = a.c.position[capitalOf(a, 1)];
        const seen = reach(a, c0.x, c0.y);
        expect(seen[idx(a.map, c1.x, c1.y)]).toBe(1);
        let stranded = 0;
        for (let i = 0; i < seen.length; i++) {
          const ter = a.map.terrain[i];
          if (ter !== Terrain.Water && ter !== Terrain.Cliff && !seen[i]) stranded++;
        }
        expect(stranded).toBe(0);
      }
    });
  }

  it('forests never seal a start off: the capitals can always walk to each other', () => {
    for (const t of MAP_TYPES)
      for (let seed = 1; seed <= 12; seed++) {
        const s = createGame(seed, 64, { ai: [false, false], mapType: t.id });
        const a = s.c.position[capitalOf(s, 0)];
        const b = s.c.position[capitalOf(s, 1)];
        expect(canReach(s, 0, a.x + 1.5, a.y + 3.5, b.x, b.y, b.x + 3, b.y + 3), `${t.id} seed ${seed}`).toBe(true);
      }
  });

  it('rivers get bridges and fords', () => {
    const s = createGame(7, 64, { ai: [false, false], mapType: 'riverlands' });
    expect(s.map.terrain.includes(Terrain.Bridge)).toBe(true);
    expect(s.map.terrain.includes(Terrain.Ford)).toBe(true);
  });

  it('highlands have cliffs and raised ground', () => {
    const s = createGame(7, 64, { ai: [false, false], mapType: 'highlands' });
    expect(s.map.terrain.includes(Terrain.Cliff)).toBe(true);
    expect(Math.max(...s.map.elev)).toBeGreaterThanOrEqual(2);
  });

  it('round-trips the new map layers through serialize', () => {
    const s = createGame(9, 64, { ai: [true, true], mapType: 'fourwinds' });
    run(s, 100);
    const back = deserialize(serialize(s));
    expect(serialize(back)).toBe(serialize(s));
    expect(Array.from(back.map.biome)).toEqual(Array.from(s.map.biome));
  });
});

describe('walls and gates', () => {
  it('a gate lets its owner through and blocks everyone else', () => {
    const s = flat();
    const g = spawn(s, 'gate', 0, 30, 30);
    expect(s.c.kind[g]).toBe('gate');
    expect(isPassable(s.map, 30, 30, 0)).toBe(true);
    expect(isPassable(s.map, 30, 30, 1)).toBe(false);
    expect(isPassable(s.map, 30, 30)).toBe(false);
  });

  it('a wall line places one site per tile and the workers build it', () => {
    const s = flat();
    s.players[0].era = 1;
    s.players[0].resources.stone = 500;
    s.players[0].resources.wood = 500;
    const w = [spawn(s, 'worker', 0, 30.5, 28.5), spawn(s, 'worker', 0, 31.5, 28.5)];
    step(s, [{ type: 'buildLine', player: 0, ids: w, kind: 'wall', x0: 28, y0: 30, x1: 33, y1: 30 }]);
    const walls = s.entities.filter((id) => s.c.kind[id] === 'wall');
    expect(walls.length).toBe(6);
    run(s, 20 * 60);
    expect(walls.every((id) => s.c.construction[id] === undefined)).toBe(true);
  });

  it('walls and gates alone do not keep a player alive', () => {
    const s = flat();
    for (const id of [...s.entities]) if (s.c.owner[id] === 1) removeEntity(s, id);
    spawn(s, 'wall', 1, 50, 50);
    run(s, 40);
    expect(s.players[1].defeated).toBe(true);
  });
});

describe('garrison', () => {
  it('units walk into a tower, boost its fire, heal, and come back out', () => {
    const s = flat();
    s.players[0].era = 1;
    const tower = spawn(s, 'tower', 0, 30, 30);
    const archers = [spawn(s, 'ranged', 0, 26.5, 30.5), spawn(s, 'ranged', 0, 26.5, 31.5)];
    s.c.health[archers[0]] = 5;
    step(s, [{ type: 'garrison', player: 0, ids: archers, target: tower }]);
    run(s, 20 * 10);
    expect(garrisonOf(s, tower).sort()).toEqual(archers.sort());
    expect(garrisonBoost(s, tower)).toBeCloseTo(1.8);
    expect(s.c.health[archers[0]]).toBeGreaterThan(5);
    step(s, [{ type: 'ungarrison', player: 0, ids: [tower] }]);
    expect(garrisonOf(s, tower).length).toBe(0);
    for (const a of archers) {
      const p = s.c.position[a];
      expect(isPassable(s.map, Math.floor(p.x), Math.floor(p.y), 0)).toBe(true);
    }
  });

  it('a tower ejects its garrison when destroyed', () => {
    const s = flat();
    s.players[0].era = 1;
    const tower = spawn(s, 'tower', 0, 30, 30);
    const a = spawn(s, 'melee', 0, 28.5, 30.5);
    step(s, [{ type: 'garrison', player: 0, ids: [a], target: tower }]);
    run(s, 20 * 8);
    expect(s.c.inside[a]).toBe(tower);
    removeEntity(s, tower);
    expect(s.c.kind[tower]).toBeUndefined();
    expect(s.c.inside[a]).toBeUndefined();
    expect(s.c.kind[a]).toBe('melee');
  });
});

describe('terrain effects', () => {
  it('fords slow units down', () => {
    const s = flat();
    const u = spawn(s, 'melee', 0, 30.5, 30.5);
    const dry = speedFor(s, u);
    s.map.terrain[idx(s.map, 30, 30)] = Terrain.Ford;
    expect(speedFor(s, u)).toBeCloseTo(dry * FORD_SPEED);
  });

  it('shooting down from high ground hits harder', () => {
    const s = flat();
    const a = spawn(s, 'ranged', 0, 30.5, 30.5);
    const b = spawn(s, 'melee', 1, 34.5, 30.5);
    const level = hitDamage(s, a, b);
    for (let y = 28; y < 33; y++) for (let x = 28; x < 33; x++) s.map.elev[idx(s.map, x, y)] = 2;
    expect(hitDamage(s, a, b)).toBeCloseTo(level * HIGH_GROUND);
  });
});

describe('older saves and reachability', () => {
  it('older saves without land layers load as flat temperate land', async () => {
    const { normalizeState } = await import('../src/save/format');
    const s = createGame(4, 64, { ai: [false, false] });
    const raw = s.map as unknown as Record<string, unknown>;
    for (const k of ['elev', 'biome', 'gate', 'type']) delete raw[k];
    const back = normalizeState(deserialize(serialize(s)));
    expect(back.map.elev.length).toBe(64 * 64);
    expect(back.map.gate.every((g) => g === 0)).toBe(true);
    expect(back.map.type).toBe('greenvale');
    step(back, []);
  });

  it('knows when a spot is walled off', async () => {
    const { canReach } = await import('../src/engine/world');
    const s = flat();
    for (let x = 0; x < 64; x++) s.map.terrain[idx(s.map, x, 40)] = Terrain.Cliff;
    expect(canReach(s, 0, 10.5, 10.5, 20, 30, 21, 31)).toBe(true);
    expect(canReach(s, 0, 10.5, 10.5, 20, 50, 21, 51)).toBe(false);
  });
});
