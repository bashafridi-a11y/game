import {
  BufferGeometry,
  Box3,
  Color,
  DynamicDrawUsage,
  InstancedBufferAttribute,
  InstancedMesh,
  Matrix4,
  Mesh,
  MeshStandardMaterial,
  Object3D,
  Quaternion,
  Vector3,
  type Material,
} from 'three';
import { RESOURCE_AMOUNT, ResourceKind, Terrain, idx, type TileMap } from '../engine/map';
import { hash2 } from '../engine/rng';
import type { Assets } from './assets';
import { BERRIES, DECOR, GOLD, GRASS, STONE, TREES_BROAD, TREES_PINE } from './catalog';

const PALMS = ['proc/palm/0', 'proc/palm/1', 'proc/palm/2'];
const CACTI = ['proc/cactus/0', 'proc/cactus/1'];
import { CUTS, Edge, fieldMaterials, rowSpot, sheaf, soilTile, standing, stubbleRow, wheatRow } from './fields';
import { goldOutcrop, mineralMaterials, stoneOutcrop } from './minerals';
import { berryBush, broadleafTree, cactus, climateMaterials, grassClump, palmTree, pineTree, treeMaterials, vegetationMaterials } from './trees';
import { Biome } from '../entities/maptypes';
import { groundY } from './height';
import { HEIGHT_PX } from './camera3d';
import { HALF_H, HALF_W } from '../engine/iso';

/**
 * Trees, mines, berry bushes, crops, grass and ground clutter, drawn as
 * instanced meshes (one draw call per model part). Trees are procedural with
 * photo bark and leaves; rocks, shrubs and clutter are Poly Haven scans.
 * Only chunks in view are submitted: the whole map's undergrowth is millions of
 * triangles, drawn three times a frame (shadows, picture, ambient occlusion).
 * A chunk is replanted when its resources change (trees felled, mines emptied,
 * crops growing) or when buildings cover new tiles.
 */
interface Part {
  geo: BufferGeometry;
  mat: Material;
  shadow: boolean;
}
interface Proto {
  parts: Part[];
}

interface Placement {
  model: string;
  m: Matrix4;
  tint: number;
}

/** Side of a culling chunk in tiles. */
const CHUNK = 8;
/** The tallest thing planted here (jungle trees), in tiles. */
const TALLEST = 3.2;

/** A square of the map with everything planted on it, ready to copy into the instance buffers. */
interface Chunk {
  x0: number;
  y0: number;
  /** Highest ground in the chunk. */
  top: number;
  dirty: boolean;
  shown: boolean;
  models: Map<string, { n: number; mats: Float32Array; tints: Float32Array }>;
}

/** One model's meshes (a mesh per part) sharing one instance buffer, filled with the chunks in view. */
interface Batch {
  meshes: InstancedMesh[];
  mats: InstancedBufferAttribute;
  tints: InstancedBufferAttribute;
  cap: number;
}

/** The part of the map on screen, in zoom-1 screen pixels. */
export interface ViewBox {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

/**
 * Can anything on this square of ground, up to `rise` tiles above it, be seen or throw its shadow
 * into the view? The margins cover shadows, which fall away from the sun by about 1.1 tiles per
 * tile of height.
 */
export function inView(v: ViewBox, x0: number, y0: number, size: number, rise: number): boolean {
  const left = (x0 - y0 - size) * HALF_W;
  const right = (x0 + size - y0) * HALF_W;
  const top = (x0 + y0) * HALF_H - rise * HEIGHT_PX;
  const bottom = (x0 + y0 + size * 2) * HALF_H;
  const cast = Math.min(3, rise + 0.5) * 1.1;
  return right + cast * 48 > v.left && left - cast * 48 < v.right && bottom + cast * 24 > v.top && top < v.bottom;
}

const UP = new Vector3(0, 1, 0);
const BERRY_MAT = new MeshStandardMaterial({ color: '#a00716', roughness: 0.45, metalness: 0, emissive: '#200003' });

/** How used up a tile looks: standing half rows for crops, thirds left for mines. */
export function levelOf(r: number, amount: number): number {
  if (r === ResourceKind.Crop) return standing(amount, RESOURCE_AMOUNT[ResourceKind.Crop]);
  if (r === ResourceKind.Gold || r === ResourceKind.Stone) return Math.max(1, Math.min(3, Math.ceil((amount / RESOURCE_AMOUNT[r]) * 3)));
  return 0;
}

export class Scatter {
  readonly root = new Object3D();
  private protos = new Map<string, Proto>();
  private snapshot: Uint8Array;
  private level: Uint8Array;
  private blocked = new Set<number>();
  private chunks: Chunk[] = [];
  private cols: number;
  private batches = new Map<string, Batch>();

