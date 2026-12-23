import { BoxGeometry, BufferAttribute, BufferGeometry, CylinderGeometry, Euler, LatheGeometry, Quaternion, SphereGeometry, TorusGeometry, Vector2, Vector3 } from 'three';
import { toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';
import { Face, TRIM, arch, archFrame, flag, herald, merlon, pitched } from './stoneCastle';
import { FRONT, TAU, archway, barrel, casement, column, crate, door, dummy, gable, gableEnds, pediment, roundArch, sacks, shieldOn, spearRack, target, type TownKit } from './townKit';
import type { TownStyle } from './townStyle';
import type { Prop } from './works3d';

/**
 * Buildings of the nations with a building tradition of their own, from the Iron Age to the Gunpowder Era: Roman courtyards and temples, eastern halls under swept
 * roofs, and the flat roofs, domes and high arches of the desert empires.
 */

const { PI } = Math;
type Draw = (k: TownKit, st: TownStyle, era: number, v: number) => void;

/** Stone steps up to a face. */
function steps(f: Face, along: number, w: number, n: number): void {
  for (let i = 0; i < n; i++) f.box('slab', 0.07 * (n - i - 0.5), 0, along, 0.07, 0.04 * (i + 1), w + (n - i) * 0.05);
}

// ---- Shared parts ------------------------------------------------------------------------------

/** Pots, sacks and boxes by a wall. */
function clutter(k: TownKit, x: number, z: number, seed: number): void {
  for (let i = 0; i < 3; i++) {
    const [a, b] = [x + ((i * 7 + seed) % 5) * 0.055 - 0.1, z + ((i * 3 + seed) % 4) * 0.05 - 0.08];
    k.cyl('clay', a, 0, b, 0.028, 0.034, 0.05, 10);
    k.ball('clay', a, 0.075, b, 0.046);
    k.cyl('clay', a, 0.105, b, 0.03, 0.02, 0.03, 10);
  }
}

/** A clipped bush or small tree in a pot. */
function bush(k: TownKit, x: number, z: number, r = 0.075): void {
  k.cyl('clay', x, 0, z, r * 0.8, r * 0.6, r * 1.1, 10);
  k.ball('green', x, r * 1.8, z, r);
}

/** A palm in a court: ringed trunk and drooping fronds. */
function palm(k: TownKit, x: number, z: number, h: number): void {
  for (let i = 0; i < 6; i++) k.cyl('log', x + i * 0.012, (i / 6) * h, z, 0.022, 0.034 - i * 0.002, h / 6 + 0.005, 7);
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * TAU;
    for (const [r, y, d] of [[0.09, 0.03, 0.18], [0.24, -0.01, 0.15], [0.35, -0.1, 0.1]]) {
      const g = new SphereGeometry(1, 6, 4);
      k.add(g, i % 2 ? 'ivy' : 'green', new Vector3(x + 0.07 + Math.cos(a) * r, h + y, z + Math.sin(a) * r), new Euler(0, -a, r > 0.3 ? -0.9 : r > 0.2 ? -0.35 : 0.3, 'YXZ'), new Vector3(d * 0.6, 0.012, 0.035));
    }
  }
}

/** Awning on two poles in front of a face. */
function shade(k: TownKit, f: Face, y: number, along: number, w: number, reach = 0.26): void {
  const n = Math.max(3, Math.round(w / 0.08));
  for (let i = 0; i < n; i++) {
    const u = along - w / 2 + ((i + 0.5) / n) * w;
    for (let q = 0; q < 3; q++) f.box(i % 2 ? 'white' : 'cloth', (q + 0.5) * (reach / 3), y - q * 0.035 - q * q * 0.006, u, reach / 3 + 0.004, 0.014, w / n);
  }
  for (const s of [-1, 1]) {
    const p = f.point(reach, along + s * (w / 2 - 0.02));
    k.cyl('beam', p.x, 0, p.z, 0.01, 0.012, y - 0.09, 6);
  }
}

/** Low wall with a cap round part of a plot. */
function court(k: TownKit, wall: string, cap: string, runs: Array<[number, number, number, number]>, h: number, t = 0.08): void {
  for (const [x0, z0, x1, z1] of runs) {
    const [x, z, l, d] = [(x0 + x1) / 2, (z0 + z1) / 2, Math.abs(x1 - x0) + t, Math.abs(z1 - z0) + t];
    k.box(wall, x, 0, z, l, h, d);
    k.box(cap, x, h, z, l + 0.04, 0.03, d + 0.04);
  }
}

// ---- Rome --------------------------------------------------------------------------------------

/** Low tiled roof with a painted ridge. */
function tiled(k: TownKit, x: number, y: number, z: number, l: number, w: number, h: number, yaw = 0, wall = 'lime'): void {
  k.within(x, y, z, yaw, () => {
    gableEnds(k, wall, 0, 0, 0, l, w, h);
    gable(k, 'tiles', 0, 0, 0, l, w, h, 0.08, 0.045);
    // Round cover tiles run down the slope.
    const n = Math.round(l / 0.1);
    const len = Math.hypot(w / 2 + 0.08, h * (1 + 0.16 / w));
    for (let i = 0; i <= n; i++) for (const s of [-1, 1]) k.tube('tiles', -l / 2 - 0.05 + (i / n) * (l + 0.1), h + 0.05, 0, len, 0.013, 0.013, -Math.atan2(h, w / 2), -s * (PI / 2));
  });
}

/** Red-footed plaster wall block with small high windows. */
function villaBlock(k: TownKit, x: number, z: number, l: number, h: number, w: number, wall = 'lime'): void {
  k.box('ashlar', x, 0, z, l + 0.04, 0.07, w + 0.04);
  k.box(wall, x, 0, z, l, h, w);
  k.box('ochre', x, 0.07, z, l + 0.008, Math.min(0.16, h * 0.32), w + 0.008);
  k.box(TRIM, x, h - 0.03, z, l + 0.05, 0.035, w + 0.05);
}

const romeHouse: Draw = (k, _st, era, v) => {
  if (v === 0) {
    // Domus: wings round a court with a pool.
    const h = 0.56;
    villaBlock(k, 0, -0.56, 1.66, h + 0.16, 0.56);
    tiled(k, 0, h + 0.16, -0.56, 1.66, 0.56, 0.24);
    for (const s of [-1, 1]) {
      villaBlock(k, s * 0.6, 0.14, 0.46, h, 0.9);
      tiled(k, s * 0.6, h, 0.14, 0.9, 0.46, 0.18, PI / 2);
      casement(new Face(k, s * 0.6, 0.59, FRONT), 0.26, 0, 0.12, 0.16, { lit: true, frame: TRIM });
    }
    for (const z of [-0.12, 0.2]) casement(new Face(k, 0.83, z, 0), 0.26, 0, 0.11, 0.15, { lit: true, frame: TRIM });
    k.box('slab', 0, 0, 0.16, 0.74, 0.03, 0.92);
    k.box(TRIM, 0, 0.02, 0.1, 0.4, 0.05, 0.4);
    k.box('#4f9fb0', 0, 0.062, 0.1, 0.32, 0.012, 0.32);
    for (const x of [-0.3, 0.3]) for (const z of [-0.2, 0.12, 0.44]) column(k, TRIM, x, 0.02, z, 0.024, h - 0.06);
    door(new Face(k, 0, -0.28, FRONT), 0.02, 0, 0.2, 0.36, { frame: TRIM });
    court(k, 'lime', 'tiles', [[-0.4, 0.62, -0.16, 0.62], [0.16, 0.62, 0.4, 0.62]], 0.3);
    bush(k, -0.24, 0.76);
    bush(k, 0.24, 0.76);
  } else if (v === 1) {
    // Insula: flats over shops.
    villaBlock(k, 0, -0.08, 1.3, 1.16 + era * 0.04, 1.0, 'brick');
    const H = 1.16 + era * 0.04;
    const f = new Face(k, 0, 0.42, FRONT);
    const e = new Face(k, 0.65, -0.08, 0);
    for (const u of [-0.42, 0, 0.42]) {
      archway(f, 0.02, u, 0.26, 0.36, u ? 'black' : 'plank', TRIM);
      for (const y of [0.52, 0.86]) casement(f, y, u, 0.13, 0.2, { lit: (u * 10 + y * 7) % 2 > 0.6, frame: TRIM, shutters: 'plank' });
    }
    for (const u of [-0.28, 0.12]) for (const y of [0.2, 0.52, 0.86]) casement(e, y, u, 0.12, 0.18, { lit: y > 0.5, frame: TRIM });
    // Balcony round the first floor.
    k.box('plank', 0.04, 0.46, 0.0, 1.44, 0.03, 1.12);
    for (let i = 0; i < 12; i++) f.box('beam', 0.11, 0.49, -0.66 + i * 0.12, 0.014, 0.1, 0.014);
    f.box('beam', 0.11, 0.59, 0, 0.02, 0.018, 1.42);
    shade(k, f, 0.42, 0.42, 0.34, 0.3);
    k.box(TRIM, 0, H, -0.08, 1.42, 0.04, 1.12);
    k.add(pitched(1.46, 1.16, 0.34, 0.4), 'tiles', new Vector3(0, H + 0.04, -0.08));
    k.box('tiles', 0, H + 0.36, -0.08, 0.46, 0.04, 0.06);
    clutter(k, -0.36, 0.66, 2);
    sacks(k, 0.74, 0.62, 3, 4);
  } else {
    // Villa with a columned porch.
    villaBlock(k, -0.08, -0.22, 1.36, 0.66, 0.8);
    tiled(k, -0.08, 0.66, -0.22, 1.36, 0.8, 0.32);
    k.box('ashlar', -0.08, 0, 0.36, 1.2, 0.08, 0.4);
    for (let i = 0; i < 5; i++) column(k, TRIM, -0.6 + i * 0.26, 0.08, 0.48, 0.03, 0.46);
    k.box(TRIM, -0.08, 0.54, 0.36, 1.24, 0.05, 0.36);
    k.add(pitched(1.3, 0.5, 0.16, 1.3), 'tiles', new Vector3(-0.08, 0.59, 0.3));
    const f = new Face(k, -0.08, 0.18, FRONT);
    door(f, 0.08, 0, 0.22, 0.36, { frame: TRIM, double: true });
    for (const u of [-0.4, 0.4]) casement(f, 0.24, u, 0.14, 0.18, { lit: true, frame: TRIM });
    const e = new Face(k, 0.6, -0.22, 0);
    for (const u of [-0.2, 0.2]) casement(e, 0.3, u, 0.12, 0.18, { lit: true, frame: TRIM });
    villaBlock(k, 0.66, 0.5, 0.36, 0.42, 0.5);
    tiled(k, 0.66, 0.42, 0.5, 0.5, 0.36, 0.14, PI / 2);
    for (const x of [-0.72, -0.4, 0.24]) bush(k, x, 0.74, 0.065);
    clutter(k, 0.05, 0.74, 1);
  }
};

