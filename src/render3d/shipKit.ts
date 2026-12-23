import { BufferAttribute, BufferGeometry, Vector3 } from 'three';
import type { Craft, Paint, V } from './craftKit';

/**
 * Shipwright's parts on top of `Craft` (craftKit.ts), shared by the ships of every era
 * (shipsSail.ts, shipsSteam.ts): hulls planked or plated along their real lines, decks,
 * bulwarks and rails that follow the sheer, sails that fill, standing rigging, oars, guns,
 * boats and crew. Metres, bow toward +Z, waterline at y = 0. Only the skin near the
 * waterline and above is drawn; the sea hides the rest.
 */

const TAU = Math.PI * 2;
export const mix = (a: number, b: number, k: number): number => a + (b - a) * k;
const clamp = (v: number, a = 0, b = 1): number => Math.min(b, Math.max(a, v));
export const lerp3 = (a: V, b: V, k: number): V => [mix(a[0], b[0], k), mix(a[1], b[1], k), mix(a[2], b[2], k)];
/** `n + 1` even steps from a to b. */
export const steps = (a: number, b: number, n: number): number[] => Array.from({ length: n + 1 }, (_, i) => mix(a, b, i / n));

/** A curved sheet through `f(s, t)`, smooth-shaded; seen from both sides. */
export function sheet(c: Craft, p: Paint, f: (s: number, t: number) => V, ss: number[], ts: number[]): void {
  const pos: number[] = [];
  const nor: number[] = [];
  const [a, b, d] = [new Vector3(), new Vector3(), new Vector3()];
  const [s0, s1, t0, t1] = [ss[0], ss[ss.length - 1], ts[0], ts[ts.length - 1]];
  const [es, et] = [(s1 - s0) * 0.004, (t1 - t0) * 0.02];
  // The slope is taken a hair inside the sheet, where edges that meet in a point still have one.
  const normal = (s: number, t: number): V => {
    const [s2, t2] = [mix(s, (s0 + s1) / 2, 0.012), mix(t, (t0 + t1) / 2, 0.03)];
    a.fromArray(f(s2 + es, t2)).sub(d.fromArray(f(s2 - es, t2)));
    b.fromArray(f(s2, t2 + et)).sub(d.fromArray(f(s2, t2 - et)));
    a.cross(b);
    return a.lengthSq() > 1e-16 ? (a.normalize().toArray() as V) : [0, 1, 0];
  };
  const p3 = ss.map((s) => ts.map((t) => f(s, t)));
  const n3 = ss.map((s) => ts.map((t) => normal(s, t)));
  for (let i = 0; i + 1 < ss.length; i++) for (let j = 0; j + 1 < ts.length; j++) {
    for (const [u, v] of [[i, j], [i + 1, j], [i, j + 1], [i + 1, j], [i + 1, j + 1], [i, j + 1]]) {
      pos.push(...p3[u][v]);
      nor.push(...n3[u][v]);
    }
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
  g.setAttribute('normal', new BufferAttribute(new Float32Array(nor), 3));
  c.add(p, g);
}

export interface Lines {
  /** Length and beam at the rail. */
  len: number;
  beam: number;
  /** Height of the rail amidships, and of the deck under it. */
  free: number;
  deck: number;
  /** How much the rail climbs toward bow and stern. */
  bowRise?: number;
  sternRise?: number;
  /** Bow: 1.5 is a wedge, 3 and more is bluff. */
  entry?: number;
  /** Width of the stern as a share of the beam; 0 ends in a sternpost. */
  transom?: number;
  /** How far the rail runs out over the waterline at bow and stern (negative: a ram bow). */
  rake?: number;
  sternRake?: number;
  /** Width at the waterline as a share of the rail's (above 1: sides that lean in). */
  waist?: number;
  /** Where the hull is widest, -1 stern to 1 bow. */
  mid?: number;
  /** Raised ends: [from, to, extra height]. */
  castles?: Array<[number, number, number]>;
}

/** Depth of skin drawn below the waterline. */
const UNDER = 0.7;

/** The surface of a hull: `u` runs from -1 at the stern to 1 at the bow. */
export class Hull {
  readonly l: Required<Lines>;
  constructor(l: Lines) {
    this.l = { bowRise: 0, sternRise: 0, entry: 2, transom: 0, rake: 0, sternRake: 0, waist: 0.86, mid: -0.05, castles: [], ...l };
  }
  private extra(u: number): number {
    return this.l.castles.reduce((h, [a, b, up]) => (u >= a - 1e-6 && u <= b + 1e-6 ? Math.max(h, up) : h), 0);
  }
  private sheer(u: number): number {
    return u > 0 ? this.l.bowRise * u ** 2.4 : this.l.sternRise * (-u) ** 2.4;
  }
  rail(u: number): number {
    return this.l.free + this.sheer(u) + this.extra(u);
  }
  deck(u: number): number {
    return this.l.deck + this.sheer(u) * 0.8 + this.extra(u);
  }
  half(u: number, y: number): number {
    const { mid, entry, transom, waist, beam } = this.l;
    const v = clamp((y + UNDER) / (this.l.free + this.sheer(u) + UNDER), 0, 1.6);
    const fore = u > mid;
    const t = clamp(fore ? (u - mid) / (1 - mid) : (mid - u) / (1 + mid));
    const top = fore ? 1 - t ** entry : 1 - (1 - transom) * t ** 2.6;
    const low = fore ? (1 - t ** (entry * 0.72)) * waist : (1 - (1 - transom * 0.55) * t ** 2) * waist;
    return (beam / 2) * Math.max(0, mix(low, top, Math.min(1.12, v ** 0.75)));
  }
  z(u: number, y: number): number {
    const { len, rake, sternRake, free, bowRise, sternRise } = this.l;
    const h = Math.max(-0.1, y) / (free + (u > 0 ? bowRise : sternRise));
    return (u * len) / 2 + (u > 0 ? rake * h * u ** 3 : sternRake * h * u ** 3);
  }
  /** Point on the skin at height `y`, on the side `s`, `out` metres proud of it. */
  at(u: number, y: number, s = 1, out = 0): V {
    return [s * Math.max(0, this.half(u, y) + out), y, this.z(u, y) + (Math.abs(u) > 0.98 ? Math.sign(u) * out : 0)];
  }
  /** Stations along the hull, closer together at the ends and at every break of the rail. */
  us(a = -1, b = 1, n = 26): number[] {
    const list = [a, b];
    for (let i = 1; i < n; i++) {
      const u = Math.sin((i / n - 0.5) * Math.PI);
      if (u > a + 0.01 && u < b - 0.01) list.push(u);
    }
    for (const [p, q] of this.l.castles) for (const e of [p, q]) for (const k of [e - 0.002, e + 0.002]) if (k > a && k < b) list.push(k);
    return list.sort((x, y) => x - y);
  }
  /** A run of skin between two heights (numbers or curves of `u`), on both sides. */
  strip(c: Craft, p: Paint, lo: number | ((u: number) => number), hi: number | ((u: number) => number), o: { out?: number; lap?: number; a?: number; b?: number; rows?: number } = {}): void {
    const f0 = typeof lo === 'number' ? () => lo : lo;
    const f1 = typeof hi === 'number' ? () => hi : hi;
    const us = this.us(o.a, o.b);
    for (const s of [1, -1]) sheet(c, p, (u, t) => this.at(u, mix(f0(u), f1(u), t), s, (o.out ?? 0) + (o.lap ?? 0) * (1 - t)), us, steps(0, 1, o.rows ?? 1));
  }
  /** Overlapping planks from below the water to the rail, the paints taken in turn from the bottom up. */
  planks(c: Craft, n: number, paints: Paint[], lap = 0.05): void {
    const y = (k: number) => (u: number) => mix(-UNDER, this.rail(u), k / n);
    for (let i = 0; i < n; i++) {
      this.strip(c, paints[Math.min(i, paints.length - 1)], y(i), y(i + 1), { lap });
      // The step under each plank's lower edge.
      if (i) for (const s of [1, -1]) sheet(c, 'woodDark', (u, t) => this.at(u, y(i)(u), s, t * lap), this.us(), [0, 1]);
    }
  }
  /** A rubbing strake: a band standing `out` proud of the side. */
  wale(c: Craft, p: Paint, y: (u: number) => number, h: number, out = 0.1, a = -1, b = 1): void {
    this.strip(c, p, (u) => y(u), (u) => y(u) + h, { out, a, b });
    for (const s of [1, -1]) for (const e of [0, h]) sheet(c, p, (u, t) => this.at(u, y(u) + e, s, t * out), this.us(a, b), [0, 1]);
  }
  /** Deck planking (or plating) that follows the outline; `lanes` planks across. */
  floor(c: Craft, p: Paint, a: number, b: number, lanes: number, y: (u: number) => number = (u) => this.deck(u), inset = 0.06): void {
    const us = this.us(a, b, 18);
    for (let i = 0; i < lanes; i++) {
      sheet(c, p, (u, t) => {
        const h = Math.max(0, this.half(u, y(u)) - inset);
        return [mix(-h, h, (i + t * (lanes > 1 ? 0.94 : 1)) / lanes), y(u) + (i % 3) * 0.004, this.z(u, y(u))];
      }, us, [0, 1]);
    }
    if (lanes > 1) sheet(c, 'dark', (u, t) => [mix(-1, 1, t) * Math.max(0, this.half(u, y(u)) - inset), y(u) - 0.03, this.z(u, y(u))], us, [0, 1]);
  }
  /** The inside of the bulwark and the rail that caps it. */
  bulwark(c: Craft, inside: Paint, cap: Paint, w = 0.18, a = -1, b = 1): void {
    this.strip(c, inside, (u) => this.deck(u) - 0.05, (u) => this.rail(u), { out: -w * 0.7, a, b });
    this.cap(c, cap, (u) => this.rail(u), w, a, b);
  }
  cap(c: Craft, p: Paint, y: (u: number) => number, w = 0.18, a = -1, b = 1): void {
    const us = this.us(a, b);
    const h = w * 0.45;
    for (const s of [1, -1]) {
      sheet(c, p, (u, t) => { const q = this.at(u, y(u), s, mix(-w * 0.8, w * 0.35, t)); return [q[0], q[1] + h, q[2]]; }, us, [0, 1]);
      for (const o of [-w * 0.8, w * 0.35]) sheet(c, p, (u, t) => { const q = this.at(u, y(u), s, o); return [q[0], q[1] + t * h, q[2]]; }, us, [0, 1]);
    }
  }
  /** The flat stern between two heights. */
  sternPlate(c: Craft, p: Paint, lo: number, hi: number, out = 0): void {
    sheet(c, p, (t, k) => { const q = this.at(-1, mix(lo, hi, k), 1); return [q[0] * mix(-1, 1, t), q[1], q[2] - out]; }, steps(0, 1, 6), steps(0, 1, 4));
  }
  /** Stem or sternpost: a timber down the line where the sides meet. */
  post(c: Craft, p: Paint, u: 1 | -1, w: number, over = 0.5): void {
    const top = this.rail(u);
    const pts = steps(-UNDER, top, 6).map((y): V => [0, y, this.z(u, y) + u * w * 0.2]);
    const [a, b] = [pts[5], pts[6]];
    if (over) pts.push([0, top + over, b[2] + ((b[2] - a[2]) / (b[1] - a[1])) * over * 1.4]);
    for (let i = 1; i < pts.length; i++) c.beam(p, pts[i - 1], pts[i], w * 0.8, w);
  }
  /** Open guard rail along the deck edge: stanchions and wires. */
  railing(c: Craft, a: number, b: number, o: { h?: number; gap?: number; p?: Paint; wires?: number; y?: (u: number) => number; r?: number } = {}): void {
    const { h = 1, gap = 1.6, p = 'greyLight', wires = 2, y = (u: number) => this.rail(u), r = 0.03 } = o;
    const n = Math.max(1, Math.round(((b - a) * this.l.len) / 2 / gap));
    for (const s of [1, -1]) {
      let last: V | null = null;
      for (const u of steps(a, b, n)) {
        const q = this.at(u, y(u), s, -0.14);
        c.rod(p, q, [q[0], q[1] + h, q[2]], r, r, 4);
        if (last) for (let k = 1; k <= wires; k++) c.rod(p, [last[0], last[1] + (h * k) / wires, last[2]], [q[0], q[1] + (h * k) / wires, q[2]], r * 0.7, r * 0.7, 3);
        last = q;
      }
    }
  }
  /** A row of portholes. */
  ports(c: Craft, y: number, a: number, b: number, n: number, r = 0.16, rim: Paint = 'brass'): void {
    for (const s of [1, -1]) for (const u of steps(a, b, n - 1)) {
      const q = this.at(u, y, s, 0.02);
      c.ring(rim, ...q, r, r * 0.28, 'x', 10);
      c.ball('glass', ...q, 0.03, r, r);
    }
  }
}

// --- Sails and rigging -------------------------------------------------------------------------

/** A sail hung between four corners (head left, head right, foot right, foot left; a jib's head is one point), filled by `belly`. */
export function sail(c: Craft, q: [V, V, V, V], belly: V, paints: Paint[], o: { strips?: number; reefs?: number; emblem?: number; at?: number } = {}): (s: number, t: number) => V {
  const f = (s: number, t: number): V => {
    const p = lerp3(lerp3(q[0], q[1], s), lerp3(q[3], q[2], s), t);
    const k = Math.sin(Math.PI * clamp(s)) ** 0.8 * Math.sin(Math.PI * clamp(t) ** 1.25 * 0.86);
    // The foot is cut to a curve.
    const foot = 0.06 * Math.sin(Math.PI * clamp(s)) * t ** 6 * Math.abs(q[0][1] - q[3][1]);
    return [p[0] + belly[0] * k, p[1] + belly[1] * k + foot, p[2] + belly[2] * k];
  };
  const n = o.strips ?? paints.length;
  for (let i = 0; i < n; i++) sheet(c, paints[i % paints.length], f, steps(i / n, (i + 1) / n, n > 6 ? 1 : 2), steps(0, 1, 7));
  // Bolt ropes round the edge, reef bands across.
  const edge = (a: (k: number) => V, r: number, p: Paint = 'rope') => { for (let i = 0; i < 6; i++) c.rod(p, a(i / 6), a((i + 1) / 6), r, r, 4); };
  const r = Math.max(0.03, Math.hypot(q[3][0] - q[2][0], q[3][2] - q[2][2]) * 0.006);
  edge((k) => f(0, k), r);
  edge((k) => f(1, k), r);
  edge((k) => f(k, 1), r);
  for (let i = 0; i < (o.reefs ?? 0); i++) edge((k) => { const v = f(k, 0.2 + i * 0.14); return [v[0], v[1], v[2] + 0.03]; }, r * 0.7);
  if (o.emblem) {
    // The owner's device: a disc in a pale ring, following the cloth on both faces.
    const w = Math.hypot(q[1][0] - q[0][0], q[1][2] - q[0][2], q[2][0] - q[3][0], q[2][2] - q[3][2]) / Math.SQRT2;
    const h = Math.abs(q[0][1] - q[3][1]);
    const mid = o.at ?? 0.5;
    for (const side of [0.05, -0.05]) for (const [p, a, b] of [['white', 0.7, 1], ['owner', 0, 0.72]] as Array<[Paint, number, number]>) {
      sheet(c, p, (ang, k) => {
        const v = f(0.5 + (Math.cos(ang) * k * o.emblem!) / w, mid + (Math.sin(ang) * k * o.emblem!) / h);
        return Math.abs(q[0][0] - q[1][0]) + Math.abs(q[3][0] - q[2][0]) > Math.abs(q[3][2] - q[2][2]) ? [v[0], v[1], v[2] + side] : [v[0] + side, v[1], v[2]];
      }, steps(0, TAU, 20), steps(a, b, 2));
    }
  }
  return f;
}

/** Mast with a taper, bands and a truck on top. */
export function mast(c: Craft, z: number, foot: number, top: number, r: number, x = 0, p: Paint = 'wood'): void {
  c.rod(p, [x, foot, z], [x, top, z], r, r * 0.55, 10);
  const n = Math.max(2, Math.round((top - foot) / 2.4));
  for (let i = 1; i < n; i++) c.ring('rope', x, mix(foot, top, i / n), z, r * (1.05 - 0.45 * (i / n)), r * 0.16, 'y', 10);
  c.ball('brass', x, top, z, r * 0.8);
}

/** A yard across the ship, square or braced round by `yaw`, thick in the middle. */
export function yard(c: Craft, y: number, z: number, w: number, r: number, yaw = 0): void {
  for (const s of [1, -1]) c.rod('wood', [0, y, z], [s * Math.cos(yaw) * w / 2, y, z - s * Math.sin(yaw) * w / 2], r, r * 0.5, 8);
}

/** A square sail with its yard on a mast at `z`: head at `y`, foot `h` lower. */
export function squareSail(c: Craft, z: number, y: number, w: number, h: number, paints: Paint[], o: { foot?: number; belly?: number; strips?: number; reefs?: number; emblem?: number; at?: number; r?: number; yaw?: number } = {}): void {
  const f = o.foot ?? w * 1.05;
  const r = o.r ?? w * 0.016;
  const yaw = o.yaw ?? 0;
  c.within(0, 0, z + r * 3, { yaw }, () => {
    yard(c, y, 0, w * 1.12, r);
    sail(c, [[-w / 2, y - r, 0.05], [w / 2, y - r, 0.05], [f / 2, y - h, 0.35], [-f / 2, y - h, 0.35]], [0, 0, o.belly ?? w * 0.17], paints, o);
    // Gaskets round the yard.
    for (const s of steps(-0.44, 0.44, 8)) c.ring('rope', s * w, y, 0, r * 1.25, r * 0.4, 'x', 6);
  });
}

/** Shrouds from both rails to the mast, crossed by ratlines. */
export function shrouds(c: Craft, h: Hull, u: number, z: number, top: number, o: { n?: number; spread?: number; rungs?: number; r?: number } = {}): void {
  const { n = 4, spread = 0.16, rungs = 7, r = 0.035 } = o;
  for (const s of [1, -1]) {
    const feet = steps(u - spread, u + spread * 0.3, n - 1).map((k) => h.at(k, h.rail(k), s, 0.12));
    const head: V = [s * 0.1, top, z];
    for (const f of feet) {
      c.rod('dark', f, head, r, r * 0.8, 4);
      c.ball('woodDark', f[0], f[1] + 0.08, f[2], r * 2.6);
    }
    for (let i = 1; i <= rungs; i++) {
      const k = (i / (rungs + 1)) * 0.85;
      c.rod('dark', lerp3(feet[0], head, k), lerp3(feet[n - 1], head, k), r * 0.7, r * 0.7, 3);
    }
  }
}
export function stay(c: Craft, a: V, b: V, r = 0.035): void {
  c.rod('dark', a, b, r, r, 4);
}

/** A swallow-tailed pennant in the owner's colour streaming from a masthead. */
export function streamer(c: Craft, x: number, y: number, z: number, len: number, h: number): void {
  const f = (s: number, t: number): V => [x + Math.sin(s * 7) * len * 0.05 * s, y - h * t * (1 - s * 0.45) - Math.sin(s * 5) * h * 0.3 - s * h * 0.35, z - s * len];
  sheet(c, 'ownerCloth', f, steps(0, 1, 10), [0, 1]);
  sheet(c, 'white', (s, t) => { const p = f(s, 0.4 + t * 0.2); return [p[0] + 0.02, p[1], p[2]]; }, steps(0.05, 0.8, 8), [0, 1]);
}

/** Ensign on a staff at the stern. */
export function ensign(c: Craft, x: number, y: number, z: number, h: number, w: number, pole: Paint = 'wood'): void {
  c.rod(pole, [x, y, z], [x, y + h, z - h * 0.22], h * 0.022, h * 0.014, 6);
  c.ball('brass', x, y + h, z - h * 0.22, h * 0.03);
  const f = (s: number, t: number): V => [x + Math.sin(s * 5 + t) * w * 0.09 * s, y + h * (0.98 - t * 0.42) - s * h * 0.12, z - h * (0.22 - t * 0.09) - s * w];
  sheet(c, 'ownerCloth', f, steps(0, 1, 8), steps(0, 1, 2));
  sheet(c, 'white', (s, t) => { const p = f(0.32 + s * 0.12, t); return [p[0] + 0.03, p[1], p[2]]; }, steps(0, 1, 2), steps(0, 1, 2));
}

/** Banks of oars; rows of [height of the port, reach beyond the side, offset astern]. They pull together (see `stroke` in models3d.ts). */
export function oars(c: Craft, h: Hull, a: number, b: number, n: number, rows: Array<[number, number, number]>, r = 0.05): void {
  for (const s of [1, -1]) for (const u of steps(a, b, n - 1)) for (const [y, , dz] of rows) {
    const q = h.at(u + dz, y, s, 0.03);
    c.ring('leather', ...q, r * 2, r * 0.8, 'x', 8);
  }
  c.sub('stroke', (k) => {
    for (const s of [1, -1]) for (const u of steps(a, b, n - 1)) for (const [y, reach, dz] of rows) {
      const q = h.at(u + dz, y, s, -0.4);
      const tip: V = [q[0] + s * (reach + 0.4), -0.12, q[2] - reach * 0.22];
      const neck = lerp3(q, tip, 0.76);
      k.rod('wood', q, neck, r, r * 0.8, 5);
      k.beam('wood', neck, tip, r * 1.1, r * 4.2);
    }
  });
}

/** Long steering oar over the quarter. */
export function steeringOar(c: Craft, h: Hull, s: number, len: number, r = 0.08): void {
  const q = h.at(-0.86, h.rail(-0.86), s, 0.15);
  const low: V = [q[0] + s * 0.25, -0.5, q[2] - len * 0.3];
  const up: V = lerp3(low, q, 1.35);
  c.rod('wood', low, up, r * 1.1, r * 0.7, 8);
  c.beam('wood', low, lerp3(low, q, 0.55), r * 0.8, r * 5);
  c.rod('woodDark', up, [up[0] - s * 0.7, up[1] + 0.05, up[2] + 0.2], r * 0.55, r * 0.55, 6);
  c.ring('rope', ...lerp3(low, q, 0.98), r * 1.5, r * 0.5, 'y', 8);
}

// --- Fittings ----------------------------------------------------------------------------------

/** A sailor about 1.75 m tall in simple dress: standing, sitting or hauling (arms out ahead). */
export function sailor(c: Craft, x: number, y: number, z: number, yaw: number, o: { coat?: Paint; legs?: Paint; hat?: Paint; pose?: 'stand' | 'sit' | 'haul'; scale?: number } = {}): void {
  const { coat = 'canvas', legs = 'canvasDark', hat = 'leather', pose = 'stand', scale = 1.15 } = o;
  c.within(x, y, z, { yaw, scale }, () => {
    const hip = pose === 'sit' ? 0.42 : 0.86;
    for (const s of [1, -1]) {
      if (pose === 'sit') {
        c.rod(legs, [s * 0.11, hip, 0], [s * 0.13, hip + 0.04, 0.42], 0.095, 0.08, 7);
        c.rod(legs, [s * 0.13, hip + 0.04, 0.42], [s * 0.13, 0.04, 0.46], 0.075, 0.06, 7);
      } else c.rod(legs, [s * 0.1, hip, 0], [s * 0.14, 0.04, s * 0.06], 0.1, 0.07, 7);
      const hand: V = pose === 'stand' ? [s * 0.27, hip + 0.02, 0.12] : [s * 0.16, hip + 0.36, 0.52];
      const elbow: V = pose === 'stand' ? [s * 0.3, hip + 0.3, -0.03] : [s * 0.28, hip + 0.3, 0.2];
      c.rod(coat, [s * 0.2, hip + 0.55, 0], elbow, 0.075, 0.065, 6);
      c.rod(coat, elbow, hand, 0.065, 0.05, 6);
      c.ball('skin', ...hand, 0.055);
    }
    c.body(coat, [[-0.14, 0.1, 0.24, 0, 2.4], [0, 0.23, 0.33, 0, 2.6], [0.14, 0.12, 0.26, 0, 2.4]].map(([a, b, h, , q]) => [a, b, h, hip + 0.3, q]) as Array<[number, number, number, number, number]>, 12);
    c.ball('skin', 0, hip + 0.82, 0.02, 0.105, 0.13, 0.115);
    c.turn(hat, 0, hip + 0.86, 0, [[0, 0.13], [0.06, 0.125], [0.12, 0.07], [0.13, 0]], 'y', 10);
  });
}

/** Smooth-bore gun run out through its port in the side. */
export function gunPort(c: Craft, h: Hull, u: number, y: number, s: number, size: number, lid: Paint): void {
  const q = h.at(u, y, s, 0.03);
  c.box('dark', q[0], y, q[2], 0.08, size, size);
  c.box('woodDark', q[0] + s * 0.03, y - size * 0.55, q[2], 0.1, size * 0.12, size * 1.15);
  c.turn('gunmetal', q[0], y - size * 0.05, q[2], ([[-0.2, size * 0.22], [size * 1.3, size * 0.17], [size * 1.32, size * 0.24], [size * 1.5, size * 0.24], [size * 1.5, 0]] as Array<[number, number]>).map(([a, b]) => [a * s, b]), 'x', 10);
  c.box(lid, q[0] + s * size * 0.42, y + size * 0.72, q[2], size * 0.95, 0.07, size, 0, 0, s * 0.35);
}

/** Ship's boat: open with thwarts, or under a canvas cover. */
export function boat(c: Craft, x: number, y: number, z: number, len: number, o: { cover?: Paint; yaw?: number; p?: Paint } = {}): void {
  const p = o.p ?? 'wood';
  c.within(x, y, z, { yaw: o.yaw }, () => {
    const b = len * 0.16;
    const st = [-1, -0.7, -0.2, 0.3, 0.75, 1].map((u): V => [b * Math.sqrt(Math.max(0.02, 1 - Math.abs(u) ** 2.4)), b * 1.05 + 0.25 * b * u * u, (u * len) / 2]);
    for (const s of [1, -1]) sheet(c, p, (u, t) => {
      const i = Math.min(4, Math.floor(u));
      const q = lerp3(st[i], st[i + 1], u - i);
      const a = t * Math.PI / 2;
      return [s * q[0] * Math.sin(a), q[1] * (1 - Math.cos(a)), q[2]];
    }, steps(0, 5, 10), steps(0, 1, 4));
    for (let i = 0; i < 5; i++) for (const s of [1, -1]) c.rod('woodDark', [s * st[i][0], st[i][1], st[i][2]], [s * st[i + 1][0], st[i + 1][1], st[i + 1][2]], b * 0.09, b * 0.09, 5);
    if (o.cover) sheet(c, o.cover, (u, t) => {
      const i = Math.min(4, Math.floor(u));
      const q = lerp3(st[i], st[i + 1], u - i);
      return [mix(-1, 1, t) * q[0], q[1] + (1 - (2 * t - 1) ** 2) * b * 0.5, q[2]];
    }, steps(0, 5, 10), steps(0, 1, 6));
    else for (const k of [-0.22, 0, 0.22]) c.box('woodDark', 0, b * 0.8, k * len, b * 1.8, b * 0.12, b * 0.3);
  });
}

export function anchor(c: Craft, x: number, y: number, z: number, s: number, size: number): void {
  c.within(x, y, z, {}, () => {
    c.rod('iron', [0, 0, 0], [0, -size, 0], size * 0.06);
    c.rod('iron', [0, -size, 0], [0, -size * 0.72, size * 0.42], size * 0.07, size * 0.03);
    c.rod('iron', [0, -size, 0], [0, -size * 0.72, -size * 0.42], size * 0.07, size * 0.03);
    c.rod('woodDark', [s * -0.05, -size * 0.08, -size * 0.4], [s * -0.05, -size * 0.08, size * 0.4], size * 0.06);
    c.ring('iron', 0, size * 0.08, 0, size * 0.09, size * 0.03, 'x', 10);
  });
}

export function cask(c: Craft, x: number, y: number, z: number, r = 0.32, lying = false): void {
  const p: Array<[number, number]> = [[0, 0], [0, r * 0.82], [r * 1.2, r], [r * 2.4, r * 0.82], [r * 2.4, 0]];
  c.turn('wood', x, y + (lying ? r : 0), z - (lying ? r * 1.2 : 0), p, lying ? 'z' : 'y', 12);
  for (const k of [0.35, 0.8, 1.6, 2.05]) c.turn('iron', x, y + (lying ? r : 0), z - (lying ? r * 1.2 : 0), [[k * r, r * (k > 0.5 && k < 1.9 ? 0.99 : 0.92)], [k * r + r * 0.14, r * (k > 0.5 && k < 1.9 ? 1.0 : 0.93)]], lying ? 'z' : 'y', 12);
}

export function chest(c: Craft, x: number, y: number, z: number, w: number, h: number, d: number, yaw = 0, p: Paint = 'wood'): void {
  c.within(x, y, z, { yaw }, () => {
    c.box(p, 0, h / 2, 0, w, h, d);
    for (const s of [1, -1]) {
      c.box('woodDark', s * w * 0.43, h / 2, 0, w * 0.1, h * 1.03, d * 1.03);
      c.box('woodDark', 0, h * (0.5 + s * 0.44), 0, w * 1.02, h * 0.1, d * 1.03);
    }
  });
}

/** Coil of rope on deck. */
export function coil(c: Craft, x: number, y: number, z: number, r = 0.35): void {
  for (let i = 0; i < 3; i++) c.ring('rope', x, y + 0.05 + i * 0.08, z, r * (1 - i * 0.14), r * 0.17, 'y', 14);
}

/** Heap of fishing net with cork floats. */
export function netHeap(c: Craft, x: number, y: number, z: number, r: number, h: number, float: Paint = 'leather', net: Paint = 'canvasDark'): void {
  c.ball(net, x, y + h * 0.3, z, r, h * 0.7, r * 0.8);
  c.ball(net, x + r * 0.5, y + h * 0.2, z + r * 0.35, r * 0.6, h * 0.5, r * 0.55);
  for (let i = 0; i < 9; i++) {
    const a = i * 2.4;
    const k = 0.35 + (i % 3) * 0.25;
    c.ball(float, x + Math.cos(a) * r * k, y + h * (1.02 - k * 0.55), z + Math.sin(a) * r * k * 0.85, r * 0.13);
    if (i) c.rod('rope', [x + Math.cos(a) * r * k, y + h * (1.0 - k * 0.55), z + Math.sin(a) * r * k * 0.85], [x + Math.cos(a - 2.4) * r * 0.5, y + h * 0.75, z + Math.sin(a - 2.4) * r * 0.42], r * 0.03, r * 0.03, 4);
  }
}

/** Funnel with a cap, stays' ring and the owner's band; smoke rises from it. */
export function funnel(c: Craft, x: number, y: number, z: number, r: number, h: number, p: Paint, o: { rake?: number; pipes?: boolean } = {}): void {
  c.within(x, y, z, { pitch: -(o.rake ?? 0) }, () => {
    c.turn(p, 0, 0, 0, [[0, r * 1.12], [h * 0.04, r * 1.02], [h * 0.82, r]], 'y', 24);
    c.turn('dark', 0, 0, 0, [[h * 0.82, r * 1.01], [h * 0.98, r * 1.01], [h, r * 1.08], [h * 1.02, r * 1.08], [h * 1.02, r * 0.86], [h * 0.8, r * 0.84], [h * 0.8, 0]], 'y', 24);
    c.turn('owner', 0, 0, 0, [[h * 0.5, r * 1.015], [h * 0.76, r * 1.015]], 'y', 24);
    for (const k of [0.49, 0.77]) c.turn('white', 0, 0, 0, [[h * k - 0.04, r * 1.03], [h * k + 0.04, r * 1.03]], 'y', 24);
    if (o.pipes) for (const s of [1, -1]) c.rod('steel', [s * r * 0.4, 0, r * 1.05], [s * r * 0.4, h * 1.05, r * 1.05], r * 0.09, r * 0.09, 6);
    c.sub('smoke', (k) => k.rod('dark', [0, 0, 0], [0, 0.01, 0], 0.01, 0.01, 3));
  });
}

/** Bent ventilator cowl. */
export function cowl(c: Craft, x: number, y: number, z: number, r: number, h: number, p: Paint = 'white'): void {
  c.rod(p, [x, y, z], [x, y + h, z], r * 0.7, r * 0.7, 10);
  c.ball(p, x, y + h, z, r, r, r * 0.9);
  c.turn('red', x, y + h, z, [[r * 0.6, 0], [r * 0.75, r * 0.85], [r * 1.05, r * 1.1]], 'z', 12);
}

/** Round life raft canisters in a cradle, or a lifebuoy when `r` lies flat against a wall. */
export function lifebuoy(c: Craft, x: number, y: number, z: number, r: number, axis: 'x' | 'z'): void {
  c.ring('white', x, y, z, r, r * 0.28, axis, 14);
  for (let i = 0; i < 4; i++) {
    const a = i * (Math.PI / 2) + 0.4;
    const [u, v] = [Math.cos(a) * r, Math.sin(a) * r];
    c.ball('red', axis === 'x' ? x : x + u, y + v, axis === 'x' ? z + u : z, r * 0.32);
  }
}

/** Row of square windows on a wall facing `s` along `axis`. */
export function windows(c: Craft, axis: 'x' | 'z', x: number, y: number, z: number, span: number, n: number, w: number, h: number): void {
  for (const k of steps(-span / 2, span / 2, n - 1)) {
    if (axis === 'z') c.box('glass', x + k, y, z, w, h, 0.06);
    else c.box('glass', x, y, z + k, 0.06, h, w);
  }
}
