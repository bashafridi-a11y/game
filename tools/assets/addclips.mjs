// node addclips.mjs target.glb donor.glb out.glb clip,clip prefix
// Copies the donor's named clips onto the target, keeping only channels whose node name starts with prefix
// and exists in the target (matched by name).
import { NodeIO } from '@gltf-transform/core';
const [tgt, donor, out, clips, prefix] = process.argv.slice(2);
const io = new NodeIO();
const T = await io.read(tgt), D = await io.read(donor);
const byName = new Map(T.getRoot().listNodes().map((n) => [n.getName(), n]));
const buf = T.getRoot().listBuffers()[0];
const want = new Set(clips.split(','));
for (const a of D.getRoot().listAnimations()) {
  if (!want.has('*') && !want.has(a.getName())) continue;
  if (T.getRoot().listAnimations().some((x) => x.getName() === a.getName())) continue;
  const na = T.createAnimation(a.getName());
  let n = 0;
  for (const c of a.listChannels()) {
    const name = c.getTargetNode()?.getName() ?? '';
    if (!name.startsWith(prefix) || !byName.has(name)) continue;
    const s = c.getSampler();
    const cp = (acc) => T.createAccessor().setType(acc.getType()).setArray(acc.getArray().slice()).setBuffer(buf);
    const ns = T.createAnimationSampler().setInput(cp(s.getInput())).setOutput(cp(s.getOutput())).setInterpolation(s.getInterpolation());
    na.addSampler(ns).addChannel(T.createAnimationChannel().setTargetNode(byName.get(name)).setTargetPath(c.getTargetPath()).setSampler(ns));
    n++;
  }
  console.log(a.getName(), n, 'channels');
}
await io.write(out, T);
