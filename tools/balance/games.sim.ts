import { it } from 'vitest';
import { createGame, type GameState } from '../../src/engine/state';
import { step } from '../../src/systems';
import { KINDS } from '../../src/entities/types';
import { DIFFICULTIES, difficulty } from '../../src/entities/difficulty';

// TUNE='{"2":{"edge":0}}' patches difficulty levels for an experiment.
for (const [k, v] of Object.entries(JSON.parse(process.env.TUNE ?? '{}'))) Object.assign(DIFFICULTIES[Number(k)], v);

/**
 * Headless AI vs AI games. Env: MATCHES="ashen:iron,tide:sun", LEVELS="1:1"
 * (difficulty of player 0 and 1), MINUTES=40, SEEDS="1,2", MAP=greenvale, PEACE=1 (no attacks:
 * measures how fast each side climbs the eras).
 * Prints era, workers and army per side every 5 minutes, and the result.
 */
const MATCHES = (process.env.MATCHES ?? 'ashen:iron').split(',').map((m) => m.split(':') as [string, string]);
const LEVELS = (process.env.LEVELS ?? '1:1').split(':').map(Number);
const MINUTES = Number(process.env.MINUTES ?? 40);
const SEEDS = (process.env.SEEDS ?? '1').split(',').map(Number);
const MAP = process.env.MAP ?? 'greenvale';

function snapshot(s: GameState, p: number): string {
  const own = s.entities.filter((id) => s.c.owner[id] === p);
  const workers = own.filter((id) => s.c.kind[id] === 'worker').length;
  const army = own.filter((id) => !KINDS[s.c.kind[id]].isBuilding && s.c.kind[id] !== 'worker').length;
  const bld = own.filter((id) => KINDS[s.c.kind[id]].isBuilding).length;
  const r = s.players[p].resources;
  const jobs: Record<string, number> = {};
  for (const id of own) if (s.c.worker[id]) { const j = s.c.worker[id]; const k = j.task === 'gather' ? `g${j.resKind}` : j.task; jobs[k] = (jobs[k] ?? 0) + 1; }
  return `e${s.players[p].era} w${String(workers).padStart(2)} a${String(army).padStart(2)} b${String(bld).padStart(2)} wv${s.ai[p]?.waves ?? 0} f${r.food | 0} w${r.wood | 0} g${r.gold | 0} s${r.stone | 0} ${process.env.JOBS ? JSON.stringify(jobs) : ''}`;
}

it('ai vs ai', () => {
  for (const seed of SEEDS)
    for (const [a, b] of MATCHES) {
      const s = createGame(seed, 64, { ai: [true, true], factions: [a, b], difficulty: LEVELS[1], mapType: MAP as never, frontier: !process.env.PLAIN });
      s.ai[0] = { ...s.ai[0], level: LEVELS[0], nextAttack: difficulty(LEVELS[0]).firstAttack };
      const lines = [`seed ${seed} ${a}(L${LEVELS[0]}) vs ${b}(L${LEVELS[1]})`];
      let m = 0;
      for (; m < MINUTES && s.winner < 0; m++) {
        if (process.env.PEACE) for (const k of [0, 1]) s.ai[k].nextAttack = 1e9;
        for (let t = 0; t < 20 * 60 && s.winner < 0; t++) step(s, []);
        if ((m + 1) % 5 === 0) lines.push(`  ${String(m + 1).padStart(2)}m  ${snapshot(s, 0)}  |  ${snapshot(s, 1)}`);
      }
      lines.push(`  => ${s.winner < 0 ? 'no winner' : `winner ${s.winner === 0 ? a : b}`} at ${m}m`);
      console.log(lines.join('\n'));
    }
});
