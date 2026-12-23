import type { BufferGeometry, Group, Mesh } from 'three';
import { Craft, type Paint, type V } from './craftKit';
import { Hull, anchor, boat, chest, coil, cowl, ensign, funnel, lifebuoy, mast, mix, netHeap, sailor, sheet, stay, steps, windows, type Lines } from './shipKit';

/** Steam, diesel and fusion ships, Industrial to Nuclear Era, built with shipKit.ts. */

export const afloat = (stout = 1) => new Craft(0, { afloat: true, ink: 1.4, stout });
type Outline = Array<[number, number]>;

/** A plated hull: red bottom, black line at the water, side paint, an owner's band under the rail. */
export function steelHull(c: Craft, l: Lines, side: Paint, o: { band?: boolean; deck?: Paint; lanes?: number; line?: Paint; bottom?: Paint } = {}): Hull {
  const h = new Hull(l);
  const f = l.free;
  h.strip(c, o.bottom ?? 'antifoul', -0.7, 0.22);
  h.strip(c, o.line ?? 'black', 0.22, 0.5, { out: 0.01 });
  h.strip(c, side, 0.5, (u) => h.rail(u) - (o.band === false ? 0 : f * 0.16), { rows: 3 });
  if (o.band !== false) {
    h.strip(c, 'owner', (u) => h.rail(u) - f * 0.16, (u) => h.rail(u));
    h.wale(c, 'white', (u) => h.rail(u) - f * 0.17, f * 0.03, 0.03);
  }
  if (h.l.transom) {
    h.sternPlate(c, side, 0.5, h.rail(-1));
    h.sternPlate(c, o.bottom ?? 'antifoul', -0.7, 0.5);
  }
  h.floor(c, o.deck ?? 'deckWood', -1, 0.985, o.lanes ?? 12);
  return h;
}

/** A deckhouse with softened corners, windows down its sides and an overhanging roof. */
export function house(c: Craft, p: Paint, x: number, y: number, z: number, w: number, h: number, d: number, o: { win?: number; front?: number; roof?: Paint; doors?: boolean; ports?: boolean } = {}): void {
  c.box(p, x, y + h / 2, z, w, h, d);
  c.box(o.roof ?? 'deckGrey', x, y + h + 0.06, z, w + 0.34, 0.12, d + 0.34);
  for (const s of [1, -1]) {
    if (o.win) for (const k of steps(-d / 2 + 0.7, d / 2 - 0.7, o.win - 1)) {
      if (o.ports) { c.ring('brass', x + s * (w / 2 + 0.01), y + h * 0.6, z + k, 0.2, 0.05, 'x', 10); c.ball('glass', x + s * (w / 2), y + h * 0.6, z + k, 0.04, 0.19, 0.19); }
      else c.box('glass', x + s * (w / 2 + 0.01), y + h * 0.62, z + k, 0.05, h * 0.3, Math.min(0.75, (d / o.win) * 0.6));
    }
    if (o.doors) c.box('greyDark', x + s * (w / 2 + 0.02), y + h * 0.42, z - d / 2 + 0.45, 0.06, h * 0.78, 0.62);
  }
  if (o.front) windows(c, 'z', x, y + h * 0.64, z + d / 2 + 0.02, w - 0.7, o.front, ((w - 0.7) / o.front) * 0.78, h * 0.34);
}

/** Rail round a rectangular deck. */
export function guard(c: Craft, x: number, y: number, z: number, w: number, d: number, h = 0.95, p: Paint = 'white'): void {
  const q: V[] = [[x - w / 2, y, z - d / 2], [x + w / 2, y, z - d / 2], [x + w / 2, y, z + d / 2], [x - w / 2, y, z + d / 2]];
  for (let i = 0; i < 4; i++) {
    const [a, b] = [q[i], q[(i + 1) % 4]];
    const n = Math.max(1, Math.round(Math.hypot(b[0] - a[0], b[2] - a[2]) / 1.6));
    for (let k = 0; k < n; k++) { const v = [mix(a[0], b[0], k / n), y, mix(a[2], b[2], k / n)] as V; c.rod(p, v, [v[0], y + h, v[2]], 0.035, 0.035, 4); }
    for (const t of [0.5, 1]) c.rod(p, [a[0], y + h * t, a[2]], [b[0], y + h * t, b[2]], 0.026, 0.026, 3);
  }
}

/** Lattice mast tapering upward. */
export function lattice(c: Craft, x: number, y: number, z: number, h: number, w: number, p: Paint = 'greyLight'): void {
  const n = Math.max(3, Math.round(h / (w * 1.15)));
  const at = (s: number, t: number, k: number): V => { const r = (w / 2) * (1 - k * 0.62); return [x + s * r, y + h * k, z + t * r]; };
  for (const [s, t] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) c.rod(p, at(s, t, 0), at(s, t, 1), 0.075, 0.05, 5);
  for (let i = 0; i < n; i++) {
    const [a, b] = [i / n, (i + 1) / n];
    for (const [p0, p1] of [[[1, 1], [1, -1]], [[1, -1], [-1, -1]], [[-1, -1], [-1, 1]], [[-1, 1], [1, 1]]]) {
      c.rod(p, at(p0[0], p0[1], a), at(p1[0], p1[1], b), 0.036, 0.036, 4);
      c.rod(p, at(p0[0], p0[1], b), at(p1[0], p1[1], b), 0.036, 0.036, 4);
    }
  }
}

/** Curved bar radar that turns on its mast. */
export function searchRadar(c: Craft, x: number, y: number, z: number, w: number, h: number): void {
  c.rod('gunmetal', [x, y - 0.5, z], [x, y, z], 0.14, 0.1, 8);
  c.spin('y', x, y, z, (r) => {
    const at = (a: number, k: number): V => [Math.sin(a) * w * 0.8, 0.1 + k * h, w * 0.62 - Math.cos(a) * w * 0.8];
    for (let i = 0; i < 8; i++) {
      const [a, b] = [-0.67 + i * 0.1675, -0.67 + (i + 1) * 0.1675];
      for (const k of [0, 0.33, 0.67, 1]) r.rod('gunmetal', at(a, k), at(b, k), 0.045, 0.045, 4);
      r.rod('gunmetal', at(a, 0), at(b, 1), 0.035, 0.035, 4);
    }
    r.rod('gunmetal', [0, 0.1, 0], [0, h / 2, w * 0.4], 0.05, 0.04, 5);
    r.box('dark', 0, h / 2, w * 0.42, 0.3, 0.2, 0.16);
  });
}

/** White dome over a satellite dish. */
export const dome = (c: Craft, x: number, y: number, z: number, r: number): void => {
  c.turn('white', x, y, z, [[0, r * 0.7], [r * 0.5, r * 0.7]], 'y', 14);
  c.ball('white', x, y + r * 1.15, z, r);
};

/** Pivot-hung davits with a boat between them. */
export function davits(c: Craft, s: number, x: number, y: number, z: number, len: number, cover: Paint = 'sail'): void {
  boat(c, s * x, y + 0.35, z, len, { cover, p: 'white' });
  for (const d of [-0.36, 0.36]) {
    const dz = z + d * len;
    c.rod('white', [s * (x - len * 0.2), y - 0.2, dz], [s * (x - len * 0.17), y + 1.55, dz], 0.08, 0.07, 6);
    c.rod('white', [s * (x - len * 0.17), y + 1.55, dz], [s * x, y + 2.0, dz], 0.07, 0.055, 6);
    c.rod('rope', [s * x, y + 2.0, dz], [s * x, y + 0.9, dz], 0.03, 0.03, 4);
  }
}

/** Cargo derrick: a post with a boom and its hook. */
function derrick(c: Craft, z: number, y: number, h: number, reach: number, s: number, p: Paint = 'buff'): void {
  c.rod(p, [0, y, z], [0, y + h, z], 0.24, 0.13, 10);
  const tip: V = [s * reach * 0.32, y + h * 0.72, z + reach];
  c.rod(p, [0, y + 0.7, z], tip, 0.12, 0.08, 7);
  stay(c, [0, y + h, z], tip, 0.035);
  c.rod('rope', tip, [tip[0], y + h * 0.35, tip[2]], 0.03, 0.03, 4);
  c.ball('iron', tip[0], y + h * 0.35, tip[2], 0.16);
}

// --- Trawlers ----------------------------------------------------------------------------------

/** Industrial Era: a steam trawler with a tall funnel and a steadying sail. */
export function steamTrawler(): Group {
  const c = afloat();
  const h = steelHull(c, { len: 17, beam: 4.8, free: 1.9, deck: 1.25, bowRise: 1.3, sternRise: 0.5, entry: 2.4, transom: 0.35, rake: 0.4, sternRake: 0.8, waist: 0.86 }, 'black', { lanes: 9 });
  h.bulwark(c, 'antifoul', 'woodDark', 0.16);
  // Wheelhouse, engine casing, funnel.
  house(c, 'cream', 0, 1.3, -3.9, 2.6, 1.2, 4.6, { win: 3, ports: true, roof: 'wood' });
  c.box('wood', 0, 3.35, -2.6, 2.3, 1.65, 1.7);
  windows(c, 'z', 0, 3.6, -1.73, 1.7, 3, 0.46, 0.62);
  for (const s of [1, -1]) windows(c, 'x', s * 1.16, 3.6, -2.6, 0.7, 2, 0.5, 0.62);
  c.box('white', 0, 4.24, -2.6, 2.7, 0.12, 2.1);
  funnel(c, 0, 2.6, -4.5, 0.55, 3.7, 'black', { rake: 0.05 });
  cowl(c, 0.85, 2.6, -5.5, 0.26, 0.8);
  cowl(c, -0.85, 2.6, -5.5, 0.26, 0.8);
  // Foremast and derrick, whaleback, winch, hatch with fish boxes.
  derrick(c, 3.9, 1.6, 6.4, -3.4, 1);
  mast(c, -6.7, 1.6, 6.2, 0.13, 0, 'buff');
  c.within(0, 0, 0, {}, () => {
    sheet(c, 'ownerCloth', (s, t) => [Math.sin(s * 3.1) * 0.35, mix(5.9 - s * 0.6, 2.8, t), -6.85 - s * mix(1.5, 2.3, t)], steps(0, 1, 6), steps(0, 1, 5));
  });
  stay(c, [0, 8.0, 3.9], [0, h.rail(1), 8.6]);
  stay(c, [0, 8.0, 3.9], [0, 6.2, -6.7]);
  for (const s of [1, -1]) for (const u of [0.3, 0.42]) stay(c, h.at(u, h.rail(u), s, -0.1), [0, 7.2, 3.9]);
  c.box('greyDark', 0, 1.65, -0.5, 2.0, 0.7, 0.9);
  for (const s of [1, -1]) c.turn('rope', s * 0.6, 1.95, -0.5, [[-0.4, 0.55], [-0.38, 0.38], [0.38, 0.38], [0.4, 0.55]], 'x', 16);
  c.box('woodDark', 0, 1.5, 1.9, 2.2, 0.45, 1.9);
  for (let i = 0; i < 5; i++) c.box('wood', -0.84 + i * 0.42, 1.76, 1.9, 0.38, 0.07, 1.8);
  // Gallows with trawl doors on both sides, net drying between them.
  for (const s of [1, -1]) for (const z of [0.9, -5.6]) {
    const x = s * (z > 0 ? 2.1 : 1.95);
    for (const d of [-0.6, 0.6]) c.rod('iron', [x, 1.2, z + d], [x, 3.5, z + d * 0.35], 0.09, 0.08, 7);
    c.rod('iron', [x, 3.5, z - 0.25], [x, 3.5, z + 0.25], 0.09, 0.09, 7);
    c.box('woodDark', x + s * 0.32, 1.9, z, 0.12, 0.95, 1.5);
    for (const y of [1.55, 2.25]) c.box('iron', x + s * 0.39, y, z, 0.04, 0.12, 1.52);
  }
  netHeap(c, -1.1, 1.35, 3.6, 0.75, 0.75);
  for (const [x, z] of [[1.4, 2.9], [1.4, 3.5], [-1.5, 0.6]]) chest(c, x, 1.32, z, 0.7, 0.36, 0.5);
  for (const s of [1, -1]) lifebuoy(c, s * 1.34, 2.1, -3.2, 0.32, 'x');
  sailor(c, 0.9, 1.35, 0.7, 1.2, { coat: 'yellow', legs: 'dark', hat: 'yellow', pose: 'haul' });
  sailor(c, -1.2, 1.4, 5.0, 0.4, { coat: 'ownerCloth', legs: 'dark', hat: 'dark' });
  const q = h.at(0.84, 2.6, 1, 0.12);
  anchor(c, q[0], q[1], q[2], 1, 0.9);
  ensign(c, 0, h.rail(-1), h.z(-1, 2) + 0.2, 1.8, 1.2);
  return c.build();
}

