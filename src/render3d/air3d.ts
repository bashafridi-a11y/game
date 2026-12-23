import { BoxGeometry, Matrix4, type BufferGeometry, type Group } from 'three';
import type { Assets } from './assets';
import { Craft, loft, type Station, type V } from './craftKit';

/**
 * Every aircraft but the recon drones, built with `Craft` (craftKit.ts): biplane, war
 * airship, interceptor, arrowhead, helicopter and tilt-fan gunships, heavy bomber and night
 * wing. Metres, nose toward +Z, wheels at y = 0. Groups named `spin-x|y|z` turn (models3d.ts).
 */

const TAU = Math.PI * 2;

/** A tapered, twisted propeller blade standing on the hub along +Y. */
function blade(r: number, w: number, twist: number): BufferGeometry {
  const g = new BoxGeometry(w, r, 0.035, 1, 5, 1).translate(0, r / 2, 0);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const t = p.getY(i) / r;
    const k = Math.min(1, 0.45 + t * 1.6) * (t > 0.95 ? 0.55 : 1);
    const a = twist * (1.15 - t);
    const [x, z] = [p.getX(i) * k, p.getZ(i)];
    p.setXYZ(i, x * Math.cos(a) - z * Math.sin(a), p.getY(i), x * Math.sin(a) + z * Math.cos(a));
  }
  g.computeVertexNormals();
  return g;
}

function propeller(c: Craft, r: number, blades: number, wooden: boolean): void {
  c.turn(wooden ? 'brass' : 'greyDark', 0, 0, -0.06, [[0, 0], [0, r * 0.13], [0.12, r * 0.13], [0.26, r * 0.09], [0.36, 0]], 'z', 14);
  for (let i = 0; i < blades; i++) {
    const turn = new Matrix4().makeRotationZ((i / blades) * TAU);
    c.add(wooden ? 'woodDark' : 'dark', blade(r, r * 0.17, 0.9), 0, 0, 0.03, turn);
    c.add(wooden ? 'brass' : 'yellow', new BoxGeometry(r * 0.1, r * 0.09, 0.05).rotateY(0.15).translate(0, r * 0.93, 0), 0, 0, 0.03, turn);
  }
}

/** A finned bomb hanging nose-forward. */
function bomb(c: Craft, x: number, y: number, z: number, r: number): void {
  c.turn('oliveDark', x, y, z, [[-r * 2.6, r * 0.35], [-r * 1.2, r], [r * 1.0, r], [r * 1.8, r * 0.7], [r * 2.3, 0]], 'z', 14);
  c.turn('yellow', x, y, z, [[r * 0.9, r * 1.02], [r * 1.12, r * 1.02]], 'z', 14);
  for (const roll of [0.785, -0.785]) c.box('oliveDark', x, y, z - r * 2.5, r * 2.2, 0.03, r * 1.1, 0, 0, roll);
}

/** An air-to-air missile on its rail under a wing. */
function missile(c: Craft, x: number, y: number, z: number, len: number, r = 0.1): void {
  c.turn('white', x, y, z, [[-len / 2, 0], [-len / 2, r], [len * 0.36, r], [len * 0.45, r * 0.7], [len * 0.5, 0]], 'z', 12);
  c.turn('red', x, y, z, [[len * 0.2, r * 1.04], [len * 0.24, r * 1.04]], 'z', 12);
  c.turn('dark', x, y, z, [[len * 0.36, r * 1.01], [len * 0.451, r * 0.72]], 'z', 12);
  for (const roll of [0.785, -0.785]) {
    c.box('greyDark', x, y, z - len * 0.42, r * 5.5, 0.02, len * 0.12, 0, 0, roll);
    c.box('greyDark', x, y, z + len * 0.12, r * 4, 0.02, len * 0.07, 0, 0, roll);
  }
  c.box('greyDark', x, y + r * 1.9, z - len * 0.04, 0.09, r * 2.2, len * 0.5);
}

/** A jet nozzle of overlapping petals with the fire inside. */
function nozzle(c: Craft, x: number, y: number, z: number, r: number): void {
  c.turn('heat', x, y, z, [[-r * 1.5, r * 0.72], [-r * 0.7, r * 0.94], [0, r], [0.1, r * 1.03]], 'z', 22);
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * TAU;
    c.rod('gunmetal', [x + Math.cos(a) * r * 0.99, y + Math.sin(a) * r * 0.99, z - 0.04], [x + Math.cos(a) * r * 0.75, y + Math.sin(a) * r * 0.75, z - r * 1.48], r * 0.05, r * 0.03, 5);
  }
  c.turn('dark', x, y, z, [[-r * 0.45, r * 0.8], [-r * 1.49, r * 0.68]], 'z', 18);
  c.turn('burn', x, y, z, [[-r * 0.75, 0], [-r * 0.7, r * 0.62]], 'z', 16);
}

