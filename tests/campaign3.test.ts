import { describe, expect, it } from 'vitest';
import { CAMPAIGN, CHAPTERS } from '../src/entities/campaign';
import { FACTIONS } from '../src/entities/factions';
import { inPlainView, storyName, storyUnits, GOAL, armyOf, startMission } from '../src/systems/mission';
import { step } from '../src/systems';
import { canReach } from '../src/engine/world';
import { deserialize, removeEntity, serialize, spawn, type EntityId, type GameState } from '../src/engine/state';
import { KINDS, type EntityKind } from '../src/entities/types';
import { carriedOver, unlockedChapter } from '../src/ui/campaign';

const run = (s: GameState, sec: number, until?: () => boolean) => {
  for (let i = 0; i < sec * 20 && !(until && until()); i++) step(s, []);
};
const kill = (s: GameState, ids: EntityId[] = []) => [...ids].forEach((id) => s.c.kind[id] !== undefined && removeEntity(s, id));
const own = (s: GameState, p: number, kind?: EntityKind) => s.entities.filter((id) => s.c.owner[id] === p && (!kind || s.c.kind[id] === kind));
const moveTo = (s: GameState, ids: EntityId[], x: number, y: number) =>
  ids.forEach((id, i) => {
    s.c.position[id].x = x + (i % 3) * 0.4;
    s.c.position[id].y = y + Math.floor(i / 3) * 0.4;
    delete s.c.mover[id];
  });
const NATIONS = { kingsroad: 'persia', eagle: 'rome', beacons: 'china', lanterns: 'saracen', greatgun: 'ottoman' };

