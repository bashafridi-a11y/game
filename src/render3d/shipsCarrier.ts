import type { Group } from 'three';
import type { Craft, Paint, V } from './craftKit';
import { anchor, ensign, mix, sailor, sheet, steps } from './shipKit';
import { smokeAt } from './shipsFleet';
import { afloat, closeIn, dome, guard, navyMast, pulseTurret, searchRadar, steelHull } from './shipsSteam';

/** Aircraft carriers of the Modern and Nuclear Eras, with the aircraft ranged on their decks. */

/** Deck outline: stations `[z, left, right]` from the bow aft. */
type Plan = Array<[number, number, number]>;

/** A flat deck of any outline, `thick` deep. */
function flatDeck(c: Craft, top: Paint, edge: Paint, st: Plan, y: number, thick: number): void {
  const at = (s: number, t: number, h: number): V => {
    const i = Math.max(0, Math.min(st.length - 2, Math.floor(s)));
    const k = (n: number) => mix(st[i][n], st[i + 1][n], s - i);
    return [mix(k(1), k(2), t), y - h, k(0)];
  };
  const is = st.map((_, i) => i);
  sheet(c, top, (i, t) => at(i, t, 0), is, steps(0, 1, 4));
  sheet(c, edge, (i, t) => at(i, t, thick), is, [0, 1]);
  for (const e of [0, 1]) sheet(c, edge, (i, t) => at(i, e, t * thick), is, [0, 1]);
  for (const i of [0, st.length - 1]) sheet(c, edge, (e, t) => at(i, e, t * thick), [0, 1], [0, 1]);
}

/** A strike jet at rest; `folded` lifts its wingtips. */
function jet(c: Craft, x: number, y: number, z: number, yaw: number, folded: boolean): void {
  c.within(x, y, z, { yaw }, () => {
    c.body('greyLight', [[5.4, 0.06, 0.06, 1.35], [3.8, 0.42, 0.42, 1.4], [1.6, 0.66, 0.7, 1.5, 2.4], [-1.5, 1.0, 0.62, 1.45, 2.8], [-4.0, 0.85, 0.5, 1.45, 2.6], [-4.4, 0.7, 0.42, 1.45, 2.4]], 16);
    c.body('glass', [[3.5, 0.06, 0.06, 1.8], [2.6, 0.36, 0.42, 1.95], [1.2, 0.36, 0.46, 2.0], [-0.2, 0.05, 0.1, 1.95]], 12);
    c.wing('greyLight', [[0.7, 1.4, 1.0, 4.0, 0.22], [2.6, 1.42, -0.9, 2.6, 0.14]]);
    if (folded) for (const s of [1, -1]) c.fin('owner', [[1.42, s * 2.6, -0.9, 2.6, 0.12], [3.1, s * 2.3, -2.2, 1.4, 0.07]]);
    else c.wing('owner', [[2.6, 1.42, -0.9, 2.6, 0.14], [4.3, 1.42, -2.5, 1.2, 0.07]]);
    c.wing('greyLight', [[0.7, 1.4, -3.4, 1.7, 0.12], [2.1, 1.4, -4.5, 0.9, 0.07]]);
    for (const s of [1, -1]) {
      c.fin('owner', [[1.8, s * 0.6, -2.5, 1.9, 0.12], [3.5, s * 0.95, -3.9, 0.9, 0.07]]);
      c.turn('gunmetal', s * 0.4, 1.45, -4.4, [[-0.5, 0.26], [0, 0.36], [0, 0]], 'z', 10);
      c.rod('gunmetal', [s * 0.9, 1.1, -1.3], [s * 1.0, 0.25, -1.3], 0.07, 0.07, 5);
      c.turn('tyre', s * 1.0, 0.27, -1.3, [[-0.1, 0], [-0.1, 0.27], [0.1, 0.27], [0.1, 0]], 'x', 10);
    }
    c.rod('gunmetal', [0, 1.0, 3.2], [0, 0.2, 3.3], 0.06, 0.06, 5);
    c.turn('tyre', 0, 0.22, 3.3, [[-0.08, 0], [-0.08, 0.22], [0.08, 0.22], [0.08, 0]], 'x', 10);
  });
}

