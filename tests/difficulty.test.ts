import { describe, expect, it } from 'vitest';
import { createGame, type GameState } from '../src/engine/state';
import { step } from '../src/systems';
import { DIFFICULTIES } from '../src/entities/difficulty';

function play(level: number, minutes: number): GameState {
  // Player 0 sits idle; player 1 is the computer at the given level.
  const s = createGame(7, 64, { ai: [false, true], factions: ['ashen', 'iron'], difficulty: level });
  for (let i = 0; i < 20 * 60 * minutes; i++) step(s, []);
  return s;
}
const count = (s: GameState, p: number, f: (id: number) => boolean) => s.entities.filter((id) => s.c.owner[id] === p && f(id)).length;

describe('AI difficulty', () => {
  it('levels are stored on the AI and start nothing for free', () => {
    const easy = createGame(7, 64, { difficulty: 0 });
    const hard = createGame(7, 64, { difficulty: 2 });
    expect(easy.ai[1].level).toBe(0);
    expect(hard.ai[1].level).toBe(2);
    expect(easy.players[1].resources).toEqual(hard.players[1].resources);
    expect(hard.ai[1].nextAttack).toBeLessThan(easy.ai[1].nextAttack);
  });

  it('a harder AI builds a bigger economy and army in the same time', () => {
    const easy = play(0, 8);
    const hard = play(2, 8);
    const workers = (s: GameState) => count(s, 1, (id) => !!s.c.worker[id]);
    const fighters = (s: GameState) => count(s, 1, (id) => !!s.c.combat[id] && !s.c.worker[id] && s.c.kind[id] !== 'capital');
    expect(workers(hard)).toBeGreaterThan(workers(easy));
    expect(hard.ai[1].waves).toBeGreaterThan(0); // hard has attacked the idle player by 8 minutes
    expect(count(hard, 0, () => true)).toBeLessThan(count(easy, 0, () => true));
    expect(easy.ai[1].waves).toBe(0); // easy has not attacked yet
    expect(fighters(easy)).toBeLessThanOrEqual(DIFFICULTIES[0].armyCap + 2);
    expect(Object.keys(easy.players[1].tech).length).toBe(0); // easy researches nothing
    expect(DIFFICULTIES.map((d) => d.id)).toEqual(['easy', 'normal', 'hard', 'brutal']);
  }, 60_000);
});
