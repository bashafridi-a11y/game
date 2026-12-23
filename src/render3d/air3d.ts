import {
  BufferAttribute,
  BufferGeometry,
  BoxGeometry,
  Color,
  CylinderGeometry,
  DoubleSide,
  Group,
  Mesh,
  MeshStandardMaterial,
  SphereGeometry,
  TorusGeometry,
  Vector3,
} from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { Assets } from './assets';
import { pbrTex } from './pbr';

/**
 * Aircraft and flak vehicles no CC0 pack covers: biplane, war airship, jet
 * interceptor, arrowhead, helicopter gunship, tilt-fan gunship, flak truck,
 * rocket carrier and pulse crawler. Built like the ships in navy3d.ts:
 * metres, nose toward +Z, wheels at y = 0. Parts in the `proc-owner` material
 * take the owner's colour; groups named `spin-x`, `spin-y` or `spin-z` are rotors and
 * propellers, turned by the unit's update (models3d.ts).
 */

type V = [number, number, number];
type Paint = keyof typeof PAINTS;

const PAINTS = {
  /** Doped canvas of the first aeroplanes. */
  canvas: { color: '#c9b98d', roughness: 0.85, metalness: 0 },
  canvasDark: { color: '#6f6a45', roughness: 0.85, metalness: 0 },
  silver: { color: '#b9b8ae', roughness: 0.55, metalness: 0.25 },
  grey: { color: '#8b949b', roughness: 0.5, metalness: 0.35 },
  greyDark: { color: '#59626a', roughness: 0.55, metalness: 0.4 },
  olive: { color: '#59603f', roughness: 0.65, metalness: 0.3 },
  oliveDark: { color: '#3d4430', roughness: 0.7, metalness: 0.3 },
  night: { color: '#2b3038', roughness: 0.4, metalness: 0.5 },
  ceramic: { color: '#c3c7ca', roughness: 0.4, metalness: 0.2 },
  steel: { color: '#7d8184', roughness: 0.35, metalness: 0.75 },
  brass: { color: '#a97d3e', roughness: 0.4, metalness: 0.7 },
  wood: { color: '#7a5232', roughness: 0.7, metalness: 0 },
  dark: { color: '#17181b', roughness: 0.75, metalness: 0.2 },
  tyre: { color: '#1f1e1d', roughness: 0.95, metalness: 0 },
  glass: { color: '#26404c', roughness: 0.12, metalness: 0.6 },
  white: { color: '#e2dfd5', roughness: 0.6, metalness: 0.1 },
  red: { color: '#a83a2a', roughness: 0.6, metalness: 0.1 },
  lamp: { color: '#ffe9b0', roughness: 0.4, metalness: 0, glow: 0.7 },
  burn: { color: '#ff9a4a', roughness: 0.6, metalness: 0, glow: 1.6 },
  glow: { color: '#6ad8ff', roughness: 0.4, metalness: 0, glow: 1.8 },
  owner: { color: '#b0402f', roughness: 0.55, metalness: 0.1 },
} satisfies Record<string, { color: string; roughness: number; metalness: number; glow?: number }>;

const paints = new Map<Paint, MeshStandardMaterial>();
function paint(p: Paint): MeshStandardMaterial {
  let m = paints.get(p);
  if (!m) {
    const d: { color: string; roughness: number; metalness: number; glow?: number } = PAINTS[p];
    m = new MeshStandardMaterial({ name: `proc-${p}`, color: d.color, roughness: d.roughness, metalness: d.metalness, side: DoubleSide });
    if (d.glow) {
      m.emissive = new Color(d.color);
      m.emissiveIntensity = d.glow;
    } else if (!['glass', 'tyre', 'canvas', 'canvasDark'].includes(p)) {
      m.normalMap = pbrTex('metal_painted_n', false);
      m.normalScale.setScalar(0.35);
    }
    paints.set(p, m);
  }
  return m;
}

