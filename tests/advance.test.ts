import { describe, expect, it } from 'vitest';
import { Terrain } from '../src/engine/map';
import { alive, createGame, deserialize, populationOf, serialize, spawn, type EntityId, type GameState } from '../src/engine/state';
import { maxHpFor, rangeFor, unitEra } from '../src/engine/stats';
import { ERAS } from '../src/entities/eras';
import { FACTIONS, displayName } from '../src/entities/factions';
import { KINDS, kindDef, motorised, unlocked, type EntityKind } from '../src/entities/types';
import { step } from '../src/systems';
import { advanceEra } from '../src/systems/advance';
import { canHit, gainXp } from '../src/systems/combat';
import { blockReason } from '../src/systems/production';
import { unitSpec } from '../src/render3d/catalog';
import { normalizeState } from '../src/save/format';
import { eraNames } from '../src/ui/manualData';
import { techTree } from '../src/ui/techTreeData';

const TANKS = KINDS.cavalry.becomes!.era;

function field(era: number, faction = 'ashen'): GameState {
  const s = createGame(3, 64, { ai: [false, false], factions: [faction, 'tide'] });
  s.map.terrain.fill(Terrain.Grass);
  s.map.resource.fill(0);
  s.map.elev.fill(0);
  for (const p of s.players) p.era = era;
  return s;
}
const said = (s: GameState) => s.messages.map((m) => m.text).join('\n');

describe('a new era', () => {
  it('re-equips every soldier on the field at once, for free, keeping its share of health', () => {
    const s = field(2);
    const foot = spawn(s, 'melee', 0, 30.5, 30.5);
    const foe = spawn(s, 'melee', 1, 45.5, 45.5);
    s.c.health[foot] = maxHpFor(s, foot) / 2;
    const before = { hp: maxHpFor(s, foot), foe: maxHpFor(s, foe), stock: { ...s.players[0].resources } };
    advanceEra(s, 0);
    expect(unitEra(s.players[0], 'melee')).toBe(3);
    expect(maxHpFor(s, foot)).toBeGreaterThan(before.hp);
    expect(s.c.health[foot] / maxHpFor(s, foot)).toBeCloseTo(0.5, 1);
    expect(maxHpFor(s, foe)).toBe(before.foe);
    expect(s.players[0].resources).toEqual(before.stock);
    expect(said(s)).toMatch(/→/);
  });

  it('turns riders into tanks that keep their rank, orders and health', () => {
    const s = field(TANKS - 1);
    const rider = spawn(s, 'cavalry', 0, 30.5, 30.5);
    const theirs = spawn(s, 'cavalry', 1, 50.5, 50.5);
    gainXp(s, rider, 5);
    s.c.health[rider] = Math.round(maxHpFor(s, rider) * 0.6);
    step(s, [{ type: 'attackMove', player: 0, ids: [rider], x: 40, y: 30 }]);
    const xp = s.c.vet[rider].xp;
    const pop = populationOf(s, 0).current;
    advanceEra(s, 0);
    expect(s.c.kind[rider]).toBe('tank');
    expect(s.c.kind[theirs]).toBe('cavalry');
    expect(s.c.vet[rider]).toMatchObject({ rank: 2, xp });
    expect(s.c.health[rider] / maxHpFor(s, rider)).toBeCloseTo(0.6, 1);
    expect(s.c.combat[rider].amX).toBeGreaterThan(0);
    expect(populationOf(s, 0).current).toBe(pop + 1);
    const x0 = s.c.position[rider].x;
    for (let i = 0; i < 100; i++) step(s, []);
    expect(s.c.position[rider].x).toBeGreaterThan(x0 + 3);
    expect(serialize(deserialize(serialize(s)))).toBe(serialize(s));
  });

  it('stops a rout: a tank crew does not flee', () => {
    const s = field(TANKS - 1);
    const rider = spawn(s, 'cavalry', 0, 30.5, 30.5);
    Object.assign(s.c.vet[rider], { rout: 100, morale: 5 });
    s.c.combat[rider].passive = true;
    advanceEra(s, 0);
    expect(s.c.vet[rider].rout).toBe(0);
    expect(s.c.vet[rider].morale).toBeGreaterThan(40);
    expect(s.c.combat[rider].passive).toBe(false);
  });

  it('happens to every people when the capital finishes advancing', () => {
    for (const f of FACTIONS) {
      const s = field(TANKS - 1, f.id);
      const rider = spawn(s, 'cavalry', 0, 30.5, 30.5);
      const cap = s.entities.find((id) => s.c.kind[id] === 'capital' && s.c.owner[id] === 0)!;
      s.players[0].resources = { wood: 9999, food: 9999, gold: 9999, stone: 9999 };
      step(s, [{ type: 'train', player: 0, ids: [cap], item: 'advance' }]);
      for (let i = 0; i < 20 * 45 && s.players[0].era < TANKS; i++) step(s, []);
      expect(s.c.kind[rider], f.id).toBe('tank');
      expect(said(s)).toContain(displayName('tank', TANKS, f.id));
    }
  });
});

