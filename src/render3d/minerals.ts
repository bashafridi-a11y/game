import { BoxGeometry, BufferGeometry, Color, IcosahedronGeometry, Matrix4, MeshStandardMaterial, Quaternion, Vector3, type Material } from 'three';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { hash2 } from '../engine/rng';
import { pbrTex, rockTextured } from './pbr';

/**
 * Gold and stone mines: angular outcrops split along flat planes and dressed in a rock photo.
 * Gold runs through the dark rock in bright veins with nuggets along them; stone is a pale
 * quarry with squared blocks cut and waiting. Each covers about one tile.
 */

/** One rock: a ball chipped by random planes. Radius about 1, sitting half sunk at y = 0. */
function rock(seed: number, detail = 5, cuts = 13): BufferGeometry {
  let g: BufferGeometry = new IcosahedronGeometry(1, detail);
  g.deleteAttribute('uv');
  g.deleteAttribute('normal');
  g = mergeVertices(g, 1e-4);
  const planes: Array<[Vector3, number]> = [];
  for (let k = 0; k < cuts; k++) {
    // Spread evenly over the ball, then jittered, so every side gets faces.
    const y = 1 - (2 * (k + 0.5)) / cuts;
    const a = k * 2.399 + hash2(k, seed, 1) * 1.1;
    const r = Math.sqrt(1 - y * y);
    planes.push([new Vector3(Math.cos(a) * r, y + (hash2(k, seed, 2) - 0.5) * 0.5, Math.sin(a) * r).normalize(), 0.56 + hash2(k, seed, 3) * 0.3]);
  }
  const pos = g.getAttribute('position');
  const p = new Vector3();
  for (let i = 0; i < pos.count; i++) {
    p.fromBufferAttribute(pos, i);
    for (const [n, d] of planes) {
      const over = p.dot(n) - d;
      if (over > 0) p.addScaledVector(n, -over);
    }
    // Weathering: small chips that keep the faces from looking machined.
    p.multiplyScalar(1 + (hash2(i, seed, 4) - 0.5) * 0.035);
    pos.setXYZ(i, p.x, p.y, p.z);
  }
  g.computeVertexNormals();
  return g;
}

function put(g: BufferGeometry, x: number, y: number, z: number, sx: number, sy: number, sz: number, yaw: number, tilt = 0): BufferGeometry {
  const q = new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), yaw).multiply(new Quaternion().setFromAxisAngle(new Vector3(0, 0, 1), tilt));
  return g.applyMatrix4(new Matrix4().compose(new Vector3(x, y, z), q, new Vector3(sx, sy, sz)));
}

/** Loose stones around the foot. */
function rubble(seed: number, n: number): BufferGeometry[] {
  const out: BufferGeometry[] = [];
  for (let k = 0; k < n; k++) {
    const a = (k / n) * Math.PI * 2 + hash2(k, seed, 11);
    const d = 0.38 + hash2(k, seed, 12) * 0.16;
    const s = 0.035 + hash2(k, seed, 13) * 0.05;
    out.push(put(rock(seed * 5 + k, 1, 8), Math.cos(a) * d, s * 0.35, Math.sin(a) * d, s * 1.2, s * 0.85, s, a * 3));
  }
  return out;
}

export interface Outcrop {
  body: BufferGeometry;
  /** Nuggets, on gold only. */
  nuggets: BufferGeometry | null;
}