/** Skin stretched over rings of points (each the same count), closed at both ends. */
function loft(rings: V[][]): BufferGeometry {
  const n = rings[0].length;
  const pos: number[] = [];
  const uv: number[] = [];
  const index: number[] = [];
  rings.forEach((ring, r) => {
    for (let i = 0; i <= n; i++) {
      pos.push(...ring[i % n]);
      uv.push((i / n) * 3, (r / (rings.length - 1)) * 4);
    }
  });
  const w = n + 1;
  for (let r = 0; r + 1 < rings.length; r++) for (let i = 0; i < n; i++) {
    const a = r * w + i;
    index.push(a, a + w, a + 1, a + 1, a + w, a + w + 1);
  }
  for (const [r, flip] of [[0, false], [rings.length - 1, true]] as const) {
    const c = pos.length / 3;
    const mid = rings[r].reduce((m, p) => [m[0] + p[0] / n, m[1] + p[1] / n, m[2] + p[2] / n], [0, 0, 0]);
    pos.push(...mid);
    uv.push(0.5, 0.5);
    for (let i = 0; i < n; i++) {
      const p = rings[r];
      const at = pos.length / 3;
      pos.push(...p[i], ...p[(i + 1) % n]);
      uv.push(0, 0, 1, 0);
      index.push(...(flip ? [c, at + 1, at] : [c, at, at + 1]));
    }
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
  g.setAttribute('uv', new BufferAttribute(new Float32Array(uv), 2));
  g.setIndex(index);
  g.computeVertexNormals();
  // The seam's two edges share one normal so no crease shows along the body.
  const nor = g.attributes.normal;
  for (let r = 0; r < rings.length; r++) {
    const [a, b] = [r * w, r * w + n];
    const v = new Vector3(nor.getX(a) + nor.getX(b), nor.getY(a) + nor.getY(b), nor.getZ(a) + nor.getZ(b)).normalize();
    for (const i of [a, b]) nor.setXYZ(i, v.x, v.y, v.z);
  }
  return g;
}

/** Collects painted parts and merges them into one mesh per paint. */
class Craft {
  private parts = new Map<Paint, BufferGeometry[]>();
  private subs: Group[] = [];

  add(p: Paint, geo: BufferGeometry, x = 0, y = 0, z = 0): void {
    const g = geo.index ? geo.toNonIndexed() : geo;
    g.translate(x, y, z);
    let l = this.parts.get(p);
    if (!l) this.parts.set(p, (l = []));
    l.push(g);
  }
  box(p: Paint, x: number, y: number, z: number, w: number, h: number, d: number, pitch = 0): void {
    this.add(p, new BoxGeometry(w, h, d).rotateX(pitch), x, y, z);
  }
  /** A rod or barrel from `a` to `b`. */
  rod(p: Paint, a: V, b: V, r0: number, r1 = r0, seg = 8): void {
    const dir = new Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
    const len = dir.length();
    const g = new CylinderGeometry(r1, r0, len, seg).translate(0, len / 2, 0).rotateX(Math.PI / 2);
    const m = new Group();
    m.lookAt(dir);
    m.updateMatrix();
    this.add(p, g.applyMatrix4(m.matrix), ...a);
  }
  ball(p: Paint, x: number, y: number, z: number, rx: number, ry = rx, rz = rx): void {
    this.add(p, new SphereGeometry(1, 16, 12).scale(rx, ry, rz), x, y, z);
  }
  /** A wheel standing in the YZ plane. */
  wheel(x: number, y: number, z: number, r: number, w: number): void {
    this.add('tyre', new CylinderGeometry(r, r, w, 16).rotateZ(Math.PI / 2), x, y, z);
    this.add('greyDark', new CylinderGeometry(r * 0.55, r * 0.55, w * 1.08, 12).rotateZ(Math.PI / 2), x, y, z);
  }
  /**
   * A body along Z: stations [z, half width, half height, centre y, squareness].
   * Squareness 2 is an ellipse, higher is boxier, lower is a diamond.
   */
  body(p: Paint, stations: Array<[number, number, number, number, number?]>, seg = 18, x = 0): void {
    this.add(p, loft(stations.map(([z, rx, ry, y, sq = 2]) => {
      const ring: V[] = [];
      for (let i = 0; i < seg; i++) {
        const a = (i / seg) * Math.PI * 2;
        const [c, s] = [Math.cos(a), Math.sin(a)];
        ring.push([x + Math.sign(c) * Math.abs(c) ** (2 / sq) * rx, y + Math.sign(s) * Math.abs(s) ** (2 / sq) * ry, z]);
      }
      return ring;
    })));
  }
  /** A wing or tailplane: stations [x, y, leading edge z, chord, thickness] from root to tip; `both` mirrors it. */
  wing(p: Paint, stations: Array<[number, number, number, number, number]>, both = true): void {
    for (const side of both ? [1, -1] : [1]) {
      this.add(p, loft(stations.map(([x, y, z, chord, t]) => AIRFOIL.map(([u, v]): V => [x * side, y + v * t, z - u * chord]))));
    }
  }
  /** An upright fin: stations [y, x, leading edge z, chord, thickness] from root to tip. */
  fin(p: Paint, stations: Array<[number, number, number, number, number]>, both = false): void {
    for (const side of both ? [1, -1] : [1]) {
      this.add(p, loft(stations.map(([y, x, z, chord, t]) => AIRFOIL.map(([u, v]): V => [x * side + v * t, y, z - u * chord]))));
    }
  }
  /** A turning part built by `make` around its own hub. */
  spin(axis: 'x' | 'y' | 'z', x: number, y: number, z: number, make: (c: Craft) => void): void {
    const c = new Craft();
    make(c);
    const g = c.build();
    g.name = `spin-${axis}`;
    g.position.set(x, y, z);
    this.subs.push(g);
  }
  build(): Group {
    const g = new Group();
    for (const [p, list] of this.parts) {
      const m = new Mesh(mergeGeometries(list, false)!, paint(p));
      m.castShadow = true;
      m.receiveShadow = true;
      g.add(m);
    }
    for (const s of this.subs) g.add(s);
    return g;
  }
}

/** Unit airfoil: [distance from the leading edge, height], both in fractions. */
const AIRFOIL: Array<[number, number]> = [[0, 0], [0.04, 0.32], [0.2, 0.62], [0.45, 0.55], [0.75, 0.25], [1, 0.02], [0.75, -0.14], [0.45, -0.3], [0.2, -0.32], [0.04, -0.2]];

/** Two or more blades round a hub, in the plane across Z. */
function propeller(c: Craft, r: number, blades: number, p: Paint): void {
  c.ball('brass', 0, 0, 0.05, r * 0.1, r * 0.1, r * 0.16);
  for (let i = 0; i < blades; i++) c.add(p, new BoxGeometry(r * 0.13, r, 0.04).rotateY(0.45).translate(0, r / 2, 0).rotateZ((i / blades) * Math.PI * 2));
}

/** Rotor blades in the plane across Y. */
function rotor(c: Craft, r: number, blades: number): void {
  c.add('dark', new CylinderGeometry(r * 0.06, r * 0.08, 0.22, 12));
  for (let i = 0; i < blades; i++) {
    const a = (i / blades) * Math.PI * 2;
    c.add('dark', new BoxGeometry(r * 0.95, 0.05, r * 0.075).rotateX(0.12).translate(r * 0.52, 0.03, 0).rotateY(a));
    c.add('white', new BoxGeometry(r * 0.05, 0.055, r * 0.078).rotateX(0.12).translate(r * 0.95, 0.03, 0).rotateY(a));
  }
}

/** Industrial Era fighter: a wire-braced canvas biplane. */
function biplane(): Group {
  const c = new Craft();
  c.body('steel', [[2.75, 0.3, 0.3, 1.5], [2.7, 0.5, 0.5, 1.5], [1.95, 0.55, 0.55, 1.5]]);
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * Math.PI * 2;
    c.box('dark', Math.cos(a) * 0.36, 1.5 + Math.sin(a) * 0.36, 2.76, 0.1, 0.1, 0.06);
  }
  c.body('canvasDark', [[1.95, 0.53, 0.55, 1.5, 2.4], [0.8, 0.52, 0.6, 1.5, 2.8], [-0.6, 0.45, 0.52, 1.54, 2.8], [-2.4, 0.22, 0.28, 1.66, 2.4], [-3.4, 0.06, 0.14, 1.76]]);
  // Wings: upper one ahead of the lower, owner-coloured tips.
  for (const [y, z, span] of [[2.75, 1.75, 4.3], [1.15, 1.35, 4.0]]) {
    c.wing('canvas', [[0, y, z, 1.35, 0.13], [span * 0.72, y + 0.1, z, 1.35, 0.13]]);
    c.wing('owner', [[span * 0.72, y + 0.1, z, 1.35, 0.13], [span * 0.93, y + 0.13, z - 0.08, 1.2, 0.11], [span, y + 0.14, z - 0.35, 0.7, 0.06]]);
    for (let i = 1; i <= 5; i++) for (const s of [1, -1]) c.box('canvasDark', s * i * span * 0.13, y + i * 0.016 + 0.075, z - 0.62, 0.035, 0.02, 1.1);
  }
  for (const s of [1, -1]) {
    for (const x of [1.2, 2.9]) for (const z of [1.4, 0.55]) c.rod('wood', [s * x, 1.2, z - 0.25], [s * x, 2.82, z + 0.1], 0.045);
    for (const z of [1.3, 0.6]) c.rod('wood', [s * 0.4, 1.95, z], [s * 0.55, 2.76, z], 0.04);
    for (const z of [1.2, 0.5]) {
      c.rod('steel', [s * 1.2, 1.25, z], [s * 2.9, 2.8, z], 0.013, 0.013, 4);
      c.rod('steel', [s * 2.9, 1.25, z], [s * 1.2, 2.8, z], 0.013, 0.013, 4);
    }
    // Undercarriage.
    c.rod('wood', [s * 0.35, 1.1, 1.6], [s * 0.85, 0.42, 1.45], 0.05);
    c.rod('wood', [s * 0.35, 1.1, 0.8], [s * 0.85, 0.42, 1.35], 0.05);
    c.wheel(s * 0.95, 0.42, 1.4, 0.42, 0.14);
    c.rod('dark', [s * 0.17, 2.02, 0.75], [s * 0.17, 2.06, 1.85], 0.045);
  }
  c.rod('steel', [-0.95, 0.42, 1.4], [0.95, 0.42, 1.4], 0.04);
  // Cockpit: leather rim, pilot and windscreen.
  c.add('wood', new TorusGeometry(0.3, 0.07, 6, 16).rotateX(Math.PI / 2).scale(1, 1, 1.25), 0, 2.03, 0.05);
  c.ball('dark', 0, 2.18, 0.02, 0.17, 0.2, 0.18);
  c.box('glass', 0, 2.25, 0.42, 0.4, 0.26, 0.03, -0.4);
  // Tail.
  c.wing('canvas', [[0, 1.8, -2.5, 0.95, 0.07], [1.25, 1.8, -2.75, 0.65, 0.05]]);
  c.fin('owner', [[1.75, 0, -2.5, 1.0, 0.07], [2.45, 0, -2.85, 0.8, 0.06], [2.75, 0, -3.1, 0.45, 0.04]]);
  c.rod('wood', [0, 1.6, -3.1], [0, 1.05, -3.35], 0.05);
  c.spin('z', 0, 1.5, 2.85, (s) => propeller(s, 1.25, 2, 'wood'));
  return c.build();
}