describe('riflemen', () => {
  const lone = (era: number) => {
    const s = field(era);
    const a = spawn(s, 'melee', 0, 30.5, 30.5);
    const b = spawn(s, 'siege', 1, 34, 30.5);
    return { s, a, b };
  };
  const strike = (s: GameState, a: EntityId, b: EntityId) => {
    const full = s.c.health[b];
    step(s, [{ type: 'attack', player: 0, ids: [a], target: b }]);
    for (let i = 0; i < 200 && alive(s, b) && s.c.health[b] === full; i++) step(s, []);
    return Math.hypot(s.c.position[a].x - s.c.position[b].x, s.c.position[a].y - s.c.position[b].y);
  };

  it('shoot from a distance once they carry rifles; pikemen before them still close in', () => {
    const { era, range } = KINDS.melee.firearm!;
    const pike = lone(era - 1);
    const rifle = lone(era);
    expect(rangeFor(pike.s, pike.a)).toBeLessThan(1);
    expect(rangeFor(rifle.s, rifle.a)).toBe(range);
    expect(strike(pike.s, pike.a, pike.b)).toBeLessThan(1.6);
    expect(strike(rifle.s, rifle.a, rifle.b)).toBeGreaterThan(2.5);
  });

  it('can fire at a ship, which a pikeman cannot reach', () => {
    for (const [era, can] of [[KINDS.melee.firearm!.era - 1, false], [KINDS.melee.firearm!.era, true]] as const) {
      const s = field(era);
      expect(canHit(s, spawn(s, 'melee', 0, 30.5, 30.5), spawn(s, 'warship', 1, 32.5, 30.5))).toBe(can);
    }
  });
});

describe('the stables', () => {
  it('become a motor pool that builds tanks and armoured cars when the riders become tanks', () => {
    expect(displayName('stable', TANKS - 1, 'ashen')).toBe('Stables');
    for (let era = TANKS; era < ERAS.length - 1; era++) expect(displayName('stable', era, 'ashen')).toBe('Motor Pool');
    const s = field(TANKS - 1);
    s.players[0].resources = { wood: 9999, food: 9999, gold: 9999, stone: 9999 };
    const b = spawn(s, 'stable', 0, 28, 28);
    expect(blockReason(s, b, 'tank')).toMatch(/Requires/);
    advanceEra(s, 0);
    expect(blockReason(s, b, 'tank')).toBeNull();
    expect(blockReason(s, b, 'cavalry')).toBeNull();
    expect(said(s)).toContain('Stables → Motor Pool');
    for (const f of FACTIONS) expect(kindDef('stable', f.id).trains, f.id).toContain('tank');
  });

  it('send out no horses any more, whatever the people', () => {
    for (const f of FACTIONS)
      for (let era = TANKS; era < ERAS.length; era++) {
        expect(motorised('cavalry', era)).toBe(true);
        expect(unitSpec('cavalry', era, f.id).ride, `${f.id} ${era}`).toMatch(/^proc\//);
        expect(unitSpec('cavalry', era, f.id).hat).toBeUndefined();
      }
    expect(motorised('cavalry', TANKS - 1)).toBe(false);
  });

  it('are not the only buildings that move with the times: each army building has a new name or look in the Industrial Era', () => {
    const changed = (['capital', 'house', 'storehouse', 'lumberyard', 'quarry', 'stable', 'workshop', 'academy', 'dock', 'castle', 'tower', 'wall'] as EntityKind[]).filter((k) => displayName(k, TANKS, 'ashen') === displayName(k, TANKS - 2, 'ashen'));
    expect(changed).toEqual([]);
  });

  it('armoured cars built after the change stay armoured cars, in the tech tree, the manual and a loaded game', () => {
    const s = createGame(3, 64, { ai: [false, false] });
    s.players[0].era = TANKS + 1;
    const car = spawn(s, 'cavalry', 0, 30, 30);
    const tower = spawn(s, 'bombard', 0, 40, 40);
    const back = normalizeState(deserialize(serialize(s)));
    expect(back.c.kind[car]).toBe('cavalry');
    expect(back.c.kind[tower]).toBe('rockettower');
    expect(unlocked('cavalry', TANKS)).toBe(true);
    expect(eraNames('cavalry')).toContain('Armoured Car');
    expect(eraNames('bombard')).not.toContain('Rocket');
    const row = techTree('ashen').find((r) => r.building === 'stable')!;
    expect(JSON.stringify(row)).toContain('Armoured Car');
  });
});
