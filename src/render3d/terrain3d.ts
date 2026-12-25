import {
  BackSide,
  Box2,
  BufferAttribute,
  BufferGeometry,
  Color,
  DataArrayTexture,
  DataTexture,
  ImageLoader,
  LinearFilter,
  LinearMipmapLinearFilter,
  Group,
  Mesh,
  MeshStandardMaterial,
  type Object3D,
  PMREMGenerator,
  RGBAFormat,
  RepeatWrapping,
  SRGBColorSpace,
  Scene,
  ShaderMaterial,
  SphereGeometry,
  type Texture,
  Vector2,
  type WebGLRenderer,
} from 'three';
import { ResourceKind, Terrain, idx, type TileMap } from '../engine/map';
import { Biome } from '../entities/maptypes';
import { landMesh, type Land } from './cliffs';
import { meadow, noiseField, smooth, swell } from './groundFields';
import { inView, type ViewBox } from './scatter';
import type { SeenLand } from './seenLand';
import type { Tracks } from './tracks';
import { makeWater } from './water3d';

/** Ground photo layers in the `uGround` texture array (index = layer used in the shader). */
const GROUND_LAYERS = ['grass', 'grass2', 'dirt', 'sand', 'pebbles', 'snow', 'desert', 'arid', 'jungle', 'path', 'cliff', 'cliff_warm'];
const LAYER_PX = 512;

/** Load 512 px JPEGs into one repeating, mipmapped texture array (filled in as each image arrives). */
function texArray(names: string[], srgb: boolean): DataArrayTexture {
  const n = LAYER_PX * LAYER_PX * 4;
  const data = new Uint8Array(n * names.length).fill(128);
  const t = new DataArrayTexture(data, LAYER_PX, LAYER_PX, names.length);
  t.format = RGBAFormat;
  t.wrapS = t.wrapT = RepeatWrapping;
  t.magFilter = LinearFilter;
  t.minFilter = LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = 8;
  if (srgb) t.colorSpace = SRGBColorSpace;
  t.needsUpdate = true;
  const loader = new ImageLoader();
  names.forEach((name, k) => {
    loader.load(TEX + name + '.jpg', (img) => {
      const c = document.createElement('canvas');
      c.width = c.height = LAYER_PX;
      const g = c.getContext('2d', { willReadFrequently: true })!;
      g.drawImage(img, 0, 0, LAYER_PX, LAYER_PX);
      data.set(g.getImageData(0, 0, LAYER_PX, LAYER_PX).data, k * n);
      t.needsUpdate = true;
    });
  });
  return t;
}

/**
 * Textured terrain: CC0 photo textures (ambientCG, Poly Haven) blended per pixel by splat maps baked
 * from the map. Blends are decided by fine noise and the photos' own grain (`hb` in the shader), so one
 * ground gives way to the next in tufts, pebbles and cracks instead of an airbrushed fade.
 */
const TEX = './textures/';
const RES = 8; // splat texels per tile
/** Tiles of land drawn past the edge of the map. */
const PAD = 12;
/** Side in tiles of the squares the ground is made and drawn in. */
const SQUARE = 24;
/**
 * The splat maps hold this many squares each way. A larger map does not fit: each square then has a
 * place in them by its position modulo this, and is painted when the view comes near, over one the
 * view has left behind. Wide enough for a 5K screen at the farthest zoom.
 */
const WINDOW = 12;
/** Finished squares of ground kept, most recently seen first. */
const KEEP = 240;
/** Milliseconds a frame spent on squares that are near but not in view yet. */
const AHEAD_MS = 3;
/** Highest land above its lowest, in tiles. */
const RISE = 3;

export interface TerrainMeshes {
  ground: Object3D;
  water: Mesh;
  tick: (seconds: number) => void;
  /** Make the seen land in view, and a little of what lies round it. */
  stream: (view: ViewBox, seen: SeenLand) => void;
  dispose: () => void;
}

/** Repeating 256 px noise: two independent cloud patterns, then the slopes (x, z) of small water waves. */
function noiseTexture(): DataTexture {
  const N = 256;
  const a = noiseField(9001);
  const b = noiseField(9002);
  // Lattice noise repeats every 64 cells, so whole multiples of a quarter cell per texel tile cleanly.
  const cloud = (f: (x: number, y: number) => number, x: number, y: number) => f(x / 16 * 4, y / 16 * 4) * 0.4 + f(x / 8 * 4, y / 8 * 4) * 0.35 + f(x, y) * 0.25;
  const waves = Array.from({ length: 22 }, (_, i) => {
    const r = noiseField(9100 + i);
    const ang = r(3, 5) * Math.PI * 2;
    const k = 3 + r(8, 2) * 15;
    const kx = Math.round(Math.cos(ang) * k);
    const kz = Math.round(Math.sin(ang) * k);
    return { kx, kz, amp: 1 / Math.max(2, Math.hypot(kx, kz)), ph: r(1, 9) * 6.283 };
  });
  const d = new Uint8Array(N * N * 4);
  for (let y = 0; y < N; y++)
    for (let x = 0; x < N; x++) {
      let sx = 0;
      let sz = 0;
      for (const w of waves) {
        const c = Math.cos(((x * w.kx + y * w.kz) / N) * Math.PI * 2 + w.ph) * w.amp;
        sx += c * w.kx;
        sz += c * w.kz;
      }
      d.set([cloud(a, x, y) * 255, cloud(b, x, y) * 255, 127.5 + Math.max(-1, Math.min(1, sx / 7)) * 127, 127.5 + Math.max(-1, Math.min(1, sz / 7)) * 127], (y * N + x) * 4);
    }
  const t = new DataTexture(d, N, N, RGBAFormat);
  t.wrapS = t.wrapT = RepeatWrapping;
  t.magFilter = LinearFilter;
  t.minFilter = LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = 4;
  t.needsUpdate = true;
  return t;
}
let noise: DataTexture | null = null;

