import { BoxGeometry, BufferGeometry, CylinderGeometry, Euler, ExtrudeGeometry, Group, LatheGeometry, Matrix4, Quaternion, Shape, SphereGeometry, TorusGeometry, Vector2, Vector3, type Object3D } from 'three';
import { eraStyle } from '../entities/eras';
import type { EntityKind } from '../entities/types';
import { hash2 } from '../engine/rng';
import type { Assets } from './assets';
import type { Team } from './catalog';
import { DARK } from './fortKit';
import { GLOW, TEAM_COLOR, scaffolding } from './town3d';
import { TownKit, thatchRoof } from './townKit';
import { nationWorks } from './townNations';
import { market, mint } from './trade3d';
import { TOWN_STYLES, type TownStyle } from './townStyle';

/**
 * The buildings of the trades and arms: lumber yard, quarry, stables, siege
 * workshop, repair workshop and academy, one look per era (market and mint: trade3d.ts). The camera sees the +X and +Z sides,
 * so the open yards, doors and finest work face there. Everything is built
 * round the origin; `half` a side is 1 tile for the yards and 1.5 for the rest.
 */
export type WorksKind = 'lumberyard' | 'quarry' | 'stable' | 'workshop' | 'repairshop' | 'academy' | 'market' | 'mint';
export function isWorks(kind: EntityKind): kind is WorksKind {
  return kind === 'lumberyard' || kind === 'quarry' || kind === 'stable' || kind === 'workshop' || kind === 'repairshop' || kind === 'academy' || kind === 'market' || kind === 'mint';
}

/** A loaded model set among the procedural parts: name, x, y, z, longest side, yaw. */
export type Prop = [string, number, number, number, number, number];

export const TAU = Math.PI * 2;
// Colour names standing for a different photo material in each era; see `lookOf`.
export const WOOD = 'plank';
export const WOOD_DARK = 'beam';
export const STONE = 'footing';
const STONE_DARK = 'rubble';
export const PLASTER = 'fair';
export const TRIM = 'slab';
const MUD = 'daub';
export const CONCRETE = 'concrete';
export const WHITE = 'ceramic';

/** The material a name stands for: roofs and stonework change with the era and the side. */
function lookOf(name: string, era: number, team: Team): string {
  switch (name) {
    case 'roof': return era <= 2 ? 'thatch' : era <= 4 ? (team === 'blue' ? 'slates' : 'tiles') : era === 5 ? 'slates' : era === 6 ? 'sheet' : 'ceramicDark';
    case 'footing': return era <= 2 ? 'rubble' : 'ashlar';
    case 'fair': return era <= 4 ? 'lime' : 'render';
    case 'steel': return 'steelwork';
    /** Fresh end grain, trough water, quarry stone straight from the wedge. */
    case 'cut': return '#cfa468';
    case 'water': return '#3d6470';
    case 'fresh': return '#cdc6b6';
    default: return name;
  }
}

/** The town kit with those names. */
export class WorksKit extends TownKit {
  constructor(readonly era: number, readonly team: Team, style?: TownStyle) {
    super(style);
  }
  override add(geo: BufferGeometry, color: string, pos: Vector3, rot?: Euler, scale?: Vector3): void {
    super.add(geo, lookOf(color, this.era, this.team), pos, rot, scale);
  }
}

/** A place on the plot with its own heading; parts are laid out relative to it. */
export class Spot {
  private q: Quaternion;
  constructor(readonly k: WorksKit, readonly x = 0, readonly z = 0, readonly yaw = 0, readonly y = 0) {
    this.q = new Quaternion().setFromEuler(new Euler(0, yaw, 0));
  }
  put(color: string, geo: BufferGeometry, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0): void {
    const q = this.q.clone().multiply(new Quaternion().setFromEuler(new Euler(rx, ry, rz, 'YXZ')));
    const p = new Vector3(x, y, z).applyQuaternion(this.q).add(new Vector3(this.x, this.y, this.z));
    this.k.add(geo, color, p, new Euler().setFromQuaternion(q));
  }
  /** Box standing on y. */
  box(color: string, x: number, y: number, z: number, w: number, h: number, d: number, ry = 0): void {
    this.put(color, new BoxGeometry(w, h, d), x, y + h / 2, z, 0, ry);
  }
  /** Upright cylinder standing on y. */
  cyl(color: string, x: number, y: number, z: number, top: number, foot: number, h: number, seg = 14): void {
    this.put(color, new CylinderGeometry(top, foot, h, seg), x, y + h / 2, z);
  }
  ball(color: string, x: number, y: number, z: number, r: number): void {
    this.put(color, new SphereGeometry(r, 14, 10), x, y, z);
  }
  /** Round or square bar between two points. */
  bar(color: string, a: [number, number, number], b: [number, number, number], r: number, seg = 6): void {
    const [p, q] = [new Vector3(...a), new Vector3(...b)];
    const d = q.clone().sub(p);
    const geo = new CylinderGeometry(r, r, d.length(), seg).applyMatrix4(new Matrix4().makeRotationFromQuaternion(new Quaternion().setFromUnitVectors(new Vector3(0, 1, 0), d.clone().normalize())));
    const m = p.add(q).multiplyScalar(0.5);
    this.put(color, geo, m.x, m.y, m.z);
  }
}

// ---------------------------------------------------------------- shared parts

export const slab = (pts: Array<[number, number]>, depth: number): BufferGeometry => {
  const g = new ExtrudeGeometry(new Shape(pts.map(([x, y]) => new Vector2(x, y))), { depth, bevelEnabled: false });
  g.translate(0, 0, -depth / 2);
  return g;
};
function archShape(w: number, h: number): Shape {
  const s = new Shape();
  const r = w / 2;
  s.moveTo(-r, 0);
  s.lineTo(-r, h - r);
  s.absarc(0, h - r, r, Math.PI, 0, true);
  s.lineTo(r, 0);
  return s;
}
/** Round-headed panel facing +Z. */
export function archway(f: Spot, color: string, x: number, y: number, z: number, w: number, h: number, depth: number): void {
  const g = new ExtrudeGeometry(archShape(w, h), { depth, bevelEnabled: false, curveSegments: 8 });
  f.put(color, g, x, y, z);
}

