import { describe, expect, it } from 'vitest';
import { FACTIONS } from '../src/entities/factions';
import { NATIONS } from '../src/entities/nations';
import { POWERS } from '../src/entities/powers';
import { unitSpec } from '../src/render3d/catalog';
import { LOOKS, PATTERNS, WAR_ENGINES } from '../src/render3d/nations3d';

const all = FACTIONS.map((f) => f.id);
const ids = FACTIONS.filter((f) => f.part !== 2).map((f) => f.id);
const powers = POWERS.map((f) => f.id);
const look = (kind: 'melee' | 'ranged' | 'cavalry' | 'unique' | 'hero', era: number, f: string) => {
  const s = unitSpec(kind, era, f);
  return JSON.stringify([s.folk, s.folk ? null : s.ride, s.hat, s.bow]);
};

describe('the look of the nations', () => {
  it('gives every people a look, a paint of its own and a war engine no other has', () => {
    expect(Object.keys(LOOKS).sort()).toEqual([...all].sort());
    expect(new Set(all.map((f) => LOOKS[f].livery.pattern)).size).toBe(all.length);
    // A war engine no other people in the same part has.
    for (const part of [ids, powers]) expect(new Set(part.map((f) => WAR_ENGINES[f])).size).toBe(part.length);
    for (const f of all) expect(PATTERNS).toContain(LOOKS[f].livery.pattern);
  });

  it('dresses and arms the foot soldiers of every people differently from the Bronze Age to the Gunpowder Era', () => {
    for (let era = 1; era <= 4; era++) expect(new Set(ids.map((f) => look('melee', era, f))).size, `era ${era}`).toBe(ids.length);
  });

  it('keeps the nations of history apart in every later era too, on foot and on horseback', () => {
    const five = NATIONS.map((n) => n.id);
    for (let era = 1; era < 8; era++) for (const k of ['melee', 'ranged'] as const) expect(new Set(five.map((f) => look(k, era, f))).size, `${k} ${era}`).toBe(5);
    for (const k of ['unique', 'hero'] as const) expect(new Set(five.map((f) => look(k, 3, f))).size, k).toBe(5);
  });

  it('tells the nine powers of Part Two apart on foot, by leader and by special unit', () => {
    for (let era = 5; era < 8; era++) for (const k of ['melee', 'ranged'] as const) expect(new Set(powers.map((f) => look(k, era, f))).size, `${k} ${era}`).toBe(9);
    const full = (k: 'unique' | 'hero', f: string) => JSON.stringify(unitSpec(k, 6, f));
    for (const k of ['unique', 'hero'] as const) expect(new Set(powers.map((f) => full(k, f))).size, k).toBe(9);
  });

  it('puts no cross on nations that would not wear one', () => {
    for (const { id, part } of [...NATIONS, ...POWERS]) for (let era = part === 2 ? 5 : 0; era < 8; era++) for (const k of ['ranged', 'cavalry', 'unique', 'hero'] as const)
      expect(unitSpec(k, era, id).ride).not.toMatch(/crusader|crossbowman/);
  });
});
