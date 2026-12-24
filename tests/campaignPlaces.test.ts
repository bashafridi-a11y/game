import { describe, expect, it } from 'vitest';
import { CHAPTERS } from '../src/entities/campaign';
import { KINDS } from '../src/entities/types';
import { ResourceKind, idx } from '../src/engine/map';
import { createGame, deserialize, removeEntity, serialize, type EntityId, type GameState } from '../src/engine/state';
import { canReach, regionLabels } from '../src/engine/world';
import { step } from '../src/systems';
import { GOAL, MISSIONS, armyOf, inPlainView, startMission, storyPlaces, storyUnits } from '../src/systems/mission';

const run = (s: GameState, sec: number) => {
  for (let i = 0; i < sec * 20; i++) step(s, []);
};
const kill = (s: GameState, ids: EntityId[]) => [...ids].forEach((id) => s.c.kind[id] !== undefined && removeEntity(s, id));
const at = (s: GameState, id: EntityId) => s.c.position[id];
const pen = (s: GameState) => storyPlaces(s).find((p) => p.pen);
/** Can the player's soldiers walk to this spot? A fresh copy, since regions are cached per tick. */
const walkable = (s: GameState, x: number, y: number) => {
  const c = deserialize(serialize(s));
  const p = at(c, armyOf(c, 0)[0]);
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

describe('the captives at the Ashen stockade', () => {
  for (const lvl of [0, 1, 2, 3])
    it(`stand in a named pen the army can walk to and the camera can see (difficulty ${lvl})`, () => {
      const s = startMission('crown', lvl);
      const p = pen(s)!;
      expect(p.name).toBe('Ashen Stockade');
      expect(walkable(s, p.x, p.y)).toBe(true);
      expect(s.fog[0][idx(s.map, Math.floor(p.x), Math.floor(p.y))]).toBeGreaterThan(0);
      expect(inPlainView(s, Math.floor(p.x), Math.floor(p.y))).toBe(true);
    });

  it('walk out as farmers once the guards are beaten, and nothing shoots them', () => {
    const s = startMission('crown', 1);
    const m = s.mission!;
    free(s);
    expect(m.goals.rescue).toBe(GOAL.done);
    expect(pen(s)).toBeUndefined();
    expect(storyPlaces(s).map((p) => p.name)).toEqual(['Ashen Keep']);
    expect(m.groups.freed.length).toBe(8);
    run(s, 20);
    expect(m.groups.freed.filter((id) => s.c.kind[id] === 'worker').length).toBe(8);
  });

  it('are put right in a game saved while the forest still shut them in', () => {
    const s = startMission('crown', 1);
    const m = s.mission!;
    const ch = CHAPTERS.find((c) => c.id === 'crown')!;
    const wild = createGame(ch.seed, 64, { mapType: ch.map }).map;
    for (let i = 0; i < wild.resource.length; i++)
      if (wild.resource[i] === ResourceKind.Tree && !s.map.occupant[i]) {
        s.map.resource[i] = wild.resource[i];
        s.map.amount[i] = wild.amount[i];
      }
    delete m.vars.penX;
    delete m.vars.penY;
    const old = deserialize(serialize(s));
    expect(walkable(old, m.vars.stockX, m.vars.stockY)).toBe(false);
    run(old, 1);
    const p = pen(old)!;
    expect(walkable(old, p.x, p.y)).toBe(true);
    free(old);
    expect(old.mission!.goals.rescue).toBe(GOAL.done);
  });
});

describe('what every chapter sends the player to', () => {
  it('leaves no soldier, gatherer or enemy walled in at the start', () => {
    for (const id of MISSIONS)
      for (const lvl of [0, 1, 2, 3]) {
        const s = deserialize(serialize(startMission(id, lvl)));
        const lab = regionLabels(s, 0);
        const region = (e: EntityId) => lab[idx(s.map, Math.floor(at(s, e).x), Math.floor(at(s, e).y))];
        const home = region(s.entities.find((e) => s.c.owner[e] === 0 && s.c.kind[e] === 'worker')!);
        for (const e of s.entities) if (!KINDS[s.c.kind[e]].isBuilding && !KINDS[s.c.kind[e]].flying) expect(region(e), `${id} ${lvl} ${s.c.kind[e]}`).toBe(home);
      }
  }, 30_000);

  it('puts the player\'s people where no tree hides them', () => {
    for (const id of MISSIONS) {
      const s = startMission(id, 1);
      for (const e of s.entities) {
        const def = KINDS[s.c.kind[e]];
        if (s.c.owner[e] !== 0 || def.isBuilding || def.flying || def.naval) continue;
        for (let d = 1; d <= 2; d++) expect(s.map.resource[idx(s.map, Math.floor(at(s, e).x) + d, Math.floor(at(s, e).y) + d)], `${id} ${s.c.kind[e]}`).not.toBe(ResourceKind.Tree);
      }
    }
  }, 30_000);

  it('is named on the map while its goal is open, and can be walked to', () => {
    for (const id of MISSIONS) {
      const s = startMission(id, 1);
      const m = s.mission!;
      for (const g of Object.keys(m.goals)) m.goals[g] = GOAL.open;
      const places = storyPlaces(s);
      // Greyford, the race for steam and the long night are all played at home.
      expect(places.length > 0, id).toBe(!['ford', 'engine', 'longnight'].includes(id));
      for (const p of places) {
        expect(p.name).toBeTruthy();
        expect(m.goals[p.goal], `${id} ${p.goal}`).toBeDefined();
        const c = deserialize(serialize(s));
        const from = at(c, c.entities.find((e) => c.c.owner[e] === 0 && c.c.kind[e] === 'worker')!);
        expect(canReach(c, 0, from.x, from.y, Math.floor(p.x) - 2, Math.floor(p.y) - 2, Math.floor(p.x) + 3, Math.floor(p.y) + 3), `${id} ${p.name}`).toBe(true);
      }
      for (const g of Object.keys(m.goals)) m.goals[g] = GOAL.done;
      expect(storyPlaces(s)).toEqual(m.places ?? []);
    }
  }, 30_000);

  it('loses its name when it falls', () => {
    const s = startMission('sands', 1);
    const names = () => storyPlaces(s).map((p) => p.name);
    expect(names()).toEqual(['Supply Camp 1', 'Supply Camp 2', 'Supply Camp 3']);
    kill(s, [s.mission!.groups.depots[1]]);
    expect(names()).toEqual(['Supply Camp 1', 'Supply Camp 3']);
  });

  it('names the Admiral', () => {
    expect(storyUnits(startMission('crown', 1)).length).toBe(1);
  });
});
