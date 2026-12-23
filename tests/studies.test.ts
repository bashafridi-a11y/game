import { describe, expect, it } from 'vitest';
import { ResourceKind, Terrain, idx } from '../src/engine/map';
import { YARD_BONUS, CARRY_CAP } from '../src/engine/resources';
import { createGame, deserialize, populationOf, serialize, spawn, type GameState } from '../src/engine/state';
import { damageFor, maxHpFor, speedFor } from '../src/engine/stats';
import { nearestDropSite, takes } from '../src/engine/world';
import { ERAS } from '../src/entities/eras';
import { STUDIES, STUDY_LEVELS, studiesAt, studyCost } from '../src/entities/studies';
import { KINDS, kindDef, type EntityKind } from '../src/entities/types';
import { researchAt } from '../src/entities/upgrades';
import { normalizeState } from '../src/save/format';
import { step } from '../src/systems';
import { blockReason } from '../src/systems/production';

function arena(era = 0): GameState {
  const s = createGame(3, 64, { ai: [false, false] });
  s.map.terrain.fill(Terrain.Grass);
  s.map.elev.fill(0);
  s.map.resource.fill(ResourceKind.None);
  for (const p of s.players) {
    p.resources = { food: 9999, wood: 9999, gold: 9999, stone: 9999 };
    p.era = era;
  }
  return s;
}
const run = (s: GameState, ticks: number) => {
  for (let i = 0; i < ticks; i++) step(s, []);
};

/** Wood brought in by one worker cutting beside a drop site for a while. */
function haul(site: EntityKind, tech: Record<string, number> = {}, x = 35): number {
  const s = arena();
  Object.assign(s.players[0].tech, tech);
  spawn(s, site, 0, 30, 30);
  const w = spawn(s, 'worker', 0, x - 1.5, 31.5);
  const i = idx(s.map, x, 31);
  s.map.resource[i] = ResourceKind.Tree;
  s.map.amount[i] = 5000;
  const before = s.players[0].resources.wood;
  step(s, [{ type: 'gather', player: 0, ids: [w], x, y: 31 }]);
  run(s, 20 * 120);
  return s.players[0].resources.wood - before;
}

describe('specialised buildings', () => {
  it('each yard takes the goods of its trade', () => {
    expect(takes('lumberyard', 'wood')).toBe(true);
    expect(takes('lumberyard', 'stone')).toBe(false);
    expect(takes('quarry', 'stone')).toBe(true);
    expect(takes('quarry', 'gold')).toBe(true);
    expect(takes('quarry', 'food')).toBe(false);
    for (const r of ['wood', 'food', 'gold', 'stone'] as const) expect(takes('storehouse', r)).toBe(true);
    const s = arena();
    const yard = spawn(s, 'lumberyard', 0, 30, 30);
    const pit = spawn(s, 'quarry', 0, 34, 30);
    expect(nearestDropSite(s, 0, 33, 31, 'wood')).toBe(yard);
    expect(nearestDropSite(s, 0, 33, 31, 'gold')).toBe(pit);
  });

  it('a load of wood is worth more at a lumber yard', () => {
    const plain = haul('storehouse');
    const yard = haul('lumberyard');
    expect(plain).toBeGreaterThan(CARRY_CAP * 2);
    expect(yard / plain).toBeCloseTo(YARD_BONUS, 1);
  });

  it('every arm has its own building', () => {
    expect(KINDS.barracks.trains).toEqual(['melee', 'ranged', 'unique']);
    expect(KINDS.stable.trains).toEqual(['cavalry', 'tank']);
    expect(KINDS.workshop.trains).toEqual(['siege', 'signature']);
    expect(kindDef('stable', 'sun').trains).toContain('unique');
    expect(kindDef('barracks', 'sun').trains).not.toContain('unique');
  });

  it('every building that does a job can research or be raised', () => {
    for (const k of ['capital', 'house', 'storehouse', 'lumberyard', 'quarry', 'barracks', 'stable', 'workshop', 'academy', 'factory', 'airfield', 'silo', 'dock', 'satstation'] as EntityKind[]) {
      expect(researchAt(k).length, k).toBeGreaterThan(0);
      expect(KINDS[k].trains, k).toBeDefined();
    }
  });
});

