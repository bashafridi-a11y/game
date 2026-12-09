// node graft.mjs skeleton.glb upper.glb lower.glb out.glb [legTint]
// Builds a foot soldier from parts of rigged civ-clone (models-realistic-cc0) figures, on one skeleton:
// - skeleton.glb: the rig and clips the result keeps (a rigged infantry model; its own skin is dropped);
// - upper.glb: the torso, arms, head and what they hold (any rig with the same bone names, a rider's too:
//   the horse's faces, and the rider's legs, are left out);
// - lower.glb: the legs (hips down).
// Each part's points are moved bone by bone onto the skeleton: turned from their bone's direction in their own
// model to its direction in the skeleton's rest pose, scaled to the skeleton's size, and hung on its joints.
// legTint (hex) multiplies the legs' colour, e.g. to turn cloth breeches into grey mail.
import { NodeIO } from '@gltf-transform/core';
import { compactPrimitive, prune } from '@gltf-transform/functions';
import { mat4, quat, vec3 } from 'gl-matrix';

const [skelFile, upperFile, lowerFile, out, legTint] = process.argv.slice(2);
const io = new NodeIO();
const T = await io.read(skelFile);
const TR = T.getRoot();
const buf = TR.listBuffers()[0];
const tSkin = TR.listSkins()[0];
const tJoints = tSkin.listJoints();
const tNames = tJoints.map((j) => j.getName());
const pos = (n) => { const m = n.getWorldMatrix(); return vec3.fromValues(m[12], m[13], m[14]); };
const Pt = Object.fromEntries(tJoints.map((j) => [j.getName(), pos(j)]));

const CHILD = {
  hips: 'spine', spine: 'chest', chest: 'neck', neck: 'head',
  'shoulder.L': 'upper_arm.L', 'upper_arm.L': 'forearm.L', 'forearm.L': 'hand.L',
  'shoulder.R': 'upper_arm.R', 'upper_arm.R': 'forearm.R', 'forearm.R': 'hand.R',
  'thigh.L': 'shin.L', 'shin.L': 'foot.L', 'thigh.R': 'shin.R', 'shin.R': 'foot.R',
};
const SAME = { head: 'neck', 'hand.L': 'forearm.L', 'hand.R': 'forearm.R', 'foot.L': 'shin.L', 'foot.R': 'shin.R' };
const LEGS = new Set(['thigh.L', 'shin.L', 'foot.L', 'thigh.R', 'shin.R', 'foot.R']);
const dir = (P, a, b) => vec3.normalize(vec3.create(), vec3.sub(vec3.create(), P[b], P[a]));
const dist = (P, a, b) => vec3.distance(P[a], P[b]);

const mesh = TR.listMeshes()[0];
for (const p of mesh.listPrimitives()) { mesh.removePrimitive(p); p.dispose(); }

