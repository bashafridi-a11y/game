import { BufferGeometry, CylinderGeometry, ConeGeometry, Euler, LatheGeometry, Shape, SphereGeometry, TorusGeometry, Vector2, Vector3 } from 'three';
import { hash2 } from '../engine/rng';
import { Face, flag, flat, herald } from './stoneCastle';
import { FRONT, TAU, barrel, casement, cart, crate, door, dummy, fence, framing, gableEnds, hearth, logPile, roundThatch, sacks, shieldOn, spearRack, stakes, target, tent, thatchRoof, washing, type TownKit } from './townKit';
import { stocks, timberStack, yardAnchor } from './yard3d';

/**
 * Town buildings of the Stone, Bronze and Iron Ages: hide tents and reed
 * huts, then thatched daub houses, then timber halls on stone footings.
 */

/** Boulder half sunk in the ground. */
function rock(k: TownKit, x: number, z: number, s: number, seed: number, h = 1): void {
  k.add(new SphereGeometry(s, 7, 5), 'rubble', new Vector3(x, s * 0.2 * h, z), new Euler(seed, seed * 2.1, 0), new Vector3(1.15, 0.8 * h, 0.95));
}

/** Conical tent of sewn hides over poles, open toward `yaw` (Face convention). */
function hideTent(k: TownKit, x: number, z: number, r: number, h: number, yaw: number, seed: number): void {
  const n = 11;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * TAU + seed;
    const wedge = new ConeGeometry(r * (1 + hash2(i, seed * 10, 1) * 0.03), h, 3, 1, true, a, TAU / n + 0.06);
    k.add(wedge, hash2(i, seed * 10, 2) > 0.62 ? 'hideDark' : 'hide', new Vector3(x, h / 2, z));
    k.tube('log', x + Math.sin(a) * r * 1.0, 0, z + Math.cos(a) * r * 1.0, Math.hypot(r, h) * 1.17, 0.013, 0.009, Math.atan2(h, r), Math.atan2(Math.cos(a), -Math.sin(a)));
  }
  // Doorway: dark opening with the flap thrown back.
  const f = new Face(k, x, z, yaw);
  const tilt = Math.atan2(r, h);
  const o = new Shape();
  o.moveTo(-r * 0.3, 0);
  o.lineTo(r * 0.3, 0);
  o.lineTo(0, h * 0.62);
  o.closePath();
  const g = flat(o, 0.02);
  g.rotateX(-tilt);
  f.relief('black', g, r * 0.985, 0.0, 0);
  const flap = flat(o, 0.012);
  flap.scale(0.62, 0.96, 1);
  flap.rotateX(-tilt).rotateY(0.5);
  f.relief('hideDark', flap, r * 1.02, 0.0, r * 0.34);
  // Stones hold down the skirt.
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * TAU + 0.2;
    if (Math.cos(a + yaw) > 0.86) continue;
    rock(k, x + Math.cos(a) * r * 1.05, z + Math.sin(a) * r * 1.05, 0.04 + hash2(i, seed, 7) * 0.02, i);
  }
}

/** Round hut: woven wattle wall under stepped thatch. */
function roundHut(k: TownKit, x: number, z: number, r: number, wall: number, roof: number, yaw: number, mat = 'daub'): void {
  k.cyl('rubble', x, 0, z, r * 1.04, r * 1.08, 0.09, 20);
  k.cyl(mat, x, 0.06, z, r * 0.96, r * 0.98, wall, 22);
  const posts = Math.round(r * 24);
  for (let i = 0; i < posts; i++) {
    const a = (i / posts) * TAU;
    k.cyl('log', x + Math.cos(a) * r * 0.985, 0, z + Math.sin(a) * r * 0.985, 0.018, 0.021, wall + 0.08, 6);
  }
  for (const v of [0.4, 0.72]) k.add(new TorusGeometry(r * 0.99, 0.012, 5, 28).rotateX(Math.PI / 2), 'beam', new Vector3(x, 0.06 + wall * v, z));
  roundThatch(k, x, wall + 0.06, z, r * 1.24, roof);
  const f = new Face(k, x, z, yaw);
  // Low porch: two posts and a thatched hood over a hide curtain.
  f.box('black', r * 0.97, 0.03, 0, 0.05, wall * 0.94, r * 0.5);
  f.box('hide', r * 1.0, 0.05, r * 0.14, 0.03, wall * 0.9, r * 0.24);
  for (const s of [-1, 1]) f.box('log', r * 1.02, 0, s * r * 0.29, 0.045, wall * 1.0, 0.045);
  f.box('log', r * 1.02, wall * 0.96, 0, 0.05, 0.045, r * 0.76);
  f.box('gravel', r * 1.2, 0, 0, 0.3, 0.015, r * 0.5);
}