/** Industrial Era fighter: a wire-braced canvas biplane with a rotary engine. */
function biplane(): Group {
  const c = new Craft();
  // Rotary engine: finned cylinders inside a polished cowl open at the front.
  c.turn('steel', 0, 1.5, 0, [[1.95, 0.56], [2.55, 0.58], [2.78, 0.5], [2.78, 0.42], [2.5, 0.46], [2.2, 0.46], [2.2, 0]], 'z', 28);
  c.turn('gunmetal', 0, 1.5, 2.2, [[0, 0.16], [0.5, 0.14], [0.55, 0]], 'z', 14);
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * TAU;
    const [x, y] = [Math.cos(a), Math.sin(a)];
    c.rod('gunmetal', [x * 0.12, 1.5 + y * 0.12, 2.5], [x * 0.43, 1.5 + y * 0.43, 2.5], 0.075, 0.075, 8);
    for (const r of [0.24, 0.3, 0.36]) c.rod('steel', [x * r, 1.5 + y * r, 2.5], [x * (r + 0.02), 1.5 + y * (r + 0.02), 2.5], 0.1, 0.1, 8);
  }
  // Metal panels behind the cowl, then the fabric fuselage tapering to a knife edge.
  c.body('greyDark', [[1.96, 0.55, 0.56, 1.5], [1.2, 0.54, 0.6, 1.5, 2.5]]);
  c.body('canvasDark', [[1.2, 0.53, 0.59, 1.5, 2.5], [0.4, 0.52, 0.62, 1.51, 2.8], [-0.6, 0.45, 0.54, 1.54, 3], [-1.6, 0.33, 0.4, 1.6, 3], [-2.6, 0.19, 0.27, 1.67, 3], [-3.5, 0.04, 0.16, 1.76, 2.4]]);
  c.body('ownerCloth', [[-1.25, 0.385, 0.462, 1.578, 3], [-1.75, 0.322, 0.392, 1.61, 3]]);
  // Wings: the upper one ahead of the lower; ribs show through the fabric.
  for (const [y, z, span] of [[2.78, 1.8, 4.4], [1.12, 1.3, 4.0]]) {
    const st: Station[] = [[0, y, z, 1.4, 0.15], [span * 0.74, y + 0.12, z, 1.4, 0.15], [span * 0.94, y + 0.155, z - 0.1, 1.2, 0.12], [span, y + 0.16, z - 0.42, 0.65, 0.05]];
    c.wing('canvas', st);
    c.wing('ownerCloth', [[span * 0.76, y + 0.125, z + 0.012, 1.42, 0.18], [span * 0.95, y + 0.157, z - 0.1, 1.2, 0.15], [span * 1.01, y + 0.165, z - 0.42, 0.64, 0.07]]);
    for (let i = 1; i <= 9; i++) {
      const x = i * span * 0.079;
      c.seams([st[0], st[1]], [[x, 0.05], [x, 0.25], [x, 0.6], [x, 0.98]]);
    }
    c.seams(st, [[span * 0.5, 0.98], [span * 0.5, 0.74], [span * 0.92, 0.74]]);
    if (y > 2) c.emblem([st[0], st[1]], span * 0.5, 0.42, 0.46);
  }
  for (const s of [1, -1]) {
    // Interplane struts with their brass sockets, centre struts, crossed bracing wires.
    for (const x of [1.3, 3.0]) for (const z of [1.35, 0.45]) {
      c.rod('wood', [s * x, 1.2, z - 0.35], [s * x, 2.86, z + 0.15], 0.05);
      for (const [y, dz] of [[1.24, -0.34], [2.84, 0.14]]) c.ball('brass', s * x, y, z + dz, 0.065);
    }
    for (const z of [1.4, 0.55]) c.rod('wood', [s * 0.42, 1.95, z], [s * 0.62, 2.8, z + 0.05], 0.045);
    for (const z of [1.1, 0.3]) {
      c.rod('steel', [s * 1.3, 1.25, z], [s * 3.0, 2.85, z + 0.4], 0.014, 0.014, 4);
      c.rod('steel', [s * 3.0, 1.25, z], [s * 1.3, 2.85, z + 0.4], 0.014, 0.014, 4);
      c.rod('steel', [s * 0.5, 1.2, z], [s * 1.3, 2.85, z + 0.4], 0.014, 0.014, 4);
    }
    // Undercarriage: two V struts, a sprung axle, spoked wheels with canvas covers.
    c.rod('wood', [s * 0.38, 1.05, 1.75], [s * 0.85, 0.44, 1.45], 0.05);
    c.rod('wood', [s * 0.38, 1.05, 0.75], [s * 0.85, 0.44, 1.4], 0.05);
    c.turn('tyre', s * 0.98, 0.44, 1.42, [[-0.07, 0.34], [-0.05, 0.42], [0, 0.44], [0.05, 0.42], [0.07, 0.34]], 'x', 24);
    c.turn('canvas', s * 0.98, 0.44, 1.42, [[-0.1, 0], [-0.06, 0.35], [0.06, 0.35], [0.1, 0]], 'x', 20);
    c.turn('ownerCloth', s * 0.98, 0.44, 1.42, [[-0.115, 0], [-0.09, 0.15], [0.09, 0.15], [0.115, 0]], 'x', 16);
    // Twin guns on the decking with jackets and belts.
    c.turn('gunmetal', s * 0.17, 2.12, 0.62, [[0, 0], [0, 0.07], [0.42, 0.07], [0.42, 0.05], [1.12, 0.05], [1.12, 0.03], [1.32, 0.03], [1.32, 0]], 'z', 10);
    c.box('brass', s * 0.28, 2.06, 0.8, 0.12, 0.05, 0.12, 0, 0, s * -0.4);
    // Exhaust stub, footstep.
    c.rod('heat', [s * 0.5, 1.2, 1.9], [s * 0.62, 1.1, 1.0], 0.06, 0.07);
    // Tail wires.
    c.rod('steel', [s * 1.2, 1.84, -3.0], [s * 0.05, 2.5, -3.1], 0.011, 0.011, 4);
    c.rod('steel', [s * 0.5, 1.7, 0.2], [s * 0.9, 1.84, -2.95], 0.011, 0.011, 4);
  }
  c.rod('steel', [-0.98, 0.44, 1.42], [0.98, 0.44, 1.42], 0.04);
  // Cockpit: leather rim, pilot in helmet and goggles with a scarf, windscreen.
  c.ring('leather', 0, 2.07, 0.05, 0.31, 0.06, 'y', 18);
  c.ball('leather', 0, 2.3, 0.02, 0.16, 0.19, 0.17);
  c.box('brass', 0, 2.33, 0.17, 0.22, 0.07, 0.05);
  c.ring('ownerCloth', 0, 2.15, 0.0, 0.12, 0.05, 'y', 12);
  c.box('ownerCloth', 0.06, 2.2, -0.35, 0.1, 0.03, 0.6, -0.25);
  c.box('glass', 0, 2.27, 0.42, 0.42, 0.24, 0.02, 0.5);
  // Tail with a striped rudder and a skid.
  const tail: Station[] = [[0, 1.8, -2.45, 1.05, 0.08], [1.0, 1.8, -2.6, 0.95, 0.07], [1.45, 1.8, -2.85, 0.55, 0.04]];
  c.wing('canvas', tail);
  c.seams(tail, [[0.1, 0.55], [1.35, 0.55]]);
  c.fin('canvas', [[1.8, 0, -2.4, 0.6, 0.07], [2.35, 0, -2.75, 0.35, 0.05]]);
  c.fin('ownerCloth', [[1.72, 0, -2.95, 0.6, 0.08], [2.5, 0, -2.95, 0.75, 0.07], [2.85, 0, -3.15, 0.45, 0.04]]);
  c.rod('wood', [0, 1.6, -3.1], [0, 1.1, -3.45], 0.05, 0.035);
  c.spin('z', 0, 1.5, 2.86, (s) => propeller(s, 1.3, 2, true));
  return c.build();
}

