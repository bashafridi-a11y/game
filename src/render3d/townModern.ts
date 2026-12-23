import { CylinderGeometry, Euler, LatheGeometry, PlaneGeometry, Shape, SphereGeometry, TorusGeometry, Vector2, Vector3 } from 'three';
import { TRIM, Face, flag, flat, herald, pitched } from './stoneCastle';
import { FRONT, TAU, archway, casement, chimney, column, crate, door, fence, gable, gableEnds, pediment, roundArch, shieldOn, target, vault, vaultEnd, type TownKit } from './townKit';

/**
 * Town buildings of the Industrial, Modern and Nuclear Eras: brick terraces
 * and sawtooth works, then concrete and ribbed steel, then white ceramic
 * with lit seams in the owner's colour.
 */
const { PI } = Math;

// ---- Shared parts ------------------------------------------------------------------------------

/** Flat roof with a parapet and gravel. */
function flatRoof(k: TownKit, wall: string, x: number, y: number, z: number, l: number, w: number, cap = 'slab'): void {
  k.box('gravel', x, y - 0.01, z, l - 0.04, 0.03, w - 0.04);
  for (const s of [-1, 1]) {
    k.box(wall, x + s * (l / 2 - 0.025), y, z, 0.05, 0.08, w);
    k.box(wall, x, y, z + s * (w / 2 - 0.025), l, 0.08, 0.05);
    k.box(cap, x + s * (l / 2 - 0.02), y + 0.08, z, 0.08, 0.02, w + 0.03);
    k.box(cap, x, y + 0.08, z + s * (w / 2 - 0.02), l + 0.03, 0.02, 0.08);
  }
}

/** Air handler with a fan. */
function vent(k: TownKit, x: number, y: number, z: number, s = 0.16): void {
  k.box('steelwork', x, y, z, s, s * 0.62, s * 0.8);
  k.cyl('black', x, y + s * 0.62, z, s * 0.3, s * 0.3, 0.012, 14);
  for (let i = 0; i < 2; i++) k.box('steelwork', x, y + s * 0.62 + 0.012, z, s * 0.56, 0.008, 0.012, (i * PI) / 2);
}

/** Dish on a stand, tilted to the sky. */
function dish(k: TownKit, x: number, y: number, z: number, r: number, yaw: number, mat = 'white'): void {
  k.cyl('steelwork', x, y, z, 0.02, 0.035, r * 0.9, 8);
  const g = new LatheGeometry([[0, 0], [r * 0.4, r * 0.06], [r * 0.75, r * 0.2], [r, r * 0.4], [r * 0.97, r * 0.42], [r * 0.7, r * 0.24], [0, r * 0.05]].map(([a, b]) => new Vector2(a, b)), 20);
  g.rotateZ(-0.85).rotateY(yaw);
  k.add(g, mat, new Vector3(x, y + r * 0.85, z));
  const d = new Vector3(Math.sin(0.85), Math.cos(0.85), 0).applyAxisAngle(new Vector3(0, 1, 0), yaw);
  k.tube('steelwork', x, y + r * 0.85, z, r * 0.7, 0.008, 0.006, Math.asin(d.y), Math.atan2(-d.z, d.x));
}

/** Lattice mast with a beacon. */
function mast(k: TownKit, x: number, y: number, z: number, h: number, w = 0.1): void {
  for (const a of [-1, 1]) for (const b of [-1, 1]) k.tube('steelwork', x + (a * w) / 2, y, z + (b * w) / 2, h, 0.008, 0.006, PI / 2 - 0.012, a > 0 ? PI : 0);
  const n = Math.round(h / 0.14);
  for (let i = 0; i < n; i++) {
    const v = y + (i / n) * h;
    for (const s of [-1, 1]) {
      k.tube('steelwork', x - w / 2, v, (z + (s * w) / 2), Math.hypot(w, h / n), 0.005, 0.005, Math.atan2(h / n, w));
      k.tube('steelwork', x + (s * w) / 2, v, z + w / 2, Math.hypot(w, h / n), 0.005, 0.005, Math.atan2(h / n, w), PI / 2);
    }
  }
  k.cyl('steelwork', x, y + h, z, 0.004, 0.008, 0.2, 5);
  k.ball('hazard', x, y + h + 0.2, z, 0.018);
}

/** Roller door in a frame. */
function roller(f: Face, y: number, along: number, w: number, h: number, mat = 'sheet', trim = 'steelwork'): void {
  f.box('black', 0, y, along, 0.012, h, w);
  const n = Math.round(h / 0.045);
  for (let i = 0; i < n; i++) f.box(mat, 0.008, y + (i / n) * h, along, 0.016, (h / n) * 0.8, w - 0.02);
  for (const s of [-1, 1]) f.box(trim, 0.012, y, along + s * (w / 2 + 0.015), 0.04, h + 0.03, 0.03);
  f.box(trim, 0.014, y + h, along, 0.045, 0.05, w + 0.06);
}

/** Black and yellow kerb. */
function hazardStrip(k: TownKit, x: number, y: number, z: number, l: number, alongX: boolean): void {
  const n = Math.round(l / 0.09);
  for (let i = 0; i < n; i++) {
    const u = -l / 2 + ((i + 0.5) / n) * l;
    k.box(i % 2 ? 'black' : 'yellow', x + (alongX ? u : 0), y, z + (alongX ? 0 : u), alongX ? l / n : 0.05, 0.02, alongX ? 0.05 : l / n);
  }
}

/** Shipping container with ribs and doors. */
function container(k: TownKit, x: number, y: number, z: number, mat: string, yaw = 0, len = 0.62): void {
  k.within(x, y, z, yaw, () => {
    k.box(mat, 0, 0.01, 0, len, 0.25, 0.24);
    for (let i = 0; i <= 10; i++) for (const s of [-1, 1]) k.box(mat, -len / 2 + 0.02 + (i / 10) * (len - 0.04), 0.03, s * 0.122, 0.022, 0.21, 0.014);
    for (const a of [-1, 1]) for (const b of [-1, 1]) k.box('steelwork', a * (len / 2 - 0.01), 0, b * 0.115, 0.03, 0.27, 0.03);
    for (const s of [-0.055, 0.055]) k.box('white', len / 2 + 0.006, 0.03, s, 0.008, 0.2, 0.008);
  });
}

function drums(k: TownKit, x: number, z: number, n: number, mat = 'boxBlue'): void {
  for (let i = 0; i < n; i++) {
    const [a, b] = [x + (i % 3) * 0.115, z + Math.floor(i / 3) * 0.115];
    k.cyl(i % 4 === 1 ? 'boxRed' : mat, a, 0, b, 0.05, 0.05, 0.15, 12);
    for (const v of [0.045, 0.095, 0.14]) k.cyl('steelwork', a, v, b, 0.053, 0.053, 0.008, 12);
  }
}

function sandbags(k: TownKit, x: number, z: number, yaw: number, w: number, rows = 3): void {
  const f = new Face(k, x, z, yaw);
  for (let r = 0; r < rows; r++) {
    const n = Math.round(w / 0.1) - (r % 2);
    for (let i = 0; i < n; i++) {
      const p = f.point(0, (i - (n - 1) / 2) * 0.1);
      k.add(new SphereGeometry(0.058, 8, 5), 'sack', new Vector3(p.x, 0.028 + r * 0.046, p.z), new Euler(0, yaw, 0), new Vector3(0.72, 0.5, 1));
    }
  }
}

/** Glazed grid of lit and dark windows with ribs. */
function curtainWall(f: Face, y: number, along: number, w: number, h: number, nx: number, ny: number, frame = 'steelwork', lit = 4): void {
  f.box('curtain', 0.0, y, along, 0.016, h, w);
  for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) if ((i * 7 + j * 5) % lit === 0) f.box('paneLit', 0.003, y + (j / ny) * h + 0.01, along - w / 2 + ((i + 0.5) / nx) * w, 0.014, h / ny - 0.02, w / nx - 0.02);
  for (let i = 0; i <= nx; i++) f.box(frame, 0.012, y, along - w / 2 + (i / nx) * w, 0.024, h, 0.014);
  for (let j = 0; j <= ny; j++) f.box(frame, 0.01, y + (j / ny) * h - 0.006, along, 0.022, 0.014, w + 0.014);
}

/** Street or yard lamp. */
function lamp(k: TownKit, x: number, z: number, h = 0.7, era = 5): void {
  k.cyl(era < 6 ? 'black' : 'steelwork', x, 0, z, 0.01, 0.018, h, 7);
  if (era < 6) {
    k.cyl('paneLit', x, h, z, 0.035, 0.024, 0.07, 6);
    k.cone('black', x, h + 0.07, z, 0.045, 0.045, 6);
  } else {
    k.box('steelwork', x + 0.05, h, z, 0.14, 0.018, 0.025);
    k.box('paneLit', x + 0.09, h - 0.008, z, 0.05, 0.01, 0.022);
  }
}

// ==== Industrial Era ============================================================================

/** Sash window under a stone lintel. */
const sash = (f: Face, y: number, along: number, w: number, h: number, lit: boolean): void => casement(f, y, along, w, h, { frame: 'white', lit, bars: [1, 1] });

/** Tall factory chimney with iron hoops. */
function stack(k: TownKit, x: number, z: number, h: number, r = 0.11, mat = 'brickDark'): void {
  k.box('brick', x, 0, z, r * 3, 0.24, r * 3);
  k.box(TRIM, x, 0.24, z, r * 3.2, 0.03, r * 3.2);
  k.cyl(mat, x, 0.27, z, r * 0.68, r * 1.05, h - 0.27, 18);
  for (const v of [0.45, 0.65, 0.85]) k.cyl('black', x, h * v, z, r * (1.1 - v * 0.42), r * (1.12 - v * 0.42), 0.016, 18);
  k.cyl(mat, x, h - 0.02, z, r * 0.92, r * 0.72, 0.08, 18);
  k.cyl('black', x, h + 0.055, z, r * 0.6, r * 0.6, 0.012, 14);
  k.smokeAt(x, h + 0.14, z);
}

function rowHouse(k: TownKit, v: number, slate: string): void {
  // Two or three joined houses with bay windows and steps, or a corner shop.
  const wall = ['brick', 'brickPale', 'brickDark'][v];
  const n = v === 2 ? 2 : 3;
  const l = n === 3 ? 1.62 : 1.5;
  const w = 0.92;
  const h = 1.0;
  const draw = () => {
    k.box('ashlar', 0, 0, 0, l + 0.04, 0.09, w + 0.04);
    k.box(wall, 0, 0, 0, l, h, w);
    gableEnds(k, wall, 0, h, 0, l, w, 0.4);
    gable(k, slate, 0, h, 0, l, w, 0.4, 0.04, 0.04);
    k.box(TRIM, 0, h - 0.03, w / 2 + 0.02, l + 0.05, 0.04, 0.05);
    const f = new Face(k, 0, w / 2, FRONT);
    const u = l / n;
    for (let i = 0; i < n; i++) {
      const c = -l / 2 + (i + 0.5) * u;
      door(f, 0.09, c - u * 0.27, 0.13, 0.3, { mat: ['boxRed', 'boxBlue', 'green'][(i + v) % 3], frame: 'white' });
      f.box('paneLit', 0.012, 0.42, c - u * 0.27, 0.02, 0.045, 0.13);
      f.box('slab', 0.06, 0, c - u * 0.27, 0.13, 0.075, 0.18);
      f.box('slab', 0.14, 0, c - u * 0.27, 0.08, 0.035, 0.18);
      // Bay window.
      f.box(wall, 0.05, 0, c + u * 0.17, 0.12, 0.17, u * 0.5);
      f.box(i % 2 ? 'pane' : 'glass', 0.05, 0.17, c + u * 0.17, 0.11, 0.22, u * 0.46);
      for (const q of [-1, 0, 1]) f.box('white', 0.055, 0.17, c + u * 0.17 + q * u * 0.23, 0.115, 0.22, 0.018);
      f.box('white', 0.055, 0.27, c + u * 0.17, 0.118, 0.012, u * 0.47);
      f.box(slate, 0.055, 0.39, c + u * 0.17, 0.15, 0.035, u * 0.56);
      for (const q of [-0.2, 0.2]) sash(f, 0.58, c + q * u, u * 0.24, 0.23, (i + (q > 0 ? 1 : 0)) % 2 === 0);
      if (i < n) chimney(k, wall, -(c - u / 2) - (i === 0 ? 0.08 : 0), h + 0.12, -0.12, 0.46, 0.12, 0.2, 2);
      k.box('black', -(c + u / 2) + 0.01, 0.09, w / 2 + 0.012, 0.018, h - 0.1, 0.018);
    }
    const e = new Face(k, l / 2, 0, 0);
    const b = new Face(k, -l / 2, 0, PI);
    for (const s of [e, b]) for (const y of [0.18, 0.58]) sash(s, y, 0.16, 0.13, 0.23, y > 0.3);
  };
  k.within(v === 1 ? -0.12 : 0, 0, v === 1 ? 0 : -0.14, v === 1 ? PI / 2 : 0, draw);
  if (v === 1) {
    lamp(k, 0.72, 0.6);
    fence(k, 0.62, -0.8, 0.62, 0.82, 0.14, 'black');
  } else {
    fence(k, -0.8, 0.62, 0.8, 0.62, 0.14, 'black');
    lamp(k, 0.84, 0.74);
  }
}

