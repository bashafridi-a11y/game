import { Bone, BoxGeometry, BufferGeometry, Float32BufferAttribute, Group, Mesh, MeshBasicMaterial, MeshStandardMaterial, type Object3D, Skeleton, SkinnedMesh, Uint16BufferAttribute, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { SHAPE, castAlone, castOnly, stitch } from '../src/render3d/stitch';
import { Xray } from '../src/render3d/xray';

const brass = new MeshStandardMaterial();
const plume = new MeshStandardMaterial();

/** A body on two bones, with badges on the upper one and a sword in a hand that turns by itself. */
function figure() {
  const root = new Group();
  root.scale.setScalar(0.5);
  root.position.set(3, 1, 2);
  const hips = new Bone();
  const head = new Bone();
  head.position.set(0, 1.5, 0);
  hips.add(head);
  const geo = new BufferGeometry();
  geo.setAttribute('position', new Float32BufferAttribute([0, 0, 0, 1, 0, 0, 0, 1, 0], 3));
  geo.setAttribute('normal', new Float32BufferAttribute([0, 0, 1, 0, 0, 1, 0, 0, 1], 3));
  geo.setAttribute('skinIndex', new Uint16BufferAttribute(new Array(12).fill(0), 4));
  geo.setAttribute('skinWeight', new Float32BufferAttribute([1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0], 4));
  const body = new SkinnedMesh(geo, new MeshStandardMaterial());
  const legs = new SkinnedMesh(geo, new MeshStandardMaterial());
  root.add(hips, body, legs);
  root.updateMatrixWorld(true);
  // Loaded models carry one copy of the skeleton per part.
  body.bind(new Skeleton([hips, head]));
  legs.bind(new Skeleton([hips, head]));
  const badges: Mesh[] = [];
  for (let i = 0; i < 6; i++) {
    const m = new Mesh(new BoxGeometry(0.1, 0.2, 0.3), i % 2 ? brass : plume);
    m.position.set(i * 0.2, 0.3, -0.1);
    m.rotation.set(0.3 * i, 0.2, 0);
    if (i === 3) m.scale.x = -1;
    const holder = new Group();
    holder.position.y = 0.1;
    holder.add(m);
    head.add(holder);
    badges.push(m);
  }
  const hand = new Group();
  hand.userData.loose = true;
  hand.add(new Mesh(new BoxGeometry(), brass));
  head.add(hand);
  return { root, hips, head, body, legs, badges };
}
const pose = (f: ReturnType<typeof figure>) => {
  f.hips.rotation.y = 0.7;
  f.head.position.y = 1.8;
  f.head.rotation.set(0.4, -0.3, 0.9);
  f.root.updateMatrixWorld(true);
};
const meshes = (o: Object3D) => {
  const out: Mesh[] = [];
  o.traverse((x) => (x as Mesh).isMesh && out.push(x as Mesh));
  return out;
};
const corners = (m: Mesh) => {
  const g = m.geometry.index ? m.geometry.toNonIndexed() : m.geometry;
  return Array.from({ length: g.attributes.position.count }, (_, i) => {
    const v = new Vector3().fromBufferAttribute(g.attributes.position, i);
    if ((m as SkinnedMesh).isSkinnedMesh) (m as SkinnedMesh).applyBoneTransform(i, v);
    return v.applyMatrix4(m.matrixWorld);
  });
};

describe('gear sewn onto a figure', () => {
  it('moves with the bones exactly as the loose pieces did', () => {
    const a = figure();
    pose(a);
    const before = a.badges.filter((m) => m.material === brass).flatMap(corners);
    const b = figure();
    stitch(b.root, 'moves');
    pose(b);
    const after = meshes(b.root).filter((m) => m.material === brass && (m as SkinnedMesh).isSkinnedMesh).flatMap(corners);
    expect(after.length).toBe(before.length);
    // (a mirrored piece lists its corners in another order).
    for (const p of before) expect(Math.min(...after.map((q) => q.distanceTo(p)))).toBeLessThan(1e-5);
  });

  it('leaves one mesh per material, one skeleton, one shadow, and the hand free', () => {
    const f = figure();
    expect(meshes(f.root).length).toBe(9);
    stitch(f.root, 'count');
    const all = meshes(f.root);
    // Body, legs, two materials of badges, the whole shape, and the sword.
    expect(all.length).toBe(6);
    const skinned = all.filter((m) => (m as SkinnedMesh).isSkinnedMesh) as SkinnedMesh[];
    expect(new Set(skinned.map((m) => m.skeleton)).size).toBe(1);
    expect(skinned.filter((m) => m.castShadow).map((m) => m.name)).toEqual([SHAPE]);
    const shape = skinned.find((m) => m.name === SHAPE)!;
    expect(shape.geometry.attributes.position.count).toBe(3 + 3 + 6 * 36);
    expect(all.filter((m) => !(m as SkinnedMesh).isSkinnedMesh).length).toBe(1);
  });

  it('shares its shape among figures built alike', () => {
    const [a, b] = [figure(), figure()];
    stitch(a.root, 'alike');
    stitch(b.root, 'alike');
    const shape = (o: Object3D) => o.getObjectByName(SHAPE) as Mesh;
    expect(shape(a.root).geometry).toBe(shape(b.root).geometry);
  });

  it('is drawn whole only for the shadow, or when scenery hides the figure', () => {
    const f = figure();
    stitch(f.root, 'hidden');
    const x = new Xray(f.root, '#2f6fd6');
    const shape = f.root.getObjectByName(SHAPE) as Mesh;
    expect(shape.material).toBe(castOnly);
    expect(castOnly.visible).toBe(false);
    let lit = false;
    const map = { render: () => void (lit = castOnly.visible) };
    castAlone(map);
    map.render();
    expect([lit, castOnly.visible]).toEqual([true, false]);
    const n = meshes(f.root).length;
    x.show(true);
    expect((shape.material as MeshBasicMaterial).visible).toBe(true);
    expect(meshes(f.root).length).toBe(n + 1); // only what is in the hand needs a twin of its own
    x.show(false);
    expect(shape.material).toBe(castOnly);
  });
});
