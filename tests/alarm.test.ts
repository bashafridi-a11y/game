import { describe, expect, it } from 'vitest';
import { idx, ResourceKind, Terrain } from '../src/engine/map';
import { createGame, deserialize, garrisonOf, removeEntity, serialize, spawn, type GameState } from '../src/engine/state';
import { step } from '../src/systems';
import { alarmOn } from '../src/systems/alarm';

const run = (s: GameState, ticks: number) => {
  for (let i = 0; i < ticks; i++) step(s, []);
};
const SETTLE = 20 * 25;

/** A flat, empty map holding only player 0's capital (28..30, 28..30) and player 1's. */
function town(): { s: GameState; capital: number } {
  const s = createGame(5, 64, { ai: [false, false] });
  s.map.terrain.fill(Terrain.Grass);
  s.map.resource.fill(ResourceKind.None);
  s.map.elev.fill(0);
  for (const id of [...s.entities]) if (s.c.owner[id] === 0) removeEntity(s, id);
  return { s, capital: spawn(s, 'capital', 0, 28, 28) };
}

const ring = (s: GameState, capital: number, on: boolean) => step(s, [{ type: 'alarm', player: 0, ids: [capital], on }]);

function tree(s: GameState, x: number, y: number): void {
  s.map.resource[idx(s.map, x, y)] = ResourceKind.Tree;
  s.map.amount[idx(s.map, x, y)] = 500;
}

describe('alarm', () => {
  it('sends each worker to its nearest shelter, and the all clear sends them back to their jobs', () => {
    const { s, capital } = town();
    const tower = spawn(s, 'tower', 0, 44, 28);
    tree(s, 35, 29);
    const near = spawn(s, 'worker', 0, 34.5, 29.5);
    const far = spawn(s, 'worker', 0, 42.5, 29.5);
    step(s, [{ type: 'gather', player: 0, ids: [near], x: 35, y: 29 }]);
    run(s, 40);
    ring(s, capital, true);
    run(s, SETTLE);
    expect(garrisonOf(s, capital)).toEqual([near]);
    expect(garrisonOf(s, tower)).toEqual([far]);
    expect(alarmOn(s, 0)).toBe(true);

    ring(s, capital, false);
    expect(alarmOn(s, 0)).toBe(false);
    expect(s.c.inside[near]).toBeUndefined();
    expect(s.c.inside[far]).toBeUndefined();
    expect(s.c.worker[near]).toMatchObject({ task: 'gather', resX: 35, resY: 29 });
    expect(s.c.worker[far].task).toBe('idle');
    run(s, 20 * 15);
    expect(s.c.worker[near].task).toBe('gather');
  });

  it('spills over to the next shelter, and workers without room keep working', () => {
    const { s, capital } = town();
    const tower = spawn(s, 'tower', 0, 44, 28);
    tree(s, 35, 32);
    const workers = Array.from({ length: 18 }, (_, i) => spawn(s, 'worker', 0, 33.5 + (i % 6) * 0.5, 29.5 + Math.floor(i / 6)));
    step(s, [{ type: 'gather', player: 0, ids: workers, x: 35, y: 32 }]);
    ring(s, capital, true);
    run(s, SETTLE);
    expect(garrisonOf(s, capital).length).toBe(10);
    expect(garrisonOf(s, tower).length).toBe(5);
    const outside = workers.filter((w) => s.c.inside[w] === undefined);
    expect(outside.length).toBe(3);
    expect(outside.every((w) => s.c.worker[w].task === 'gather')).toBe(true);
  });

  it('leaves soldiers in their tower at the all clear', () => {
    const { s, capital } = town();
    const tower = spawn(s, 'tower', 0, 44, 28);
    const archer = spawn(s, 'ranged', 0, 43.5, 29.5);
    const worker = spawn(s, 'worker', 0, 43.5, 28.5);
    step(s, [{ type: 'garrison', player: 0, ids: [archer], target: tower }]);
    ring(s, capital, true);
    run(s, SETTLE);
    expect(garrisonOf(s, tower).sort()).toEqual([archer, worker].sort());
    ring(s, capital, false);
    expect(garrisonOf(s, tower)).toEqual([archer]);
  });

  it('a worker whose shelter falls runs to the next one', () => {
    const { s, capital } = town();
    const tower = spawn(s, 'tower', 0, 44, 28);
    const w = spawn(s, 'worker', 0, 43.5, 28.5);
    ring(s, capital, true);
    run(s, SETTLE);
    expect(s.c.inside[w]).toBe(tower);
    removeEntity(s, tower);
    run(s, SETTLE);
    expect(s.c.inside[w]).toBe(capital);
  });

  it('a new order overrides the alarm, and only a capital can ring it', () => {
    const { s, capital } = town();
    const tower = spawn(s, 'tower', 0, 44, 28);
    const w = spawn(s, 'worker', 0, 36.5, 36.5);
    ring(s, tower, true);
    expect(alarmOn(s, 0)).toBe(false);
    ring(s, capital, true);
    expect(alarmOn(s, 0)).toBe(true);
    step(s, [{ type: 'move', player: 0, ids: [w], x: 40.5, y: 40.5 }]);
    expect(alarmOn(s, 0)).toBe(false);
    run(s, SETTLE);
    expect(s.c.inside[w]).toBeUndefined();
  });

  it('survives a save in the middle of the alarm', () => {
    const { s, capital } = town();
    tree(s, 35, 29);
    const w = spawn(s, 'worker', 0, 34.5, 29.5);
    step(s, [{ type: 'gather', player: 0, ids: [w], x: 35, y: 29 }]);
    ring(s, capital, true);
    const copy = deserialize(serialize(s));
    for (const g of [s, copy]) {
      run(g, SETTLE);
      ring(g, capital, false);
      run(g, 100);
    }
    expect(serialize(copy)).toBe(serialize(s));
    expect(s.c.worker[w].task).toBe('gather');
  });
});