const romeStore: Draw = (k, _st, era) => {
  // Horreum: buttressed walls, slit vents, raised floor and loading ramp.
  k.box('ashlar', -0.06, 0, -0.2, 1.66, 0.12, 1.16);
  k.box('brick', -0.06, 0.1, -0.2, 1.56, 0.66, 1.06);
  tiled(k, -0.06, 0.76, -0.2, 1.56, 1.06, 0.42, 0, 'brick');
  const f = new Face(k, -0.06, 0.33, FRONT);
  const e = new Face(k, 0.72, -0.2, 0);
  for (let i = 0; i < 6; i++) f.box('ashlar', 0.03, 0, -0.75 + i * 0.3, 0.1, 0.62, 0.08);
  for (const u of [-0.6, -0.3, 0.3, 0.6]) f.box('black', 0.002, 0.46, u, 0.01, 0.12, 0.05);
  archway(f, 0.12, 0, 0.36, 0.48, 'plank', TRIM);
  archway(e, 0.12, 0, 0.34, 0.46, 'plank', TRIM);
  for (const u of [-0.4, 0.4]) e.box('ashlar', 0.03, 0, u, 0.1, 0.62, 0.08);
  if (era > 2) for (const s of [-1, 1]) column(k, TRIM, -0.06 + s * 0.26, 0, 0.5, 0.035, 0.6);
  steps(f, 0, 0.44, 3);
  for (let i = 0; i < 8; i++) {
    const [x, z] = [-0.78 + (i % 4) * 0.12, 0.58 + Math.floor(i / 4) * 0.12];
    k.cyl('clay', x, 0, z, 0.046, 0.016, 0.13, 10);
    k.cyl('clay', x, 0.13, z, 0.018, 0.04, 0.06, 8);
  }
  sacks(k, 0.52, 0.64, 5, 3);
  crate(k, 0.8, 0.52, 0.17, 0.2);
  flag(k, 0.86, 0, -0.84, 1.3, 0.36);
};

const romeBarracks: Draw = (k, _st, era) => {
  // A small fort: gatehouse, barrack block and drill yard within the wall.
  const W = 1.34;
  court(k, 'ashlar', TRIM, [[-W, -W, -W, W], [W, -W, W, W], [-W, W, -0.42, W], [0.42, W, W, W]], 0.4, 0.12);
  for (const [x, z, a] of [[W, 0, 0], [-0.86, W, FRONT], [0.86, W, FRONT]]) {
    const f = new Face(k, x, z, a);
    const n = a ? 4 : 13;
    for (let i = 0; i < n; i++) merlon(f, 0, 0.42, (i - (n - 1) / 2) * 0.2, 0.11, false);
  }
  villaBlock(k, 0, -0.92, 2.5, 0.72, 0.74);
  tiled(k, 0, 0.72, -0.92, 2.5, 0.74, 0.34);
  const f = new Face(k, 0, -0.55, FRONT);
  k.box('ashlar', 0, 0, -0.38, 2.3, 0.05, 0.34);
  for (let i = 0; i < 9; i++) column(k, TRIM, -1.08 + i * 0.27, 0.05, -0.27, 0.028, 0.44);
  k.add(pitched(2.4, 0.44, 0.13, 2.4), 'tiles', new Vector3(0, 0.49, -0.38));
  for (const u of [-0.8, 0, 0.8]) door(f, 0.05, u, 0.2, 0.36, { frame: TRIM });
  // Twin-towered gate.
  for (const s of [-1, 1]) {
    k.box('ashlar', s * 0.42, 0, W, 0.34, 0.96, 0.36);
    k.box(TRIM, s * 0.42, 0.52, W, 0.38, 0.03, 0.4);
    k.box(TRIM, s * 0.42, 0.94, W, 0.4, 0.04, 0.42);
    k.add(pitched(0.46, 0.46, 0.24, 0.02), 'tiles', new Vector3(s * 0.42, 0.98, W));
    herald(new Face(k, s * 0.42, W + 0.18, FRONT), 0, 0.88, 0, 0.17, 0.44);
    archway(new Face(k, s * 0.42 + 0.17, W, 0), 0.6, 0, 0.1, 0.2, 'black', TRIM);
  }
  k.box('ashlar', 0, 0.5, W, 0.54, 0.26, 0.26);
  const g = new Face(k, 0, W + 0.13, FRONT);
  g.relief('black', roundArch(0.4, 0.46, 0.01), -0.01, 0, 0);
  for (const u of [-0.17, 0, 0.17]) merlon(g, -0.02, 0.76, u, 0.1, false);
  dummy(k, -0.5, 0.42, 0.4);
  dummy(k, -0.1, 0.62, 1.1);
  target(k, -1.06, 0.36, -PI / 4);
  spearRack(k, 0.95, 0.3, -PI / 4, 6);
  for (let i = 0; i < 3; i++) shieldOn(f, 0.24, -0.42 + i * 0.2 + (i > 1 ? 0.24 : 0), 0.075);
  flag(k, 1.0, 0, 0.92, 1.3 + era * 0.05, 0.42);
};

const romeCapital: Draw = (k, _st, era) => {
  // Temple-palace on a high podium, colonnades on both sides of the forecourt.
  const t = 0.3;
  k.box('ashlar', 0, 0, 0, 2.86, 0.07, 2.86);
  k.box('slab', 0, 0.06, 0, 2.76, 0.02, 2.76);
  k.box('ashlar', 0, 0, -0.42, 1.86, t, 1.78);
  k.box(TRIM, 0, t - 0.04, -0.42, 1.94, 0.05, 1.86);
  const st = new Face(k, 0, 0.47, FRONT);
  for (let i = 0; i < 6; i++) st.box('slab', 0.05 * (6 - i - 0.5), 0.06, 0, 0.052, 0.045 * (i + 1), 1.24);
  for (const s of [-1, 1]) {
    k.box('ashlar', s * 0.72, 0, 0.62, 0.2, t + 0.05, 0.36);
    k.cyl('bronze', s * 0.72, t + 0.05, 0.66, 0.05, 0.08, 0.1, 10);
    k.ball('fire', s * 0.72, t + 0.18, 0.66, 0.05);
    k.smokeAt(s * 0.72, t + 0.3, 0.66);
  }
  const H = 0.96 + era * 0.04;
  k.box('lime', 0, t, -0.56, 1.24, H, 1.16);
  k.box('ochre', 0, t, -0.56, 1.25, 0.24, 1.17);
  const [x0, z0, z1] = [0.8, -1.2, 0.34];
  for (let i = 0; i < 6; i++) column(k, TRIM, -x0 + (i * x0 * 2) / 5, t, z1, 0.052, H);
  for (let i = 1; i < 6; i++) for (const s of [-1, 1]) column(k, TRIM, s * x0, t, z1 - (i * (z1 - z0)) / 5, 0.052, H);
  const y = t + H;
  k.box(TRIM, 0, y, -0.43, 1.78, 0.07, 1.72);
  k.box('cloth', 0, y + 0.07, -0.43, 1.74, 0.07, 1.68);
  k.box(TRIM, 0, y + 0.14, -0.43, 1.88, 0.04, 1.82);
  // Bronze studs along the coloured frieze.
  for (let i = 0; i < 10; i++) {
    k.ball('gold', -0.78 + i * 0.173, y + 0.105, 0.415, 0.02);
    k.ball('gold', 0.875, y + 0.105, -1.2 + i * 0.173, 0.02);
  }
  tiled(k, 0, y + 0.18, -0.43, 1.78, 1.82, 0.44, PI / 2, TRIM);
  const p = new Face(k, 0, 0.47, FRONT);
  pediment(p, TRIM, -0.02, y + 0.18, 0, 1.92, 0.48, 0.05);
  pediment(p, 'cloth', 0.02, y + 0.22, 0, 1.46, 0.34, 0.03);
  shieldOn(p, y + 0.34, 0, 0.085, 'gold');
  for (const u of [-0.32, 0.32]) k.ball('gold', u, y + 0.29, 0.53, 0.035);
  // Gilded finials at the roof corners and peak.
  for (const [x, yy] of [[-0.96, y + 0.2], [0, y + 0.7], [0.96, y + 0.2]]) {
    k.cone('gold', x, yy, 0.45, 0.05, 0.17, 6);
    k.ball('gold', x, yy + 0.17, 0.45, 0.03);
  }
  door(new Face(k, 0, 0.02, FRONT), t, 0, 0.3, 0.62, { double: true, frame: TRIM });
  // Stoas flanking the court.
  for (const s of [-1, 1]) {
    k.box('lime', s * 1.26, 0.07, 0.5, 0.14, 0.52, 1.6);
    for (let i = 0; i < 6; i++) column(k, TRIM, s * 1.02, 0.07, -0.24 + i * 0.3, 0.026, 0.5);
    k.within(s * 1.14, 0.57, 0.5, PI / 2, () => k.add(pitched(1.72, 0.46, 0.16, 1.72), 'tiles', new Vector3()));
  }
  // Column of victory with a gilded figure.
  k.box('ashlar', 0, 0.07, 1.12, 0.26, 0.14, 0.26);
  column(k, TRIM, 0, 0.21, 1.12, 0.05, 0.66);
  k.cone('gold', 0, 0.87, 1.12, 0.045, 0.2, 8);
  k.ball('gold', 0, 1.09, 1.12, 0.035);
  for (const s of [-1, 1]) k.tube('gold', 0, 1.0, 1.12, 0.15, 0.018, 0.004, 0.6, s > 0 ? 0 : PI);
  for (const x of [-0.6, 0.6]) bush(k, x, 1.2, 0.085);
  flag(k, 1.3, 0, 1.32, 1.5, 0.42);
};

