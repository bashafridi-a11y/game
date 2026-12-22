import { describe, expect, it } from 'vitest';
import { follow, lookAhead, makeMotion, turnTo } from '../src/render3d/motion';
import { gaitFor } from '../src/render3d/gait';
import { STEPS, makeQuality, pace } from '../src/render3d/quality';
import { inView } from '../src/render3d/scatter';
import { ResourceKind, Terrain } from '../src/engine/map';
import { createGame, spawn } from '../src/engine/state';
import { step } from '../src/systems';

const FRAME = 1 / 60;

describe('drawn unit motion', () => {
  it('steps off in the first frame of a march, keeps up, and stops without overshooting', () => {
    const m = makeMotion(0, 0, 0);
    let x = 0;
    follow(m, (x += 1.5 * FRAME), 0, true, FRAME);
    expect(m.walking).toBe(true);
    expect(m.x).toBeGreaterThan(0);
    for (let i = 0; i < 60; i++) follow(m, (x += 1.5 * FRAME), 0, true, FRAME);
    expect(x - m.x).toBeLessThan(0.1);
    expect(m.speed).toBeCloseTo(1.5, 1);
    for (let i = 0; i < 30; i++) {
      follow(m, x, 0, false, FRAME);
      expect(m.x).toBeLessThanOrEqual(x);
    }
    expect(m.walking).toBe(false);
    expect(x - m.x).toBeLessThan(0.01);
  });

  it('does not walk when a neighbour nudges it', () => {
    const m = makeMotion(0, 0, 0);
    for (let i = 0; i < 120; i++) {
      follow(m, i % 6 < 3 ? 0.02 : 0, 0, false, FRAME);
      expect(m.walking).toBe(false);
    }
  });

  it('stands when it is held up on its path', () => {
    const m = makeMotion(0, 0, 0);
    for (let i = 0; i < 60; i++) follow(m, 0, 0, true, FRAME);
    expect(m.walking).toBe(false);
  });

  it('jumps when the unit was moved far at once', () => {
    const m = makeMotion(0, 0, 0);
    follow(m, 9, 4, false, FRAME);
    expect([m.x, m.z]).toEqual([9, 4]);
  });

  it('turns the short way and looks past a waypoint it is rounding', () => {
    const m = makeMotion(0, 0, 3);
    turnTo(m, -3, 0.06, FRAME);
    expect(m.yaw).toBeGreaterThan(3);
    expect(lookAhead([1, 1, 5, 1], 0.9, 1)).toEqual([5, 1]);
    expect(lookAhead([1, 1], 0.9, 1)).toBeNull();
  });
});

describe('gait', () => {
  it('covers the ground the unit covers at every marching speed', () => {
    for (const v of [0.8, 1.3, 1.5, 1.6]) {
      const g = gaitFor(v, false);
      expect((0.45 * g.rate * g.reach) / v).toBeGreaterThan(0.95);
      expect((0.45 * g.rate * g.reach) / v).toBeLessThan(1.05);
    }
  });
});

describe('adaptive resolution', () => {
  const run = (q: ReturnType<typeof makeQuality>, ms: number, frames: number) => {
    for (let i = 0; i < frames; i++) pace(q, ms);
  };
  it('drops when frames run late and stays put at 60 Hz', () => {
    const q = makeQuality();
    run(q, 16.7, 600);
    expect(q.step).toBe(0);
    run(q, 25, 60);
    expect(q.step).toBe(1);
  });
  it('keeps going down while that helps', () => {
    const q = makeQuality();
    for (const ms of [34, 30, 27, 24]) run(q, ms, 45);
    expect(q.step).toBe(STEPS.length - 1);
  });
  it('gives the sharp picture back when resolution is not what is slow', () => {
    const q = makeQuality();
    run(q, 40, 45 * 4);
    expect(q.step).toBe(0);
    run(q, 40, 45 * 4);
    expect(q.step).toBe(0);
  });
  it('climbs back when there is time to spare, and waits longer after a failed climb', () => {
    const q = makeQuality();
    run(q, 25, 45);
    run(q, 16.7, 60 * 14);
    expect(q.step).toBe(0);
    run(q, 25, 90);
    expect(q.step).toBe(1);
    expect(q.patience).toBeGreaterThan(12);
  });
  it('ignores stalls such as a hidden window', () => {
    const q = makeQuality();
    run(q, 250, 100);
    expect(q.step).toBe(0);
  });
});

describe('view culling', () => {
  // Tile (32, 32) sits at screen (0, 1024).
  const view = { left: -300, right: 300, top: 850, bottom: 1200 };
  it('keeps what is on screen and drops what is far off', () => {
    expect(inView(view, 32, 32, 1, 1)).toBe(true);
    expect(inView(view, 5, 5, 8, 3)).toBe(false);
    expect(inView(view, 60, 5, 1, 1)).toBe(false);
  });
  it('keeps a tall tree whose foot is just below the screen', () => {
    expect(inView(view, 39, 39, 1, 0)).toBe(false);
    expect(inView(view, 39, 39, 1, 3)).toBe(true);
  });
});

describe('group march', () => {
  it('a crowd flows to its goal without units being shoved backwards', () => {
    const s = createGame(1, 64, { ai: [false, false] });
    s.map.terrain.fill(Terrain.Grass);
    s.map.elev.fill(0);
    s.map.resource.fill(ResourceKind.None);
    const ids = Array.from({ length: 30 }, (_, i) => spawn(s, i % 2 ? 'melee' : 'ranged', 0, 20.5 + (i % 6) * 0.5, 30.5 + Math.floor(i / 6) * 0.5));
    step(s, [{ type: 'move', player: 0, ids, x: 40, y: 34, formation: true }]);
    let back = 0;
    for (let t = 0; t < 400; t++) {
      const was = ids.map((id) => ({ ...s.c.position[id], goal: s.c.mover[id]?.path.slice(0, 2) }));
      step(s, []);
      ids.forEach((id, i) => {
        const { x, y, goal } = was[i];
        const p = s.c.position[id];
        if (goal && s.c.mover[id] && (p.x - x) * (goal[0] - x) + (p.y - y) * (goal[1] - y) < -0.001) back++;
      });
    }
    expect(back).toBeLessThan(10);
    for (const id of ids) expect(s.c.mover[id]).toBeUndefined();
  });
});
