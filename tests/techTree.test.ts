import { describe, expect, it } from 'vitest';
import { ERAS } from '../src/entities/eras';
import { FACTIONS } from '../src/entities/factions';
import { STUDIES } from '../src/entities/studies';
import { KINDS, isUnitItem, kindDef, type EntityKind } from '../src/entities/types';
import { LINES, TECH_LEVELS } from '../src/entities/upgrades';
import { matchups, techTree, type TreeRow } from '../src/ui/techTreeData';

const kinds = Object.keys(KINDS) as EntityKind[];
const makes = (r: TreeRow) => r.cells.flatMap((c) => c.makes);
const research = (r: TreeRow) => r.cells.flatMap((c) => c.research);

describe('tech tree', () => {
  for (const f of FACTIONS) {
    const tree = techTree(f.id);
    const row = (k: EntityKind) => tree.find((r) => r.building === k)!;

    it(`${f.id}: has every building once, opening in its own era`, () => {
      expect(tree.map((r) => r.building).sort()).toEqual(kinds.filter((k) => KINDS[k].isBuilding).sort());
      for (const r of tree) {
        expect(r.cells).toHaveLength(ERAS.length);
        expect(r.cells.findIndex((c) => c.building)).toBe(r.opens);
        expect(r.cells.slice(0, r.opens).every((c) => !c.makes.length && !c.research.length)).toBe(true);
      }
    });

    it(`${f.id}: shows everything a building can make, where it is made`, () => {
      for (const r of tree)
        for (const item of kindDef(r.building, f.id).trains ?? []) {
          if (item === 'advance' || item === 'fortify') continue;
          const card = makes(r).find((m) => (m.type === 'kind' ? m.kind : m.id) === item);
          expect(card, `${r.building} makes ${item}`).toBeDefined();
          if (isUnitItem(item)) expect(card!.era).toBe(Math.max(r.opens, kindDef(item, f.id).minEra ?? 0));
        }
    });

    it(`${f.id}: leaves no unit out`, () => {
      const shown = new Set(tree.flatMap(makes).flatMap((m) => (m.type === 'kind' ? [m.kind] : [])));
      expect([...shown].sort()).toEqual(kinds.filter((k) => !KINDS[k].story && !KINDS[k].isBuilding).sort());
    });

    it(`${f.id}: lists all research at its building`, () => {
      for (const d of STUDIES) expect(research(row(d.building)).filter((s) => s.tech === `study.${d.id}`)).toHaveLength(d.names.length);
      for (const l of LINES) for (const stat of l.stats) expect(research(row(l.building)).filter((s) => s.tech === `${l.id}.${stat}`)).toHaveLength(TECH_LEVELS);
    });
  }

  it('lists later versions of a unit once, at its own building', () => {
    const tree = techTree('ashen');
    const riders = (b: EntityKind) => makes(tree.find((r) => r.building === b)!).filter((m) => m.type === 'kind' && m.kind === 'cavalry');
    expect(riders('stable').length).toBeGreaterThan(1);
    expect(riders('castle')).toHaveLength(1);
  });

  it('puts the Sun Lancers at the stables', () => {
    const has = (f: string, b: EntityKind) => makes(techTree(f).find((r) => r.building === b)!).some((m) => m.type === 'kind' && m.kind === 'unique');
    expect([has('sun', 'stable'), has('sun', 'barracks'), has('ashen', 'barracks')]).toEqual([true, false, true]);
  });

  it('names what a unit beats and fears', () => {
    expect(matchups('cavalry', 'ashen').strong).toContain('archer');
    expect(matchups('cavalry', 'ashen').weak).toContain('infantry');
    expect(matchups('healer', 'ashen').strong).toEqual([]);
  });
});
