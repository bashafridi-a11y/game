import { type BufferGeometry, Float32BufferAttribute, type Material, Matrix4, type Mesh, MeshBasicMaterial, type Object3D, type Skeleton, SkinnedMesh, Uint16BufferAttribute } from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

/**
 * Sews what a figure wears onto its skeleton, so a crowd stays cheap to draw.
 *
 * Hats, epaulettes, plumes, sashes and plates are built as dozens of small rigid pieces hung on bones.
 * Drawn one by one, a hundred promoted riders took over 6,000 draw calls a frame and the game fell to
 * a few pictures a second. Here all pieces of one material become one skinned mesh, and the whole
 * figure gets a single `shape` mesh that casts its shadow and shows it through trees (see xray.ts).
 *
 * Pieces under a group marked `userData.loose` (things in the hands, which turn and change) stay apart.
 */

/** Name of the mesh that holds the whole figure in one piece. */
export const SHAPE = 'shape';

/** Drawn by no camera, only by the sun: `castAlone` lights it up while the shadow map is made. */
export const castOnly = new MeshBasicMaterial({ colorWrite: false, depthWrite: false });
castOnly.visible = false;

/** Let `castOnly` meshes into the shadow map (and nowhere else). Call once per renderer. */
export function castAlone(shadowMap: { render: (...args: never[]) => void }): void {
  const draw = shadowMap.render;
  shadowMap.render = (...args) => {
    castOnly.visible = true;
    try {
      draw.apply(shadowMap, args);
    } finally {
      castOnly.visible = false;
    }
  };
}

const sewn = new Map<string, BufferGeometry[]>();
const shapes = new Map<string, BufferGeometry>();

/** The bone a piece hangs on, or -1 if something between them moves by itself. */
function boneUnder(o: Object3D, sk: Skeleton): number {
  for (let p = o.parent; p; p = p.parent) {
    const i = sk.bones.indexOf(p as never);
    if (i >= 0) return i;
    if (p.name || p.userData.loose || !p.visible) return -1;
  }
  return -1;
}

/** `bone` moves the result as it moved the rigid piece. */
function toBindSpace(o: Mesh, sk: Skeleton, bone: number, bind: Matrix4): BufferGeometry {
  const m = new Matrix4();
  for (let p: Object3D = o; p !== (sk.bones[bone] as Object3D); p = p.parent!) {
    p.updateMatrix();
    m.premultiply(p.matrix);
  }
  m.premultiply(new Matrix4().multiplyMatrices(sk.boneInverses[bone], bind).invert());
  const g = plain(o.geometry, ['position', 'normal', 'uv']).applyMatrix4(m);
  const n = g.attributes.position.count;
  if (m.determinant() < 0) turnFaces(g);
  const at = new Uint16Array(n * 4);
  const w = new Float32Array(n * 4);
  for (let i = 0; i < n; i++) {
    at[i * 4] = bone;
    w[i * 4] = 1;
  }
  g.setAttribute('skinIndex', new Uint16BufferAttribute(at, 4));
  g.setAttribute('skinWeight', new Float32BufferAttribute(w, 4));
  return g;
}

/** A copy without index, with exactly the named attributes as plain floats (bone numbers as integers). */
function plain(src: BufferGeometry, names: string[]): BufferGeometry {
  const g = src.index ? src.toNonIndexed() : src.clone();
  g.morphAttributes = {};
  g.clearGroups();
  const n = g.attributes.position.count;
  for (const k of Object.keys(g.attributes)) if (!names.includes(k)) g.deleteAttribute(k);
  for (const k of names) {
    const a = g.attributes[k];
    const size = k === 'uv' ? 2 : k.startsWith('skin') ? 4 : 3;
    const out = k === 'skinIndex' ? new Uint16Array(n * size) : new Float32Array(n * size);
    if (a) for (let i = 0; i < n; i++) for (let c = 0; c < size; c++) out[i * size + c] = a.getComponent(i, c);
    g.setAttribute(k, k === 'skinIndex' ? new Uint16BufferAttribute(out, size) : new Float32BufferAttribute(out, size));
  }
  return g;
}

