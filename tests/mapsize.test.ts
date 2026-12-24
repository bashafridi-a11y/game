import { describe, expect, it } from 'vitest';
import { startMission } from '../src/systems/mission';
import { step } from '../src/systems';
import { createGame, deserialize, serialize, spawn } from '../src/engine/state';
import { canReach, longerRoad } from '../src/engine/world';
import { startSpots } from '../src/engine/map';
import { BASE_TILES, DEFAULT_MAP_SIZE, MAP_SIZES, MAP_TYPES, STORY_TILES, mapSizeOf } from '../src/entities/maptypes';
import { Camera } from '../src/render/camera';
import { cells } from '../src/render3d/cliffs';

const TYPES = Object.values(MAP_TYPES).map((t) => t.id);

describe('map sizes', () => {
  it('starts on a size a two-player map of a classic RTS would have, or larger', () => {
    expect(mapSizeOf(undefined).id).toBe(DEFAULT_MAP_SIZE);
    expect(mapSizeOf('nonsense').id).toBe(DEFAULT_MAP_SIZE);
    for (const d of MAP_SIZES) expect(d.tiles).toBeGreaterThanOrEqual(120);
    expect(startMission('caravan', 1).map.width).toBe(STORY_TILES);
  });

  it('leaves the smallest map as it was, and sets homes further apart on larger ones', () => {
    expect(startSpots(BASE_TILES)).toEqual([{ x: 14, y: 14 }, { x: 49, y: 49 }]);
    expect(longerRoad(createGame(1))).toBe(0);
    let last = 50;
    for (const { tiles } of [...MAP_SIZES].sort((a, b) => a.tiles - b.tiles)) {
      const [a, b] = startSpots(tiles);
      const d = Math.hypot(b.x - a.x, b.y - a.y);
      expect(d).toBeGreaterThan(last * 1.15);
      last = d;
    }
  });

  it.each(TYPES)('%s: a large map can be walked from home to home', (mapType) => {
    for (const seed of [1, 2]) {
      const s = createGame(seed, 144, { mapType, frontier: true });
      const [a, b] = startSpots(144);
      expect(canReach(s, 0, a.x + 4, a.y + 4, b.x - 5, b.y - 5, b.x + 5, b.y + 5), `${mapType} ${seed}`).toBe(true);
      expect(s.frontier!.stones.length).toBeGreaterThanOrEqual(2);
    }
  }, 30_000);

  it('a large army given one far order arrives together', () => {
    const s = createGame(1, 144, { ai: [false, false] });
    const [a] = startSpots(144);
    const ids = Array.from({ length: 24 }, (_, i) => spawn(s, 'melee', 0, a.x + 4 + (i % 6) * 0.7, a.y + 5 + Math.floor(i / 6) * 0.7));
    step(s, [{ type: 'move', player: 0, ids, x: 112, y: 90 }]);
    for (let t = 0; t < 200 * 20; t++) step(s, []);
    const there = ids.filter((id) => Math.hypot(s.c.position[id].x - 112, s.c.position[id].y - 90) < 8);
    expect(there.length).toBeGreaterThanOrEqual(23);
  }, 30_000);

  it('a save of a small map stays small, and the camera follows it', () => {
    const s = deserialize(serialize(createGame(3)));
    expect(s.map.width).toBe(64);
    expect(MAP_SIZES.some((d) => d.tiles === 64)).toBe(false);
    const cam = new Camera(144, 144);
    cam.setMap(64, 64);
    cam.centerOnTile(500, 500);
    const p = { x: cam.x, y: cam.y };
    const small = new Camera(64, 64);
    small.centerOnTile(500, 500);
    expect(p).toEqual({ x: small.x, y: small.y });
  });
});

describe('ground squares', () => {
  it('hold every triangle once, inside their spheres', () => {
    const pos: number[] = [];
    const index: number[] = [];
    for (let y = 0; y < 60; y += 3)
      for (let x = -12; x < 60; x += 3) {
        const v = pos.length / 3;
        pos.push(x, (x + y) % 4, y, x + 3, 0, y, x, 1, y + 3);
        index.push(v, v + 1, v + 2);
      }
    const p = Float32Array.from(pos);
    const parts = cells(p, Uint32Array.from(index), 24);
    expect(parts.length).toBeGreaterThan(4);
    expect(parts.flatMap((c) => [...c.index]).sort((a, b) => a - b)).toEqual(index);
    for (const c of parts)
      for (const i of c.index) expect(Math.hypot(p[i * 3] - c.centre[0], p[i * 3 + 1] - c.centre[1], p[i * 3 + 2] - c.centre[2])).toBeLessThanOrEqual(c.radius + 1e-4);
  });
});
