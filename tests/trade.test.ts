import { describe, expect, it } from 'vitest';
import { ResourceKind, Terrain } from '../src/engine/map';
import { createGame, deserialize, serialize, spawn, type GameState } from '../src/engine/state';
import { limitReached } from '../src/engine/world';
import { MARKET, MINT, TRADE_GOODS, mintRate } from '../src/entities/trade';
import { ERAS } from '../src/entities/eras';
import { KINDS } from '../src/entities/types';
import { normalizeState } from '../src/save/format';
import { step } from '../src/systems';
import { blockReason } from '../src/systems/production';
import { mintIncome, trade, tradeYield } from '../src/systems/trade';

function arena(era = 4): GameState {
  const s = createGame(3, 64, { ai: [false, false] });
  s.map.terrain.fill(Terrain.Grass);
  s.map.elev.fill(0);
  s.map.resource.fill(ResourceKind.None);
  for (const p of s.players) {
    p.resources = { food: 5000, wood: 5000, gold: 5000, stone: 5000 };
    p.era = era;
  }
  return s;
}
const run = (s: GameState, seconds: number) => {
  for (let i = 0; i < seconds * 20; i++) step(s, []);
};

describe('market', () => {
  it('swaps one resource for another by command, for what the button showed', () => {
    const s = arena();
    const m = spawn(s, 'market', 0, 30, 30);
    const n = tradeYield(s, 0, 'wood', 'gold', 100);
    expect(n).toBeGreaterThan(40);
    expect(n).toBeLessThan(100);
    step(s, [{ type: 'trade', player: 0, ids: [m], give: 'wood', get: 'gold', amount: 100 }]);
    expect(s.players[0].resources).toMatchObject({ wood: 4900, gold: 5000 + n, food: 5000, stone: 5000 });
  });

  it('needs a finished market of your own, enough goods and a proper amount', () => {
    const s = arena();
    const site = spawn(s, 'market', 0, 30, 30);
    s.c.construction[site] = 0.5;
    const theirs = spawn(s, 'market', 1, 40, 40);
    expect(trade(s, 0, site, 'wood', 'gold', 100)).toBe(false);
    expect(trade(s, 0, theirs, 'wood', 'gold', 100)).toBe(false);
    delete s.c.construction[site];
    for (const bad of [0, -100, 50, NaN, Infinity]) expect(trade(s, 0, site, 'wood', 'gold', bad)).toBe(false);
    expect(trade(s, 0, site, 'wood', 'wood', 100)).toBe(false);
    s.players[0].resources.wood = 99;
    expect(trade(s, 0, site, 'wood', 'gold', 100)).toBe(false);
    expect(s.players[0].resources).toEqual({ food: 5000, wood: 99, gold: 5000, stone: 5000 });
  });

  it('moves prices against the trader and lets them settle', () => {
    const s = arena();
    const m = spawn(s, 'market', 0, 30, 30);
    const first = tradeYield(s, 0, 'food', 'gold', 100);
    for (let i = 0; i < 5; i++) trade(s, 0, m, 'food', 'gold', 100);
    const after = tradeYield(s, 0, 'food', 'gold', 100);
    expect(after).toBeLessThan(first * 0.8);
    expect(s.players[1].prices).toEqual({ food: 1, wood: 1, gold: 1, stone: 1 });
    run(s, MARKET.settle);
    const later = tradeYield(s, 0, 'food', 'gold', 100);
    expect(later).toBeGreaterThan(after);
    run(s, MARKET.settle * 8);
    expect(s.players[0].prices).toEqual({ food: 1, wood: 1, gold: 1, stone: 1 });
  });

  it('sells a big lot for the same as small ones in a row', () => {
    const s = arena();
    const m = spawn(s, 'market', 0, 30, 30);
    const big = tradeYield(s, 0, 'stone', 'food', 500);
    for (let i = 0; i < 5; i++) trade(s, 0, m, 'stone', 'food', 100);
    // Each swap rounds down by itself.
    expect(5000 + big - s.players[0].resources.food).toBeGreaterThanOrEqual(0);
    expect(5000 + big - s.players[0].resources.food).toBeLessThanOrEqual(5);
  });

  it('never lets anyone grow rich by trading back and forth', () => {
    for (const give of TRADE_GOODS)
      for (const get of TRADE_GOODS) {
        if (give === get) continue;
        for (const lots of [1, 5, 20, 45]) {
          const s = arena();
          s.players[0].tech['study.bargaining'] = 3;
          const m = spawn(s, 'market', 0, 30, 30);
          const r = s.players[0].resources;
          for (const k of TRADE_GOODS) r[k] = 0;
          r[give] = lots * 100;
          while (trade(s, 0, m, give, get, 100));
          while (trade(s, 0, m, get, give, 100));
          expect(r[give] + r[get], `${give} to ${get}, ${lots} lots`).toBeLessThan(lots * 100);
        }
      }
  });

  it('never lets anyone grow rich by trading in circles', () => {
    const [a, b, c, d] = TRADE_GOODS;
    for (const ring of [[a, b, c], [c, b, a], [a, c, b, d], [d, c, a], [b, d, c, a]])
      for (const lots of [1, 8, 30]) {
        const s = arena();
        s.players[0].tech['study.bargaining'] = 3;
        const m = spawn(s, 'market', 0, 30, 30);
        const r = s.players[0].resources;
        for (const k of TRADE_GOODS) r[k] = 0;
        r[ring[0]] = lots * 100;
        for (let turn = 0; turn < 3; turn++) ring.forEach((k, i) => { while (trade(s, 0, m, k, ring[(i + 1) % ring.length], 100)); });
        expect(r[ring[0]], `${ring.join(' > ')}, ${lots} lots`).toBeLessThan(lots * 100);
      }
  });

  it('gives a better rate with Bargaining', () => {
    const s = arena();
    const before = tradeYield(s, 0, 'wood', 'stone', 100);
    s.players[0].tech['study.bargaining'] = 2;
    expect(tradeYield(s, 0, 'wood', 'stone', 100)).toBeGreaterThan(before);
  });
});

