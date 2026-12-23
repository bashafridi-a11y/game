import { describe, expect, it } from 'vitest';
import type { Command } from '../src/engine/commands';
import { ResourceKind, Terrain } from '../src/engine/map';
import { createGame, deserialize, serialize, spawn, type EntityId, type GameState } from '../src/engine/state';
import { maxHpFor } from '../src/engine/stats';
import { distToEntity } from '../src/engine/world';
import { KINDS, type EntityKind } from '../src/entities/types';
import { LINES } from '../src/entities/upgrades';
import { step } from '../src/systems';
import { MEND, canMend, mendState } from '../src/systems/mend';
import { costOf } from '../src/systems/production';
import { contextTool } from '../src/ui/cursors';
import { installOrders } from '../src/ui/orders';
import type { SelectionController } from '../src/ui/selection';

function field(era = 6): GameState {
  const s = createGame(3, 64, { ai: [false, false] });
  s.map.terrain.fill(Terrain.Grass);
  s.map.resource.fill(ResourceKind.None);
  s.map.elev.fill(0);
  for (const p of s.players) {
    p.era = era;
    for (const l of LINES) p.lineEra[l.id] = era;
    p.resources = { food: 5000, wood: 5000, gold: 5000, stone: 5000 };
  }
  return s;
}
const run = (s: GameState, ticks: number) => {
  for (let i = 0; i < ticks; i++) step(s, []);
};
function worn(s: GameState, kind: EntityKind, x: number, y: number, left = 0.5): EntityId {
  const id = spawn(s, kind, 0, x, y);
  s.c.health[id] = maxHpFor(s, id) * left;
  return id;
}
const mend = (s: GameState, ids: EntityId[], target: EntityId) => step(s, [{ type: 'mend', player: 0, ids, target }]);
const full = (s: GameState, id: EntityId) => s.c.health[id] >= maxHpFor(s, id) - 0.5;

