import { BufferGeometry, ExtrudeGeometry, Float32BufferAttribute, IcosahedronGeometry, LatheGeometry, Path, PlaneGeometry, Shape, Vector2, Vector3, Euler } from 'three';
import { hash2 } from '../engine/rng';
import type { Works } from './castle3d';
import { DARK, STONE, STONE_DARK, WOOD, WOOD_DARK, type Kit } from './fortKit';

/**
 * The stone castle of the Medieval and Gunpowder Eras: battered curtain walls
 * with machicolated parapets, round towers under flared slate roofs, a
 * twin-towered gatehouse, a chapel and hall in the courtyard, and a tall keep
 * with traceried windows. The camera sees the +X and +Z sides, so the finest
 * work goes there.
 */

const TAU = Math.PI * 2;
/** Dressed limestone: string courses, window frames, capstones. */
export const TRIM = '#e2dccb';

/**
 * A spot on a wall: `out` points away from the masonry, `along` runs beside
 * it. `yaw` turns the outward direction from +X (toward +Z when negative).
 */
export class Face {
  constructor(private k: Kit, private x: number, private z: number, private yaw: number) {}
  private at(out: number, y: number, along: number): Vector3 {
    const c = Math.cos(this.yaw);
    const s = Math.sin(this.yaw);
    return new Vector3(this.x + out * c + along * s, y, this.z - out * s + along * c);
  }
  box(color: string, out: number, y: number, along: number, depth: number, h: number, width: number): void {
    const p = this.at(out, y, along);
    this.k.box(color, p.x, y, p.z, depth, h, width, this.yaw);
  }
  /** Geometry drawn in the (along, up) plane and thick toward the viewer. */
  relief(color: string, geo: BufferGeometry, out: number, y: number, along: number): void {
    this.k.add(geo, color, this.at(out, y, along), new Euler(0, this.yaw + Math.PI / 2, 0));
  }
  /** Geometry drawn in the (out, up) plane and extruded along the wall. */
  profile(color: string, geo: BufferGeometry, out: number, y: number, along: number): void {
    this.k.add(geo, color, this.at(out, y, along), new Euler(0, this.yaw, 0));
  }
  point(out: number, along: number): Vector3 {
    return this.at(out, 0, along);
  }
}

/** Outline of a pointed (gothic) arch, standing on y = 0 and centred on x = 0. */
function archPath<T extends Path>(p: T, w: number, h: number): T {
  const r = w / 2;
  const spring = Math.max(0, h - w * 0.95);
  p.moveTo(-r, 0);
  p.lineTo(-r, spring);
  p.quadraticCurveTo(-r * 0.92, spring + (h - spring) * 0.62, 0, h);
  p.quadraticCurveTo(r * 0.92, spring + (h - spring) * 0.62, r, spring);
  p.lineTo(r, 0);
  p.closePath();
  return p;
}
export const flat = (s: Shape, depth: number): BufferGeometry => new ExtrudeGeometry(s, { depth, bevelEnabled: false, curveSegments: 5 });
export const arch = (w: number, h: number, depth: number): BufferGeometry => flat(archPath(new Shape(), w, h), depth);
export function archFrame(w: number, h: number, rim: number, depth: number): BufferGeometry {
  const s = archPath(new Shape(), w + rim * 2, h + rim * 1.5);
  s.holes.push(archPath(new Path(), w, h));
  return flat(s, depth);
}

/** Lamplit pointed window in a dressed stone frame, with a mullion when wide enough. */
export function gothicWindow(f: Face, out: number, y: number, along: number, w: number, h: number): void {
  f.relief('glass', arch(w, h, 0.012), out, y, along);
  f.relief(TRIM, archFrame(w, h, 0.028, 0.045), out, y, along);
  f.box(TRIM, out + 0.03, y - 0.035, along, 0.07, 0.035, w + 0.1);
  if (w < 0.13) return;
  f.box(TRIM, out + 0.018, y, along, 0.025, h * 0.72, 0.016);
  f.box(TRIM, out + 0.018, y + h * 0.42, along, 0.022, 0.014, w);
}

/** Cross-shaped arrow loop. */
export function arrowLoop(f: Face, out: number, y: number, along = 0): void {
  f.box(TRIM, out, y - 0.015, along, 0.018, 0.16, 0.045);
  f.box(DARK, out, y, along, 0.026, 0.13, 0.018);
  f.box(DARK, out, y + 0.07, along, 0.026, 0.018, 0.052);
}

/** Bell-curved conical roof with a lead collar and a finial. Returns its top. */
export function spire(k: Kit, x: number, y: number, z: number, r: number, h: number, gilded: boolean, seg = 24): number {
  const pts = [[0.02, -0.02], [1.16, 0], [1.13, 0.025], [0.93, 0.13], [0.72, 0.3], [0.47, 0.54], [0.22, 0.79], [0.03, 1]];
  k.add(new LatheGeometry(pts.map(([a, b]) => new Vector2(a * r, b * h)), seg), 'team', new Vector3(x, y, z));
  k.cyl(TRIM, x, y - 0.035, z, r * 1.08, r, 0.035, seg);
  const metal = gilded ? 'gold' : 'bronze';
  k.cyl(metal, x, y + h * 0.95, z, 0.012, 0.035, h * 0.05 + 0.05, 8);
  k.ball(metal, x, y + h + 0.06, z, 0.032);
  k.cyl(metal, x, y + h + 0.07, z, 0.003, 0.012, 0.13, 6);
  return y + h + 0.2;
}

