// node graft.mjs recipe.json out.glb
// Builds a foot soldier from parts of rigged civ-clone (models-realistic-cc0) figures, on one skeleton.
// recipe.json:
// {
//   "skeleton": "inf-warrior.glb",            // the rig and clips the result keeps (its own skin is dropped)
//   "parts": [{
//     "file": "crusader.glb",                 // any rig with the same bone names, a rider's too (horse faces are left out)
//     "bones": ["hips", "spine", ...],        // the part: points whose strongest bone is one of these
//     "hips": [-0.06, 9],                     // optional: points on the hips kept only within this height of the hips joint
//     "drop": { "hand.R": 0.12 },             // optional: points of that bone farther than this from the bone (a held sword)
//     "scale": "torso" | "legs",              // fit the part's torso (hips to neck) or legs (hips to ankle) to the skeleton's
//     "tint": "#95a3c8",                      // optional: multiplies the part's colour
//     "owner": false,                         // optional: leave out the part's owner-colour overlay
//     "mount": true                           // instead of bones: the horse (points on its mount_ bones; "scale": "mount")
//   }]
// }
// Each part's points are moved bone by bone onto the skeleton: turned from their bone's direction in their own
// model to its direction in the skeleton's rest pose, scaled, and hung on its joints.
// Paths in the recipe are relative to the recipe file.
import { NodeIO } from '@gltf-transform/core';
import { compactPrimitive, prune } from '@gltf-transform/functions';
import { quat, vec3 } from 'gl-matrix';
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';

const [recipeFile, out] = process.argv.slice(2);
const recipe = JSON.parse(readFileSync(recipeFile, 'utf8'));
const at = (f) => resolve(dirname(recipeFile), f);
const io = new NodeIO();
const T = await io.read(at(recipe.skeleton));
const TR = T.getRoot();
const buf = TR.listBuffers()[0];
const tJoints = TR.listSkins()[0].listJoints();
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
const dir = (P, a, b) => vec3.normalize(vec3.create(), vec3.sub(vec3.create(), P[b], P[a]));
const dist = (P, a, b) => vec3.distance(P[a], P[b]);
/** Distance from a point to the segment a-b (a bone from its joint to its child's). */
function segDist(v, a, b) {
  const ab = vec3.sub(vec3.create(), b, a), av = vec3.sub(vec3.create(), v, a);
  const l = vec3.dot(ab, ab);
  const t = l > 0 ? Math.max(0, Math.min(1, vec3.dot(av, ab) / l)) : 0;
  return vec3.distance(v, vec3.scaleAndAdd(vec3.create(), a, ab, t));
}

const mesh = TR.listMeshes()[0];
for (const p of mesh.listPrimitives()) { mesh.removePrimitive(p); p.dispose(); }