/** Modern Era: a stern trawler with a flared bow, white bridge and an orange net on its drum. */
export function sternTrawler(): Group {
  const c = afloat();
  const h = steelHull(c, { len: 21, beam: 6.4, free: 2.4, deck: 1.6, bowRise: 2.0, sternRise: 0, entry: 2.6, transom: 0.82, rake: 1.9, waist: 0.8, mid: -0.15 }, 'owner', { band: false, deck: 'deckGrey', lanes: 1 });
  h.wale(c, 'white', (u) => h.rail(u) - 0.42, 0.24, 0.05);
  h.wale(c, 'black', () => 0.75, 0.2, 0.12, -1, 0.9);
  h.bulwark(c, 'white', 'greyDark', 0.18);
  // Bridge block forward: raked windows all round, radars, lights.
  house(c, 'white', 0, 1.8, 3.6, 4.6, 2.3, 5.4, { win: 4, ports: true, doors: true });
  c.slab('white', [[6.3, 4.1], [1.6, 4.1], [1.6, 5.9], [6.6, 5.9]], 4.0);
  sheet(c, 'glass', (s, t) => [s * 1.85, mix(4.85, 5.6, t), mix(6.47, 6.59, t)], [-1, 1], [0, 1]);
  for (const s of [1, -1]) sheet(c, 'glass', (k, t) => [s * 2.02, mix(4.85, 5.6, t), k], [2.1, 6.1], [0, 1]);
  for (const x of [-1.1, -0.37, 0.37, 1.1]) c.box('white', x, 5.22, 6.55, 0.1, 0.8, 0.08);
  for (const s of [1, -1]) for (const z of [3.0, 4.0, 5.0]) c.box('white', s * 2.03, 5.22, z, 0.06, 0.8, 0.1);
  c.box('owner', 0, 6.0, 4.0, 4.5, 0.2, 5.5);
  guard(c, 0, 4.16, 2.7, 4.5, 3.4, 0.8);
  mast(c, 3.2, 6.0, 9.6, 0.13, 0, 'white');
  c.box('white', 0, 7.7, 3.2, 1.9, 0.1, 0.1);
  searchRadar(c, 0, 8.0, 3.7, 1.0, 0.3);
  dome(c, 1.3, 6.1, 2.6, 0.38);
  dome(c, -1.4, 6.1, 4.6, 0.28);
  for (const s of [1, -1]) { c.rod('steel', [s * 1.8, 6.1, 5.6], [s * 1.8, 9.2, 5.2], 0.035, 0.015, 4); c.ball('lamp', s * 0.8, 7.85, 3.25, 0.11); }
  // Funnels in the side casings, stern gantry with blocks, net drum, slipway, trawl doors.
  for (const s of [1, -1]) {
    c.box('white', s * 2.45, 2.7, -1.0, 0.9, 2.0, 2.2);
    c.box('owner', s * 2.45, 3.35, -1.0, 0.94, 0.4, 2.24);
    c.rod('dark', [s * 2.45, 3.6, -1.1], [s * 2.45, 4.6, -1.35], 0.2, 0.18, 10);
    c.rod('yellow', [s * 2.5, 1.7, -8.9], [s * 2.1, 6.2, -9.3], 0.24, 0.2, 8);
    c.rod('yellow', [s * 2.5, 1.7, -7.4], [s * 2.1, 5.9, -9.1], 0.14, 0.12, 7);
    c.box('iron', s * 2.75, 3.1, -9.6, 0.16, 2.0, 1.3, 0.15);
    c.box('yellow', s * 2.84, 3.1, -9.6, 0.05, 0.25, 1.32, 0.15);
    c.box('red', s * 2.36, 3.1, 3.1, 0.08, 0.5, 1.6);
    lifebuoy(c, s * 2.38, 3.3, 5.3, 0.34, 'x');
  }
  c.rod('yellow', [-2.3, 6.2, -9.3], [2.3, 6.2, -9.3], 0.22, 0.22, 8);
  for (const x of [-1.2, 1.2]) { c.rod('dark', [x, 6.1, -9.3], [x, 5.4, -9.3], 0.04, 0.04, 4); c.ball('iron', x, 5.3, -9.3, 0.24); c.rod('rope', [x, 5.2, -9.3], [x * 0.7, 2.9, -5.6], 0.035, 0.035, 4); }
  c.turn('netOrange', 0, 2.75, -5.2, [[-1.5, 0.95], [-1.0, 1.06], [0, 0.98], [0.9, 1.08], [1.5, 0.95]], 'x', 22);
  for (const x of [-1.62, 1.62]) { c.turn('greyDark', x, 2.75, -5.2, [[-0.06, 0], [-0.06, 1.25], [0.06, 1.25], [0.06, 0]], 'x', 24); c.slab('greyDark', [[-6.0, 1.6], [-4.4, 1.6], [-4.95, 3.0], [-5.45, 3.0]], 0.18, x * 1.12); }
  for (let i = 0; i < 9; i++) c.ball('yellow', -1.3 + i * 0.32, 3.72 + (i % 2) * 0.05, -5.1 + (i % 3) * 0.2, 0.13);
  sheet(c, 'netOrange', (s, t) => [mix(-1.3, 1.3, s), mix(2.6, 1.72, t) + Math.sin(s * 11) * 0.05, mix(-6.1, -10, t)], steps(0, 1, 8), steps(0, 1, 4));
  // Knuckle crane, fish boxes, crew in oilskins.
  c.rod('yellow', [1.6, 1.6, -3.0], [1.6, 3.9, -3.0], 0.2, 0.16, 8);
  c.rod('yellow', [1.6, 3.9, -3.0], [0.2, 5.0, -5.0], 0.14, 0.1, 7);
  c.rod('dark', [1.6, 3.0, -3.0], [0.8, 4.4, -4.1], 0.07, 0.07, 6);
  for (const [x, z, p] of [[-2.0, -3.2, 'yellow'], [-2.0, -4.0, 'white'], [-1.2, -2.9, 'yellow'], [2.2, -6.5, 'white']] as Array<[number, number, Paint]>) chest(c, x, 1.62, z, 0.75, 0.42, 0.6, 0, p);
  sailor(c, -0.9, 1.62, -2.4, 3, { coat: 'netOrange', legs: 'netOrange', hat: 'yellow', pose: 'haul' });
  sailor(c, 1.9, 1.62, -7.3, 2.4, { coat: 'yellow', legs: 'yellow', hat: 'white' });
  for (const s of [1, -1]) { const q = h.at(0.82, 3.2, s, 0.06); c.box('dark', q[0], q[1], q[2], 0.2, 0.7, 0.7); anchor(c, q[0] + s * 0.12, q[1] + 0.2, q[2], s, 0.8); }
  ensign(c, 0, 6.3, -9.3, 1.8, 1.3, 'white');
  return c.build();
}

/** Nuclear Era: a twin-hulled harvester that scoops shoals between its floats. */
export function harvester(): Group {
  const c = afloat();
  for (const s of [1, -1]) {
    const x = s * 2.2;
    c.body('shell', [[-7.4, 0.55, 0.5, 0.55, 3], [-6.5, 0.85, 0.85, 0.55, 3], [2, 0.85, 0.9, 0.6, 3], [5.6, 0.6, 0.75, 0.75, 2.4], [7.6, 0.06, 0.2, 1.0]], 18, x);
    c.box('owner', x + s * 0.83, 0.95, -1.8, 0.08, 0.4, 8.4);
    c.rod('glow', [x + s * 0.88, 0.62, -6.2], [x + s * 0.88, 0.62, 2.4], 0.05, 0.05, 5);
    // Fan pods astern, struts up to the deck.
    c.within(x, 2.3, -6.6, {}, () => {
      c.turn('shell', 0, 0, 0, [[-0.9, 0.95], [-0.5, 1.12], [0.6, 1.2], [0.9, 1.08], [0.9, 0.96], [-0.9, 0.86]], 'z', 26);
      c.ring('glow', 0, 0, -0.9, 0.9, 0.05, 'z', 26);
      c.spin('z', 0, 0, 0.3, (f) => { f.turn('gunmetal', 0, 0, 0, [[-0.4, 0], [-0.3, 0.26], [0.3, 0.2], [0.5, 0]], 'z', 12); for (let i = 0; i < 6; i++) f.within(0, 0, 0, { roll: i * 1.047 }, () => f.box('greyDark', 0, 0.55, 0, 0.3, 0.8, 0.05, 0, 0.5)); });
    });
    c.box('greyDark', x, 1.25, -6.6, 0.4, 0.5, 1.2);
    c.beam('greyDark', [x, 1.1, 3.2], [s * 1.3, 2.4, 2.4], 0.3, 0.8);
  }
  // Bridge deck, cabin canopy, open tank of catch with a grille, scoop arms ahead.
  c.slab('shell', [[4.4, 1.9], [4.9, 2.2], [4.3, 2.5], [-5.2, 2.5], [-5.4, 1.9]], 4.6);
  c.body('shell', [[-0.2, 1.1, 0.5, 2.7, 3], [1.2, 1.45, 1.1, 3.0, 3], [3.0, 1.35, 1.0, 2.9, 2.8], [4.3, 0.7, 0.3, 2.6, 2.4]], 22);
  c.body('glass', [[1.6, 1.36, 0.72, 3.45, 2.6], [2.7, 1.25, 0.78, 3.3, 2.4], [4.0, 0.68, 0.3, 2.85, 2.2]], 22);
  c.box('owner', 0, 4.13, 0.9, 0.7, 0.06, 1.0);
  c.box('greyDark', 0, 2.65, -2.7, 3.4, 0.5, 4.0);
  c.box('glass', 0, 2.88, -2.7, 3.0, 0.06, 3.6);
  for (const s of [1, -1]) c.box('glow', s * 1.56, 2.92, -2.7, 0.07, 0.07, 3.7);
  for (let i = 0; i < 4; i++) c.box('gunmetal', 0, 2.97, -4.2 + i * 1.0, 3.2, 0.09, 0.12);
  for (let i = 0; i < 8; i++) c.ball('silver', -1.1 + (i % 4) * 0.75, 2.95, -3.9 + Math.floor(i / 4) * 2.1, 0.16, 0.1, 0.42);
  for (const s of [1, -1]) {
    c.rod('steel', [s * 1.4, 2.2, 4.4], [s * 1.0, 1.9, 7.0], 0.12, 0.09, 8);
    c.rod('steel', [s * 1.0, 1.9, 7.0], [s * 0.9, 0.1, 7.9], 0.09, 0.07, 8);
    c.rod('glow', [s * 1.0, 1.9, 7.0], [s * 1.0, 1.92, 7.02], 0.17, 0.17, 8);
  }
  c.rod('gunmetal', [-1.3, 0.15, 7.9], [1.3, 0.15, 7.9], 0.12, 0.12, 8);
  for (let i = 0; i < 7; i++) c.rod('steel', [-1.2 + i * 0.4, 0.15, 7.9], [-1.0 + i * 0.33, 0.1, 5.4], 0.035, 0.035, 4);
  c.rod('gunmetal', [0, 3.7, 0.3], [0, 5.6, 0.1], 0.07, 0.03, 6);
  c.ball('glow', 0, 5.65, 0.1, 0.12);
  dome(c, 0.95, 2.6, -0.3, 0.26);
  return c.build();
}

