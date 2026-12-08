import { describe, expect, it } from 'vitest';
import { CHAPTERS } from '../src/entities/campaign';
import { GOAL, MISSIONS, armyOf, scriptGoals, startMission } from '../src/systems/mission';
import { step } from '../src/systems';
import { deserialize, removeEntity, serialize, spawn } from '../src/engine/state';
import { KINDS } from '../src/entities/types';

describe('story campaign', () => {
  it('scripts every chapter and checks every goal it lists', () => {
    expect(MISSIONS).toEqual(CHAPTERS.map((c) => c.id));
    for (const ch of CHAPTERS) {
      expect(scriptGoals(ch.id).sort(), ch.id).toEqual(ch.goals.map((g) => g.id).sort());
      expect(ch.briefing.length).toBeGreaterThanOrEqual(2);
    }
  });

  for (const ch of CHAPTERS) {
    it(`${ch.id}: sets up a playable opening and runs`, () => {
      const s = startMission(ch.id, 1);
      expect(s.mission?.id).toBe(ch.id);
      expect(s.players[0].era).toBe(ch.era);
      const mine = s.entities.filter((id) => s.c.owner[id] === 0);
      const theirs = s.entities.filter((id) => s.c.owner[id] === 1 && KINDS[s.c.kind[id]].isBuilding);
      expect(mine.some((id) => s.c.kind[id] === 'capital')).toBe(true);
      expect(theirs.length).toBeGreaterThan(0);
      for (const [g, ids] of Object.entries(s.mission!.groups)) if (g !== 'freed') expect(ids.length, g).toBeGreaterThan(0);
      for (let i = 0; i < 20 * 90; i++) step(s, []);
      expect(s.mission!.result).toBe('');
      const back = deserialize(serialize(s));
      expect(back.mission).toEqual(s.mission);
      console.log(ch.id, 'army', armyOf(s, 0).length, 'enemy bld', theirs.length, JSON.stringify(s.mission!.goals));
    });
  }

  it('flood: is won by doing every goal in order, and lost if the hearth falls', () => {
    const s = startMission('flood', 1);
    const m = s.mission!;
    const cap = s.entities.find((id) => s.c.kind[id] === 'capital' && s.c.owner[id] === 0)!;
    const p = s.c.position[cap];
    spawn(s, 'house', 0, p.x - 4, p.y);
    spawn(s, 'house', 0, p.x, p.y - 4);
    for (let i = 0; i < 4; i++) spawn(s, 'worker', 0, p.x + 4, p.y + 4 + i * 0.3);
    s.players[0].resources.food = 300;
    for (let i = 0; i < 40; i++) step(s, []);
    expect(m.goals.huts).toBe(GOAL.done);
    expect(m.goals.people).toBe(GOAL.done);
    expect(m.goals.food).toBe(GOAL.done);
    expect(m.goals.raid).toBe(GOAL.hidden);
    for (let i = 0; i < 20 * 30 && m.goals.raid === GOAL.hidden; i++) step(s, []);
    expect(m.goals.raid).toBe(GOAL.open);
    expect(m.groups.raiders.length).toBeGreaterThan(0);
    // Wipe the raiders, then the camp.
    const kill = (ids: number[]) => ids.forEach((id) => removeEntity(s, id));
    kill(m.groups.raiders);
    for (let i = 0; i < 60; i++) step(s, []);
    expect(m.goals.raid).toBe(GOAL.done);
    expect(m.goals.camp).toBe(GOAL.open);
    expect(m.result).toBe('');
    kill(s.entities.filter((id) => s.c.owner[id] === 1));
    for (let i = 0; i < 80 && s.winner < 0; i++) step(s, []);
    expect(m.result).toBe('won');
    expect(s.winner).toBe(0);

    const t = startMission('flood', 1);
    const cap2 = t.entities.find((id) => t.c.kind[id] === 'capital' && t.c.owner[id] === 0)!;
    removeEntity(t, cap2);
    for (let i = 0; i < 60 && t.winner < 0; i++) step(t, []);
    expect(t.mission!.result).toBe('lost');
  });

  it('lastfire: the silo countdown ends the mission', () => {
    const s = startMission('lastfire', 2);
    const m = s.mission!;
    m.vars['timer:silo'] = s.tick + 40;
    for (let i = 0; i < 80 && s.winner < 0; i++) step(s, []);
    expect(m.goals.silo).toBe(GOAL.failed);
    expect(m.result).toBe('lost');
  });

  it('puts each people on its own land', () => {
    for (const ch of CHAPTERS) {
      const s = startMission(ch.id, 1);
      const share = (p: number, biome: number) => {
        const cap = s.entities.find((id) => s.c.owner[id] === p && KINDS[s.c.kind[id]].isBuilding)!;
        const { x, y } = s.c.position[cap];
        let hit = 0;
        let all = 0;
        for (let dy = -6; dy <= 6; dy++)
          for (let dx = -6; dx <= 6; dx++) {
            const tx = Math.floor(x + dx);
            const ty = Math.floor(y + dy);
            if (tx < 0 || ty < 0 || tx >= s.map.width || ty >= s.map.height) continue;
            all++;
            if (s.map.biome[ty * s.map.width + tx] === biome) hit++;
          }
        return hit / all;
      };
      for (const l of ch.lands) expect(share(l.side === 'home' ? 0 : 1, l.biome), `${ch.id} ${l.side}`).toBeGreaterThan(0.6);
    }
  });

  it('is deterministic', () => {
    const a = startMission('ford', 1);
    const b = startMission('ford', 1);
    for (let i = 0; i < 20 * 150; i++) {
      step(a, []);
      step(b, []);
    }
    expect(serialize(a)).toBe(serialize(b));
  });
});
