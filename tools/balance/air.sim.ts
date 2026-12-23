import { it } from 'vitest';
import { createGame, type GameState } from '../../src/engine/state';
import { step } from '../../src/systems';
import type { EntityKind } from '../../src/entities/types';
import { DIFFICULTIES } from '../../src/entities/difficulty';

/**
 * How the air war plays between two computer opponents that start in a late era with a full
 * treasury. Env: ERA=5, LEVEL=2, SEEDS=1,2, MINUTES=15. Prints, per side, how many of each air and
 * flak kind were built and lost, bombing raids flown, and the buildings lost.
 */
const ERA = Number(process.env.ERA ?? 5);
const LEVEL = Number(process.env.LEVEL ?? 2);
const MINUTES = Number(process.env.MINUTES ?? 15);
const SEEDS = (process.env.SEEDS ?? '1').split(',').map(Number);
const WATCH: EntityKind[] = ['aircraft', 'fighter', 'bomber', 'flaktrack', 'flak', 'salvotruck', 'missiletruck', 'rocketpost', 'rockettower', 'missilesite', 'tank', 'melee', 'ranged'];

function run(seed: number): string {
  const s: GameState = createGame(seed, 64, { ai: [true, true], factions: ['ashen', 'iron'], difficulty: LEVEL });
  s.ai[0] = { ...s.ai[0], level: LEVEL, nextAttack: DIFFICULTIES[LEVEL].firstAttack };
  for (const p of s.players) {
    p.era = ERA;
    for (const k of Object.keys(p.lineEra)) (p.lineEra as Record<string, number>)[k] = ERA;
    p.resources = { food: 4000, wood: 4000, gold: 4000, stone: 2500 };
  }
  const seen = new Map<number, [number, EntityKind, boolean]>();
  const built: Record<string, number[]> = {};
  const lost: Record<string, number[]> = {};
  const raids = [0, 0];
  const flying = [false, false];
  const razed = [0, 0];
  let t = 0;
  for (; t < MINUTES * 1200 && s.winner < 0; t++) {
    step(s, []);
    if (t % 20) continue;
    for (const p of [0, 1]) {
      const up = !!s.ai[p]?.airTarget;
      if (up && !flying[p]) raids[p]++;
      flying[p] = up;
    }
    const live = new Set(s.entities);
    for (const id of s.entities) if (!seen.has(id)) {
      const k = s.c.kind[id];
      seen.set(id, [s.c.owner[id], k, s.c.position[id] !== undefined]);
      (built[k] ??= [0, 0])[s.c.owner[id]]++;
    }
    for (const [id, [o, k]] of seen) if (!live.has(id)) {
      seen.delete(id);
      if (WATCH.includes(k)) (lost[k] ??= [0, 0])[o]++;
      else if (['house', 'storehouse', 'barracks', 'factory', 'airfield', 'tower', 'stable', 'workshop', 'academy'].includes(k)) razed[o]++;
    }
  }
  const row = (k: EntityKind) => `${k} ${[0, 1].map((p) => `${built[k]?.[p] ?? 0}-${lost[k]?.[p] ?? 0}`).join(' | ')}`;
  return `seed ${seed} era ${ERA} level ${LEVEL}: winner ${s.winner} at ${(t / 1200).toFixed(1)}m, raids ${raids}, buildings lost ${razed}, end eras ${s.players.map((p) => p.era)}\n  built-lost: ${WATCH.map(row).join('; ')}`;
}

it('air war', () => {
  for (const seed of SEEDS) console.log(run(seed));
}, 600_000);
