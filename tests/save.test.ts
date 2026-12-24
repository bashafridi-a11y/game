import { describe, expect, it } from 'vitest';
import { createGame, serialize, spawn, type GameState } from '../src/engine/state';
import { maxHpFor } from '../src/engine/stats';
import { KINDS } from '../src/entities/types';
import { step } from '../src/systems';
import { makeSave, normalizeState, parseSave, replaceState, SAVE_MAGIC, SAVE_VERSION, SaveError, slotKey } from '../src/save/format';

const NOW = new Date('2026-12-08T12:00:00Z');

/** AI vs AI so armies, veterancy, morale, research and fights all show up in the state. */
function midGame(seed: number, ticks: number): GameState {
  const s = createGame(seed, 64, { ai: [true, true] });
  for (let i = 0; i < ticks; i++) step(s, []);
  return s;
}

function roundTrip(s: GameState): GameState {
  const text = JSON.stringify(makeSave(s, { name: 'Test', kind: 'manual', player: 0, now: NOW }, { camera: { x: 1, y: 2, zoom: 1.5 } }));
  return parseSave(text).state;
}

describe('save files', () => {
  it('restore the exact sim state', () => {
    const s = midGame(11, 20 * 60 * 4);
    expect(serialize(roundTrip(s))).toBe(serialize(s));
  });

  it('keep the game deterministic after loading', () => {
    const a = midGame(23, 20 * 60 * 5);
    const b = roundTrip(a);
    // Both continue for 6 more minutes, with the same player orders.
    for (let i = 0; i < 20 * 60 * 6; i++) {
      const cmds = i === 100 ? [{ type: 'stop' as const, player: 0, ids: a.entities.slice(0, 5) }] : [];
      step(a, cmds.map((c) => ({ ...c, ids: [...c.ids] })));
      step(b, cmds.map((c) => ({ ...c, ids: [...c.ids] })));
    }
    expect(b.tick).toBe(a.tick);
    expect(serialize(b)).toBe(serialize(a));
   }, 30000);

  it('keep veterancy, morale, research and AI memory', () => {
    const s = midGame(5, 20 * 60 * 10);
    const r = roundTrip(s);
    expect(r.c.vet).toEqual(s.c.vet);
    expect(r.players.map((p) => [p.era, p.tech, p.faction])).toEqual(s.players.map((p) => [p.era, p.tech, p.faction]));
    expect(r.ai).toEqual(s.ai);
    expect(r.rng).toEqual(s.rng);
    expect(r.fog[0]).toBeInstanceOf(Uint8Array);
  }, 30_000);

  it('carry list metadata and UI extras', () => {
    const s = midGame(3, 200);
    const f = parseSave(JSON.stringify(makeSave(s, { name: 'My Keep', kind: 'quick', player: 0, now: NOW }, { camera: { x: 5 } }, 'quicksave'))).file;
    expect(f.meta).toMatchObject({ slot: 'quicksave', name: 'My Keep', kind: 'quick', tick: 200, seed: 3, era: 0, savedAt: NOW.toISOString(), version: SAVE_VERSION });
    expect(f.meta.eraName).toBeTruthy();
    expect(f.meta.factionName).toBeTruthy();
    expect(f.extras).toEqual({ camera: { x: 5 } });
  });

  it('serialize any new top-level state automatically', () => {
    const s = midGame(4, 50) as GameState & { difficulty?: string; extra?: { groups: number[][] } };
    s.difficulty = 'hard';
    s.extra = { groups: [[1, 2], [3]] };
    const r = roundTrip(s) as typeof s;
    expect(r.difficulty).toBe('hard');
    expect(r.extra).toEqual({ groups: [[1, 2], [3]] });
  });
});

