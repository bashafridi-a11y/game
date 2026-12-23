import type { Group } from 'three';
import type { Craft, Paint } from './craftKit';
import { anchor, boat, ensign, funnel, mix, sailor, sheet, stay, steps } from './shipKit';
import { afloat, closeIn, dome, guard, helipad, house, navalGun, navyMast, pulseTurret, searchRadar, steelHull, wedge } from './shipsSteam';

/** Submarines, destroyers and missile ships, Industrial to Nuclear Era. Aircraft carriers are in shipsCarrier.ts. */

const CREW = { coat: 'nightDark', legs: 'nightDark', hat: 'white' } as const;

/** Marks where a funnel's smoke rises. */
export const smokeAt = (c: Craft, x: number, y: number, z: number): void =>
  c.within(x, y, z, {}, () => c.sub('smoke', (k) => k.rod('dark', [0, 0, 0], [0, 0.01, 0], 0.01, 0.01, 3)));

// --- Submarines --------------------------------------------------------------------------------

/** Industrial Era: a riveted submersible with a planked casing, a deck gun and a railed tower. */
export function subIndustrial(): Group {
  const c = afloat();
  c.body('black', [[-21, 0.1, 0.5, 0.1], [-18, 1.0, 1.2, -0.1], [-11, 2.1, 1.75, -0.35], [0, 2.6, 2.0, -0.45], [10, 2.2, 1.85, -0.35], [17, 1.1, 1.5, -0.05], [20.5, 0.12, 1.1, 0.35]], 30);
  for (const s of [1, -1]) {
    // Saddle tanks with flood holes, rivets, hydroplanes.
    c.body('greyDark', [[-10, 0.1, 0.2, 0.1], [-7, 0.7, 0.8, 0.05, 2.4], [7, 0.7, 0.8, 0.05, 2.4], [10.5, 0.08, 0.2, 0.1]], 16, s * 2.45);
    c.box('owner', s * 3.12, 0.42, 0, 0.1, 0.36, 9);
    for (let i = 0; i < 12; i++) c.box('dark', s * 1.5, 1.42, -9 + i * 1.7, 0.5, 0.12, 0.7, 0, 0, s * -0.4);
    c.box('greyDark', s * 1.9, 0.45, 16.4, 2.0, 0.14, 1.2);
    c.box('greyDark', s * 1.7, 0.2, -18, 2.4, 0.14, 1.3);
  }
  c.slab('greyDark', [[18.8, 1.2], [18.2, 1.85], [-15.5, 1.85], [-17.4, 1.0], [0, 1.1]], 1.9);
  for (let i = -3; i <= 3; i++) c.box('wood', i * 0.25, 1.88, 0.8, 0.22, 0.06, 32);
  // Conning tower: bridge screen, brass portholes, rails, periscopes.
  c.body('black', [[-2.9, 0.5, 1.4, 3.1, 3], [-1.8, 1.05, 1.5, 3.2, 3.4], [1.4, 1.05, 1.5, 3.2, 3.4], [2.6, 0.45, 1.4, 3.1, 3]], 24);
  c.slab('greyDark', [[2.9, 4.6], [2.7, 5.5], [1.6, 5.5], [1.4, 4.6]], 2.2);
  c.box('deckWood', 0, 4.72, -1.0, 2.3, 0.1, 4.6);
  guard(c, 0, 4.76, -1.6, 2.3, 3.6, 0.95, 'greyLight');
  for (const s of [1, -1]) { c.box('owner', s * 1.06, 3.4, -0.2, 0.08, 1.1, 1.9); c.box('white', s * 1.1, 3.4, -0.2, 0.05, 0.2, 1.9); for (const z of [1.6]) { c.ring('brass', s * 1.0, 3.7, z, 0.2, 0.05, 'x', 10); c.ball('glass', s * 1.0, 3.7, z, 0.05, 0.18, 0.18); } }
  c.rod('steel', [0, 4.7, 0.4], [0, 8.2, 0.4], 0.13, 0.11, 10);
  c.box('dark', 0, 8.3, 0.46, 0.24, 0.3, 0.32);
  c.rod('steel', [0.45, 4.7, -0.4], [0.45, 7.2, -0.4], 0.1, 0.08, 10);
  c.ball('dark', 0.45, 7.25, -0.4, 0.13);
  // Deck gun, net cutter, jumping wires, hatches.
  c.turn('greyDark', 0, 1.9, 6.4, [[0, 0.7], [0.5, 0.35], [0.9, 0.3]], 'y', 14);
  c.within(0, 2.9, 6.4, {}, () => c.sub('turret', (k) => {
    k.box('greyDark', 0, 0, 0, 0.7, 0.5, 0.9);
    k.box('greyLight', 0, 0.15, 0.55, 1.5, 0.9, 0.08, 0.2);
    k.sub('recoil', (b) => b.turn('gunmetal', 0, 0.1, -0.7, [[0, 0], [0, 0.2], [1.3, 0.18], [1.35, 0.12], [4.2, 0.08], [4.2, 0]], 'z', 12));
  }));
  c.slab('iron', [[19.6, 1.2], [20.2, 1.6], [18.2, 2.9], [17.8, 2.7]], 0.12);
  for (let i = 0; i < 6; i++) c.box('steel', 0, 1.75 + i * 0.2, 19.75 - i * 0.28, 0.1, 0.16, 0.22, 0.6);
  stay(c, [0, 6.6, 0.4], [0, 2.8, 18.1], 0.05);
  stay(c, [0, 6.6, 0.4], [0, 1.8, -16.6], 0.05);
  for (const z of [10.5, -6.5, -11]) c.turn('greyDark', 0, 1.86, z, [[0, 0.55], [0.25, 0.52], [0.36, 0.3], [0.38, 0]], 'y', 16);
  c.fin('owner', [[0.4, 0, -18.6, 2.2, 0.16], [2.6, 0, -19.4, 1.4, 0.1]]);
  sailor(c, -0.4, 4.78, 0.9, 0.2, { coat: 'nightDark', legs: 'nightDark', hat: 'white', scale: 1.2 });
  sailor(c, 0.5, 4.78, -2.2, 2.8, { coat: 'netOrange', legs: 'nightDark', hat: 'dark', scale: 1.2 });
  ensign(c, 0, 4.7, -3.2, 2.4, 1.8, 'greyLight');
  return c.build();
}

