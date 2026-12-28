import { describe, expect, it } from 'vitest';
import { armyOf, startMission } from '../src/systems/mission';
import { step } from '../src/systems';
import { createGame, deserialize, serialize, spawn } from '../src/engine/state';
import { canReach, longerRoad, regionLabels } from '../src/engine/world';
import { ResourceKind, Terrain, startSpots } from '../src/engine/map';
import { BASE_TILES, DEFAULT_MAP_SIZE, MAP_SIZES, MAP_TYPES, STORY_TILES, mapSizeOf } from '../src/entities/maptypes';
import { Camera } from '../src/render/camera';
import { landMesh, makeLand } from '../src/render3d/cliffs';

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
  });

  it('a large army given one far order arrives together', () => {
    const s = createGame(1, 144, { ai: [false, false] });
    const [a] = startSpots(144);
    const ids = Array.from({ length: 24 }, (_, i) => spawn(s, 'melee', 0, a.x + 4 + (i % 6) * 0.7, a.y + 5 + Math.floor(i / 6) * 0.7));
    step(s, [{ type: 'move', player: 0, ids, x: 112, y: 90 }]);
    for (let t = 0; t < 200 * 20; t++) step(s, []);
    const there = ids.filter((id) => Math.hypot(s.c.position[id].x - 112, s.c.position[id].y - 90) < 8);
    expect(there.length).toBeGreaterThanOrEqual(23);
  });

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
  it('together hold every triangle of the land once, and meet without cracks', () => {
    const m = createGame(5, 64, { mapType: 'highlands' }).map;
    const land = makeLand(m, 5);
    /** Triangles as sorted corner positions. */
    const faces = ({ pos, index, inner }: ReturnType<typeof landMesh>, to = inner) => {
      const out: string[] = [];
      for (let i = 0; i < to; i += 3) out.push([0, 1, 2].map((k) => Array.from(pos.subarray(index[i + k] * 3, index[i + k] * 3 + 3), (v) => v.toFixed(4)).join()).sort().join(' '));
      return out;
    };
    const parts: string[] = [];
    for (let y0 = 0; y0 < 64; y0 += 24)
      for (let x0 = 0; x0 < 64; x0 += 24) {
        const part = landMesh(m, land, 0, { x0, y0, x1: Math.min(64, x0 + 24), y1: Math.min(64, y0 + 24) });
        expect(part.index.length).toBeGreaterThan(part.inner);
        parts.push(...faces(part));
      }
    expect(parts.sort()).toEqual(faces(landMesh(m, land, 0)).sort());
  });
});

describe('the widest land', () => {
  it('puts the homes in far corners, minutes of marching apart', () => {
    expect(STORY_TILES).toBe(268);
    expect(mapSizeOf(undefined).tiles).toBe(268);
    const [a, b] = startSpots(268);
    expect(Math.hypot(b.x - a.x, b.y - a.y)).toBeGreaterThan(275);
    for (const v of [a.x, a.y, 268 - b.x, 268 - b.y]) expect(v).toBeGreaterThanOrEqual(30);
  });

  it.each(TYPES)('%s: can be walked from home to home', (mapType) => {
    const s = createGame(1, 268, { mapType, frontier: true });
    const [a, b] = startSpots(268);
    expect(canReach(s, 0, a.x + 4, a.y + 4, b.x - 5, b.y - 5, b.x + 5, b.y + 5)).toBe(true);
    expect(s.frontier!.stones.length).toBeGreaterThanOrEqual(2);
    expect(s.frontier!.caches.length).toBeGreaterThanOrEqual(10);
  });

  // Games begun when the widest land was 480 tiles a side are still played.
  it.each([268, 480])('saves small and loads the same at %i tiles, and still reads the plain lists of older saves', (size) => {
    const s = createGame(2, size);
    const text = serialize(s);
    expect(text.length).toBeLessThan(1_000_000);
    expect(deserialize(text)).toEqual(s);
    const old = JSON.stringify(s, (_k, v) => (ArrayBuffer.isView(v) ? { __ta: v.constructor.name, d: Array.from(v as Uint8Array) } : v));
    expect(deserialize(old)).toEqual(s);
  });

  it('an order onto rock or a building leads to the nearest open ground, without searching the whole land', () => {
    const s = createGame(1, 268, { ai: [false, false], frontier: true });
    const [, b] = startSpots(268);
    const id = armyOf(s, 0)[0];
    const lab = regionLabels(s, 0);
    // The enemy's own town hall stands there.
    step(s, [{ type: 'move', player: 0, ids: [id], x: b.x + 0.5, y: b.y + 0.5 }]);
    const mv = s.c.mover[id];
    expect(Math.hypot(mv.goalX - b.x, mv.goalY - b.y)).toBeLessThan(6);
    const p = s.c.position[id];
    expect(lab[Math.floor(mv.goalY) * 268 + Math.floor(mv.goalX)]).toBe(lab[Math.floor(p.y) * 268 + Math.floor(p.x)]);
  });

  it('notices at once when the way is walled off or opened', () => {
    const s = createGame(4, 64);
    const x = 30;
    const y = 30;
    for (let ty = y - 3; ty <= y + 3; ty++) for (let tx = x - 3; tx <= x + 3; tx++) { const i = ty * 64 + tx; s.map.terrain[i] = Terrain.Grass; s.map.resource[i] = ResourceKind.None; s.map.occupant[i] = 0; s.map.elev[i] = 0; }
    const same = () => { const l = regionLabels(s, 0); return l[y * 64 + x] === l[y * 64 + x + 3]; };
    expect(same()).toBe(true);
    const ring = [-1, 0, 1].flatMap((dy) => [-1, 0, 1].map((dx) => (y + dy) * 64 + x + dx)).filter((i) => i !== y * 64 + x);
    for (const i of ring) s.map.terrain[i] = Terrain.Cliff;
    s.tick++;
    expect(same()).toBe(false);
    s.map.terrain[ring[1]] = Terrain.Grass;
    s.tick++;
    expect(same()).toBe(true);
  });
});
