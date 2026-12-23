import type { Group } from 'three';
import { Craft, type Paint, type V } from './craftKit';
import {
  Hull, anchor, boat, cask, chest, coil, ensign, gunPort, lerp3, mast, mix, netHeap, oars, sail, sailor, sheet, shrouds, squareSail, stay, steeringOar, steps, streamer, yard,
} from './shipKit';

/** Ships of oar and sail, Stone Age to Gunpowder Era, built with shipKit.ts. */

const afloat = () => new Craft(0, { afloat: true, ink: 1.1 });
const STRIPES: Paint[] = ['sail', 'ownerCloth', 'sail', 'ownerCloth', 'sail', 'ownerCloth', 'sail'];

/** Cooking-pot sized clay jar, lashed upright. */
function jar(c: Craft, x: number, y: number, z: number, h: number): void {
  c.turn('bronze', x, y, z, [[0, h * 0.1], [h * 0.35, h * 0.3], [h * 0.62, h * 0.3], [h * 0.82, h * 0.1], [h * 0.96, h * 0.13], [h, h * 0.13], [h, 0]], 'y', 12);
}

function fish(c: Craft, x: number, y: number, z: number, len: number, yaw: number): void {
  c.within(x, y, z, { yaw }, () => {
    c.ball('silver', 0, 0, 0, len * 0.1, len * 0.16, len * 0.4);
    c.beam('greyLight', [0, 0, -len * 0.32], [0, 0, -len * 0.55], len * 0.03, len * 0.26);
  });
}

/** Basket heaped with the catch. */
function catchBasket(c: Craft, x: number, y: number, z: number, r: number): void {
  c.turn('rope', x, y, z, [[0, 0], [0, r * 0.75], [r * 0.9, r], [r * 0.9, r * 0.85], [r * 0.7, 0]], 'y', 14);
  for (const k of [0.25, 0.55, 0.88]) c.ring('leather', x, y + r * k, z, r * (0.8 + k * 0.23), r * 0.05, 'y', 14);
  for (let i = 0; i < 6; i++) fish(c, x + Math.cos(i * 1.9) * r * 0.4, y + r * (0.85 + (i % 3) * 0.12), z + Math.sin(i * 1.9) * r * 0.4, r * 1.2, i * 1.1);
}

/** The watching eye painted either side of an ancient bow. */
function eyes(c: Craft, h: Hull, u: number, y: number, r: number): void {
  for (const s of [1, -1]) for (const [p, k, o] of [['white', 1, 0.05], ['owner', 0.66, 0.08], ['dark', 0.34, 0.11]] as Array<[Paint, number, number]>) {
    sheet(c, p, (a, t) => h.at(u + (Math.cos(a) * r * k * t * 1.5) / (h.l.len / 2), y + Math.sin(a) * r * k * t, s, o + (p === 'white' ? 0 : 0.01)), steps(0, Math.PI * 2, 14), [0.02, 1]);
  }
}

/** Round shields hung along the rail, owner's colour and hide in turn. */
function shields(c: Craft, h: Hull, a: number, b: number, n: number, r: number, drop = 0.25): void {
  for (const s of [1, -1]) steps(a, b, n - 1).forEach((u, i) => {
    const q = h.at(u, h.rail(u) - drop, s, 0.16);
    c.turn(i % 2 ? 'leather' : 'ownerCloth', ...q, ([[0, r], [0.1, r * 0.75], [0.14, 0]] as Array<[number, number]>).map(([k, v]) => [k * s, v]), 'x', 16);
    c.ring('brass', ...q, r * 0.97, r * 0.09, 'x', 16);
    c.ball('brass', q[0] + s * 0.14, q[1], q[2], r * 0.24);
  });
}

// --- Fishing boats -----------------------------------------------------------------------------

/** Stone Age: logs lashed into a raft, a hide sail, a man with a paddle. */
export function raft(): Group {
  const c = afloat();
  for (let i = -3; i <= 3; i++) {
    const [l, x] = [2.35 - Math.abs(i) * 0.13 + (i % 2) * 0.12, i * 0.37];
    c.rod(i % 2 ? 'wood' : 'woodDark', [x, 0.06, -l], [x + i * 0.015, 0.07, l + 0.1], 0.2, 0.17, 10);
    for (const z of [-l, l + 0.1]) c.rod('deckWood', [x, 0.06, z - 0.01], [x, 0.06, z + 0.01], 0.15, 0.15, 10);
    for (const z of [-1.55, 0, 1.55]) for (const d of [-0.07, 0.07]) c.ring('rope', x, 0.08, z + d, 0.2, 0.035, 'z', 10);
  }
  for (const z of [-1.55, 0, 1.55]) c.rod('woodDark', [-1.35, 0.3, z], [1.35, 0.3, z], 0.075, 0.065, 7);
  // Hide sail between two raking poles, stitched, with the owner's mark.
  for (const s of [1, -1]) c.rod('wood', [s * 0.12, 0.25, 0.42], [s * 0.95, 2.95, 0.55], 0.06, 0.04, 7);
  c.rod('wood', [-1.05, 2.62, 0.56], [1.05, 2.62, 0.56], 0.045, 0.04, 6);
  sail(c, [[-0.92, 2.6, 0.6], [0.92, 2.6, 0.6], [0.42, 0.85, 0.66], [-0.42, 0.85, 0.66]], [0, 0, 0.3], ['sand', 'leather', 'sand', 'sand'], { emblem: 0.42, at: 0.42 });
  stay(c, [0, 2.6, 0.55], [0, 0.3, -1.6], 0.025);
  // Fish drying on a line, basket, spears, stone anchor.
  for (const s of [1, -1]) c.rod('wood', [s * 0.95, 0.25, -0.75], [s * 0.95, 1.2, -0.75], 0.045, 0.035, 6);
  c.rod('wood', [-1.05, 1.18, -0.75], [1.05, 1.18, -0.75], 0.03, 0.03, 5);
  for (let i = 0; i < 5; i++) c.within(-0.7 + i * 0.35, 0.93, -0.75, { pitch: Math.PI / 2 }, () => fish(c, 0, 0, 0, 0.45, 0));
  catchBasket(c, -0.72, 0.27, -1.55, 0.3);
  for (const x of [0.95, 1.08]) c.rod('wood', [x, 0.4, -1.5], [x + 0.05, 0.42, 1.7], 0.025, 0.02, 5);
  c.ball('stone', 0.6, 0.38, 1.5, 0.22, 0.18, 0.2);
  coil(c, -0.7, 0.25, 1.35, 0.24);
  sailor(c, 0.35, 0.26, -1.5, 0, { coat: 'leather', legs: 'sand', hat: 'woodDark', pose: 'haul', scale: 1 });
  c.rod('wood', [0.35, 1.7, -0.85], [0.75, -0.25, -2.1], 0.035, 0.035, 6);
  c.beam('wood', [0.66, 0.18, -1.85], [0.77, -0.35, -2.16], 0.05, 0.2);
  return c.build();
}

