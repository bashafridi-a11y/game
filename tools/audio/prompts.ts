// Prints one TTS prompt per voice group and band: every line, split by pauses.
// The builder (split.py) cuts the returned take at the silences, in this order.
import { allClips } from '../../src/audio/lines.ts';
const groups = new Map<string, { voice: string; texts: string[]; paths: string[] }>();
for (const c of allClips()) {
  const key = `${c.group}/${c.path.split('/')[3]}`;
  const g = groups.get(key) ?? { voice: c.group, texts: [], paths: [] };
  g.texts.push(c.text); g.paths.push(c.path); groups.set(key, g);
}
const out: Record<string, { group: string; prompt: string; paths: string[] }> = {};
for (const [key, g] of groups) out[key] = { group: g.voice, prompt: g.texts.join(' <break time="1.2s" /> '), paths: g.paths };
console.log(JSON.stringify(out, null, 1));
