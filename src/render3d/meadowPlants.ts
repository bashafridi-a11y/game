import { BufferAttribute, BufferGeometry, Color, DoubleSide, MeshStandardMaterial } from 'three';
import { hash2 } from '../engine/rng';
import { plantSway } from './trees';

/**
 * Small plants built from solid, coloured shapes: wild flowers, reeds and dry tufts. They stay readable
 * at play zoom, where see-through blades thin out to specks. Each is 1 unit tall, standing on y = 0.
 */
class Shoots {
  private pos: number[] = [];
  private col: number[] = [];
  private nrm: number[] = [];
  tri(p: number[][], c: Color[]): void {
    p.forEach((q, i) => {
      this.pos.push(...q);
      this.col.push(c[i].r, c[i].g, c[i].b);
      this.nrm.push(0, 1, 0); // lit like the ground they grow from
    });
  }
  /** A tapering blade from (x, z), leaning out by (lx, lz) to height h. */
  blade(x: number, z: number, lx: number, lz: number, h: number, wide: number, turn: number, foot: Color, tip: Color): void {
    const [dx, dz] = [Math.cos(turn) * wide, Math.sin(turn) * wide];
    const mid = [x + lx * 0.35, h * 0.55, z + lz * 0.35];
    const half = foot.clone().lerp(tip, 0.5);
    this.tri([[x - dx, 0, z - dz], [x + dx, 0, z + dz], [mid[0] + dx * 0.7, mid[1], mid[2] + dz * 0.7]], [foot, foot, half]);
    this.tri([[x - dx, 0, z - dz], [mid[0] + dx * 0.7, mid[1], mid[2] + dz * 0.7], [mid[0] - dx * 0.7, mid[1], mid[2] - dz * 0.7]], [foot, half, half]);
    this.tri([[mid[0] - dx * 0.7, mid[1], mid[2] - dz * 0.7], [mid[0] + dx * 0.7, mid[1], mid[2] + dz * 0.7], [x + lx, h, z + lz]], [half, half, tip]);
  }
  build(): BufferGeometry {
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(new Float32Array(this.pos), 3));
    g.setAttribute('normal', new BufferAttribute(new Float32Array(this.nrm), 3));
    g.setAttribute('color', new BufferAttribute(new Float32Array(this.col), 3));
    return g;
  }
}

/** Petal colours: ox-eye white, buttercup, poppy, cornflower violet. */
const PETALS = ['#f4f0e2', '#f2c526', '#d8402a', '#8a72d0'];
export const FLOWER_KINDS = PETALS.length;

/** A loose drift of blossoms of one colour over a few leaves. */
export function flowerPatch(kind: number): BufferGeometry {
  const s = new Shoots();
  const petal = new Color(PETALS[kind]);
  const shade = petal.clone().multiplyScalar(0.72);
  const leaf = new Color('#4f7a26');
  const leafTip = new Color('#86ab3e');
  for (let i = 0; i < 9; i++) {
    const r = (k: number) => hash2(i, k, 611 + kind);
    const a = r(1) * 6.283;
    const d = Math.sqrt(r(2)) * 2.6;
    const x = Math.cos(a) * d;
    const z = Math.sin(a) * d;
    const y = 0.55 + r(3) * 0.45;
    s.blade(x, z, (r(4) - 0.5) * 0.7, (r(5) - 0.5) * 0.7, y * 0.8, 0.1, r(6) * 3.14, leaf, leafTip);
    const R = 0.2 + r(7) * 0.1;
    // A shallow cup of four petals.
    for (let q = 0; q < 4; q++) {
      const b = r(8) * 6.283 + (q * Math.PI) / 2;
      s.tri([[x, y - 0.06, z], [x + Math.cos(b + 0.8) * R, y + 0.05, z + Math.sin(b + 0.8) * R], [x + Math.cos(b - 0.8) * R, y + 0.05, z + Math.sin(b - 0.8) * R]], [shade, petal, petal]);
    }
  }
  return s.build();
}

/** Reeds and bulrushes for the water's edge. */
export function reedBed(variant: number): BufferGeometry {
  const s = new Shoots();
  const foot = new Color('#4d5a24');
  const tip = new Color('#a9b35a');
  const mace = new Color('#5f3a1c');
  for (let i = 0; i < 16; i++) {
    const r = (k: number) => hash2(i, k, 641 + variant);
    const a = r(1) * 6.283;
    const d = Math.sqrt(r(2)) * 0.36;
    const [x, z] = [Math.cos(a) * d, Math.sin(a) * d * 0.7];
    const h = 0.55 + r(3) * 0.45;
    const [lx, lz] = [(r(4) - 0.5) * 0.3, (r(5) - 0.5) * 0.3];
    s.blade(x, z, lx, lz, h, 0.028, r(6) * 3.14, foot, tip);
    if (i % 4 === 0) {
      const [mx, mz] = [x + lx * 0.6, z + lz * 0.6];
      for (const [ux, uz] of [[0.026, 0.026], [0.026, -0.026]]) {
        s.tri([[mx - ux, h * 0.78, mz - uz], [mx + ux, h * 0.78, mz + uz], [mx + ux, h, mz + uz]], [mace, mace, mace]);
        s.tri([[mx - ux, h * 0.78, mz - uz], [mx + ux, h, mz + uz], [mx - ux, h, mz - uz]], [mace, mace, mace]);
      }
    }
  }
  return s.build();
}

/** A tussock of bleached grass for dry and frozen ground. */
export function dryTuft(variant: number): BufferGeometry {
  const s = new Shoots();
  const foot = new Color('#7d6536');
  const tip = new Color('#d9c281');
  for (let i = 0; i < 15; i++) {
    const r = (k: number) => hash2(i, k, 671 + variant);
    const a = r(1) * 6.283;
    const out = 0.35 + r(2) * 0.75;
    s.blade(Math.cos(a) * 0.12, Math.sin(a) * 0.12, Math.cos(a) * out, Math.sin(a) * out, 1 - out * 0.45 + r(3) * 0.1, 0.075, a + 1.57, foot, tip);
  }
  return s.build();
}

let mat: MeshStandardMaterial | null = null;
export function shootMaterial(): MeshStandardMaterial {
  if (!mat) {
    mat = new MeshStandardMaterial({ vertexColors: true, side: DoubleSide, roughness: 0.9 });
    plantSway(mat, 0.07);
  }
  return mat;
}