/** Two-slope roof with real thickness; the ridge runs along X. */
export function gableRoof(f: Spot, color: string, y: number, l: number, w: number, h: number, thick = 0.05, over = 0.1): void {
  if (color === 'roof' && f.k.era <= 2) return thatchRoof(f.k, f.x, f.y + y, f.z, l, w, h, f.yaw);
  const a = Math.atan2(h, w / 2);
  const len = Math.hypot(w / 2, h) + over;
  for (const s of [1, -1]) {
    const mid = len / 2;
    f.put(color, new BoxGeometry(l + over * 2, thick, len), 0, y + h - Math.sin(a) * mid + thick * 0.4, s * Math.cos(a) * mid, s * a);
  }
  f.box(color, 0, y + h - thick * 0.1, 0, l + over * 2 + 0.02, thick * 1.25, 0.09);
}
/** Triangular wall ends under a gable roof. */
export function gableEnds(f: Spot, color: string, y: number, l: number, w: number, h: number): void {
  f.put(color, slab([[-w / 2, 0], [w / 2, 0], [0, h]], l), 0, y, 0, 0, Math.PI / 2);
}
/** Dark timbers over a plaster wall on the +Z side: posts, rails and braces. */
export function framing(f: Spot, z: number, y: number, l: number, h: number, bays: number): void {
  for (let i = 0; i <= bays; i++) f.box(WOOD_DARK, -l / 2 + (l * i) / bays, y, z, 0.045, h, 0.04);
  for (const v of [0, 0.5, 1]) f.box(WOOD_DARK, 0, y + (h - 0.045) * v, z, l, 0.045, 0.04);
}
export function window(f: Spot, x: number, y: number, z: number, w: number, h: number, frame = TRIM, glass = 'glass'): void {
  f.box(frame, x, y - 0.02, z, w + 0.05, h + 0.045, 0.03);
  f.box(glass, x, y, z + 0.008, w, h, 0.03);
  f.box(frame, x, y, z + 0.018, 0.012, h, 0.022);
  f.box(frame, x, y - 0.035, z + 0.015, w + 0.08, 0.02, 0.06);
}
export function plankDoor(f: Spot, x: number, y: number, z: number, w: number, h: number): void {
  f.box(WOOD_DARK, x, y, z, w + 0.06, h + 0.04, 0.03);
  f.box(WOOD, x, y, z + 0.012, w, h, 0.03);
  for (const v of [0.2, 0.75]) f.box('iron', x, y + h * v, z + 0.03, w * 0.92, 0.018, 0.008);
}
/** Long team pennant hanging from a pole. */
export function pennant(f: Spot, x: number, z: number, h: number, style: number): void {
  f.cyl(style === 2 ? 'steel' : WOOD_DARK, x, 0, z, 0.014, 0.02, h, 8);
  f.ball(style === 0 ? WOOD : 'bronze', x, h + 0.02, z, 0.026);
  f.put('cloth', slab([[0, 0], [0.34, 0.02], [0.27, 0.1], [0.35, 0.19], [0, 0.2]], 0.008), x + 0.012, h - 0.23, z, 0, -0.35);
}
/** Banner flat against a wall facing +Z. */
export function banner(f: Spot, x: number, y: number, z: number, w: number, h: number): void {
  f.put('cloth', slab([[-w / 2, 0], [0, -h * 0.16], [w / 2, 0], [w / 2, h], [-w / 2, h]], 0.01), x, y, z);
  f.bar('bronze', [x - w / 2 - 0.02, y + h, z], [x + w / 2 + 0.02, y + h, z], 0.01);
}
/** Log lying along X, bark round it and pale cut ends. */
function log(f: Spot, x: number, y: number, z: number, len: number, r: number, turn = 0): void {
  f.put('log', new CylinderGeometry(r, r * 1.04, len, 12), x, y, z, 0, turn, Math.PI / 2);
  f.put('cut', new CylinderGeometry(r * 0.88, r * 0.88, len + 0.012, 12), x, y, z, 0, turn, Math.PI / 2);
}
/** Pyramid of logs along X. */
function logPile(f: Spot, x: number, z: number, len: number, r: number, base: number, rows: number): void {
  for (let j = 0; j < rows; j++)
    for (let i = 0; i < base - j; i++) {
      const v = hash2(i, j, Math.round(z * 50) + base);
      log(f, x + (v - 0.5) * 0.08, r + j * r * 1.72, z + (i - (base - j - 1) / 2) * r * 2.02, len * (0.94 + v * 0.1), r * (0.9 + v * 0.12));
    }
}
/** Sawn boards stacked on battens. */
export function boards(f: Spot, x: number, z: number, l: number, w: number, layers: number): void {
  for (let j = 0; j < layers; j++) {
    const n = Math.max(3, Math.round(w / 0.085));
    for (let i = 0; i < n; i++) f.box('plank', x + (hash2(i, j, 4) - 0.5) * 0.04, 0.03 + j * 0.044, z - w / 2 + ((i + 0.5) * w) / n, l, 0.03, w / n - 0.008);
    for (const e of [-0.36, 0.36]) f.box(WOOD_DARK, x + e * l, j * 0.044 + (j ? 0.014 : 0), z, 0.03, j ? 0.016 : 0.03, w);
  }
}
function wheel(f: Spot, x: number, y: number, z: number, r: number, ry = 0, rx = 0): void {
  f.put(WOOD_DARK, new TorusGeometry(r, r * 0.13, 6, 20), x, y, z, rx, ry);
  for (let i = 0; i < 4; i++) f.put(WOOD, new BoxGeometry(r * 1.9, r * 0.1, r * 0.1), x, y, z, rx, ry, (i * Math.PI) / 4);
  f.put('iron', new CylinderGeometry(r * 0.17, r * 0.17, r * 0.4, 8).rotateX(Math.PI / 2), x, y, z, rx, ry);
}
/** Square stack with a corbelled head; returns nothing, smoke comes from the renderer. */
export function chimney(f: Spot, color: string, x: number, z: number, w: number, h: number, y = 0): void {
  f.box(color, x, y, z, w * 1.25, h * 0.14, w * 1.25);
  f.box(color, x, y, z, w, h, w);
  f.box(color, x, y + h, z, w * 1.22, 0.05, w * 1.22);
  f.box(DARK, x, y + h + 0.05, z, w * 0.7, 0.012, w * 0.7);
  f.k.smokeAt(f.x + x, y + h + 0.1, f.z + z);
}
export function roundStack(f: Spot, color: string, x: number, z: number, r: number, h: number): void {
  f.cyl(color, x, 0, z, r * 1.35, r * 1.45, 0.16, 16);
  f.cyl(color, x, 0, z, r * 0.78, r * 1.1, h, 16);
  f.cyl(color, x, h - 0.05, z, r * 0.98, r * 0.86, 0.07, 16);
  f.cyl(DARK, x, h + 0.02, z, r * 0.66, r * 0.66, 0.006, 14);
  f.k.smokeAt(f.x + x, h + 0.08, f.z + z);
}
/** Post-and-rail fence between corners. */
function fence(f: Spot, pts: Array<[number, number]>, steel = false): void {
  for (let i = 0; i + 1 < pts.length; i++) {
    const [[x0, z0], [x1, z1]] = [pts[i], pts[i + 1]];
    const n = Math.max(1, Math.round(Math.hypot(x1 - x0, z1 - z0) / 0.36));
    for (let j = 0; j <= n; j++) {
      const t = j / n;
      f.cyl(steel ? 'steel' : WOOD_DARK, x0 + (x1 - x0) * t, 0, z0 + (z1 - z0) * t, 0.022, 0.026, 0.3, 7);
    }
    for (const y of [0.13, 0.24]) f.bar(steel ? 'steel' : WOOD, [x0, y, z0], [x1, y, z1], steel ? 0.01 : 0.017);
  }
}
/** Squared stone blocks, pale and freshly cut. */
function blocks(f: Spot, x: number, z: number, nx: number, nz: number, layers: number, s = 0.17): void {
  for (let j = 0; j < layers; j++)
    for (let i = 0; i < nx - j; i++)
      for (let n = 0; n < Math.max(1, nz - (j > 1 ? 1 : 0)); n++) {
        const v = hash2(i + nx, n + layers, j);
        f.box(v > 0.5 ? 'fresh' : 'slab', x + (i - (nx - j - 1) / 2) * s * 1.32, j * s * 0.82, z + (n - (nz - 1) / 2) * s * 1.08, s * 1.26, s * 0.79, s, (v - 0.5) * 0.1);
      }
}
/** Heap of gold-bearing ore. */
function goldHeap(f: Spot, x: number, y: number, z: number, r: number): void {
  for (let i = 0; i < 13; i++) {
    const a = i * 2.4;
    const d = r * Math.sqrt(i / 13);
    const s = r * (0.2 + hash2(i, 3, 8) * 0.18);
    f.put(i % 3 ? 'gold' : STONE_DARK, new BoxGeometry(s, s * 0.8, s * 0.9), x + Math.cos(a) * d, y + (r - d) * 0.45 + s * 0.3, z + Math.sin(a) * d, a, a * 2, a * 3);
  }
}
export function cart(f: Spot, x: number, z: number, ry: number, load: 'gold' | 'stone', iron = false): void {
  const c = new Spot(f.k, x, z, ry);
  const body = iron ? 'iron' : WOOD;
  c.box(body, 0, 0.11, 0, 0.42, 0.025, 0.25);
  for (const s of [1, -1]) {
    c.put(body, new BoxGeometry(0.44, 0.14, 0.02), 0, 0.2, s * 0.13, s * 0.18);
    c.put(body, new BoxGeometry(0.02, 0.14, 0.27), s * 0.215, 0.2, 0, 0, 0, -s * 0.18);
    if (iron) for (const e of [-0.13, 0.13]) c.put('iron', new CylinderGeometry(0.055, 0.055, 0.02, 12).rotateX(Math.PI / 2), e, 0.06, s * 0.1);
    else wheel(c, -0.03, 0.12, s * 0.17, 0.115);
  }
  if (!iron) for (const s of [1, -1]) c.bar(WOOD_DARK, [0.2, 0.14, s * 0.1], [0.5, 0.05, s * 0.1], 0.013);
  if (load === 'gold') goldHeap(c, 0, 0.2, 0, 0.17);
  else blocks(c, 0, 0, 2, 1, 1, 0.13);
}
function rails(f: Spot, x0: number, x1: number, z: number): void {
  for (const s of [-0.09, 0.09]) f.box('iron', (x0 + x1) / 2, 0.02, z + s, x1 - x0, 0.022, 0.018);
  for (let x = x0 + 0.06; x < x1; x += 0.14) f.box(WOOD_DARK, x, 0, z, 0.05, 0.022, 0.3);
}
/** Corrugated roller door facing +Z. */
function rollerDoor(f: Spot, x: number, z: number, w: number, h: number): void {
  f.box('iron', x, 0, z, w + 0.07, h + 0.05, 0.03);
  for (let y = 0; y < h - 0.02; y += 0.05) f.box('steel', x, y, z + 0.018, w, 0.036, 0.018);
}
/** Glowing strip or ring for the last era. */
export function glowRing(f: Spot, x: number, y: number, z: number, r: number, t = 0.022, rx = Math.PI / 2, ry = 0): void {
  f.put('glow', new TorusGeometry(r, t, 8, 40), x, y, z, rx, ry);
}
/** Doric column on a square foot. */
export function column(f: Spot, color: string, x: number, y: number, z: number, h: number, r: number): void {
  f.box(color, x, y, z, r * 2.7, 0.03, r * 2.7);
  f.cyl(color, x, y + 0.03, z, r * 0.84, r, h - 0.08, 14);
  f.cyl(color, x, y + h - 0.055, z, r * 1.25, r * 0.86, 0.025, 14);
  f.box(color, x, y + h - 0.03, z, r * 2.7, 0.03, r * 2.7);
}
export function dome(f: Spot, color: string, x: number, y: number, z: number, r: number, squash = 1, seg = 28): void {
  const pts: Vector2[] = [];
  for (let i = 0; i <= 10; i++) pts.push(new Vector2(Math.max(0.001, Math.cos((i / 10) * (Math.PI / 2)) * r), Math.sin((i / 10) * (Math.PI / 2)) * r * squash));
  f.put(color, new LatheGeometry(pts, seg), x, y, z);
}
export function steps(f: Spot, color: string, l: number, w: number, n: number, rise: number, run: number): number {
  for (let i = 0; i < n; i++) f.box(color, 0, i * rise, 0, l - i * run * 2, rise, w - i * run * 2);
  return n * rise;
}
/** Flat roof with a raised rim and vents. */
export function flatRoof(f: Spot, y: number, l: number, w: number, rim = CONCRETE): void {
  f.box('concreteDark', 0, y, 0, l, 0.03, w);
  for (const s of [1, -1]) {
    f.box(rim, 0, y, s * (w / 2 - 0.025), l, 0.085, 0.05);
    f.box(rim, s * (l / 2 - 0.025), y, 0, 0.05, 0.085, w);
  }
}
/** Lattice tower or gantry leg pair joined by cross bars. */
function lattice(f: Spot, color: string, x: number, z: number, y: number, h: number, w: number, taper = 0.4, n = 5): void {
  const at = (t: number, sx: number, sz: number): [number, number, number] => {
    const r = (w / 2) * (1 - t * (1 - taper));
    return [x + sx * r, y + h * t, z + sz * r];
  };
  const c: Array<[number, number]> = [[1, 1], [1, -1], [-1, -1], [-1, 1]];
  for (let i = 0; i < 4; i++) {
    const [a, b] = [c[i], c[(i + 1) % 4]];
    f.bar(color, at(0, ...a), at(1, ...a), 0.018);
    for (let j = 0; j < n; j++) {
      f.bar(color, at(j / n, ...a), at((j + 1) / n, ...b), 0.009, 5);
      f.bar(color, at((j + 1) / n, ...a), at((j + 1) / n, ...b), 0.01, 5);
    }
  }
}

// ---------------------------------------------------------------- lumber yard

function lumberyard(k: WorksKit, era: number, props: Prop[]): number {
  const f = new Spot(k);
  const style = eraStyle(era);
  if (era <= 4) {
    // An open saw shed at the back, logs waiting on one side and sawn boards on the other.
    const shed = new Spot(k, -0.05, -0.45);
    const l = era ? 1.55 : 1.25;
    const w = 0.85;
    const wall = era ? 0.62 : 0.52;
    for (const x of [-1, 0, 1]) for (const z of [-1, 1]) {
      const [px, pz] = [(x * (l - 0.1)) / 2, (z * (w - 0.1)) / 2];
      if (style === 1) shed.box(STONE, px, 0, pz, 0.12, 0.1, 0.12);
      if (era) shed.box(WOOD_DARK, px, 0, pz, 0.07, wall, 0.07);
      else shed.cyl('log', px, 0, pz, 0.03, 0.045, wall, 8);
      if (x && era) shed.bar(WOOD_DARK, [px, wall - 0.2, pz], [px - x * 0.2, wall, pz], 0.02);
    }
    for (const z of [-1, 1]) shed.box(WOOD_DARK, 0, wall - 0.05, (z * (w - 0.1)) / 2, l, 0.06, 0.06);
    gableRoof(shed, 'roof', wall, l, w, era ? 0.4 : 0.34, era ? 0.05 : 0.09);
    if (style === 1) {
      shed.box(PLASTER, 0, 0, -w / 2 + 0.06, l - 0.12, wall, 0.05);
      shed.box(PLASTER, -l / 2 + 0.06, 0, 0, 0.05, wall, w - 0.12);
    } else for (let i = 0; i < 10; i++) shed.box(i % 2 ? WOOD : WOOD_DARK, -l / 2 + 0.09 + (i * (l - 0.18)) / 9, 0, -w / 2 + 0.05, (l - 0.18) / 9 - 0.012, wall * (0.88 + hash2(i, 1, 1) * 0.1), 0.03);
    // A log up on trestles with the saw halfway through it.
    if (era) {
      for (const x of [-0.42, 0.42]) for (const s of [1, -1]) shed.bar(WOOD, [x, 0, 0.12 + s * 0.13], [x, 0.3, 0.12 - s * 0.05], 0.02);
      log(shed, 0, 0.32, 0.12, 1.15, 0.075);
      shed.put('steel', slab([[-0.02, -0.17], [0.02, -0.17], [0.035, 0.3], [-0.035, 0.3]], 0.008), 0.1, 0.3, 0.12, 0, Math.PI / 2);
      shed.bar(WOOD_DARK, [0.1, 0.6, 0.02], [0.1, 0.6, 0.22], 0.016);
    } else {
      props.push(['ph/tree_stump_01', 0.05, 0, 0.12, 0.34, 0.4]);
      f.bar(WOOD_DARK, [0.05, 0.22, 0.12], [0.24, 0.42, 0.2], 0.014);
      f.box(STONE_DARK, 0.05, 0.2, 0.11, 0.04, 0.05, 0.12, 0.4);
    }
    logPile(f, -0.42, 0.55, 0.85, era ? 0.092 : 0.078, 4, 3);
    if (era) {
      boards(f, 0.5, 0.62, 0.72, 0.34, era >= 3 ? 7 : 5);
      boards(f, 0.55, 0.22, 0.6, 0.22, 3);
    } else logPile(f, 0.52, 0.62, 0.55, 0.055, 4, 2);
    if (style === 1) {
      // Gin-pole crane for the big trunks.
      for (const s of [-0.16, 0.16]) f.bar(WOOD_DARK, [0.92, 0, -0.62 + s], [0.72, 1.12, -0.3], 0.024);
      f.bar(WOOD_DARK, [0.72, 1.1, -0.3], [0.42, 1.18, 0.1], 0.02);
      f.bar('straw', [0.44, 1.17, 0.08], [0.44, 0.5, 0.08], 0.007);
      log(f, 0.44, 0.45, 0.08, 0.5, 0.055, 0.3);
    }
    pennant(f, -0.92, 0.92, era ? 0.95 : 0.8, style);
    return era ? 1.1 : 0.95;
  }
  const hall = new Spot(k, -0.18, -0.42);
  const nuclear = era >= 7;
  if (era === 5) {
    hall.box('brick', 0, 0, 0, 1.4, 0.68, 0.95);
    hall.box(TRIM, 0, 0.66, 0, 1.44, 0.035, 0.99);
    gableEnds(hall, 'brick', 0.69, 1.36, 0.95, 0.36);
    gableRoof(hall, 'roof', 0.69, 1.4, 0.95, 0.36, 0.045, 0.07);
    for (const x of [-0.5, -0.17]) window(hall, x, 0.24, 0.48, 0.18, 0.26);
    const end = new Spot(k, 0.52, -0.42, Math.PI / 2);
    window(end, -0.24, 0.24, 0, 0.15, 0.26);
    roundStack(f, 'brick', -0.72, -0.78, 0.13, 1.75);
  } else {
    const wall = nuclear ? WHITE : CONCRETE;
    hall.box(wall, 0, 0, 0, 1.4, 0.3, 0.95);
    hall.box(nuclear ? wall : 'steel', 0, 0.3, 0, 1.38, 0.42, 0.93);
    for (let x = -0.66; x < 0.68; x += 0.06) hall.box(nuclear ? 'steel' : 'sheet', x, 0.3, 0.47, 0.022, 0.42, 0.012);
    gableRoof(hall, 'roof', 0.7, 1.38, 0.95, 0.18, 0.045, 0.06);
    gableEnds(hall, nuclear ? wall : 'steel', 0.7, 1.36, 0.93, 0.17);
    for (const x of [-0.45, 0, 0.45]) hall.box(nuclear ? 'glow' : 'iron', x, 0.86, 0, 0.12, 0.09, 0.12);
    hall.box('pane', -0.35, 0.44, 0.475, 0.5, 0.14, 0.02);
  }
  // The great blade in its bay, a trunk riding the carriage into it.
  hall.box(DARK, 0.34, 0, 0.475, 0.5, 0.5, 0.02);
  rails(f, -0.85, 0.95, 0.34);
  for (const x of [-0.35, 0.05, 0.45]) f.box('iron', x, 0.045, 0.34, 0.06, 0.09, 0.24);
  log(f, 0.0, 0.215, 0.34, 1.15, 0.085);
  if (nuclear) {
    glowRing(f, 0.18, 0.24, 0.34, 0.24, 0.016, 0, Math.PI / 2);
    f.put('steel', new TorusGeometry(0.28, 0.03, 8, 28), 0.18, 0.24, 0.34, 0, Math.PI / 2);
  } else {
    f.put('steel', new CylinderGeometry(0.27, 0.27, 0.014, 28), 0.18, 0.27, 0.3, 0, 0, Math.PI / 2);
    for (let i = 0; i < 18; i++) f.put('steel', new BoxGeometry(0.014, 0.05, 0.035), 0.18, 0.27 + Math.cos((i / 18) * TAU) * 0.27, 0.3 + Math.sin((i / 18) * TAU) * 0.27, (i / 18) * TAU);
    f.box('yellow', 0.18, 0, 0.3, 0.1, 0.1, 0.2);
  }
  logPile(f, -0.5, 0.76, 0.75, 0.082, 4, 3);
  boards(f, 0.32, 0.78, 0.62, 0.3, 8);
  if (era === 6) {
    // Packs wrapped for the lorry.
    f.box('yellow', 0.32, 0.38, 0.78, 0.04, 0.012, 0.32);
    // Travelling gantry over the stacks.
    for (const x of [-0.92, 0.72]) f.bar('yellow', [x, 0, 0.98], [x, 0.85, 0.76], 0.022), f.bar('yellow', [x, 0, 0.54], [x, 0.85, 0.76], 0.022);
    f.box('yellow', -0.1, 0.84, 0.76, 1.75, 0.06, 0.06);
    f.box('iron', -0.42, 0.74, 0.76, 0.14, 0.1, 0.14);
    f.bar('iron', [-0.42, 0.74, 0.76], [-0.42, 0.52, 0.76], 0.008);
  }
  boards(f, 0.8, -0.35, 0.26, 0.6, 7);
  pennant(f, -0.92, 0.92, 1.05, style);
  return era === 5 ? 1.35 : 1.0;
}

