import { describe, expect, it } from 'vitest';
import { shotSound } from '../src/audio/sfx';
import { ResourceKind, Terrain, idx } from '../src/engine/map';
import { createGame, deserialize, serialize, spawn, type EntityId, type GameState } from '../src/engine/state';
import { cooldownTicks, damageFor, dugGun, dugIn, rangeFor } from '../src/engine/stats';
import { COVER, COVER_BY_ERA, DIG } from '../src/entities/digin';
import { ERAS } from '../src/entities/eras';
import { KINDS } from '../src/entities/types';
import { step } from '../src/systems';
import { hitDamage } from '../src/systems/combat';
import { canDigIn } from '../src/systems/digin';

const run = (s: GameState, ticks: number) => {
  for (let i = 0; i < ticks; i++) step(s, []);
};
function arena(era = 0): GameState {
  const s = createGame(3, 64, { ai: [false, false], factions: ['iron', 'iron'] });
  s.map.terrain.fill(Terrain.Grass);
  s.map.resource.fill(ResourceKind.None);
  s.map.elev.fill(0);
  for (const pl of s.players) {
    pl.era = era;
  }
  return s;
}
const dig = (s: GameState, ids: EntityId[], on = true) => step(s, [{ type: 'dig', player: 0, ids, on }]);

