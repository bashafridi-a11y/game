import { describe, expect, it } from 'vitest';
import { CommandQueue } from '../src/engine/commands';
import { ResourceKind, Terrain } from '../src/engine/map';
import { createGame, garrisonOf, spawn, type EntityId, type GameState } from '../src/engine/state';
import type { EntityKind } from '../src/entities/types';
import { step } from '../src/systems';
import { crewShots, garrisonBoost } from '../src/systems/combat';
import { Camera } from '../src/render/camera';
import { mannedBuildings } from '../src/render3d/garrisonFlag';
import { contextTool } from '../src/ui/cursors';
import { garrisonTipText, planGarrison, spreadGarrison } from '../src/ui/garrison';
import { installOrders } from '../src/ui/orders';
import { SelectionController } from '../src/ui/selection';

function arena(era = 3): GameState {
  const s = createGame(3, 64, { ai: [false, false] });
  s.map.terrain.fill(Terrain.Grass);
  s.map.resource.fill(ResourceKind.None);
  s.map.elev.fill(0);
  for (const pl of s.players) {
    pl.era = era;
    pl.faction = 'ashen';
  }
  return s;
}
const many = (s: GameState, kind: EntityKind, n: number, x: number, y: number) => Array.from({ length: n }, (_, i) => spawn(s, kind, 0, x + (i % 5) * 0.8, y + Math.floor(i / 5) * 0.8));
const capitalOf = (s: GameState) => s.entities.find((id) => s.c.owner[id] === 0 && s.c.kind[id] === 'capital')!;

/** The right-click handler over a stub selection. */
function orders(s: GameState, own: EntityId[], target: EntityId) {
  const cmds = new CommandQueue();
  const sel = { ownSelected: () => own, rightClickHandler: null } as unknown as SelectionController;
  installOrders(s, sel, cmds, 0);
  const p = s.c.position[target];
  sel.rightClickHandler!(p.x + 1, p.y + 1, target);
  return cmds.drain();
}

describe('garrison order', () => {
  it('is offered by the pointer over castles, towers and the capital', () => {
    const s = arena();
    const men = many(s, 'melee', 4, 30, 40);
    for (const b of [spawn(s, 'castle', 0, 20, 20), spawn(s, 'tower', 0, 30, 20), spawn(s, 'bombard', 0, 34, 20), capitalOf(s)]) {
      expect(contextTool(s, men, 0, b, 0, 0, true)).toBe('garrison');
      const tip = garrisonTipText(s, 0, men, b, 'garrison')!;
      expect(tip.ok).toBe(true);
      expect(tip.title).toBe('Garrison 4 soldiers');
      expect(tip.detail).toContain('Firepower ×1.0 → ×');
    }
    expect(contextTool(s, men, 0, spawn(s, 'house', 0, 40, 20), 0, 0, true)).toBeNull();
    expect(planGarrison(s, 0, men, spawn(s, 'castle', 1, 45, 45))).toBeNull();
  });

  it('sends in only as many as fit; the rest and the riders wait outside', () => {
    const s = arena();
    const tower = spawn(s, 'tower', 0, 30, 20);
    const men = many(s, 'melee', 8, 30, 26);
    const rider = spawn(s, 'cavalry', 0, 33, 27);
    const out = orders(s, [...men, rider], tower);
    const go = out.find((c) => c.type === 'garrison')! as { ids: EntityId[] };
    const wait = out.find((c) => c.type === 'move')! as { ids: EntityId[] };
    expect(go.ids).toHaveLength(5);
    expect([...go.ids, ...wait.ids].sort()).toEqual([...men, rider].sort());
    step(s, out);
    expect(planGarrison(s, 0, wait.ids, tower)!.free).toBe(0); // the places are promised
    for (let i = 0; i < 300; i++) step(s, []);
    expect(garrisonOf(s, tower)).toHaveLength(5);
    expect(garrisonTipText(s, 0, wait.ids, tower, null)).toMatchObject({ ok: false, title: expect.stringContaining('full') });
    expect(garrisonTipText(s, 0, [rider], tower, null)!.ok).toBe(false);
  });

  it('soldiers go in while the workers with them repair', () => {
    const s = arena();
    const castle = spawn(s, 'castle', 0, 20, 20);
    s.c.health[castle] = 100;
    const w = spawn(s, 'worker', 0, 26, 22);
    const m = spawn(s, 'melee', 0, 26, 23);
    expect(orders(s, [w, m], castle)).toMatchObject([{ type: 'help', ids: [w] }, { type: 'garrison', ids: [m] }]);
  });

  it('spreads a big group over several buildings', () => {
    const s = arena();
    const a = spawn(s, 'tower', 0, 30, 20);
    const b = spawn(s, 'tower', 0, 36, 20);
    const men = many(s, 'melee', 8, 30, 24);
    const plan = spreadGarrison(s, 0, men, [b, a]);
    expect(plan.map(([t, ids]) => [t, ids.length])).toEqual([[a, 5], [b, 3]]);
  });
});