// ---------------------------------------------------------------- quarry

function quarry(k: WorksKit, era: number, props: Prop[]): number {
  const f = new Spot(k);
  const style = eraStyle(era);
  // The working face: benches of pale rock cut back into a knoll, rubble round its foot.
  for (let j = 0; j < 4; j++) {
    const n = 5 - j;
    for (let i = 0; i < n; i++) {
      const v = hash2(i, j, 31);
      f.box(v > 0.45 ? STONE : 'rubble', -0.68 + (i - (n - 1) / 2) * 0.06 + i * 0.24 - j * 0.06, 0, -0.86 + j * 0.03 + v * 0.05, 0.27, 0.26 + j * 0.2 + v * 0.08, 0.34, (v - 0.5) * 0.16);
      if (i < n - 1) f.box(v > 0.6 ? 'rubble' : STONE, -0.88 + j * 0.03 + v * 0.05, 0, -0.58 + i * 0.25 - j * 0.07, 0.32, 0.24 + j * 0.18 + v * 0.1, 0.28, (v - 0.5) * 0.2);
    }
  }
  f.box('earth', 0, 0, 0, 1.7, 0.012, 1.7, 0.2);
  props.push(['ph/namaqualand_boulder_03', -0.62, 0.2, -0.66, 0.8, 1.1], ['ph/rock_07', 0.42, 0, -0.86, 0.36, 0.5], ['ph/rock_09', -0.88, 0, 0.38, 0.34, 2.1]);
  // Veins of gold in the cut.
  for (let i = 0; i < 9; i++) f.put('gold', new BoxGeometry(0.05, 0.035, 0.03), -0.55 + hash2(i, 1, 6) * 0.8, 0.1 + hash2(i, 2, 6) * 0.22, -0.66 + hash2(i, 3, 6) * 0.03, i, i * 2, 0);
  if (era === 0) {
    blocks(f, 0.45, 0.6, 3, 2, 2, 0.15);
    goldHeap(f, -0.35, 0, 0.62, 0.22);
    // Hide awning, antler picks and wedges.
    for (const [x, z, h] of [[-0.75, 0.05, 0.62], [-0.05, 0.05, 0.62], [-0.75, -0.42, 0.78], [-0.05, -0.42, 0.78]]) f.bar('log', [x, 0, z], [x, h, z], 0.024);
    f.put('hide', new BoxGeometry(0.84, 0.016, 0.62), -0.4, 0.71, -0.18, 0.34);
    for (const x of [0.1, 0.22]) {
      f.bar(WOOD, [x, 0, 0.24], [x + 0.03, 0.42, 0.1], 0.013);
      f.bar(TRIM, [x - 0.07, 0.36, 0.1], [x + 0.13, 0.43, 0.13], 0.012);
    }
    pennant(f, -0.92, 0.92, 0.8, 0);
    return 0.9;
  }
  if (era <= 4) {
    // Treadwheel crane lifting a block out of the cut.
    const c = new Spot(k, 0.28, -0.32, -0.5);
    c.box(WOOD_DARK, 0, 0, 0, 0.62, 0.06, 0.08);
    c.box(WOOD_DARK, 0, 0, 0, 0.08, 0.06, 0.62);
    c.box(WOOD_DARK, 0, 0.05, 0, 0.09, 1.15, 0.09);
    for (const [x, z] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) c.bar(WOOD_DARK, [x * 0.28, 0.05, z * 0.28], [0, 0.62, 0], 0.022);
    c.bar(WOOD, [-0.34, 0.98, 0], [0.72, 1.36, 0], 0.034);
    c.bar(WOOD_DARK, [0, 0.72, 0], [0.4, 1.23, 0], 0.024);
    c.bar('straw', [0.7, 1.36, 0], [0.7, 0.56, 0], 0.008);
    c.bar('straw', [0.7, 1.36, 0], [-0.28, 0.62, 0.1], 0.006);
    c.box(TRIM, 0.7, 0.36, 0, 0.24, 0.17, 0.18);
    for (const z of [0.09, 0.23]) {
      c.put(WOOD, new TorusGeometry(0.27, 0.022, 6, 24), -0.27, 0.42, z);
      for (let i = 0; i < 4; i++) c.put(WOOD, new BoxGeometry(0.52, 0.024, 0.024), -0.27, 0.42, z, 0, 0, (i * Math.PI) / 4);
    }
    for (let i = 0; i < 14; i++) c.put(WOOD_DARK, new BoxGeometry(0.1, 0.014, 0.15), -0.27 + Math.cos((i / 14) * TAU) * 0.26, 0.42 + Math.sin((i / 14) * TAU) * 0.26, 0.16, 0, 0, (i / 14) * TAU + Math.PI / 2);
    // Masons' lodge.
    const l = new Spot(k, -0.5, 0.52);
    if (style === 1) {
      l.box(STONE, 0, 0, 0, 0.72, 0.42, 0.52);
      gableEnds(l, PLASTER, 0.42, 0.7, 0.52, 0.28);
      plankDoor(l, 0.16, 0, 0.265, 0.17, 0.33);
      window(l, -0.17, 0.17, 0.265, 0.13, 0.14);
    } else {
      l.box(MUD, 0, 0, 0, 0.7, 0.4, 0.5);
      gableEnds(l, WOOD, 0.4, 0.68, 0.5, 0.26);
      l.box(DARK, 0.14, 0, 0.255, 0.18, 0.32, 0.012);
      for (const x of [-0.33, 0.33]) l.box(WOOD_DARK, x, 0, 0.25, 0.05, 0.4, 0.05);
    }
    gableRoof(l, 'roof', 0.42, 0.72, 0.52, 0.28, style ? 0.04 : 0.075, 0.07);
    blocks(f, 0.42, 0.72, 4, 2, era >= 3 ? 3 : 2, 0.15);
    cart(f, 0.72, 0.18, -0.9, 'gold');
    pennant(f, -0.92, 0.92, 0.95, style);
    return 1.35;
  }
  // Headframe over the shaft, with winding wheels.
  const nuclear = era >= 7;
  const beam = era === 5 ? WOOD_DARK : nuclear ? WHITE : 'yellow';
  const h = new Spot(k, 0.05, -0.28);
  if (nuclear) {
    // A core drill hanging in a ring of light.
    for (const [x, z] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) {
      h.bar(WHITE, [x * 0.46, 0, z * 0.46], [x * 0.2, 1.25, z * 0.2], 0.04, 8);
      h.box('steel', x * 0.46, 0, z * 0.46, 0.18, 0.06, 0.18);
    }
    h.cyl(WHITE, 0, 1.2, 0, 0.24, 0.32, 0.22, 20);
    h.cyl('steel', 0, 0.12, 0, 0.13, 0.03, 1.1, 14);
    for (let i = 0; i < 9; i++) h.put('iron', new TorusGeometry(0.05 + i * 0.011, 0.014, 6, 16), 0, 0.2 + i * 0.1, 0, Math.PI / 2 + 0.2);
    for (const y of [0.05, 0.55, 0.95]) glowRing(h, 0, y, 0, 0.36 - y * 0.14);
    h.ball('glow', 0, 1.46, 0, 0.07);
  } else {
    for (const s of [1, -1]) {
      h.bar(beam, [-0.2, 0, s * 0.24], [0, 1.45, s * 0.12], 0.032);
      h.bar(beam, [0.2, 0, s * 0.24], [0, 1.45, s * 0.12], 0.032);
      h.bar(beam, [0.78, 0, s * 0.2], [0.04, 1.4, s * 0.12], 0.032);
      for (const t of [0.3, 0.6]) h.bar(beam, [-0.2 * (1 - t), 1.45 * t, s * (0.24 - 0.12 * t)], [0.78 - 0.74 * t, 1.42 * t, s * (0.2 - 0.08 * t)], 0.018);
    }
    for (const t of [0.35, 0.7, 1]) h.bar(beam, [0, 1.45 * t, -0.24 + 0.12 * t], [0, 1.45 * t, 0.24 - 0.12 * t], 0.02);
    h.put('iron', new TorusGeometry(0.2, 0.022, 8, 28), 0, 1.52, 0);
    for (let i = 0; i < 4; i++) h.put('iron', new BoxGeometry(0.38, 0.014, 0.014), 0, 1.52, 0, 0, 0, (i * Math.PI) / 4);
    h.bar('iron', [-0.19, 1.5, 0], [-0.1, 0.05, 0], 0.007);
    h.bar('iron', [0.14, 1.66, 0], [0.86, 0.35, 0.05], 0.007);
    h.box(DARK, -0.05, 0.012, 0, 0.34, 0.02, 0.34);
    h.box(era === 5 ? 'brick' : CONCRETE, -0.05, 0, 0, 0.44, 0.022, 0.44);
  }
  // Winding house.
  const w = new Spot(k, 0.7, -0.28);
  if (era === 5) {
    w.box('brick', 0, 0, 0, 0.5, 0.5, 0.62);
    const g = new Spot(k, 0.7, -0.28, Math.PI / 2);
    gableEnds(g, 'brick', 0.5, 0.6, 0.5, 0.2);
    gableRoof(g, 'roof', 0.5, 0.62, 0.5, 0.2, 0.04, 0.05);
    window(w, 0, 0.17, 0.315, 0.16, 0.2);
    roundStack(f, 'brick', 0.82, -0.78, 0.09, 1.4);
  } else {
    w.box(nuclear ? WHITE : CONCRETE, 0, 0, 0, 0.48, 0.44, 0.6);
    const g = new Spot(k, 0.7, -0.28, 0, 0);
    flatRoof(g, 0.44, 0.5, 0.62, nuclear ? WHITE : 'cloth');
    w.box(nuclear ? 'glow' : 'pane', 0, 0.22, 0.302, 0.34, nuclear ? 0.04 : 0.12, 0.012);
  }
  // Rails out to the tip; a hopper and conveyor once there is power for them.
  rails(f, -0.6, 0.95, 0.42);
  cart(f, -0.18, 0.42, 0, 'gold', true);
  cart(f, 0.36, 0.42, 0, 'stone', true);
  if (era >= 6) {
    const c = nuclear ? WHITE : 'steel';
    for (const [x, z] of [[-0.86, 0.5], [-0.5, 0.5], [-0.86, 0.86], [-0.5, 0.86]]) f.bar(c, [x, 0, z], [x, 0.42, z], 0.02);
    f.put(c, new CylinderGeometry(0.27, 0.1, 0.24, 4, 1).rotateY(Math.PI / 4), -0.68, 0.42, 0.68);
    f.cyl('sheet', -0.68, 0.54, 0.68, 0.2, 0.27, 0.22, 20);
    f.put('iron', new BoxGeometry(1.0, 0.035, 0.14), -0.22, 0.42, 0.74, 0, 0, -0.62);
    f.put(nuclear ? 'glow' : 'yellow', new BoxGeometry(1.02, 0.02, 0.02), -0.22, 0.45, 0.82, 0, 0, -0.62);
    goldHeap(f, 0.28, 0, 0.78, 0.18);
  } else goldHeap(f, -0.62, 0, 0.75, 0.22);
  blocks(f, 0.66, 0.78, 2, 2, 2, 0.15);
  pennant(f, -0.92, 0.92, 1.0, style);
  return 1.55;
}

