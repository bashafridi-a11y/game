import { describe, expect, it } from 'vitest';
import { createGame } from '../src/engine/state';
import { isPassable } from '../src/engine/map';
import { step } from '../src/systems';

describe('training scenario', () => {
  it('sets up a passive raider camp the player can reach', () => {
    const s = createGame(1337, 64, { ai: [false, false], factions: ['ashen', 'tide'], scenario: 'training' });
    expect(s.players[1].ai).toBe(false);
    expect(s.ai[1]).toBeUndefined();
    const enemy = s.entities.filter((id) => s.c.owner[id] === 1);
    expect(enemy.map((id) => s.c.kind[id]).sort()).toEqual(['house', 'melee', 'melee', 'ranged']);
    for (const id of enemy) {
      const p = s.c.position[id];
      expect(isPassable(s.map, Math.floor(p.x), Math.floor(p.y)) || s.c.kind[id] === 'house').toBe(true);
    }
    // Nothing happens on its own: after two minutes the raiders are still home and nobody has won.
    for (let i = 0; i < 20 * 120; i++) step(s, []);
    expect(s.winner).toBe(-1);
    expect(s.entities.filter((id) => s.c.owner[id] === 1).length).toBe(4);
    expect(s.entities.filter((id) => s.c.owner[id] === 0).length).toBe(4);
  });
});
