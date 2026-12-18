import { it } from 'vitest';
import { createGame, type GameState } from '../../src/engine/state';
import { step } from '../../src/systems';
import { KINDS } from '../../src/entities/types';

/**
 * Headless AI vs AI on a sea map, reporting each side's navy every 5 minutes.
 * Env: MAP=inlandsea, SEEDS="1,2", MINUTES=30, LEVEL=1, ASCII=1 (print the map first).
 */
const MAP = process.env.MAP ?? 'inlandsea';
const SEEDS = (process.env.SEEDS ?? '1').split(',').map(Number);
const MINUTES = Number(process.env.MINUTES ?? 30);

function navy(s: GameState, p: number): string {
  const own = s.entities.filter((id) => s.c.owner[id] === p);
  const n = (k: string) => own.filter((id) => s.c.kind[id] === k).length;
  const army = own.filter((id) => !KINDS[s.c.kind[id]].isBuilding && !KINDS[s.c.kind[id]].naval && s.c.kind[id] !== 'worker').length;
  return `e${s.players[p].era} w${n('worker')} a${army} dock${n('dock')} fish${n('fisher')} war${n('warship')} sie${n('siegeship')} f${s.players[p].resources.food | 0}`;
}

it('navy', () => {
  for (const seed of SEEDS) {
    const s = createGame(seed, 64, { ai: [true, true], difficulty: Number(process.env.LEVEL ?? 1), mapType: MAP });
    if (process.env.ASCII) {
      const rows: string[] = [];
      for (let y = 0; y < 64; y++) {
        let r = '';
        for (let x = 0; x < 64; x++) {
          const i = y * 64 + x;
          r += s.map.resource[i] === 6 ? 'f' : s.map.terrain[i] === 1 ? '~' : s.map.terrain[i] === 2 ? ',' : s.map.resource[i] === 1 ? 'T' : s.map.terrain[i] === 5 ? '#' : '.';
        }
        rows.push(r);
      }
      console.log(rows.join('\n'));
    }
    const lines = [`seed ${seed} ${s.players[0].faction} vs ${s.players[1].faction} on ${MAP}`];
    let m = 0;
    let lostShips = [0, 0];
    for (; m < MINUTES && s.winner < 0; m++) {
      for (let t = 0; t < 20 * 60 && s.winner < 0; t++) {
        const before = s.entities.filter((id) => KINDS[s.c.kind[id]].naval).map((id) => [id, s.c.owner[id]] as const);
        step(s, []);
        for (const [id, o] of before) if (s.c.kind[id] === undefined) lostShips[o]++;
      }
      if ((m + 1) % 5 === 0) lines.push(`  ${String(m + 1).padStart(2)}m  ${navy(s, 0)}  |  ${navy(s, 1)}  sunk ${lostShips.join('/')}`);
    }
    lines.push(`  => ${s.winner < 0 ? 'no winner' : `winner ${s.winner}`} at ${m}m`);
    console.log(lines.join('\n'));
  }
});
