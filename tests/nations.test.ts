import { describe, expect, it } from 'vitest';
import { shotSound } from '../src/audio/sfx';
import { createGame, deserialize, serialize, spawn, type EntityId, type GameState } from '../src/engine/state';
import { damageFor } from '../src/engine/stats';
import { ARSENAL } from '../src/entities/arsenal';
import { FACTIONS, ORIGINALS, displayName, peoplesOf } from '../src/entities/factions';
import { ERAS, eraName } from '../src/entities/eras';
import { damageOf, kindDef, type EntityKind } from '../src/entities/types';
import { flightTicks, shotStyle } from '../src/entities/ballistics';
import { blockReason, costOf, itemTime } from '../src/systems/production';
import { step } from '../src/systems';
import { opponentFaction } from '../src/ui/menu';

const HISTORY = ['rome', 'china', 'persia', 'saracen', 'ottoman'];
const MIGHTY = ['usa', 'russia', 'prc', 'britain', 'germany', 'france', 'japan', 'italy', 'portugal'];
const PIERCING = /[A-Za-z]/;

/** An open field at the Medieval Era with player 0 of `faction` and nothing else about. */
function field(faction: string, era = 3): GameState {
  const s = createGame(3, 64, { ai: [false, false], factions: [faction, 'tide'] });
  s.map.terrain.fill(0);
  s.map.resource.fill(0);
  s.map.elev.fill(0);
  for (const p of s.players) {
    p.era = era;
  }
  return s;
}
const put = (s: GameState, kind: EntityKind, owner: number, x: number, y: number): EntityId => spawn(s, kind, owner, x, y);
const run = (s: GameState, ticks: number): void => {
  for (let i = 0; i < ticks; i++) step(s, []);
};

