import { describe, expect, it } from 'vitest';
import { spawn } from '../src/engine/state';
import { createGame } from '../src/engine/state';
import { CHAPTERS } from '../src/entities/campaign';
import { chapterIndex, eraCeiling, kindChapter, researchChapter, unlocksOf } from '../src/entities/campaignTech';
import { ERAS } from '../src/entities/eras';
import { KINDS, type EntityKind } from '../src/entities/types';
import { step } from '../src/systems';
import { startMission } from '../src/systems/mission';
import { blockReason } from '../src/systems/production';
import { available, itemLock, nextEra } from '../src/systems/unlocks';

const rich = { wood: 9999, food: 9999, gold: 9999, stone: 9999 };
const capitalOf = (s: ReturnType<typeof createGame>, p: number) => s.entities.find((id) => s.c.owner[id] === p && s.c.kind[id] === 'capital')!;
/** Kinds each chapter's goals ask the player to make. */
const ASKED: Record<string, EntityKind[]> = {
  flood: ['house', 'worker', 'barracks', 'melee'], hunt: ['quarry', 'storehouse'], salt: ['tower', 'melee', 'ranged'], ford: ['wall', 'gate'],
  kingsroad: ['cavalry', 'stable'], eagle: ['siege'], beacons: ['tower', 'signature'], guns: ['siege', 'workshop'], greatgun: ['unique'],
  smoke: ['factory', 'tank'], skyfall: ['airfield', 'aircraft'],
};

describe('technology in the campaign', () => {
  it('brings something new in every chapter, and everything by the last', () => {
    CHAPTERS.forEach((c, i) => {
      const u = unlocksOf(i);
      expect(u.kinds.length + (u.era === null ? 0 : 1) + (u.research === null ? 0 : 1), c.id).toBeGreaterThan(0);
    });
    const kinds = CHAPTERS.flatMap((_, i) => unlocksOf(i).kinds);
    expect([...kinds].sort()).toEqual((Object.keys(KINDS) as EntityKind[]).filter((k) => !KINDS[k].story).sort());
    expect(CHAPTERS.map((_, i) => unlocksOf(i).era).filter((e) => e !== null)).toEqual(ERAS.map((_, e) => e));
    expect(CHAPTERS.map((_, i) => unlocksOf(i).research).filter((e) => e !== null)).toEqual(ERAS.map((_, e) => e));
  });

  it('never asks for something the story still holds back, nor hands it out at the start', () => {
    for (const c of CHAPTERS) {
      const i = chapterIndex(c.id);
      for (const k of ASKED[c.id] ?? []) expect(kindChapter(k), `${c.id} ${k}`).toBeLessThanOrEqual(i);
      const s = startMission(c.id);
      for (const id of s.entities) if (s.c.owner[id] === 0) expect(kindChapter(s.c.kind[id]), `${c.id} ${s.c.kind[id]}`).toBeLessThanOrEqual(i);
    }
  });

  it('stops both sides at the chapter’s era; only Steam and Powder leads into the next', () => {
    for (const c of CHAPTERS) {
      const s = startMission(c.id);
      for (const p of [0, 1]) {
        const era = s.players[p].era;
        expect(era).toBeLessThanOrEqual(eraCeiling(c));
        expect(!!nextEra(s, p), c.id).toBe(era < eraCeiling(c));
      }
      s.players[0].resources = { ...rich };
      const why = blockReason(s, capitalOf(s, 0), 'advance');
      if (c.id === 'engine') expect(why).toBeNull();
      else if (c.era < ERAS.length - 1) expect(why, c.id).toMatch(/^Unlocks in Chapter/);
    }
  });

  it('refuses a locked building, unit and research, and allows them once their chapter comes', () => {
    const tryWall = (id: string) => {
      const s = startMission(id);
      s.players[0].resources = { ...rich };
      const w = s.entities.find((e) => s.c.owner[e] === 0 && s.c.kind[e] === 'worker')!;
      const p = s.c.position[w];
      step(s, [{ type: 'buildLine', player: 0, ids: [w], kind: 'wall', x0: p.x - 3, y0: p.y + 2, x1: p.x + 3, y1: p.y + 2 }]);
      return s.entities.some((e) => s.c.owner[e] === 0 && s.c.kind[e] === 'wall');
    };
    expect(tryWall('caravan')).toBe(false);
    expect(tryWall('ford')).toBe(true);

    const hero = (id: string) => {
      const s = startMission(id);
      s.players[0].resources = { ...rich };
      return blockReason(s, capitalOf(s, 0), 'hero');
    };
    expect(hero('banner')).toBe('Unlocks in Chapter X: The Cinder Crown');
    expect(hero('beacons')).toBeNull();

    const axes = (id: string) => {
      const s = startMission(id);
      s.players[0].resources = { ...rich };
      return blockReason(s, spawn(s, 'lumberyard', 0, 2, 2), 'study.forestry');
    };
    expect(axes('flood')).toMatch(/^Unlocks in Chapter II:/);
    expect(axes('hunt')).toBeNull();
    // The second level is Iron Age research.
    const s = startMission('ford');
    s.players[0].tech['study.forestry'] = 1;
    const yard = spawn(s, 'lumberyard', 0, 2, 2);
    expect(itemLock(s, yard, 'study.forestry')).toBe(CHAPTERS[researchChapter(2)]);
  });

  it('leaves skirmishes alone', () => {
    const s = createGame(5, 64);
    s.players[0].era = 6;
    s.players[0].resources = { ...rich };
    for (const k of ['carrier', 'satstation', 'hero', 'wall'] as const) expect(available(s, 0, k)).toBe(true);
    expect(nextEra(s, 0)).toBe(ERAS[7]);
    expect(blockReason(s, capitalOf(s, 0), 'advance')).toBeNull();
  });
});