// --- Fighting ships ----------------------------------------------------------------------------

/** Big-gun turret of the ironclad age: a riveted drum or gunhouse with `n` barrels. */
function ironTurret(c: Craft, x: number, y: number, z: number, r: number, n: number, bore: number, len: number, p: Paint, yaw = 0): void {
  c.turn('greyDark', x, y, z, [[0, r * 1.12], [r * 0.22, r * 1.12], [r * 0.24, r]], 'y', 28);
  c.within(x, y + r * 0.22, z, { yaw }, () => c.sub('turret', (k) => {
    k.turn(p, 0, 0, 0, [[0, r], [r * 0.72, r], [r * 0.82, r * 0.92], [r * 0.86, 0]], 'y', 28);
    k.turn('owner', 0, 0, 0, [[r * 0.5, r * 1.012], [r * 0.66, r * 1.012]], 'y', 28);
    for (let i = 0; i < 22; i++) k.ball('steel', Math.cos(i * 0.2856) * r, r * 0.08, Math.sin(i * 0.2856) * r, 0.045);
    k.turn('gunmetal', 0, r * 0.86, -r * 0.25, [[0, r * 0.28], [r * 0.2, r * 0.26], [r * 0.24, 0]], 'y', 14);
    k.box('dark', 0, r * 0.98, -r * 0.02, r * 0.4, r * 0.07, 0.08);
    k.sub('recoil', (b) => {
      for (let i = 0; i < n; i++) {
        const gx = (i - (n - 1) / 2) * bore * 5.4;
        b.box('dark', gx, r * 0.42, r * 0.94, bore * 3.6, r * 0.42, r * 0.16);
        b.turn('gunmetal', gx, r * 0.42, r * 0.7, [[0, bore * 1.7], [len * 0.3, bore * 1.6], [len * 0.31, bore * 1.35], [len * 0.62, bore * 1.2], [len * 0.63, bore * 1.05], [len * 0.96, bore * 0.95], [len * 0.97, bore * 1.15], [len, bore * 1.1], [len, bore * 0.7], [len * 0.9, bore * 0.6]], 'z', 14);
      }
    });
  }));
}

/** Industrial Era: a steam ironclad, ram bow, turrets fore and aft, guns along a casemate. */
export function ironclad(): Group {
  const c = afloat();
  const h = steelHull(c, { len: 42, beam: 10, free: 3.5, deck: 3.3, bowRise: 0.7, sternRise: 0.2, entry: 2.4, transom: 0.3, rake: -2.2, sternRake: 0.6, waist: 1.06 }, 'black', { lanes: 16 });
  // Ram under the bow, bow scroll in brass, armour belt with its bolts.
  c.body('black', [[17.8, 1.3, 1.1, 0.0, 2.2], [20.6, 0.75, 0.8, -0.05, 2.2], [22.8, 0.16, 0.24, -0.1]], 16);
  for (const s of [1, -1]) for (let i = 0; i < 3; i++) { const q = h.at(0.9 - i * 0.055, 2.75, s, 0.06); c.ring('brass', ...q, 0.34 - i * 0.07, 0.07, 'x', 12); }
  h.wale(c, 'black', () => 0.75, 1.25, 0.16, -0.72, 0.72);
  for (const s of [1, -1]) for (const u of steps(-0.7, 0.7, 26)) for (const y of [0.95, 1.8]) c.ball('iron', ...h.at(u, y, s, 0.18), 0.08);
  h.ports(c, 2.5, -0.86, -0.56, 5, 0.22);
  h.ports(c, 2.5, 0.55, 0.82, 5, 0.22);
  h.railing(c, -0.98, 0.97, { h: 1.05, gap: 1.8, p: 'white' });
  // Casemate with sponson guns, upper works in buff and white.
  c.body('black', [[-8.6, 3.2, 1.0, 4.1, 7], [-8.0, 4.3, 1.15, 4.2, 8], [7.0, 4.3, 1.15, 4.2, 8], [7.8, 3.2, 1.0, 4.1, 7]], 28);
  c.box('deckWood', 0, 5.34, -0.5, 8.0, 0.1, 15.4);
  for (const s of [1, -1]) for (const z of steps(-6.4, 5.4, 4)) {
    c.box('buff', s * 4.3, 4.25, z, 0.25, 1.15, 1.5);
    c.box('dark', s * 4.43, 4.3, z, 0.1, 0.62, 0.95);
    c.turn('gunmetal', s * 4.3, 4.3, z, ([[0, 0.24], [1.0, 0.2], [1.05, 0.15], [2.3, 0.12], [2.32, 0.17], [2.5, 0.16], [2.5, 0]] as Outline).map(([a, b]) => [a * s, b]), 'x', 12);
  }
  guard(c, 0, 5.4, -0.5, 8.0, 15.4, 0.95);
  ironTurret(c, 0, 3.55, 12.2, 2.5, 2, 0.24, 6.4, 'buff');
  ironTurret(c, 0, 3.45, -12.6, 2.5, 2, 0.24, 6.4, 'buff', Math.PI);
  // Conning tower and flying bridge.
  c.turn('black', 0, 5.4, 5.6, [[0, 1.3], [1.7, 1.3], [1.8, 1.15], [1.85, 0]], 'y', 20);
  c.turn('dark', 0, 5.4, 5.6, [[1.2, 1.32], [1.38, 1.32]], 'y', 20);
  c.box('deckWood', 0, 7.5, 4.6, 8.6, 0.14, 2.6);
  guard(c, 0, 7.57, 4.6, 8.6, 2.6, 0.95);
  for (const x of [-3.8, 3.8]) for (const z of [3.6, 5.6]) c.rod('white', [x, 5.4, z], [x, 7.5, z], 0.09, 0.09, 6);
  house(c, 'cream', 0, 7.57, 4.2, 3.4, 1.9, 1.8, { front: 5, win: 2, roof: 'wood' });
  // Two funnels, cowls, boats, masts with fighting tops and wireless.
  funnel(c, 0, 5.35, 1.3, 1.15, 7.4, 'buff', { pipes: true });
  funnel(c, 0, 5.35, -3.7, 1.15, 7.4, 'buff', { pipes: true });
  for (const s of [1, -1]) {
    for (const z of [2.7, -1.2, -5.8]) cowl(c, s * 2.5, 5.4, z, 0.5, 1.6, 'buff');
    davits(c, s, 4.6, 5.5, -2.0, 5.2);
    c.box('greyDark', s * 3.3, 5.75, -6.9, 1.0, 0.6, 1.0);
    c.rod('gunmetal', [s * 3.3, 6.2, -6.9], [s * 4.7, 6.4, -6.9], 0.07, 0.05, 7);
  }
  for (const [z, top] of [[7.6, 17], [-7.4, 15.5]] as Outline) {
    mast(c, z, 5.0, top, 0.3, 0, 'buff');
    c.turn('black', 0, 11, z, [[0, 0.3], [0.1, 1.1], [1.0, 1.15], [1.0, 1.0]], 'y', 18);
    c.rod('buff', [-3, 14.2, z], [3, 14.2, z], 0.1, 0.07, 6);
    for (const s of [1, -1]) for (const d of [-1.4, 0.4]) { stay(c, [s * 4.1, 5.4, z + d], [0, 11.2, z], 0.045); }
    for (const s of [1, -1]) stay(c, [s * 2.9, 14.2, z], [s * 2.0, 7.4, 0], 0.028);
  }
  stay(c, [0, 16.6, 7.6], [0, h.rail(1), h.z(1, 3)], 0.045);
  stay(c, [0, 16.6, 7.6], [0, 15.2, -7.4], 0.03);
  // Deck: skylights, bollards, chain, anchors, hands.
  for (const z of [16.6, -16.6]) c.box('wood', 0, 3.75, z, 1.5, 0.5, 1.2);
  for (const s of [1, -1]) {
    c.rod('iron', [s * 0.6, 3.75, 18.2], [s * 0.7, 3.62, 15.4], 0.1, 0.1, 5);
    for (const z of [15.6, -15.0]) for (const d of [0, 0.6]) c.turn('iron', s * 2.3, 3.4, z + d, [[0, 0.2], [0.5, 0.17], [0.52, 0.26], [0.62, 0.26], [0.64, 0]], 'y', 10);
    const q = h.at(0.8, 2.9, s, 0.12);
    anchor(c, q[0], q[1], q[2], s, 1.7);
  }
  for (const [x, y, z] of [[1.6, 3.4, 16.2], [-2.7, 3.4, 9.2], [2.8, 5.4, 3], [-3.3, 5.4, -4.6], [1.5, 7.6, 5.4], [2.4, 3.35, -16], [-3.6, 7.6, 4.6]]) sailor(c, x, y, z, x, { coat: 'white', legs: 'white', hat: 'white', scale: 1.2 });
  ensign(c, 0, 3.5, h.z(-1, 3) + 0.4, 4.2, 3.4);
  return c.build();
}