// ---------------------------------------------------------------- stables

/** The first motor pool: armoured cars drawn up where the paddock was, a fuel pump, drums and spare tyres. */
function motorYard(f: Spot, props: Prop[]): void {
  f.box('tarmac', 0.42, 0, 0.62, 1.95, 0.018, 1.55);
  for (const x of [0.02, 0.72]) f.box(PLASTER, x, 0.018, 0.75, 0.02, 0.006, 0.8);
  props.push(['proc/armouredcar', -0.24, 0.02, 0.72, 0.9, 0], ['proc/armouredcar', 0.38, 0.02, 0.72, 0.9, 0]);
  f.box('iron', 1.12, 0, 0.25, 0.16, 0.42, 0.13);
  f.box('yellow', 1.12, 0.42, 0.25, 0.18, 0.05, 0.15);
  f.cyl('bronze', 1.12, 0.47, 0.25, 0.05, 0.05, 0.08, 14);
  for (const [x, z] of [[1.08, 1.18], [1.26, 1.12], [1.2, 0.95]]) f.cyl('iron', x, 0, z, 0.085, 0.085, 0.23, 16);
  for (let i = 0; i < 3; i++) f.put(DARK, new TorusGeometry(0.085, 0.036, 8, 20), 1.22, 0.04 + i * 0.07, 0.62, Math.PI / 2);
}

function stable(k: WorksKit, era: number, props: Prop[]): number {
  const f = new Spot(k);
  const style = eraStyle(era);
  if (era <= 5) {
    // A long range of stalls along the back, a wing on the left, and a yard with a paddock.
    const L = 2.75;
    const W = 1.05;
    const wall = era <= 1 ? 0.62 : era <= 4 ? 0.7 : 0.82;
    const roofH = era === 5 ? 0.38 : era >= 3 ? 0.58 : 0.5;
    const main = new Spot(k, 0, -0.88);
    const skin = era === 5 ? 'brick' : era >= 3 ? PLASTER : era === 2 ? STONE : MUD;
    main.box(era === 5 ? 'brick' : STONE, 0, 0, 0, L + 0.05, 0.1, W + 0.05);
    main.box(skin, 0, 0, -0.05, L, wall, W - 0.1);
    gableEnds(main, era === 5 ? 'brick' : era >= 3 ? PLASTER : WOOD, wall, L - 0.02, W, roofH);
    gableRoof(main, 'roof', wall, L, W, roofH, era <= 2 ? 0.09 : 0.05, 0.11);
    const z = W / 2 - 0.1;
    const bays = 5;
    for (let i = 0; i < bays; i++) {
      const x = -L / 2 + ((i + 0.5) * L) / bays;
      const w = L / bays - 0.14;
      if (era === 5) {
        archway(main, TRIM, x, 0.0, z, w + 0.06, 0.66, 0.05);
        archway(main, DARK, x, 0, z + 0.02, w - 0.02, 0.61, 0.04);
      } else main.box(DARK, x, 0.05, z - 0.02, w, wall - 0.13, 0.05);
      if (era === 5) {
        // The stalls have become garages: shutters down on some, cars out of the others.
        if (i % 2 === 0) rollerDoor(main, x, z + 0.045, w - 0.08, 0.5);
        continue;
      }
      // Stable half-doors, with cross braces.
      main.box(WOOD, x, 0.02, z + 0.06, w - 0.02, 0.27, 0.03);
      main.bar(WOOD_DARK, [x - w / 2 + 0.03, 0.05, z + 0.08], [x + w / 2 - 0.03, 0.27, z + 0.08], 0.013);
      main.box(WOOD_DARK, x, 0.28, z + 0.065, w, 0.025, 0.04);
      main.box('straw', x, 0.04, z - 0.0, w - 0.05, 0.05, 0.05);
    }
    for (let i = 0; i <= bays; i++) if (era < 5) main.box(WOOD_DARK, -L / 2 + (i * L) / bays, 0, z + 0.05, 0.075, wall, 0.075);
    main.box(era === 5 ? TRIM : WOOD_DARK, 0, wall - 0.055, z + 0.06, L + 0.04, 0.06, 0.08);
    const end = new Spot(k, L / 2, -0.88, Math.PI / 2);
    if (era >= 3 && era <= 4) framing(end, 0, 0.1, W - 0.1, wall - 0.1, 3);
    if (era < 5) {
      // Hayloft door in the gable, a load of hay going up.
      end.box(DARK, 0, wall + 0.06, 0.0, 0.22, 0.24, 0.03);
      end.box('straw', 0, wall + 0.06, 0.012, 0.18, 0.11, 0.05);
      end.bar(WOOD_DARK, [0, wall + roofH * 0.8, -0.05], [0, wall + roofH * 0.8, 0.26], 0.022);
    }
    if (era >= 3) {
      // Dormers, and a clock turret on the depot.
      for (const x of era === 5 ? [-0.85, 0.85] : [-0.8, 0, 0.8]) {
        const d = new Spot(k, x, -0.55, Math.PI / 2);
        d.box(skin, 0, wall + 0.06, 0, 0.36, 0.22, 0.26);
        gableEnds(d, skin, wall + 0.28, 0.36, 0.26, 0.13);
        gableRoof(d, 'roof', wall + 0.28, 0.36, 0.26, 0.13, 0.03, 0.05);
        window(new Spot(k, x, -0.365), 0, wall + 0.1, 0, 0.11, 0.13);
      }
      const t = new Spot(k, 0, -0.88);
      const y = wall + roofH - 0.05;
      if (era >= 4) {
        t.box(era === 5 ? 'brick' : WOOD, 0, y, 0, 0.3, 0.26, 0.3);
        t.box(TRIM, 0, y + 0.26, 0, 0.36, 0.035, 0.36);
        t.put(TRIM, new CylinderGeometry(0.095, 0.095, 0.02, 20).rotateX(Math.PI / 2), 0, y + 0.14, 0.155);
        dome(t, 'copper', 0, y + 0.29, 0, 0.17, 1.1, 8);
        t.cyl('bronze', 0, y + 0.46, 0, 0.005, 0.014, 0.16, 6);
      }
    }
    // Tack room wing.
    const wing = new Spot(k, -1.0, 0.3, Math.PI / 2);
    wing.box(STONE, 0, 0, 0, 1.0, 0.1, 0.74);
    wing.box(skin, 0, 0, 0, 0.96, wall - 0.1, 0.7);
    gableEnds(wing, era === 5 ? 'brick' : era >= 3 ? PLASTER : WOOD, wall - 0.1, 0.95, 0.7, 0.36);
    gableRoof(wing, 'roof', wall - 0.1, 0.96, 0.7, 0.36, era <= 2 ? 0.08 : 0.045, 0.08);
    const front = new Spot(k, -1.0, 0.78);
    plankDoor(front, 0.1, 0, 0.005, 0.2, 0.4);
    if (era >= 2) window(front, -0.2, 0.2, 0.005, 0.12, 0.15);
    if (era >= 3 && era <= 4) framing(new Spot(k, -0.645, 0.3, Math.PI / 2), 0, 0.1, 0.94, wall - 0.2, 4);
    if (era === 5) {
      motorYard(f, props);
      pennant(f, -0.55, 1.36, 1.15, style);
      return wall + roofH + 0.35;
    }
    // Horseshoe over the yard side.
    const shoe = new TorusGeometry(0.1, 0.022, 8, 20, Math.PI * 1.5).rotateZ(-Math.PI / 4);
    main.put(era >= 2 ? 'iron' : 'bronze', shoe, 1.1, wall + 0.08, z + 0.09);
    // Paddock, trough, hay.
    fence(f, [[-0.5, 1.38], [1.38, 1.38], [1.38, 0.05]]);
    fence(f, [[-0.5, 1.38], [-0.5, 1.0]]);
    f.box(style ? STONE : WOOD, 0.05, 0, 1.12, 0.5, 0.15, 0.2);
    f.box('water', 0.05, 0.13, 1.12, 0.43, 0.026, 0.13);
    for (const [x, zz, r] of [[1.12, 0.0, 0.17], [1.2, 0.24, 0.13]]) f.put('straw', new CylinderGeometry(r, r, 0.24, 14), x, r, zz, 0, 0.5, Math.PI / 2);
    props.push(['real/horse-bay', 0.75, 0, 0.55, 0.82, 0.7], ['real/horse-grey', 0.1, 0, 0.35, 0.8, 2.4]);
    if (era >= 2) props.push(['real/horse-chestnut', 0.95, 0, 1.02, 0.8, -1.7]);
    pennant(f, -0.55, 1.36, 1.15, style);
    if (style === 1) banner(front, 0.1, 0.5, 0.05, 0.16, 0.26);
    return wall + roofH + (era >= 4 ? 0.35 : 0.1);
  }
  // Garage bays with the vehicles drawn up in the yard.
  const nuclear = era >= 7;
  const skin = nuclear ? WHITE : CONCRETE;
  const hall = new Spot(k, 0, -0.8);
  hall.box(skin, 0, 0, 0, 2.8, 0.86, 1.2);
  hall.box('cloth', 0, 0.76, 0.0, 2.84, 0.07, 1.24);
  flatRoof(hall, 0.86, 2.8, 1.2, skin);
  for (let i = 0; i < 4; i++) {
    const x = -1.02 + i * 0.68;
    if (nuclear) {
      hall.box(DARK, x, 0, 0.6, 0.56, 0.58, 0.03);
      hall.box('glow', x, 0.6, 0.61, 0.56, 0.025, 0.03);
      hall.box('pane', x, 0.03, 0.612, 0.5, 0.36, 0.02);
    } else if (i === 1) hall.box(DARK, x, 0, 0.6, 0.56, 0.58, 0.03);
    else rollerDoor(hall, x, 0.605, 0.54, 0.56);
    hall.box(nuclear ? 'steel' : 'yellow', x + 0.34, 0, 0.64, 0.04, 0.3, 0.04);
  }
  for (const x of [-0.9, 0.2]) {
    hall.box('steel', x, 0.89, -0.15, 0.34, 0.14, 0.26);
    hall.cyl('iron', x, 1.03, -0.15, 0.09, 0.09, 0.02, 16);
  }
  // Control room.
  const r = new Spot(k, 1.0, -0.95);
  r.box(skin, 0, 0.88, 0, 0.6, 0.36, 0.6);
  r.box('pane', 0, 1.0, 0, 0.62, 0.15, 0.62);
  r.box('cloth', 0, 1.2, 0, 0.64, 0.04, 0.64);
  r.box('concreteDark', 0, 1.24, 0, 0.7, 0.05, 0.7);
  r.bar('steel', [0.2, 1.25, -0.2], [0.2, 1.75, -0.2], 0.01);
  f.box('tarmac', 0, 0, 0.55, 2.85, 0.018, 1.75);
  if (nuclear) {
    for (const [x, z] of [[-0.75, 0.72], [0.15, 0.72], [1.0, 0.72]]) {
      f.cyl('steel', x, 0.015, z, 0.34, 0.38, 0.05, 28);
      glowRing(f, x, 0.07, z, 0.28, 0.014);
    }
    props.push(['proc/skimmer', -0.75, 0.16, 0.72, 0.82, 0.2 + Math.PI / 2], ['proc/skimmer', 1.0, 0.16, 0.72, 0.82, -0.3 + Math.PI / 2]);
  } else {
    for (const x of [-1.2, -0.6, 0, 0.6]) f.box(PLASTER, x, 0.018, 0.75, 0.02, 0.006, 0.8);
    props.push(['proc/scoutcar', -0.9, 0.02, 0.72, 0.86, 0], ['proc/scoutcar', -0.3, 0.02, 0.72, 0.86, 0], ['proc/rockettruck', 0.32, 0.02, 0.7, 1.0, 0]);
    // Fuel point.
    f.put('steel', new CylinderGeometry(0.17, 0.17, 0.56, 18), 1.12, 0.3, 0.95, Math.PI / 2);
    for (const z of [0.76, 1.14]) f.box('iron', 1.12, 0, z, 0.26, 0.16, 0.05);
    f.box('yellow', 0.86, 0, 0.6, 0.12, 0.3, 0.1);
    f.box('pane', 0.86, 0.19, 0.605, 0.08, 0.06, 0.1);
  }
  pennant(f, -1.4, 1.4, 1.2, 2);
  return 1.3;
}

