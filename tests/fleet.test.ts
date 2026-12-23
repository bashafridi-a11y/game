import { describe, expect, it } from 'vitest';
import { hiddenFrom, underwater } from '../src/engine/depth';
import { idx, ResourceKind, Terrain } from '../src/engine/map';
import { createGame, deserialize, removeEntity, serialize, spawn, type GameState } from '../src/engine/state';
import { maxHpFor, speedFor } from '../src/engine/stats';
import { ERAS, eraName } from '../src/entities/eras';
import { displayName } from '../src/entities/factions';
import { KINDS, type EntityKind } from '../src/entities/types';
import { normalizeState } from '../src/save/format';
import { step } from '../src/systems';
import { canHit } from '../src/systems/combat';
import { findSpot } from '../src/systems/ai';
import { coastNear, navyThink, nextShip } from '../src/systems/aiNavy';
import { blockReason, costOf } from '../src/systems/production';
import { Visibility } from '../src/ui/visibility';

const run = (s: GameState, ticks: number) => {
  for (let i = 0; i < ticks; i++) step(s, []);
};

/** Flat grass to the west, open sea from x = 24 eastwards, both sides in the Modern Era. */
function sea(era = 6): GameState {
  const s = createGame(3, 64, { ai: [false, false] });
  const m = s.map;
  m.terrain.fill(Terrain.Grass);
  m.resource.fill(ResourceKind.None);
  m.elev.fill(0);
  for (let y = 0; y < m.height; y++) for (let x = 24; x < m.width; x++) m.terrain[idx(m, x, y)] = Terrain.Water;
  for (const p of s.players) {
    p.era = era;
    for (const l of ['naval', 'air', 'siege', 'missile', 'vehicle'] as const) p.lineEra[l] = era;
  }
  s.tick += 1;
  return s;
}
const NEW: EntityKind[] = ['submarine', 'destroyer', 'carrier', 'missileship'];

describe('fleet: data', () => {
  it('each new ship is built at the dock and unlocked and named from its first era', () => {
    for (const k of NEW) {
      expect(KINDS.dock.trains).toContain(k);
      expect(ERAS[KINDS[k].minEra!].unlocks).toContain(k);
      for (let e = KINDS[k].minEra!; e < 8; e++) expect(eraName(k, e, ''), `${k} ${e}`).not.toBe('');
    }
  });

  it('no two ships of an era share a name', () => {
    for (let e = 0; e < 8; e++) {
      const names = (['fisher', 'warship', 'siegeship', 'transport', ...NEW] as EntityKind[]).filter((k) => (KINDS[k].minEra ?? 0) <= e).map((k) => eraName(k, e, KINDS[k].name));
      expect(new Set(names).size, names.join()).toBe(names.length);
    }
  });
});

describe('fleet: the biggest ships need a building first', () => {
  it('an airfield for the carrier, an academy for the missile ship', () => {
    const s = sea();
    const dock = spawn(s, 'dock', 0, 21, 30);
    spawn(s, 'house', 0, 1, 1);
    Object.assign(s.players[0].resources, { wood: 3000, food: 3000, gold: 3000, stone: 3000 });
    for (const [ship, need, x] of [['carrier', 'airfield', 10], ['missileship', 'academy', 5]] as const) {
      expect(blockReason(s, dock, ship)).toBe(`Requires ${displayName(need, 6, s.players[0].faction)}`);
      const b = spawn(s, need, 0, x, 40);
      expect(blockReason(s, dock, ship)).toBeNull();
      removeEntity(s, b);
      expect(blockReason(s, dock, ship)).not.toBeNull();
    }
    expect(blockReason(s, dock, 'destroyer')).toBeNull();
  });
});