/** Drying rack hung with strips of meat, fish or hides. */
function dryingRack(k: TownKit, x: number, z: number, yaw: number, what: 'fish' | 'hide' = 'hide', len = 0.5): void {
  k.within(x, 0, z, yaw, () => {
    for (const s of [-1, 1]) for (const t of [-1, 1]) k.tube('log', (s * len) / 2, 0, t * 0.07, 0.4, 0.012, 0.01, 1.4, t * (Math.PI / 2));
    k.tube('log', -len / 2 - 0.05, 0.37, 0, len + 0.1, 0.011, 0.011);
    const n = Math.round(len / (what === 'fish' ? 0.055 : 0.17));
    for (let i = 0; i < n; i++) {
      const u = -len / 2 + ((i + 0.5) / n) * len;
      if (what === 'fish') k.add(new SphereGeometry(0.05, 6, 5), 'fish', new Vector3(u, 0.3, 0), new Euler(), new Vector3(0.26, 1.2, 0.42));
      else k.box(i % 2 ? 'hide' : 'hideDark', u, 0.12, 0, 0.13, 0.25, 0.012);
    }
  });
}

/** Carved totem: beast skull with horns over the owner's cloth. */
function totem(k: TownKit, x: number, z: number, h: number): void {
  k.cyl('log', x, 0, z, 0.035, 0.05, h, 8);
  for (let i = 0; i < 3; i++) k.cyl(i % 2 ? 'bone' : 'cloth', x, h * (0.42 + i * 0.13), z, 0.054, 0.054, 0.05, 8);
  k.add(new SphereGeometry(0.075, 10, 8), 'bone', new Vector3(x + 0.02, h + 0.03, z + 0.02), new Euler(0, 0, 0), new Vector3(1, 1.15, 1));
  k.add(new ConeGeometry(0.05, 0.13, 7).rotateX(Math.PI), 'bone', new Vector3(x + 0.045, h - 0.05, z + 0.045));
  for (const s of [-1, 1]) {
    const g = new TorusGeometry(0.11, 0.016, 6, 10, Math.PI * 0.75).rotateZ(-0.35);
    k.add(g, 'bone', new Vector3(x + s * 0.09, h + 0.1, z - s * 0.09), new Euler(0, s > 0 ? Math.PI / 4 : Math.PI / 4 + Math.PI, 0));
  }
  const f = new Face(k, x, z, -Math.PI / 4);
  f.box('cloth', 0.055, h * 0.36, 0, 0.012, h * 0.4, 0.13);
  f.box('gilt', 0.06, h * 0.36, 0, 0.01, 0.02, 0.13);
}

/** Clay storage jars. */
function jars(k: TownKit, x: number, z: number, n: number, s = 1): void {
  for (let i = 0; i < n; i++) {
    const g = new LatheGeometry([[0, 0], [0.028, 0], [0.06, 0.06], [0.066, 0.11], [0.04, 0.17], [0.026, 0.19], [0.036, 0.215]].map(([a, b]) => new Vector2(a * s, b * s)), 12);
    k.add(g, 'clay', new Vector3(x + ((i % 3) - 1) * 0.14 * s, 0, z + Math.floor(i / 3) * 0.13 * s));
  }
}

function basket(k: TownKit, x: number, z: number, fill: string, s = 1): void {
  k.cyl('straw', x, 0, z, 0.085 * s, 0.06 * s, 0.1 * s, 12);
  k.add(new SphereGeometry(0.078 * s, 10, 6), fill, new Vector3(x, 0.095 * s, z), new Euler(), new Vector3(1, 0.5, 1));
}

/** Crossed, carved barge boards at both gable ends (ridge along X). */
function horns(k: TownKit, y: number, l: number, w: number, h: number): void {
  const len = Math.hypot(w / 2 + 0.1, h) + 0.24;
  const pitch = Math.atan2(h, w / 2);
  for (const e of [-1, 1]) for (const s of [-1, 1]) {
    const x = e * (l / 2 + 0.115);
    k.tube('beam', x, y - (h / (w / 2)) * 0.1, s * (w / 2 + 0.1), len, 0.026, 0.018, pitch, s * (Math.PI / 2));
  }
}

