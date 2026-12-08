import { describe, expect, it } from 'vitest';
import { Terrain, ResourceKind } from '../src/engine/map';
import { createGame, spawn, serialize, deserialize, type GameState } from '../src/engine/state';
import { formationSlots } from '../src/systems/movement';
import { speedFor } from '../src/engine/stats';
import { step } from '../src/systems';

function blankGame(): GameState {
  const s = createGame(1, 64, { ai: [false, false] });
  s.map.terrain.fill(Terrain.Grass);
  s.map.resource.fill(ResourceKind.None);
  return s;
}

describe('formation march', () => {
  it('lays out ranks across the direction of travel', () => {
    const slots = formationSlots(6, 10, 10, 1, 0); // marching +x
    // Front rank at x = 10, back rank one tile behind; spread along y.
    expect(slots.filter(([x]) => x === 10).length).toBe(4);
    expect(slots.filter(([x]) => x === 9).length).toBe(2);
    const ys = slots.filter(([x]) => x === 10).map(([, y]) => y);
    expect(Math.max(...ys) - Math.min(...ys)).toBe(3);
  });

  it('puts melee in front and moves the group at its slowest pace', () => {
    const s = blankGame();
    const cav = spawn(s, 'cavalry', 0, 20.5, 30.5);
    const foot = spawn(s, 'melee', 0, 20.5, 31.5);
    const bow = spawn(s, 'ranged', 0, 21.5, 30.5);
    step(s, [{ type: 'move', player: 0, ids: [cav, foot, bow], x: 40, y: 31, formation: true }]);
    const slowest = Math.min(speedFor(s, cav), speedFor(s, foot), speedFor(s, bow));
    for (const id of [cav, foot, bow]) expect(s.c.mover[id].cap).toBeCloseTo(slowest);
    // Arrive together: every member gets there within a second of the others.
    const arrive: Record<number, number> = {};
    for (let t = 0; t < 20 * 40; t++) {
      step(s, []);
      for (const id of [cav, foot, bow]) if (arrive[id] === undefined && !s.c.mover[id]?.path.length) arrive[id] = t;
    }
    const times = Object.values(arrive);
    expect(times.length).toBe(3);
    expect(Math.max(...times) - Math.min(...times)).toBeLessThan(25);
    expect(deserialize(serialize(s))).toEqual(s);
  });

  it('melee form the front rank, missile units the second', () => {
    const s = blankGame();
    // A mixed column (archers on the left flank) re-forms with melee in front and archers behind.
    const foot = [0, 1, 2, 3].map((i) => spawn(s, 'melee', 0, 21.5, 26.5 + i * 2));
    const bows = [0, 1, 2, 3].map((i) => spawn(s, 'ranged', 0, 20.5, 27.5 + i * 2));
    step(s, [{ type: 'move', player: 0, ids: [...bows, ...foot], x: 40.5, y: 30.5, formation: true }]);
    for (let t = 0; t < 20 * 30; t++) step(s, []);
    const minFoot = Math.min(...foot.map((id) => s.c.position[id].x));
    const maxBow = Math.max(...bows.map((id) => s.c.position[id].x));
    expect(minFoot).toBeGreaterThan(maxBow);
  });

  it('without formation the fast unit runs ahead', () => {
    const s = blankGame();
    const cav = spawn(s, 'cavalry', 0, 20.5, 30.5);
    const foot = spawn(s, 'melee', 0, 20.5, 31.5);
    step(s, [{ type: 'move', player: 0, ids: [cav, foot], x: 40, y: 31 }]);
    expect(s.c.mover[cav].cap).toBeUndefined();
    for (let t = 0; t < 20 * 5; t++) step(s, []);
    expect(s.c.position[cav].x - s.c.position[foot].x).toBeGreaterThan(2);
  });
});