// ---- East --------------------------------------------------------------------------------------

/**
 * A hipped roof whose slopes sag and whose corners sweep up: `l` by `w` at the eaves, `h` high, its
 * ridge along X, with ridge rolls and end tiles in the owner's colour.
 */
function sweptRoof(k: TownKit, mat: string, x: number, y: number, z: number, l: number, w: number, h: number, lift = 0.13): void {
  const [a, b] = [l / 2, w / 2];
  const [nx, nz] = l > 1 ? [18, 14] : [12, 10];
  const at = (px: number, pz: number): number => {
    const t = Math.min(1, Math.min((a - Math.abs(px)) / b, 1 - Math.abs(pz) / b));
    return h * (0.42 * t + 0.58 * t * t) + lift * Math.pow((Math.abs(px) / a) * (Math.abs(pz) / b), 5);
  };
  const pos: number[] = [];
  const q = (i: number, j: number): [number, number, number] => {
    // Rows gather at the hips so the creases stay sharp.
    const pz = -b + (j / nz) * w;
    const px = -a + (i / nx) * l;
    return [px, at(px, pz), pz];
  };
  for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) {
    const [p00, p10, p01, p11] = [q(i, j), q(i + 1, j), q(i, j + 1), q(i + 1, j + 1)];
    if ((i < nx / 2) === (j < nz / 2)) pos.push(...p00, ...p01, ...p11, ...p00, ...p11, ...p10);
    else pos.push(...p00, ...p01, ...p10, ...p10, ...p01, ...p11);
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
  g.computeVertexNormals();
  k.add(toCreasedNormals(g, 0.5), mat, new Vector3(x, y, z));
  // Painted eaves board under the edge, following its sweep.
  const seg = 8;
  const rim = (p: [number, number], r: [number, number]) => {
    for (let i = 0; i < seg; i++) {
      const [u0, u1] = [i / seg, (i + 1) / seg];
      bar(k, 'lacquer', [x + p[0] + (r[0] - p[0]) * u0, y - 0.022 + at(p[0] + (r[0] - p[0]) * u0, p[1] + (r[1] - p[1]) * u0), z + p[1] + (r[1] - p[1]) * u0], [x + p[0] + (r[0] - p[0]) * u1, y - 0.022 + at(p[0] + (r[0] - p[0]) * u1, p[1] + (r[1] - p[1]) * u1), z + p[1] + (r[1] - p[1]) * u1], 0.024);
    }
  };
  rim([-a, b], [a, b]);
  rim([a, b], [a, -b]);
  // Hips and ridge.
  const ridge = Math.max(0.02, a - b);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) for (let i = 0; i < 6; i++) {
    const p = (u: number): [number, number, number] => {
      const [px, pz] = [sx * (a - b * u), sz * b * (1 - u)];
      return [x + px, y + at(px, pz) + 0.012, z + pz];
    };
    bar(k, mat, p(i / 6), p((i + 1) / 6), 0.022);
    if (!i) k.cone('gold', p(0)[0], p(0)[1], p(0)[2], 0.018, 0.07, 6);
  }
  k.box('cloth', x, y + h - 0.01, z, ridge * 2 + 0.1, 0.07, 0.05);
  k.box(mat, x, y + h + 0.06, z, ridge * 2 + 0.14, 0.02, 0.065);
  for (const s of [-1, 1]) {
    k.cone('gold', x + s * (ridge + 0.05), y + h + 0.04, z, 0.035, 0.13, 6);
    k.ball('gold', x + s * (ridge + 0.05), y + h + 0.05, z, 0.034);
  }
}

/** A thin bar between two points: five sides and no ends, since hundreds go into one roof. */
function bar(k: TownKit, mat: string, p: [number, number, number], q: [number, number, number], r: number): void {
  const d = new Vector3(q[0] - p[0], q[1] - p[1], q[2] - p[2]);
  const len = d.length();
  k.add(new CylinderGeometry(r, r, len * 1.04, 5, 1, true), mat, new Vector3((p[0] + q[0]) / 2, (p[1] + q[1]) / 2, (p[2] + q[2]) / 2), new Euler().setFromQuaternion(new Quaternion().setFromUnitVectors(new Vector3(0, 1, 0), d.divideScalar(len))));
}

/** Lattice window: lamplit paper behind a red grid. */
function lattice(f: Face, y: number, along: number, w: number, h: number): void {
  f.box('glass', 0.004, y, along, 0.012, h, w);
  for (let i = 0; i <= 4; i++) f.box('beam', 0.012, y, along - w / 2 + (i / 4) * w, 0.018, h, 0.01);
  for (let i = 0; i <= 3; i++) f.box('beam', 0.012, y + (i / 3) * h - 0.005, along, 0.018, 0.01, w);
}

/** A pillared hall on a stone base; returns the height of its eaves. */
function hall(k: TownKit, x: number, z: number, l: number, w: number, o: { h?: number; base?: number; roof?: string; rise?: number; y?: number; eave?: number } = {}): number {
  const y0 = o.y ?? 0;
  const base = o.base ?? 0.12;
  const h = o.h ?? 0.46;
  const eave = o.eave ?? 0.18;
  if (base) {
    k.box('greyBrick', x, y0, z, l + 0.14, base, w + 0.14);
    k.box(TRIM, x, y0 + base - 0.025, z, l + 0.18, 0.03, w + 0.18);
  }
  const y = y0 + base;
  k.box('whitewash', x, y, z, l - 0.12, h, w - 0.12);
  const n = Math.max(2, Math.round(l / 0.3));
  const m = Math.max(2, Math.round(w / 0.3));
  for (let i = 0; i <= n; i++) for (const s of [-1, 1]) k.cyl('lacquer', x - l / 2 + (i / n) * l, y, z + (s * w) / 2, 0.026, 0.028, h, 10);
  for (let i = 1; i < m; i++) for (const s of [-1, 1]) k.cyl('lacquer', x + (s * l) / 2, y, z - w / 2 + (i / m) * w, 0.026, 0.028, h, 10);
  // Painted beam and brackets under the eaves.
  k.box('cloth', x, y + h - 0.07, z, l + 0.05, 0.045, w + 0.05);
  k.box('gold', x, y + h - 0.025, z, l + 0.06, 0.014, w + 0.06);
  for (let i = 0; i <= n * 2; i++) k.box('lacquer', x - l / 2 + (i / n / 2) * l, y + h - 0.02, z + w / 2 + 0.05, 0.035, 0.045, 0.1);
  for (let i = 0; i <= m * 2; i++) k.box('lacquer', x + l / 2 + 0.05, y + h - 0.02, z - w / 2 + (i / m / 2) * w, 0.1, 0.045, 0.035);
  const f = new Face(k, x, z + w / 2 - 0.06, FRONT);
  const e = new Face(k, x + l / 2 - 0.06, z, 0);
  for (let i = 0; i < n; i++) {
    const u = -l / 2 + ((i + 0.5) / n) * l;
    if (n % 2 && i === (n - 1) / 2) door(f, y, u, 0.18, h * 0.76, { mat: 'lacquer', double: true });
    else lattice(f, y + h * 0.28, u, 0.18, h * 0.44);
  }
  for (let i = 0; i < m; i++) lattice(e, y + h * 0.28, -w / 2 + ((i + 0.5) / m) * w, 0.17, h * 0.44);
  sweptRoof(k, o.roof ?? 'tiles', x, y + h, z, l + eave * 2, w + eave * 2, o.rise ?? (w + eave * 2) * 0.42);
  return y + h;
}

/** Paper lantern on a pole. */
function lantern(k: TownKit, x: number, z: number): void {
  k.cyl('lacquer', x, 0, z, 0.012, 0.016, 0.42, 6);
  k.ball('boxRed', x, 0.46, z, 0.05);
  k.cyl('gold', x, 0.5, z, 0.02, 0.03, 0.02, 8);
}