/** Rows of north-light roofs: glazed on the steep side, sheeted on the slope. Teeth step along X. */
function sawtooth(k: TownKit, x: number, y: number, z: number, l: number, w: number, n: number, h: number, roof: string, wall: string): void {
  const t = l / n;
  for (let i = 0; i < n; i++) {
    const s = new Shape([new Vector2(-t / 2, 0), new Vector2(t / 2, 0), new Vector2(t / 2, h)]);
    const g = flat(s, w);
    g.translate(0, 0, -w / 2);
    const cx = x - l / 2 + (i + 0.5) * t;
    k.add(g, wall, new Vector3(cx, y, z));
    const len = Math.hypot(t, h);
    k.add(flat(new Shape([new Vector2(-len / 2 - 0.02, 0), new Vector2(len / 2 + 0.02, 0), new Vector2(len / 2 + 0.02, 0.025), new Vector2(-len / 2 - 0.02, 0.025)]), w + 0.05).translate(0, 0, -w / 2 - 0.025).rotateZ(Math.atan2(h, t)), roof, new Vector3(cx, y + h / 2, z));
    const f = new Face(k, cx + t / 2, z, 0);
    f.box('pane', 0.0, y + 0.05, 0, 0.012, h - 0.07, w - 0.08);
    const m = Math.round(w / 0.13);
    for (let q = 0; q <= m; q++) f.box('white', 0.006, y + 0.04, -w / 2 + 0.04 + (q / m) * (w - 0.08), 0.014, h - 0.05, 0.012);
    if (i % 2 === 0) f.box('glass', 0.003, y + 0.06, w * 0.18, 0.012, h - 0.1, w * 0.24);
  }
}