export function goldOutcrop(seed: number): Outcrop {
  const crags: BufferGeometry[] = [];
  crags.push(put(rock(seed, 6), 0, 0.12, 0, 0.36, 0.52, 0.32, seed, 0.12));
  for (let k = 0; k < 3; k++) {
    const a = seed + (k / 3) * Math.PI * 2 + hash2(k, seed, 5) * 0.7;
    const s = 0.19 + hash2(k, seed, 6) * 0.08;
    crags.push(put(rock(seed * 7 + k + 1, 4), Math.cos(a) * 0.29, 0.06, Math.sin(a) * 0.29, s, s * (1 + hash2(k, seed, 7) * 0.5), s * 0.9, a, -0.25));
  }
  const body = mergeGeometries(crags)!;
  // Nuggets sit in tight clusters on the rock face, not sprinkled evenly.
  const pos = body.getAttribute('position');
  const nrm = body.getAttribute('normal');
  const seams: Vector3[] = [];
  for (let k = 0; seams.length < 6 && k < 300; k++) {
    const i = Math.floor(hash2(k, seed, 21) * pos.count);
    if (nrm.getY(i) > 0.1 && pos.getY(i) > 0.1) seams.push(new Vector3().fromBufferAttribute(pos, i));
  }
  const nuggets: BufferGeometry[] = [];
  const p = new Vector3();
  for (let k = 0; k < 900 && nuggets.length < 34; k++) {
    const i = Math.floor(hash2(k, seed, 22) * pos.count);
    p.fromBufferAttribute(pos, i);
    if (nrm.getY(i) < -0.1 || p.y < 0.05 || !seams.some((s) => s.distanceTo(p) < 0.1)) continue;
    const s = 0.02 + hash2(k, seed, 23) * 0.026;
    nuggets.push(put(rock(k, 0, 7), p.x, p.y, p.z, s * 1.25, s, s, k, hash2(k, seed, 24)));
  }
  // A few have been knocked loose.
  for (let k = 0; k < 5; k++) {
    const a = hash2(k, seed, 25) * 6.28;
    nuggets.push(put(rock(k + 50, 0, 7), Math.cos(a) * 0.46, 0.015, Math.sin(a) * 0.46, 0.03, 0.024, 0.026, a));
  }
  return { body: mergeGeometries([body, ...rubble(seed, 7)])!, nuggets: mergeGeometries(nuggets) };
}

export function stoneOutcrop(seed: number): Outcrop {
  const parts: BufferGeometry[] = [];
  parts.push(put(rock(seed + 30, 6, 10), -0.1, 0.1, -0.1, 0.38, 0.42, 0.34, seed * 1.7, 0.1));
  parts.push(put(rock(seed + 60, 4, 10), 0.24, 0.06, -0.18, 0.2, 0.24, 0.2, seed * 2.3, -0.2));
  // Squared blocks, split from the face and stacked.
  const blocks: Array<[number, number, number, number, number]> = [
    [0.22, 0.075, 0.2, 0.26, 0.2],
    [-0.12, 0.065, 0.33, 0.22, -0.35],
    [0.2, 0.2, 0.21, 0.2, 0.75],
  ];
  for (const [x, y, z, w, yaw] of blocks.slice(0, 2 + (seed % 2))) {
    const g = mergeVertices(chipped(new BoxGeometry(1, 1, 1, 4, 3, 3), seed + x * 9));
    g.computeVertexNormals();
    parts.push(put(g, x, y, z, w, 0.14, w * 0.62, yaw + seed));
  }
  return { body: mergeGeometries([...parts, ...rubble(seed + 9, 9)])!, nuggets: null };
}

/** Knock the corners of a box about so it looks split, not sawn. */
function chipped(g: BufferGeometry, seed: number): BufferGeometry {
  g.deleteAttribute('uv');
  g.deleteAttribute('normal');
  const pos = g.getAttribute('position');
  for (let i = 0; i < pos.count; i++) {
    const p = new Vector3().fromBufferAttribute(pos, i);
    // Same place, same knock: shared corners must not come apart.
    const h = (n: number) => hash2(Math.round(p.x * 12) + 40, Math.round(p.y * 12) * 31 + Math.round(p.z * 12) + 900, n + Math.floor(seed * 10)) - 0.5;
    const corner = Math.max(0, Math.abs(p.x) + Math.abs(p.y) + Math.abs(p.z) - 1.2) * 0.22;
    pos.setXYZ(i, p.x * (1 - corner) + h(1) * 0.05, p.y * (1 - corner) + h(2) * 0.07, p.z * (1 - corner) + h(3) * 0.05);
  }
  return g;
}

let mats: { gold: Material; stone: Material; nugget: Material } | null = null;

export function mineralMaterials() {
  if (mats) return mats;
  const gold = new MeshStandardMaterial({ color: new Color('#b3a28e'), roughness: 0.88 });
  rockTextured(gold, pbrTex('../cliff'), pbrTex('../cliff_n', false), 1.1, true);
  const stone = new MeshStandardMaterial({ color: new Color('#f0e9dc'), roughness: 0.92 });
  rockTextured(stone, pbrTex('../cliff'), pbrTex('../cliff_n', false), 1.1, false);
  const nugget = new MeshStandardMaterial({ color: '#e3ad1c', metalness: 0.8, roughness: 0.38, emissive: '#3a2600', emissiveIntensity: 0.5 });
  mats = { gold, stone, nugget };
  return mats;
}
