import { describe, expect, it } from 'vitest';
import { CommandQueue } from '../src/engine/commands';
import { worldToScreen } from '../src/engine/iso';
import { ResourceKind, Terrain, idx } from '../src/engine/map';
import { createGame, deserialize, garrisonOf, populationOf, removeEntity, serialize, spawn, type EntityId, type GameState } from '../src/engine/state';
import { maxHpFor } from '../src/engine/stats';
import { KINDS } from '../src/entities/types';
import { Camera } from '../src/render/camera';
import { normalizeState } from '../src/save/format';
import { step } from '../src/systems';
import { parkNew } from '../src/systems/airport';
import { MOVE, moveBlock, moveSeconds, moveSpotBlock } from '../src/systems/relocate';
import { Placement } from '../src/ui/placement';
import type { SelectionController } from '../src/ui/selection';

/** Open, explored grassland with one capital each and nobody about. */
function arena(era = 5): GameState {
  const s = createGame(3, 64, { ai: [false, false] });
  for (const id of [...s.entities]) if (s.c.kind[id] !== 'capital') removeEntity(s, id);
  s.map.terrain.fill(Terrain.Grass);
  s.map.resource.fill(ResourceKind.None);
  s.map.elev.fill(0);
  for (const f of s.fog) f.fill(1);
  for (const pl of s.players) {
    pl.era = era;
    pl.faction = 'ashen';
    pl.resources = { food: 5000, wood: 5000, gold: 5000, stone: 5000 };
  }
  return s;
}
const move = (s: GameState, id: EntityId, x: number, y: number, player = 0) => step(s, [{ type: 'relocate', player, ids: [id], x, y }]);
const run = (s: GameState, seconds: number) => {
  for (let i = 0; i < seconds * 20; i++) step(s, []);
};
const occupied = (s: GameState, id: EntityId) => [...s.map.occupant].filter((o) => o === id).length;