const eastHouse: Draw = (k, _st, era, v) => {
  if (v === 0) {
    hall(k, 0, -0.16, 1.2, 0.72, { h: 0.44 + era * 0.01 });
    steps(new Face(k, 0, 0.27, FRONT), 0, 0.26, 2);
    court(k, 'whitewash', 'tiles', [[-0.84, 0.72, -0.3, 0.72], [0.3, 0.72, 0.84, 0.72], [0.84, 0.3, 0.84, 0.72]], 0.2, 0.06);
    lantern(k, -0.28, 0.62);
    bush(k, 0.62, 0.5);
    clutter(k, -0.6, 0.52, 3);
  } else if (v === 1) {
    // Two storeys, the upper one set back.
    hall(k, 0, -0.06, 1.1, 0.96, { h: 0.42, rise: 0.3 });
    hall(k, 0, -0.06, 0.74, 0.6, { y: 0.66, base: 0.06, h: 0.3, rise: 0.36, eave: 0.16 });
    steps(new Face(k, 0, 0.49, FRONT), 0, 0.26, 2);
    lantern(k, 0.34, 0.76);
    lantern(k, -0.34, 0.76);
    clutter(k, 0.76, 0.6, 1);
  } else {
    // Main hall with a wing and a moon gate.
    hall(k, -0.06, -0.42, 1.2, 0.54, { h: 0.44 });
    hall(k, 0.52, 0.32, 0.42, 0.6, { h: 0.34, base: 0.08, eave: 0.12 });
    k.box('whitewash', -0.38, 0, 0.7, 0.94, 0.46, 0.07);
    k.add(pitched(1.02, 0.2, 0.08, 1.02), 'tiles', new Vector3(-0.38, 0.46, 0.7));
    const f = new Face(k, -0.38, 0.735, FRONT);
    f.relief('black', new CylinderGeometry(0.17, 0.17, 0.012, 28).rotateX(PI / 2), 0.002, 0.2, 0);
    for (let i = 0; i < 16; i++) k.ball('lacquer', -0.38 + Math.cos((i / 16) * TAU) * 0.175, 0.2 + Math.sin((i / 16) * TAU) * 0.175, 0.745, 0.02);
    bush(k, -0.7, 0.2, 0.09);
    bush(k, -0.2, 0.22, 0.07);
    barrel(k, 0.06, 0.1);
  }
};

const eastStore: Draw = (k) => {
  // Granary on posts with a yard of jars and sacks.
  for (const x of [-0.6, -0.2, 0.2, 0.6]) for (const z of [-0.62, -0.2, 0.2]) k.cyl('greyBrick', x, 0, z, 0.05, 0.07, 0.2, 8);
  k.box('plank', 0, 0.19, -0.2, 1.46, 0.05, 1.08);
  hall(k, 0, -0.2, 1.24, 0.86, { y: 0.24, base: 0, h: 0.5, rise: 0.5 });
  const f = new Face(k, 0, 0.17, FRONT);
  door(f, 0.24, 0, 0.32, 0.38, { double: true, mat: 'plank' });
  for (let i = 0; i < 4; i++) f.box('plank', 0.16 + 0.07 * (3 - i), 0, 0, 0.07, 0.055 * (i + 1), 0.34);
  for (let i = 0; i < 6; i++) {
    const [x, z] = [-0.78 + (i % 3) * 0.15, 0.56 + Math.floor(i / 3) * 0.15];
    k.ball('#6b4a34', x, 0.08, z, 0.066);
    k.cyl('cloth', x, 0.135, z, 0.036, 0.046, 0.02, 10);
  }
  sacks(k, 0.5, 0.62, 6, 2);
  crate(k, 0.78, 0.42, 0.18, 0.3);
  lantern(k, 0.24, 0.76);
  flag(k, 0.86, 0, -0.84, 1.4, 0.36);
};

const eastBarracks: Draw = (k, _st, era) => {
  const W = 1.34;
  court(k, 'greyBrick', 'tiles', [[-W, -W, -W, W], [W, -W, W, W], [-W, W, -0.46, W], [0.46, W, W, W]], 0.38, 0.1);
  hall(k, 0, -0.82, 2.1, 0.66, { h: 0.5 });
  steps(new Face(k, 0, -0.42, FRONT), 0, 0.3, 2);
  hall(k, -0.98, 0.32, 0.4, 0.96, { h: 0.34, base: 0.06, eave: 0.12 });
  // Gate tower over a dark arch.
  k.box('greyBrick', 0, 0, W - 0.04, 0.96, 0.56, 0.4);
  k.box(TRIM, 0, 0.54, W - 0.04, 1.02, 0.035, 0.46);
  archway(new Face(k, 0, W + 0.16, FRONT), 0, 0, 0.32, 0.42, 'black', TRIM);
  hall(k, 0, W - 0.04, 0.78, 0.28, { y: 0.57, base: 0, h: 0.26 + era * 0.01, rise: 0.26, eave: 0.14 });
  for (const s of [-1, 1]) herald(new Face(k, s * 0.34, W + 0.16, FRONT), 0, 0.48, 0, 0.13, 0.36);
  // A drum on its stand, targets and arms.
  k.add(new SphereGeometry(0.14, 16, 10).scale(1, 1, 0.75), 'boxRed', new Vector3(0.62, 0.3, -0.12));
  k.cyl('lacquer', 0.62, 0, -0.12, 0.03, 0.09, 0.2, 8);
  dummy(k, -0.1, 0.3, 0.4);
  dummy(k, 0.24, 0.52, 1.2);
  target(k, -0.5, 0.62, -PI / 4);
  spearRack(k, 1.0, 0.36, -PI / 4, 6);
  for (const x of [-1.14, 1.14]) flag(k, x, 0, W - 0.2, 1.15, 0.36);
};

const eastCapital: Draw = (k, _st, era) => {
  // Three-tiered palace on a balustraded terrace, with side pavilions.
  k.box('greyBrick', 0, 0, 0, 2.84, 0.12, 2.84);
  k.box(TRIM, 0, 0.1, 0, 2.88, 0.03, 2.88);
  k.box('greyBrick', 0, 0.12, -0.24, 2.3, 0.16, 1.94);
  k.box(TRIM, 0, 0.26, -0.24, 2.34, 0.03, 1.98);
  for (const [x0, z0, x1, z1] of [[-1.13, 0.72, -0.34, 0.72], [0.34, 0.72, 1.13, 0.72], [1.13, -1.18, 1.13, 0.72]]) {
    const n = Math.round(Math.hypot(x1 - x0, z1 - z0) / 0.11);
    for (let i = 0; i <= n; i++) k.box(TRIM, x0 + ((x1 - x0) * i) / n, 0.28, z0 + ((z1 - z0) * i) / n, 0.026, 0.13, 0.026);
    k.box(TRIM, (x0 + x1) / 2, 0.38, (z0 + z1) / 2, Math.max(0.03, x1 - x0), 0.022, Math.max(0.03, z1 - z0));
  }
  const f = new Face(k, 0, 0.74, FRONT);
  for (let i = 0; i < 6; i++) f.box('slab', 0.05 * (6 - i - 0.5), 0.1, 0, 0.052, 0.03 * (i + 1), 0.6);
  const roof = era >= 3 ? 'goldTile' : 'tiles';
  const a = hall(k, 0, -0.3, 1.7, 1.24, { y: 0.29, base: 0.06, h: 0.5, rise: 0.36, eave: 0.22, roof });
  const b = hall(k, 0, -0.3, 1.16, 0.78, { y: a + 0.2, base: 0.06, h: 0.32, rise: 0.3, eave: 0.2, roof });
  hall(k, 0, -0.3, 0.7, 0.42, { y: b + 0.17, base: 0.05, h: 0.24, rise: 0.34, eave: 0.18, roof });
  for (const s of [-1, 1]) {
    herald(new Face(k, s * 0.36, 0.34, FRONT), 0.04, 0.8, 0, 0.13, 0.4);
    // Corner pavilions on the lower terrace.
    hall(k, s * 1.06, 1.06, 0.36, 0.36, { y: 0.12, base: 0.05, h: 0.34, rise: 0.3, eave: 0.12 });
    // Guardian beasts on plinths by the stair.
    k.box(TRIM, s * 0.46, 0.12, 1.02, 0.16, 0.12, 0.2);
    k.ball('gold', s * 0.46, 0.3, 1.0, 0.07);
    k.ball('gold', s * 0.46, 0.39, 1.06, 0.05);
  }
  k.cyl('bronze', 0, 0.12, 1.16, 0.1, 0.07, 0.13, 12);
  k.ball('fire', 0, 0.26, 1.16, 0.05);
  k.smokeAt(0, 0.36, 1.16);
  flag(k, 1.32, 0, 0.3, 1.5, 0.42);
  flag(k, -1.32, 0, 1.32, 1.5, 0.42);
};

// ---- Desert ------------------------------------------------------------------------------------

/** Dome on a drum with a gilt finial: a swelling onion, a pointed shell or a low round cap. */
function dome(k: TownKit, st: TownStyle, x: number, y: number, z: number, r: number, drum = r * 0.45): number {
  const wall = 'ashlar';
  const sh = st.shape ?? 'round';
  k.cyl(wall, x, y, z, r * 0.98, r, drum, 20);
  k.cyl(TRIM, x, y + drum - 0.02, z, r * 1.07, r * 1.04, 0.035, 20);
  if (r > 0.3) for (let i = 0; i < 10; i++) {
    const f = new Face(k, x, z, (i / 10) * TAU);
    f.relief('glass', arch(r * 0.24, drum * 0.62, 0.01), r * 0.97, y + drum * 0.14, 0);
    f.relief(TRIM, archFrame(r * 0.24, drum * 0.62, 0.016, 0.022), r * 0.97, y + drum * 0.14, 0);
  }
  const pts = sh === 'onion' ? [[0.96, 0], [1.1, 0.2], [1.14, 0.42], [1.05, 0.7], [0.8, 0.98], [0.48, 1.2], [0.2, 1.4], [0.04, 1.62]]
    : sh === 'pointed' ? [[1, 0], [1.0, 0.25], [0.93, 0.52], [0.76, 0.8], [0.5, 1.05], [0.24, 1.22], [0.03, 1.36]]
      : [[1.04, 0], [1.0, 0.18], [0.9, 0.4], [0.7, 0.62], [0.42, 0.77], [0.16, 0.83], [0.02, 0.85]];
  const line = pts.map(([a, b]) => new Vector2(a * r, b * r));
  k.add(new LatheGeometry(line, r > 0.3 ? 24 : 16), st.dome, new Vector3(x, y + drum, z));
  if (r > 0.17) {
    // Ribs catch the light.
    const n = r > 0.3 ? 12 : 8;
    for (let i = 0; i < n; i++) for (let q = 0; q + 1 < line.length; q++) {
      const a = (i / n) * TAU + 0.13;
      const p = (v: Vector2): [number, number, number] => [x + Math.cos(a) * v.x, y + drum + v.y, z + Math.sin(a) * v.x];
      bar(k, sh === 'round' ? 'lead' : 'gilt', p(line[q]), p(line[q + 1]), 0.006 + r * 0.012);
    }
  }
  const top = y + drum + pts.at(-1)![1] * r;
  k.cyl('gold', x, top - 0.02, z, 0.008, 0.02, 0.12 + r * 0.2, 6);
  k.ball('gold', x, top + 0.03, z, 0.022 + r * 0.05);
  k.ball('gold', x, top + 0.08 + r * 0.14, z, 0.014 + r * 0.03);
  return top;
}