/** Rectangular daub or timber house under thatch; ridge along X, door on +Z. */
function thatchedHouse(k: TownKit, l: number, w: number, wall: number, roof: number, iron: boolean, seed: number): void {
  const base = iron ? 0.13 : 0.05;
  k.box('rubble', 0, 0, 0, l + 0.06, base, w + 0.06);
  k.box(iron ? 'lime' : 'daub', 0, base, 0, l, wall, w);
  gableEnds(k, iron ? 'plank' : 'daub', 0, base + wall, 0, l, w, roof);
  const top = base + wall;
  for (const [f, len] of [[new Face(k, 0, w / 2, FRONT), l], [new Face(k, l / 2, 0, 0), w], [new Face(k, -l / 2, 0, Math.PI), w], [new Face(k, 0, -w / 2, Math.PI / 2), l]] as [Face, number][]) framing(f, base, wall, len, Math.max(2, Math.round(len / 0.3)), iron);
  thatchRoof(k, 0, top, 0, l, w, roof);
  horns(k, top, l, w, roof);
  const f = new Face(k, 0, w / 2, FRONT);
  const d = (seed % 2 ? 1 : -1) * l * 0.17;
  door(f, 0.03, d, 0.2, base + wall * 0.82, { step: 'rubble' });
  casement(f, base + wall * 0.38, -d * 1.5, 0.13, 0.13, { lit: true, shutters: iron ? 'plank' : undefined });
  for (const s of [0, Math.PI]) casement(new Face(k, s ? -l / 2 : l / 2, 0, s), base + wall * 0.4, w * 0.1, 0.12, 0.12, { lit: true });
}

// ---- Houses ------------------------------------------------------------------------------------

function house(k: TownKit, era: number, v: number): void {
  if (era === 0) {
    if (v % 3 === 0) {
      hideTent(k, -0.1, -0.12, 0.6, 1.2, -Math.PI / 4, 1);
      dryingRack(k, 0.52, -0.5, Math.PI / 2, 'hide', 0.36);
      hearth(k, 0.52, 0.55, 0.1);
      basket(k, -0.55, 0.62, 'boxRed');
    } else if (v % 3 === 1) {
      roundHut(k, -0.05, -0.1, 0.52, 0.34, 0.72, -Math.PI / 4);
      logPile(k, -0.45, 0.66, 0.36, 3);
      basket(k, 0.66, 0.25, 'grain');
      hearth(k, 0.6, 0.62, 0.09);
    } else {
      hideTent(k, -0.28, -0.3, 0.46, 0.98, -Math.PI / 4, 2);
      hideTent(k, 0.42, 0.22, 0.38, 0.8, FRONT, 3);
      dryingRack(k, -0.42, 0.55, 0.3, 'hide', 0.42);
      rock(k, 0.6, -0.5, 0.09, 2);
    }
    return;
  }
  const iron = era >= 2;
  if (!iron && v % 3 === 1) {
    roundHut(k, -0.05, -0.08, 0.58, 0.42, 0.78, -Math.PI / 4);
    jars(k, 0.6, 0.42, 3);
    fence(k, -0.8, 0.8, 0.1, 0.8);
    return;
  }
  k.within(-0.04, 0, v === 1 ? -0.04 : -0.12, v === 1 ? Math.PI / 2 : 0, () => thatchedHouse(k, v % 2 ? 1.36 : 1.22, 0.88, iron ? 0.44 : 0.42, iron ? 0.68 : 0.62, iron, v));
  if (v % 3 === 2) {
    // Lean-to byre on the front corner.
    k.box('plankGrey', 0.42, 0, 0.5, 0.46, 0.3, 0.36);
    const g = flat(new Shape([new Vector2(-0.3, 0), new Vector2(0.3, 0), new Vector2(0.3, 0.06), new Vector2(-0.3, 0.06)]), 0.52);
    g.translate(0, 0, -0.26).rotateX(0.42);
    k.add(g, 'thatch', new Vector3(0.42, 0.36, 0.5));
    door(new Face(k, 0.65, 0.52, 0), 0, 0, 0.2, 0.26);
  }
  if (iron) {
    k.smokeAt(-0.3, 1.35, -0.12);
    barrel(k, 0.78, 0.5);
    if (v === 1) fence(k, -0.82, 0.86, 0.5, 0.86);
    else washing(k, -0.82, 0.55, -0.82, -0.35);
  } else {
    jars(k, 0.72, 0.62, 3, 0.9);
    k.smokeAt(-0.3, 1.25, -0.12);
  }
  if (v !== 1) logPile(k, -0.4, 0.62, 0.34, 3);
}