/** Modern Era: a black teardrop hull, a tall sail with planes, missile hatches along the back. */
export function subModern(): Group {
  const c = afloat();
  c.body('black', [[-29, 0.15, 0.2, -0.6], [-25, 1.4, 1.4, -0.8], [-18, 2.9, 2.7, -1.1], [-6, 3.7, 3.3, -1.5], [12, 3.7, 3.3, -1.5], [20, 3.1, 2.9, -1.2], [25, 2.0, 2.1, -0.9], [27.8, 0.8, 0.9, -0.6], [28.4, 0.05, 0.05, -0.5]], 36);
  // Flat walkway with hatches in pairs, seams of tiles, limber holes.
  c.slab('greyDark', [[16, 1.5], [15.4, 1.98], [-17.6, 1.98], [-20.5, 1.1], [0, 1.2]], 3.0, 0, { y: 1.8, by: 0.25 });
  for (let i = 0; i < 7; i++) for (const s of [1, -1]) {
    c.turn(i % 3 === 1 ? 'owner' : 'navy', s * 0.66, 1.98, -4.6 - i * 1.65, [[0, 0.6], [0.08, 0.57], [0.12, 0.42], [0.13, 0]], 'y', 18);
    c.box('dark', s * 1.0, 2.05, -4.6 - i * 1.65, 0.24, 0.06, 0.24);
  }
  for (const s of [1, -1]) for (let i = 0; i < 14; i++) c.box('dark', s * 2.05, 1.32, 13 - i * 2.1, 0.5, 0.1, 0.9, 0, 0, s * -0.42);
  // Sail: planes, windows, masts of several heights, owner's band.
  c.fin('black', [[1.7, 0, 9.4, 9.2, 2.6], [4.6, 0, 8.7, 8.0, 2.2], [6.3, 0, 8.3, 7.0, 1.7], [6.5, 0, 7.6, 5.6, 0.9]]);
  c.fin('owner', [[4.9, 0, 8.68, 7.98, 2.24], [5.5, 0, 8.52, 7.7, 2.06]]);
  c.wing('black', [[0.6, 4.2, 6.9, 2.4, 0.42], [3.6, 4.2, 6.5, 1.5, 0.22]]);
  c.wing('owner', [[3.0, 4.2, 6.6, 1.66, 0.27], [3.65, 4.2, 6.48, 1.48, 0.23]]);
  for (const [x, z, top, r] of [[0, 6.6, 10.6, 0.17], [0.3, 5.6, 9.4, 0.14], [-0.3, 4.9, 8.6, 0.2], [0, 4.0, 8.0, 0.13]]) { c.rod('greyLight', [x, 6.2, z], [x, top, z], r, r * 0.8, 10); c.ball('dark', x, top, z, r * 1.25); }
  c.box('greyLight', 0, 9.0, 4.0, 0.2, 0.5, 1.0);
  for (const x of [-0.42, 0, 0.42]) c.box('glass', x, 5.95, 7.95 - Math.abs(x) * 0.6, 0.3, 0.28, 0.2);
  // Escape hatches, bow sonar line, tail cross with a pod.
  for (const z of [12.6, -18.2 + 2]) { c.turn('greyDark', 0, 1.98, z, [[0, 0.62], [0.12, 0.6], [0.2, 0.3], [0.2, 0]], 'y', 18); c.ring('white', 0, 2.02, z, 0.95, 0.06, 'y', 24); }
  c.fin('black', [[0.2, 0, -21.6, 4.6, 0.6], [4.6, 0, -24.2, 2.6, 0.32]]);
  c.fin('owner', [[3.3, 0, -23.44, 3.18, 0.43], [4.65, 0, -24.22, 2.58, 0.33]]);
  c.body('greyDark', [[-28.4, 0.05, 0.05, 4.7], [-27.4, 0.3, 0.3, 4.7], [-24.6, 0.34, 0.34, 4.7], [-23.6, 0.05, 0.05, 4.7]], 14);
  c.wing('black', [[1.2, -0.2, -22.4, 3.6, 0.5], [5.0, -0.2, -24.4, 2.2, 0.3]]);
  sailor(c, 0.7, 2.0, 14.2, 0.4, { coat: 'netOrange', legs: 'nightDark', hat: 'dark', scale: 1.15 });
  return c.build();
}