/** Industrial Era: a river monitor, awash but for one huge turret, a pilot house and a tall funnel. */
export function riverMonitor(): Group {
  const c = afloat();
  const h = steelHull(c, { len: 36, beam: 12, free: 1.55, deck: 1.5, bowRise: 0.5, sternRise: 0.2, entry: 3.6, transom: 0.55, rake: 0.5, sternRake: 0.5, waist: 0.98 }, 'black', { lanes: 18, band: false });
  h.wale(c, 'black', () => 0.6, 0.7, 0.3);
  h.wale(c, 'owner', (u) => h.rail(u) - 0.24, 0.16, 0.34);
  for (const s of [1, -1]) for (const u of steps(-0.86, 0.86, 30)) c.ball('iron', ...h.at(u, 0.95, s, 0.32), 0.09);
  h.railing(c, -0.97, 0.95, { h: 1.0, gap: 2.0, p: 'greyDark', r: 0.04 });
  ironTurret(c, 0, 1.6, 6.0, 3.7, 2, 0.4, 7.6, 'black');
  // Superstructure aft: ironwork house, pilot house, funnel, awning, boats.
  house(c, 'cream', 0, 1.6, -5.4, 6.4, 2.5, 11, { win: 6, ports: true, roof: 'deckWood' });
  guard(c, 0, 4.2, -5.4, 6.4, 11, 0.95);
  c.turn('black', 0, 4.2, -0.9, [[0, 1.5], [2.0, 1.5], [2.15, 1.3], [2.2, 0]], 'y', 22);
  c.turn('glass', 0, 4.2, -0.9, [[1.25, 1.52], [1.65, 1.52]], 'y', 22);
  c.turn('owner', 0, 4.2, -0.9, [[0.5, 1.52], [0.8, 1.52]], 'y', 22);
  funnel(c, 0, 4.2, -4.4, 1.25, 7.8, 'black', { pipes: true });
  for (const s of [1, -1]) {
    cowl(c, s * 2.2, 4.2, -2.6, 0.55, 1.5, 'buff');
    cowl(c, s * 2.2, 4.2, -6.6, 0.55, 1.5, 'buff');
    davits(c, s, 4.2, 3.0, -8.0, 4.8);
    // Quick-firers behind shields on the house top.
    c.within(s * 2.2, 4.2, -9.6, { yaw: s * 1.9 }, () => {
      c.turn('greyDark', 0, 0, 0, [[0, 0.5], [0.7, 0.25], [0.9, 0.2]], 'y', 12);
      c.turn('gunmetal', 0, 1.05, -0.5, [[0, 0], [0, 0.16], [0.9, 0.14], [0.95, 0.09], [2.8, 0.07], [2.8, 0]], 'z', 10);
      c.box('buff', 0, 1.1, 0.35, 1.3, 1.1, 0.07, 0.15);
    });
    for (const z of [15.0, -14.6]) for (const d of [0, 0.7]) c.turn('iron', s * 2.5, 1.55, z + d, [[0, 0.22], [0.5, 0.19], [0.52, 0.28], [0.64, 0.28], [0.66, 0]], 'y', 10);
    c.rod('iron', [s * 0.7, 1.75, 16.6], [s * 0.8, 1.68, 12.6], 0.11, 0.11, 5);
    const q = h.at(0.84, 1.4, s, 0.3);
    anchor(c, q[0], q[1], q[2], s, 1.3);
  }
  mast(c, -10.2, 4.2, 12.6, 0.24, 0, 'buff');
  c.rod('buff', [-2.2, 10.4, -10.2], [2.2, 10.4, -10.2], 0.09, 0.06, 6);
  stay(c, [0, 12.2, -10.2], [0, 1.8, -17.4], 0.04);
  stay(c, [0, 12.2, -10.2], [0, 11.6, -4.6], 0.035);
  // Striped awning over the quarterdeck.
  for (const s of [1, -1]) for (const z of [-11.6, -14.2, -16.6]) c.rod('white', [s * 2.6, 1.6, z], [s * 2.6, 4.2, z], 0.07, 0.07, 5);
  for (let i = 0; i < 6; i++) sheet(c, i % 2 ? 'ownerCloth' : 'sail', (z, x) => [x, 4.3 + (1 - (x / 2.8) ** 2) * 0.55, z], [-16.8 + i * 0.88, -15.92 + i * 0.88], steps(-2.8, 2.8, 6));
  for (const [x, z] of [[3.8, 1.2], [-4.2, 0.4], [1.6, 13.2], [-1.2, -13.4]]) sailor(c, x, 1.55, z, x, { coat: 'white', legs: 'white', hat: 'white', scale: 1.2 });
  ensign(c, 0, 1.7, h.z(-1, 1.4) + 0.3, 4.0, 3.2);
  return c.build();
}

/** Faceted modern gunhouse with one long barrel. */
export function navalGun(c: Craft, y: number, z: number, s: number, yaw = 0): void {
  c.turn('greyDark', 0, y, z, [[0, 1.55 * s], [0.18 * s, 1.55 * s], [0.2 * s, 1.35 * s]], 'y', 24);
  c.within(0, y + 0.18 * s, z, { yaw, scale: s }, () => c.sub('turret', (k) => {
    k.slab('navy', [[1.75, 0], [1.3, 1.35], [0.55, 1.95], [-1.45, 1.95], [-1.8, 1.3], [-1.8, 0]], 2.5, 0, { y: 0.9, by: 0.42 });
    k.box('owner', 0, 1.97, -0.5, 1.6, 0.06, 1.8);
    k.box('dark', 0, 1.15, 1.45, 0.6, 0.7, 0.3, -0.35);
    k.box('greyDark', 0.95, 0.8, -1.82, 0.45, 1.0, 0.05);
    k.sub('recoil', (b) => b.turn('greyDark', 0, 1.15, 1.2, [[0, 0.42], [0.7, 0.4], [0.75, 0.32], [2.2, 0.26], [2.25, 0.32], [2.6, 0.32], [2.65, 0.22], [4.7, 0.18], [4.75, 0.25], [5.2, 0.25], [5.2, 0.1], [4.8, 0.08]], 'z', 14));
  }));
}

/** Close-in gun: white radar drum over a cluster of barrels. */
export function closeIn(c: Craft, x: number, y: number, z: number, yaw: number): void {
  c.turn('navy', x, y, z, [[0, 0.8], [0.5, 0.7], [0.55, 0.5]], 'y', 16);
  c.within(x, y + 0.5, z, { yaw }, () => {
    c.box('navy', 0, 0.55, 0, 1.0, 0.9, 0.9);
    c.turn('white', 0, 1.0, 0, [[0, 0.46], [1.0, 0.46], [1.3, 0.33], [1.42, 0]], 'y', 16);
    for (let i = 0; i < 6; i++) c.rod('gunmetal', [Math.cos(i * 1.047) * 0.13, 0.62 + Math.sin(i * 1.047) * 0.13, 0.4], [Math.cos(i * 1.047) * 0.13, 0.62 + Math.sin(i * 1.047) * 0.13, 2.1], 0.045, 0.045, 5);
    for (const k of [1.0, 1.7]) c.turn('greyDark', 0, 0.62, k, [[0, 0.22], [0.1, 0.22]], 'z', 10);
  });
}

/** Block of vertical launch cells: hatches in a grid. */
export function cells(c: Craft, y: number, z: number, cols: number, rows: number, size = 0.82): void {
  c.box('greyDark', 0, y + 0.14, z, cols * size + 0.5, 0.28, rows * size + 0.5);
  for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++) {
    const [x, d] = [(i - (cols - 1) / 2) * size, (j - (rows - 1) / 2) * size];
    c.box((i + j) % 5 === 2 ? 'owner' : 'greyLight', x, y + 0.31, z + d, size * 0.8, 0.07, size * 0.8);
    c.box('dark', x, y + 0.35, z + d - size * 0.3, size * 0.5, 0.03, 0.07);
  }
}

/** Stern landing deck: circle, cross lines, safety nets; a helicopter lashed down if `craft`. */
export function helipad(c: Craft, y: number, z: number, r: number, craft: boolean): void {
  c.ring('white', 0, y + 0.05, z, r, 0.07, 'y', 40);
  c.box('white', 0, y + 0.05, z, 0.16, 0.04, r * 2.6);
  c.box('white', 0, y + 0.05, z, r * 2.0, 0.04, 0.16);
  c.ring('owner', 0, y + 0.06, z, r * 0.42, 0.1, 'y', 24);
  if (!craft) return;
  c.within(0, y, z, {}, () => {
    c.body('greyDark', [[3.0, 0.3, 0.35, 1.35], [2.3, 0.8, 0.75, 1.5, 2.4], [0.4, 0.95, 0.95, 1.65, 2.8], [-1.4, 0.7, 0.7, 1.85, 2.6], [-2.4, 0.26, 0.3, 2.1], [-5.2, 0.13, 0.17, 2.3]], 18);
    c.body('glass', [[2.96, 0.32, 0.3, 1.52], [2.3, 0.82, 0.55, 1.75, 2.2], [1.5, 0.9, 0.5, 1.95, 2.4]], 16);
    c.box('greyDark', 0, 2.75, 0, 0.7, 0.5, 1.8);
    c.fin('owner', [[2.2, 0, -4.7, 0.9, 0.08], [3.7, 0, -5.3, 0.6, 0.06]]);
    c.rod('gunmetal', [0, 2.9, 0], [0, 3.35, 0], 0.12);
    // Blades folded astern.
    for (const a of [-0.42, -0.14, 0.14, 0.42]) c.beam('dark', [0, 3.35, 0], [Math.sin(a) * 5.0, 3.12, -Math.cos(a) * 5.0], 0.32, 0.05);
    for (const s of [1, -1]) { c.rod('gunmetal', [s * 0.6, 1.1, 0.8], [s * 1.05, 0.25, 0.8], 0.07); c.turn('tyre', s * 1.05, 0.25, 0.8, [[-0.12, 0], [-0.12, 0.25], [0.12, 0.25], [0.12, 0]], 'x', 12); c.box('owner', s * 0.96, 1.6, 0.2, 0.03, 0.4, 0.7); }
  });
}