function industrial(k: TownKit, kind: string, v: number): boolean {
  const slate = 'slates';
  switch (kind) {
    case 'house':
      rowHouse(k, v, slate);
      return true;
    case 'storehouse': {
      // Goods shed with an iron vault, a loading platform and a coal bay.
      k.within(-0.12, 0, -0.24, 0, () => {
        const [l, w, h] = [1.5, 0.92, 0.56];
        k.box('brick', 0, 0, 0, l, h, w);
        vault(k, 'sheet', 0, h, 0, l + 0.1, w + 0.08, 0.36);
        for (const s of [-1, 1]) vaultEnd(k, 'brick', (s * l) / 2 - s * 0.03, h, 0, w, 0.32, 0.06);
        for (let i = 0; i < 3; i++) k.box('steelwork', -0.45 + i * 0.45, h + 0.34, 0, 0.13, 0.08, 0.13);
        const f = new Face(k, 0, w / 2, FRONT);
        const e = new Face(k, l / 2, 0, 0);
        for (const u of [-0.46, 0, 0.46]) {
          f.relief(TRIM, roundArch(0.36, 0.46, 0.02), 0, 0.02, u);
          roller(f, 0.1, u, 0.26, 0.3, 'green', 'black');
        }
        for (let i = 0; i <= 5; i++) f.box('brickDark', 0.015, 0, -l / 2 + (i / 5) * l, 0.05, h, 0.06);
        f.box(TRIM, 0.02, h - 0.03, 0, 0.06, 0.04, l + 0.04);
        roller(e, 0, 0, 0.42, 0.46, 'green', 'black');
        e.relief('pane', roundArch(0.42, 0.2, 0.02), 0, h + 0.05, 0);
        e.box('cloth', 0.012, h - 0.04, 0, 0.02, 0.07, 0.62);
      });
      k.box('plank', -0.12, 0, 0.36, 1.5, 0.1, 0.26);
      crate(k, -0.62, 0.36, 0.17, 0.1, 0.1);
      crate(k, -0.42, 0.38, 0.14, 0.5, 0.1);
      crate(k, 0.12, 0.36, 0.16, 0.2, 0.1);
      // Rail siding with a coal truck.
      for (const z of [0.66, 0.84]) k.box('steelwork', 0, 0.02, z, 1.8, 0.02, 0.016);
      for (let i = 0; i < 13; i++) k.box('beam', -0.84 + i * 0.14, 0, 0.75, 0.05, 0.02, 0.28);
      k.within(0.3, 0.04, 0.75, 0, () => {
        k.box('black', 0, 0.05, 0, 0.56, 0.04, 0.2);
        k.box('boxRed', 0, 0.08, 0, 0.52, 0.15, 0.24);
        for (let i = 0; i < 9; i++) k.add(new SphereGeometry(0.06, 7, 5), 'coal', new Vector3(-0.2 + (i % 5) * 0.1, 0.23, (Math.floor(i / 5) - 0.5) * 0.1));
        for (const a of [-1, 1]) for (const b of [-1, 1]) k.add(new CylinderGeometry(0.045, 0.045, 0.02, 14).rotateX(PI / 2), 'black', new Vector3(a * 0.18, 0.04, b * 0.1));
      });
      flag(k, 0.82, 0, -0.82, 1.25, 0.32);
      return true;
    }
    case 'barracks': {
      // Drill hall behind a twin-towered brick gatehouse.
      k.within(-0.08, 0, -0.5, 0, () => {
        const [l, w, h] = [2.44, 1.3, 0.78];
        k.box('ashlar', 0, 0, 0, l + 0.04, 0.1, w + 0.04);
        k.box('brick', 0, 0, 0, l, h, w);
        gableEnds(k, 'brick', 0, h, 0, l, w, 0.54);
        gable(k, slate, 0, h, 0, l, w, 0.54, 0.05, 0.045);
        k.box('beam', 0, h + 0.5, 0, l * 0.7, 0.13, 0.2);
        gable(k, 'pane', 0, h + 0.63, 0, l * 0.7, 0.24, 0.09, 0.02, 0.02);
        for (let i = 0; i <= 10; i++) gable(k, 'steelwork', (-0.35 + i * 0.07) * l, h + 0.635, 0, 0.0, 0.24, 0.09, 0.01, 0.025);
        const f = new Face(k, 0, w / 2, FRONT);
        const e = new Face(k, l / 2, 0, 0);
        for (const s of [-1, 1]) for (let i = 0; i < 3; i++) {
          const u = s * (0.55 + i * 0.27);
          sash(f, 0.2, u, 0.13, 0.28, i === 1);
          f.box('brickDark', 0.02, 0, u + s * 0.135, 0.06, h, 0.05);
          f.box(TRIM, 0.008, 0.5, u, 0.03, 0.03, 0.19);
        }
        for (const u of [-0.4, 0, 0.4]) archway(e, 0.2, u, 0.18, 0.4, u ? 'pane' : 'glass', TRIM);
        archway(e, h + 0.08, 0, 0.2, 0.26, 'glass', TRIM);
        // Gatehouse.
        k.box('brick', 0, 0, w / 2 + 0.06, 0.62, 1.02, 0.34);
        const c = new Face(k, 0, w / 2 + 0.23, FRONT);
        archway(c, 0, 0, 0.36, 0.5, 'plank', TRIM);
        herald(c, 0.02, 0.96, 0, 0.18, 0.36);
        for (const s of [-1, 1]) {
          const x = s * 0.4;
          const z = w / 2 + 0.12;
          k.cyl('brick', x, 0, z, 0.19, 0.2, 1.3, 8, PI / 8);
          for (const y of [0.5, 0.96, 1.28]) k.cyl(TRIM, x, y, z, 0.215, 0.205, 0.035, 8, PI / 8);
          k.cyl('brick', x, 1.31, z, 0.215, 0.2, 0.06, 8, PI / 8);
          for (let i = 0; i < 8; i++) new Face(k, x, z, (i / 8) * TAU).box(TRIM, 0.18, 1.37, 0, 0.05, 0.09, 0.09);
          for (const a of [0, FRONT]) for (const y of [0.24, 0.62, 1.02]) new Face(k, x, z, a).box('glass', 0.186, y, 0, 0.02, 0.17, 0.045);
        }
        for (const x of [-0.85, 0.85]) chimney(k, 'brickDark', x, h + 0.2, -0.3, 0.5, 0.16, 0.13, 2);
      });
      k.box('gravel', 0, 0, 0.92, 2.6, 0.018, 0.86);
      for (const s of [-1, 1]) {
        fence(k, s * 1.38, 0.3, s * 1.38, 1.38, 0.26, 'black');
        fence(k, s * 0.4, 1.38, s * 1.38, 1.38, 0.26, 'black');
        k.box('brick', s * 0.36, 0, 1.38, 0.12, 0.38, 0.12);
        k.box(TRIM, s * 0.36, 0.38, 1.38, 0.16, 0.03, 0.16);
        k.ball('paneLit', s * 0.36, 0.45, 1.38, 0.04);
      }
      target(k, -1.18, 0.62, 0);
      flag(k, 0.95, 0, 0.85, 1.45, 0.44);
      return true;
    }
    case 'capital': {
      // Town hall: portico, mansard roofs and a clock tower.
      k.box('ashlar', 0, 0, -0.12, 2.76, 0.14, 1.9);
      k.within(0, 0.14, -0.2, 0, () => {
        const [l, w, h] = [2.5, 1.36, 1.02];
        k.box('brick', 0, 0, 0, l, h, w);
        const f = new Face(k, 0, w / 2, FRONT);
        const e = new Face(k, l / 2 + 0.03, 0.02, 0);
        for (const s of [-1, 1]) {
          // End pavilions in stone.
          k.box('ashlar', s * (l / 2 - 0.24), 0, 0.02, 0.54, h, w + 0.06);
          const p = new Face(k, s * (l / 2 - 0.24), w / 2 + 0.05, FRONT);
          for (const u of [-0.12, 0.12]) for (const y of [0.12, 0.58]) sash(p, y, u, 0.13, 0.28, y > 0.3);
          for (let i = 0; i < 2; i++) for (const y of [0.12, 0.58]) sash(f, y, s * (0.48 + i * 0.2), 0.12, 0.28, (i + (y > 0.3 ? 1 : 0)) % 2 === 0);
          k.add(new CylinderGeometry(0.34, 0.45, 0.4, 4, 1).rotateY(PI / 4).scale(0.9, 1, 1.9), slate, new Vector3(s * (l / 2 - 0.24), h + 0.27, 0.02));
          k.box('copper', s * (l / 2 - 0.24), h + 0.46, 0.02, 0.46, 0.03, 0.94);
          chimney(k, 'brickDark', s * (l / 2 - 0.36), h + 0.3, -0.42, 0.56, 0.18, 0.13, 3);
        }
        for (const u of [-0.42, -0.14, 0.14, 0.42]) for (const y of [0.12, 0.58]) sash(e, y, u, 0.13, 0.28, (u > 0) === (y > 0.3));
        for (const y of [0.48, h]) k.box(TRIM, 0, y, 0, l + 0.1, y === h ? 0.07 : 0.035, w + 0.12);
        k.add(pitched(l - 1.0, w + 0.02, 0.42, l - 1.2), slate, new Vector3(0, h + 0.07, 0));
        // Portico.
        for (let i = 0; i < 6; i++) column(k, TRIM, -0.4 + i * 0.16, -0.02, w / 2 + 0.24, 0.034, 0.92);
        k.box('slab', 0, -0.14, w / 2 + 0.18, 0.98, 0.13, 0.36);
        k.box(TRIM, 0, 0.9, w / 2 + 0.14, 0.98, 0.09, 0.32);
        pediment(f, TRIM, 0, 0.99, 0, 1.02, 0.24, 0.3);
        shieldOn(new Face(k, 0, w / 2 + 0.3, FRONT), 1.09, 0, 0.07);
        for (const u of [-0.24, 0, 0.24]) archway(f, 0, u, 0.17, 0.42, u ? 'glass' : 'plank', TRIM);
        // Clock tower.
        k.box('brick', 0, h, -0.1, 0.52, 0.72, 0.52);
        for (const a of [-1, 1]) for (const b of [-1, 1]) k.box(TRIM, a * 0.25, h, -0.1 + b * 0.25, 0.09, 0.74, 0.09);
        k.box(TRIM, 0, h + 0.72, -0.1, 0.64, 0.05, 0.64);
        k.box('ashlar', 0, h + 0.77, -0.1, 0.5, 0.46, 0.5);
        for (const a of [0, FRONT]) {
          const p = new Face(k, a ? 0 : 0.25, a ? 0.15 : -0.1, a);
          const disc = (r: number, d: number) => new CylinderGeometry(r, r, d, 26).rotateX(PI / 2);
          p.relief('black', disc(0.19, 0.03), 0.01, h + 1.0, 0);
          p.relief('white', disc(0.165, 0.04), 0.012, h + 1.0, 0);
          p.box('black', 0.034, h + 1.0, 0, 0.008, 0.13, 0.014);
          p.box('black', 0.034, h + 0.993, 0.045, 0.008, 0.014, 0.1);
          for (const s of [-0.11, 0.11]) archway(new Face(k, a ? 0 : 0.26, a ? 0.16 : -0.1, a), h + 0.24, s, 0.11, 0.34, 'glass', TRIM);
        }
        k.box(TRIM, 0, h + 1.23, -0.1, 0.62, 0.05, 0.62);
        const tw = new CylinderGeometry(0.2, 0.42, 0.3, 4, 1).rotateY(PI / 4);
        k.add(tw, 'copper', new Vector3(0, h + 1.43, -0.1));
        for (const a of [-1, 1]) for (const b of [-1, 1]) k.cyl(TRIM, a * 0.1, h + 1.58, -0.1 + b * 0.1, 0.018, 0.018, 0.17, 6);
        k.ball('gold', 0, h + 1.65, -0.1, 0.05);
        k.add(new LatheGeometry([[0.2, 0], [0.185, 0.06], [0.12, 0.13], [0.05, 0.2], [0.015, 0.42]].map(([a, b]) => new Vector2(a, b)), 14), 'copper', new Vector3(0, h + 1.75, -0.1));
        flag(k, 0, h + 2.14, -0.1, 0.34, 0.36);
      });
      for (let i = 0; i < 4; i++) k.box('slab', 0, 0, 0.92 + i * 0.09, 1.1, 0.13 - i * 0.032, 0.1);
      k.box('gravel', 0, 0, 1.12, 2.7, 0.016, 0.6);
      for (const s of [-1, 1]) {
        lamp(k, s * 0.78, 1.22, 0.62);
        k.box('green', s * 1.12, 0, 1.0, 0.42, 0.1, 0.14);
        for (let i = 0; i < 3; i++) k.add(new SphereGeometry(0.05, 7, 5), i % 2 ? 'boxRed' : 'grain', new Vector3(s * (1.0 + i * 0.12), 0.11, 1.0));
      }
      return true;
    }
    case 'airfield': {
      // Aerodrome: a mown field with a cinder runway, timber hangars, a watch hut and a windsock.
      k.box('earth', 0, 0, 0, 2.9, 0.012, 2.9);
      k.box('gravel', 0, 0.006, 0.82, 2.9, 0.012, 0.92);
      for (const z of [0.34, 1.3]) for (let i = 0; i < 9; i++) k.box('white', -1.32 + i * 0.33, 0.012, z, 0.12, 0.012, 0.05);
      for (const [i, x] of [-0.86, 0.12].entries()) k.within(x, 0, -0.72, PI / 2, () => {
        const [l, w, h] = [1.16, 0.88, 0.5];
        k.box(i ? 'plank' : 'sheetGreen', 0.02, 0, 0, l - 0.04, h, w);
        vault(k, 'sheet', 0, h - 0.04, 0, l + 0.06, w + 0.08, 0.3);
        for (let r = 0; r <= 4; r++) vault(k, 'steelwork', -l / 2 + (r / 4) * l, h - 0.03, 0, 0.025, w + 0.1, 0.31);
        vaultEnd(k, i ? 'plank' : 'sheetGreen', -l / 2 + 0.02, h - 0.04, 0, w, 0.28, 0.03);
        // The mouth of the hangar, doors folded back.
        const o = new Face(k, -l / 2 + 0.01, 0, PI);
        o.box('black', 0.005, 0, 0, 0.02, h - 0.02, w - 0.2);
        for (const e of [-1, 1]) for (let d = 0; d < 2; d++) o.box('plankGrey', 0.02 + d * 0.02, 0, e * (0.3 + d * 0.09), 0.018, h - 0.03, 0.12);
        o.box('cloth', 0.03, h - 0.01, 0, 0.02, 0.08, w - 0.06);
      });
      // Watch hut on stilts.
      k.within(1.02, 0, -0.78, 0, () => {
        k.box('brick', 0, 0, 0, 0.6, 0.4, 0.66);
        for (const f of [new Face(k, 0, 0.33, FRONT), new Face(k, 0.3, 0, 0)]) for (const a of [-0.16, 0.16]) casement(f, 0.14, a, 0.12, 0.16);
        for (const a of [-1, 1]) for (const b of [-1, 1]) k.box('beam', a * 0.19, 0.4, b * 0.19, 0.04, 0.42, 0.04);
        k.box('plank', 0, 0.8, 0, 0.56, 0.03, 0.56);
        k.box('plank', 0, 0.83, 0, 0.42, 0.12, 0.42);
        k.box('pane', 0, 0.95, 0, 0.41, 0.14, 0.41);
        for (const a of [-1, 1]) for (const b of [-1, 1]) k.box('white', a * 0.2, 0.95, b * 0.2, 0.03, 0.14, 0.03);
        k.cone('sheetRust', 0, 1.09, 0, 0.36, 0.16, 4, PI / 4);
        flag(k, 0, 1.24, 0, 0.4, 0.3);
      });
      // Windsock, fuel drums and crates by the hangars.
      k.cyl('white', 1.34, 0, 0.14, 0.01, 0.014, 0.6, 6);
      k.tube('cloth', 1.34, 0.57, 0.14, 0.26, 0.045, 0.02, -0.12, -0.4);
      for (let i = 0; i < 5; i++) k.cyl(i % 2 ? 'boxRed' : 'olive', -0.36 + (i % 3) * 0.1, 0.01, 0.06 + (i > 2 ? 0.1 : 0), 0.045, 0.045, 0.13, 12);
      crate(k, 0.72, 0.08, 0.17, 0.3);
      crate(k, 0.92, 0.12, 0.14, -0.2);
      return true;
    }
    case 'factory': {
      // Motor works: north-light sheds, engine house, twin stacks and a boiler.
      k.box('concreteDark', 0, 0, 0, 2.86, 0.035, 2.86);
      k.within(0.12, 0, 0.12, 0, () => {
        const [l, w, h] = [2.2, 1.7, 0.72];
        k.box('brick', 0, 0, 0, l, h, w);
        sawtooth(k, 0, h, 0, l, w, 4, 0.36, 'sheetRust', 'brick');
        const f = new Face(k, 0, w / 2, FRONT);
        const e = new Face(k, l / 2, 0, 0);
        for (let i = 0; i <= 8; i++) f.box('brickDark', 0.015, 0, -l / 2 + (i / 8) * l, 0.05, h, 0.06);
        for (let i = 0; i <= 6; i++) e.box('brickDark', 0.015, 0, -w / 2 + (i / 6) * w, 0.05, h, 0.06);
        for (const y of [0, h - 0.04]) {
          f.box(TRIM, 0.02, y, 0, 0.06, 0.045, l + 0.06);
          e.box(TRIM, 0.02, y, 0, 0.06, 0.045, w + 0.06);
        }
        for (const i of [0, 1, 6, 7]) archway(f, 0.18, -l / 2 + ((i + 0.5) / 8) * l, 0.17, 0.42, i % 2 ? 'glass' : 'pane', TRIM);
        roller(f, 0, 0, 0.82, 0.58, 'green', 'black');
        f.box('cloth', 0.03, h - 0.02, 0, 0.03, 0.13, 1.0);
        f.box('gilt', 0.05, h + 0.03, 0, 0.01, 0.03, 0.8);
        for (let i = 0; i < 6; i++) if (i !== 2 && i !== 3) archway(e, 0.18, -w / 2 + ((i + 0.5) / 6) * w, 0.17, 0.42, i % 2 ? 'glass' : 'pane', TRIM);
        roller(e, 0, 0, 0.46, 0.54, 'green', 'black');
      });
      stack(k, -1.12, -1.08, 2.35, 0.15);
      stack(k, -0.55, -1.16, 2.0, 0.13);
      // Riveted boiler and steam pipe.
      k.tube('boxRed', -1.24, 0.24, -0.62, 0.8, 0.17, 0.17, 0, -PI / 2);
      for (const z of [-0.58, -0.25, 0.14]) k.tube('black', -1.24, 0.24, z, 0.03, 0.178, 0.178, 0, -PI / 2);
      k.tube('steelwork', -1.24, 0.4, -0.3, 0.55, 0.035, 0.035, PI / 2 - 0.01);
      k.tube('steelwork', -1.24, 0.92, -0.3, 0.36, 0.035, 0.035);
      // A chassis and engine crates in the yard.
      k.within(0.12, 0.035, 1.18, 0, () => {
        k.box('black', 0, 0.08, 0, 0.62, 0.035, 0.16);
        k.box('boxRed', 0.18, 0.11, 0, 0.22, 0.11, 0.15);
        k.box('steelwork', 0.3, 0.1, 0, 0.02, 0.13, 0.16);
        for (const a of [-0.2, 0.2]) for (const b of [-1, 1]) k.add(new TorusGeometry(0.058, 0.02, 7, 16), 'black', new Vector3(a, 0.078, b * 0.115));
      });
      crate(k, -0.72, 1.18, 0.2, 0.2, 0.035);
      crate(k, -0.46, 1.24, 0.16, 0.7, 0.035);
      drums(k, 0.86, 1.14, 3);
      flag(k, 1.28, 0, -1.22, 1.6, 0.42);
      return true;
    }
    case 'dock': {
      // Steam dock: engine house, harbour office and a derrick.
      k.box('ashlar', 0, 0, 0, 2.72, 0.1, 2.72);
      k.box('concreteDark', 0, 0.03, 0, 2.6, 0.08, 2.6);
      k.lift = 0.11;
      k.within(-0.32, 0, -0.44, 0, () => {
        const [l, w, h] = [1.6, 0.94, 0.68];
        k.box('brick', 0, 0, 0, l, h, w);
        gableEnds(k, 'brick', 0, h, 0, l, w, 0.42);
        gable(k, slate, 0, h, 0, l, w, 0.42, 0.05, 0.045);
        const f = new Face(k, 0, w / 2, FRONT);
        const e = new Face(k, l / 2, 0, 0);
        for (let i = 0; i < 4; i++) archway(f, i === 1 ? 0 : 0.14, -0.57 + i * 0.38, i === 1 ? 0.28 : 0.19, i === 1 ? 0.5 : 0.38, i === 1 ? 'plank' : i ? 'glass' : 'pane', TRIM);
        archway(e, 0.0, 0, 0.36, 0.5, 'plank', TRIM);
        e.relief('white', new CylinderGeometry(0.1, 0.1, 0.03, 20).rotateX(PI / 2), 0.01, h + 0.14, 0);
        f.box(TRIM, 0.015, h - 0.04, 0, 0.05, 0.04, l);
      });
      stack(k, -1.08, -0.98, 1.75, 0.12);
      k.within(0.92, 0, 0.12, 0.55, () => {
        // Steam crane: boiler, cab and jib.
        k.cyl('black', 0, 0, 0, 0.26, 0.3, 0.12, 16);
        k.box('boxRed', -0.05, 0.12, 0, 0.42, 0.3, 0.32);
        k.box('sheet', -0.05, 0.42, 0, 0.48, 0.03, 0.38);
        k.cyl('black', -0.3, 0.12, 0, 0.09, 0.09, 0.42, 12);
        k.cyl('black', -0.3, 0.54, 0, 0.03, 0.03, 0.2, 8);
        for (const s of [-1, 1]) k.tube('steelwork', 0.12, 0.2, s * 0.07, 1.15, 0.022, 0.014, 0.95);
        for (let i = 1; i < 6; i++) k.tube('steelwork', 0.12 + i * 0.12, 0.2 + i * 0.165, -0.06, 0.12, 0.008, 0.008, 0, -PI / 2);
        k.box('black', 0.78, 0.42, 0, 0.01, 0.7, 0.01);
        k.box('plank', 0.78, 0.26, 0, 0.18, 0.16, 0.18);
      });
      crate(k, -0.9, 0.62, 0.22, 0.2);
      crate(k, -0.62, 0.7, 0.18, 0.6);
      drums(k, -0.2, 0.62, 6);
      container(k, 0.35, 0, 1.0, 'boxOchre', 0.2, 0.5);
      flag(k, 1.2, 0, -1.2, 1.55, 0.42);
      k.lift = 0;
      return true;
    }
    default:
      return false;
  }
}

// ==== Modern Era ================================================================================

