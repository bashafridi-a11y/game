import { describe, expect, it } from 'vitest';
import { createGame, spawn } from '../src/engine/state';
import { lineEnd } from '../src/render/attackLines';
import { step } from '../src/systems';
import { attackLines } from '../src/ui/attackLines';

const setup = () => {
  const s = createGame(3, 64, { ai: [false, false] });
  const a = spawn(s, 'melee', 0, 30.5, 30.5);
  const b = spawn(s, 'ranged', 0, 31.5, 30.5);
  const foe = spawn(s, 'barracks', 1, 36, 30);
  return { s, a, b, foe, interp: { prev: new Map(), alpha: 1 } };
};
const all = () => true;

describe('attack lines', () => {
  it('join the selected units to the target they were ordered to attack', () => {
    const { s, a, b, foe, interp } = setup();
    expect(attackLines(s, [a, b], 0, all, interp)).toEqual([]);
    step(s, [{ type: 'attack', player: 0, ids: [a, b], target: foe }]);
    const g = attackLines(s, [a, b], 0, all, interp);
    expect(g).toHaveLength(1);
    expect(g[0].from).toHaveLength(2);
    expect(g[0].half).toBeGreaterThan(0);
    expect(g[0].x).toBe(36 + g[0].half);
    expect(attackLines(s, [a], 0, all, interp)[0].from).toHaveLength(1);
    expect(attackLines(s, [], 0, all, interp)).toEqual([]);
  });

  it('go away with a new order, and never point at an enemy out of sight or show enemy orders', () => {
    const { s, a, b, foe, interp } = setup();
    step(s, [{ type: 'attack', player: 0, ids: [a, b], target: foe }]);
    expect(attackLines(s, [a, b], 0, (id) => id !== foe, interp)).toEqual([]);
    expect(attackLines(s, [a, b], 1, all, interp)).toEqual([]);
    step(s, [{ type: 'move', player: 0, ids: [a], x: 25, y: 30 }]);
    step(s, [{ type: 'stop', player: 0, ids: [b] }]);
    expect(attackLines(s, [a, b], 0, all, interp)).toEqual([]);
  });

  it('stop at the edge of the target, and vanish when touching it', () => {
    const t = { x: 10, y: 10, half: 1.5 };
    expect(lineEnd(4, 10, t)!.x).toBeCloseTo(8.4);
    expect(lineEnd(4, 10, t)!.y).toBeCloseTo(10);
    expect(lineEnd(8.2, 10, t)).toBeNull();
    expect(lineEnd(10, 10, t)).toBeNull();
    expect(lineEnd(9.5, 10, { x: 10, y: 10, half: 0 })).toBeNull();
  });
});