/** Bronze and Iron Ages: a sewn plank boat with a high stem and a striped sail. */
export function skiff(): Group {
  const c = afloat();
  const h = new Hull({ len: 6.6, beam: 2.2, free: 0.72, deck: 0.25, bowRise: 0.7, sternRise: 0.45, entry: 2.1, rake: 0.55, sternRake: 0.35, waist: 0.66 });
  h.planks(c, 6, ['tar', 'tar', 'woodDark', 'wood', 'woodDark', 'wood'], 0.045);
  h.strip(c, 'woodDark', () => 0.1, (u) => h.rail(u), { out: -0.07, rows: 2 });
  h.floor(c, 'deckWood', -0.93, 0.93, 6, () => 0.24);
  h.cap(c, 'woodDark', (u) => h.rail(u), 0.13);
  h.post(c, 'woodDark', 1, 0.2, 0.5);
  h.post(c, 'woodDark', -1, 0.18, 0.4);
  for (const u of steps(-0.75, 0.75, 9)) for (const s of [1, -1]) c.beam('wood', h.at(u, 0.26, s, -0.12), h.at(u, h.rail(u), s, -0.12), 0.07, 0.07);
  for (const u of [-0.62, -0.2, 0.5]) c.box('wood', 0, 0.56, u * 3.3, h.half(u, 0.56) * 2, 0.07, 0.28);
  eyes(c, h, 0.8, 0.72, 0.17);
  mast(c, 0.55, 0.2, 4.5, 0.085);
  squareSail(c, 0.55, 4.1, 2.5, 2.5, STRIPES.slice(0, 5), { r: 0.05, foot: 2.7, reefs: 1 });
  for (const s of [1, -1]) stay(c, h.at(0.05, 0.75, s, 0), [0, 4.3, 0.55], 0.022);
  stay(c, [0, h.rail(1) + 0.2, 3.7], [0, 4.3, 0.55], 0.022);
  netHeap(c, 0.1, 0.3, -2.35, 0.55, 0.5);
  catchBasket(c, -0.45, 0.28, -0.2, 0.3);
  catchBasket(c, 0.45, 0.28, 0.05, 0.26);
  steeringOar(c, h, 1, 2.8, 0.05);
  sailor(c, 0.35, 0.25, -1.55, 0.3, { pose: 'haul', coat: 'ownerCloth', legs: 'canvas' });
  sailor(c, -0.35, 0.25, 2.0, -0.6, { pose: 'sit', coat: 'canvas' });
  streamer(c, 0, 4.75, 0.55, 0.9, 0.28);
  return c.build();
}

/** Medieval and Gunpowder Eras: a clinker fishing smack, gaff rigged, nets over the side. */
export function smack(): Group {
  const c = afloat();
  const h = new Hull({ len: 8.6, beam: 2.9, free: 1.05, deck: 0.62, bowRise: 0.55, sternRise: 0.3, entry: 2.4, transom: 0.62, rake: 0.4, sternRake: 0.35, waist: 0.76 });
  h.planks(c, 7, ['tar', 'tar', 'tar', 'woodDark', 'wood', 'wood', 'ownerCloth'], 0.05);
  h.sternPlate(c, 'woodDark', -0.6, h.rail(-1));
  h.floor(c, 'deckWood', -1, 0.96, 8);
  h.bulwark(c, 'wood', 'woodDark', 0.14);
  h.post(c, 'woodDark', 1, 0.2, 0.1);
  h.wale(c, 'woodDark', (u) => h.rail(u) - 0.42, 0.1, 0.06);
  // Hatch, fish boxes, windlass, tiller and rudder.
  c.box('woodDark', 0, 0.78, -0.55, 1.3, 0.3, 1.2);
  for (let i = 0; i < 4; i++) c.box('wood', -0.45 + i * 0.3, 0.95, -0.55, 0.27, 0.06, 1.16);
  for (const [x, z] of [[-0.75, -1.8], [0.75, 0.5]]) {
    chest(c, x, 0.66, z, 0.5, 0.3, 0.75);
    for (let i = 0; i < 5; i++) fish(c, x - 0.12 + (i % 2) * 0.22, 0.98 + (i % 3) * 0.03, z - 0.25 + i * 0.12, 0.42, i);
  }
  c.rod('wood', [-0.7, 1.05, 2.6], [0.7, 1.05, 2.6], 0.12, 0.12, 10);
  for (const s of [1, -1]) c.beam('woodDark', [s * 0.55, 0.6, 2.6], [s * 0.55, 1.2, 2.6], 0.14, 0.18);
  c.beam('woodDark', [0, 1.3, -4.62], [0, -0.6, -4.35], 0.1, 0.5);
  c.beam('wood', [0, 1.4, -4.6], [0, 1.45, -3.3], 0.08, 0.08);
  // Mast, gaff mainsail, topsail and jib tanned with bark.
  mast(c, 0.75, 0.6, 6.7, 0.12);
  c.rod('wood', [0, 1.7, 0.6], [0.15, 1.75, -3.9], 0.08, 0.06, 7);
  c.rod('wood', [0, 4.7, 0.62], [0.35, 6.0, -2.4], 0.07, 0.045, 7);
  sail(c, [[0.02, 4.62, 0.55], [0.35, 5.9, -2.3], [0.15, 1.85, -3.75], [0.02, 1.85, 0.52]], [0.5, 0, 0], ['ownerCloth', 'sail', 'ownerCloth', 'sail'], { strips: 4, reefs: 2 });
  c.rod('wood', [0, 1.3, 3.6], [0, 1.95, 6.0], 0.09, 0.05, 7);
  sail(c, [[0, 5.9, 0.95], [0, 5.9, 0.95], [0.12, 1.7, 1.25], [0, 1.95, 5.8]], [0.35, 0, 0], ['sail', 'sail'], {});
  shrouds(c, h, 0.12, 0.75, 5.6, { n: 3, spread: 0.12, rungs: 5, r: 0.022 });
  stay(c, [0, 6.4, 0.8], [0, 1.95, 5.95], 0.022);
  // Net shot over the side with its corks, more heaped aft.
  const f = (s: number, t: number): V => { const q = h.at(mix(-0.35, 0.3, s), 1.05, 1, 0.1 + t * 0.12); return [q[0], 1.12 - t * 1.3 + Math.sin(s * 9) * 0.05, q[2]]; };
  sheet(c, 'canvasDark', f, steps(0, 1, 10), steps(0, 1, 3));
  for (let i = 0; i <= 9; i++) {
    c.rod('rope', f(i / 9, 0), f(i / 9 + (i < 9 ? 0.05 : 0), 1), 0.018, 0.018, 3);
    c.ball('leather', ...f(i / 9, 0.05), 0.075);
  }
  netHeap(c, 0, 0.7, -3.1, 0.65, 0.6);
  cask(c, 0.95, 0.66, -1.5, 0.22);
  sailor(c, -0.6, 0.64, -3.0, 0.2, { coat: 'canvasDark', hat: 'yellow', pose: 'haul' });
  sailor(c, 0.65, 0.64, 1.4, 1.3, { coat: 'ownerCloth', hat: 'leather', pose: 'haul' });
  streamer(c, 0, 6.95, 0.75, 1.1, 0.3);
  return c.build();
}

// --- Galleys -----------------------------------------------------------------------------------

/** The sweep of timber that curls forward over a galley's stern. */
function curledStern(c: Craft, h: Hull, size: number, fans: number): void {
  for (let k = 0; k < fans; k++) {
    let last: V | null = null;
    const x = (k - (fans - 1) / 2) * 0.16;
    for (let i = 0; i <= 9; i++) {
      const a = -0.5 + (i / 9) * 2.7;
      const r = size * (1 - (i / 9) * 0.35) * (1 - k * 0.06);
      const q: V = [x * (1 + i * 0.16), h.rail(-1) - 0.2 + r * (1 - Math.cos(a)), h.z(-1, h.rail(-1)) + 0.25 - Math.sin(a) * r * 0.62];
      if (last) c.beam(k % 2 ? 'ownerCloth' : 'wood', last, q, 0.13, 0.2 - i * 0.012);
      last = q;
    }
  }
}

function galleyHull(c: Craft, h: Hull, o: { ram: number; planks: number }): void {
  h.planks(c, o.planks, ['tar', 'tar', 'woodDark', 'wood', 'wood', 'ownerCloth', 'wood'], 0.05);
  h.wale(c, 'woodDark', () => 0.28, 0.2, 0.12);
  h.wale(c, 'woodDark', (u) => h.rail(u) - 0.22, 0.14, 0.09);
  h.floor(c, 'deckWood', -0.98, 0.95, 9);
  h.bulwark(c, 'wood', 'woodDark', 0.16);
  // Ram: the wales run together into a bronze beak with three blades.
  const [z, l] = [h.z(1, 0.3) - 0.3, o.ram];
  c.body('bronze', [[z - 0.9, 0.42, 0.5, 0.12, 2.4], [z + l * 0.4, 0.27, 0.36, 0.08, 2.6], [z + l, 0.13, 0.27, 0.05, 3]], 14);
  for (const y of [-0.12, 0.06, 0.24]) c.box('bronze', 0, y, z + l * 0.86, 0.62, 0.07, l * 0.5);
  for (const k of [-0.6, 0, 0.35]) c.turn('brass', 0, 0.1, z + k, [[0, 0.5 - k * 0.12], [0.08, 0.5 - k * 0.12]], 'z', 14);
}

