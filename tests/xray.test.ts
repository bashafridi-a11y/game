import { describe, expect, it } from 'vitest';
import { ResourceKind, idx } from '../src/engine/map';
import { createGame } from '../src/engine/state';
import { behindCover } from '../src/render3d/xray';

describe('units hidden by scenery', () => {
  const m = createGame(3, 64, { ai: [false, false] }).map;
  const at = (x: number, y: number, what: 'tree' | 'building') => {
    m.resource.fill(ResourceKind.None);
    m.occupant.fill(0);
    if (what === 'tree') m.resource[idx(m, x, y)] = ResourceKind.Tree;
    else m.occupant[idx(m, x, y)] = 7;
    return behindCover(m, 20.5, 20.5);
  };
  it('are found only when the cover stands between them and the camera', () => {
    expect(at(22, 22, 'tree')).toBe(true);
    expect(at(21, 20, 'tree')).toBe(true);
    expect(at(18, 18, 'tree')).toBe(false); // behind the unit
    expect(at(24, 24, 'tree')).toBe(false); // too far in front
    expect(at(24, 24, 'building')).toBe(true); // buildings stand taller
    expect(at(24, 17, 'building')).toBe(false); // off to the side
    expect(behindCover(m, 63.5, 63.5)).toBe(false);
  });
});
