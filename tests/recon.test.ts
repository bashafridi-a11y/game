import { describe, expect, it } from 'vitest';
import { idx } from '../src/engine/map';
import { createGame, deserialize, revealAll, scanRadius, serialize, sightOf, spawn, type EntityId, type GameState } from '../src/engine/state';
import { DEFAULT_KEYS } from '../src/ui/settings';
import { KINDS, SCAN } from '../src/entities/types';
import { maxHpFor } from '../src/engine/stats';
import { normalizeState } from '../src/save/format';
import { step } from '../src/systems';
import { orderAttack } from '../src/systems/combat';
import { blockReason, frontTime } from '../src/systems/production';
import { crossesGuns } from '../src/systems/recon';
import { scanMarks } from '../src/render/scans';

/** Two human sides in the Modern Era with full stores, a station for player 0. */
function modern(seed = 3): { s: GameState; st: EntityId } {
  const s = createGame(seed, 64, { ai: [false, false] });
  for (const p of s.players) {
    p.era = 6;
    p.resources = { food: 5000, wood: 5000, gold: 5000, stone: 5000 };
  }
  return { s, st: spawn(s, 'satstation', 0, 20, 14) };
}
const run = (s: GameState, n: number) => {
  for (let i = 0; i < n; i++) step(s, []);
};
const dronesOf = (s: GameState, p = 0) => s.entities.filter((id) => s.c.kind[id] === 'drone' && s.c.owner[id] === p);

describe('satellite station', () => {
  it('opens in the Modern Era and trains drones that patrol by themselves', () => {
    expect(KINDS.satstation.minEra).toBe(6);
    const { s, st } = modern();
    const explored = () => s.fog[0].reduce((n, f) => n + (f ? 1 : 0), 0);
    step(s, [{ type: 'train', player: 0, ids: [st], item: 'drone' }]);
    run(s, Math.ceil(frontTime(s, st)) * 20 + 20);
    const [d] = dronesOf(s);
    expect(s.c.survey[d]).toBeDefined();
    expect(s.c.vet[d]).toBeUndefined();
    const before = explored();
    run(s, 20 * 60);
    expect(explored()).toBeGreaterThan(before * 1.5);
    // Any other order takes it off patrol; the survey order puts it back.
    step(s, [{ type: 'move', player: 0, ids: [d], x: 30.5, y: 30.5 }]);
    expect(s.c.survey[d]).toBeUndefined();
    run(s, 20 * 30);
    expect(Math.hypot(s.c.position[d].x - 30.5, s.c.position[d].y - 30.5)).toBeLessThan(0.5);
    step(s, [{ type: 'survey', player: 0, ids: [d, st] }]);
    run(s, 20);
    expect(s.c.mover[d]).toBeDefined();
    expect(s.c.survey[st]).toBeUndefined();
  });

  it('sends a drone to the rally point when there is one', () => {
    const { s, st } = modern();
    step(s, [{ type: 'rally', player: 0, ids: [st], x: 28, y: 20 }, { type: 'train', player: 0, ids: [st], item: 'drone' }]);
    run(s, 20 * 30);
    const [d] = dronesOf(s);
    expect(s.c.survey[d]).toBeUndefined();
    expect(Math.hypot(s.c.position[d].x - 28, s.c.position[d].y - 20)).toBeLessThan(1.5);
  });

  it('drones are out of reach of ground soldiers but not of anti-air', () => {
    const { s } = modern();
    const d = spawn(s, 'drone', 0, 32.5, 32.5);
    const foot = spawn(s, 'melee', 1, 32.5, 33.5);
    orderAttack(s, foot, d);
    run(s, 20 * 4);
    expect(s.c.health[d]).toBe(maxHpFor(s, d));
    for (let i = 0; i < 4; i++) spawn(s, 'ranged', 1, 33.5 + i * 0.5, 33.5);
    run(s, 20 * 30);
    expect(s.c.kind[d]).toBeUndefined();
  });

  it('a patrol keeps clear of guns', () => {
    const gun: [number, number, number][] = [[10, 10, 4]];
    expect(crossesGuns(gun, 0, 10, 20, 10)).toBe(true);
    expect(crossesGuns(gun, 0, 15, 20, 15)).toBe(false);
    expect(crossesGuns(gun, 0, 10, 5, 10)).toBe(false);
  });
});