/** Industrial Era bomber: a rigid war airship with a gondola, engine cars and a bomb rack. */
function airship(): Group {
  const c = new Craft();
  const R = 2.5;
  // Teardrop hull, blunt at the bow.
  const at = (z: number) => R * Math.min(1, Math.sin(Math.PI * Math.min(1, (0.03 + ((z + 9) / 18) * 0.97) ** 0.82)) ** 0.5);
  const cy = 5.3;
  const band = (p: 'silver' | 'ownerCloth' | 'grey', z0: number, z1: number, n: number, k = 1) => {
    const st: Array<[number, number, number, number]> = [];
    for (let i = 0; i <= n; i++) {
      const z = z0 + ((z1 - z0) * i) / n;
      st.push([z, at(z) * k, at(z) * k, cy]);
    }
    c.body(p, st, 32);
  };
  band('silver', 8.95, -8.95, 34);
  band('ownerCloth', 5.0, 3.6, 3, 1.006);
  band('ownerCloth', 3.3, 3.05, 1, 1.006);
  band('ownerCloth', 8.75, 7.7, 5, 1.008);
  // The frame under the skin: main hoops, lighter ones between, stringers.
  for (let z = -7.6; z <= 8.2; z += 0.79) c.ring('silver', 0, cy, z, at(z), Math.round((z + 7.6) / 0.79) % 2 ? 0.018 : 0.04, 'z', 40);
  for (let i = 0; i < 20; i++) {
    const a = (i / 20) * TAU + 0.16;
    for (let z = -7.6; z < 7.6; z += 1.58) c.rod('silver', [Math.cos(a) * at(z), cy + Math.sin(a) * at(z), z], [Math.cos(a) * at(z + 1.58), cy + Math.sin(a) * at(z + 1.58), z + 1.58], 0.022, 0.022, 4);
  }
  // Mooring cone and its ring at the bow, a walkway with rail along the top, valve hoods.
  c.turn('gunmetal', 0, cy, 8.55, [[0, 0.72], [0.28, 0.45], [0.5, 0.18], [0.75, 0.16], [0.75, 0]], 'z', 20);
  c.box('greyDark', 0, cy + R + 0.02, 0.8, 0.5, 0.05, 6.4);
  for (let i = 0; i < 9; i++) for (const s of [1, -1]) c.rod('steel', [s * 0.24, cy + R, -2.2 + i * 0.75], [s * 0.24, cy + R + 0.36, -2.2 + i * 0.75], 0.018, 0.018, 4);
  for (const s of [1, -1]) c.rod('steel', [s * 0.24, cy + R + 0.34, -2.2], [s * 0.24, cy + R + 0.34, 3.8], 0.018, 0.018, 4);
  for (const z of [-4.2, -3.2]) c.turn('greyDark', 0, cy + at(z) - 0.03, z, [[0, 0.3], [0.14, 0.26], [0.2, 0]], 'y', 14);
  // Tail planes with hinged control surfaces and bracing wires.
  const plane: Station[] = [[1.0, cy, -5.0, 2.9, 0.26], [3.4, cy, -6.3, 1.9, 0.14]];
  const flap: Station[] = [[1.2, cy, -7.85, 1.1, 0.12], [3.3, cy, -8.15, 0.9, 0.07]];
  c.wing('silver', plane);
  c.wing('ownerCloth', flap);
  for (const up of [1, -1]) {
    c.fin('silver', [[cy + up, 0, -5.0, 2.9, 0.26], [cy + up * 3.4, 0, -6.3, 1.9, 0.14]]);
    c.fin('ownerCloth', [[cy + up * 1.2, 0, -7.85, 1.1, 0.12], [cy + up * 3.3, 0, -8.15, 0.9, 0.07]]);
    for (const s of [1, -1]) c.rod('steel', [s * 2.6, cy, -6.8], [0, cy + up * 2.6, -6.8], 0.018, 0.018, 4);
  }
  // Gondola: planked hull, framed windows along both sides, a glazed bridge.
  c.body('woodDark', [[4.7, 0.3, 0.3, 2.05, 3], [4.3, 0.62, 0.5, 2.02, 4], [0.5, 0.66, 0.52, 2.02, 6], [0, 0.4, 0.4, 2.1, 4]], 28);
  c.box('wood', 0, 2.62, 2.3, 1.36, 0.14, 4.5);
  c.box('brass', 0, 1.98, 2.3, 1.36, 0.045, 4.1);
  for (const s of [1, -1]) for (let i = 0; i < 7; i++) {
    c.box('brass', s * 0.65, 2.28, 3.75 - i * 0.52, 0.05, 0.4, 0.4);
    c.box('lamp', s * 0.675, 2.28, 3.75 - i * 0.52, 0.03, 0.3, 0.3);
  }
  for (const x of [-0.32, 0, 0.32]) c.box('glass', x, 2.28, 4.52, 0.28, 0.36, 0.06, -0.35);
  c.rod('gunmetal', [0, 1.75, 4.4], [0, 1.6, 5.4], 0.05, 0.035);
  c.ball('gunmetal', 0, 1.76, 4.4, 0.2);
  for (const z of [0.6, 2.3, 4.0]) for (const s of [1, -1]) {
    c.rod('steel', [s * 0.55, 2.68, z], [s * 0.95, 3.15, z], 0.04, 0.04, 5);
    c.rod('steel', [s * 0.55, 2.68, z], [s * 0.7, 3.1, z - 0.8], 0.02, 0.02, 4);
  }
  // Bomb bay: two rows in an open rack.
  c.box('greyDark', 0, 2.72, -2.1, 1.3, 0.1, 3.5);
  for (const s of [1, -1]) {
    c.rod('steel', [s * 0.62, 2.42, -0.45], [s * 0.62, 2.42, -3.75], 0.035, 0.035, 5);
    for (let i = 0; i < 4; i++) {
      bomb(c, s * 0.32, 2.36, -0.95 - i * 0.82, 0.17);
      c.rod('steel', [s * 0.62, 2.42, -0.6 - i], [s * 0.62, 2.95, -0.6 - i], 0.025, 0.025, 4);
    }
  }
  // Engine cars on struts, radiators in front, pushers behind.
  for (const s of [1, -1]) for (const [z, y] of [[2.0, 4.1], [-3.2, 4.0]]) {
    c.body('greyDark', [[z + 0.95, 0.24, 0.26, y, 4], [z + 0.7, 0.38, 0.4, y, 4], [z - 0.6, 0.36, 0.38, y, 3], [z - 1.0, 0.14, 0.14, y]], 18, s * 3.15);
    for (let i = -2; i <= 2; i++) c.box('dark', s * 3.15 + i * 0.075, y, z + 0.955, 0.03, 0.36, 0.03);
    for (let i = 0; i < 3; i++) c.rod('heat', [s * 3.5, y + 0.2, z + 0.4 - i * 0.3], [s * 3.62, y + 0.38, z + 0.25 - i * 0.3], 0.045);
    for (const dz of [0.4, -0.4]) {
      c.rod('steel', [s * 3.0, y + 0.3, z + dz], [s * 2.15, y + 0.75, z + dz], 0.05);
      c.rod('steel', [s * 3.0, y - 0.1, z + dz], [s * 1.9, y - 0.25, z + dz], 0.045);
    }
    c.spin('z', s * 3.15, y, z - 1.12, (p) => propeller(p, 1.05, 3, true));
  }
  return c.build();
}

