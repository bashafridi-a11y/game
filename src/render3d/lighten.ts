import { BufferAttribute, BufferGeometry } from 'three';

/**
 * Lighter copies of what is planted on the land. From a distance a scanned pebble of a thousand triangles
 * covers a few pixels, and a wide view of a large map holds thousands of them: these copies are drawn
 * there instead, and stand in for shadows at any distance. Pure, so it is unit tested.
 */

/** Which vertices hang together, as the number of a member of their group. */
function joined(geo: BufferGeometry, weld: boolean): Int32Array {
  const pos = geo.getAttribute('position');
  const of = Int32Array.from({ length: pos.count }, (_, i) => i);
  const top = (i: number) => {
    while (of[i] !== i) i = of[i] = of[of[i]];
    return i;
  };
  if (weld) {
    const at = new Map<string, number>();
    for (let i = 0; i < pos.count; i++) {
      const k = `${pos.getX(i).toFixed(5)},${pos.getY(i).toFixed(5)},${pos.getZ(i).toFixed(5)}`;
      const j = at.get(k);
      if (j === undefined) at.set(k, i);
      else of[top(i)] = top(j);
    }
  }
  const v = corners(geo);
  for (let i = 0; i < v.length; i += 3) {
    of[top(v[i])] = top(v[i + 1]);
    of[top(v[i])] = top(v[i + 2]);
  }
  return of.map((_, i) => top(i));
}

/** The vertex at each corner of each triangle. */
function corners(geo: BufferGeometry): ArrayLike<number> {
  return geo.index ? geo.index.array : Array.from({ length: geo.getAttribute('position').count }, (_, i) => i);
}

/**
 * Merge the vertices of each piece that share a cell of `cell` units, and drop the triangles that
 * vanish. Seams in the texture stay seams, without cracks: both sides move to the same place.
 */
export function coarsen(geo: BufferGeometry, cell: number): BufferGeometry {
  const pos = geo.getAttribute('position');
  const piece = joined(geo, true);
  const side = geo.getAttribute('uv') ? joined(geo, false) : piece;
  const places = new Map<string, number>();
  const verts = new Map<string, number>();
  const placeOf = new Int32Array(pos.count);
  const vertOf = new Int32Array(pos.count);
  const placeOfVert: number[] = [];
  for (let i = 0; i < pos.count; i++) {
    const at = `${piece[i]},${Math.round(pos.getX(i) / cell)},${Math.round(pos.getY(i) / cell)},${Math.round(pos.getZ(i) / cell)}`;
    if (!places.has(at)) places.set(at, places.size);
    const p = (placeOf[i] = places.get(at)!);
    const key = `${p},${side[i]}`;
    if (!verts.has(key)) {
      verts.set(key, verts.size);
      placeOfVert.push(p);
    }
    vertOf[i] = verts.get(key)!;
  }
  const index: number[] = [];
  const had = new Set<string>();
  const v = corners(geo);
  for (let i = 0; i < v.length; i += 3) {
    const [a, b, c] = [v[i], v[i + 1], v[i + 2]];
    const p = [placeOf[a], placeOf[b], placeOf[c]];
    if (p[0] === p[1] || p[1] === p[2] || p[2] === p[0]) continue;
    // Folded leaves end up with the same triangle twice.
    const k = p.sort((m, n) => m - n).join();
    if (had.has(k)) continue;
    had.add(k);
    index.push(vertOf[a], vertOf[b], vertOf[c]);
  }
  const out = new BufferGeometry();
  for (const name of Object.keys(geo.attributes)) {
    const src = geo.getAttribute(name);
    const n = src.itemSize;
    const into = name === 'position' ? placeOf : vertOf;
    const sum = new Float32Array((name === 'position' ? places.size : verts.size) * n);
    const count = new Float32Array(sum.length / n);
    for (let i = 0; i < src.count; i++) {
      count[into[i]]++;
      for (let k = 0; k < n; k++) sum[into[i] * n + k] += src.getComponent(i, k);
    }
    for (let i = 0; i < count.length; i++) for (let k = 0; k < n; k++) sum[i * n + k] /= count[i];
    const val = name === 'position' ? Float32Array.from({ length: verts.size * n }, (_, i) => sum[placeOfVert[Math.floor(i / n)] * n + (i % n)]) : sum;
    if (name === 'normal')
      for (let i = 0; i < val.length; i += 3) {
        const len = Math.hypot(val[i], val[i + 1], val[i + 2]);
        if (len > 1e-6) for (let k = 0; k < 3; k++) val[i + k] /= len;
        else val[i + 1] = 1;
      }
    out.setAttribute(name, new BufferAttribute(val, n));
  }
  out.setIndex(index);
  return out;
}

