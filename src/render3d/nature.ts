import { Color, InstancedMesh, Matrix4, Object3D, Quaternion, Vector3, type BufferGeometry } from 'three';
import { ResourceKind, idx, type TileMap } from '../engine/map';
import { hash2 } from '../engine/rng';
import { MAT, MAT_SHINY, ball, cone, cyl, merge, part, rock, sphere } from './kit';

/**
 * Trees, berry bushes, gold and stone deposits and crop fields as instanced
 * meshes. Rebuilt when the resource layer changes (trees felled, mines emptied).
 */
function broadleaf(v: number): BufferGeometry {
  const greens = [['#2f6a2a', '#3d8233', '#4f9a3c'], ['#3a6e24', '#4d8a2e', '#6aa63c'], ['#2a5e34', '#367a40', '#4a9450']][v % 3];
  return merge([
    part(cyl(0.05, 0.08, 0.55, 6), '#5a3a1e', { p: [0, 0.27, 0] }),
    part(ball(0.32, 1), greens[0], { p: [0, 0.75, 0], s: [1, 0.85, 1] }, 0.18),
    part(ball(0.24, 1), greens[1], { p: [0.14, 0.95, 0.08], s: [1, 0.9, 1] }, 0.18),
    part(ball(0.2, 1), greens[2], { p: [-0.1, 1.05, -0.1] }, 0.18),
  ]);
}

function pine(v: number): BufferGeometry {
  const g = ['#1f4a2c', '#24583a', '#2d6644'][v % 3];
  return merge([
    part(cyl(0.04, 0.07, 0.4, 6), '#4a2e18', { p: [0, 0.2, 0] }),
    part(cone(0.36, 0.55, 7), g, { p: [0, 0.6, 0] }, 0.15),
    part(cone(0.28, 0.45, 7), '#2e6e46', { p: [0, 0.92, 0] }, 0.15),
    part(cone(0.18, 0.36, 7), '#3a7e50', { p: [0, 1.2, 0] }, 0.15),
  ]);
}

function bush(): BufferGeometry {
  const ps = [part(ball(0.22, 1), '#3a6e2a', { p: [0, 0.16, 0], s: [1.2, 0.8, 1.2] }, 0.2)];
  for (let k = 0; k < 9; k++) {
    const a = k * 2.4;
    ps.push(part(sphere(0.035, 5, 4), k % 3 ? '#c8283c' : '#e84a5a', { p: [Math.cos(a) * 0.2, 0.18 + (k % 3) * 0.05, Math.sin(a) * 0.2] }));
  }
  return merge(ps);
}

function stones(gold: boolean): BufferGeometry {
  const base = gold ? '#8a7a5a' : '#8c8c88';
  const ps: BufferGeometry[] = [];
  const spots: Array<[number, number, number]> = [[-0.15, -0.1, 0.22], [0.16, 0.05, 0.19], [-0.02, 0.18, 0.16], [0.12, -0.2, 0.13]];
  for (const [x, z, r] of spots) ps.push(part(rock(r), base, { p: [x, r * 0.6, z], r: [x * 5, z * 7, 0.3], s: [1, 0.75, 1] }, 0.2));
  if (gold) for (let k = 0; k < 8; k++) ps.push(part(rock(0.05), '#f2c230', { p: [Math.cos(k * 2.1) * 0.2, 0.12 + (k % 3) * 0.06, Math.sin(k * 2.1) * 0.2] }));
  return merge(ps);
}

function crop(level: number): BufferGeometry {
  const ps = [part(cyl(0.5, 0.5, 0.02, 4), '#7a5a32', { p: [0, 0.01, 0], r: [0, Math.PI / 4, 0], s: [1.38, 1, 1.38] })];
  const h = 0.06 + level * 0.07;
  const col = level >= 3 ? '#d8b848' : level >= 2 ? '#a8b440' : '#6a9a34';
  for (let r = -2; r <= 2; r++) for (let c = -3; c <= 3; c++) ps.push(part(cone(0.035, h, 4), col, { p: [r * 0.18, h / 2 + 0.02, c * 0.13] }));
  return merge(ps);
}

interface Layer {
  mesh: InstancedMesh;
  match: (r: number, amt: number) => boolean;
  scale: (x: number, y: number) => number;
}

export class Nature {
  readonly root = new Object3D();
  private layers: Layer[] = [];
  private snapshot: Uint8Array | null = null;
  private cropLevel: Uint8Array | null = null;

