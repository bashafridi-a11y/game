import type { Group } from 'three';
import { bronzeBarrel, headlamp, layerSeat, shotPile, skein, strap, trackedHull, tubeRack, turretAt } from './arms3d';
import type { Assets } from './assets';
import { Craft, type Paint } from './craftKit';
import { MODERN_WEAPONS, type EngineWeapon } from './nations3d';

/**
 * Every nation's own war engine, as `proc/<weapon>-<age>`: one chassis per age, with the weapon
 * of the nation on it (nations3d.ts says whose is whose). Metres, front toward +Z, wheels at y = 0.
 * A weapon is built round its pivot, a little larger than life: it is what tells the nations apart.
 */
const AGES = ['cart', 'carriage', 'crawler', 'nova'] as const;
type Age = 0 | 1 | 2 | 3;

const TAU = Math.PI * 2;
const flip = (s: number, p: Array<[number, number]>): Array<[number, number]> => p.map(([a, b]) => [a * s, b]);

// --- Weapons ------------------------------------------------------------------------------------------

/** One heavy bolt along +Z, its nock at z = 0. `barbed` makes it a harpoon. */
function bolt(c: Craft, len: number, age: Age, barbed = false): void {
  const r = age >= 2 ? 0.065 : 0.055;
  c.rod(age >= 2 ? 'steel' : 'wood', [0, 0, 0], [0, 0, len * 0.82], r, r, 8);
  const head: Paint = age === 3 ? 'glow' : 'steel';
  c.turn(head, 0, 0, len * 0.76, [[0, 0], [0, r * 1.3], [0.06, r * 2.6], [len * 0.26, 0]], 'z', 4);
  if (barbed) for (const s of [1, -1]) c.box(head, s * 0.12, 0, len * 0.76, 0.22, 0.05, 0.1, 0, s * 0.75);
  for (let i = 0; i < 3; i++) c.box('ownerCloth', Math.sin(i * 2.09) * r * 1.8, Math.cos(i * 2.09) * r * 1.8, 0.2, 0.03, 0.17, 0.36, 0, 0, -i * 2.09);
}

/** Two springs in a bound frame, arms drawn back, a bolt on the slider. */
function ballista(c: Craft, age: Age, harpoon = false): void {
  const metal: Paint = age === 0 ? 'bronze' : age === 1 ? 'brass' : age === 2 ? 'steel' : 'gunmetal';
  const body: Paint = age <= 1 ? 'wood' : age === 2 ? 'olive' : 'ceramic';
  const x = age === 0 ? 0.52 : 0.6;
  const h = age <= 1 ? 0.46 : 0.36;
  const z = 0.55;
  // Stock and slider.
  c.beam(age <= 1 ? 'wood' : 'oliveDark', [0, -0.06, -1.5], [0, -0.06, 1.35], 0.24, 0.2);
  c.box(metal, 0, 0.06, -0.1, 0.13, 0.05, 2.5);
  for (const s of [1, -1]) {
    // A spring: twisted rope between bronze washers, or a drum of steel wire.
    if (age <= 1) for (let i = 0; i < 6; i++) {
      const a = (i / 6) * TAU;
      c.rod('rope', [s * x + Math.cos(a) * 0.09, -h, z + Math.sin(a) * 0.09], [s * x + Math.cos(a + 1.2) * 0.09, h, z + Math.sin(a + 1.2) * 0.09], 0.06, 0.06, 6);
    } else {
      c.turn(age === 2 ? 'gunmetal' : 'dark', s * x, -h, z, [[0, 0.17], [h * 2, 0.17]], 'y', 18);
      for (let i = 0; i < 4; i++) c.ring(age === 2 ? 'steel' : 'glow', s * x, -h + 0.14 + i * (h * 2 - 0.28) / 3, z, 0.175, 0.024, 'y', 18);
    }
    for (const v of [1, -1]) {
      c.turn(metal, s * x, v * h, z, flip(v, [[0, 0.24], [0.1, 0.24], [0.14, 0.17], [0.14, 0]]), 'y', 18);
      c.box(metal, s * x, v * (h + 0.16), z, 0.36, 0.05, 0.07);
    }
    c.beam(body, [s * (x + 0.23), -h, z], [s * (x + 0.23), h, z], 0.1, 0.32);
    c.beam(body, [s * (x - 0.23), -h, z], [s * (x - 0.23), h, z], 0.1, 0.32);
    // Arm and string.
    const tip: [number, number, number] = [s * (x + 0.86), 0, z - 0.72];
    c.beam(age <= 1 ? 'woodDark' : metal, [s * x, 0, z], tip, 0.13, 0.15);
    c.ring('iron', tip[0], 0, tip[2], 0.08, 0.025, 'y', 10);
    c.rod(age === 3 ? 'glow' : 'rope', tip, [0, 0.11, -0.95], 0.026, 0.026, 5);
    // Owner's shield before each spring.
    c.box('owner', s * x, 0, z + 0.22, 0.42, h * 1.25, 0.05);
    c.ball(metal, s * x, 0, z + 0.25, 0.08, 0.08, 0.05);
  }
  c.beam(body, [-x - 0.28, h + 0.02, z], [x + 0.28, h + 0.02, z], 0.32, 0.09);
  c.beam(body, [-x - 0.28, -h - 0.02, z], [x + 0.28, -h - 0.02, z], 0.32, 0.09);
  // Windlass.
  c.rod('iron', [-0.42, 0, -1.4], [0.42, 0, -1.4], 0.06, 0.06, 8);
  for (const s of [1, -1]) for (const a of [0.5, 2.07]) c.rod(age <= 1 ? 'woodDark' : 'gunmetal', [s * 0.42, Math.sin(a) * 0.32, -1.4 + Math.cos(a) * 0.32], [s * 0.42, -Math.sin(a) * 0.32, -1.4 - Math.cos(a) * 0.32], 0.03);
  if (harpoon) {
    // Drum of line for the harpoon.
    c.turn('woodDark', -0.2, -0.42, -0.5, [[0, 0.3], [0.04, 0.3], [0.05, 0.2], [0.36, 0.2], [0.37, 0.3], [0.41, 0.3], [0.41, 0]], 'x', 18);
    for (let i = 0; i < 6; i++) c.ring('rope', -0.12 + i * 0.05, -0.42, -0.5, 0.22, 0.035, 'x', 16);
  }
  c.within(0, 0.15, -0.95, {}, () => c.sub('load', (l) => bolt(l, 2.5, age, harpoon)));
}

