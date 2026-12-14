import { describe, expect, it } from 'vitest';
import { ResourceKind, Terrain, idx } from '../src/engine/map';
import { createGame, deserialize, serialize, spawn, type GameState } from '../src/engine/state';
import { step } from '../src/systems';
import { counterScore, keepsPaths, unitPower } from '../src/systems/ai';
import { DIFFICULTIES } from '../src/entities/difficulty';
import { KINDS, type EntityKind } from '../src/entities/types';
import { LINES } from '../src/entities/upgrades';

const run = (s: GameState, ticks: number) => {
  for (let i = 0; i < ticks; i++) step(s, []);
};

function arena(era = 0): GameState {
  const s = createGame(3, 64, { ai: [false, false] });
  s.map.terrain.fill(Terrain.Grass);
  s.map.resource.fill(ResourceKind.None);
  s.map.elev.fill(0);
  for (const pl of s.players) {
    pl.era = era;
    for (const l of LINES) pl.lineEra[l.id] = era;
  }
  return s;
}

/** Equal-cost fight in the open: share of side A left minus share of side B left. */
function duel(a: EntityKind, b: EntityKind, era: number, budget = 1500): number {
  const s = arena(era);
  for (const id of [...s.entities]) if (KINDS[s.c.kind[id]].isBuilding) s.c.position[id] = { x: -50, y: -50 };
  const value = (k: EntityKind) => Object.values(KINDS[k].cost).reduce((x, y) => x + (y ?? 0), 0);
  const ids: number[][] = [[], []];
  [a, b].forEach((k, side) => {
    const n = Math.round(budget / value(k));
    for (let i = 0; i < n; i++) ids[side].push(spawn(s, k, side, side ? 38 + (i % 3) : 26 - (i % 3), 24 + Math.floor(i / 3) * 1.2));
  });
  step(s, [
    { type: 'attackMove', player: 0, ids: ids[0], x: 40, y: 28 },
    { type: 'attackMove', player: 1, ids: ids[1], x: 24, y: 28 },
  ]);
  const left = (side: number) => ids[side].filter((id) => s.c.kind[id] !== undefined).length / ids[side].length;
  for (let t = 0; t < 20 * 180 && left(0) > 0 && left(1) > 0; t++) step(s, []);
  return left(0) - left(1);
}

describe('unit balance (equal cost, open field)', () => {
  it('foot, bow and horse beat each other in a circle', () => {
    expect(duel('ranged', 'melee', 2)).toBeGreaterThan(0); // bow beats foot
    expect(duel('melee', 'cavalry', 2)).toBeGreaterThan(0); // spear beats horse
    expect(duel('cavalry', 'ranged', 2)).toBeGreaterThan(0); // horse beats bow
  });

  it('tanks beat the old lines, gunships beat tanks, rocket teams beat gunships', () => {
    expect(duel('tank', 'melee', 6)).toBeGreaterThan(0);
    expect(duel('tank', 'cavalry', 6)).toBeGreaterThan(0);
    expect(duel('aircraft', 'tank', 6)).toBeGreaterThan(0);
    expect(duel('ranged', 'aircraft', 6)).toBeGreaterThan(0);
  }, 30_000);
});