  constructor(private m: TileMap, private seed: number, private assets: Assets) {
    const n = m.width * m.height;
    this.snapshot = new Uint8Array(n).fill(255);
    this.level = new Uint8Array(n);
    this.cols = Math.ceil(m.width / CHUNK);
    for (let y0 = 0; y0 < m.height; y0 += CHUNK)
      for (let x0 = 0; x0 < m.width; x0 += CHUNK) {
        let top = 0;
        for (let y = y0; y <= Math.min(m.height, y0 + CHUNK); y++) for (let x = x0; x <= Math.min(m.width, x0 + CHUNK); x++) top = Math.max(top, groundY(m, x, y));
        this.chunks.push({ x0, y0, top, dirty: true, shown: false, models: new Map() });
      }
  }

  /** Geometry of a loaded model, normalised to unit height, centred, standing on y = 0. */
  private loaded(name: string): Proto | null {
    const g = this.assets.gltf(name);
    if (!g) return null;
    const root = g.scene;
    root.updateMatrixWorld(true);
    const box = new Box3().setFromObject(root);
    const size = box.getSize(new Vector3());
    const c = box.getCenter(new Vector3());
    const k = 1 / Math.max(1e-6, size.y);
    const norm = new Matrix4().makeScale(k, k, k).multiply(new Matrix4().makeTranslation(-c.x, -box.min.y, -c.z));
    const parts: Part[] = [];
    const shadow = !/grass/.test(name);
    root.traverse((o) => {
      const mesh = o as Mesh;
      if (!mesh.isMesh) return;
      const geo = mesh.geometry.clone();
      geo.applyMatrix4(new Matrix4().multiplyMatrices(norm, mesh.matrixWorld));
      const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      if (mats.length === 1) parts.push({ geo, mat: mats[0], shadow });
      else
        for (const gr of geo.groups) {
          const sub = geo.clone();
          if (geo.index) sub.setIndex(Array.from(geo.index.array.slice(gr.start, gr.start + gr.count)));
          else sub.setDrawRange(gr.start, gr.count);
          sub.clearGroups();
          parts.push({ geo: sub, mat: mats[gr.materialIndex ?? 0], shadow });
        }
    });
    return { parts };
  }