/** Bronze Age: a war galley with one bank of oars, a watching eye and a striped sail. */
export function warGalley(): Group {
  const c = afloat();
  const h = new Hull({ len: 19, beam: 3.9, free: 1.45, deck: 0.95, bowRise: 0.9, sternRise: 1.1, entry: 2.3, rake: 0.1, sternRake: 0.8, waist: 0.76 });
  galleyHull(c, h, { ram: 1.7, planks: 6 });
  eyes(c, h, 0.84, 1.15, 0.36);
  // Horned stem.
  h.post(c, 'woodDark', 1, 0.3, 0.9);
  c.beam('wood', [0, h.rail(1) + 0.8, h.z(1, h.rail(1)) + 0.2], [0, h.rail(1) + 1.5, h.z(1, h.rail(1)) - 0.25], 0.2, 0.24);
  curledStern(c, h, 1.35, 3);
  oars(c, h, -0.6, 0.62, 11, [[0.85, 3.1, 0]], 0.055);
  shields(c, h, -0.62, 0.6, 11, 0.4, 0.12);
  for (const u of steps(-0.6, 0.6, 10)) c.box('wood', 0, 1.15, u * 9.5, h.half(u, 1.1) * 1.7, 0.09, 0.32);
  for (const [k, u] of steps(-0.55, 0.52, 7).entries()) for (const s of [1, -1]) sailor(c, s * 1.0, 0.78, u * 9.5, Math.PI, { pose: 'sit', coat: k % 2 ? 'sail' : 'canvas', hat: 'leather' });
  mast(c, 0.8, 0.9, 9.0, 0.17);
  squareSail(c, 0.8, 8.2, 6.0, 4.6, STRIPES, { reefs: 1, emblem: 1.0, at: 0.46 });
  for (const s of [1, -1]) for (const u of [-0.1, 0.02]) stay(c, h.at(u, h.rail(u), s, 0), [0, 8.6, 0.8]);
  stay(c, [0, 8.8, 0.8], [0, h.rail(1) + 0.7, h.z(1, 2)]);
  stay(c, [0, 8.8, 0.8], [0, h.rail(-1) + 0.6, -8.6]);
  // Steersman under a hooped awning, captain at the bow.
  for (const z of [-8.0, -7.1, -6.2]) for (let i = 0; i < 8; i++) {
    const a = (k: number): V => [Math.cos((k / 8) * Math.PI) * 1.15, 1.9 + Math.sin((k / 8) * Math.PI) * 1.35, z];
    c.rod('wood', a(i), a(i + 1), 0.05, 0.05, 5);
  }
  sheet(c, 'ownerCloth', (z, a) => [Math.cos(a) * 1.17, 1.92 + Math.sin(a) * 1.38, z], steps(-8.1, -6.1, 4), steps(0.55, Math.PI - 0.55, 10));
  for (const s of [1, -1]) steeringOar(c, h, s, 4.4);
  sailor(c, 0, 1.7, -5.4, 0, { coat: 'ownerCloth', legs: 'leather', hat: 'bronze' });
  sailor(c, 0.4, 1.45, 7.0, 0.3, { coat: 'leather', legs: 'sail', hat: 'bronze' });
  coil(c, -0.6, 1.3, 6.6, 0.4);
  streamer(c, 0, 9.5, 0.8, 1.9, 0.5);
  return c.build();
}

/** Iron Age: a trireme, three banks of oars under a fighting deck. */
export function trireme(): Group {
  const c = afloat();
  const h = new Hull({ len: 26, beam: 4.6, free: 2.2, deck: 1.75, bowRise: 0.9, sternRise: 1.4, entry: 2.6, rake: 0.0, sternRake: 1.1, waist: 0.78 });
  galleyHull(c, h, { ram: 2.3, planks: 7 });
  eyes(c, h, 0.87, 1.6, 0.42);
  h.post(c, 'woodDark', 1, 0.36, 1.1);
  curledStern(c, h, 1.8, 5);
  // Outrigger box that carries the upper bank.
  for (const s of [1, -1]) {
    c.beam('wood', h.at(-0.66, 1.75, s, 0.45), h.at(0.62, 1.75, s, 0.45), 0.2, 0.34);
    for (const u of steps(-0.62, 0.58, 14)) c.beam('woodDark', h.at(u, 1.2, s, 0), h.at(u, 1.72, s, 0.42), 0.1, 0.1);
  }
  oars(c, h, -0.6, 0.55, 15, [[0.55, 2.6, 0], [1.05, 3.1, 0.018], [1.62, 3.7, 0.036]], 0.05);
  shields(c, h, -0.6, 0.58, 15, 0.42, -0.1);
  // Raised gangway along the middle with marines, gratings, fighting castle forward.
  c.box('deckWood', 0, 2.55, -0.4, 1.7, 0.12, 17);
  for (const z of steps(-8.4, 7.6, 8)) for (const s of [1, -1]) c.beam('woodDark', [s * 0.75, 1.7, z], [s * 0.75, 2.5, z], 0.12, 0.12);
  for (const z of [-6.5, -3.6, -1.2, 3.8, 6.0]) sailor(c, z % 2 > 0 ? 0.35 : -0.35, 2.6, z, z, { coat: 'ownerCloth', legs: 'bronze', hat: 'bronze' });
  c.within(0, 2.35, 8.6, {}, () => {
    c.box('wood', 0, 0.5, 0, 2.2, 1.6, 2.0);
    for (const s of [1, -1]) for (const y of [0, 0.5, 1.0]) c.box('woodDark', s * 1.12, y, 0, 0.06, 0.1, 2.05);
    c.box('deckWood', 0, 1.32, 0, 2.6, 0.12, 2.4);
    for (const s of [1, -1]) for (let i = 0; i < 4; i++) c.box('wood', s * 1.22, 1.68, -0.95 + i * 0.63, 0.12, 0.62, 0.36);
    for (const s of [1, -1]) for (let i = 0; i < 3; i++) c.box('wood', -0.8 + i * 0.8, 1.68, s * 1.12, 0.42, 0.62, 0.12);
    c.box('ownerCloth', 0, 0.55, 1.03, 1.2, 1.1, 0.05);
    for (const s of [1, -1]) c.box('ownerCloth', s * 1.16, 0.55, 0, 0.05, 1.1, 1.1);
    sailor(c, -0.4, 1.38, 0.2, 0.2, { coat: 'leather', legs: 'sail', hat: 'bronze', pose: 'haul' });
    sailor(c, 0.5, 1.38, -0.2, -0.2, { coat: 'leather', legs: 'sail', hat: 'bronze' });
  });
  mast(c, 0.6, 1.7, 11.6, 0.21);
  squareSail(c, 0.6, 10.7, 8.0, 5.6, STRIPES, { reefs: 1, emblem: 1.35, at: 0.46 });
  c.rod('wood', [0, 2.2, 9.7], [0, 6.6, 12.2], 0.13, 0.09, 8);
  squareSail(c, 11.3, 5.9, 3.2, 2.3, ['ownerCloth', 'sail', 'ownerCloth'], { r: 0.06 });
  for (const s of [1, -1]) for (const u of [-0.12, -0.02, 0.08]) stay(c, h.at(u, h.rail(u), s, 0), [0, 11.0, 0.6]);
  stay(c, [0, 11.2, 0.6], [0, 5.9, 11.8]);
  stay(c, [0, 11.2, 0.6], [0, h.rail(-1) + 0.9, -11.8]);
  // Stern cabin with a tiled cloth roof, twin steering oars.
  c.box('wood', 0, 3.1, -9.7, 2.2, 1.5, 2.2);
  for (const s of [1, -1]) c.box('dark', s * 1.11, 3.2, -9.7, 0.04, 0.6, 0.8);
  sheet(c, 'ownerCloth', (z, a) => [Math.cos(a) * 1.35, 3.75 + Math.sin(a) * 0.75, z], steps(-11, -8.4, 3), steps(0.1, Math.PI - 0.1, 10));
  for (const s of [1, -1]) steeringOar(c, h, s, 5.6, 0.1);
  sailor(c, 0.2, 2.62, -7.6, 0.2, { coat: 'sail', legs: 'sail', hat: 'leather' });
  streamer(c, 0, 12.2, 0.6, 2.4, 0.6);
  return c.build();
}

