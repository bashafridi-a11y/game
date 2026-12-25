import { BoxGeometry, BufferGeometry, IcosahedronGeometry, PlaneGeometry } from 'three';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { describe, expect, it } from 'vitest';
import { coarsen, lighter, thin } from '../src/render3d/lighten';
import { SeenLand } from '../src/render3d/seenLand';

const size = (g: BufferGeometry) => {
  g.computeBoundingBox();
  const b = g.boundingBox!;
  return [b.max.x - b.min.x, b.max.y - b.min.y, b.max.z - b.min.z];
};

describe('land under solid fog', () => {
  const W = 480;
  it('is left out of the picture, but nothing within 8 tiles of what was explored is', () => {
    const fog = new Uint8Array(W * W);
    fog[100 * W + 203] = 1;
    const seen = new SeenLand(W, W);
    seen.update(fog);
    let shown = 0;
    for (let y = 0; y < W; y += 8)
      for (let x = 0; x < W; x += 8) {
        const near = seen.near(x, y, 8);
        if (near) shown++;
        const dx = Math.max(x - 203, 203 - (x + 7), 0);
        const dy = Math.max(y - 100, 100 - (y + 7), 0);
        if (Math.max(dx, dy) <= 8) expect(near).toBe(true);
      }
    expect(shown).toBe(9);
  });

  it('opens within a few frames of being explored, and all at once when the map is revealed', () => {
    const fog = new Uint8Array(W * W);
    const seen = new SeenLand(W, W);
    seen.update(fog);
    expect(seen.near(240, 240, 24)).toBe(false);
    fog[250 * W + 250] = 2;
    for (let i = 0; i < 8; i++) seen.update(fog);
    expect(seen.near(240, 240, 24)).toBe(true);
    expect(seen.near(0, 0, 24)).toBe(false);
    seen.update(null);
    expect(seen.near(0, 0, 24)).toBe(true);
    seen.update(fog);
    expect(seen.near(0, 0, 24)).toBe(false);
  });
});

describe('lighter copies of plants and rocks', () => {
  it('a rock keeps its size with a fraction of the triangles', () => {
    const ball = mergeVertices(new IcosahedronGeometry(0.5, 8).deleteAttribute('uv').deleteAttribute('normal'));
    ball.computeVertexNormals();
    const low = coarsen(ball, 0.25);
    expect(low.index!.count).toBeLessThan(ball.index!.count / 5);
    size(low).forEach((v) => expect(v).toBeGreaterThan(0.85));
    // Closed: every edge still lies between two triangles.
    const edges = new Map<string, number>();
    const ix = low.index!.array;
    for (let i = 0; i < ix.length; i += 3) for (let k = 0; k < 3; k++) {
      const e = [ix[i + k], ix[i + ((k + 1) % 3)]].sort((a, b) => a - b).join();
      edges.set(e, (edges.get(e) ?? 0) + 1);
    }
    for (const n of edges.values()) expect(n % 2).toBe(0);
  });

  it('seams in the texture move together, so no crack opens', () => {
    const box = new BoxGeometry(1, 1, 1, 6, 6, 6); // each face has its own texture vertices
    const low = coarsen(box, 0.5);
    const p = low.getAttribute('position');
    const at = new Set<string>();
    for (let i = 0; i < p.count; i++) at.add([p.getX(i), p.getY(i), p.getZ(i)].map((v) => v.toFixed(4)).join());
    expect(p.count).toBeGreaterThan(at.size);
    size(low).forEach((v) => expect(v).toBeGreaterThan(0.8));
  });

  it('a crown keeps half its leaves, each larger, and is no smaller', () => {
    const leaves = Array.from({ length: 40 }, (_, i) => new PlaneGeometry(0.2, 0.2).translate(Math.cos(i * 2.4) * 0.5, i / 40, Math.sin(i * 2.4) * 0.5));
    const crown = mergeGeometries(leaves);
    const low = thin(crown, 2, 1.3);
    expect(low.index!.count).toBe(crown.index!.count / 2);
    const [w, h] = size(crown);
    const [lw, lh] = size(low);
    expect(lw).toBeGreaterThan(w * 0.9);
    expect(lh).toBeGreaterThan(h * 0.9);
    expect(low.getAttribute('uv').count).toBe(low.getAttribute('position').count);
  });

  it('leaves alone what is light enough', () => {
    expect(lighter('proc/grass/0', new PlaneGeometry(), 0)).toBeNull();
    expect(lighter('ph/rock_moss_set_01@2#grey', new IcosahedronGeometry(0.5, 4), 0)).not.toBeNull();
  });
});
