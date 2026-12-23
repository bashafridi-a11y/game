import { type BufferGeometry, Data3DTexture, LinearFilter, RGFormat, Vector3 } from 'three';

/**
 * How full the space in and around a craft is, as a small 3D texture. The craft material
 * (craftKit.ts) reads it to darken corners and undersides and to wear the outer edges, which
 * per-vertex shading cannot do on big flat plates.
 */
export interface Shade {
  id: number;
  /** r: fill close by, g: fill further out. */
  tex: Data3DTexture;
  min: Vector3;
  size: Vector3;
  /** Edge of one cell in metres. */
  cell: number;
  /** Stands on the ground at y = 0. */
  ground: boolean;
}

const LONGEST = 56;
let ids = 0;

/** Average with both neighbours along one axis, `times` over. */
function blur(a: Float32Array<ArrayBuffer>, [nx, ny, nz]: number[], times: number): Float32Array<ArrayBuffer> {
  let src = a;
  let out = new Float32Array(a.length);
  for (let t = 0; t < times; t++) for (const [step, n] of [[1, nx], [nx, ny], [nx * ny, nz]]) {
    const run = step * n;
    for (let base = 0; base < src.length; base += run) for (let k = 0; k < run; k++) {
      const i = base + k;
      out[i] = src[i] * 0.5 + (k >= step ? src[i - step] : 0) * 0.25 + (k < run - step ? src[i + step] : 0) * 0.25;
    }
    // The input of the first pass belongs to the caller.
    const spare = src === a ? new Float32Array(a.length) : src;
    src = out;
    out = spare;
  }
  return src;
}

/** Measure a merged, non-indexed geometry. */
export function shadeOf(geo: BufferGeometry, ground = true): Shade {
  geo.computeBoundingBox();
  const box = geo.boundingBox!;
  const span = box.getSize(new Vector3());
  const cell = Math.max(0.05, Math.max(span.x, span.y, span.z) / LONGEST);
  const pad = 4;
  const n = [span.x, span.y, span.z].map((d) => Math.ceil(d / cell) + pad * 2);
  const min = box.min.clone().subScalar(pad * cell);
  const [nx, ny, nz] = n;
  const solid = new Float32Array(nx * ny * nz);
  const p = geo.attributes.position.array;
  // Mark the cells the skin runs through.
  for (let i = 0; i < p.length; i += 9) {
    const long = Math.max(
      Math.hypot(p[i + 3] - p[i], p[i + 4] - p[i + 1], p[i + 5] - p[i + 2]),
      Math.hypot(p[i + 6] - p[i], p[i + 7] - p[i + 1], p[i + 8] - p[i + 2]),
      Math.hypot(p[i + 6] - p[i + 3], p[i + 7] - p[i + 4], p[i + 8] - p[i + 5]),
    );
    const k = Math.max(1, Math.ceil(long / (cell * 0.7)));
    for (let a = 0; a <= k; a++) for (let b = 0; a + b <= k; b++) {
      const u = a / k;
      const v = b / k;
      const w = 1 - u - v;
      const x = Math.floor((p[i] * w + p[i + 3] * u + p[i + 6] * v - min.x) / cell);
      const y = Math.floor((p[i + 1] * w + p[i + 4] * u + p[i + 7] * v - min.y) / cell);
      const z = Math.floor((p[i + 2] * w + p[i + 5] * u + p[i + 8] * v - min.z) / cell);
      solid[x + nx * (y + ny * z)] = 1;
    }
  }
  // Fill what the outside air cannot reach.
  const air = new Uint8Array(solid.length);
  const todo = [0];
  air[0] = 1;
  const steps = [1, -1, nx, -nx, nx * ny, -nx * ny];
  while (todo.length) {
    const i = todo.pop()!;
    const x = i % nx;
    for (let d = 0; d < 6; d++) {
      if ((d === 0 && x === nx - 1) || (d === 1 && x === 0)) continue;
      const y = Math.floor(i / nx) % ny;
      if ((d === 2 && y === ny - 1) || (d === 3 && y === 0)) continue;
      const j = i + steps[d];
      if (j < 0 || j >= air.length || air[j] || solid[j]) continue;
      air[j] = 1;
      todo.push(j);
    }
  }
  for (let i = 0; i < solid.length; i++) if (!air[i]) solid[i] = 1;
  const close = blur(solid, n, 1);
  const wide = blur(close, n, 5);
  const data = new Uint8Array(solid.length * 2);
  for (let i = 0; i < solid.length; i++) {
    data[i * 2] = close[i] * 255;
    data[i * 2 + 1] = wide[i] * 255;
  }
  const tex = new Data3DTexture(data, nx, ny, nz);
  tex.format = RGFormat;
  tex.minFilter = tex.magFilter = LinearFilter;
  tex.unpackAlignment = 1;
  tex.needsUpdate = true;
  return { id: ++ids, tex, min, size: new Vector3(nx, ny, nz).multiplyScalar(cell), cell, ground };
}
