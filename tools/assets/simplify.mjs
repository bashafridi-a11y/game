// Trims scanned rocks, stumps and barrels to the detail they can show: they are 10-60 px tall on
// screen, but arrive with thousands of triangles each and are drawn by the hundred.
// The error bound (share of the model's size) keeps the outline within a pixel at the closest zoom.
// Needs: @gltf-transform/core @gltf-transform/extensions @gltf-transform/functions meshoptimizer
// Usage: node simplify.mjs <ratio> <error> <file.glb>...
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { prune, simplify, weld } from '@gltf-transform/functions';
import { MeshoptSimplifier } from 'meshoptimizer';

const [ratio, error, ...files] = process.argv.slice(2);
await MeshoptSimplifier.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
const count = (doc) => doc.getRoot().listMeshes().flatMap((m) => m.listPrimitives()).reduce((n, p) => n + p.getIndices().getCount() / 3, 0);
for (const f of files) {
  const doc = await io.read(f);
  const before = count(doc);
  await doc.transform(weld(), simplify({ simplifier: MeshoptSimplifier, ratio: Number(ratio), error: Number(error) }), prune());
  await io.write(f, doc);
  console.log(`${f}: ${before} -> ${count(doc)} triangles`);
}
