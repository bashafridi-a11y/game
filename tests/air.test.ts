import { describe, expect, it } from 'vitest';
import { createGame, deserialize, serialize, spawn, type GameState } from '../src/engine/state';
import { maxHpFor, rangeFor } from '../src/engine/stats';
import { step } from '../src/systems';
import { bombTarget } from '../src/systems/aiAir';
import { canHit, hitDamage } from '../src/systems/combat';
import { angleTo } from '../src/systems/flight';
import { blockReason } from '../src/systems/production';
import { KINDS, type EntityKind } from '../src/entities/types';

/** An empty field in a late era: only the two capitals stand on it. */
function field(era = 6): GameState {
  const s = createGame(7, 64, { ai: [false, false] });
  for (const id of [...s.entities]) if (s.c.kind[id] !== 'capital') {
    s.entities.splice(s.entities.indexOf(id), 1);
    for (const c of Object.values(s.c) as Array<Record<number, unknown>>) delete c[id];
  }
  // The capitals hold their fire, so only what a test puts down is fighting.
  for (const id of s.entities) delete s.c.combat[id];
  for (const p of s.players) {
    p.era = era;
    p.resources = { food: 9999, wood: 9999, gold: 9999, stone: 9999 };
  }
  return s;
}
const run = (s: GameState, n: number, each?: () => void) => {
  for (let i = 0; i < n; i++) {
    step(s, []);
    each?.();
  }
};
/** How many of `kind` it takes damage from: total damage `a` deals to `b` in `secs`. */
function hurt(a: EntityKind, b: EntityKind, secs: number, era = 6): number {
  const s = field(era);
  const t = spawn(s, b, 1, 32, 32);
  const m = maxHpFor(s, t);
  s.c.health[t] = 1e6;
  delete s.c.combat[t];
  delete s.c.vet[t]; // no promotions while it soaks up the damage
  const id = spawn(s, a, 0, KINDS[a].isBuilding ? 28 : 28.5, 32);
  if (!KINDS[a].isBuilding) step(s, [{ type: 'attack', player: 0, ids: [id], target: t }]);
  run(s, secs * 20);
  return (1e6 - s.c.health[t]) / m;
}

describe('aeroplanes', () => {
  it('keep flying: never stop, turn in a curve and circle where they were sent', () => {
    const s = field();
    const f = spawn(s, 'fighter', 0, 20, 32);
    step(s, [{ type: 'move', player: 0, ids: [f], x: 40, y: 32 }]);
    let h = s.c.flight[f].h;
    let last = { ...s.c.position[f] };
    run(s, 400, () => {
      const p = s.c.position[f];
      expect(Math.hypot(p.x - last.x, p.y - last.y)).toBeGreaterThan(0.05);
      expect(Math.abs(angleTo(h, s.c.flight[f].h))).toBeLessThanOrEqual(KINDS.fighter.winged! / 20 + 1e-9);
      h = s.c.flight[f].h;
      last = { ...p };
    });
    expect(s.c.mover[f]).toBeUndefined();
    expect(Math.hypot(last.x - 40, last.y - 32)).toBeLessThan(4);
  });

  it('stay on the map when their target is in a corner', () => {
    const s = field();
    const b = spawn(s, 'bomber', 0, 6, 6);
    const t = spawn(s, 'house', 1, 1, 1);
    s.c.health[t] = 1e6;
    step(s, [{ type: 'attack', player: 0, ids: [b], target: t }]);
    run(s, 800, () => {
      expect(s.c.position[b].x).toBeGreaterThanOrEqual(0.5);
      expect(s.c.position[b].y).toBeGreaterThanOrEqual(0.5);
    });
    expect(s.c.health[t]).toBeLessThan(1e6);
  });

  it('bombers come round for pass after pass and hit neighbours too', () => {
    const s = field();
    const b = spawn(s, 'bomber', 0, 20, 32);
    const t = spawn(s, 'melee', 1, 32, 32);
    const by = spawn(s, 'melee', 1, 32.8, 32);
    for (const id of [t, by]) {
      s.c.health[id] = 1e6;
      delete s.c.combat[id];
      delete s.c.vet[id];
    }
    let drops = 0;
    let shot = -999;
    step(s, [{ type: 'attack', player: 0, ids: [b], target: t }]);
    run(s, 40 * 20, () => {
      if (s.c.combat[b].lastShot !== shot) {
        shot = s.c.combat[b].lastShot;
        drops++;
      }
    });
    expect(drops).toBeGreaterThan(4);
    expect(s.c.health[by]).toBeLessThan(1e6);
  });

  it('save and load in mid-air and stay deterministic', () => {
    const s = field();
    const a = spawn(s, 'fighter', 0, 20, 30);
    spawn(s, 'fighter', 1, 26, 30);
    spawn(s, 'bomber', 1, 27, 33);
    run(s, 60);
    const copy = deserialize(serialize(s));
    run(s, 200);
    run(copy, 200);
    expect(serialize(copy)).toBe(serialize(s));
    expect(a).toBeGreaterThan(0);
  });

  it('are patched up beside their own airfield only', () => {
    const s = field();
    spawn(s, 'airfield', 0, 30, 30);
    const near = spawn(s, 'aircraft', 0, 33, 33);
    const far = spawn(s, 'aircraft', 0, 45, 45);
    const foe = spawn(s, 'bomber', 1, 10, 50);
    for (const id of [near, far, foe]) s.c.health[id] = 10;
    run(s, 100);
    expect(s.c.health[near]).toBeGreaterThan(20);
    expect(s.c.health[far]).toBe(10);
    expect(s.c.health[foe]).toBe(10);
  });
});