/** A mirrored piece has its faces inside out: swap two corners of each. */
function turnFaces(g: BufferGeometry): void {
  for (const a of Object.values(g.attributes)) {
    for (let i = 0; i + 2 < a.count; i += 3)
      for (let c = 0; c < a.itemSize; c++) {
        const t = a.getComponent(i + 1, c);
        a.setComponent(i + 1, c, a.getComponent(i + 2, c));
        a.setComponent(i + 2, c, t);
      }
  }
}

const sameSkeleton = (a: Skeleton, b: Skeleton): boolean =>
  a === b || (a.bones.length === b.bones.length && a.bones.every((x, i) => x === b.bones[i] && a.boneInverses[i].equals(b.boneInverses[i])));

/** Sew a dressed figure together. Figures with the same `key` are built alike and share their geometry. */
export function stitch(root: Object3D, key: string): void {
  const skins: SkinnedMesh[] = [];
  root.traverseVisible((o) => {
    if ((o as SkinnedMesh).isSkinnedMesh) skins.push(o as SkinnedMesh);
  });
  const body = skins[0];
  if (!body) return;
  const sk = body.skeleton;
  // Every primitive of a rig comes with its own copy of the skeleton, each sent to the graphics card every frame.
  const kin = skins.filter((s) => sameSkeleton(s.skeleton, sk) && s.bindMatrix.equals(body.bindMatrix) && s.parent === body.parent);
  for (const s of kin) {
    s.skeleton = sk;
    s.frustumCulled = false; // whole units are left out by the renderer
  }

  const by = new Map<string, Array<{ o: Mesh; bone: number }>>();
  root.traverseVisible((o) => {
    const m = o as Mesh;
    if (!m.isMesh || (m as SkinnedMesh).isSkinnedMesh || Array.isArray(m.material) || m.name || m.children.length || m.material.name === 'craft') return;
    const bone = boneUnder(m, sk);
    if (bone < 0) return;
    const list = by.get(m.material.uuid);
    if (list) list.push({ o: m, bone });
    else by.set(m.material.uuid, [{ o: m, bone }]);
  });
  let geos = sewn.get(key);
  if (!geos || geos.length !== by.size) {
    geos = [...by.values()].map((list) => mergeGeometries(list.map((p) => toBindSpace(p.o, sk, p.bone, body.bindMatrix)))!);
    sewn.set(key, geos);
  }
  const like = (g: BufferGeometry, m: Material): SkinnedMesh => {
    const s = new SkinnedMesh(g, m);
    s.receiveShadow = true;
    s.frustumCulled = false;
    s.position.copy(body.position);
    s.quaternion.copy(body.quaternion);
    s.scale.copy(body.scale);
    s.bindMode = body.bindMode;
    body.parent!.add(s);
    s.bind(sk, body.bindMatrix);
    return s;
  };
  let i = 0;
  for (const list of by.values()) {
    kin.push(like(geos[i++], list[0].o.material as Material));
    for (const { o } of list) {
      let p: Object3D = o;
      // Empty holders would still be moved every frame.
      while (p.parent && p.parent.children.length === 1 && !p.parent.name && !p.parent.userData.loose && !(sk.bones as Object3D[]).includes(p.parent)) p = p.parent;
      p.removeFromParent();
    }
  }

  let shape = shapes.get(key);
  if (!shape) shapes.set(key, (shape = mergeGeometries(kin.map((s) => plain(s.geometry, ['position', 'normal', 'skinIndex', 'skinWeight'])))!));
  for (const s of kin) {
    s.castShadow = false;
    s.userData.shaped = true;
  }
  const whole = like(shape, castOnly);
  whole.name = SHAPE;
  whole.castShadow = true;
  whole.receiveShadow = false;
}