/** Tall pointed arch in a tiled frame, the gateway of the great houses. */
function iwan(st: TownStyle, f: Face, y: number, w: number, h: number, along = 0): void {
  f.box('ashlar', 0.03, y, along, 0.14, h, w);
  for (const s of [-1, 1]) f.box(st.dome, 0.102, y + 0.03, along + s * (w / 2 - 0.05), 0.012, h - 0.08, 0.055);
  f.box(st.dome, 0.102, y + h - 0.09, along, 0.012, 0.055, w - 0.05);
  f.relief('black', arch(w * 0.56, h * 0.74, 0.01), 0.1, y, along);
  f.relief('gilt', archFrame(w * 0.56, h * 0.74, 0.022, 0.03), 0.1, y, along);
  f.box(TRIM, 0.03, y + h, along, 0.19, 0.04, w + 0.05);
}

/** Flat-roofed block with a parapet, roof beams and lamplit slits. */
function cube(k: TownKit, x: number, y: number, z: number, l: number, h: number, w: number, wall = 'lime', o: { teeth?: boolean; beams?: boolean } = {}): void {
  k.box(wall, x, y, z, l, h, w);
  k.box('slab', x, y + h, z, l - 0.08, 0.012, w - 0.08);
  for (const s of [-1, 1]) {
    k.box(wall, x, y + h, z + s * (w / 2 - 0.025), l, 0.07, 0.05);
    k.box(wall, x + s * (l / 2 - 0.025), y + h, z, 0.05, 0.07, w);
  }
  const f = new Face(k, x, z + w / 2, FRONT);
  const e = new Face(k, x + l / 2, z, 0);
  if (o.beams !== false) {
    for (let i = 0; i < Math.round(l / 0.13); i++) f.box('beam', 0.02, y + h - 0.07, -l / 2 + 0.07 + i * 0.13, 0.07, 0.024, 0.024);
    for (let i = 0; i < Math.round(w / 0.13); i++) e.box('beam', 0.02, y + h - 0.07, -w / 2 + 0.07 + i * 0.13, 0.07, 0.024, 0.024);
  }
  if (o.teeth) for (const [face, len] of [[f, l], [e, w], [new Face(k, x, z - w / 2, PI / 2), l], [new Face(k, x - l / 2, z, PI), w]] as [Face, number][]) {
    const n = Math.round(len / 0.13);
    // Stepped teeth.
    for (let i = 0; i < n; i++) {
      const u = (i - (n - 1) / 2) * (len / n);
      face.box(wall, -0.025, y + h + 0.06, u, 0.05, 0.05, 0.085);
      face.box(wall, -0.025, y + h + 0.11, u, 0.05, 0.035, 0.04);
    }
  }
}

/** Narrow pointed window with a carved frame. */
function slit(f: Face, y: number, along: number, w = 0.08, h = 0.18): void {
  f.relief('glass', arch(w, h, 0.012), 0, y, along);
  f.relief(TRIM, archFrame(w, h, 0.018, 0.028), 0, y, along);
}

/** Overhanging timber bay with a lattice. */
function bay(f: Face, y: number, along: number, w = 0.26): void {
  f.box('beam', 0.07, y, along, 0.16, 0.025, w + 0.03);
  f.box('plank', 0.07, y + 0.025, along, 0.14, 0.22, w);
  for (let i = 0; i < 4; i++) f.box('glass', 0.142, y + 0.08, along + (i - 1.5) * (w / 4.4), 0.008, 0.12, w / 7);
  f.box('beam', 0.08, y + 0.24, along, 0.2, 0.025, w + 0.06);
  for (const s of [-1, 1]) f.box('beam', 0.04, y - 0.06, along + s * w * 0.35, 0.08, 0.06, 0.02);
}

/** Outside stair climbing along a face. */
function stair(f: Face, wall: string, h: number, from: number, dir: number): void {
  const n = Math.round(h / 0.05);
  for (let i = 0; i < n; i++) f.box(wall, 0.07, 0, from + dir * i * 0.05, 0.14, (i + 1) * (h / n), 0.052);
}

const isRound = (st: TownStyle) => st.shape === 'round';

const desertHouse: Draw = (k, st, era, v) => {
  const H = 0.5 + era * 0.01;
  if (v === 0) {
    // Stacked cubes with a roof terrace.
    cube(k, -0.12, 0, -0.16, 1.24, H, 0.98);
    cube(k, -0.4, H, -0.34, 0.68, 0.42, 0.6, 'ochre');
    cube(k, 0.6, 0, 0.18, 0.46, 0.38, 0.6, 'ashlar');
    const f = new Face(k, -0.12, 0.33, FRONT);
    door(f, 0.02, 0.3, 0.19, 0.34, {});
    slit(f, 0.2, 0);
    slit(new Face(k, -0.4, -0.04, FRONT), H + 0.12, 0, 0.1, 0.2);
    slit(new Face(k, -0.06, -0.34, 0), H + 0.12, 0);
    slit(new Face(k, 0.83, 0.18, 0), 0.12, 0);
    stair(new Face(k, 0.5, -0.4, 0), 'ashlar', H, -0.2, 1);
    if (isRound(st)) bay(new Face(k, -0.4, -0.04, FRONT), H + 0.06, 0, 0.3);
    // Shade cloth over the terrace.
    for (const x of [0.02, 0.44]) for (const z of [-0.3, 0.24]) k.cyl('beam', x, H, z, 0.011, 0.011, z > 0 ? 0.28 : 0.36, 6);
    for (let i = 0; i < 6; i++) k.add(new BoxGeometry(0.085, 0.014, 0.66), i % 2 ? 'white' : 'cloth', new Vector3(0.02 + i * 0.084, H + 0.33 - Math.sin(((i + 0.5) / 6) * PI) * 0.03, -0.03), new Euler(0.14, 0, 0));
    clutter(k, -0.5, 0.56, 2);
    clutter(k, 0.1, 0.5, 4);
    palm(k, -0.8, 0.7, 0.86);
  } else if (v === 1) {
    // Domed house.
    cube(k, 0, 0, -0.12, 1.14, H + 0.12, 1.04, 'lime', { teeth: true, beams: false });
    dome(k, st, 0, H + 0.12, -0.12, 0.38, 0.14);
    const f = new Face(k, 0, 0.4, FRONT);
    iwan(st, f, 0, 0.42, H + 0.24);
    for (const u of [-0.4, 0.4]) slit(f, 0.22, u);
    const e = new Face(k, 0.57, -0.12, 0);
    for (const u of [-0.28, 0.06, 0.36]) slit(e, 0.22, u);
    shade(k, e, 0.5, -0.2, 0.34, 0.24);
    clutter(k, 0.72, 0.5, 1);
    bush(k, -0.4, 0.66);
    k.cyl('ashlar', -0.7, 0, 0.62, 0.11, 0.12, 0.12, 12);
    k.cyl('#4f9fb0', -0.7, 0.115, 0.62, 0.085, 0.085, 0.01, 12);
  } else {
    // Court house, with a wind tower where the summers are worst.
    cube(k, -0.06, 0, -0.5, 1.5, H + 0.1, 0.56, 'lime', { teeth: true });
    cube(k, -0.58, 0, 0.2, 0.46, H - 0.04, 0.86, 'ochre');
    const f = new Face(k, -0.06, -0.22, FRONT);
    for (const u of [-0.5, -0.24, 0.02]) f.relief('black', arch(0.18, 0.34, 0.01), 0, 0.02, u);
    for (const u of [-0.5, -0.24, 0.02]) f.relief(TRIM, archFrame(0.18, 0.34, 0.022, 0.03), 0, 0.02, u);
    slit(new Face(k, -0.58, 0.63, FRONT), 0.18, 0);
    slit(new Face(k, 0.69, -0.5, 0), 0.24, 0);
    court(k, 'lime', TRIM, [[-0.36, 0.66, 0.02, 0.66], [0.38, 0.66, 0.7, 0.66], [0.7, -0.2, 0.7, 0.66]], 0.28);
    if (st.shape === 'onion') {
      k.box('ashlar', 0.46, H, -0.5, 0.28, 0.72, 0.28);
      for (const a of [0, FRONT]) for (const u of [-0.07, 0, 0.07]) new Face(k, 0.46 + (a ? 0 : 0.14), -0.5 + (a ? 0.14 : 0), a).box('black', 0, H + 0.4, u, 0.012, 0.24, 0.036);
      k.box(TRIM, 0.46, H + 0.7, -0.5, 0.34, 0.035, 0.34);
    } else dome(k, st, 0.4, H + 0.1, -0.5, 0.21, 0.08);
    palm(k, 0.24, 0.16, 0.9);
    k.cyl('ashlar', 0.42, 0, 0.36, 0.13, 0.14, 0.09, 8);
    k.cyl('#4f9fb0', 0.42, 0.082, 0.36, 0.1, 0.1, 0.012, 8);
    if (isRound(st)) bay(new Face(k, -0.58, 0.63, FRONT), 0.24, 0, 0.26);
  }
};

