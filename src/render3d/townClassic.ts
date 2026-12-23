import { CylinderGeometry, Euler, LatheGeometry, Shape, SphereGeometry, Vector2, Vector3 } from 'three';
import { TRIM, Face, arrowLoop, cupola, flag, flat, gothicWindow, herald, ivy, keep, merlon, pitched, spire } from './stoneCastle';
import {
  FRONT, TAU, archway, barrel, cart, casement, chimney, column, crate, door, dummy, fence, framing, gable, gableEnds, logPile, pediment, sacks, shieldOn, spearRack, target, tent, washing,
  type TownKit,
} from './townKit';
import { signalMast, stocks, timberStack, yardAnchor } from './yard3d';

/**
 * Town buildings of the Medieval and Gunpowder Eras: half-timbered cottages
 * and a turreted keep, then brick and stone townhouses, warehouses and a domed
 * citadel. Roofs are slate or clay by team, as on the castles.
 */

const { PI } = Math;

/** Stone steps up to a face. */
function steps(f: Face, along: number, w: number, n: number, rise = 0.04, run = 0.07, mat = 'slab'): void {
  for (let i = 0; i < n; i++) f.box(mat, run * (n - i - 0.5), 0, along, run, rise * (i + 1), w + (n - i) * 0.05);
}

/** Dormer window sitting on a roof slope. */
function dormer(k: TownKit, f: Face, roof: string, wall: string, out: number, y: number, along: number, w = 0.2): void {
  f.box(wall, out - 0.12, y, along, 0.26, 0.2, w);
  casement(new Face(k, f.point(out + 0.01, along).x, f.point(out + 0.01, along).z, yawOf(f)), y + 0.04, 0, w * 0.55, 0.13, { lit: true });
  f.profile(roof, pitched(0.34, w + 0.08, 0.13, 0.34), out - 0.12, y + 0.2, along);
}
/** The yaw a Face was made with. */
function yawOf(f: Face): number {
  const a = f.point(0, 0);
  const b = f.point(1, 0);
  return Math.atan2(-(b.z - a.z), b.x - a.x);
}

/** Half-timbered house: stone ground floor, jettied upper storey, steep roof. Ridge along X, door on +Z. */
function timberHouse(k: TownKit, roof: string, l: number, w: number, o: { floors?: number; wall?: string; rise?: number; dormers?: number } = {}): number {
  const g = 0.46;
  const up = 0.4;
  const j = 0.055;
  const n = o.floors ?? 1;
  const wall = o.wall ?? 'lime';
  k.box('rubble', 0, 0, 0, l + 0.05, 0.08, w + 0.05);
  k.box('ashlar', 0, 0, 0, l, g, w);
  const f = new Face(k, 0, w / 2, FRONT);
  const e = new Face(k, l / 2, 0, 0);
  const b = new Face(k, -l / 2, 0, PI);
  door(f, 0.03, -l * 0.2, 0.19, 0.36, { step: 'slab' });
  casement(f, 0.16, l * 0.2, 0.17, 0.17, { lit: true, bars: [2, 1], shutters: 'plank' });
  for (const s of [e, b]) casement(s, 0.17, w * 0.12, 0.14, 0.16, { lit: true });
  let y = g;
  let [L, W] = [l, w];
  for (let i = 0; i < n; i++) {
    L += j * 2;
    W += j * 2;
    // Joist ends carry the jetty.
    for (let q = 0; q < Math.round(L / 0.13); q++) k.box('beam', -L / 2 + 0.06 + q * 0.13, y - 0.045, W / 2 - 0.02, 0.035, 0.045, 0.07);
    for (let q = 0; q < Math.round(W / 0.13); q++) k.box('beam', L / 2 - 0.02, y - 0.045, -W / 2 + 0.06 + q * 0.13, 0.07, 0.045, 0.035);
    k.box(wall, 0, y, 0, L, up, W);
    const F = new Face(k, 0, W / 2, FRONT);
    const E = new Face(k, L / 2, 0, 0);
    const B = new Face(k, -L / 2, 0, PI);
    const bays = Math.max(3, Math.round(L / 0.27));
    framing(F, y, up, L, bays);
    framing(E, y, up, W, 3);
    framing(B, y, up, W, 3);
    for (const u of bays > 4 ? [-1.5, 0.5, 1.5] : [-1, 1]) casement(F, y + 0.12, (u * L) / bays, (L / bays) * 0.6, 0.17, { lit: true });
    for (const s of [E, B]) casement(s, y + 0.12, 0, W * 0.2, 0.17, { lit: true });
    y += up;
  }
  const rise = o.rise ?? W * 0.72;
  gableEnds(k, wall, 0, y, 0, L, W, rise);
  for (const s of [-1, 1]) {
    const E = new Face(k, (s * L) / 2, 0, s > 0 ? 0 : PI);
    for (const u of [-0.2, 0, 0.2]) E.box('beam', 0.008, y, u * W, 0.03, rise * (1 - Math.abs(u) * 2) - 0.03, 0.03);
    E.box('beam', 0.008, y + rise * 0.42, 0, 0.03, 0.03, W * 0.56);
    casement(E, y + 0.08, 0, 0.1, 0.13, { lit: true });
  }
  gable(k, roof, 0, y, 0, L, W, rise, 0.08, 0.05);
  k.box('beam', 0, y + rise + 0.05, 0, L + 0.17, 0.025, 0.04);
  // Barge boards.
  for (const s of [-1, 1]) for (const q of [-1, 1]) k.tube('beam', s * (L / 2 + 0.085), y - rise * 0.15, q * (W / 2 + 0.078), Math.hypot(rise * 1.15, W / 2 + 0.078), 0.02, 0.02, Math.atan2(rise, W / 2), q * (PI / 2));
  for (let i = 0; i < (o.dormers ?? 0); i++) dormer(k, new Face(k, 0, 0, FRONT), roof, wall, W * 0.36, y + rise * 0.24, (i - ((o.dormers ?? 1) - 1) / 2) * 0.5);
  return y + rise;
}