/** Iron Age: a broad oared barge; the catapult on its foredeck is a model of its own (`UnitSpec.deck`). */
export function catapultBarge(): Group {
  const c = afloat();
  const h = new Hull({ len: 21, beam: 6.8, free: 1.5, deck: 1.3, bowRise: 0.7, sternRise: 1.0, entry: 4.2, transom: 0.5, rake: 0.9, sternRake: 0.9, waist: 0.8 });
  h.planks(c, 6, ['tar', 'tar', 'woodDark', 'wood', 'wood', 'ownerCloth'], 0.06);
  h.sternPlate(c, 'wood', -0.6, h.rail(-1));
  h.wale(c, 'woodDark', () => 0.35, 0.22, 0.14);
  h.wale(c, 'woodDark', (u) => h.rail(u) - 0.16, 0.18, 0.12);
  h.floor(c, 'deckWood', -1, 0.96, 12);
  h.cap(c, 'woodDark', (u) => h.rail(u), 0.24);
  h.post(c, 'woodDark', 1, 0.4, 0.6);
  oars(c, h, -0.72, 0.1, 8, [[0.85, 3.0, 0]], 0.065);
  // Heavy bed for the engine, hides hung against fire arrows, piles of stone shot.
  for (const s of [1, -1]) c.beam('wood', [s * 1.35, 1.5, -1.4], [s * 1.35, 1.5, 7.0], 0.4, 0.34);
  for (const z of [-1.2, 1.4, 4.0, 6.6]) c.beam('woodDark', [-2.6, 1.44, z], [2.6, 1.44, z], 0.34, 0.26);
  for (const s of [1, -1]) for (let i = 0; i < 4; i++) {
    const u = 0.12 + i * 0.17;
    const f = (k: number, t: number): V => { const q = h.at(u + k * 0.15, h.rail(u), s, 0.16 + t * 0.05); return [q[0], q[1] + 0.95 - t * 1.75, q[2]]; };
    sheet(c, i % 2 ? 'ownerCloth' : 'leather', f, steps(0, 1, 3), steps(0, 1, 3));
    for (const k of [0, 1]) c.rod('wood', h.at(u + k * 0.15, h.rail(u), s, 0.05), f(k, 0), 0.06, 0.05, 6);
  }
  for (let k = 0; k < 3; k++) for (let i = 0; i < 3 - k; i++) for (let j = 0; j < 3 - k; j++) c.ball('stone', -1.7 + (i - (2 - k) / 2) * 0.56, 1.6 + k * 0.42, -3.2 + (j - (2 - k) / 2) * 0.56, 0.28);
  for (const [x, z] of [[1.6, -2.8], [2.1, -3.5], [1.4, -3.6]]) jar(c, x, 1.32, z, 0.95);
  // Lowered mast with its furled sail lashed along the deck, deckhouse aft.
  mast(c, -4.4, 1.3, 7.6, 0.18);
  c.rod('wood', [-2.9, 6.6, -4.2], [2.9, 6.6, -4.2], 0.11, 0.09, 7);
  for (let i = 0; i < 12; i++) c.ball(i % 3 ? 'sail' : 'ownerCloth', -2.6 + i * 0.475, 6.36 - Math.sin((i / 11) * Math.PI) * 0.12, -4.2, 0.3, 0.27, 0.25);
  for (const s of [1, -1]) for (const u of [-0.55, -0.42]) stay(c, h.at(u, h.rail(u), s, 0), [0, 7.2, -4.4]);
  c.box('wood', 0, 2.5, -7.9, 3.4, 1.7, 2.6);
  for (const s of [1, -1]) {
    c.box('dark', s * 1.71, 2.6, -7.9, 0.04, 0.6, 1.0);
    c.beam('ownerCloth', [s * 1.0, 3.62, -9.4], [s * 1.0, 3.62, -6.4], 2.2, 0.1);
    steeringOar(c, h, s, 4.8, 0.1);
  }
  c.box('dark', 0, 2.3, -6.58, 0.8, 1.3, 0.04);
  sailor(c, 1.9, 1.32, 1.6, -1.8, { coat: 'leather', legs: 'sail', hat: 'bronze', pose: 'haul' });
  sailor(c, -2.1, 1.32, -0.4, 0.8, { coat: 'ownerCloth', legs: 'sail', hat: 'leather' });
  sailor(c, -0.6, 1.32, -5.6, 0, { coat: 'canvas', legs: 'canvasDark' });
  anchor(c, h.at(0.86, 1.5, 1, 0.25)[0], 1.7, h.z(0.86, 1.5), 1, 1.1);
  streamer(c, 0, 8.1, -4.4, 2.0, 0.5);
  return c.build();
}

/** Bronze and Iron Ages: a round-bellied trader with an open hold and a broad sail. */
export function cargoBarge(): Group {
  const c = afloat();
  const h = new Hull({ len: 15.5, beam: 5.6, free: 1.75, deck: 1.15, bowRise: 1.1, sternRise: 1.4, entry: 2.7, rake: 1.0, sternRake: 1.0, waist: 0.74 });
  h.planks(c, 7, ['tar', 'tar', 'woodDark', 'wood', 'woodDark', 'wood', 'ownerCloth'], 0.06);
  h.wale(c, 'woodDark', () => 0.45, 0.2, 0.14);
  h.wale(c, 'woodDark', (u) => h.rail(u) - 0.3, 0.16, 0.1);
  h.floor(c, 'deckWood', -0.97, 0.97, 10);
  h.bulwark(c, 'wood', 'woodDark', 0.2);
  h.post(c, 'woodDark', 1, 0.34, 1.0);
  h.post(c, 'woodDark', -1, 0.32, 1.3);
  // Hold full of jars, sacks and chests, straw between them.
  c.box('dark', 0, 1.2, -0.2, 3.3, 0.12, 5.2);
  for (const s of [1, -1]) { c.box('woodDark', s * 1.7, 1.35, -0.2, 0.16, 0.45, 5.4); c.box('woodDark', 0, 1.35, -0.2 + s * 2.65, 3.4, 0.45, 0.16); }
  for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) jar(c, -1.2 + i * 0.62, 1.15, -2.3 + j * 0.62, 1.0 + ((i + j) % 2) * 0.1);
  for (const [x, z, w] of [[-0.9, 0.9, 1.1], [0.55, 0.8, 0.9], [-0.2, 1.9, 1.2]]) chest(c, x, 1.25, z, w, 0.65, 0.85, x * 0.2);
  for (let i = 0; i < 6; i++) c.ball('sand', 1.05 + (i % 2) * 0.35, 1.5 + Math.floor(i / 4) * 0.35, 0.4 + (i % 4) * 0.52, 0.32, 0.24, 0.42);
  mast(c, 0.5, 1.1, 9.2, 0.2);
  squareSail(c, 0.5, 8.4, 7.2, 5.2, STRIPES, { reefs: 2, emblem: 1.0, at: 0.44 });
  shrouds(c, h, 0.02, 0.5, 8.4, { n: 3, spread: 0.12, rungs: 5 });
  stay(c, [0, 8.9, 0.5], [0, h.rail(1) + 0.8, h.z(1, 3) + 0.1]);
  stay(c, [0, 8.9, 0.5], [0, h.rail(-1) + 1.0, -h.z(1, 3)]);
  // Hooped shelter for the passengers aft.
  sheet(c, 'sail', (z, a) => [Math.cos(a) * 1.7, 2.2 + Math.sin(a) * 1.35, z], steps(-6.5, -3.5, 4), steps(0, Math.PI, 12));
  for (const z of [-6.5, -5.5, -4.5, -3.5]) for (let i = 0; i < 8; i++) { const a = (k: number): V => [Math.cos((k / 8) * Math.PI) * 1.73, 2.2 + Math.sin((k / 8) * Math.PI) * 1.39, z]; c.rod('wood', a(i), a(i + 1), 0.055, 0.055, 5); }
  sheet(c, 'ownerCloth', (z, a) => [Math.cos(a) * 1.75, 2.2 + Math.sin(a) * 1.41, z], [-5.4, -4.6], steps(0, Math.PI, 12));
  for (const s of [1, -1]) steeringOar(c, h, s, 4.8, 0.1);
  sailor(c, 1.3, 1.25, 3.6, 0.4, { coat: 'ownerCloth', legs: 'sail' });
  sailor(c, -1.4, 1.25, 3.2, 2, { coat: 'canvas' });
  sailor(c, 0.9, 1.4, -3.0, 0.2, { coat: 'leather', pose: 'haul' });
  coil(c, 0, 1.5, 5.2, 0.45);
  streamer(c, 0, 9.7, 0.5, 2.0, 0.55);
  return c.build();
}

