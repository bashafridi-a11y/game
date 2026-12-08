const ON_DISK = new Set(Object.keys(import.meta.glob('../public/audio/**/*.mp3')).map((k) => k.replace('../public/', '')));
const existsSync = (p: string): boolean => ON_DISK.has(p.replace(/^public\//, ''));
import { describe, expect, it } from 'vitest';
import { ResourceKind, Terrain } from '../src/engine/map';
import { createGame, serialize, spawn, type GameState } from '../src/engine/state';
import { step } from '../src/systems';
import { LINES, allClips } from '../src/audio/lines';
import { SFX_IDS, SfxDirector, shotSound, sfxPath, type SfxId } from '../src/audio/sfx';
import { placeSound } from '../src/audio/spatial';
import { VoiceDirector, eventForCommand, linesFor, pickIndex, pickSpeaker, speakerOf } from '../src/audio/voices';

function arena(): GameState {
  const s = createGame(3, 64, { ai: [false, false], factions: ['ashen', 'tide'] });
  s.map.terrain.fill(Terrain.Grass);
  s.map.resource.fill(ResourceKind.None);
  return s;
}

const fakeOut = () => {
  const played: string[] = [];
  return { played, out: { play: (p: string) => (played.push(p), 1.0) } };
};

describe('voice lines', () => {
  it('every group has lines for selection and moving in every band', () => {
    for (const [group, sets] of Object.entries(LINES)) {
      expect(sets.length, group).toBe(group.startsWith('hero-') ? 1 : 3);
      for (const set of sets) {
        expect(set.select?.length).toBeGreaterThanOrEqual(2);
        expect(set.move?.length).toBeGreaterThanOrEqual(2);
      }
    }
  });

  it('every clip in the table exists on disk', () => {
    const missing = allClips().filter((c) => !existsSync(`public/${c.path}`)).map((c) => c.path);
    expect(missing).toEqual([]);
    const sfx = SFX_IDS.filter((id) => !existsSync(`public/${sfxPath(id)}`));
    expect(sfx).toEqual([]);
  });
});

describe('who speaks', () => {
  it('maps units to voice groups and era bands', () => {
    const s = arena();
    const w = spawn(s, 'worker', 0, 10.5, 10.5);
    const m = spawn(s, 'melee', 0, 11.5, 10.5);
    const h = spawn(s, 'hero', 0, 12.5, 10.5);
    const t = spawn(s, 'hero', 1, 13.5, 10.5);
    expect(speakerOf(s, w)).toMatchObject({ group: 'worker', band: 0 });
    expect(speakerOf(s, m)).toMatchObject({ group: 'infantry', band: 0 });
    expect(speakerOf(s, h)?.group).toBe('hero-ashen');
    expect(speakerOf(s, t)?.group).toBe('hero-tide');
    s.players[0].era = 6;
    expect(speakerOf(s, w)?.band).toBe(2);
    // Soldier lines keep their era until refitted.
    expect(speakerOf(s, m)?.band).toBe(0);
    s.players[0].lineEra.foot = 4;
    const cap = s.entities.find((id) => s.c.kind[id] === 'capital')!;
    expect(speakerOf(s, cap)).toBeNull();
  });

  it('a hero answers for the group, otherwise the most common voice', () => {
    const s = arena();
    const a = spawn(s, 'melee', 0, 10.5, 10.5);
    const b = spawn(s, 'ranged', 0, 11.5, 10.5);
    const c = spawn(s, 'ranged', 0, 12.5, 10.5);
    expect(pickSpeaker(s, [a, b, c])?.group).toBe('archer');
    const h = spawn(s, 'hero', 0, 13.5, 10.5);
    expect(pickSpeaker(s, [a, b, c, h])?.group).toBe('hero-ashen');
  });

  it('falls back to move lines when a group has none for the order', () => {
    expect(linesFor({ group: 'worker', band: 1 }, 'attack')?.event).toBe('move');
    expect(linesFor({ group: 'healer', band: 2 }, 'gather')?.event).toBe('move');
    expect(linesFor({ group: 'worker', band: 1 }, 'gather')?.event).toBe('gather');
  });

  it('maps commands to confirmations', () => {
    expect(eventForCommand({ type: 'move', player: 0, ids: [], x: 0, y: 0 })).toBe('move');
    expect(eventForCommand({ type: 'attackMove', player: 0, ids: [], x: 0, y: 0 })).toBe('attack');
    expect(eventForCommand({ type: 'help', player: 0, ids: [], target: 1 })).toBe('build');
    expect(eventForCommand({ type: 'stop', player: 0, ids: [] })).toBeNull();
  });
});

describe('voice director', () => {
  it('plays one order line at a time and never repeats a line twice running', () => {
    const s = arena();
    const a = spawn(s, 'melee', 0, 10.5, 10.5);
    const { played, out } = fakeOut();
    let r = 0;
    const v = new VoiceDirector(out, () => (r = (r + 0.37) % 1));
    const move = { type: 'move' as const, player: 0, ids: [a], x: 5, y: 5 };
    expect(v.order(s, move, 0)).toBeTruthy();
    expect(v.order(s, move, 0.5)).toBeNull(); // still talking (1 s clip)
    expect(v.order(s, move, 1.1)).toBeTruthy();
    expect(played[0]).not.toBe(played[1]);
    expect(played[0]).toMatch(/^audio\/voice\/infantry\/0\/move-[01]\.mp3$/);
  });

  it('an order interrupts a select line; a select waits for silence', () => {
    const s = arena();
    const a = spawn(s, 'worker', 0, 10.5, 10.5);
    const { played, out } = fakeOut();
    const v = new VoiceDirector(out, () => 0);
    expect(v.select(s, [a], 0)).toBeTruthy();
    expect(v.order(s, { type: 'gather', player: 0, ids: [a], x: 3, y: 3 }, 0.2)).toBeTruthy();
    expect(v.select(s, [a], 0.6)).toBeNull();
    expect(v.select(s, [a], 2)).toBeTruthy();
    expect(played[1]).toMatch(/worker\/0\/gather-/);
  });

  it('pickIndex skips the previous choice', () => {
    for (let i = 0; i < 20; i++) expect(pickIndex(3, 1, () => i / 20)).not.toBe(1);
    expect(pickIndex(1, 0, () => 0.9)).toBe(0);
  });
});

describe('sound effects', () => {
  it('weapons sound like their era', () => {
    expect(shotSound('melee', 0, 0.7, false)).toBe('club_hit');
    expect(shotSound('melee', 3, 0.7, false)).toBe('sword_clash');
    expect(shotSound('ranged', 0, 5, false)).toBe('sling');
    expect(shotSound('ranged', 2, 5, false)).toBe('bow');
    expect(shotSound('ranged', 4, 5, false)).toBe('musket');
    expect(shotSound('ranged', 5, 5, false)).toBe('rifle');
    expect(shotSound('siege', 2, 6, false)).toBe('catapult');
    expect(shotSound('siege', 4, 6, false)).toBe('cannon');
    expect(shotSound('tank', 6, 4, false)).toBe('tank_fire');
    expect(shotSound('aircraft', 6, 3, false)).toBe('mg');
    expect(shotSound('healer', 3, 4, true)).toBeNull();
  });

  it('hears a fight: shots, impacts and a death, without touching the sim', () => {
    const s = arena();
    const a = spawn(s, 'ranged', 0, 30.5, 30.5);
    const b = spawn(s, 'worker', 1, 33.5, 30.5);
    const heard: SfxId[] = [];
    const d = new SfxDirector({ emit: (id) => heard.push(id) }, () => 0.5);
    const before = JSON.stringify(serialize(s));
    d.update(s, () => true, () => true);
    expect(JSON.stringify(serialize(s))).toBe(before);
    step(s, [{ type: 'attack', player: 0, ids: [a], target: b }]);
    for (let i = 0; i < 20 * 40 && s.c.kind[b] !== undefined; i++) {
      step(s, []);
      d.update(s, () => true, () => true);
    }
    for (let i = 0; i < 10; i++) {
      step(s, []);
      d.update(s, () => true, () => true);
    }
    expect(s.c.kind[b]).toBeUndefined();
    expect(heard).toContain('sling');
    expect(heard).toContain('cry');
  });

  it('stays quiet about what the fog hides', () => {
    const s = arena();
    const a = spawn(s, 'melee', 0, 30.5, 30.5);
    const b = spawn(s, 'worker', 1, 31.5, 30.5);
    const heard: SfxId[] = [];
    const d = new SfxDirector({ emit: (id) => heard.push(id) }, () => 0.5);
    step(s, [{ type: 'attack', player: 0, ids: [a], target: b }]);
    for (let i = 0; i < 20 * 30; i++) {
      step(s, []);
      d.update(s, () => false, () => false);
    }
    expect(heard).toEqual([]);
  });
});

describe('camera falloff', () => {
  const cam = { x: 0, y: 0, zoom: 1.5, viewW: 1000, viewH: 600 };
  it('is loud on screen, silent far away, panned by side', () => {
    expect(placeSound(0, 0, cam).gain).toBeGreaterThan(0.9);
    expect(placeSound(200, 200, cam).gain).toBe(0);
    expect(placeSound(5, -5, cam).pan).toBeGreaterThan(0);
    expect(placeSound(-5, 5, cam).pan).toBeLessThan(0);
    const near = placeSound(7, -7, cam).gain;
    const far = placeSound(9, -9, cam).gain;
    expect(near).toBeGreaterThan(far);
  });
});