/** Industrial Era bomber: a rigid war airship with a gondola, engine cars and a bomb rack. */
function airship(): Group {
  const c = new Craft();
  const R = 2.5;
  const at = (z: number) => {
    // Teardrop hull, blunt at the bow.
    const u = (z + 9) / 18;
    return R * Math.min(1, Math.sin(Math.PI * Math.min(1, (0.03 + u * 0.97) ** 0.82)) ** 0.5);
  };
  const cy = 5.2;
  const band = (p: Paint, z0: number, z1: number, n: number, k = 1) => {
    const st: Array<[number, number, number, number]> = [];
    for (let i = 0; i <= n; i++) {
      const z = z0 + ((z1 - z0) * i) / n;
      st.push([z, at(z) * k, at(z) * k, cy]);
    }
    c.body(p, st, 24);
  };
  band('silver', 8.95, -8.95, 26);
  band('owner', 4.4, 3.2, 2, 1.012);
  // Hoops and stringers of the frame under the skin.
  for (let z = -7.5; z <= 8; z += 1.5) c.add('grey', new TorusGeometry(at(z) * 1.002, 0.035, 5, 28), 0, cy, z);
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2 + 0.13;
    for (let z = -7.5; z < 7.4; z += 1.5) c.rod('grey', [Math.cos(a) * at(z), cy + Math.sin(a) * at(z), z], [Math.cos(a) * at(z + 1.5), cy + Math.sin(a) * at(z + 1.5), z + 1.5], 0.022, 0.022, 4);
  }
  c.ball('brass', 0, cy, 8.95, 0.3, 0.3, 0.22);
  // Tail planes in the owner's colour.
  c.wing('owner', [[1.0, cy, -5.4, 3.4, 0.2], [3.1, cy, -6.4, 2.7, 0.14]]);
  c.fin('owner', [[cy + 1.0, 0, -5.4, 3.4, 0.2], [cy + 3.1, 0, -6.4, 2.7, 0.14]]);
  c.fin('owner', [[cy - 1.0, 0, -5.4, 3.4, 0.2], [cy - 2.9, 0, -6.4, 2.5, 0.14]]);
  // Gondola with windows and a lamp, hung on struts.
  c.body('wood', [[4.6, 0.25, 0.3, 2.3, 3], [4.2, 0.6, 0.55, 2.2, 4], [0.6, 0.62, 0.55, 2.2, 5], [0.2, 0.4, 0.4, 2.3, 4]], 16);
  for (const s of [1, -1]) for (let i = 0; i < 6; i++) c.box('lamp', s * 0.62, 2.38, 3.9 - i * 0.55, 0.04, 0.3, 0.36);
  c.box('glass', 0, 2.36, 4.52, 0.7, 0.34, 0.08, -0.3);
  c.box('brass', 0, 1.68, 2.4, 1.0, 0.06, 4.2);
  for (const z of [1, 2.4, 3.8]) for (const s of [1, -1]) c.rod('steel', [s * 0.5, 2.7, z], [s * 0.9, 3.4, z], 0.04, 0.04, 5);
  // Bombs in the rack aft of the gondola.
  for (let i = 0; i < 3; i++) for (const s of [1, -1]) {
    const z = -0.6 - i * 0.85;
    c.ball('oliveDark', s * 0.35, 2.35, z, 0.17, 0.17, 0.36);
    c.box('steel', s * 0.35, 2.35, z - 0.38, 0.26, 0.26, 0.12);
  }
  c.box('greyDark', 0, 2.62, -1.4, 1.1, 0.12, 2.6);
  // Engine cars with pusher propellers.
  for (const s of [1, -1]) for (const [z, y] of [[2.0, 4.2], [-3.2, 4.1]]) {
    c.body('greyDark', [[z + 0.8, 0.12, 0.12, y], [z + 0.5, 0.34, 0.36, y], [z - 0.6, 0.32, 0.34, y], [z - 0.9, 0.12, 0.12, y]], 12, s * 3.1);
    c.rod('steel', [s * 3.1, y, z], [s * 2.0, y + 0.4, z], 0.07);
    c.rod('steel', [s * 3.1, y, z - 0.3], [s * 2.1, y + 0.9, z - 0.3], 0.05);
    c.spin('z', s * 3.1, y, z - 1.0, (p) => propeller(p, 0.95, 2, 'wood'));
  }
  return c.build();
}