describe('digging in', () => {
  it('takes a moment, then halves the damage of shots', () => {
    const s = arena();
    const a = spawn(s, 'ranged', 0, 30.5, 30.5);
    const foe = spawn(s, 'ranged', 1, 50.5, 30.5);
    const open = hitDamage(s, foe, a);
    dig(s, [a]);
    run(s, 5);
    expect(dugIn(s, a)).toBe(false);
    expect(hitDamage(s, foe, a)).toBeCloseTo(open);
    run(s, DIG.ticks);
    expect(dugIn(s, a)).toBe(true);
    expect(hitDamage(s, foe, a)).toBeCloseTo(open * COVER.shot);
  });

  it('blows get through more than shots, and engines and aircraft more still', () => {
    const s = arena(6);
    const a = spawn(s, 'ranged', 0, 30.5, 30.5);
    const foes = (['cavalry', 'siege', 'aircraft', 'bombard', 'firetower', 'tower'] as const).map((k, i) => spawn(s, k, 1, 50, 20 + i * 4));
    const before = foes.map((f) => hitDamage(s, f, a));
    dig(s, [a]);
    run(s, DIG.ticks + 2);
    expect(foes.map((f, i) => hitDamage(s, f, a) / before[i]).map((x) => Math.round(x * 100) / 100)).toEqual([COVER.hand, 0.9, 1, 0.9, 1, COVER.shot]);
  });

  it('only soldiers on foot can', () => {
    const s = arena(5);
    const ok = (['melee', 'ranged', 'worker', 'healer', 'cavalry', 'siege', 'tank'] as const).map((k, i) => canDigIn(s, spawn(s, k, 0, 30 + i, 30)));
    expect(ok).toEqual([true, true, false, false, false, false, false]);
  });

  it('gives a crowd a tile each, off trees and water', () => {
    const s = arena();
    s.map.resource[idx(s.map, 30, 30)] = ResourceKind.Crop;
    s.map.terrain[idx(s.map, 31, 30)] = Terrain.Ford;
    const ids = Array.from({ length: 12 }, (_, i) => spawn(s, 'ranged', 0, 30.2 + (i % 4) * 0.4, 30.2 + Math.floor(i / 4) * 0.4));
    dig(s, ids);
    run(s, 20 * 8);
    const tiles = ids.map((id) => idx(s.map, Math.floor(s.c.position[id].x), Math.floor(s.c.position[id].y)));
    expect(ids.every((id) => dugIn(s, id))).toBe(true);
    expect(new Set(tiles).size).toBe(ids.length);
    expect(tiles).not.toContain(idx(s.map, 30, 30));
    expect(tiles).not.toContain(idx(s.map, 31, 30));
    // A second squad finds its own ground.
    const more = [spawn(s, 'ranged', 0, 30.5, 31.5), spawn(s, 'ranged', 0, 31.5, 31.5)];
    dig(s, more);
    run(s, 20 * 8);
    for (const id of more) expect(tiles).not.toContain(idx(s.map, Math.floor(s.c.position[id].x), Math.floor(s.c.position[id].y)));
  });

  it('holds the spot: shoots what is in reach, chases nobody, and is not shouldered aside', () => {
    const s = arena();
    const a = spawn(s, 'ranged', 0, 30.5, 30.5);
    dig(s, [a]);
    run(s, DIG.ticks + 2);
    const near = spawn(s, 'house', 1, 34, 30);
    const far = spawn(s, 'house', 1, 38, 30);
    const [hpNear, hpFar] = [s.c.health[near], s.c.health[far]];
    const pal = spawn(s, 'melee', 0, 25.5, 30.5);
    step(s, [{ type: 'move', player: 0, ids: [pal], x: 32.5, y: 30.5 }]);
    run(s, 20 * 6);
    expect(s.c.health[near]).toBeLessThan(hpNear);
    expect(s.c.health[far]).toBe(hpFar);
    expect(s.c.position[a]).toEqual({ x: 30.5, y: 30.5 });
    expect(s.c.position[pal].x).toBeGreaterThan(31.5);
  });

  it('stop and an attack within reach keep the cover; moving, a far target or packing up leave it', () => {
    const s = arena();
    const a = spawn(s, 'ranged', 0, 30.5, 30.5);
    const near = spawn(s, 'house', 1, 34, 30);
    const far = spawn(s, 'house', 1, 45, 30);
    const up = () => {
      dig(s, [a]);
      run(s, 20 * 4);
      expect(dugIn(s, a)).toBe(true);
    };
    up();
    step(s, [{ type: 'stop', player: 0, ids: [a] }]);
    expect(dugIn(s, a)).toBe(true);
    step(s, [{ type: 'attack', player: 0, ids: [a], target: near }]);
    expect(dugIn(s, a)).toBe(true);
    dig(s, [a]); // again: no restart
    expect(dugIn(s, a)).toBe(true);
    dig(s, [a], false);
    expect(s.c.dug[a]).toBeUndefined();
    up();
    step(s, [{ type: 'move', player: 0, ids: [a], x: 25, y: 30 }]);
    expect(s.c.dug[a]).toBeUndefined();
    up();
    step(s, [{ type: 'attack', player: 0, ids: [a], target: far }]);
    expect(s.c.dug[a]).toBeUndefined();
    run(s, 20);
    expect(s.c.position[a].x).toBeGreaterThan(25.6);
  });

  it('foot soldiers of the gun ages set up a machine gun', () => {
    for (const era of [4, 5]) {
      const s = arena(era);
      const a = spawn(s, 'melee', 0, 30.5, 30.5);
      const [r, dps] = [rangeFor(s, a), damageFor(s, a) / cooldownTicks(s, a)];
      dig(s, [a]);
      run(s, DIG.ticks + 2);
      expect(dugGun(s, a)).toBe(era >= DIG.gunEra);
      expect(rangeFor(s, a)).toBeCloseTo(era >= DIG.gunEra ? DIG.gun.range : r + DIG.hand.range);
      if (era < DIG.gunEra) continue;
      expect(damageFor(s, a) / cooldownTicks(s, a) / dps).toBeCloseTo((DIG.gun.damage * DIG.gun.rate * KINDS.melee.firearm!.cooldown) / KINDS.melee.attack!.cooldown, 1); // against the slower rifle
      const foe = spawn(s, 'house', 1, 34, 30);
      const hp = s.c.health[foe];
      run(s, 40);
      expect(s.c.health[foe]).toBeLessThan(hp);
      expect(shotSound('melee', era, 0.7, false, true)).toBe('mg');
    }
  });

  it('a soldier who breaks and runs leaves the cover', () => {
    const s = arena();
    const a = spawn(s, 'ranged', 0, 30.5, 30.5);
    dig(s, [a]);
    run(s, DIG.ticks + 2);
    s.c.vet[a].morale = 0;
    const foe = spawn(s, 'ranged', 1, 34.5, 30.5);
    for (let i = 0; i < 100 && !s.c.vet[a].rout; i++) step(s, []);
    expect(s.c.vet[a].rout).toBeGreaterThan(0);
    run(s, 1);
    expect(s.c.dug[a]).toBeUndefined();
    expect(s.c.kind[foe]).toBe('ranged');
  });

  it('beats the same soldiers in the open, but not siege engines', () => {
    const fight = (foe: 'ranged' | 'siege', n: number, dug: boolean): number => {
      const s = arena(3);
      const mine = Array.from({ length: 8 }, (_, i) => spawn(s, 'ranged', 0, 30.5, 26.5 + i));
      const theirs = Array.from({ length: n }, (_, i) => spawn(s, foe, 1, 42.5, 26.5 + i));
      if (dug) dig(s, mine);
      run(s, 40);
      step(s, [{ type: 'attackMove', player: 1, ids: theirs, x: 30, y: 30 }]);
      run(s, 20 * 60);
      const left = (ids: EntityId[]) => ids.filter((id) => s.c.kind[id] !== undefined).length;
      return left(mine) - left(theirs);
    };
    expect(fight('ranged', 11, true)).toBeGreaterThan(0);
    expect(fight('ranged', 11, false)).toBeLessThan(0);
    expect(fight('siege', 6, true)).toBeLessThan(0);
  });

  it('survives a save and has cover for every era', () => {
    const s = arena();
    const a = spawn(s, 'ranged', 0, 30.5, 30.5);
    dig(s, [a]);
    run(s, 10);
    const t = deserialize(serialize(s));
    run(s, 60);
    run(t, 60);
    expect(serialize(t)).toBe(serialize(s));
    expect(COVER_BY_ERA.length).toBe(ERAS.length);
  });
});