/** Modern Era fighter: a twin-tailed jet with swept wings and missiles. */
function interceptor(): Group {
  const c = new Craft();
  // Radome, spine and blended body.
  c.body('greyDark', [[8.4, 0.015, 0.015, 1.72], [7.7, 0.17, 0.17, 1.75], [6.9, 0.33, 0.34, 1.8]], 28);
  c.body('grey', [[6.9, 0.33, 0.34, 1.8], [5.8, 0.52, 0.55, 1.87], [4.6, 0.68, 0.74, 1.92, 2.2], [3.2, 0.76, 0.86, 1.95, 2.3], [1.4, 0.98, 0.76, 1.86, 2.8], [-2, 1.18, 0.62, 1.8, 3.4], [-5, 1.1, 0.5, 1.8, 3.4], [-6.0, 0.95, 0.4, 1.8, 3.4]], 32);
  c.body('grey', [[2.2, 0.2, 0.12, 2.68], [0.8, 0.34, 0.24, 2.46], [-3.5, 0.28, 0.2, 2.3], [-5.8, 0.08, 0.1, 2.16]], 16);
  c.rod('steel', [0, 1.72, 8.35], [0, 1.72, 9.0], 0.022, 0.01, 6);
  for (const s of [1, -1]) {
    // Raked intakes with a splitter plate standing off the body.
    c.slab('grey', [[3.1, 2.1], [2.5, 1.12], [-2.6, 1.2], [-5.6, 1.42], [-5.6, 2.12], [-2.6, 2.16]], 0.82, s * 1.14);
    c.slab('dark', [[3.12, 2.02], [2.62, 1.2], [2.3, 1.25], [2.3, 2.02]], 0.64, s * 1.15);
    c.box('greyLight', s * 0.7, 1.62, 2.75, 0.05, 0.95, 0.9);
    nozzle(c, s * 0.64, 1.78, -5.95, 0.46);
    c.box('dark', s * 1.0, 2.2, 1.35, 0.42, 0.02, 0.55);
    c.box('dark', s * 0.74, 2.32, 3.0, 0.03, 0.14, 0.5);
    c.box('greyLight', s * 0.5, 1.45, 5.95, 0.16, 0.03, 0.4, 0, 0, s * 0.8);
    // Formation strips and wing-tip rails.
    c.box('lamp', s * 0.665, 2.1, 4.9, 0.02, 0.05, 0.62);
  }
  // Framed bubble canopy over the pilot's seat.
  c.body('glass', [[5.75, 0.04, 0.03, 2.33], [5.3, 0.24, 0.22, 2.42], [4.5, 0.39, 0.42, 2.55], [3.5, 0.41, 0.48, 2.62], [2.6, 0.34, 0.34, 2.64], [1.8, 0.14, 0.12, 2.62]], 20);
  c.ring('greyDark', 0, 2.5, 5.02, 0.36, 0.028, 'z', 24);
  c.ring('greyDark', 0, 2.56, 3.0, 0.435, 0.03, 'z', 24);
  c.box('dark', 0, 2.62, 3.55, 0.3, 0.5, 0.14);
  // Swept wings with leading-edge extensions, flaps, tip rails.
  const w: Station[] = [[0.7, 1.92, 4.4, 5.8, 0.12], [1.55, 1.92, 1.8, 5.5, 0.2], [4.5, 1.86, -1.5, 2.3, 0.11], [5.1, 1.845, -2.17, 1.55, 0.08]];
  c.wing('grey', w);
  c.wing('owner', [[4.52, 1.86, -1.51, 2.3, 0.135], [5.12, 1.845, -2.17, 1.56, 0.1]]);
  c.seams(w, [[1.6, 0.78], [4.4, 0.72]], [[3.1, 0.75], [3.1, 0.99]], [[1.7, 0.09], [4.4, 0.12]]);
  c.emblem(w, 3.0, 0.42, 0.52);
  c.stripe('owner', w, 3.78, 4.12);
  const st: Station[] = [[1.1, 1.74, -4.2, 2.3, 0.13], [3.3, 1.68, -6.0, 1.25, 0.07]];
  c.wing('grey', st);
  c.fin('grey', [[2.0, 1.05, -2.5, 3.0, 0.15], [3.7, 1.42, -4.2, 1.8, 0.1]], true);
  c.fin('owner', [[3.7, 1.42, -4.2, 1.8, 0.11], [4.4, 1.57, -4.9, 1.2, 0.07]], true);
  for (const s of [1, -1]) {
    c.fin('greyDark', [[2.2, s * 1.1, -4.72, 0.75, 0.16], [3.65, s * 1.42, -5.55, 0.46, 0.12]]);
    c.rod('greyDark', [s * 5.16, 1.84, -3.9], [s * 5.16, 1.84, -1.5], 0.05, 0.05, 6);
    missile(c, s * 5.24, 1.82, -2.0, 2.6, 0.075);
    missile(c, s * 3.5, 1.42, -1.0, 3.1);
    // Fuel tank inboard.
    c.turn('greyLight', s * 2.3, 1.28, -0.2, [[-2.3, 0], [-1.5, 0.24], [0.9, 0.3], [2.0, 0.17], [2.6, 0]], 'z', 18);
    c.box('greyDark', s * 2.3, 1.62, -0.7, 0.1, 0.34, 1.6);
  }
  return c.build();
}

