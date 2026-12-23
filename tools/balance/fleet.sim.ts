import { it } from 'vitest';
import { ResourceKind, Terrain } from '../../src/engine/map';
import { createGame, spawn, type GameState } from '../../src/engine/state';
import { step } from '../../src/systems';
import { FLEET_KINDS, KINDS, unlocked, type EntityKind } from '../../src/entities/types';
import { ERAS } from '../../src/entities/eras';
import { LINES } from '../../src/entities/upgrades';

/**
 * The steel navies. `duels`: equal-cost sea fights between ship kinds (share of the winner's value left, + = row wins).
 * `late war`: AI vs AI on the Inland Sea from the Modern Era with full stores. Env: SEEDS="1,2", MINUTES=12, LEVEL=2.
 */
const BUDGET = Number(process.env.BUDGET ?? 1400);
const value = (k: EntityKind) => Object.values(KINDS[k].cost).reduce((a, b) => a + (b ?? 0), 0);

function modernise(s: GameState, era: number): void {
  for (const pl of s.players) {
    pl.era = era;
    for (const l of LINES) pl.lineEra[l.id] = era;
  }
}

function duel(a: EntityKind, b: EntityKind, era: number): number {
  const s = createGame(3, 64, { ai: [false, false] });
  s.map.terrain.fill(Terrain.Water);
  s.map.resource.fill(ResourceKind.None);
  s.map.elev.fill(0);
  for (const id of [...s.entities]) s.c.position[id] = { x: -50, y: -50 };
  modernise(s, era);
  const ids: number[][] = [[], []];
  [a, b].forEach((k, side) => {
    const n = Math.max(1, Math.round(BUDGET / value(k)));
    for (let i = 0; i < n; i++) ids[side].push(spawn(s, k, side, side ? 39 + Math.floor(i / 6) : 25 - Math.floor(i / 6), 26 + (i % 6) * 1.3));
  });
  step(s, [0, 1].map((p) => ({ type: 'attackMove' as const, player: p, ids: ids[p], x: p ? 24.5 : 40.5, y: 29.5 })));
  const left = (p: number) => ids[p].reduce((n, id) => n + (s.c.kind[id] ? s.c.health[id] : 0), 0);
  const full = [left(0), left(1)];
  for (let i = 0; i < 20 * 150 && left(0) > 0 && left(1) > 0; i++) step(s, []);
  return left(0) / full[0] - left(1) / full[1];
}

it('duels', () => {
  for (const era of [5, 6, 7]) {
    const kinds = FLEET_KINDS.filter((k) => unlocked(k, era));
    const rows = kinds.map((a) => a.padEnd(12) + kinds.map((b) => (a === b ? '   -' : `${Math.round(duel(a, b, era) * 100)}`).padStart(12)).join(''));
    console.log([`${ERAS[era].name}`, ''.padEnd(12) + kinds.map((k) => k.padStart(12)).join(''), ...rows].join('\n'));
  }
});

it('late war', () => {
  for (const seed of (process.env.SEEDS ?? '1').split(',').map(Number)) {
    const s = createGame(seed, 64, { ai: [true, true], difficulty: Number(process.env.LEVEL ?? 2), mapType: 'inlandsea' });
    modernise(s, 6);
    for (const pl of s.players) pl.resources = { wood: 9000, food: 9000, gold: 9000, stone: 5000 };
    const built: Record<string, number>[] = [{}, {}];
    const sunk: Record<string, number>[] = [{}, {}];
    const seen = new Map<number, [EntityKind, number]>();
    let missiles = 0;
    let last = 0;
    const lines = [`seed ${seed}`];
    const t0 = Date.now();
    for (let t = 0; t < 1200 * Number(process.env.MINUTES ?? 12) && s.winner < 0; t++) {
      step(s, []);
      if (s.missiles.length > last) missiles += s.missiles.length - last;
      last = s.missiles.length;
      for (const id of s.entities)
        if (!seen.has(id)) {
          seen.set(id, [s.c.kind[id], s.c.owner[id]]);
          if (KINDS[s.c.kind[id]].naval || s.c.base[id]) built[s.c.owner[id]][s.c.base[id] ? `deck-${s.c.kind[id]}` : s.c.kind[id]] = (built[s.c.owner[id]][s.c.base[id] ? `deck-${s.c.kind[id]}` : s.c.kind[id]] ?? 0) + 1;
        }
      if (t % 20 === 0)
        for (const [id, [k, o]] of seen)
          if (s.c.kind[id] === undefined) {
            if (KINDS[k].naval) sunk[o][k] = (sunk[o][k] ?? 0) + 1;
            seen.delete(id);
          }
    }
    for (const p of [0, 1]) lines.push(`  ${s.players[p].faction} built ${JSON.stringify(built[p])} lost ${JSON.stringify(sunk[p])}`);
    lines.push(`  missiles and torpedoes ${missiles}, winner ${s.winner} at ${(s.tick / 1200).toFixed(1)}m, ${((Date.now() - t0) / s.tick).toFixed(2)} ms a tick`);
    console.log(lines.join('\n'));
  }
});