/** Modern Era: a missile destroyer. `cruiser` is the longer, heavier missile cruiser. */
function modernWarship(cruiser: boolean): Group {
  const c = afloat(1.16);
  const L = cruiser ? 62 : 50;
  const h = steelHull(c, { len: L, beam: cruiser ? 11.4 : 9.2, free: 3.6, deck: 3.55, bowRise: 2.2, sternRise: 0, entry: 1.9, transom: 0.74, rake: 4.2, sternRake: 0.4, waist: 0.82, mid: -0.2 }, cruiser ? 'hullGrey' : 'navy', { band: false, deck: 'deckGrey', lanes: 1 });
  // Owner's slanted bands behind the bow, pale numbers' plate, scuppers, knuckle line, screws' guard.
  for (const [a, w, p] of [[0.5, 0.06, 'owner'], [0.57, 0.018, 'white'], [0.6, 0.02, 'owner']] as Array<[number, number, Paint]>) for (const s of [1, -1]) sheet(c, p, (u, t) => h.at(u + t * 0.05, mix(0.5, h.rail(u + t * 0.05), t), s, 0.03), [a, a + w], steps(0, 1, 5));
  h.wale(c, 'owner', (u) => h.rail(u) - 1.25, 1.05, 0.05, -0.99, 0.42);
  h.wale(c, 'white', (u) => h.rail(u) - 1.42, 0.16, 0.05, -0.99, 0.42);
  h.wale(c, cruiser ? 'hullGrey' : 'navy', (u) => 1.9 + Math.max(0, u) ** 2.4 * 1.6, 0.12, 0.07, -0.95, 0.94);
  h.wale(c, 'greyDark', (u) => h.rail(u) - 0.1, 0.12, 0.06);
  for (const s of [1, -1]) { for (const u of steps(-0.8, 0.45, 12)) c.box('dark', ...h.at(u, 3.2, s, 0.02), 0.05, 0.16, 0.4); const q = h.at(0.8, 4.2, s, 0.05); c.box('dark', q[0], q[1], q[2], 0.3, 0.9, 1.0); anchor(c, q[0] + s * 0.15, q[1] + 0.2, q[2], s, 1.3); }
  h.railing(c, -0.99, 0.97, { h: 1.1, gap: 1.9 });
  // Forecastle: chains, capstans, breakwater, gun, cells.
  const z0 = L * 0.5;
  for (const s of [1, -1]) { c.rod('iron', [s * 0.5, h.deck(0.84) + 0.1, z0 * 0.86], [s * 0.6, h.deck(0.66) + 0.1, z0 * 0.68], 0.1, 0.1, 5); c.turn('greyDark', s * 0.65, h.deck(0.67), z0 * 0.67, [[0, 0.5], [0.3, 0.3], [0.55, 0.3], [0.6, 0.42], [0.7, 0.4], [0.7, 0]], 'y', 14); c.box('navy', s * 1.4, h.deck(0.6) + 0.35, z0 * 0.6, 2.9, 0.7, 0.1, -0.3, s * 0.45); }
  if (cruiser) {
    // Two gunhouses, the second firing over the first.
    navalGun(c, h.deck(0.5) + 0.02, z0 * 0.54, 1.4);
    c.turn('navy', 0, h.deck(0.3), z0 * 0.335, [[0, 2.4], [1.75, 2.1], [1.8, 0]], 'y', 24);
    navalGun(c, h.deck(0.3) + 1.8, z0 * 0.33, 1.4);
  } else {
    navalGun(c, h.deck(0.46) + 0.02, z0 * 0.5, 1.5);
    cells(c, h.deck(0.28), z0 * 0.28, 6, 4);
  }
  const y = 3.6;
  // Superstructure: slab-sided, leaning in, bridge windows wrapped round the front.
  const f0 = cruiser ? 6.2 : 4.6;
  c.slab('navy', [[f0, y - 0.1], [f0 - 0.9, y + 3.2], [-6.5, y + 3.2], [-6.9, y - 0.1]], cruiser ? 8.0 : 7.0, 0, { y: y + 1, by: 0.5 });
  c.slab('navy', [[f0 - 1.2, y + 3.1], [f0 - 1.9, y + 5.9], [f0 - 6.6, y + 5.9], [f0 - 7.1, y + 3.1]], cruiser ? 6.6 : 5.8, 0, { y: y + 4.6, by: 0.32 });
  sheet(c, 'glass', (x, t) => [x * (2.35 + (cruiser ? 0.35 : 0)), y + mix(4.7, 5.45, t), mix(f0 - 1.6, f0 - 1.79, t) + 0.04], [-1, 1], [0, 1]);
  for (const s of [1, -1]) sheet(c, 'glass', (z, t) => [s * ((cruiser ? 3.3 : 2.9) - 0.3), y + mix(4.7, 5.45, t), z], [f0 - 4.6, f0 - 1.9], [0, 1]);
  for (const x of steps(-2.0, 2.0, 5)) c.box('navy', x, y + 5.08, f0 - 1.66, 0.12, 0.85, 0.12, -0.25);
  c.box('navy', 0, y + 5.98, f0 - 4.2, 6.8, 0.16, 5.4);
  c.box('owner', 0, y + 6.09, f0 - 3.0, 6.4, 0.06, 2.4);
  for (const s of [1, -1]) {
    // Bridge wings, flat radar faces, doors, ladders, rafts, boat.
    c.box('navy', s * 3.7, y + 4.0, f0 - 3.4, 1.8, 0.14, 1.7);
    c.box('navy', s * 4.55, y + 4.5, f0 - 3.4, 0.1, 1.0, 1.7);
    c.turn('greyLight', s * (cruiser ? 2.95 : 2.55), y + 3.9, f0 - 6.0, ([[0, 0.95], [0.16, 0.95], [0.18, 0]] as Outline).map(([a, b]) => [a * s, b]), 'x', 8);
    for (const z of [2.0, -2.2, -5.0]) c.box('greyDark', s * (cruiser ? 3.82 : 3.32), y + 0.9, z, 0.25, 1.6, 0.75);
    if (!cruiser) for (let i = 0; i < 4; i++) { c.rod('white', [s * 3.9, y + 1.0, -1.4 - i * 0.95], [s * 3.9, y + 1.0, -2.2 - i * 0.95], 0.34, 0.34, 10); }
    boat(c, s * 3.6, y + (cruiser ? 3.3 : 0.4), cruiser ? -13.2 : -8.4, 4.4, { cover: 'netOrange', p: 'greyDark' });
    if (!cruiser) c.rod('greyLight', [s * 2.7, y + 0.1, -7.8], [s * 3.6, y + 2.7, -8.2], 0.12, 0.09, 6);
  }
  navyMast(c, y + 6, f0 - 5.2, cruiser);
  // Funnels: faceted casings with black caps and the owner's band.
  const stack = (z: number) => {
    c.slab('navy', [[z + 2.0, y + 3], [z + 1.3, y + 6.6], [z - 1.9, y + 6.6], [z - 2.3, y + 3]], 4.0, 0, { y: y + 4.5, by: 0.5 });
    c.slab('owner', [[z + 1.62, y + 5.0], [z + 1.5, y + 5.7], [z - 2.0, y + 5.7], [z - 2.08, y + 5.0]], 3.12);
    c.box('dark', 0, y + 6.75, z - 0.3, 2.7, 0.35, 2.9);
    for (const x of [-0.65, 0.65]) c.rod('heat', [x, y + 6.8, z - 0.3], [x, y + 7.4, z - 0.5], 0.42, 0.42, 14);
    c.within(0, y + 7.3, z - 0.4, {}, () => c.sub('smoke', (k) => k.rod('dark', [0, 0, 0], [0, 0.01, 0], 0.01, 0.01, 3)));
    for (const s of [1, -1]) for (let i = 0; i < 4; i++) c.box('dark', s * 1.93, y + 3.7 + i * 0.28, z, 0.1, 0.13, 1.8, 0, 0, s * 0.1);
  };
  stack(-3.8);
  if (cruiser) {
    stack(-11.6);
    c.slab('navy', [[-8.6, y - 0.1], [-8.9, y + 3.1], [-15.4, y + 3.1], [-15.8, y - 0.1]], 7.0, 0, { y: y + 1, by: 0.5 });
    lattice(c, 0, y + 3.1, -14.6, 6.4, 1.8);
    searchRadar(c, 0, y + 10, -14.6, 3.0, 1.7);
    cells(c, y, -18.6, 7, 4);
    helipad(c, y, -25.4, 3.0, false);
    // The cruiser's teeth: banks of heavy missile tubes raked forward along both sides.
    for (const s of [1, -1]) for (let i = 0; i < 4; i++) c.within(s * 4.35, y + 1.7, 3.6 - i * 4.1, { pitch: 0.3, yaw: s * 0.05 }, () => {
      c.turn('greyLight', 0, 0, 0, [[-2.6, 0], [-2.6, 0.72], [-2.4, 0.78], [2.2, 0.78], [2.25, 0.86], [2.6, 0.86]], 'z', 18);
      c.turn('owner', 0, 0, 0, [[2.6, 0.86], [2.75, 0.7], [2.85, 0]], 'z', 18);
      for (const k of [-1.5, 0.4]) c.turn('greyDark', 0, 0, 0, [[k, 0.83], [k + 0.25, 0.83]], 'z', 18);
      c.box('greyDark', 0, -0.95, 0.9, 1.1, 0.9, 0.3);
      c.box('greyDark', 0, -0.8, -1.4, 1.1, 0.5, 0.3);
    });
    closeIn(c, 0, y + 3.3, -9.4 + 0.4, Math.PI / 2);
  } else {
    // Hangar with a roller door, torpedo tubes, helicopter on its deck.
    c.slab('navy', [[-8.6, y - 0.1], [-9.0, y + 3.3], [-13.2, y + 3.3], [-13.3, y - 0.1]], 6.6, 0, { y: y + 1, by: 0.4 });
    c.box('greyDark', 0, y + 1.4, -13.32, 4.4, 2.6, 0.08);
    for (let i = 0; i < 7; i++) c.box('dark', 0, y + 0.4 + i * 0.36, -13.38, 4.3, 0.05, 0.04);
    closeIn(c, 0, y + 3.3, -11.2, Math.PI);
    dome(c, 2.3, y + 3.3, -9.8, 0.62);
    dome(c, -2.3, y + 3.3, -9.8, 0.62);
    helipad(c, y, -18.4, 3.0, true);
    for (const s of [1, -1]) c.within(s * 1.4, y + 3.3, -7.4, { yaw: s * 1.3, pitch: 0.3 }, () => { for (let i = 0; i < 4; i++) c.turn('greyLight', (i % 2 - 0.5) * 0.7, 0.4 + Math.floor(i / 2) * 0.7, 0, [[-1.5, 0], [-1.5, 0.31], [1.5, 0.31], [1.55, 0]], 'z', 12); });
  }
  dome(c, 2.2, y + 6.05, f0 - 5.6, 0.55);
  dome(c, -2.2, y + 6.05, f0 - 5.6, 0.55);
  for (const s of [1, -1]) c.rod('greyLight', [s * 2.6, y + 6, f0 - 2.4], [s * 3.2, y + 11, f0 - 3.4], 0.05, 0.02, 4);
  for (const [x, z] of [[1.6, z0 * 0.72], [-2.9, 7], [3.2, -L * 0.3]]) sailor(c, x, h.deck(z / z0), z, x, { coat: 'nightDark', legs: 'nightDark', hat: 'white', scale: 1.15 });
  ensign(c, 0, y, h.z(-1, 3.5) + 0.3, 3.4, 2.6, 'greyLight');
  return c.build();
}