/** Nuclear Era fighter: a faceted dart that rides on glowing thrust. */
function arrowhead(): Group {
  const c = new Craft();
  c.body('night', [[7.4, 0.02, 0.015, 1.5, 1.5], [5.6, 0.42, 0.26, 1.52, 1.4], [3.6, 0.85, 0.5, 1.56, 1.4], [0.4, 1.5, 0.74, 1.6, 1.5], [-3.2, 1.75, 0.58, 1.6, 1.7], [-4.9, 1.4, 0.3, 1.6, 2.4]], 20);
  const w: Station[] = [[0.5, 1.56, 4.6, 8.3, 0.28], [2.4, 1.5, 0.9, 5.4, 0.24], [4.5, 1.36, -2.6, 2.6, 0.1]];
  c.wing('night', w);
  c.wing('owner', [[4.35, 1.37, -2.34, 2.8, 0.13], [4.95, 1.3, -3.6, 1.7, 0.06]]);
  c.seams(w, [[1.6, 0.86], [4.2, 0.8]], [[2.9, 0.84], [2.9, 0.99]], [[1.2, 0.08], [4.3, 0.1]]);
  c.emblem(w, 2.9, 0.5, 0.5);
  c.stripe('owner', w, 3.65, 3.98);
  // Dorsal plates laid over the hull, a notched spine, heat grilles.
  c.slab('nightDark', [[0.9, 2.28], [-3.4, 2.1], [-3.8, 2.16], [-2.2, 2.42], [0.2, 2.44]], 0.56);
  for (const s of [1, -1]) {
    c.slab('nightDark', [[-0.4, 2.02], [-3.6, 1.92], [-3.8, 1.98], [-2.6, 2.14], [-0.9, 2.16]], 0.7, s * 1.02);
    for (let i = 0; i < 6; i++) c.box('dark', s * 1.02, 2.15, -1.2 - i * 0.24, 0.5, 0.03, 0.09);
    // Chined intakes with a glowing throat.
    c.slab('night', [[2.3, 1.78], [1.7, 1.18], [-1.6, 1.08], [-1.6, 1.8]], 0.62, s * 1.18);
    c.slab('dark', [[2.32, 1.72], [1.82, 1.24], [1.5, 1.24], [1.5, 1.72]], 0.46, s * 1.19);
    c.rod('glow', [s * 0.95, 1.77, 2.6], [s * 2.45, 1.63, -0.1], 0.028, 0.028, 5);
    c.rod('glow', [s * 2.45, 1.63, -0.1], [s * 4.2, 1.45, -2.9], 0.02, 0.02, 5);
    // Beam cannon: collared barrel with three glowing coils.
    c.turn('gunmetal', s * 1.62, 1.12, 0, [[-0.6, 0], [-0.4, 0.17], [1.1, 0.17], [1.2, 0.1], [3.3, 0.075], [3.3, 0.11], [3.55, 0.11], [3.55, 0]], 'z', 14);
    for (let i = 0; i < 3; i++) c.ring('glow', s * 1.62, 1.12, 1.6 + i * 0.5, 0.1, 0.025, 'z', 16);
    c.box('nightDark', s * 1.62, 1.34, 0.4, 0.14, 0.4, 1.4);
  }
  // Faceted canopy with a frame.
  c.body('glass', [[4.8, 0.03, 0.02, 1.92, 1.6], [3.9, 0.32, 0.22, 2.0, 1.6], [2.6, 0.4, 0.34, 2.12, 1.6], [1.2, 0.26, 0.2, 2.26, 1.6], [0.5, 0.05, 0.05, 2.3, 1.6]], 12);
  c.slab('nightDark', [[2.42, 2.0], [2.36, 2.52], [2.2, 2.5], [2.28, 2.0]], 0.1);
  c.fin('night', [[1.8, 1.35, -1.9, 2.9, 0.16], [3.2, 2.05, -3.9, 1.4, 0.09]], true);
  c.fin('owner', [[3.2, 2.05, -3.9, 1.4, 0.1], [3.6, 2.25, -4.45, 0.95, 0.05]], true);
  // Slotted exhaust between two paddles.
  c.box('gunmetal', 0, 1.86, -4.9, 2.7, 0.07, 0.8, 0.12);
  c.box('gunmetal', 0, 1.33, -4.9, 2.7, 0.07, 0.8, -0.12);
  c.box('glow', 0, 1.6, -4.92, 2.4, 0.34, 0.06);
  for (let i = -3; i <= 3; i++) c.box('gunmetal', i * 0.34, 1.6, -5.0, 0.045, 0.46, 0.3);
  return c.build();
}

