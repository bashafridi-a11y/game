import { describe, expect, it } from 'vitest';
import { ResourceKind, Terrain } from '../src/engine/map';
import { createGame, spawn, type GameState } from '../src/engine/state';
import { damageFor } from '../src/engine/stats';
import { MORALE } from '../src/entities/upgrades';
import { step } from '../src/systems';
import { damage, gainXp } from '../src/systems/combat';
import { shake } from '../src/systems/morale';

const run = (s: GameState, ticks: number) => {
  for (let i = 0; i < ticks; i++) step(s, []);
};

function arena(): GameState {
  const s = createGame(3, 64, { ai: [false, false] });
  s.map.terrain.fill(Terrain.Grass);
  s.map.resource.fill(ResourceKind.None);
  return s;
}

describe('morale', () => {
  it('heavy damage makes a unit waver and hit softer', () => {
    const s = arena();
    const a = spawn(s, 'melee', 0, 40.5, 40.5);
    const foe = spawn(s, 'melee', 1, 50.5, 50.5);
    const dmg = damageFor(s, a);
    shake(s, a, 70);
    expect(s.c.vet[a].morale).toBeCloseTo(30);
    expect(s.c.vet[a].rout).toBe(0);
    expect(damageFor(s, a)).toBeCloseTo(dmg * MORALE.waverDamage);
    damage(s, foe, a, 1); // a small hit keeps it from recovering
    expect(s.c.vet[a].hitAt).toBe(s.tick);
  });

  it('broken units flee home, ignore orders, then rally', () => {
    const s = arena();
    const a = spawn(s, 'melee', 0, 40.5, 40.5);
    shake(s, a, 90);
    expect(s.c.vet[a].rout).toBeGreaterThan(0);
    expect(s.c.mover[a]).toBeDefined();
    step(s, [{ type: 'move', player: 0, ids: [a], x: 60, y: 60 }]);
    const p = s.c.position[a];
    expect(p.x).toBeLessThan(40.5); // heading home (capital near 13,13), not to 60,60
    run(s, MORALE.routTicks + 5);
    expect(s.c.vet[a].rout).toBe(0);
    expect(s.c.vet[a].morale).toBeGreaterThanOrEqual(MORALE.rallyAt);
  });

  it('heroes and machines never rout; veterans and a nearby hero resist', () => {
    const s = arena();
    const h = spawn(s, 'hero', 0, 40.5, 40.5);
    const t = spawn(s, 'tank', 0, 45.5, 40.5);
    shake(s, h, 100);
    shake(s, t, 100);
    expect(s.c.vet[h].rout).toBe(0);
    expect(s.c.vet[t].rout).toBe(0);
    const near = spawn(s, 'melee', 0, 41.5, 40.5);
    const vet = spawn(s, 'melee', 0, 30.5, 30.5);
    const raw = spawn(s, 'melee', 0, 30.5, 25.5);
    gainXp(s, vet, 10);
    for (const id of [near, vet, raw]) shake(s, id, 40);
    expect(s.c.vet[near].morale).toBeCloseTo(80);
    expect(s.c.vet[vet].morale).toBeGreaterThan(s.c.vet[raw].morale);
  });

  it('a comrade falling nearby shakes allies and heartens enemies', () => {
    const s = arena();
    const a = spawn(s, 'melee', 0, 40.5, 40.5);
    const b = spawn(s, 'melee', 0, 41.5, 40.5);
    const e = spawn(s, 'melee', 1, 42.5, 40.5);
    shake(s, e, 20);
    damage(s, e, b, 1e6);
    expect(s.c.vet[a].morale).toBeCloseTo(100 - MORALE.allyDeath);
    expect(s.c.vet[e].morale).toBeGreaterThan(80);
  });

  it('morale recovers once the fighting stops', () => {
    const s = arena();
    const a = spawn(s, 'melee', 0, 40.5, 40.5);
    shake(s, a, 50);
    run(s, 20 * 10);
    expect(s.c.vet[a].morale).toBeGreaterThan(80);
  });
});