function apartment(k: TownKit, v: number): void {
  const [l, w, floors] = v === 0 ? [1.5, 0.94, 4] : v === 1 ? [1.02, 1.02, 5] : [1.5, 0.9, 3];
  const fh = 0.36;
  const h = floors * fh + 0.1;
  const wall = ['render', 'concrete', 'brickPale'][v];
  const accent = ['boxOchre', 'sage', 'white'][v];
  k.box('slab', 0, 0, 0, 1.86, 0.03, 1.86);
  k.within(0, 0, v === 1 ? -0.1 : -0.2, 0, () => {
    k.box(wall, 0, 0, 0, l, h, w);
    const f = new Face(k, 0, w / 2, FRONT);
    const e = new Face(k, l / 2, 0, 0);
    const n = v === 1 ? 2 : 3;
    for (let i = 0; i < floors; i++) {
      const y = 0.1 + i * fh;
      for (let q = 0; q < n; q++) {
        const u = -l / 2 + ((q + 0.5) / n) * l;
        const bw = (l / n) * 0.78;
        if (i === 0 && q === Math.floor(n / 2)) continue;
        // Glazed wall behind a balcony.
        f.box('curtain', 0.0, y + 0.02, u, 0.016, fh * 0.72, bw * 0.86);
        if ((i * 3 + q * 2 + v) % 4 === 0) f.box('paneLit', 0.004, y + 0.02, u - bw * 0.2, 0.016, fh * 0.72, bw * 0.4);
        f.box('white', 0.01, y + 0.02, u, 0.02, fh * 0.74, 0.016);
        if (i > 0) {
          f.box('slab', 0.08, y - 0.02, u, 0.17, 0.03, bw);
          f.box((i + q) % 2 ? accent : 'curtain', 0.158, y + 0.01, u, 0.012, 0.13, bw);
          f.box('white', 0.158, y + 0.14, u, 0.02, 0.014, bw);
          for (const s of [-1, 1]) f.box('white', 0.08, y + 0.01, u + s * bw * 0.5, 0.16, 0.13, 0.012);
          if ((i + q * 2) % 3 === 0) k.add(new SphereGeometry(0.035, 7, 5), 'green', new Vector3(f.point(0.12, u + bw * 0.3).x, y + 0.05, f.point(0.12, 0).z));
        }
      }
      for (const u of v === 1 ? [-0.3, 0, 0.3] : [-0.24, 0.2]) {
        e.box((i + (u > 0 ? 1 : 0)) % 3 === 0 ? 'paneLit' : 'curtain', 0.0, y + 0.06, u, 0.016, fh * 0.52, 0.17);
        e.box('white', 0.012, y + 0.045, u, 0.035, 0.016, 0.2);
        e.box('white', 0.008, y + 0.06, u, 0.018, fh * 0.52, 0.012);
        if ((i + v) % 2 === 0 && u > 0) e.box('white', 0.045, y + 0.02, u - 0.17, 0.08, 0.08, 0.11);
      }
      k.box(i % 2 ? 'slab' : wall, 0, y + fh - 0.045, 0, l + 0.03, 0.03, w + 0.03);
    }
    // Coloured stair tower on the corner.
    k.box(accent, l / 2 - 0.1, 0, -w / 2 + 0.12, 0.24, h + 0.24, 0.28);
    // Entrance.
    f.box('black', 0.0, 0.03, 0, 0.02, 0.27, 0.24);
    f.box('paneLit', 0.006, 0.05, 0, 0.02, 0.23, 0.18);
    f.box('concreteDark', 0.12, 0.31, 0, 0.26, 0.035, 0.38);
    for (const s of [-1, 1]) f.box('steelwork', 0.22, 0, s * 0.16, 0.018, 0.31, 0.018);
    flatRoof(k, wall, 0, h, 0, l, w);
    vent(k, -l * 0.28, h + 0.01, -0.12);
    vent(k, -l * 0.08, h + 0.01, 0.12, 0.13);
    if (v !== 2) {
      k.cyl('steelwork', l * 0.1, h + 0.12, -0.14, 0.13, 0.13, 0.2, 16);
      for (let i = 0; i < 4; i++) k.box('steelwork', l * 0.1 + Math.cos((i * PI) / 2) * 0.1, h, -0.14 + Math.sin((i * PI) / 2) * 0.1, 0.016, 0.13, 0.016);
      k.cone('steelwork', l * 0.1, h + 0.32, -0.14, 0.14, 0.05, 16);
    } else {
      // Solar panels.
      for (let i = 0; i < 3; i++) k.add(new PlaneGeometry(0.3, 0.2).rotateX(-1.05), 'curtain', new Vector3(-0.1 + i * 0.32, h + 0.12, 0.12));
    }
    dish(k, l * 0.3, h + 0.02, 0.22, 0.09, 0.6);
    mast(k, -l * 0.4, h, -w * 0.3, 0.3, 0.04);
  });
  // Parked car and planting.
  for (const x of [-0.72, -0.5, 0.55, 0.76]) k.add(new SphereGeometry(0.085, 9, 7), 'green', new Vector3(x, 0.08, 0.64), undefined, new Vector3(1, 0.9, 1));
  const paint = ['boxOchre', 'white', 'sage'][v];
  k.within(v === 1 ? 0.55 : -0.02, 0.03, 0.72, 0, () => {
    k.box(paint, 0, 0.035, 0, 0.36, 0.06, 0.16);
    k.box('curtain', -0.01, 0.095, 0, 0.2, 0.05, 0.14);
    k.box(paint, -0.01, 0.145, 0, 0.17, 0.008, 0.13);
    for (const a of [-0.11, 0.11]) for (const b of [-1, 1]) k.add(new CylinderGeometry(0.034, 0.034, 0.02, 12).rotateX(PI / 2), 'black', new Vector3(a, 0.034, b * 0.075));
  });
}

/** Tracked vehicle standing in a yard. */
function parkedTank(k: TownKit, x: number, z: number, yaw: number, mat = 'olive'): void {
  k.within(x, 0.03, z, yaw, () => {
    for (const s of [-1, 1]) {
      k.box('black', 0, 0.02, s * 0.12, 0.46, 0.09, 0.07);
      for (let i = 0; i < 5; i++) k.add(new CylinderGeometry(0.035, 0.035, 0.08, 10).rotateX(PI / 2), 'steelwork', new Vector3(-0.17 + i * 0.085, 0.055, s * 0.12));
    }
    k.box(mat, 0, 0.09, 0, 0.48, 0.07, 0.3);
    k.cyl(mat, -0.03, 0.16, 0, 0.09, 0.12, 0.08, 8);
    k.tube(mat, 0.05, 0.2, 0, 0.34, 0.016, 0.013, 0.03);
  });
}

/** Watchtower with a glazed cab and floodlights. */
function guardTower(k: TownKit, x: number, z: number, h: number): void {
  for (const a of [-1, 1]) for (const b of [-1, 1]) k.box('steelwork', x + a * 0.15, 0, z + b * 0.15, 0.03, h, 0.03);
  for (let i = 0; i < 3; i++) for (const s of [-1, 1]) {
    k.tube('steelwork', x - 0.15, (i / 3) * h, z + s * 0.15, Math.hypot(0.3, h / 3), 0.008, 0.008, Math.atan2(h / 3, 0.3));
    k.tube('steelwork', x + s * 0.15, (i / 3) * h, z + 0.15, Math.hypot(0.3, h / 3), 0.008, 0.008, Math.atan2(h / 3, 0.3), PI / 2);
  }
  k.box('concreteDark', x, h, z, 0.46, 0.04, 0.46);
  k.box('sheetGreen', x, h + 0.04, z, 0.38, 0.11, 0.38);
  k.box('curtain', x, h + 0.15, z, 0.36, 0.12, 0.36);
  for (const a of [-1, 1]) for (const b of [-1, 1]) k.box('steelwork', x + a * 0.18, h + 0.13, z + b * 0.18, 0.025, 0.15, 0.025);
  k.box('sheetGreen', x, h + 0.27, z, 0.5, 0.035, 0.5);
  for (const s of [-1, 1]) k.box('paneLit', x + s * 0.12, h + 0.2, z + 0.245, 0.07, 0.05, 0.025);
}

/** Chain-link fence with concrete posts. */
function wireFence(k: TownKit, x0: number, z0: number, x1: number, z1: number, h = 0.3): void {
  const len = Math.hypot(x1 - x0, z1 - z0);
  const n = Math.max(1, Math.round(len / 0.3));
  const yaw = Math.atan2(-(z1 - z0), x1 - x0);
  for (let i = 0; i <= n; i++) k.box('slab', x0 + ((x1 - x0) * i) / n, 0, z0 + ((z1 - z0) * i) / n, 0.022, h, 0.022);
  for (let i = 1; i <= 5; i++) k.box('steelwork', (x0 + x1) / 2, (i / 5) * h - 0.01, (z0 + z1) / 2, len, 0.006, 0.006, yaw);
}

/** Steel shed with a low gable roof, wall ribs and roof lights. Ridge along X. */
function shed(k: TownKit, l: number, w: number, h: number, wall: string, roof: string): void {
  k.box('concrete', 0, 0, 0, l + 0.04, 0.12, w + 0.04);
  k.box(wall, 0, 0, 0, l, h, w);
  gableEnds(k, wall, 0, h, 0, l, w, w * 0.16);
  gable(k, roof, 0, h, 0, l, w, w * 0.16, 0.04, 0.035);
  const n = Math.round(l / 0.42);
  for (let i = 0; i < n; i++) {
    const u = -l / 2 + ((i + 0.5) / n) * l;
    k.box('steelwork', u, h + w * 0.16, 0, 0.16, 0.07, 0.14);
    for (const s of [-1, 1]) {
      const g = new PlaneGeometry(0.12, w * 0.3).rotateX(-PI / 2 + s * Math.atan2(w * 0.16, w / 2));
      k.add(g, i % 2 ? 'curtain' : 'white', new Vector3(u + 0.2 * (i < n - 1 ? 1 : -1), h + w * 0.08 + 0.043, s * w * 0.25));
    }
  }
}

