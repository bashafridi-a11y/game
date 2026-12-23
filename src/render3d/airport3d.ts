import { CylinderGeometry, TorusGeometry, Vector3 } from 'three';
import { BAYS, RUNWAY_Y, bayCount } from '../entities/airport';
import { KINDS } from '../entities/types';
import { TRIM, Face, flag } from './stoneCastle';
import { FRONT, TAU, casement, crate, door, vault, vaultEnd, type TownKit } from './townKit';
import { block, container, curtainWall, dish, drums, flatRoof, hazardStrip, lamp, mast, ring, sandbags, spireMast, vent } from './townModern';

/**
 * The airport: a runway across the middle with a bay for every aircraft on
 * both sides (the ground plan is entities/airport.ts, which the simulation
 * parks by), hangars and the control tower along the back where they hide
 * nothing, fuel and stores low along the front. Tile units, centre at 0.
 */

const { PI } = Math;
const HALF = KINDS.airfield.size / 2;
/** Middle of the runway and its width, in building space. */
const RZ = RUNWAY_Y - HALF;
const RW = 0.9;
/** Where a bay is in building space, and which way its aircraft faces (1 toward +Z). */
const bays = (era: number) => BAYS.slice(0, bayCount(era)).map((b) => ({ x: b.x - HALF, z: b.y - HALF, s: b.h > 0 ? 1 : -1 }));

/** Height of the paving above the ground, for what stands on it. */
export const paving = (era: number): number => (era <= 5 ? 0.024 : era === 6 ? 0.027 : 0.095);

/** Dashes down the middle, edge lines and bars at both ends of the runway. */
function markings(k: TownKit, y: number, paint: string): void {
  for (let i = 0; i < 11; i++) k.box(paint, -1.75 + i * 0.35, y, RZ, 0.19, 0.006, 0.032);
  for (const s of [-1, 1]) {
    k.box(paint, 0, y, RZ + s * (RW / 2 - 0.04), 4.9, 0.006, 0.02);
    for (let i = 0; i < 6; i++) k.box(paint, s * 2.22, y, RZ + (i - 2.5) * 0.125, 0.3, 0.006, 0.06);
  }
}

function windsock(k: TownKit, x: number, z: number): void {
  k.cyl('white', x, 0, z, 0.012, 0.016, 0.7, 6);
  k.tube('cloth', x, 0.67, z, 0.32, 0.055, 0.025, -0.12, -0.4);
}

/** Tanker for the aircraft. */
function fuelTruck(k: TownKit, x: number, z: number, yaw: number, cab: string, tank: string): void {
  k.within(x, 0, z, yaw, () => {
    k.box('black', 0, 0.05, 0, 0.56, 0.025, 0.12);
    k.box(cab, 0.22, 0.06, 0, 0.13, 0.15, 0.16);
    k.box('curtain', 0.28, 0.13, 0, 0.02, 0.06, 0.13);
    k.tube(tank, -0.25, 0.15, 0, 0.38, 0.085, 0.085);
    for (const v of [-0.22, -0.06, 0.1]) k.tube('steelwork', v, 0.15, 0, 0.015, 0.09, 0.09);
    for (const a of [-0.17, -0.06, 0.2]) for (const b of [-1, 1]) k.add(new CylinderGeometry(0.042, 0.042, 0.025, 12).rotateX(PI / 2), 'black', new Vector3(a, 0.042, b * 0.075));
  });
}

/** Round-roofed hangar with its doors open toward the runway. */
function hangar(k: TownKit, x: number, z: number, w: number, d: number, h: number, skin: string, doors: string): void {
  k.within(x, 0, z, PI / 2, () => {
    vault(k, skin, 0, 0, 0, d, w, h);
    const n = 4;
    for (let i = 0; i <= n; i++) vault(k, 'steelwork', -d / 2 + 0.02 + (i / n) * (d - 0.04), 0, 0, 0.03, w + 0.04, h + 0.02);
    vaultEnd(k, skin, d / 2 - 0.08, 0, 0, w - 0.05, h - 0.02, 0.03);
    vaultEnd(k, 'black', -d / 2 + 0.12, 0, 0, w - 0.06, h - 0.03, 0.03);
    const o = new Face(k, -d / 2 + 0.08, 0, PI);
    for (const s of [-1, 1]) for (let i = 0; i < 2; i++) {
      const u = s * w * (0.29 + i * 0.1);
      o.box(doors, 0.02 + i * 0.02, 0, u, 0.02, h * Math.sqrt(Math.max(0, 1 - (u / (w / 2)) ** 2)) - 0.04, w * 0.11);
    }
    o.box('cloth', 0.05, h * 0.78, 0, 0.02, 0.09, w * 0.46);
    o.box('paneLit', 0.055, h * 0.74, 0, 0.02, 0.018, w * 0.4);
  });
}

