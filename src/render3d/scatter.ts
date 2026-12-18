import {
  BufferGeometry,
  Box3,
  Color,
  DodecahedronGeometry,
  IcosahedronGeometry,
  InstancedMesh,
  Matrix4,
  Mesh,
  MeshStandardMaterial,
  Object3D,
  Quaternion,
  Vector3,
  type Material,
} from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { ResourceKind, Terrain, idx, type TileMap } from '../engine/map';
import { hash2 } from '../engine/rng';
import type { Assets } from './assets';
import { BERRIES, DECOR, GOLD, GRASS, STONE, TREES_BROAD, TREES_PINE, WHEAT } from './catalog';

const PALMS = ['proc/palm/0', 'proc/palm/1', 'proc/palm/2'];
const CACTI = ['proc/cactus/0', 'proc/cactus/1'];
import { broadleafTree, cactus, climateMaterials, grassClump, palmTree, pineTree, treeMaterials, vegetationMaterials } from './trees';
import { Biome } from '../entities/maptypes';
import { groundY } from './height';

/**
 * Trees, mines, berry bushes, crops, grass and ground clutter, drawn as
 * instanced meshes (one draw call per model part). Trees are procedural with
 * photo bark and leaves; rocks, shrubs and clutter are Poly Haven scans.
 * Rebuilt when the resource layer changes (trees felled, mines emptied, crops
 * growing) or when buildings cover new tiles.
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

const UP = new Vector3(0, 1, 0);
const GOLD_MAT = new MeshStandardMaterial({ color: '#d9a93a', metalness: 1, roughness: 0.32 });
const BERRY_MAT = new MeshStandardMaterial({ color: '#8e1424', roughness: 0.35, metalness: 0 });

/** Random points on the upper surface of a normalised geometry, for nuggets and berries. */
function surfacePoints(geo: BufferGeometry, n: number, seed: number, minY: number): Vector3[] {
  const pos = geo.getAttribute('position');
  const nrm = geo.getAttribute('normal');
  const out: Vector3[] = [];
  for (let k = 0; out.length < n && k < n * 40; k++) {
    const i = Math.floor(hash2(k, seed, 77) * pos.count);
    if (nrm && nrm.getY(i) < 0.05) continue;
    if (pos.getY(i) < minY) continue;
    out.push(new Vector3(pos.getX(i), pos.getY(i), pos.getZ(i)));
  }
  return out;
}

function scatterGems(points: Vector3[], gem: BufferGeometry, size: number, seed: number): BufferGeometry {
  const list = points.map((p, k) => {
    const g = gem.clone();
    const s = size * (0.6 + hash2(k, seed, 3) * 0.8);
    const axis = new Vector3(hash2(k, 1, seed), 1, hash2(k, 2, seed)).normalize();
    g.applyMatrix4(new Matrix4().compose(p, new Quaternion().setFromAxisAngle(axis, hash2(k, 3, seed) * 6), new Vector3(s, s * 0.8, s)));
    return g;
  });
  return mergeGeometries(list, false)!;
}

export class Scatter {
  readonly root = new Object3D();
  private protos = new Map<string, Proto>();
  private snapshot: Uint8Array;
  private cropLevel: Uint8Array;
  private blockedKey = '';
  private meshes: InstancedMesh[] = [];