/** Merchant's house with a stepped gable to the street (+Z), ridge along Z. */
function steppedHouse(k: TownKit, roof: string, wall: string, l: number, w: number, h: number, rise: number): void {
  k.box('ashlar', 0, 0, 0, w + 0.05, 0.12, l + 0.05);
  k.box(wall, 0, 0, 0, w, h, l);
  k.within(0, 0, 0, PI / 2, () => {
    gableEnds(k, wall, 0, h, 0, l * 0.96, w, rise);
    gable(k, roof, 0, h, 0, l - 0.1, w, rise, 0.03, 0.05);
  });
  const f = new Face(k, 0, l / 2, FRONT);
  const n = 5;
  for (const [z, front] of [[l / 2 - 0.05, true], [-l / 2 + 0.05, false]] as [number, boolean][]) for (let i = 0; i < n; i++) {
    const ww = w * (1 - i / n) + 0.02;
    k.box(wall, 0, h - 0.02 + (i / n) * rise, z, ww, rise / n + 0.05, 0.1);
    k.box(TRIM, 0, h + ((i + 1) / n) * rise + 0.02, z, ww + 0.04, 0.025, 0.14);
    if (front && i === n - 1) k.ball(TRIM, 0, h + rise + 0.09, z, 0.035);
  }
  const floors = Math.round(h / 0.46);
  for (let i = 0; i < floors; i++) {
    const y = (i / floors) * h;
    f.box(TRIM, 0.01, y + h / floors - 0.03, 0, 0.035, 0.028, w + 0.03);
    k.box(TRIM, 0, y + h / floors - 0.03, 0, w + 0.045, 0.024, l + 0.045);
    if (i) for (const u of [-1, 0, 1]) casement(f, y + 0.12, u * w * 0.29, 0.13, 0.22, { frame: TRIM, lit: true, bars: [1, 2] });
    const e = new Face(k, w / 2, 0, 0);
    for (const u of [-1, 0, 1]) casement(e, y + 0.12, u * l * 0.29, 0.13, 0.22, { frame: TRIM, lit: (i + u) % 2 === 0, bars: [1, 2], shutters: i ? undefined : 'plank' });
  }
  door(f, 0.1, w * 0.18, 0.2, 0.34, { frame: TRIM });
  steps(f, w * 0.18, 0.2, 2, 0.045, 0.06);
  casement(f, 0.14, -w * 0.2, 0.22, 0.2, { frame: TRIM, lit: true, bars: [3, 1] });
  casement(f, h + 0.1, 0, 0.13, 0.2, { frame: TRIM, lit: true, bars: [1, 2] });
}

// ---- Houses ------------------------------------------------------------------------------------