/** Nuclear Era: a faceted ray-shaped hull with lit seams and a low blade of a tower. */
export function subNuclear(): Group {
  const c = afloat();
  c.body('night', [[-25, 0.6, 0.3, -0.1, 1.6], [-20, 2.6, 1.7, -0.2, 1.7], [-6, 4.4, 2.5, -0.4, 1.7], [8, 4.0, 2.4, -0.4, 1.7], [18, 2.2, 1.6, -0.2, 1.7], [25, 0.08, 0.1, 0.1, 1.7]], 24);
  // Broad fins awash either side.
  c.wing('night', [[2.6, 0.45, 9, 21, 0.7], [6.2, 0.35, 0, 12, 0.4], [8.6, 0.3, -5.5, 5.5, 0.18]]);
  c.wing('owner', [[7.0, 0.36, -1.6, 9.6, 0.34], [8.7, 0.32, -5.6, 5.4, 0.2]]);
  for (const s of [1, -1]) {
    c.rod('glow', [s * 1.6, 1.36, 14], [s * 2.6, 1.2, 0], 0.07, 0.07, 5);
    c.rod('glow', [s * 2.6, 1.2, 0], [s * 1.7, 1.0, -17], 0.07, 0.07, 5);
    c.fin('night', [[0.8, s * 2.6, -17.5, 5.0, 0.5], [3.4, s * 3.6, -20.2, 2.6, 0.25]]);
    c.fin('owner', [[2.6, s * 3.29, -19.4, 3.35, 0.36], [3.45, s * 3.62, -20.22, 2.58, 0.27]]);
    // Drives.
    c.turn('gunmetal', s * 1.7, 0.4, -23.6, [[0, 0.7], [2.4, 0.9], [2.4, 0]], 'z', 16);
    c.turn('glow', s * 1.7, 0.4, -23.6, [[0.12, 0], [0.12, 0.55]], 'z', 16);
  }
  c.slab('shell', [[12, 1.7], [10.6, 2.25], [-15, 2.25], [-17, 1.4], [0, 1.5]], 2.6, 0, { y: 2, by: 0.4 });
  for (let i = 0; i < 5; i++) for (const s of [1, -1]) c.box(i % 2 ? 'greyDark' : 'owner', s * 0.5, 2.29, -5.4 - i * 1.7, 0.8, 0.08, 1.3);
  c.fin('shell', [[2.0, 0, 6.8, 9.0, 1.9], [4.4, 0, 4.6, 6.0, 1.4], [5.2, 0, 3.4, 3.8, 0.7]]);
  c.fin('glass', [[3.5, 0, 5.52, 2.2, 1.75], [4.3, 0, 4.76, 1.9, 1.55]]);
  c.rod('gunmetal', [0, 5.0, 1.4], [0, 8.4, 1.0], 0.14, 0.08, 8);
  c.ball('glow', 0, 8.5, 1.0, 0.2);
  c.rod('gunmetal', [0, 5.0, 0.4], [0, 7.0, 0.1], 0.1, 0.07, 8);
  c.ring('glow', 0, 2.32, 9.0, 0.7, 0.05, 'y', 24);
  return c.build();
}

// --- Destroyers -------------------------------------------------------------------------------

/** Depth charges on a sloping rack over the stern, and two throwers beside it. */
function depthCharges(c: Craft, y: number, z: number, x: number): void {
  for (const s of [1, -1]) {
    for (let i = 0; i < 5; i++) c.rod(i === 2 ? 'owner' : 'greyDark', [s * x - 0.5, y + 0.95 - i * 0.12, z + 2.4 - i * 0.78], [s * x + 0.5, y + 0.95 - i * 0.12, z + 2.4 - i * 0.78], 0.36, 0.36, 12);
    for (const e of [-0.62, 0.62]) {
      c.beam('greyLight', [s * x + e, y + 0.56, z + 2.8], [s * x + e, y + 0.02, z - 1.1], 0.1, 0.12);
      c.beam('greyLight', [s * x + e, y + 1.5, z + 2.8], [s * x + e, y + 0.9, z - 1.1], 0.07, 0.07);
      for (const k of [2.7, 0.9, -0.9]) c.rod('greyLight', [s * x + e, y, z + k], [s * x + e, y + 1.2 + k * 0.11, z + k], 0.05, 0.05, 5);
    }
    c.rod('greyDark', [s * (x + 0.2), y, z + 4.6], [s * (x + 0.7), y + 0.9, z + 4.6], 0.22, 0.2, 10);
    c.rod('gunmetal', [s * (x + 0.7) - 0.4, y + 1.1, z + 4.6], [s * (x + 0.7) + 0.4, y + 1.1, z + 4.6], 0.34, 0.34, 12);
  }
}

/** Torpedo tubes on a turntable. */
function torpedoes(c: Craft, y: number, z: number, n: number, yaw: number, len = 4.6): void {
  c.turn('greyDark', 0, y, z, [[0, 1.1], [0.3, 1.0], [0.35, 0]], 'y', 20);
  c.within(0, y + 0.72, z, { yaw }, () => {
    for (let i = 0; i < n; i++) {
      const x = (i - (n - 1) / 2) * 0.74;
      c.turn('greyLight', x, 0, 0, [[-len / 2, 0], [-len / 2, 0.3], [-len / 2 + 0.3, 0.34], [len * 0.3, 0.34], [len / 2, 0.36]], 'z', 14);
      c.turn('owner', x, 0, 0, [[len / 2 - 0.1, 0.33], [len / 2 + 0.2, 0]], 'z', 12);
    }
    for (const k of [-0.28, 0.2]) c.box('greyDark', 0, 0, len * k, n * 0.76, 0.76, 0.16);
    c.box('greyDark', 0, 0.6, -0.4, 0.7, 0.5, 0.8);
  });
}

/** Light gun behind an open-backed shield. */
function lightGun(c: Craft, y: number, z: number, yaw = 0): void {
  c.turn('greyDark', 0, y, z, [[0, 0.75], [0.6, 0.45], [0.8, 0.45]], 'y', 14);
  c.within(0, y + 0.8, z, { yaw }, () => c.sub('turret', (k) => {
    k.slab('greyLight', [[0.7, -0.4], [0.62, 0.9], [-0.1, 1.2], [-0.8, 1.2], [-0.8, 0.9], [0.3, -0.4]], 1.9, 0, { y: 0.4, by: 0.12 });
    k.box('owner', 0, 1.23, -0.4, 0.6, 0.04, 0.6);
    k.sub('recoil', (b) => b.turn('gunmetal', 0, 0.35, 0.1, [[0, 0.2], [1.2, 0.18], [1.25, 0.12], [3.6, 0.08], [3.6, 0]], 'z', 12));
  }));
}