/** A swivel gun that throws a barbed harpoon on a line. */
function harpoonGun(c: Craft, age: Age): void {
  if (age === 0) return ballista(c, 0, true);
  c.sub('recoil', (b) => {
    if (age === 1) bronzeBarrel(b, 2.1, 0.3);
    else {
      const p: Paint = age === 2 ? 'gunmetal' : 'ceramic';
      b.turn(p, 0, 0, -0.9, [[0, 0], [0, 0.3], [0.7, 0.32], [0.75, 0.24], [2.0, 0.2], [2.02, 0.28], [2.2, 0.28], [2.2, 0.1]], 'z', 20);
      for (let i = 0; i < 4; i++) b.ring(age === 2 ? 'steel' : 'glow', 0, 0, -0.1 + i * 0.28, 0.25, 0.03, 'z', 18);
      b.box('owner', 0, 0.3, -0.55, 0.3, 0.06, 0.6);
    }
  });
  c.within(0, 0, age === 1 ? 0.75 : 0.85, {}, () => c.sub('load', (l) => bolt(l, 1.45, age === 1 ? 2 : age, true)));
  // Line drum beside the breech.
  c.turn('gunmetal', 0.42, -0.25, -0.5, [[0, 0.36], [0.05, 0.36], [0.06, 0.24], [0.34, 0.24], [0.35, 0.36], [0.4, 0.36], [0.4, 0]], 'x', 22);
  for (let i = 0; i < 6; i++) c.ring('rope', 0.5 + i * 0.046, -0.25, -0.5, 0.26, 0.035, 'x', 18);
  for (const s of [1, -1]) c.box(age === 1 ? 'woodDark' : age === 2 ? 'olive' : 'ceramic', s * 0.62, 0.05, 0.35, 0.72, 0.95, 0.07, 0.12, s * 0.3);
  for (const s of [1, -1]) c.box('owner', s * 0.66, 0.2, 0.42, 0.45, 0.32, 0.05, 0.12, s * 0.3);
}

/** A box of rocket arrows; later tubes, then ceramic cells. */
function rocketBox(c: Craft, age: Age): void {
  if (age === 2) {
    c.within(0, -0.3, -0.8, { scale: 1.05 }, () => tubeRack(c, 6, 4, 2.7, 0.15));
    for (const s of [1, -1]) c.box('red', s * 1.12, 0.42, 1.72, 0.12, 1.45, 0.16);
    return;
  }
  const [nx, ny] = age === 0 ? [7, 5] : age === 1 ? [8, 6] : [5, 4];
  const [w, h, l] = age === 0 ? [1.35, 0.95, 1.5] : age === 1 ? [1.6, 1.2, 1.7] : [1.7, 1.35, 2.3];
  const wall: Paint = age === 3 ? 'ceramic' : 'red';
  const trim: Paint = age === 3 ? 'glow' : 'gold';
  for (const s of [1, -1]) {
    c.box(wall, s * w / 2, 0, 0, 0.09, h, l);
    c.box(wall, 0, s * h / 2, 0, w + 0.09, 0.09, l);
    for (const z of [-l * 0.36, 0, l * 0.36]) c.box(age === 3 ? 'greyDark' : 'iron', s * (w / 2 + 0.05), 0, z, 0.03, h + 0.1, 0.08);
    c.box('owner', s * (w / 2 + 0.06), 0, 0, 0.03, h * 0.5, l * 0.6);
    // Gilded mouth, turned up at the corners like a roof.
    c.box(trim, 0, s * h / 2, l / 2, w + 0.2, 0.1, 0.09);
    c.box(trim, s * w / 2, 0, l / 2, 0.1, h + 0.2, 0.09);
    if (age < 3) c.box(trim, s * (w / 2 + 0.14), h / 2 + 0.1, l / 2, 0.26, 0.07, 0.16, 0, 0, s * 0.6);
  }
  c.box('dark', 0, 0, l * 0.18, w - 0.08, h - 0.08, 0.04);
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const x = ((i + 0.5) / nx - 0.5) * (w - 0.12);
    const y = ((j + 0.5) / ny - 0.5) * (h - 0.12);
    if (age < 3) {
      c.rod('canvas', [x, y, l * 0.2], [x, y, l / 2 + 0.12], 0.05, 0.05, 6);
      c.rod('steel', [x, y, l / 2 + 0.1], [x, y, l / 2 + 0.36], 0.05, 0.004, 5);
    } else c.turn('white', x, y, l * 0.2, [[0, 0.11], [l * 0.28, 0.11], [l * 0.42, 0]], 'z', 10);
  }
  if (age < 3) c.slab('ownerCloth', [[-l / 2, h / 2 + 0.06], [l / 2 - 0.1, h / 2 + 0.06], [l / 2 - 0.1, h / 2 + 0.11], [-l / 2, h / 2 + 0.11]], w * 0.6);
}

