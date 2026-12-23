import { describe, expect, it } from 'vitest';
import { ResourceKind, Terrain, idx, type TileMap } from '../src/engine/map';
import { createGame } from '../src/engine/state';
import { MAP_TYPES } from '../src/entities/maptypes';
import { landMesh, makeLand } from '../src/render3d/cliffs';
import { groundY } from '../src/render3d/height';
import { makeTracks } from '../src/render3d/tracks';

const maps = MAP_TYPES.map((t) => [t.id, createGame(7, 64, { ai: [true, true], mapType: t.id })] as const);
const seats = (s: ReturnType<typeof createGame>) => s.entities.filter((id) => s.c.kind[id] === 'capital').map((id) => ({ x: s.c.position[id].x + 1.5, y: s.c.position[id].y + 1.5 }));
const walkable = (m: TileMap, i: number) => m.terrain[i] !== Terrain.Water && m.terrain[i] !== Terrain.Cliff;

describe('drawn land', () => {
  it.each(maps)('%s: walkable ground is drawn exactly where units stand', (_, s) => {
    const m = s.map;
    const land = makeLand(m, s.seed);
    for (let y = 0; y < m.height; y++)
      for (let x = 0; x < m.width; x++) {
        if (!walkable(m, idx(m, x, y))) continue;
        for (const [u, v] of [[0, 0], [1, 0.5], [0.5, 0], [0.3, 1], [0.5, 0.5], [1, 1]]) expect(land.height(x + u, y + v)).toBeCloseTo(groundY(m, x + u, y + v), 5);
      }
  });

  it.each(maps)('%s: the mesh is whole, faces up and stays light', (_, s) => {
    const m = s.map;
    const { pos, index } = landMesh(m, makeLand(m, s.seed), 4);
    expect(pos.every(Number.isFinite)).toBe(true);
    expect(index.length / 3).toBeLessThan(150_000);
    let area = 0;
    const edges = new Map<number, number>();
    const n = pos.length / 3;
    for (let k = 0; k < index.length; k += 3) {
      const [a, b, c] = [index[k], index[k + 1], index[k + 2]];
      // Area seen from above; negative if the triangle faces down.
      const up = ((pos[b * 3 + 2] - pos[a * 3 + 2]) * (pos[c * 3] - pos[a * 3]) - (pos[b * 3] - pos[a * 3]) * (pos[c * 3 + 2] - pos[a * 3 + 2])) / 2;
      if (up <= 0) throw new Error(`triangle ${k / 3} faces down`);
      area += up;
      for (const [p, q] of [[a, b], [b, c], [c, a]]) edges.set(Math.min(p, q) * n + Math.max(p, q), (edges.get(Math.min(p, q) * n + Math.max(p, q)) ?? 0) + 1);
    }
    expect(area).toBeCloseTo((m.width + 8) * (m.height + 8), 1);
    // Every edge inside the land is shared by two triangles, or a crack would show.
    const outer = (i: number) => [pos[i * 3] + 4, pos[i * 3 + 2] + 4, m.width + 4 - pos[i * 3], m.height + 4 - pos[i * 3 + 2]].some((d) => Math.abs(d) < 1e-3);
    for (const [e, uses] of edges) if (uses !== 2 && !(outer(Math.floor(e / n)) && outer(e % n))) throw new Error('crack in the land');
  });
});

describe('roads', () => {
  it.each(maps)('%s: run over open ground only, the same every time', (_, s) => {
    const m = s.map;
    const t = makeTracks(m, s.seed, seats(s));
    expect(t.lines.length).toBeGreaterThan(0);
    expect(makeTracks(m, s.seed, seats(s)).lines).toEqual(t.lines);
    let off = 0;
    let all = 0;
    for (const l of t.lines)
      for (const [x, y] of l.pts) {
        all++;
        const i = idx(m, Math.floor(x), Math.floor(y));
        if (!walkable(m, i) || m.resource[i] === ResourceKind.Tree) off++;
      }
    // Rounding a bend may clip the corner of a tile.
    expect(off / all).toBeLessThan(0.04);
  });

  it('cross every bridge on the river', () => {
    const s = maps.find(([id]) => id === 'riverlands')![1];
    const m = s.map;
    const t = makeTracks(m, s.seed, seats(s));
    const decks = m.terrain.reduce((n, v) => n + (v === Terrain.Bridge ? 1 : 0), 0);
    expect(decks).toBeGreaterThan(0);
    const crossed = new Set(t.lines.flatMap((l) => l.pts.map(([x, y]) => idx(m, Math.floor(x), Math.floor(y)))).filter((i) => m.terrain[i] === Terrain.Bridge));
    expect(crossed.size).toBeGreaterThanOrEqual(decks / 4);
  });

  it('lead up the ramps', () => {
    const s = maps.find(([id]) => id === 'highlands')![1];
    const t = makeTracks(s.map, s.seed, seats(s));
    const ramps = t.lines.filter((l) => l.pts.some(([x, y]) => s.map.elev[idx(s.map, Math.floor(x), Math.floor(y))] & 1));
    expect(ramps.length).toBeGreaterThan(2);
  });
});