describe('submarines', () => {
  it('are hidden under water until something with sonar comes near', () => {
    const s = sea();
    const sub = spawn(s, 'submarine', 1, 40.5, 30.5);
    const far = spawn(s, 'destroyer', 0, 50.5, 30.5);
    s.c.combat[far].passive = true;
    const vis = new Visibility(s, 0);
    s.fog[0].fill(2);
    expect(underwater(s, sub)).toBe(true);
    expect(hiddenFrom(s, sub, 0)).toBe(true);
    expect(hiddenFrom(s, sub, 1)).toBe(false);
    expect(vis.canSee(sub)).toBe(false);
    expect(canHit(s, far, sub)).toBe(false);
    s.c.position[far].x = 47;
    run(s, 5);
    expect(hiddenFrom(s, sub, 0)).toBe(false);
    s.fog[0].fill(2);
    expect(vis.canSee(sub)).toBe(true);
    expect(canHit(s, far, sub)).toBe(true);
    // Lost again once the hunter has gone.
    removeEntity(s, far);
    run(s, 40);
    expect(hiddenFrom(s, sub, 0)).toBe(true);
  });

  it('only depth weapons reach them below; on the surface they are ships like any other', () => {
    const s = sea();
    const sub = spawn(s, 'submarine', 1, 40.5, 30.5);
    s.c.sub[sub].seen[0] = 1e9;
    const can = (k: EntityKind) => canHit(s, spawn(s, k, 0, 10.5, 10.5), sub);
    for (const k of ['destroyer', 'warship', 'submarine', 'bomber', 'aircraft'] as const) expect(can(k), k).toBe(true);
    for (const k of ['siegeship', 'missileship', 'fighter', 'ranged', 'tower', 'tank'] as const) expect(can(k), k).toBe(false);
    s.c.sub[sub].up = true;
    for (const k of ['siegeship', 'missileship', 'fighter', 'ranged', 'tower', 'tank'] as const) expect(can(k), k).toBe(true);
  });

  it('dive and surface on order: faster and in plain sight above', () => {
    const s = sea();
    const sub = spawn(s, 'submarine', 0, 40.5, 30.5);
    const below = speedFor(s, sub);
    step(s, [{ type: 'dive', player: 1, ids: [sub], down: false }]);
    expect(underwater(s, sub)).toBe(true); // not theirs to order
    step(s, [{ type: 'dive', player: 0, ids: [sub], down: false }]);
    expect(speedFor(s, sub)).toBeGreaterThan(below);
    expect(hiddenFrom(s, sub, 1)).toBe(false);
    step(s, [{ type: 'dive', player: 0, ids: [sub], down: true }]);
    expect(hiddenFrom(s, sub, 1)).toBe(true);
  });

  it('torpedo ships and docks, not the land, and give themselves away by firing', () => {
    const s = sea();
    const sub = spawn(s, 'submarine', 0, 40.5, 30.5);
    const dock = spawn(s, 'dock', 1, 21, 40);
    const house = spawn(s, 'house', 1, 21, 20);
    expect(canHit(s, sub, dock)).toBe(true);
    expect(canHit(s, sub, house)).toBe(false);
    const prey = spawn(s, 'transport', 1, 45.5, 30.5);
    const hp = s.c.health[prey];
    step(s, [{ type: 'attack', player: 0, ids: [sub], target: prey }]);
    run(s, 2);
    expect(s.missiles.length).toBe(1);
    expect(s.c.health[prey]).toBe(hp); // still running
    expect(hiddenFrom(s, sub, 1)).toBe(false);
    run(s, 40);
    expect(s.missiles.length).toBe(0);
    expect(s.c.health[prey]).toBeLessThan(hp);
  });

  it('beat a lone battle ship from ambush but lose to a destroyer that hears them', () => {
    const duel = (hunter: EntityKind) => {
      const s = sea();
      const sub = spawn(s, 'submarine', 0, 34.5, 30.5);
      const foe = spawn(s, hunter, 1, 46.5, 30.5);
      step(s, [{ type: 'attackMove', player: 1, ids: [foe], x: 34.5, y: 30.5 }]);
      for (let i = 0; i < 20 * 90 && s.c.kind[sub] && s.c.kind[foe]; i++) step(s, []);
      return s.c.kind[sub] ? 'sub' : 'foe';
    };
    expect(duel('siegeship')).toBe('sub');
    expect(duel('destroyer')).toBe('foe');
  });
});