/** Tank, pump and long nozzle with a lion's head, a pilot flame at its lips. */
function siphon(c: Craft, age: Age): void {
  const m: Paint = age <= 1 ? 'bronze' : age === 2 ? 'gunmetal' : 'ceramic';
  // Tanks.
  for (const s of age === 0 ? [0] : [1, -1]) {
    const r = age === 0 ? 0.5 : 0.36;
    c.turn(age <= 1 ? 'brass' : m, s * 0.42, -0.35, -0.75, [[0, 0], [0, r * 0.8], [0.08, r], [0.75, r], [0.95, r * 0.55], [1.0, r * 0.2], [1.12, r * 0.24], [1.12, 0]], 'y', 24);
    for (const y of [0.0, 0.3]) c.ring(age === 3 ? 'burn' : 'iron', s * 0.42, y, -0.75, r * 1.02, 0.035, 'y', 24);
    if (age >= 1) c.box('owner', s * 0.42, 0.16, -0.75 - r, 0.4, 0.2, 0.06);
  }
  // Pump beam with handles.
  if (age <= 1) {
    c.rod('iron', [0, 0, -0.15], [0, 0.62, -0.15], 0.05);
    c.beam('wood', [-0.85, 0.72, -0.15], [0.85, 0.52, -0.15], 0.1, 0.12);
    for (const s of [1, -1]) c.rod('wood', [s * 0.85, 0.62 - s * 0.1, -0.42], [s * 0.85, 0.62 - s * 0.1, 0.12], 0.035);
  } else c.box(age === 2 ? 'olive' : 'ceramic', 0, 0.12, 0, 0.95, 0.62, 1.0);
  c.within(0, 0.12, 0.2, { pitch: 0.12 }, () => {
    const l = age === 0 ? 1.5 : age === 1 ? 1.9 : 2.2;
    c.turn(m, 0, 0, 0, [[0, 0.2], [0.2, 0.2], [0.24, 0.13], [l * 0.5, 0.12], [l * 0.52, 0.17], [l * 0.58, 0.17], [l * 0.6, 0.11], [l, 0.1]], 'z', 18);
    // Mane, muzzle and ears.
    c.turn(age === 3 ? 'burn' : 'gold', 0, 0, l - 0.12, [[0, 0.12], [0.02, 0.34], [0.1, 0.36], [0.16, 0.25]], 'z', 11);
    c.turn('gold', 0, 0, l, [[0, 0.25], [0.18, 0.24], [0.36, 0.15], [0.42, 0.15], [0.42, 0.08], [0.3, 0.07]], 'z', 14);
    for (const s of [1, -1]) c.ball('gold', s * 0.2, 0.25, l + 0.02, 0.08);
    c.turn('burn', 0, 0, l + 0.4, [[0, 0.07], [0.12, 0.11], [0.36, 0]], 'z', 10);
  });
}

/** Polished mirrors that gather the sun: a dish of facets, a great lens, a golden sun. `gold` makes it a sun disc with rays. */
function mirror(c: Craft, age: Age, gold: boolean): void {
  const R = [1.0, 1.1, 1.15, 1.2][age];
  const rim: Paint = gold ? 'gold' : age === 3 ? 'ceramic' : 'brass';
  // Fork the dish hangs in.
  for (const s of [1, -1]) c.beam(age <= 1 ? 'wood' : 'greyDark', [s * (R + 0.14), -0.75, 0], [s * (R + 0.14), 0.32, 0], 0.13, 0.18);
  c.beam(age <= 1 ? 'wood' : 'greyDark', [-R - 0.2, -0.75, 0], [R + 0.2, -0.75, 0], 0.2, 0.16);
  c.within(0, 0.3, 0, { pitch: 0.3 }, () => {
    for (const s of [1, -1]) c.rod('iron', [s * R, 0, 0], [s * (R + 0.2), 0, 0], 0.07);
    c.ring(rim, 0, 0, 0, R, 0.08, 'z', 40);
    c.turn(age <= 1 ? 'woodDark' : 'greyDark', 0, 0, -0.16, [[0, 0.2], [0, R * 0.95], [0.12, R], [0.14, R * 0.98]], 'z', 32);
    if (gold) {
      // Beaten gold with raised rings and a boss; rays all round.
      c.turn('gold', 0, 0, -0.02, [[0, R * 0.97], [0.05, R * 0.8], [-0.02, R * 0.76], [0.02, R * 0.5], [0.09, R * 0.46], [0.12, R * 0.3], [0.2, 0]], 'z', 36);
      const n = age === 1 ? 20 : 16;
      for (let i = 0; i < n; i++) {
        const a = (i / n) * TAU;
        const far = R + (i % 2 ? 0.24 : 0.4);
        c.rod(age === 3 ? 'sunglow' : 'gold', [Math.cos(a) * R, Math.sin(a) * R, 0], [Math.cos(a) * far, Math.sin(a) * far, 0.02], 0.09, 0.008, 4);
      }
      c.ring('owner', 0, 0, 0.03, R * 0.64, 0.045, 'z', 30);
      if (age >= 2) c.ring('sunglow', 0, 0, 0.06, R * 0.38, 0.03, 'z', 26);
    } else {
      // Rings of small mirrors, each turned a little inward.
      for (const [ring, n] of [[0.24, 6], [0.52, 12], [0.8, 18]] as const) for (let i = 0; i < n; i++) {
        const a = (i / n) * TAU;
        const r = ring * R;
        c.within(Math.cos(a) * r, Math.sin(a) * r, 0.0 + ring * ring * 0.2, { roll: a }, () => c.box(age === 3 && i % 3 === 0 ? 'sunglow' : 'mirror', 0, 0, 0, R * 0.25, (TAU * r) / n * 0.92, 0.03, 0, -ring * 0.35));
      }
      c.ball('mirror', 0, 0, 0.01, 0.15, 0.15, 0.06);
      c.ring('owner', 0, 0, 0.13, R * 0.97, 0.05, 'z', 36);
    }
    // The lens the light is gathered to, held out in front.
    const f = gold ? 0.95 : 1.15;
    for (let i = 0; i < 3; i++) {
      const a = Math.PI / 2 + (i * TAU) / 3;
      c.rod(age <= 1 ? 'bronze' : 'steel', [Math.cos(a) * R * 0.95, Math.sin(a) * R * 0.95, 0.05], [Math.cos(a) * 0.2, Math.sin(a) * 0.2, f], 0.03, 0.03, 6);
    }
    c.ring(rim, 0, 0, f, 0.22, 0.05, 'z', 20);
    c.ball('sunglow', 0, 0, f, 0.17, 0.17, 0.09);
    if (age === 1 || age === 2) c.turn(rim, 0, 0, f, [[0.02, 0.2], [0.35, 0.24], [0.4, 0.28], [0.44, 0.28], [0.44, 0.22]], 'z', 18);
  });
}

