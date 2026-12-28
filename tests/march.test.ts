import { describe, expect, it } from 'vitest';
import { ResourceKind, Terrain, idx } from '../src/engine/map';
import { createGame, deserialize, serialize, spawn, type EntityId, type GameState } from '../src/engine/state';
import { SHAPES, USUAL_ORDER, fullOrder, rowsOf, toFront, type Arm, type Drill, type Shape } from '../src/entities/formations';
import type { EntityKind } from '../src/entities/types';
import { step } from '../src/systems';

function blankGame(size = 96): GameState {
  const s = createGame(1, size, { ai: [false, false] });
  s.map.terrain.fill(Terrain.Grass);
  s.map.resource.fill(ResourceKind.None);
  s.map.elev.fill(0);
  return s;
}
const crowd = (s: GameState, kind: EntityKind, n: number, x: number, y: number): EntityId[] => Array.from({ length: n }, (_, i) => spawn(s, kind, 0, x + (i % 3), y + Math.floor(i / 3)));
const drill = (shape: Shape, order: Arm[] = USUAL_ORDER, more: Partial<Drill> = {}): Drill => ({ shape, order, ...more });
const run = (s: GameState, secs: number) => {
  for (let t = 0; t < secs * 20; t++) step(s, []);
};
/** Units per row, front to back, for a group facing +x. */
const rowsAlongX = (s: GameState, ids: EntityId[]) => {
  const xs = ids.map((id) => s.c.position[id].x).sort((a, b) => b - a);
  const rows: number[] = [];
  let at = Infinity;
  for (const x of xs) {
    if (at - x > 0.45) {
      rows.push(0);
      at = x;
    }
    rows[rows.length - 1]++;
  }
  return rows;
};
const mean = (s: GameState, ids: EntityId[]) => ids.reduce((n, id) => n + s.c.position[id].x, 0) / ids.length;

describe('formation shapes', () => {
  it('places everybody, whatever the numbers', () => {
    for (const { id } of SHAPES)
      for (let n = 1; n <= 80; n++) {
        const rows = rowsOf(id, [n]);
        expect(rows.reduce((a, b) => a + b, 0)).toBe(n);
        expect(Math.min(...rows)).toBeGreaterThan(0);
      }
  });

  it('draws an arrowhead, a diamond and a straight line', () => {
    expect(rowsOf('arrow', [10])).toEqual([1, 2, 3, 4]);
    expect(rowsOf('diamond', [9])).toEqual([1, 2, 3, 2, 1]);
    expect(rowsOf('diamond', [5])).toEqual([1, 3, 1]);
    expect(rowsOf('diamond', [11])).toEqual([1, 2, 3, 2, 2, 1]);
    expect(rowsOf('line', [12])).toEqual([12]);
    expect(rowsOf('line', [8, 3])).toEqual([8, 3]);
  });

  it('keeps every arm once in a marching order', () => {
    expect(toFront(USUAL_ORDER, 'siege')).toEqual(['siege', 'foot', 'horse', 'missile', 'healer']);
    expect(fullOrder(['healer', 'nonsense', 'healer'])).toEqual(['healer', 'foot', 'horse', 'missile', 'siege']);
    expect(fullOrder(undefined)).toEqual(USUAL_ORDER);
    // One click on the cavalry: riders, infantry, archers, artillery, healers.
    expect(toFront(USUAL_ORDER, 'horse')).toEqual(['horse', 'foot', 'missile', 'siege', 'healer']);
  });
});

