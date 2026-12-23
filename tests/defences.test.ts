import { describe, expect, it } from 'vitest';
import { ResourceKind, Terrain } from '../src/engine/map';
import { createGame, deserialize, serialize, spawn, type EntityId, type GameState } from '../src/engine/state';
import { damageFor, levelOf, maxHpFor, rangeFor } from '../src/engine/stats';
import { DEFENCE_LEVELS, TOWER_KINDS, defenceEra, isTower } from '../src/entities/defences';
import { KINDS, damageOf, hasRally, unlocked, type EntityKind } from '../src/entities/types';
import { shotStyle } from '../src/entities/ballistics';
import { normalizeState } from '../src/save/format';
import { step } from '../src/systems';
import { SPLASH, garrisonBoost, hitDamage } from '../src/systems/combat';
import { blockReason, costOf, itemCost } from '../src/systems/production';

const run = (s: GameState, ticks: number) => {
  for (let i = 0; i < ticks; i++) step(s, []);
};

/** Open ground, no starting towns, both sides rich. */
function arena(era = 3): GameState {
  const s = createGame(3, 64, { ai: [false, false] });
  s.map.terrain.fill(Terrain.Grass);
  s.map.resource.fill(ResourceKind.None);
  s.map.elev.fill(0);
  for (const pl of s.players) {
    pl.era = era;
    pl.faction = 'ashen';
    pl.resources = { food: 9999, wood: 9999, gold: 9999, stone: 9999 };
  }
  return s;
}

/** An enemy that stands still and soaks up fire. */
function dummy(s: GameState, x: number, y: number, kind: EntityKind = 'melee'): EntityId {
  const id = spawn(s, kind, 1, x, y);
  s.c.health[id] = 1e6;
  if (s.c.combat[id]) s.c.combat[id].passive = true;
  return id;
}
const lost = (s: GameState, id: EntityId) => 1e6 - s.c.health[id];
const setLevel = (s: GameState, id: EntityId, level: number) => {
  s.c.level[id] = level;
  s.c.health[id] = maxHpFor(s, id);
};

describe('tower types', () => {
  it('have clearly different firepower, and a castle outguns them all', () => {
    const perSecond = (k: EntityKind) => (damageOf(k, 3) * (KINDS[k].shots?.[0] ?? 1)) / KINDS[k].attack!.cooldown;
    for (const k of TOWER_KINDS) expect(perSecond('castle')).toBeGreaterThan(perSecond(k));
    expect(new Set(TOWER_KINDS.map((k) => perSecond(k))).size).toBe(TOWER_KINDS.length);
    expect(KINDS.bombard.attack!.range).toBeGreaterThan(KINDS.tower.attack!.range);
  });

  it('a bombard blast hurts the target and whoever stands next to it, not those further off', () => {
    const s = arena();
    const t = spawn(s, 'bombard', 0, 30, 30);
    // Workers: they stay put while the shell is in the air.
    const hit = dummy(s, 37, 31, 'worker');
    const beside = dummy(s, 37.9, 31, 'worker');
    const far = dummy(s, 40.8, 31, 'worker');
    const one = hitDamage(s, t, hit);
    s.c.combat[t].cooldown = 0;
    for (let i = 0; i < 60 && !lost(s, hit); i++) step(s, []);
    expect(lost(s, hit)).toBeCloseTo(one, 0);
    expect(lost(s, beside)).toBeCloseTo(one * SPLASH, 0);
    expect(lost(s, far)).toBe(0);
  });

  it('a bombard tower cannot hit enemies at its foot; an arrow tower can', () => {
    for (const [kind, hurt] of [['bombard', false], ['tower', true]] as const) {
      const s = arena();
      spawn(s, kind, 0, 30, 30);
      const foe = dummy(s, 32.8, 31);
      run(s, 200);
      expect(lost(s, foe) > 0).toBe(hurt);
    }
  });

  it('do extra damage to the enemies they are built against', () => {
    const s = arena(5);
    const foot = dummy(s, 36, 31);
    const tank = dummy(s, 36, 33, 'tank');
    const ratio = (k: EntityKind) => {
      const t = spawn(s, k, 0, 20, 20);
      return hitDamage(s, t, tank) / hitDamage(s, t, foot);
    };
    expect(ratio('bombard')).toBeGreaterThan(ratio('tower'));
  });
});