describe('who can hit what', () => {
  it('flak sees only the sky, bombers only the ground, and swords neither reach aircraft', () => {
    const s = field();
    const id = (k: EntityKind, o: number, x: number) => spawn(s, k, o, x, 30);
    const [flak, truck, bomber, fighter] = [id('flak', 0, 20), id('flaktrack', 0, 24), id('bomber', 0, 26), id('fighter', 0, 28)];
    const [foePlane, foeTank] = [id('bomber', 1, 40), id('tank', 1, 42)];
    expect(canHit(s, flak, foePlane)).toBe(true);
    expect(canHit(s, flak, foeTank)).toBe(false);
    expect(canHit(s, truck, foePlane) && canHit(s, truck, foeTank)).toBe(true);
    expect(canHit(s, bomber, foePlane)).toBe(false);
    expect(canHit(s, bomber, foeTank)).toBe(true);
    expect(canHit(s, fighter, foePlane)).toBe(true);
    expect(canHit(s, foeTank, fighter)).toBe(false);
  });

  it('each has its job: fighters and flak beat bombers, bombers wreck buildings', () => {
    expect(hurt('fighter', 'bomber', 20)).toBeGreaterThan(hurt('aircraft', 'bomber', 20));
    expect(hurt('flaktrack', 'bomber', 20)).toBeGreaterThan(hurt('ranged', 'bomber', 20));
    expect(hurt('flaktrack', 'tank', 20)).toBeLessThan(hurt('tank', 'tank', 20) / 2);
    expect(hurt('bomber', 'barracks', 60)).toBeGreaterThan(3 * hurt('fighter', 'barracks', 60));
  });

  it('flak vehicles and fighters pick aircraft over nearer soldiers', () => {
    const s = field();
    const truck = spawn(s, 'flaktrack', 0, 30, 30);
    spawn(s, 'melee', 1, 34, 30); // just out of its own rifle's reach
    const plane = spawn(s, 'aircraft', 1, 35, 30);
    run(s, 8);
    expect(s.c.combat[truck].target).toBe(plane);
  });

  it('fighters bring down recon drones, but turn on armed aircraft first', () => {
    const s = field();
    const drone = spawn(s, 'drone', 1, 33, 30);
    const f = spawn(s, 'fighter', 0, 30, 30);
    run(s, 200);
    expect(s.c.kind[drone]).toBeUndefined();
    spawn(s, 'drone', 1, s.c.position[f].x + 1, s.c.position[f].y);
    const armed = spawn(s, 'aircraft', 1, s.c.position[f].x + 3, s.c.position[f].y);
    s.c.combat[f].target = 0;
    run(s, 10);
    expect(s.c.combat[f].target).toBe(armed);
  });
});