function modern(k: TownKit, kind: string, v: number): boolean {
  switch (kind) {
    case 'house':
      apartment(k, v);
      return true;
    case 'storehouse':
      k.box('concreteDark', 0, 0, 0, 1.9, 0.03, 1.9);
      k.within(-0.14, 0.02, -0.34, 0, () => {
        shed(k, 1.5, 0.94, 0.56, 'sheetTan', 'sheet');
        const f = new Face(k, 0, 0.47, FRONT);
        for (const u of [-0.48, 0, 0.48]) {
          roller(f, 0.02, u, 0.34, 0.38, 'white');
          f.box('black', 0.03, 0, u - 0.2, 0.05, 0.1, 0.03);
        }
        f.box('cloth', 0.012, 0.47, 0, 0.02, 0.06, 1.5);
        const e = new Face(k, 0.75, 0, 0);
        door(e, 0.02, 0.26, 0.14, 0.3, { mat: 'white', frame: 'steelwork' });
        curtainWall(e, 0.2, -0.16, 0.36, 0.2, 3, 1);
        e.box('cloth', 0.012, 0.47, 0, 0.02, 0.06, 0.94);
      });
      container(k, -0.52, 0.03, 0.56, 'boxRed');
      container(k, -0.52, 0.03, 0.82, 'boxBlue');
      container(k, -0.5, 0.29, 0.68, 'boxOchre', 0.06);
      container(k, 0.78, 0.03, 0.18, 'green', PI / 2);
      // Forklift and pallets.
      k.within(0.18, 0.03, 0.62, 0.3, () => {
        k.box('yellow', 0, 0.03, 0, 0.2, 0.09, 0.13);
        k.box('black', -0.02, 0.12, 0, 0.12, 0.03, 0.1);
        for (const a of [-1, 1]) for (const b of [-1, 1]) k.box('black', -0.02 + a * 0.06, 0.12, b * 0.05, 0.01, 0.12, 0.01);
        k.box('yellow', -0.02, 0.24, 0, 0.14, 0.012, 0.12);
        for (const s of [-1, 1]) k.box('black', 0.12, 0.02, s * 0.035, 0.014, 0.28, 0.014);
        k.box('steelwork', 0.19, 0.05, 0, 0.14, 0.01, 0.08);
        k.box('crate', 0.2, 0.06, 0, 0.13, 0.11, 0.13);
      });
      crate(k, 0.62, 0.72, 0.17, 0.1, 0.03);
      crate(k, 0.8, 0.78, 0.14, 0.4, 0.03);
      return true;
    case 'barracks': {
      // Training base: two vaulted huts, an admin block, an assault course and a watchtower.
      k.box('gravel', 0, 0, 0, 2.86, 0.02, 2.86);
      for (const [x, z] of [[-0.68, -0.98], [-0.68, -0.28]] as [number, number][]) k.within(x, 0.02, z, 0, () => {
        const [l, w, h] = [1.36, 0.62, 0.46];
        k.box('concrete', 0, 0, 0, l + 0.06, 0.05, w + 0.06);
        vault(k, 'sheetGreen', 0, 0.04, 0, l, w, h);
        for (let i = 0; i <= 6; i++) vault(k, 'olive', -l / 2 + 0.02 + (i / 6) * (l - 0.04), 0.04, 0, 0.025, w + 0.03, h + 0.015);
        for (const s of [-1, 1]) vaultEnd(k, 'olive', s * (l / 2 - 0.03), 0.04, 0, w - 0.04, h - 0.02, 0.03);
        const e = new Face(k, l / 2 - 0.01, 0, 0);
        door(e, 0.04, 0, 0.16, 0.3, { mat: 'white', frame: 'steelwork' });
        for (const u of [-0.18, 0.18]) casement(e, 0.16, u, 0.09, 0.1, { frame: 'white', lit: true });
        for (let i = 0; i < 3; i++) k.box('curtain', -0.42 + i * 0.42, 0.2, w / 2 - 0.03, 0.17, 0.12, 0.07);
      });
      k.within(0.88, 0.02, -0.72, 0, () => {
        k.box('concrete', 0, 0, 0, 0.92, 0.82, 1.1);
        const f = new Face(k, 0, 0.55, FRONT);
        const e = new Face(k, 0.46, 0, 0);
        curtainWall(f, 0.48, 0, 0.78, 0.22, 5, 1);
        curtainWall(e, 0.48, 0, 0.94, 0.22, 6, 1);
        curtainWall(e, 0.12, 0, 0.94, 0.2, 6, 1, 'steelwork', 5);
        door(f, 0, 0.16, 0.2, 0.32, { mat: 'curtain', frame: 'steelwork' });
        f.box('concreteDark', 0.1, 0.34, 0.16, 0.22, 0.03, 0.34);
        herald(f, 0.02, 0.44, -0.22, 0.16, 0.36);
        k.box('olive', 0, 0.4, 0, 0.94, 0.05, 1.12);
        flatRoof(k, 'concrete', 0, 0.82, 0, 0.92, 1.1);
        vent(k, -0.22, 0.83, -0.25, 0.18);
        dish(k, 0.18, 0.83, -0.18, 0.15, 0.7);
        mast(k, 0.3, 0.83, 0.32, 0.62, 0.06);
      });
      // Assault course: wall, tyres, beam and wire.
      k.box('plank', -0.98, 0.02, 0.78, 0.05, 0.36, 0.42);
      for (const s of [-1, 1]) k.box('beam', -1.02, 0.02, 0.78 + s * 0.2, 0.05, 0.42, 0.04);
      for (let i = 0; i < 8; i++) k.add(new TorusGeometry(0.055, 0.022, 6, 14).rotateX(PI / 2), 'black', new Vector3(-0.66 + Math.floor(i / 2) * 0.13, 0.04, 0.7 + (i % 2) * 0.14));
      for (const z of [1.0, 1.2]) for (let i = 0; i < 4; i++) k.box('beam', -0.98 + i * 0.26, 0.02, z, 0.02, 0.12, 0.02);
      for (let i = 0; i < 4; i++) k.box('steelwork', -0.59, 0.13, 1.0 + i * 0.066, 0.8, 0.005, 0.005);
      target(k, 0.72, 0.34, -PI / 4);
      target(k, 0.98, 0.34, -PI / 4);
      parkedTank(k, 0.42, 1.02, 0.2);
      sandbags(k, 1.02, 0.92, -PI / 4, 0.5);
      guardTower(k, -1.12, 0.32, 0.72);
      wireFence(k, -1.38, 1.4, 0.05, 1.4);
      wireFence(k, 0.72, 1.4, 1.4, 1.4);
      wireFence(k, 1.4, -0.05, 1.4, 1.4);
      flag(k, 1.22, 0, 0.12, 1.45, 0.42);
      return true;
    }
    case 'capital': {
      // Command post: stepped concrete headquarters with a glazed operations tower, radar and a helipad.
      k.box('concreteDark', 0, 0, 0, 2.86, 0.05, 2.86);
      k.within(-0.22, 0.04, -0.3, 0, () => {
        k.box('concrete', 0, 0, 0, 2.2, 0.62, 1.9);
        k.box('olive', 0, 0.24, 0, 2.22, 0.05, 1.92);
        flatRoof(k, 'concrete', 0, 0.62, 0, 2.2, 1.9);
        const f = new Face(k, 0, 0.95, FRONT);
        const e = new Face(k, 1.1, 0, 0);
        for (const u of [-0.72, 0.72]) curtainWall(f, 0.32, u, 0.5, 0.2, 5, 1);
        curtainWall(e, 0.32, 0.0, 1.5, 0.2, 11, 1);
        for (let i = 0; i < 6; i++) f.box('concrete', 0.03, 0, -1.02 + i * 0.408, 0.09, 0.62, 0.07);
        for (let i = 0; i < 5; i++) e.box('concrete', 0.03, 0, -0.86 + i * 0.43, 0.09, 0.62, 0.07);
        // Blast door.
        f.box('concreteDark', 0.1, 0, 0, 0.24, 0.5, 0.62);
        f.box('steelwork', 0.215, 0.02, 0, 0.03, 0.4, 0.44);
        f.box('black', 0.23, 0.02, 0, 0.01, 0.4, 0.012);
        f.box('paneLit', 0.225, 0.44, 0, 0.02, 0.03, 0.4);
        // Second storey set back.
        k.box('concrete', -0.32, 0.62, -0.28, 1.4, 0.52, 1.16);
        const g = new Face(k, -0.32, 0.3, FRONT);
        const d = new Face(k, 0.38, -0.28, 0);
        curtainWall(g, 0.74, 0, 1.2, 0.28, 9, 1);
        curtainWall(d, 0.74, 0, 0.96, 0.28, 7, 1);
        flatRoof(k, 'concrete', -0.32, 1.14, -0.28, 1.4, 1.16);
        for (const s of [-1, 1]) herald(g, 0.02, 1.2, s * 0.62, 0.18, 0.5);
        // Operations tower with a slanted glass crown.
        k.box('concrete', -0.52, 1.14, -0.4, 0.62, 0.66, 0.62);
        k.box('olive', -0.52, 1.5, -0.4, 0.64, 0.05, 0.64);
        k.cyl('concreteDark', -0.52, 1.8, -0.4, 0.56, 0.45, 0.07, 8, PI / 8);
        k.cyl('curtain', -0.52, 1.87, -0.4, 0.58, 0.5, 0.25, 8, PI / 8);
        for (let i = 0; i < 8; i++) new Face(k, -0.52, -0.4, (i / 8) * TAU + PI / 8).box('steelwork', 0.54, 1.86, 0, 0.05, 0.27, 0.025);
        k.cyl('concreteDark', -0.52, 2.12, -0.4, 0.58, 0.62, 0.06, 8, PI / 8);
        dish(k, -0.62, 2.18, -0.5, 0.24, 0.5);
        mast(k, -0.32, 2.18, -0.24, 0.72, 0.07);
        vent(k, 0.12, 1.15, -0.55, 0.2);
        // Helipad on the low roof.
        k.cyl('tarmac', 0.74, 0.7, -0.42, 0.36, 0.36, 0.03, 32);
        k.add(new TorusGeometry(0.3, 0.012, 5, 36).rotateX(PI / 2), 'white', new Vector3(0.74, 0.732, -0.42));
        for (const s of [-1, 1]) k.box('white', 0.74 + s * 0.08, 0.73, -0.42, 0.03, 0.008, 0.24);
        k.box('white', 0.74, 0.73, -0.42, 0.16, 0.008, 0.03);
        dish(k, 0.72, 0.64, 0.5, 0.2, 0.4);
      });
      sandbags(k, -0.78, 1.02, FRONT, 0.7);
      sandbags(k, 0.36, 1.02, FRONT, 0.7);
      parkedTank(k, 1.12, 1.14, FRONT + 0.3);
      for (const x of [-1.05, 0.72]) k.box('slab', x, 0.05, 1.32, 0.42, 0.12, 0.09);
      hazardStrip(k, -0.2, 0.05, 1.32, 0.9, true);
      lamp(k, 1.28, 0.42, 0.8, 6);
      flag(k, 1.24, 0.05, -1.2, 1.7, 0.46);
      return true;
    }
    case 'factory': {
      // Vehicle plant: a long hall with great doors, a paint shop, pipework and a test ramp.
      k.box('concreteDark', 0, 0, 0, 2.86, 0.03, 2.86);
      k.within(-0.12, 0.02, -0.4, 0, () => {
        shed(k, 2.4, 1.5, 0.92, 'sheet', 'sheet');
        const f = new Face(k, 0, 0.75, FRONT);
        const e = new Face(k, 1.2, 0, 0);
        for (const u of [-0.72, 0.1]) {
          roller(f, 0.02, u, 0.62, 0.62, 'boxOchre');
          f.box('black', 0.02, 0.02, u, 0.02, 0.06, 0.62);
        }
        curtainWall(f, 0.3, 0.86, 0.5, 0.34, 4, 2);
        f.box('cloth', 0.012, 0.76, 0, 0.02, 0.1, 2.4);
        e.box('cloth', 0.012, 0.76, 0, 0.02, 0.1, 1.5);
        roller(e, 0.02, 0, 0.86, 0.66, 'white');
        for (let i = 0; i < 3; i++) {
          const x = -0.86 + i * 0.62;
          k.cyl('steelwork', x, 1.0, -0.42, 0.055, 0.055, 0.5, 12);
          k.cone('steelwork', x, 1.52, -0.42, 0.08, 0.06, 12);
          k.smokeAt(x, 1.62, -0.42);
        }
      });
      // Pipe bridge to a pair of tanks.
      for (const z of [0.62, 0.98]) {
        k.cyl('white', -1.16, 0.03, z, 0.17, 0.17, 0.62, 18);
        k.add(new SphereGeometry(0.17, 16, 8, 0, TAU, 0, PI / 2), 'white', new Vector3(-1.16, 0.65, z), undefined, new Vector3(1, 0.45, 1));
        k.cyl('cloth', -1.16, 0.42, z, 0.174, 0.174, 0.06, 18);
      }
      k.tube('yellow', -1.16, 0.74, 0.62, 0.34, 0.02, 0.02, 0, PI / 2);
      parkedTank(k, 0.14, 0.86, 0.0);
      parkedTank(k, 0.14, 1.2, 0.0, 'olive');
      k.box('concrete', -0.48, 0.03, 0.88, 0.5, 0.05, 0.5);
      hazardStrip(k, -0.3, 0.03, 0.52, 2.0, true);
      drums(k, 0.92, 1.14, 6);
      container(k, 1.1, 0.03, 0.7, 'boxBlue', 0.1, 0.5);
      flag(k, 1.28, 0.03, 0.42, 1.4, 0.42);
      return true;
    }
    case 'airfield': {
      // Airstrip: a marked runway, arched hangar and control tower.
      k.box('concrete', 0, 0, 0, 2.94, 0.025, 2.94);
      k.box('tarmac', 0, 0.01, 0.78, 2.94, 0.024, 1.02);
      for (let i = 0; i < 8; i++) k.box('white', -1.26 + i * 0.36, 0.03, 0.78, 0.2, 0.006, 0.03);
      for (const z of [0.33, 1.23]) k.box('white', 0, 0.03, z, 2.86, 0.006, 0.02);
      for (const s of [-1, 1]) for (let i = 0; i < 5; i++) k.box('white', s * 1.3, 0.031, 0.48 + i * 0.15, 0.22, 0.006, 0.06);
      for (let i = 0; i < 9; i++) for (const z of [0.25, 1.31]) k.ball(z > 1 ? 'paneLit' : 'hazard', -1.36 + i * 0.34, 0.04, z, 0.014);
      k.within(-0.5, 0.02, -0.62, PI / 2, () => {
        const [l, w, h] = [1.3, 1.5, 0.78];
        vault(k, 'sheet', 0, 0, 0, l, w, h);
        for (let i = 0; i <= 5; i++) vault(k, 'steelwork', -l / 2 + 0.02 + (i / 5) * (l - 0.04), 0, 0, 0.03, w + 0.04, h + 0.02);
        vaultEnd(k, 'sheet', l / 2 - 0.1, 0, 0, w - 0.05, h - 0.02, 0.03);
        vaultEnd(k, 'black', -l / 2 + 0.1, 0, 0, w - 0.06, h - 0.03, 0.03);
        // Sliding doors partly open.
        const o = new Face(k, -l / 2 + 0.06, 0, PI);
        for (const s of [-1, 1]) for (let i = 0; i < 2; i++) {
          const u = s * (0.34 + i * 0.2);
          o.box('sheetTan', 0.02 + i * 0.02, 0, u, 0.02, h * Math.sqrt(1 - (u / 0.75) ** 2) - 0.06, 0.2);
        }
        o.box('cloth', 0.05, h * 0.8, 0, 0.02, 0.07, 0.66);
      });
      // Control tower.
      k.within(0.94, 0.02, -0.8, 0, () => {
        k.box('render', 0, 0, 0, 0.8, 0.42, 0.9);
        curtainWall(new Face(k, 0, 0.45, FRONT), 0.14, 0, 0.62, 0.18, 5, 1);
        curtainWall(new Face(k, 0.4, 0, 0), 0.14, 0, 0.72, 0.18, 6, 1);
        flatRoof(k, 'render', 0, 0.42, 0, 0.8, 0.9);
        k.box('render', -0.05, 0.42, -0.12, 0.36, 0.86, 0.36);
        k.box('cloth', -0.05, 0.98, -0.12, 0.37, 0.12, 0.37);
        k.cyl('concrete', -0.05, 1.28, -0.12, 0.36, 0.28, 0.06, 8, PI / 8);
        k.cyl('curtain', -0.05, 1.34, -0.12, 0.38, 0.32, 0.22, 8, PI / 8);
        for (let i = 0; i < 8; i++) new Face(k, -0.05, -0.12, (i / 8) * TAU + PI / 8).box('white', 0.35, 1.34, 0, 0.04, 0.22, 0.02);
        k.cyl('concrete', -0.05, 1.56, -0.12, 0.36, 0.41, 0.05, 8, PI / 8);
        dish(k, -0.12, 1.6, -0.18, 0.12, 0.5);
        mast(k, 0.08, 1.6, -0.04, 0.5, 0.05);
      });
      // Windsock, fuel truck.
      k.cyl('white', 1.34, 0, 0.12, 0.01, 0.014, 0.6, 6);
      k.tube('cloth', 1.34, 0.57, 0.12, 0.26, 0.045, 0.02, -0.12, -0.4);
      k.within(0.42, 0.025, 0.04, 0, () => {
        k.box('white', 0.17, 0.04, 0, 0.12, 0.13, 0.14);
        k.box('curtain', 0.225, 0.11, 0, 0.02, 0.05, 0.12);
        k.tube('yellow', -0.2, 0.12, 0, 0.3, 0.07, 0.07);
        for (const a of [-0.13, 0, 0.17]) for (const b of [-1, 1]) k.add(new CylinderGeometry(0.035, 0.035, 0.02, 12).rotateX(PI / 2), 'black', new Vector3(a, 0.035, b * 0.065));
      });
      return true;
    }
    case 'satstation': {
      // Satellite station: the great dish on its concrete drum, a control block, a radome and a drone pad.
      k.box('concrete', 0, 0, 0, 2.94, 0.03, 2.94);
      k.box('gravel', -0.42, 0.012, -0.42, 1.86, 0.03, 1.86);
      k.cyl('concreteDark', -0.42, 0.03, -0.42, 0.62, 0.68, 0.1, 32);
      k.cyl('render', -0.42, 0.12, -0.42, 0.36, 0.46, 0.44, 24);
      k.cyl('steelwork', -0.42, 0.55, -0.42, 0.4, 0.4, 0.05, 24);
      k.cyl('cloth', -0.42, 0.44, -0.42, 0.385, 0.395, 0.07, 24);
      // Control block with a glazed front, plant and small dishes on the roof.
      k.within(0.86, 0.03, 0.42, 0, () => {
        k.box('render', 0, 0, 0, 0.86, 0.5, 1.3);
        curtainWall(new Face(k, 0.43, 0, 0), 0.12, -0.12, 0.86, 0.26, 7, 2);
        curtainWall(new Face(k, 0, 0.65, FRONT), 0.12, 0.08, 0.5, 0.26, 4, 2);
        door(new Face(k, 0.43, 0, 0), 0.01, 0.48, 0.17, 0.32, { mat: 'white', frame: 'steelwork' });
        k.box('cloth', 0, 0.41, 0, 0.875, 0.05, 1.315);
        flatRoof(k, 'render', 0, 0.5, 0, 0.86, 1.3);
        vent(k, -0.2, 0.51, 0.42, 0.18);
        vent(k, 0.1, 0.51, 0.42, 0.18);
        dish(k, 0.2, 0.52, -0.02, 0.15, -PI / 4 + 0.3);
        dish(k, -0.14, 0.52, 0.06, 0.12, -PI / 4 - 0.4);
      });
      // Radome on its ring.
      k.cyl('concreteDark', 0.92, 0.03, -0.92, 0.34, 0.38, 0.12, 24);
      k.ball('white', 0.92, 0.44, -0.92, 0.36);
      for (const a of [0, 1, 2]) k.add(new TorusGeometry(0.362, 0.006, 4, 40), 'slab', new Vector3(0.92, 0.44, -0.92), new Euler(0, (a * PI) / 3, 0));
      k.add(new TorusGeometry(0.362, 0.006, 4, 40).rotateX(PI / 2), 'slab', new Vector3(0.92, 0.44, -0.92));
      mast(k, 0.34, 0.03, -1.26, 1.5, 0.1);
      // Drone pad: a marked circle with a drone's crate and a charging post beside it.
      k.cyl('tarmac', -0.72, 0.03, 1.0, 0.36, 0.37, 0.025, 32);
      k.add(new TorusGeometry(0.31, 0.011, 4, 36).rotateX(PI / 2), 'white', new Vector3(-0.72, 0.056, 1.0));
      for (const s of [-1, 1]) k.box('white', -0.72 + s * 0.08, 0.055, 1.0, 0.03, 0.005, 0.22);
      k.box('white', -0.72, 0.055, 1.0, 0.16, 0.005, 0.03);
      for (let i = 0; i < 6; i++) {
        const p = new Face(k, -0.72, 1.0, (i / 6) * TAU).point(0.4, 0);
        k.ball('paneLit', p.x, 0.05, p.z, 0.016);
      }
      container(k, -0.05, 0.03, 1.22, 'white', 0, 0.44);
      k.box('steelwork', -0.2, 0.03, 0.82, 0.05, 0.2, 0.05);
      k.box('cloth', -0.2, 0.2, 0.82, 0.055, 0.03, 0.055);
      // Cable run from the dish to the control block.
      k.box('steelwork', 0.22, 0.03, -0.1, 0.5, 0.03, 0.07);
      wireFence(k, -1.42, -1.42, 1.42, -1.42);
      wireFence(k, -1.42, -1.42, -1.42, 1.42);
      wireFence(k, -1.42, 1.42, -1.1, 1.42);
      lamp(k, 0.3, 1.3, 0.6);
      flag(k, 1.34, 0.03, 1.3, 1.0, 0.34);
      return true;
    }
    case 'dock': {
      k.box('concrete', 0, 0, 0, 2.78, 0.12, 2.78);
      hazardStrip(k, 0, 0.12, 1.34, 2.7, true);
      hazardStrip(k, 1.34, 0.12, 0, 2.7, false);
      k.lift = 0.12;
      k.within(-0.5, 0, -0.52, 0, () => {
        shed(k, 1.5, 1.2, 0.72, 'sheet', 'sheet');
        const f = new Face(k, 0, 0.6, FRONT);
        roller(f, 0, -0.34, 0.6, 0.52, 'white');
        curtainWall(f, 0.3, 0.42, 0.5, 0.26, 4, 1);
        f.box('cloth', 0.012, 0.6, 0, 0.02, 0.08, 1.5);
        const e = new Face(k, 0.75, 0, 0);
        roller(e, 0, 0, 0.7, 0.54, 'white');
        e.box('cloth', 0.012, 0.6, 0, 0.02, 0.08, 1.2);
      });
      k.within(0.92, 0, -0.92, 0, () => {
        k.box('render', 0, 0, 0, 0.5, 1.02, 0.5);
        for (const a of [0, FRONT]) for (const y of [0.2, 0.52]) curtainWall(new Face(k, a ? 0 : 0.25, a ? 0.25 : 0, a), y, 0, 0.36, 0.18, 3, 1);
        k.box('concrete', 0, 1.02, 0, 0.66, 0.04, 0.66);
        k.box('curtain', 0, 1.06, 0, 0.56, 0.17, 0.56);
        k.box('concrete', 0, 1.23, 0, 0.68, 0.045, 0.68);
        dish(k, 0.08, 1.27, 0.05, 0.13, 0.4);
        mast(k, -0.18, 1.27, -0.16, 0.5, 0.05);
      });
      container(k, -0.92, 0, 0.62, 'boxRed');
      container(k, -0.92, 0, 0.92, 'boxOchre');
      container(k, -0.9, 0.27, 0.78, 'boxBlue', 0.05);
      container(k, -0.18, 0, 0.92, 'green', 0.1);
      drums(k, 0.42, 0.5, 6);
      flag(k, 0.3, 0, -1.2, 1.3, 0.4);
      k.lift = 0;
      return true;
    }
    default:
      return false;
  }
}

