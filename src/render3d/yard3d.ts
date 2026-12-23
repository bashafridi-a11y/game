import { BufferAttribute, BufferGeometry, type Group, TorusGeometry, Vector3 } from 'three';
import { eraStyle } from '../entities/eras';
import { hash2 } from '../engine/rng';
import type { Team } from './catalog';
import { Craft, type V } from './craftKit';
import { boat, cask, ensign, funnel, lerp3, lifebuoy, mast, mix, sailor, sheet, steps } from './shipKit';
import { afloat, guard, house, steelHull } from './shipsSteam';
import { TownKit, barrel, crate } from './townKit';

/** Shipyard gear for the docks: hulls on the stocks, gantry cranes, piers and the craft moored at them. */

/** A round bar between two points. */
export function strut(k: TownKit, mat: string, a: V, b: V, r0: number, r1 = r0): void {
  const [dx, dy, dz] = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
  const len = Math.hypot(dx, dy, dz);
  if (len > 1e-5) k.tube(mat, a[0], a[1], a[2], len, r0, r1, Math.asin(dy / len), Math.atan2(-dz, dx));
}

/** A curved skin through `f(s, t)`. */
function skin(k: TownKit, mat: string, f: (s: number, t: number) => V, ss: number[], ts: number[]): void {
  const g = new BufferGeometry();
  const idx: number[] = [];
  const m = ts.length;
  for (let i = 0; i + 1 < ss.length; i++) for (let j = 0; j + 1 < m; j++) { const a = i * m + j; idx.push(a, a + m, a + 1, a + m, a + m + 1, a + 1); }
  g.setAttribute('position', new BufferAttribute(new Float32Array(ss.flatMap((s) => ts.flatMap((t) => f(s, t)))), 3));
  g.setAttribute('uv', new BufferAttribute(new Float32Array(ss.length * m * 2), 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  k.add(g, mat, new Vector3());
}

interface Stocks {
  len: number;
  beam: number;
  depth: number;
  /** Surfaces: frames, lower and upper plating, rubbing band, scaffold poles. */
  rib: string;
  low: string;
  high: string;
  band: string;
  pole: string;
  frames: number;
  /** How far forward the upper side is finished, -1 (stern) to 1 (bow). */
  done: number;
}

/** What each era has on the slip. */
const STOCKS: Record<number, Stocks> = {
  1: { len: 1.6, beam: 0.4, depth: 0.26, rib: 'beam', low: 'plank', high: 'plank', band: 'log', pole: 'log', frames: 11, done: -0.9 },
  2: { len: 2.1, beam: 0.4, depth: 0.28, rib: 'beam', low: 'plank', high: 'plankGrey', band: 'cloth', pole: 'log', frames: 15, done: -0.2 },
  3: { len: 2.0, beam: 0.6, depth: 0.42, rib: 'beam', low: 'plankGrey', high: 'plank', band: 'log', pole: 'log', frames: 14, done: -0.25 },
  4: { len: 2.3, beam: 0.58, depth: 0.48, rib: 'beam', low: 'plankGrey', high: 'plank', band: 'cloth', pole: 'log', frames: 17, done: 0.0 },
  5: { len: 2.35, beam: 0.52, depth: 0.46, rib: 'sheetRust', low: 'boxRed', high: 'black', band: 'cloth', pole: 'plankGrey', frames: 18, done: 0.05 },
  6: { len: 2.4, beam: 0.52, depth: 0.46, rib: 'sheetRust', low: 'boxRed', high: '#7f8990', band: 'cloth', pole: 'steelwork', frames: 18, done: 0.2 },
  7: { len: 2.4, beam: 0.56, depth: 0.42, rib: 'ceramicDark', low: '#2e343c', high: 'ceramic', band: 'glow', pole: 'ceramicDark', frames: 16, done: 0.25 },
};

/** A hull on the stocks along X: keel blocks, frames, planking half done, shores and staging. */
export function stocks(k: TownKit, era: number, x: number, z: number): void {
  const o = STOCKS[era];
  const up = 0.11;
  const at = (u: number, v: number, s: number): V => {
    const fine = u > 0 ? 1 - u ** 2.1 : 1 - 0.75 * (-u) ** 3;
    const w = (o.beam / 2) * Math.max(0.015, fine) * Math.sin(Math.min(1, v * 1.06) * Math.PI * 0.5) ** 0.6;
    return [(u * o.len) / 2 + u ** 3 * v * 0.09, up + o.depth * (v + 0.2 * u * u * v), s * w];
  };
  k.within(x, 0, z, 0, () => {
    // Slip: cross sleepers, keel blocks, the keel with its stem and stern posts.
    for (const u of steps(-1, 1, 12)) k.box(era >= 5 ? 'concreteDark' : 'log', (u * o.len) / 2, 0, 0, 0.07, 0.025, o.beam + 0.34);
    for (const u of steps(-0.86, 0.86, 9)) k.box('beam', (u * o.len) / 2, 0.02, 0, 0.07, up - 0.03, 0.12);
    k.box(o.rib, 0, up - 0.02, 0, o.len * 0.98, 0.035, 0.035);
    for (const e of [-1, 1]) for (const [a, b] of [[0, 0.5], [0.5, 1.12]]) strut(k, o.rib, [at(e, a, 1)[0], at(e, a, 1)[1], 0], [at(e, b, 1)[0], at(e, b, 1)[1], 0], 0.018);
    const us = steps(-0.94, 0.94, o.frames - 1);
    const vs = [0, 0.12, 0.3, 0.55, 0.8, 1.06];
    for (const s of [1, -1]) {
      for (const u of us) for (let i = 0; i + 1 < vs.length; i++) strut(k, o.rib, at(u, vs[i], s), at(u, vs[i + 1], s), 0.0115, 0.0105);
      // Ribbands hold the frames; plating climbs from the keel and forward from the stern.
      for (const v of [0.62, 0.84]) for (let i = 0; i + 1 < us.length; i++) strut(k, 'plank', at(us[i], v, s * 1.03), at(us[i + 1], v, s * 1.03), 0.007);
      skin(k, o.low, (u, v) => at(u, v, s * 1.05), steps(-0.97, 0.9, 20), steps(0, 0.46, 5));
      if (o.done > -0.9) {
        skin(k, o.high, (u, v) => at(u, v, s * 1.05), steps(-0.97, o.done, 14), steps(0.46, 1, 4));
        skin(k, o.high, (u, v) => at(u, v, s * 1.05), steps(o.done, o.done + 0.24, 4), steps(0.46, 0.72, 2));
        skin(k, o.band, (u, v) => at(u, v, s * 1.075), steps(-0.97, o.done, 14), [0.86, 0.94]);
      }
      // Shores and staging along both sides.
      for (const u of steps(-0.75, 0.75, 4)) strut(k, 'beam', [(u * o.len) / 2, 0.01, s * (o.beam / 2 + 0.17)], at(u, 0.5, s * 1.05), 0.013);
      const zs = s * (o.beam / 2 + 0.13);
      const top = up + o.depth * 1.35;
      for (const u of steps(-0.92, 0.92, 6)) {
        k.cyl(o.pole, (u * o.len) / 2, 0, zs, 0.011, 0.013, top, 6);
        k.cyl(o.pole, (u * o.len) / 2, 0, zs + s * 0.1, 0.011, 0.013, top * 0.82, 6);
        k.box(o.pole, (u * o.len) / 2, up + o.depth * 0.78, zs + s * 0.05, 0.018, 0.018, 0.13);
      }
      k.box(era >= 7 ? 'ceramicDark' : 'plank', -0.02, up + o.depth * 0.81, zs + s * 0.045, o.len * 0.96, 0.014, 0.08);
      k.box(o.pole, 0, top - 0.05, zs, o.len * 0.92, 0.014, 0.014);
    }
    // Deck beams, ladder up the staging.
    for (const u of us) if (u < o.done + 0.5) { const p = at(u, 0.97, 1); k.box(o.rib, p[0], p[1], 0, 0.02, 0.018, p[2] * 2); }
    if (o.done > -0.9) for (const u of steps(-0.9, o.done, 16)) { const p = at(u, 1, 1); k.box(era >= 5 ? o.high : 'plank', p[0], p[1] + 0.012, 0, o.len * 0.052, 0.012, p[2] * 2); }
    const [lx, lz] = [o.len * 0.3, o.beam / 2 + 0.36];
    for (const d of [-0.035, 0.035]) strut(k, 'plank', [lx + d, 0, lz], [lx + d, up + o.depth, lz - 0.14], 0.007);
    for (let i = 1; i < 8; i++) k.box('plank', lx, (i / 8) * (up + o.depth), lz - (i / 8) * 0.14, 0.07, 0.008, 0.012);
    if (era === 4) for (const u of steps(-0.75, o.done - 0.1, 4)) for (const s of [1, -1]) { const p = at(u, 0.72, s * 1.07); k.box('black', p[0], p[1] - 0.02, p[2], 0.055, 0.045, 0.02); }
    if (era >= 6) {
      // A deckhouse already lifted aboard.
      const y = at(-0.4, 1, 1)[1];
      k.box(o.high, -0.42, y, 0, 0.5, 0.15, 0.28);
      k.box('curtain', -0.16, y + 0.07, 0, 0.012, 0.045, 0.22);
      k.box(era >= 7 ? 'glow' : 'black', -0.42, y + 0.15, 0, 0.44, 0.014, 0.24);
      k.box(o.high, -0.5, y + 0.15, 0, 0.2, 0.14, 0.16);
      k.cyl(o.high, -0.5, y + 0.28, 0, 0.02, 0.04, 0.24, 8);
    }
  });
}

/** A portal crane astride the slip: legs on rails, trolley, a plate on the hook. */
export function gantry(k: TownKit, era: number, x: number, z: number, span: number, h: number): void {
  const [frame, trim] = era === 5 ? ['steelwork', 'boxRed'] : era === 6 ? ['yellow', 'black'] : ['ceramic', 'glow'];
  k.within(x, 0, z, 0, () => {
    for (const s of [1, -1]) {
      const zs = (s * span) / 2;
      k.box('steelwork', -0.1, 0.004, zs, 1.9, 0.014, 0.03);
      for (const a of [-1, 1]) {
        strut(k, frame, [a * 0.24, 0.05, zs], [a * 0.09, h, zs], 0.03, 0.024);
        k.box('black', a * 0.24, 0.01, zs, 0.13, 0.05, 0.05);
      }
      for (const t of [0.3, 0.62]) { const w = mix(0.24, 0.09, t); strut(k, frame, [-w, h * t, zs], [w, h * t, zs], 0.014); }
      if (era === 5) for (const [t0, t1] of [[0.02, 0.3], [0.3, 0.62], [0.62, 1]]) { const [w0, w1] = [mix(0.24, 0.09, t0), mix(0.24, 0.09, t1)]; strut(k, frame, [-w0, h * t0, zs], [w1, h * t1, zs], 0.009); strut(k, frame, [w0, h * t0, zs], [-w1, h * t1, zs], 0.009); }
    }
    for (const a of [-0.075, 0.075]) k.box(frame, a, h, 0, 0.05, 0.11, span + 0.34);
    for (const e of steps(-1, 1, 10)) k.box(frame, 0, h + 0.08, e * (span / 2 + 0.14), 0.15, 0.02, 0.02);
    k.box(trim, 0, h + 0.112, 0, 0.17, 0.014, span + 0.34);
    k.box('cloth', 0, h + 0.12, span / 2 - 0.1, 0.24, 0.13, 0.26);
    k.box('steelwork', 0, h + 0.25, span / 2 - 0.1, 0.27, 0.016, 0.29);
    // Trolley, cab, falls and load.
    k.box('black', 0, h - 0.05, -0.05, 0.2, 0.06, 0.18);
    k.box('curtain', 0.13, h - 0.17, span / 2 - 0.16, 0.12, 0.13, 0.13);
    for (const a of [-0.05, 0.05]) k.box('black', a, h * 0.72, -0.05, 0.007, h * 0.28 - 0.04, 0.007);
    k.box('hazard', 0, h * 0.7, -0.05, 0.14, 0.04, 0.05);
    k.box(era === 5 ? 'sheetRust' : era === 6 ? '#7f8990' : 'ceramic', 0, h * 0.68, -0.05, 0.42, 0.018, 0.3);
  });
}

/** Mast timbers and planks stacked to season, or steel plate and pipe. */
export function timberStack(k: TownKit, x: number, z: number, yaw: number, steel = false): void {
  k.within(x, 0, z, yaw, () => {
    for (const a of [-0.3, 0.3]) k.box('beam', a, 0, 0, 0.05, 0.03, 0.34);
    for (let r = 0; r < 4; r++) for (let i = 0; i < 4 - (r >> 1); i++) {
      if (steel) k.box(r % 2 ? 'sheetRust' : 'steelwork', hash2(r, i, 5) * 0.05, 0.03 + r * 0.03, -0.12 + i * 0.08, 0.84, 0.024, 0.074);
      else k.box(hash2(r, i, 7) > 0.6 ? 'plankGrey' : 'plank', hash2(r, i, 5) * 0.09 - 0.04, 0.03 + r * 0.036, -0.12 + i * 0.08, 0.86, 0.03, 0.07);
    }
  });
}

/** Anchor lying against its stock. */
export function yardAnchor(k: TownKit, x: number, z: number, s: number, yaw: number): void {
  k.within(x, 0.01, z, yaw, () => {
    strut(k, 'black', [0, 0.03, 0], [0, 0.5, -0.12], 0.02, 0.016);
    strut(k, 'plank', [-0.17, 0.46, -0.1], [0.17, 0.46, -0.1], 0.02);
    for (const e of [-1, 1]) { strut(k, 'black', [0, 0.03, 0], [e * 0.15, 0.09, 0], 0.022, 0.018); strut(k, 'black', [e * 0.15, 0.09, 0], [e * 0.2, 0.2, 0], 0.018, 0.008); }
    k.add(new TorusGeometry(0.035, 0.009, 6, 14), 'black', new Vector3(0, 0.53, -0.13));
  }, s);
}

/** Pole with crossed yards and a string of signal flags. */
export function signalMast(k: TownKit, x: number, z: number, h: number): void {
  k.cyl('beam', x, 0, z, 0.016, 0.03, h, 8);
  strut(k, 'beam', [x - 0.3, h * 0.78, z], [x + 0.3, h * 0.78, z], 0.012);
  for (const s of [-1, 1]) {
    strut(k, 'rope', [x + s * 0.28, h * 0.78, z], [x + s * 0.12, 0, z + 0.1], 0.0035);
    for (let i = 0; i < 4; i++) { const t = 0.08 + i * 0.13; k.box(['cloth', 'white', 'yellow', 'cloth'][(i + (s > 0 ? 1 : 0)) % 4], x + s * mix(0.28, 0.12, t) + 0.045, h * 0.78 * (1 - t) - 0.05, z + 0.1 * t, 0.09, 0.075, 0.006); }
  }
  k.ball('bronze', x, h, z, 0.02);
}

// --- Piers --------------------------------------------------------------------------------------

/** Post with a lamp or a fire basket on it. */
function lampPost(k: TownKit, era: number, x: number, z: number, h: number): void {
  if (era >= 5) {
    k.cyl(era >= 7 ? 'ceramic' : 'steelwork', x, 0.12, z, 0.012, 0.02, h, 8);
    k.box(era >= 7 ? 'ceramic' : 'steelwork', x + 0.05, 0.12 + h, z, 0.14, 0.018, 0.04);
    k.box('paneLit', x + 0.08, 0.108 + h, z, 0.07, 0.012, 0.03);
    return;
  }
  k.cyl('log', x, 0.05, z, 0.02, 0.026, h, 7);
  if (era <= 2) { k.cyl('black', x, 0.05 + h, z, 0.05, 0.028, 0.05, 8); k.ball('paneLit', x, 0.11 + h, z, 0.03); }
  else { strut(k, 'beam', [x, h, z], [x + 0.1, h + 0.02, z], 0.01); k.box('paneLit', x + 0.1, h - 0.09, z, 0.045, 0.06, 0.045); k.cone('black', x + 0.1, h - 0.03, z, 0.042, 0.04, 4, Math.PI / 4); k.box('black', x + 0.1, h - 0.1, z, 0.056, 0.012, 0.056); }
}

/** Steam or motor tug, or a hovering tender: small harbour craft that belong to the dock. */
function tug(era: number): Craft {
  const c = afloat();
  if (era >= 7) {
    c.body('night', [[-6, 1.4, 0.6, 0.5, 3], [0, 2.0, 0.8, 0.55, 3], [5, 1.0, 0.6, 0.7, 2.4], [7.4, 0.05, 0.1, 0.9]], 20);
    c.slab('shell', [[3.4, 1.1], [1.4, 2.7], [-3.6, 2.7], [-4.6, 1.1]], 2.6, 0, { y: 1.6, by: 0.5 });
    sheet(c, 'glass', (x, t) => [x * mix(0.95, 0.8, t), mix(1.6, 2.55, t), mix(2.82, 1.6, t) + 0.05], [-1, 1], [0, 1]);
    for (const s of [1, -1]) { c.rod('glow', [s * 1.98, 0.6, -4], [s * 1.9, 0.6, 2], 0.05, 0.05, 5); c.box('owner', s * 1.3, 1.9, -1.6, 0.08, 0.5, 2.6, 0, 0, s * 0.3); }
    c.rod('gunmetal', [0, 2.7, -2], [0, 4.6, -2.3], 0.07, 0.03, 6);
    c.ball('glow', 0, 4.7, -2.3, 0.14);
    return c;
  }
  const h = steelHull(c, { len: 15, beam: 4.6, free: 1.5, deck: 1.1, bowRise: 1.0, sternRise: 0.4, entry: 2.4, transom: 0.4, sternRake: 0.6, waist: 0.9 }, era === 5 ? 'black' : 'greyDark', { lanes: 8, deck: era === 5 ? 'deckWood' : 'deckGrey' });
  h.bulwark(c, 'buff', 'wood', 0.12);
  for (const s of [1, -1]) for (const u of steps(-0.7, 0.7, 6)) { const q = h.at(u, 1.1, s, 0.16); c.ring('tyre', q[0], q[1], q[2], 0.34, 0.13, 'x', 14); }
  house(c, era === 5 ? 'wood' : 'white', 0, 1.1, 1.6, 2.3, 2.3, 2.4, { win: 2, front: 3, roof: era === 5 ? 'white' : 'owner' });
  house(c, era === 5 ? 'wood' : 'white', 0, 1.1, -1.5, 2.1, 1.3, 3.6, { win: 3, roof: 'deckGrey', ports: true });
  if (era === 5) funnel(c, 0, 2.2, -1.2, 0.52, 3.4, 'buff');
  else for (const s of [1, -1]) c.rod('greyDark', [s * 0.6, 2.4, -2.2], [s * 0.6, 4.4, -2.5], 0.2, 0.2, 10);
  mast(c, 0.2, 3.4, 6.6, 0.07, 0, 'buff');
  c.turn('iron', 0, 1.1, -4.4, [[0, 0.5], [0.3, 0.28], [0.7, 0.28], [0.8, 0.44], [0.82, 0]], 'y', 14);
  lifebuoy(c, 1.17, 1.9, -1.0, 0.3, 'x');
  guard(c, 0, 3.52, 1.6, 2.3, 2.4, 0.5, 'white');
  sailor(c, 0.9, 1.15, 4.6, 0.6, { coat: 'nightDark', legs: 'nightDark', hat: 'white' });
  ensign(c, 0, 1.6, -7.0, 1.7, 1.5);
  return c;
}

/** Rowing or sailing boat of the early eras, sail furled, moored at the jetty. */
function tender(era: number): Craft {
  const c = afloat();
  boat(c, 0, -0.35, 0, era === 0 ? 7 : 10, { p: era === 0 ? 'woodDark' : 'wood' });
  if (era === 0) { c.beam('deckWood', [0.4, 0.9, -2.4], [-0.2, 0.95, 2.2], 0.1, 0.1); return c; }
  mast(c, 0.8, 0.2, 6.4, 0.11);
  c.rod('wood', [-0.25, 3.4, 3.2], [0.25, 4.2, -2.6], 0.07, 0.06, 6);
  for (let i = 0; i < 6; i++) { const p = lerp3([-0.2, 3.32, 2.8], [0.2, 4.05, -2.2], i / 5); c.ball(i % 2 ? 'ownerCloth' : 'sail', p[0], p[1], p[2], 0.24, 0.24, 0.62); }
  c.rod('rope', [0, 6.3, 0.8], [0, 1.1, 4.6], 0.025, 0.025, 4);
  c.rod('rope', [0, 6.3, 0.8], [0, 1.1, -4.4], 0.025, 0.025, 4);
  cask(c, 0.3, 0.4, -2.6, 0.36);
  sheet(c, 'ownerCloth', (s, t) => [0.05 + Math.sin(s * 5) * 0.09, 6.3 - t * 0.6, 0.7 - s * 1.5], steps(0, 1, 6), [0, 1]);
  return c;
}

const cranes = (era: number) => (era === 5 ? { leg: 'steelwork', jib: 'steelwork', edge: 'yellow', deck: 'concrete' } : era === 6 ? { leg: 'yellow', jib: 'yellow', edge: 'yellow', deck: 'concrete' } : { leg: 'ceramic', jib: 'ceramicDark', edge: 'glow', deck: 'ceramic' });

/**
 * A dock's pier, laid out from the footprint's edge over the water on side
 * `side` (0 +X, 1 +Z, 2 -X, 3 -Z), for a `size`-tile footprint centred on the
 * origin. Plank jetty on posts early on, a stone quay with a crane later.
 */
export function makePier(size: number, side: number, era: number, team: Team, teamColor: string): Group {
  const k = new TownKit();
  const reach = 1.5;
  const style = eraStyle(era);
  const w = style === 2 ? size * 0.8 : era >= 3 ? 1.3 : 1.05;
  const x0 = size / 2 - 0.2;
  const len = reach + 0.4;
  const end = x0 + len;
  // Built along +X, then turned to the water side.
  if (style < 2) {
    const planks = Math.round(len / 0.085);
    for (let i = 0; i < planks; i++) k.box(hash2(i, 3, 8) > 0.55 ? 'plankGrey' : 'plank', x0 + ((i + 0.5) / planks) * len, 0.1 + hash2(i, 5, 8) * 0.012, (hash2(i, 9, 8) - 0.5) * 0.05, (len / planks) * 0.88, 0.04, w * (0.97 + hash2(i, 7, 8) * 0.06));
    for (const z of [-w / 2 + 0.1, 0, w / 2 - 0.1]) k.box('beam', x0 + len / 2, 0.04, z, len, 0.06, 0.07);
    for (let i = 0; i <= 4; i++) for (const z of [-1, 1]) {
      const x = size / 2 + (i / 4) * reach;
      k.cyl('log', x, -0.55, (z * w) / 2, 0.048, 0.06, 0.82 + hash2(i, z + 2, 9) * 0.1, 9);
      k.cyl('rope', x, 0.2, (z * w) / 2, 0.056, 0.056, 0.035, 9);
      if (i < 4) strut(k, 'beam', [x, -0.02, (z * w) / 2], [x + reach / 4, 0.08, (z * w) / 2], 0.016);
    }
    // Stone facing and steps where the quay meets the jetty.
    if (era >= 3) {
      k.box('ashlar', size / 2 + 0.02, -0.2, 0, 0.36, 0.36, w + 0.3);
      for (const z of [-1, 1]) for (let i = 0; i < 3; i++) k.box('trim', size / 2 + 0.26 + i * 0.07, 0.08 - i * 0.05, z * (w / 2 + 0.09), 0.08, 0.05, 0.14);
    }
    for (let i = 0; i < 3; i++) k.add(new TorusGeometry(0.075 - i * 0.012, 0.014, 5, 16).rotateX(Math.PI / 2), 'rope', new Vector3(end - 0.32, 0.17 + i * 0.022, -w / 2 + 0.2));
    // Cargo waiting to be loaded: under a team awning from the Bronze Age.
    crate(k, end - 0.72, -w / 2 + 0.22, 0.16, 0.3, 0.14);
    crate(k, end - 0.92, -w / 2 + 0.24, 0.14, -0.2, 0.14);
    crate(k, end - 0.8, -w / 2 + 0.22, 0.12, 0.7, 0.3);
    for (const [i, a] of [[0, 0], [1, 0.12], [2, 0.05]]) barrel(k, end - 0.95 + i * 0.12, w / 2 - 0.17 - a * 0.6, 0.85, 0.14);
    if (era >= 1) {
      for (const a of [-1, 1]) for (const b of [-1, 1]) k.cyl('beam', end - 0.82 + a * 0.28, 0.12, -w / 2 + 0.24 + b * 0.18, 0.011, 0.013, b > 0 ? 0.42 : 0.5, 6);
      skin(k, 'awning', (s, t) => [end - 0.82 + s * 0.33, mix(0.63, 0.54, t) - Math.sin(t * Math.PI) * 0.025 - (1 - s * s) * 0.02, -w / 2 + mix(0.02, 0.46, t)], steps(-1, 1, 6), steps(0, 1, 6));
    }
    lampPost(k, era, end - 0.06, w / 2 - 0.08, 0.56);
    lampPost(k, era, size / 2 + 0.2, -w / 2 + 0.06, 0.56);
    // Gangway and mooring lines to the boat alongside.
    const bz = w / 2 + 0.36;
    strut(k, 'rope', [size / 2 + reach * 0.25, 0.22, w / 2], [size / 2 + reach * 0.32, 0.12, bz], 0.006);
    strut(k, 'rope', [size / 2 + reach, 0.22, w / 2], [size / 2 + reach * 0.96, 0.12, bz], 0.006);
    k.within(size / 2 + reach * 0.5, 0.15, w / 2 + 0.1, 0, () => { k.box('plank', 0, 0, 0, 0.1, 0.012, 0.34); for (let i = 0; i < 5; i++) k.box('beam', 0, 0.012, -0.13 + i * 0.065, 0.1, 0.006, 0.01); });
  } else {
    const p = cranes(era);
    k.box(p.deck, x0 + len / 2, 0.03, 0, len, 0.12, w);
    k.box('concreteDark', x0 + len / 2, -0.02, 0, len - 0.06, 0.06, w - 0.06);
    k.box(p.edge, end - 0.03, 0.145, 0, 0.03, 0.012, w - 0.06);
    for (const z of [-1, 1]) k.box(p.edge, x0 + len / 2, 0.145, z * (w / 2 - 0.04), len - 0.1, 0.012, 0.025);
    for (let i = 0; i <= 5; i++) for (const z of [-1, 1]) {
      const x = size / 2 + 0.05 + (i / 5) * (reach - 0.1);
      k.cyl('concreteDark', x, -0.55, z * (w / 2 - 0.12), 0.08, 0.08, 0.6, 12);
      k.add(new TorusGeometry(0.07, 0.028, 7, 16), 'black', new Vector3(x, 0.05, z * (w / 2 + 0.02)));
      k.cyl('steelwork', x, 0.15, z * (w / 2 - 0.1), 0.022, 0.03, 0.05, 10);
      k.cyl('steelwork', x, 0.2, z * (w / 2 - 0.1), 0.034, 0.034, 0.02, 10);
    }
    for (const z of [-0.6, -0.2, 0.2, 0.6]) k.add(new TorusGeometry(0.07, 0.028, 7, 16).rotateY(Math.PI / 2), 'black', new Vector3(end + 0.02, 0.05, z * w * 0.7));
    // Rail-mounted portal crane: legs, machine house in the owner's colour, lattice jib and a load.
    const [cx, cz] = [size / 2 + 0.45, -w / 2 + 0.55];
    for (const z of [-0.3, 0.3]) k.box('steelwork', x0 + len / 2, 0.15, cz + z, len - 0.2, 0.018, 0.025);
    for (const a of [-1, 1]) for (const z of [-1, 1]) {
      strut(k, p.leg, [cx + a * 0.22, 0.2, cz + z * 0.3], [cx + a * 0.13, 0.8, cz + z * 0.22], 0.028, 0.024);
      k.box('black', cx + a * 0.22, 0.16, cz + z * 0.3, 0.11, 0.05, 0.06);
      strut(k, p.leg, [cx + a * 0.2, 0.36, cz - 0.28], [cx + a * 0.15, 0.66, cz + 0.24], 0.01);
      strut(k, p.leg, [cx - 0.19, 0.4, cz + z * 0.27], [cx + 0.14, 0.7, cz + z * 0.23], 0.01);
    }
    k.box(p.leg, cx, 0.78, cz, 0.36, 0.06, 0.54);
    k.cyl('steelwork', cx, 0.84, cz, 0.13, 0.15, 0.06, 18);
    k.box('cloth', cx - 0.1, 0.9, cz, 0.38, 0.2, 0.26);
    k.box('white', cx - 0.1, 0.98, cz + 0.132, 0.3, 0.03, 0.006);
    k.box('curtain', cx + 0.14, 0.92, cz + 0.08, 0.11, 0.16, 0.13);
    k.box('steelwork', cx + 0.14, 1.08, cz + 0.08, 0.13, 0.014, 0.15);
    k.box('steelwork', cx - 0.1, 1.1, cz, 0.41, 0.02, 0.29);
    k.box('concreteDark', cx - 0.32, 0.92, cz, 0.12, 0.17, 0.24);
    const pitch = 0.72;
    const jib = 1.4;
    const on = (t: number, u: number, s: number): V => [cx + 0.06 + Math.cos(pitch) * t - Math.sin(pitch) * u, 1.0 + Math.sin(pitch) * t + Math.cos(pitch) * u, cz + s];
    const taper = (t: number) => 1 - 0.55 * (t / jib);
    for (const s of [-1, 1]) for (const u of [0, 1]) strut(k, p.jib, on(0, u * 0.1, s * 0.06), on(jib, u * 0.045, s * 0.027), 0.011, 0.008);
    for (let i = 0; i < 12; i++) {
      const [a, b] = [(i / 12) * jib, ((i + 1) / 12) * jib];
      for (const s of [-1, 1]) strut(k, p.jib, on(a, (i % 2) * 0.1 * taper(a), s * 0.06 * taper(a)), on(b, ((i + 1) % 2) * 0.1 * taper(b), s * 0.06 * taper(b)), 0.0055);
      strut(k, p.jib, on(a, 0.1 * taper(a), -0.06 * taper(a)), on(a, 0.1 * taper(a), 0.06 * taper(a)), 0.0055);
    }
    if (era >= 7) strut(k, 'glow', on(0.1, 0.12, 0), on(jib, 0.06, 0), 0.009);
    const tip = on(jib, 0, 0);
    for (const s of [-1, 1]) { strut(k, 'steelwork', [cx - 0.2, 1.1, cz + s * 0.08], [cx - 0.12, 1.5, cz], 0.012); strut(k, 'black', [cx - 0.12, 1.5, cz], on(jib * 0.94, 0.05, s * 0.02), 0.005); }
    strut(k, 'black', [cx - 0.12, 1.5, cz], [cx - 0.3, 1.1, cz], 0.005);
    k.box('black', tip[0], 0.62, cz, 0.008, tip[1] - 0.62, 0.008);
    k.box('hazard', tip[0], 0.6, cz, 0.05, 0.05, 0.03);
    // Its load: a crate net, a shipping box, a sealed pod.
    if (era === 5) { k.box('plank', tip[0], 0.42, cz, 0.24, 0.17, 0.24); for (const s of [-1, 1]) k.box('beam', tip[0] + s * 0.1, 0.415, cz, 0.03, 0.18, 0.25); }
    else { k.box(era === 6 ? 'boxRed' : 'ceramicDark', tip[0], 0.4, cz, 0.24, 0.2, 0.46); for (const s of [-0.225, 0.225]) k.box(era === 6 ? 'steelwork' : 'glow', tip[0], 0.395, cz + s, 0.25, 0.21, 0.02); }
    for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) strut(k, 'black', [tip[0], 0.6, cz], [tip[0] + a * 0.11, 0.59 - 0.01, cz + b * (era === 5 ? 0.11 : 0.2)], 0.0035);
    for (const [x, z, s, yaw, y] of [[0.72, 0.72, 0.18, 0.2, 0.15], [0.52, 0.76, 0.15, -0.3, 0.15], [0.62, 0.74, 0.14, 0.5, 0.33]]) {
      if (era < 7) crate(k, size / 2 + x, z, s, yaw, y);
      else { k.box('ceramicDark', size / 2 + x, y, z, s, s * 0.8, s, yaw); k.box('glow', size / 2 + x, y + s * 0.4, z, s * 1.01, 0.012, s * 1.01, yaw); }
    }
    for (const x of [0.25, reach - 0.2]) lampPost(k, era, size / 2 + x, w / 2 - 0.16, 0.7);
    strut(k, 'rope', [size / 2 + 0.05, 0.2, w / 2 - 0.1], [size / 2 + 0.24, 0.16, w / 2 + 0.2], 0.006);
    strut(k, 'rope', [size / 2 + reach - 0.05, 0.2, w / 2 - 0.1], [size / 2 + reach - 0.2, 0.2, w / 2 + 0.24], 0.006);
  }
  const g = k.build(era, team, teamColor);
  const moored = (style < 2 ? tender(era) : tug(era)).build(teamColor);
  moored.scale.setScalar(style < 2 ? 0.115 : 0.088);
  moored.rotation.y = Math.PI / 2;
  moored.position.set(size / 2 + reach * 0.62, 0.03, w / 2 + (style < 2 ? 0.27 : 0.3));
  g.add(moored);
  g.rotation.y = -side * (Math.PI / 2);
  return g;
}