/** A pilotless delta of the Nuclear Era. */
function delta(c: Craft, x: number, y: number, z: number, yaw: number): void {
  c.within(x, y, z, { yaw }, () => {
    c.body('ceramic', [[4.4, 0.05, 0.05, 1.1], [1.5, 0.6, 0.42, 1.2, 2.4], [-2.4, 0.8, 0.46, 1.2, 2.6], [-3.4, 0.5, 0.3, 1.2]], 14);
    c.wing('ceramic', [[0.4, 1.15, 2.6, 5.8, 0.26], [3.7, 1.15, -1.8, 1.7, 0.08]]);
    c.wing('owner', [[2.7, 1.15, -0.45, 2.95, 0.14], [3.74, 1.15, -1.84, 1.66, 0.09]]);
    c.box('glow', 0, 1.62, 0.2, 0.3, 0.06, 1.8);
    c.turn('glow', 0, 1.2, -3.44, [[0, 0], [0.02, 0.26]], 'z', 10);
    for (const s of [1, -1]) {
      c.fin('owner', [[1.3, s * 0.8, -1.6, 1.5, 0.1], [2.4, s * 1.3, -2.7, 0.7, 0.05]]);
      c.rod('gunmetal', [s * 0.8, 1.0, -1], [s * 0.8, 0.1, -1], 0.08, 0.08, 5);
    }
    c.rod('gunmetal', [0, 1.0, 2], [0, 0.1, 2], 0.07, 0.07, 5);
  });
}

