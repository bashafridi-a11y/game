import { describe, expect, it } from 'vitest';
import { ResourceKind, Terrain, idx } from '../src/engine/map';
import { createGame, deserialize, serialize, spawn, type GameState } from '../src/engine/state';
import { canReach } from '../src/engine/world';
import type { EntityKind } from '../src/entities/types';
import { FACTIONS } from '../src/entities/factions';
import { step } from '../src/systems';
import { FELL_RADIUS, treeUnder } from '../src/systems/fell';
import { contextTool } from '../src/ui/cursors';

const run = (s: GameState, ticks: number) => {
  for (let i = 0; i < ticks; i++) step(s, []);
};

/** Open grass, all of it explored, with a band of forest from x = 36 to 39 right across the map. */
function forest(factions?: string[]): GameState {
  const s = createGame(3, 64, { ai: [false, false], factions });
  s.map.terrain.fill(Terrain.Grass);
  s.map.resource.fill(ResourceKind.None);
  s.map.elev.fill(0);
  s.fog[0].fill(1);
  for (let y = 0; y < 64; y++) for (let x = 36; x < 40; x++) plant(s, x, y);
  return s;
}

function plant(s: GameState, x: number, y: number): void {
  s.map.resource[idx(s.map, x, y)] = ResourceKind.Tree;
  s.map.amount[idx(s.map, x, y)] = 100;
}

const treesNear = (s: GameState, x: number, y: number, r = FELL_RADIUS) => {
  let n = 0;
  for (let ty = 0; ty < 64; ty++) for (let tx = 0; tx < 64; tx++) if (s.map.resource[idx(s.map, tx, ty)] === ResourceKind.Tree && Math.hypot(tx + 0.5 - x, ty + 0.5 - y) <= r) n++;
  return n;
};
const crosses = (s: GameState) => canReach(s, 0, 30.5, 30.5, 45, 30, 46, 31);