/** Foremast: a raked pylon with yards, lamps and a turning radar. */
export function navyMast(c: Craft, y: number, z: number, tall: boolean): void {
  const H = tall ? 8.6 : 7.4;
  c.slab('navy', [[z + 1.3, y], [z + 0.2, y + H * 0.62], [z - 0.7, y + H * 0.62], [z - 1.3, y]], 1.9, 0, { y: y + 2, by: 0.45 });
  c.rod('greyLight', [0, y + H * 0.6, z - 0.2], [0, y + H, z - 0.4], 0.2, 0.08, 8);
  for (const [k, w] of [[0.5, 5.2], [0.78, 3.6]] as Outline) {
    c.beam('greyLight', [-w / 2, y + H * k, z - 0.25], [w / 2, y + H * k, z - 0.25], 0.16, 0.16);
    for (const s of [1, -1]) { c.rod('greyLight', [s * w / 2, y + H * k, z - 0.25], [s * w / 2, y + H * k + 1.0, z - 0.25], 0.045, 0.02, 4); c.ball('lamp', s * w * 0.32, y + H * k + 0.2, z - 0.2, 0.12); }
  }
  searchRadar(c, 0, y + H * 0.42 + 0.5, z + 1.25, 1.7, 0.7);
  c.box('navy', 0, y + H * 0.42 - 0.08, z + 0.9, 1.0, 0.16, 1.5);
  c.turn('white', 0, y + H * 0.9, z - 0.35, [[0, 0.32], [0.5, 0.32], [0.62, 0]], 'y', 12);
  for (const s of [1, -1]) c.rod('rope', [s * 2.4, y + H * 0.5, z - 0.25], [s * 1.7, y + 0.1, z - 1.6], 0.018, 0.018, 3);
  c.within(0, 0, 0, {}, () => sheet(c, 'ownerCloth', (s, t) => [2.2 + Math.sin(s * 5) * 0.12, y + H * 0.46 - t * 0.8 - s * 0.15, z - 0.3 - s * 1.3], steps(0, 1, 6), [0, 1]));
}
export const destroyer = (): Group => modernWarship(false);
export const cruiser = (): Group => modernWarship(true);

/** Rail gun: two glowing rails held in ceramic yokes. */
function railGun(k: Craft, x: number, y: number, z: number, len: number, w: number): void {
  for (const s of [1, -1]) k.slab('greyDark', [[z, y - w * 1.1], [z + len * 0.6, y - w * 0.85], [z + len, y - w * 0.4], [z + len, y + w * 0.4], [z + len * 0.6, y + w * 0.85], [z, y + w * 1.1]], w * 0.55, x + s * w * 0.62);
  k.box('glow', x, y, z + len * 0.5, w * 0.4, w * 0.7, len * 0.96);
  k.slab('shell', [[z - 0.3, y - w * 1.3], [z + len * 0.3, y - w * 1.25], [z + len * 0.36, y + w * 0.9], [z + len * 0.24, y + w * 1.35], [z - 0.3, y + w * 1.4]], w * 2.1, x);
  for (const t of [0.56, 0.78]) k.box('gunmetal', x, y, z + len * t, w * 2.0, w * (2.1 - t * 0.7), len * 0.035);
}

export function pulseTurret(c: Craft, x: number, y: number, z: number, s: number, n: number, yaw = 0): void {
  c.turn('gunmetal', x, y, z, [[0, 2.2 * s], [0.25 * s, 2.2 * s], [0.3 * s, 1.9 * s]], 'y', 32);
  c.ring('glow', x, y + 0.27 * s, z, 2.04 * s, 0.05, 'y', 36);
  c.within(x, y + 0.28 * s, z, { yaw, scale: s }, () => c.sub('turret', (k) => {
    k.slab('shell', [[2.4, 0.1], [2.0, 0.9], [0.7, 1.65], [-1.6, 1.65], [-2.3, 1.0], [-2.3, 0.1]], 3.5 + (n - 2) * 1.1, 0, { y: 0.8, by: 0.55 });
    k.box('owner', 0, 1.68, -0.5, 1.4, 0.06, 1.5);
    k.box('glow', 0, 1.7, 0.45, 1.5, 0.05, 0.08);
    k.sub('recoil', (b) => { for (let i = 0; i < n; i++) railGun(b, (i - (n - 1) / 2) * 1.35, 0.85, 1.5, 6.4, 0.36); });
  }));
}

/** Nuclear Era: a wave-piercing trimaran with faceted sides and pulse guns. */
export function stormCutter(): Group {
  const c = afloat();
  const h = steelHull(c, { len: 46, beam: 6.8, free: 3.0, deck: 2.95, bowRise: -0.7, sternRise: 0, entry: 1.7, transom: 0.8, rake: -3.4, waist: 1.18, mid: -0.35 }, 'night', { band: false, deck: 'greyDark', lanes: 1, bottom: 'nightDark', line: 'nightDark' });
  h.wale(c, 'glow', () => 0.62, 0.12, 0.05, -0.96, 0.9);
  h.wale(c, 'shell', (u) => h.rail(u) - 0.55, 0.5, 0.1, -0.98, 0.28);
  for (const s of [1, -1]) {
    sheet(c, 'owner', (u, t) => h.at(u + t * 0.06, mix(1.0, h.rail(u + t * 0.06) - 0.1, t), s, 0.03), [0.3, 0.42], steps(0, 1, 4));
    sheet(c, 'owner', (u, t) => h.at(u + t * 0.06, mix(1.0, h.rail(u + t * 0.06) - 0.1, t), s, 0.03), [0.46, 0.49], steps(0, 1, 4));
    // Outriggers on swept arms.
    c.body('night', [[-20, 0.6, 0.7, 0.5, 3], [-17, 0.8, 0.9, 0.6, 3], [-6, 0.7, 0.85, 0.6, 2.6], [1, 0.08, 0.3, 0.5]], 18, s * 6.6);
    c.rod('glow', [s * 7.36, 0.7, -18], [s * 7.3, 0.7, -6], 0.05, 0.05, 5);
    c.box('owner', s * 7.35, 1.1, -14, 0.08, 0.45, 5);
    for (const z of [-15.5, -8.5]) c.add('greyDark', wedge([[s * 2.6, 2.7, z + 1.8], [s * 2.6, 2.7, z - 1.8], [s * 6.6, 1.3, z - 2.6], [s * 6.6, 1.3, z + 0.2]], 0.34));
  }
  // Superstructure: one faceted island, sensor faces, glass band.
  const y = 2.95;
  c.slab('shell', [[6.5, y - 0.1], [3.2, y + 3.0], [-11.5, y + 3.0], [-13.5, y - 0.1]], 5.6, 0, { y: y + 1, by: 0.9 });
  c.slab('shell', [[2.6, y + 2.9], [0.6, y + 5.0], [-5.8, y + 5.0], [-7.2, y + 2.9]], 3.6, 0, { y: y + 4, by: 0.5 });
  sheet(c, 'glass', (x, t) => [x * mix(1.72, 1.4, t), y + mix(3.3, 4.2, t), mix(2.24, 1.4, t) + 0.05], [-1, 1], [0, 1]);
  c.box('glow', 0, y + 3.14, 2.42, 3.3, 0.07, 0.07);
  for (const s of [1, -1]) {
    c.box('greyDark', s * 1.45, y + 4.1, -4.0, 0.9, 1.3, 2.2, 0, 0, s * 0.18);
    for (let i = 0; i < 5; i++) c.box('dark', s * 1.98, y + 1.9, -6 - i * 0.7, 0.35, 0.9, 0.34, 0, 0, s * 0.4);
    c.rod('gunmetal', [s * 0.8, y + 5, -5], [s * 1.2, y + 8.6, -6], 0.06, 0.02, 5);
  }
  c.slab('shell', [[-2.2, y + 4.9], [-3.2, y + 8.4], [-4.0, y + 8.4], [-4.6, y + 4.9]], 1.0, 0, { y: y + 6, by: 0.22 });
  for (let i = 0; i < 3; i++) c.ring('glow', 0, y + 6.2 + i * 0.85, -3.45 - i * 0.1, 0.95 - i * 0.16, 0.05, 'y', 26);
  c.ball('glow', 0, y + 8.7, -3.6, 0.26);
  pulseTurret(c, 0, h.deck(0.42), 10.0, 0.86, 2);
  pulseTurret(c, 0, y + 3.05, -9.6, 0.62, 2, Math.PI);
  cells(c, y, -16.0, 5, 3);
  // Drone deck and water-jet nozzles.
  c.ring('glow', 0, y + 0.05, -19.8, 1.7, 0.06, 'y', 32);
  c.box('owner', 0, y + 0.03, -19.8, 1.4, 0.05, 1.4, 0, 0.785);
  for (const x of [-1.4, 0, 1.4]) { c.turn('gunmetal', x, 0.9, -23.6, [[0, 0.6], [0.9, 0.7], [0.9, 0]], 'z', 14); c.turn('glow', x, 0.9, -23.6, [[0.1, 0], [0.1, 0.46]], 'z', 14); }
  return c.build();
}

/** A flat slab through four corners. */
export function wedge(q: V[], thick: number) {
  const k = new Craft();
  const f = (s: number, t: number, d: number): V => { const p = (i: number) => mix(mix(q[0][i], q[1][i], s), mix(q[3][i], q[2][i], s), t); return [p(0), p(1) + d, p(2)]; };
  sheet(k, 'greyDark', (s, t) => f(s, t, thick / 2), [0, 1], [0, 1]);
  sheet(k, 'greyDark', (s, t) => f(s, t, -thick / 2), [0, 1], [0, 1]);
  for (const s of [0, 1]) sheet(k, 'greyDark', (t, d) => f(s, t, d), [0, 1], [-thick / 2, thick / 2]);
  const g = (k.build().children[0] as Mesh<BufferGeometry>).geometry;
  for (const a of ['aTone', 'aSurf', 'aGrain']) g.deleteAttribute(a);
  return g;
}