/** The great gun: thick bronze, banded like a barrel, with a mouth a man could sit in. */
function bombard(c: Craft, age: Age): void {
  if (age <= 1) {
    const [len, r] = age === 0 ? [2.8, 0.42] : [3.5, 0.5];
    c.sub('recoil', (b) => {
      const z = -len * 0.45;
      b.turn('bronze', 0, 0, z, [[-0.12, 0], [-0.1, r * 0.5], [0, r * 0.72], [0.02, r * 0.86], [len * 0.3, r * 0.86], [len * 0.32, r * 1.16], [len * 0.38, r * 1.16], [len * 0.4, r], [len * 0.9, r * 1.02], [len * 0.92, r * 1.28], [len, r * 1.28], [len, r * 0.78], [len * 0.7, r * 0.72]], 'z', 30);
      b.turn('dark', 0, 0, z, [[len * 0.72, r * 0.74], [len * 0.7, 0]], 'z', 24);
      for (const t of [0.08, 0.2, 0.5, 0.62, 0.76]) b.turn('brass', 0, 0, z, [[len * t, r * 0.95], [len * t + 0.02, r * 1.1], [len * t + 0.1, r * 1.1], [len * t + 0.12, r * 0.95]], 'z', 28);
      b.ring('gold', 0, 0, z + len, r * 1.05, 0.045, 'z', 30);
      b.ring('owner', 0, 0, z + len * 0.35, r * 1.18, 0.05, 'z', 28);
    });
    return;
  }
  const p: Paint = age === 2 ? 'gunmetal' : 'ceramic';
  c.sub('recoil', (b) => {
    b.box(p, 0, 0, -0.95, 1.0, 1.0, 0.7);
    b.turn(p, 0, 0, -0.6, [[0, 0.52], [0.9, 0.5], [0.94, 0.4], [2.7, 0.34], [2.72, 0.5], [3.05, 0.5], [3.05, 0.27], [2.3, 0.26]], 'z', 26);
    b.turn('dark', 0, 0, -0.6, [[2.5, 0.27], [2.45, 0]], 'z', 20);
    for (const t of [0.35, 1.3, 1.8, 2.25]) b.ring(age === 2 ? 'brass' : 'burn', 0, 0, t, t < 0.5 ? 0.45 : 0.39, 0.045, 'z', 26);
    b.box('owner', 0, 0.53, -0.95, 0.7, 0.05, 0.6);
  });
  for (const s of [1, -1]) c.turn(age === 2 ? 'olive' : 'greyDark', s * 0.45, -0.32, -0.7, [[0, 0], [0, 0.13], [1.7, 0.13], [1.75, 0.08], [2.1, 0.08], [2.1, 0]], 'z', 12);
}

