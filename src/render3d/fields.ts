import {
  BufferGeometry,
  CanvasTexture,
  Color,
  DoubleSide,
  Group,
  LinearMipmapLinearFilter,
  Mesh,
  MeshStandardMaterial,
  SRGBColorSpace,
  Vector3,
  type Material,
} from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { hash2 } from '../engine/rng';
import { Builder, plantSway } from './trees';
import { pbrTex, worldTextured } from './pbr';

/**
 * Farm fields: a bed of ploughed earth with furrows, thick rows of ripe wheat
 * standing on the ridges, stubble and sheaves where it has been cut.
 */

/** Wheat rows per tile; a row is cut one half at a time, so a tile empties in `ROWS * 2` steps. */
export const ROWS = 4;
export const CUTS = ROWS * 2;

/** How many of a tile's half rows still stand, from the food left on it. */
export function standing(amount: number, full: number): number {
  return Math.max(1, Math.min(CUTS, Math.ceil((amount / full) * CUTS)));
}

/** Where half row `k` of a tile stands, in the order they are cut (last first). */
export function rowSpot(k: number): [number, number] {
  return [k % 2 ? 0.75 : 0.25, (Math.floor(k / 2) + 0.5) / ROWS];
}

/** Which sides of a field tile are open ground: bit 1 = -x, 2 = +x, 4 = -z, 8 = +z. */
export const enum Edge {
  West = 1,
  East = 2,
  North = 4,
  South = 8,
}

/**
 * One tile of ploughed earth, centred on the origin. Ridges run along x and meet the next tile's;
 * on open sides the bed spreads a little and sinks raggedly into the ground.
 */
export function soilTile(edges: number): BufferGeometry {
  const b = new Builder();
  const NX = 8;
  const NZ = 34;
  const lip = 0.13;
  const x0 = -0.5 - (edges & Edge.West ? lip : 0);
  const x1 = 0.5 + (edges & Edge.East ? lip : 0);
  const z0 = -0.5 - (edges & Edge.North ? lip : 0);
  const z1 = 0.5 + (edges & Edge.South ? lip : 0);
  const height = (x: number, z: number, i: number, j: number) => {
    // Distance in from the nearest open side.
    let d = 1;
    if (edges & Edge.West) d = Math.min(d, x - x0);
    if (edges & Edge.East) d = Math.min(d, x1 - x);
    if (edges & Edge.North) d = Math.min(d, z - z0);
    if (edges & Edge.South) d = Math.min(d, z1 - z);
    const inner = i > 0 && i < NX && j > 0 && j < NZ;
    const rough = inner ? hash2(i, j, 91) - 0.5 : 0;
    const bed = Math.min(1, Math.max(0, d / 0.16 + rough * 0.7));
    const ridge = 0.5 - 0.5 * Math.cos((z + 0.5) * ROWS * Math.PI * 2);
    return { y: -0.03 + bed * (0.05 + ridge * 0.055 + rough * 0.014), shade: 0.5 + ridge * 0.5 };
  };
  const step = 1e-3;
  for (let j = 0; j <= NZ; j++)
    for (let i = 0; i <= NX; i++) {
      const x = x0 + ((x1 - x0) * i) / NX;
      const z = z0 + ((z1 - z0) * j) / NZ;
      const h = height(x, z, i, j);
      const n = new Vector3(height(x - step, z, i, j).y - height(x + step, z, i, j).y, step * 2, height(x, z - step, i, j).y - height(x, z + step, i, j).y).normalize();
      b.vert(new Vector3(x, h.y, z), n, x, z, h.shade);
    }
  for (let j = 0; j < NZ; j++)
    for (let i = 0; i < NX; i++) {
      const k = j * (NX + 1) + i;
      b.idx.push(k, k + NX + 1, k + 1, k + 1, k + NX + 1, k + NX + 2);
    }
  return b.build();
}

/**
 * Upright cards along half a row (0.5 tiles), height 1 and `w` wide each. The camera always looks
 * down the same diagonal, so most cards face it and the row reads as one thick stand.
 */