/** Nuclear Era: a rail dreadnought, triple rail turrets round a stepped citadel. */
export function railDreadnought(): Group {
  const c = afloat();
  const h = steelHull(c, { len: 64, beam: 13.5, free: 4.0, deck: 3.95, bowRise: 1.0, sternRise: 0, entry: 2.2, transom: 0.7, rake: 2.6, waist: 0.96, mid: -0.12 }, 'night', { band: false, deck: 'greyDark', lanes: 1, bottom: 'nightDark', line: 'nightDark' });
  h.wale(c, 'glow', () => 0.7, 0.1, 0.06, -0.97, 0.93);
  h.wale(c, 'shell', () => 1.2, 1.5, 0.32, -0.7, 0.62);
  h.wale(c, 'owner', (u) => h.rail(u) - 0.65, 0.42, 0.06, -0.97, 0.95);
  h.railing(c, -0.98, 0.95, { h: 1.0, gap: 2.4, p: 'greyDark', r: 0.045 });
  for (const s of [1, -1]) { const q = h.at(0.82, 3.6, s, 0.06); c.box('dark', q[0], q[1], q[2], 0.4, 1.1, 1.3); anchor(c, q[0] + s * 0.2, q[1] + 0.2, q[2], s, 1.6); }
  const y = 4.0;
  pulseTurret(c, 0, h.deck(0.58), 18.0, 1.12, 3);
  c.turn('shell', 0, y, 10.4, [[0, 3.0], [1.9, 2.7], [1.95, 0]], 'y', 32);
  pulseTurret(c, 0, y + 1.95, 10.4, 1.12, 3);
  pulseTurret(c, 0, y, -21.5, 1.12, 3, Math.PI);
  // Citadel: stepped, faceted, a glass band and a reactor column with rings.
  c.slab('shell', [[6.4, y - 0.1], [4.6, y + 2.8], [-13.4, y + 2.8], [-15, y - 0.1]], 10.0, 0, { y: y + 1, by: 0.8 });
  c.slab('shell', [[3.9, y + 2.7], [2.2, y + 6.2], [-4.4, y + 6.2], [-5.6, y + 2.7]], 7.0, 0, { y: y + 4, by: 0.6 });
  c.slab('shell', [[1.9, y + 6.1], [0.7, y + 8.8], [-2.9, y + 8.8], [-3.7, y + 6.1]], 4.8, 0, { y: y + 7, by: 0.4 });
  sheet(c, 'glass', (x, t) => [x * mix(2.25, 2.05, t), y + mix(7.2, 8.2, t), mix(1.42, 0.98, t) + 0.06], [-1, 1], [0, 1]);
  for (const s of [1, -1]) sheet(c, 'glass', (z, t) => [s * 2.03, y + mix(7.25, 8.2, t), z], [-2.6, 0.7], [0, 1]);
  c.box('glow', 0, y + 7.0, 1.55, 4.2, 0.08, 0.08);
  c.box('glow', 0, y + 3.0, 3.86, 6.2, 0.08, 0.08);
  c.turn('greyDark', 0, y + 2.8, -9.4, [[0, 2.2], [0.8, 1.9], [5.0, 1.5], [5.2, 1.7], [5.6, 1.7], [5.6, 0]], 'y', 30);
  for (let i = 0; i < 5; i++) { c.ring('glow', 0, y + 4.0 + i * 0.75, -9.4, 1.86 - i * 0.08, 0.09, 'y', 34); }
  c.turn('glow', 0, y + 8.42, -9.4, [[0, 1.3], [0.02, 0]], 'y', 28);
  for (let i = 0; i < 4; i++) { const a = i * (Math.PI / 2) + 0.785; c.beam('shell', [Math.cos(a) * 2.6, y + 2.8, -9.4 + Math.sin(a) * 2.6], [Math.cos(a) * 1.75, y + 8.4, -9.4 + Math.sin(a) * 1.75], 0.5, 0.4); }
  c.slab('shell', [[-0.2, y + 8.7], [-1.0, y + 13.5], [-1.9, y + 13.5], [-2.6, y + 8.7]], 1.2, 0, { y: y + 10, by: 0.26 });
  for (let i = 0; i < 3; i++) c.ring('glow', 0, y + 10.4 + i * 1.0, -1.45 - i * 0.05, 1.15 - i * 0.2, 0.06, 'y', 28);
  c.ball('glow', 0, y + 13.8, -1.45, 0.32);
  for (const s of [1, -1]) {
    c.turn('shell', s * 3.9, y + 2.8, -4.4 - 3.4, [[0, 0.8], [0.6, 0.7], [0.65, 0]], 'y', 16);
    c.within(s * 3.9, y + 3.4, -7.8, { yaw: s * 1.2, pitch: 0.4 }, () => { c.box('greyDark', 0, 0.2, 0, 0.9, 0.7, 1.4); for (const x of [-0.22, 0.22]) c.rod('gunmetal', [x, 0.25, 0.6], [x, 0.25, 2.4], 0.1, 0.07, 8); });
    c.turn('shell', s * 3.9, y + 2.8, 1.0, [[0, 0.8], [0.6, 0.7], [0.65, 0]], 'y', 16);
    c.within(s * 3.9, y + 3.4, 1.0, { yaw: s * 0.8, pitch: 0.4 }, () => { c.box('greyDark', 0, 0.2, 0, 0.9, 0.7, 1.4); for (const x of [-0.22, 0.22]) c.rod('gunmetal', [x, 0.25, 0.6], [x, 0.25, 2.4], 0.1, 0.07, 8); });
    for (let i = 0; i < 6; i++) c.box('dark', s * 4.72, y + 1.3, -12 + i * 2.4, 0.16, 0.7, 1.2, 0, 0, s * 0.15);
    c.box('owner', s * 3.4, y + 4.4, -0.8, 0.12, 1.3, 3.0, 0, 0, s * 0.1);
    c.rod('gunmetal', [s * 1.8, y + 8.8, -2.4], [s * 2.6, y + 13, -3.6], 0.07, 0.02, 5);
    dome(c, s * 2.4, y + 6.25, -3.6, 0.6);
  }
  cells(c, y + 2.8, -12.4 + 0.2, 6, 1);
  return c.build();
}

// --- Transports --------------------------------------------------------------------------------

/** Industrial Era: a steam transport, tall white upperworks and rows of boats. */
export function steamTransport(): Group {
  const c = afloat();
  const h = steelHull(c, { len: 44, beam: 9.6, free: 4.0, deck: 3.3, bowRise: 1.3, sternRise: 0.8, entry: 2.5, transom: 0.25, rake: 0.5, sternRake: 2.0, waist: 0.95, castles: [[-1, -0.72, 0.9], [0.74, 1, 0.9]] }, 'black', { lanes: 14 });
  h.bulwark(c, 'cream', 'wood', 0.22);
  h.ports(c, 2.6, -0.8, 0.78, 22, 0.2);
  h.ports(c, 1.6, -0.6, 0.6, 16, 0.18);
  // Three decks of cabins with promenades, stays and awnings.
  const y = 3.3;
  house(c, 'white', 0, y, -0.8, 7.8, 2.3, 16, { win: 11, front: 5, roof: 'deckWood' });
  guard(c, 0, y + 2.42, -0.8, 8.6, 16.2, 0.95);
  for (const s of [1, -1]) for (const z of steps(-8.6, 7, 9)) c.rod('white', [s * 4.2, y, z], [s * 4.2, y + 2.3, z], 0.06, 0.06, 5);
  c.box('deckWood', 0, y + 2.33, -0.8, 8.8, 0.12, 16.4);
  house(c, 'white', 0, y + 2.42, -0.6, 5.4, 2.0, 12.4, { win: 8, front: 4, roof: 'deckWood' });
  house(c, 'wood', 0, y + 4.55, 4.4, 4.4, 1.8, 2.4, { win: 2, front: 5, roof: 'white' });
  c.box('deckWood', 0, y + 4.5, 4.6, 9.4, 0.12, 2.0);
  guard(c, 0, y + 4.55, 4.6, 9.4, 2.0, 0.95);
  funnel(c, 0, y + 4.4, 0.8, 1.2, 6.2, 'buff', { rake: 0.08, pipes: true });
  funnel(c, 0, y + 4.4, -4.0, 1.2, 6.2, 'buff', { rake: 0.08, pipes: true });
  for (const s of [1, -1]) {
    for (const z of [2.7, -1.4, -5.8]) cowl(c, s * 1.9, y + 4.5, z, 0.46, 1.3, 'buff');
    for (const z of [1.4, -3.4, -7.2]) davits(c, s, 4.5, y + 2.6, z, 4.0);
    for (const z of [6.6, -8.4]) lifebuoy(c, s * 3.95, y + 1.0, z, 0.36, 'x');
    const q = h.at(0.84, 3.6, s, 0.1);
    anchor(c, q[0], q[1], q[2], s, 1.4);
  }
  // Holds fore and aft: hatches, derricks, guns and crates going to war, soldiers at the rail.
  for (const z of [11.6, -12.6]) {
    c.box('greyDark', 0, y + 0.35, z, 4.4, 0.7, 3.6);
    for (let i = 0; i < 6; i++) c.box('wood', -1.8 + i * 0.72, y + 0.74, z, 0.66, 0.08, 3.5);
  }
  derrick(c, 9.0, y, 11, 4.6, 1);
  derrick(c, 9.0, y, 11, 4.4, -1);
  derrick(c, -10.0, y, 10, -4.6, 1);
  for (const [z, s] of [[9.0, 1], [-10.0, -1]] as Outline) stay(c, [0, y + 10, z], [0, h.rail(s), h.z(s, 4)], 0.045);
  stay(c, [0, y + 11, 9], [0, y + 10, -10], 0.03);
  for (const [x, z, w] of [[-1.2, 11.2, 1.4], [0.9, 12.0, 1.2], [1.0, -12.4, 1.5], [-0.9, -13.2, 1.2]]) chest(c, x, y + 0.8, z, w, 0.9, 1.1, x * 0.1, z > 0 ? 'oliveDark' : 'wood');
  for (const [x, z] of [[3.6, 9.6], [3.7, 10.7], [-3.6, 9.8], [-3.5, 11.4], [3.2, -10.6], [-3.3, -11.2], [-3.2, -12.6], [3.0, -13.4]]) sailor(c, x, y + 0.02, z, x > 0 ? 1.5 : -1.5, { coat: 'olive', legs: 'oliveDark', hat: 'oliveDark', scale: 1.15 });
  coil(c, 0, h.deck(0.86), 18.4, 0.6);
  ensign(c, 0, h.rail(-1), h.z(-1, 4) + 0.5, 3.6, 2.8);
  return c.build();
}

/** Army lorry in the well of a landing craft. */
function lorry(c: Craft, x: number, y: number, z: number): void {
  c.within(x, y, z, {}, () => {
    for (const s of [1, -1]) for (const d of [1.7, -0.9, -2.0]) c.wheel(s * 0.95, 0.5, d, 0.5, 0.3, s, 'olive');
    c.box('oliveDark', 0, 0.8, -0.2, 1.3, 0.25, 5.6);
    c.slab('olive', [[2.9, 0.8], [2.9, 1.6], [1.8, 1.75], [1.4, 2.5], [0.4, 2.5], [0.4, 0.8]], 2.0);
    c.box('glass', 0, 2.1, 1.63, 1.7, 0.6, 0.05, -0.5);
    c.box('greyDark', 0, 1.15, 2.92, 1.3, 0.55, 0.05);
    for (const s of [1, -1]) { c.ball('lamp', s * 0.8, 1.2, 2.93, 0.13); c.box('owner', s * 1.02, 1.35, 1.0, 0.04, 0.6, 0.7); }
    c.body('canvasDark', [[0.2, 1.05, 0.85, 1.95, 4], [-3.0, 1.05, 0.85, 1.95, 4]], 18);
    for (const d of [-0.4, -1.4, -2.4]) c.body('oliveDark', [[d, 1.08, 0.88, 1.95, 4], [d - 0.08, 1.08, 0.88, 1.95, 4]], 18);
  });
}