/** Industrial Era: a lean four-funnelled torpedo-boat hunter with a turtleback bow. */
export function escortIndustrial(): Group {
  const c = afloat(1.15);
  const h = steelHull(c, { len: 42, beam: 5.4, free: 2.3, deck: 2.25, bowRise: 0.3, sternRise: -0.1, entry: 1.7, transom: 0.5, rake: 0.2, waist: 0.86, mid: -0.1, castles: [[0.5, 1, 1.1]] }, 'greyDark', { deck: 'deckGrey', lanes: 1 });
  // Turtleback: a rounded steel hood over the bow that throws the sea aside.
  sheet(c, 'greyLight', (u, t) => { const a = (t * 2 - 1) * Math.PI / 2; const w = h.half(u, h.rail(u)); return [Math.sin(a) * w, h.rail(u) - 0.05 + Math.cos(a) * Math.min(0.75, w * 0.6), h.z(u, h.rail(u))]; }, h.us(0.5, 0.995, 12), steps(0, 1, 10));
  h.railing(c, -0.98, 0.48, { h: 0.95, gap: 1.8, r: 0.04 });
  h.ports(c, 2.4, 0.55, 0.86, 6, 0.17);
  for (const s of [1, -1]) {
    const q = h.at(0.88, 2.4, s, 0.06);
    anchor(c, q[0], q[1], q[2], s, 1.0);
    sheet(c, 'owner', (u, t) => h.at(u + t * 0.03, mix(0.6, 1.8, t), s, 0.03), [0.62, 0.74], [0, 1]);
  }
  const y = 2.25;
  // Chart house, open bridge with canvas dodgers, tall pole mast.
  house(c, 'greyLight', 0, y, 8.6, 3.4, 2.4, 3.2, { win: 2, front: 4 });
  c.box('deckWood', 0, y + 2.5, 8.9, 4.8, 0.12, 2.8);
  guard(c, 0, y + 2.56, 8.9, 4.8, 2.8, 1.0, 'greyLight');
  c.box('sail', 0, y + 3.06, 10.32, 4.7, 0.9, 0.05);
  for (const s of [1, -1]) {
    c.box('sail', s * 2.42, y + 3.06, 8.9, 0.05, 0.9, 2.7);
    c.rod('greyDark', [s * 1.8, y + 2.6, 8.2], [s * 1.8, y + 3.6, 8.2], 0.12, 0.1, 8);
    c.turn('lamp', s * 1.8, y + 3.85, 8.1, [[0, 0.3], [0.32, 0.34], [0.34, 0]], 'z', 14);
  }
  sailor(c, 0.4, y + 2.58, 9.4, 0.1, { ...CREW, scale: 1.1 });
  sailor(c, -1.0, y + 2.58, 8.6, -0.6, { ...CREW, scale: 1.1 });
  c.rod('buff', [0, y, 6.4], [0, y + 11.5, 5.8], 0.17, 0.07, 8);
  c.rod('buff', [-1.7, y + 8.4, 5.95], [1.7, y + 8.4, 5.95], 0.06, 0.06, 6);
  c.turn('greyLight', 0, y + 6.4, 6.05, [[0, 0.5], [0.9, 0.6], [0.92, 0.5], [0.1, 0.45]], 'y', 14);
  for (const s of [1, -1]) stay(c, [0, y + 10, 5.9], [s * 2.3, y, 3.6], 0.03);
  stay(c, [0, y + 11, 5.8], [0, h.rail(0.95), h.z(0.95, 3)], 0.03);
  stay(c, [0, y + 11, 5.8], [0, y + 6, -12.6], 0.03);
  // Four thin raked funnels, banded, with vents between them.
  for (let i = 0; i < 4; i++) funnel(c, 0, y, 4.3 - i * 3.0, 0.62, 4.6 - (i === 3 ? 0.4 : 0), 'greyLight', { rake: 0.1, pipes: true });
  for (let i = 0; i < 3; i++) for (const s of [1, -1]) {
    c.rod('greyLight', [s * 1.6, y, 2.8 - i * 3], [s * 1.6, y + 0.8, 2.8 - i * 3], 0.16, 0.14, 8);
    c.turn('dark', s * 1.6, y + 0.95, 2.72 - i * 3, [[0, 0.16], [0.26, 0.28], [0.27, 0]], 'z', 10);
  }
  boat(c, 2.0, y + 0.6, -3.2, 3.6, { cover: 'sail', p: 'white' });
  lightGun(c, h.deck(0.6) + 0.55, 12.9);
  torpedoes(c, y, -8.0, 3, 0.62);
  torpedoes(c, y, -12.0, 3, -0.62);
  c.box('greyLight', 0, y + 0.6, -14.6, 2.2, 1.2, 1.8);
  lightGun(c, y + 1.2, -14.6, Math.PI);
  c.rod('buff', [0, y, -12.9], [0, y + 6.4, -13.1], 0.1, 0.05, 6);
  depthCharges(c, h.deck(-0.92), -19.4, 1.15);
  for (const [x, z] of [[1.7, 0.4], [-1.7, -10], [1.6, -16.4]]) sailor(c, x, y, z, x, { ...CREW, scale: 1.1 });
  ensign(c, 0, h.deck(-1), h.z(-1, 2.2) + 0.3, 3.0, 2.4);
  return c.build();
}