// ==== Nuclear Era ===============================================================================

/** A lit seam in the owner's colour round a cylinder. */
function ring(k: TownKit, x: number, y: number, z: number, r: number, t = 0.014): void {
  k.add(new TorusGeometry(r, t, 6, 40).rotateX(PI / 2), 'glow', new Vector3(x, y, z));
}

/** Ceramic pod under a glazed dome. */
function pod(k: TownKit, x: number, z: number, r: number, wall: number, glass: boolean): void {
  k.cyl('ceramicDark', x, 0, z, r * 1.02, r * 1.1, 0.08, 28);
  k.cyl('ceramic', x, 0.08, z, r, r * 1.02, wall, 28);
  ring(k, x, wall + 0.09, z, r * 1.005);
  const dome = new SphereGeometry(r, 26, 12, 0, TAU, 0, PI / 2);
  k.add(dome, glass ? 'curtain' : 'ceramic', new Vector3(x, wall + 0.09, z), undefined, new Vector3(1, 0.66, 1));
  if (glass) for (let i = 0; i < 4; i++) {
    const g = new TorusGeometry(r * 1.003, 0.012, 5, 24, PI);
    k.add(g, 'ceramic', new Vector3(x, wall + 0.09, z), new Euler(0, (i / 4) * PI, 0), new Vector3(1, 0.66, 1));
  }
  k.cyl('ceramic', x, wall + 0.07 + r * 0.62, z, r * 0.24, r * 0.3, 0.05, 16);
  for (const a of [0, -PI / 4, FRONT]) new Face(k, x, z, a).box(a === -PI / 4 ? 'black' : 'paneLit', r * 0.985, 0.08 + wall * 0.25, 0, 0.05, wall * 0.5, r * 0.5);
}

/** Slab-sided ceramic block, chamfered along the top, with a lit seam. */
function block(k: TownKit, x: number, y: number, z: number, l: number, h: number, w: number, ch = 0.12): void {
  const s = new Shape([new Vector2(-w / 2, 0), new Vector2(w / 2, 0), new Vector2(w / 2, h - ch), new Vector2(w / 2 - ch, h), new Vector2(-w / 2 + ch, h), new Vector2(-w / 2, h - ch)]);
  const g = flat(s, l);
  g.translate(0, 0, -l / 2).rotateY(PI / 2);
  k.add(g, 'ceramic', new Vector3(x, y, z));
  k.box('ceramicDark', x, y, z, l + 0.04, 0.07, w + 0.04);
  k.box('glow', x, y + h * 0.42, z, l + 0.012, 0.022, w + 0.012);
}

/** Energy mast: tapering spire with floating rings. */
function spireMast(k: TownKit, x: number, y: number, z: number, h: number, r: number): void {
  k.cyl('ceramic', x, y, z, r * 0.24, r, h, 14);
  for (const v of [0.35, 0.55, 0.75]) {
    ring(k, x, y + h * v, z, r * (1.7 - v), 0.012);
    for (let i = 0; i < 3; i++) new Face(k, x, z, (i / 3) * TAU).box('ceramicDark', r * (1.7 - v) * 0.7, y + h * v - 0.008, 0, r * 0.7, 0.016, 0.02);
  }
  k.ball('glow', x, y + h + 0.03, z, r * 0.34);
}