// ---------------------------------------------------------------- siege workshop

function workshop(k: WorksKit, era: number, props: Prop[]): number {
  const f = new Spot(k);
  const style = eraStyle(era);
  if (era <= 4) {
    const stone = era >= 3;
    // Tall framing hall with a doorway an engine can roll through, gable to the yard.
    const L = 1.75;
    const W = 1.5;
    const wall = stone ? 0.98 : 0.85;
    const roofH = stone ? 0.75 : 0.6;
    const cx = -0.62;
    const cz = -0.5;
    const h = new Spot(k, cx, cz, Math.PI / 2);
    h.box(STONE, 0, 0, 0, L, stone ? 0.36 : 0.14, W);
    h.box(stone ? PLASTER : WOOD, 0, 0, 0, L - 0.05, wall, W - 0.05);
    gableEnds(h, stone ? PLASTER : WOOD_DARK, wall, L - 0.06, W, roofH);
    gableRoof(h, 'roof', wall, L, W, roofH, stone ? 0.055 : 0.1, 0.12);
    const front = new Spot(k, cx, cz + L / 2);
    const side = new Spot(k, cx + W / 2, cz, Math.PI / 2);
    front.box(DARK, 0, 0, -0.03, 0.78, 0.84, 0.05);
    for (const s of [1, -1]) {
      // Doors folded back against the wall.
      front.put(WOOD, new BoxGeometry(0.4, 0.8, 0.035), s * 0.56, 0.42, 0.06, 0, s * 0.28);
      front.put('iron', new BoxGeometry(0.36, 0.025, 0.045), s * 0.56, 0.2, 0.06, 0, s * 0.28);
      front.put('iron', new BoxGeometry(0.36, 0.025, 0.045), s * 0.56, 0.62, 0.06, 0, s * 0.28);
      front.box(WOOD_DARK, s * 0.41, 0, 0.01, 0.07, 0.88, 0.07);
      front.bar(WOOD_DARK, [s * 0.7, wall, 0.0], [0, wall + roofH - 0.08, 0.0], 0.028);
    }
    front.box(WOOD_DARK, 0, 0.84, 0.01, 0.98, 0.08, 0.08);
    front.box(WOOD_DARK, 0, wall - 0.03, 0, W, 0.06, 0.06);
    window(front, 0, wall + 0.16, 0.0, 0.2, 0.2, stone ? TRIM : WOOD_DARK);
    if (stone) {
      framing(side, 0, 0.36, L - 0.1, wall - 0.36, 6);
      for (const x of [-0.55, 0.0]) window(side, x, 0.5, 0.012, 0.18, 0.2);
      banner(front, 0, wall + 0.42, 0.06, 0.16, 0.2);
    } else for (let i = 0; i < 9; i++) side.box(WOOD_DARK, -L / 2 + 0.1 + (i * (L - 0.2)) / 8, 0, 0, 0.04, wall, 0.05);
    // Smithy against the side: chimney, hearth and anvil under a lean-to.
    const sm = new Spot(k, 0.45, -0.98);
    chimney(sm, era === 4 ? 'brick' : STONE, -0.12, -0.18, era === 4 ? 0.34 : 0.3, era === 4 ? 2.05 : 1.5);
    sm.box(STONE_DARK, 0.0, 0, 0.12, 0.42, 0.26, 0.32);
    sm.box('fire', 0.0, 0.26, 0.12, 0.3, 0.03, 0.22);
    sm.put('roof', new BoxGeometry(1.0, 0.045, 0.85), 0.2, 0.86, 0.12, 0.22);
    for (const [x, z] of [[-0.24, 0.5], [0.64, 0.5], [0.64, -0.26]]) sm.box(WOOD_DARK, x, 0, z, 0.055, z > 0 ? 0.76 : 0.92, 0.055);
    sm.box(WOOD, 0.42, 0, 0.3, 0.13, 0.16, 0.13);
    sm.box('iron', 0.42, 0.16, 0.3, 0.2, 0.06, 0.08);
    if (era === 4) {
      // Cannon barrels cooling in the foundry yard.
      for (let i = 0; i < 4; i++) {
        f.put('bronze', new CylinderGeometry(0.05, 0.075, 0.6, 14), 0.52, 0.09, 0.02 + i * 0.17, 0, 0.04, Math.PI / 2);
        f.put('bronze', new TorusGeometry(0.058, 0.014, 6, 14), 0.25, 0.09, 0.02 + i * 0.17, 0, Math.PI / 2);
      }
      for (let j = 0; j < 3; j++) for (let i = 0; i < 4 - j; i++) for (let n = 0; n < 3 - j; n++) f.ball('iron', 1.05 + (i - (3 - j) / 2) * 0.1, 0.05 + j * 0.08, -0.05 + (n - (2 - j) / 2) * 0.1, 0.05);
      props.push(['proc/fieldcannon', 0.72, 0, 0.98, 1.0, 0.5 + Math.PI / 2]);
    } else {
      // An engine nearly finished, spare wheels and timber beside it.
      props.push([era >= 3 ? 'proc/trebuchet' : 'proc/catapult', 0.72, 0, 0.72, era >= 3 ? 1.35 : 1.2, 0.35 + Math.PI / 2]);
      boards(f, 1.12, -0.05, 0.5, 0.26, 4);
    }
    wheel(f, 0.24, 0.17, 0.42, 0.17, Math.PI / 2, -0.12);
    logPile(f, -0.75, 1.2, 0.85, 0.065, 3, 2);
    pennant(f, -1.4, 1.4, 1.2, style);
    return wall + roofH + (era === 4 ? 0.4 : 0.1);
  }
  const nuclear = era >= 7;
  const skin = nuclear ? WHITE : CONCRETE;
  if (era === 5) {
    gunFoundry(f, props);
    return 1.75;
  }
  {
    // Assembly hall with a barrel roof and a lit doorway.
    const h = new Spot(k, -0.2, -0.6);
    h.box(skin, 0, 0, 0, 2.2, 0.7, 1.5);
    const arc = new Shape();
    arc.moveTo(-0.75, 0);
    for (let i = 0; i <= 14; i++) arc.lineTo(-Math.cos((i / 14) * Math.PI) * 0.75, Math.sin((i / 14) * Math.PI) * 0.42);
    const g = new ExtrudeGeometry(arc, { depth: 2.2, bevelEnabled: false });
    g.translate(0, 0, -1.1);
    h.put('roof', g, 0, 0.7, 0, 0, Math.PI / 2);
    for (let i = 0; i < 6; i++) {
      const rib = new TorusGeometry(0.75, 0.022, 6, 24, Math.PI);
      rib.scale(1, 0.56, 1);
      h.put(nuclear && i % 2 ? 'glow' : 'steel', rib, -1.05 + i * 0.42, 0.7, 0, 0, Math.PI / 2);
    }
    const end = new Spot(k, 0.9, -0.6, Math.PI / 2);
    end.box(DARK, 0, 0, 0.01, 0.9, 0.72, 0.02);
    end.box('yellow', 0, 0.72, 0.02, 0.98, 0.05, 0.04);
    for (const s of [1, -1]) end.box('steel', s * 0.56, 0, 0.03, 0.22, 0.72, 0.03);
    h.box('pane', 0, 0.4, 0.755, 1.9, 0.16, 0.02);
    for (let i = 0; i < 5; i++) h.box(skin, -0.95 + i * 0.475, 0, 0.77, 0.07, 0.72, 0.06);
  }
  f.box('tarmac', 0.1, 0, 0.8, 2.6, 0.016, 1.2);
  if (era === 6) {
    // Rockets on their trolleys and a loading gantry.
    for (const [z, x] of [[0.55, -0.35], [0.98, 0.0]]) {
      f.box('olive', x, 0.1, z, 1.2, 0.05, 0.2);
      for (const e of [-0.45, 0.45]) for (const s of [1, -1]) f.put(DARK, new CylinderGeometry(0.07, 0.07, 0.05, 14).rotateX(Math.PI / 2), x + e, 0.075, z + s * 0.1);
      f.put(PLASTER, new CylinderGeometry(0.085, 0.085, 1.1, 18), x, 0.25, z, 0, 0, Math.PI / 2);
      f.put('cloth', new CylinderGeometry(0.002, 0.086, 0.26, 18), x + 0.68, 0.25, z, 0, 0, -Math.PI / 2);
      f.put('yellow', new CylinderGeometry(0.087, 0.087, 0.05, 18), x + 0.35, 0.25, z, 0, 0, Math.PI / 2);
      for (let i = 0; i < 4; i++) f.put('iron', new BoxGeometry(0.2, 0.12, 0.014).translate(0, 0.12, 0), x - 0.5, 0.25, z, (i * Math.PI) / 2 + Math.PI / 4);
    }
    lattice(f, 'yellow', 1.12, 0.75, 0, 1.5, 0.3, 0.8, 7);
    f.box('yellow', 0.85, 1.5, 0.75, 1.0, 0.06, 0.08);
    f.bar('iron', [0.5, 1.5, 0.75], [0.5, 0.75, 0.75], 0.007);
  } else {
    // A containment coil round a captive star.
    f.cyl('steel', 0.55, 0.01, 0.75, 0.48, 0.55, 0.1, 32);
    for (let i = 0; i < 3; i++) f.put('steel', new TorusGeometry(0.44, 0.032, 10, 36), 0.55, 0.62, 0.75, 0, (i * Math.PI) / 3);
    f.ball('glow', 0.55, 0.62, 0.75, 0.17);
    glowRing(f, 0.55, 0.13, 0.75, 0.42, 0.016);
    for (const x of [-0.85, -0.45, -0.05]) {
      f.cyl(WHITE, x, 0, 0.8, 0.12, 0.14, 0.5, 18);
      glowRing(f, x, 0.4, 0.8, 0.125, 0.014);
    }
  }
  pennant(f, -1.4, 1.4, 1.25, 2);
  return 1.3;
}

/**
 * Industrial Era gun foundry: a tall olive casting hall, a fat blast furnace and one huge gun in
 * the yard. It must never pass for the Motor Works (townModern.ts), which has the red brick,
 * the saw-tooth roof and the pair of slim chimneys.
 */