/** Modern Era: a small faceted submarine hunter, dark and low, with a rocket thrower forward. */
export function escortModern(): Group {
  const c = afloat(1.15);
  const h = steelHull(c, { len: 40, beam: 6.8, free: 2.7, deck: 2.65, bowRise: 1.7, sternRise: 0, entry: 1.65, transom: 0.8, rake: 4.0, waist: 0.8, mid: -0.3 }, 'hullGrey', { band: false, deck: 'deckGrey', lanes: 1 });
  // Splinter camouflage in the owner's colour.
  const splinters: Array<[number, number, Paint]> = [[0.44, 0.17, 'owner'], [0.635, 0.03, 'white'], [-0.12, 0.13, 'nightDark'], [-0.7, 0.24, 'owner']];
  for (const s of [1, -1]) for (const [a, w, p] of splinters) sheet(c, p, (u, t) => h.at(u - t * 0.06, mix(0.5, h.rail(u - t * 0.06) - 0.12, t), s, 0.03), [a, a + w], steps(0, 1, 4));
  h.wale(c, 'black', (u) => h.rail(u) - 0.12, 0.12, 0.05);
  h.railing(c, 0.2, 0.96, { h: 1.0, gap: 1.8, r: 0.045 });
  h.railing(c, -0.99, -0.5, { h: 1.0, gap: 1.8, r: 0.045 });
  for (const s of [1, -1]) { const q = h.at(0.78, 3.0, s, 0.05); anchor(c, q[0], q[1], q[2], s, 1.0); }
  const y = 2.65;
  navalGun(c, h.deck(0.5), 10.6, 1.12);
  // Anti-submarine rockets: a round mount with a ring of tubes.
  c.turn('greyDark', 0, h.deck(0.3), 6.2, [[0, 1.0], [0.5, 0.7], [0.6, 0.7]], 'y', 18);
  c.within(0, h.deck(0.3) + 1.2, 6.2, { pitch: 0.5 }, () => {
    for (let i = 0; i < 8; i++) { const a = -0.4 + i * (Math.PI + 0.8) / 7; c.turn('greyLight', Math.cos(a) * 0.85, Math.sin(a) * 0.85, 0, [[-1.0, 0], [-1.0, 0.2], [1.1, 0.2], [1.1, 0.13], [0.7, 0.12]], 'z', 10); }
    c.box('owner', 0, 0, -0.2, 0.9, 0.9, 1.2);
  });
  // One sloped island: glass band, pyramid mast with flat radar faces, exhaust slots.
  c.slab('navy', [[4.6, y - 0.1], [2.9, y + 2.7], [-8.2, y + 2.7], [-8.6, y - 0.1]], 6.0, 0, { y: y + 0.6, by: 0.75 });
  c.slab('navy', [[2.4, y + 2.6], [1.3, y + 4.5], [-3.4, y + 4.5], [-4.2, y + 2.6]], 4.2, 0, { y: y + 3.6, by: 0.4 });
  sheet(c, 'glass', (x, t) => [x * mix(1.8, 1.55, t), y + mix(3.3, 4.15, t), mix(2.02, 1.53, t) + 0.05], [-1, 1], [0, 1]);
  for (const s of [1, -1]) sheet(c, 'glass', (z, t) => [s * (mix(1.92, 1.72, t) + 0.05), y + mix(3.35, 4.1, t), z], [-1.6, 1.2], [0, 1]);
  c.slab('greyDark', [[0.0, y + 4.4], [-0.7, y + 8.0], [-1.7, y + 8.0], [-2.6, y + 4.4]], 2.0, 0, { y: y + 6, by: 0.5 });
  for (const s of [1, -1]) {
    c.box('owner', s * 0.92, y + 6.1, -1.25, 0.12, 1.3, 1.0, 0, 0, s * 0.22);
    c.rod('greyLight', [s * 0.4, y + 8, -1.2], [s * 1.6, y + 8.1, -1.2], 0.05, 0.04, 5);
    c.rod('greyLight', [s * 1.7, y + 4.4, -3.0], [s * 2.1, y + 8.6, -3.8], 0.045, 0.02, 4);
    for (let i = 0; i < 5; i++) c.box('dark', s * 2.76, y + 1.55, -3.6 - i * 0.55, 0.12, 1.0, 0.3, 0, 0, s * 0.27);
    dome(c, s * 1.4, y + 4.5, -2.6, 0.42);
    c.within(s * 2.4, y + 0.55, -9.9, { yaw: s * 0.5 }, () => { for (const k of [-0.3, 0.3]) c.turn('greyLight', k, 0, 0, [[-1.6, 0], [-1.6, 0.26], [1.5, 0.26], [1.6, 0]], 'z', 12); });
  }
  c.box('owner', 0, y + 6.4, -0.32, 1.1, 1.1, 0.1, -0.2);
  c.box('owner', 0, y + 4.56, 0.0, 3.0, 0.08, 1.9);
  c.rod('greyLight', [0, y + 8, -1.2], [0, y + 10.6, -1.3], 0.13, 0.05, 6);
  searchRadar(c, 0, y + 8.1, -1.2, 1.7, 0.6);
  c.box('dark', 0, y + 2.85, -6.4, 2.6, 0.4, 2.4);
  for (const x of [-0.6, 0.6]) c.rod('heat', [x, y + 2.9, -6.2], [x, y + 3.5, -6.5], 0.38, 0.38, 14);
  smokeAt(c, 0, y + 3.4, -6.5);
  closeIn(c, 0, y, -12.2, Math.PI);
  c.box('greyDark', 0, y + 0.5, -14.6, 1.4, 1.0, 1.2);
  depthCharges(c, y, -18.4, 1.9);
  sailor(c, 1.6, y, -14.8, 2.4, { ...CREW, scale: 1.1 });
  sailor(c, -1.2, h.deck(0.65), 13.6, 0.4, { ...CREW, scale: 1.1 });
  ensign(c, 0, y, h.z(-1, 2.6) + 0.3, 3.0, 2.4, 'greyLight');
  return c.build();
}