function nuclear(k: TownKit, kind: string, v: number): boolean {
  switch (kind) {
    case 'house':
      if (v === 0) {
        pod(k, -0.2, -0.2, 0.62, 0.42, true);
        pod(k, 0.56, 0.42, 0.32, 0.26, false);
        k.box('ceramic', 0.24, 0.04, 0.16, 0.5, 0.26, 0.22, -0.7);
        for (const [x, z] of [[-0.5, 0.66], [-0.28, 0.76], [0.72, -0.4]]) k.add(new SphereGeometry(0.09, 9, 7), 'green', new Vector3(x, 0.08, z));
      } else {
        // Stacked terraces with planted decks.
        for (let i = 0; i < 3; i++) {
          const [x, z, s] = [-0.08 - i * 0.05, -0.12 - i * 0.05, 1.42 - i * 0.24];
          k.box('ceramic', x, i * 0.42, z, s, 0.36, s * 0.84);
          k.box('ceramicDark', x, i * 0.42 + 0.36, z, s + 0.1, 0.05, s * 0.84 + 0.1);
          k.box('glow', x, i * 0.42 + 0.375, z, s + 0.112, 0.014, s * 0.84 + 0.112);
          const f = new Face(k, x, z + s * 0.42, FRONT);
          const e = new Face(k, x + s / 2, z, 0);
          curtainWall(f, i * 0.42 + 0.07, 0, s * 0.8, 0.22, 5 - i, 1, 'ceramic', 3);
          curtainWall(e, i * 0.42 + 0.07, 0, s * 0.62, 0.22, 4 - i, 1, 'ceramic', 3);
          for (let q = 0; q < 6 - i; q++) k.add(new SphereGeometry(0.05, 7, 5), 'green', new Vector3(x + s / 2 + 0.01, i * 0.42 + 0.43, z - s * 0.34 + q * 0.17));
        }
        k.cyl('ceramic', -0.18, 1.3, -0.22, 0.09, 0.16, 0.16, 12);
        ring(k, -0.18, 1.46, -0.22, 0.12, 0.01);
        k.box('ceramicDark', 0.05, 0, 0.66, 0.3, 0.03, 0.34);
      }
      return true;
    case 'storehouse':
      k.box('ceramicDark', 0, 0, 0, 1.84, 0.05, 1.84);
      k.within(-0.2, 0.04, -0.34, 0, () => {
        block(k, 0, 0, 0, 1.36, 0.72, 0.94);
        const f = new Face(k, 0, 0.47, FRONT);
        for (const u of [-0.42, 0, 0.42]) roller(f, 0.05, u, 0.28, 0.24, 'ceramicDark', 'ceramic');
        const e = new Face(k, 0.68, 0, 0);
        roller(e, 0.05, 0, 0.5, 0.24, 'ceramicDark', 'ceramic');
        for (const x of [-0.4, 0, 0.4]) {
          k.box('ceramicDark', x, 0.72, 0, 0.22, 0.05, 0.44);
          k.box('glow', x, 0.765, 0, 0.12, 0.012, 0.32);
        }
      });
      for (const [x, z] of [[0.74, -0.52], [0.74, -0.12]]) {
        k.cyl('ceramic', x, 0.05, z, 0.16, 0.16, 0.74, 20);
        k.add(new SphereGeometry(0.16, 18, 8, 0, TAU, 0, PI / 2), 'ceramic', new Vector3(x, 0.79, z), undefined, new Vector3(1, 0.5, 1));
        for (const y of [0.24, 0.62]) ring(k, x, y, z, 0.163, 0.01);
      }
      container(k, -0.5, 0.05, 0.54, 'ceramic');
      container(k, -0.5, 0.05, 0.8, 'ceramicDark');
      container(k, 0.28, 0.05, 0.72, 'ceramic', PI / 2, 0.44);
      flag(k, 0.82, 0.05, 0.82, 1.0, 0.3);
      return true;
    case 'barracks': {
      k.box('ceramicDark', 0, 0, 0, 2.8, 0.05, 2.8);
      k.within(-0.1, 0.04, -0.5, 0, () => {
        block(k, 0, 0, 0, 2.4, 0.86, 1.3, 0.3);
        // Raking buttress fins.
        for (let i = 0; i < 6; i++) {
          const x = -1.08 + i * 0.432;
          const s = new Shape([new Vector2(0, 0), new Vector2(0.3, 0), new Vector2(0.06, 1.0), new Vector2(-0.12, 1.0)]);
          const f = new Face(k, x, 0.55, FRONT);
          if (i !== 2 && i !== 3) f.profile('ceramic', flat(s, 0.09).translate(0, 0, -0.045), 0.04, 0, 0);
        }
        const f = new Face(k, 0, 0.65, FRONT);
        f.box('ceramicDark', 0.08, 0, 0, 0.26, 0.62, 0.7);
        f.box('black', 0.21, 0, 0, 0.02, 0.5, 0.46);
        f.box('glow', 0.215, 0.5, 0, 0.02, 0.025, 0.5);
        for (const s of [-1, 1]) f.box('glow', 0.215, 0, s * 0.24, 0.02, 0.52, 0.025);
        const e = new Face(k, 1.2, 0, 0);
        curtainWall(e, 0.44, 0, 0.72, 0.2, 5, 1, 'ceramic', 3);
        for (const s of [-1, 1]) herald(f, 0.02, 0.8, s * 0.82, 0.18, 0.5);
        for (const x of [-0.7, 0, 0.7]) vent(k, x, 0.86, 0, 0.24);
      });
      spireMast(k, 1.12, 0.05, 0.42, 1.15, 0.13);
      // Drill floor with holo targets.
      k.cyl('ceramic', -0.55, 0.05, 0.92, 0.38, 0.4, 0.04, 30);
      ring(k, -0.55, 0.1, 0.92, 0.35);
      for (let i = 0; i < 3; i++) {
        const a = i * 2.1 + 0.4;
        k.cyl('ceramicDark', -0.55 + Math.cos(a) * 0.22, 0.09, 0.92 + Math.sin(a) * 0.22, 0.02, 0.03, 0.12, 8);
        k.ball('glow', -0.55 + Math.cos(a) * 0.22, 0.3, 0.92 + Math.sin(a) * 0.22, 0.045);
      }
      container(k, 0.42, 0.05, 1.12, 'ceramic', 0.1, 0.46);
      parkedTank(k, 1.02, 1.08, FRONT, 'ceramic');
      return true;
    }
    case 'capital': {
      // Command hub: a glazed ring, soaring core and four field pylons.
      k.cyl('ceramicDark', 0, 0, 0, 1.42, 1.48, 0.07, 8, PI / 8);
      k.cyl('ceramic', 0, 0.07, 0, 1.2, 1.32, 0.3, 40);
      ring(k, 0, 0.38, 0, 1.19, 0.018);
      k.cyl('curtain', 0, 0.37, 0, 0.98, 1.06, 0.3, 40);
      for (let i = 0; i < 24; i++) new Face(k, 0, 0, (i / 24) * TAU).box('ceramic', 1.0, 0.36, 0, 0.07, 0.32, 0.035);
      k.cyl('ceramic', 0, 0.66, 0, 0.94, 1.12, 0.12, 40);
      for (let i = 0; i < 24; i += 3) new Face(k, 0, 0, ((i + 0.5) / 24) * TAU).box('paneLit', 0.99, 0.42, 0, 0.05, 0.2, 0.2);
      k.cyl('ceramic', 0, 0.78, 0, 0.5, 0.72, 0.3, 32);
      ring(k, 0, 1.08, 0, 0.5, 0.016);
      k.cyl('curtain', 0, 1.08, 0, 0.4, 0.46, 0.34, 28);
      for (let i = 0; i < 10; i++) new Face(k, 0, 0, (i / 10) * TAU).box('ceramic', 0.42, 1.07, 0, 0.06, 0.36, 0.05);
      k.cyl('ceramic', 0, 1.42, 0, 0.36, 0.5, 0.09, 28);
      k.add(new LatheGeometry([[0.36, 0], [0.27, 0.12], [0.17, 0.36], [0.11, 0.7], [0.075, 1.1], [0.02, 1.32]].map(([a, b]) => new Vector2(a, b)), 24), 'ceramic', new Vector3(0, 1.5, 0));
      for (const [y, r] of [[1.86, 0.36], [2.14, 0.26]]) {
        ring(k, 0, y, 0, r, 0.016);
        for (let i = 0; i < 3; i++) new Face(k, 0, 0, (i / 3) * TAU).box('ceramicDark', r * 0.7, y - 0.012, 0, r * 0.62, 0.02, 0.03);
      }
      k.ball('glow', 0, 2.86, 0, 0.055);
      // Portal and stair on the front.
      const f = new Face(k, 0, 1.22, FRONT);
      f.box('ceramic', 0, 0, 0, 0.3, 0.56, 0.66);
      f.box('black', 0.15, 0.05, 0, 0.02, 0.38, 0.36);
      f.box('glow', 0.158, 0.44, 0, 0.02, 0.025, 0.42);
      for (const s of [-1, 1]) {
        f.box('glow', 0.158, 0.05, s * 0.2, 0.02, 0.4, 0.022);
        herald(f, 0.16, 0.54, s * 0.27, 0.1, 0.36);
      }
      for (const [a, b] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) {
        const [x, z] = [a * 1.16, b * 1.16];
        k.cyl('ceramicDark', x, 0, z, 0.17, 0.22, 0.12, 8);
        spireMast(k, x, 0.1, z, 0.86, 0.11);
      }
      dish(k, -0.62, 0.78, 0.5, 0.2, 0.9, 'ceramic');
      flag(k, 0.74, 0.76, 0.34, 0.8, 0.4);
      return true;
    }
    case 'factory': {
      // Fusion works: reactor sphere in a cradle, cooling tower and an assembly hall.
      k.box('ceramicDark', 0, 0, 0, 2.84, 0.05, 2.84);
      k.within(0.26, 0.04, 0.42, 0, () => {
        block(k, 0, 0, 0, 2.0, 0.76, 1.1, 0.2);
        const f = new Face(k, 0, 0.55, FRONT);
        for (const u of [-0.5, 0.42]) {
          f.box('ceramicDark', 0.02, 0, u, 0.08, 0.6, 0.72);
          roller(f, 0.05, u, 0.58, 0.46, 'ceramicDark', 'yellow');
        }
        const e = new Face(k, 1.0, 0, 0);
        curtainWall(e, 0.38, 0, 0.72, 0.2, 5, 1, 'ceramic', 3);
        for (const x of [-0.6, 0, 0.6]) {
          k.box('ceramicDark', x, 0.76, 0, 0.32, 0.06, 0.6);
          k.box('glow', x, 0.815, 0, 0.2, 0.014, 0.46);
        }
      });
      // Cooling tower.
      const waist = [[0.42, 0], [0.36, 0.28], [0.29, 0.66], [0.265, 0.95], [0.28, 1.2], [0.31, 1.42], [0.285, 1.42], [0.24, 0.95]].map(([a, b]) => new Vector2(a, b));
      k.add(new LatheGeometry(waist, 32), 'concrete', new Vector3(0.88, 0.05, -0.84));
      for (let i = 0; i < 14; i++) new Face(k, 0.88, -0.84, (i / 14) * TAU).box('ceramicDark', 0.42, 0.03, 0, 0.03, 0.16, 0.03);
      k.cyl('cloth', 0.88, 1.36, -0.84, 0.312, 0.306, 0.07, 32);
      k.smokeAt(0.88, 1.55, -0.84);
      // Reactor.
      k.cyl('ceramic', -0.62, 0.05, -0.72, 0.5, 0.6, 0.24, 28);
      k.add(new SphereGeometry(0.42, 28, 18), 'ceramic', new Vector3(-0.62, 0.72, -0.72));
      for (const y of [0.6, 0.72, 0.84]) ring(k, -0.62, y, -0.72, Math.sqrt(0.425 ** 2 - (y - 0.72) ** 2), 0.016);
      for (let i = 0; i < 6; i++) {
        const p = new Face(k, -0.62, -0.72, (i / 6) * TAU);
        p.box('ceramicDark', 0.5, 0.2, 0, 0.07, 0.62, 0.08);
        p.box('ceramicDark', 0.44, 0.76, 0, 0.16, 0.06, 0.08);
      }
      k.cyl('ceramicDark', -0.62, 1.12, -0.72, 0.1, 0.16, 0.1, 14);
      k.tube('yellow', -0.12, 0.3, -0.72, 0.62, 0.05, 0.05);
      parkedTank(k, -0.14, 1.22, 0, 'ceramic');
      container(k, 1.08, 0.05, 1.18, 'ceramic', 0, 0.44);
      k.cyl('ceramic', -1.16, 0.05, 0.5, 0.14, 0.14, 0.5, 18);
      ring(k, -1.16, 0.4, 0.5, 0.143, 0.01);
      flag(k, -1.22, 0.05, 1.22, 1.3, 0.4);
      return true;
    }
    case 'airfield': {
      // Sky port: a floating pad on pylons with landing lights, control spire and lift.
      k.cyl('ceramicDark', 0, 0, 0, 1.36, 1.42, 0.06, 8, PI / 8);
      k.cyl('ceramic', 0, 0.05, 0.12, 0.42, 0.62, 0.34, 24);
      for (let i = 0; i < 8; i++) {
        const p = new Face(k, 0, 0.12, (i / 8) * TAU + 0.2);
        const a = p.point(0.5, 0);
        const b = (i / 8) * TAU + 0.2;
        k.tube('ceramicDark', a.x, 0.06, a.z, 0.68, 0.045, 0.03, 0.55, b);
      }
      k.cyl('ceramic', 0, 0.38, 0.12, 1.18, 1.0, 0.1, 40);
      k.cyl('tarmac', 0, 0.475, 0.12, 1.1, 1.1, 0.014, 40);
      ring(k, 0, 0.47, 0.12, 1.17, 0.02);
      ring(k, 0, 0.487, 0.12, 0.62, 0.01);
      k.add(new TorusGeometry(0.86, 0.012, 4, 44).rotateX(PI / 2), 'white', new Vector3(0, 0.486, 0.12));
      for (let i = 0; i < 4; i++) {
        const p = new Face(k, 0, 0.12, (i / 4) * TAU + PI / 4);
        p.box('white', 0.42, 0.486, 0, 0.3, 0.006, 0.05);
        p.box('yellow', 0.98, 0.486, 0, 0.14, 0.006, 0.12);
      }
      for (let i = 0; i < 12; i++) {
        const p = new Face(k, 0, 0.12, (i / 12) * TAU).point(1.12, 0);
        k.ball('paneLit', p.x, 0.5, p.z, 0.02);
      }
      k.within(-0.92, 0.05, -0.98, 0, () => {
        k.cyl('ceramic', 0, 0, 0, 0.17, 0.27, 1.3, 20);
        k.cyl('ceramicDark', 0, 1.24, 0, 0.36, 0.2, 0.08, 24);
        k.cyl('curtain', 0, 1.32, 0, 0.38, 0.35, 0.18, 24);
        k.cyl('ceramic', 0, 1.5, 0, 0.26, 0.4, 0.09, 24);
        ring(k, 0, 1.51, 0, 0.4, 0.013);
        spireMast(k, 0, 1.58, 0, 0.5, 0.06);
      });
      k.within(1.02, 0.05, -0.98, 0, () => {
        block(k, 0, 0, 0, 0.62, 0.52, 0.62);
        dish(k, 0, 0.52, 0, 0.2, 0.6, 'ceramic');
      });
      flag(k, -1.18, 0.05, 1.16, 1.1, 0.4);
      return true;
    }
    case 'silo': {
      // Doomsday silo: clamshell blast doors drawn back from the missile.
      k.box('concrete', 0, 0, 0, 1.86, 0.1, 1.86);
      for (const s of [-1, 1]) {
        hazardStrip(k, 0, 0.1, s * 0.72, 1.44, true);
        hazardStrip(k, s * 0.72, 0.1, 0, 1.44, false);
      }
      k.cyl('concreteDark', 0, 0.08, 0, 0.56, 0.64, 0.2, 8, PI / 8);
      k.cyl('steelwork', 0, 0.27, 0, 0.44, 0.46, 0.04, 32);
      k.cyl('black', 0, 0.3, 0, 0.37, 0.37, 0.016, 32);
      ring(k, 0, 0.32, 0, 0.375, 0.016);
      // Doors.
      for (const s of [-1, 1]) {
        const g = new CylinderGeometry(0.42, 0.42, 0.09, 24, 1, false, s > 0 ? 0 : PI, PI);
        g.translate(-s * 0.02, 0, 0).rotateZ(s * 1.12);
        k.add(g, 'steelwork', new Vector3(s * 0.52, 0.36, 0));
        k.box('concreteDark', s * 0.62, 0.1, 0, 0.16, 0.24, 0.5);
        k.box('cloth', s * 0.62, 0.34, 0, 0.17, 0.02, 0.4);
      }
      // Missile.
      k.cyl('white', 0, 0.2, 0, 0.17, 0.17, 0.96, 24);
      k.add(new LatheGeometry([[0.17, 0], [0.16, 0.12], [0.12, 0.28], [0.06, 0.4], [0.0, 0.47]].map(([a, b]) => new Vector2(a, b)), 24), 'cloth', new Vector3(0, 1.16, 0));
      for (const y of [0.56, 0.98]) k.cyl('black', 0, y, 0, 0.174, 0.174, 0.03, 24);
      k.cyl('cloth', 0, 0.8, 0, 0.173, 0.173, 0.08, 24);
      new Face(k, 0, 0, -PI / 4).box('yellow', 0.168, 0.64, 0, 0.012, 0.11, 0.11);
      // Service gantry.
      k.within(-0.58, 0.1, -0.58, 0, () => {
        mast(k, 0, 0, 0, 1.3, 0.2);
        for (const y of [0.45, 0.85]) {
          k.box('steelwork', 0.22, y, 0.22, 0.46, 0.02, 0.1, -PI / 4);
          k.box('yellow', 0.22, y + 0.08, 0.22, 0.46, 0.012, 0.012, -PI / 4);
        }
      });
      k.box('ceramic', 0.7, 0.1, 0.7, 0.28, 0.24, 0.28);
      k.box('glow', 0.7, 0.24, 0.7, 0.29, 0.02, 0.29);
      dish(k, 0.7, 0.34, 0.7, 0.11, 0.4, 'ceramic');
      drums(k, -0.8, 0.66, 4, 'yellow');
      return true;
    }
    case 'satstation': {
      // Orbital uplink: a floating bowl over a lit core, relay pods and a beacon spire.
      k.cyl('ceramicDark', 0, 0, 0, 1.38, 1.44, 0.07, 8, PI / 8);
      k.cyl('ceramic', -0.3, 0.06, -0.3, 0.62, 0.8, 0.16, 36);
      ring(k, -0.3, 0.225, -0.3, 0.6, 0.016);
      k.cyl('ceramicDark', -0.3, 0.2, -0.3, 0.2, 0.44, 0.42, 24);
      k.cyl('glow', -0.3, 0.6, -0.3, 0.15, 0.15, 0.1, 20);
      for (let i = 0; i < 4; i++) {
        const f = new Face(k, -0.3, -0.3, (i / 4) * TAU + PI / 4);
        const p = f.point(0.62, 0);
        k.tube('ceramic', p.x, 0.12, p.z, 0.5, 0.05, 0.025, 0.95, (i / 4) * TAU + PI / 4 + PI);
      }
      k.within(0.82, 0.06, 0.52, 0, () => {
        block(k, 0, 0, 0, 0.72, 0.5, 0.86);
        k.box('cloth', 0, 0.32, 0, 0.735, 0.05, 0.875);
        new Face(k, 0.36, 0, 0).box('curtain', 0.004, 0.14, 0, 0.02, 0.14, 0.6);
        new Face(k, 0, 0.43, FRONT).box('curtain', 0.004, 0.14, 0, 0.02, 0.14, 0.44);
        dish(k, -0.08, 0.5, 0.12, 0.17, -PI / 4 + 0.35, 'ceramic');
      });
      k.within(0, 0.05, 0, 0, () => pod(k, 0.86, -0.72, 0.34, 0.2, true));
      spireMast(k, 0.3, 0.06, -1.14, 1.35, 0.1);
      // Drone cradle: a ring of light.
      k.cyl('ceramic', -0.66, 0.06, 0.88, 0.34, 0.38, 0.06, 28);
      k.cyl('tarmac', -0.66, 0.115, 0.88, 0.29, 0.29, 0.012, 28);
      ring(k, -0.66, 0.125, 0.88, 0.3, 0.012);
      ring(k, -0.66, 0.128, 0.88, 0.14, 0.007);
      flag(k, 0.1, 0.06, 1.18, 1.0, 0.36);
      return true;
    }
    case 'dock': {
      // Sea citadel: a stepped ceramic tower on a lit quay.
      k.box('ceramicDark', 0, 0, 0, 2.78, 0.12, 2.78);
      for (const s of [-1, 1]) {
        k.box('glow', 0, 0.115, s * 1.33, 2.7, 0.014, 0.025);
        k.box('glow', s * 1.33, 0.115, 0, 0.025, 0.014, 2.7);
      }
      k.lift = 0.12;
      block(k, -0.36, 0, -0.42, 1.7, 0.6, 1.3, 0.16);
      const f = new Face(k, -0.36, 0.23, FRONT);
      roller(f, 0.05, -0.4, 0.54, 0.36, 'ceramicDark', 'yellow');
      roller(f, 0.05, 0.36, 0.54, 0.36, 'ceramicDark', 'yellow');
      curtainWall(new Face(k, 0.49, -0.42, 0), 0.3, 0, 0.8, 0.16, 6, 1, 'ceramic', 3);
      k.cyl('ceramic', -0.5, 0.58, -0.52, 0.3, 0.44, 0.5, 28);
      ring(k, -0.5, 1.06, -0.52, 0.31);
      k.cyl('curtain', -0.5, 1.06, -0.52, 0.42, 0.34, 0.2, 28);
      k.cyl('ceramic', -0.5, 1.26, -0.52, 0.24, 0.44, 0.1, 28);
      spireMast(k, -0.5, 1.34, -0.52, 0.6, 0.07);
      spireMast(k, 1.06, 0, 1.02, 0.7, 0.1);
      spireMast(k, 1.06, 0, -1.06, 0.7, 0.1);
      container(k, -0.92, 0, 0.72, 'ceramic');
      container(k, -0.92, 0, 1.0, 'ceramicDark');
      container(k, -0.1, 0, 0.86, 'ceramic', 0.15);
      dish(k, 0.2, 0.6, -0.6, 0.18, 0.5, 'ceramic');
      flag(k, 0.3, 0, -1.2, 1.2, 0.4);
      k.lift = 0;
      return true;
    }
    default:
      return false;
  }
}