/** Modern Era: a fleet carrier, angled deck, island to starboard, jets ranged along the edge. */
export function carrierModern(): Group {
  const c = afloat();
  const h = steelHull(c, { len: 86, beam: 14, free: 6.4, deck: 6.3, bowRise: 0, sternRise: 0, entry: 1.9, transom: 0.82, rake: 4.2, sternRake: 0.6, waist: 0.8, mid: -0.15 }, 'navy', { band: false, deck: 'greyDark', lanes: 1 });
  h.wale(c, 'greyDark', () => 3.4, 0.16, 0.1, -0.97, 0.9);
  for (const s of [1, -1]) {
    sheet(c, 'owner', (u, t) => h.at(u + t * 0.03, mix(1.0, 5.6, t), s, 0.04), [0.6, 0.66], steps(0, 1, 5));
    sheet(c, 'white', (u, t) => h.at(u + t * 0.03, mix(1.0, 5.6, t), s, 0.04), [0.675, 0.69], steps(0, 1, 5));
    const q = h.at(0.84, 4.6, s, 0.06);
    anchor(c, q[0], q[1], q[2], s, 1.9);
    // Openings along the side, hangar doors at the lifts.
    for (const u of steps(-0.86, 0.5, 15)) c.box('dark', ...h.at(u, 2.5, s, 0.02), 0.08, 0.55, 0.9);
    for (const z of [17, -17]) {
      const x = h.half(z / 43, 5) + 0.08;
      c.box('dark', s * x, 5.0, z, 0.3, 2.4, 8.4);
      for (const d of [-2, 0, 2]) c.box('yellow', s * (x + 0.05), 5.9, z + d, 0.24, 0.12, 0.7);
    }
  }
  const y = 8.4;
  // Sponsons under the overhang, then the deck itself with its angled landing strip.
  c.slab('navy', [[31, 6.2], [34, 7.7], [-42, 7.7], [-41, 6.2]], 17, 0, { y: 7.4, by: -1.0 });
  const deck: Plan = [[45, -5.4, 5.4], [36, -7.2, 7.2], [22, -8.6, 8.6], [15, -12.6, 11.0], [-2, -13.8, 11.4], [-26, -11.4, 11.4], [-33, -9.4, 9.0], [-43, -8.6, 8.4]];
  flatDeck(c, 'deckGrey', 'navy', deck, y, 0.75);
  const line = (p: Paint, a: [number, number], b: [number, number], w: number) => c.beam(p, [a[0], y + 0.03, a[1]], [b[0], y + 0.03, b[1]], w, 0.05);
  line('white', [-1.6, -42], [-12.2, 12], 0.3);
  line('white', [6.6, -42], [-3.6, 14], 0.3);
  for (let i = 0; i < 10; i++) line(i % 2 ? 'yellow' : 'white', [mix(2.4, -7.4, i / 10), mix(-40, 11, i / 10)], [mix(2.4, -7.4, (i + 0.6) / 10), mix(-40, 11, (i + 0.6) / 10)], 0.34);
  for (let i = 0; i < 6; i++) line('white', [-0.6 + i * 1.2, -42], [-0.9 + i * 1.2, -39.6], 0.6);
  // Arrester wires, catapult tracks with their blast shields, the owner's stripes.
  for (let i = 0; i < 4; i++) { const z = -33 + i * 3; const x = mix(2.4, -7.4, (z + 40) / 51); c.rod('iron', [x - 4, y + 0.14, z - 0.7], [x + 4, y + 0.14, z + 0.7], 0.07, 0.07, 5); }
  for (const x of [-3.2, 3.2]) {
    line('dark', [x, 12], [x * 0.92, 42.5], 0.45);
    line('steel', [x, 12], [x * 0.92, 42.5], 0.14);
    c.box('iron', x * 1.02, y + 0.75, 10.4, 3.6, 0.12, 1.9, 0.75);
    c.box('greyDark', x * 1.02, y + 0.35, 9.8, 2.8, 0.7, 0.2);
  }
  flatDeck(c, 'owner', 'owner', [[44.6, -5.1, 5.1], [42.4, -5.5, 5.5]], y + 0.05, 0.04);
  flatDeck(c, 'owner', 'owner', [[-40.6, -8.4, -2.2], [-42.8, -8.4, -2.2]], y + 0.05, 0.04);
  // Lifts, edge galleries and nets.
  for (const [x, z] of [[8.6, 11], [9.0, -19]]) {
    c.box('greyDark', x, y + 0.03, z, 4.4, 0.06, 6.6);
    c.box('yellow', x - 2.2, y + 0.05, z, 0.16, 0.06, 6.6);
    for (const e of [3.3, -3.3]) c.box('yellow', x, y + 0.05, z + e, 4.4, 0.06, 0.16);
  }
  for (let i = 0; i + 1 < deck.length; i++) for (const e of [1, 2]) {
    const [a, b, s] = [deck[i], deck[i + 1], e === 1 ? -1 : 1];
    c.beam('greyDark', [a[e] + s * 0.5, y - 0.35, a[0]], [b[e] + s * 0.5, y - 0.35, b[0]], 1.1, 0.08);
    for (let k = 0; k < 4; k++) { const [x, z] = [mix(a[e], b[e], k / 4), mix(a[0], b[0], k / 4)]; c.rod('greyLight', [x, y - 0.5, z], [x + s * 1.1, y - 0.1, z], 0.06, 0.04, 4); }
  }
  // Island: stacked blocks, two glass bands, funnel, masts, turning radars, colour panel.
  c.within(9.2, y, -6.4, {}, () => {
    c.slab('navy', [[6.4, 0], [6.0, 3.8], [-7.0, 3.8], [-7.2, 0]], 3.8, 0, { y: 1, by: 0.12 });
    c.slab('navy', [[5.6, 3.7], [5.0, 7.0], [-4.4, 7.0], [-4.6, 3.7]], 4.2, 0, { y: 5, by: 0.15 });
    c.box('greyDark', 0, 7.1, 0.3, 5.0, 0.16, 10.4);
    c.slab('navy', [[4.4, 7.1], [4.0, 9.0], [-0.6, 9.0], [-0.8, 7.1]], 3.6, 0, { y: 8, by: 0.12 });
    c.box('greyDark', 0, 9.1, 1.8, 4.4, 0.16, 5.4);
    for (const [a, b, zf] of [[5.4, 6.4, 5.24], [7.7, 8.5, 4.22]]) {
      sheet(c, 'glass', (x, t) => [x * 1.65, mix(a, b, t), mix(zf, zf - 0.2, t) + 0.04], [-1, 1], [0, 1]);
      for (const s of [1, -1]) sheet(c, 'glass', (z, t) => [s * (a > 7 ? 1.76 : 2.06), mix(a, b, t), z], [a > 7 ? 0.2 : -2.6, zf - 0.5], [0, 1]);
    }
    for (const s of [1, -1]) {
      c.box('owner', s * 1.95, 2.2, 1.6, 0.08, 1.9, 4.4);
      c.box('white', s * 2.0, 2.2, 1.6, 0.05, 0.3, 3.4);
      for (const z of [-2.6, -5.2]) c.box('greyDark', s * 1.93, 1.1, z, 0.1, 1.9, 0.9);
      for (let i = 0; i < 4; i++) c.box('dark', s * 1.95, 2.7, -3 - i * 0.9, 0.1, 0.5, 0.5);
      c.turn('greyLight', s * 2.05, 6.0, -3.4, [[0, 0.95], [s * 0.16, 0.95], [s * 0.18, 0]], 'x', 8);
    }
    c.slab('navy', [[-2.4, 6.9], [-2.9, 10.2], [-5.8, 10.2], [-5.9, 3.7]], 2.8, 0, { y: 8, by: 0.2 });
    c.box('dark', 0, 10.35, -4.3, 2.3, 0.4, 2.6);
    for (const z of [-3.6, -5.0]) c.rod('heat', [0, 10.4, z], [0.3, 11.1, z], 0.45, 0.45, 12);
    smokeAt(c, 0.3, 11, -4.4);
    navyMast(c, 9.1, 0.6, true);
    c.rod('greyLight', [0, 3.8, -6.2], [0, 9.4, -6.5], 0.3, 0.16, 8);
    searchRadar(c, 0, 9.5, -6.5, 3.2, 1.7);
    dome(c, 0, 9.15, 3.6, 0.6);
    guard(c, 0, 7.18, 0.3, 4.9, 10.2, 0.9, 'greyLight');
    c.rod('greyLight', [1.5, 9.1, -0.2], [1.9, 14, -0.8], 0.05, 0.02, 4);
  });
  // Jets ranged along the starboard side and the stern, one on each catapult; tractors, crew.
  const ranged: Array<[number, number, number, boolean]> = [[7.0, 18.6, -2.2, true], [6.0, 25.4, -2.2, true], [8.8, -15.6, -2.0, true], [8.8, -20.6, -2.0, true], [7.6, -27.0, -2.1, true], [6.4, -33.4, -2.2, true], [-3.25, 16.4, 0, false], [3.25, 16.4, 0, false], [-10.6, 2.6, 2.4, true], [2.6, -9.4, -1.7, true]];
  for (const [x, z, a, f] of ranged) jet(c, x, y, z, a, f);
  for (const [x, z] of [[4.6, 4.4], [5.0, -23]]) {
    c.box('yellow', x, y + 0.55, z, 1.3, 0.6, 2.3);
    c.box('dark', x, y + 1.0, z - 0.3, 0.8, 0.4, 0.7);
    for (const s of [1, -1]) for (const d of [0.7, -0.7]) c.turn('tyre', x + s * 0.6, y + 0.3, z + d, [[-0.12, 0], [-0.12, 0.3], [0.12, 0.3], [0.12, 0]], 'x', 10);
  }
  const hands: Array<[number, number, Paint]> = [[-0.6, 18.4, 'yellow'], [5.4, 21.8, 'owner'], [-6.0, 14.2, 'yellow'], [5.6, 6.2, 'owner'], [0.4, 9.0, 'white'], [5.2, -20.4, 'yellow']];
  for (const [x, z, p] of hands) sailor(c, x, y, z, x, { coat: p, legs: 'nightDark', hat: p, scale: 1.25 });
  for (const [x, z, a] of [[-10.0, -29.4, 2.4], [8.0, 30.6, 0.8], [-8.6, 24.4, -0.8]]) { c.box('navy', x, 7.2, z, 2.6, 0.3, 2.6); closeIn(c, x, 7.3, z, a); }
  ensign(c, -6.6, y, -42.4, 3.8, 3.0, 'greyLight');
  return c.build();
}