describe('siege engines clear trees', () => {
  it('drive up, throw until the spot is bare, and open a way through', () => {
    const s = forest();
    s.players[0].era = 3;
    const t = spawn(s, 'siege', 0, 24.5, 30.5);
    const wood = s.players[0].resources.wood;
    const before = treesNear(s, 32, 32, 99);
    expect(crosses(s)).toBe(false);
    step(s, [{ type: 'fell', player: 0, ids: [t], x: 37.5, y: 30.5 }]);
    run(s, 20 * 60);
    expect(treesNear(s, 37.5, 30.5)).toBe(0);
    expect(crosses(s)).toBe(true);
    expect(s.c.fell[t]).toBeUndefined();
    expect(s.players[0].resources.wood).toBe(wood);
    // Only that spot: the rest of the forest stands.
    expect(before - treesNear(s, 32, 32, 99)).toBeLessThan(40);
    expect(s.c.position[t].x).toBeLessThan(36);
  });

  it.each(FACTIONS.map((f) => f.id))('works in every era for %s', (id) => {
    for (const [kind, era] of [['siege', 2], ['siege', 4], ['siege', 6], ['siege', 7], ['signature', 3], ['signature', 7]] as Array<[EntityKind, number]>) {
      const s = forest([id, id]);
      s.players[0].era = era;
      const t = spawn(s, kind, 0, 31.5, 30.5);
      step(s, [{ type: 'fell', player: 0, ids: [t], x: 37.5, y: 30.5 }]);
      for (let k = 0; k < 20 * 120 && (k === 0 || s.c.fell[t]); k++) step(s, []);
      expect(treesNear(s, 37.5, 30.5), `${kind} ${era}`).toBe(0);
    }
  });

  it('are quicker together', () => {
    const time = (n: number) => {
      const s = forest();
      const ids = Array.from({ length: n }, (_, i) => spawn(s, 'siege', 0, 32.5, 28.5 + i * 1.5));
      step(s, [{ type: 'fell', player: 0, ids, x: 37.5, y: 30.5 }]);
      let k = 0;
      while (treesNear(s, 37.5, 30.5) && k++ < 4000) step(s, []);
      return k;
    };
    expect(time(3)).toBeLessThan(time(1) * 0.6);
  });

  it('keep at it with an enemy about, and stop for another order', () => {
    const s = forest();
    const t = spawn(s, 'siege', 0, 32.5, 30.5);
    const foe = spawn(s, 'house', 1, 30, 33);
    const full = s.c.health[foe];
    step(s, [{ type: 'fell', player: 0, ids: [t], x: 37.5, y: 30.5 }]);
    run(s, 100);
    expect(s.c.health[foe]).toBe(full);
    expect(s.c.fell[t]).toBeDefined();
    step(s, [{ type: 'attack', player: 0, ids: [t], target: foe }]);
    expect(s.c.fell[t]).toBeUndefined();
    run(s, 200);
    expect(s.c.health[foe]).toBeLessThan(full);
  });

  it('leaves mines alone, and ordinary shots leave trees alone', () => {
    const s = forest();
    s.map.resource[idx(s.map, 37, 31)] = ResourceKind.Gold;
    const t = spawn(s, 'siege', 0, 32.5, 30.5);
    const foe = spawn(s, 'house', 1, 34, 29);
    const before = treesNear(s, 32, 32, 99);
    step(s, [{ type: 'attack', player: 0, ids: [t], target: foe }]);
    run(s, 200);
    expect(treesNear(s, 32, 32, 99)).toBe(before);
    step(s, [{ type: 'fell', player: 0, ids: [t], x: 37.5, y: 30.5 }]);
    run(s, 1200);
    expect(s.map.resource[idx(s.map, 37, 31)]).toBe(ResourceKind.Gold);
  });

  it('ignores soldiers, other players and trees nobody has found', () => {
    const s = forest();
    const man = spawn(s, 'melee', 0, 32.5, 30.5);
    const t = spawn(s, 'siege', 0, 32.5, 32.5);
    step(s, [{ type: 'fell', player: 0, ids: [man], x: 37.5, y: 30.5 }, { type: 'fell', player: 1, ids: [t], x: 37.5, y: 30.5 }]);
    expect(Object.keys(s.c.fell)).toHaveLength(0);
    s.fog[0].fill(0);
    step(s, [{ type: 'fell', player: 0, ids: [t], x: 37.5, y: 60.5 }]);
    expect(Object.keys(s.c.fell)).toHaveLength(0);
  });

  it('goes on the same after a save', () => {
    const s = forest();
    const t = spawn(s, 'siege', 0, 28.5, 30.5);
    step(s, [{ type: 'fell', player: 0, ids: [t], x: 37.5, y: 30.5 }]);
    run(s, 150);
    const copy = deserialize(serialize(s));
    run(s, 300);
    run(copy, 300);
    expect(serialize(copy)).toBe(serialize(s));
  });
});

describe('pointing at trees', () => {
  it('finds the tree whose crown is drawn there, or else the one on that tile', () => {
    const s = forest();
    expect(treeUnder(s, 36.5, 30.5)).toEqual([37, 31]);
    expect(treeUnder(s, 39.5, 30.5)).toEqual([39, 30]);
    expect(treeUnder(s, 35.2, 30.5)).toEqual([36, 31]);
    expect(treeUnder(s, 30.5, 30.5)).toBeNull();
  });

  it('shows the axe for an engine only while Control is held', () => {
    const s = forest();
    const t = spawn(s, 'siege', 0, 32.5, 30.5);
    const man = spawn(s, 'melee', 0, 32.5, 32.5);
    expect(contextTool(s, [t], 0, null, 37.5, 30.5, true, true)).toBe('axe');
    expect(contextTool(s, [t], 0, null, 37.5, 30.5, true)).toBeNull();
    expect(contextTool(s, [man], 0, null, 37.5, 30.5, true, true)).toBeNull();
    expect(contextTool(s, [t], 0, null, 37.5, 30.5, false, true)).toBeNull();
  });
});
