import { describe, expect, it } from 'vitest';
import { CHAPTERS, SPEAKERS } from '../src/entities/campaign';
import { FACTIONS, partOfFaction } from '../src/entities/factions';
import { KINDS } from '../src/entities/types';
import { removeEntity, serialize } from '../src/engine/state';
import { step } from '../src/systems';
import { MISSIONS, STORY_REV, goalCount, openChoice, retold, scriptGoals, startMission } from '../src/systems/mission';
import { carriedOver, unlockedChapter } from '../src/ui/campaign';
import { own, run } from './storyDriver';

describe('the story as written', () => {
  it('scripts every chapter and checks every goal it lists', () => {
    expect(MISSIONS).toEqual(CHAPTERS.map((c) => c.id));
    for (const ch of CHAPTERS) {
      expect(scriptGoals(ch.id).sort(), ch.id).toEqual(ch.goals.map((g) => g.id).sort());
      expect(ch.briefing.length).toBeGreaterThanOrEqual(2);
      expect(ch.goals.filter((g) => !g.secondary && !g.keep).length, ch.id).toBeGreaterThanOrEqual(3);
    }
  });

  it('gives every chapter a decision and a page of the Ledger, told by people it knows', () => {
    for (const ch of CHAPTERS) {
      expect(SPEAKERS[ch.hero], ch.id).toBeDefined();
      expect(SPEAKERS[ch.choice!.who], ch.id).toBeDefined();
      expect(ch.choice!.options.length).toBe(2);
      expect(ch.leaf!.text.length).toBeGreaterThan(40);
      expect(ch.goals.find((g) => g.id === 'leaf')?.secondary).toBe(true);
    }
  });

  it('sets no clock: no goal or text speaks of holding out for a time', () => {
    for (const ch of CHAPTERS) for (const g of ch.goals) expect(g.text, ch.id).not.toMatch(/minute|seconds|until|countdown|for \d/i);
  });

  it('is led by the dynasties and Hollowmere in Part One, and by the nine powers in Part Two', () => {
    const at = CHAPTERS.findIndex((c) => c.id === 'armistice');
    const led = (cs: typeof CHAPTERS) => new Set(cs.flatMap((c) => c.people ?? []));
    expect(led(CHAPTERS.slice(at))).toEqual(new Set(FACTIONS.filter((f) => partOfFaction(f.id) === 2).map((f) => f.id)));
    expect(led(CHAPTERS.slice(0, at))).toEqual(new Set(['rome', 'china', 'persia', 'saracen', 'ottoman']));
  });

  it('numbers the chapters in order', () => {
    const roman = (n: number) => ['', 'X', 'XX'][Math.floor(n / 10)] + ['', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX'][n % 10];
    expect(CHAPTERS.map((c) => c.number)).toEqual(CHAPTERS.map((_, i) => `Chapter ${roman(i + 1)}`));
    expect(new Set(CHAPTERS.map((c) => c.id)).size).toBe(CHAPTERS.length);
  });
});

describe('winning and losing', () => {
  it('is lost when the hearth falls, and never by waiting', { timeout: 60_000 }, () => {
    const s = startMission('flood', 1);
    removeEntity(s, own(s, 0, 'capital')[0]);
    run(s, 3, () => s.winner >= 0);
    expect(s.mission!.result).toBe('lost');
    const t = startMission('lastfire', 1);
    run(t, 5);
    t.tick += 20 * 3600; // an hour goes by
    run(t, 5);
    expect(t.mission!.result).toBe('');
  });
});

describe('decisions', () => {
  it('wait for the player, take one answer, and are remembered by later chapters', { timeout: 60_000 }, () => {
    const s = startMission('lanterns', 1);
    step(s, [{ type: 'choose', player: 0, ids: [], option: 1 }]);
    expect(s.mission!.vars.pick).toBeUndefined(); // nothing was asked yet
    s.mission!.vars.asked = 1;
    expect(openChoice(s)?.options.length).toBe(2);
    step(s, [{ type: 'choose', player: 1, ids: [], option: 1 }]);
    step(s, [{ type: 'choose', player: 0, ids: [], option: 7 }]);
    expect(openChoice(s)).not.toBeNull();
    step(s, [{ type: 'choose', player: 0, ids: [], option: 2 }]);
    step(s, [{ type: 'choose', player: 0, ids: [], option: 1 }]);
    expect(s.mission!.vars.pick).toBe(2);
    expect(openChoice(s)).toBeNull();
    const army = (past: Record<string, number>) => own(startMission('lastfire', 1, past), 1).length;
    expect(army({ vault: 1 })).toBeLessThan(army({ vault: 2 }));
  });

  it('counts goals that can be counted', () => {
    const s = startMission('ford', 1);
    expect(goalCount(s, 'wall')).toEqual([0, 8]);
    expect(goalCount(s, 'hearth')).toBeNull();
    expect(goalCount(s, 'waves')).toEqual([0, 5]);
  });
});

describe('older saves', () => {
  it('keep their progress: nothing already open is locked again', () => {
    const at = (id: string) => CHAPTERS.findIndex((c) => c.id === id);
    const all = { done: ['locks', 'lastfire'], difficulty: 1 };
    expect(CHAPTERS.every((_, i) => unlockedChapter(all, i))).toBe(true);
    for (const [done, next] of [['sands', 'banner'], ['crown', 'guns'], ['guns', 'engine']]) {
      expect(unlockedChapter({ done: [done], open: carriedOver([done]), difficulty: 1 }, at(next)), next).toBe(true);
      expect(unlockedChapter({ done: [done], open: [], difficulty: 1 }, at(next)), next).toBe(false);
    }
  });

  it('of a rewritten chapter begin it again; others go on', () => {
    const s = startMission('crown', 2);
    expect(retold(s)).toBe(s);
    delete s.mission!.vars.rev;
    const t = retold(s);
    expect(t).not.toBe(s);
    expect(t.mission).toMatchObject({ id: 'crown', vars: { level: 2, rev: STORY_REV } });
    expect(t.messages.at(-1)!.text).toMatch(/begins again/);
  });
});

describe('the land of the story', () => {
  it('puts each people on its own land', { timeout: 60_000 }, () => {
    for (const ch of CHAPTERS) {
      if (!ch.lands.length) continue;
      const s = startMission(ch.id, 1);
      const share = (p: number, biome: number) => {
        const { x, y } = s.c.position[own(s, p).find((id) => KINDS[s.c.kind[id]].isBuilding)!];
        let hit = 0;
        let all = 0;
        for (let ty = Math.max(0, Math.floor(y) - 6); ty <= Math.min(s.map.height - 1, y + 6); ty++)
          for (let tx = Math.max(0, Math.floor(x) - 6); tx <= Math.min(s.map.width - 1, x + 6); tx++) {
            all++;
            if (s.map.biome[ty * s.map.width + tx] === biome) hit++;
          }
        return hit / all;
      };
      for (const l of ch.lands) expect(share(l.side === 'home' ? 0 : 1, l.biome), `${ch.id} ${l.side}`).toBeGreaterThan(0.6);
    }
  });

  it('is deterministic', { timeout: 60_000 }, () => {
    const a = startMission('ford', 1);
    const b = startMission('ford', 1);
    run(a, 150);
    run(b, 150);
    expect(serialize(a)).toBe(serialize(b));
  });
});
