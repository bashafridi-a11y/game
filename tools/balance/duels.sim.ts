import { it } from 'vitest';
import { ResourceKind, Terrain } from '../../src/engine/map';
import { createGame, spawn, type GameState } from '../../src/engine/state';
import { step } from '../../src/systems';
import { KINDS, unlocked, type EntityKind } from '../../src/entities/types';
import { ERAS } from "../../src/entities/eras";
import { FACTIONS, peoplesOf } from '../../src/entities/factions';
import { costOf } from '../../src/systems/production';

/**
 * Equal-cost duels between unit kinds at each era: both sides get as many of
 * their kind as BUDGET buys, start 12 tiles apart and attack-move at each
 * other. Prints the winner's share of its army value left (+ = row wins).
 */
const BUDGET = Number(process.env.BUDGET ?? 1500);
const KINDS_TESTED: EntityKind[] = ['melee', 'ranged', 'cavalry', 'siege', 'tank', 'aircraft'];
const value = (k: EntityKind, f = '') => Object.values(f ? costOf(k, f) : KINDS[k].cost).reduce((a, b) => a + (b ?? 0), 0);

function arena(era: number, factions?: [string, string]): GameState {
  const s = createGame(3, 64, { ai: [false, false], factions });
  s.map.terrain.fill(Terrain.Grass);
  s.map.resource.fill(ResourceKind.None);
  s.map.elev.fill(0);
  for (const id of [...s.entities]) if (KINDS[s.c.kind[id]].isBuilding) s.c.position[id] = { x: -50, y: -50 };
  for (const pl of s.players) {
    pl.era = era;
  }
  return s;
}

export function duel(a: EntityKind, b: EntityKind, era: number, factions?: [string, string]): number {
  const s = arena(era, factions);
  const ids: number[][] = [[], []];
  [a, b].forEach((k, side) => {
    const n = Math.max(1, Math.round(BUDGET / value(k, factions?.[side])));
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

it('duel matrix', () => {
  for (let era = 0; era < ERAS.length; era++) {
    const ks = KINDS_TESTED.filter((k) => unlocked(k, era));
    const rows = [`era ${era}`.padEnd(10) + ks.map((k) => k.padStart(9)).join('')];
    for (const a of ks) {
      const cells = ks.map((b) => {
        if (a === b) return '        .';
        if ((KINDS[b].flying && !KINDS[a].antiAir && !KINDS[b].antiAir) ) return '      n/a';
        return (((duel(a, b, era) - duel(b, a, era)) / 2) * 100).toFixed(0).padStart(9);
      });
      rows.push(a.padEnd(10) + cells.join(''));
    }
    console.log(rows.join('\n'));
  }
});

it('unique units vs the basic lines (era 4)', () => {
  const rows = ['unique'.padEnd(10) + ['melee', 'ranged', 'cavalry'].map((k) => k.padStart(9)).join('')];
  for (const f of FACTIONS) {
    const cells = (['melee', 'ranged', 'cavalry'] as EntityKind[]).map((b) => (((duel('unique', b, 4, [f.id, f.id]) - duel(b, 'unique', 4, [f.id, f.id])) / 2) * 100).toFixed(0).padStart(9));
    rows.push(f.id.padEnd(10) + cells.join(''));
  }
  console.log(rows.join('\n'));
});

it('war engines vs the basic lines (BUDGET each)', () => {
  const foes: EntityKind[] = ['melee', 'ranged', 'cavalry', 'siege'];
  for (const era of [3, 5]) {
    const rows = [`engine ${era}`.padEnd(10) + foes.map((k) => k.padStart(9)).join('')];
    for (const f of FACTIONS) rows.push(f.id.padEnd(10) + foes.map((b) => (((duel('signature', b, era, [f.id, 'x']) - duel(b, 'signature', era, ['x', f.id])) / 2) * 100).toFixed(0).padStart(9)).join(''));
    console.log(rows.join('\n'));
  }
});

/** The same mixed army of two nations at equal cost: half foot, a third missile, riders and engines behind. */
export function clash(a: string, b: string, era: number): number {
  const s = arena(era, [a, b]);
  const ids: number[][] = [[], []];
  const parts: Array<[EntityKind, number]> = [['melee', 0.3], ['ranged', 0.25], ['cavalry', 0.15], ['unique', 0.15], ['signature', 0.15]];
  [a, b].forEach((f, side) => {
    parts.forEach(([k, share], row) => {
      const n = Math.max(1, Math.round((share * 4000) / value(k, f)));
      for (let i = 0; i < n; i++) ids[side].push(spawn(s, k, side, side ? 38 + row * 1.4 : 26 - row * 1.4, 32 + (i - n / 2) * 0.9));
    });
  });
  step(s, [
    { type: 'attackMove', player: 0, ids: ids[0], x: 40, y: 32 },
    { type: 'attackMove', player: 1, ids: ids[1], x: 24, y: 32 },
  ]);
  const left = (side: number) => ids[side].reduce((n, id) => n + (s.c.kind[id] !== undefined ? value(s.c.kind[id], [a, b][side]) : 0), 0) / ids[side].length;
  const [l0, l1] = [left(0), left(1)];
  for (let t = 0; t < 20 * 180 && left(0) > 0 && left(1) > 0; t++) step(s, []);
  return left(0) / l0 - left(1) / l1;
}

/** PART=2 compares the powers of Part Two (from the Industrial Era), otherwise the peoples of Part One. */
it('mixed armies, nation against nation', () => {
  const PART = Number(process.env.PART ?? 1);
  const PEOPLES = peoplesOf(PART);
  for (const era of (process.env.ERAS ?? (PART === 2 ? '5,6,7' : '3,4,5')).split(',').map(Number)) {
    const rows = [`clash ${era}`.padEnd(10) + PEOPLES.map((f) => f.id.slice(0, 7).padStart(8)).join('') + '     mean'];
    for (const f of PEOPLES) {
      const cells = PEOPLES.map((g) => (f === g ? 0 : ((clash(f.id, g.id, era) - clash(g.id, f.id, era)) / 2) * 100));
      rows.push(f.id.padEnd(10) + cells.map((c) => c.toFixed(0).padStart(8)).join('') + (cells.reduce((x, y) => x + y, 0) / (cells.length - 1)).toFixed(0).padStart(9));
    }
    console.log(rows.join('\n'));
  }
});