  constructor(private m: TileMap, private seed: number, private assets: Assets) {
    const n = m.width * m.height;
    this.snapshot = new Uint8Array(n).fill(255);
    this.cropLevel = new Uint8Array(n);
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
      } else {
        // Wheat: a dense patch of tall blades, greener while young.
        const clumps: BufferGeometry[] = [];
        for (let k = 0; k < 9; k++) {
          const g = grassClump(i * 17 + k + 3, 2);
          g.applyMatrix4(new Matrix4().makeTranslation(((k % 3) - 1) * 0.33, 0, (Math.floor(k / 3) - 1) * 0.33));
          clumps.push(g);
        }
        p = { parts: [{ geo: mergeGeometries(clumps)!, mat: vegetationMaterials().wheat[i], shadow: true }] };
      }
    } else {
      const src = this.loaded(base);
      if (!src) return null;
      p = { parts: [...src.parts] };
      if (variant === 'gold') {
        const pts = surfacePoints(src.parts[0].geo, 26, base.length, 0.12);
        // Warm the host rock a little so mines read at a glance, then stud it with nuggets.
        p.parts = p.parts.map((q) => {
          const m = (q.mat as MeshStandardMaterial).clone();
          m.color.multiply(new Color(1.12, 1.0, 0.8));
          return { ...q, mat: m };
        });
        p.parts.push({ geo: scatterGems(pts, new DodecahedronGeometry(1, 0), 0.07, 5), mat: GOLD_MAT, shadow: true });
      } else if (variant === 'grey') {
        // Scanned desert granite reads orange; cool it to a temperate grey stone.
        p.parts = p.parts.map((q) => {
          const m = (q.mat as MeshStandardMaterial).clone();
          m.onBeforeCompile = (sh) => {
            sh.fragmentShader = sh.fragmentShader.replace('#include <map_fragment>', '#include <map_fragment>\n{ float l = dot(diffuseColor.rgb, vec3(0.3, 0.55, 0.15)); diffuseColor.rgb = mix(vec3(l), diffuseColor.rgb, 0.3) * vec3(0.95, 0.97, 1.0); }');
          };
          m.customProgramCacheKey = () => 'greyrock';
          return { ...q, mat: m };
        });
      } else if (variant === 'berry') {
        const pts = surfacePoints(src.parts[0].geo, 40, base.length + 9, 0.35);
        p.parts.push({ geo: scatterGems(pts, new IcosahedronGeometry(1, 1), 0.045, 9), mat: BERRY_MAT, shadow: false });
      }
    }
    this.protos.set(name, p);
    return p;
  }

  private treeKind(x: number, y: number): 'pine' | 'broad' | 'palm' | 'snowpine' | 'snowbroad' {
    const b = this.m.biome[idx(this.m, x, y)] as Biome;
    if (b === Biome.Desert) return 'palm';
    if (b === Biome.Snow) return hash2(x, y, 6) > 0.12 ? 'snowpine' : 'snowbroad';
    if (b === Biome.Jungle) return hash2(x, y, 6) > 0.72 ? 'palm' : 'broad';
    const region = hash2(Math.floor(x / 7), Math.floor(y / 7), this.seed + 3) > 0.45;
    return (region ? hash2(x, y, 6) > 0.2 : hash2(x, y, 6) > 0.85) ? 'pine' : 'broad';
  }

  /** Rebuild if resources changed or `blocked` (tiles under buildings) differs. */
  update(blocked: Set<number>): void {
    const m = this.m;
    const n = m.width * m.height;
    let dirty = false;
    for (let i = 0; i < n; i++) {
      const lv = m.resource[i] === ResourceKind.Crop ? Math.min(3, Math.floor((m.amount[i] / 176) * 4)) : 0;
      if (this.snapshot[i] !== m.resource[i] || this.cropLevel[i] !== lv) {
        dirty = true;
        this.snapshot[i] = m.resource[i];
        this.cropLevel[i] = lv;
      }
    }
    const key = [...blocked].sort((a, b) => a - b).join(',');
    if (key !== this.blockedKey) {
      this.blockedKey = key;
      dirty = true;
    }
    if (dirty) this.rebuild(blocked);
  }

  private rebuild(blocked: Set<number>): void {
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
    for (let y = 0; y < m.height; y++) {
      for (let x = 0; x < m.width; x++) {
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
          place(GOLD[Math.floor(h3 * GOLD.length)], x + 0.5, y + 0.5, 0.32 + h1 * 0.1, h2 * 6.283, 1, 1.6);
        } else if (r === ResourceKind.Stone) {
          place(STONE[Math.floor(h3 * STONE.length)], x + 0.5, y + 0.5, 0.36 + h1 * 0.12, h2 * 6.283, 1, 1.5);
        } else if (r === ResourceKind.Berries) {
          place(BERRIES[Math.floor(h3 * BERRIES.length)], x + 0.5 + jx * 0.5, y + 0.5 + jz * 0.5, 0.42 + h1 * 0.12, h2 * 6.283, tint, 1.3);
        } else if (r === ResourceKind.Fish) {
          // A shoal: tuna milling just under the surface, one breaking it.
          for (let k = 0; k < 4; k++) {
            const a = hash2(x * 3 + k, y, 51) * 6.283;
            const d = 0.12 + hash2(x, y * 3 + k, 52) * 0.25;
            place('real/fish-tuna', x + 0.5 + Math.cos(a) * d, y + 0.5 + Math.sin(a) * d, 0.09 + h1 * 0.03, a + 1.6, 1, 1, k === 0 ? -0.03 : -0.09 - h2 * 0.05);
          }
        } else if (r === ResourceKind.Crop) {
          const lv = this.cropLevel[i];
          for (let k = 0; k < 4; k++) {
            const ox = (k % 2) * 0.5 + 0.25;
            const oz = Math.floor(k / 2) * 0.5 + 0.25;
            place(WHEAT[lv], x + ox, y + oz, 0.12 + lv * 0.06, hash2(x * 2 + k, y, 7) * 6.283, tint, 3.2 / (1 + lv * 0.5));
          }
        } else if (m.terrain[i] === Terrain.Grass && !blocked.has(i) && (biome === Biome.Desert || biome === Biome.Snow)) {
          // Dry or frozen ground: no meadow, just the odd cactus, shrub, rock or dead trunk.
          const roll = hash2(x, y, 31);
          if (biome === Biome.Desert) {
            if (roll < 0.035) place(CACTI[Math.floor(h3 * CACTI.length)], x + 0.5 + jx, y + 0.5 + jz, 0.45 + h1 * 0.35, h2 * 6.283, tint);
            else if (roll < 0.09) place('ph/shrub_04', x + 0.3 + h1 * 0.4, y + 0.3 + h2 * 0.4, 0.18 + h3 * 0.1, h3 * 6.283, 0.75);
            else if (roll < 0.13) place('ph/rock_07', x + 0.3 + h1 * 0.4, y + 0.3 + h2 * 0.4, 0.1 + h3 * 0.1, h3 * 6.283, 1);
            else if (roll < 0.15) place('ph/dead_tree_trunk', x + 0.5, y + 0.5, 0.18, h3 * 6.283, 0.9);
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
    for (const mesh of this.meshes) {
      this.root.remove(mesh);
      mesh.dispose();
    }
    this.meshes = [];
    const byModel = new Map<string, Placement[]>();
    for (const p of out) {
      let l = byModel.get(p.model);
      if (!l) byModel.set(p.model, (l = []));
      l.push(p);
    }
    const col = new Color();
    for (const [model, list] of byModel) {
      const pr = this.proto(model);
      if (!pr) continue;
      for (const part of pr.parts) {
        const im = new InstancedMesh(part.geo, part.mat, list.length);
        im.castShadow = part.shadow;
        im.receiveShadow = true;
        list.forEach((p, k) => {
          im.setMatrixAt(k, p.m);
          im.setColorAt(k, col.setScalar(p.tint));
        });
        im.instanceMatrix.needsUpdate = true;
        im.computeBoundingSphere();
        this.root.add(im);
        this.meshes.push(im);
      }
    }
  }
}