/** Keep one leaf card in every `of`, each larger by `grow`, so the crown stays as full. */
export function thin(geo: BufferGeometry, of: number, grow: number): BufferGeometry {
  const piece = joined(geo, true);
  const order = new Map<number, number>();
  for (const p of piece) if (!order.has(p)) order.set(p, order.size);
  const keep: number[] = [];
  const to = new Int32Array(piece.length).fill(-1);
  piece.forEach((p, i) => {
    if (order.get(p)! % of) return;
    to[i] = keep.length;
    keep.push(i);
  });
  const out = new BufferGeometry();
  for (const name of Object.keys(geo.attributes)) {
    const src = geo.getAttribute(name);
    const val = new Float32Array(keep.length * src.itemSize);
    keep.forEach((i, j) => {
      for (let k = 0; k < src.itemSize; k++) val[j * src.itemSize + k] = src.getComponent(i, k);
    });
    out.setAttribute(name, new BufferAttribute(val, src.itemSize));
  }
  const pos = out.getAttribute('position');
  const mid = new Map<number, [number, number, number, number]>();
  keep.forEach((i, j) => {
    const m = mid.get(piece[i]) ?? [0, 0, 0, 0];
    mid.set(piece[i], [m[0] + pos.getX(j), m[1] + pos.getY(j), m[2] + pos.getZ(j), m[3] + 1]);
  });
  keep.forEach((i, j) => {
    const [x, y, z, n] = mid.get(piece[i])!;
    const wide = (v: number, c: number) => c / n + (v - c / n) * grow;
    pos.setXYZ(j, wide(pos.getX(j), x), wide(pos.getY(j), y), wide(pos.getZ(j), z));
  });
  const index: number[] = [];
  const v = corners(geo);
  for (let i = 0; i < v.length; i += 3) if (to[v[i]] >= 0) index.push(to[v[i]], to[v[i + 1]], to[v[i + 2]]);
  out.setIndex(index);
  return out;
}

/** How each model is lightened (geometry is one unit tall). What is not listed is light enough. */
const WAYS: Array<[RegExp, (g: BufferGeometry, part: number) => BufferGeometry | null]> = [
  [/^proc\/(broad|pine|snowpine|snowbroad)\//, (g, part) => (part ? thin(g, 2, 1.3) : null)],
  [/^proc\/(gold|stone)\//, (g, part) => (part ? null : coarsen(g, 0.14))],
  [/^ph\/rock_moss_set/, (g) => coarsen(g, 0.3)],
  [/^ph\/shrub/, (g) => coarsen(g, 0.2)],
  [/^ph\/fern/, (g) => coarsen(g, 0.3)],
  [/^ph\/grass_medium/, (g) => coarsen(g, 0.25)],
];

/** The lighter copy of one part of a model, or null when it has none. */
export function lighter(model: string, geo: BufferGeometry, part: number): BufferGeometry | null {
  const way = WAYS.find(([name]) => name.test(model));
  const out = way?.[1](geo, part) ?? null;
  return out && out.index!.count ? out : null;
}