export function makeTerrain(m: TileMap, seed: number, tracks: Tracks, land: Land, gl: Pick<WebGLRenderer, 'copyTextureToTexture'>): TerrainMeshes {
  const w = m.width;
  const h = m.height;
  // Tile fields, then blurred once so blends spread over neighbouring tiles.
  const field = (f: (i: number) => number) => {
    const raw = new Float32Array(w * h);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) raw[y * w + x] = f(idx(m, x, y));
    const out = new Float32Array(w * h);
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        let s = 0;
        let n = 0;
        for (let dy = -1; dy <= 1; dy++)
          for (let dx = -1; dx <= 1; dx++) {
            const xx = Math.min(w - 1, Math.max(0, x + dx));
            const yy = Math.min(h - 1, Math.max(0, y + dy));
            const k = dx === 0 && dy === 0 ? 4 : 1;
            s += raw[yy * w + xx] * k;
            n += k;
          }
        out[y * w + x] = s / n;
      }
    return out;
  };
  const wet = (t: number) => t === Terrain.Water || t === Terrain.Bridge;
  // Bridges land on firm ground: the bank stands dry for two tiles past either end.
  const landing = (i: number) => {
    const x = i % w;
    const y = Math.floor(i / w);
    for (let d = -2; d <= 2; d++) if ((x + d >= 0 && x + d < w && m.terrain[i + d] === Terrain.Bridge) || (y + d >= 0 && y + d < h && m.terrain[i + d * w] === Terrain.Bridge)) return true;
    return false;
  };
  const water = field((i) => (wet(m.terrain[i]) ? 1 : m.terrain[i] === Terrain.Ford ? 0.95 : landing(i) ? -0.35 : m.terrain[i] === Terrain.Shore ? 0.45 : 0));
  const deep = field((i) => (wet(m.terrain[i]) ? 1 : 0));
  const forest = field((i) => (m.resource[i] === ResourceKind.Tree ? 1 : 0));
  const rock = field((i) => (m.resource[i] === ResourceKind.Gold || m.resource[i] === ResourceKind.Stone || m.terrain[i] === Terrain.Ford ? 1 : 0));
  const snow = field((i) => (m.biome[i] === Biome.Snow ? 1 : 0));
  const desert = field((i) => (m.biome[i] === Biome.Desert ? 1 : 0));
  const jungle = field((i) => (m.biome[i] === Biome.Jungle ? 1 : 0));
  // Rubble gathers below a cliff, not on the ground above it.
  const rubble = field((i) => {
    if (m.terrain[i] === Terrain.Cliff) return 0.5;
    const x = i % w;
    const y = Math.floor(i / w);
    for (let dy = -1; dy <= 1; dy++)
      for (let dx = -1; dx <= 1; dx++) {
        const xx = Math.min(w - 1, Math.max(0, x + dx));
        const yy = Math.min(h - 1, Math.max(0, y + dy));
        const k = idx(m, xx, yy);
        if (m.terrain[k] === Terrain.Cliff && m.elev[k] > m.elev[i]) return 1;
      }
    return 0;
  });
  const sample = (f: Float32Array, x: number, y: number) => {
    const u = Math.min(w - 1, Math.max(0, x - 0.5));
    const v = Math.min(h - 1, Math.max(0, y - 0.5));
    const i0 = Math.floor(u);
    const j0 = Math.floor(v);
    const i1 = Math.min(w - 1, i0 + 1);
    const j1 = Math.min(h - 1, j0 + 1);
    const fx = u - i0;
    const fy = v - j0;
    const a = f[j0 * w + i0];
    const b = f[j0 * w + i1];
    const c = f[j1 * w + i0];
    const d = f[j1 * w + i1];
    return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy;
  };
  const n1 = noiseField(seed + 101);
  const n2 = noiseField(seed + 202);
  const n3 = noiseField(seed + 303);
  const grows = meadow(seed);
  const rises = swell(seed);
  // The splat maps: the whole of a small map, or a window that travels with the view.
  const across = Math.min(w, WINDOW * SQUARE);
  const down = Math.min(h, WINDOW * SQUARE);
  const W = across * RES;
  const H = down * RES;
  const splats = [0, 1, 2, 3].map(() => new Uint8Array(W * H * 4));
  const [splat, splat2, splat3, splat4] = splats;
  /** Does a tile field hold anything on or round a square? Most squares lack most things. */
  const lies = (f: Float32Array, x0: number, y0: number) => {
    for (let y = Math.max(0, y0 - 2); y < Math.min(h, y0 + SQUARE + 2); y++) for (let x = Math.max(0, x0 - 2); x < Math.min(w, x0 + SQUARE + 2); x++) if (f[y * w + x] !== 0) return true;
    return false;
  };
  /** Paint one square of the splat maps, a few rows at a time so that a frame can stop in between. */
  function* paint(x0: number, y0: number): Generator<void> {
    const px0 = x0 * RES;
    const py0 = y0 * RES;
    const pw = (Math.min(w, x0 + SQUARE) - x0) * RES;
    const ph = (Math.min(h, y0 + SQUARE) - y0) * RES;
    const read = (f: Float32Array) => (lies(f, x0, y0) ? (x: number, y: number) => sample(f, x, y) : () => 0);
    const [water_, deep_, forest_, rock_, snow_, desert_, jungle_, rubble_] = [water, deep, forest, rock, snow, desert, jungle, rubble].map(read);
    const climate = [snow, desert, jungle].some((f) => lies(f, x0, y0));
    // The swell of the land, with one texel more all round for its slopes.
    const rw = pw + 2;
    const relief = new Float32Array(rw * (ph + 2));
    for (let py = -1; py <= ph; py++) {
      for (let px = -1; px <= pw; px++) {
        const x = (Math.min(w * RES - 1, Math.max(0, px0 + px)) + 0.5) / RES;
        const y = (Math.min(h * RES - 1, Math.max(0, py0 + py)) + 0.5) / RES;
        // Domain warp so blend edges wander instead of following tiles.
        const b2 = n2(x * 0.35, y * 0.35);
        const wx = x + (n1(x * 0.35, y * 0.35) - 0.5) * 1.2;
        const wy = y + (b2 - 0.5) * 1.2;
        let sn = 0;
        let ds = 0;
        let coarse = 0;
        if (climate) {
          coarse = n2(x * 0.5 + 11, y * 0.5) - 0.5;
          sn = smooth(0.3, 0.7, snow_(wx, wy) + coarse * 0.35);
          ds = smooth(0.3, 0.7, desert_(wx, wy) + coarse * 0.35);
        }
        let r = 0;
        if (sn > 0) r += sn * rises.drifts(x, y);
        if (ds > 0) r += ds * rises.dunes(x, y);
        if (sn + ds < 1) r += (1 - sn - ds) * rises.meadow(x, y) * 0.8;
        relief[(py + 1) * rw + px + 1] = r;
        if (px < 0 || py < 0 || px >= pw || py >= ph) continue;
        const fine = n3(x * 1.7, y * 1.7) - 0.5;
        const wv = water_(wx, wy);
        const o = (((py0 + py) % H) * W + ((px0 + px) % W)) * 4;
        splat[o] = smooth(0.2, 0.75, forest_(wx, wy) + fine * 0.3) * 255; // forest floor
        splat[o + 1] = smooth(0.1, 0.32, wv + fine * 0.18) * 255; // shore
        splat[o + 2] = smooth(0.2, 0.55, rock_(wx, wy) + fine * 0.25) * 255; // gravel
        splat[o + 3] = grows.lush(x, y) * 255;
        splat2[o] = Math.min(1, Math.max(0, wv + fine * 0.05)) * 255; // how far into the water; its edge is SHORELINE
        splat2[o + 1] = smooth(0.3, 0.95, deep_(x, y)) * 255; // depth
        splat2[o + 2] = tracks.at(x, y) * 255; // roads: 1 on the crown, 0 at the verge
        splat2[o + 3] = rubble_(wx, wy) * 255; // rubble at the foot of cliffs
        splat3[o] = sn * 255;
        splat3[o + 1] = ds * 255;
        splat3[o + 2] = climate ? smooth(0.3, 0.7, jungle_(wx, wy) + coarse * 0.35) * 255 : 0;
        splat3[o + 3] = grows.dry(x, y) * 255;
        splat4[o + 3] = grows.bare(x, y) * 255;
      }
      if (py % 8 === 7) yield;
    }
    // The swell's slopes, baked as normals, and its height (hollows are darker and damper).
    const pack = (v: number) => 127.5 + Math.max(-1, Math.min(1, v)) * 127;
    for (let py = 0; py < ph; py++) {
      const row = ((py0 + py) % H) * W;
      for (let px = 0; px < pw; px++) {
        const i = (py + 1) * rw + px + 1;
        const o = (row + ((px0 + px) % W)) * 4;
        splat4[o] = pack(((relief[i - 1] - relief[i + 1]) * RES) / 2);
        splat4[o + 1] = pack(((relief[i - rw] - relief[i + rw]) * RES) / 2);
        splat4[o + 2] = Math.min(1, Math.max(0, relief[i] / 1.4)) * 255;
      }
    }
    send(px0 % W, py0 % H, pw, ph);
  }
  /** Hand one painted square to the graphics card as a whole: row by row it is hundreds of calls, each with its own check of the whole map. */
  const parcel = new DataTexture(new Uint8Array((SQUARE * RES) ** 2 * 4), SQUARE * RES, SQUARE * RES, RGBAFormat);
  const send = (x: number, y: number, pw: number, ph: number) => {
    const to = new Vector2(x, y);
    const area = new Box2(new Vector2(0, 0), new Vector2(pw, ph));
    const side = SQUARE * RES;
    const data = parcel.image.data as Uint8Array;
    splats.forEach((from, k) => {
      for (let row = 0; row < ph; row++) {
        const at = ((y + row) * W + x) * 4;
        data.set(from.subarray(at, at + pw * 4), row * side * 4);
      }
      gl.copyTextureToTexture(parcel, maps[k], area, to);
    });
  };
  const maps = splats.map((data) => {
    const t = new DataTexture(data, W, H, RGBAFormat);
    t.magFilter = LinearFilter;
    t.minFilter = LinearFilter;
    t.wrapS = t.wrapT = RepeatWrapping;
    t.flipY = false;
    t.needsUpdate = true;
    return t;
  });
  noise ??= noiseTexture();
  const shared = { uSplat2: { value: maps[1] }, uSplat3: { value: maps[2] }, uMapSize: { value: [w, h] }, uWindow: { value: [across, down] }, uNoise: { value: noise } };
  const uniforms = {
    ...shared,
    uSplat: { value: maps[0] },
    uSplat4: { value: maps[3] },
    uGround: { value: texArray(GROUND_LAYERS, true) },
    uGroundN: { value: texArray(['grass_n', 'cliff_n'], false) },
  };

  const groundMat = new MeshStandardMaterial({ color: '#ffffff', roughness: 0.92, metalness: 0 });
  groundMat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, uniforms);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vWP;\nvarying vec3 vWN;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvWP = (modelMatrix * vec4(transformed, 1.0)).xyz;\nvWN = normalize(mat3(modelMatrix) * objectNormal);');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>\n${GROUND_PARS}`)
      .replace('#include <map_fragment>', GROUND_COLOR)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, 0.45, gWet);')
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\n${GROUND_NORMAL}`);
  };
  const ground = new Group();
  /** A square's place on the map, its mesh once made, and the work on it that is under way. */
  interface Square {
    x: number;
    y: number;
    mesh: Mesh | null;
    paint: Generator<void> | null;
    seen: number;
  }
  const cols = Math.ceil(w / SQUARE);
  const rows = Math.ceil(h / SQUARE);
  const squares: Square[] = [];
  for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) squares.push({ x, y, mesh: null, paint: null, seen: 0 });
  /** Which square each place in the splat maps shows, once it is painted. */
  const shows = new Int32Array(WINDOW * WINDOW).fill(-1);
  const place = (q: Square) => (q.y % WINDOW) * WINDOW + (q.x % WINDOW);
  const shape = (q: Square): Mesh => {
    // Squares on the edge take the land past it with them.
    const area = {
      x0: q.x ? q.x * SQUARE : -PAD, x1: q.x === cols - 1 ? w + PAD : (q.x + 1) * SQUARE,
      y0: q.y ? q.y * SQUARE : -PAD, y1: q.y === rows - 1 ? h + PAD : (q.y + 1) * SQUARE,
    };
    const { pos, index, inner } = landMesh(m, land, PAD, area);
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(pos, 3));
    g.setIndex(new BufferAttribute(index, 1));
    g.computeVertexNormals();
    g.setIndex(new BufferAttribute(index.slice(0, inner), 1));
    g.computeBoundingSphere();
    const mesh = new Mesh(g, groundMat);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    ground.add(mesh);
    return mesh;
  };
  /** Work on a square until it is done or `until` has passed; true once it is done. */
  const work = (q: Square, k: number, until: number): boolean => {
    if (!q.mesh) {
      q.mesh = shape(q);
      if (performance.now() > until) return false;
    }
    if (shows[place(q)] === k) return true;
    q.paint ??= paint(q.x * SQUARE, q.y * SQUARE);
    // Half painted, the place shows neither square.
    shows[place(q)] = -1;
    for (;;) {
      if (q.paint.next().done) {
        q.paint = null;
        shows[place(q)] = k;
        return true;
      }
      if (performance.now() > until) return false;
    }
  };
  let frame = 0;
  let halfDone = -1;
  const reaches = (q: Square, v: ViewBox) => inView(v, q.x * SQUARE - (q.x ? 0 : PAD), q.y * SQUARE - (q.y ? 0 : PAD), SQUARE + (q.x && q.y && q.x < cols - 1 && q.y < rows - 1 ? 0 : PAD), RISE);
  const stream = (view: ViewBox, seen: SeenLand) => {
    frame++;
    const near: number[] = [];
    const taken = new Set<number>();
    const wide: ViewBox = { left: view.left - 900, right: view.right + 900, top: view.top - 450, bottom: view.bottom + 450 };
    for (let k = 0; k < squares.length; k++) {
      const q = squares[k];
      if (!reaches(q, wide)) continue;
      const open = seen.near(q.x * SQUARE, q.y * SQUARE, SQUARE);
      if (q.mesh) q.mesh.visible = open;
      // Land about to be explored is made ready; land deep in the fog can wait.
      if (!open && !seen.near(q.x * SQUARE, q.y * SQUARE, SQUARE, 2)) continue;
      if (!open || !reaches(q, view)) {
        near.push(k);
        continue;
      }
      q.seen = frame;
      taken.add(place(q));
      if (!q.mesh || shows[place(q)] !== k) work(q, k, Infinity);
    }
    const until = performance.now() + AHEAD_MS;
    // Finish what was begun before starting on another.
    if (halfDone >= 0 && near.includes(halfDone)) near.unshift(halfDone);
    else if (halfDone >= 0) squares[halfDone].paint = null;
    halfDone = -1;
    for (const k of near) {
      const q = squares[k];
      if (taken.has(place(q))) {
        q.paint = null;
        continue;
      }
      if (q.mesh && shows[place(q)] === k) continue;
      q.seen = frame;
      if (work(q, k, until)) {
        if (performance.now() > until) break;
        continue;
      }
      if (q.paint) halfDone = k;
      break;
    }
    if (ground.children.length > KEEP) {
      const made = squares.filter((q) => q.mesh && q.seen < frame).sort((a, b) => a.seen - b.seen);
      for (const q of made.slice(0, ground.children.length - KEEP)) {
        ground.remove(q.mesh!);
        q.mesh!.geometry.dispose();
        q.mesh = null;
      }
    }
  };

  const sea = makeWater(w, h, PAD, shared);
  const dispose = () => {
    for (const q of squares) q.mesh?.geometry.dispose();
    for (const t of maps) t.dispose();
  };
  return { ground, water: sea.mesh, tick: sea.tick, stream, dispose };
}

const GROUND_PARS = `varying vec3 vWP;
varying vec3 vWN;
uniform sampler2D uSplat, uSplat2, uSplat3, uSplat4, uNoise;
uniform vec2 uMapSize, uWindow;
// All ground photos share one texture array (and normals another) to stay well under 16 texture units.
uniform highp sampler2DArray uGround, uGroundN;
// World position and its screen derivatives, taken once so photos can be read inside branches.
vec2 gP, gX, gY;
float gCliff, gWet;
vec3 gRelief;
const mat2 ROT = mat2(0.8, -0.6, 0.6, 0.8);
vec3 photo(float layer, float k) { return textureGrad(uGround, vec3(gP * k, layer), gX * k, gY * k).rgb; }
vec3 photoR(float layer, float k) { return textureGrad(uGround, vec3(ROT * gP * k + 0.31, layer), ROT * gX * k, ROT * gY * k).rgb; }
vec3 cliffTri(float t, vec3 p, vec3 n, vec3 dx, vec3 dy) {
  vec3 w = pow(abs(n), vec3(4.0));
  w /= (w.x + w.y + w.z);
  const float K = 0.36;
  return textureGrad(uGround, vec3(p.zy * K, t), dx.zy * K, dy.zy * K).rgb * w.x
    + textureGrad(uGround, vec3(p.xz * K, t), dx.xz * K, dy.xz * K).rgb * w.y
    + textureGrad(uGround, vec3(p.xy * K, t), dx.xy * K, dy.xy * K).rgb * w.z;
}
// Crisp blend: the soft weight w is thresholded by grain g (0..1), so the edge breaks up along it.
float hb(float w, float g, float soft) {
  float e = w + (g - 0.5) * 4.0 * w * (1.0 - w) * 0.9;
  return smoothstep(0.5 - soft, 0.5 + soft, e);
}
float lum(vec3 c) { return dot(c, vec3(0.2126, 0.7152, 0.0722)); }`;

const GROUND_COLOR = `gP = vWP.xz;
gX = dFdx(gP);
gY = dFdy(gP);
vec3 wdx = dFdx(vWP), wdy = dFdy(vWP);
vec2 suv = clamp(gP, vec2(0.0625), uMapSize - 0.0625) / uWindow;
vec4 sp = texture2D(uSplat, suv);
vec4 sp2 = texture2D(uSplat2, suv);
vec4 sp3 = texture2D(uSplat3, suv);
vec4 sp4 = texture2D(uSplat4, suv);
vec4 nz = texture2D(uNoise, gP * 0.11);
vec4 nf = texture2D(uNoise, ROT * gP * 0.47);
float g1 = clamp((nz.r * 0.5 + nf.g * 0.5 - 0.5) * 2.4 + 0.5, 0.0, 1.0);
float g2 = clamp((nz.g * 0.4 + nf.r * 0.6 - 0.5) * 2.6 + 0.5, 0.0, 1.0);
// Beaches belong to the low ground, not to a crag standing over the water.
float low = 1.0 - smoothstep(0.12, 0.45, vWP.y);
float shore = sp.g * low;
float into = sp2.r * low;
float snowy = sp3.r, arid = sp3.g, steamy = sp3.b;
float mild = clamp(1.0 - snowy - arid - steamy, 0.0, 1.0);