const desertStore: Draw = (k, st, era) => {
  // Bazaar: a row of small domes over arched shops with awnings.
  cube(k, -0.06, 0, -0.28, 1.62, 0.56, 0.98, 'ashlar', { teeth: era > 2, beams: false });
  for (const x of [-0.58, -0.06, 0.46]) dome(k, st, x, 0.56, -0.28, 0.21, 0.07);
  const f = new Face(k, -0.06, 0.21, FRONT);
  const e = new Face(k, 0.75, -0.28, 0);
  for (const u of [-0.52, 0, 0.52]) {
    f.relief('black', arch(0.3, 0.42, 0.01), 0, 0, u);
    f.relief(TRIM, archFrame(0.3, 0.42, 0.026, 0.035), 0, 0, u);
    shade(k, f, 0.46, u, 0.42, 0.3);
    const p = f.point(0.2, u);
    k.box('plank', p.x, 0, p.z, 0.32, 0.12, 0.14);
    for (let i = 0; i < 5; i++) k.ball(['grain', 'boxRed', 'sage', 'boxOchre', 'white'][(i + Math.round(u * 4) + 4) % 5], p.x - 0.12 + i * 0.06, 0.135, p.z, 0.03);
  }
  archway(e, 0, 0, 0.32, 0.42, 'plank', TRIM);
  clutter(k, 0.8, 0.34, 3);
  sacks(k, 0.66, 0.7, 4, 6);
  crate(k, -0.8, 0.74, 0.16, 0.4);
  // Rolled carpets.
  for (let i = 0; i < 4; i++) k.tube(['cloth', 'boxOchre', 'boxRed', 'sage'][i], 0.02, 0.03 + (i > 2 ? 0.05 : 0), 0.72 + (i % 3) * 0.065, 0.36, 0.03, 0.03);
  flag(k, 0.88, 0, -0.86, 1.35, 0.36);
};

/** Round corner tower with a balcony and a small dome. */
function cornerTower(k: TownKit, st: TownStyle, x: number, z: number, r: number, h: number, wall = 'ashlar'): void {
  k.cyl(wall, x, 0, z, r, r * 1.16, h, 16);
  for (const v of [0.4, 0.7]) k.cyl(st.dome, x, h * v, z, r * 1.06, r * 1.08, 0.035, 16);
  k.cyl(TRIM, x, h - 0.06, z, r * 1.34, r * 1.02, 0.08, 16);
  for (let i = 0; i < 10; i++) k.box(wall, x + Math.cos((i / 10) * TAU) * r * 1.22, h + 0.02, z + Math.sin((i / 10) * TAU) * r * 1.22, 0.05, 0.075, 0.05, -(i / 10) * TAU);
  dome(k, st, x, h, z, r * 0.86, r * 0.7);
}

const desertBarracks: Draw = (k, st, era) => {
  // A square fort: corner towers, a high gate, arcaded rooms round the yard.
  const W = 1.28;
  const wall = 'ashlar';
  for (const [x, z, l, d] of [[0, -W, W * 2, 0.16], [-W, 0, 0.16, W * 2], [W, 0, 0.16, W * 2], [-0.8, W, 0.96, 0.16], [0.8, W, 0.96, 0.16]]) {
    k.box(wall, x, 0, z, l, 0.5, d);
    const n = Math.round(Math.max(l, d) / 0.14);
    for (let i = 0; i < n; i++) {
      const u = (i - (n - 1) / 2) * 0.14;
      k.box(wall, x + (l > d ? u : 0), 0.5, z + (l > d ? 0 : u), 0.08, 0.075, 0.08);
      k.box(wall, x + (l > d ? u : 0), 0.575, z + (l > d ? 0 : u), 0.045, 0.035, 0.045);
    }
  }
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) cornerTower(k, st, sx * W, sz * W, 0.17, 0.78 + (sz < 0 ? 0.12 : 0));
  const g = new Face(k, 0, W, FRONT);
  iwan(st, g, 0, 0.64, 0.84 + era * 0.02);
  for (const s of [-1, 1]) herald(g, 0.11, 0.42, s * 0.56, 0.14, 0.34);
  cube(k, 0, 0, -0.9, 2.2, 0.62, 0.62, 'lime', { teeth: false });
  dome(k, st, 0, 0.62, -0.9, 0.27, 0.12);
  const f = new Face(k, 0, -0.59, FRONT);
  for (let i = 0; i < 7; i++) {
    f.relief(i === 3 ? 'plank' : 'black', arch(0.2, 0.38, 0.01), 0, 0, -0.9 + i * 0.3);
    f.relief(TRIM, archFrame(0.2, 0.38, 0.022, 0.03), 0, 0, -0.9 + i * 0.3);
  }
  dummy(k, -0.4, 0.2, 0.4);
  dummy(k, 0, 0.42, 1.2);
  target(k, -0.92, 0.2, -PI / 4);
  spearRack(k, 0.86, 0.24, -PI / 4, 6);
  barrel(k, 0.9, -0.36);
  flag(k, 0.98, 0, 0.9, 1.35, 0.42);
};

const desertCapital: Draw = (k, st, era) => {
  // Domed palace behind a gatehouse, with slender towers at its corners.
  k.box('ashlar', 0, 0, 0, 2.84, 0.1, 2.84);
  k.box('slab', 0, 0.08, 0, 2.74, 0.03, 2.74);
  const [l, w, h] = [2.06, 1.5, 0.84];
  k.within(0, 0.1, -0.4, 0, () => {
    cube(k, 0, 0, 0, l, h, w, 'lime', { teeth: true, beams: false });
    k.box('ashlar', 0, 0, 0, l + 0.05, 0.12, w + 0.05);
    k.box(st.dome, 0, h - 0.13, 0, l + 0.012, 0.055, w + 0.012);
    const f = new Face(k, 0, w / 2, FRONT);
    const e = new Face(k, l / 2, 0, 0);
    iwan(st, f, 0, 0.72, h + 0.36);
    for (const u of [-0.8, -0.54, 0.54, 0.8]) for (const y of [0.18, 0.46]) slit(f, y, u, 0.12, 0.2);
    for (const u of [-0.54, -0.27, 0, 0.27, 0.54]) for (const y of [0.18, 0.46]) slit(e, y, u, 0.12, 0.2);
    k.box('ashlar', 0, h, -0.08, 1.12, 0.2, 1.12);
    k.box(TRIM, 0, h + 0.19, -0.08, 1.16, 0.03, 1.16);
    dome(k, st, 0, h + 0.2, -0.08, 0.5, 0.24);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) dome(k, st, sx * 0.76, h, sz * 0.46, 0.17, 0.09);
    if (isRound(st)) for (const s of [-1, 1]) {
      // Half domes lean on the great one.
      dome(k, st, s * 0.62, h, -0.08, 0.3, 0.1);
    }
  });
  // Slender towers with a balcony.
  const tall = 1.7 + era * 0.05;
  for (const [x, z] of [[-1.18, 0.42], [1.18, 0.42], [1.18, -1.22], [-1.18, -1.22]]) {
    k.cyl('ashlar', x, 0, z, 0.1, 0.15, 0.4, 12);
    k.cyl('lime', x, 0.4, z, 0.072, 0.09, tall - 0.4, 12);
    for (const v of [0.45, 0.8]) k.cyl(st.dome, x, tall * v, z, 0.088, 0.092, 0.05, 12);
    k.cyl(TRIM, x, tall * 0.84, z, 0.13, 0.08, 0.07, 12);
    k.cyl(TRIM, x, tall * 0.84 + 0.07, z, 0.135, 0.135, 0.05, 12);
    if (isRound(st)) {
      k.cone('lead', x, tall, z, 0.1, 0.36, 12);
      k.ball('gold', x, tall + 0.38, z, 0.022);
    } else dome(k, st, x, tall, z, 0.082, 0.03);
  }
  // Forecourt: pool, palms and a tiled gate wall.
  k.box(TRIM, 0, 0.1, 0.94, 0.34, 0.05, 0.5);
  k.box('#4f9fb0', 0, 0.142, 0.94, 0.26, 0.012, 0.42);
  for (const x of [-0.5, 0.5]) palm(k, x, 0.86, 1.0);
  for (const s of [-1, 1]) {
    k.box('ashlar', s * 0.86, 0.1, 1.34, 0.96, 0.32, 0.1);
    for (let i = 0; i < 7; i++) k.box('ashlar', s * 0.86 + (i - 3) * 0.135, 0.42, 1.34, 0.08, 0.06, 0.08);
    k.box('ashlar', s * 0.34, 0.1, 1.34, 0.16, 0.5, 0.16);
    k.ball(st.dome, s * 0.34, 0.64, 1.34, 0.085);
    k.ball('gold', s * 0.34, 0.74, 1.34, 0.022);
    herald(new Face(k, s * 0.62, 1.39, FRONT), 0, 0.42, 0, 0.13, 0.28);
    bush(k, s * 0.9, 1.06, 0.08);
  }
  flag(k, 1.3, 0, 1.34, 1.35, 0.42);
  k.smokeAt(-0.7, 1.1, -0.9);
};

// ---- Stables, siege workshops and academies ------------------------------------------------------

/** Trough, hay and rails of a stable yard; the horses are loaded models. */
function paddock(k: TownKit, props: Prop[]): void {
  k.box('ashlar', 0.05, 0, 1.12, 0.5, 0.15, 0.2);
  k.box('#4f8f9c', 0.05, 0.13, 1.12, 0.43, 0.026, 0.13);
  for (const [x, z, r] of [[1.12, -0.02, 0.17], [1.2, 0.24, 0.13]]) k.tube('straw', x - 0.12, r, z, 0.24, r, r, 0, 0.4);
  props.push(['real/horse-bay', 0.75, 0, 0.55, 0.92, 0.7], ['real/horse-grey', 0.1, 0, 0.35, 0.9, 2.4], ['real/horse-chestnut', 0.95, 0, 1.02, 0.9, -1.7]);
}