/** Modern Era fighter: a twin-tailed jet with swept wings and missiles. */
function interceptor(): Group {
  const c = new Craft();
  c.body('grey', [[8.2, 0.03, 0.03, 1.75], [7.0, 0.32, 0.32, 1.8], [5.2, 0.62, 0.65, 1.9], [3.4, 0.75, 0.85, 1.95], [1.4, 0.95, 0.75, 1.85, 2.6], [-2, 1.15, 0.62, 1.8, 3], [-5.2, 1.0, 0.5, 1.8, 3], [-6.4, 0.75, 0.36, 1.8, 3]]);
  // Intakes along the body, and the two nozzles.
  for (const s of [1, -1]) {
    c.body('grey', [[2.7, 0.36, 0.5, 1.6, 5], [0.5, 0.48, 0.55, 1.6, 5], [-3, 0.5, 0.5, 1.68, 3], [-5.8, 0.44, 0.44, 1.75]], 16, s * 1.0);
    c.box('dark', s * 1.0, 1.6, 2.71, 0.6, 0.84, 0.04);
    c.add('greyDark', new CylinderGeometry(0.42, 0.34, 1.1, 16, 1, true).rotateX(Math.PI / 2), s * 0.72, 1.76, -6.3);
    c.add('burn', new CylinderGeometry(0.3, 0.3, 0.05, 14).rotateX(Math.PI / 2), s * 0.72, 1.76, -6.55);
  }
  // Canopy.
  c.body('glass', [[5.7, 0.05, 0.05, 2.35], [5.0, 0.34, 0.36, 2.5], [4.0, 0.42, 0.52, 2.62], [2.6, 0.3, 0.3, 2.68], [1.8, 0.05, 0.08, 2.62]], 14);
  c.box('grey', 0, 2.95, 3.55, 0.66, 0.05, 0.06);
  // Swept wings, leading-edge root extensions, stabilators, canted fins with owner-coloured caps.
  c.wing('grey', [[0.7, 1.9, 4.2, 5.5, 0.14], [1.5, 1.9, 1.9, 5.6, 0.2], [4.4, 1.85, -1.5, 2.3, 0.12]]);
  c.wing('owner', [[4.4, 1.85, -1.5, 2.3, 0.12], [5.2, 1.84, -2.45, 1.4, 0.07]]);
  c.wing('greyDark', [[1.1, 1.75, -4.2, 2.3, 0.12], [3.1, 1.7, -5.9, 1.2, 0.07]]);
  c.fin('grey', [[2.1, 1.0, -2.7, 2.7, 0.14], [3.6, 1.35, -4.1, 1.7, 0.1]], true);
  c.fin('owner', [[3.6, 1.35, -4.1, 1.7, 0.1], [4.3, 1.52, -4.75, 1.15, 0.06]], true);
  c.box('owner', 0, 2.42, -0.6, 0.5, 0.03, 2.2);
  for (const s of [1, -1]) {
    for (const [x, z] of [[2.5, 0.4], [3.6, -0.6]]) {
      c.rod('white', [s * x, 1.45, z - 2.2], [s * x, 1.45, z + 0.7], 0.12);
      c.rod('red', [s * x, 1.45, z + 0.7], [s * x, 1.45, z + 1.0], 0.12, 0.01);
      for (const [a, b] of [[0.5, 0.03], [0.03, 0.5]]) c.box('greyDark', s * x, 1.45, z - 2.0, a, b, 0.35);
      c.box('greyDark', s * x, 1.68, z - 0.8, 0.09, 0.3, 1.1);
    }
  }
  return c.build();
}

