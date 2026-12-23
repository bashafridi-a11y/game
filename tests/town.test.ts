import { describe, expect, it } from 'vitest';
import { KINDS, type EntityKind } from '../src/entities/types';
import { HOUSES, drawTown } from '../src/render3d/town3d';
import { nationWorks } from '../src/render3d/townNations';
import { TownKit, isSurface } from '../src/render3d/townKit';
import { TOWN_STYLES } from '../src/render3d/townStyle';
import { FACTIONS } from '../src/entities/factions';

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

  it('gives every nation its own surfaces, all of them known', () => {
    for (const f of FACTIONS) expect(TOWN_STYLES[f.id], f.id).toBeDefined();
    for (const [id, style] of Object.entries(TOWN_STYLES)) {
      expect([...Object.values(style.paint), style.dome].filter((n) => !isSurface(n)), id).toEqual([]);
      for (const kind of ['stable', 'workshop', 'academy']) {
        const k = new TownKit(style);
        expect(nationWorks(k, kind, 3, [])).toEqual(style.own ? expect.any(Number) : null);
        expect(k.surfaces.filter((n) => !isSurface(n)), `${id} ${kind}`).toEqual([]);
      }
      for (const kind of ['capital', 'house', 'storehouse', 'barracks'] as const) {
        for (let era = 1; era < 6; era++) {
          for (let v = 0; v < (kind === 'house' ? HOUSES[era] : 1); v++) {
            const k = new TownKit(style);
            expect(drawTown(k, kind, era, v, 'blue')).toBe(true);
            expect(k.surfaces.filter((n) => !isSurface(n)), `${id} ${kind} era ${era}`).toEqual([]);
          }
        }
      }
    }
  });
});