/** A ribbed lead dome with a lantern (Gunpowder Era turrets). Returns its top. */
export function cupola(k: Kit, x: number, y: number, z: number, r: number, gilded: boolean): number {
  const pts = [[1.12, 0], [1.1, 0.06], [1.02, 0.35], [0.8, 0.72], [0.45, 1], [0.24, 1.12], [0.2, 1.2]];
  k.add(new LatheGeometry(pts.map(([a, b]) => new Vector2(a * r, b * r)), 20), 'team', new Vector3(x, y, z));
  k.cyl(TRIM, x, y - 0.035, z, r * 1.12, r, 0.04, 20);
  k.cyl('glass', x, y + r * 1.18, z, r * 0.17, r * 0.17, 0.09, 8);
  k.cyl(TRIM, x, y + r * 1.18 + 0.09, z, r * 0.28, r * 0.24, 0.02, 8);
  const metal = gilded ? 'gold' : 'bronze';
  k.cone(metal, x, y + r * 1.18 + 0.11, z, r * 0.24, 0.12, 8);
  k.ball(metal, x, y + r * 1.18 + 0.25, z, 0.026);
  return y + r * 1.18 + 0.28;
}

/** A pitched or hipped roof on a rectangle; the ridge runs along X. `ridge` = `l` gives gables. */
export function pitched(l: number, w: number, h: number, ridge: number): BufferGeometry {
  const [a, b, r] = [l / 2, w / 2, ridge / 2];
  const v = { a: [-a, 0, b], b: [a, 0, b], c: [a, 0, -b], d: [-a, 0, -b], e: [-r, h, 0], f: [r, h, 0] };
  const tris = [v.a, v.b, v.f, v.a, v.f, v.e, v.c, v.d, v.e, v.c, v.e, v.f, v.b, v.c, v.f, v.d, v.a, v.e];
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(tris.flat(), 3));
  g.computeVertexNormals();
  return g;
}

/** Merlon with a sloping capstone and, on every other one, an arrow slit. */
export function merlon(f: Face, out: number, y: number, along: number, w: number, loop: boolean): void {
  f.box(STONE, out, y, along, 0.085, 0.13, w);
  f.box(TRIM, out, y + 0.13, along, 0.115, 0.025, w + 0.03);
  f.box(TRIM, out, y + 0.155, along, 0.06, 0.018, w);
  if (loop) f.box(DARK, out + 0.036, y + 0.02, along, 0.02, 0.09, 0.018);
}

/** Round parapet carried on corbels, as wide as `r`. */
function ringParapet(k: Kit, x: number, y: number, z: number, r: number, shaft: number): void {
  const n = Math.max(10, Math.round(r * 40));
  for (let i = 0; i < n; i++) {
    const f = new Face(k, x, z, ((i + 0.5) / n) * TAU);
    f.box(TRIM, (shaft + r) / 2 - 0.01, y - 0.1, 0, r - shaft + 0.02, 0.06, 0.035);
    f.box(TRIM, shaft + (r - shaft) * 0.3, y - 0.16, 0, (r - shaft) * 0.6, 0.07, 0.035);
  }
  k.cyl(STONE, x, y - 0.045, z, r, r, 0.13, 28);
  k.cyl(TRIM, x, y - 0.05, z, r + 0.018, r + 0.018, 0.025, 28);
  const m = Math.max(7, Math.round(r * 24));
  for (let i = 0; i < m; i++) merlon(new Face(k, x, z, (i / m) * TAU + 0.12), r - 0.05, y + 0.085, 0, ((TAU * r) / m) * 0.56, i % 2 === 0);
}

interface DrumOptions {
  gilded: boolean;
  /** Slim side turret hung on the shaft at this angle (toward +Z when negative). */
  tourelle?: number;
  dome?: boolean;
  roof?: number;
}