/** Draws an Industrial, Modern or Nuclear building; false when the kind has no design here. */
export function modernTown(k: TownKit, kind: string, era: number, variant: number): boolean {
  return era === 5 ? industrial(k, kind, variant) : era === 6 ? modern(k, kind, variant) : nuclear(k, kind, variant);
}

/**
 * The satellite station's great dish, drawn round its own pivot so it can turn.
 * Returns where the pivot sits on the building.
 */
export function stationDish(k: TownKit, era: number): Vector3 {
  const late = era >= 7;
  const r = late ? 0.86 : 0.84;
  const tilt = 0.72;
  const face = -PI / 4; // toward the camera at rest
  const dir = new Vector3(Math.sin(tilt), Math.cos(tilt), 0).applyAxisAngle(new Vector3(0, 1, 0), face);
  const hub = new Vector3(0, late ? 0.3 : 0.42, 0);
  const turn = (g: LatheGeometry | TorusGeometry) => g.rotateZ(-tilt).rotateY(face);
  // The bowl: smooth inside, a second skin behind it.
  const bowl = (scale: number, back: number) => {
    const pts: Vector2[] = [];
    for (let i = 0; i <= 12; i++) pts.push(new Vector2((i / 12) * r * scale, ((i / 12) ** 2) * r * 0.36 - back));
    return new LatheGeometry(pts, 48);
  };
  k.add(turn(bowl(1, 0)), late ? 'ceramic' : 'white', hub);
  k.add(turn(bowl(0.985, 0.035)), late ? 'ceramicDark' : 'slab', hub);
  k.add(turn(new TorusGeometry(r, 0.018, 6, 56).rotateX(PI / 2).translate(0, r * 0.36, 0)), late ? 'glow' : 'steelwork', hub);
  // Panel joints: rings and spokes just proud of the surface.
  for (const v of [0.45, 0.74]) k.add(turn(new TorusGeometry(r * v, 0.005, 4, 48).rotateX(PI / 2).translate(0, v * v * r * 0.36 + 0.004, 0)), late ? 'glow' : 'slab', hub);
  // The feed on three struts, or a hovering lens.
  const tip = hub.clone().addScaledVector(dir, r * 0.78);
  if (late) {
    k.add(turn(new TorusGeometry(0.13, 0.018, 8, 28).rotateX(PI / 2).translate(0, r * 0.78, 0)), 'ceramic', hub);
    k.ball('glow', tip.x, tip.y, tip.z, 0.055);
  } else k.ball('hazard', tip.x, tip.y, tip.z, 0.05);
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * TAU + 0.4;
    const foot = new Vector3(Math.cos(a) * r * 0.8, 0.64 * r * 0.36, Math.sin(a) * r * 0.8).applyEuler(new Euler(0, 0, -tilt)).applyAxisAngle(new Vector3(0, 1, 0), face).add(hub);
    const d = tip.clone().sub(foot);
    const len = d.length();
    k.tube(late ? 'ceramicDark' : 'steelwork', foot.x, foot.y, foot.z, len, 0.012, 0.008, Math.asin(d.y / len), Math.atan2(-d.z, d.x));
  }
  if (!late) {
    // Yoke and counterweight behind the bowl.
    k.cyl('steelwork', 0, 0, 0, 0.2, 0.3, 0.2, 20);
    for (const s of [-1, 1]) {
      const side = new Vector3(-0.15, 0, s * 0.17).applyAxisAngle(new Vector3(0, 1, 0), face);
      k.box('render', side.x, 0.1, side.z, 0.18, 0.3, 0.06, face);
    }
    const w = hub.clone().addScaledVector(dir, -0.17);
    k.box('steelwork', w.x, w.y - 0.1, w.z, 0.22, 0.2, 0.26, face);
  }
  return late ? new Vector3(-0.3, 0.72, -0.3) : new Vector3(-0.42, 0.59, -0.42);
}