function house(k: TownKit, era: number, v: number, roof: string): void {
  if (era === 3) {
    if (v === 0) {
      k.within(-0.05, 0, -0.14, 0, () => timberHouse(k, roof, 1.24, 0.84));
      chimney(k, 'rubble', -0.86, 0, -0.14, 1.72, 0.2, 0.26, 1);
      fence(k, -0.85, 0.84, 0.05, 0.84);
      for (let i = 0; i < 5; i++) k.add(new SphereGeometry(0.06, 8, 6), 'green', new Vector3(-0.72 + i * 0.14, 0.04, 0.68), undefined, new Vector3(1, 0.8, 1));
      barrel(k, 0.72, 0.52);
    } else if (v === 1) {
      k.within(0, 0, -0.02, PI / 2, () => timberHouse(k, roof, 1.24, 0.86, { wall: 'ochre' }));
      chimney(k, 'rubble', -0.5, 0.9, -0.36, 1.0, 0.16, 0.16, 1);
      logPile(k, -0.7, 0.5, 0.4, 4, PI / 2);
      crate(k, 0.76, -0.55, 0.16, 0.2);
    } else if (v === 2) {
      // L-shaped house with a cross wing.
      k.within(-0.12, 0, -0.32, 0, () => timberHouse(k, roof, 1.2, 0.66, { rise: 0.52 }));
      k.within(0.4, 0, 0.2, PI / 2, () => timberHouse(k, roof, 0.92, 0.56, { rise: 0.46 }));
      chimney(k, 'rubble', -0.42, 0.9, -0.3, 0.72, 0.16, 0.14, 1);
      washing(k, -0.82, 0.5, -0.02, 0.78);
      barrel(k, -0.05, 0.28);
    } else {
      k.within(-0.02, 0, -0.12, 0, () => timberHouse(k, roof, 0.98, 0.76, { floors: 2, rise: 0.56, wall: 'lime' }));
      chimney(k, 'rubble', 0.66, 0, -0.18, 2.0, 0.18, 0.24, 1);
      sacks(k, -0.45, 0.62, 3, 2);
      fence(k, 0.82, -0.6, 0.82, 0.8);
      fence(k, 0.2, 0.82, 0.82, 0.82);
    }
    return;
  }
  if (v === 0) {
    k.within(-0.02, 0, -0.06, 0, () => steppedHouse(k, roof, 'brick', 1.24, 1.06, 0.98, 0.7));
    chimney(k, 'brick', -0.3, 1.3, -0.4, 0.62, 0.17, 0.12, 2);
    barrel(k, 0.72, 0.62);
  } else if (v === 1) {
    k.within(-0.02, 0, -0.06, PI / 2, () => steppedHouse(k, roof, 'lime', 1.26, 1.0, 0.98, 0.66));
    chimney(k, 'brickDark', -0.42, 1.3, -0.3, 0.56, 0.12, 0.17, 2);
    crate(k, -0.4, 0.74, 0.17, 0.3);
    crate(k, -0.18, 0.76, 0.14, 0.9);
  } else {
    // Hip-roofed townhouse with quoins and a cornice.
    k.box('ashlar', 0, 0, -0.08, 1.38, 0.12, 1.04);
    k.box('ochre', 0, 0, -0.08, 1.32, 1.0, 0.98);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) for (let i = 0; i < 7; i++) k.box(TRIM, sx * 0.635, 0.12 + i * 0.125, -0.08 + sz * 0.465, i % 2 ? 0.1 : 0.14, 0.1, i % 2 ? 0.14 : 0.1);
    const f = new Face(k, 0, 0.41, FRONT);
    const e = new Face(k, 0.66, -0.08, 0);
    for (const u of [-0.4, 0, 0.4]) {
      casement(f, 0.6, u, 0.14, 0.26, { frame: TRIM, lit: true, bars: [1, 2] });
      if (u) casement(f, 0.16, u, 0.14, 0.24, { frame: TRIM, lit: true, bars: [1, 2], shutters: 'plank' });
    }
    for (const u of [-0.26, 0.26]) for (const y of [0.16, 0.6]) casement(e, y, u, 0.14, 0.25, { frame: TRIM, lit: y > 0.3, bars: [1, 2] });
    door(f, 0.1, 0, 0.2, 0.34, { frame: TRIM });
    pediment(f, TRIM, 0, 0.49, 0, 0.34, 0.09, 0.06);
    steps(f, 0, 0.22, 2, 0.045, 0.06);
    k.box(TRIM, 0, 0.5, -0.08, 1.36, 0.03, 1.02);
    k.box(TRIM, 0, 1.0, -0.08, 1.46, 0.06, 1.12);
    k.add(pitched(1.46, 1.12, 0.56, 0.5), roof, new Vector3(0, 1.06, -0.08));
    for (const u of [-0.24, 0.24]) dormer(k, new Face(k, 0, -0.08, FRONT), roof, 'ochre', 0.4, 1.16, u, 0.18);
    for (const x of [-0.5, 0.5]) chimney(k, 'brick', x, 1.14, -0.1, 0.62, 0.12, 0.2, 2);
    for (const x of [-0.5, 0.5]) k.add(new SphereGeometry(0.07, 10, 7), 'green', new Vector3(x, 0.07, 0.56));
  }
}

// ---- Stores ------------------------------------------------------------------------------------

/** Swinging hoist beam with a rope and a sack. */
function hoist(f: Face, y: number, along: number, reach = 0.26): void {
  f.box('beam', reach / 2, y, along, reach, 0.045, 0.045);
  f.box('rope', reach - 0.03, y - 0.3, along, 0.01, 0.3, 0.01);
  f.box('sack', reach - 0.03, y - 0.42, along, 0.09, 0.13, 0.09);
}

/** Striped market stall. */
function stall(k: TownKit, x: number, z: number, yaw: number, w = 0.52): void {
  k.within(x, 0, z, yaw, () => {
    for (const a of [-1, 1]) for (const b of [-1, 1]) k.cyl('beam', (a * w) / 2, 0, b * 0.14, 0.012, 0.012, b > 0 ? 0.36 : 0.46, 6);
    k.box('plank', 0, 0.14, 0.02, w, 0.03, 0.28);
    const n = 6;
    for (let i = 0; i < n; i++) {
      const s = new Shape([new Vector2(-0.22, 0), new Vector2(0.22, 0), new Vector2(0.22, 0.012), new Vector2(-0.22, 0.012)]);
      const strip = flat(s, w / n);
      strip.translate(0, 0, -w / n / 2).rotateY(-PI / 2).rotateX(0.27);
      k.add(strip, i % 2 ? 'white' : 'cloth', new Vector3(-w / 2 + ((i + 0.5) / n) * w, 0.41, 0));
    }
    for (let i = 0; i < 9; i++) k.add(new SphereGeometry(0.03, 7, 5), ['boxRed', 'grain', 'green'][Math.floor(i / 3)], new Vector3(-w / 2 + 0.06 + i * (w / 9.5), 0.185, 0.04 + (i % 2) * 0.05));
  });
}