vec3 cd = photo(2.0, 0.5);
vec3 cp = photo(4.0, 0.62);
float stones = clamp((lum(cp) - 0.25) * 2.2 + 0.5, 0.0, 1.0);
vec3 earth = cd * vec3(1.42, 1.22, 1.0);
vec3 col = earth;
if (mild > 0.004) {
  // Meadow: spring green, deep lush hollows and sun-bleached straw, over earth that shows through.
  vec3 a = mix(photo(0.0, 0.45), photoR(0.0, 0.17), 0.4);
  float blade = clamp((lum(a) - 0.12) * 5.0 + 0.5, 0.0, 1.0);
  vec3 green = a * vec3(0.72, 0.92, 0.5);
  vec3 lush = photoR(1.0, 0.42) * vec3(1.25, 1.32, 0.8);
  vec3 straw = vec3(lum(a)) * vec3(2.15, 1.72, 0.78) * 0.72 + a * vec3(0.45, 0.35, 0.15);
  vec3 moss = photo(9.0, 0.3) * vec3(0.62, 0.66, 0.42);
  vec3 c = mix(green, lush, hb(sp.a, g2 * 0.6 + blade * 0.4, 0.4) * 0.8);
  c = mix(c, straw, hb(sp3.a, g1 * 0.5 + blade * 0.5, 0.45) * 0.62);
  c = mix(c, moss, hb(clamp(nz.g * 1.9 - 0.62, 0.0, 1.0), g1, 0.3) * 0.5);
  c *= mix(0.84, 1.12, nz.r) * mix(0.9, 1.08, sp4.b);
  c = mix(c, earth, hb(sp4.a * 0.72, g1 * 0.45 + (1.0 - blade) * 0.55, 0.3) * 0.72);
  c = mix(c, mix(earth * 0.62, moss, 0.3), hb(sp.r, g1, 0.28) * 0.88);
  col = mix(col, c, mild);
}
if (steamy > 0.004) {
  vec3 c = mix(photo(8.0, 0.5), photoR(8.0, 0.17), 0.4) * vec3(1.05, 1.32, 0.82);
  c = mix(c, photoR(9.0, 0.33) * vec3(0.5, 0.62, 0.34), hb(sp.a, g2, 0.35) * 0.6);
  c *= mix(0.78, 1.15, nz.r);
  c = mix(c, cd * vec3(0.85, 0.72, 0.52), hb(max(sp.r * 0.75, sp4.a), g1, 0.22) * 0.8);
  col = mix(col, c, hb(clamp(steamy + 0.001, 0.0, 1.0), g1, 0.2) );
}
if (arid > 0.004) {
  // Dunes: pale crests, warm troughs, hard cracked flats and gravel between them.
  vec3 c = mix(photo(6.0, 0.22), photoR(6.0, 0.07), 0.5) * mix(vec3(0.72, 0.52, 0.35), vec3(0.98, 0.86, 0.69), smoothstep(0.08, 0.6, sp4.b));
  c *= mix(0.9, 1.06, nz.r);
  vec3 pan = photo(7.0, 0.36) * vec3(1.02, 0.84, 0.66);
  c = mix(c, pan, hb(sp3.a * 0.85, g1, 0.25) * 0.85);
  c = mix(c, cp * vec3(1.1, 0.92, 0.7), hb(clamp(sp4.a * 0.7 + sp.b, 0.0, 1.0), stones * 0.6 + g2 * 0.4, 0.16) * 0.85);
  c = mix(c, cd * vec3(1.9, 1.45, 1.0), hb(sp.r * 0.7, g1, 0.3) * 0.5);
  col = mix(col, c, hb(arid, g1, 0.2));
}
float lies = 0.0;
if (snowy > 0.004) {
  // Snow: blue hollows, wind-polished crests, frozen turf where the wind has swept it thin.
  vec3 c = mix(vec3(0.27, 0.36, 0.52), vec3(0.5, 0.525, 0.56), smoothstep(0.1, 0.72, sp4.b + (nf.r - 0.5) * 0.25));
  c *= 0.94 + 0.12 * nf.g;
  vec3 turf = mix(cd * vec3(1.15, 1.12, 1.05), photo(9.0, 0.35) * vec3(0.75, 0.62, 0.42), 0.55);
  float thin = clamp(sp4.a * 0.68 + sp.r * 0.45 + sp.b * 0.5 - 0.08, 0.0, 1.0);
  float swept = hb(thin, g1 * 0.4 + g2 * 0.6, 0.16);
  c = mix(c, turf, swept * 0.72);
  lies = hb(snowy, g1, 0.2);
  col = mix(col, c, lies);
}
// Gravel round mines and in fords.
col = mix(col, cp * vec3(0.95, 0.9, 0.82), hb(sp.b, stones * 0.5 + g2 * 0.5, 0.18) * (1.0 - max(arid, snowy)));
// Higher land is paler and warmer, lower land deeper in tone, so rises read at a glance.
float up = clamp(vWP.y / 3.0, 0.0, 1.0);
col *= mix(vec3(0.94, 0.95, 0.97), vec3(1.2, 1.14, 1.04), up);
// Banks and ramps: turf wears off a slope, and treads across it show which way is up.
vec3 nG = normalize(vWN);
float tilt = 1.0 - nG.y;
float bank = smoothstep(0.05, 0.14, tilt) * (1.0 - smoothstep(0.3, 0.42, tilt));
if (bank > 0.004) {
  float tread = smoothstep(0.35, 0.95, 0.5 + 0.5 * sin(vWP.y * 25.0 + (g1 - 0.5) * 2.2));
  vec3 worn = mix(mix(cd * vec3(1.35, 1.12, 0.86), cd * vec3(1.9, 1.45, 1.0), arid), cd * 1.2, lies);
  col = mix(col, worn, bank * hb(0.62, g1 * 0.5 + g2 * 0.5, 0.3) * 0.75);
  col *= 1.0 - bank * tread * 0.3;
}
// Rubble at the foot of cliffs.
float scree = smoothstep(0.35, 0.8, sp2.a);
col = mix(col, mix(cp, cd * 1.5, 0.5) * mix(vec3(0.72, 0.72, 0.7), vec3(1.05, 0.86, 0.64), arid), hb(scree * 0.72, stones * 0.5 + g1 * 0.5, 0.15) * (1.0 - lies * 0.45));