/** Pots of fire: thrown by an arm, then by fat mortars. */
function firepot(c: Craft, age: Age): void {
  const pot = (k: Craft, x: number, y: number, z: number, r = 0.22) => {
    k.turn('leather', x, y - r, z, [[0, 0], [0.02, r * 0.6], [r * 0.9, r], [r * 1.6, r * 0.6], [r * 1.75, r * 0.7], [r * 1.75, 0]], 'y', 14);
    k.turn('burn', x, y + r * 0.7, z, [[0, r * 0.55], [r * 0.5, r * 0.6], [r * 1.8, 0]], 'y', 9);
  };
  if (age === 0) {
    // A short throwing arm in a rope skein, with an iron fire basket at its end.
    for (const s of [1, -1]) {
      c.beam('wood', [s * 0.5, -0.4, 0.35], [s * 0.5, 0.85, 0.25], 0.18, 0.22);
      c.beam('woodDark', [s * 0.5, -0.4, 1.2], [s * 0.5, 0.6, 0.35], 0.13, 0.15);
      strap(c, s * 0.5, 0.55, 0.28, 0.21, 0.09, 0.26);
    }
    c.beam('wood', [-0.65, 0.9, 0.25], [0.65, 0.9, 0.25], 0.22, 0.2);
    c.rod('leather', [-0.3, 0.76, 0.12], [0.3, 0.76, 0.12], 0.14, 0.14, 12);
    c.box('ownerCloth', 0, 0.9, 0.37, 0.8, 0.22, 0.02);
    skein(c, -0.3, -0.15, 0.5, 0.17);
    c.within(0, -0.28, -0.15, { pitch: Math.PI - 0.5 }, () => c.sub('arm', (a) => {
      a.rod('wood', [0, 0, -0.15], [0, 0, 1.75], 0.11, 0.08, 10);
      for (const z of [0.4, 1.0, 1.4]) a.ring('iron', 0, 0, z, 0.1, 0.03, 'z', 12);
      a.within(0, 0, 1.85, { pitch: Math.PI + 0.5 }, () => {
        a.turn('iron', 0, 0.0, 0, [[0, 0], [0.02, 0.2], [0.2, 0.32], [0.24, 0.32], [0.1, 0.2], [0.08, 0]], 'y', 14);
        a.sub('load', (l) => pot(l, 0, 0.32, 0, 0.25));
      });
    }));
    pot(c, 0.4, -0.28, -1.25, 0.17);
    pot(c, -0.4, -0.28, -1.2, 0.17);
    return;
  }
  const p: Paint = age === 1 ? 'iron' : age === 2 ? 'gunmetal' : 'ceramic';
  for (const s of age === 1 ? [0] : [1, -1]) {
    const k = age === 1 ? 1.25 : 0.92;
    c.within(s * 0.5, -0.2, 0, { pitch: 0.75, scale: k }, () => c.sub('recoil-short', (b) => {
      b.turn(p, 0, 0, -0.45, [[0, 0], [0.03, 0.3], [0.2, 0.42], [0.7, 0.42], [0.72, 0.5], [0.84, 0.5], [0.86, 0.42], [1.35, 0.46], [1.37, 0.55], [1.5, 0.55], [1.5, 0.36], [1.1, 0.34]], 'z', 24);
      b.turn('burn', 0, 0, -0.45, [[1.15, 0.34], [1.18, 0]], 'z', 18);
      b.ring('owner', 0, 0, 0.55, 0.47, 0.04, 'z', 24);
      if (age === 3) for (const z of [-0.05, 0.12]) b.ring('burn', 0, 0, z, 0.43, 0.03, 'z', 22);
    }));
  }
  if (age === 1) for (const [x, z] of [[0.35, -1.2], [-0.35, -1.25], [0, -1.55]]) pot(c, x, -0.38, z, 0.19);
}

/** Many small barrels side by side: an organ of guns; later two turning clusters. */
function organ(c: Craft, age: Age): void {
  const pipe = (b: Craft, x: number, y: number, len: number, r: number) => {
    const p: Paint = age === 3 ? 'greyDark' : age === 2 ? 'steel' : 'iron';
    b.turn(p, x, y, -0.5, [[0, 0], [0, r * 1.3], [0.2, r * 1.3], [0.22, r], [len - 0.1, r * 0.9], [len - 0.08, r * 1.3], [len, r * 1.3], [len, r * 0.6]], 'z', 10);
    b.turn(age === 3 ? 'glow' : 'dark', x, y, -0.5, [[len + 0.004, r * 0.62], [len + 0.004, 0]], 'z', 8);
  };
  if (age <= 1) {
    const rows = age === 0 ? 2 : 3;
    const n = age === 0 ? 7 : 8;
    c.sub('recoil-short', (b) => {
      for (let j = 0; j < rows; j++) for (let i = 0; i < n; i++) pipe(b, (i - (n - 1) / 2) * 0.19, j * 0.26 - 0.1, 1.9, 0.075);
      const w = n * 0.19 + 0.16;
      for (let j = 0; j < rows; j++) for (const z of [-0.3, 0.55]) b.box(z > 0 ? 'iron' : 'woodDark', 0, j * 0.26 - 0.21, z, w, 0.07, 0.16);
      for (const s of [1, -1]) for (const z of [-0.3, 0.55]) b.box('iron', s * w / 2, rows * 0.13 - 0.2, z, 0.07, rows * 0.26 + 0.1, 0.16);
    });
    // Mantlet with a slot for the pipes.
    c.box('woodDark', 0, -0.42, 0.95, 1.9, 0.3, 0.09, 0.15);
    c.box('owner', 0, -0.42, 1.01, 1.5, 0.2, 0.05, 0.15);
    c.box('woodDark', 0, rows * 0.26 + 0.18, 0.8, 1.9, 0.34, 0.08, 0.35);
    c.box('owner', 0, rows * 0.26 + 0.2, 0.86, 1.5, 0.2, 0.05, 0.35);
    return;
  }
  for (const s of [1, -1]) {
    c.within(s * 0.45, 0.05, 0, {}, () => {
      c.sub('recoil-short', (b) => {
        b.turn(age === 2 ? 'gunmetal' : 'ceramic', 0, 0, -0.9, [[0, 0], [0, 0.3], [0.6, 0.36], [0.62, 0.2]], 'z', 20);
        for (let i = 0; i < 8; i++) pipe(b, Math.cos(i * TAU / 8) * 0.25, Math.sin(i * TAU / 8) * 0.25, 2.3, 0.075);
        for (const z of [0.2, 0.9, 1.5]) b.ring(age === 2 ? 'brass' : 'glow', 0, 0, z, 0.29, 0.05, 'z', 20);
      });
      c.turn('brass', s * 0.5, -0.05, -0.7, [[0, 0.32], [0.3, 0.32], [0.3, 0]].map(([a, b]) => [a - 0.15, b]) as Array<[number, number]>, 'x', 20);
    });
    c.box(age === 2 ? 'olive' : 'ceramic', s * 0.95, 0.0, 0.3, 0.12, 0.85, 1.1);
    c.box('owner', s * 1.02, 0.05, 0.3, 0.03, 0.45, 0.8);
  }
}