/** Industrial Era: a grass field with a cinder apron, timber and iron hangars and a brick watch tower. */
function aerodrome(k: TownKit): void {
  // The front is left as open field, with a cinder track to the stores.
  k.box('earth', 0, 0, -0.83, 4.92, 0.014, 3.26);
  k.box('gravel', -1.45, 0, 2.02, 1.8, 0.012, 0.66);
  k.box('gravel', 0.72, 0, 1.3, 0.95, 0.012, 0.5, 0.35);
  k.box('gravel', -0.62, 0.001, 1.3, 0.32, 0.012, 1.15);
  k.box('gravel', 0, 0.004, -0.8, 4.86, 0.014, 1.3);
  k.box('tarmac', 0, 0.006, RZ, 4.94, 0.016, RW);
  markings(k, 0.022, 'white');
  for (const { x, z, s } of bays(5)) {
    k.box('concrete', x, 0.008, z, 1.04, 0.016, 1.02);
    k.box('concrete', x, 0.007, z + s * 0.55, 0.42, 0.014, 0.3);
    for (const e of [-1, 1]) k.box('white', x + e * 0.49, 0.024, z, 0.025, 0.005, 0.94);
    k.box('white', x, 0.024, z - s * 0.45, 0.98, 0.005, 0.025);
    k.box('yellow', x, 0.024, z + s * 0.1, 0.022, 0.005, 0.7);
    for (const e of [-1, 1]) k.box('beam', x + e * 0.2, 0.02, z + s * 0.24, 0.1, 0.03, 0.03);
  }
  hangar(k, -1.72, -1.95, 1.34, 0.92, 0.68, 'sheetGreen', 'plankGrey');
  hangar(k, -0.26, -1.95, 1.34, 0.92, 0.68, 'sheet', 'plankGrey');
  // Watch office with the glazed lookout on its roof.
  k.within(1.5, 0, -1.98, 0, () => {
    k.box('brick', 0, 0, 0, 1.5, 0.46, 0.8);
    const f = new Face(k, 0, 0.4, FRONT);
    const e = new Face(k, 0.75, 0, 0);
    for (const a of [-0.58, -0.3, 0.3, 0.58]) casement(f, 0.14, a, 0.16, 0.2, { frame: 'white', lit: a > 0, bars: [1, 1] });
    for (const a of [-0.2, 0.18]) casement(e, 0.14, a, 0.16, 0.2, { frame: 'white', lit: a < 0, bars: [1, 1] });
    door(f, 0, 0, 0.18, 0.32, { mat: 'boxRed', frame: 'white' });
    k.box(TRIM, 0, 0.43, 0, 1.54, 0.05, 0.84);
    flatRoof(k, 'brick', 0, 0.47, 0, 1.5, 0.8);
    k.box('brick', 0.3, 0.46, -0.05, 0.54, 0.5, 0.54);
    k.box('cloth', 0.3, 0.8, -0.05, 0.555, 0.09, 0.555);
    k.box('slab', 0.3, 0.95, -0.05, 0.74, 0.04, 0.74);
    k.box('pane', 0.3, 0.99, -0.05, 0.54, 0.22, 0.54);
    for (const a of [-1, 0, 1]) for (const b of [-1, 0, 1]) if (a || b) k.box('white', 0.3 + a * 0.265, 0.99, -0.05 + b * 0.265, 0.03, 0.22, 0.03);
    k.cone('sheetRust', 0.3, 1.21, -0.05, 0.5, 0.2, 4, PI / 4);
    for (const a of [-1, 1]) for (const b of [-1, 1]) k.box('white', 0.3 + a * 0.35, 0.99, -0.05 + b * 0.35, 0.014, 0.1, 0.014);
    flag(k, 0.3, 1.4, -0.05, 0.45, 0.36);
    mast(k, -0.5, 0.48, -0.1, 0.7, 0.09);
  });
  // The front: fuel, spares and a grass verge.
  windsock(k, 2.3, 1.0);
  fuelTruck(k, 0.75, 1.3, 0.35, 'boxRed', 'boxRed');
  drums(k, -2.2, 1.95, 6, 'olive');
  drums(k, -1.7, 2.1, 3, 'boxRed');
  crate(k, -0.95, 2.1, 0.22, 0.3);
  crate(k, -0.68, 2.16, 0.17, -0.2);
  crate(k, -0.9, 1.84, 0.15, 0.7);
  sandbags(k, 1.75, 1.95, PI / 4, 0.7);
  sandbags(k, 2.05, 1.65, 0, 0.5);
  for (const x of [-2.36, 2.36]) for (const z of [0.86, -0.32]) k.ball('paneLit', x, 0.05, z, 0.03);
}