describe('air research', () => {
  it('opens with the Industrial Era; gunships wait for the Modern Era', () => {
    const s = field(5);
    const f = spawn(s, 'airfield', 0, 30, 30);
    expect(blockReason(s, f, 'fighter')).toBeNull();
    expect(blockReason(s, f, 'bomber')).toBeNull();
    expect(blockReason(s, f, 'aircraft')).toMatch(/Modern/);
    expect(blockReason(s, spawn(s, 'flak', 0, 36, 30), 'study.radar')).toBeNull();
  });

  it('early warning lengthens flak range, bomb loads add damage', () => {
    const s = field();
    const flak = spawn(s, 'flak', 0, 20, 30);
    const tower = spawn(s, 'tower', 0, 24, 30);
    const bomber = spawn(s, 'bomber', 0, 26, 30);
    const foe = spawn(s, 'house', 1, 40, 30);
    const [r0, t0, d0] = [rangeFor(s, flak), rangeFor(s, tower), hitDamage(s, bomber, foe)];
    s.players[0].tech['study.radar'] = 2;
    s.players[0].tech['study.payload'] = 2;
    expect(rangeFor(s, flak)).toBeCloseTo(r0 + 1.5);
    expect(rangeFor(s, tower)).toBe(t0);
    expect(hitDamage(s, bomber, foe)).toBeCloseTo(d0 * 1.3);
  });
});

describe('the computer in the air', () => {
  it('bombs what the flak it knows of does not cover', () => {
    const s = field();
    const a = spawn(s, 'factory', 1, 30, 30);
    const b = spawn(s, 'factory', 1, 30, 50);
    s.fog[0].fill(1);
    const first = bombTarget(s, 0, [32, 41]);
    expect([a, b]).toContain(first);
    const p = s.c.position[first];
    spawn(s, 'flak', 1, p.x + 4, p.y);
    expect(bombTarget(s, 0, [32, 41])).toBe(first === a ? b : a);
  });

  it('trains a wing, builds flak against aircraft and sends bombing raids', () => {
    const s = createGame(11, 64, { ai: [false, true] });
    s.players[1].era = 6;
    const cap = s.entities.find((id) => s.c.owner[id] === 1 && s.c.kind[id] === 'capital')!;
    const c = s.c.position[cap];
    let raided = false;
    let flak = false;
    for (let i = 0; i < 8; i++) spawn(s, 'house', 1, c.x > 32 ? c.x - 12 + (i % 4) * 2 : c.x + 8 + (i % 4) * 2, c.y > 32 ? c.y - 8 + (i >> 2) * 2 : c.y + 8 + (i >> 2) * 2);
    spawn(s, 'airfield', 1, c.x > 32 ? c.x - 6 : c.x + 6, c.y);
    for (let i = 0; i < 10; i++) spawn(s, 'worker', 1, c.x + 1.5, c.y + 4.5);
    s.ai[1].intel = { air: 3 };
    for (let t = 0; t < 20 * 60 * 6 && !(raided && flak); t++) {
      s.players[1].resources = { food: 3000, wood: 3000, gold: 3000, stone: 3000 };
      step(s, []);
      raided ||= s.ai[1].airRaid.some((id) => s.c.kind[id] === 'bomber');
      flak ||= s.entities.some((id) => s.c.kind[id] === 'flak');
    }
    expect(flak).toBe(true);
    expect(raided).toBe(true);
  });
});