// --- Cogs --------------------------------------------------------------------------------------

/** Battlemented rail round a castle: planks and merlons, painted in turn. */
function battlements(c: Craft, h: Hull, a: number, b: number, across: number, rise: number): void {
  const n = Math.max(3, Math.round(((b - a) * h.l.len) / 2 / 0.75));
  for (const s of [1, -1]) for (let i = 0; i < n; i++) {
    const u = mix(a, b, (i + 0.5) / n);
    if (h.half(u, h.rail(u)) < 0.25) continue;
    const q = h.at(u, h.rail(u), s, 0.05);
    const w = ((b - a) * h.l.len) / 2 / n;
    c.box(i % 2 ? 'ownerCloth' : 'wood', q[0], q[1] + (i % 2 ? rise * 0.5 : rise * 0.32), q[2], 0.12, i % 2 ? rise : rise * 0.64, w * 1.02, 0, s * Math.atan2(h.half(u + 0.02, q[1]) - h.half(u - 0.02, q[1]), 0.02 * h.l.len));
  }
  const y = h.rail(across) + rise * 0.32;
  const w = h.half(across, h.rail(across));
  const m = Math.max(3, Math.round((w * 2) / 0.75));
  for (let i = 0; i < m; i++) c.box(i % 2 ? 'ownerCloth' : 'wood', mix(-w, w, (i + 0.5) / m), y + (i % 2 ? rise * 0.18 : 0), h.z(across, y), ((w * 2) / m) * 1.02, i % 2 ? rise : rise * 0.64, 0.12);
}

/** Medieval Era cog. `war`: castles, shields, bowmen; otherwise a troop ship with awnings and horses' stalls; `hulk`: low waist for an engine on deck. */
function cog(kind: 'war' | 'troop' | 'hulk'): Group {
  const c = afloat();
  const hulk = kind === 'hulk';
  const h = new Hull({
    len: hulk ? 23 : 19, beam: hulk ? 7.4 : 6.6, free: hulk ? 2.2 : 2.7, deck: hulk ? 1.8 : 2.0, bowRise: 0.9, sternRise: 0.8, entry: 2.8, transom: 0.35, rake: 1.5, sternRake: 0.7, waist: 0.72,
    castles: hulk ? [[-1, -0.52, 1.7]] : [[-1, -0.46, 1.8], [0.62, 1, 1.3]],
  });
  h.planks(c, 9, ['tar', 'tar', 'tar', 'woodDark', 'wood', 'woodDark', 'wood', 'wood', 'ownerCloth'], 0.07);
  h.sternPlate(c, 'wood', -0.6, h.rail(-1));
  for (const y of [0.5, 1.35]) h.wale(c, 'woodDark', (u) => y + (u > 0 ? 0.5 : 0.35) * Math.abs(u) ** 2.4, 0.2, 0.14);
  // Through-beams poking out of the side, as cogs had.
  for (const u of [-0.35, -0.1, 0.15, 0.4]) for (const s of [1, -1]) c.box('woodDark', h.at(u, 1.75, s, 0.12)[0], 1.75, h.z(u, 1.75), 0.4, 0.26, 0.26);
  h.floor(c, 'deckWood', hulk ? -0.52 : -0.46, hulk ? 0.97 : 0.62, 12);
  h.floor(c, 'deckWood', -1, hulk ? -0.521 : -0.461, 10);
  if (!hulk) h.floor(c, 'deckWood', 0.621, 0.98, 8);
  h.bulwark(c, 'wood', 'woodDark', 0.2);
  h.post(c, 'woodDark', 1, 0.42, 0.7);
  // Bulkheads under the castles, with doors and ladders.
  for (const [u, up] of h.l.castles.map(([a, b, k]) => [a < 0 ? b : a, k])) {
    const s = u < 0 ? 1 : -1;
    const [w, y, z] = [h.half(u, h.l.deck) * 1.94, h.l.deck, h.z(u, h.l.deck)];
    c.box('wood', 0, y + up / 2 + 0.2, z, w, up + 0.4, 0.14);
    for (let i = 0; i < 7; i++) c.box('woodDark', mix(-w / 2, w / 2, (i + 0.5) / 7), y + up / 2 + 0.2, z + s * 0.08, 0.1, up + 0.4, 0.06);
    c.box('dark', w * 0.18, y + 0.75, z + s * 0.1, 0.8, 1.4, 0.05);
    for (const k of [0, 1]) c.beam('wood', [-w * 0.3 + k * 0.6, y, z + s * 0.9], [-w * 0.3 + k * 0.6, y + up + 0.3, z + s * 0.1], 0.09, 0.12);
    for (let i = 1; i < 6; i++) c.box('wood', -w * 0.3 + 0.3, y + (up * i) / 6, z + s * (0.9 - (0.8 * i) / 6), 0.6, 0.06, 0.18);
  }
  battlements(c, h, -0.98, hulk ? -0.55 : -0.49, hulk ? -0.525 : -0.465, 0.95);
  if (!hulk) battlements(c, h, 0.64, 0.95, 0.625, 0.85);
  // Rudder on iron pintles.
  c.beam('woodDark', [0, 3.0, h.z(-1, 3) - 0.3], [0, -0.6, h.z(-1, 0) - 0.35], 0.18, 0.85);
  for (const y of [0.5, 1.6]) c.box('iron', 0, y, h.z(-1, y) - 0.3, 0.26, 0.12, 0.95);
  const mz = hulk ? -4.2 : 0.4;
  const top = hulk ? 11.5 : 13.5;
  mast(c, mz, h.l.deck, top, 0.28);
  if (kind === 'war') squareSail(c, mz, 11.2, 8.4, 6.2, ['ownerCloth', 'sail', 'ownerCloth', 'sail', 'ownerCloth'], { reefs: 1, emblem: 1.7, at: 0.47, belly: 1.6 });
  else if (kind === 'troop') squareSail(c, mz, 11.0, 7.6, 5.6, ['sail', 'sail', 'ownerCloth', 'sail', 'sail'], { reefs: 2, belly: 1.4 });
  else {
    // The hulk's sail is furled clear of the engine.
    yard(c, 9.6, mz + 0.4, 7.6, 0.14);
    for (let i = 0; i < 16; i++) c.ball(i % 4 === 1 ? 'ownerCloth' : 'sail', -3.3 + i * 0.44, 9.3 - Math.sin((i / 15) * Math.PI) * 0.16, mz + 0.4, 0.3, 0.32, 0.3);
  }
  shrouds(c, h, hulk ? -0.38 : 0.0, mz, top - 1.6, { n: 4, spread: 0.12, rungs: 8 });
  stay(c, [0, top - 1.2, mz], [0, h.rail(1) + 0.6, h.z(1, 4) + 0.2]);
  stay(c, [0, top - 1.2, mz], [0, h.rail(-1) + 0.4, -h.l.len / 2 - 0.2]);
  // Crow's nest.
  c.turn('wood', 0, top - 1.5, mz, [[0, 0], [0, 0.55], [0.95, 0.85], [0.95, 0.74], [0.1, 0.45]], 'y', 14);
  for (const k of [0.1, 0.5, 0.9]) c.ring('woodDark', 0, top - 1.5 + k, mz, 0.56 + k * 0.3, 0.05, 'y', 14);
  if (kind === 'war') sailor(c, 0.3, top - 1.3, mz - 0.2, 0.5, { coat: 'ownerCloth', hat: 'steel' });
  // Bowsprit and anchor.
  c.rod('wood', [0, h.rail(1) - 0.2, h.z(1, 3) - 1.2], [0, h.rail(1) + 1.5, h.z(1, 3) + 2.4], 0.2, 0.12, 8);
  for (const s of [1, -1]) { const q = h.at(0.86, 2.4, s, 0.25); anchor(c, q[0], q[1], q[2], s, 1.3); }
  if (kind === 'war') {
    shields(c, h, -0.4, 0.55, 9, 0.46, 0.15);
    for (const [x, u, y] of [[1.2, 0.76, 0], [-1.0, 0.74, 0], [1.6, -0.62, 0], [-1.6, -0.66, 0], [0.4, -0.78, 0]]) sailor(c, x, h.deck(u) + y, u * 9.5, x, { coat: 'ownerCloth', legs: 'canvasDark', hat: 'steel', pose: 'haul' });
    for (const [x, z] of [[1.8, 2.6], [-1.7, -1.8]]) chest(c, x, 2.0, z, 0.8, 0.5, 1.2, x);
    cask(c, 1.9, 2.0, -2.2, 0.4);
    coil(c, -1.4, 2.0, 3.4, 0.5);
    c.box('woodDark', 0, 2.08, 2.8, 1.8, 0.16, 1.8);
  } else if (kind === 'troop') {
    // Striped awning over the waist, men and stores packed below it.
    for (const s of [1, -1]) for (const z of [-3.6, -0.6, 2.4, 5.2]) c.rod('wood', [s * 2.5, 2.4, z], [s * 2.5, 4.5, z], 0.07, 0.06, 6);
    for (const s of [1, -1]) for (let i = 0; i < 6; i++) sheet(c, i % 2 ? 'ownerCloth' : 'sail', (z, t) => [s * t * 2.75, 5.1 - t * 0.75 + Math.sin(t * 3) * -0.12, z], [1.0 + i * 0.75, 1.75 + i * 0.75], steps(0, 1, 4));
    for (const [x, z, y] of [[-1.7, -2.6, 0.3], [-0.6, -3.2, 1], [0.7, -2.7, 2], [1.8, -1.9, 3], [-1.9, -1.0, 4], [1.3, -0.7, 5], [-0.9, 0.2, 6]]) sailor(c, x, 2.02, z, y, { coat: z < -2 ? 'ownerCloth' : 'canvasDark', legs: 'leather', hat: 'steel' });
    chest(c, -1.5, 2.0, 1.9, 1.2, 0.8, 1.2);
    chest(c, 1.5, 2.0, 2.3, 1.0, 0.7, 1.4);
    cask(c, 0.3, 2.0, 3.2, 0.42);
    cask(c, 1.2, 2.0, 4.1, 0.42);
    boat(c, -1.6, 2.1, 4.0, 3.2, {});
    for (const [x, u] of [[1.0, 0.76], [-1.2, -0.68]]) sailor(c, x, h.deck(u), u * 9.5, x, { coat: 'canvas' });
  } else {
    // Bed timbers, shot and crew for the engine that stands on the foredeck.
    for (const s of [1, -1]) c.beam('wood', [s * 1.5, 2.0, -2.0], [s * 1.5, 2.0, 8.0], 0.42, 0.34);
    for (const z of [-1.6, 1.4, 4.4, 7.2]) c.beam('woodDark', [-2.9, 1.95, z], [2.9, 1.95, z], 0.34, 0.26);
    for (let k = 0; k < 3; k++) for (let i = 0; i < 3 - k; i++) for (let j = 0; j < 3 - k; j++) c.ball('stone', 2.2 + (i - (2 - k) / 2) * 0.5, 2.1 + k * 0.38, -1.0 + (j - (2 - k) / 2) * 0.5, 0.25);
    shields(c, h, -0.1, 0.7, 9, 0.46, 0.15);
    for (const [x, z] of [[2.5, 1.2], [-2.5, 0.4], [-2.4, 4.6]]) sailor(c, x, 1.85, z, -x * 0.6, { coat: 'ownerCloth', legs: 'leather', hat: 'steel', pose: 'haul' });
    cask(c, -2.3, 1.85, -1.8, 0.42);
    for (const [x, u] of [[1.0, -0.7], [-1.2, -0.75]]) sailor(c, x, h.deck(u), u * 11.5, x, { coat: 'canvas' });
  }
  ensign(c, 0, h.rail(-1) + 0.2, h.z(-1, 5) + 0.2, 3.2, 2.2);
  streamer(c, 0, top + 0.5, mz, 3.4, 0.8);
  return c.build();
}
export const warCog = (): Group => cog('war');
export const troopCog = (): Group => cog('troop');
export const mangonelHulk = (): Group => cog('hulk');