/** Nuclear Era fighter: a faceted dart that rides on glowing thrust. */
function arrowhead(): Group {
  const c = new Craft();
  c.body('night', [[7, 0.02, 0.02, 1.5], [4, 0.7, 0.42, 1.55, 1.5], [0, 1.5, 0.7, 1.6, 1.5], [-3.5, 1.7, 0.55, 1.6, 1.6], [-4.8, 1.3, 0.28, 1.6, 2]], 12);
  c.wing('night', [[0.6, 1.55, 3.6, 7.4, 0.3], [2.6, 1.5, 0.2, 4.9, 0.2], [4.2, 1.35, -2.8, 2.6, 0.1]]);
  c.wing('owner', [[4.2, 1.35, -2.8, 2.6, 0.1], [4.9, 1.25, -4.1, 1.6, 0.05]]);
  c.body('glass', [[4.4, 0.04, 0.04, 1.95], [3.4, 0.34, 0.26, 2.05, 1.6], [2.1, 0.36, 0.3, 2.2, 1.6], [0.6, 0.05, 0.05, 2.28]], 10);
  c.fin('night', [[1.8, 1.3, -2.0, 2.6, 0.14], [3.1, 1.9, -3.8, 1.3, 0.08]], true);
  c.fin('owner', [[3.1, 1.9, -3.8, 1.3, 0.08], [3.45, 2.05, -4.3, 0.9, 0.04]], true);
  c.box('glow', 0, 1.6, -4.84, 2.0, 0.3, 0.08);
  for (const s of [1, -1]) {
    c.rod('glow', [s * 0.75, 1.86, 3.0], [s * 2.55, 1.66, -0.4], 0.035, 0.035, 5);
    c.rod('steel', [s * 1.3, 1.2, 0.6], [s * 1.3, 1.2, 3.4], 0.13, 0.08);
    c.add('glow', new CylinderGeometry(0.1, 0.1, 0.08, 10).rotateX(Math.PI / 2), s * 1.3, 1.2, 3.42);
    c.box('greyDark', s * 1.5, 2.12, -1.6, 0.9, 0.05, 1.8);
  }
  return c.build();
}

