import { expect, it, vi } from 'vitest';
import { createGame, spawn } from '../src/engine/state';
import { startSpots } from '../src/engine/map';
import { findPath, nearestFreeTiles } from '../src/engine/pathfinding';
import { step } from '../src/systems';
import { passableFn } from '../src/systems/movement';

vi.mock('../src/engine/pathfinding', async (load) => {
  const real = await load<typeof import('../src/engine/pathfinding')>();
  return { ...real, findPath: vi.fn(real.findPath) };
});

it('an army scattered over the land finds a road or two between them, not one each', () => {
  const s = createGame(1, 480, { ai: [false, false], frontier: true });
  const [a, b] = startSpots(480);
  // Ten soldiers ahead (they come first in line) and ten more far behind them.
  const mine = [90, 10].flatMap((on) => nearestFreeTiles(s.map, a.x + on, a.y + on, 10, passableFn(s, 0), 20).map(([x, y]) => spawn(s, 'melee', 0, x + 0.5, y + 0.5)));
  expect(mine).toHaveLength(20);
  vi.mocked(findPath).mockClear();
  step(s, [{ type: 'move', player: 0, ids: mine, x: b.x - 20, y: b.y - 20, formation: true }]);
  // Whole roads are searched for without a limit on the tiles looked at; the short legs to and from one have it.
  expect(vi.mocked(findPath).mock.calls.filter((c) => c[5] === undefined && c[1] < 240).length).toBeLessThanOrEqual(6);
  for (const id of mine) expect(s.c.mover[id]?.path.length, `unit ${id}`).toBeGreaterThan(2);
});