/** Round tower: battered foot, string courses, windows, machicolated parapet and a flared roof. Returns its top. */
export function drum(k: Kit, x: number, z: number, r: number, h: number, o: DrumOptions): number {
  const foot = [[r * 1.42, 0], [r * 1.38, 0.06], [r * 1.16, 0.3], [r * 1.03, 0.48], [r, 0.5]].map(([a, b]) => new Vector2(a, b));
  k.add(new LatheGeometry(foot, 28), STONE_DARK, new Vector3(x, 0, z));
  k.cyl(TRIM, x, 0.48, z, r * 1.05, r * 1.07, 0.035, 28);
  k.cyl(STONE, x, 0.5, z, r * 0.97, r, h - 0.5, 28);
  k.cyl(TRIM, x, h * 0.66, z, r * 1.02, r * 1.04, 0.03, 28);
  ringParapet(k, x, h, z, r * 1.24, r * 0.97);
  // Upper windows and loops on the sides the camera sees.
  for (const a of [0.15, -Math.PI / 4, -Math.PI / 2 - 0.15]) {
    const f = new Face(k, x, z, a);
    if (a === -Math.PI / 4) gothicWindow(f, r * 0.96, h * 0.72, 0, 0.075, 0.2);
    else arrowLoop(f, r * 0.975, h * 0.74);
    arrowLoop(f, r * 0.985, Math.max(0.56, h * 0.42));
  }
  if (o.tourelle !== undefined) {
    const [tx, tz] = [x + Math.cos(o.tourelle) * r * 1.12, z - Math.sin(o.tourelle) * r * 1.12];
    const tr = r * 0.36;
    k.add(new LatheGeometry([[0.01, -0.3], [tr * 0.35, -0.24], [tr * 0.5, -0.16], [tr * 0.8, -0.1], [tr, 0]].map(([a, b]) => new Vector2(a, b)), 16), TRIM, new Vector3(tx, h * 0.75, tz));
    k.cyl(STONE, tx, h * 0.75, tz, tr, tr, h * 0.25 + 0.3, 16);
    k.cyl(TRIM, tx, h + 0.06, tz, tr * 1.1, tr * 1.1, 0.025, 16);
    arrowLoop(new Face(k, tx, tz, o.tourelle), tr, h * 0.82);
    spire(k, tx, h + 0.33, tz, tr * 1.08, r * 1.5, o.gilded, 16);
  }
  const lift = 0.3;
  k.cyl(STONE, x, h, z, r * 0.8, r * 0.8, lift, 24);
  if (o.dome) return cupola(k, x, h + lift, z, r * 0.84, o.gilded);
  const top = o.roof ?? r * 2.9;
  // Little dormers half way up the slates.
  for (const a of [0, -Math.PI / 2]) {
    const f = new Face(k, x, z, a);
    f.box(TRIM, r * 0.62, h + lift + top * 0.17, 0, 0.16, 0.1, 0.09);
    f.box('glass', r * 0.62 + 0.076, h + lift + top * 0.17 + 0.02, 0, 0.015, 0.065, 0.045);
    f.profile('team', dormerRoof(), r * 0.62, h + lift + top * 0.17 + 0.1, 0);
  }
  return spire(k, x, h + lift, z, r * 0.88, top, o.gilded);
}

/** Tiny gable over a dormer, ridge pointing outward. */
function dormerRoof(): BufferGeometry {
  return pitched(0.2, 0.13, 0.11, 0.2);
}

/** Curtain wall centred on (x, z) facing `yaw`: battered foot, corbelled parapet, buttresses and wall-walk. */
function curtain(k: Kit, x: number, z: number, yaw: number, len: number, h: number, seen: boolean): void {
  const f = new Face(k, x, z, yaw);
  const s = new Shape();
  s.moveTo(-0.15, 0);
  for (const [a, b] of [[0.3, 0], [0.27, 0.08], [0.16, 0.36], [0.15, 0.42], [0.15, h], [-0.15, h]]) s.lineTo(a, b);
  s.closePath();
  const body = flat(s, len);
  body.translate(0, 0, -len / 2);
  f.profile(STONE, body, 0, 0, 0);
  f.box(TRIM, 0.155, 0.4, 0, 0.04, 0.03, len);
  f.box(WOOD, -0.02, h, 0, 0.26, 0.02, len);
  f.box(STONE, 0.19, h - 0.045, 0, 0.12, 0.13, len);
  f.box(TRIM, 0.195, h - 0.05, 0, 0.145, 0.025, len);
  f.box(STONE, -0.16, h, 0, 0.05, 0.08, len);
  const n = Math.round(len / 0.105);
  for (let i = 0; seen && i < n; i++) {
    const u = -len / 2 + ((i + 0.5) / n) * len;
    f.box(TRIM, 0.19, h - 0.1, u, 0.09, 0.06, 0.035);
    f.box(TRIM, 0.17, h - 0.15, u, 0.05, 0.06, 0.035);
  }
  const m = Math.round(len / 0.21);
  for (let i = 0; i < m; i++) merlon(f, 0.2, h + 0.085, -len / 2 + ((i + 0.5) / m) * len, 0.12, i % 2 === 0);
  if (!seen) return;
  // Stepped buttresses with loops between them.
  const b = Math.max(1, Math.round(len / 0.75));
  for (let i = 0; i < b; i++) {
    const u = -len / 2 + ((i + 1) / (b + 1)) * len;
    f.profile(STONE, buttress(h * 0.8, 0.11), 0.14, 0, u);
  }
  for (let i = 0; i <= b; i++) arrowLoop(f, 0.152, h * 0.52, -len / 2 + ((i + 0.5) / (b + 1)) * len);
}

