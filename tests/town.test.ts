import { describe, expect, it } from 'vitest';
import { KINDS, type EntityKind } from '../src/entities/types';
import { HOUSES, drawTown } from '../src/render3d/town3d';
import { TownKit, isSurface } from '../src/render3d/townKit';

const TOWN: EntityKind[] = ['capital', 'house', 'storehouse', 'barracks', 'factory', 'airfield', 'silo', 'dock', 'satstation'];

describe('town buildings', () => {
  for (const kind of TOWN) {
    it(`draws the ${kind} in every era it can be built, from known surfaces`, () => {
      for (let era = KINDS[kind].minEra ?? 0; era < 8; era++) {
        for (let v = 0; v < (kind === 'house' ? HOUSES[era] : 1); v++) {
          const k = new TownKit();
          expect(drawTown(k, kind, era, v, 'blue'), `${kind} era ${era}`).toBe(true);
          expect(k.surfaces.length).toBeGreaterThan(2);
          expect(k.surfaces.filter((n) => !isSurface(n)), `${kind} era ${era}`).toEqual([]);
        }
      }
    });
  }
});
