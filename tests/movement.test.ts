import { describe, expect, it } from 'vitest';
import { Terrain, ResourceKind, idx, isPassable } from '../src/engine/map';
import { findPath } from '../src/engine/pathfinding';
import { createGame, serialize, type GameState } from '../src/engine/state';
import { step } from '../src/systems';

function blankGame(): GameState {
  const s = createGame(1, 64, { ai: [false, false] });
  s.map.terrain.fill(Terrain.Grass);
  s.map.resource.fill(ResourceKind.None);
  return s;
}

const run = (s: GameState, ticks: number) => {
  for (let i = 0; i < ticks; i++) step(s, []);
};

describe('A* pathfinding', () => {
  it('routes around a wall', () => {
    const s = blankGame();
    for (let y = 0; y < 30; y++) s.map.terrain[idx(s.map, 30, y)] = Terrain.Water;
    const pass = (x: number, y: number) => isPassable(s.map, x, y);
    const path = findPath(s.map, 25, 5, { x0: 35, y0: 5, x1: 36, y1: 6, adjacent: false }, pass);
    expect(path.length).toBeGreaterThan(20);
    for (const t of path) expect(s.map.terrain[t]).toBe(Terrain.Grass);
    expect(path[path.length - 1]).toBe(idx(s.map, 35, 5));
  });

  it('returns a path to the closest reachable tile when the goal is walled in', () => {
    const s = blankGame();
    for (let y = 9; y <= 11; y++) for (let x = 39; x <= 41; x++) if (x !== 40 || y !== 10) s.map.terrain[idx(s.map, x, y)] = Terrain.Water;
    const pass = (x: number, y: number) => isPassable(s.map, x, y);
    const path = findPath(s.map, 30, 10, { x0: 40, y0: 10, x1: 41, y1: 11, adjacent: false }, pass);
    const end = path[path.length - 1];
    expect(Math.abs((end % 64) - 40)).toBeLessThanOrEqual(2);
  });
});

describe('unit movement', () => {
  it('moves a group to a destination and spreads them out', () => {
    const s = blankGame();
    const workers = s.entities.filter((id) => s.c.owner[id] === 0 && s.c.kind[id] === 'worker');
    step(s, [{ type: 'move', player: 0, ids: workers, x: 30.5, y: 22.5 }]);
    run(s, 20 * 15);
    for (const id of workers) {
      const p = s.c.position[id];
      expect(Math.hypot(p.x - 30.5, p.y - 22.5)).toBeLessThan(2.5);
      expect(s.c.mover[id]).toBeUndefined();
    }
    const [a, b] = workers.map((id) => s.c.position[id]);
    expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeGreaterThan(0.4);
  });

  it('ignores orders for units the player does not own', () => {
    const s = blankGame();
    const enemy = s.entities.find((id) => s.c.owner[id] === 1 && s.c.kind[id] === 'worker')!;
    const before = { ...s.c.position[enemy] };
    step(s, [{ type: 'move', player: 0, ids: [enemy], x: 5, y: 5 }]);
    run(s, 40);
    expect(s.c.position[enemy]).toEqual(before);
  });

  it('never walks through water or buildings', () => {
    const s = createGame(1337, 64, { ai: [false, false] });
    const workers = s.entities.filter((id) => s.c.owner[id] === 0 && s.c.kind[id] === 'worker');
    step(s, [{ type: 'move', player: 0, ids: workers, x: 40, y: 22 }]);
    for (let i = 0; i < 20 * 60; i++) {
      step(s, []);
      for (const id of workers) {
        const p = s.c.position[id];
        expect(isPassable(s.map, Math.floor(p.x), Math.floor(p.y))).toBe(true);
      }
    }
  });

  it('is deterministic with orders', () => {
    const play = () => {
      const s = createGame(5);
      const ids = s.entities.filter((id) => s.c.kind[id] === 'worker');
      step(s, [{ type: 'move', player: 0, ids, x: 40, y: 20 }, { type: 'move', player: 1, ids, x: 20, y: 40 }]);
      run(s, 400);
      return serialize(s);
    };
    expect(play()).toBe(play());
  });
});