/** Nuclear Era: a hunter that flies on foils, its hull clear of the sea. */
export function escortNuclear(): Group {
  const c = afloat();
  const y = 2.6;
  // Foils and their struts, thrust pods glowing at the water.
  for (const s of [1, -1]) {
    c.add('greyDark', wedge([[s * 1.8, y + 0.2, 8.5], [s * 1.8, y + 0.2, 6.0], [s * 4.6, 0.0, 5.4], [s * 4.6, 0.0, 7.2]], 0.3));
    c.add('greyDark', wedge([[s * 2.2, y + 0.2, -9.5], [s * 2.2, y + 0.2, -13.4], [s * 5.4, 0.0, -13.8], [s * 5.4, 0.0, -11.2]], 0.36));
    c.body('night', [[-16.6, 0.5, 0.5, 0.05], [-14, 0.8, 0.8, 0.05], [-10, 0.66, 0.66, 0.1], [-7.6, 0.06, 0.06, 0.1]], 16, s * 5.4);
    c.turn('glow', s * 5.4, 0.05, -16.7, [[0, 0], [0.02, 0.42]], 'z', 14);
    c.body('night', [[4.6, 0.1, 0.1, 0.05], [6.4, 0.4, 0.4, 0.05], [8.4, 0.05, 0.05, 0.05]], 12, s * 4.6);
    c.box('owner', s * 5.4, 0.86, -12, 0.5, 0.05, 2.6);
  }
  // Hull: a dart with a sharp chine.
  c.body('night', [[-16.4, 2.6, 0.95, y + 1.0, 3], [-8, 3.1, 1.15, y + 0.95, 3], [4, 2.5, 1.05, y + 0.95, 2.6], [14, 1.1, 0.7, y + 1.05, 2.2], [21, 0.05, 0.05, y + 1.2]], 20);
  sheet(c, 'greyDark', (z, t) => [mix(-1, 1, t) * mix(2.5, 0.5, Math.max(0, (z + 4) / 19)), mix(y + 2.0, y + 1.84, (z + 16) / 31) + 0.06, z], [-15.8, -4, 6, 15], [0, 1]);
  for (const s of [1, -1]) {
    c.rod('glow', [s * 3.06, y + 0.95, -14], [s * 2.62, y + 0.95, 4], 0.07, 0.07, 5);
    c.rod('glow', [s * 2.62, y + 0.95, 4], [s * 1.16, y + 1.05, 14], 0.07, 0.07, 5);
    c.box('owner', s * 2.95, y + 1.5, -8, 0.16, 0.5, 6, 0, s * -0.02, s * 0.35);
    // Swept tail fins, drives.
    c.fin('shell', [[y + 1.6, s * 2.2, -11.4, 4.6, 0.4], [y + 5.0, s * 3.1, -14.8, 2.2, 0.2]]);
    c.fin('owner', [[y + 4.0, s * 2.84, -13.8, 2.9, 0.28], [y + 5.06, s * 3.12, -14.84, 2.18, 0.22]]);
    c.turn('gunmetal', s * 1.3, y + 1.0, -17.0, [[0, 0.62], [1.4, 0.75], [1.4, 0]], 'z', 16);
    c.turn('glow', s * 1.3, y + 1.0, -17.0, [[0.1, 0], [0.1, 0.5]], 'z', 14);
  }
  // Cockpit bridge.
  c.slab('shell', [[5.2, y + 1.7], [2.2, y + 3.6], [-6.6, y + 3.6], [-9.6, y + 1.8]], 3.9, 0, { y: y + 2.2, by: 0.75 });
  sheet(c, 'glass', (x, t) => [x * mix(1.55, 1.15, t), y + mix(2.45, 3.45, t), mix(4.02, 2.44, t) + 0.06], [-1, 1], [0, 1]);
  c.slab('shell', [[-1.6, y + 3.5], [-2.8, y + 6.3], [-3.5, y + 6.3], [-4.2, y + 3.5]], 0.8, 0, { y: y + 4.6, by: 0.2 });
  for (let i = 0; i < 2; i++) c.ring('glow', 0, y + 4.8 + i * 0.7, -3.0 - i * 0.1, 0.8 - i * 0.15, 0.05, 'y', 22);
  c.ball('glow', 0, y + 6.5, -3.2, 0.2);
  pulseTurret(c, 0, y + 1.85, 8.6, 0.5, 2);
  // Seeker charges racked along the stern.
  for (const s of [1, -1]) for (let i = 0; i < 3; i++) {
    c.turn('gunmetal', s * 1.1, y + 2.05, -10.6 - i * 1.7, [[0, 0.62], [0.35, 0.62], [0.45, 0.4]], 'y', 16);
    c.ball(i === 1 ? 'owner' : 'glow', s * 1.1, y + 2.5, -10.6 - i * 1.7, 0.36);
  }
  return c.build();
}

// --- Missile ships ----------------------------------------------------------------------------

