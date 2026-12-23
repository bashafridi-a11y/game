import { describe, expect, it } from 'vitest';
import { ResourceKind, Terrain } from '../src/engine/map';
import { createGame, deserialize, serialize, spawn, type GameState } from '../src/engine/state';
import { abilityOf, armourFor, cooldownTicks, damageFor, maxHpFor, rangeFor, speedFor, unitEra } from '../src/engine/stats';
import { RANKS, rankForXp, researchAt } from '../src/entities/upgrades';
import { step } from '../src/systems';
import { damage, gainXp } from '../src/systems/combat';
import { blockReason, completeResearch } from '../src/systems/production';

const run = (s: GameState, ticks: number) => {
  for (let i = 0; i < ticks; i++) step(s, []);
};

function arena(): GameState {
  const s = createGame(3, 64, { ai: [false, false] });
  s.map.terrain.fill(Terrain.Grass);
  s.map.resource.fill(ResourceKind.None);
  for (const p of s.players) p.resources = { food: 9999, wood: 9999, gold: 9999, stone: 9999 };
  return s;
}

function barracks(s: GameState, owner = 0): number {
  return spawn(s, 'barracks', owner, 20, 20);
}

describe('veterancy', () => {
  it('ranks follow experience thresholds', () => {
    expect(rankForXp(0)).toBe(0);
    expect(rankForXp(1.5)).toBe(1);
    expect(rankForXp(4)).toBe(2);
    expect(rankForXp(100)).toBe(3);
  });

  it('a kill earns experience and a promotion boosts stats', () => {
    const s = arena();
    const a = spawn(s, 'melee', 0, 30.5, 30.5);
    const hp0 = maxHpFor(s, a);
    const dmg0 = damageFor(s, a);
    const foe = spawn(s, 'melee', 1, 31.5, 30.5);
    damage(s, a, foe, 1e6);
    expect(s.c.kind[foe]).toBeUndefined();
    expect(s.c.vet[a].xp).toBeCloseTo(1.5);
    expect(s.c.vet[a].rank).toBe(1);
    expect(maxHpFor(s, a)).toBe(Math.round(hp0 * (1 + RANKS[1].hp)));
    expect(damageFor(s, a)).toBeCloseTo(dmg0 * (1 + RANKS[1].damage));
    // Health ratio is kept on promotion (it was full).
    expect(s.c.health[a]).toBe(maxHpFor(s, a));
  });

  it('veterans earn their stripes in real fights', () => {
    const s = arena();
    const vet = spawn(s, 'cavalry', 0, 30.5, 30.5);
    for (let i = 0; i < 4; i++) spawn(s, 'worker', 1, 33.5 + i, 32.5);
    run(s, 20 * 60);
    expect(s.c.vet[vet].xp).toBeGreaterThan(1.5);
    expect(s.c.vet[vet].rank).toBeGreaterThanOrEqual(1);
  });

  it('top rank grants armour and regeneration', () => {
    const s = arena();
    const a = spawn(s, 'melee', 0, 30.5, 30.5);
    gainXp(s, a, 10);
    expect(s.c.vet[a].rank).toBe(3);
    expect(armourFor(s, a)).toBeCloseTo(RANKS[3].armour);
    s.c.health[a] = 10;
    run(s, 20 * 5);
    expect(s.c.health[a]).toBeGreaterThan(10);
  });

  it('workers and buildings do not earn ranks', () => {
    const s = arena();
    const w = spawn(s, 'worker', 0, 30.5, 30.5);
    expect(s.c.vet[w]).toBeUndefined();
    expect(s.c.vet[barracks(s)]).toBeUndefined();
  });
});

describe('battle moves', () => {
  it('ranks raise speed and attack rate', () => {
    const s = arena();
    const a = spawn(s, 'cavalry', 0, 30.5, 30.5);
    const sp = speedFor(s, a);
    const cd = cooldownTicks(s, a);
    gainXp(s, a, 1.5);
    expect(speedFor(s, a)).toBeCloseTo(sp * (1 + RANKS[1].speed));
    expect(cooldownTicks(s, a)).toBeLessThan(cd);
  });

  it('each role learns its move at Hardened rank', () => {
    const s = arena();
    const kinds = ['melee', 'ranged', 'cavalry', 'siege', 'tank', 'aircraft', 'healer'] as const;
    const ids = kinds.map((k, i) => spawn(s, k, 0, 20.5 + i, 40.5));
    expect(abilityOf(s, ids[0])).toBeUndefined();
    for (const id of ids) gainXp(s, id, 4);
    expect(ids.map((id) => abilityOf(s, id))).toEqual(['shieldWall', 'volley', 'charge', 'bombard', 'overdrive', 'rapidFire', 'triage']);
  });

  it('charge doubles a hit, then recharges', () => {
    const s = arena();
    const a = spawn(s, 'cavalry', 0, 30.5, 30.5);
    gainXp(s, a, 4);
    const foe = spawn(s, 'siege', 1, 31.2, 30.5);
    s.c.health[foe] = 1e5;
    step(s, [{ type: 'attack', player: 0, ids: [a], target: foe }]);
    run(s, 40);
    expect(s.c.vet[a].cd).toBeGreaterThan(0);
    expect(1e5 - s.c.health[foe]).toBeGreaterThanOrEqual(2 * 0.99 * damageFor(s, a));
  });

  it('shield wall cuts damage when badly hurt', () => {
    const s = arena();
    const a = spawn(s, 'melee', 0, 30.5, 30.5);
    const foe = spawn(s, 'melee', 1, 40.5, 40.5);
    gainXp(s, a, 4);
    const before = armourFor(s, a);
    damage(s, foe, a, maxHpFor(s, a) * 0.5);
    expect(s.c.vet[a].active).toBeGreaterThan(0);
    expect(armourFor(s, a)).toBeCloseTo(before + 0.4);
  });

  it('a volley hits enemies beside the target', () => {
    const s = arena();
    const a = spawn(s, 'ranged', 0, 30.5, 30.5);
    gainXp(s, a, 4);
    const foes = [spawn(s, 'siege', 1, 34.5, 30.5), spawn(s, 'siege', 1, 34.5, 31.3), spawn(s, 'siege', 1, 35.3, 30.5)];
    for (const f of foes) s.c.health[f] = 1000;
    step(s, [{ type: 'attack', player: 0, ids: [a], target: foes[0] }]);
    run(s, 10);
    expect(foes.every((f) => s.c.health[f] < 1000)).toBe(true);
  });
});