describe('aircraft carriers', () => {
  it('build aeroplanes at sea that circle and follow the ship, and mend beside it', () => {
    const s = sea();
    s.players[0].resources = { wood: 5000, food: 5000, gold: 5000, stone: 5000 };
    for (let i = 0; i < 4; i++) spawn(s, 'house', 0, 4 + i * 3, 50);
    const ship = spawn(s, 'carrier', 0, 34.5, 30.5);
    step(s, [{ type: 'train', player: 0, ids: [ship], item: 'fighter' }]);
    run(s, 20 * 30);
    const plane = s.entities.find((id) => s.c.kind[id] === 'fighter')!;
    expect(plane).toBeDefined();
    expect(s.c.base[plane]).toBe(ship);
    step(s, [{ type: 'move', player: 0, ids: [ship], x: 50.5, y: 14.5 }]);
    s.c.health[plane] = 10;
    run(s, 20 * 40);
    const gap = () => Math.hypot(s.c.position[plane].x - s.c.position[ship].x, s.c.position[plane].y - s.c.position[ship].y);
    expect(gap()).toBeLessThan(5);
    expect(s.c.health[plane]).toBe(maxHpFor(s, plane));
    // Sent away for good, then called back.
    step(s, [{ type: 'move', player: 0, ids: [plane], x: 30.5, y: 10.5 }]);
    run(s, 20 * 20);
    expect(gap()).toBeGreaterThan(12);
    step(s, [{ type: 'base', player: 0, ids: [plane], target: ship }]);
    run(s, 20 * 20);
    expect(gap()).toBeLessThan(5);
    // The planes outlive their ship.
    removeEntity(s, ship);
    run(s, 40);
    expect(s.c.kind[plane]).toBe('fighter');
    expect(s.c.base[plane]).toBeUndefined();
  });
});

describe('missile ships', () => {
  it('hit from far beyond their own sight once an ally sees the target, and spare what is close', () => {
    const s = sea();
    const ship = spawn(s, 'missileship', 0, 35.5, 30.5);
    const house = spawn(s, 'house', 1, 24 - 2, 30);
    const hp = s.c.health[house];
    run(s, 40);
    expect(s.missiles.length).toBe(0); // in range but unseen
    const scout = spawn(s, 'drone', 0, 22.5, 24.5);
    run(s, 20 * 8);
    expect(s.c.health[house]).toBeLessThan(hp);
    removeEntity(s, scout);
    removeEntity(s, house);
    s.missiles = [];
    s.c.combat[ship].cooldown = 0;
    const close = spawn(s, 'transport', 1, 37.5, 30.5);
    run(s, 60);
    expect(s.missiles.length).toBe(0);
    expect(s.c.health[close]).toBe(maxHpFor(s, close));
    const at = s.c.position[ship];
    expect(Math.hypot(at.x - 35.5, at.y - 30.5)).toBeLessThan(1.5);
  });

  it('a missile lands even if the ship that fired it is gone, and burns whoever stands close', () => {
    const s = sea();
    const ship = spawn(s, 'missileship', 0, 34.5, 30.5);
    const a = spawn(s, 'melee', 1, 22.5, 30.5);
    const b = spawn(s, 'melee', 1, 22.5, 31.3);
    const own = spawn(s, 'worker', 0, 22.5, 29.7);
    for (const u of [a, b]) delete s.c.combat[u];
    const hp = [a, b, own].map((id) => s.c.health[id]);
    step(s, [{ type: 'attack', player: 0, ids: [ship], target: a }]);
    run(s, 2);
    expect(s.missiles.length).toBe(1);
    removeEntity(s, ship);
    run(s, 60);
    expect(s.c.health[a] ?? 0).toBeLessThan(hp[0]);
    expect(s.c.health[b] ?? 0).toBeLessThan(hp[1]);
    expect(s.c.health[own]).toBe(hp[2]);
  });
});