/** A pack of heavy launch tubes raised on a turntable. */
function launchPack(c: Craft, y: number, z: number, o: { r: number; len: number; pitch: number; cols: number; rows: number; shell: Paint; glow?: boolean }): void {
  const { r, len, cols, rows } = o;
  const w = cols * r * 2.2;
  c.turn('greyDark', 0, y, z, [[0, w * 0.56], [0.35, w * 0.56], [0.4, w * 0.48], [0.7, w * 0.46], [0.7, 0]], 'y', 32);
  if (o.glow) c.ring('glow', 0, y + 0.42, z, w * 0.52, 0.07, 'y', 40);
  c.within(0, y + 0.7, z, {}, () => c.sub('turret', (k) => {
    for (const s of [1, -1]) {
      k.slab(o.shell, [[2.0, 0], [1.4, 2.6], [0.2, 3.0], [-2.4, 0.9], [-2.4, 0]], 0.4, s * (w / 2 + 0.24));
      k.rod('steel', [s * w * 0.3, 0.1, 2.2], [s * w * 0.3, r * 1.8 + len * 0.12, len * 0.24], 0.2, 0.14, 8);
    }
    k.within(0, 1.35 + r * 0.6, -0.8, { pitch: o.pitch }, () => k.sub('recoil', (b) => {
      for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++) {
        const [x, h] = [(i - (cols - 1) / 2) * r * 2.2, j * r * 2.2];
        b.turn(o.shell, x, h, 0, [[-len * 0.42, 0], [-len * 0.42, r * 0.8], [-len * 0.4, r], [len * 0.5, r], [len * 0.5, r * 0.86]], 'z', 20);
        b.turn('owner', x, h, 0, [[len * 0.4, r * 1.07], [len * 0.5, r * 1.07], [len * 0.52, r * 0.9]], 'z', 20);
        for (const e of [-0.12, 0.2]) b.turn('greyDark', x, h, 0, [[len * e, r * 1.06], [len * (e + 0.03), r * 1.06]], 'z', 20);
        // The missile's nose in the mouth of the tube.
        b.turn(o.glow ? 'glow' : 'white', x, h, 0, [[len * 0.44, r * 0.84], [len * 0.5, r * 0.6], [len * 0.54, r * 0.2], [len * 0.55, 0]], 'z', 16);
      }
      b.box('greyDark', 0, -r * 1.25, len * 0.05, w * 0.94, r * 0.4, len * 0.72);
    }));
  }));
}

/** Modern Era: a broad missile ship, tower forward, two raised packs of heavy tubes behind it. */
export function missileshipModern(): Group {
  const c = afloat(1.15);
  const h = steelHull(c, { len: 60, beam: 13.4, free: 3.7, deck: 3.65, bowRise: 2.4, sternRise: 0, entry: 2.3, transom: 0.86, rake: 3.6, waist: 0.9, mid: -0.3 }, 'hullGrey', { band: false, deck: 'deckGrey', lanes: 1 });
  h.wale(c, 'owner', (u) => h.rail(u) - 1.35, 1.05, 0.06, -0.99, 0.96);
  h.wale(c, 'white', (u) => h.rail(u) - 1.52, 0.16, 0.05, -0.99, 0.96);
  h.wale(c, 'greyDark', (u) => h.rail(u) - 0.1, 0.12, 0.06);
  h.railing(c, -0.99, 0.97, { h: 1.1, gap: 2.0 });
  const y = 3.65;
  for (const s of [1, -1]) {
    const q = h.at(0.82, 4.2, s, 0.05);
    anchor(c, q[0], q[1], q[2], s, 1.5);
    c.turn('greyDark', s * 0.8, h.deck(0.78), 23.4, [[0, 0.5], [0.3, 0.3], [0.55, 0.3], [0.6, 0.42], [0.7, 0]], 'y', 14);
    for (const u of steps(-0.85, 0.5, 11)) c.box('dark', ...h.at(u, 1.8, s, 0.02), 0.05, 0.4, 0.7);
  }
  closeIn(c, 0, h.deck(0.66), 20.4, 0);
  // Tower block forward: three storeys, wings, heavy mast.
  c.slab('navy', [[16.5, y], [15.4, y + 3.4], [5.6, y + 3.4], [5.0, y - 0.1]], 9.6, 0, { y: y + 1, by: 0.5 });
  c.slab('navy', [[14.8, y + 3.3], [14.0, y + 6.2], [7.0, y + 6.2], [6.6, y + 3.3]], 7.6, 0, { y: y + 4.6, by: 0.35 });
  c.slab('navy', [[13.4, y + 6.1], [12.7, y + 8.4], [8.4, y + 8.4], [8.0, y + 6.1]], 6.0, 0, { y: y + 7, by: 0.3 });
  sheet(c, 'glass', (x, t) => [x * 2.55, y + mix(7.1, 7.95, t), mix(13.1, 12.84, t) + 0.05], [-1, 1], [0, 1]);
  for (const x of steps(-2.2, 2.2, 6)) c.box('navy', x, y + 7.52, 13.02, 0.13, 0.95, 0.1, -0.28);
  c.box('greyDark', 0, y + 8.48, 10.6, 6.6, 0.16, 5.2);
  c.box('owner', 0, y + 8.58, 12.0, 6.2, 0.06, 2.0);
  for (const s of [1, -1]) {
    sheet(c, 'glass', (z, t) => [s * (mix(2.92, 2.76, t) + 0.05), y + mix(7.1, 7.95, t), z], [9.2, 12.6], [0, 1]);
    c.box('navy', s * 4.0, y + 6.25, 11.4, 2.4, 0.16, 2.2);
    c.box('navy', s * 5.15, y + 6.75, 11.4, 0.1, 1.0, 2.2);
    c.box('owner', s * 3.72, y + 4.9, 10.4, 0.1, 1.5, 3.6, 0, 0, s * 0.12);
    for (const z of [13, 10, 7.4]) c.box('greyDark', s * 4.68, y + 1.1, z, 0.2, 1.8, 0.9);
    dome(c, s * 2.4, y + 8.5, 9.2, 0.7);
    boat(c, s * 5.2, y + 2.4, 3.4, 4.6, { cover: 'netOrange', p: 'greyDark' });
    c.rod('greyLight', [s * 4.2, y, 3.8], [s * 5.2, y + 4.4, 3.6], 0.13, 0.1, 6);
    closeIn(c, s * 4.8, y, -21.6, s * 2.2);
  }
  navyMast(c, y + 8.5, 9.8, true);
  // Launch packs, blast plates behind them, hazard strips.
  for (const z of [-3.2, -14.4]) {
    launchPack(c, y, z, { r: 0.98, len: 10.4, pitch: 0.62, cols: 4, rows: 2, shell: 'greyLight' });
    c.box('iron', 0, y + 0.95, z - 5.2, 9.0, 2.2, 0.3, 0.45);
    for (const x of [-3, 0, 3]) c.beam('greyDark', [x, y, z - 6.6], [x, y + 1.6, z - 5.3], 0.25, 0.25);
  }
  for (let i = 0; i < 6; i++) for (const s of [1, -1]) c.box(i % 2 ? 'dark' : 'yellow', s * 5.5, y + 0.03, 0.8 - i * 3.4, 0.5, 0.05, 3.2);
  // Funnel block aft.
  c.slab('navy', [[-19.4, y], [-20.0, y + 4.2], [-23.2, y + 4.2], [-23.6, y]], 4.6, 0, { y: y + 1.5, by: 0.5 });
  c.box('dark', 0, y + 4.35, -21.6, 3.2, 0.4, 2.6);
  for (const x of [-0.8, 0.8]) c.rod('heat', [x, y + 4.4, -21.6], [x, y + 5.1, -21.8], 0.5, 0.5, 14);
  smokeAt(c, 0, y + 5, -21.8);
  helipad(c, y, -26.6, 2.3, false);
  for (const [x, z] of [[4.6, 1.2], [-5.0, -8.4], [2.4, 21.6]]) sailor(c, x, h.deck(z / 30), z, x, { ...CREW, scale: 1.15 });
  ensign(c, 0, y, h.z(-1, 3.6) + 0.3, 3.8, 3.0, 'greyLight');
  return c.build();
}