// --- Weapons of the powers of Part Two: motor carriers only (ages 2 and 3) ---

/** A gun barrel along +Z with a breech block, a sleeve, a muzzle brake and rings of the owner's colour. */
function barrel(b: Craft, age: Age, len: number, r: number, x = 0, y = 0, z = -0.6): void {
  const p: Paint = age === 2 ? 'gunmetal' : 'ceramic';
  b.box(age === 2 ? 'oliveDark' : 'greyDark', x, y, z - 0.18, r * 2.7, r * 2.9, 0.6);
  b.turn(p, x, y, z, [[0, r * 1.35], [len * 0.3, r * 1.25], [len * 0.33, r], [len * 0.86, r * 0.82], [len * 0.87, r * 1.3], [len * 0.92, r * 1.3], [len * 0.925, r * 0.95], [len * 0.945, r * 0.95], [len * 0.95, r * 1.3], [len, r * 1.3], [len, r * 0.6]], 'z', 20);
  b.turn(age === 2 ? 'dark' : 'glow', x, y, z, [[len - 0.05, r * 0.62], [len - 0.06, 0]], 'z', 14);
  b.ring('owner', x, y, z + len * 0.32, r * 1.32, r * 0.16, 'z', 20);
  if (age === 3) for (const t of [0.45, 0.6, 0.75]) b.ring('glow', x, y, z + len * t, r * 0.98, r * 0.12, 'z', 18);
}

/** Cradle cheeks and a curved shield round a gun. */
function gunShield(c: Craft, age: Age, w: number, h: number, z: number): void {
  const p: Paint = age === 2 ? 'olive' : 'ceramic';
  for (const s of [1, -1]) {
    c.box(p, s * w * 0.72, h * 0.1, z, w * 0.6, h, 0.09, 0.14, s * 0.35);
    c.box('owner', s * w * 0.76, h * 0.2, z + 0.06, w * 0.34, h * 0.36, 0.05, 0.14, s * 0.35);
  }
}

/** Open rails on a frame, a rocket under each: the whole rack lets fly in a breath. */
function rocketRails(c: Craft, age: Age): void {
  const steel: Paint = age === 2 ? 'steel' : 'ceramic';
  const n = 7;
  for (let i = 0; i < n; i++) {
    const x = (i - (n - 1) / 2) * 0.3;
    c.box(steel, x, 0, 0.35, 0.06, 0.16, 3.5);
    for (const y of [0.17, -0.17]) {
      c.turn('oliveDark', x, y, -0.95, [[0, 0.04], [0, 0.085], [1.1, 0.085], [1.12, 0.115], [1.7, 0.115], [2.0, 0]], 'z', 10);
      for (const a of [0.78, 2.36]) c.box('greyDark', x, y, -0.82, 0.3, 0.02, 0.22, 0, 0, a);
      if (age === 3) c.ring('glow', x, y, 0.18, 0.118, 0.014, 'z', 12);
    }
  }
  for (const z of [-0.9, 0.35, 1.6]) for (const y of [0.34, -0.34]) c.box('greyDark', 0, y, z, n * 0.3 + 0.12, 0.08, 0.1);
  for (const s of [1, -1]) {
    for (const z of [-0.9, 0.35, 1.6]) c.box('greyDark', s * (n * 0.15 + 0.03), 0, z, 0.08, 0.76, 0.1);
    c.box('owner', s * (n * 0.15 + 0.09), 0, 0.35, 0.05, 0.42, 1.0);
    c.rod('steel', [s * 0.5, -0.36, 0.9], [s * 0.4, -1.0, -0.1], 0.07);
  }
}

/** Short, thick and high-angled, in a deep cradle with recoil cylinders. */
function howitzer(c: Craft, age: Age): void {
  c.within(0, 0.12, 0, { pitch: 0.38 }, () => {
    c.sub('recoil', (b) => barrel(b, age, 2.5, 0.36, 0, 0, -0.55));
    for (const s of [1, -1]) c.turn(age === 2 ? 'olive' : 'greyDark', s * 0.5, 0.3, -0.6, [[0, 0], [0, 0.13], [1.5, 0.13], [1.55, 0.07], [1.8, 0.07], [1.8, 0]], 'z', 12);
    c.box(age === 2 ? 'olive' : 'ceramic', 0, -0.42, -0.1, 0.85, 0.3, 1.9);
  });
  gunShield(c, age, 1.15, 1.05, 0.5);
}

/** The longest barrel of all, stayed like a crane. */
function longGun(c: Craft, age: Age): void {
  c.sub('recoil', (b) => barrel(b, age, 4.9, 0.23, 0, 0, -0.9));
  const p: Paint = age === 2 ? 'olive' : 'ceramic';
  c.slab(p, [[-1.5, -0.4], [1.0, -0.4], [1.5, -0.24], [0.9, 0.1], [-1.2, 0.32], [-1.5, 0.2]], 0.95);
  c.slab('owner', [[-1.0, -0.2], [0.5, -0.2], [0.4, 0.06], [-0.95, 0.16]], 1.0);
  for (const s of [1, -1]) {
    c.rod('steel', [s * 0.3, 0.75, -0.3], [s * 0.05, 0.22, 2.4], 0.035);
    c.rod('steel', [s * 0.3, 0.75, -0.3], [s * 0.3, 0.1, -0.35], 0.06);
  }
  c.rod('steel', [-0.34, 0.75, -0.3], [0.34, 0.75, -0.3], 0.06);
}