/** Timber, wheels and the engine in hand before a workshop. */
function engineYard(k: TownKit, era: number, props: Prop[]): void {
  for (let j = 0; j < 3; j++) for (let i = 0; i < 3 - j; i++) k.tube('log', -1.2, 0.065 + j * 0.11, 1.12 + (i + j / 2) * 0.13, 0.85, 0.064, 0.064);
  for (let i = 0; i < 4; i++) k.box(i % 2 ? 'plank' : 'beam', 1.14, i * 0.04, -0.08, 0.5, 0.035, 0.26, i * 0.05);
  for (let i = 0; i < 2; i++) {
    const g = new TorusGeometry(0.15, 0.024, 6, 20);
    k.add(g, 'beam', new Vector3(1.0 + i * 0.13, 0.17, 0.2 + i * 0.04), new Euler(0.2, 0, 0));
    for (let a = 0; a < 4; a++) k.add(new BoxGeometry(0.29, 0.022, 0.022), 'plank', new Vector3(1.0 + i * 0.13, 0.17, 0.2 + i * 0.04), new Euler(0.2, 0, (a * PI) / 4));
  }
  props.push([era === 4 ? 'proc/fieldcannon' : era === 3 ? 'proc/trebuchet' : 'proc/catapult', 0.72, 0, 0.78, era === 3 ? 1.35 : 1.15, 0.35 + PI / 2]);
}

/** Forge under a lean-to with its chimney, on the +X side. */
function forge(k: TownKit, wall: string, x: number, z: number, h: number): void {
  k.box(wall, x - 0.1, 0, z - 0.22, 0.32, h, 0.3);
  k.box(TRIM, x - 0.1, h, z - 0.22, 0.38, 0.05, 0.36);
  k.smokeAt(x - 0.1, h + 0.06, z - 0.22);
  k.box('ashlar', x, 0, z + 0.1, 0.42, 0.26, 0.32);
  k.box('fire', x, 0.26, z + 0.1, 0.3, 0.03, 0.22);
  k.add(new BoxGeometry(0.98, 0.045, 0.8), 'tiles', new Vector3(x + 0.2, 0.84, z + 0.14), new Euler(0.22, 0, 0));
  for (const [a, b] of [[-0.24, 0.5], [0.62, 0.5]]) k.box('beam', x + a, 0, z + b, 0.05, 0.75, 0.05);
  k.box('beam', x + 0.42, 0, z + 0.3, 0.12, 0.16, 0.12);
  k.box('iron', x + 0.42, 0.16, z + 0.3, 0.19, 0.06, 0.08);
}

/** Dark stalls with half doors along a face. */
function stalls(f: Face, n: number, w: number, h: number, pointed = false): void {
  for (let i = 0; i < n; i++) {
    const u = (i - (n - 1) / 2) * w;
    if (pointed) {
      f.relief('black', arch(w * 0.68, h, 0.01), 0, 0, u);
      f.relief(TRIM, archFrame(w * 0.68, h, 0.026, 0.035), 0, 0, u);
    } else f.box('black', 0.004, 0, u, 0.012, h, w * 0.74);
    f.box('plank', 0.03, 0.02, u, 0.03, 0.22, w * 0.64);
    f.box('beam', 0.034, 0.23, u, 0.036, 0.024, w * 0.66);
  }
}

type Work = (k: TownKit, st: TownStyle, era: number, props: Prop[]) => number;

const romeStable: Work = (k, _st, era, props) => {
  villaBlock(k, 0, -0.86, 2.7, 0.66, 0.9);
  tiled(k, 0, 0.66, -0.86, 2.7, 0.9, 0.38);
  stalls(new Face(k, 0, -0.4, FRONT), 6, 0.43, 0.46);
  for (let i = 0; i < 7; i++) column(k, TRIM, -1.29 + i * 0.43, 0, -0.16, 0.03, 0.46);
  k.add(pitched(2.78, 0.46, 0.13, 2.78), 'tiles', new Vector3(0, 0.47, -0.24));
  villaBlock(k, -1.02, 0.5, 0.6, 0.52, 0.8);
  tiled(k, -1.02, 0.52, 0.5, 0.8, 0.6, 0.24, PI / 2);
  door(new Face(k, -1.02, 0.91, FRONT), 0.02, 0, 0.2, 0.36, { frame: TRIM });
  court(k, 'ashlar', TRIM, [[-0.5, 1.38, 0.34, 1.38], [0.8, 1.38, 1.38, 1.38], [1.38, -0.3, 1.38, 1.38]], 0.22);
  paddock(k, props);
  flag(k, -0.6, 0, 1.3, 1.25 + era * 0.03, 0.4);
  return 1.1;
};

const eastStable: Work = (k, _st, era, props) => {
  hall(k, 0, -0.86, 2.3, 0.66, { h: 0.5, base: 0.06 });
  stalls(new Face(k, 0, -0.56, FRONT), 6, 0.37, 0.44);
  hall(k, -1.0, 0.5, 0.42, 0.62, { h: 0.36, base: 0.06, eave: 0.13 });
  court(k, 'greyBrick', 'tiles', [[-0.6, 1.36, 0.3, 1.36], [0.8, 1.36, 1.36, 1.36], [1.36, -0.2, 1.36, 1.36]], 0.24, 0.07);
  // Gate posts with a beam across.
  for (const x of [0.36, 0.74]) k.cyl('lacquer', x, 0, 1.36, 0.03, 0.035, 0.72, 8);
  k.box('lacquer', 0.55, 0.62, 1.36, 0.56, 0.05, 0.05);
  k.add(pitched(0.68, 0.2, 0.09, 0.68), 'tiles', new Vector3(0.55, 0.7, 1.36));
  paddock(k, props);
  lantern(k, -0.52, 1.1);
  flag(k, -1.3, 0, 1.3, 1.25 + era * 0.03, 0.4);
  return 1.2;
};

const desertStable: Work = (k, st, era, props) => {
  cube(k, 0, 0, -0.86, 2.7, 0.66, 0.9, 'lime', { teeth: true });
  stalls(new Face(k, 0, -0.41, FRONT), 6, 0.43, 0.5, true);
  cube(k, -1.02, 0, 0.46, 0.6, 0.56, 0.84, 'ashlar', { teeth: true, beams: false });
  dome(k, st, -1.02, 0.56, 0.46, 0.24, 0.08);
  door(new Face(k, -1.02, 0.88, FRONT), 0.02, 0, 0.2, 0.36, {});
  slit(new Face(k, 1.35, -0.86, 0), 0.24, 0, 0.12, 0.24);
  shade(k, new Face(k, -0.72, 0.46, 0), 0.52, 0, 0.6, 0.34);
  court(k, 'lime', TRIM, [[-0.5, 1.38, 0.34, 1.38], [0.8, 1.38, 1.38, 1.38], [1.38, -0.3, 1.38, 1.38]], 0.22);
  paddock(k, props);
  palm(k, 1.2, 1.2, 0.95);
  flag(k, -0.6, 0, 1.3, 1.25 + era * 0.03, 0.4);
  return 1.1;
};

const romeWorkshop: Work = (k, _st, era, props) => {
  villaBlock(k, -0.62, -0.5, 1.5, 0.98, 1.66, 'brick');
  tiled(k, -0.62, 0.98, -0.5, 1.66, 1.5, 0.5, PI / 2, 'brick');
  const f = new Face(k, -0.62, 0.33, FRONT);
  archway(f, 0, 0, 0.78, 0.86, 'black', TRIM);
  for (const s of [-1, 1]) f.box('ashlar', 0.05, 0, s * 0.66, 0.12, 0.96, 0.14);
  const e = new Face(k, 0.13, -0.5, 0);
  for (const u of [-0.55, 0, 0.55]) casement(e, 0.5, u, 0.2, 0.26, { frame: TRIM, lit: true });
  shieldOn(f, 1.16, 0, 0.12);
  forge(k, 'brick', 0.5, -0.98, 1.45);
  engineYard(k, era, props);
  flag(k, -1.4, 0, 1.0, 1.3, 0.4);
  return 1.5;
};

const eastWorkshop: Work = (k, _st, era, props) => {
  hall(k, -0.6, -0.56, 1.4, 1.36, { h: 0.86, base: 0.08, rise: 0.62, eave: 0.2 });
  const f = new Face(k, -0.6, 0.1, FRONT);
  f.box('black', 0.02, 0.02, 0, 0.03, 0.72, 0.8);
  for (const s of [-1, 1]) f.box('lacquer', 0.1, 0.02, s * 0.5, 0.05, 0.7, 0.36);
  f.box('gold', 0.05, 0.74, 0, 0.03, 0.03, 0.9);
  forge(k, 'greyBrick', 0.56, -0.98, 1.35);
  engineYard(k, era, props);
  lantern(k, -0.02, 0.5);
  flag(k, -1.4, 0, 0.8, 1.3, 0.4);
  return 1.5;
};

const desertWorkshop: Work = (k, st, era, props) => {
  cube(k, -0.62, 0, -0.52, 1.5, 0.94, 1.6, 'ashlar', { teeth: true, beams: false });
  dome(k, st, -0.62, 0.94, -0.6, 0.46, 0.14);
  iwan(st, new Face(k, -0.62, 0.28, FRONT), 0, 1.1, 1.14);
  const e = new Face(k, 0.13, -0.52, 0);
  for (const u of [-0.5, 0, 0.5]) slit(e, 0.42, u, 0.16, 0.3);
  forge(k, 'ashlar', 0.52, -0.98, 1.4);
  engineYard(k, era, props);
  flag(k, -1.4, 0, 0.9, 1.35, 0.4);
  return 1.6;
};

