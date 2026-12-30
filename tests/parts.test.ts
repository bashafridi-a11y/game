import { describe, expect, it } from 'vitest';
import { createGame, deserialize, serialize, spawn, type GameState } from '../src/engine/state';
import { MAP_TYPES } from '../src/entities/maptypes';
import { CHAPTERS, partOfChapter } from '../src/entities/campaign';
import { DECREES } from '../src/entities/decrees';
import { ERAS } from '../src/entities/eras';
import { PARTS, firstEra, lastEra } from '../src/entities/parts';
import { normalizeState } from '../src/save/format';
import { step } from '../src/systems';
import { decreeOffer, proclaim } from '../src/systems/decrees';
import { advanceEra } from '../src/systems/advance';
import { blockReason } from '../src/systems/production';
import { nextEra } from '../src/systems/unlocks';
import { canReach } from '../src/engine/world';
import { nextChapter, unlockedChapter } from '../src/ui/campaign';

const own = (s: GameState, p: number, kind: string) => s.entities.filter((id) => s.c.owner[id] === p && s.c.kind[id] === kind);
const rich = { wood: 99999, food: 99999, gold: 99999, stone: 99999 };

describe('the two parts of the game', () => {
  it('cover every era, meeting in the Industrial Era', () => {
    expect(ERAS[PARTS[0].first].id).toBe('stone');
    expect(ERAS[PARTS[0].last].id).toBe('industrial');
    expect(ERAS[PARTS[1].first].id).toBe('industrial');
    expect(PARTS[1].last).toBe(ERAS.length - 1);
  });

  it('Part One stops at the Industrial Era and says so', () => {
    const s = createGame(3, 64, { part: 1, frontier: true });
    expect(s.players.map((p) => p.era)).toEqual([0, 0]);
    s.players[0].era = 4;
    s.players[0].resources = { ...rich };
    const [capital] = own(s, 0, 'capital');
    expect(nextEra(s, 0)).toBe(ERAS[5]);
    expect(blockReason(s, capital, 'advance')).toBeNull();
    advanceEra(s, 0);
    expect(nextEra(s, 0)).toBeNull();
    expect(blockReason(s, capital, 'advance')).toBe('Last era of Part One');
    step(s, [{ type: 'train', player: 0, ids: [capital], item: 'advance' }]);
    expect(s.c.production[capital].queue).toEqual([]);
    expect(blockReason(s, spawn(s, 'airfield', 0, 2, 2), 'aircraft')).toBe('Comes in Part Two');
  });

  it('Part Two opens with a working town on both sides, in every land', () => {
    for (const { id: mapType } of MAP_TYPES) {
      const s = createGame(7, 120, { part: 2, frontier: true, mapType });
      for (const p of [0, 1]) {
        expect(s.players[p].era).toBe(5);
        for (const [kind, n] of [['capital', 1], ['barracks', 1], ['storehouse', 1], ['worker', 10], ['ranged', 2]] as const) expect(own(s, p, kind).length, `${mapType} ${p} ${kind}`).toBe(n);
        // Nobody starts walled in by the new buildings.
        const yard = s.c.position[own(s, p, 'barracks')[0]];
        for (const w of own(s, p, 'worker')) expect(canReach(s, p, s.c.position[w].x, s.c.position[w].y, yard.x, yard.y, yard.x + 3, yard.y + 3), `${mapType} ${p}`).toBe(true);
      }
      expect(nextEra(s, 0)).toBe(ERAS[6]);
    }
  });

  it('Part Two offers only the decrees of the eras reached in it', () => {
    const s = createGame(3, 64, { part: 2, frontier: true });
    expect(decreeOffer(s, 0)).toBeNull();
    advanceEra(s, 0);
    expect(decreeOffer(s, 0)).toBe(DECREES[6]);
    proclaim(s, 0, DECREES[6][0].id);
    expect(s.players[0].decrees).toHaveLength(1);
    expect(decreeOffer(s, 0)).toBeNull();
    advanceEra(s, 0);
    expect(decreeOffer(s, 0)).toBe(DECREES[7]);
    expect(nextEra(s, 0)).toBeNull();
  });

  it('is kept in saves, and older saves still climb every era', () => {
    const s = normalizeState(deserialize(serialize(createGame(3, 64, { part: 1 }))));
    expect([s.part, lastEra(s)]).toEqual([1, 5]);
    const old = normalizeState(deserialize(serialize(createGame(3, 64))));
    expect(old.part).toBeUndefined();
    expect([firstEra(old), lastEra(old)]).toEqual([0, ERAS.length - 1]);
  });

  it('shares out the story, and each part can be begun on its own', () => {
    const second = CHAPTERS.findIndex((c) => partOfChapter(c).id === 2);
    expect(CHAPTERS[second].id).toBe('armistice');
    expect(CHAPTERS.slice(second).every((c) => partOfChapter(c).id === 2)).toBe(true);
    const fresh = { done: [], open: [], difficulty: 1 };
    expect(CHAPTERS.map((_, i) => i).filter((i) => unlockedChapter(fresh, i))).toEqual([0, second]);
    // Playing Part Two first does not open Part One's later chapters.
    const jumped = { done: ['armistice'], open: [], difficulty: 1 };
    expect(CHAPTERS.map((_, i) => i).filter((i) => unlockedChapter(jumped, i))).toEqual([0, second, second + 1]);
    expect(nextChapter(jumped, 1)).toBe(0);
    expect(nextChapter(jumped, 2)).toBe(second + 1);
  });
});