// --- Tall ships --------------------------------------------------------------------------------

/** Carved and gilded stern: rows of lit windows, quarter galleries, lanterns. */
function sternGallery(c: Craft, h: Hull, lo: number, rows: number): void {
  const z = (y: number) => h.z(-1, y);
  for (let r = 0; r < rows; r++) {
    const y = lo + r * 1.15;
    const w = h.half(-1, y) * 0.92;
    const n = 5;
    for (let i = 0; i < n; i++) {
      const x = mix(-w, w, (i + 0.5) / n);
      c.box('brass', x, y, z(y) - 0.05, (w * 2) / n - 0.08, 0.86, 0.08, -0.15);
      c.box('lamp', x, y, z(y) - 0.09, (w * 2) / n - 0.3, 0.64, 0.06, -0.15);
      c.box('woodDark', x, y, z(y) - 0.13, 0.05, 0.66, 0.05, -0.15);
      c.box('woodDark', x, y, z(y) - 0.13, (w * 2) / n - 0.3, 0.05, 0.05, -0.15);
    }
    c.box('ownerCloth', 0, y + 0.56, z(y + 0.56) - 0.06, w * 2.12, 0.2, 0.16);
    c.box('brass', 0, y + 0.68, z(y + 0.68) - 0.06, w * 2.14, 0.05, 0.2);
    for (const s of [1, -1]) {
      const q = h.at(-0.93, y, s, 0.22);
      c.box('wood', q[0], y, q[2], 0.5, 0.95, 1.9);
      for (const dz of [-0.55, 0, 0.55]) c.box('lamp', q[0] + s * 0.26, y + 0.05, q[2] + dz, 0.05, 0.5, 0.36);
      c.box('brass', q[0], y + 0.5, q[2], 0.58, 0.07, 2.0);
    }
  }
  const top = h.rail(-1);
  for (const x of [-1.5, 0, 1.5]) {
    c.rod('brass', [x, top, z(top)], [x, top + 0.75, z(top) - 0.4], 0.05, 0.05, 6);
    c.turn('brass', x, top + 0.75, z(top) - 0.4, [[0, 0.12], [0.08, 0.2], [0.12, 0.2]], 'y', 8);
    c.turn('lamp', x, top + 0.87, z(top) - 0.4, [[0, 0.17], [0.34, 0.2]], 'y', 8);
    c.turn('brass', x, top + 1.21, z(top) - 0.4, [[0, 0.24], [0.16, 0.08], [0.26, 0]], 'y', 8);
  }
}