/** Nuclear Era: a twin-hulled launch platform, three great tubes on each of two turning towers. */
export function missileshipNuclear(): Group {
  const c = afloat();
  // Two slender hulls under one broad deck.
  for (const s of [1, -1]) {
    c.body('night', [[-29, 1.6, 1.8, 0.6, 3.2], [-20, 2.1, 2.3, 0.7, 3.2], [8, 2.0, 2.3, 0.7, 2.8], [19, 1.2, 1.9, 0.9, 2.3], [26, 0.06, 1.3, 1.4, 2]], 22, s * 5.2);
    c.rod('glow', [s * 7.32, 1.0, -26], [s * 7.24, 1.0, 9], 0.08, 0.08, 5);
    c.box('owner', s * 7.26, 2.0, -8, 0.14, 0.7, 20);
    c.turn('gunmetal', s * 5.2, 0.8, -29.8, [[0, 1.0], [1.4, 1.2], [1.4, 0]], 'z', 18);
    c.turn('glow', s * 5.2, 0.8, -29.8, [[0.12, 0], [0.12, 0.8]], 'z', 16);
  }
  const y = 4.4;
  c.slab('night', [[16, 2.6], [19, y - 0.3], [18.4, y], [-27.5, y], [-28.4, y - 0.4], [-27, 2.4]], 14.2, 0, { y: 3.4, by: 0.25 });
  c.box('greyDark', 0, y + 0.03, -5, 13.0, 0.08, 44);
  for (const s of [1, -1]) { c.box('shell', s * 6.7, y + 0.35, -6, 0.5, 0.7, 40); c.box('glow', s * 6.42, y + 0.4, -6, 0.06, 0.1, 38); }
  // Bridge forward: a low ceramic wedge.
  c.slab('shell', [[17.4, y], [12.6, y + 3.4], [6.6, y + 3.4], [4.4, y]], 9.4, 0, { y: y + 1, by: 1.3 });
  c.slab('shell', [[12.0, y + 3.3], [10.2, y + 5.6], [7.4, y + 5.6], [6.6, y + 3.3]], 5.0, 0, { y: y + 4.4, by: 0.6 });
  sheet(c, 'glass', (x, t) => [x * mix(2.35, 1.95, t), y + mix(3.75, 5.2, t), mix(11.65, 10.52, t) + 0.07], [-1, 1], [0, 1]);
  c.box('glow', 0, y + 3.55, 12.0, 4.6, 0.08, 0.08);
  c.box('owner', 0, y + 1.85, 14.98, 3.0, 0.08, 2.6, 0.616);
  c.slab('shell', [[8.8, y + 5.5], [8.0, y + 10.2], [7.1, y + 10.2], [6.6, y + 5.5]], 1.1, 0, { y: y + 7, by: 0.26 });
  for (let i = 0; i < 3; i++) c.ring('glow', 0, y + 7.0 + i * 0.95, 7.7 - i * 0.06, 1.1 - i * 0.2, 0.06, 'y', 26);
  c.ball('glow', 0, y + 10.5, 7.55, 0.3);
  for (const s of [1, -1]) { dome(c, s * 1.9, y + 5.6, 8.4, 0.5); c.box('dark', s * 3.6, y + 1.8, 9.4, 0.4, 0.9, 3.4, 0, 0, s * 0.6); }
  for (const z of [-3.6, -17.0]) launchPack(c, y, z, { r: 1.45, len: 12, pitch: 0.82, cols: 3, rows: 1, shell: 'shell', glow: true });
  pulseTurret(c, 0, y, -25.2, 0.55, 2, Math.PI);
  return c.build();
}