/** Four slim guns, two over two. */
function quadGun(c: Craft, age: Age): void {
  c.sub('recoil-short', (b) => { for (const s of [1, -1]) for (const y of [0.24, -0.2]) barrel(b, age, 2.9, 0.13, s * 0.42, y, -0.6); });
  c.box(age === 2 ? 'olive' : 'ceramic', 0, 0.02, -0.55, 0.5, 1.0, 1.1);
  for (const s of [1, -1]) c.turn('brass', s * 0.86, 0, -0.75, [[-0.16, 0], [-0.16, 0.34], [0.16, 0.34], [0.16, 0]], 'x', 20);
  gunShield(c, age, 1.1, 0.95, 0.35);
}

/** Two square rails with coils between them. */
function railLance(c: Craft, age: Age): void {
  const p: Paint = age === 2 ? 'steel' : 'ceramic';
  c.sub('recoil', (b) => {
    for (const s of [1, -1]) {
      b.slab(p, [[-0.8, -0.13], [2.7, -0.08], [3.1, 0.0], [2.7, 0.1], [-0.8, 0.16]], 0.13, s * 0.2);
      b.box('owner', s * 0.28, 0.0, 0.1, 0.04, 0.2, 0.9);
    }
    for (let i = 0; i < 6; i++) b.box(i % 2 ? 'brass' : 'gunmetal', 0, 0.01, -0.3 + i * 0.5, 0.62, 0.36, 0.13);
    b.box('glow', 0, 0, 0.95, 0.09, 0.06, 3.2);
  });
  c.box(age === 2 ? 'olive' : 'greyDark', 0, -0.05, -1.05, 1.0, 0.75, 0.9);
  for (const s of [1, -1]) for (const z of [-1.3, -0.95]) c.turn(age === 2 ? 'greyLight' : 'glow', s * 0.62, -0.4, z, [[0, 0], [0, 0.14], [0.75, 0.14], [0.8, 0.08], [0.8, 0]], 'y', 14);
}

/** Two pressure tanks behind a hooded nozzle with a pilot flame. */
function flamer(c: Craft, age: Age): void {
  const p: Paint = age === 2 ? 'olive' : 'ceramic';
  for (const s of [1, -1]) {
    c.turn(age === 2 ? 'red' : 'greyDark', s * 0.4, 0.12, -1.35, [[0, 0], [0.05, 0.26], [0.14, 0.34], [1.0, 0.34], [1.1, 0.26], [1.15, 0]], 'z', 22);
    for (const z of [-1.05, -0.6]) c.ring('steel', s * 0.4, 0.12, z, 0.35, 0.03, 'z', 22);
    c.rod('brass', [s * 0.4, 0.3, -0.25], [s * 0.12, 0.12, 0.45], 0.05);
  }
  c.slab(p, [[-0.25, -0.35], [0.75, -0.3], [1.0, 0.0], [0.6, 0.42], [-0.25, 0.42]], 0.95);
  c.box('owner', 0, 0.44, 0.15, 0.7, 0.05, 0.6);
  c.turn('gunmetal', 0, 0.06, 0.8, [[0, 0.17], [0.3, 0.17], [0.34, 0.1], [1.4, 0.09], [1.42, 0.2], [1.85, 0.24], [1.85, 0.18], [1.5, 0.1]], 'z', 18);
  for (let i = 0; i < 4; i++) c.ring('steel', 0, 0.06, 1.35 + i * 0.2, 0.12, 0.025, 'z', 14);
  c.turn('burn', 0, 0.06, 2.42, [[0, 0.08], [0.2, 0.13], [0.55, 0]], 'z', 10);
}

const WEAPONS: Record<EngineWeapon, { make(c: Craft, age: Age): void; pitch: number; lift: number; seat?: boolean }> = {
  bolt: { make: (c, a) => ballista(c, a), pitch: 0.16, lift: 0.72 },
  harpoon: { make: harpoonGun, pitch: 0.14, lift: 0.66 },
  rockets: { make: rocketBox, pitch: 0.42, lift: 0.95 },
  siphon: { make: siphon, pitch: 0, lift: 0.45, seat: true },
  mirror: { make: (c, a) => mirror(c, a, false), pitch: 0, lift: 0.95 },
  sundisc: { make: (c, a) => mirror(c, a, true), pitch: 0, lift: 0.95 },
  bombard: { make: bombard, pitch: 0.14, lift: 0.52 },
  firepot: { make: firepot, pitch: 0, lift: 0.5 },
  organ: { make: organ, pitch: 0.1, lift: 0.5 },
  rails: { make: rocketRails, pitch: 0.42, lift: 0.95 },
  howitzer: { make: howitzer, pitch: 0, lift: 0.5, seat: true },
  longgun: { make: longGun, pitch: 0.14, lift: 0.55 },
  quadgun: { make: quadGun, pitch: 0.12, lift: 0.62 },
  lance: { make: railLance, pitch: 0.1, lift: 0.55 },
  flamer: { make: flamer, pitch: 0, lift: 0.45, seat: true },
};

// --- Chassis ------------------------------------------------------------------------------------------