describe('mint', () => {
  it('strikes gold evenly, faster at each level', () => {
    const s = arena();
    const id = spawn(s, 'mint', 0, 30, 30);
    let last = 0;
    for (let lvl = 1; lvl <= 3; lvl++) {
      s.c.level[id] = lvl;
      const g0 = s.players[0].resources.gold;
      run(s, 30);
      const g1 = s.players[0].resources.gold;
      run(s, 30);
      const g2 = s.players[0].resources.gold;
      expect(g1 - g0).toBeCloseTo(mintRate(lvl) / 2, 5);
      expect(g2 - g1).toBeCloseTo(g1 - g0, 5);
      expect(g2 - g0).toBeGreaterThan(last);
      last = g2 - g0;
    }
    expect(MINT.perMinute).toHaveLength(3);
  });

  it('pays nothing while it is being built', () => {
    const s = arena();
    s.c.construction[spawn(s, 'mint', 0, 30, 30)] = 0.5;
    expect(mintIncome(s, 0)).toBe(0);
  });

  it('is raised at the building itself, an era at a time', () => {
    const s = arena(KINDS.mint.minEra!);
    const id = spawn(s, 'mint', 0, 30, 30);
    expect(blockReason(s, id, 'fortify')).toBe(`Requires ${ERAS[KINDS.mint.minEra! + 1].name}`);
    s.players[0].era++;
    step(s, [{ type: 'train', player: 0, ids: [id], item: 'fortify' }]);
    run(s, 30);
    expect(s.c.level[id]).toBe(2);
    expect(mintIncome(s, 0)).toBe(mintRate(2));
  });

  it('is limited in number', () => {
    const s = arena();
    const w = spawn(s, 'worker', 0, 20, 20);
    for (let i = 0; i < KINDS.mint.limit!; i++) {
      expect(limitReached(s, 0, 'mint')).toBe(false);
      step(s, [{ type: 'build', player: 0, ids: [w], kind: 'mint', x: 24 + i * 4, y: 24 }]);
    }
    expect(limitReached(s, 0, 'mint')).toBe(true);
    const wood = s.players[0].resources.wood;
    step(s, [{ type: 'build', player: 0, ids: [w], kind: 'mint', x: 24, y: 30 }]);
    expect(s.entities.filter((id) => s.c.kind[id] === 'mint')).toHaveLength(KINDS.mint.limit!);
    expect(s.players[0].resources.wood).toBe(wood);
  });
});

it('keeps prices in a save, and gives older saves the usual ones', () => {
  const s = arena();
  trade(s, 0, spawn(s, 'market', 0, 30, 30), 'wood', 'gold', 500);
  expect(deserialize(serialize(s)).players[0].prices).toEqual(s.players[0].prices);
  const old = deserialize(serialize(s));
  delete (old.players[0] as Partial<(typeof old.players)[0]>).prices;
  expect(normalizeState(old).players[0].prices).toEqual({ food: 1, wood: 1, gold: 1, stone: 1 });
});
