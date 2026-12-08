import { describe, expect, it } from 'vitest';
import { createGame, type GameState } from '../src/engine/state';
import { step } from '../src/systems';
import { ResourceKind } from '../src/engine/map';
import { nearestResource } from '../src/engine/world';
import { countKinds, trainingSteps, type TutorialCtx } from '../src/ui/tutorialSteps';
import type { Command } from '../src/engine/commands';

function ctx(s: GameState, extra: Partial<TutorialCtx> = {}): TutorialCtx {
  return {
    s, player: 0, selected: new Set(), commands: [], groups: new Map(), cam: { zoom: 1.5, x: 0, y: 0 },
    start: { resources: { ...s.players[0].resources }, zoom: 1.5, camX: 0, camY: 0, counts: countKinds(s, 0) },
    ...extra,
  };
}

describe('training mission steps', () => {
  const steps = trainingSteps();
  const byId = (id: string) => steps.find((x) => x.id === id)!;

  it('covers the whole lesson in order', () => {
    expect(steps.map((x) => x.id)).toEqual(['welcome', 'camera', 'select', 'move', 'wood', 'food', 'gold', 'dropoff', 'worker', 'house', 'barracks', 'soldiers', 'group', 'upgrade', 'raiders', 'advance', 'outpost', 'done']);
    for (const x of steps) expect(x.text.length).toBeGreaterThan(40);
  });

  it('each check waits until the player has really done it', () => {
    const s = createGame(1337, 64, { ai: [false, false], factions: ['ashen', 'tide'], scenario: 'training' });
    const c0 = ctx(s);
    for (const id of ['camera', 'select', 'move', 'wood', 'food', 'gold', 'dropoff', 'worker', 'house', 'barracks', 'soldiers', 'group', 'upgrade', 'raiders', 'advance', 'outpost']) {
      expect(byId(id).done!(c0), id).toBe(false);
    }
    const workers = s.entities.filter((id) => s.c.owner[id] === 0 && s.c.worker[id]);
    expect(byId('camera').done!({ ...c0, cam: { zoom: 2.2, x: 0, y: 0 } })).toBe(true);
    expect(byId('select').done!({ ...c0, selected: new Set([workers[0]]) })).toBe(true);
    const cap = s.entities.find((id) => s.c.kind[id] === 'capital')!;
    const p = s.c.position[cap];
    const tree = nearestResource(s, ResourceKind.Tree, p.x, p.y, 40)!;
    const cmds: Command[] = [{ type: 'gather', player: 0, ids: [workers[0]], x: tree[0], y: tree[1] }];
    expect(byId('move').done!({ ...c0, commands: cmds })).toBe(true);
    step(s, cmds);
    expect(byId('wood').done!(ctx(s))).toBe(true);
    // Wait for the first load of wood to arrive.
    const c1 = ctx(s);
    for (let i = 0; i < 20 * 60 && !byId('dropoff').done!({ ...c1, s }); i++) step(s, []);
    expect(byId('dropoff').done!({ ...c1, s })).toBe(true);
    // Train a worker.
    step(s, [{ type: 'train', player: 0, ids: [cap], item: 'worker' }]);
    expect(byId('worker').done!(c1)).toBe(true);
    // Points the map ring at things that exist.
    expect(byId('wood').point!(c1)).not.toBeNull();
    expect(byId('raiders').point!(c1)).not.toBeNull();
  });
});