/** A buttress stepping back twice, with sloped weatherings. */
export function buttress(h: number, w: number): BufferGeometry {
  const s = new Shape();
  s.moveTo(-0.02, 0);
  for (const [a, b] of [[0.2, 0], [0.17, h * 0.5], [0.11, h * 0.6], [0.1, h * 0.88], [0, h], [-0.02, h]]) s.lineTo(a, b);
  s.closePath();
  const g = flat(s, w);
  g.translate(0, 0, -w / 2);
  return g;
}

/** A long heraldic banner: team cloth, gilt border and a sun over a chevron. */
export function herald(f: Face, out: number, top: number, along: number, w: number, h: number): void {
  const s = new Shape();
  s.moveTo(-w / 2, 0);
  for (const [a, b] of [[w / 2, 0], [w / 2, -h], [w / 4, -h + w * 0.28], [0, -h], [-w / 4, -h + w * 0.28], [-w / 2, -h]]) s.lineTo(a, b);
  s.closePath();
  f.relief('cloth', flat(s, 0.018), out, top, along);
  const g = out + 0.022;
  for (const e of [-1, 1]) f.box('gilt', g, top - h * 0.97, along + e * (w / 2 - 0.012), 0.008, h * 0.96, 0.012);
  f.box('gilt', g, top - 0.035, along, 0.008, 0.014, w);
  const sun = new Shape();
  for (let i = 0; i < 24; i++) {
    const r = w * (i % 2 ? 0.17 : 0.3);
    const a = (i / 24) * TAU;
    if (i) sun.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    else sun.moveTo(r, 0);
  }
  f.relief('gilt', flat(sun, 0.01), g - 0.004, top - h * 0.34, along);
  const chev = new Shape();
  const c = w * 0.34;
  chev.moveTo(-c, -c * 0.7);
  for (const [a, b] of [[0, 0], [c, -c * 0.7], [c, -c * 0.7 - 0.03], [0, -0.03], [-c, -c * 0.7 - 0.03]]) chev.lineTo(a, b);
  f.relief('gilt', flat(chev, 0.01), g - 0.004, top - h * 0.58, along);
  f.box(WOOD_DARK, out + 0.012, top, along, 0.035, 0.028, w * 1.22);
  for (const e of [-1, 1]) f.box('gilt', out + 0.012, top - 0.004, along + e * w * 0.63, 0.04, 0.036, 0.022);
}

/** Flagpole with a rippling swallow-tailed flag. */
export function flag(k: Kit, x: number, y: number, z: number, h: number, size = 0.36): void {
  k.cyl('iron', x, y, z, 0.009, 0.015, h, 6);
  k.ball('gold', x, y + h + 0.015, z, 0.024);
  const g = new PlaneGeometry(size, size * 0.5, 14, 2);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const u = p.getX(i) / size + 0.5;
    const v = p.getY(i) / (size * 0.25);
    // Ripples grow toward the fly, whose middle is cut back into a swallow tail.
    if (u > 0.8) p.setX(i, p.getX(i) - (1 - Math.abs(v)) * size * 0.22 * ((u - 0.8) / 0.2));
    p.setZ(i, Math.sin(u * 8) * 0.045 * u);
    p.setY(i, p.getY(i) * (1 - u * 0.12) - u * u * 0.03);
  }
  g.computeVertexNormals();
  g.rotateY(0.45);
  k.add(g, 'cloth', new Vector3(x + Math.cos(0.45) * (size / 2), y + h - size * 0.27, z - Math.sin(0.45) * (size / 2)));
}

/** Ivy climbing a wall face from the ground. */
export function ivy(f: Face, out: number, along: number, w: number, h: number, seed: number): void {
  for (let i = 0; i < 170; i++) {
    const v = hash2(i, seed, 5) ** 1.5;
    const u = (hash2(i, seed, 6) - 0.5) * w * (1.05 - v * 0.75) + Math.sin(v * 7 + seed) * w * 0.13;
    const s = 0.045 + hash2(i, seed, 7) * 0.035;
    const leaf = new PlaneGeometry(s, s);
    leaf.rotateZ(hash2(i, seed, 8) * 3);
    leaf.rotateX((hash2(i, seed, 9) - 0.75) * 0.9);
    leaf.rotateY((hash2(i, seed, 10) - 0.5) * 1.1);
    // The battered foot leans out below 0.4.
    f.relief(i % 3 ? 'ivy' : 'ivyDark', leaf, out + 0.02 + Math.max(0, 0.4 - v * h) * 0.34 + hash2(i, seed, 11) * 0.03, v * h + 0.03, along + u);
  }
}