/** A mast in three lengths with a top, its square sails getting smaller upward. */
function squareRig(c: Craft, h: Hull, u: number, z: number, foot: number, scale: number, o: { course?: boolean; emblem?: boolean; yaw?: number; furl?: boolean } = {}): number {
  const y = (k: number) => foot + k * scale;
  mast(c, z, foot, y(9), 0.34 * scale ** 0.5);
  mast(c, z + 0.35, y(8.2), y(14.5), 0.22 * scale ** 0.5);
  mast(c, z + 0.55, y(13.8), y(19.5), 0.14 * scale ** 0.5);
  // Fighting top and cross-trees.
  c.turn('woodDark', 0, y(8.3), z, [[0, 0.3], [0, 1.15 * scale], [0.14, 1.2 * scale], [0.14, 0.2]], 'y', 16);
  for (let i = 0; i < 10; i++) { const a = (i / 10) * Math.PI * 2; c.rod('wood', [Math.cos(a) * 1.1 * scale, y(8.3), z + Math.sin(a) * 1.1 * scale], [Math.cos(a) * 1.1 * scale, y(8.3) + 0.75 * scale, z + Math.sin(a) * 1.1 * scale], 0.04, 0.04, 4); }
  c.beam('woodDark', [-0.8 * scale, y(14), z + 0.4], [0.8 * scale, y(14), z + 0.4], 0.12, 0.12);
  const yaw = o.yaw ?? 0;
  const w = 9.6 * scale;
  if (o.course !== false) squareSail(c, z + 0.5, y(7.9), w, 5.1 * scale, ['sail'], { strips: 5, yaw, reefs: 1, r: 0.14 });
  squareSail(c, z + 0.75, y(13.5), w * 0.78, 5.0 * scale, o.emblem ? ['ownerCloth', 'sail', 'sail', 'sail', 'ownerCloth'] : ['sail'], { strips: 5, foot: w * 0.95, yaw, reefs: 1, emblem: o.emblem ? 1.45 * scale : 0, r: 0.12 });
  squareSail(c, z + 0.9, y(17.9), w * 0.52, 3.9 * scale, ['ownerCloth', 'sail', 'ownerCloth'], { strips: 3, foot: w * 0.74, yaw, r: 0.09 });
  shrouds(c, h, u, z, y(8.2), { n: 5, spread: 0.075, rungs: 8, r: 0.04 });
  for (const s of [1, -1]) for (const d of [-0.4, 0.1]) stay(c, [s * 1.05 * scale, y(8.4), z + d], [0, y(14), z + 0.35], 0.03);
  for (const s of [1, -1]) stay(c, h.at(u - 0.12, h.rail(u - 0.12), s, 0.1), [0, y(14.2), z + 0.35], 0.03);
  return y(19.5);
}

