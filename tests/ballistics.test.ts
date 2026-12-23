import { describe, expect, it } from 'vitest';
import { ResourceKind, Terrain } from '../src/engine/map';
import { createGame, deserialize, removeEntity, serialize, spawn, type EntityId, type GameState } from '../src/engine/state';
import { armourFor, damageFor, maxHpFor } from '../src/engine/stats';
import { HIT_RADIUS, LEAD, flightTicks, lobbed } from '../src/entities/ballistics';
import { RANKS } from '../src/entities/upgrades';
import { step } from '../src/systems';
import { gainXp } from '../src/systems/combat';
import { leadOf } from '../src/systems/shots';

const run = (s: GameState, ticks: number) => {
  for (let i = 0; i < ticks; i++) step(s, []);
};

function arena(): GameState {
  const s = createGame(3, 64, { ai: [false, false] });
  s.map.terrain.fill(Terrain.Grass);
  s.map.resource.fill(ResourceKind.None);
  s.map.elev.fill(0);
  return s;
}

/** An enemy worker (stands still) with a lot of health. */
function mark(s: GameState, x: number, y: number): EntityId {
  const id = spawn(s, 'worker', 1, x, y);
  s.c.health[id] = 1e6;
  return id;
}

/** Run until `id` has just fired. */
function fire(s: GameState, id: EntityId, target: EntityId): void {
  step(s, [{ type: 'attack', player: 0, ids: [id], target }]);
  for (let i = 0; i < 100 && !s.shots.length; i++) step(s, []);
  expect(s.shots).toHaveLength(1);
}

describe('shots in flight', () => {
  it('do their damage when they land, not when they are fired', () => {
    const s = arena();
    const bow = spawn(s, 'ranged', 0, 30.5, 30.5);
    const foe = mark(s, 34.5, 30.5);
    fire(s, bow, foe);
    expect(s.c.health[foe]).toBe(1e6);
    run(s, s.shots[0].impact - s.tick + 1);
    expect(s.c.health[foe]).toBeLessThan(1e6);
  });

  it('take longer over a longer way, and stones longer than bullets', () => {
    expect(flightTicks('arrow', 'ranged', 8)).toBeGreaterThan(flightTicks('arrow', 'ranged', 4));
    expect(flightTicks('stone', 'siege', 6)).toBeGreaterThan(flightTicks('bullet', 'ranged', 6));
  });

  it('still land when the shooter has fallen', () => {
    const s = arena();
    const bow = spawn(s, 'ranged', 0, 30.5, 30.5);
    const foe = mark(s, 34.5, 30.5);
    fire(s, bow, foe);
    removeEntity(s, bow);
    run(s, 20);
    expect(s.c.health[foe]).toBeLessThan(1e6);
  });

  it('strike whoever stands beside a target that is already dead', () => {
    const s = arena();
    const bow = spawn(s, 'ranged', 0, 30.5, 30.5);
    const foe = mark(s, 34.5, 30.5);
    const beside = mark(s, 34.5, 31.1);
    const far = mark(s, 34.5, 32.5);
    fire(s, bow, foe);
    removeEntity(s, foe);
    run(s, 12);
    expect(s.c.health[beside]).toBeLessThan(1e6);
    expect(s.c.health[far]).toBe(1e6);
  });

  it('survive a save half way', () => {
    const s = arena();
    const bow = spawn(s, 'ranged', 0, 30.5, 30.5);
    fire(s, bow, mark(s, 34.5, 30.5));
    const t = deserialize(serialize(s));
    run(s, 60);
    run(t, 60);
    expect(serialize(t)).toBe(serialize(s));
  });
});

describe('lobbed shots', () => {
  /** Does an engine of this rank hit a rider crossing its front? */
  function crossing(rank: number): boolean {
    const s = arena();
    s.players[0].era = s.players[1].era = 3;
    const gun = spawn(s, 'siege', 0, 30.5, 30.5);
    gainXp(s, gun, RANKS[rank].xp);
    const rider = spawn(s, 'cavalry', 1, 35.5, 26.5);
    s.c.health[rider] = 1e6;
    step(s, [
      { type: 'move', player: 1, ids: [rider], x: 35, y: 45 },
      { type: 'attack', player: 0, ids: [gun], target: rider },
    ]);
    for (let i = 0; i < 100 && !s.shots.length; i++) step(s, []);
    run(s, 40);
    return s.c.health[rider] < 1e6;
  }

  it('can be dodged by riders, but not when a veteran crew fires them', () => {
    expect(lobbed('stone', 'siege')).toBe(true);
    expect(lobbed('arrow', 'ranged')).toBe(false);
    expect(crossing(0)).toBe(false);
    expect(crossing(3)).toBe(true);
  });

  it('always hit what stands still', () => {
    const s = arena();
    s.players[0].era = 3;
    const gun = spawn(s, 'siege', 0, 30.5, 30.5);
    const foe = mark(s, 35.5, 30.5);
    fire(s, gun, foe);
    expect(Math.hypot(s.shots[0].x - 35.5, s.shots[0].y - 30.5)).toBeLessThan(HIT_RADIUS);
    run(s, 40);
    expect(s.c.health[foe]).toBeLessThan(1e6);
  });
});

describe('promotions', () => {
  it('raise attack, defence and aim at every rank', () => {
    for (let r = 1; r < RANKS.length; r++) {
      expect(RANKS[r].damage).toBeGreaterThanOrEqual(RANKS[r - 1].damage + 0.15);
      expect(RANKS[r].armour).toBeGreaterThanOrEqual(RANKS[r - 1].armour + 0.08);
      expect(LEAD[r]).toBeGreaterThan(LEAD[r - 1]);
    }
    const s = arena();
    for (const kind of ['melee', 'ranged', 'cavalry', 'siege', 'tank', 'aircraft', 'warship'] as const) {
      const id = spawn(s, kind, 0, 30.5, 30.5);
      const [atk, hp, def, aim] = [damageFor(s, id), maxHpFor(s, id), armourFor(s, id), leadOf(s, id)];
      gainXp(s, id, RANKS[3].xp);
      expect(damageFor(s, id), kind).toBeCloseTo(atk * (1 + RANKS[3].damage));
      expect(armourFor(s, id), kind).toBeCloseTo(def + RANKS[3].armour);
      expect(maxHpFor(s, id), kind).toBeGreaterThan(hp);
      expect(leadOf(s, id), kind).toBeGreaterThan(aim);
    }
  });

  it('let one Storied soldier beat two recruits', () => {
    const s = arena();
    const vet = spawn(s, 'melee', 0, 30.5, 30.5);
    gainXp(s, vet, RANKS[3].xp);
    const foes = [spawn(s, 'melee', 1, 32.5, 30.2), spawn(s, 'melee', 1, 32.5, 30.9)];
    run(s, 20 * 60);
    expect(s.c.kind[vet]).toBe('melee');
    expect(foes.every((f) => s.c.kind[f] === undefined)).toBe(true);
  });
});
