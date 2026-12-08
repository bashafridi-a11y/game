import { describe, expect, it } from 'vitest';
import { ResourceKind, idx } from '../src/engine/map';
import { createGame, populationOf, serialize, type GameState } from '../src/engine/state';
import { canPlace, nearestResource } from '../src/engine/world';
import { step } from '../src/systems';
import { costOf } from '../src/systems/production';

const run = (s: GameState, ticks: number) => {
  for (let i = 0; i < ticks; i++) step(s, []);
};
const workersOf = (s: GameState, p: number) => s.entities.filter((id) => s.c.owner[id] === p && s.c.kind[id] === 'worker');
const capitalOf = (s: GameState, p: number) => s.entities.find((id) => s.c.owner[id] === p && s.c.kind[id] === 'capital')!;

describe('gathering', () => {
  it('workers gather each resource and bring it home', () => {
    for (const [kind, name] of [
      [ResourceKind.Tree, 'wood'],
      [ResourceKind.Berries, 'food'],
      [ResourceKind.Gold, 'gold'],
      [ResourceKind.Stone, 'stone'],
    ] as const) {
      const s = createGame(1337, 64, { ai: [false, false] });
      const cap = s.c.position[capitalOf(s, 0)];
      const tile = nearestResource(s, kind, cap.x + 1.5, cap.y + 1.5, 20)!;
      expect(tile).not.toBeNull();
      const before = s.players[0].resources[name];
      step(s, [{ type: 'gather', player: 0, ids: workersOf(s, 0), x: tile[0], y: tile[1] }]);
      run(s, 20 * 90);
      expect(s.players[0].resources[name]).toBeGreaterThan(before + 20);
    }
  });

  it('removes a depleted tree and moves on to the next one', () => {
    const s = createGame(1337, 64, { ai: [false, false] });
    const cap = s.c.position[capitalOf(s, 0)];
    const [tx, ty] = nearestResource(s, ResourceKind.Tree, cap.x, cap.y, 20)!;
    s.map.amount[idx(s.map, tx, ty)] = 3;
    const [w] = workersOf(s, 0);
    step(s, [{ type: 'gather', player: 0, ids: [w], x: tx, y: ty }]);
    run(s, 20 * 40);
    expect(s.map.resource[idx(s.map, tx, ty)]).toBe(ResourceKind.None);
    expect(s.c.worker[w].task).toBe('gather');
    expect(s.c.worker[w].resX !== tx || s.c.worker[w].resY !== ty).toBe(true);
  });
});

describe('training and housing', () => {
  it('trains workers up to the population cap, then waits', () => {
    const s = createGame(1, 64, { ai: [false, false] });
    s.players[0].resources.food = 1000;
    const cap = capitalOf(s, 0);
    const cmds = Array.from({ length: 4 }, () => ({ type: 'train' as const, player: 0, ids: [cap], item: 'worker' as const }));
    step(s, cmds);
    expect(s.players[0].resources.food).toBe(1000 - 4 * 50);
    run(s, 20 * 60);
    expect(populationOf(s, 0)).toEqual({ current: 5, max: 5 });
    expect(s.c.production[cap].queue.length).toBe(2);
  });

  it('builds a house that raises the cap only once complete', () => {
    const s = createGame(1, 64, { ai: [false, false] });
    const cap = s.c.position[capitalOf(s, 0)];
    let spot: [number, number] | null = null;
    for (let d = 4; d < 10 && !spot; d++) if (canPlace(s, 'house', cap.x + d, cap.y)) spot = [cap.x + d, cap.y];
    expect(spot).not.toBeNull();
    step(s, [{ type: 'build', player: 0, ids: workersOf(s, 0), kind: 'house', x: spot![0], y: spot![1] }]);
    expect(s.players[0].resources.wood).toBe(200 - costOf('house', s.players[0].faction).wood!);
    expect(populationOf(s, 0).max).toBe(5);
    run(s, 20 * 20);
    expect(populationOf(s, 0).max).toBe(10);
    for (const w of workersOf(s, 0)) expect(s.c.worker[w].task).toBe('idle');
  });

  it('rejects placement on water, resources or other buildings', () => {
    const s = createGame(1337, 64, { ai: [false, false] });
    const cap = s.c.position[capitalOf(s, 0)];
    expect(canPlace(s, 'house', cap.x, cap.y)).toBe(false);
    const tree = nearestResource(s, ResourceKind.Tree, 10, 10, 30)!;
    expect(canPlace(s, 'house', tree[0], tree[1])).toBe(false);
  });

  it('advances an era and upgrades unit health', () => {
    const s = createGame(1, 64, { ai: [false, false] });
    Object.assign(s.players[0].resources, { food: 2000, wood: 2000, gold: 2000, stone: 2000 });
    const cap = capitalOf(s, 0);
    const w = workersOf(s, 0)[0];
    const hp = s.c.health[w];
    step(s, [{ type: 'train', player: 0, ids: [cap], item: 'advance' }]);
    step(s, [{ type: 'train', player: 0, ids: [cap], item: 'advance' }]); // second is rejected
    expect(s.c.production[cap].queue).toEqual(['advance']);
    run(s, 20 * 31);
    expect(s.players[0].era).toBe(1);
    expect(s.c.health[w]).toBeGreaterThan(hp);
  });
});

describe('economy determinism', () => {
  it('replays identically', () => {
    const play = () => {
      const s = createGame(77, 64, { ai: [false, false] });
      const cap = s.c.position[capitalOf(s, 0)];
      const tile = nearestResource(s, ResourceKind.Tree, cap.x, cap.y, 20)!;
      step(s, [{ type: 'gather', player: 0, ids: workersOf(s, 0), x: tile[0], y: tile[1] }]);
      run(s, 2000);
      return serialize(s);
    };
    expect(play()).toBe(play());
  });
});
