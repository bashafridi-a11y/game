import { describe, expect, it } from 'vitest';
import { createGame, deserialize, populationOf, serialize, spawn, type GameState } from '../src/engine/state';
import { step } from '../src/systems';
import { startMission } from '../src/systems/mission';
import { canPutDown } from '../src/systems/putDown';
import { KILL_CONFIRM_MS, KillConfirm } from '../src/ui/killConfirm';
import { DEFAULT_KEYS, isKey, keyLabel } from '../src/ui/settings';

const game = () => createGame(3, 64, { ai: [false, false] });
const putDown = (s: GameState, ids: number[], player = 0) => step(s, [{ type: 'putDown', player, ids }]);

describe('killing own units', () => {
  it('kills the chosen units at once, frees their room and refunds nothing', () => {
    const s = game();
    const a = spawn(s, 'melee', 0, 30, 30);
    const b = spawn(s, 'worker', 0, 31, 30);
    const keep = spawn(s, 'melee', 0, 32, 30);
    const [pop, stock, morale] = [populationOf(s, 0).current, { ...s.players[0].resources }, s.c.vet[keep].morale];
    putDown(s, [a, b]);
    expect([a, b].map((id) => s.c.kind[id])).toEqual([undefined, undefined]);
    expect(s.c.kind[keep]).toBe('melee');
    expect(s.c.vet[keep].morale).toBe(morale);
    expect(populationOf(s, 0).current).toBe(pop - 2);
    expect(s.players[0].resources).toEqual(stock);
  });

  it('leaves enemies, buildings and sheltering units alone', () => {
    const s = game();
    const enemy = spawn(s, 'melee', 1, 30, 30);
    const tower = spawn(s, 'tower', 0, 34, 34);
    const inside = spawn(s, 'ranged', 0, 33, 33);
    s.c.inside[inside] = tower;
    putDown(s, [enemy, tower, inside, 99999]);
    for (const id of [enemy, tower, inside]) expect(s.c.kind[id]).toBeDefined();
  });

  it('works on units that broke and ran', () => {
    const s = game();
    const a = spawn(s, 'melee', 0, 30, 30);
    s.c.vet[a].rout = 100;
    putDown(s, [a]);
    expect(s.c.kind[a]).toBeUndefined();
  });

  it('spares whoever a chapter is lost without, in loaded games too', () => {
    let guarded = 0;
    for (const [id, group] of [['caravan', 'carts'], ['kingsroad', 'courier'], ['lanterns', 'scholars'], ['greatgun', 'gun']] as const) {
      const s = deserialize(serialize(startMission(id, 1)));
      const story = s.mission!.groups[group];
      const other = spawn(s, 'cavalry', 0, 30, 30);
      putDown(s, [...story, other]);
      for (const u of story) expect(s.c.kind[u]).toBeDefined();
      expect(s.c.kind[other]).toBeUndefined();
      guarded += story.length;
    }
    expect(guarded).toBeGreaterThan(10);
  });

  it('spares a ship that carries one of them', () => {
    const s = startMission('caravan', 1);
    const ship = spawn(s, 'transport', 0, 30, 30);
    expect(canPutDown(s, ship, 0)).toBe(true);
    s.c.inside[s.mission!.groups.carts[0]] = ship;
    expect(canPutDown(s, ship, 0)).toBe(false);
  });
});

describe('the Kill button', () => {
  it('needs two presses for the same units, soon after each other', () => {
    const c = new KillConfirm();
    expect(c.press([1, 2], 0)).toBe(false);
    expect(c.asked([1, 2], 100)).toBe(true);
    expect(c.press([1, 2], 200)).toBe(true);
    expect(c.press([1, 2], 300)).toBe(false); // starts over
    expect(c.press([3], 400)).toBe(false); // other units
    expect(c.press([3], 400 + KILL_CONFIRM_MS)).toBe(false); // too late
    expect(c.press([3], 500 + KILL_CONFIRM_MS)).toBe(true);
  });

  it('forgets the question when the selection changes in between', () => {
    const c = new KillConfirm();
    c.press([1], 0);
    c.asked([2], 10);
    expect(c.press([1], 20)).toBe(false);
  });

  it('answers to both Delete keys', () => {
    expect(isKey({ key: 'Backspace' }, 'killUnits')).toBe(true);
    expect(isKey({ key: 'Delete' }, 'killUnits')).toBe(true);
    expect(isKey({ key: 'Delete' }, 'stop')).toBe(false);
    expect(keyLabel(DEFAULT_KEYS.killUnits)).toBe('Delete');
  });
});