describe('AI tactics', () => {
  it('counter-picks against what it has seen', () => {
    const s = createGame(3, 64, { ai: [false, true], factions: ['ashen', 'ashen'], difficulty: 2 });
    s.ai[1].intel = { cavalry: 8 };
    expect(counterScore(s, 1, 'melee')).toBeGreaterThan(counterScore(s, 1, 'ranged'));
    s.ai[1].intel = { infantry: 8 };
    expect(counterScore(s, 1, 'ranged')).toBeGreaterThan(counterScore(s, 1, 'cavalry'));
    s.ai[1].intel = { air: 6 };
    expect(counterScore(s, 1, 'ranged')).toBeGreaterThan(counterScore(s, 1, 'melee'));
    expect(counterScore(s, 1, 'ranged')).toBeGreaterThan(counterScore(s, 1, 'tank'));
  });

  it('never plugs the only gap through a forest with a building', () => {
    const s = arena();
    // A wall of trees across row 20 with a three-tile gap at x = 30..32.
    for (let x = 0; x < 64; x++) if (x < 30 || x > 32) {
      s.map.resource[idx(s.map, x, 20)] = ResourceKind.Tree;
      s.map.amount[idx(s.map, x, 20)] = 100;
    }
    expect(keepsPaths(s, 'house', 30, 19)).toBe(true); // half on the gap: the third tile stays open
    expect(keepsPaths(s, 'barracks', 30, 19)).toBe(false); // fills the gap
    expect(keepsPaths(s, 'barracks', 40, 10)).toBe(true); // open field
  });

  it('a Normal AI scouts the enemy base and remembers what it saw', () => {
    const s = createGame(7, 64, { ai: [false, true], factions: ['ashen', 'iron'], difficulty: 1 });
    const cap0 = s.entities.find((id) => s.c.owner[id] === 0 && s.c.kind[id] === 'capital')!;
    const p = s.c.position[cap0];
    for (let i = 0; i < 4; i++) spawn(s, 'melee', 0, p.x + 4 + i * 0.6, p.y + 4);
    let scouted = false;
    for (let t = 0; t < 20 * 60 * 5 && !Object.keys(s.ai[1].intel).length; t++) {
      step(s, []);
      if (s.ai[1].scout) scouted = true;
    }
    expect({ scouted, tick: s.tick, intel: s.ai[1].intel }).toMatchObject({ scouted: true });
    expect(s.ai[1].intel.infantry).toBeGreaterThan(0);
  }, 30_000);

  it('pulls a beaten wave back home instead of losing it', () => {
    const s = arena(2);
    s.players[1].ai = true;
    s.ai[1] = structuredClone(createGame(3, 64, { ai: [false, true], difficulty: 2 }).ai[1]);
    const capB = s.entities.find((id) => s.c.owner[id] === 1 && s.c.kind[id] === 'capital')!;
    const capA = s.entities.find((id) => s.c.owner[id] === 0 && s.c.kind[id] === 'capital')!;
    const a = s.c.position[capA];
    // Player 1's wave of four meets twenty of player 0's soldiers outside their capital.
    const wave = [0, 1, 2, 3].map((i) => spawn(s, 'melee', 1, a.x + 8 + i * 0.6, a.y + 8));
    for (let i = 0; i < 20; i++) spawn(s, 'ranged', 0, a.x + 4 + (i % 5) * 0.6, a.y + 4 + Math.floor(i / 5) * 0.6);
    s.ai[1].wave = [...wave];
    s.ai[1].wavePower = wave.reduce((t, id) => t + unitPower(s, id), 0) * 2;
    s.ai[1].waveX = a.x;
    s.ai[1].waveY = a.y;
    s.ai[1].nextAttack = 1e9;
    expect(capB).toBeDefined();
    run(s, 20 * 2);
    expect(s.ai[1].wave.length).toBe(0);
    expect(s.messages.some((m) => m.from === 1 && /back|Fall|Recall|come about/i.test(m.text))).toBe(true);
  });

  it('Brutal is the strongest level and still gets nothing for free', () => {
    const brutal = DIFFICULTIES.find((d) => d.id === 'brutal')!;
    const hard = DIFFICULTIES.find((d) => d.id === 'hard')!;
    expect(brutal.think).toBeLessThan(hard.think);
    expect(brutal.firstAttack).toBeLessThan(hard.firstAttack);
    expect(brutal.counter).toBeGreaterThan(hard.counter);
    const s = createGame(7, 64, { difficulty: 3 });
    const n = createGame(7, 64, { difficulty: 1 });
    expect(s.ai[1].level).toBe(3);
    expect(s.players[1].resources).toEqual(n.players[1].resources);
  });

  it('AI memory survives a save', () => {
    const s = createGame(7, 64, { ai: [true, true], difficulty: 3 });
    run(s, 20 * 60 * 3);
    const back = deserialize(serialize(s));
    expect(back.ai).toEqual(s.ai);
  }, 30_000);
});