/** Boulders and shrubs hugging the foot of the walls, so the castle grows out of the ground. */
function foundations(k: Kit, W: number): void {
  for (let i = 0; i < 46; i++) {
    const side = Math.floor(hash2(i, 3, 21) * 4);
    const t = (hash2(i, 3, 22) - 0.5) * 2 * W;
    const o = W + 0.24 + hash2(i, 3, 23) * 0.12;
    const [x, z] = [[o, t], [t, o], [-o, t], [t, -o]][side];
    if (side === 1 && Math.abs(x) < 0.75) continue;
    const s = 0.05 + hash2(i, 3, 24) * 0.09;
    if (i % 4 === 0) {
      // A shrub: a loose ball of leaves.
      for (let b = 0; b < 26; b++) {
        const a = hash2(i, b, 31) * TAU;
        const up = hash2(i, b, 32);
        const d = s * 1.3 * Math.sqrt(1 - up * up * 0.8);
        k.add(new PlaneGeometry(0.06, 0.06), b % 3 ? 'ivy' : 'ivyDark', new Vector3(x + Math.cos(a) * d, 0.02 + up * s * 1.8, z + Math.sin(a) * d), new Euler(a, up * 3, b));
      }
    } else k.add(new IcosahedronGeometry(s, 0), STONE_DARK, new Vector3(x, s * 0.25, z), new Euler(i, i * 2, 0), new Vector3(1.2, 0.8, 1));
  }
}

/** Twin-towered gatehouse facing +Z: pointed portal, portcullis, drawbridge on chains, arms and torches. */
function gatehouse(k: Kit, W: number, h: number, guns: boolean, level: number): void {
  const gilded = level >= 3;
  const gh = h + 0.42;
  for (const s of [-1, 1]) drum(k, s * 0.44, W + 0.06, 0.2, gh, { gilded, dome: guns, roof: 0.62 + level * 0.05 });
  k.box(STONE, 0, 0, W, 0.62, gh - 0.02, 0.5);
  const f = new Face(k, 0, W + 0.25, -Math.PI / 2);
  // Portal: three receding arches, then the dark passage behind an iron grille.
  f.relief(DARK, arch(0.32, 0.56, 0.01), 0, 0, 0);
  for (const [w, d] of [[0.32, 0.05], [0.38, 0.035], [0.44, 0.02]]) f.relief(w === 0.38 ? STONE_DARK : TRIM, archFrame(w, 0.24 + w, 0.032, d), 0, 0, 0);
  for (let i = 0; i < 6; i++) f.box('iron', 0.022, 0.12, -0.125 + i * 0.05, 0.014, 0.42 - Math.abs(i - 2.5) * 0.055, 0.012);
  for (const y of [0.17, 0.26, 0.35, 0.43]) f.box('iron', 0.025, y, 0, 0.014, 0.012, 0.27 - Math.max(0, y - 0.3) * 0.5);
  // Coat of arms over the arch.
  const shield = new Shape();
  shield.moveTo(-0.08, 0.17);
  shield.lineTo(0.08, 0.17);
  shield.lineTo(0.08, 0.08);
  shield.quadraticCurveTo(0.075, 0.02, 0, -0.02);
  shield.quadraticCurveTo(-0.075, 0.02, -0.08, 0.08);
  shield.closePath();
  const rim = flat(shield, 0.02);
  rim.scale(1.22, 1.15, 1);
  f.relief('gold', rim, 0, gh - 0.42, 0);
  f.relief('cloth', flat(shield, 0.03), 0, gh - 0.41, 0);
  f.box('gold', 0.034, gh - 0.42, 0, 0.012, 0.18, 0.02);
  f.box('gold', 0.034, gh - 0.34, 0, 0.012, 0.02, 0.15);
  // Fighting gallery between the towers.
  for (let i = 0; i < 4; i++) f.box(TRIM, 0.05, gh - 0.16, -0.15 + i * 0.1, 0.1, 0.09, 0.035);
  f.box(STONE, 0.02, gh - 0.07, 0, 0.18, 0.16, 0.5);
  f.box(TRIM, 0.03, gh - 0.075, 0, 0.19, 0.025, 0.5);
  for (const a of [-0.12, 0.04, 0.2]) merlon(f, 0.07, gh + 0.09, a - 0.04, 0.1, true);
  // Drawbridge, chains, torches and flanking banners.
  for (let i = 0; i < 7; i++) f.box(i % 2 ? WOOD : WOOD_DARK, 0.05 + i * 0.055, 0.025, 0, 0.05, 0.035, 0.4);
  for (const s of [-1, 1]) {
    f.box('iron', 0.21, 0.05, s * 0.18, 0.4, 0.015, 0.025);
    const a = f.point(0.38, s * 0.18);
    k.tube('iron', a.x, 0.07, a.z, 0.6, 0.008, 0.008, Math.atan2(0.5, 0.36), Math.PI / 2);
    const t = new Face(k, s * 0.44, W + 0.06, -Math.PI / 2 + s * -0.15);
    herald(t, 0.205, gh * 0.64, 0, 0.13, 0.42);
    const p = f.point(0.1, s * 0.255);
    k.cyl('iron', p.x, 0.42, p.z, 0.026, 0.012, 0.07, 8);
    k.ball('fire', p.x, 0.51, p.z, 0.028);
  }
}