function storehouse(k: TownKit, era: number, roof: string): void {
  if (era === 3) {
    // Tithe barn: buttressed stone walls, high doors and a loft hoist.
    const [l, w, h, r] = [1.5, 0.92, 0.66, 0.74];
    k.within(-0.1, 0, -0.28, 0, () => {
      k.box('rubble', 0, 0, 0, l, h, w);
      gableEnds(k, 'plank', 0, h, 0, l, w, r);
      gable(k, roof, 0, h, 0, l, w, r, 0.08, 0.055);
      k.box('beam', 0, h + r + 0.055, 0, l + 0.17, 0.025, 0.045);
      const f = new Face(k, 0, w / 2, FRONT);
      const e = new Face(k, l / 2, 0, 0);
      for (const u of [-0.68, -0.32, 0.32, 0.68]) {
        f.box('ashlar', 0.04, 0, u, 0.1, h * 0.78, 0.1);
        f.box('ashlar', 0.025, h * 0.78, u, 0.06, 0.06, 0.1);
      }
      for (const u of [-0.5, 0.5]) arrowLoop(f, 0.0, 0.3, u);
      door(f, 0, 0, 0.42, 0.56, { double: true });
      door(e, 0, 0, 0.3, 0.44, { double: true });
      for (const u of [-0.38, 0.38]) e.box('ashlar', 0.04, 0, u, 0.1, h * 0.8, 0.1);
      door(e, h + 0.1, 0, 0.2, 0.24, {});
      hoist(e, h + 0.42, 0);
    });
    cart(k, 0.42, 0.62, -0.4, 'straw');
    stall(k, -0.55, 0.64, 0);
    barrel(k, 0.84, 0.32);
    barrel(k, 0.82, 0.16);
    sacks(k, 0.82, -0.72, 4, 2);
    return;
  }
  // Brick merchant's warehouse with loading doors on every floor.
  k.within(-0.12, 0, -0.16, 0, () => {
    steppedHouse(k, roof, 'brickDark', 1.44, 1.28, 0.94, 0.72);
    const f = new Face(k, 0, 0.72, FRONT);
    f.box('brickDark', 0.02, 0.1, 0, 0.05, 0.86, 0.42);
    for (const y of [0.1, 0.52]) archway(f, y, 0, 0.3, 0.36, 'plank', TRIM, 0.045);
    archway(f, 1.0, 0, 0.22, 0.28, 'plank', TRIM, 0.0);
    hoist(f, 1.42, 0, 0.3);
    archway(new Face(k, 0.64, 0, 0), 0.02, 0, 0.36, 0.44, 'plank', TRIM);
  });
  crate(k, 0.8, 0.56, 0.2, 0.15);
  crate(k, 0.8, 0.56, 0.15, 0.6, 0.2);
  crate(k, 0.62, 0.74, 0.16, 0.8);
  barrel(k, -0.5, 0.78);
  barrel(k, -0.66, 0.74);
  barrel(k, -0.58, 0.76, 1, 0.17);
  sacks(k, 0.06, 0.82, 4, 5);
}

// ---- Barracks ----------------------------------------------------------------------------------

/** A square turret with battlements and a spire. */
function turret(k: TownKit, x: number, z: number, r: number, h: number, mat = 'ashlar'): void {
  k.cyl('rubble', x, 0, z, r * 1.16, r * 1.34, 0.22, 20);
  k.cyl(mat, x, 0, z, r, r * 1.02, h, 20);
  for (const v of [0.45, 0.98]) k.cyl(TRIM, x, h * v - 0.03, z, r * 1.07, r * 1.07, 0.035, 20);
  for (const a of [0, -PI / 4, FRONT]) {
    arrowLoop(new Face(k, x, z, a), r * 0.995, h * 0.24);
    arrowLoop(new Face(k, x, z, a), r * 0.995, h * 0.66);
  }
  k.cyl(mat, x, h, z, r * 1.12, r * 1.05, 0.09, 20);
  for (let i = 0; i < 9; i++) merlon(new Face(k, x, z, (i / 9) * TAU), r * 1.05, h + 0.09, 0, 0.09, false);
  spire(k, x, h + 0.12, z, r * 0.92, 0.62, false, 20);
}

/** Pyramid of cannon balls. */
function shot(k: TownKit, x: number, z: number): void {
  for (let y = 0; y < 3; y++) for (let i = 0; i < 3 - y; i++) for (let j = 0; j < 3 - y; j++) k.ball('iron', x + (i - (2 - y) / 2) * 0.07, 0.035 + y * 0.052, z + (j - (2 - y) / 2) * 0.07, 0.036);
}

/** Field gun on a wheeled carriage, muzzle toward +X. */
function cannon(k: TownKit, x: number, z: number, yaw: number, s = 1): void {
  k.within(x, 0, z, yaw, () => {
    k.tube('bronze', -0.16, 0.15, 0, 0.42, 0.045, 0.03, 0.06);
    k.tube('bronze', 0.24, 0.176, 0, 0.03, 0.042, 0.042, 0.06);
    k.ball('bronze', -0.17, 0.15, 0, 0.03);
    k.tube('beam', 0.02, 0.11, 0, 0.36, 0.03, 0.022, -0.26, PI);
    for (const q of [-1, 1]) {
      k.add(new CylinderGeometry(0.105, 0.105, 0.022, 16).rotateX(PI / 2), 'beam', new Vector3(0, 0.105, q * 0.085));
      k.add(new CylinderGeometry(0.03, 0.03, 0.035, 10).rotateX(PI / 2), 'iron', new Vector3(0, 0.105, q * 0.092));
    }
  }, s);
}