/** Medieval Era: a four-wheeled timber cart with a shaft for the oxen and cloth in the owner's colour. */
function cart(weapon: EngineWeapon): Group {
  const w = WEAPONS[weapon];
  const c = new Craft(0.3);
  for (const s of [1, -1]) {
    c.beam('wood', [s * 0.58, 0.72, -1.75], [s * 0.58, 0.72, 1.6], 0.2, 0.24);
    for (const z of [-1.6, 0, 1.45]) strap(c, s * 0.58, 0.72, z, 0.23, 0.27, 0.07);
    for (const z of [-1.15, 1.05]) c.spoked(s * 0.92, 0.55, z, 0.55, 0.14, 10);
    c.box('ownerCloth', s * 0.695, 0.66, 0, 0.02, 0.26, 1.2);
  }
  for (const z of [-1.15, 1.05]) c.rod('woodDark', [-1.05, 0.55, z], [1.05, 0.55, z], 0.08);
  for (let i = 0; i < 7; i++) c.box(i % 2 ? 'wood' : 'woodDark', 0, 0.86, -1.5 + i * 0.48, 1.3, 0.07, 0.45);
  c.rod('wood', [0, 0.62, 1.5], [0, 0.42, 2.7], 0.055);
  c.rod('woodDark', [-0.45, 0.44, 2.6], [0.45, 0.44, 2.6], 0.045);
  // Trestle under the weapon.
  if (w.pitch) for (const s of [1, -1]) c.beam('wood', [s * 0.42, 0.88, -0.3], [s * 0.26, 0.88 + w.lift - 0.1, 0.05], 0.16, 0.26);
  c.within(0, 0.88 + w.lift, 0, { pitch: w.pitch }, () => w.make(c, 0));
  return c.build();
}

/** Gunpowder Era: a painted gun carriage on two great iron-tyred wheels, with a trail. */
function carriage(weapon: EngineWeapon): Group {
  const w = WEAPONS[weapon];
  const c = new Craft(0.35);
  const R = 0.82;
  for (const s of [1, -1]) {
    c.spoked(s * 0.98, R, 0.15, R, 0.17, 14);
    c.slab('wood', [[1.25, 0.72], [1.2, 1.02], [-0.6, 1.02], [-2.45, 0.24], [-2.5, 0.02], [-2.3, 0.0], [-0.6, 0.62], [1.0, 0.62]], 0.18, s * 0.5);
    for (const [z, y] of [[0.95, 0.83], [-0.3, 0.83], [-1.3, 0.5]]) strap(c, s * 0.5, y, z, 0.2, 0.09, 0.4);
    c.box('ownerCloth', s * 0.6, 0.84, 0.4, 0.02, 0.24, 0.9);
    c.ring('brass', s * 1.14, R, 0.15, 0.16, 0.04, 'x', 16);
  }
  c.rod('iron', [-1.15, R, 0.15], [1.15, R, 0.15], 0.1, 0.1, 12);
  for (const [z, y] of [[1.05, 0.82], [-0.5, 0.8], [-1.5, 0.45], [-2.3, 0.12]]) c.beam('woodDark', [-0.5, y, z], [0.5, y, z], 0.16, 0.16);
  c.box('woodDark', 0, 1.0, 0.1, 1.0, 0.08, 1.9);
  if (weapon === 'bombard') shotPile(c, 0.95, -1.55, 0.17, 2, 'stone');
  else c.box('leather', 0, 0.62, -1.35, 0.6, 0.36, 0.5, 0.35);
  if (w.pitch) for (const s of [1, -1]) c.beam('wood', [s * 0.45, 1.0, -0.25], [s * 0.3, 1.0 + w.lift - 0.08, 0.05], 0.16, 0.28);
  c.within(0, 1.02 + w.lift, 0.1, { pitch: w.pitch, scale: 1.06 }, () => w.make(c, 1));
  return c.build();
}

/** Industrial and Modern Era: a tracked carrier; Nuclear Era: the same idea in ceramic, with a glowing ring. */
function crawler(weapon: EngineWeapon, nova: boolean): Group {
  const w = WEAPONS[weapon];
  const c = new Craft(0.8, { stout: 1.12 });
  const p: Paint = nova ? 'ceramic' : 'olive';
  trackedHull(c, p, 5.5, 2.1);
  c.slab(p, [[2.6, 1.45], [2.1, 1.78], [1.35, 1.84], [1.2, 1.45]], 1.8, 0, { y: 1.65, by: 0.14 });
  c.box('glass', 0, 1.66, 2.32, 1.1, 0.12, 0.05, -0.7);
  for (const s of [1, -1]) {
    headlamp(c, s * 0.78, 1.3, 2.72, 0.11);
    c.box('oliveDark', s * 0.72, 1.62, -2.1, 0.5, 0.34, 0.8);
  }
  turretAt(c, 1.5, -0.45, (t) => {
    t.turn('gunmetal', 0, 1.5, -0.45, [[0, 0.98], [0.1, 0.98], [0.14, 0.82], [0.3, 0.76], [0.3, 0]], 'y', 28);
    if (nova) t.ring('glow', 0, 1.63, -0.45, 0.88, 0.02, 'y', 32);
    for (const s of [1, -1]) if (w.pitch) t.slab(p, [[-1.1, 1.72], [0.2, 1.72], [-0.15, 1.72 + w.lift], [-0.75, 1.72 + w.lift]], 0.15, s * 0.62);
    if (w.seat && !nova) layerSeat(t, 0.85, 2.05, -1.0, 1);
    t.within(0, 1.78 + w.lift, -0.4, { pitch: w.pitch + 0.06 }, () => w.make(t, nova ? 3 : 2));
  }, 1.12);
  return c.build();
}

/** Register every nation's engine in every age as a named model. */
export function registerEngines(assets: Assets): void {
  for (const weapon of Object.keys(WEAPONS) as EngineWeapon[]) {
    AGES.forEach((age, i) => (i < 2 && (MODERN_WEAPONS as string[]).includes(weapon) ? undefined : assets.register(`proc/${weapon}-${age}`, i === 0 ? cart(weapon) : i === 1 ? carriage(weapon) : crawler(weapon, i === 3))));
  }
}