function gunFoundry(f: Spot, props: Prop[]): void {
  const k = f.k;
  f.box('tarmac', 0, 0, 0, 2.86, 0.02, 2.86);
  // Casting hall, gable to the yard, with a glazed lantern along the ridge.
  const [L, W, wall, rise] = [1.75, 1.5, 0.98, 0.42];
  const [cx, cz] = [-0.6, -0.5];
  const h = new Spot(k, cx, cz, Math.PI / 2);
  h.box('ashlar', 0, 0, 0, L + 0.04, 0.26, W + 0.04);
  h.box('sheetGreen', 0, 0, 0, L, wall, W);
  gableEnds(h, 'sheetGreen', wall, L, W, rise);
  gableRoof(h, 'roof', wall, L, W, rise, 0.05, 0.08);
  h.box('glass', 0, wall + rise - 0.1, 0, L - 0.4, 0.24, 0.36);
  for (let i = 0; i <= 6; i++) h.box('iron', -(L - 0.4) / 2 + (i * (L - 0.4)) / 6, wall + rise - 0.1, 0, 0.025, 0.24, 0.38);
  h.box('roof', 0, wall + rise + 0.14, 0, L - 0.28, 0.05, 0.5);
  const front = new Spot(k, cx, cz + L / 2);
  const side = new Spot(k, cx + W / 2, cz, Math.PI / 2);
  for (const x of [-0.72, -0.44, 0.44, 0.72]) front.box('steel', x, 0, 0.012, 0.05, wall, 0.05);
  for (let i = 0; i <= 5; i++) side.box('steel', -L / 2 + 0.03 + (i * (L - 0.06)) / 5, 0, 0.012, 0.05, wall, 0.05);
  // The tapping floor glows through the great door.
  front.box('steel', 0, 0, 0.01, 0.84, 0.8, 0.05);
  front.box(DARK, 0, 0, 0.02, 0.74, 0.74, 0.05);
  front.box('fire', 0, 0.02, 0.03, 0.5, 0.16, 0.04);
  front.box('cloth', 0, 0.82, 0.03, 1.4, 0.13, 0.03);
  for (const x of [-0.52, -0.17, 0.17, 0.52]) window(side, x, 0.42, 0.012, 0.2, 0.32, 'steel');
  // Blast furnace: hooped iron belly on a stone hearth, open fire at the throat, charging hoist.
  const [bx, bz] = [0.78, -0.82];
  f.cyl('ashlar', bx, 0, bz, 0.5, 0.56, 0.24, 20);
  f.put('steelwork', new LatheGeometry([[0.36, 0], [0.45, 0.4], [0.43, 0.62], [0.27, 1.25], [0.33, 1.36], [0.27, 1.36], [0.2, 1.25]].map(([r, y]) => new Vector2(r, y)), 28), bx, 0.24, bz);
  for (const [r, y] of [[0.405, 0.42], [0.455, 0.64], [0.44, 0.84], [0.375, 1.06], [0.32, 1.26]]) f.put('iron', new TorusGeometry(r, 0.018, 6, 28), bx, y, bz, Math.PI / 2);
  f.cyl('fire', bx, 1.5, bz, 0.25, 0.25, 0.03, 20);
  for (const e of [0.3, 1.25]) {
    f.box(DARK, bx + Math.cos(e) * 0.5, 0.02, bz + Math.sin(e) * 0.5, 0.12, 0.2, 0.22, -e);
    f.box('fire', bx + Math.cos(e) * 0.535, 0.03, bz + Math.sin(e) * 0.535, 0.08, 0.12, 0.13, -e);
  }
  for (const s of [-0.06, 0.06]) f.bar('iron', [1.36, 0.02, 0.06 + s], [bx + 0.16, 1.62, bz + 0.16 + s], 0.016);
  for (let i = 1; i < 10; i++) {
    const t = i / 10;
    const [x, y, z] = [1.36 + (bx + 0.16 - 1.36) * t, 0.02 + 1.6 * t, 0.06 + (bz + 0.1) * t];
    f.bar('iron', [x, y, z - 0.06], [x, y, z + 0.06], 0.009, 5);
  }
  f.bar('steelwork', [bx - 0.24, 1.42, bz], [cx + 0.4, 1.2, bz], 0.06, 12);
  k.smokeAt(bx, 1.68, bz);
  // The gun: larger than life on a turntable, barrel raised over the yard.
  const gun = new Spot(k, 0.16, 0.86, 0.16);
  gun.cyl('concrete', 0, 0, 0, 0.42, 0.46, 0.1, 28);
  gun.cyl('iron', 0, 0.1, 0, 0.34, 0.36, 0.06, 28);
  for (const s of [1, -1]) gun.put('olive', slab([[-0.3, 0], [0.26, 0], [0.1, 0.42], [-0.1, 0.42]], 0.06), 0, 0.16, s * 0.17);
  const lift = 0.5;
  const at = (d: number): [number, number, number] => [Math.cos(lift) * d, 0.52 + Math.sin(lift) * d, 0];
  const barrel = new LatheGeometry([[0, -0.36], [0.13, -0.36], [0.15, -0.3], [0.15, 0.2], [0.115, 0.24], [0.105, 0.62], [0.08, 0.66], [0.066, 1.18], [0.088, 1.2], [0.088, 1.3], [0.05, 1.3], [0.045, 1.1]].map(([r, y]) => new Vector2(r, y)), 20);
  gun.put('steelwork', barrel, 0, 0.52, 0, 0, 0, lift - Math.PI / 2);
  gun.bar('cloth', at(0.4), at(0.52), 0.118, 20);
  gun.bar('iron', [0, 0.52, -0.23], [0, 0.52, 0.23], 0.06, 12);
  // Great shells standing ready, and a finished field gun waiting for its crew.
  for (let i = 0; i < 5; i++) for (let j = 0; j < 2; j++) {
    const [x, z] = [-1.14 + i * 0.17, 1.02 + j * 0.18];
    f.cyl('bronze', x, 0.02, z, 0.062, 0.066, 0.24, 14);
    f.put('boxRed', new CylinderGeometry(0.008, 0.06, 0.16, 14), x, 0.34, z);
  }
  props.push(['proc/howitzer', 1.0, 0.02, 0.42, 0.7, 0.2 + Math.PI / 2]);
  pennant(f, -1.36, 1.36, 1.25, 2);
}

// ---------------------------------------------------------------- repair workshop

/** A great open-ended spanner lying in the XY plane of a spot, jaws up; the sign of the trade. */
function spanner(f: Spot, color: string, x: number, y: number, z: number, l: number, tilt: number): void {
  const w = l * 0.075;
  const s = l * 0.2;
  const outline: Array<[number, number]> = [[-w, -l * 0.42], [w, -l * 0.42], [w, l * 0.24], [s, l * 0.34], [s * 0.95, l * 0.52], [s * 0.5, l * 0.6], [s * 0.42, l * 0.4], [0, l * 0.34], [-s * 0.42, l * 0.4], [-s * 0.5, l * 0.6], [-s * 0.95, l * 0.52], [-s, l * 0.34], [-w, l * 0.24]];
  f.put(color, slab(outline, l * 0.07), x, y, z, 0, 0, tilt);
  f.put(color, new TorusGeometry(l * 0.1, l * 0.042, 8, 18), x + Math.sin(tilt) * l * 0.48, y - Math.cos(tilt) * l * 0.48, z, 0, 0, tilt);
}
/** Upright timber or steel frame along X with a chain hoist in the middle; returns the hook's height. */
function hoist(f: Spot, color: string, x: number, z: number, w: number, h: number, drop: number, thick: number): number {
  for (const s of [1, -1]) {
    f.bar(color, [x + (s * w) / 2, h, z], [x + (s * w) / 2, 0, z - 0.26], thick);
    f.bar(color, [x + (s * w) / 2, h, z], [x + (s * w) / 2, 0, z + 0.26], thick);
    f.bar(color, [x + (s * w) / 2, h * 0.4, z - 0.16], [x + (s * w) / 2, h * 0.4, z + 0.16], thick * 0.7);
  }
  f.bar(color, [x - w / 2 - 0.08, h, z], [x + w / 2 + 0.08, h, z], thick * 1.25);
  f.put('iron', new CylinderGeometry(0.06, 0.06, 0.05, 14).rotateX(Math.PI / 2), x, h - 0.09, z);
  f.bar('iron', [x, h - 0.1, z], [x, h - drop, z], 0.012);
  return h - drop;
}
/** Tyres lying in a pile. */
function tyres(f: Spot, x: number, z: number, r: number, n: number): void {
  for (let i = 0; i < n; i++) f.put('black', new TorusGeometry(r * 0.72, r * 0.3, 8, 20), x + (hash2(i, n, 5) - 0.5) * 0.04, r * 0.3 + i * r * 0.56, z + (hash2(i, n, 6) - 0.5) * 0.04, Math.PI / 2);
}
function drum(f: Spot, color: string, x: number, z: number): void {
  f.cyl(color, x, 0, z, 0.075, 0.075, 0.22, 14);
  for (const y of [0.07, 0.15]) f.cyl('iron', x, y, z, 0.079, 0.079, 0.012, 14);
}

/** Open bays under a roof, a machine in pieces out front, a hoist to lift it and spare wheels all about. */
function repairshop(k: WorksKit, era: number, props: Prop[]): number {
  const f = new Spot(k);
  const style = eraStyle(era);
  if (era <= 4) {
    const stone = era >= 3;
    // A long shed closed at the back and open to the yard, two bays wide.
    const L = 2.5;
    const W = 1.25;
    const wall = 0.92;
    const roofH = stone ? 0.62 : 0.55;
    const h = new Spot(k, -0.1, -0.72);
    const skin = stone ? PLASTER : WOOD;
    h.box(STONE, 0, 0, 0, L, 0.05, W);
    h.box(STONE, 0, 0, -W / 2 + 0.04, L, 0.3, 0.1);
    h.box(skin, 0, 0, -W / 2 + 0.05, L - 0.04, wall, 0.07);
    for (const s of [1, -1]) {
      h.box(skin, s * (L / 2 - 0.05), 0, -0.05, 0.07, wall, W - 0.12);
      h.box(STONE, s * (L / 2 - 0.05), 0, -0.05, 0.1, 0.3, W - 0.1);
    }
    for (const x of [-L / 2 + 0.06, 0, L / 2 - 0.06]) {
      h.box(STONE, x, 0, W / 2 - 0.07, 0.17, 0.1, 0.17);
      h.box(WOOD_DARK, x, 0, W / 2 - 0.07, 0.1, wall, 0.1);
      for (const s of [1, -1]) if (Math.abs(x + s * 0.3) < L / 2) h.bar(WOOD_DARK, [x, wall - 0.3, W / 2 - 0.07], [x + s * 0.28, wall - 0.03, W / 2 - 0.07], 0.026);
    }
    h.box(WOOD_DARK, 0, wall - 0.05, W / 2 - 0.07, L, 0.09, 0.09);
    gableEnds(h, stone ? PLASTER : WOOD_DARK, wall, L - 0.06, W, roofH);
    gableRoof(h, 'roof', wall, L, W, roofH, stone ? 0.055 : 0.1, 0.1);
    // Workbench and hung tools inside, spanner over the middle post.
    h.box(WOOD, -0.62, 0.05, -0.36, 0.9, 0.28, 0.24);
    for (let i = 0; i < 4; i++) h.box('iron', -0.95 + i * 0.2, 0.5, -W / 2 + 0.1, 0.035, 0.2, 0.02);
    f.box(WOOD_DARK, -0.1, wall - 0.12, 0.0, 0.62, 0.42, 0.04);
    spanner(f, 'bronze', -0.1, wall + 0.08, 0.05, 0.5, -0.9);
    // Forge at the end of the shed: tyres for the wheels are shrunk on here.
    const sm = new Spot(k, 1.28, -0.95);
    chimney(sm, era === 4 ? 'brick' : STONE, 0, -0.2, 0.28, era === 4 ? 1.9 : 1.6);
    sm.box(STONE_DARK, 0, 0, 0.14, 0.32, 0.26, 0.3);
    sm.box('fire', 0, 0.26, 0.14, 0.22, 0.03, 0.2);
    // The machine under repair, its wheel hanging from the hoist.
    props.push([era === 4 ? 'proc/fieldcannon' : 'proc/catapult', -0.72, 0, 0.78, era === 4 ? 1.0 : 1.1, Math.PI / 2 + 0.3]);
    const hook = hoist(f, WOOD_DARK, 0.62, 0.72, 0.8, 1.15, 0.42, 0.034);
    wheel(f, 0.62, hook - 0.2, 0.72, 0.21, 0.35);
    // Spare wheels leaning on the end wall, timber and an anvil.
    for (let i = 0; i < 3; i++) wheel(f, 1.3, 0.2, -0.22 + i * 0.16, 0.2, Math.PI / 2, 0.16);
    boards(f, 0.62, 1.22, 0.75, 0.24, 3);
    f.box(WOOD, 1.18, 0, 0.72, 0.13, 0.16, 0.13);
    f.box('iron', 1.18, 0.16, 0.72, 0.2, 0.06, 0.08);
    pennant(f, -1.4, 1.4, 1.2, style);
    return wall + roofH + 0.1;
  }
  const nuclear = era >= 7;
  const skin = era === 5 ? 'brick' : nuclear ? WHITE : CONCRETE;
  const H = era === 5 ? 0.95 : 0.9;
  // A hall of three bays standing open, machines rolling straight in.
  const [L, W, cx, cz] = [2.7, 1.35, -0.08, -0.72];
  const h = new Spot(k, cx, cz);
  const front = new Spot(k, cx, cz + W / 2);
  h.box(skin, 0, 0, -0.06, L, H, W - 0.12);
  front.box(skin, 0, 0.72, -0.05, L, H - 0.72, 0.1);
  for (let i = 0; i < 3; i++) {
    const x = -0.88 + i * 0.88;
    front.box(DARK, x, 0, -0.055, 0.74, 0.7, 0.02);
    // The roller door pulled up out of the way, a lamp over it.
    for (let n = 0; n < 3; n++) front.box('steel', x, 0.58 + n * 0.045, -0.02, 0.74, 0.038, 0.02);
    front.box(nuclear ? 'glow' : 'paneLit', x, 0.77, 0.012, 0.3, 0.035, 0.02);
  }
  for (let i = 0; i < 4; i++) {
    const x = -1.32 + i * 0.88;
    front.box(skin, x, 0, -0.03, 0.13, 0.78, 0.12);
    front.box(era === 5 ? TRIM : 'yellow', x, 0, 0.0, 0.135, 0.2, 0.13);
  }
  if (era === 5) {
    // Brick depot: stepped parapet, saw-tooth lights behind it, one stack.
    front.box(TRIM, 0, H, -0.05, L + 0.04, 0.05, 0.14);
    front.box(skin, 0, H + 0.05, -0.05, 1.2, 0.26, 0.1);
    front.box(TRIM, 0, H + 0.31, -0.05, 1.26, 0.045, 0.14);
    for (let i = 0; i < 4; i++) {
      const x = -1.0 + i * 0.67;
      h.put('roof', slab([[-0.33, 0], [0.33, 0], [0.33, 0.3]], W - 0.2), x, H, -0.08);
      h.box('glass', x + 0.335, H + 0.03, -0.08, 0.012, 0.22, W - 0.3);
    }
    roundStack(f, 'brick', -1.22, -1.22, 0.13, 1.95);
    spanner(front, 'white', 0, H + 0.17, 0.03, 0.6, -Math.PI / 2);
  } else {
    const roof = new Spot(k, cx, cz, 0, H);
    flatRoof(roof, 0, L, W, nuclear ? WHITE : CONCRETE);
    for (const x of [-0.95, -0.5]) {
      roof.box('steel', x, 0.03, -0.25, 0.28, 0.14, 0.28);
      roof.cyl(DARK, x, 0.17, -0.25, 0.1, 0.1, 0.015, 14);
    }
    // The sign: a spanner standing over the doors.
    roof.box(nuclear ? 'ceramicDark' : 'steel', 0.45, 0.03, W / 2 - 0.12, 0.72, 0.42, 0.05);
    spanner(roof, nuclear ? 'glow' : 'yellow', 0.45, 0.23, W / 2 - 0.07, 0.56, -0.9);
  }
  f.box('tarmac', 0.05, 0, 0.72, 2.75, 0.016, 1.45);
  if (nuclear) {
    // A scanning arch passes over the machine on its pad.
    f.cyl('steel', -0.55, 0.016, 0.72, 0.52, 0.56, 0.05, 32);
    glowRing(f, -0.55, 0.075, 0.72, 0.46, 0.014);
    for (const e of [-0.22, 0.22]) {
      f.put(WHITE, new TorusGeometry(0.52, 0.045, 8, 28, Math.PI), -0.55 + e, 0.06, 0.72, 0, Math.PI / 2);
      f.put('glow', new TorusGeometry(0.475, 0.012, 6, 28, Math.PI), -0.55 + e, 0.06, 0.72, 0, Math.PI / 2);
    }
    props.push(['proc/coiltank', -0.55, 0.065, 0.72, 0.95, 0]);
    // Two robot arms at the next pad.
    for (const s of [1, -1]) {
      const [x, z] = [0.75, 0.72 + s * 0.42];
      f.cyl('steel', x, 0.016, z, 0.11, 0.13, 0.12, 18);
      f.ball(WHITE, x, 0.17, z, 0.08);
      f.bar(WHITE, [x, 0.17, z], [x + 0.08, 0.62, z + s * 0.05], 0.036, 10);
      f.ball('steel', x + 0.08, 0.62, z + s * 0.05, 0.055);
      f.bar(WHITE, [x + 0.08, 0.62, z + s * 0.05], [x + 0.02, 0.5, z - s * 0.27], 0.028, 10);
      f.ball('glow', x + 0.02, 0.48, z - s * 0.28, 0.035);
    }
    f.box('steel', 0.77, 0.016, 0.72, 0.34, 0.16, 0.3);
    f.box('ceramicDark', 0.77, 0.176, 0.72, 0.28, 0.08, 0.24);
  } else {
    const paint = era === 5 ? 'iron' : 'yellow';
    // A service ramp with a machine up on it.
    for (const s of [1, -1]) {
      f.box('steel', -0.62, 0.13, 0.72 + s * 0.17, 1.1, 0.03, 0.15);
      for (const x of [-1.1, -0.62, -0.14]) f.box(paint, x, 0.016, 0.72 + s * 0.17, 0.05, 0.12, 0.13);
      f.put('steel', new BoxGeometry(0.26, 0.02, 0.15), 0.05, 0.085, 0.72 + s * 0.17, 0, 0, -0.55);
    }
    props.push([era === 5 ? 'proc/mediumtank' : 'proc/battletank', -0.62, 0.16, 0.72, 0.98, 0]);
    // The gantry: an engine block on the hook over a crate.
    const hook = hoist(f, paint, 0.72, 0.72, 0.8, 1.2, 0.46, 0.028);
    f.box('steel', 0.72, hook - 0.2, 0.72, 0.3, 0.18, 0.2);
    for (let i = 0; i < 3; i++) f.cyl('bronze', 0.63 + i * 0.09, hook - 0.02, 0.72, 0.028, 0.028, 0.05, 10);
    tyres(f, 1.24, 1.2, 0.14, 4);
    tyres(f, 0.93, 1.26, 0.14, 2);
    drum(f, 'boxRed', 0.35, 1.28);
    drum(f, 'boxBlue', 0.53, 1.31);
    if (era === 6) for (let i = 0; i < 9; i++) f.box(i % 2 ? 'black' : 'yellow', -1.22 + i * 0.15, 0.016, 1.38, 0.15, 0.006, 0.07);
  }
  pennant(f, -1.4, 1.4, 1.25, 2);
  return era === 5 ? 1.4 : 1.35;
}

