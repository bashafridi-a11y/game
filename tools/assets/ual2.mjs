import { NodeIO } from '@gltf-transform/core';
import { prune, dedup, resample } from '@gltf-transform/functions';
// node ual2.mjs src out keepCsv dropMesh(0|1) translationScale
const [src, out, keepCsv, dropMesh, tscale] = process.argv.slice(2);
const keep = new Set(keepCsv.split(','));
const io = new NodeIO();
const doc = await io.read(src);
const root = doc.getRoot();
for (const a of root.listAnimations()) {
  a.setName(a.getName().replace(/^Rig\|/, ''));
  if (!keep.has(a.getName())) { a.dispose(); continue; }
  for (const c of a.listChannels()) {
    const n = c.getTargetNode()?.getName() ?? '';
    const path = c.getTargetPath();
    if (/index|middle|pinky|ring|thumb|ball|leaf/.test(n) || path === 'scale' || (path === 'translation' && n !== 'pelvis')) { c.getSampler().dispose(); c.dispose(); continue; }
    if (path === 'translation' && Number(tscale) !== 1) {
      const acc = c.getSampler().getOutput();
      const arr = acc.getArray().slice();
      for (let i = 0; i < arr.length; i++) arr[i] *= Number(tscale);
      acc.setArray(arr);
    }
  }
}
if (dropMesh === '1') {
  for (const n of root.listNodes()) if (n.getMesh()) { n.getMesh().dispose(); n.setSkin(null); }
  for (const s of root.listSkins()) s.dispose();
}
await doc.transform(resample({ tolerance: 0.002 }), prune(), dedup());
for (const a of root.listAccessors()) if (a.listParents().every((p) => p.propertyType === 'Root')) a.dispose();
await io.write(out, doc);
console.log(out, root.listAnimations().map((a) => a.getName()).join(','));
