import { describe, expect, it } from 'vitest';
import { FACTIONS } from '../src/entities/factions';
import { NATIONS } from '../src/entities/nations';
import { unitSpec } from '../src/render3d/catalog';
import { LOOKS, PATTERNS, WAR_ENGINES } from '../src/render3d/nations3d';

const ids = FACTIONS.map((f) => f.id);
const look = (kind: 'melee' | 'ranged' | 'cavalry' | 'unique' | 'hero', era: number, f: string) => {
  const s = unitSpec(kind, era, f);
  return JSON.stringify([s.folk, s.folk ? null : s.ride, s.hat, s.bow]);
};

describe('the look of the nations', () => {
  it('gives every people a look, a paint of its own and a war engine no other has', () => {
    expect(Object.keys(LOOKS).sort()).toEqual([...ids].sort());
    expect(new Set(ids.map((f) => LOOKS[f].livery.pattern)).size).toBe(ids.length);
    expect(new Set(ids.map((f) => WAR_ENGINES[f])).size).toBe(ids.length);
    for (const f of ids) expect(PATTERNS).toContain(LOOKS[f].livery.pattern);
  });

  it('dresses and arms the foot soldiers of every people differently from the Bronze Age to the Gunpowder Era', () => {
    for (let era = 1; era <= 4; era++) expect(new Set(ids.map((f) => look('melee', era, f))).size, `era ${era}`).toBe(ids.length);
  });

  it('keeps the nations of history apart in every later era too, on foot and on horseback', () => {
    const five = NATIONS.map((n) => n.id);
    for (let era = 1; era < 8; era++) for (const k of ['melee', 'ranged'] as const) expect(new Set(five.map((f) => look(k, era, f))).size, `${k} ${era}`).toBe(5);
    for (const k of ['unique', 'hero'] as const) expect(new Set(five.map((f) => look(k, 3, f))).size, k).toBe(5);
  });

  it('puts no cross on nations that would not wear one', () => {
    for (const { id } of NATIONS) for (let era = 0; era < 8; era++) for (const k of ['ranged', 'cavalry', 'unique', 'hero'] as const)
      expect(unitSpec(k, era, id).ride).not.toMatch(/crusader|crossbowman/);
  });
});