/** Modern Era gunship: an attack helicopter with stub wings, rocket pods and a chin gun. */
function helicopter(): Group {
  const c = new Craft();
  c.body('olive', [[5.6, 0.15, 0.2, 1.75], [5.0, 0.5, 0.5, 1.8, 2.6], [3.4, 0.68, 0.85, 1.95, 2.8], [1.0, 0.82, 1.0, 2.15, 3], [-1.4, 0.72, 0.85, 2.3, 2.8], [-2.6, 0.36, 0.42, 2.55], [-6.6, 0.18, 0.24, 2.85]]);
  // Tandem cockpit, one seat above the other.
  c.body('glass', [[4.9, 0.1, 0.1, 2.15, 3], [4.2, 0.46, 0.4, 2.4, 3], [3.2, 0.48, 0.42, 2.62, 3], [2.0, 0.44, 0.42, 2.95, 3], [1.2, 0.2, 0.2, 3.05, 3]], 12);
  for (const z of [4.05, 3.1, 2.2]) c.box('oliveDark', 0, z === 4.05 ? 2.62 : z === 3.1 ? 2.84 : 3.14, z, 0.94, 0.06, 0.07);
  // Engines either side of the mast.
  for (const s of [1, -1]) {
    c.body('oliveDark', [[1.6, 0.2, 0.22, 3.1], [1.2, 0.38, 0.38, 3.1], [-1.0, 0.36, 0.36, 3.05], [-1.5, 0.26, 0.26, 3.05]], 12, s * 0.62);
    c.box('dark', s * 0.62, 3.1, 1.62, 0.36, 0.38, 0.05);
    c.add('dark', new CylinderGeometry(0.24, 0.24, 0.08, 12).rotateX(Math.PI / 2), s * 0.62, 3.05, -1.52);
    // Stub wing with a rocket pod and a missile rail.
    c.box('olive', s * 1.55, 2.15, 0.2, 1.7, 0.14, 0.95);
    c.box('owner', s * 2.38, 2.15, 0.2, 0.14, 0.2, 1.05);
    c.add('oliveDark', new CylinderGeometry(0.3, 0.3, 1.5, 14).rotateX(Math.PI / 2), s * 1.45, 1.7, 0.3);
    for (let i = 0; i < 6; i++) c.add('dark', new CylinderGeometry(0.075, 0.075, 0.03, 8).rotateX(Math.PI / 2), s * 1.45 + Math.cos(i * 1.05) * 0.17, 1.7 + Math.sin(i * 1.05) * 0.17, 1.06);
    for (const y of [1.6, 1.86]) c.rod('white', [s * 2.1, y, -0.4], [s * 2.1, y, 1.0], 0.09, 0.06);
    c.rod('oliveDark', [s * 0.6, 1.4, 2.1], [s * 1.0, 0.42, 2.2], 0.09);
    c.wheel(s * 1.08, 0.36, 2.2, 0.36, 0.2);
  }
  c.rod('oliveDark', [0, 2.6, -6.0], [0, 1.6, -6.2], 0.06);
  c.wheel(0, 1.5, -6.2, 0.22, 0.14);
  // Chin gun.
  c.ball('oliveDark', 0, 1.15, 4.5, 0.26);
  c.rod('dark', [0, 1.08, 4.6], [0, 0.98, 6.1], 0.07, 0.05);
  // Tail: fin, tailplane and rotor.
  c.fin('olive', [[2.7, 0, -5.6, 1.3, 0.16], [4.3, 0, -6.4, 0.8, 0.1]]);
  c.fin('owner', [[3.7, 0, -6.08, 1.02, 0.17], [4.35, 0, -6.4, 0.82, 0.12]]);
  c.wing('olive', [[0.1, 2.9, -5.5, 0.7, 0.08], [1.3, 2.9, -5.6, 0.55, 0.06]]);
  c.box('owner', 0, 2.6, -3.4, 0.86, 0.72, 0.5);
  c.add('steel', new CylinderGeometry(0.14, 0.2, 0.7, 12), 0, 3.6, 0);
  c.spin('y', 0, 3.98, 0, (r) => rotor(r, 5.6, 4));
  c.spin('x', 0.32, 3.9, -6.7, (r) => {
    for (let i = 0; i < 4; i++) r.add('dark', new BoxGeometry(0.04, 0.95, 0.14).translate(0, 0.48, 0).rotateX((i * Math.PI) / 2));
  });
  return c.build();
}

/** Nuclear Era gunship: an armoured hull slung between four ducted fans. */
function tiltFan(): Group {
  const c = new Craft();
  c.body('ceramic', [[4.6, 0.2, 0.12, 1.6, 3], [3.8, 0.75, 0.5, 1.7, 3], [1.2, 1.1, 0.85, 1.9, 3.4], [-2.2, 1.05, 0.8, 1.95, 3.4], [-3.9, 0.6, 0.4, 2.1, 3]]);
  c.body('greyDark', [[3.2, 0.5, 0.25, 1.25, 4], [0.4, 0.85, 0.35, 1.15, 4], [-2.6, 0.7, 0.3, 1.25, 4]], 14);
  c.body('glass', [[4.2, 0.1, 0.05, 2.0, 3], [3.3, 0.58, 0.3, 2.15, 3], [1.9, 0.62, 0.32, 2.5, 3], [1.1, 0.3, 0.1, 2.68, 3]], 12);
  c.box('owner', 0, 2.72, -0.9, 0.9, 0.08, 2.2);
  c.fin('owner', [[2.3, 0.55, -2.6, 1.6, 0.12], [3.5, 0.85, -3.6, 0.9, 0.07]], true);
  for (const s of [1, -1]) for (const [z, r] of [[2.1, 1.05], [-2.0, 1.25]]) {
    const x = s * (1.3 + r);
    c.box('greyDark', s * 1.3, 2.05, z, 1.2, 0.26, 0.6);
    c.add('ceramic', new CylinderGeometry(r, r * 0.92, 0.6, 26, 1, true), x, 2.1, z);
    c.add('owner', new TorusGeometry(r, 0.09, 8, 28).rotateX(Math.PI / 2), x, 2.4, z);
    c.add('glow', new TorusGeometry(r * 0.88, 0.05, 6, 28).rotateX(Math.PI / 2), x, 1.82, z);
    c.ball('greyDark', x, 2.15, z, 0.24, 0.3, 0.24);
    c.box('greyDark', x, 1.95, z, r * 1.8, 0.08, 0.12);
    c.spin('y', x, 2.22, z, (f) => {
      for (let i = 0; i < 7; i++) f.add('dark', new BoxGeometry(r * 0.9, 0.04, 0.22).rotateX(0.5).translate(r * 0.46, 0, 0).rotateY((i / 7) * Math.PI * 2));
    });
  }
  // Twin beam cannon under the nose.
  for (const s of [1, -1]) {
    c.rod('steel', [s * 0.42, 1.0, 1.8], [s * 0.42, 0.98, 4.9], 0.13, 0.08);
    for (let i = 0; i < 3; i++) c.add('glow', new CylinderGeometry(0.14, 0.14, 0.09, 12).rotateX(Math.PI / 2), s * 0.42, 0.985, 3.3 + i * 0.55);
  }
  return c.build();
}