// Roads: packed earth with two wheel ruts, a grassy crown and a ragged verge.
float way = sp2.b;
if (way > 0.004) {
  float bed = smoothstep(0.1, 0.34, way + (g1 - 0.5) * 0.3 + (g2 - 0.5) * 0.12);
  float rut = 1.0 - smoothstep(0.0, 0.15, abs(way - 0.52 + (nz.g - 0.5) * 0.12));
  vec3 road = mix(cd * vec3(1.62, 1.34, 1.02), cp * vec3(1.0, 0.86, 0.66), 0.35);
  road = mix(road, photo(7.0, 0.4) * vec3(0.92, 0.72, 0.52), arid * 0.8);
  road = mix(road, cd * vec3(1.05, 0.82, 0.58), steamy * 0.7);
  road = mix(road, mix(cd * 1.35, vec3(0.42, 0.45, 0.5), 0.4), lies * 0.8);
  road *= 1.0 - rut * 0.24;
  // Pale trodden shoulders, and a strip of the old ground down the middle.
  float crown = hb(smoothstep(0.74, 1.0, way) * 0.75, g1 * 0.4 + g2 * 0.6, 0.18);
  road = mix(road, col, crown * 0.6);
  col = mix(col, road, bed * 0.92);
}

// The shore: dry sand (mud in the jungle, dark shingle in the north), a wet margin, then the bed.
vec3 beach = mix(photo(3.0, 0.55) * vec3(0.98, 0.86, 0.66), photoR(6.0, 0.2) * vec3(0.72, 0.58, 0.42), 0.45);
beach = mix(beach, earth * vec3(0.95, 0.85, 0.7), steamy * 0.7);
beach = mix(beach, cp * vec3(0.5, 0.54, 0.6), snowy);
float pebbly = hb(clamp(1.0 - abs(into - 0.31) * 9.0, 0.0, 1.0) * 0.55, stones * 0.7 + g2 * 0.3, 0.12);
beach = mix(beach, cp * vec3(0.88, 0.84, 0.78), pebbly * 0.8);
float sandy = hb(mix(shore, smoothstep(0.24, 0.36, into), snowy), g1 * 0.55 + g2 * 0.45, 0.14);
col = mix(col, beach, sandy);
gWet = smoothstep(0.27, 0.355, into + (g1 - 0.5) * 0.05) * sandy;
col *= mix(1.0, 0.58, gWet);
col = mix(col, col * vec3(0.45, 0.62, 0.62), sp2.g * low);