function barracks(k: TownKit, era: number, roof: string): void {
  const W = 1.38;
  if (era === 3) {
    // L of stone ranges with corner turrets round a drill yard.
    k.within(-0.12, 0, -0.86, 0, () => {
      const [l, w, h] = [2.3, 0.82, 0.86];
      k.box('rubble', 0, 0, 0, l + 0.06, 0.14, w + 0.06);
      k.box('ashlar', 0, 0, 0, l, h, w);
      gableEnds(k, 'ashlar', 0, h, 0, l, w, 0.62);
      gable(k, roof, 0, h, 0, l, w, 0.62, 0.07, 0.055);
      k.box('bronze', 0, h + 0.68, 0, l + 0.14, 0.025, 0.03);
      const f = new Face(k, 0, w / 2, FRONT);
      f.box(TRIM, 0.005, 0.46, 0, 0.03, 0.03, l);
      for (let i = 0; i < 6; i++) {
        const u = -0.92 + i * 0.37;
        gothicWindow(f, 0, 0.56, u, 0.12, 0.22);
        if (i % 2) f.box('ashlar', 0.05, 0, u - 0.18, 0.12, 0.62, 0.08);
      }
      door(f, 0.03, -0.18, 0.3, 0.38, { double: true });
      for (const u of [-0.7, 0.34]) for (let i = 0; i < 2; i++) shieldOn(f, 0.3, u + i * 0.2, 0.075);
      for (const u of [-0.45, 0.4]) dormer(k, new Face(k, 0, 0, FRONT), roof, 'ashlar', 0.3, h + 0.16, u, 0.2);
    });
    chimney(k, 'rubble', -0.6, 1.2, -1.0, 0.58, 0.16, 0.14, 1);
    turret(k, 1.14, -0.9, 0.32, 1.42);
    herald(new Face(k, 1.14, -0.9, -PI / 4), 0.335, 1.2, 0, 0.2, 0.52);
    // Yard wall with a gate on the front.
    const h = 0.4;
    for (const [x, z, l, d] of [[-0.92, W, 0.9, 0.12], [0.92, W, 0.9, 0.12], [W, 0.45, 0.12, 1.86], [-W, 0.3, 0.12, 2.16]]) {
      k.box('ashlar', x, 0, z, l, h, d);
      k.box(TRIM, x, h, z, l + 0.03, 0.03, d + 0.05);
    }
    for (const x of [-0.42, 0.42]) {
      k.box('ashlar', x, 0, W, 0.2, 0.72, 0.2);
      k.box(TRIM, x, 0.72, W, 0.25, 0.035, 0.25);
      k.cone(roof, x, 0.755, W, 0.17, 0.2, 4, PI / 4);
      herald(new Face(k, x, W + 0.1, FRONT), 0.0, 0.66, 0, 0.12, 0.36);
    }
    dummy(k, 0.35, 0.36, 0.4);
    dummy(k, 0.72, 0.62, 1.2);
    target(k, -1.05, 0.2, -PI / 4);
    target(k, -1.08, 0.72, -PI / 5);
    spearRack(k, 1.12, 0.2, -PI / 4, 6);
    barrel(k, -0.9, 1.14);
    ivy(new Face(k, 1.02, W + 0.06, FRONT), 0, 0.1, 0.36, 0.4, 3);
    return;
  }
  // Gunpowder: a symmetrical barrack block with an arcade, clock cupola, guns on the parade.
  k.within(-0.02, 0, -0.62, 0, () => {
    const [l, w, h] = [2.62, 0.92, 1.02];
    k.box('ashlar', 0, 0, 0, l + 0.06, 0.16, w + 0.06);
    k.box('brick', 0, 0, 0, l, h, w);
    const f = new Face(k, 0, w / 2, FRONT);
    const e = new Face(k, l / 2, 0, 0);
    // Centre pavilion.
    k.box('ashlar', 0, 0, 0.08, 0.72, h + 0.06, w + 0.04);
    const c = new Face(k, 0, w / 2 + 0.1, FRONT);
    archway(c, 0, 0, 0.32, 0.46, 'black', TRIM);
    for (const u of [-0.22, 0, 0.22]) casement(c, 0.6, u, 0.11, 0.25, { frame: TRIM, lit: true, bars: [1, 2] });
    pediment(c, TRIM, -0.3, h + 0.06, 0, 0.82, 0.22, 0.34);
    shieldOn(c, h + 0.13, 0, 0.06);
    for (const s of [-1, 1]) for (let i = 0; i < 3; i++) {
      const u = s * (0.52 + i * 0.29);
      archway(f, 0.12, u, 0.17, 0.34, 'pane', TRIM);
      casement(f, 0.62, u, 0.12, 0.24, { frame: TRIM, lit: i % 2 === 0, bars: [1, 2] });
    }
    for (const u of [-0.24, 0.24]) for (const y of [0.18, 0.62]) casement(e, y, u, 0.13, 0.25, { frame: TRIM, lit: y > 0.3, bars: [1, 2] });
    k.box(TRIM, 0, 0.52, 0, l + 0.04, 0.03, w + 0.04);
    k.box(TRIM, 0, h, 0, l + 0.12, 0.05, w + 0.12);
    k.add(pitched(l + 0.12, w + 0.12, 0.46, l - 0.6), roof, new Vector3(0, h + 0.05, 0));
    for (const x of [-0.85, 0.85]) chimney(k, 'brick', x, h + 0.2, -0.05, 0.56, 0.16, 0.16, 2);
    // Clock cupola.
    k.box(TRIM, 0, h + 0.34, 0, 0.36, 0.26, 0.36);
    for (const a of [0, FRONT]) new Face(k, 0, 0, a).relief('white', new CylinderGeometry(0.08, 0.08, 0.02, 18).rotateX(PI / 2), 0.185, h + 0.48, 0);
    cupola(k, 0, h + 0.62, 0, 0.2, true);
    steps(c, 0, 0.4, 2, 0.04, 0.06);
  });
  k.box('gravel', 0.0, 0, 0.72, 2.5, 0.018, 1.2);
  cannon(k, -0.72, 0.62, FRONT + 0.25);
  cannon(k, 0.72, 0.62, FRONT - 0.1);
  shot(k, -0.35, 0.52);
  shot(k, 0.42, 0.52);
  for (const [x, z, l, d] of [[-0.86, W, 1.0, 0.09], [0.86, W, 1.0, 0.09], [W, 0.68, 0.09, 1.4], [-W, 0.68, 0.09, 1.4]]) {
    k.box('ashlar', x, 0, z, l, 0.16, d);
    fence(k, x - (l > d ? l / 2 : 0), z - (l > d ? 0 : d / 2), x + (l > d ? l / 2 : 0), z + (l > d ? 0 : d / 2), 0.32, 'iron');
  }
  for (const x of [-0.34, 0.34, -W, W]) {
    k.box('ashlar', x, 0, W, 0.14, 0.44, 0.14);
    k.ball(TRIM, x, 0.5, W, 0.055);
  }
  tent(k, 1.02, 1.02, 0.42, 0.36, 0.32, PI / 2);
  flag(k, 0, 0, 0.92, 1.35, 0.44);
}