describe('repair workshop', () => {
  it('a damaged tank drives there, is put right and pays part of its price', () => {
    const s = field();
    const shop = spawn(s, 'repairshop', 0, 30, 30);
    const tank = worn(s, 'tank', 40, 32);
    const gold = s.players[0].resources.gold;
    mend(s, [tank], shop);
    expect(mendState(s, tank)).toBe('coming');
    run(s, 20);
    expect(s.c.health[tank]).toBeCloseTo(maxHpFor(s, tank) / 2); // nothing happens on the road
    run(s, 20 * 30);
    expect(full(s, tank)).toBe(true);
    expect(s.c.mend[tank]).toBeUndefined();
    expect(distToEntity(s, s.c.position[tank].x, s.c.position[tank].y, shop)).toBeLessThan(2.1);
    expect(gold - s.players[0].resources.gold).toBeCloseTo(costOf('tank', s.players[0].faction).gold! * 0.5 * MEND.cost, 0);
    expect(s.messages.some((m) => m.text.includes('Repairs finished'))).toBe(true);
  });

  it('takes engines and motor vehicles, not people, horses, aircraft or ships', () => {
    const s = field(3);
    for (const k of ['siege', 'signature'] as EntityKind[]) expect(canMend(s, worn(s, k, 20, 20)), k).toBe(true);
    for (const k of ['melee', 'worker', 'cavalry', 'hero'] as EntityKind[]) expect(canMend(s, worn(s, k, 20, 20)), k).toBe(false);
    const m = field(6);
    for (const k of ['tank', 'flaktrack', 'salvotruck', 'missiletruck', 'cavalry'] as EntityKind[]) expect(canMend(m, worn(m, k, 20, 20)), k).toBe(true);
    for (const k of ['aircraft', 'bomber', 'warship'] as EntityKind[]) expect(canMend(m, worn(m, k, 20, 20)), k).toBe(false);
    expect(canMend(m, spawn(m, 'tank', 0, 22, 22))).toBe(false); // nothing wrong with it
  });

  it('works on a few at a time and gets through the whole queue', () => {
    const s = field();
    const shop = spawn(s, 'repairshop', 0, 30, 30);
    const tanks = Array.from({ length: 9 }, (_, i) => worn(s, 'tank', 36 + (i % 3), 30 + Math.floor(i / 3)));
    mend(s, tanks, shop);
    let most = 0;
    for (let i = 0; i < 20 * 90; i++) {
      step(s, []);
      most = Math.max(most, tanks.filter((t) => s.c.mend[t]?.since >= 0).length);
    }
    expect(most).toBe(MEND.bays);
    expect(tanks.filter((t) => !full(s, t))).toEqual([]);
  });

  it('stops for want of money and goes on when there is some', () => {
    const s = field();
    const shop = spawn(s, 'repairshop', 0, 30, 30);
    const tank = worn(s, 'tank', 34, 32);
    s.players[0].resources.gold = 0;
    mend(s, [tank], shop);
    run(s, 200);
    expect(mendState(s, tank)).toBe('broke');
    expect(full(s, tank)).toBe(false);
    s.players[0].resources.gold = 500;
    run(s, 20 * 15);
    expect(full(s, tank)).toBe(true);
  });

  it('any other order calls it back, and a lost or enemy workshop mends nobody', () => {
    const s = field();
    const shop = spawn(s, 'repairshop', 0, 30, 30);
    const theirs = spawn(s, 'repairshop', 1, 40, 40);
    const tank = worn(s, 'tank', 36, 32);
    mend(s, [tank], theirs);
    expect(s.c.mend[tank]).toBeUndefined();
    mend(s, [tank], shop);
    step(s, [{ type: 'move', player: 0, ids: [tank], x: 45, y: 32 }]);
    expect(s.c.mend[tank]).toBeUndefined();
    mend(s, [tank], shop);
    s.c.construction[shop] = 0.5;
    run(s, 2);
    expect(s.c.mend[tank]).toBeUndefined();
  });

  it('without a target each goes to the nearest workshop', () => {
    const s = field();
    const a = spawn(s, 'repairshop', 0, 20, 20);
    const b = spawn(s, 'repairshop', 0, 45, 45);
    const [t, u] = [worn(s, 'tank', 25, 25), worn(s, 'tank', 42, 42)];
    mend(s, [t, u], 0);
    expect([s.c.mend[t].shop, s.c.mend[u].shop]).toEqual([a, b]);
  });

  it('under repair it shoots at what comes in reach but does not drive off after it', () => {
    const s = field();
    const shop = spawn(s, 'repairshop', 0, 30, 30);
    const tank = worn(s, 'tank', 34, 32, 0.1);
    mend(s, [tank], shop);
    run(s, 60);
    const at = { ...s.c.position[tank] };
    const near = spawn(s, 'house', 1, Math.floor(at.x) + 2, Math.floor(at.y) + 1);
    const hp = s.c.health[near];
    run(s, 100);
    expect(s.c.health[near] ?? 0).toBeLessThan(hp);
    expect(Math.hypot(s.c.position[tank].x - at.x, s.c.position[tank].y - at.y)).toBeLessThan(0.5);
    expect(s.c.mend[tank]).toBeDefined();
  });

  it('repaired machines drive to the flag of the workshop', () => {
    const s = field();
    const shop = spawn(s, 'repairshop', 0, 30, 30);
    const tank = worn(s, 'tank', 34, 32, 0.9);
    step(s, [{ type: 'rally', player: 0, ids: [shop], x: 45, y: 30 }]);
    mend(s, [tank], shop);
    run(s, 20 * 25);
    expect(Math.hypot(s.c.position[tank].x - 45, s.c.position[tank].y - 30)).toBeLessThan(1.5);
  });

  it('survives a save, and plays on the same', () => {
    const s = field();
    const shop = spawn(s, 'repairshop', 0, 30, 30);
    mend(s, [worn(s, 'tank', 34, 32), worn(s, 'siege', 38, 36)], shop);
    run(s, 40);
    const copy = deserialize(serialize(s));
    run(s, 200);
    run(copy, 200);
    expect(serialize(copy)).toEqual(serialize(s));
  });

  it('right-click sends the damaged ones in and moves or puts to work the rest', () => {
    const s = field();
    const shop = spawn(s, 'repairshop', 0, 30, 30);
    const [tank, man] = [worn(s, 'tank', 36, 32), spawn(s, 'melee', 0, 36, 34)];
    const out: Command[] = [];
    let own = [tank, man];
    const sel = { ownSelected: () => own } as unknown as SelectionController;
    installOrders(s, sel, { push: (c: Command) => out.push(c) } as never, 0);
    sel.rightClickHandler!(31, 31, shop);
    expect(out).toMatchObject([{ type: 'mend', ids: [tank], target: shop }, { type: 'move', ids: [man] }]);
    expect(contextTool(s, own, 0, shop, 0, 0, true)).toBe('wrench');
    const w = spawn(s, 'worker', 0, 36, 35);
    s.c.health[shop] = 100;
    out.length = 0;
    own = [tank, w];
    sel.rightClickHandler!(31, 31, shop);
    expect(out).toMatchObject([{ type: 'mend', ids: [tank] }, { type: 'help', ids: [w] }]);
    expect(KINDS.repairshop.minEra).toBe(KINDS.siege.minEra);
  });

  it('the computer builds one for its engines and uses it', () => {
    const s = createGame(5, 64, { ai: [false, true] });
    for (const p of s.players) p.resources = { food: 9000, wood: 9000, gold: 9000, stone: 9000 };
    s.players[1].era = 6;
    const home = s.c.position[s.entities.find((id) => s.c.owner[id] === 1 && s.c.kind[id] === 'capital')!];
    for (let i = 0; i < 3; i++) spawn(s, 'tank', 1, home.x - 2 + i, home.y + 5);
    let used = false;
    for (let i = 0; i < 20 * 60 * 7 && !used; i++) {
      step(s, []);
      if (i % 400 === 0)
        for (const id of s.entities) if (s.c.owner[id] === 1 && ['tank', 'siege', 'signature'].includes(s.c.kind[id]) && !s.c.mend[id]) s.c.health[id] = Math.min(s.c.health[id], maxHpFor(s, id) * 0.5);
      used = Object.values(s.c.mend).some((m) => m.since >= 0);
    }
    expect(used).toBe(true);
  });
});