// ---- Stores ------------------------------------------------------------------------------------

/** Granary standing clear of the damp on mushroom-shaped stones. */
function granary(k: TownKit, x: number, z: number, l: number, w: number, wall: string, lift: number): void {
  for (const a of [-1, 0, 1]) for (const b of [-1, 1]) {
    k.cyl('rubble', x + a * l * 0.42, 0, z + b * w * 0.4, 0.035, 0.055, lift - 0.03, 9);
    k.cyl('rubble', x + a * l * 0.42, lift - 0.04, z + b * w * 0.4, 0.04, 0.085, 0.045, 10);
  }
  k.box('beam', x, lift, z, l + 0.06, 0.05, w + 0.06);
  k.box(wall, x, lift + 0.05, z, l, 0.42, w);
  gableEnds(k, wall, x, lift + 0.47, z, l, w, w * 0.62);
  for (const [f, len] of [[new Face(k, x, z + w / 2, FRONT), l], [new Face(k, x + l / 2, z, 0), w], [new Face(k, x - l / 2, z, Math.PI), w]] as [Face, number][]) framing(f, lift + 0.05, 0.42, len, Math.max(2, Math.round(len / 0.28)), false);
  k.within(x, 0, z, 0, () => {
    thatchRoof(k, 0, lift + 0.47, 0, l, w, w * 0.62);
    horns(k, lift + 0.47, l, w, w * 0.62);
  });
  const f = new Face(k, x, z + w / 2, FRONT);
  door(f, lift + 0.05, 0, 0.24, 0.34, { double: true });
  // Steps up to the door.
  for (let i = 0; i < 4; i++) f.box('plank', 0.07 + i * 0.055, lift * (1 - (i + 1) / 5), 0, 0.055, 0.03, 0.26);
}

function storehouse(k: TownKit, era: number): void {
  if (era === 0) {
    // A ring of stones round a covered pit, beside a hide-roofed platform.
    k.within(-0.12, 0, -0.22, 0, () => {
      for (const a of [-1, 1]) for (const b of [-1, 1]) k.cyl('log', a * 0.52, 0, b * 0.33, 0.032, 0.04, a < 0 ? 0.86 : 0.86, 7);
      k.box('log', 0, 0.3, 0, 1.12, 0.05, 0.74);
      for (let i = 0; i < 4; i++) sacks(k, -0.36 + i * 0.24, -0.1 + (i % 2) * 0.2, 1, i, i % 2 ? 'hide' : 'sack');
      k.within(0, 0.35, 0, 0, () => {
        basket(k, -0.34, 0.16, 'grain');
        basket(k, 0.02, 0.18, 'boxRed');
        basket(k, 0.34, 0.12, 'grain');
        for (let i = 0; i < 5; i++) k.add(new SphereGeometry(0.09, 9, 6), i % 2 ? 'hide' : 'sack', new Vector3(-0.38 + i * 0.19, 0.05, -0.14), new Euler(), new Vector3(1, 0.8, 0.9));
      });
      thatchRoof(k, 0, 0.84, 0, 1.12, 0.74, 0.42);
    });
    k.cyl('coal', 0.42, 0, 0.6, 0.2, 0.2, 0.02, 16);
    for (let i = 0; i < 12; i++) rock(k, 0.42 + Math.cos((i / 12) * TAU) * 0.24, 0.6 + Math.sin((i / 12) * TAU) * 0.24, 0.055, i);
    for (let i = 0; i < 4; i++) k.tube('log', 0.2, 0.06, 0.48 + i * 0.075, 0.42, 0.028, 0.025);
    logPile(k, -0.45, 0.62, 0.5, 4);
    totem(k, 0.76, -0.62, 0.6);
    return;
  }
  const iron = era >= 2;
  granary(k, -0.12, -0.24, 1.3, 0.78, iron ? 'plank' : 'daub', 0.16);
  if (iron) {
    barrel(k, 0.68, 0.42);
    barrel(k, 0.83, 0.36);
    barrel(k, 0.76, 0.54);
    crate(k, 0.5, 0.68, 0.17, 0.2);
    cart(k, -0.52, 0.66, 0.3, 'sack');
  } else {
    jars(k, 0.66, 0.4, 6);
    sacks(k, -0.62, 0.52, 5, 3);
    basket(k, -0.2, 0.74, 'grain');
    basket(k, 0.02, 0.78, 'boxRed');
  }
  flag(k, 0.82, 0, -0.76, 1.15, 0.3);
}

// ---- Barracks ----------------------------------------------------------------------------------

