import { describe, expect, it } from 'vitest';
import { CHAPTERS } from '../src/entities/campaign';
import { KINDS, type EntityKind } from '../src/entities/types';
import { ResourceKind, idx } from '../src/engine/map';
import { deserialize, removeEntity, serialize, type EntityId, type GameState } from '../src/engine/state';
import { SEA, canPlace, canReach, regionLabels } from '../src/engine/world';
import { step } from '../src/systems';
import { canShelter } from '../src/systems/commands';
import { moveBlock } from '../src/systems/relocate';
import { GOAL, MISSIONS, armyOf, inPlainView, startMission, storyName, storyPlaces, storyUnits } from '../src/systems/mission';

const run = (s: GameState, sec: number) => {
  for (let i = 0; i < sec * 20; i++) step(s, []);
};
const kill = (s: GameState, ids: EntityId[]) => [...ids].forEach((id) => s.c.kind[id] !== undefined && removeEntity(s, id));
const at = (s: GameState, id: EntityId) => s.c.position[id];
const pen = (s: GameState) => storyPlaces(s).find((p) => p.pen);
/** Can the player's soldiers walk to this spot? A fresh copy, since regions are cached per tick. */
const walkable = (s: GameState, x: number, y: number) => {
  const c = deserialize(serialize(s));
  const p = at(c, c.entities.find((e) => c.c.owner[e] === 0 && c.c.kind[e] === 'worker')!);
  return canReach(c, 0, p.x, p.y, Math.floor(x), Math.floor(y), Math.floor(x) + 1, Math.floor(y) + 1);
};

/** Ride up to the pen with its guards beaten. */
function free(s: GameState): void {
  const m = s.mission!;
  kill(s, m.groups.guards);
  const p = pen(s)!;
  const rider = armyOf(s, 0)[1];
  Object.assign(at(s, rider), { x: p.x + 2, y: p.y });
  run(s, 2);
}

describe('captives', () => {
  for (const id of ['crown', 'flood', 'engine', 'smoke', 'lamps', 'skyfall'])
    it(`${id}: stand in a named pen the army can walk to and the camera can see`, { timeout: 60_000 }, () => {
      for (const lvl of [0, 1, 3]) {
        const s = startMission(id, lvl);
        const m = s.mission!;
        for (const g of Object.keys(m.goals)) m.goals[g] = GOAL.open;
        const p = pen(s)!;
        expect(p.name).toBeTruthy();
        expect(walkable(s, p.x, p.y), `${lvl}`).toBe(true);
        expect(s.fog[0][idx(s.map, Math.floor(p.x), Math.floor(p.y))]).toBeGreaterThan(0);
        expect(inPlainView(s, Math.floor(p.x), Math.floor(p.y))).toBe(true);
      }
    });

  it('walk out as farmers once the guards are beaten, and nothing shoots them', () => {
    const s = startMission('crown', 1);
    const m = s.mission!;
    free(s);
    expect(m.goals.rescue).toBe(GOAL.done);
    expect(pen(s)).toBeUndefined();
    expect(m.groups.freed.length).toBe(8);
    run(s, 20);
    expect(m.groups.freed.filter((id) => s.c.kind[id] === 'worker').length).toBe(8);
  });
});