describe('guard towers', () => {
  const ground = (era: number) => TOWER_KINDS.filter((k) => unlocked(k, era) && KINDS[k].garrison && !KINDS[k].airOnly);

  it('come in two types at most in any era: arrows or bullets, stones or rockets', () => {
    expect(ground(1)).toEqual(['tower']);
    for (const era of [3, 4, 5]) expect(ground(era)).toEqual(['tower', 'bombard']);
    for (const era of [6, 7]) expect(ground(era)).toEqual(['tower', 'rockettower']);
    expect([1, 3, 5, 6].map((era) => shotStyle('tower', era))).toEqual(['arrow', 'arrow', 'bullet', 'bullet']);
    expect([shotStyle('bombard', 3), shotStyle('bombard', 5), shotStyle('rockettower', 6)]).toEqual(['stone', 'shell', 'rocket']);
  });

  it('the stone tower becomes a rocket tower on reaching the Modern Era, keeping level, garrison and share of health', () => {
    const s = arena(5);
    const capital = spawn(s, 'capital', 0, 10, 10);
    const t = spawn(s, 'bombard', 0, 30, 30);
    const theirs = spawn(s, 'bombard', 1, 50, 50);
    setLevel(s, t, 2);
    s.c.health[t] /= 2;
    const man = spawn(s, 'ranged', 0, 30, 30);
    s.c.inside[man] = t;
    step(s, [{ type: 'train', player: 0, ids: [capital], item: 'advance' }]);
    for (let i = 0; i < 20 * 400 && s.players[0].era < 6; i++) step(s, []);
    expect(s.c.kind[t]).toBe('rockettower');
    expect(s.c.kind[theirs]).toBe('bombard');
    expect(levelOf(s, t)).toBe(2);
    expect(s.c.inside[man]).toBe(t);
    expect(s.c.health[t] / maxHpFor(s, t)).toBeCloseTo(0.5, 1);
    expect(blockReason(s, t, 'fortify')).toBeNull(); // no second wait for level III
  });
});

describe('castle', () => {
  it('shoots at several enemies at once', () => {
    const s = arena();
    const c = spawn(s, 'castle', 0, 28, 28);
    const foes = [0, 1, 2, 3, 4, 5].map((i) => dummy(s, 35, 27 + i));
    const hurt = () => foes.filter((f) => lost(s, f) > 0).length;
    for (let i = 0; i < 60 && !hurt(); i++) step(s, []);
    const volley = s.shots.filter((m) => m.from === c).length;
    run(s, 15); // the arrows for those further off are still in the air
    expect(hurt()).toBe(4);
    expect(volley).toBeLessThan(4);
  });

  it('shelters fifteen, each adding a little firepower, and trains its own soldiers', () => {
    const s = arena();
    const c = spawn(s, 'castle', 0, 28, 28);
    expect(KINDS.castle.garrison).toBe(15);
    s.c.inside[spawn(s, 'ranged', 0, 30, 30)] = c;
    expect(garrisonBoost(s, c)).toBeCloseTo(1.15);
    expect(blockReason(s, c, 'cavalry')).toBeNull();
    expect(hasRally('castle')).toBe(true);
  });

  it('opens in the Medieval Era', () => {
    expect(KINDS.castle.minEra).toBe(3);
  });
});

describe('tower and castle levels', () => {
  it('are bought at the building, cost resources, and make it stronger for good', () => {
    const s = arena();
    const t = spawn(s, 'tower', 0, 30, 30);
    s.c.health[t] /= 2;
    const before = { hp: maxHpFor(s, t), dmg: damageFor(s, t), range: rangeFor(s, t), stone: s.players[0].resources.stone };
    const cost = itemCost(s, t, 'fortify')!;
    step(s, [{ type: 'train', player: 0, ids: [t], item: 'fortify' }]);
    expect(s.players[0].resources.stone).toBe(before.stone - cost.stone!);
    expect(blockReason(s, t, 'fortify')).toBe('Already upgrading');
    run(s, 20 * DEFENCE_LEVELS[1].time + 5);
    expect(levelOf(s, t)).toBe(2);
    expect(maxHpFor(s, t)).toBeGreaterThan(before.hp);
    expect(damageFor(s, t)).toBeCloseTo(before.dmg * DEFENCE_LEVELS[1].damage);
    expect(rangeFor(s, t)).toBeCloseTo(before.range + 0.5);
    expect(s.c.health[t] / maxHpFor(s, t)).toBeCloseTo(0.5, 1);
  });

  it('wait for their era and stop at level III', () => {
    for (const k of [...TOWER_KINDS, 'castle'] as EntityKind[]) {
      if (k === 'rockettower') continue; // counts from the stone tower it takes over from
      const s = arena(KINDS[k].minEra!);
      const t = spawn(s, k, 0, 30, 30);
      expect(blockReason(s, t, 'fortify')).toMatch(/^Requires/);
      s.players[0].era = defenceEra(k, 2);
      expect(blockReason(s, t, 'fortify')).toBeNull();
      setLevel(s, t, 2);
      if (defenceEra(k, 3) > defenceEra(k, 2)) expect(blockReason(s, t, 'fortify')).toMatch(/^Requires/); // the last era has room for both
      s.players[0].era = defenceEra(k, 3);
      expect(blockReason(s, t, 'fortify')).toBeNull();
      setLevel(s, t, 3);
      expect(blockReason(s, t, 'fortify')).toBe('Fully upgraded');
    }
  });

  it('are refunded in full when cancelled', () => {
    const s = arena();
    const t = spawn(s, 'tower', 0, 30, 30);
    const before = { ...s.players[0].resources };
    step(s, [{ type: 'train', player: 0, ids: [t], item: 'fortify' }]);
    expect(s.players[0].resources).not.toEqual(before);
    step(s, [{ type: 'cancel', player: 0, ids: [t] }]);
    expect(s.players[0].resources).toEqual(before);
    expect(levelOf(s, t)).toBe(1);
  });

  it('each tower keeps its own level', () => {
    const s = arena();
    const [a, b] = [spawn(s, 'tower', 0, 30, 30), spawn(s, 'tower', 0, 40, 30)];
    step(s, [{ type: 'train', player: 0, ids: [a], item: 'fortify' }]);
    run(s, 20 * DEFENCE_LEVELS[1].time + 5);
    expect([levelOf(s, a), levelOf(s, b)]).toEqual([2, 1]);
  });

  it('a level III plain tower looses two shots', () => {
    const s = arena(4);
    setLevel(s, spawn(s, 'tower', 0, 30, 30), 3);
    const foes = [dummy(s, 36, 30), dummy(s, 36, 32)];
    run(s, 60);
    expect(foes.every((f) => lost(s, f) > 0)).toBe(true);
  });

  it('towers ignore rally points', () => {
    const s = arena();
    const t = spawn(s, 'tower', 0, 30, 30);
    step(s, [{ type: 'rally', player: 0, ids: [t], x: 10, y: 10 }]);
    expect(s.c.production[t].rallyX).toBe(-1);
  });
});