function rowCards(seed: number, n: number, w: number, spread: number): BufferGeometry {
  const b = new Builder();
  for (let k = 0; k < n; k++) {
    const x = ((k + 0.5) / n - 0.5) * 0.5 + (hash2(k, seed, 1) - 0.5) * 0.04;
    const z = (hash2(k, seed, 2) - 0.5) * spread;
    const a = -Math.PI / 4 + (k % 3 === 2 ? 1.2 : (hash2(k, seed, 3) - 0.5) * 0.7);
    const half = w * (0.42 + hash2(k, seed, 4) * 0.16);
    const h = 0.86 + hash2(k, seed, 5) * 0.2;
    const dx = Math.cos(a) * half;
    const dz = Math.sin(a) * half;
    const lean = (hash2(k, seed, 6) - 0.5) * 0.05;
    const flip = hash2(k, seed, 7) > 0.5;
    const n0 = new Vector3(0, 1, 0);
    const i = b.pos.length / 3;
    b.vert(new Vector3(x - dx, 0, z - dz), n0, flip ? 1 : 0, 0, 0.3);
    b.vert(new Vector3(x + dx, 0, z + dz), n0, flip ? 0 : 1, 0, 0.3);
    b.vert(new Vector3(x + dx + lean, h, z + dz + lean), n0, flip ? 0 : 1, 1, 1);
    b.vert(new Vector3(x - dx + lean, h, z - dz + lean), n0, flip ? 1 : 0, 1, 1);
    b.idx.push(i, i + 1, i + 2, i, i + 2, i + 3);
  }
  return b.build();
}

/** Clear pixels keep the crop's colour, so the outline has no pale or dark fringe when shrunk. */
function cropTexture(paint: (g: CanvasRenderingContext2D, S: number) => void, bleed: string): CanvasTexture {
  const S = 256;
  const c = document.createElement('canvas');
  c.width = c.height = S;
  const g = c.getContext('2d')!;
  paint(g, S);
  const img = g.getImageData(0, 0, S, S);
  const col = new Color(bleed).convertLinearToSRGB();
  const fill = [col.r * 255, col.g * 255, col.b * 255];
  // A canvas drops the colour of fully clear pixels: keep a trace of alpha, far under the cut-off.
  for (let i = 0; i < img.data.length; i += 4)
    if (img.data[i + 3] < 8) {
      for (let k = 0; k < 3; k++) img.data[i + k] = fill[k];
      img.data[i + 3] = 8;
    }
  g.putImageData(img, 0, 0);
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  t.minFilter = LinearMipmapLinearFilter;
  t.anisotropy = 4;
  return t;
}

const mix = (a: string, b: string, t: number) => '#' + new Color(a).lerp(new Color(b), t).getHexString();

/** A handful of ripe wheat: straw stems packed at the foot, bearded ears nodding at the top. */
function paintWheat(g: CanvasRenderingContext2D, S: number): void {
  g.lineCap = 'round';
  const N = 74;
  for (let k = 0; k < N; k++) {
    const r = (n: number) => hash2(k, n, 17);
    const front = k / N;
    const x = S * (0.05 + 0.9 * r(1));
    const top = S * (0.05 + 0.27 * r(2) + (1 - front) * 0.02);
    const bend = (r(3) - 0.5) * S * 0.1;
    // Stem: green at the foot, straw above.
    const gr = g.createLinearGradient(0, S, 0, top);
    gr.addColorStop(0, mix('#4d5526', '#7a7434', r(4)));
    gr.addColorStop(0.45, mix('#937d38', '#a98f45', r(5)));
    gr.addColorStop(1, mix('#bd9a48', '#dcbb68', r(6)));
    g.strokeStyle = gr;
    g.lineWidth = 4.5 + r(7) * 2.5;
    g.beginPath();
    g.moveTo(x, S);
    g.quadraticCurveTo(x, S * 0.5, x + bend, top + S * 0.12);
    g.stroke();
    // Ear: a plait of plump grains with a dark crease.
    const ang = bend * 0.012;
    g.save();
    g.translate(x + bend, top + S * 0.13);
    g.rotate(ang);
    const L = S * (0.14 + r(8) * 0.05);
    const tone = r(9);
    for (let q = 0; q < 6; q++) {
      const y = -L * (q / 6);
      const w = 5.6 * (1 - Math.abs(q - 2.2) * 0.11);
      for (const s of [-1, 1]) {
        g.fillStyle = mix(mix('#a87a2c', '#c9993f', tone), s > 0 ? '#f3d88c' : '#8d6424', s > 0 ? 0.5 : 0.35);
        g.beginPath();
        g.ellipse(s * w * 0.5, y, w * 0.62, L * 0.13, s * 0.45, 0, Math.PI * 2);
        g.fill();
      }
    }
    g.strokeStyle = 'rgba(236,208,132,0.9)';
    g.lineWidth = 1.3;
    for (const s of [-1, -0.3, 0.4, 1]) {
      g.beginPath();
      g.moveTo(s * 2, -L * 0.8);
      g.lineTo(s * 7, -L * 1.35);
      g.stroke();
    }
    g.restore();
  }
}