describe('fleet: saves', () => {
  it('round-trips mid-battle and plays on the same', () => {
    const s = sea();
    spawn(s, 'submarine', 0, 40.5, 30.5);
    spawn(s, 'warship', 1, 45.5, 30.5);
    spawn(s, 'missileship', 1, 50.5, 34.5);
    run(s, 25);
    const t = deserialize(serialize(s));
    run(s, 200);
    run(t, 200);
    expect(serialize(t)).toBe(serialize(s));
  });

  it('older saves load without missiles, submarines or bases', () => {
    const old = deserialize(serialize(sea()));
    const raw = old as unknown as { missiles?: unknown; c: { sub?: unknown; base?: unknown } };
    delete raw.missiles;
    delete raw.c.sub;
    delete raw.c.base;
    const s = normalizeState(old);
    expect(s.missiles).toEqual([]);
    expect(s.c.sub).toEqual({});
    expect(s.c.base).toEqual({});
  });
});

describe('fleet: the computer', () => {
  it('mixes its fleet and answers submarines with destroyers', () => {
    const fleet: Partial<Record<EntityKind, number>> = {};
    const have = (k: EntityKind) => fleet[k] ?? 0;
    for (let n = 0; n < 10; n++) {
      const k = nextShip(6, have, n, false);
      fleet[k] = have(k) + 1;
    }
    for (const k of ['destroyer', 'submarine', 'missileship', 'siegeship', 'warship'] as const) expect(have(k), k).toBeGreaterThan(0);
    expect(nextShip(6, (k) => (k === 'destroyer' ? 2 : 1), 6, false)).not.toBe('destroyer');
    expect(nextShip(6, (k) => (k === 'destroyer' ? 2 : 1), 6, true)).toBe('destroyer');
    expect(['warship', 'siegeship']).toContain(nextShip(3, () => 0, 0, true));
  });

  it('builds a carrier once it has a fleet, and saves up for it when poor', () => {
    const s = createGame(2, 64, { ai: [true, false], mapType: 'inlandsea' });
    for (const p of s.players) p.era = 6;
    const home = s.c.position[s.entities.find((id) => s.c.owner[id] === 0 && s.c.kind[id] === 'capital')!];
    const foe = s.c.position[s.entities.find((id) => s.c.owner[id] === 1 && s.c.kind[id] === 'capital')!];
    let at: [number, number] | null = null;
    for (let r = 1; r < 24 && !at; r++) at = findSpot(s, 'dock', home.x + 1.5, home.y + 1.5, r, r);
    const dock = spawn(s, 'dock', 0, at![0], at![1]);
    spawn(s, 'airfield', 0, 20, 1);
    const water = coastNear(s, at![0], at![1], 8)!;
    for (let i = 0; i < 6; i++) spawn(s, 'house', 0, 1 + i * 2, 1);
    for (let i = 0; i < 3; i++) spawn(s, 'destroyer', 0, water[0] + 0.5, water[1] + 0.5);
    const think = () => navyThink(s, 0, { home: [home.x + 1.5, home.y + 1.5], workers: [], saving: false, foeHome: [foe.x + 1.5, foe.y + 1.5] });
    Object.assign(s.players[0].resources, { wood: 100, food: 500, gold: 10 });
    expect(think()?.gold).toBe(costOf('carrier', s.players[0].faction).gold);
    expect(s.c.production[dock].queue).not.toContain('carrier');
    Object.assign(s.players[0].resources, { wood: 2000, food: 2000, gold: 2000 });
    think();
    expect(s.c.production[dock].queue).toContain('carrier');
  });
});