describe('nations', () => {
  it('has the four original peoples, the five dynasties and the nine powers of Part Two', () => {
    expect(FACTIONS.map((f) => f.id)).toEqual([...ORIGINALS.map((f) => f.id), ...HISTORY, ...MIGHTY]);
    expect(FACTIONS.filter((f) => f.history).map((f) => f.id)).toEqual([...HISTORY, ...MIGHTY]);
    expect(peoplesOf(1).map((f) => f.id)).toEqual([...HISTORY, ...ORIGINALS.map((f) => f.id)]);
    expect(peoplesOf(2).map((f) => f.id)).toEqual(MIGHTY);
  });

  it('gives every nation everything a nation needs', () => {
    for (const f of FACTIONS) {
      for (const text of [f.name, f.motto, f.style, f.uniqueBlurb, f.engineBlurb, f.heroBlurb, ...Object.values(f.taunts)]) expect(text, f.id).toMatch(PIERCING);
      expect(f.bonusText.some((b) => b.startsWith('Unique')), f.id).toBe(true);
      expect(f.bonusText.some((b) => b.startsWith('War engine')), f.id).toBe(true);
      expect(kindDef('signature', f.id).fires, f.id).toBeTruthy();
      for (const k of ['unique', 'hero', 'signature'] as const) expect(f.patches[k], `${f.id} ${k}`).toBeTruthy();
      expect(f.taunts.era).toContain('{era}');
      expect(f.taunts.attack).toContain('{n}');
      expect(f.taunts.lostBuilding).toContain('{building}');
    }
  });

  it('names soldiers after their nation from the Bronze Age, and alike in the Stone Age', () => {
    for (const f of [...ORIGINALS, ...FACTIONS.filter((x) => HISTORY.includes(x.id))]) {
      for (const k of ['melee', 'ranged'] as const) expect(displayName(k, 0, f.id)).toBe(eraName(k, 0, ''));
      const kinds: EntityKind[] = f.history ? ['melee', 'ranged', 'cavalry'] : ['melee', 'ranged'];
      for (const k of kinds) for (let e = 1; e < (f.history ? ERAS.length : 4); e++) expect(displayName(k, e, f.id), `${f.id} ${k} ${e}`).not.toBe(eraName(k, e, ''));
      const engines = [3, 4, 5, 6, 7].map((e) => displayName('signature', e, f.id));
      expect(new Set(engines).size, f.id).toBe(5);
      expect(engines).not.toContain('War Engine');
    }
    for (const k of ['melee', 'ranged', 'cavalry', 'signature'] as const) {
      for (let e = k === 'signature' ? 3 : 1; e < ERAS.length; e++) {
        const names = HISTORY.map((f) => displayName(k, e, f));
        expect(new Set(names).size, `${k} ${e}: ${names.join()}`).toBe(names.length);
      }
    }
  });

  it('names the soldiers and machines of the powers, each in its own way', () => {
    for (const k of ['melee', 'ranged', 'cavalry', 'signature', 'tank'] as const) for (let e = 5; e < ERAS.length; e++) {
      const names = MIGHTY.map((f) => displayName(k, e, f));
      expect(new Set(names).size, `${k} ${e}: ${names.join()}`).toBe(9);
      expect(names).not.toContain(eraName(k, e, ''));
    }
  });

  it('names only nations and eras that exist', () => {
    for (const [id, kinds] of Object.entries(ARSENAL)) {
      expect(FACTIONS.some((f) => f.id === id)).toBe(true);
      for (const names of Object.values(kinds)) expect(names).toHaveLength(ERAS.length);
    }
  });

  it('builds the war engine at the workshop from the Medieval Era', () => {
    for (const f of FACTIONS) {
      const s = field(f.id, 2);
      const w = put(s, 'workshop', 0, 30, 30);
      expect(blockReason(s, w, 'signature')).toContain('Medieval');
      s.players[0].era = 3;
      Object.assign(s.players[0].resources, { food: 999, wood: 999, gold: 999, stone: 999 });
      put(s, 'house', 0, 20, 20);
      expect(blockReason(s, w, 'signature')).toBeNull();
    }
  });

  it('charges a nation its own price and time', () => {
    expect(costOf('signature', 'ottoman').stone).toBe(40);
    expect(costOf('signature', 'rome').stone).toBeUndefined();
    expect(itemTime('unique', 'persia')).toBeLessThan(itemTime('unique', 'rome'));
  });

  it('keeps basic soldiers of all nations close in strength', () => {
    const worth = (k: EntityKind, f: string) => {
      const d = kindDef(k, f);
      return Math.sqrt((d.maxHp * d.attack!.damage) / d.attack!.cooldown);
    };
    for (const k of ['melee', 'ranged', 'cavalry'] as const) for (const f of FACTIONS) {
      const r = worth(k, f.id) / worth(k, '');
      expect(r, `${f.id} ${k}`).toBeGreaterThan(0.9);
      expect(r, `${f.id} ${k}`).toBeLessThan(1.15);
    }
  });

  it('draws and sounds every nation weapon in every era', () => {
    for (const f of FACTIONS) for (let e = 3; e < 8; e++) {
      const d = kindDef('signature', f.id);
      expect(shotStyle('signature', e, d.fires)).toBeTruthy();
      expect(flightTicks(shotStyle('signature', e, d.fires), 'signature', d.attack!.range)).toBeGreaterThan(0);
      if (!d.salvo) expect(shotSound('signature', e, d.attack!.range, false, false, d.fires)).toBeTruthy();
    }
  });

  it('can be drawn as a random opponent, from the peoples of the same part', () => {
    for (const [me, part] of [['rome', 1], ['japan', 2]] as const) {
      const seen = new Set<string>();
      for (let i = 0; i < 40; i++) seen.add(opponentFaction({ faction: me, opponent: 'random' }, i));
      expect([...seen].sort()).toEqual(peoplesOf(part).map((f) => f.id).filter((f) => f !== me).sort());
    }
  });
});