/** Modern Era: a landing craft with a bow ramp, a well full of lorries and a bridge aft. */
export function landingCraft(): Group {
  const c = afloat();
  const h = steelHull(c, { len: 31, beam: 9.6, free: 3.2, deck: 0.9, bowRise: 0.5, sternRise: 0, entry: 9, transom: 0.92, rake: 1.3, waist: 0.9, mid: -0.1 }, 'navy', { band: true, deck: 'deckGrey', lanes: 1 });
  h.strip(c, 'greyDark', 0.85, (u) => h.rail(u), { out: -0.95, a: -0.42, b: 0.93 });
  // Side walls you can walk along.
  for (const s of [1, -1]) {
    sheet(c, 'deckGrey', (u, t) => { const q = h.at(u, h.rail(u), s, -t * 0.97); return [q[0], q[1] - 0.02, q[2]]; }, h.us(-0.98, 0.93), [0, 1]);
    for (const u of steps(-0.35, 0.8, 9)) { const q = h.at(u, 2.0, s, -0.98); c.box('navy', q[0], 2.0, q[2], 0.16, 2.2, 0.25); }
    for (const u of [-0.2, 0.1, 0.4]) { const q = h.at(u, 1.7, s, 0.12); c.turn('tyre', ...q, ([[-0.12, 0.3], [-0.12, 0.55], [0.12, 0.55], [0.12, 0.3]] as Outline), 'x', 16); c.rod('rope', q, [q[0], 3.1, q[2]], 0.03, 0.03, 4); }
  }
  h.railing(c, -0.98, 0.88, { h: 1.0, gap: 2.0 });
  // Ramp drawn up at the bow on its chains, hazard edge.
  const rz = h.z(0.95, 2) + 0.35;
  c.within(0, 0.7, rz - 0.6, { pitch: 1.18 }, () => {
    c.box('navy', 0, 0, 1.9, 7.0, 0.24, 4.2);
    for (let i = 0; i < 7; i++) c.box('greyDark', 0, 0.15, 0.3 + i * 0.55, 6.6, 0.09, 0.12);
    for (let i = 0; i < 10; i++) c.box(i % 2 ? 'yellow' : 'dark', -3.15 + i * 0.7, 0.02, 4.0, 0.7, 0.28, 0.14);
    c.box('owner', 0, -0.14, 2.2, 3.0, 0.05, 1.6);
  });
  for (const s of [1, -1]) { c.rod('gunmetal', [s * 3.5, 4.3, rz + 0.8], [s * 3.8, 3.5, rz - 3.6], 0.09, 0.09, 5); c.box('navy', s * 3.9, 3.7, rz - 3.6, 0.8, 1.0, 1.0); }
  lorry(c, -1.6, 0.92, 7.0);
  lorry(c, 1.6, 0.92, 0.6);
  c.box('oliveDark', 1.7, 1.5, 7.6, 1.7, 1.2, 2.2);
  c.box('ownerCloth', 1.7, 2.13, 7.6, 1.75, 0.06, 0.7);
  for (const [x, z] of [[-2.4, 2.2], [-1.4, 2.6], [-2.6, 1.0], [-1.6, 0.8], [-2.3, -0.6], [-1.2, -1.2], [2.6, 4.6], [1.4, 4.9]]) sailor(c, x, 0.92, z, 0.1 * x, { coat: 'olive', legs: 'oliveDark', hat: 'oliveDark', scale: 1.12 });
  // Bridge house aft, funnels, mast, guns in tubs.
  house(c, 'navy', 0, 0.95, -10.4, 7.4, 3.8, 6.6, { win: 5, ports: true, doors: true });
  house(c, 'navy', 0, 4.85, -9.6, 5.2, 2.3, 4.0, { win: 4, front: 6 });
  guard(c, 0, 4.86, -10.6, 7.4, 6.4, 0.95, 'greyLight');
  c.box('owner', 0, 7.34, -9.6, 3.0, 0.08, 2.0);
  lattice(c, 0, 7.2, -10.4, 4.6, 1.2);
  searchRadar(c, 0, 12.2, -10.4, 1.4, 0.5);
  dome(c, 1.8, 7.25, -8.6, 0.42);
  for (const s of [1, -1]) {
    c.box('greyDark', s * 2.9, 5.7, -12.8, 1.0, 1.6, 1.4);
    c.rod('dark', [s * 2.9, 6.4, -12.8], [s * 2.9, 7.2, -13.1], 0.3, 0.28, 12);
    c.turn('navy', s * 3.0, 4.85, -7.0, [[0, 1.0], [1.0, 1.05], [1.0, 0.95], [0.1, 0.9]], 'y', 16);
    c.rod('gunmetal', [s * 3.0, 6.0, -7.2], [s * 3.3, 6.9, -5.2], 0.09, 0.05, 7);
    lifebuoy(c, s * 3.76, 3.4, -8.6, 0.36, 'x');
    boat(c, s * 2.9, 4.95, -10.4, 3.4, { cover: 'netOrange', p: 'greyDark' });
  }
  c.within(0, 7.1, -12.9, {}, () => c.sub('smoke', (k) => k.rod('dark', [0, 0, 0], [0, 0.01, 0], 0.01, 0.01, 3)));
  ensign(c, 0, 3.2, h.z(-1, 3) + 0.3, 3.0, 2.2, 'greyLight');
  return c.build();
}

/** Nuclear Era: a hover lander on a skirt, fans astern, troop bay between armoured sides. */
export function hoverLander(): Group {
  const c = afloat();
  // Skirt: bulging segments all the way round.
  const ring = (a: number, k: number): V => {
    const q = 3.4;
    const [x, z] = [Math.sign(Math.cos(a)) * Math.abs(Math.cos(a)) ** (2 / q), Math.sign(Math.sin(a)) * Math.abs(Math.sin(a)) ** (2 / q)];
    const bulge = Math.sin(k * Math.PI) * 0.55 + Math.abs(Math.sin(a * 24)) * 0.12;
    return [x * (5.6 + bulge), -0.5 + k * 1.9, z * (12 + bulge)];
  };
  sheet(c, 'nightDark', ring, steps(0, Math.PI * 2, 144), steps(0, 1, 6));
  c.body('shell', [[-11.9, 4.4, 0.4, 1.7, 6], [-11.2, 5.5, 0.5, 1.7, 7], [9.6, 5.5, 0.5, 1.7, 7], [11.6, 4.2, 0.35, 1.6, 6]], 32);
  c.box('deckGrey', 0, 2.22, 1.4, 5.6, 0.08, 19);
  for (const s of [1, -1]) {
    c.slab('shell', [[9.8, 2.1], [8.4, 3.9], [-7.6, 4.3], [-8.4, 2.1]], 1.9, s * 4.1, { y: 3, by: 0.3 });
    c.rod('glow', [s * 5.1, 2.35, 8.6], [s * 5.1, 2.35, -7.6], 0.06, 0.06, 5);
    c.box('owner', s * 5.02, 3.1, 2.2, 0.12, 0.7, 5.0, 0, 0, s * 0.1);
    for (let i = 0; i < 5; i++) c.box('dark', s * 4.1, 4.2, -5.6 + i * 1.1, 1.0, 0.16, 0.7);
    // Ducted fans with rudders.
    c.within(s * 2.9, 4.7, -9.2, {}, () => {
      c.turn('shell', 0, 0, 0, [[-1.1, 2.15], [-0.5, 2.45], [0.7, 2.55], [1.1, 2.4], [1.1, 2.2], [-1.1, 2.02]], 'z', 34);
      c.turn('owner', 0, 0, 0, [[0.1, 2.52], [0.5, 2.55]], 'z', 34);
      c.ring('glow', 0, 0, -1.1, 2.08, 0.05, 'z', 34);
      c.spin('z', 0, 0, 0, (f) => { f.turn('gunmetal', 0, 0, 0, [[-0.7, 0], [-0.5, 0.5], [0.5, 0.42], [0.9, 0]], 'z', 14); for (let i = 0; i < 7; i++) f.within(0, 0, 0, { roll: (i * Math.PI * 2) / 7 }, () => f.box('greyDark', 0, 1.2, 0, 0.5, 1.6, 0.07, 0, 0.5)); });
      for (const x of [-0.8, 0.8]) c.box('greyDark', x, 0, -1.6, 0.1, 3.7, 0.9);
      c.box('greyDark', 0, -2.4, 0, 1.0, 1.2, 1.6);
    });
  }
  // Bridge over the bay, pulse gun, bow ramp, armour and troops.
  c.slab('shell', [[-2.2, 4.0], [-3.2, 5.9], [-6.4, 5.9], [-7.0, 4.0]], 7.4, 0, { y: 5, by: 0.4 });
  sheet(c, 'glass', (x, t) => [x * 3.1, mix(4.7, 5.5, t), mix(-2.52, -2.95, t) + 0.05], [-1, 1], [0, 1]);
  c.box('glow', 0, 4.5, -2.38, 6.2, 0.07, 0.07);
  c.rod('gunmetal', [1.4, 5.9, -5], [1.6, 8.6, -5.6], 0.07, 0.03, 5);
  dome(c, -1.8, 5.95, -5.0, 0.5);
  c.within(0, 5.9, -4.4, { scale: 0.42 }, () => pulseTurret(c, 0, 0, 0, 1, 2));
  c.within(0, 2.0, 9.6, { pitch: 0.95 }, () => { c.box('shell', 0, 0, 1.4, 5.6, 0.25, 3.0); for (let i = 0; i < 5; i++) c.box('greyDark', 0, 0.16, 0.3 + i * 0.55, 5.2, 0.08, 0.12); for (let i = 0; i < 8; i++) c.box(i % 2 ? 'yellow' : 'dark', -2.45 + i * 0.7, 0.02, 2.9, 0.7, 0.28, 0.12); });
  c.within(0, 2.26, 3.0, {}, () => {
    for (const s of [1, -1]) c.box('nightDark', s * 1.1, 0.45, 0, 0.6, 0.85, 4.4);
    c.slab('greyDark', [[2.1, 0.7], [1.3, 1.5], [-2.1, 1.5], [-2.2, 0.7]], 2.0);
    c.turn('shell', 0, 1.5, -0.4, [[0, 0.85], [0.5, 0.7], [0.52, 0]], 'y', 18);
    railGun(c, 0, 1.8, 0.2, 3.0, 0.16);
    c.box('owner', 0, 2.05, -0.5, 0.7, 0.05, 0.6);
  });
  for (const [x, z] of [[-2.0, 7.4], [-1.0, 7.0], [1.0, 7.6], [2.0, 7.0], [2.1, -0.4], [-2.1, -0.6], [-1.0, -1.2], [1.1, -1.2]]) sailor(c, x, 2.26, z, 0, { coat: 'owner', legs: 'greyDark', hat: 'shell', scale: 1.15 });
  return c.build();
}