/** Watch platform on legs with a rail and a small roof. */
function lookout(k: TownKit, x: number, z: number, h: number): void {
  for (const a of [-1, 1]) for (const b of [-1, 1]) k.tube('log', x + a * 0.24, 0, z + b * 0.24, h + 0.42, 0.03, 0.024, Math.PI / 2 - 0.05, a > 0 ? Math.PI : 0);
  for (const y of [h * 0.35, h * 0.68]) {
    k.box('beam', x, y, z + 0.22, 0.46, 0.03, 0.025);
    k.box('beam', x + 0.22, y, z, 0.025, 0.03, 0.46);
  }
  k.box('plank', x, h, z, 0.6, 0.04, 0.6);
  for (const s of [-1, 1]) {
    k.box('plank', x + s * 0.28, h + 0.04, z, 0.025, 0.16, 0.58);
    k.box('plank', x, h + 0.04, z + s * 0.28, 0.58, 0.16, 0.025);
  }
  k.add(new ConeGeometry(0.46, 0.34, 4, 1).rotateY(Math.PI / 4), 'thatch', new Vector3(x, h + 0.6, z));
  // Ladder.
  for (const s of [-1, 1]) k.tube('beam', x + s * 0.05, 0, z + 0.5, h + 0.12, 0.01, 0.01, Math.PI / 2 - 0.22, Math.PI / 2);
  for (let i = 1; i < 8; i++) k.box('beam', x, (i / 8) * h, z + 0.5 - (i / 8) * 0.25, 0.11, 0.012, 0.012);
}

function barracks(k: TownKit, era: number): void {
  const W = 1.36;
  if (era === 0) {
    stakes(k, -W, -W, W, -W, 0.55);
    stakes(k, -W, -W, -W, W, 0.55);
    stakes(k, W, -W, W, 0.15, 0.5);
    stakes(k, -W, W, -0.3, W, 0.5);
    hideTent(k, -0.62, -0.62, 0.62, 1.25, -Math.PI / 4, 4);
    hideTent(k, 0.68, -0.78, 0.46, 0.95, FRONT, 5);
    hideTent(k, -0.82, 0.62, 0.42, 0.88, 0, 6);
    hearth(k, 0.32, 0.3, 0.17);
    spearRack(k, 1.02, 0.42, -Math.PI / 4, 5);
    totem(k, 0.05, W - 0.02, 0.82);
    totem(k, W - 0.02, 0.45, 0.82);
    for (const [x, z] of [[0.1, 0.66], [0.72, 0.2]]) k.tube('log', x, 0.05, z, 0.34, 0.05, 0.05, 0, x);
    for (let i = 0; i < 3; i++) shieldOn(new Face(k, W - 0.05, 0, 0), 0.3, -1.05 + i * 0.4, 0.12, i % 2 ? 'hide' : 'cloth');
    return;
  }
  const iron = era >= 2;
  stakes(k, -W, -W, W, -W, 0.62, 0.045);
  stakes(k, -W, -W, -W, W, 0.62, 0.045);
  if (iron) {
    k.box('rubble', 0.98, 0, W, 0.76, 0.3, 0.14);
    k.box('rubble', -0.86, 0, W, 1.0, 0.3, 0.14);
    k.box('rubble', W, 0, 0.35, 0.14, 0.3, 2.0);
    for (const [x0, z0, x1, z1] of [[0.62, W, W, W], [-W, W, -0.38, W], [W, -0.6, W, W]]) fence(k, x0, z0, x1, z1, 0.44, 'beam');
  } else {
    fence(k, 0.62, W, W, W, 0.34);
    fence(k, -W, W, -0.38, W, 0.34);
    fence(k, W, -0.5, W, W, 0.34);
  }
  // The long hall where the company sleeps.
  k.within(-0.15, 0, -0.68, 0, () => {
    thatchedHouse(k, 2.1, 0.92, 0.5, 0.7, iron, 1);
    const f = new Face(k, 0, 0.46, FRONT);
    for (let i = 0; i < 5; i++) shieldOn(f, 0.47 + (iron ? 0.06 : 0), -0.86 + i * 0.13 + (i > 2 ? 0.85 : 0), 0.075, i % 2 ? 'cloth' : 'hide');
  });
  lookout(k, 1.04, -1.0, iron ? 1.15 : 0.95);
  // Gate posts with banners.
  for (const x of [-0.36, 0.6]) {
    k.box('log', x, 0, W, 0.09, 0.86, 0.09);
    k.cone('bronze', x, 0.86, W, 0.06, 0.1, 4, Math.PI / 4);
    herald(new Face(k, x, W + 0.045, FRONT), 0.0, 0.76, 0, 0.16, 0.44);
  }
  k.box('log', 0.12, 0.8, W, 1.06, 0.07, 0.07);
  dummy(k, 0.02, 0.62, 0.4);
  dummy(k, 0.36, 0.9, 1.1);
  target(k, -1.05, 0.5, -Math.PI / 4);
  spearRack(k, 1.05, 0.62, -Math.PI / 4, 6);
  if (iron) tent(k, -0.8, 1.02, 0.55, 0.44, 0.38, 0);
  hearth(k, 0.75, 0.2, 0.11);
}