// Bare rock where the land is steep; turf, sand or snow keeps to the ledges.
gCliff = smoothstep(0.17, 0.3, tilt + (g1 - 0.5) * 0.16 + (g2 - 0.5) * 0.1);
if (gCliff > 0.003) {
  vec3 grey = arid < 0.996 ? cliffTri(10.0, vWP, nG, wdx, wdy) * vec3(1.5, 1.42, 1.3) : vec3(0.0);
  grey = mix(grey, vec3(lum(grey)) * vec3(1.12, 1.0, 0.82), 0.5);
  vec3 red = arid > 0.004 ? cliffTri(11.0, vWP, nG, wdx, wdy) * vec3(1.3, 0.92, 0.62) : vec3(0.0);
  vec3 c = mix(grey, red, arid);
  // Beds of lighter and darker stone, damp and mossy near the ground.
  float bed = sin(vWP.y * 8.5 + (nz.r - 0.5) * 5.0);
  c *= 1.0 + bed * 0.13 + (nz.g - 0.5) * 0.5;
  c = mix(c, c * mix(vec3(0.72, 0.85, 0.5), vec3(1.05, 0.85, 0.7), arid), (1.0 - snowy) * smoothstep(0.55, 0.7, g2) * 0.6);
  c *= mix(0.68, 1.06, smoothstep(0.0, 0.9, vWP.y));
  col = mix(col, c, gCliff);
}
// Past the edge of the map the land falls into shade.
vec2 off = max(max(-gP, gP - uMapSize), 0.0);
col *= mix(1.0, 0.16, smoothstep(0.0, 6.0, max(off.x, off.y)));
gRelief = vec3((sp4.rg * 2.0 - 1.0) * (1.0 + arid * 1.1 + snowy * 0.5) * (1.0 - smoothstep(0.1, 0.4, way) * 0.6) * (1.0 - smoothstep(0.2, 0.4, into)), arid * (1.0 - sandy) * (1.0 - gCliff) * (1.0 - hb(sp3.a * 0.85, g1, 0.25)) * (1.0 - smoothstep(0.1, 0.3, way)) * (0.4 + 0.6 * nz.g));
diffuseColor.rgb *= col;`;

const GROUND_NORMAL = `{
  vec3 nG = normalize(vWN);
  vec2 tn = textureGrad(uGroundN, vec3(gP * 0.45, 0.0), gX * 0.45, gY * 0.45).xy * 2.0 - 1.0;
  vec2 lean = gRelief.xy * 0.42 + vec2(tn.x, -tn.y) * mix(0.5, 0.16, max(texture2D(uSplat3, clamp(gP, vec2(0.0625), uMapSize - 0.0625) / uWindow).r, gRelief.z));
  // Wind ripples on the dunes, gone before they are too small to draw.
  if (gRelief.z > 0.01) {
    vec2 dir = vec2(0.86, 0.5);
    float ph = dot(gP, dir) * 27.0 + texture2D(uNoise, gP * 0.09).r * 26.0;
    lean += dir * cos(ph) * 0.2 * gRelief.z * (1.0 - smoothstep(0.6, 1.8, length(gX) * 27.0));
  }
  vec3 nW = normalize(nG + vec3(lean.x, 0.0, lean.y) * (1.0 - gCliff));
  // Cliff faces: rock normal map on the dominant side plane.
  if (gCliff > 0.003) {
    vec3 an = abs(nG);
    bool side = an.x > an.z;
    vec2 q = side ? vWP.zy : vWP.xy;
    vec3 wx = dFdx(vWP), wy = dFdy(vWP);
    vec3 rn = textureGrad(uGroundN, vec3(q * 0.36, 1.0), (side ? wx.zy : wx.xy) * 0.36, (side ? wy.zy : wy.xy) * 0.36).xyz * 2.0 - 1.0;
    vec3 tA = side ? vec3(0.0, 0.0, 1.0) : vec3(1.0, 0.0, 0.0);
    nW = normalize(mix(nW, normalize(nG + (tA * rn.x + vec3(0.0, 1.0, 0.0) * rn.y) * 0.85), gCliff));
  }
  normal = normalize((viewMatrix * vec4(nW, 0.0)).xyz);
}`;

/** A soft sky-gradient environment map so glossy and metal surfaces reflect something. */
export function skyEnvironment(gl: WebGLRenderer): Texture {
  const s = new Scene();
  const mat = new ShaderMaterial({
    side: BackSide,
    uniforms: { top: { value: new Color('#9cc4ee') }, mid: { value: new Color('#e9e2cf') }, bottom: { value: new Color('#5b5a45') } },
    vertexShader: 'varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: 'uniform vec3 top, mid, bottom; varying vec3 vP; void main(){ float y = vP.y; vec3 c = y > 0.0 ? mix(mid, top, pow(y, 0.6)) : mix(mid, bottom, pow(-y, 0.4)); gl_FragColor = vec4(c, 1.0); }',
  });
  s.add(new Mesh(new SphereGeometry(10, 32, 16), mat));
  const pm = new PMREMGenerator(gl);
  const rt = pm.fromScene(s, 0.02);
  pm.dispose();
  return rt.texture;
}