/** Chapel in the courtyard: buttressed nave, traceried windows, rose window and a slender spire. */
function chapel(k: Kit, x: number, z: number, gilded: boolean): void {
  const [l, w, h] = [0.86, 0.46, 0.88];
  k.box(STONE, x, 0, z, w, h, l);
  const roof = pitched(l + 0.08, w + 0.12, 0.42, l + 0.08);
  roof.rotateY(Math.PI / 2);
  k.add(roof, 'team', new Vector3(x, h, z));
  k.box('bronze', x, h + 0.41, z, 0.025, 0.03, l + 0.08);
  const e = new Face(k, x + w / 2, z, 0);
  for (let i = 0; i < 3; i++) gothicWindow(e, 0, 0.42, -0.27 + i * 0.27, 0.11, 0.34);
  for (let i = 0; i < 4; i++) {
    e.box(TRIM, 0.05, 0, -0.41 + i * 0.27, 0.12, 0.74, 0.05);
    k.cone(TRIM, x + w / 2 + 0.05, 0.74, z - 0.41 + i * 0.27, 0.045, 0.16, 4, Math.PI / 4);
  }
  // Gable front with a rose window.
  const f = new Face(k, x, z + l / 2, -Math.PI / 2);
  k.cyl(TRIM, x, h + 0.36, z + 0.26, 0.085, 0.1, 0.26, 8);
  spire(k, x, h + 0.62, z + 0.26, 0.1, 0.62, gilded, 8);
  for (let i = 0; i < 8; i++) f.box(TRIM, 0.02 , h - 0.14 + Math.sin((i / 8) * TAU) * 0.09, Math.cos((i / 8) * TAU) * 0.09, 0.03, 0.03, 0.03);
}

/** Great hall: a long timber-framed range with dormers and a smoking chimney stack. */
function greatHall(k: Kit, x: number, z: number): void {
  const [l, w, h] = [0.8, 0.44, 0.82];
  k.box(STONE, x, 0, z, l, 0.4, w);
  k.box('#d9cdb4', x, 0.4, z, l, h - 0.4, w);
  const f = new Face(k, x, z + w / 2, -Math.PI / 2);
  for (let i = 0; i <= 5; i++) f.box(WOOD_DARK, 0.008, 0.4, -l / 2 + (i / 5) * l, 0.03, h - 0.4, 0.035);
  for (const y of [0.4, 0.59, h - 0.04]) f.box(WOOD_DARK, 0.008, y, 0, 0.03, 0.035, l + 0.03);
  for (let i = 0; i < 5; i += 2) f.box('glass', 0.01, 0.64, -l / 2 + ((i + 0.5) / 5) * l, 0.02, 0.11, 0.08);
  k.add(pitched(l + 0.12, w + 0.16, 0.4, l + 0.12), 'team', new Vector3(x, h, z));
  k.box('bronze', x, h + 0.39, z, l + 0.12, 0.03, 0.025);
  k.box(STONE, x - 0.2, h + 0.1, z - 0.1, 0.12, 0.5, 0.1);
  k.box(TRIM, x - 0.2, h + 0.6, z - 0.1, 0.16, 0.03, 0.14);
}