// ---- Capital -----------------------------------------------------------------------------------

function capital(k: TownKit, era: number): void {
  if (era === 0) {
    // The great lodge, two family huts and the council fire.
    roundHut(k, -0.32, -0.4, 0.86, 0.5, 1.15, -Math.PI / 4);
    hideTent(k, 1.02, -0.86, 0.42, 0.9, FRONT, 7);
    hideTent(k, -0.98, 0.96, 0.42, 0.88, 0, 8);
    hearth(k, 0.62, 0.62, 0.21);
    for (const [x, z, y] of [[0.24, 0.98, 0.5], [1.0, 0.3, 2.2], [0.98, 0.98, 0.8]]) k.tube('log', x, 0.055, z, 0.38, 0.055, 0.055, 0, y);
    // Standing stones about the hearth.
    for (let i = 0; i < 5; i++) {
      const a = -0.35 + i * 0.5;
      const s = 0.42 + hash2(i, 2, 2) * 0.16;
      k.add(new CylinderGeometry(0.06, 0.1, s, 6), 'rubble', new Vector3(0.45 + Math.cos(a) * 0.86, s / 2, 0.45 + Math.sin(a) * 0.86), new Euler(0.06, i, 0.05), new Vector3(1, 1, 0.65));
    }
    totem(k, 0.2, 0.35, 1.0);
    dryingRack(k, -0.25, 1.22, 0, 'hide', 0.6);
    logPile(k, 1.18, -0.32, 0.4, 3, Math.PI / 2);
    basket(k, 0.35, 0.05, 'boxRed');
    return;
  }
  if (era === 1) {
    // Longhouse: bowed ridge, carved gables and a pillared porch.
    k.box('rubble', 0, 0, -0.18, 2.72, 0.1, 1.5);
    k.within(0, 0.06, -0.18, 0, () => {
      thatchedHouse(k, 2.5, 1.24, 0.62, 0.98, false, 3);
      const f = new Face(k, 0, 0.62, FRONT);
      for (let i = 0; i < 6; i++) shieldOn(f, 0.4, -1.12 + i * 0.16 + (i > 2 ? 1.36 : 0), 0.08, i % 2 ? 'cloth' : 'hide');
      for (const s of [-1, 1]) herald(new Face(k, 1.25, 0, 0), 0.03, 0.62, s * 0.36, 0.2, 0.44);
    });
    k.within(0, 0.06, 0.62, Math.PI / 2, () => {
      for (const s of [-1, 1]) k.cyl('log', -0.3, 0, s * 0.33, 0.045, 0.055, 0.62, 9);
      gableEnds(k, 'plank', -0.02, 0.62, 0, 0.62, 0.66, 0.42);
      thatchRoof(k, 0, 0.62, 0, 0.72, 0.7, 0.46);
      horns(k, 0.62, 0.72, 0.7, 0.46);
    });
    door(new Face(k, 0, 0.44, FRONT), 0.08, 0, 0.34, 0.5, { double: true });
    for (let i = 0; i < 3; i++) k.box('rubble', 0, 0, 1.02 + i * 0.08, 0.6, 0.1 - i * 0.03, 0.09);
    jars(k, 0.95, 0.86, 6);
    hearth(k, -0.95, 0.98, 0.15);
    logPile(k, 1.1, 1.22, 0.4, 3);
    flag(k, -1.28, 0, 0.8, 1.7, 0.42);
    k.smokeAt(0.6, 1.75, -0.18);
    return;
  }
  // Stockade Hall: a two-tiered timber hall on a stone terrace, ringed by stakes with a watch turret.
  const W = 1.38;
  stakes(k, -W, -W, W, -W, 0.6, 0.045);
  stakes(k, -W, -W, -W, W, 0.6, 0.045);
  stakes(k, W, -W, W, 0.55, 0.5, 0.045);
  stakes(k, -W, W, -0.5, W, 0.5, 0.045);
  k.box('rubble', -0.06, 0, -0.14, 2.4, 0.2, 1.86);
  k.within(-0.06, 0.2, -0.14, 0, () => {
    // Lower aisle roof all round, clerestory above, high gable on top.
    k.box('lime', 0, 0, 0, 2.1, 0.5, 1.5);
    for (const [f, len] of [[new Face(k, 0, 0.75, FRONT), 2.1], [new Face(k, 1.05, 0, 0), 1.5]] as [Face, number][]) framing(f, 0, 0.5, len, Math.round(len / 0.3), true);
    const skirt = new CylinderGeometry(0.62, 1.0, 0.42, 4, 1).rotateY(Math.PI / 4) as BufferGeometry;
    skirt.scale(1.62, 1, 1.22);
    k.add(skirt, 'thatch', new Vector3(0, 0.69, 0));
    k.box('plank', 0, 0.8, 0, 1.4, 0.44, 0.84);
    const f = new Face(k, 0, 0.42, FRONT);
    const e = new Face(k, 0.7, 0, 0);
    framing(f, 0.86, 0.38, 1.4, 5, false);
    framing(e, 0.86, 0.38, 0.84, 3, false);
    for (let i = 0; i < 4; i++) casement(f, 0.98, -0.42 + i * 0.28, 0.12, 0.15, { lit: true });
    for (const s of [-1, 1]) casement(e, 0.98, s * 0.14, 0.12, 0.15, { lit: true });
    gableEnds(k, 'plank', 0, 1.24, 0, 1.4, 0.84, 0.68);
    thatchRoof(k, 0, 1.24, 0, 1.44, 0.86, 0.7);
    horns(k, 1.24, 1.44, 0.86, 0.7);
    const g = new Face(k, 0, 0.75, FRONT);
    door(g, 0, 0, 0.36, 0.42, { double: true });
    for (const s of [-1, 1]) {
      casement(g, 0.14, s * 0.66, 0.15, 0.17, { lit: true, shutters: 'plank' });
      herald(g, 0.03, 0.5, s * 0.33, 0.16, 0.4);
      casement(new Face(k, 1.05, 0, 0), 0.14, s * 0.4, 0.15, 0.17, { lit: true, shutters: 'plank' });
    }
    k.smokeAt(-0.4, 2.1, 0);
  });
  for (let i = 0; i < 4; i++) k.box('rubble', -0.06, 0, 0.83 + i * 0.08, 0.6, 0.18 - i * 0.045, 0.09);
  lookout(k, 1.08, 0.98, 1.05);
  for (const x of [-0.46, 0.36]) {
    k.box('log', x, 0, W, 0.09, 0.8, 0.09);
    k.cone('bronze', x, 0.8, W, 0.06, 0.1, 4, Math.PI / 4);
  }
  barrel(k, -1.08, 0.98);
  barrel(k, -0.92, 1.06);
  crate(k, -1.1, 1.18, 0.16, 0.3);
  flag(k, 1.08, 1.98, 0.98, 0.5, 0.36);
}

