import { describe, expect, it } from 'vitest';
import { KINDS } from '../src/entities/types';
import { isSurface } from '../src/render3d/townKit';
import { WORKS, WorksKit, type Prop, type WorksKind } from '../src/render3d/works3d';

describe('trade and arms buildings', () => {
  for (const kind of Object.keys(WORKS) as WorksKind[]) {
    it(`draws the ${kind} in every era it can be built, inside its plot and from known surfaces`, () => {
      const half = KINDS[kind].size / 2;
      for (let era = KINDS[kind].minEra ?? 0; era < 8; era++) {
        const k = new WorksKit(era, 'blue');
        const props: Prop[] = [];
        for (const level of [2, 3]) expect(WORKS[kind](new WorksKit(era, 'blue'), era, [], level)).toBeGreaterThan(0.5);
        expect(WORKS[kind](k, era, props, 1)).toBeGreaterThan(0.5);
        expect(k.surfaces.length).toBeGreaterThan(4);
        expect(k.surfaces.filter((n) => !isSurface(n)), `${kind} era ${era}`).toEqual([]);
        for (const [name, x, , z] of props) expect(Math.max(Math.abs(x), Math.abs(z)), name).toBeLessThan(half);
      }
    });
  }
});