/** Modern Era: concrete aprons, steel hangars, a glass-fronted terminal and a tall control tower. */
function airbase(k: TownKit): void {
  k.box('concrete', 0, 0, 0, 4.94, 0.02, 4.94);
  k.box('tarmac', 0, 0.006, RZ, 4.94, 0.022, RW);
  markings(k, 0.028, 'white');
  for (let i = 0; i < 13; i++) for (const s of [-1, 1]) k.ball(s > 0 ? 'paneLit' : 'hazard', -2.4 + i * 0.4, 0.034, RZ + s * (RW / 2 + 0.03), 0.018);
  for (const { x, z, s } of bays(6)) {
    k.box('tarmac', x, 0.004, z, 1.06, 0.022, 1.02);
    for (const e of [-1, 1]) k.box('yellow', x + e * 0.5, 0.026, z, 0.028, 0.006, 0.98);
    hazardStrip(k, x, 0.012, z - s * 0.48, 0.96, true);
    k.box('yellow', x, 0.026, z + s * 0.16, 0.024, 0.006, 0.76);
    k.box('white', x, 0.026, z + s * 0.42, 0.34, 0.006, 0.03);
  }
  hangar(k, -1.72, -1.94, 1.4, 0.94, 0.78, 'sheet', 'sheetTan');
  hangar(k, -0.24, -1.94, 1.4, 0.94, 0.78, 'sheet', 'sheetTan');
  // Terminal, with the tower rising from its end.
  k.within(1.5, 0.02, -1.97, 0, () => {
    k.box('render', 0, 0, 0, 1.74, 0.46, 0.84);
    curtainWall(new Face(k, 0, 0.42, FRONT), 0.1, 0, 1.6, 0.3, 11, 2);
    curtainWall(new Face(k, 0.87, 0, 0), 0.1, 0, 0.7, 0.3, 5, 2);
    k.box('cloth', 0, 0.41, 0, 1.755, 0.05, 0.855);
    flatRoof(k, 'render', 0, 0.46, 0, 1.74, 0.84);
    k.box('render', 0, 0.36, 0.5, 0.8, 0.03, 0.22);
    vent(k, -0.6, 0.47, -0.12, 0.2);
    vent(k, -0.3, 0.47, -0.12, 0.2);
    dish(k, -0.48, 0.47, 0.2, 0.17, -PI / 4);
    const [x, z] = [0.42, -0.06];
    k.cyl('render', x, 0.46, z, 0.17, 0.22, 0.98, 16);
    k.cyl('cloth', x, 1.16, z, 0.182, 0.187, 0.14, 16);
    k.cyl('concrete', x, 1.42, z, 0.44, 0.24, 0.12, 8, PI / 8);
    k.cyl('curtain', x, 1.54, z, 0.46, 0.38, 0.25, 8, PI / 8);
    for (let i = 0; i < 8; i++) new Face(k, x, z, (i / 8) * TAU + PI / 8).box('white', 0.42, 1.54, 0, 0.04, 0.25, 0.022);
    k.cyl('concrete', x, 1.79, z, 0.42, 0.5, 0.06, 8, PI / 8);
    k.cyl('cloth', x, 1.8, z, 0.425, 0.46, 0.025, 8, PI / 8);
    dish(k, x - 0.1, 1.85, z - 0.05, 0.14, 0.5);
    mast(k, x + 0.14, 1.85, z + 0.05, 0.5, 0.05);
  });
  // The front corners: fuel farm, containers, a tanker and the floodlights.
  windsock(k, 2.36, 0.95);
  for (const z of [1.1, 1.52]) {
    k.tube('white', -2.2, 0.2, z, 0.74, 0.16, 0.16);
    for (const x of [-2.05, -1.62]) k.box('steelwork', x, 0, z, 0.05, 0.1, 0.24);
    k.tube('cloth', -1.9, 0.2, z, 0.1, 0.165, 0.165);
  }
  hazardStrip(k, -1.84, 0.02, 0.85, 0.96, true);
  fuelTruck(k, 1.8, 1.05, 0.25, 'white', 'yellow');
  container(k, 1.75, 0.02, 1.65, 'boxBlue', 0.08, 0.6);
  container(k, -0.9, 0.02, 2.2, 'olive', 0, 0.6);
  drums(k, -0.3, 2.14, 6);
  crate(k, 0.35, 2.2, 0.2, 0.2);
  for (const x of [-2.36, 1.2, 2.36]) lamp(k, x, 2.34, 0.62, 6);
  flag(k, 2.34, 0.02, 2.0, 1.15, 0.4);
}

