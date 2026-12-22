import { describe, expect, it } from 'vitest';
import { createGame, spawn } from '../src/engine/state';
import { step } from '../src/systems';
import { rallyFlags } from '../src/ui/rally';

describe('rally flags', () => {
  it('marks the rally point of selected own buildings, sharing one flag per point', () => {
    const s = createGame(3, 64, { ai: [false, false] });
    const a = spawn(s, 'barracks', 0, 30, 30);
    const b = spawn(s, 'barracks', 0, 36, 30);
    const enemy = spawn(s, 'barracks', 1, 30, 40);
    const worker = spawn(s, 'worker', 0, 28, 28);
    expect(rallyFlags(s, [a, b, worker], 0)).toEqual([]);

    step(s, [
      { type: 'rally', player: 0, ids: [a, b], x: 33.5, y: 35.5 },
      { type: 'rally', player: 1, ids: [enemy], x: 31, y: 45 },
    ]);
    const flags = rallyFlags(s, [a, b, enemy, worker], 0);
    expect(flags).toHaveLength(1);
    expect(flags[0]).toMatchObject({ x: 33.5, y: 35.5, color: s.players[0].color });
    expect(flags[0].from).toHaveLength(2);
    expect(rallyFlags(s, [], 0)).toEqual([]);

    step(s, [{ type: 'rally', player: 0, ids: [b], x: 40, y: 35 }]);
    expect(rallyFlags(s, [a, b], 0).map((f) => f.x)).toEqual([33.5, 40]);
  });
});