describe('moving a building', () => {
  it('takes it down, sets it up again by itself, and costs nothing', () => {
    const s = arena();
    const tower = spawn(s, 'tower', 0, 28, 28);
    s.c.level[tower] = 2;
    s.c.health[tower] = maxHpFor(s, tower) / 2;
    const [hp, stock] = [s.c.health[tower], { ...s.players[0].resources }];
    const secs = moveSeconds(s, tower, 34, 28);
    move(s, tower, 34, 28);
    expect(s.c.position[tower]).toEqual({ x: 34, y: 28 });
    expect(s.map.occupant[idx(s.map, 28, 28)]).toBe(0);
    expect(occupied(s, tower)).toBe(KINDS.tower.size ** 2);
    run(s, secs - 1);
    expect(s.c.construction[tower]).toBeLessThan(1);
    run(s, 2);
    expect(s.c.construction[tower]).toBeUndefined();
    expect(s.c.moving[tower]).toBeUndefined();
    expect(s.c.level[tower]).toBe(2);
    expect(s.c.health[tower]).toBe(hp);
    expect(s.players[0].resources).toEqual(stock);
  });

  it('may overlap the place it leaves', () => {
    const s = arena();
    const b = spawn(s, 'barracks', 0, 28, 28);
    move(s, b, 29, 28);
    expect(s.c.position[b].x).toBe(29);
    expect(occupied(s, b)).toBe(KINDS.barracks.size ** 2);
  });

  it('goes quicker with workers, who do not mend it on the way', () => {
    const s = arena();
    const b = spawn(s, 'barracks', 0, 28, 28);
    s.c.health[b] = 50;
    const hands = [0, 1, 2].map((i) => spawn(s, 'worker', 0, 34 + i, 33.5));
    const secs = moveSeconds(s, b, 34, 29);
    move(s, b, 34, 29);
    step(s, [{ type: 'help', player: 0, ids: hands, target: b }]);
    let t = 0;
    while (s.c.construction[b] !== undefined && t < 2000) {
      step(s, []);
      t++;
    }
    expect(t / 20).toBeLessThan(secs * 0.8);
    expect(s.c.health[b]).toBe(50);
  });

  it('keeps the queue but trains nothing until it stands, and lets everyone out', () => {
    const s = arena();
    const house = spawn(s, 'house', 0, 32, 42);
    const barracks = spawn(s, 'barracks', 0, 28, 28);
    const tower = spawn(s, 'tower', 0, 22, 36);
    const man = spawn(s, 'melee', 0, 24.5, 38.5);
    s.c.inside[man] = tower;
    step(s, [{ type: 'train', player: 0, ids: [barracks], item: 'melee' }]);
    move(s, barracks, 34, 28);
    move(s, tower, 22, 40);
    const at = s.c.production[barracks].progress;
    run(s, 2);
    expect(s.c.production[barracks].queue).toEqual(['melee']);
    expect(s.c.production[barracks].progress).toBe(at);
    expect(garrisonOf(s, tower)).toEqual([]);
    const homes = populationOf(s, 0).max;
    move(s, house, 28, 44);
    expect(s.c.construction[house]).toBeDefined();
    expect(populationOf(s, 0).max).toBe(homes);
    run(s, 40);
    expect(s.c.production[barracks].progress > at || !s.c.production[barracks].queue.length).toBe(true);
  });

  it('pushes units off the new ground', () => {
    const s = arena();
    const b = spawn(s, 'barracks', 0, 28, 28);
    const man = spawn(s, 'melee', 0, 35.5, 29.5);
    move(s, b, 34, 28);
    const p = s.c.position[man];
    expect(p.x < 34 || p.x >= 37 || p.y < 28 || p.y >= 31).toBe(true);
  });

  it('is refused for bad ground, unfinished or foreign buildings, and unexplored places', () => {
    const s = arena();
    const b = spawn(s, 'barracks', 0, 28, 28);
    const other = spawn(s, 'house', 0, 34, 28);
    expect(moveSpotBlock(s, b, 33, 28)).toMatch(/free ground/);
    expect(moveSpotBlock(s, b, 28, 28)).toMatch(/already/);
    expect(moveSpotBlock(s, b, 62, 28)).not.toBeNull();
    s.fog[0][idx(s.map, 40, 40)] = 0;
    expect(moveSpotBlock(s, b, 39, 39)).toMatch(/Explore/);
    s.c.construction[other] = 0.5;
    expect(moveBlock(s, other)).toMatch(/Finish/);
    move(s, b, 28, 40, 1);
    expect(s.c.position[b]).toEqual({ x: 28, y: 28 });
  });

  it('does not cross water, except by land around it', () => {
    const s = arena();
    const b = spawn(s, 'barracks', 0, 28, 28);
    for (let y = 0; y < 64; y++) s.map.terrain[idx(s.map, 38, y)] = Terrain.Water;
    expect(moveSpotBlock(s, b, 42, 28)).toMatch(/by land/);
    s.map.terrain[idx(s.map, 38, 5)] = Terrain.Bridge;
    s.tick++;
    expect(moveSpotBlock(s, b, 42, 28)).toBeNull();
  });

  it('is no way out of a fight, nor into one', () => {
    const s = arena();
    const b = spawn(s, 'tower', 0, 28, 28);
    const foe = spawn(s, 'melee', 1, 44.5, 28.5);
    // Nobody can see him: the order gives nothing away.
    expect(moveSpotBlock(s, b, 42, 32)).toBeNull();
    s.fog[0].fill(2);
    expect(moveBlock(s, b)).toBeNull();
    expect(moveSpotBlock(s, b, 42, 32)).toMatch(/this place/);
    s.c.position[foe] = { x: 33.5, y: 28.5 };
    expect(moveBlock(s, b)).toMatch(/too close/);
    move(s, b, 20, 30);
    expect(s.c.position[b].x).toBe(28);
  });

  it('sends aircraft up while their airport moves, and they land at the new place', () => {
    const s = arena(6);
    const field = spawn(s, 'airfield', 0, 28, 28);
    const [jet, gunship] = [spawn(s, 'fighter', 0, 30, 30), spawn(s, 'aircraft', 0, 31, 30)];
    parkNew(s, jet, field);
    parkNew(s, gunship, field);
    move(s, field, 28, 40);
    run(s, 5);
    for (const id of [jet, gunship]) expect(s.c.berth[id].phase).toBe('air');
    run(s, 90);
    for (const id of [jet, gunship]) {
      expect(s.c.berth[id].phase).toBe('parked');
      expect(s.c.position[id].y).toBeGreaterThan(40);
    }
  });

  it('survives a save half way', () => {
    const s = arena();
    const b = spawn(s, 'tower', 0, 28, 28);
    move(s, b, 34, 28);
    run(s, 3);
    const t = deserialize(serialize(s));
    run(s, 30);
    run(t, 30);
    expect(serialize(t)).toBe(serialize(s));
    expect(t.c.construction[b]).toBeUndefined();
    // A save from before buildings could move.
    delete (t.c as unknown as Record<string, unknown>).moving;
    normalizeState(t);
    expect(t.c.moving).toEqual({});
  });

  it('takes between the shortest and longest time, more for a longer way', () => {
    const s = arena();
    const wall = spawn(s, 'wall', 0, 28, 28);
    const castle = spawn(s, 'castle', 0, 34, 34);
    expect(moveSeconds(s, wall, 29, 28)).toBeCloseTo(MOVE.min + MOVE.perTile);
    expect(moveSeconds(s, castle, 34, 44)).toBeCloseTo(MOVE.max + 10 * MOVE.perTile);
  });
});

describe('the Move button', () => {
  it('previews the new place, says why not, and gives the order on a click', () => {
    const s = arena();
    const b = spawn(s, 'tower', 0, 28, 28);
    const cam = new Camera(64, 64);
    const cmds = new CommandQueue();
    const sel = { override: null, ownSelected: () => [b] } as unknown as SelectionController;
    const place = new Placement(s, cam, sel, cmds, 0);
    place.startMove(b);
    const at = (x: number, y: number) => {
      const p = worldToScreen(x, y);
      return place.ghost((p.x - cam.x) * cam.zoom + cam.viewW / 2, (p.y - cam.y) * cam.zoom + cam.viewH / 2)!;
    };
    expect(at(29, 29).valid).toBe(false);
    expect(place.note).toMatch(/already/);
    sel.override!.click(29, 29, false);
    expect(cmds.drain()).toEqual([]);
    expect(at(36, 30)).toMatchObject({ kind: 'tower', x: 35, y: 29, valid: true });
    expect(place.note).toMatch(/ready in \d+s/);
    sel.override!.click(36, 30, false);
    expect(cmds.drain()).toEqual([{ type: 'relocate', player: 0, ids: [b], x: 35, y: 29 }]);
    expect(sel.override).toBeNull();
    place.startMove(b);
    removeEntity(s, b);
    expect(place.ghost(0, 0)).toBeNull();
    expect(sel.override).toBeNull();
  });
});