/** Gunpowder Era sailing ships. */
function tallShip(kind: 'frigate' | 'ketch' | 'troop'): Group {
  const c = afloat();
  const ketch = kind === 'ketch';
  const troop = kind === 'troop';
  const len = ketch ? 26 : troop ? 31 : 37;
  const h = new Hull({
    len, beam: ketch ? 7.6 : 9.0, free: ketch ? 2.7 : 4.0, deck: ketch ? 2.1 : 3.1, bowRise: 0.9, sternRise: 1.2, entry: 3.0, transom: 0.66, rake: 1.7, sternRake: 1.5, waist: 0.92, mid: 0.02,
    castles: ketch ? [[-1, -0.55, 0.9]] : [[-1, -0.46, 1.3], [0.68, 1, 0.5]],
  });
  const f = h.l.free;
  // Copper-dark bottom, tarred wales, a broad owner's band along the gun deck between cream mouldings.
  h.strip(c, 'antifoul', -0.7, 0.15);
  const at = (k: number) => (u: number) => 0.15 + (f - 0.15) * k + (h.rail(u) - f - (h.rail(u) - h.deck(u) - (f - h.l.deck))) * k * 0.8;
  const run: Array<[number, number, Paint]> = [[0, 0.12, 'tar'], [0.12, 0.24, 'tar'], [0.24, 0.36, 'woodDark'], [0.36, 0.62, 'ownerCloth'], [0.62, 0.74, 'tar'], [0.74, 0.86, 'woodDark']];
  for (const [a, b, p] of run) h.strip(c, p, at(a), at(b), { lap: 0.04 });
  h.strip(c, 'wood', at(0.86), (u) => h.rail(u), { lap: 0.04 });
  for (const k of [0.355, 0.615]) h.wale(c, 'sail', at(k), 0.09, 0.1);
  h.wale(c, 'tar', at(0.13), 0.24, 0.16);
  h.sternPlate(c, 'woodDark', -0.7, h.rail(-1));
  h.floor(c, 'deckWood', ketch ? -0.55 : -0.46, ketch ? 0.97 : 0.68, 14);
  h.floor(c, 'deckWood', -1, ketch ? -0.551 : -0.461, 12);
  if (!ketch) h.floor(c, 'deckWood', 0.681, 0.97, 10);
  h.bulwark(c, 'antifoul', 'woodDark', 0.24);
  for (const [a, b, up] of h.l.castles) {
    const u = a < 0 ? b : a;
    const s = a < 0 ? 1 : -1;
    const w = h.half(u, h.l.deck + 0.4) * 1.92;
    c.box('wood', 0, h.l.deck + up / 2, h.z(u, f), w, up + 0.1, 0.12);
    for (let i = 0; i < 4; i++) c.box(i === 1 || i === 2 ? 'dark' : 'lamp', mix(-w / 2, w / 2, (i + 0.5) / 4), h.l.deck + up / 2, h.z(u, f) + s * 0.08, 0.7, up * 0.7, 0.05);
    for (const k of steps(-w / 2 + 0.2, w / 2 - 0.2, 7)) c.rod('sail', [k, h.l.deck + up, h.z(u, f)], [k, h.l.deck + up + 0.8, h.z(u, f)], 0.05, 0.05, 5);
    c.beam('woodDark', [-w / 2, h.l.deck + up + 0.82, h.z(u, f)], [w / 2, h.l.deck + up + 0.82, h.z(u, f)], 0.14, 0.1);
  }
  h.railing(c, -0.99, h.l.castles[0][1] - 0.02, { h: 0.7, gap: 0.9, p: 'sail', wires: 1, r: 0.045 });
  sternGallery(c, h, ketch ? 1.9 : 2.5, ketch ? 1 : 2);
  // Rudder.
  c.beam('tar', [0, 2.6, h.z(-1, 2.6) - 0.35], [0, -0.7, h.z(-1, 0) - 0.45], 0.24, 1.0);
  // Beakhead: rails sweeping to a gilded figure under the bowsprit.
  const [by, bz] = [h.rail(1), h.z(1, h.rail(1))];
  for (const s of [1, -1]) for (const [dy, w] of [[-0.2, 1.5], [-1.1, 1.1]]) c.beam('wood', [s * w, by + dy, bz - 2.2], [0, by + dy * 0.6 - 0.2, bz + 1.5], 0.14, 0.2);
  c.beam('tar', [0, 0.6, h.z(1, 0.6) - 0.2], [0, by - 0.5, bz + 1.4], 0.3, 0.8);
  c.ball('brass', 0, by - 0.25, bz + 1.75, 0.3, 0.62, 0.36);
  c.ball('brass', 0, by + 0.45, bz + 1.95, 0.22);
  const tip: V = [0, by + 4.2, bz + (ketch ? 6.0 : 8.4)];
  c.rod('wood', [0, by - 0.3, bz - 2.5], tip, 0.3, 0.12, 9);
  // Guns.
  const guns = ketch ? 4 : troop ? 5 : 11;
  for (const s of [1, -1]) for (const u of steps(ketch ? -0.45 : -0.68, ketch ? 0.1 : 0.66, guns - 1)) gunPort(c, h, u, at(0.49)(u), s, ketch ? 0.6 : 0.72, 'ownerCloth');
  for (const s of [1, -1]) { const q = h.at(0.83, h.rail(0.83) - 1.0, s, 0.35); anchor(c, q[0], q[1], q[2], s, 1.9); }
  if (ketch) {
    // Two great mortars in an open well ahead of the mainmast.
    for (const z of [3.4, 7.2]) c.within(0, 2.1, z, {}, () => {
      c.box('woodDark', 0, 0.2, 0, 3.4, 0.5, 3.2);
      c.box('iron', 0, 0.48, 0, 3.0, 0.1, 2.8);
      c.sub('turret', (k) => {
        k.turn('woodDark', 0, 0.5, 0, [[0, 0], [0, 1.25], [0.26, 1.25], [0.3, 1.1], [0.3, 0]], 'y', 20);
        for (const s of [1, -1]) k.slab('wood', [[-0.95, 0.8], [0.9, 0.8], [0.6, 1.5], [-0.3, 1.6]], 0.26, s * 0.72);
        k.within(0, 1.35, 0, { pitch: 0.95 }, () => k.sub('recoil', (m) => {
          m.turn('bronze', 0, 0, 0, [[-0.7, 0], [-0.62, 0.4], [-0.3, 0.56], [0.2, 0.56], [0.24, 0.66], [0.36, 0.66], [0.4, 0.58], [1.2, 0.6], [1.24, 0.72], [1.45, 0.72], [1.45, 0.46], [0.2, 0.42]], 'z', 22);
          m.turn('dark', 0, 0, 0, [[0.3, 0], [0.32, 0.43]], 'z', 16);
          for (const s of [1, -1]) m.rod('bronze', [s * 0.4, 0, 0], [s * 0.86, 0, 0], 0.17, 0.17, 10);
        }));
      });
    });
    for (let i = 0; i < 6; i++) c.ball('iron', -2.6, 2.4, 2.6 + i * 0.62, 0.3);
    mast(c, -1.6, 2.1, 11, 0.32);
    const t = squareRig(c, h, -0.1, -1.6, 2.1, 0.86, { course: false, emblem: true });
    streamer(c, 0, t + 0.5, -1.0, 4, 0.9);
    // Mizzen with a gaff sail.
    mast(c, -8.6, 3.0, 13.2, 0.24);
    c.rod('wood', [0, 4.6, -8.8], [0.5, 4.8, -14.2], 0.13, 0.09, 7);
    c.rod('wood', [0, 9.4, -8.8], [0.8, 11.6, -12.8], 0.11, 0.07, 7);
    sail(c, [[0.05, 9.3, -8.9], [0.8, 11.4, -12.6], [0.5, 4.95, -14.0], [0.05, 4.8, -8.9]], [0.9, 0, 0], ['sail', 'ownerCloth', 'sail', 'ownerCloth'], { strips: 4, reefs: 1 });
    shrouds(c, h, -0.68, -8.6, 9.2, { n: 3, spread: 0.07, rungs: 7 });
    for (const [x, z] of [[2.4, 5.2], [-2.4, 3.8], [1.9, 1.0], [-1.9, 9.0]]) sailor(c, x, 2.12, z, -x, { coat: 'ownerCloth', legs: 'sail', hat: 'dark', pose: 'haul', scale: 1.25 });
    ensign(c, 0, h.rail(-1), h.z(-1, 5), 4.2, 3.2);
  } else {
    const fore = squareRig(c, h, 0.55, len * 0.275, 3.4, troop ? 0.98 : 1.06, { emblem: troop });
    const main = squareRig(c, h, -0.02, -0.6, 3.1, troop ? 1.1 : 1.22, { emblem: true });
    streamer(c, 0, main + 0.6, 0, 5.2, 1.0);
    streamer(c, 0, fore + 0.4, len * 0.28 + 0.6, 3.4, 0.7);
    const mz = -len * 0.32;
    let last = main;
    if (!troop) last = squareRig(c, h, -0.64, mz, 4.3, 0.86, { course: false });
    else mast(c, mz, 4.3, 14.5, 0.26);
    stay(c, [0, troop ? 13 : last - 5, mz], [0, 11.5, -0.6], 0.04);
    // Spanker on gaff and boom.
    c.rod('wood', [0, 6.0, mz - 0.3], [0.5, 6.2, mz - 7.0], 0.15, 0.1, 7);
    c.rod('wood', [0, 9.8, mz - 0.3], [0.9, 12.2, mz - 5.2], 0.13, 0.08, 7);
    sail(c, [[0.05, 9.7, mz - 0.4], [0.9, 12.0, mz - 5.0], [0.5, 6.35, mz - 6.8], [0.05, 6.2, mz - 0.4]], [1.0, 0, 0], ['sail', 'sail', 'ownerCloth', 'sail'], { strips: 4, reefs: 1 });
    // Jibs.
    const head = (k: number): V => [0, fore - 1.5 - k * 3.2, len * 0.275 + 0.9];
    for (const [k, a] of [[0, 1], [1, 0.62]]) {
      const foot = lerp3([0, by, bz - 1], tip, a);
      stay(c, head(k), foot);
      const [p, q] = [lerp3(head(k), foot, 0.12), lerp3(head(k), foot, 0.93)];
      sail(c, [p, p, [0.5, q[1] + 1.8, len * 0.275 + 2.4 + (1 - k) * 1.2], q], [0.9, 0, 0], k ? ['ownerCloth', 'ownerCloth'] : ['sail', 'sail'], {});
    }
    // Deck: boats on the booms, gratings, capstan, wheel, deck guns, hands.
    boat(c, 1.1, 3.35, 4.9, 6.2, troop ? { cover: 'sail' } : {});
    boat(c, -1.1, 3.35, 4.7, 6.4, troop ? { cover: 'sail' } : {});
    if (troop) { boat(c, 0, 4.4, 4.8, 5.6, { cover: 'canvas' }); }
    for (const z of [-3.0, -5.2]) { c.box('woodDark', 0, 3.2, z, 2.2, 0.24, 1.5); for (let i = 0; i < 6; i++) c.box('dark', -0.8 + i * 0.32, 3.33, z, 0.16, 0.03, 1.3); }
    c.turn('wood', 0, 4.4, -len * 0.27, [[0, 0.5], [0.3, 0.32], [0.8, 0.36], [0.85, 0.6], [1.05, 0.6], [1.05, 0]], 'y', 14);
    c.within(0, 5.4, -len * 0.38, {}, () => { c.ring('wood', 0, 0, 0, 0.62, 0.07, 'z', 18); for (let i = 0; i < 4; i++) c.rod('wood', [Math.cos(i * 0.785) * 0.85, Math.sin(i * 0.785) * 0.85, 0], [-Math.cos(i * 0.785) * 0.85, -Math.sin(i * 0.785) * 0.85, 0], 0.035, 0.035, 5); });
    if (!troop) for (const s of [1, -1]) for (const z of [-2.6, -5.0, 8.4]) c.within(s * 3.1, 3.55, z, { yaw: s * Math.PI / 2 }, () => {
      c.box('antifoul', 0, 0, -0.3, 0.7, 0.42, 1.3);
      c.turn('gunmetal', 0, 0.3, 0, [[-1.0, 0], [-0.95, 0.24], [0.2, 0.2], [1.1, 0.15], [1.15, 0.2], [1.3, 0.2], [1.3, 0]], 'z', 12);
      for (const k of [1, -1]) for (const d of [0.1, -0.75]) c.turn('woodDark', k * 0.42, -0.25, d, [[-0.07, 0], [-0.07, 0.19], [0.07, 0.19], [0.07, 0]], 'x', 10);
    });
    const crew: Array<[number, number, number]> = troop
      ? [[2.4, 3.1, -2], [1.7, 3.1, -3.6], [-1.8, 3.1, -2.6], [-2.6, 3.1, -4.4], [2.2, 3.1, -5.6], [-1.6, 3.1, -6.4], [0.9, 3.1, -1.6], [-2.7, 3.1, 0.6], [2.8, 3.1, 1.2], [1.2, 4.6, -11], [-1.4, 4.6, -12]]
      : [[2.0, 3.1, -3.4], [-2.0, 3.1, -4.0], [2.3, 3.1, 8.0], [-1.2, 4.7, -13], [1.1, 4.7, -12], [0, 4.7, -15]];
    crew.forEach(([x, y, z], i) => sailor(c, x, y, z, x + i, { coat: i % 3 === 2 && !troop ? 'sail' : 'ownerCloth', legs: 'sail', hat: 'dark', pose: i % 2 ? 'haul' : 'stand', scale: 1.25 }));
    ensign(c, 0, h.rail(-1), h.z(-1, 6) + 0.1, 5.4, 4.2);
  }
  return c.build();
}
export const frigate = (): Group => tallShip('frigate');
export const bombKetch = (): Group => tallShip('ketch');
export const troopShip = (): Group => tallShip('troop');