/** The keep: tall, buttressed, with traceried windows, a machicolated crown and turrets under spires. Returns its roof line and top. */
export function keep(k: Kit, x: number, z: number, r: number, kh: number, guns: boolean, level: number): number {
  const gilded = level >= 3;
  k.cyl(STONE_DARK, x, 0, z, r * 1.44, r * 1.75, 0.55, 4, Math.PI / 4);
  k.box(STONE, x, 0.4, z, r * 2, kh - 0.4, r * 2);
  for (const y of [1.02, kh * 0.62]) k.box(TRIM, x, y, z, r * 2 + 0.05, 0.035, r * 2 + 0.05);
  // Clasping corner buttresses.
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    k.box(STONE, x + sx * (r - 0.05), 0, z + sz * (r - 0.05), 0.24, kh * 0.62, 0.24);
    k.box(TRIM, x + sx * (r - 0.05), kh * 0.62, z + sz * (r - 0.05), 0.26, 0.035, 0.26);
  }
  for (const [f, hidden] of [[new Face(k, x + r, z, 0), false], [new Face(k, x, z + r, -Math.PI / 2), false], [new Face(k, x - r, z, Math.PI), true], [new Face(k, x, z - r, Math.PI / 2), true]] as [Face, boolean][]) {
    const n = 11;
    for (let i = 0; i < n; i++) {
      const u = -r + ((i + 0.5) / n) * 2 * r;
      f.box(TRIM, 0.055, kh - 0.11, u, 0.13, 0.07, 0.045);
      f.box(TRIM, 0.03, kh - 0.18, u, 0.08, 0.08, 0.045);
    }
    f.box(STONE, 0.07, kh - 0.05, 0, 0.12, 0.17, r * 2 + 0.26);
    f.box(gilded ? 'gold' : TRIM, 0.075, kh - 0.055, 0, 0.14, 0.03, r * 2 + 0.29);
    const m = 6;
    for (let i = 0; i < m; i++) merlon(f, 0.085, kh + 0.12, -r + ((i + 0.5) / m) * 2 * r, 0.13, i % 2 === 0);
    if (hidden) continue;
    for (const s of [-1, 1]) {
      gothicWindow(f, 0, kh * 0.68, s * r * 0.56, 0.15, 0.4);
      gothicWindow(f, 0, 1.12, s * r * 0.56, 0.12, 0.3);
    }
    herald(f, 0.03, kh * 0.95 - 0.12, 0, 0.27, 0.92 + level * 0.06);
  }
  k.box(STONE_DARK, x, kh - 0.02, z, r * 2 + 0.1, 0.05, r * 2 + 0.1);

  // Corner turrets on corbelled brackets; the front one stays low while the great gun needs a clear field.
  const corners = guns ? [[1, -1], [-1, 1], [-1, -1]] : level >= 2 ? [[1, -1], [-1, 1], [-1, -1], [1, 1]] : [[1, -1], [-1, 1], [-1, -1]];
  for (const [sx, sz] of corners) {
    const [tx, tz] = [x + sx * (r + 0.02), z + sz * (r + 0.02)];
    const tr = 0.17;
    const up = sx + sz < 0 ? 0.62 : 0.42;
    k.add(new LatheGeometry([[0.01, -0.36], [0.06, -0.3], [0.07, -0.22], [0.12, -0.14], [0.13, -0.08], [tr, 0]].map(([a, b]) => new Vector2(a, b)), 18), TRIM, new Vector3(tx, kh - 0.42, tz));
    k.cyl(STONE, tx, kh - 0.42, tz, tr, tr, 0.42 + up, 18);
    k.cyl(TRIM, tx, kh + 0.06, tz, tr * 1.08, tr * 1.08, 0.025, 18);
    for (const a of [0, -Math.PI / 4, -Math.PI / 2]) gothicWindow(new Face(k, tx, tz, a), tr - 0.008, kh + up - 0.26, 0, 0.05, 0.16);
    if (guns) cupola(k, tx, kh + up, tz, tr * 1.05, gilded);
    else spire(k, tx, kh + up, tz, tr * 1.14, 0.72 + level * 0.06, gilded, 18);
  }
  if (guns) return kh + 1.1;

  // Steep hipped roof with dormers, chimneys and a gilt ridge.
  const rh = 0.86 + level * 0.06;
  k.box(STONE, x, kh, z, r * 1.62, 0.16, r * 1.62);
  k.add(pitched(r * 1.8, r * 1.8, rh, r * 0.62), 'team', new Vector3(x, kh + 0.16, z));
  k.box('bronze', x, kh + 0.15 + rh, z, r * 0.66, 0.035, 0.03);
  for (let i = 0; i < 6; i++) k.cone(gilded ? 'gold' : 'bronze', x - r * 0.3 + (i / 5) * r * 0.6, kh + 0.18 + rh, z, 0.016, 0.08, 6);
  for (const [f, us] of [[new Face(k, x + r * 0.62, z, 0), [0]], [new Face(k, x, z + r * 0.6, -Math.PI / 2), level >= 2 ? [-0.2, 0.2] : [0]]] as [Face, number[]][]) for (const u of us) {
    f.box(TRIM, 0, kh + 0.2, u, 0.26, 0.24, 0.17);
    gothicWindow(f, 0.125, kh + 0.23, u, 0.08, 0.18);
    f.profile('team', pitched(0.34, 0.24, 0.2, 0.34), 0, kh + 0.43, u);
  }
  for (const [cx, cz] of [[-0.34, -0.2], [0.3, -0.36]]) {
    k.box(STONE, x + cx, kh + 0.2, z + cz, 0.11, rh * 0.95, 0.11);
    k.box(TRIM, x + cx, kh + 0.2 + rh * 0.95, z + cz, 0.15, 0.035, 0.15);
  }
  flag(k, x, kh + 0.18 + rh, z, 0.62, 0.46);
  return kh + rh + 0.9;
}

/** Star-fort bastion at a corner: an arrowhead of sloped masonry with cannon and a domed sentry box. */
function bastion(k: Kit, sx: number, sz: number, W: number, h: number, level: number): void {
  const [x, z] = [sx * W * 0.98, sz * W * 0.98];
  const Q = Math.PI / 4;
  const e = 0.46; // half-width of the gun deck
  k.cyl(STONE, x, 0, z, e * 1.44, e * 1.8, h, 4, Q);
  k.box(TRIM, x, h - 0.06, z, e * 2 + 0.08, 0.04, e * 2 + 0.08);
  k.box(STONE_DARK, x, h, z, e * 2, 0.05, e * 2);
  // Parapet with embrasures for the guns.
  for (const yaw of [0, -Math.PI / 2, Math.PI, Math.PI / 2]) {
    const f = new Face(k, x, z, yaw);
    f.box(STONE, e - 0.05, h, 0, 0.12, 0.09, e * 2);
    for (const u of [-0.36, -0.12, 0.12, 0.36]) {
      f.box(STONE, e - 0.05, h + 0.09, u, 0.12, 0.08, 0.15);
      f.box(TRIM, e - 0.05, h + 0.17, u, 0.14, 0.02, 0.17);
    }
  }
  const a = Math.atan2(sz, sx);
  for (const d of level >= 3 ? [-0.85, 0, 0.85] : [-0.55, 0.55]) {
    const [c, s] = [Math.cos(a + d), Math.sin(a + d)];
    k.tube('bronze', x - c * 0.1, h + 0.24, z - s * 0.1, 0.56, 0.07, 0.048, 0.04, -(a + d));
    k.tube('bronze', x + c * 0.43, h + 0.26, z + s * 0.43, 0.04, 0.062, 0.062, 0.04, -(a + d));
    k.box(WOOD_DARK, x, h + 0.13, z, 0.3, 0.07, 0.12, -(a + d));
    for (const w of [-1, 1]) k.tube(WOOD, x + c * 0.06 - s * 0.075 * w, h + 0.19, z + s * 0.06 + c * 0.075 * w, 0.025, 0.07, 0.07, 0, -(a + d) - Math.PI / 2);
  }
  for (let i = 0; i < 3; i++) k.ball('iron', x - Math.cos(a) * 0.3 + (i - 1) * 0.06, h + 0.17, z - Math.sin(a) * 0.3, 0.035);
}