/** Modern Era gunship: an attack helicopter with stub wings, rocket pods and a chin gun. */
function helicopter(): Group {
  const c = new Craft();
  c.body('olive', [[5.7, 0.12, 0.16, 1.72], [5.3, 0.34, 0.36, 1.74, 2.4], [4.4, 0.56, 0.58, 1.8, 3], [3.0, 0.66, 0.78, 1.92, 3.4], [1.0, 0.76, 0.92, 2.08, 3.6], [-1.4, 0.7, 0.8, 2.25, 3.4], [-2.8, 0.38, 0.42, 2.52, 2.8], [-5.0, 0.24, 0.29, 2.72], [-7.0, 0.16, 0.22, 2.92]], 30);
  // Stepped tandem cockpit: flat panes in a frame, crew seats inside.
  c.slab('glass', [[4.7, 2.2], [4.1, 2.72], [3.25, 2.84], [3.1, 2.2]], 0.86, 0, { y: 2.5, by: 0.1 });
  c.slab('glass', [[3.05, 2.5], [2.65, 3.18], [1.6, 3.3], [1.25, 2.7]], 0.94, 0, { y: 2.9, by: 0.1 });
  for (const s of [1, -1]) {
    c.rod('oliveDark', [s * 0.44, 2.22, 4.72], [s * 0.34, 2.74, 4.12], 0.035);
    c.rod('oliveDark', [s * 0.34, 2.74, 4.12], [s * 0.34, 2.86, 3.22], 0.035);
    c.rod('oliveDark', [s * 0.44, 2.22, 3.7], [s * 0.34, 2.8, 3.66], 0.03);
    c.rod('oliveDark', [s * 0.47, 2.52, 3.06], [s * 0.38, 3.2, 2.66], 0.035);
    c.rod('oliveDark', [s * 0.38, 3.2, 2.66], [s * 0.38, 3.32, 1.58], 0.035);
    c.rod('oliveDark', [s * 0.47, 2.6, 2.2], [s * 0.38, 3.26, 2.12], 0.03);
  }
  c.box('oliveDark', 0, 2.75, 4.11, 0.7, 0.05, 0.05);
  c.box('oliveDark', 0, 3.2, 2.65, 0.78, 0.05, 0.05);
  // Engine deck, gearbox fairing, mast.
  c.body('oliveDark', [[1.7, 0.2, 0.16, 3.1, 3], [0.8, 0.44, 0.42, 3.2, 3], [-1.0, 0.4, 0.38, 3.1, 3], [-2.6, 0.1, 0.1, 2.9]], 20);
  for (const s of [1, -1]) {
    c.turn('olive', s * 0.72, 3.05, 0, [[-1.4, 0.24], [-1.1, 0.34], [0.9, 0.38], [1.25, 0.34], [1.25, 0.27], [1.0, 0.24], [1.0, 0]], 'z', 20);
    c.turn('owner', s * 0.72, 3.05, 0, [[-0.75, 0.352], [-0.2, 0.366]], 'z', 20);
    c.turn('steel', s * 0.72, 3.05, 1.0, [[0, 0.2], [0.42, 0]], 'z', 14);
    c.rod('heat', [s * 0.74, 3.05, -1.3], [s * 1.0, 3.2, -1.95], 0.24, 0.26, 16);
    c.rod('dark', [s * 0.98, 3.19, -1.9], [s * 1.005, 3.203, -1.965], 0.21, 0.21, 14);
    // Stub wing: launcher with seven tubes, a rack of anti-tank rockets, tip light.
    if (s > 0) c.wing('olive', [[0.6, 2.05, 0.75, 1.15, 0.2], [2.55, 1.98, 0.6, 0.9, 0.14]]);
    c.box('owner', s * 2.55, 1.985, 0.15, 0.3, 0.2, 1.05);
    c.box('oliveDark', s * 1.45, 1.86, 0.2, 0.12, 0.24, 0.8);
    c.turn('greyDark', s * 1.45, 1.52, 0.2, [[-0.85, 0.2], [-0.7, 0.29], [0.85, 0.29], [0.95, 0.25], [0.95, 0]], 'z', 18);
    for (let i = 0; i < 7; i++) {
      const [px, py] = i ? [Math.cos(i * 1.047) * 0.165, Math.sin(i * 1.047) * 0.165] : [0, 0];
      c.turn('dark', s * 1.45 + px, 1.52 + py, 1.155, [[0, 0.066], [0.006, 0]], 'z', 10);
    }
    for (const dx of [-0.13, 0.13]) for (const y of [1.44, 1.72]) c.turn('olive', s * 2.2 + dx, y, 0.2, [[-0.75, 0], [-0.75, 0.095], [0.75, 0.095], [0.78, 0.05], [0.78, 0]], 'z', 12);
    c.box('oliveDark', s * 2.2, 1.85, 0.2, 0.34, 0.1, 0.7);
    // Wheels on trailing struts.
    c.rod('oliveDark', [s * 0.62, 1.45, 2.3], [s * 1.0, 0.4, 1.9], 0.085);
    c.rod('steel', [s * 0.66, 1.7, 1.7], [s * 0.98, 0.5, 1.88], 0.05);
    c.wheel(s * 1.1, 0.36, 1.9, 0.36, 0.2, s);
    // Side armour, door step, aerial.
    c.box('oliveDark', s * 0.74, 2.0, 1.6, 0.06, 0.6, 0.9);
    c.box('yellow', s * 0.31, 2.72, -4.4, 0.02, 0.07, 1.3, 0.08);
  }
  c.body('owner', [[-3.3, 0.345, 0.385, 2.575, 2.4], [-3.95, 0.305, 0.345, 2.63, 2.2]], 24);
  c.rod('oliveDark', [0, 2.75, -6.2], [0, 1.75, -6.6], 0.055);
  c.wheel(0, 1.6, -6.65, 0.22, 0.13, 1);
  // Chin: sensor ball with two eyes, and the gun in its cradle with a feed chute.
  c.ball('greyDark', 0, 1.5, 5.45, 0.24);
  for (const s of [1, -1]) c.ball('glass', s * 0.1, 1.52, 5.64, 0.07);
  c.turn('oliveDark', 0, 0.98, 3.9, [[0, 0.24], [0.28, 0.3]], 'y', 16);
  c.box('gunmetal', 0, 0.95, 4.0, 0.22, 0.2, 0.7);
  c.turn('gunmetal', 0, 0.93, 4.3, [[0, 0.11], [0.5, 0.1], [0.5, 0.065], [1.6, 0.055], [1.6, 0.09], [1.8, 0.09], [1.8, 0]], 'z', 10);
  // Swept fin, tailplane, guarded tail rotor.
  c.fin('olive', [[2.75, 0, -5.9, 1.5, 0.2], [4.5, 0, -6.9, 0.85, 0.12]]);
  c.fin('owner', [[3.9, 0, -6.52, 1.1, 0.19], [4.55, 0, -6.9, 0.85, 0.14]]);
  c.wing('olive', [[0.1, 2.95, -5.5, 0.8, 0.1], [1.45, 2.95, -5.7, 0.6, 0.07]]);
  c.rod('gunmetal', [0, 4.0, -7.2], [0.36, 4.0, -7.2], 0.09);
  c.turn('gunmetal', 0, 3.4, 0, [[0, 0.34], [0.12, 0.3], [0.2, 0.13], [0.72, 0.11]], 'y', 16);
  c.spin('y', 0, 4.12, 0, (r) => {
    r.turn('gunmetal', 0, -0.12, 0, [[0, 0.24], [0.08, 0.3], [0.2, 0.3], [0.32, 0.12], [0.32, 0]], 'y', 18);
    for (let i = 0; i < 5; i++) {
      const turn = new Matrix4().makeRotationY((i / 5) * TAU);
      r.add('gunmetal', new BoxGeometry(0.85, 0.09, 0.14).translate(0.62, 0, 0), 0, 0, 0, turn);
      r.add('dark', new BoxGeometry(4.4, 0.045, 0.34).rotateX(0.1).translate(3.2, 0, 0), 0, 0, 0, turn);
      r.add('yellow', new BoxGeometry(0.25, 0.05, 0.345).rotateX(0.1).translate(5.3, 0, 0), 0, 0, 0, turn);
    }
  });
  c.spin('x', 0.42, 4.0, -7.2, (r) => {
    r.turn('gunmetal', -0.05, 0, 0, [[0, 0.1], [0.12, 0.08], [0.12, 0]], 'x', 12);
    for (let i = 0; i < 4; i++) {
      const turn = new Matrix4().makeRotationX((i * Math.PI) / 2);
      r.add('dark', new BoxGeometry(0.035, 0.95, 0.17).translate(0, 0.5, 0), 0, 0, 0, turn);
      r.add('yellow', new BoxGeometry(0.04, 0.12, 0.175).translate(0, 0.9, 0), 0, 0, 0, turn);
    }
  });
  return c.build();
}