describe('story campaign, the nations of the road', () => {
  it('gives every nation in the game a part in the story', () => {
    const cast = new Set(CHAPTERS.flatMap((c) => [c.people ?? CAMPAIGN.faction, c.enemy]));
    for (const f of FACTIONS) if (f.part !== 2) expect(cast.has(f.id), f.id).toBe(true);
    for (const id of cast) expect(FACTIONS.some((f) => f.id === id), id).toBe(true);
  });

  it('puts each nation in its chapter, on the right side and under its own name', () => {
    for (const [id, nation] of Object.entries(NATIONS)) {
      const s = startMission(id, 1);
      const p = s.players[id === 'eagle' ? 1 : 0];
      expect(p.faction, id).toBe(nation);
      expect(p.name, id).toBe(FACTIONS.find((f) => f.id === nation)!.name);
    }
    expect(startMission('flood', 1).players[0].name).toBe('Hollowmere');
  });

  it('numbers the chapters in order', () => {
    expect(new Set(CHAPTERS.map((c) => c.number)).size).toBe(CHAPTERS.length);
    expect(CHAPTERS.map((c) => c.era)).toEqual(CHAPTERS.map((c) => c.era).sort((a, b) => a - b));
  });

  it('keeps progress from the fifteen-chapter campaign: nothing already open is locked again', () => {
    const at = (id: string) => CHAPTERS.findIndex((c) => c.id === id);
    const sands = { done: ['flood', 'hunt', 'salt', 'caravan', 'ford', 'sands'], difficulty: 1 };
    expect(unlockedChapter(sands, at('kingsroad'))).toBe(true);
    // Someone who finished the old campaign had done the last chapter of each part (they open separately now).
    const all = { done: ['locks', 'lastfire'], difficulty: 1 };
    expect(CHAPTERS.every((_, i) => unlockedChapter(all, i))).toBe(true);
    // The chapter after the last one finished used to be open, and still is.
    for (const [done, next] of [['sands', 'banner'], ['crown', 'guns'], ['guns', 'engine']]) {
      expect(unlockedChapter({ done: [done], open: carriedOver([done]), difficulty: 1 }, at(next)), next).toBe(true);
      expect(unlockedChapter({ done: [done], open: [], difficulty: 1 }, at(next)), next).toBe(false);
    }
  });

  for (const lvl of [0, 1, 2, 3])
    it(`every place the story sends you can be reached on foot (difficulty ${lvl})`, () => {
      const spots: Record<string, string[]> = { kingsroad: ['s1', 's2', 's3', 's4', 'c1', 'c2'], beacons: ['b1', 'b2', 'b3'], lanterns: ['lock1', 'lock2', 'lock3', 'h', 'c'] };
      for (const id of Object.keys(NATIONS)) {
        const s = startMission(id, lvl);
        const m = s.mission!;
        const p = s.c.position[armyOf(s, 0)[0]];
        const ok = (x: number, y: number) => canReach(s, 0, p.x, p.y, Math.floor(x) - 2, Math.floor(y) - 2, Math.floor(x) + 3, Math.floor(y) + 3);
        for (const k of spots[id] ?? []) expect(ok(m.vars[`${k}x`], m.vars[`${k}y`]), `${id} ${k}`).toBe(true);
        for (const e of own(s, 1).filter((b) => KINDS[s.c.kind[b]].isBuilding)) expect(ok(s.c.position[e].x, s.c.position[e].y), `${id} enemy ${s.c.kind[e]}`).toBe(true);
      }
    });

  for (const id of Object.keys(NATIONS))
    for (const lvl of [1, 3])
      it(`${id}: a quiet opening, nobody is dragged into a fight before an order (difficulty ${lvl})`, () => {
        const s = startMission(id, lvl);
        const before = armyOf(s, 0).length;
        run(s, 75);
        expect(armyOf(s, 0).length).toBe(before);
      });

  for (const id of ['kingsroad', 'lanterns', 'greatgun'])
    it(`${id}: whoever the story turns on is named and stands in plain view`, () => {
      for (const lvl of [0, 1, 2, 3]) {
        const s = startMission(id, lvl);
        const ids = storyUnits(s);
        expect(ids.length).toBe(id === 'lanterns' ? 6 : 1);
        for (const u of ids) {
          expect(storyName(s, u)?.name).toBeTruthy();
          const p = s.c.position[u];
          expect(inPlainView(s, Math.floor(p.x), Math.floor(p.y)), `${id} ${p.x},${p.y}`).toBe(true);
        }
        expect(storyName(s, s.entities.find((e) => !ids.includes(e))!)).toBeUndefined();
        kill(s, ids);
        expect(storyUnits(s)).toEqual([]);
      }
    });

  it('kingsroad: riders, the four stations in order, then the camps', () => {
    const s = startMission('kingsroad', 1);
    const m = s.mission!;
    expect(m.groups.stations.length).toBe(4);
    const [dara] = m.groups.courier;
    // The way is marked one station at a time.
    const ring = () => m.places!.filter((w) => !w.wait).map((w) => w.short);
    expect(m.places!.map((w) => w.building)).toEqual(m.groups.stations);
    expect(ring()).toEqual(['1']);
    const h = s.c.position[dara];
    // Arriving early at a station counts for nothing until the riders are trained.
    for (let i = 0; i < 4; i++) spawn(s, 'cavalry', 0, h.x + 1, h.y + 1 + i * 0.3);
    run(s, 2);
    expect(m.goals.riders).toBe(GOAL.done);
    expect(m.goals.ride).toBe(GOAL.open);
    moveTo(s, [dara], m.vars.s3x + 2, m.vars.s3y + 2);
    run(s, 1);
    expect(m.vars.stop).toBe(0);
    for (const i of [1, 2, 3, 4]) {
      moveTo(s, [dara], m.vars[`s${i}x`] + 2, m.vars[`s${i}y`] + 2);
      run(s, 1);
      expect(m.vars.stop).toBe(i);
      expect(ring()).toEqual(i < 4 ? [`${i + 1}`] : []);
      kill(s, armyOf(s, 1));
    }
    run(s, 2);
    expect(m.goals.ride).toBe(GOAL.done);
    expect(m.goals.camps).toBe(GOAL.open);
    kill(s, m.groups.camps);
    run(s, 3, () => s.winner >= 0);
    expect(m.result).toBe('won');

    const t = startMission('kingsroad', 1);
    kill(t, t.mission!.groups.courier);
    run(t, 3, () => t.winner >= 0);
    expect(t.mission!.result).toBe('lost');
  });

  it('eagle: forts keep coming, three razed stop the road, then the fortress', () => {
    const s = startMission('eagle', 1);
    const m = s.mission!;
    expect(m.groups.forts.length).toBe(1);
    run(s, 400, () => m.groups.forts.length > 1);
    expect(m.groups.forts.length).toBe(2);
    kill(s, m.groups.forts);
    m.vars.nextFort = s.tick;
    run(s, 2);
    expect(m.groups.forts.length).toBe(3);
    expect(m.goals.fortress).toBe(GOAL.hidden);
    kill(s, m.groups.forts);
    run(s, 2);
    expect(m.goals.forts).toBe(GOAL.done);
    expect(m.goals.mile).toBe(GOAL.open);
    kill(s, m.groups.fortress);
    run(s, 3, () => s.winner >= 0);
    expect(m.result).toBe('won');
  });

  it('eagle: three forts at once only costs the optional goal', () => {
    const s = startMission('eagle', 1);
    const m = s.mission!;
    for (let i = 0; i < 2; i++) {
      m.vars.nextFort = s.tick;
      run(s, 2);
    }
    expect(m.groups.forts.length).toBe(3);
    expect(m.goals.mile).toBe(GOAL.failed);
    expect(m.result).toBe('');
  });

  it('beacons: towers at the ruins and rocket carts, then hold until the moon', () => {
    const s = startMission('beacons', 1);
    const m = s.mission!;
    for (const i of [1, 2, 3]) {
      expect(m.groups[`ruin${i}`].length, `ruin ${i}`).toBeGreaterThanOrEqual(2);
      spawn(s, 'tower', 0, Math.floor(m.vars[`b${i}x`]), Math.floor(m.vars[`b${i}y`]));
    }
    run(s, 2);
    expect(m.goals.beacons).toBe(GOAL.done);
    expect(m.goals.moon).toBe(GOAL.hidden);
    const h = s.c.position[own(s, 0, 'capital')[0]];
    for (let i = 0; i < 3; i++) spawn(s, 'signature', 0, h.x + 5 + i * 0.4, h.y + 5);
    run(s, 2);
    expect(m.goals.carts).toBe(GOAL.done);
    expect(m.goals.moon).toBe(GOAL.open);
    const wave = m.vars.wave;
    run(s, 40);
    expect(m.vars.wave).toBeGreaterThan(wave);
    const back = deserialize(serialize(s));
    expect(back.mission).toEqual(m);
    m.vars['timer:moon'] = s.tick + 20;
    run(s, 4, () => s.winner >= 0);
    expect(m.result).toBe('won');
  });

  it('lanterns: three wells, then four scholars across the desert', () => {
    const s = startMission('lanterns', 1);
    const m = s.mission!;
    const army = armyOf(s, 0);
    for (const i of [1, 2, 3]) kill(s, m.groups[`lock${i}`]);
    for (let k = 0; k < 40 && m.goals.books === GOAL.hidden; k++) {
      kill(s, armyOf(s, 1));
      for (const i of [1, 2, 3]) moveTo(s, army.slice((i - 1) * 3, i * 3).filter((id) => s.c.kind[id] !== undefined), m.vars[`lock${i}x`] + 1, m.vars[`lock${i}y`] + 1);
      run(s, 1);
    }
    expect(m.goals.books).toBe(GOAL.open);
    moveTo(s, m.groups.scholars.slice(0, 4), m.vars.hx + 2, m.vars.hy + 2);
    run(s, 3, () => s.winner >= 0);
    expect(m.result).toBe('won');

    const t = startMission('lanterns', 1);
    kill(t, t.mission!.groups.scholars.slice(0, 3));
    run(t, 3, () => t.winner >= 0);
    expect(t.mission!.result).toBe('lost');
  });

  it('greatgun: gunners, gate towers, citadel; losing the gun only costs the bonus', () => {
    const s = startMission('greatgun', 1);
    const m = s.mission!;
    expect(s.c.kind[m.groups.gun[0]]).toBe('signature');
    expect(m.groups.towers.length).toBe(3);
    kill(s, m.groups.gun);
    run(s, 2);
    expect(m.goals.gun).toBe(GOAL.failed);
    expect(m.result).toBe('');
    const h = s.c.position[own(s, 0, 'capital')[0]];
    for (let i = 0; i < 6; i++) spawn(s, 'unique', 0, h.x + 5, h.y + 5 + i * 0.3);
    kill(s, m.groups.towers);
    run(s, 2);
    expect(m.goals.gunners).toBe(GOAL.done);
    expect(m.goals.gate).toBe(GOAL.open);
    kill(s, m.groups.citadel);
    run(s, 3, () => s.winner >= 0);
    expect(m.result).toBe('won');
  });

  it('gives Brutal bigger armies and a shorter silo clock than Hard', () => {
    const wall = (lvl: number) => armyOf(startMission('greatgun', lvl), 1).length;
    expect(wall(3)).toBeGreaterThan(wall(2));
    const clock = (lvl: number) => startMission('lastfire', lvl).mission!.vars['timer:silo'];
    expect(clock(3)).toBeLessThan(clock(2));
  });

  it('longnight: the friends of the road arrive through the night', () => {
    const s = startMission('longnight', 1);
    const said = new Set<string>();
    s.tick = 9 * 60 * 20 - 20;
    run(s, 4);
    for (const msg of s.messages) if (msg.who) said.add(msg.who);
    for (const who of ['Tribune Livia Varro', 'Captain Roshan Dara', 'Major Aylin Demir', 'Colonel Shen Bao', 'Wing Captain Farid Zahir']) expect(said.has(who), who).toBe(true);
  });
});