// ---- Capital -----------------------------------------------------------------------------------

function capital(k: TownKit, era: number, roof: string): void {
  if (era === 3) {
    // Keep: the lord's tower over a great hall, with a walled forecourt and market.
    k.box('rubble', 0, 0, 0, 2.86, 0.08, 2.86);
    keep(k, -0.52, -0.5, 0.66, 1.82, false, 2);
    // Great hall along the right-hand side.
    k.within(0.78, 0.04, -0.42, PI / 2, () => {
      const [l, w, h] = [1.72, 0.86, 0.86];
      k.box('ashlar', 0, 0, 0, l, h, w);
      gableEnds(k, 'ashlar', 0, h, 0, l, w, 0.66);
      gable(k, roof, 0, h, 0, l, w, 0.66, 0.06, 0.055);
      k.box('bronze', 0, h + 0.72, 0, l + 0.13, 0.025, 0.03);
      const f = new Face(k, 0, w / 2, FRONT);
      for (let i = 0; i < 4; i++) {
        gothicWindow(f, 0, 0.3, -0.6 + i * 0.4, 0.15, 0.42);
        f.box('ashlar', 0.06, 0, -0.8 + i * 0.4, 0.14, 0.7, 0.07);
      }
      f.box('ashlar', 0.06, 0, 0.8, 0.14, 0.7, 0.07);
      for (const u of [-0.4, 0.4]) dormer(k, new Face(k, 0, 0, FRONT), roof, 'ashlar', 0.32, h + 0.18, u, 0.2);
      // The gable toward the front carries a big window over the door.
      const e = new Face(k, -l / 2, 0, PI);
      gothicWindow(e, 0, 0.6, 0, 0.28, 0.5);
      door(e, 0.03, 0, 0.3, 0.42, { double: true, frame: TRIM, step: 'slab' });
      for (const s of [-1, 1]) herald(e, 0.02, 0.8, s * 0.3, 0.14, 0.42);
    });
    chimney(k, 'ashlar', 1.06, 1.2, -0.95, 0.72, 0.18, 0.16, 2);
    // Forecourt wall and gate.
    const W = 1.38;
    for (const [x, l] of [[-1.1, 0.56], [0.92, 0.94]] as [number, number][]) {
      k.box('ashlar', x, 0, W, l, 0.42, 0.13);
      const f = new Face(k, x, W, FRONT);
      for (let i = 0; i < Math.round(l / 0.19); i++) merlon(f, 0, 0.42, -l / 2 + 0.1 + i * 0.19, 0.11, false);
    }
    k.box('ashlar', -W, 0, 0.72, 0.13, 0.42, 1.36);
    for (const x of [-0.72, 0.36]) turretSmall(k, x, W, roof);
    k.box('ashlar', -0.18, 0.62, W, 0.94, 0.2, 0.18);
    const g = new Face(k, -0.18, W + 0.09, FRONT);
    for (let i = 0; i < 5; i++) merlon(g, -0.02, 0.82, -0.36 + i * 0.18, 0.1, false);
    herald(g, 0.0, 0.8, 0, 0.16, 0.24);
    stall(k, -0.75, 0.86, 0, 0.5);
    k.cyl('ashlar', 0.12, 0, 0.92, 0.13, 0.14, 0.13, 14);
    for (const s of [-1, 1]) k.box('beam', 0.12 + s * 0.12, 0, 0.92, 0.025, 0.36, 0.025);
    k.add(pitched(0.34, 0.26, 0.14, 0.34), roof, new Vector3(0.12, 0.36, 0.92));
    ivy(new Face(k, 1.21, -0.1, 0), 0.02, 0, 0.3, 0.7, 4);
    return;
  }
  // Citadel: a domed palace on a bastioned terrace, corner pavilions under cupolas, a grand stair.
  const t = 0.32;
  k.cyl('ashlar', 0, 0, 0, 1.92, 2.04, t, 4, PI / 4);
  k.box(TRIM, 0, t - 0.05, 0, 2.76, 0.04, 2.76);
  const front = new Face(k, 0, 1.36, FRONT);
  for (let i = 0; i < 7; i++) front.box('slab', 0.02 + i * -0.055 + 0.16, 0, 0, 0.06, 0.045 * (i + 1), 0.86 - i * 0.02);
  for (const s of [-1, 1]) {
    k.box('ashlar', s * 0.5, 0, 1.36, 0.14, t + 0.1, 0.34);
    k.ball(TRIM, s * 0.5, t + 0.16, 1.44, 0.07);
  }
  // Balustrade.
  for (const [x0, z0, x1, z1] of [[-1.34, 1.32, -0.6, 1.32], [0.6, 1.32, 1.34, 1.32], [1.34, -1.3, 1.34, 1.32], [-1.34, -1.3, -1.34, 1.32]]) {
    const len = Math.hypot(x1 - x0, z1 - z0);
    const n = Math.round(len / 0.075);
    for (let i = 0; i <= n; i++) k.cyl(TRIM, x0 + ((x1 - x0) * i) / n, t, z0 + ((z1 - z0) * i) / n, 0.014, 0.02, 0.1, 6);
    k.box(TRIM, (x0 + x1) / 2, t + 0.1, (z0 + z1) / 2, Math.max(0.05, x1 - x0), 0.025, Math.max(0.05, z1 - z0));
  }
  k.within(0, t, -0.1, 0, () => {
    const [l, w, h] = [2.1, 1.4, 1.04];
    k.box('ashlar', 0, 0, 0, l + 0.05, 0.14, w + 0.05);
    k.box('lime', 0, 0, 0, l, h, w);
    const f = new Face(k, 0, w / 2, FRONT);
    const e = new Face(k, l / 2, 0, 0);
    for (const [face, len, us] of [[f, l, [-0.72, -0.48, 0.48, 0.72]], [e, w, [-0.4, 0, 0.4]]] as [Face, number, number[]][]) {
      face.box(TRIM, 0.005, 0.5, 0, 0.035, 0.035, len);
      for (const u of us) {
        archway(face, 0.12, u, 0.15, 0.32, 'pane', TRIM);
        casement(face, 0.6, u, 0.13, 0.28, { frame: TRIM, lit: true, bars: [1, 2] });
        pediment(face, TRIM, 0, 0.92, u, 0.22, 0.055, 0.045);
      }
      for (let u = -len / 2 + 0.05; u <= len / 2; u += len > 2 ? 0.25 : 0.33) if (face === e || Math.abs(u) > 0.34) face.box(TRIM, 0.012, 0.14, u, 0.035, h - 0.14, 0.05);
    }
    k.box(TRIM, 0, h, 0, l + 0.14, 0.07, w + 0.14);
    k.add(pitched(l + 0.06, w + 0.06, 0.34, l - 0.8), roof, new Vector3(0, h + 0.07, 0));
    // Portico.
    for (let i = 0; i < 4; i++) column(k, TRIM, -0.27 + i * 0.18, 0, w / 2 + 0.17, 0.035, 0.86);
    k.box(TRIM, 0, 0.86, w / 2 + 0.1, 0.74, 0.08, 0.24);
    pediment(f, TRIM, 0, 0.94, 0, 0.78, 0.2, 0.22);
    shieldOn(new Face(k, 0, w / 2 + 0.22, FRONT), 1.02, 0, 0.055);
    door(f, 0, 0, 0.24, 0.46, { double: true, frame: TRIM });
    // Corner pavilions.
    for (const [sx, sz] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) {
      const [x, z] = [sx * (l / 2 - 0.02), sz * (w / 2 - 0.02)];
      k.box('ashlar', x, 0, z, 0.42, h + 0.3, 0.42);
      k.box(TRIM, x, h + 0.28, z, 0.5, 0.05, 0.5);
      for (const a of [0, FRONT]) {
        const p = new Face(k, x + (a ? 0 : 0.21), z + (a ? 0.21 : 0), a);
        for (const y of [0.16, 0.6]) casement(p, y, 0, 0.13, 0.28, { frame: TRIM, lit: y > 0.3, bars: [1, 2] });
        archway(p, h + 0.03, 0, 0.12, 0.2, 'glass', TRIM);
      }
      cupola(k, x, h + 0.36, z, 0.22, true);
    }
    // Great dome on a windowed drum.
    k.cyl('ashlar', 0, h + 0.1, 0, 0.5, 0.52, 0.44, 24);
    k.cyl(TRIM, 0, h + 0.52, 0, 0.56, 0.54, 0.05, 24);
    for (let i = 0; i < 10; i++) {
      const p = new Face(k, 0, 0, (i / 10) * TAU);
      archway(p, h + 0.24, 0, 0.13, 0.24, 'glass', TRIM, 0.49);
    }
    const dome = [[0.54, 0], [0.535, 0.1], [0.5, 0.24], [0.42, 0.39], [0.3, 0.51], [0.15, 0.58], [0.1, 0.6]].map(([a, b]) => new Vector2(a, b));
    k.add(new LatheGeometry(dome, 28), roof, new Vector3(0, h + 0.56, 0));
    for (let i = 0; i < 12; i++) for (let q = 0; q < 5; q++) {
      const a = (i / 12) * TAU;
      const [p0, p1] = [dome[q], dome[q + 1]];
      k.add(new CylinderGeometry(0.01, 0.01, p0.distanceTo(p1) + 0.01, 5), 'gold', new Vector3(((p0.x + p1.x) / 2 + 0.004) * Math.cos(a), h + 0.56 + (p0.y + p1.y) / 2, ((p0.x + p1.x) / 2 + 0.004) * Math.sin(a)), new Euler(0, -a, Math.atan2(p0.x - p1.x, p1.y - p0.y)));
    }
    k.cyl(TRIM, 0, h + 1.14, 0, 0.09, 0.11, 0.2, 10);
    k.cyl('glass', 0, h + 1.17, 0, 0.094, 0.1, 0.12, 8);
    k.cone('gold', 0, h + 1.34, 0, 0.12, 0.16, 10);
    flag(k, 0, h + 1.48, 0, 0.44, 0.4);
  });
  cannon(k, -1.02, 1.12, FRONT, 0.8);
  k.within(0, t, 0, 0, () => {
    for (const s of [-1, 1]) {
      cannon(k, s * 0.94, 1.06, FRONT + s * -0.15, 0.9);
      shot(k, s * 0.72, 1.1);
    }
  });
}