describe('marching in formation', () => {
  it.each([
    ['arrow', [1, 2, 3, 4]],
    ['diamond', [1, 2, 4, 2, 1]],
    ['line', [10]],
  ] as Array<[Shape, number[]]>)('ten soldiers stand in the %s shape, on the way and on arrival', (shape, rows) => {
    const s = blankGame();
    const men = crowd(s, 'melee', 10, 15.5, 40.5);
    step(s, [{ type: 'move', player: 0, ids: men, x: 60.5, y: 42, formation: drill(shape) }]);
    run(s, 16);
    expect(rowsAlongX(s, men)).toEqual(rows);
    expect(s.c.mover[men[0]]).toBeDefined(); // still on the road
    run(s, 30);
    expect(men.some((id) => s.c.mover[id])).toBe(false);
    expect(rowsAlongX(s, men)).toEqual(rows);
    expect(deserialize(serialize(s))).toEqual(s);
  });

  it('cavalry ahead, then infantry, artillery and healers, all along the road', () => {
    const s = blankGame();
    // They start in the opposite order: healers and engines nearest the goal.
    const horse = crowd(s, 'cavalry', 6, 12.5, 40.5);
    const foot = crowd(s, 'melee', 6, 16.5, 40.5);
    const guns = crowd(s, 'siege', 3, 20.5, 40.5);
    const healers = crowd(s, 'healer', 3, 23.5, 40.5);
    step(s, [{ type: 'move', player: 0, ids: [...healers, ...guns, ...foot, ...horse], x: 75, y: 42, formation: drill('ranks', toFront(USUAL_ORDER, 'horse')) }]);
    const inOrder = () => {
      const [a, b, c, d] = [horse, foot, guns, healers].map((g) => g.map((id) => s.c.position[id].x));
      return Math.min(...a) > Math.max(...b) && Math.min(...b) > Math.max(...c) && Math.min(...c) > Math.max(...d);
    };
    run(s, 25);
    for (let t = 0; t < 20; t++) {
      expect(inOrder()).toBe(true);
      run(s, 1);
    }
    run(s, 50);
    expect(s.c.mover[horse[0]]).toBeUndefined();
    expect(inOrder()).toBe(true);
    expect(Math.max(...[horse, foot, guns, healers].flat().map((id) => s.c.position[id].x)) - Math.min(...healers.map((id) => s.c.position[id].x))).toBeLessThan(12);
  });

  it('any other order works the same way', () => {
    const s = blankGame();
    const horse = crowd(s, 'cavalry', 4, 22.5, 40.5);
    const bows = crowd(s, 'ranged', 4, 15.5, 40.5);
    step(s, [{ type: 'move', player: 0, ids: [...horse, ...bows], x: 60, y: 42, formation: drill('column', toFront(USUAL_ORDER, 'missile')) }]);
    run(s, 15);
    expect(mean(s, bows)).toBeGreaterThan(mean(s, horse));
    run(s, 40);
    expect(Math.min(...bows.map((id) => s.c.position[id].x))).toBeGreaterThan(Math.max(...horse.map((id) => s.c.position[id].x)));
  });

  it('forms up on the spot, facing where it is told', () => {
    const s = blankGame();
    const men = crowd(s, 'melee', 9, 40.5, 40.5);
    const at = mean(s, men);
    step(s, [{ type: 'move', player: 0, ids: men, x: at, y: 41.5, formation: drill('diamond', USUAL_ORDER, { faceX: 1, faceY: 0 }) }]);
    run(s, 12);
    expect(rowsAlongX(s, men)).toEqual([1, 2, 3, 2, 1]);
    expect(Math.abs(mean(s, men) - at)).toBeLessThan(0.5);
  });

  it('everyone gets through a narrow gap in a cliff and forms up again beyond it', () => {
    const s = blankGame();
    for (let y = 0; y < 96; y++) if (y < 50 || y > 51) for (const x of [40, 41]) s.map.terrain[idx(s.map, x, y)] = Terrain.Cliff;
    const men = crowd(s, 'melee', 12, 20.5, 38.5);
    const guns = crowd(s, 'siege', 3, 18.5, 38.5);
    const all = [...men, ...guns];
    step(s, [{ type: 'move', player: 0, ids: all, x: 65, y: 51, formation: drill('line') }]);
    run(s, 110);
    expect(all.filter((id) => s.c.mover[id])).toEqual([]);
    for (const id of all) expect(s.c.position[id].x).toBeGreaterThan(55);
    expect(Math.min(...men.map((id) => s.c.position[id].x))).toBeGreaterThan(Math.min(...guns.map((id) => s.c.position[id].x)));
  });

  it('a lost straggler does not hold up the rest', () => {
    const s = blankGame();
    const men = crowd(s, 'melee', 8, 45.5, 40.5);
    const late = spawn(s, 'melee', 0, 3.5, 40.5);
    step(s, [{ type: 'move', player: 0, ids: [...men, late], x: 75, y: 42, formation: drill('arrow') }]);
    run(s, 32);
    expect(men.filter((id) => s.c.mover[id])).toEqual([]);
    expect(s.c.mover[late]).toBeDefined();
  });

  it('after a fight on the way, the survivors go on to their own places', () => {
    const s = blankGame();
    const men = crowd(s, 'melee', 9, 20.5, 40.5);
    const foe = spawn(s, 'worker', 1, 42.5, 41.5);
    step(s, [{ type: 'attackMove', player: 0, ids: men, x: 60, y: 41.5, formation: drill('diamond') }]);
    run(s, 70);
    expect(s.c.kind[foe]).toBeUndefined();
    expect(rowsAlongX(s, men)).toEqual([1, 2, 3, 2, 1]);
  });
});
