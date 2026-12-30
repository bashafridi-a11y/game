import { it } from 'vitest';
import { createGame } from '../../src/engine/state';
import { step } from '../../src/systems';
import { KINDS } from '../../src/entities/types';

/**
 * How much happens, minute by minute, in an AI vs AI game (a stand-in for a
 * player who keeps up). Env: LEVEL=1 (both sides), PLAIN=1 (no waystones, caches or decrees), MINUTES=25, PART=2 (default: all eras), SIZE=144 (tiles), SEEDS="1,2", MAP=greenvale.
 * Prints when eras arrive, the minutes with fighting, and the longest quiet stretch.
 */
const LEVEL = Number(process.env.LEVEL ?? 1);
const MINUTES = Number(process.env.MINUTES ?? 25);
const SEEDS = (process.env.SEEDS ?? '1,2,3').split(',').map(Number);

it('pace', () => {
  for (const seed of SEEDS) {
    const s = createGame(seed, Number(process.env.SIZE ?? 144), { ai: [true, true], difficulty: LEVEL, mapType: process.env.MAP as never, frontier: !process.env.PLAIN, part: process.env.PART ? (Number(process.env.PART) as 1 | 2) : undefined });
    const eras: string[] = [];
    const deaths: number[] = [];
    const fightTicks: number[] = [];
    let firstSoldier = -1;
    let lastFight = 0;
    let quiet = 0;
    let quietAt = 0;
    let era = s.players.map((p) => p.era);
    let kinds = new Map<number, string>();
    const said: string[] = [];
    let seenMsg = '';
    const held = [0, 0];
    let flips = 0;
    let owners = '';
    for (let t = 0; t < MINUTES * 1200 && s.winner < 0; t++) {
      step(s, []);
      const m = Math.floor(t / 1200);
      for (const p of [0, 1]) if (s.players[p].era !== era[p]) eras.push(`P${p}:e${(era[p] = s.players[p].era)}@${(t / 1200).toFixed(1)}`);
      if (t % 20 === 0) {
        const next = new Map<number, string>();
        let fighting = false;
        for (const id of s.entities) {
          const k = s.c.kind[id];
          next.set(id, k);
          if (firstSoldier < 0 && !KINDS[k].isBuilding && k !== 'worker' && k !== 'fisher') firstSoldier = t / 1200;
          if (s.c.combat[id] && s.tick - s.c.combat[id].lastShot < 20 && !s.c.worker[id] && !KINDS[k].heal) fighting = true;
        }
        for (const id of kinds.keys()) if (!next.has(id)) deaths[m] = (deaths[m] ?? 0) + 1;
        kinds = next;
        if (fighting) {
          fightTicks[m] = (fightTicks[m] ?? 0) + 1;
          if (t - lastFight > quiet) { quiet = t - lastFight; quietAt = lastFight; }
          lastFight = t;
        }
        for (const w of s.frontier?.stones ?? []) if (w.owner >= 0) held[w.owner]++;
        const now = (s.frontier?.stones ?? []).map((w) => w.owner).join();
        if (now !== owners) { owners = now; flips++; }
        const last = s.messages.at(-1);
        if (last && `${last.tick}${last.text}` !== seenMsg) { seenMsg = `${last.tick}${last.text}`; said.push(`${(last.tick / 1200).toFixed(1)} ${last.text.slice(0, 70)}`); }
      }
    }
    const row = (a: number[]) => Array.from({ length: Math.ceil(s.tick / 1200) }, (_, i) => String(a[i] ?? 0).padStart(3)).join('');
    console.log(`seed ${seed} level ${LEVEL} first soldier ${firstSoldier.toFixed(1)}m; longest quiet ${(quiet / 1200).toFixed(1)}m from ${(quietAt / 1200).toFixed(1)}m; ${s.winner < 0 ? 'no winner' : `winner P${s.winner}`} at ${(s.tick / 1200).toFixed(0)}m\n  eras ${eras.join(' ')}\n  secs fighting/min ${row(fightTicks)}\n  deaths/min        ${row(deaths)}
  stone-minutes held ${held.map((h) => (h / 60).toFixed(0)).join(' / ')}, changes ${flips}, decrees ${s.players.map((p) => p.decrees.join(' ')).join(' | ')}${process.env.SAID ? `\n  ${said.join('\n  ')}` : ''}`);
  }
});