  constructor(private m: TileMap, private seed: number) {
    // Room for everything that grows now and a good many fields besides.
    const cap = m.resource.reduce((n, r) => n + (r === ResourceKind.None ? 0 : 1), 0) + 2000;
    const add = (geo: BufferGeometry, match: Layer['match'], scale: Layer['scale'] = () => 1, shiny = false) => {
      const mesh = new InstancedMesh(geo, shiny ? MAT_SHINY : MAT, cap);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      mesh.count = 0;
      this.root.add(mesh);
      this.layers.push({ mesh, match, scale });
    };
    for (let v = 0; v < 3; v++) {
      add(broadleaf(v), (r) => r === ResourceKind.Tree, (x, y) => (this.treeKind(x, y) === v ? 0.85 + hash2(x, y, 5) * 0.4 : 0));
      add(pine(v), (r) => r === ResourceKind.Tree, (x, y) => (this.treeKind(x, y) === 3 + v ? 0.85 + hash2(x, y, 5) * 0.45 : 0));
    }
    add(bush(), (r) => r === ResourceKind.Berries);
    add(stones(true), (r) => r === ResourceKind.Gold, () => 1, true);
    add(stones(false), (r) => r === ResourceKind.Stone);
    for (let lv = 0; lv < 4; lv++) add(crop(lv), (r, amt) => r === ResourceKind.Crop && Math.min(3, Math.floor((amt / 176) * 4)) === lv);
    this.layers.forEach((l, i) => {
      if (i >= this.layers.length - 4) l.mesh.castShadow = false;
    });
  }

  private treeKind(x: number, y: number): number {
    // Pines cluster in some forests, broadleaf in others.
    const region = hash2(Math.floor(x / 6), Math.floor(y / 6), this.seed + 3) > 0.5;
    const v = Math.floor(hash2(x, y, this.seed + 4) * 3);
    return (region ? hash2(x, y, 6) > 0.25 : hash2(x, y, 6) > 0.8) ? 3 + v : v;
  }

  /** Rebuild instances if any resource tile changed kind or crop growth stage. */
  update(): void {
    const m = this.m;
    const n = m.width * m.height;
    if (!this.snapshot) {
      this.snapshot = new Uint8Array(n).fill(255);
      this.cropLevel = new Uint8Array(n);
    }
    let dirty = false;
    for (let i = 0; i < n; i++) {
      const lv = m.resource[i] === ResourceKind.Crop ? Math.min(3, Math.floor((m.amount[i] / 176) * 4)) : 0;
      if (this.snapshot[i] !== m.resource[i] || this.cropLevel![i] !== lv) {
        dirty = true;
        this.snapshot[i] = m.resource[i];
        this.cropLevel![i] = lv;
      }
    }
    if (!dirty) return;
    const mat = new Matrix4();
    const q = new Quaternion();
    const up = new Vector3(0, 1, 0);
    const tint = new Color();
    for (const l of this.layers) {
      let k = 0;
      for (let y = 0; y < m.height; y++) {
        for (let x = 0; x < m.width; x++) {
          const i = idx(m, x, y);
          if (!l.match(m.resource[i], m.amount[i])) continue;
          const sc = l.scale(x, y);
          if (sc <= 0) continue;
          const crop = m.resource[i] === ResourceKind.Crop;
          const jx = crop ? 0 : (hash2(x, y, 11) - 0.5) * 0.3;
          const jz = crop ? 0 : (hash2(x, y, 12) - 0.5) * 0.3;
          q.setFromAxisAngle(up, crop ? 0 : hash2(x, y, 13) * Math.PI * 2);
          mat.compose(new Vector3(x + 0.5 + jx, 0, y + 0.5 + jz), q, new Vector3(sc, sc * (0.9 + hash2(x, y, 14) * 0.25), sc));
          l.mesh.setMatrixAt(k, mat);
          const t = 0.88 + hash2(x, y, 15) * 0.24;
          l.mesh.setColorAt(k, tint.setRGB(t, t, t));
          k++;
        }
      }
      l.mesh.count = k;
      l.mesh.instanceMatrix.needsUpdate = true;
      if (l.mesh.instanceColor) l.mesh.instanceColor.needsUpdate = true;
      l.mesh.computeBoundingSphere();
    }
  }
}
