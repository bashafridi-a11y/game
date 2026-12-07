import { describe, expect, it } from 'vitest';
import { ResourceKind, Terrain, idx } from '../src/engine/map';
import { createGame, deserialize, populationOf, serialize } from '../src/engine/state';
import { ERAS, eraName } from '../src/entities/eras';
import { step } from '../src/systems';

describe('map generation', () => {
  it('is deterministic for a seed', () => {
    const a = createGame(42).map;
    const b = createGame(42).map;
    expect(Array.from(a.terrain)).toEqual(Array.from(b.terrain));
    expect(Array.from(a.resource)).toEqual(Array.from(b.resource));
  });

  it('differs between seeds', () => {
    expect(Array.from(createGame(1).map.resource)).not.toEqual(Array.from(createGame(2).map.resource));
  });

  it('contains every terrain and resource type and keeps starts clear', () => {
    const s = createGame(1337);
    const m = s.map;
    const resources = new Set(m.resource);
    for (const r of [ResourceKind.Tree, ResourceKind.Berries, ResourceKind.Gold, ResourceKind.Stone]) expect(resources.has(r)).toBe(true);
    expect(new Set(m.terrain).has(Terrain.Grass)).toBe(true);
    for (const id of s.entities) {
      const p = s.c.position[id];
      const i = idx(m, Math.floor(p.x), Math.floor(p.y));
      expect(m.terrain[i]).not.toBe(Terrain.Water);
    }
  });
});

describe('game state', () => {
  it('serializes and restores losslessly', () => {
    const s = createGame(7);
    for (let i = 0; i < 10; i++) step(s, []);
    const r = deserialize(serialize(s));
    expect(serialize(r)).toBe(serialize(s));
    expect(r.map.terrain).toBeInstanceOf(Uint8Array);
    expect(r.map.amount).toBeInstanceOf(Uint16Array);
  });

  it('advances one tick per step, deterministically', () => {
    const a = createGame(9);
    const b = createGame(9);
    for (let i = 0; i < 100; i++) {
      step(a, []);
      step(b, []);
    }
    expect(a.tick).toBe(100);
    expect(serialize(a)).toBe(serialize(b));
  });

  it('counts population against housing', () => {
    expect(populationOf(createGame(1), 0)).toEqual({ current: 3, max: 5 });
  });
});

describe('eras', () => {
  it('run from the Stone Age to the Nuclear Era', () => {
    expect(ERAS[0].name).toBe('Stone Age');
    expect(ERAS[ERAS.length - 1].name).toBe('Nuclear Era');
  });
  it('fall back to the latest earlier name', () => {
    expect(eraName('capital', 0, 'x')).toBe('Hearth Camp');
    expect(eraName('capital', 4, 'x')).toBe('Citadel');
    expect(eraName('worker', 3, 'x')).toBe('Laborer');
    expect(eraName('unknown', 3, 'Fallback')).toBe('Fallback');
  });
});