describe('research', () => {
  it('each arm is upgraded at the building that trains it', () => {
    const items = researchAt('barracks');
    expect(items).toContain('foot.attack');
    expect(items).toContain('missile.range');
    expect(items).not.toContain('refit.mounted');
    expect(researchAt('stable')).toContain('refit.mounted');
    expect(researchAt('workshop')).toContain('siege.attack');
    expect(items).not.toContain('vehicle.attack');
    expect(researchAt('factory')).toContain('vehicle.armour');
  });

  it('levels are gated by era and researched through the queue', () => {
    const s = arena();
    const b = barracks(s);
    expect(blockReason(s, b, 'foot.attack')).toMatch(/Requires/);
    s.players[0].era = 1;
    expect(blockReason(s, b, 'foot.attack')).toBeNull();
    const sold = spawn(s, 'melee', 0, 30.5, 30.5);
    const before = damageFor(s, sold);
    const food = s.players[0].resources.food;
    step(s, [{ type: 'train', player: 0, ids: [b], item: 'foot.attack' }]);
    expect(s.players[0].resources.food).toBeLessThan(food);
    expect(blockReason(s, b, 'foot.attack')).toBe('Already researching');
    run(s, 20 * 31);
    expect(s.players[0].tech['foot.attack']).toBe(1);
    expect(damageFor(s, sold)).toBeCloseTo(before * 1.12);
    // Level 2 needs the Medieval Era.
    expect(blockReason(s, b, 'foot.attack')).toMatch(/Medieval/);
  });

  it('armour, vitality and range upgrades apply to their line only', () => {
    const s = arena();
    s.players[0].era = 5;
    const archer = spawn(s, 'ranged', 0, 30.5, 30.5);
    const foot = spawn(s, 'melee', 0, 31.5, 30.5);
    const r0 = rangeFor(s, archer);
    const hp0 = maxHpFor(s, archer);
    completeResearch(s, 0, 'missile.range');
    completeResearch(s, 0, 'missile.armour');
    completeResearch(s, 0, 'missile.vitality');
    expect(rangeFor(s, archer)).toBe(r0 + 0.5);
    expect(armourFor(s, archer)).toBeCloseTo(0.08);
    expect(maxHpFor(s, archer)).toBe(Math.round(hp0 * 1.12));
    expect(s.c.health[archer]).toBe(maxHpFor(s, archer));
    expect(armourFor(s, foot)).toBe(0);
    expect(rangeFor(s, foot)).toBe(0.7);
  });

  it('soldier lines keep their era until refitted', () => {
    const s = arena();
    const b = barracks(s);
    const sold = spawn(s, 'melee', 0, 30.5, 30.5);
    const hp0 = maxHpFor(s, sold);
    const cap = s.entities.find((id) => s.c.owner[id] === 0 && s.c.kind[id] === 'capital')!;
    step(s, [{ type: 'train', player: 0, ids: [cap], item: 'advance' }]);
    run(s, 20 * 31);
    expect(s.players[0].era).toBe(1);
    expect(unitEra(s.players[0], 'melee')).toBe(0);
    expect(maxHpFor(s, sold)).toBe(hp0);
    expect(blockReason(s, b, 'refit.foot')).toBeNull();
    step(s, [{ type: 'train', player: 0, ids: [b], item: 'refit.foot' }]);
    run(s, 20 * 26);
    expect(unitEra(s.players[0], 'melee')).toBe(1);
    expect(maxHpFor(s, sold)).toBeGreaterThan(hp0);
    expect(blockReason(s, b, 'refit.foot')).toBe('Line is up to date');
    // Workers still upgrade with the era on their own.
    expect(unitEra(s.players[0], 'worker')).toBe(1);
  });

  it('upgrades and ranks survive serialization and stay deterministic', () => {
    const s = arena();
    s.players[0].era = 3;
    const a = spawn(s, 'melee', 0, 30.5, 30.5);
    completeResearch(s, 0, 'foot.vitality');
    gainXp(s, a, 5);
    const r = deserialize(serialize(s));
    expect(serialize(r)).toBe(serialize(s));
    expect(r.c.vet[a].rank).toBe(2);
    expect(r.players[0].tech['foot.vitality']).toBe(1);
  });
});

describe('computer opponent', () => {
  it('researches upgrades in an AI vs AI game', () => {
    const s = createGame(11, 64, { ai: [true, true] });
    let ranked = 0;
    for (let t = 0; t < 20 * 60 * 14 && s.winner < 0; t++) {
      step(s, []);
      if (t % 200 === 0) for (const id of s.entities) ranked = Math.max(ranked, s.c.vet[id]?.rank ?? 0);
    }
    const bought = s.players.map((p) => Object.keys(p.tech).length + Object.keys(p.lineEra).length);
    expect(Math.max(...bought)).toBeGreaterThan(0);
    expect(ranked).toBeGreaterThan(0);
  }, 120_000);
});