/** Nuclear Era gunship: an armoured hull slung between four ducted fans. */
function tiltFan(): Group {
  const c = new Craft();
  c.body('ceramic', [[4.8, 0.16, 0.1, 1.55, 3], [4.2, 0.55, 0.32, 1.62, 3], [3.0, 0.9, 0.6, 1.78, 3.6], [1.2, 1.12, 0.84, 1.92, 4], [-2.2, 1.06, 0.8, 1.97, 4], [-3.6, 0.74, 0.5, 2.1, 3.4], [-4.3, 0.46, 0.28, 2.2, 3]], 32);
  c.body('greyDark', [[3.5, 0.42, 0.2, 1.22, 4], [0.6, 0.84, 0.36, 1.1, 5], [-2.6, 0.72, 0.32, 1.2, 5], [-3.4, 0.4, 0.2, 1.45, 4]], 20);
  // Wrap-round canopy with frames.
  c.slab('glass', [[4.35, 1.86], [3.2, 2.52], [1.7, 2.82], [1.05, 2.72], [1.2, 2.1]], 1.28, 0, { y: 2.3, by: 0.2 });
  for (const s of [1, -1]) {
    c.rod('nightDark', [s * 0.62, 1.9, 4.28], [s * 0.45, 2.54, 3.2], 0.035);
    c.rod('nightDark', [s * 0.45, 2.54, 3.2], [s * 0.45, 2.84, 1.7], 0.035);
    c.rod('nightDark', [s * 0.64, 2.12, 2.7], [s * 0.46, 2.64, 2.6], 0.03);
  }
  c.box('nightDark', 0, 2.55, 3.2, 0.9, 0.04, 0.06);
  // Dorsal intake, armour plates, sensor mast.
  c.slab('greyDark', [[0.8, 2.7], [0.5, 3.0], [-1.9, 2.98], [-2.7, 2.62]], 0.86);
  c.box('dark', 0, 2.86, 0.72, 0.66, 0.2, 0.06, -0.5);
  for (let i = 0; i < 5; i++) c.box('dark', 0, 3.0, -0.5 - i * 0.28, 0.6, 0.03, 0.12);
  for (const s of [1, -1]) {
    c.box('owner', s * 0.86, 2.62, -0.6, 0.36, 0.05, 2.4, 0, 0, s * -0.5);
    c.box('ceramic', s * 1.12, 1.95, -0.1, 0.1, 0.62, 1.1);
    c.rod('glow', [s * 1.185, 1.95, 0.45], [s * 1.185, 1.95, -0.65], 0.022, 0.022, 5);
    c.turn('heat', s * 0.42, 2.12, -4.2, [[-0.5, 0.2], [0, 0.27]], 'z', 16);
    c.turn('glow', s * 0.42, 2.12, -4.45, [[0, 0], [0.03, 0.17]], 'z', 14);
  }
  c.fin('ceramic', [[2.3, 0.6, -2.4, 1.7, 0.16], [3.2, 0.86, -3.2, 1.2, 0.1]], true);
  c.fin('owner', [[3.2, 0.86, -3.2, 1.2, 0.11], [3.75, 1.0, -3.7, 0.8, 0.06]], true);
  for (const s of [1, -1]) for (const [z, r] of [[2.15, 1.08], [-2.05, 1.28]]) {
    const x = s * (1.42 + r);
    // Pylon with hydraulic links, a thick duct with lip and light, stators under the fan.
    c.box('greyDark', s * 1.36, 2.05, z, 0.95, 0.3, 0.7);
    for (const dz of [0.28, -0.28]) c.rod('steel', [s * 0.95, 2.35, z + dz], [s * 1.65, 2.18, z + dz], 0.045);
    c.turn('ceramic', x, 2.05, z, [[-0.34, r * 0.9], [-0.34, r * 0.97], [0.1, r * 1.06], [0.3, r * 1.05], [0.38, r * 0.99], [0.3, r * 0.93], [-0.34, r * 0.9]], 'y', 32);
    c.turn('owner', x, 2.05, z, [[0.13, r * 1.065], [0.27, r * 1.06]], 'y', 32);
    c.ring('glow', x, 1.72, z, r * 0.93, 0.028, 'y', 32);
    for (let i = 0; i < 3; i++) c.box('greyDark', x, 1.82, z, r * 1.84, 0.13, 0.05, 0, (i / 3) * Math.PI);
    c.turn('greyDark', x, 1.75, z, [[0, 0], [0.04, 0.16], [0.36, 0.2]], 'y', 16);
    c.spin('y', x, 2.16, z, (f) => {
      f.turn('greyDark', 0, -0.04, 0, [[0, 0.22], [0.12, 0.2], [0.26, 0.08], [0.28, 0]], 'y', 16);
      for (let i = 0; i < 9; i++) f.add('dark', blade(r * 0.9, 0.26, 0.8).rotateX(Math.PI / 2), 0, 0.02, 0, new Matrix4().makeRotationY((i / 9) * TAU));
    });
  }
  // Twin beam cannon in a chin turret.
  c.turn('greyDark', 0, 0.78, 2.5, [[0, 0.3], [0.12, 0.42], [0.36, 0.46]], 'y', 20);
  for (const s of [1, -1]) {
    c.turn('gunmetal', s * 0.3, 0.92, 2.2, [[0, 0], [0, 0.16], [0.9, 0.16], [1.0, 0.09], [2.7, 0.075], [2.7, 0.12], [2.95, 0.12], [2.95, 0]], 'z', 14);
    for (let i = 0; i < 4; i++) c.ring('glow', s * 0.3, 0.92, 3.4 + i * 0.36, 0.1, 0.024, 'z', 16);
    // Rocket boxes under the body.
    c.box('greyDark', s * 0.95, 1.12, -0.3, 0.44, 0.36, 1.5);
    for (let i = 0; i < 4; i++) c.turn('dark', s * (0.85 + (i % 2) * 0.2), 1.04 + Math.floor(i / 2) * 0.17, 0.455, [[0, 0.065], [0.006, 0]], 'z', 10);
  }
  return c.build();
}

