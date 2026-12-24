import {
  BoxGeometry,
  BufferAttribute,
  BufferGeometry,
  Color,
  ConeGeometry,
  CylinderGeometry,
  DodecahedronGeometry,
  DoubleSide,
  Euler,
  IcosahedronGeometry,
  Matrix4,
  MeshStandardMaterial,
  Quaternion,
  SphereGeometry,
  Vector3,
} from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

/**
 * Tiny modelling kit: every model is built from primitives with baked vertex
 * colours, then merged into one geometry per part (few draw calls, one shared
 * material). All models in Nations Through Fire are original and built in code.
 */
export const MAT = new MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.82, metalness: 0.05, side: DoubleSide });
export const MAT_SHINY = new MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.35, metalness: 0.55 });
export const MAT_GLOW = new MeshStandardMaterial({ vertexColors: true, emissive: new Color('#ffffff'), emissiveIntensity: 0.6, roughness: 0.5 });

const tmpC = new Color();

export interface Xf {
  p?: [number, number, number];
  r?: [number, number, number];
  s?: [number, number, number] | number;
}

/** Colour a geometry, transform it, and return a non-indexed copy ready to merge. */
export function part(g: BufferGeometry, color: string, xf: Xf = {}, jitter = 0): BufferGeometry {
  const ng = g.index ? g.toNonIndexed() : g;
  const m = new Matrix4();
  const s = typeof xf.s === 'number' ? [xf.s, xf.s, xf.s] : xf.s ?? [1, 1, 1];
  m.compose(new Vector3(...(xf.p ?? [0, 0, 0])), new Quaternion().setFromEuler(new Euler(...(xf.r ?? [0, 0, 0]))), new Vector3(s[0], s[1], s[2]));
  ng.applyMatrix4(m);
  const n = ng.getAttribute('position').count;
  const col = new Float32Array(n * 3);
  tmpC.set(color);
  for (let i = 0; i < n; i++) {
    // Optional per-face jitter for a hand-painted feel.
    const f = jitter ? 1 + (hashf(Math.floor(i / 3) * 7.13 + n) - 0.5) * jitter : 1;
    col[i * 3] = tmpC.r * f;
    col[i * 3 + 1] = tmpC.g * f;
    col[i * 3 + 2] = tmpC.b * f;
  }
  ng.setAttribute('color', new BufferAttribute(col, 3));
  if (!ng.getAttribute('uv')) ng.setAttribute('uv', new BufferAttribute(new Float32Array(n * 2), 2));
  return ng;
}

function hashf(x: number): number {
  const s = Math.sin(x * 127.1) * 43758.5453;
  return s - Math.floor(s);
}

export function merge(parts: BufferGeometry[]): BufferGeometry {
  const g = mergeGeometries(parts.filter(Boolean), false)!;
  g.computeBoundingSphere();
  return g;
}

// Primitive shorthands (unit-ish sizes; scale with xf).
export const box = (w: number, h: number, d: number) => new BoxGeometry(w, h, d);
/** Box sitting on y = 0 at (x, z). */
export const block = (w: number, h: number, d: number, color: string, x = 0, z = 0, y = 0, ry = 0, jitter = 0.08) =>
  part(box(w, h, d), color, { p: [x, y + h / 2, z], r: [0, ry, 0] }, jitter);
export const cyl = (rt: number, rb: number, h: number, seg = 8) => new CylinderGeometry(rt, rb, h, seg);
export const cone = (r: number, h: number, seg = 8) => new ConeGeometry(r, h, seg);
export const ball = (r: number, detail = 0) => new IcosahedronGeometry(r, detail);
export const rock = (r: number) => new DodecahedronGeometry(r, 0);
export const sphere = (r: number, w = 8, h = 6) => new SphereGeometry(r, w, h);

/** Gable roof (triangular prism) of width w (x), depth d (z), height h, sitting at y. */
export function gable(w: number, d: number, h: number, color: string, y: number, x = 0, z = 0, ry = 0): BufferGeometry {
  const g = new BufferGeometry();
  const hw = w / 2;
  const hd = d / 2;
  const v = [
    // two slopes
    -hw, 0, -hd, 0, h, -hd, 0, h, hd, -hw, 0, -hd, 0, h, hd, -hw, 0, hd,
    hw, 0, -hd, hw, 0, hd, 0, h, hd, hw, 0, -hd, 0, h, hd, 0, h, -hd,
    // gable ends
    -hw, 0, hd, 0, h, hd, hw, 0, hd,
    -hw, 0, -hd, hw, 0, -hd, 0, h, -hd,
  ];
  g.setAttribute('position', new BufferAttribute(new Float32Array(v), 3));
  g.computeVertexNormals();
  return part(g, color, { p: [x, y, z], r: [0, ry, 0] }, 0.06);
}

export function shade(hex: string, f: number): string {
  return '#' + tmpC.set(hex).multiplyScalar(f).getHexString();
}