/** Slim gate turret under a pointed cap. */
function turretSmall(k: TownKit, x: number, z: number, roof: string): void {
  k.cyl('rubble', x, 0, z, 0.17, 0.2, 0.14, 16);
  k.cyl('ashlar', x, 0, z, 0.15, 0.155, 0.92, 16);
  k.cyl(TRIM, x, 0.9, z, 0.18, 0.16, 0.05, 16);
  for (const a of [0, FRONT]) arrowLoop(new Face(k, x, z, a), 0.15, 0.5);
  k.cone(roof, x, 0.95, z, 0.2, 0.44, 18);
  k.ball('bronze', x, 1.41, z, 0.022);
}

// ---- Dock --------------------------------------------------------------------------------------

/** Treadwheel or mast crane on the quay. */
function crane(k: TownKit, x: number, z: number, yaw: number, h: number): void {
  k.within(x, 0, z, yaw, () => {
    k.box('beam', 0, 0, 0, 0.44, 0.05, 0.44);
    k.cyl('beam', 0, 0.04, 0, 0.045, 0.06, h, 8);
    k.tube('beam', -0.1, h * 0.82, 0, 0.92, 0.035, 0.024, 0.5);
    k.tube('beam', 0.03, h * 0.42, 0, 0.6, 0.02, 0.02, 0.86);
    k.box('rope', 0.68, h * 0.5, 0, 0.012, h * 0.68, 0.012);
    k.box('plank', 0.68, h * 0.42, 0, 0.18, 0.15, 0.18);
    const wheel = new CylinderGeometry(0.24, 0.24, 0.16, 18, 1, true).rotateX(PI / 2);
    k.add(wheel, 'plank', new Vector3(-0.12, 0.27, 0.18));
    for (let i = 0; i < 4; i++) k.add(new CylinderGeometry(0.012, 0.012, 0.46, 5), 'beam', new Vector3(-0.12, 0.27, 0.26), new Euler(0, 0, (i / 4) * PI));
  });
}