/** Short cut straw. */
function paintStubble(g: CanvasRenderingContext2D, S: number): void {
  g.lineCap = 'butt';
  for (let k = 0; k < 46; k++) {
    const x = S * (0.04 + 0.92 * hash2(k, 1, 23));
    const top = S * (0.12 + 0.4 * hash2(k, 2, 23));
    g.strokeStyle = mix('#8d7338', '#dcc27c', hash2(k, 3, 23));
    g.lineWidth = 7;
    g.beginPath();
    g.moveTo(x, S);
    g.lineTo(x + (hash2(k, 4, 23) - 0.5) * 26, top);
    g.stroke();
  }
}

/** Young green blades, shown while the farm is being laid out. */
function paintShoots(g: CanvasRenderingContext2D, S: number): void {
  for (let k = 0; k < 40; k++) {
    const x = S * (0.08 + 0.84 * hash2(k, 1, 29));
    const top = S * (0.05 + 0.5 * hash2(k, 2, 29));
    const bend = (hash2(k, 3, 29) - 0.5) * S * 0.3;
    g.fillStyle = mix('#41601f', '#8fae4a', hash2(k, 4, 29));
    g.beginPath();
    g.moveTo(x - 7, S);
    g.quadraticCurveTo(x - 4, S * 0.6, x + bend, top);
    g.quadraticCurveTo(x + 6, S * 0.6, x + 7, S);
    g.fill();
  }
}

let mats: { soil: Material; wheat: Material; stubble: Material; shoots: Material } | null = null;

export function fieldMaterials() {
  if (mats) return mats;
  const crop = (tex: CanvasTexture, sway: number, color = '#ffffff') => {
    const m = new MeshStandardMaterial({ map: tex, alphaTest: 0.45, side: DoubleSide, roughness: 0.9, vertexColors: true, color });
    m.envMapIntensity = 0.6;
    plantSway(m, sway);
    return m;
  };
  const soil = new MeshStandardMaterial({ color: '#8a6a4c', roughness: 0.97, vertexColors: true });
  worldTextured(soil, pbrTex('../dirt'), 0.8, 'soil');
  mats = {
    soil,
    wheat: crop(cropTexture(paintWheat, '#a5853c'), 0.09, '#cdb572'),
    stubble: crop(cropTexture(paintStubble, '#a98f50'), 0, '#cdb884'),
    shoots: crop(cropTexture(paintShoots, '#5f7d30'), 0.05),
  };
  return mats;
}

export const wheatRow = (seed: number) => rowCards(seed, 9, 0.24, 0.07);
export const stubbleRow = (seed: number) => rowCards(seed + 40, 6, 0.17, 0.06);
export const shootRow = (seed: number) => rowCards(seed + 80, 6, 0.15, 0.05);

/** A sheaf of cut wheat stood on end: crossed cards pinched at the waist by the tie. Height 1. */
export function sheaf(): BufferGeometry {
  const b = new Builder();
  const up = new Vector3(0, 1, 0);
  const levels = [[0, 0.36, 0.45], [0.5, 0.15, 0.6], [1, 0.4, 1]];
  for (let k = 0; k < 6; k++) {
    const a = (k / 6) * Math.PI;
    const i = b.pos.length / 3;
    for (const [y, w, shade] of levels) for (const s of [-1, 1]) b.vert(new Vector3(Math.cos(a) * w * s, y, Math.sin(a) * w * s), up, s < 0 ? 0 : 1, y, shade);
    b.idx.push(i, i + 1, i + 3, i, i + 3, i + 2, i + 2, i + 3, i + 5, i + 2, i + 5, i + 4);
  }
  return b.build();
}

/** The farm while it is being laid out (and under the cursor when placing it): ploughed earth and shoots. */
export function youngField(size: number): { bed: Group; shoots: Group } {
  const mt = fieldMaterials();
  const bed = new Group();
  const shoots = new Group();
  const rows: BufferGeometry[] = [];
  for (let z = 0; z < size; z++)
    for (let x = 0; x < size; x++) {
      const cx = x + 0.5 - size / 2;
      const cz = z + 0.5 - size / 2;
      const edges = (x === 0 ? Edge.West : 0) | (x === size - 1 ? Edge.East : 0) | (z === 0 ? Edge.North : 0) | (z === size - 1 ? Edge.South : 0);
      const soil = new Mesh(soilTile(edges), mt.soil);
      soil.position.set(cx, 0, cz);
      soil.receiveShadow = true;
      bed.add(soil);
      for (let k = 0; k < CUTS; k++) {
        const [rx, rz] = rowSpot(k);
        rows.push(shootRow(k + x * 3 + z * 7).scale(1, 0.2, 1).translate(cx - 0.5 + rx, 0.05, cz - 0.5 + rz));
      }
    }
  const green = new Mesh(mergeGeometries(rows)!, mt.shoots);
  green.receiveShadow = true;
  shoots.add(green);
  return { bed, shoots };
}