/** Twin or quad gun mount pointing up and forward, for the back of a truck. */
function flakGuns(c: Craft, x: number, y: number, z: number, pitch: number, lanes: number[], len: number): void {
  c.add('oliveDark', new CylinderGeometry(0.75, 0.85, 0.25, 18), x, y + 0.1, z);
  for (const s of [1, -1]) c.box('oliveDark', x + s * 0.62, y + 0.6, z - 0.1, 0.12, 0.9, 0.7);
  const [cp, sp] = [Math.cos(pitch), Math.sin(pitch)];
  for (const [i, l] of lanes.entries()) {
    const up = y + 0.85 + (i >= 2 ? 0.34 : 0);
    const o: V = [x + l, up - sp * 0.7, z - cp * 0.7];
    c.rod('steel', o, [x + l, up + sp * 0.5, z + cp * 0.5], 0.17, 0.15, 12);
    c.rod('dark', [x + l, up + sp * 0.5, z + cp * 0.5], [x + l, up + sp * len, z + cp * len], 0.075, 0.06, 10);
    c.rod('steel', [x + l, up + sp * (len - 0.25), z + cp * (len - 0.25)], [x + l, up + sp * len, z + cp * len], 0.11, 0.13, 10);
  }
  c.rod('steel', [x - 0.75, y + 0.85, z], [x + 0.75, y + 0.85, z], 0.1);
  c.box('olive', x, y + 0.95, z + 0.75, 1.9, 1.05, 0.07, -0.25);
}

/** Industrial Era: a bonneted lorry with twin flak guns on its bed. */
function flakTruck(): Group {
  const c = new Craft();
  c.box('oliveDark', 0, 0.85, -0.2, 0.95, 0.22, 6.4);
  c.body('olive', [[3.2, 0.5, 0.42, 1.35, 5], [2.9, 0.56, 0.5, 1.38, 5], [1.6, 0.62, 0.58, 1.45, 5]], 16);
  c.box('steel', 0, 1.3, 3.22, 0.8, 0.75, 0.06);
  for (let i = -3; i <= 3; i++) c.box('dark', i * 0.105, 1.3, 3.26, 0.03, 0.66, 0.03);
  c.box('olive', 0, 1.75, 0.95, 1.9, 1.55, 1.3);
  c.box('canvasDark', 0, 2.58, 0.9, 2.0, 0.14, 1.5);
  c.box('glass', 0, 2.05, 1.62, 1.5, 0.5, 0.04);
  for (const s of [1, -1]) {
    c.box('glass', s * 0.96, 2.05, 0.95, 0.04, 0.5, 0.8);
    c.box('owner', s * 0.965, 1.45, 0.95, 0.04, 0.5, 0.9);
    c.ball('lamp', s * 0.55, 1.5, 3.2, 0.15, 0.15, 0.09);
    // Mudguards.
    c.box('olive', s * 0.95, 1.12, 2.35, 0.46, 0.08, 1.3);
    c.box('olive', s * 0.95, 0.88, 1.5, 0.44, 0.08, 0.9);
    c.wheel(s * 0.95, 0.5, 2.35, 0.5, 0.3);
    for (const z of [-1.1, -2.3]) for (const o of [0, 0.3]) c.wheel(s * (0.8 + o), 0.5, z, 0.5, 0.26);
    c.box('olive', s * 1.18, 1.5, -1.65, 0.07, 0.5, 3.5);
    c.box('owner', s * 1.225, 1.5, -1.65, 0.03, 0.22, 3.5);
  }
  c.box('wood', 0, 1.2, -1.65, 2.35, 0.12, 3.5);
  c.box('olive', 0, 1.5, -3.38, 2.35, 0.5, 0.07);
  flakGuns(c, 0, 1.28, -1.7, 0.85, [-0.3, 0.3], 3.0);
  // Ammunition boxes.
  for (const s of [1, -1]) c.box('oliveDark', s * 0.85, 1.42, -3.0, 0.45, 0.32, 0.5);
  return c.build();
}

/** Tracks, hull and road wheels shared by the later flak carriers. */
function trackedHull(c: Craft, p: Paint, len: number, w: number): void {
  const h = len / 2;
  c.body(p, [[h, w * 0.42, 0.18, 1.05, 6], [h - 0.6, w * 0.5, 0.42, 1.12, 6], [-h + 0.2, w * 0.5, 0.45, 1.15, 6], [-h, w * 0.46, 0.4, 1.15, 6]], 20);
  for (const s of [1, -1]) {
    const x = s * (w * 0.5 + 0.12);
    // Track loop: a stadium outline.
    c.add('dark', new CylinderGeometry(0.42, 0.42, 0.5, 14).rotateZ(Math.PI / 2), x, 0.45, h - 0.55);
    c.add('dark', new CylinderGeometry(0.42, 0.42, 0.5, 14).rotateZ(Math.PI / 2), x, 0.45, -h + 0.5);
    c.box('dark', x, 0.07, 0, 0.5, 0.09, len - 1.05);
    c.box('dark', x, 0.84, 0, 0.5, 0.08, len - 1.05);
    for (let i = 0; i < 6; i++) c.wheel(x, 0.4, -h + 0.95 + (i * (len - 1.9)) / 5, 0.32, 0.44);
    c.box(p, s * (w * 0.5 + 0.12), 0.98, 0, 0.58, 0.1, len - 0.3);
    for (let i = 0; i < 4; i++) c.box(p, s * (w * 0.5 + 0.4), 0.78, -h + 1.1 + (i * (len - 2.2)) / 3, 0.05, 0.36, (len - 2.2) / 3 - 0.06);
  }
}