function dock(k: TownKit, era: number, roof: string): void {
  k.box('ashlar', 0, 0, 0, 2.74, 0.07, 2.74);
  k.box('slab', 0, 0.02, 0, 2.62, 0.06, 2.62);
  k.lift = 0.08;
  k.within(-0.42, 0, -0.68, 0, () => {
    if (era === 3) {
      timberHouse(k, roof, 1.5, 0.92, { rise: 0.7, dormers: 2 });
      chimney(k, 'rubble', -0.64, 0.9, 0, 0.9, 0.18, 0.16, 1);
    } else {
      k.within(0, 0, 0, PI / 2, () => steppedHouse(k, roof, 'brick', 1.5, 1.1, 0.96, 0.66));
      chimney(k, 'brickDark', -0.54, 1.3, -0.18, 0.5, 0.12, 0.18, 2);
    }
  }, era === 3 ? 0.84 : 0.8);
  // The ship on the slip, with its timber, crane, ironwork and signal mast round it.
  stocks(k, era, -0.12, 0.7);
  crane(k, 0.78, -0.1, 0.35, 0.98);
  timberStack(k, 0.72, -1.08, 0.05);
  signalMast(k, 1.14, -0.66, 1.75);
  yardAnchor(k, 1.14, 0.42, 0.9, 0.9);
  yardAnchor(k, 1.2, 0.68, 0.8, 0.7);
  barrel(k, 0.3, -0.42);
  barrel(k, 0.44, -0.38);
  barrel(k, 0.37, -0.4, 1, 0.17);
  crate(k, 0.34, -0.66, 0.18, 0.2);
  sacks(k, 0.36, -0.9, 5, 4);
  if (era === 4) {
    // New guns waiting to go aboard, shot stacked by them.
    for (let i = 0; i < 4; i++) k.within(1.08, 0, 0.9 + i * 0.1, 0, () => { k.box('beam', 0, 0, 0, 0.24, 0.02, 0.05); k.tube('black', -0.13, 0.045, 0, 0.3, 0.028, 0.018); k.ball('black', -0.14, 0.045, 0, 0.018); });
    for (let i = 0; i < 6; i++) k.ball('black', 1.05 + (i % 3) * 0.045 + (i > 2 ? 0.02 : 0), i > 2 ? 0.062 : 0.025, 0.16 + (i > 2 ? 0.01 : 0), 0.024);
  } else for (let i = 0; i < 3; i++) k.tube('plank', 0.92, 0.03 + (i >> 1) * 0.05, 1.0 + (i % 2) * 0.07, 0.36, 0.028, 0.024);
  flag(k, 1.2, 0, -1.2, 1.6, 0.42);
  k.lift = 0;
}

/** Draws a Medieval or Gunpowder building; false when the kind has no design here. */
export function classicTown(k: TownKit, kind: string, era: number, variant: number, slate: boolean): boolean {
  const roof = slate ? 'slates' : 'tiles';
  if (kind === 'house') house(k, era, variant, roof);
  else if (kind === 'storehouse') storehouse(k, era, roof);
  else if (kind === 'barracks') barracks(k, era, roof);
  else if (kind === 'capital') capital(k, era, roof);
  else if (kind === 'dock') dock(k, era, roof);
  else return false;
  return true;
}