/** Nuclear Era: a twin-hulled carrier, a dark arrowhead deck edged with light, drones ranged on it. */
export function carrierNuclear(): Group {
  const c = afloat();
  for (const s of [1, -1]) {
    c.body('night', [[-44, 2.4, 2.8, 1.8, 3.2], [-30, 3.4, 3.8, 2.0, 3.2], [8, 3.2, 3.8, 2.0, 2.8], [28, 1.7, 3.2, 2.6, 2.3], [40, 0.06, 2.0, 3.6, 2]], 24, s * 7.2);
    c.rod('glow', [s * 10.62, 2.0, -38], [s * 10.42, 2.0, 9], 0.12, 0.12, 5);
    c.box('ceramic', s * 10.5, 3.9, -12, 0.35, 1.2, 42);
    c.box('owner', s * 10.72, 3.9, -12, 0.12, 0.6, 26);
    c.turn('gunmetal', s * 7.2, 1.6, -45, [[0, 1.6], [2, 2.0], [2, 0]], 'z', 20);
    c.turn('glow', s * 7.2, 1.6, -45, [[0.15, 0], [0.15, 1.3]], 'z', 18);
  }
  const y = 7.4;
  c.slab('night', [[24, 4.6], [33, y - 0.6], [-44, y - 0.6], [-42, 4.6]], 19, 0, { y: 6.2, by: -1.2 });
  c.box('glow', 0, 6.3, 31.4, 9.0, 0.12, 0.12);
  const deck: Plan = [[46, -2.6, 2.6], [33, -8.4, 8.4], [14, -12.2, 12.2], [-16, -14.6, 14.6], [-34, -14.6, 14.6], [-44, -10.4, 10.4]];
  flatDeck(c, 'greyDark', 'night', deck, y, 0.7);
  for (let i = 0; i + 1 < deck.length; i++) for (const e of [1, 2]) {
    const [a, b, s] = [deck[i], deck[i + 1], e === 1 ? -1 : 1];
    c.beam('ceramic', [a[e] - s * 0.3, y + 0.08, a[0]], [b[e] - s * 0.3, y + 0.08, b[0]], 0.7, 0.2);
    c.beam('glow', [a[e] - s * 0.8, y + 0.05, a[0]], [b[e] - s * 0.8, y + 0.05, b[0]], 0.14, 0.08);
  }
  // Two launch rails, a landing ring, the owner's chevrons.
  for (const x of [-4.4, 0.6]) {
    c.box('gunmetal', x, y + 0.06, 14, 1.3, 0.12, 44);
    for (const s of [1, -1]) c.box('glow', x + s * 0.42, y + 0.13, 14, 0.12, 0.05, 43);
    for (let i = 0; i < 9; i++) c.box('ceramic', x, y + 0.1, -5 + i * 4.8, 1.7, 0.14, 0.4);
  }
  c.ring('glow', -4.0, y + 0.08, -29, 5.4, 0.13, 'y', 48);
  c.ring('owner', -4.0, y + 0.08, -29, 4.2, 0.4, 'y', 40);
  c.box('owner', -4.0, y + 0.05, -29, 3.0, 0.06, 3.0, 0, 0.785);
  for (let i = 0; i < 3; i++) for (const s of [1, -1]) c.beam('owner', [0, y + 0.05, 43 - i * 1.7], [s * 2.6, y + 0.05, 39.8 - i * 1.7], 0.6, 0.06);
  // Island: a ceramic blade with a glass band, rings and a pulse mount on its shoulder.
  c.within(9.8, y, -9, {}, () => {
    c.slab('ceramic', [[8.4, 0], [5.4, 4.2], [-7.4, 4.2], [-9.4, 0]], 5.0, 0, { y: 1.4, by: 0.6 });
    c.slab('ceramic', [[4.6, 4.1], [2.6, 7.8], [-3.6, 7.8], [-5.2, 4.1]], 3.6, 0, { y: 6, by: 0.4 });
    sheet(c, 'glass', (x, t) => [x * mix(1.5, 1.3, t), mix(5.6, 7.2, t), mix(3.79, 2.92, t) + 0.06], [-1, 1], [0, 1]);
    for (const s of [1, -1]) {
      sheet(c, 'glass', (z, t) => [s * (mix(1.52, 1.36, t) + 0.06), mix(5.7, 7.1, t), z], [-2.8, 2.7], [0, 1]);
      c.box('owner', s * 2.28, 2.4, -1.4, 0.14, 1.5, 6, 0, 0, s * 0.16);
      for (let i = 0; i < 5; i++) c.box('dark', s * 2.3, 2.2, -5 - i * 0.55, 0.2, 1.1, 0.26, 0, 0, s * 0.16);
    }
    c.box('glow', 0, 4.35, 4.5, 3.2, 0.1, 0.1);
    c.slab('ceramic', [[0.6, 7.7], [-0.4, 13.6], [-1.5, 13.6], [-2.4, 7.7]], 1.3, 0, { y: 9, by: 0.3 });
    for (let i = 0; i < 4; i++) c.ring('glow', 0, 9.2 + i * 1.1, -0.95 - i * 0.02, 1.5 - i * 0.24, 0.08, 'y', 28);
    c.ball('glow', 0, 14.0, -0.95, 0.38);
    pulseTurret(c, 0, 4.2, -6.0, 0.5, 2, Math.PI);
  });
  for (const [x, z, a] of [[8.6, 12.6, -0.7], [9.4, 5.2, -0.7], [-10.0, 8.4, 0.7], [-11.0, 0.6, 0.7], [-11.4, -7.2, 0.7], [-11.6, -15, 0.7], [-4.4, -9.4, 0], [0.6, -9.4, 0], [9.6, -25.4, -0.7], [9.8, -33.2, -0.7]]) delta(c, x, y, z, a);
  for (const [x, z] of [[-1.9, -14.6], [4.2, -3.2], [-7.8, -11.8], [5.4, 9.2]]) sailor(c, x, y, z, x, { coat: 'owner', legs: 'greyDark', hat: 'ceramic', scale: 1.25 });
  return c.build();
}
