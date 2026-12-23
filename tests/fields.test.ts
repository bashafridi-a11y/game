import { describe, expect, it } from 'vitest';
import { RESOURCE_AMOUNT, ResourceKind } from '../src/engine/map';
import { CUTS, rowSpot, standing } from '../src/render3d/fields';
import { levelOf } from '../src/render3d/scatter';

describe('fields and mines on the map', () => {
  it('cuts a field row by row, and never shows a field with food left as bare', () => {
    const full = RESOURCE_AMOUNT[ResourceKind.Crop];
    expect(standing(full, full)).toBe(CUTS);
    expect(standing(full * 1.25, full)).toBe(CUTS); // factions with richer crops
    expect(standing(1, full)).toBe(1);
    let last = CUTS;
    for (let a = full; a > 0; a--) {
      const now = standing(a, full);
      expect(last - now === 0 || last - now === 1).toBe(true);
      last = now;
    }
  });

  it('spreads the half rows over the tile without overlap', () => {
    const spots = Array.from({ length: CUTS }, (_, k) => rowSpot(k));
    expect(new Set(spots.map(String)).size).toBe(CUTS);
    for (const [x, z] of spots) expect(x > 0 && x < 1 && z > 0 && z < 1).toBe(true);
  });

  it('shrinks mines in thirds as they are worked out', () => {
    const g = RESOURCE_AMOUNT[ResourceKind.Gold];
    expect([g, g * 0.5, 10].map((a) => levelOf(ResourceKind.Gold, a))).toEqual([3, 2, 1]);
    expect(levelOf(ResourceKind.Tree, 50)).toBe(0);
  });
});