/** Modern Era heavy bomber: four podded jets under long swept wings, the belly full of bombs. */
function heavyBomber(): Group {
  const c = new Craft();
  c.body('greyDark', [[11.2, 0.03, 0.03, 2.35], [10.6, 0.42, 0.42, 2.45], [9.9, 0.7, 0.72, 2.55]], 28);
  c.body('grey', [[9.9, 0.7, 0.72, 2.55], [8.6, 0.92, 1.0, 2.7, 2.2], [6, 1.0, 1.14, 2.75, 2.4], [-3, 1.0, 1.12, 2.75, 2.4], [-7, 0.72, 0.8, 2.95, 2.2], [-10, 0.34, 0.42, 3.2], [-11.2, 0.16, 0.22, 3.3]], 32);
  // Cockpit glazing, spine, tail gun.
  for (let i = -2; i <= 2; i++) c.box('glass', i * 0.27, 3.38 - Math.abs(i) * 0.09, 9.0, 0.24, 0.03, 0.72, -0.6, i * 0.12, -i * 0.3);
  for (const s of [1, -1]) c.box('glass', s * 0.83, 3.12, 8.45, 0.03, 0.26, 0.6, 0, 0, s * 0.45);
  c.body('greyDark', [[7.4, 0.12, 0.08, 3.8], [6.4, 0.26, 0.2, 3.88], [-4.5, 0.22, 0.16, 3.82], [-6, 0.06, 0.06, 3.7]], 14);
  c.ball('greyDark', 0, 3.3, -11.2, 0.26);
  for (const s of [1, -1]) c.rod('gunmetal', [s * 0.09, 3.3, -11.3], [s * 0.09, 3.3, -12.1], 0.035);
  // Wings: slender and swept, with flaps, spoilers and a fence.
  const w: Station[] = [[0.7, 3.05, 4.6, 4.8, 0.5], [3.2, 3.1, 2.5, 3.6, 0.34], [9.0, 3.3, -2.4, 1.9, 0.16], [10.0, 3.34, -3.3, 1.2, 0.09]];
  c.wing('grey', w);
  c.wing('owner', [[8.7, 3.29, -2.13, 2.0, 0.2], [10.02, 3.34, -3.3, 1.2, 0.11]]);
  c.seams(w, [[1.1, 0.72], [3.2, 0.72], [8.6, 0.7]], [[3.2, 0.72], [3.2, 0.99]], [[5.9, 0.71], [5.9, 0.99]], [[1.1, 0.1], [3.2, 0.1], [8.6, 0.12]]);
  c.emblem([w[1], w[2]], 6.6, 0.42, 0.62);
  c.stripe('owner', w, 7.5, 7.95);
  for (const s of [1, -1]) {
    for (const [x, y, z] of [[3.6, 2.25, 2.9], [6.3, 2.45, 0.6]]) {
      // Engine pod: lipped intake, fan, bypass and hot core.
      c.turn('greyLight', s * x, y, z, [[-1.5, 0.34], [-0.4, 0.52], [1.2, 0.55], [1.5, 0.47], [1.4, 0.4], [0.9, 0.4]], 'z', 24);
      c.turn('dark', s * x, y, z + 0.9, [[0, 0.41], [0.02, 0]], 'z', 20);
      c.turn('steel', s * x, y, z + 0.9, [[0.02, 0.16], [0.4, 0]], 'z', 14);
      c.turn('owner', s * x, y, z, [[0.7, 0.553], [1.0, 0.557]], 'z', 24);
      c.turn('heat', s * x, y, z, [[-2.1, 0.12], [-2.0, 0.22], [-1.3, 0.3]], 'z', 16);
      c.slab('grey', [[z + 0.7, y + 0.5], [z - 1.4, y + 0.36], [z - 2.0, y + 0.85], [z - 0.2, y + 0.9]], 0.14, s * x);
    }
    c.box('greyLight', s * 0.84, 2.0, 1.4, 0.05, 0.6, 6.4, 0, 0, s * 0.62);
  }
  // Bombs show between the open bay doors.
  c.box('dark', 0, 1.7, 1.4, 1.0, 0.1, 6.0);
  for (let i = 0; i < 5; i++) for (const s of [1, -1]) bomb(c, s * 0.27, 1.58, 3.6 - i * 1.15, 0.2);
  // Tail.
  const t: Station[] = [[0.2, 3.35, -8.4, 2.4, 0.18], [3.7, 3.45, -10.2, 1.2, 0.08]];
  c.wing('grey', t);
  c.seams(t, [[0.5, 0.66], [3.5, 0.62]]);
  c.fin('grey', [[3.4, 0, -6.8, 4.0, 0.26], [6.0, 0, -9.0, 2.2, 0.14]]);
  c.fin('owner', [[5.2, 0, -8.32, 2.75, 0.2], [6.4, 0, -9.35, 1.95, 0.12]]);
  c.fin('greyDark', [[3.7, 0, -9.95, 0.85, 0.24], [5.15, 0, -10.6, 0.6, 0.18]]);
  return c.build();
}

/** Nuclear Era bomber: a dark flying wing with a sawtooth trailing edge. */
function nightWing(): Group {
  const c = new Craft();
  // Planform: leading edge swept straight back, trailing edge in zigzags. The skin swells toward the middle.
  const edge: Array<[number, number, number]> = [[0, 6.2, -4.6], [1.5, 4.95, -3.1], [3.0, 3.7, -4.6], [4.6, 2.35, -3.0], [6.4, 0.85, -4.55], [8.2, -0.65, -2.85], [9.6, -1.82, -3.3], [10.2, -2.35, -2.75]];
  const lines: V[][] = [];
  for (const s of [-1, 1]) for (const e of s < 0 ? [...edge].reverse() : edge.slice(1)) {
    const [x, nose, tail] = e;
    const thick = 0.1 + 1.0 * Math.max(0, 1 - x / 8.2) ** 1.5;
    const y = 1.7 + x * 0.02;
    const ring: V[] = [];
    // Upper skin from the nose back, then the flatter underside forward again.
    for (const [u, h] of [[0, 0], [0.05, 0.34], [0.16, 0.7], [0.34, 1], [0.58, 0.86], [0.82, 0.4], [1, 0.03], [0.82, -0.18], [0.5, -0.4], [0.2, -0.36], [0.05, -0.18]]) ring.push([s * x, y + h * thick, nose - u * (nose - tail)]);
    lines.push(ring);
  }
  c.add('night', loft(lines));
  // Cockpit windows wrap round the hump, intakes either side, exhaust troughs behind.
  c.body('nightDark', [[4.4, 0.2, 0.1, 2.0, 2], [3.3, 0.72, 0.42, 2.25, 2.2], [1.4, 0.95, 0.56, 2.5, 2.4], [-1.4, 0.7, 0.4, 2.45, 2.4], [-3.0, 0.12, 0.08, 2.15]], 24);
  for (const s of [1, -1]) {
    c.box('glass', s * 0.24, 2.62, 3.05, 0.42, 0.03, 0.55, -0.55, s * 0.25, s * -0.15);
    c.box('glass', s * 0.62, 2.52, 2.6, 0.03, 0.26, 0.6, 0, s * 0.25, s * 0.8);
    c.slab('nightDark', [[2.0, 2.24], [1.5, 2.72], [-0.6, 2.66], [-1.8, 2.28]], 1.1, s * 2.0, { y: 2.5, by: 0.18 });
    for (let i = 0; i < 4; i++) c.box('dark', s * (1.63 + i * 0.25), 2.46, 1.79, 0.18, 0.3, 0.05, -0.8);
    c.box('heat', s * 2.0, 2.18, -2.35, 0.9, 0.05, 1.3, -0.12);
    c.box('glow', s * 2.0, 2.27, -1.82, 0.72, 0.07, 0.05);
    c.box('greyDark', s * 0.55, 1.28, 0.2, 0.9, 0.05, 3.2);
    c.rod('glow', [s * 1.6, 2.02, 4.35], [s * 1.95, 1.97, 4.05], 0.022, 0.022, 5);
    // Owner's tips and chevrons; elevons.
    if (s > 0) c.wing('owner', [[8.7, 1.875, -1.02, 2.0, 0.34], [9.6, 1.89, -1.78, 1.56, 0.3], [10.24, 1.905, -2.32, 0.48, 0.24]]);
    for (const [x0, x1, z] of [[3.35, 4.55, -3.05], [6.7, 8.0, -2.7]]) c.box('nightDark', s * ((x0 + x1) / 2), 1.86, z - 0.2, x1 - x0, 0.03, 0.9, -0.05, s * -0.76);
  }
  c.box('owner', 0, 3.04, 0.2, 0.34, 0.04, 1.5, 0.02);
  return c.build();
}

/** Register the aircraft as named models. */
export function registerAir(assets: Assets): void {
  assets.register('proc/biplane', biplane());
  assets.register('proc/airship', airship());
  assets.register('proc/interceptor', interceptor());
  assets.register('proc/arrowhead', arrowhead());
  assets.register('proc/helicopter', helicopter());
  assets.register('proc/tiltfan', tiltFan());
  assets.register('proc/heavybomber', heavyBomber());
  assets.register('proc/nightwing', nightWing());
}