describe('garrison firepower', () => {
  /** Damage dealt in 30 seconds to a row of enemies that can't fight back, and how many were hit. */
  function barrage(kind: EntityKind, men: number, foes = 5) {
    const s = arena();
    const b = kind === 'capital' ? capitalOf(s) : spawn(s, kind, 0, 28, 28);
    if (kind === 'capital') {
      s.c.position[b] = { x: 28, y: 28 };
    }
    for (const m of many(s, 'ranged', men, 10, 10)) s.c.inside[m] = b;
    const row = Array.from({ length: foes }, (_, i) => {
      const f = spawn(s, 'melee', 1, 33.5, 27 + i);
      s.c.health[f] = 1e6;
      s.c.combat[f].passive = true;
      delete s.c.vet[f]; // never loses heart and runs
      return f;
    });
    let extra = 0;
    for (let i = 0; i < 600; i++) {
      step(s, []);
      extra = Math.max(extra, s.shots.filter((m) => m.from === b && m.start === s.tick - 1).length - 1);
    }
    const lost = row.map((f) => 1e6 - s.c.health[f]);
    return { total: lost.reduce((x, y) => x + y, 0), hit: lost.filter((x) => x > 0).length, boost: garrisonBoost(s, b), extra };
  }

  it('castles, towers and the capital all shoot harder with soldiers inside', () => {
    for (const [kind, men] of [['castle', 15], ['tower', 5], ['bombard', 5], ['capital', 10]] as const) {
      const empty = barrage(kind, 0);
      const full = barrage(kind, men);
      expect(full.boost).toBeGreaterThan(2.9);
      expect(full.total / empty.total).toBeCloseTo(full.boost, 1);
    }
  });

  it('adds a shot for every two soldiers, at different enemies or round the one target', () => {
    expect(barrage('tower', 0).hit).toBe(1);
    expect(barrage('tower', 5).hit).toBe(4);
    expect(barrage('tower', 5, 1).extra).toBe(3);
    expect(barrage('tower', 0, 1).extra).toBe(0);
    const s = arena();
    const fire = spawn(s, 'bombard', 0, 28, 28);
    s.c.inside[spawn(s, 'ranged', 0, 10, 10)] = fire;
    expect(crewShots(s, fire)).toBe(0); // blast weapons keep one big shot
  });
});

describe('picking tall buildings', () => {
  it('the walls count, not just the footprint', () => {
    const s = arena();
    const castle = spawn(s, 'castle', 0, 28, 28);
    const canvas = { addEventListener: () => {} } as unknown as HTMLCanvasElement;
    const g = globalThis as unknown as { window?: unknown };
    const had = g.window;
    g.window ??= { addEventListener: () => {} };
    const sel = new SelectionController(s, new Camera(64, 64), new CommandQueue(), 0, canvas);
    g.window = had;
    expect(sel.pick(27, 27)).toBeNull();
    sel.heightOf = () => 3;
    expect(sel.pick(27, 27)).toBe(castle);
    expect(sel.pick(20, 20)).toBeNull();
    s.map.resource[27 * 64 + 27] = ResourceKind.Tree;
    expect(sel.pick(27, 27)).toBeNull(); // trees behind can still be chopped
  });
});

describe('garrison flag', () => {
  it('flies over buildings of either side with soldiers inside, not over sheltering gatherers', () => {
    const s = arena();
    const mine = spawn(s, 'tower', 0, 20, 20);
    const foe = spawn(s, 'castle', 1, 30, 30);
    const shelter = capitalOf(s);
    spawn(s, 'tower', 0, 24, 20);
    const [a, b] = many(s, 'melee', 2, 18, 18);
    s.c.inside[a] = mine;
    s.c.inside[b] = foe;
    s.c.inside[spawn(s, 'worker', 0, 10, 10)] = shelter;
    expect([...mannedBuildings(s)].sort()).toEqual([mine, foe].sort());
    delete s.c.inside[a];
    expect(mannedBuildings(s).has(mine)).toBe(false);
  });
});
