import { describe, expect, it } from 'vitest';
import { ResourceKind, Terrain, idx } from '../src/engine/map';
import { createGame, spawn, type GameState } from '../src/engine/state';
import { maxHpFor } from '../src/engine/stats';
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

describe('right-click orders on own buildings', () => {
  it('workers repair a damaged building for wood', () => {
    const s = arena();
    const b = spawn(s, 'barracks', 0, 30, 30);
    const max = maxHpFor(s, b);
    s.c.health[b] = max / 2;
    const w = spawn(s, 'worker', 0, 29.5, 31.5);
    const wood = s.players[0].resources.wood;
    step(s, [{ type: 'help', player: 0, ids: [w], target: b }]);
    run(s, 20 * 10);
    expect(s.c.health[b]).toBeGreaterThan(max / 2);
    expect(s.players[0].resources.wood).toBeLessThan(wood);
  });

  it('repair stops at full health and without wood', () => {
    const s = arena();
    const b = spawn(s, 'house', 0, 30, 30);
    s.c.health[b] = maxHpFor(s, b) - 20;
    const w = spawn(s, 'worker', 0, 29.5, 30.5);
    step(s, [{ type: 'help', player: 0, ids: [w], target: b }]);
    run(s, 20 * 30);
    expect(s.c.health[b]).toBeGreaterThanOrEqual(maxHpFor(s, b) - 0.5);
    expect(s.c.worker[w].task).toBe('idle');
    s.c.health[b] = 100;
    s.players[0].resources.wood = 0;
    step(s, [{ type: 'help', player: 0, ids: [w], target: b }]);
    run(s, 20 * 5);
    expect(s.c.health[b]).toBe(100);
    expect(s.c.worker[w].task).toBe('idle');
  });

  it('carrying workers drop off at a drop site', () => {
    const s = arena();
    const cap = s.entities.find((id) => s.c.owner[id] === 0 && s.c.kind[id] === 'capital')!;
    const w = spawn(s, 'worker', 0, 20.5, 20.5);
    Object.assign(s.c.worker[w], { carry: 8, carryKind: 'gold' });
    const gold = s.players[0].resources.gold;
    step(s, [{ type: 'help', player: 0, ids: [w], target: cap }]);
    run(s, 20 * 15);
    expect(s.players[0].resources.gold).toBe(gold + 8);
  });

  it('workers rallied onto a resource start gathering it', () => {
    const s = arena();
    const cap = s.entities.find((id) => s.c.owner[id] === 0 && s.c.kind[id] === 'capital')!;
    s.map.resource[idx(s.map, 20, 14)] = ResourceKind.Tree;
    s.map.amount[idx(s.map, 20, 14)] = 100;
    step(s, [
      { type: 'rally', player: 0, ids: [cap], x: 20.5, y: 14.5 },
      { type: 'train', player: 0, ids: [cap], item: 'worker' },
    ]);
    run(s, 20 * 14);
    const fresh = s.entities.filter((id) => s.c.owner[id] === 0 && s.c.kind[id] === 'worker').pop()!;
    expect(s.c.worker[fresh].task).toBe('gather');
    expect(s.c.worker[fresh].resX).toBe(20);
  });
});