describe('saves', () => {
  it('levels round-trip and stay deterministic', () => {
    const s = arena();
    const c = spawn(s, 'castle', 0, 28, 28);
    setLevel(s, c, 2);
    for (let i = 0; i < 8; i++) spawn(s, i % 2 ? 'melee' : 'cavalry', 1, 38, 26 + i);
    run(s, 40);
    const copy = deserialize(serialize(s));
    expect(levelOf(copy, c)).toBe(2);
    run(s, 200);
    run(copy, 200);
    expect(serialize(copy)).toBe(serialize(s));
  });

  it('towers from older saves can be upgraded', () => {
    const s = arena();
    const t = spawn(s, 'tower', 0, 30, 30);
    delete s.c.production[t];
    delete (s.c as Partial<GameState['c']>).level;
    const loaded = normalizeState(s);
    expect(levelOf(loaded, t)).toBe(1);
    expect(blockReason(loaded, t, 'fortify')).toBeNull();
  });
});

describe('saves from when there were four tower types', () => {
  it('load with repeater and fire towers standing on as guard towers', () => {
    const s = arena(4);
    const [a, b] = [spawn(s, 'tower', 0, 30, 30), spawn(s, 'tower', 0, 40, 30)];
    const kinds = s.c.kind as Record<number, string>;
    kinds[a] = 'repeater';
    s.c.health[a] = 500;
    kinds[b] = 'firetower';
    s.c.health[b] = 1200;
    const late = spawn(s, 'bombard', 1, 50, 50);
    s.players[1].era = 6;
    const loaded = normalizeState(deserialize(serialize(s)));
    expect([a, b, late].map((id) => loaded.c.kind[id])).toEqual(['tower', 'tower', 'rockettower']);
    expect([a, b].map((id) => loaded.c.health[id])).toEqual([550, 1100]);
    run(loaded, 40);
  });
});

describe('computer opponent', () => {
  it('builds a castle, varies its towers and upgrades them when it has the stone', () => {
    const s = createGame(5, 64, { ai: [false, true] });
    const pl = s.players[1];
    pl.era = 4;
    const home = s.c.position[s.entities.find((id) => s.c.owner[id] === 1 && s.c.kind[id] === 'capital')!];
    for (let i = 0; i < 12; i++) spawn(s, 'worker', 1, home.x - 1, home.y + i * 0.3);
    const kinds = new Set<EntityKind>();
    let top = 1;
    for (let i = 0; i < 20 * 60 * 9; i++) {
      if (i % 200 === 0) pl.resources = { food: 3000, wood: 3000, gold: 3000, stone: 3000 };
      step(s, []);
      if (i % 200) continue;
      for (const id of s.entities) {
        if (s.c.owner[id] !== 1 || s.c.construction[id] !== undefined) continue;
        const k = s.c.kind[id];
        if (k === 'castle' || isTower(k)) kinds.add(k);
        top = Math.max(top, levelOf(s, id));
      }
    }
    expect(kinds.has('castle')).toBe(true);
    expect([...kinds].filter(isTower).length).toBeGreaterThan(1);
    expect(top).toBeGreaterThan(1);
    expect(costOf('castle', pl.faction).stone).toBeGreaterThan(0);
  }, 60_000);
});