/** Copies the kept faces of one source model's primitives onto the skeleton. */
async function graft(file, part, tint) {
  const D = await io.read(file);
  const R = D.getRoot();
  const joints = R.listSkins()[0].listJoints();
  const P = Object.fromEntries(joints.map((j) => [j.getName(), pos(j)]));
  // Uniform scale from the part's own span: torso (hips to neck) or legs (hips to ankle).
  const k = part === 'upper'
    ? dist(Pt, 'hips', 'neck') / dist(P, 'hips', 'neck')
    : (Pt.hips[1] - Pt['foot.L'][1]) / (P.hips[1] - P['foot.L'][1]);
  const S = {};
  for (const n of tNames) if (CHILD[n] && P[n] && P[CHILD[n]]) S[n] = quat.rotationTo(quat.create(), dir(P, n, CHILD[n]), dir(Pt, n, CHILD[n]));
  for (const n of tNames) if (!S[n]) S[n] = S[SAME[n]] ?? quat.create();
  if (part === 'upper') S.hips = quat.create();
  const map = joints.map((j) => tNames.indexOf(j.getName()));
  const isLeg = joints.map((j) => LEGS.has(j.getName()));
  const isMount = joints.map((j) => j.getName().startsWith('mount_'));
  const hipsY = P.hips[1];
  for (const prim of R.listMeshes().flatMap((m) => m.listPrimitives())) {
    const mat = prim.getMaterial();
    if (part === 'lower' && /owner/.test(mat?.getName() ?? '')) continue;
    const PA = prim.getAttribute('POSITION'), NA = prim.getAttribute('NORMAL'), UV = prim.getAttribute('TEXCOORD_0');
    const JA = prim.getAttribute('JOINTS_0'), WA = prim.getAttribute('WEIGHTS_0');
    const n = PA.getCount();
    const keep = new Uint8Array(n);
    const pos3 = new Float32Array(n * 3), nor3 = new Float32Array(n * 3), j4 = new Uint16Array(n * 4), w4 = new Float32Array(n * 4);
    const j = [0, 0, 0, 0], w = [0, 0, 0, 0], v = [0, 0, 0], nn = [0, 0, 0];
    for (let i = 0; i < n; i++) {
      JA.getElement(i, j); WA.getElement(i, w); PA.getElement(i, v); if (NA) NA.getElement(i, nn);
      let mount = 0, leg = 0, tot = 0;
      for (let c = 0; c < 4; c++) { tot += w[c]; if (isMount[j[c]]) mount += w[c]; if (isLeg[j[c]]) leg += w[c]; }
      if (part === 'upper') keep[i] = mount < 0.5 * tot && leg < 0.35 * tot && v[1] > hipsY - 0.06 ? 1 : 0;
      else keep[i] = mount < 0.5 * tot && (leg > 0.5 * tot || v[1] < hipsY - 0.02) ? 1 : 0;
      const nj = [0, 0, 0, 0], nw = [0, 0, 0, 0];
      let s = 0;
      for (let c = 0; c < 4; c++) {
        const t = map[j[c]];
        if (t >= 0 && w[c] > 0 && !(part === 'upper' && isLeg[j[c]])) { nj[c] = t; nw[c] = w[c]; s += w[c]; }
      }
      if (s <= 0) { nj[0] = tNames.indexOf('hips'); nw[0] = 1; s = 1; }
      const op = vec3.create(), on = vec3.create(), t = vec3.create();
      for (let c = 0; c < 4; c++) {
        if (!nw[c]) continue;
        nw[c] /= s;
        const b = tNames[nj[c]];
        vec3.sub(t, v, P[b]); vec3.scale(t, t, k); vec3.transformQuat(t, t, S[b]); vec3.add(t, t, Pt[b]);
        vec3.scaleAndAdd(op, op, t, nw[c]);
        vec3.transformQuat(t, nn, S[b]); vec3.scaleAndAdd(on, on, t, nw[c]);
      }
      vec3.normalize(on, on);
      pos3.set(op, i * 3); nor3.set(on, i * 3); j4.set(nj, i * 4); w4.set(nw, i * 4);
    }
    const idx = prim.getIndices().getArray();
    const kept = [];
    for (let f = 0; f < idx.length; f += 3) if (keep[idx[f]] + keep[idx[f + 1]] + keep[idx[f + 2]] >= 2) kept.push(idx[f], idx[f + 1], idx[f + 2]);
    const acc = (type, arr) => T.createAccessor().setType(type).setArray(arr).setBuffer(buf);
    const np = T.createPrimitive()
      .setAttribute('POSITION', acc('VEC3', pos3))
      .setAttribute('NORMAL', acc('VEC3', nor3))
      .setAttribute('JOINTS_0', acc('VEC4', j4))
      .setAttribute('WEIGHTS_0', acc('VEC4', w4))
      .setIndices(acc('SCALAR', new Uint32Array(kept)));
    if (UV) np.setAttribute('TEXCOORD_0', acc('VEC2', UV.getArray().slice()));
    if (mat) np.setMaterial(copyMaterial(mat, part, tint));
    compactPrimitive(np);
    mesh.addPrimitive(np);
    console.log(part, mat?.getName(), 'faces', kept.length / 3, 'of', idx.length / 3, 'scale', k.toFixed(3));
  }
}

function copyMaterial(m, part, tint) {
  const nm = T.createMaterial((/owner/.test(m.getName()) ? m.getName() : m.getName() + '-' + part))
    .setAlphaMode(m.getAlphaMode()).setAlphaCutoff(m.getAlphaCutoff()).setDoubleSided(m.getDoubleSided())
    .setMetallicFactor(m.getMetallicFactor()).setRoughnessFactor(m.getRoughnessFactor())
    .setBaseColorFactor(m.getBaseColorFactor());
  if (tint) {
    const c = [1, 3, 5].map((i) => parseInt(tint.slice(i, i + 2), 16) / 255);
    const f = m.getBaseColorFactor();
    nm.setBaseColorFactor([f[0] * c[0], f[1] * c[1], f[2] * c[2], f[3]]);
  }
  const tex = m.getBaseColorTexture();
  if (tex) nm.setBaseColorTexture(T.createTexture(tex.getName()).setImage(tex.getImage().slice()).setMimeType(tex.getMimeType()));
  return nm;
}

await graft(upperFile, 'upper');
await graft(lowerFile, 'lower', legTint);
await T.transform(prune());
await io.write(out, T);
console.log('wrote', out);
