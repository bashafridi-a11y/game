import { describe, expect, it } from 'vitest';
import type { Command } from '../src/engine/commands';
import { ResourceKind, Terrain, idx } from '../src/engine/map';
import { createGame, spawn } from '../src/engine/state';
import { becameField, canPlace } from '../src/engine/world';
import { step } from '../src/systems';
import { edgePush } from '../src/ui/input';
import { idleWorkers, workerJob } from '../src/ui/workers';

describe('what the unit panel says about a worker', () => {
  const s = createGame(3, 64, { ai: [false, false] });
  s.map.terrain.fill(Terrain.Grass);
  s.map.elev.fill(0);
  s.map.resource.fill(ResourceKind.None);
  s.map.resource[idx(s.map, 30, 40)] = ResourceKind.Berries;
  s.map.amount[idx(s.map, 30, 40)] = 500;
  s.players[0].resources = { food: 500, wood: 500, gold: 500, stone: 500 };
  const w = spawn(s, 'worker', 0, 22, 40);
  /** Every text shown from the order until `until` appears. */
  const watch = (cmd: Command, until: string) => {
    const seen: string[] = [];
    step(s, [cmd]);
    for (let i = 0; i < 2000; i++) {
      const job = workerJob(s, w).split('   ')[0];
      if (seen.at(-1) !== job) seen.push(job);
      if (job === until) break;
      step(s, []);
    }
    return seen;
  };

  it('follows the job from the order on', () => {
    expect(workerJob(s, w)).toBe('Idle');
    expect(idleWorkers(s, 0)).toContain(w);
    expect(watch({ type: 'move', player: 0, ids: [w], x: 25, y: 42 }, 'Idle')).toEqual(['Walking', 'Idle']);
    expect(watch({ type: 'gather', player: 0, ids: [w], x: 30, y: 40 }, 'Gathering food')).toEqual(['Going to gather food', 'Gathering food']);
    expect(idleWorkers(s, 0)).not.toContain(w);
    expect(canPlace(s, 'house', 22, 44)).toBe(true);
    expect(watch({ type: 'build', player: 0, ids: [w], kind: 'house', x: 22, y: 44 }, 'Building')).toEqual(['Going to build', 'Building']);
  });

  it('says nothing for soldiers', () => {
    expect(workerJob(s, spawn(s, 'melee', 0, 20, 30))).toBe('');
  });
});

describe('edge scrolling', () => {
  it('starts gently, reaches full speed at the edge and holds outside the window', () => {
    expect(edgePush(500, 400, 1000, 800)).toEqual([0, 0]);
    expect(edgePush(500, 20, 1000, 800)[1]).toBeGreaterThan(-0.6);
    expect(edgePush(500, 20, 1000, 800)[1]).toBeLessThan(0);
    expect(edgePush(500, 2, 1000, 800)).toEqual([0, -1]);
    expect(edgePush(500, -30, 1000, 800)).toEqual([0, -1]);
    expect(edgePush(1010, 799, 1000, 800)).toEqual([1, 1]);
  });
});

describe('a finished farm', () => {
  it('turns into a field instead of collapsing', () => {
    const s = createGame(3, 64, { ai: [false, false] });
    s.map.terrain.fill(Terrain.Grass);
    s.map.elev.fill(0);
    s.map.resource.fill(ResourceKind.None);
    s.players[0].resources.wood = 500;
    const w = spawn(s, 'worker', 0, 22, 40);
    step(s, [{ type: 'build', player: 0, ids: [w], kind: 'farm', x: 22, y: 42 }]);
    const farm = s.entities.find((id) => s.c.kind[id] === 'farm')!;
    expect(becameField(s, 'farm', 23, 43)).toBe(false); // torn down before it is done: that one falls
    for (let i = 0; i < 4000 && s.c.kind[farm]; i++) step(s, []);
    expect(s.c.kind[farm]).toBeUndefined();
    expect(becameField(s, 'farm', 23, 43)).toBe(true);
    expect(becameField(s, 'house', 23, 43)).toBe(false);
  });
});