const romeAcademy: Work = (k, _st, era) => {
  // Domed library behind a columned porch.
  k.box('ashlar', 0, 0, 0, 2.7, 0.08, 2.7);
  k.box('slab', 0, 0.07, 0, 2.6, 0.02, 2.6);
  const [x, z, r] = [0, -0.42, 0.82];
  k.cyl('ashlar', x, 0.08, z, r + 0.05, r + 0.06, 0.12, 36);
  k.cyl('lime', x, 0.2, z, r, r, 0.74, 36);
  k.cyl(TRIM, x, 0.56, z, r + 0.02, r + 0.02, 0.035, 36);
  k.cyl(TRIM, x, 0.92, z, r + 0.07, r + 0.04, 0.06, 36);
  for (let i = 0; i < 12; i++) {
    const f = new Face(k, x + Math.cos((i / 12) * TAU) * r, z - Math.sin((i / 12) * TAU) * r, (i / 12) * TAU);
    casement(f, 0.64, 0, 0.15, 0.2, { lit: true, frame: TRIM });
  }
  for (let i = 0; i < 3; i++) k.cyl('ashlar', x, 0.98 + i * 0.05, z, r - 0.03 - i * 0.07, r - 0.03 - i * 0.07, 0.05, 36);
  const line = Array.from({ length: 11 }, (_, i) => new Vector2(Math.cos((i / 10) * 1.4) * (r - 0.16), Math.sin((i / 10) * 1.4) * 0.5));
  k.add(new LatheGeometry(line, 36), 'bronze', new Vector3(x, 1.11, z));
  k.cyl(TRIM, x, 1.58, z, 0.12, 0.13, 0.04, 16);
  // Porch.
  k.box('ashlar', 0, 0.08, 0.6, 1.36, 0.12, 0.7);
  k.box('lime', 0, 0.2, 0.36, 1.2, 0.72, 0.3);
  for (let i = 0; i < 6; i++) column(k, TRIM, -0.6 + i * 0.24, 0.2, 0.86, 0.042, 0.66);
  k.box(TRIM, 0, 0.86, 0.6, 1.36, 0.06, 0.64);
  k.box('cloth', 0, 0.92, 0.6, 1.33, 0.05, 0.61);
  tiled(k, 0, 0.97, 0.5, 0.84, 1.36, 0.32, PI / 2, TRIM);
  const f = new Face(k, 0, 0.93, FRONT);
  pediment(f, TRIM, 0, 0.97, 0, 1.44, 0.35, 0.04);
  k.ball('gold', 0, 1.1, 0.97, 0.055);
  door(new Face(k, 0, 0.51, FRONT), 0.2, 0, 0.26, 0.5, { frame: TRIM, double: true });
  for (let i = 0; i < 4; i++) f.box('slab', 0.05 * (4 - i - 0.5), 0.08, 0, 0.052, 0.03 * (i + 1), 1.0);
  for (const s of [-1, 1]) {
    k.box('ashlar', s * 1.0, 0.08, 1.0, 0.2, 0.16, 0.2);
    k.cone('gold', s * 1.0, 0.24, 1.0, 0.05, 0.24, 8);
    k.ball('gold', s * 1.0, 0.51, 1.0, 0.04);
    bush(k, s * 1.12, 0.5, 0.09);
    bush(k, s * 1.12, 0.1, 0.09);
  }
  flag(k, 1.24, 0, 1.24, 1.3 + era * 0.03, 0.4);
  return 1.7;
};

const eastAcademy: Work = (k, _st, era) => {
  // A tall pagoda beside a hall of study.
  k.box('greyBrick', 0, 0, 0, 2.7, 0.08, 2.7);
  k.box(TRIM, 0, 0.07, 0, 2.74, 0.02, 2.74);
  let y = 0.08;
  const tiers = 3 + Math.min(2, era - 2);
  for (let i = 0; i < tiers; i++) {
    const w = 0.92 - i * 0.12;
    y = hall(k, -0.6, -0.6, w, w, { y, base: i ? 0.05 : 0.12, h: 0.36 - i * 0.02, rise: i === tiers - 1 ? 0.4 : 0.2, eave: 0.15 }) + (i === tiers - 1 ? 0 : 0.11);
  }
  k.cyl('gold', -0.6, y + 0.4, -0.6, 0.012, 0.03, 0.42, 8);
  for (let i = 0; i < 4; i++) k.cyl('gold', -0.6, y + 0.48 + i * 0.07, -0.6, 0.055 - i * 0.01, 0.06 - i * 0.01, 0.02, 12);
  hall(k, 0.62, -0.5, 0.94, 1.1, { y: 0.08, h: 0.42 });
  hall(k, -0.62, 0.72, 1.0, 0.56, { y: 0.08, h: 0.36, base: 0.08 });
  // Pond with a stepping bridge.
  k.cyl(TRIM, 0.62, 0.08, 0.78, 0.42, 0.44, 0.04, 24);
  k.cyl('#3f8f97', 0.62, 0.105, 0.78, 0.37, 0.37, 0.02, 24);
  for (let i = 0; i < 7; i++) k.box('lacquer', 0.32 + i * 0.1, 0.12 + Math.sin(((i + 0.5) / 7) * PI) * 0.09, 0.78, 0.1, 0.03, 0.18);
  for (const [a, b] of [[0.48, 0.98], [0.8, 0.6], [0.84, 0.94]]) k.cyl('green', a, 0.124, b, 0.05, 0.05, 0.008, 10);
  bush(k, 1.16, 0.4, 0.1);
  bush(k, 0.1, 1.18, 0.09);
  lantern(k, 0.14, 0.42);
  flag(k, 1.26, 0, 1.24, 1.3, 0.4);
  return y + 0.6;
};

const desertAcademy: Work = (k, st, era) => {
  // House of learning: arcaded court, great dome and an observatory tower.
  k.box('ashlar', 0, 0, 0, 2.7, 0.08, 2.7);
  k.box('slab', 0, 0.07, 0, 2.6, 0.02, 2.6);
  k.within(0, 0.08, 0, 0, () => {
    cube(k, 0.16, 0, -0.66, 2.1, 0.74, 1.1, 'lime', { teeth: true, beams: false });
    k.box(st.dome, 0.16, 0.62, -0.66, 2.112, 0.05, 1.112);
    dome(k, st, 0.16, 0.74, -0.66, 0.46, 0.2);
    iwan(st, new Face(k, 0.16, -0.11, FRONT), 0, 0.6, 1.0);
    for (const u of [-0.8, -0.5, 0.5, 0.8]) slit(new Face(k, 0.16, -0.11, FRONT), 0.22, u, 0.14, 0.28);
    for (const u of [-0.36, 0, 0.36]) slit(new Face(k, 1.21, -0.66, 0), 0.22, u, 0.14, 0.28);
    // Side ranges round the court.
    cube(k, -0.98, 0, 0.42, 0.46, 0.5, 1.4, 'ochre', { beams: false });
    const f = new Face(k, -0.75, 0.42, 0);
    for (let i = 0; i < 4; i++) {
      f.relief('black', arch(0.22, 0.36, 0.01), 0, 0, -0.5 + i * 0.32);
      f.relief(st.dome, archFrame(0.22, 0.36, 0.026, 0.035), 0, 0, -0.5 + i * 0.32);
    }
    slit(new Face(k, -0.98, 1.12, FRONT), 0.14, 0, 0.13, 0.24);
  });
  cornerTower(k, st, -0.98, -0.94, 0.24, 1.36 + era * 0.05);
  // Armillary sphere on a plinth, and a star pool.
  k.cyl('ashlar', 0.94, 0.08, 0.78, 0.15, 0.18, 0.2, 8);
  for (const [a, b] of [[0, 0], [PI / 2, 0], [PI / 4, 0.6]]) k.add(new TorusGeometry(0.17, 0.014, 6, 28), 'gold', new Vector3(0.94, 0.47, 0.78), new Euler(a, b, 0));
  k.ball('gold', 0.94, 0.47, 0.78, 0.045);
  k.cyl(TRIM, 0.16, 0.08, 0.62, 0.27, 0.28, 0.06, 8);
  k.cyl('#4f9fb0', 0.16, 0.125, 0.62, 0.22, 0.22, 0.02, 8);
  palm(k, 0.6, 1.1, 1.0);
  palm(k, -0.4, 1.1, 0.85);
  bush(k, 1.18, 0.2, 0.09);
  flag(k, 1.24, 0, 1.24, 1.3, 0.4);
  return 1.7;
};

const WORKS: Record<NonNullable<TownStyle['own']>, Partial<Record<string, Work>>> = {
  rome: { stable: romeStable, workshop: romeWorkshop, academy: romeAcademy },
  east: { stable: eastStable, workshop: eastWorkshop, academy: eastAcademy },
  desert: { stable: desertStable, workshop: desertWorkshop, academy: desertAcademy },
};

/** The nation's own stable, workshop or academy; its height, or null for the common design. */
export function nationWorks(k: TownKit, kind: string, era: number, props: Prop[]): number | null {
  const own = k.style?.own;
  const draw = own && era >= 2 && era <= 4 ? WORKS[own][kind] : undefined;
  return draw ? draw(k, k.style!, era, props) : null;
}

const DESIGNS: Record<NonNullable<TownStyle['own']>, Record<string, Draw>> = {
  rome: { house: romeHouse, storehouse: romeStore, barracks: romeBarracks, capital: romeCapital },
  east: { house: eastHouse, storehouse: eastStore, barracks: eastBarracks, capital: eastCapital },
  desert: { house: desertHouse, storehouse: desertStore, barracks: desertBarracks, capital: desertCapital },
};

/** Draws a building in the nation's own manner; false where it uses the common design. */
export function nationTown(k: TownKit, kind: string, era: number, v: number, st: TownStyle): boolean {
  if (!st.own || era < 2 || era > 4) return false;
  const draw = DESIGNS[st.own][kind];
  if (!draw) return false;
  draw(k, st, era, v % 3);
  return true;
}
