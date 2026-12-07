import { describe, expect, it } from 'vitest';
import { ResourceKind, Terrain } from '../src/engine/map';
import { createGame, deserialize, serialize, spawn, type GameState } from '../src/engine/state';
import { step } from '../src/systems';
import { canHit, hitDamage } from '../src/systems/combat';
import { blockReason, costOf, itemTime } from '../src/systems/production';
import { FACTIONS, displayName } from '../src/entities/factions';
import { KINDS, STRIKE, kindDef } from '../src/entities/types';

const run = (s: GameState, ticks: number) => {
  for (let i = 0; i < ticks; i++) step(s, []);
};

function arena(factions: [string, string] = ['ashen', 'tide']): GameState {
  const s = createGame(3, 64, { ai: [false, false], factions });
  s.map.terrain.fill(Terrain.Grass);
  s.map.resource.fill(ResourceKind.None);
  return s;
}

const rich = (s: GameState, p: number) => Object.assign(s.players[p].resources, { food: 9999, wood: 9999, gold: 9999, stone: 9999 });

describe('factions', () => {
  it('every faction has an original unique unit and hero name', () => {
    const names = new Set<string>();
    for (const f of FACTIONS) {
      const u = kindDef('unique', f.id).name;
      const h = kindDef('hero', f.id).name;
      expect(u).not.toBe(KINDS.unique.name);
      expect(h).not.toBe(KINDS.hero.name);
      names.add(u).add(h);
      expect(displayName('hero', 7, f.id)).toBe(h);
    }
    expect(names.size).toBe(FACTIONS.length * 2);
  });

  it('applies economic bonuses', () => {
    expect(costOf('house', 'tide').wood!).toBeLessThan(costOf('house', 'ashen').wood!);
    expect(itemTime('advance', 'sun')).toBeLessThan(itemTime('advance', 'ashen'));
    expect(kindDef('melee', 'ashen').speed).toBeGreaterThan(KINDS.melee.speed);
  });

  it('opponents get different factions by default', () => {
    for (const seed of [1, 2, 3, 42, 1337]) {
      const s = createGame(seed);
      expect(s.players[0].faction).not.toBe(s.players[1].faction);
    }
  });
});

describe('era gating and limits', () => {
  it('locks units and buildings until their era', () => {
    const s = arena();
    rich(s, 0);
    const cap = s.entities.find((id) => s.c.owner[id] === 0 && s.c.kind[id] === 'capital')!;
    expect(blockReason(s, cap, 'hero')).toMatch(/Requires/);
    s.players[0].era = 2;
    expect(blockReason(s, cap, 'hero')).toBeNull();
    step(s, [{ type: 'train', player: 0, ids: [cap], item: 'hero' }]);
    expect(blockReason(s, cap, 'hero')).toBe('Only one at a time');
    // Factory needs the Industrial Era.
    const w = s.entities.find((id) => s.c.owner[id] === 0 && s.c.kind[id] === 'worker')!;
    step(s, [{ type: 'build', player: 0, ids: [w], kind: 'factory', x: 30, y: 30 }]);
    expect(s.entities.some((id) => s.c.kind[id] === 'factory')).toBe(false);
    s.players[0].era = 5;
    step(s, [{ type: 'build', player: 0, ids: [w], kind: 'factory', x: 30, y: 30 }]);
    expect(s.entities.some((id) => s.c.kind[id] === 'factory')).toBe(true);
  });
});

describe('counters and special units', () => {
  it('spearmen beat cavalry harder than they beat archers', () => {
    const s = arena();
    const m = spawn(s, 'melee', 0, 10.5, 10.5);
    const c = spawn(s, 'cavalry', 1, 11.5, 10.5);
    const r = spawn(s, 'ranged', 1, 11.5, 11.5);
    expect(hitDamage(s, m, c)).toBeGreaterThan(hitDamage(s, m, r));
  });

  it('only anti-air units can hit aircraft', () => {
    const s = arena();
    s.players[0].era = s.players[1].era = 6;
    const air = spawn(s, 'aircraft', 1, 20.5, 20.5);
    expect(canHit(s, spawn(s, 'melee', 0, 20.5, 21.5), air)).toBe(false);
    expect(canHit(s, spawn(s, 'ranged', 0, 21.5, 20.5), air)).toBe(true);
    expect(canHit(s, spawn(s, 'tank', 0, 21.5, 21.5), air)).toBe(false);
  });

  it('siege does extra damage to buildings', () => {
    const s = arena();
    s.players[0].era = 2;
    const sg = spawn(s, 'siege', 0, 20.5, 20.5);
    const m = spawn(s, 'melee', 0, 20.5, 21.5);
    const house = spawn(s, 'house', 1, 22, 20);
    expect(hitDamage(s, sg, house) / KINDS.siege.attack!.damage).toBeGreaterThan(hitDamage(s, m, house) / KINDS.melee.attack!.damage);
  });

  it('healers restore wounded allies', () => {
    const s = arena();
    s.players[0].era = 1;
    spawn(s, 'healer', 0, 30.5, 30.5);
    const m = spawn(s, 'melee', 0, 31.5, 30.5);
    s.c.health[m] = 10;
    run(s, 20 * 5);
    expect(s.c.health[m]).toBeGreaterThan(15);
  });
});

describe('strikes', () => {
  it('a charged silo strike destroys units in the blast radius after a warning', () => {
    const s = arena();
    s.players[0].era = 7;
    rich(s, 0);
    const silo = spawn(s, 'silo', 0, 8, 8);
    s.c.production[silo].ready = 1;
    const near = spawn(s, 'melee', 1, 40.5, 40.5);
    const far = spawn(s, 'melee', 1, 40.5 + STRIKE.radius + 3, 40.5);
    step(s, [{ type: 'strike', player: 0, ids: [silo], x: 40.5, y: 40.5 }]);
    expect(s.c.production[silo].ready).toBe(0);
    expect(s.messages.some((m) => m.to === 1 && /strike/i.test(m.text))).toBe(true);
    run(s, STRIKE.warnTicks - 2);
    expect(s.c.kind[near]).toBe('melee');
    run(s, 4);
    expect(s.c.kind[near]).toBeUndefined();
    expect(s.c.kind[far]).toBe('melee');
    // A second launch without a charge does nothing.
    step(s, [{ type: 'strike', player: 0, ids: [silo], x: 40.5, y: 40.5 }]);
    expect(s.strikes.length).toBe(0);
  });

  it('round-trips strikes and messages through serialization', () => {
    const s = arena();
    s.players[0].era = 7;
    const silo = spawn(s, 'silo', 0, 8, 8);
    s.c.production[silo].ready = 1;
    step(s, [{ type: 'strike', player: 0, ids: [silo], x: 30, y: 30 }]);
    const copy = deserialize(serialize(s));
    run(s, 80);
    run(copy, 80);
    expect(serialize(copy)).toBe(serialize(s));
  });
});