// ---------------------------------------------------------------- academy

/** Open book in gilt relief on a wall facing +Z. */
function bookSign(f: Spot, x: number, y: number, z: number, s: number): void {
  for (const e of [1, -1]) f.put('gilt', new BoxGeometry(s * 0.5, s * 0.6, 0.015), x + e * s * 0.25, y, z, 0, -e * 0.3);
}

function academy(k: WorksKit, era: number): number {
  const f = new Spot(k);
  const style = eraStyle(era);
  if (era <= 2) {
    // A temple of learning: steps, a colonnade and a carved gable; painted timber first, then stone.
    const stone = era === 2;
    const body = stone ? TRIM : MUD;
    const base = steps(f, stone ? 'slab' : STONE, 2.8, 2.4, stone ? 3 : 2, 0.075, 0.1);
    const h = 0.86;
    const L = 2.3;
    const W = 1.9;
    // Turned so the gable faces +X and the long colonnade +Z.
    const t = new Spot(k, 0, 0, 0, base);
    t.box(body, -0.12, 0, -0.14, L - 0.62, h, W - 0.62);
    const n = 6;
    for (let i = 0; i < n; i++) {
      const x = -L / 2 + 0.1 + (i * (L - 0.2)) / (n - 1);
      if (stone) column(t, PLASTER, x, 0, W / 2 - 0.1, h, 0.062);
      else {
        t.box(STONE, x, 0, W / 2 - 0.1, 0.14, 0.06, 0.14);
        t.cyl('cloth', x, 0.06, W / 2 - 0.1, 0.05, 0.042, h - 0.06, 12);
        t.cyl('gilt', x, h - 0.16, W / 2 - 0.1, 0.062, 0.05, 0.05, 12);
      }
      if (i < 4) {
        const z = -W / 2 + 0.1 + (i * (W - 0.2)) / 3;
        if (i < 3) stone ? column(t, PLASTER, L / 2 - 0.1, 0, z, h, 0.062) : t.cyl('cloth', L / 2 - 0.1, 0, z, 0.05, 0.042, h, 12);
      }
    }
    t.box(stone ? TRIM : WOOD, 0, h, 0, L + 0.04, 0.1, W + 0.04);
    if (stone) for (let i = 0; i < 16; i++) t.box(i % 2 ? 'cloth' : PLASTER, -L / 2 + 0.08 + (i * (L - 0.16)) / 15, h + 0.015, W / 2 + 0.022, 0.07, 0.07, 0.014);
    gableEnds(t, stone ? TRIM : WOOD, h + 0.1, L - 0.06, W, 0.44);
    gableRoof(t, stone ? 'tiles' : 'roof', h + 0.1, L, W, 0.44, stone ? 0.05 : 0.09, 0.09);
    const end = new Spot(k, L / 2, 0, Math.PI / 2, base);
    bookSign(end, 0, h + 0.27, 0.0, 0.24);
    // Doorways glowing behind the columns.
    const fz = (W - 0.62) / 2 - 0.14;
    plankDoor(t, 0.1, 0, fz + 0.005, 0.26, 0.55);
    for (const x of [-0.6, -0.28, 0.5]) window(t, x, 0.3, fz + 0.005, 0.15, 0.24);
    for (const x of [L / 2 + 0.02, -L / 2 - 0.02]) t.ball('gilt', x, h + 0.62, 0, 0.05);
    // A teacher's sundial and scroll jars by the steps.
    f.cyl(STONE, 1.2, 0, 1.25, 0.12, 0.15, 0.2, 14);
    f.put('bronze', slab([[-0.09, 0], [0.07, 0], [0.07, 0.11]], 0.01), 1.2, 0.2, 1.25);
    for (const x of [-1.2, -1.04]) f.put('hide', new LatheGeometry([[0.03, 0], [0.075, 0.06], [0.07, 0.14], [0.035, 0.19], [0.05, 0.22]].map(([a, b]) => new Vector2(a, b)), 14), x, 0, 1.28);
    pennant(f, -1.4, 1.4, 1.2, style);
    return 1.55;
  }
  if (era <= 4) {
    // University: a buttressed great hall, a bell tower, and an observatory dome from the Gunpowder Era.
    const h = new Spot(k, 0.1, -0.52);
    const L = 2.3;
    const W = 1.15;
    const wall = 1.0;
    h.box(STONE, 0, 0, 0, L + 0.08, 0.14, W + 0.08);
    h.box(TRIM, 0, 0, 0, L, wall, W);
    h.box('slab', 0, wall - 0.04, 0, L + 0.06, 0.05, W + 0.06);
    gableEnds(h, TRIM, wall, L - 0.02, W, 0.72);
    gableRoof(h, 'roof', wall, L, W, 0.72, 0.05, 0.07);
    const front = new Spot(k, 0.1, -0.52 + W / 2);
    for (let i = 0; i < 5; i++) {
      const x = -0.92 + i * 0.46;
      if (i !== 2) {
        archway(front, PLASTER, x, 0.24, 0, 0.27, 0.62, 0.03);
        archway(front, 'glass', x, 0.27, 0.01, 0.2, 0.55, 0.03);
        front.box(PLASTER, x, 0.27, 0.035, 0.016, 0.5, 0.02);
        front.box(PLASTER, x, 0.5, 0.035, 0.2, 0.014, 0.02);
      }
      for (const e of i < 4 ? [x + 0.23] : [x + 0.21, -1.13]) {
        front.box(STONE, e, 0, 0.06, 0.1, 0.62, 0.17);
        front.put('slab', slab([[0, 0], [0.17, 0], [0, 0.18]], 0.1).rotateY(-Math.PI / 2), e, 0.62, -0.02);
        front.box('slab', e, 0, 0.02, 0.08, wall, 0.06);
      }
    }
    // Porch with a carved gable.
    const porch = new Spot(k, 0.1, 0.22, Math.PI / 2);
    porch.box(TRIM, 0, 0, 0, 0.36, 0.56, 0.5);
    gableEnds(porch, TRIM, 0.56, 0.36, 0.5, 0.3);
    gableRoof(porch, 'roof', 0.56, 0.36, 0.5, 0.3, 0.035, 0.04);
    const pf = new Spot(k, 0.1, 0.4);
    archway(pf, PLASTER, 0, 0, 0, 0.34, 0.52, 0.03);
    archway(pf, WOOD_DARK, 0, 0, 0.012, 0.26, 0.46, 0.03);
    bookSign(pf, 0, 0.66, 0.012, 0.14);
    for (let i = 0; i < 2; i++) pf.box('slab', 0, 0, 0.1 - i * 0.04, 0.56 - i * 0.08, 0.035 * (i + 1), 0.18);
    // Rose window in the +X gable.
    const end = new Spot(k, 0.1 + L / 2, -0.52, Math.PI / 2);
    end.put('glass', new CylinderGeometry(0.17, 0.17, 0.02, 24).rotateX(Math.PI / 2), 0, wall + 0.2, 0.005);
    end.put(PLASTER, new TorusGeometry(0.18, 0.024, 6, 28), 0, wall + 0.2, 0.012);
    for (let i = 0; i < 4; i++) end.put(PLASTER, new BoxGeometry(0.34, 0.013, 0.02), 0, wall + 0.2, 0.016, 0, 0, (i * Math.PI) / 4);
    for (const x of [-0.3, 0, 0.3]) {
      archway(end, PLASTER, x, 0.28, 0, 0.2, 0.52, 0.03);
      archway(end, 'glass', x, 0.3, 0.01, 0.14, 0.46, 0.03);
    }
    // Tower.
    const t = new Spot(k, -0.98, 0.55);
    if (era === 3) {
      t.box(STONE, 0, 0, 0, 0.68, 0.2, 0.68);
      t.box(TRIM, 0, 0, 0, 0.58, 1.75, 0.58);
      for (const y of [0.6, 1.2, 1.72]) t.box('slab', 0, y, 0, 0.64, 0.045, 0.64);
      for (const yaw of [0, Math.PI / 2]) {
        const s = new Spot(k, -0.98, 0.55, yaw);
        archway(s, PLASTER, 0, 1.28, 0.28, 0.3, 0.38, 0.03);
        archway(s, DARK, 0, 1.3, 0.295, 0.22, 0.33, 0.025);
        s.box('bronze', 0, 1.4, 0.3, 0.1, 0.1, 0.03);
        window(s, 0, 0.76, 0.29, 0.11, 0.26);
        for (const e of [-0.26, 0.26]) s.box(STONE, e, 0, 0.29, 0.09, 1.72, 0.06);
      }
      t.put('roof', new CylinderGeometry(0.01, 0.46, 0.85, 4).rotateY(Math.PI / 4), 0, 2.19, 0);
      t.cyl('gold', 0, 2.6, 0, 0.004, 0.014, 0.2, 6);
      for (const [x, z] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) {
        t.box(TRIM, x * 0.27, 1.76, z * 0.27, 0.08, 0.12, 0.08);
        t.put('slab', new CylinderGeometry(0.004, 0.055, 0.18, 6), x * 0.27, 1.97, z * 0.27);
      }
    } else {
      t.cyl(STONE, 0, 0, 0, 0.42, 0.45, 0.2, 28);
      t.cyl(TRIM, 0, 0.1, 0, 0.36, 0.39, 1.32, 28);
      for (const y of [0.66, 1.36]) t.cyl('slab', 0, y, 0, 0.42, 0.4, 0.05, 28);
      for (let i = 0; i < 6; i++) {
        const s = new Spot(k, -0.98, 0.55, (i * TAU) / 6 - 0.2);
        window(s, 0, 0.88, 0.365, 0.13, 0.3);
      }
      dome(t, 'copper', 0, 1.41, 0, 0.4, 0.95);
      // The open slit and brass telescope.
      const s = new Spot(k, -0.98, 0.55, 0.75);
      s.put(DARK, new BoxGeometry(0.13, 0.03, 0.3), 0, 1.68, 0.24, 0.85);
      s.bar('gold', [0, 1.55, 0.1], [0, 2.0, 0.55], 0.045, 14);
      s.bar('gold', [0, 1.94, 0.49], [0, 2.04, 0.59], 0.058, 14);
    }
    // Cloister garden.
    f.box('green', 0.72, 0, 0.88, 1.15, 0.02, 0.8);
    for (const [x, z] of [[0.3, 0.6], [1.15, 0.6], [0.3, 1.18], [1.15, 1.18]]) f.ball('ivy', x, 0.09, z, 0.1);
    f.cyl(STONE, 0.72, 0, 0.88, 0.2, 0.23, 0.12, 20);
    f.cyl('water', 0.72, 0.1, 0.88, 0.165, 0.165, 0.03, 20);
    f.cyl(TRIM, 0.72, 0.1, 0.88, 0.02, 0.04, 0.22, 10);
    f.ball('bronze', 0.72, 0.35, 0.88, 0.05);
    pennant(f, -1.4, 1.4, 1.25, style);
    return era === 3 ? 2.3 : 1.95;
  }
  if (era === 5) {
    // Institute: brick wings either side of a columned stone front and a clock lantern.
    const h = new Spot(k, 0, -0.45);
    h.box(TRIM, 0, 0, 0, 2.8, 0.12, 1.3);
    h.box('brick', 0, 0.1, 0, 2.7, 1.02, 1.2);
    h.box(TRIM, 0, 1.1, 0, 2.78, 0.08, 1.28);
    h.box(TRIM, 0, 0.6, 0, 2.72, 0.035, 1.22);
    h.put('roof', new CylinderGeometry(0.55, 0.92, 0.32, 4, 1).rotateY(Math.PI / 4).scale(2.1, 1, 0.92), 0, 1.33, 0);
    const front = new Spot(k, 0, 0.15);
    for (const x of [-1.18, -0.88, 0.88, 1.18]) for (const y of [0.22, 0.7]) window(front, x, y, 0.005, 0.15, 0.27);
    const end = new Spot(k, 1.35, -0.45, Math.PI / 2);
    for (const x of [-0.4, 0, 0.4]) for (const y of [0.22, 0.7]) window(end, x, y, 0.005, 0.15, 0.27);
    const p = new Spot(k, 0, 0.35);
    for (let i = 0; i < 4; i++) p.box(TRIM, 0, i * 0.04, 0.22 - i * 0.06, 1.4 - i * 0.05, 0.04, 0.6);
    for (let i = 0; i < 6; i++) column(p, PLASTER, -0.55 + i * 0.22, 0.16, 0.2, 0.88, 0.05);
    p.box(PLASTER, 0, 1.04, 0, 1.3, 0.11, 0.56);
    const ped = new Spot(k, 0, 0.35, Math.PI / 2);
    gableEnds(ped, PLASTER, 1.15, 0.52, 1.3, 0.28);
    gableRoof(ped, 'roof', 1.15, 0.54, 1.3, 0.28, 0.035, 0.04);
    bookSign(new Spot(k, 0, 0.62), 0, 1.26, 0.005, 0.18);
    plankDoor(front, 0, 0.16, 0.01, 0.26, 0.5);
    for (const x of [-0.42, 0.42]) window(front, x, 0.4, 0.01, 0.13, 0.35);
    h.cyl(TRIM, 0, 1.42, 0, 0.3, 0.32, 0.32, 20);
    for (const yaw of [0, Math.PI / 2]) {
      const s = new Spot(k, 0, -0.45, yaw);
      s.put('gilt', new CylinderGeometry(0.12, 0.12, 0.03, 24).rotateX(Math.PI / 2), 0, 1.6, 0.305);
      s.put(PLASTER, new CylinderGeometry(0.1, 0.1, 0.035, 24).rotateX(Math.PI / 2), 0, 1.6, 0.31);
      s.box(DARK, 0, 1.6, 0.33, 0.01, 0.075, 0.006);
      s.box(DARK, 0.025, 1.596, 0.33, 0.05, 0.01, 0.006);
    }
    dome(h, 'bronze', 0, 1.74, 0, 0.32, 0.95);
    h.cyl('glass', 0, 2.03, 0, 0.06, 0.06, 0.1, 10);
    h.cyl('gold', 0, 2.13, 0, 0.004, 0.05, 0.18, 10);
    for (const x of [-1.05, 1.05]) {
      f.box('green', x, 0, 0.88, 0.62, 0.022, 0.85);
      for (const z of [0.58, 1.18]) f.ball('ivy', x, 0.11, z, 0.12);
    }
    f.box('slab', 0, 0, 1.1, 0.5, 0.014, 0.75);
    pennant(f, -1.4, 1.4, 1.3, 2);
    return 2.1;
  }
  const nuclear = era >= 7;
  const white = nuclear ? WHITE : 'render';
  // Stacked glass laboratories with a dish and an observatory (or a reactor dome).
  const a = new Spot(k, -0.35, -0.6);
  for (let i = 0; i < 3; i++) {
    a.box(white, 0, i * 0.42, 0, 1.9 - i * 0.12, 0.13, 1.35 - i * 0.1);
    a.box('curtain', 0, 0.13 + i * 0.42, 0, 1.82 - i * 0.12, 0.29, 1.27 - i * 0.1);
    for (let n = 0; n <= 8; n++) a.box(white, -0.91 + i * 0.06 + n * (1.82 - i * 0.12) / 8, 0.13 + i * 0.42, (1.27 - i * 0.1) / 2, 0.022, 0.29, 0.03);
    for (let n = 0; n <= 6; n++) a.box(white, (1.82 - i * 0.12) / 2, 0.13 + i * 0.42, -0.63 + i * 0.05 + n * (1.27 - i * 0.1) / 6, 0.03, 0.29, 0.022);
    if (nuclear) a.box('glow', 0, 0.1 + i * 0.42, 0, 1.92 - i * 0.12, 0.018, 1.37 - i * 0.1);
  }
  const roof = new Spot(k, -0.35, -0.6, 0, 1.26);
  flatRoof(roof, 0, 1.66, 1.15, white);
  roof.box('cloth', 0, -0.03, 0, 1.69, 0.045, 1.18);
  roof.box('steel', -0.45, 0.1, -0.25, 0.4, 0.14, 0.3);
  if (nuclear) {
    roof.cyl(white, 0.25, 0, 0, 0.16, 0.3, 0.3, 20);
    roof.cyl('steel', 0.25, 0.3, 0, 0.02, 0.06, 0.85, 12);
    for (const [y, r] of [[0.42, 0.3], [0.65, 0.22], [0.88, 0.14]]) glowRing(roof, 0.25, y, 0, r, 0.018);
    roof.ball('glow', 0.25, 1.2, 0, 0.06);
  } else {
    // Dish on its mount.
    roof.cyl('steel', 0.3, 0.05, 0, 0.05, 0.09, 0.26, 12);
    const dish: Vector2[] = [];
    for (let i = 0; i <= 8; i++) dish.push(new Vector2(0.001 + (i / 8) * 0.38, (i / 8) ** 2 * 0.16));
    for (let i = 8; i >= 0; i--) dish.push(new Vector2(0.001 + (i / 8) * 0.38, (i / 8) ** 2 * 0.16 - 0.02));
    roof.put(PLASTER, new LatheGeometry(dish, 28), 0.3, 0.36, 0, 0.7, 0.75);
    roof.bar('steel', [0.3, 0.36, 0], [0.49, 0.63, 0.2], 0.01);
    roof.ball('cloth', 0.49, 0.63, 0.2, 0.03);
  }
  // Round auditorium.
  const d = new Spot(k, 0.78, 0.55);
  d.cyl(white, 0, 0, 0, 0.62, 0.64, 0.42, 36);
  d.cyl(nuclear ? 'glow' : 'pane', 0, 0.2, 0, 0.635, 0.638, nuclear ? 0.03 : 0.14, 36);
  d.cyl('cloth', 0, 0.42, 0, 0.64, 0.66, 0.05, 36);
  dome(d, nuclear ? 'curtain' : 'steel', 0, 0.47, 0, 0.58, 0.8, 36);
  for (let i = 0; i < 6; i++) {
    const rib = new TorusGeometry(0.585, 0.013, 6, 30, Math.PI);
    rib.scale(1, 0.8, 1);
    d.put(nuclear ? 'glow' : white, rib, 0, 0.47, 0, 0, (i * Math.PI) / 6);
  }
  if (!nuclear) {
    const s = new Spot(k, 0.78, 0.55, 0.6);
    s.put(DARK, new BoxGeometry(0.17, 0.03, 0.4), 0, 0.84, 0.3, 0.75);
    s.bar(PLASTER, [0, 0.74, 0.15], [0, 1.08, 0.52], 0.06, 14);
  }
  // Glazed link, forecourt and beds.
  f.box('pane', 0.35, 0, 0.12, 0.4, 0.34, 0.4);
  f.box('cloth', 0.35, 0.34, 0.12, 0.46, 0.03, 0.46);
  f.box('slab', -0.55, 0, 0.75, 1.5, 0.016, 1.1);
  for (const x of [-1.05, -0.35]) {
    f.box(white, x, 0, 1.0, 0.44, 0.07, 0.3);
    f.box('ivy', x, 0.05, 1.0, 0.38, 0.05, 0.24);
    for (const e of [-0.1, 0.1]) f.ball('ivy', x + e, 0.14, 1.0, 0.09);
  }
  a.box(DARK, 0.1, 0, 0.65, 0.34, 0.32, 0.03);
  a.box('cloth', 0.1, 0.34, 0.76, 0.5, 0.035, 0.28);
  pennant(f, -1.4, 1.4, 1.2, 2);
  return 1.75;
}