/** Modern Era: a tracked rocket carrier with four rockets on a raised launcher and a radar. */
function rocketCarrier(): Group {
  const c = new Craft();
  trackedHull(c, 'olive', 6.4, 2.2);
  c.box('olive', 0, 1.75, 2.1, 1.7, 0.5, 1.2);
  c.box('glass', 0, 1.82, 2.72, 1.3, 0.24, 0.04);
  for (const s of [1, -1]) c.ball('lamp', s * 0.85, 1.35, 3.1, 0.1);
  c.add('oliveDark', new CylinderGeometry(0.8, 0.95, 0.45, 20), 0, 1.8, -0.7);
  c.box('olive', 0, 2.25, -0.7, 1.0, 0.7, 1.2);
  c.box('owner', 0.51, 2.3, -0.7, 0.03, 0.4, 0.9);
  c.box('owner', -0.51, 2.3, -0.7, 0.03, 0.4, 0.9);
  const pitch = 0.62;
  const [cp, sp] = [Math.cos(pitch), Math.sin(pitch)];
  for (const s of [1, -1]) for (const k of [0, 1]) {
    const x = s * (0.72 + k * 0.42);
    const y = 2.45;
    const z = -0.9;
    c.rod('oliveDark', [x, y - 0.2 - sp * 1.2, z - cp * 1.2], [x, y - 0.2 + sp * 1.6, z + cp * 1.6], 0.06);
    c.rod('white', [x, y - sp * 1.5, z - cp * 1.5], [x, y + sp * 1.7, z + cp * 1.7], 0.15, 0.15, 12);
    c.rod('red', [x, y + sp * 1.7, z + cp * 1.7], [x, y + sp * 2.35, z + cp * 2.35], 0.15, 0.01, 12);
    c.add('greyDark', new BoxGeometry(0.6, 0.04, 0.4).rotateX(-pitch), x, y - sp * 1.3, z - cp * 1.3);
    c.add('greyDark', new BoxGeometry(0.04, 0.6, 0.4).rotateX(-pitch), x, y - sp * 1.3, z - cp * 1.3);
  }
  // Search radar on a mast, turning.
  c.rod('oliveDark', [0, 2.5, -1.1], [0, 3.5, -1.1], 0.09);
  c.spin('y', 0, 3.7, -1.1, (r) => {
    r.add('olive', new CylinderGeometry(1.0, 1.0, 0.5, 16, 1, true, -0.6, 1.2).translate(0, 0, -0.75));
    r.box('dark', 0, 0, 0.25, 0.1, 0.1, 0.4);
  });
  return c.build();
}

/** Nuclear Era: a low crawler whose dish throws pulses into the sky. */
function pulseCrawler(): Group {
  const c = new Craft();
  trackedHull(c, 'ceramic', 6.2, 2.3);
  c.body('ceramic', [[2.6, 0.7, 0.2, 1.65, 4], [1.9, 0.95, 0.4, 1.75, 4], [-2.3, 1.0, 0.45, 1.75, 4], [-2.8, 0.8, 0.3, 1.7, 4]], 16);
  c.box('glass', 0, 1.9, 2.35, 1.1, 0.2, 0.3, 0.5);
  c.box('owner', 0, 2.2, -1.9, 1.3, 0.06, 0.8);
  for (const s of [1, -1]) {
    c.box('glow', s * 1.02, 1.72, 0, 0.05, 0.1, 3.6);
    c.box('greyDark', s * 0.62, 2.6, -0.3, 0.16, 1.0, 0.5);
  }
  c.add('greyDark', new CylinderGeometry(0.8, 0.9, 0.3, 20), 0, 2.25, -0.3);
  // Emitter: a dish of rings along a raised axis.
  const pitch = 0.8;
  const [cp, sp] = [Math.cos(pitch), Math.sin(pitch)];
  const on = (t: number): V => [0, 2.95 + sp * t, -0.3 + cp * t];
  c.rod('steel', on(-0.7), on(0.5), 0.34, 0.4, 16);
  for (const [t, r] of [[0.55, 0.95], [0.95, 0.75], [1.3, 0.55], [1.6, 0.38]]) {
    c.add(t === 0.55 ? 'greyDark' : 'steel', new TorusGeometry(r, 0.07, 8, 26).rotateX(-pitch), ...on(t));
    c.add('glow', new TorusGeometry(r * 0.88, 0.035, 6, 26).rotateX(-pitch), ...on(t + 0.03));
  }
  c.rod('glow', on(0.5), on(1.9), 0.09, 0.05);
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2 + 0.78;
    const off = (r: number, t: number): V => {
      const p = on(t);
      return [p[0] + Math.cos(a) * r, p[1] + Math.sin(a) * r * cp, p[2] - Math.sin(a) * r * sp];
    };
    c.rod('steel', off(0.95, 0.55), off(0.36, 1.6), 0.03);
  }
  return c.build();
}

/** Register the procedural aircraft and flak vehicles as named models. */
export function registerAir(assets: Assets): void {
  assets.register('proc/biplane', biplane());
  assets.register('proc/airship', airship());
  assets.register('proc/interceptor', interceptor());
  assets.register('proc/arrowhead', arrowhead());
  assets.register('proc/helicopter', helicopter());
  assets.register('proc/tiltfan', tiltFan());
  assets.register('proc/flaktruck', flakTruck());
  assets.register('proc/rocketcarrier', rocketCarrier());
  assets.register('proc/pulsecrawler', pulseCrawler());
}