async function graft(part) {
  const D = await io.read(at(part.file));
  const R = D.getRoot();
  const joints = R.listSkins()[0].listJoints();
  const P = Object.fromEntries(joints.map((j) => [j.getName(), pos(j)]));
  const k = part.scale === 'legs' ? (Pt.hips[1] - Pt['foot.L'][1]) / (P.hips[1] - P['foot.L'][1])
    : part.scale === 'mount' ? dist(Pt, 'mount_hips', 'mount_head') / dist(P, 'mount_hips', 'mount_head')
    : dist(Pt, 'hips', 'neck') / dist(P, 'hips', 'neck');
  const S = {};
  for (const n of tNames) if (CHILD[n] && P[n] && P[CHILD[n]]) S[n] = quat.rotationTo(quat.create(), dir(P, n, CHILD[n]), dir(Pt, n, CHILD[n]));
  for (const n of tNames) if (!S[n]) S[n] = S[SAME[n]] ?? quat.create();
  if (part.scale !== 'legs') S.hips = quat.create();
  const want = new Set(part.bones);
  const jn = joints.map((j) => j.getName());
  const map = jn.map((n) => tNames.indexOf(n));
  const isMount = jn.map((n) => n.startsWith('mount_'));
  const [hipsLo, hipsHi] = part.hips ?? [-9, 9];
  for (const prim of R.listMeshes().flatMap((m) => m.listPrimitives())) {
    const mat = prim.getMaterial();
    if (part.owner === false && /owner/.test(mat?.getName() ?? '')) continue;
    const PA = prim.getAttribute('POSITION'), NA = prim.getAttribute('NORMAL'), UV = prim.getAttribute('TEXCOORD_0');
    const JA = prim.getAttribute('JOINTS_0'), WA = prim.getAttribute('WEIGHTS_0');
    const n = PA.getCount();
    const keep = new Uint8Array(n);
    const pos3 = new Float32Array(n * 3), nor3 = new Float32Array(n * 3), j4 = new Uint16Array(n * 4), w4 = new Float32Array(n * 4);
    const j = [0, 0, 0, 0], w = [0, 0, 0, 0], v = [0, 0, 0], nn = [0, 0, 0];
    for (let i = 0; i < n; i++) {
      JA.getElement(i, j); WA.getElement(i, w); PA.getElement(i, v); if (NA) NA.getElement(i, nn);
      let mount = 0, tot = 0, best = -1, bw = -1;
      for (let c = 0; c < 4; c++) {
        tot += w[c];
        if (isMount[j[c]]) mount += w[c];
        else if (w[c] > bw) { bw = w[c]; best = j[c]; }
      }
      const bone = best >= 0 ? jn[best] : '';
      let ok = part.mount ? mount >= 0.5 * tot : mount < 0.5 * tot && want.has(bone);
      if (ok && bone === 'hips') ok = v[1] > P.hips[1] + hipsLo && v[1] < P.hips[1] + hipsHi;
      if (ok && part.drop?.[bone] !== undefined) ok = segDist(v, P[bone], CHILD[bone] ? P[CHILD[bone]] : P[bone]) <= part.drop[bone];
      keep[i] = ok ? 1 : 0;
      // Weights on the skeleton's bones, renormalised.
      const nj = [0, 0, 0, 0], nw = [0, 0, 0, 0];
      let s = 0;
      for (let c = 0; c < 4; c++) {
        const t = map[j[c]];
        if (t >= 0 && w[c] > 0) { nj[c] = t; nw[c] = w[c]; s += w[c]; }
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
    if (!kept.length) continue;
    const acc = (type, arr) => T.createAccessor().setType(type).setArray(arr).setBuffer(buf);
    const np = T.createPrimitive()
      .setAttribute('POSITION', acc('VEC3', pos3))
      .setAttribute('NORMAL', acc('VEC3', nor3))
      .setAttribute('JOINTS_0', acc('VEC4', j4))
      .setAttribute('WEIGHTS_0', acc('VEC4', w4))
      .setIndices(acc('SCALAR', new Uint32Array(kept)));
    if (UV) np.setAttribute('TEXCOORD_0', acc('VEC2', UV.getArray().slice()));
    if (mat) np.setMaterial(copyMaterial(mat, part));
    compactPrimitive(np);
    mesh.addPrimitive(np);
    console.log(part.file, mat?.getName(), 'faces', kept.length / 3, 'of', idx.length / 3, 'scale', k.toFixed(3));
  }
}

const texCache = new Map();
function copyMaterial(m, part) {
  const tag = part.file.replace(/^.*\//, '').replace(/\.glb$/, '');
  const nm = T.createMaterial(/owner/.test(m.getName()) ? `${m.getName()}-${tag}` : `${m.getName()}-${tag}`)
    .setAlphaMode(m.getAlphaMode()).setAlphaCutoff(m.getAlphaCutoff()).setDoubleSided(m.getDoubleSided())
    .setMetallicFactor(m.getMetallicFactor()).setRoughnessFactor(m.getRoughnessFactor())
    .setBaseColorFactor(m.getBaseColorFactor());
  if (part.tint) {
    const c = [1, 3, 5].map((i) => parseInt(part.tint.slice(i, i + 2), 16) / 255);
    const f = m.getBaseColorFactor();
    nm.setBaseColorFactor([f[0] * c[0], f[1] * c[1], f[2] * c[2], f[3]]);
  }
  const tex = m.getBaseColorTexture();
  if (tex) {
    const key = `${tag}/${tex.getName()}`;
    if (!texCache.has(key)) texCache.set(key, T.createTexture(`${tex.getName()}-${tag}`).setImage(tex.getImage().slice()).setMimeType(tex.getMimeType()));
    nm.setBaseColorTexture(texCache.get(key));
  }
  return nm;
}

for (const part of recipe.parts) await graft(part);
await T.transform(prune());
await io.write(out, T);
console.log('wrote', out);