// ----------------------------------------------------------------

/** Draws a building into the kit and lists the models set in its yard; returns its height. */
export const WORKS: Record<WorksKind, (k: WorksKit, era: number, props: Prop[], level: number) => number> = {
  lumberyard, quarry, stable, workshop, repairshop, academy, market, mint: (k, era, _props, level) => mint(k, era, level),
};

interface Design {
  group: Group;
  scaffold: Group;
  props: Prop[];
  height: number;
  smoke: Vector3[];
}
const cache = new Map<string, Design>();

export interface WorksModel {
  /** Everything that rises while it is built. */
  model: Group;
  /** Loaded models standing in the yard (part of `model`), named after their file. */
  props: Object3D[];
  scaffold: Object3D;
  height: number;
  /** Chimney tops, in building space. */
  smoke: Vector3[];
}

/** The finished building; geometry is shared between copies of the same look. */
export function makeWorks(assets: Assets, kind: WorksKind, era: number, size: number, team: Team, faction = '', level = 1): WorksModel {
  const key = `${kind}|${era}|${team}|${faction}|${level}`;
  let c = cache.get(key);
  if (!c) {
    const k = new WorksKit(era, team, TOWN_STYLES[faction]);
    const props: Prop[] = [];
    const height = nationWorks(k, kind, era, props) ?? WORKS[kind](k, era, props, level);
    const group = k.build(era, team, TEAM_COLOR[team], GLOW[team]);
    cache.set(key, (c = { group, scaffold: scaffolding(size, Math.min(height, size * 0.75), era, team), props, height, smoke: k.smoke }));
  }
  const model = new Group();
  model.add(c.group.clone());
  const props: Object3D[] = [];
  for (const [name, x, y, z, length, yaw] of c.props) {
    const p = assets.fitted(name, { length }, yaw);
    if (!p) continue;
    p.name = name;
    p.position.set(x, y, z);
    model.add(p);
    props.push(p);
  }
  const scaffold = c.scaffold.clone();
  scaffold.visible = false;
  return { model, props, scaffold, height: c.height, smoke: c.smoke };
}