describe('what every chapter sends the player to', () => {
  it.each([0, 1, 2, 3])('leaves no soldier, gatherer or enemy walled in at the start (difficulty %i)', (lvl) => {
    for (const id of MISSIONS) {
      const s = deserialize(serialize(startMission(id, lvl)));
      const lab = regionLabels(s, 0);
      const region = (e: EntityId) => lab[idx(s.map, Math.floor(at(s, e).x), Math.floor(at(s, e).y))];
      const home = region(s.entities.find((e) => s.c.owner[e] === 0 && s.c.kind[e] === 'worker')!);
      for (const e of s.entities) if (!KINDS[s.c.kind[e]].isBuilding && !KINDS[s.c.kind[e]].flying && !KINDS[s.c.kind[e]].naval) expect(region(e), `${id} ${lvl} ${s.c.kind[e]}`).toBe(home);
      }
  });

  it('puts the player\'s people where no tree hides them', () => {
    for (const id of MISSIONS) {
      const s = startMission(id, 1);
      for (const e of s.entities) {
        const def = KINDS[s.c.kind[e]];
        if (s.c.owner[e] !== 0 || def.isBuilding || def.flying || def.naval) continue;
        for (let d = 1; d <= 2; d++) expect(s.map.resource[idx(s.map, Math.floor(at(s, e).x) + d, Math.floor(at(s, e).y) + d)], `${id} ${s.c.kind[e]}`).not.toBe(ResourceKind.Tree);
      }
    }
  });

  it('is named on the map while its goal is open, and can be walked to', () => {
    for (const id of MISSIONS) {
      const s = startMission(id, 1);
      const m = s.mission!;
      for (const g of Object.keys(m.goals)) m.goals[g] = GOAL.open;
      const places = storyPlaces(s);
      expect(places.length, id).toBeGreaterThan(0);
      for (const p of places) {
        expect(p.name).toBeTruthy();
        expect(m.goals[p.goal], `${id} ${p.goal}`).toBeDefined();
        const c = deserialize(serialize(s));
        // The hunting grounds at sea are for ships.
        const from = at(c, c.entities.find((e) => c.c.owner[e] === 0 && c.c.kind[e] === (p.goal === 'wolves' ? 'destroyer' : 'worker'))!);
        expect(canReach(c, p.goal === 'wolves' ? SEA : 0, from.x, from.y, Math.floor(p.x) - 2, Math.floor(p.y) - 2, Math.floor(p.x) + 3, Math.floor(p.y) + 3), `${id} ${p.name}`).toBe(true);
      }
      for (const g of Object.keys(m.goals)) m.goals[g] = GOAL.done;
      expect(storyPlaces(s)).toEqual(m.places ?? []);
    }
  });

  it('leaves room for the towers it asks for', () => {
    for (const id of ['eagle', 'beacons'])
      for (const lvl of [0, 1, 2, 3]) {
        const s = startMission(id, lvl);
        const v = s.mission!.vars;
        for (const k of ['b1', 'b2', 'b3']) expect(canPlace(s, 'tower', v[`${k}x`] - KINDS.tower.size / 2, v[`${k}y`] - KINDS.tower.size / 2), `${id} ${lvl} ${k}`).toBe(true);
      }
  });

  it('loses its name when it falls', () => {
    const s = startMission('beacons', 1);
    s.mission!.goals.train = GOAL.open;
    const names = () => storyPlaces(s).map((p) => p.name);
    expect(names()).toEqual(['Ruined Wall 1', 'Ruined Wall 2', 'Ruined Wall 3', 'Siege Train', 'The Clerk’s House']);
    kill(s, s.mission!.groups.train);
    expect(names()).not.toContain('Siege Train');
  });

  it('names whoever the story turns on, in plain view', { timeout: 60_000 }, () => {
    for (const ch of CHAPTERS.filter((c) => c.follow && c.id !== 'banner'))
      for (const lvl of [0, 1, 3]) {
        const s = startMission(ch.id, lvl);
        const ids = storyUnits(s);
        expect(ids.length, ch.id).toBeGreaterThan(0);
        for (const u of ids) {
          expect(storyName(s, u)?.name).toBeTruthy();
          expect(inPlainView(s, Math.floor(at(s, u).x), Math.floor(at(s, u).y)), `${ch.id} ${lvl}`).toBe(true);
        }
        kill(s, ids);
        expect(storyUnits(s)).toEqual([]);
      }
  });

  it('caravan: six carts in the open, and Saltmouth a named town they can reach', () => {
    const s = startMission('caravan', 1);
    const m = s.mission!;
    expect(m.groups.carts.length).toBe(6);
    const [town] = m.places!;
    expect([town.name, s.c.kind[town.building!]]).toEqual(['Saltmouth', 'storehouse']);
    const by = (kind: string) => s.entities.filter((id) => s.c.owner[id] === 0 && s.c.kind[id] === kind && Math.hypot(at(s, id).x - town.x, at(s, id).y - town.y) < 14).length;
    expect([by('house'), by('dock')]).toEqual([3, 1]);
    expect(moveBlock(s, town.building!)).not.toBeNull();
    expect(canShelter(s, m.groups.carts[0])).toBe(false);
    expect((Object.keys(KINDS) as EntityKind[]).some((k) => KINDS[k].trains?.includes('saltcart'))).toBe(false);
  });
});
