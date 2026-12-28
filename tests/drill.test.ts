import { beforeEach, describe, expect, it } from 'vitest';
import { CommandQueue, type Command } from '../src/engine/commands';
import { ResourceKind, Terrain } from '../src/engine/map';
import { createGame, spawn, type GameState } from '../src/engine/state';
import { USUAL_ORDER, toFront } from '../src/entities/formations';
import { step } from '../src/systems';
import { forgetMarches, reform, sendMarch } from '../src/ui/drill';
import { defaultSettings, sanitize, saveSettings, settings } from '../src/ui/settings';

function field(): { s: GameState; q: CommandQueue; ids: number[] } {
  const s = createGame(1, 64, { ai: [false, false] });
  s.map.terrain.fill(Terrain.Grass);
  s.map.resource.fill(ResourceKind.None);
  const ids = [0, 1, 2, 3].map((i) => spawn(s, i < 2 ? 'melee' : 'cavalry', 0, 20.5, 28.5 + i));
  return { s, q: new CommandQueue(), ids };
}
const drillOf = (c: Command) => ('formation' in c && typeof c.formation === 'object' ? c.formation : null);

describe('choosing a formation', () => {
  beforeEach(() => {
    saveSettings(defaultSettings());
    forgetMarches();
  });

  it('move orders carry the chosen shape and marching order, or none', () => {
    const { s, q, ids } = field();
    saveSettings({ ...settings(), shape: 'arrow', order: toFront(USUAL_ORDER, 'horse') });
    sendMarch(s, q, 'move', 0, ids, 40, 30);
    expect(drillOf(q.drain()[0])).toEqual({ shape: 'arrow', order: ['horse', 'foot', 'missile', 'siege', 'healer'] });
    saveSettings({ ...settings(), formation: false });
    sendMarch(s, q, 'move', 0, ids, 40, 30);
    expect(q.drain()[0]).toMatchObject({ formation: false });
  });

  it('a group on the road changes shape and keeps its goal; an idle one forms up where it stands, facing the way it came', () => {
    const { s, q, ids } = field();
    sendMarch(s, q, 'move', 0, ids, 45, 30);
    step(s, q.drain());
    saveSettings({ ...settings(), shape: 'diamond' });
    reform(s, q, 0, ids);
    const [again] = q.drain();
    expect(again).toMatchObject({ type: 'move', x: 45, y: 30 });
    expect(drillOf(again)?.shape).toBe('diamond');
    step(s, [again]);
    for (let t = 0; t < 20 * 40; t++) step(s, []);
    reform(s, q, 0, ids);
    const [there] = q.drain() as Array<Extract<Command, { type: 'move' }>>;
    expect(Math.hypot(there.x - 45, there.y - 30)).toBeLessThan(1);
    expect(drillOf(there)!.faceX).toBeGreaterThan(20);
  });

  it('a second choice while still forming up counts too', () => {
    const { s, q, ids } = field();
    reform(s, q, 0, ids);
    step(s, q.drain());
    for (let t = 0; t < 5; t++) step(s, []);
    saveSettings({ ...settings(), order: toFront(USUAL_ORDER, 'horse') });
    reform(s, q, 0, ids);
    step(s, q.drain());
    for (let t = 0; t < 20 * 15; t++) step(s, []);
    // Facing the player (down the screen), riders in front.
    const front = (id: number) => s.c.position[id].x + s.c.position[id].y;
    expect(Math.min(front(ids[2]), front(ids[3]))).toBeGreaterThan(Math.max(front(ids[0]), front(ids[1])));
  });

  it('leaves guards and dug-in soldiers alone', () => {
    const { s, q, ids } = field();
    step(s, [{ type: 'dig', player: 0, ids: ids.slice(0, 2), on: true }]);
    reform(s, q, 0, ids);
    expect(q.drain()).toEqual([]);
  });

  it('repairs broken or old saved settings', () => {
    const old = { ...defaultSettings(), shape: undefined, order: ['siege', 'x'] } as unknown as Parameters<typeof sanitize>[0];
    expect(sanitize(old)).toMatchObject({ shape: 'ranks', order: ['siege', 'foot', 'horse', 'missile', 'healer'] });
  });
});
