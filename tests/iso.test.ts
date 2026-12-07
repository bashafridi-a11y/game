import { describe, expect, it } from 'vitest';
import { screenToTile, screenToWorld, worldToScreen } from '../src/engine/iso';

describe('isometric projection', () => {
  it('maps tile corners to the 2:1 diamond', () => {
    expect(worldToScreen(0, 0)).toEqual({ x: 0, y: 0 });
    expect(worldToScreen(1, 0)).toEqual({ x: 32, y: 16 });
    expect(worldToScreen(0, 1)).toEqual({ x: -32, y: 16 });
    expect(worldToScreen(1, 1)).toEqual({ x: 0, y: 32 });
  });

  it('round-trips world -> screen -> world', () => {
    for (const [x, y] of [[0, 0], [3.25, 7.5], [63, 0], [12.9, 40.1]]) {
      const s = worldToScreen(x, y);
      const w = screenToWorld(s.x, s.y);
      expect(w.x).toBeCloseTo(x, 9);
      expect(w.y).toBeCloseTo(y, 9);
    }
  });

  it('picks the tile under a screen point (tile centre)', () => {
    const c = worldToScreen(5.5, 9.5);
    expect(screenToTile(c.x, c.y)).toEqual({ x: 5, y: 9 });
  });
});