// ---- Dock --------------------------------------------------------------------------------------

/** Dugout or plank boat resting on the shore. */
function boat(k: TownKit, x: number, z: number, yaw: number, len: number): void {
  k.within(x, 0.03, z, yaw, () => {
    const g = new SphereGeometry(1, 16, 8, 0, TAU, Math.PI / 2, Math.PI / 2);
    g.scale(len / 2, 0.14, 0.13);
    k.add(g, 'plank', new Vector3(0, 0.14, 0));
    k.add(new TorusGeometry(1, 0.05, 5, 24).rotateX(Math.PI / 2).scale(len / 2, 0.24, 0.13), 'beam', new Vector3(0, 0.14, 0));
    for (const s of [-1, 1]) k.box('beam', s * len * 0.18, 0.11, 0, 0.04, 0.015, 0.22);
    k.tube('plank', -len * 0.3, 0.16, 0.05, len * 0.6, 0.009, 0.009, 0.04, 0.1);
  });
}

/** Net hung to dry between posts. */
function net(k: TownKit, x: number, z: number, yaw: number, w = 0.5): void {
  k.within(x, 0, z, yaw, () => {
    for (const s of [-1, 1]) k.cyl('log', (s * w) / 2, 0, 0, 0.015, 0.018, 0.42, 6);
    for (let i = 0; i <= 8; i++) {
      const u = -w / 2 + (i / 8) * w;
      const sag = Math.cos((i / 8 - 0.5) * Math.PI) * 0.06;
      k.box('rope', u, 0.08, 0, 0.007, 0.32 - sag, 0.007);
    }
    for (let i = 0; i < 6; i++) k.box('rope', 0, 0.1 + i * 0.05, 0, w, 0.007, 0.007);
    for (let i = 0; i < 4; i++) k.add(new SphereGeometry(0.022, 7, 5), 'clay', new Vector3(-w / 2 + ((i + 0.5) / 4) * w, 0.08, 0.01));
  });
}