describe('studies', () => {
  it('are well formed', () => {
    for (const d of STUDIES) {
      expect(d.names.length).toBe(STUDY_LEVELS);
      for (let i = 0; i < 3; i++) {
        expect(d.eras[i]).toBeLessThan(ERAS.length);
        expect(d.eras[i]).toBeGreaterThanOrEqual(KINDS[d.building].minEra ?? 0);
        if (i) expect(d.eras[i]).toBeGreaterThanOrEqual(d.eras[i - 1]);
      }
      expect(studiesAt(d.building)).toContain(d);
    }
  });

  it('are paid for, take time, then help for good', () => {
    const s = arena();
    const yard = spawn(s, 'lumberyard', 0, 30, 30);
    const wood = s.players[0].resources.wood;
    step(s, [{ type: 'train', player: 0, ids: [yard], item: 'study.forestry' }]);
    const def = STUDIES.find((d) => d.id === 'forestry')!;
    expect(s.players[0].resources.wood).toBe(wood - studyCost(def, 1).wood!);
    expect(s.players[0].tech['study.forestry']).toBeUndefined();
    run(s, 20 * 120);
    expect(s.players[0].tech['study.forestry']).toBe(1);
    expect(blockReason(s, yard, 'study.forestry')).toMatch(/Requires/);
    s.players[0].era = 2;
    expect(blockReason(s, yard, 'study.forestry')).toBeNull();
    s.players[0].tech['study.forestry'] = 3;
    expect(blockReason(s, yard, 'study.forestry')).not.toBeNull();
  });

  it('cannot be studied at the wrong building or twice at once', () => {
    const s = arena();
    const a = spawn(s, 'lumberyard', 0, 30, 30);
    const b = spawn(s, 'lumberyard', 0, 34, 30);
    expect(blockReason(s, a, 'study.goldwork')).not.toBeNull();
    step(s, [{ type: 'train', player: 0, ids: [a], item: 'study.forestry' }]);
    expect(blockReason(s, b, 'study.forestry')).not.toBeNull();
  });

  it('better axes bring in more wood', () => {
    expect(haul('lumberyard', { 'study.forestry': 3 })).toBeGreaterThan(haul('lumberyard') * 1.1);
    expect(haul('lumberyard', { 'study.timbercarts': 3 }, 50)).toBeGreaterThan(haul('lumberyard', {}, 50) * 1.2);
  });

  it('change homes, walls, towers and workers', () => {
    const s = arena(3);
    const house = spawn(s, 'house', 0, 30, 30);
    const tower = spawn(s, 'tower', 0, 34, 30);
    const w = spawn(s, 'worker', 0, 40.5, 40.5);
    const at = () => [populationOf(s, 0).max, maxHpFor(s, house), damageFor(s, tower), maxHpFor(s, w), speedFor(s, w)];
    const before = at();
    Object.assign(s.players[0].tech, { 'study.homes': 1, 'study.masonry': 1, 'study.ballistics': 1, 'study.hardiness': 1, 'study.pace': 1 });
    at().forEach((v, i) => expect(v, String(i)).toBeGreaterThan(before[i]));
  });

  it('survive a save, and buildings from older saves can study', () => {
    const s = arena();
    const store = spawn(s, 'storehouse', 0, 30, 30);
    s.players[0].tech['study.farming'] = 1;
    expect(deserialize(serialize(s)).players[0].tech['study.farming']).toBe(1);
    delete s.c.production[store];
    const loaded = normalizeState(s);
    expect(blockReason(loaded, store, 'study.foodcarts')).toMatch(/Requires/);
    loaded.players[0].era = 1;
    expect(blockReason(loaded, store, 'study.foodcarts')).toBeNull();
  });
});

describe('computer opponent', () => {
  it('builds the yards and schools, trains each arm where it belongs and studies', () => {
    const s = createGame(6, 64, { ai: [false, true] });
    const pl = s.players[1];
    pl.era = 3;
    const home = s.c.position[s.entities.find((id) => s.c.owner[id] === 1 && s.c.kind[id] === 'capital')!];
    for (let i = 0; i < 12; i++) spawn(s, 'worker', 1, home.x - 1, home.y + i * 0.3);
    const seen = new Set<string>();
    for (let i = 0; i < 20 * 60 * 5; i++) {
      if (i % 200 === 0) pl.resources = { food: 1500, wood: 1500, gold: 1500, stone: 1500 };
      step(s, []);
      if (i % 100 === 0) for (const id of s.entities) if (s.c.owner[id] === 1) seen.add(s.c.kind[id]);
    }
    for (const k of ['lumberyard', 'quarry', 'barracks', 'stable', 'workshop', 'academy', 'cavalry', 'siege']) expect([...seen]).toContain(k);
    expect(Object.keys(pl.tech).some((k) => k.startsWith('study.'))).toBe(true);
  }, 60_000);
});