describe('satellite scan', () => {
  it('is paid for, lifts the fog anywhere for a while, then lets it fall', () => {
    const { s, st } = modern();
    const far = idx(s.map, 50, 50);
    step(s, [{ type: 'scan', player: 0, ids: [st], x: 50.5, y: 50.5 }]);
    expect(s.scans).toHaveLength(0); // nothing ready yet
    const gold = s.players[0].resources.gold;
    step(s, [{ type: 'train', player: 0, ids: [st], item: 'scan' }]);
    expect(s.players[0].resources.gold).toBe(gold - SCAN.cost.gold);
    run(s, SCAN.time * 20 + 5);
    expect(s.c.production[st].ready).toBe(1);
    expect(s.fog[0][far]).toBe(0);
    step(s, [{ type: 'scan', player: 1, ids: [st], x: 50.5, y: 50.5 }]); // not the enemy's to use
    expect(s.c.production[st].ready).toBe(1);
    step(s, [{ type: 'scan', player: 0, ids: [st], x: 50.5, y: 50.5 }]);
    run(s, 5);
    expect(s.c.production[st].ready).toBe(0);
    expect(s.fog[0][far]).toBe(2);
    // Only its owner sees the ring.
    expect(scanMarks(s, 0, null)).toHaveLength(1);
    expect(scanMarks(s, 1, null)).toHaveLength(0);
    expect(deserialize(serialize(s)).scans).toEqual(s.scans);
    run(s, SCAN.seconds * 20 + 5);
    expect(s.scans).toHaveLength(0);
    expect(s.fog[0][far]).toBe(1);
  });

  it('gets better with the station’s own studies', () => {
    const { s, st } = modern();
    const d = spawn(s, 'drone', 0, 30.5, 30.5);
    const at = () => [sightOf(s, d), sightOf(s, st), scanRadius(s, 0)];
    const before = at();
    s.c.production[st].queue.push('scan');
    const t = frontTime(s, st);
    expect(blockReason(s, st, 'study.optics')).toBeNull();
    expect(blockReason(s, st, 'study.masonry')).not.toBeNull();
    Object.assign(s.players[0].tech, { 'study.optics': 2, 'study.widebeam': 1, 'study.constellation': 1 });
    at().forEach((v, i) => expect(v).toBeGreaterThan(before[i]));
    expect(frontTime(s, st)).toBeLessThan(t);
    revealAll(s);
    expect(s.fog[0][idx(s.map, 30 + 11, 30)]).toBe(2);
  });

  it('older saves load without scans or patrols', () => {
    const { s } = modern();
    const old = JSON.parse(serialize(s));
    delete old.scans;
    delete old.c.survey;
    const loaded = normalizeState(deserialize(JSON.stringify(old)));
    expect(loaded.scans).toEqual([]);
    run(loaded, 5);
    expect(loaded.c.survey).toEqual({});
  });

  it('has a free key of its own', () => {
    expect(Object.values(DEFAULT_KEYS).filter((k) => k === DEFAULT_KEYS.survey)).toHaveLength(1);
  });
});

describe('computer opponent', () => {
  it('builds a station, keeps drones on patrol and looks before it attacks', () => {
    const s = createGame(6, 64, { ai: [false, true] });
    const pl = s.players[1];
    pl.era = 6;
    const home = s.c.position[s.entities.find((id) => s.c.owner[id] === 1 && s.c.kind[id] === 'capital')!];
    for (let i = 0; i < 18; i++) spawn(s, 'worker', 1, home.x - 1, home.y + i * 0.2);
    for (let i = 0; i < 3; i++) spawn(s, 'castle', 0, 24 + i * 5, 6); // the other side holds out
    let scans = 0;
    let patrols = 0;
    for (let i = 0; i < 20 * 60 * 9 && s.winner < 0 && !(scans && patrols); i++) {
      if (i % 200 === 0) pl.resources = { food: 2500, wood: 2500, gold: 2500, stone: 2500 };
      step(s, []);
      scans = Math.max(scans, s.scans.filter((k) => k.player === 1).length);
      patrols = Math.max(patrols, dronesOf(s, 1).filter((id) => s.c.survey[id]).length);
    }
    expect(patrols).toBeGreaterThan(0);
    expect(scans).toBeGreaterThan(0);
  }, 90_000);
});