export function stoneCastle(k: Kit, w: Kit, era: number, level: number): Works {
  const guns = era >= 4;
  const gilded = level >= 3;
  const W = 1.46;
  const h = 0.86 + level * 0.06;
  k.box(STONE_DARK, 0, 0, 0, 2 * W, 0.05, 2 * W);
  foundations(k, W);

  // Curtain walls; the +Z side leaves room for the gatehouse.
  curtain(k, W, 0, 0, 2 * W, h, true);
  curtain(k, -W, 0, Math.PI, 2 * W, h, false);
  curtain(k, 0, -W, Math.PI / 2, 2 * W, h, false);
  for (const s of [-1, 1]) curtain(k, s * 0.98, W, -Math.PI / 2, 0.96, h, true);

  if (guns) for (const [sx, sz] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) bastion(k, sx, sz, W, h, level);
  else {
    const th = 1.28 + level * 0.12;
    drum(k, W, W, 0.29, th, { gilded, tourelle: level >= 2 ? 0.25 : undefined });
    drum(k, W, -W, 0.29, th + 0.18, { gilded, tourelle: level >= 2 ? -0.7 : undefined });
    drum(k, -W, W, 0.29, th + 0.18, { gilded, tourelle: level >= 2 ? -0.87 : undefined });
    drum(k, -W, -W, 0.31, th + 0.4, { gilded });
    flag(k, W, th + 1.24, W, 0.24, 0.26);
  }
  gatehouse(k, W, h, guns, level);
  ivy(new Face(k, W, -0.62, 0), 0.15, 0, 0.55, h * 0.95, 4);
  ivy(new Face(k, 1.05, W, -Math.PI / 2), 0.15, 0, 0.4, h * 0.75, 9);

  chapel(k, 0.86, -0.32, gilded);
  greatHall(k, -0.82, 0.86);
  // A well and stores in the yard.
  k.cyl(STONE, 0.35, 0.05, 0.75, 0.12, 0.12, 0.12, 14);
  for (const s of [-1, 1]) k.box(WOOD_DARK, 0.35 + s * 0.12, 0.05, 0.75, 0.025, 0.36, 0.025);
  k.add(pitched(0.34, 0.26, 0.14, 0.34), 'team', new Vector3(0.35, 0.4, 0.75));
  for (const [x, z] of [[0.8, 0.9], [0.95, 0.96], [0.86, 1.05]]) {
    k.cyl(WOOD, x, 0.05, z, 0.065, 0.065, 0.16, 10);
    k.cyl('iron', x, 0.11, z, 0.069, 0.069, 0.018, 10);
  }

  const at = guns ? -0.3 : -0.42;
  const kh = 2.02 + level * 0.24;
  const height = keep(k, at, at, 0.66, kh, guns, level);
  if (!guns) return { height, muzzle: kh * 0.8 };

  // The great bronze gun turns on a stone platform; its pivot is the castle's centre.
  k.cyl(STONE, 0, kh, 0, 0.36, 0.38, 0.14, 24);
  k.cyl('iron', 0, kh + 0.14, 0, 0.33, 0.33, 0.02, 24);
  w.box(WOOD, -0.1, 0.02, 0, 0.66, 0.16, 0.3);
  w.tube('bronze', -0.42, 0.27, 0, 1.1, 0.135, 0.095, 0.12);
  w.ball('bronze', -0.45, 0.265, 0, 0.09);
  for (const [t, r] of [[0.02, 0.15], [0.35, 0.135], [0.7, 0.12], [1.05, 0.125]]) w.tube(gilded ? 'gold' : 'bronze', -0.42 + t * 0.993, 0.27 + t * 0.12, 0, 0.045, r, r, 0.12);
  for (const s of [-1, 1]) for (const x of [-0.32, 0.12]) {
    w.tube(WOOD_DARK, x, 0.1, s * 0.15, 0.06, 0.11, 0.11, 0, s * -Math.PI / 2);
    w.tube('iron', x, 0.1, s * 0.2, 0.025, 0.04, 0.04, 0, s * -Math.PI / 2);
  }
  flag(k, at - 0.4, kh, at - 0.3, 1.1, 0.46);
  return { height, muzzle: kh + 0.42, mount: kh + 0.16 };
}