describe('old and bad saves', () => {
  it('fill fields an older build did not have', () => {
    const s = midGame(8, 20 * 60 * 3);
    const old = JSON.parse(serialize(s));
    // Pretend the save predates veterancy, morale, research and the message feed.
    delete old.c.vet;
    delete old.messages;
    for (const p of old.players) delete p.tech;
    for (const a of Object.values(old.ai) as Record<string, unknown>[]) delete a.greeted;
    for (const w of Object.values(old.c.worker) as Record<string, unknown>[]) delete w.stuck;
    const text = JSON.stringify({ magic: SAVE_MAGIC, version: 0, meta: {}, state: JSON.stringify(old) });
    const r = parseSave(text).state;
    expect(r.c.vet).toEqual({});
    expect(r.messages).toEqual([]);
    expect(r.players[0].tech).toEqual({});
    for (const a of Object.values(r.ai)) expect(a.greeted).toBe(false);
    for (const w of Object.values(r.c.worker)) expect(w.stuck).toBe(0);
    // And the game runs on.
    for (let i = 0; i < 400; i++) step(r, []);
    expect(r.tick).toBe(s.tick + 400);
  });

  it('bring troops that were waiting for a refit up to their era', () => {
    const s = createGame(8, 64, { ai: [false, false] });
    const at = s.c.position[s.entities[0]];
    s.players[0].era = 3;
    const behind = spawn(s, 'melee', 0, at.x + 5, at.y + 5);
    const fresh = spawn(s, 'ranged', 0, at.x + 6, at.y + 5);
    const b = spawn(s, 'barracks', 0, at.x + 7, at.y);
    const old = JSON.parse(serialize(s));
    // Version 1: foot stayed in the Stone Age at half health, missiles were refitted, one refit is under way.
    old.players[0].lineEra = { missile: 3 };
    old.players[1].lineEra = {};
    old.c.health[behind] = KINDS.melee.maxHp / 2;
    old.c.production[b].queue = ['refit.foot', 'melee'];
    old.c.production[b].progress = 9;
    const r = parseSave(JSON.stringify({ magic: SAVE_MAGIC, version: 1, meta: {}, state: JSON.stringify(old) })).state;
    expect(r.c.health[behind] / maxHpFor(r, behind)).toBeCloseTo(0.5, 1);
    expect(r.c.health[fresh]).toBe(maxHpFor(r, fresh));
    expect(r.c.production[b]).toMatchObject({ queue: ['melee'], progress: 0 });
    expect(r.players[0]).not.toHaveProperty('lineEra');
  });

  it('refuse saves from a newer build, junk and other files with a clear message', () => {
    const newer = JSON.stringify({ magic: SAVE_MAGIC, version: SAVE_VERSION + 1, meta: {}, state: '{}' });
    expect(() => parseSave(newer)).toThrow(/newer version/);
    expect(() => parseSave('{not json')).toThrow(SaveError);
    expect(() => parseSave('{"hello":1}')).toThrow(/not a Nations Through Fire save/);
    expect(() => parseSave(JSON.stringify({ magic: SAVE_MAGIC, version: 1, state: '{"tick":1}' }))).toThrow(/damaged/);
  });

  it('normalize leaves a current state untouched', () => {
    const s = midGame(2, 300);
    const before = serialize(s);
    expect(serialize(normalizeState(s))).toBe(before);
  });
});

describe('loading into a running game', () => {
  it('replaces the state in place so every holder sees it', () => {
    const live = midGame(1, 500) as GameState & { stale?: number };
    live.stale = 1;
    const saved = midGame(99, 100);
    const ref = live;
    replaceState(live, roundTrip(saved));
    expect(ref).toBe(live);
    expect(live.seed).toBe(99);
    expect(live.stale).toBeUndefined();
    expect(serialize(live)).toBe(serialize(saved));
  });

  it('makes slot names safe for file names', () => {
    expect(slotKey('My Great Empire!')).toBe('my-great-empire');
    expect(slotKey('../../etc/passwd')).toBe('etc-passwd');
    expect(slotKey('   ')).toBe('save');
  });
});
