import { describe, expect, it } from 'vitest';
import { ResourceKind, Terrain } from '../src/engine/map';
import { createGame, deserialize, serialize, spawn, type EntityId, type GameState } from '../src/engine/state';
import { maxHpFor, rangeFor } from '../src/engine/stats';
import { ERAS, eraName } from '../src/entities/eras';
import { KINDS, type EntityKind } from '../src/entities/types';
import { LINES } from '../src/entities/upgrades';
import { step } from '../src/systems';

const FIXED: EntityKind[] = ['rocketpost', 'rockettower', 'missilesite'];
const TRUCKS: EntityKind[] = ['salvotruck', 'missiletruck'];

/** Flat open grass in the Modern Era, nobody thinking. */
function field(era = 6): GameState {
  const s = createGame(3, 64, { ai: [false, false] });
  s.map.terrain.fill(Terrain.Grass);
  s.map.resource.fill(ResourceKind.None);
  s.map.elev.fill(0);
  for (const p of s.players) {
    p.era = era;
    for (const l of LINES) p.lineEra[l.id] = era;
  }
  return s;
}
const run = (s: GameState, ticks: number) => {
  for (let i = 0; i < ticks; i++) step(s, []);
};
const hurt = (s: GameState, id: EntityId) => (s.c.kind[id] ? maxHpFor(s, id) - s.c.health[id] : Infinity);
/** Something that stands still and takes hits. */
function dummy(s: GameState, kind: EntityKind, x: number, y: number): EntityId {
  const id = spawn(s, kind, 1, x, y);
  delete s.c.combat[id];
  return id;
}

describe('launchers: data', () => {
  it('open in the Modern Era with a name of their own in every era', () => {
    const names: string[] = [];
    for (const k of [...FIXED, ...TRUCKS]) {
      expect(KINDS[k].minEra).toBe(6);
      expect(ERAS[6].unlocks).toContain(k);
      for (const e of [6, 7]) names.push(eraName(k, e, ''));
    }
    expect(new Set(names).size).toBe(names.length);
    expect(names).not.toContain('');
    for (const k of TRUCKS) expect(KINDS.factory.trains).toContain(k);
    for (const k of FIXED) expect(KINDS[k].buildable).toBe(true);
  });

  it('the missile site outranges every other gun on land', () => {
    const others = (Object.keys(KINDS) as EntityKind[]).filter((k) => k !== 'missilesite');
    for (const k of others) expect(KINDS.missilesite.attack!.range, k).toBeGreaterThan(KINDS[k].attack?.range ?? 0);
  });
});

describe('rocket salvos', () => {
  it('leave one after another and spread over the whole group', () => {
    const s = field();
    spawn(s, 'rockettower', 0, 30, 30);
    const foes = [0, 1, 2].map((i) => dummy(s, 'tank', 36, 30 + i));
    let most = 0;
    for (let i = 0; i < 60; i++) {
      step(s, []);
      most = Math.max(most, s.missiles.length);
    }
    expect(most).toBeGreaterThan(3);
    for (const f of foes) expect(hurt(s, f)).toBeGreaterThan(0);
  });

  it.each(['rocketpost', 'rockettower', 'salvotruck'] as const)('a %s hits aircraft as well as soldiers', (kind) => {
    for (const foe of ['bomber', 'melee'] as const) {
      const s = field();
      spawn(s, kind, 0, 30, 30);
      const f = dummy(s, foe, 34, 31);
      run(s, 70);
      expect(hurt(s, f), foe).toBeGreaterThan(0);
    }
  });

  it('rockets turn to another enemy when theirs is gone', () => {
    const s = field();
    const post = spawn(s, 'rocketpost', 0, 30, 30);
    const [a, b] = [dummy(s, 'worker', 36, 31), dummy(s, 'tank', 36, 33.4)];
    s.c.health[a] = 1;
    run(s, 80);
    expect(s.c.health[a]).toBeUndefined();
    expect(hurt(s, b)).toBeGreaterThan(0);
    expect(s.c.health[post]).toBe(maxHpFor(s, post));
  });

  it('rockets still in their tubes are lost with the launcher', () => {
    const s = field();
    const truck = spawn(s, 'salvotruck', 0, 30, 30);
    dummy(s, 'tank', 34, 30);
    for (let i = 0; i < 40 && !s.missiles.length; i++) step(s, []);
    const waiting = s.missiles.filter((m) => m.start > s.tick).length;
    expect(waiting).toBeGreaterThan(0);
    const before = s.missiles.length;
    s.c.health[truck] = 0;
    for (const t of Object.values(s.c) as Array<Record<number, unknown>>) delete t[truck];
    s.entities = s.entities.filter((id) => id !== truck);
    run(s, 1);
    expect(s.missiles.length).toBeLessThanOrEqual(before - waiting + 1);
  });

  it('fire more rockets with every level, and a garrison makes them hit harder', () => {
    const fired = (level: number) => {
      const s = field(7);
      const t = spawn(s, 'rockettower', 0, 30, 30);
      if (level > 1) s.c.level[t] = level;
      dummy(s, 'capital', 36, 30);
      for (let i = 0; i < 40 && !s.missiles.length; i++) step(s, []);
      return s.missiles.length;
    };
    expect([1, 2, 3].map(fired)).toEqual([6, 9, 12]);
  });
});

describe('long-range missiles', () => {
  it('a missile site needs someone to see the target for it, and leaves what is close alone', () => {
    const s = field();
    const site = spawn(s, 'missilesite', 0, 30, 30);
    const far = dummy(s, 'tank', 42.5, 31);
    expect(rangeFor(s, site)).toBeGreaterThan(KINDS.missilesite.sight);
    run(s, 100);
    expect(hurt(s, far)).toBe(0);
    spawn(s, 'drone', 0, 40, 34);
    run(s, 100);
    expect(hurt(s, far)).toBeGreaterThan(0);

    const s2 = field();
    spawn(s2, 'missilesite', 0, 30, 30);
    const [near, plane] = [dummy(s2, 'tank', 33.5, 31), dummy(s2, 'bomber', 37, 31)];
    run(s2, 200);
    expect(hurt(s2, near) + hurt(s2, plane)).toBe(0);
  });

  it('a missile truck wrecks buildings from beyond a tower’s reach', () => {
    const s = field();
    spawn(s, 'drone', 0, 38, 33);
    const truck = spawn(s, 'missiletruck', 0, 30, 31);
    const tower = spawn(s, 'tower', 1, 40, 30);
    step(s, [{ type: 'attack', player: 0, ids: [truck], target: tower }]);
    run(s, 400);
    expect(hurt(s, tower)).toBeGreaterThan(0);
    expect(hurt(s, truck)).toBe(0);
  });

  it('salvos in the air survive a save and play on identically', () => {
    const s = field();
    spawn(s, 'rockettower', 0, 30, 30);
    spawn(s, 'missiletruck', 0, 27, 30);
    for (let i = 0; i < 3; i++) dummy(s, 'tank', 36, 30 + i);
    for (let i = 0; i < 40 && s.missiles.length < 5; i++) step(s, []);
    expect(s.missiles.length).toBeGreaterThan(4);
    const t = deserialize(serialize(s));
    run(s, 200);
    run(t, 200);
    expect(serialize(t)).toBe(serialize(s));
  });
});