describe('war engines', () => {
  /** Health lost by a line of enemy soldiers `d` tiles off, a tile apart, after some seconds. */
  function shoot(faction: string, d: number, seconds: number, foe: EntityKind = 'melee', n = 5) {
    const s = field(faction);
    const gun = put(s, 'signature', 0, 30.5, 30.5);
    const foes = Array.from({ length: n }, (_, i) => put(s, foe, 1, 30.5 + d, 28.9 + i * 0.8));
    for (const f of foes) if (s.c.combat[f]) s.c.combat[f].passive = true;
    const before = foes.map((f) => s.c.health[f]);
    step(s, [{ type: 'attack', player: 0, ids: [gun], target: foes[2 % n] }]);
    run(s, seconds * 20);
    return { s, gun, hurt: foes.filter((f, i) => (s.c.health[f] ?? 0) < before[i]).length };
  }

  it('Chinese rocket arrows spread over a crowd', () => {
    const { hurt } = shoot('china', 5, 4);
    expect(hurt).toBeGreaterThanOrEqual(4);
  });
  it('rocket arrows in flight survive a save', () => {
    const { s } = shoot('china', 5, 1);
    expect(s.missiles.length).toBeGreaterThan(0);
    const t = deserialize(serialize(s));
    run(s, 100);
    run(t, 100);
    expect(serialize(t)).toBe(serialize(s));
  });
  it('a Roman bolt strikes one man, from far away, and aircraft too', () => {
    expect(shoot('rome', 8, 3).hurt).toBe(1);
    expect(kindDef('signature', 'rome').antiAir).toBe(true);
    expect(shoot('rome', 6, 4, 'drone', 3).hurt).toBeGreaterThanOrEqual(1);
  });
  it('Persian naphtha burns whoever stands together', () => {
    expect(shoot('persia', 2.4, 2).hurt).toBeGreaterThanOrEqual(3);
  });
  it('the many barrels of the Thunder Organ hit several men', () => {
    expect(shoot('iron', 4, 1.2).hurt).toBeGreaterThanOrEqual(4);
  });
  it('the Ottoman bombard breaks walls better than any other engine, but not close by', () => {
    const wallPower = (f: string) => {
      const d = kindDef('signature', f);
      return (damageOf('signature', 3, f) * (d.vsBuildings ?? 1) * (d.salvo?.rockets[0] ?? 1)) / d.attack!.cooldown;
    };
    for (const f of FACTIONS) if (f.id !== 'ottoman') expect(wallPower('ottoman'), f.id).toBeGreaterThan(wallPower(f.id) * 1.2);
    expect(kindDef('signature', 'ottoman').minRange).toBeGreaterThan(0);
  });
  it('grows with research of the siege line', () => {
    const s = field('rome');
    const gun = put(s, 'signature', 0, 30.5, 30.5);
    const before = damageFor(s, gun);
    s.players[0].tech['siege.attack'] = 2;
    expect(damageFor(s, gun)).toBeGreaterThan(before);
  });
});

describe('special units of the nations', () => {
  it('train where they belong', () => {
    for (const f of FACTIONS) {
      const rides = kindDef('unique', f.id).role === 'cavalry';
      expect(kindDef('stable', f.id).trains!.includes('unique'), f.id).toBe(rides);
      expect(kindDef('barracks', f.id).trains!.includes('unique'), f.id).toBe(!rides);
    }
  });
  it('a fire lance scorches a rank', () => {
    const s = field('china');
    const lance = put(s, 'unique', 0, 30.5, 30.5);
    const foes = [-0.5, 0, 0.5].map((y) => put(s, 'melee', 1, 32.3, 30.5 + y));
    for (const f of foes) s.c.combat[f].passive = true;
    const hp = s.c.health[foes[0]];
    step(s, [{ type: 'attack', player: 0, ids: [lance], target: foes[1] }]);
    run(s, 20);
    for (const f of foes) expect(s.c.health[f]).toBeLessThan(hp);
  });
});
