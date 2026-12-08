import { BufferGeometry, Box3, Color, InstancedMesh, Matrix4, Mesh, Object3D, Quaternion, Vector3, type Material } from 'three';
import { ResourceKind, Terrain, idx, type TileMap } from '../engine/map';
import { hash2 } from '../engine/rng';
import type { Assets } from './assets';
import { BERRIES, DECOR, GOLD, STONE, TREES_BROAD, TREES_PINE, WHEAT } from './catalog';

/**
 * Trees, mines, berry bushes, crops and ground clutter from the model packs,
 * drawn as instanced meshes (one draw call per model part). Rebuilt when the
 * resource layer changes (trees felled, mines emptied, crops growing) or when
 * buildings cover new tiles.
 */
interface Proto {
  parts: Array<{ geo: BufferGeometry; mat: Material }>;
}

interface Placement {
  model: string;
  m: Matrix4;
  tint: number;
}

const UP = new Vector3(0, 1, 0);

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

  /** Geometry of a model, normalised to a height (or footprint) and baked into world-free parts. */
  private proto(name: string): Proto | null {
    let p = this.protos.get(name);
    if (p) return p;
    const g = this.assets.gltf(name);
    if (!g) return null;
    const root = g.scene;
    root.updateMatrixWorld(true);
    const box = new Box3().setFromObject(root);
    const size = box.getSize(new Vector3());
    const c = box.getCenter(new Vector3());
    // Unit height, centred, standing on y = 0.
    const k = 1 / Math.max(1e-6, size.y);
    const norm = new Matrix4().makeScale(k, k, k).multiply(new Matrix4().makeTranslation(-c.x, -box.min.y, -c.z));
    const parts: Proto['parts'] = [];
    root.traverse((o) => {
      const mesh = o as Mesh;
      if (!mesh.isMesh) return;
      const geo = mesh.geometry.clone();
      geo.applyMatrix4(new Matrix4().multiplyMatrices(norm, mesh.matrixWorld));
      const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      if (mats.length === 1) parts.push({ geo, mat: mats[0] });
      else for (const gr of geo.groups) {
        const sub = geo.clone();
        if (geo.index) sub.setIndex(Array.from(geo.index.array.slice(gr.start, gr.start + gr.count)));
        else sub.setDrawRange(gr.start, gr.count);
        sub.clearGroups();
        parts.push({ geo: sub, mat: mats[gr.materialIndex ?? 0] });
      }
    });
    p = { parts };
    this.protos.set(name, p);
    return p;
  }

  private treeKind(x: number, y: number): 'pine' | 'broad' {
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
    const place = (model: string, x: number, z: number, h: number, yaw: number, tint = 1, sx = 1) => {
      q.setFromAxisAngle(UP, yaw);
      out.push({ model, m: new Matrix4().compose(new Vector3(x, 0, z), q, new Vector3(h * sx, h, h * sx)), tint });
    };
    for (let y = 0; y < m.height; y++) {
      for (let x = 0; x < m.width; x++) {
        const i = idx(m, x, y);
        const r = m.resource[i] as ResourceKind;
        const h1 = hash2(x, y, 11);
        const h2 = hash2(x, y, 12);
        const h3 = hash2(x, y, 13);
        const jx = (h1 - 0.5) * 0.35;
        const jz = (h2 - 0.5) * 0.35;
        const tint = 0.86 + hash2(x, y, 15) * 0.26;
        if (r === ResourceKind.Tree) {
          const pine = this.treeKind(x, y) === 'pine';
          const list = pine ? TREES_PINE : TREES_BROAD;
          const model = list[Math.floor(h3 * list.length)];
          place(model, x + 0.5 + jx, y + 0.5 + jz, (pine ? 1.55 : 1.35) + hash2(x, y, 14) * 0.5, h3 * 6.283, tint);
        } else if (r === ResourceKind.Gold) {
          place(GOLD[Math.floor(h3 * GOLD.length)], x + 0.5, y + 0.5, 0.5 + h1 * 0.15, h2 * 6.283, 1, 1.25);
        } else if (r === ResourceKind.Stone) {
          place(STONE[Math.floor(h3 * STONE.length)], x + 0.5, y + 0.5, 0.55 + h1 * 0.15, h2 * 6.283, 1, 1.15);
        } else if (r === ResourceKind.Berries) {
          place(BERRIES[Math.floor(h3 * BERRIES.length)], x + 0.5 + jx * 0.5, y + 0.5 + jz * 0.5, 0.55 + h1 * 0.15, h2 * 6.283, tint);
        } else if (r === ResourceKind.Crop) {
          const lv = this.cropLevel[i];
          for (let k = 0; k < 4; k++) {
            const ox = (k % 2) * 0.5 + 0.25;
            const oz = Math.floor(k / 2) * 0.5 + 0.25;
            place(WHEAT[lv], x + ox, y + oz, 0.22 + lv * 0.08, (hash2(x * 2 + k, y, 7) - 0.5) * 0.6, tint);
          }
        } else if (m.terrain[i] === Terrain.Grass && !blocked.has(i)) {
          // Ground clutter: tufts, flowers and the odd stump, denser near forests.
          const nearTree = [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => {
            const xx = x + dx;
            const yy = y + dy;
            return xx >= 0 && yy >= 0 && xx < m.width && yy < m.height && m.resource[idx(m, xx, yy)] === ResourceKind.Tree;
          });
          const density = nearTree ? 0.45 : 0.16;
          if (hash2(x, y, 31) < density) {
            const d = Math.floor(hash2(x, y, 32) * (nearTree ? DECOR.length : 5));
            const big = DECOR[d].includes('Bush') || DECOR[d].includes('Rock') || DECOR[d].includes('Stump');
            place(DECOR[d], x + 0.2 + h1 * 0.6, y + 0.2 + h2 * 0.6, big ? 0.28 + h3 * 0.12 : 0.16 + h3 * 0.08, h3 * 6.283, tint);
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
      const small = model.includes('Grass') || model.includes('Flowers') || model.includes('Plant') || model.includes('Wheat');
      for (const part of pr.parts) {
        const im = new InstancedMesh(part.geo, part.mat, list.length);
        im.castShadow = !small;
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