  private proto(name: string): Proto | null {
    let p = this.protos.get(name);
    if (p) return p;
    const [base, variant] = name.split('#');
    if (base.startsWith('proc/')) {
      const [, kind, n] = base.split('/');
      const i = Number(n);
      if (kind === 'broad' || kind === 'pine' || kind === 'snowpine' || kind === 'snowbroad') {
        const broad = kind === 'broad' || kind === 'snowbroad';
        const t = broad ? broadleafTree(i + 1) : pineTree(i + 1);
        const tm = treeMaterials();
        const cm = climateMaterials();
        const snowy = kind.startsWith('snow');
        p = {
          parts: [
            { geo: t.trunk, mat: broad ? tm.bark : tm.barkPine, shadow: true },
            { geo: t.leaves, mat: snowy ? (broad ? cm.snowLeaves : cm.snowNeedles) : broad ? tm.leaves : tm.needles, shadow: true },
          ],
        };
      } else if (kind === 'palm') {
        const t = palmTree(i + 1);
        p = {
          parts: [
            { geo: t.trunk, mat: treeMaterials().barkPine, shadow: true },
            { geo: t.leaves, mat: climateMaterials().frond, shadow: true },
          ],
        };
      } else if (kind === 'cactus') {
        p = { parts: [{ geo: cactus(i + 1), mat: climateMaterials().cactus, shadow: true }] };
      } else if (kind === 'grass') {
        p = { parts: [{ geo: grassClump(i + 1, 3), mat: vegetationMaterials().grass, shadow: false }] };
      } else if (kind === 'gold' || kind === 'stone') {
        const o = kind === 'gold' ? goldOutcrop(i + 1) : stoneOutcrop(i + 1);
        const mm = mineralMaterials();
        p = { parts: [{ geo: o.body, mat: mm[kind], shadow: true }] };
        if (o.nuggets) p.parts.push({ geo: o.nuggets, mat: mm.nugget, shadow: false });
      } else if (kind === 'berry') {
        const b = berryBush(i + 1);
        p = { parts: [{ geo: b.leaves, mat: treeMaterials().leaves, shadow: true }, { geo: b.fruit, mat: BERRY_MAT, shadow: false }] };
      } else {
        const fm = fieldMaterials();
        const part: Part =
          kind === 'soil' ? { geo: soilTile(i), mat: fm.soil, shadow: false }
          : kind === 'wheat' ? { geo: wheatRow(i), mat: fm.wheat, shadow: true }
          : kind === 'stubble' ? { geo: stubbleRow(i), mat: fm.stubble, shadow: false }
          : { geo: sheaf(), mat: fm.wheat, shadow: true };
        p = { parts: [part] };
      }
    } else {
      const src = this.loaded(base);
      if (!src) return null;
      p = { parts: [...src.parts] };
      if (variant === 'grey' || variant === 'sand') {
        // The scanned granite is dark, wet and orange: cool it to grey stone, or bleach it to desert sandstone.
        const [keep, tone] = variant === 'grey' ? ['0.3', '0.95, 0.97, 1.0'] : ['0.25', '2.6, 2.05, 1.45'];
        p.parts = p.parts.map((q) => {
          const m = (q.mat as MeshStandardMaterial).clone();
          m.metalness = 0;
          m.metalnessMap = m.roughnessMap = null;
          m.roughness = 0.95;
          m.onBeforeCompile = (sh) => {
            sh.fragmentShader = sh.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>\n{ float l = dot(diffuseColor.rgb, vec3(0.3, 0.55, 0.15)); diffuseColor.rgb = mix(vec3(l), diffuseColor.rgb, ${keep}) * vec3(${tone}); }`);
          };
          m.customProgramCacheKey = () => `${variant}rock`;
          return { ...q, mat: m };
        });
      }
    }
    this.protos.set(name, p);
    return p;
  }

  /** One of everything a new farm or a harvest adds, to prepare before it is first needed. */
  warmFields(): Object3D {
    const o = new Object3D();
    for (const name of ['proc/soil/0', 'proc/wheat/0', 'proc/stubble/0', 'proc/sheaf/0'])
      for (const part of this.proto(name)!.parts) {
        const im = new InstancedMesh(part.geo, part.mat, 1);
        im.setColorAt(0, new Color('#ffffff'));
        im.receiveShadow = true;
        o.add(im);
      }
    return o;
  }

  private treeKind(x: number, y: number): 'pine' | 'broad' | 'palm' | 'snowpine' | 'snowbroad' {
    const b = this.m.biome[idx(this.m, x, y)] as Biome;
    if (b === Biome.Desert) return 'palm';
    if (b === Biome.Snow) return hash2(x, y, 6) > 0.12 ? 'snowpine' : 'snowbroad';
    if (b === Biome.Jungle) return hash2(x, y, 6) > 0.72 ? 'palm' : 'broad';
    const region = hash2(Math.floor(x / 7), Math.floor(y / 7), this.seed + 3) > 0.45;
    return (region ? hash2(x, y, 6) > 0.2 : hash2(x, y, 6) > 0.85) ? 'pine' : 'broad';
  }

  /** A tile changed: replant its chunk, and any neighbour whose undergrowth depends on it. */
  private touch(x: number, y: number): void {
    for (const [dx, dy] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const xx = x + dx;
      const yy = y + dy;
      if (xx >= 0 && yy >= 0 && xx < this.m.width && yy < this.m.height) this.chunks[Math.floor(yy / CHUNK) * this.cols + Math.floor(xx / CHUNK)].dirty = true;
    }
  }

  /** Replant what changed (resources, or `blocked` tiles under buildings) and show the chunks in view. */
  update(blocked: Set<number>, view: ViewBox): void {
    const m = this.m;
    const n = m.width * m.height;
    for (let i = 0; i < n; i++) {
      const lv = levelOf(m.resource[i], m.amount[i]);
      if (this.snapshot[i] !== m.resource[i] || this.level[i] !== lv) {
        this.snapshot[i] = m.resource[i];
        this.level[i] = lv;
        this.touch(i % m.width, Math.floor(i / m.width));
      }
    }
    for (const i of blocked) if (!this.blocked.has(i)) this.touch(i % m.width, Math.floor(i / m.width));
    for (const i of this.blocked) if (!blocked.has(i)) this.touch(i % m.width, Math.floor(i / m.width));
    this.blocked = new Set(blocked);

    let changed = false;
    for (const c of this.chunks) {
      const shown = inView(view, c.x0, c.y0, CHUNK, c.top + TALLEST);
      if (shown !== c.shown) changed = true;
      c.shown = shown;
      // Chunks out of sight are replanted when they come into view.
      if (c.dirty && shown) {
        this.plant(c);
        changed = true;
      }
    }
    if (changed) this.fill();
  }

  /** Copy the shown chunks into the instance buffers. */
  private fill(): void {
    const need = new Map<string, number>();
    for (const c of this.chunks) if (c.shown) for (const [model, p] of c.models) need.set(model, (need.get(model) ?? 0) + p.n);
    for (const [model, b] of this.batches) if (!need.has(model)) for (const im of b.meshes) im.visible = false;
    for (const [model, n] of need) {
      let b = this.batches.get(model);
      if (!b || b.cap < n) {
        const pr = this.proto(model);
        if (!pr) continue;
        if (b) for (const im of b.meshes) this.root.remove(im), im.dispose();
        const cap = Math.ceil(n * 1.5) + 8;
        const mats = new InstancedBufferAttribute(new Float32Array(cap * 16), 16).setUsage(DynamicDrawUsage);
        const tints = new InstancedBufferAttribute(new Float32Array(cap * 3), 3).setUsage(DynamicDrawUsage);
        b = {
          mats, tints, cap,
          meshes: pr.parts.map((part) => {
            const im = new InstancedMesh(part.geo, part.mat, 0);
            im.instanceMatrix = mats;
            im.instanceColor = tints;
            im.castShadow = part.shadow;
            im.receiveShadow = true;
            im.frustumCulled = false; // culled by chunk
            this.root.add(im);
            return im;
          }),
        };
        this.batches.set(model, b);
      }
      let at = 0;
      for (const c of this.chunks) {
        const p = c.shown ? c.models.get(model) : undefined;
        if (!p) continue;
        b.mats.array.set(p.mats, at * 16);
        b.tints.array.set(p.tints, at * 3);
        at += p.n;
      }
      for (const [attr, size] of [[b.mats, 16], [b.tints, 3]] as const) {
        attr.clearUpdateRanges();
        attr.addUpdateRange(0, at * size);
        attr.needsUpdate = true;
      }
      for (const im of b.meshes) {
        im.count = at;
        im.visible = true;
      }
    }
  }

  private plant(c: Chunk): void {
    c.dirty = false;
    const blocked = this.blocked;
    const m = this.m;
    const out: Placement[] = [];
    const q = new Quaternion();
    const place = (model: string, x: number, z: number, h: number, yaw: number, tint = 1, sx = 1, y?: number) => {
      q.setFromAxisAngle(UP, yaw);
      out.push({ model, m: new Matrix4().compose(new Vector3(x, y ?? groundY(m, x, z) - 0.02, z), q, new Vector3(h * sx, h, h * sx)), tint });
    };
    const near = (x: number, y: number, kind: ResourceKind) =>
      [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => {
        const xx = x + dx;
        const yy = y + dy;
        return xx >= 0 && yy >= 0 && xx < m.width && yy < m.height && m.resource[idx(m, xx, yy)] === kind;
      });
    const weight = (forest: boolean) => DECOR.reduce((a, d) => a + (forest ? d[2] : d[3]), 0);
    for (let y = c.y0; y < Math.min(m.height, c.y0 + CHUNK); y++) {
      for (let x = c.x0; x < Math.min(m.width, c.x0 + CHUNK); x++) {
        const i = idx(m, x, y);
        const r = m.resource[i] as ResourceKind;
        const h1 = hash2(x, y, 11);
        const h2 = hash2(x, y, 12);
        const h3 = hash2(x, y, 13);
        const jx = (h1 - 0.5) * 0.35;
        const jz = (h2 - 0.5) * 0.35;
        const tint = 0.85 + hash2(x, y, 15) * 0.3;
        const biome = m.biome[i] as Biome;
        if (r === ResourceKind.Tree) {
          const tk = this.treeKind(x, y);
          const list = tk === 'pine' || tk === 'snowpine' ? TREES_PINE : tk === 'palm' ? PALMS : TREES_BROAD;
          const model = list[Math.floor(h3 * list.length)].replace('proc/pine', `proc/${tk === 'snowpine' ? 'snowpine' : 'pine'}`).replace('proc/broad', `proc/${tk === 'snowbroad' ? 'snowbroad' : 'broad'}`);
          const tall = tk === 'palm' ? 2.1 : tk === 'pine' || tk === 'snowpine' ? 2.3 : biome === Biome.Jungle ? 2.4 : 1.9;
          place(model, x + 0.5 + jx, y + 0.5 + jz, tall + hash2(x, y, 14) * 0.7, h3 * 6.283, tint);
          // Jungle: a second, smaller tree and undergrowth crowd each tile.
          if (biome === Biome.Jungle && h1 > 0.4) place(TREES_BROAD[Math.floor(h2 * TREES_BROAD.length)], x + 0.2 + h2 * 0.6, y + 0.2 + h1 * 0.6, 1.2 + h3 * 0.5, h1 * 6.283, tint * 0.95);
          if (biome === Biome.Jungle) place('ph/fern_02', x + 0.5 - jx, y + 0.5 - jz, 0.3 + h2 * 0.15, h2 * 6.283, tint);
        } else if (r === ResourceKind.Gold) {
          // Worked-out rock sinks a little with every load taken.
          const s = 0.8 + 0.1 * this.level[i];
          place(GOLD[Math.floor(h3 * GOLD.length)], x + 0.5, y + 0.5, s + h1 * 0.12, h2 * 6.283, tint);
        } else if (r === ResourceKind.Stone) {
          const s = 0.8 + 0.1 * this.level[i];
          place(STONE[Math.floor(h3 * STONE.length)], x + 0.5, y + 0.5, s + h1 * 0.12, h2 * 6.283, tint);
        } else if (r === ResourceKind.Berries) {
          place(BERRIES[Math.floor(h3 * BERRIES.length)], x + 0.5 + jx * 0.4, y + 0.5 + jz * 0.4, 0.5 + h1 * 0.1, h2 * 6.283, tint, 1.05);
        } else if (r === ResourceKind.Fish) {
          // A shoal: tuna milling just under the surface, one breaking it.
          for (let k = 0; k < 4; k++) {
            const a = hash2(x * 3 + k, y, 51) * 6.283;
            const d = 0.12 + hash2(x, y * 3 + k, 52) * 0.25;
            place('real/fish-tuna', x + 0.5 + Math.cos(a) * d, y + 0.5 + Math.sin(a) * d, 0.09 + h1 * 0.03, a + 1.6, 1, 1, k === 0 ? -0.03 : -0.09 - h2 * 0.05);
          }
        } else if (r === ResourceKind.Crop) {
          const open = (dx: number, dy: number) => x + dx < 0 || y + dy < 0 || x + dx >= m.width || y + dy >= m.height || m.resource[idx(m, x + dx, y + dy)] !== ResourceKind.Crop;
          const edges = (open(-1, 0) ? Edge.West : 0) | (open(1, 0) ? Edge.East : 0) | (open(0, -1) ? Edge.North : 0) | (open(0, 1) ? Edge.South : 0);
          place(`proc/soil/${edges}`, x + 0.5, y + 0.5, 1, 0, 1);
          const left = this.level[i];
          for (let k = 0; k < CUTS; k++) {
            const [ox, oz] = rowSpot(k);
            const v = Math.floor(hash2(x * 8 + k, y, 7) * 4);
            const shade = 0.92 + hash2(x * 8 + k, y, 8) * 0.16;
            if (k < left) place(`proc/wheat/${v}`, x + ox, y + oz, 0.36 + hash2(x, y * 8 + k, 9) * 0.05, 0, shade, 2.6);
            else place(`proc/stubble/${v}`, x + ox, y + oz, 0.08, 0, shade, 12);
          }
          // Cut rows are bound into sheaves and left standing to dry.
          if (left <= CUTS - 3) place('proc/sheaf/0', x + 0.68, y + 0.82, 0.34, h1 * 6.283, tint);
          if (left <= 2) place('proc/sheaf/0', x + 0.3, y + 0.58, 0.31, h2 * 6.283, tint);
        } else if (m.terrain[i] === Terrain.Grass && !blocked.has(i) && (biome === Biome.Desert || biome === Biome.Snow)) {
          // Dry or frozen ground: no meadow, just the odd cactus, shrub, rock or dead trunk.
          const roll = hash2(x, y, 31);
          if (biome === Biome.Desert) {
            if (roll < 0.035) place(CACTI[Math.floor(h3 * CACTI.length)], x + 0.5 + jx, y + 0.5 + jz, 0.45 + h1 * 0.35, h2 * 6.283, tint);
            else if (roll < 0.09) place('ph/shrub_04', x + 0.3 + h1 * 0.4, y + 0.3 + h2 * 0.4, 0.18 + h3 * 0.1, h3 * 6.283, 1.2);
            else if (roll < 0.13) place('ph/rock_07#sand', x + 0.3 + h1 * 0.4, y + 0.3 + h2 * 0.4, 0.1 + h3 * 0.1, h3 * 6.283, 1);
            else if (roll < 0.133) place('ph/dead_tree_trunk', x + 0.5, y + 0.5, 0.11, h3 * 6.283, 0.9);
          } else if (roll < 0.06) place(roll < 0.03 ? 'ph/rock_moss_set_02' : 'ph/tree_stump_01', x + 0.3 + h1 * 0.4, y + 0.3 + h2 * 0.4, 0.14 + h3 * 0.08, h3 * 6.283, 1.1);
        } else if (m.terrain[i] === Terrain.Grass && !blocked.has(i)) {
          const forest = near(x, y, ResourceKind.Tree);
          // Dense swaying grass over the whole meadow.
          const clumps = 6 + Math.floor(hash2(x, y, 41) * 5);
          for (let k = 0; k < clumps; k++) {
            const gx = x + hash2(x * 7 + k, y, 42);
            const gz = y + hash2(x, y * 7 + k, 43);
            place(GRASS[k % GRASS.length], gx, gz, 0.09 + hash2(k, x, y) * 0.07, hash2(x + k, y, 44) * 6.283, 0.85 + hash2(x, k, y) * 0.3, 1.5);
          }
          // Clutter: ferns and stumps near forests, tall grass and the odd rock in the open.
          if (hash2(x, y, 31) < (forest ? 0.5 : 0.14)) {
            let pick = hash2(x, y, 32) * weight(forest);
            const d = DECOR.find((e) => (pick -= forest ? e[2] : e[3]) < 0) ?? DECOR[0];
            place(d[0], x + 0.2 + h1 * 0.6, y + 0.2 + h2 * 0.6, d[1] * (0.75 + h3 * 0.5), h3 * 6.283, tint);
          }
        }
      }
    }
    const byModel = new Map<string, Placement[]>();
    for (const p of out) {
      let l = byModel.get(p.model);
      if (!l) byModel.set(p.model, (l = []));
      l.push(p);
    }
    c.models.clear();
    for (const [model, list] of byModel) {
      const mats = new Float32Array(list.length * 16);
      const tints = new Float32Array(list.length * 3);
      list.forEach((p, k) => {
        p.m.toArray(mats, k * 16);
        tints.fill(p.tint, k * 3, k * 3 + 3);
      });
      c.models.set(model, { n: list.length, mats, tints });
    }
  }

  /** Free the instance buffers (the world is being rebuilt). */
  dispose(): void {
    for (const b of this.batches.values()) for (const im of b.meshes) im.dispose();
    this.batches.clear();
  }
}