/** Nuclear Era: a ceramic deck edged with light, eight hexagonal pads and a control spire. */
function skyport(k: TownKit): void {
  k.box('ceramicDark', 0, 0, 0, 4.94, 0.05, 4.94);
  k.box('ceramic', 0, 0.02, 0, 4.8, 0.05, 4.8);
  k.box('tarmac', 0, 0.03, RZ, 4.94, 0.05, RW);
  for (const s of [-1, 1]) k.box('glow', 0, 0.066, RZ + s * (RW / 2 - 0.02), 4.94, 0.02, 0.03);
  for (let i = 0; i < 9; i++) k.box('white', -1.8 + i * 0.45, 0.078, RZ, 0.26, 0.006, 0.03);
  for (const s of [-1, 1]) for (let i = 0; i < 3; i++) for (const e of [-1, 1]) k.box('glow', s * (2.0 + i * 0.16), 0.078, RZ + e * 0.09, 0.03, 0.006, 0.2, s * e * 0.6);
  for (const { x, z, s } of bays(7)) {
    k.cyl('ceramicDark', x, 0.03, z, 0.55, 0.57, 0.055, 6, PI / 6);
    k.cyl('ceramic', x, 0.05, z, 0.49, 0.49, 0.042, 6, PI / 6);
    k.add(new TorusGeometry(0.515, 0.013, 4, 6).rotateX(PI / 2), 'glow', new Vector3(x, 0.09, z));
    k.box('ceramicDark', x, 0.03, z + s * 0.55, 0.34, 0.052, 0.2);
    k.box('ceramicDark', x, 0.09, z + s * 0.2, 0.024, 0.006, 0.4);
  }
  // Hangar halls let into one long hall.
  for (const x of [-1.72, -0.24]) k.within(x, 0.06, -1.95, 0, () => {
    block(k, 0, 0, 0, 1.36, 0.66, 0.9, 0.2);
    const f = new Face(k, 0, 0.45, FRONT);
    f.box('black', 0, 0.02, 0, 0.03, 0.4, 0.96);
    f.box('glow', 0.012, 0.42, 0, 0.03, 0.025, 1.0);
    for (const s of [-1, 1]) f.box('ceramicDark', 0.02, 0, s * 0.54, 0.06, 0.5, 0.08);
    f.box('cloth', 0.02, 0.47, 0, 0.03, 0.08, 0.7);
    for (const s of [-0.3, 0.3]) k.box('ceramicDark', s, 0.655, -0.02, 0.3, 0.03, 0.3);
  });
  // Control spire.
  k.within(1.62, 0.06, -1.95, 0, () => {
    block(k, 0, 0, 0, 1.4, 0.4, 0.88, 0.12);
    const f = new Face(k, 0, 0.44, FRONT);
    f.box('curtain', 0, 0.1, -0.2, 0.02, 0.2, 0.8);
    k.cyl('ceramic', 0.2, 0.36, 0, 0.15, 0.27, 1.1, 20);
    k.cyl('cloth', 0.2, 0.95, 0, 0.19, 0.205, 0.1, 20);
    k.cyl('ceramicDark', 0.2, 1.4, 0, 0.44, 0.2, 0.1, 28);
    k.cyl('curtain', 0.2, 1.5, 0, 0.47, 0.43, 0.2, 28);
    k.cyl('ceramic', 0.2, 1.7, 0, 0.32, 0.49, 0.1, 28);
    ring(k, 0.2, 1.71, 0, 0.49, 0.014);
    spireMast(k, 0.2, 1.8, 0, 0.55, 0.07);
    dish(k, -0.42, 0.4, 0, 0.2, 0.6, 'ceramic');
  });
  // Energy cells and beacons along the front.
  for (const x of [-1.2, 0, 1.2]) {
    k.box('ceramicDark', x, 0.06, 2.24, 0.62, 0.05, 0.22);
    for (let i = -1; i <= 1; i++) {
      k.cyl('ceramic', x + i * 0.19, 0.1, 2.24, 0.065, 0.075, 0.2, 14);
      ring(k, x + i * 0.19, 0.24, 2.24, 0.07, 0.01);
    }
  }
  for (const x of [-2.3, 2.3]) for (const z of [-0.36, 0.78, 2.3]) {
    k.cyl('ceramicDark', x, 0.06, z, 0.03, 0.05, 0.16, 10);
    k.ball('glow', x, 0.25, z, 0.04);
  }
  flag(k, -2.3, 0.06, 1.95, 1.05, 0.4);
}

export function drawAirport(k: TownKit, era: number): boolean {
  if (era < 5) return false;
  (era === 5 ? aerodrome : era === 6 ? airbase : skyport)(k);
  return true;
}
