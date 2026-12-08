import { NodeIO } from '@gltf-transform/core';
const io = new NodeIO();
for (const f of process.argv.slice(2)) {
  const d = await io.read(f); const r = d.getRoot();
  for (const a of r.listAccessors()) if (a.listParents().every((p) => p.propertyType === 'Root')) a.dispose();
  await io.write(f, d);
}