function dock(k: TownKit, era: number): void {
  if (era === 0) {
    k.within(-0.36, 0, -0.42, 0, () => {
      for (const a of [-1, 0, 1]) for (const b of [-1, 1]) k.cyl('log', a * 0.58, 0, b * 0.36, 0.035, 0.042, 0.56, 7);
      k.box('daub', 0, 0, -0.34, 1.16, 0.52, 0.05);
      k.box('daub', -0.57, 0, 0, 0.05, 0.52, 0.7);
      for (const b of [-1, 1]) k.tube('log', -0.62, 0.54, b * 0.36, 1.24, 0.03, 0.026);
      thatchRoof(k, 0, 0.56, 0, 1.28, 0.84, 0.56);
      boat(k, 0.05, 0.02, 0, 0.9);
    });
    // A dugout on rollers with a fire to char it hollow, logs waiting their turn.
    for (let i = 0; i < 5; i++) k.tube('log', -0.42 + i * 0.27, 0.035, 0.5, 0.46, 0.032, 0.03, 0, -Math.PI / 2);
    k.within(0.12, 0.05, 0.73, 0, () => boat(k, 0, 0, 0, 1.35));
    hearth(k, 1.04, 0.66, 0.11);
    logPile(k, 0.92, -0.98, 0.7, 3, 0.1, 0.055);
    boat(k, 1.02, -0.32, -1.35, 0.95);
    dryingRack(k, -0.72, 1.12, 0.05, 'fish', 0.6);
    net(k, 0.42, -1.12, 0, 0.55);
    totem(k, -1.12, 0.86, 0.66);
    basket(k, -0.62, 0.5, 'fish');
    basket(k, -0.82, 0.56, 'fish');
    return;
  }
  const iron = era >= 2;
  k.within(-0.34, 0, -0.6, 0, () => {
    thatchedHouse(k, 1.5, 0.95, 0.52, 0.72, iron, 2);
    // Boat door in the gable, and a boat drawn half out of it.
    const e = new Face(k, 0.75, 0, 0);
    e.box('black', 0.022, 0.02, 0, 0.03, 0.5, 0.52);
    for (const s of [-1, 1]) e.box('beam', 0.03, 0, s * 0.28, 0.05, 0.54, 0.05);
    e.box('beam', 0.03, 0.52, 0, 0.05, 0.05, 0.62);
    shieldOn(e, 0.72, 0, 0.09);
  }, 0.86);
  for (let i = 0; i < 4; i++) k.tube('log', 0.5 + i * 0.2, 0.028, -0.8, 0.4, 0.024, 0.022, 0, -Math.PI / 2);
  k.within(0.78, 0.03, -0.6, 0, () => boat(k, 0, 0, 0, 0.92));
  stocks(k, era, -0.05, 0.62);
  timberStack(k, -0.9, 0.0, 0.03);
  net(k, 0.92, -1.12, 0, 0.6);
  dryingRack(k, 1.22, 0.1, Math.PI / 2, 'fish', 0.5);
  if (iron) {
    k.box('ashlarDark', 0, 0, 1.3, 2.6, 0.05, 0.12);
    barrel(k, 0.2, -0.1);
    barrel(k, 0.34, -0.04);
    crate(k, 0.56, -0.08, 0.18, 0.3);
    yardAnchor(k, 1.16, 0.68, 0.8, 0.8);
  } else jars(k, 0.24, -0.08, 3);
  basket(k, 1.16, 1.06, 'fish');
  flag(k, -1.22, 0, -1.14, 1.4, 0.36);
}

/** Draws an early building; false when the kind has no early design. */
export function earlyTown(k: TownKit, kind: string, era: number, variant: number): boolean {
  if (kind === 'house') house(k, era, variant);
  else if (kind === 'storehouse') storehouse(k, era);
  else if (kind === 'barracks') barracks(k, era);
  else if (kind === 'capital') capital(k, era);
  else if (kind === 'dock') dock(k, era);
  else return false;
  return true;
}

