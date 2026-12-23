import type { Group } from 'three';
import { headlamp, jerrycan, trackedHull } from './arms3d';
import type { Assets } from './assets';
import type { Works } from './castle3d';
import { Craft, type Paint } from './craftKit';
import { CONCRETE, DARK, type Kit } from './fortKit';

/**
 * Rocket and missile launchers: the salvo truck and the long-range missile truck
 * (registered as `proc/*` models), and the rocket post, rocket tower and missile
 * site with the launchers that turn on them. Built with `Craft` (metres, front
 * toward +Z) and, for the masonry, `Kit` (tiles). Parts named `turret` swing
 * toward the target; `missile` is gone until the launcher has reloaded (action.ts).
 */

const TAU = Math.PI * 2;

/** The long-range missile along +Z, tail at the origin: a thick body, long strakes, clipped fins. */
function longMissile(c: Craft, len: number, r: number, late: boolean): void {
  const skin: Paint = late ? 'ceramic' : 'greyLight';
  c.turn('dark', 0, 0, 0, [[0.05, 0], [0, r * 0.72]], 'z', 20);
  c.turn('gunmetal', 0, 0, 0, [[0, r * 0.72], [0, r * 0.94], [len * 0.05, r]], 'z', 24);
  c.turn(skin, 0, 0, 0, [[len * 0.05, r], [len * 0.7, r]], 'z', 24);
  c.turn('owner', 0, 0, 0, [[len * 0.56, r * 1.02], [len * 0.64, r * 1.02]], 'z', 24);
  for (const k of [0.24, 0.42, 0.7]) c.turn('greyDark', 0, 0, 0, [[len * k, r * 1.025], [len * k + 0.05, r * 1.025]], 'z', 24);
  // A blunt two-step nose, dark where the seeker sits.
  c.turn(skin, 0, 0, 0, [[len * 0.7, r], [len * 0.8, r * 0.86], [len * 0.87, r * 0.62]], 'z', 24);
  c.turn(late ? 'glow' : 'yellow', 0, 0, 0, [[len * 0.87, r * 0.64], [len * 0.885, r * 0.62]], 'z', 20);
  c.turn('nightDark', 0, 0, 0, [[len * 0.885, r * 0.58], [len * 0.95, r * 0.34], [len * 0.99, r * 0.12], [len, 0]], 'z', 20);
  for (let i = 0; i < 4; i++) {
    c.within(0, 0, 0, { roll: i * (Math.PI / 2) + Math.PI / 4 }, () => {
      c.fin('greyDark', [[r * 0.92, 0, len * 0.19, len * 0.17, 0.05], [r * 2.1, 0, len * 0.11, len * 0.1, 0.03]]);
      c.box('greyDark', 0, r * 1.06, len * 0.42, 0.04, r * 0.22, len * 0.34);
    });
  }
}

/** A square pod of launch tubes along +Z, centred on the origin, rocket tips showing at the mouths. */
function pod(c: Craft, across: number, up: number, len: number, r: number, late: boolean): void {
  const step = r * 2.35;
  const [w, h] = [across * step + 0.1, up * step + 0.1];
  const shell: Paint = late ? 'ceramic' : 'olive';
  c.box(shell, 0, 0, 0, w, h, len);
  for (const z of [-len * 0.42, 0, len * 0.42]) c.box(late ? 'greyDark' : 'oliveDark', 0, 0, z, w + 0.07, h + 0.07, 0.12);
  for (const s of [1, -1]) c.box('owner', s * (w / 2 + 0.012), 0, len * 0.21, 0.03, h * 0.62, len * 0.28);
  // Hinged covers thrown back above and below the mouths.
  c.box(shell, 0, h / 2 + 0.16, len / 2 + 0.1, w, 0.04, 0.36, 1.0);
  for (let i = 0; i < across; i++) for (let j = 0; j < up; j++) {
    const [x, y] = [(i - (across - 1) / 2) * step, (j - (up - 1) / 2) * step];
    c.turn('gunmetal', x, y, len / 2, [[0, r], [0.06, r], [0.06, r * 0.84], [-0.1, r * 0.82]], 'z', 14);
    c.turn('dark', x, y, len / 2, [[0.015, r * 0.86], [0.016, 0]], 'z', 14);
    c.turn(late ? 'glow' : 'white', x, y, len / 2, [[0.016, r * 0.6], [0.1, r * 0.42], [0.2, 0]], 'z', 12);
    c.turn('dark', x, y, -len / 2, [[-0.02, 0], [-0.02, r * 0.72]], 'z', 12);
  }
}

/**
 * The tracking launcher shared by truck, post and tower, standing on the frame's origin:
 * a pedestal, a sensor head between the arms, and a pod on either side.
 */
function trackingHead(c: Craft, across: number, up: number, late: boolean, pitch: number): void {
  const body: Paint = late ? 'ceramic' : 'olive';
  const dark: Paint = late ? 'greyDark' : 'oliveDark';
  c.turn(dark, 0, 0, 0, [[0, 0.95], [0.1, 0.95], [0.15, 0.78], [0.32, 0.72], [0.32, 0]], 'y', 30);
  if (late) c.ring('glow', 0, 0.2, 0, 0.8, 0.02, 'y', 34);
  c.slab(body, [[0.5, 0.3], [0.62, 0.8], [0.3, 1.55], [-0.45, 1.55], [-0.75, 0.9], [-0.65, 0.3]], 0.86);
  c.box('dark', 0, 0.95, -0.72, 0.5, 0.4, 0.06, 0.2);
  // Sensor head: a flat tracking radar over two lenses.
  c.box(dark, 0, 1.78, 0.02, 0.66, 0.46, 0.42);
  c.box(late ? 'glow' : 'greyLight', 0, 1.86, 0.245, 0.5, 0.22, 0.03);
  for (const s of [1, -1]) c.turn('glass', s * 0.17, 1.64, 0.22, [[0, 0.075], [0.05, 0.07], [0.07, 0]], 'z', 14);
  c.rod('gunmetal', [-0.25, 2.0, -0.12], [-0.25, 2.75, -0.2], 0.014, 0.006, 4);
  const w = across * 0.13 * 2.35 + 0.1;
  c.rod('gunmetal', [-0.62, 1.15, 0], [0.62, 1.15, 0], 0.14, 0.14, 16);
  for (const s of [1, -1]) {
    c.rod('steel', [s * 0.36, 0.5, 0.45], [s * 0.62, 1.05, 0.45], 0.05, 0.04);
    c.within(s * (0.56 + w / 2), 1.2, 0, { pitch }, () => pod(c, across, up, 2.1, 0.13, late));
  }
}

/** Modern Era: a six-wheeled armoured car with the tracking launcher behind its cab. */
function salvoTruck(): Group {
  const c = new Craft(1.0, { stout: 1.18 });
  // Boat-shaped hull with sloped sides, over three axles.
  c.slab('olive', [[3.3, 1.15], [2.9, 0.72], [-2.9, 0.72], [-3.15, 1.1], [-3.0, 1.62], [0.9, 1.62], [1.2, 1.7], [2.35, 1.7], [3.2, 1.34]], 1.95);
  c.slab('olive', [[2.3, 1.7], [1.75, 2.3], [0.72, 2.34], [0.55, 1.7]], 1.8, 0, { y: 2.0, by: 0.14 });
  for (const s of [1, -1]) {
    c.box('glass', s * 0.4, 2.02, 2.06, 0.62, 0.42, 0.04, -0.72);
    c.box('glass', s * 0.86, 2.04, 1.3, 0.04, 0.3, 0.56, 0, 0, s * 0.2);
    c.box('owner', s * 0.99, 1.3, 0.35, 0.03, 0.46, 2.6);
    c.box('owner', s * 1.12, 1.31, -1.32, 0.4, 0.03, 2.7);
    c.box('white', s * 1.0, 1.3, 1.72, 0.03, 0.3, 0.1);
    for (const z of [2.15, -0.55, -2.1]) {
      c.wheel(s * 1.1, 0.6, z, 0.6, 0.42, s, 'olive');
      c.box('oliveDark', s * 1.12, 1.27, z, 0.5, 0.06, 1.3);
      c.box('oliveDark', s * 1.12, 1.14, z + 0.72, 0.5, 0.05, 0.3, -0.9);
      c.rod('gunmetal', [0, 0.6, z], [s * 0.95, 0.6, z], 0.09);
    }
    headlamp(c, s * 0.72, 1.3, 3.2, 0.11);
    c.rod('steel', [s * 0.55, 0.85, 3.05], [s * 0.55, 0.8, 3.3], 0.05);
    jerrycan(c, s * 0.82, 1.62, -2.75, Math.PI / 2);
    c.rod('gunmetal', [s * 0.7, 0.75, -2.95], [s * 0.7, 0.3, -3.2], 0.06);
    c.turn('gunmetal', s * 0.7, 0.22, -3.2, [[0, 0.17], [0.07, 0.14], [0.09, 0]], 'y', 12);
  }
  c.box('oliveDark', 0, 1.0, 3.25, 1.5, 0.22, 0.12);
  c.turn('oliveDark', 0.35, 2.33, 1.2, [[0, 0.3], [0.06, 0.28], [0.08, 0]], 'y', 18);
  c.rod('heat', [-0.85, 1.68, 0.3], [-0.85, 1.68, -0.7], 0.09, 0.09, 12);
  for (let i = 0; i < 5; i++) c.box('dark', 0.35, 1.63, 0.35 - i * 0.12, 0.7, 0.02, 0.05);
  c.within(0, 1.62, -1.35, { scale: [1.12, 1.3, 1.3] }, () => c.sub('turret', (t) => trackingHead(t, 3, 3, false, 0.5)));
  return c.build();
}

/** Nuclear Era: a tracked crawler with bigger pods of glowing darts. */
function swarmCrawler(): Group {
  const c = new Craft(0.8, { stout: 1.18 });
  trackedHull(c, 'ceramic', 6.4, 2.1);
  c.slab('ceramic', [[2.7, 1.45], [2.1, 1.98], [0.8, 2.06], [0.45, 1.5], [0.45, 1.45]], 1.95, 0, { y: 1.8, by: 0.2 });
  c.box('glass', 0, 1.78, 2.38, 1.3, 0.14, 0.05, -0.75);
  for (const s of [1, -1]) {
    headlamp(c, s * 0.8, 1.32, 3.1, 0.08);
    c.box('owner', s * 1.3, 1.07, -0.1, 0.4, 0.03, 4.4);
    c.rod('glow', [s * 1.06, 1.42, 2.2], [s * 1.06, 1.42, -2.8], 0.018, 0.018, 5);
    c.box('greyDark', s * 0.7, 1.66, -2.6, 0.6, 0.34, 0.8);
  }
  c.within(0, 1.48, -0.95, { scale: [1.12, 1.3, 1.3] }, () => c.sub('turret', (t) => trackingHead(t, 4, 3, true, 0.5)));
  return c.build();
}

/** Cradle, rams and blast plate of the long-range launcher, raised by `pitch` about its rear hinge at the origin. */
function erector(c: Craft, len: number, r: number, pitch: number, late: boolean): void {
  const frame: Paint = late ? 'greyDark' : 'oliveDark';
  c.within(0, 0, 0, { pitch }, () => {
    for (const s of [1, -1]) {
      c.beam(frame, [s * r * 0.75, 0, -0.35], [s * r * 0.75, 0, len * 0.78], 0.14, 0.2);
      for (let i = 0; i < 5; i++) {
        const [z0, z1] = [len * 0.15 * i, len * 0.15 * (i + 1)];
        c.rod(frame, [-s * r * 0.75, 0, z0], [s * r * 0.75, 0, z1], 0.035, 0.035, 6);
      }
      // Clamps that hold the body.
      for (const k of [0.2, 0.66]) {
        c.box(frame, s * (r + 0.07), r * 0.75, len * k, 0.09, r * 1.3, 0.24);
        c.box('yellow', s * (r + 0.125), r * 0.75, len * k, 0.02, r * 0.5, 0.24);
      }
    }
    c.box(frame, 0, 0.02, -0.42, r * 2.6, 0.34, 0.12);
    c.within(0, r + 0.14, 0, {}, () => c.sub('missile', (m) => longMissile(m, len, r, late)));
  });
}

/** Modern Era: an eight-wheeled carrier under one great missile. */
function missileTruck(): Group {
  const c = new Craft(1.1, { stout: 1.18 });
  const axles = [3.7, 2.2, -1.9, -3.4];
  for (const s of [1, -1]) {
    c.box('oliveDark', s * 0.5, 0.98, -0.1, 0.18, 0.3, 9.2);
    for (const z of axles) {
      c.wheel(s * 1.18, 0.64, z, 0.64, 0.44, s, 'olive');
      c.rod('gunmetal', [0, 0.64, z], [s * 1.0, 0.64, z], 0.1);
    }
    for (const [z, d] of [[2.95, 3.0], [-2.65, 3.0]]) {
      c.box('olive', s * 1.18, 1.36, z, 0.56, 0.07, d);
      c.box('owner', s * 1.24, 1.405, z, 0.3, 0.025, d);
    }
    // Stowage between the axle pairs, its doors in the owner's colour, and stabiliser legs.
    c.box('olive', s * 1.1, 1.0, 0.15, 0.56, 0.66, 2.0);
    c.box('owner', s * 1.39, 1.04, 0.15, 0.03, 0.42, 1.7);
    for (const z of [-0.95, 1.32]) {
      c.rod('steel', [s * 1.3, 1.2, z], [s * 1.36, 0.25, z], 0.07);
      c.turn('gunmetal', s * 1.36, 0.16, z, [[0, 0.24], [0.08, 0.2], [0.1, 0]], 'y', 14);
    }
    c.rod('gunmetal', [s * 1.2, 2.35, 4.5], [s * 1.44, 2.35, 4.55], 0.016, 0.016, 4);
    c.box('gunmetal', s * 1.45, 2.15, 4.55, 0.05, 0.44, 0.18);
    headlamp(c, s * 0.95, 1.2, 4.98, 0.13);
  }
  c.box('oliveDark', 0, 1.18, -0.6, 2.1, 0.1, 8.0);
  // Low split cab: the missile's nose lies between its two halves.
  for (const s of [1, -1]) {
    c.slab('olive', [[4.95, 0.95], [2.75, 0.95], [2.75, 2.42], [4.3, 2.42], [4.9, 1.85]], 0.86, s * 0.86);
    c.box('glass', s * 0.86, 2.14, 4.66, 0.72, 0.62, 0.04, -0.8);
    c.box('glass', s * 1.3, 2.08, 3.85, 0.03, 0.42, 0.75);
    c.box('dark', s * 1.295, 1.5, 4.32, 0.012, 0.95, 0.025);
    c.box('dark', s * 1.295, 1.5, 3.38, 0.012, 0.95, 0.025);
    c.box('owner', s * 1.3, 1.55, 3.85, 0.02, 0.3, 0.85);
  }
  c.box('oliveDark', 0, 0.95, 4.98, 2.5, 0.34, 0.16);
  for (let i = 0; i < 4; i++) c.box('dark', 0, 1.25 + i * 0.13, 4.88, 0.78, 0.05, 0.05);
  // Generator behind the cab, blast plate at the tail, rams under the cradle.
  c.box('olive', 0, 1.5, 2.3, 1.7, 0.56, 0.6);
  for (let i = 0; i < 5; i++) c.box('dark', -0.5 + i * 0.25, 1.79, 2.3, 0.1, 0.02, 0.42);
  c.box('greyDark', 0, 1.0, -4.55, 1.7, 1.0, 0.1, -0.5);
  for (const s of [1, -1]) {
    c.box('oliveDark', s * 0.62, 1.45, -3.7, 0.16, 0.5, 0.6);
    c.rod('steel', [s * 0.4, 1.25, -0.9], [s * 0.4, 2.85, -1.05], 0.12, 0.09, 12);
    c.rod('gunmetal', [s * 0.4, 1.25, -0.9], [s * 0.4, 2.1, -0.98], 0.17, 0.17, 12);
  }
  c.within(0, 1.62, -3.7, {}, () => erector(c, 7.6, 0.62, 0.5, false));
  return c.build();
}

/** Nuclear Era: the same reach on a tracked ceramic hull. */
function starfallCarrier(): Group {
  const c = new Craft(0.8, { stout: 1.18 });
  trackedHull(c, 'ceramic', 8.2, 2.3);
  c.slab('ceramic', [[3.6, 1.45], [2.9, 2.05], [1.7, 2.12], [1.5, 1.45]], 2.1, 0, { y: 1.8, by: 0.2 });
  c.box('glass', 0, 1.8, 3.2, 1.5, 0.15, 0.05, -0.72);
  for (const s of [1, -1]) {
    headlamp(c, s * 0.85, 1.32, 4.0, 0.09);
    c.box('owner', s * 1.42, 1.07, -0.1, 0.42, 0.03, 6.0);
    c.rod('glow', [s * 1.17, 1.42, 2.9], [s * 1.17, 1.42, -3.6], 0.02, 0.02, 5);
    c.slab('ceramic', [[-3.9, 1.48], [-2.6, 1.48], [-3.0, 2.1], [-3.6, 2.1]], 0.2, s * 0.72);
    c.rod('steel', [s * 0.4, 1.45, -0.6], [s * 0.4, 2.95, -0.75], 0.12, 0.09, 12);
    for (let i = 0; i < 3; i++) c.turn('gunmetal', s * 0.85, 1.48, 0.9 - i * 0.5, [[0, 0.18], [0.34, 0.18], [0.38, 0.12], [0.38, 0]], 'y', 14);
  }
  c.within(0, 1.75, -3.3, {}, () => erector(c, 6.9, 0.64, 0.52, true));
  return c.build();
}

export function registerLaunchers(assets: Assets): void {
  assets.register('proc/salvotruck', salvoTruck());
  assets.register('proc/swarmcrawler', swarmCrawler());
  assets.register('proc/missiletruck', missileTruck());
  assets.register('proc/starfallcarrier', starfallCarrier());
}

/** The launcher on a rocket post or tower: more tubes with every level. Returns its scale in tiles per metre. */
export function salvoGun(c: Craft, era: number, level: number): number {
  trackingHead(c, 2 + level, level >= 3 ? 4 : 3, era >= 7, 0.55);
  return 0.36;
}

/** The launcher on a missile site, on its turntable. */
export function missileGun(c: Craft, era: number, level: number): number {
  const late = era >= 7;
  c.turn('gunmetal', 0, 0, 0, [[0, 1.75], [0.12, 1.75], [0.18, 1.5], [0.36, 1.42], [0.36, 0]], 'y', 36);
  if (late) c.ring('glow', 0, 0.27, 0, 1.52, 0.025, 'y', 40);
  c.box(late ? 'ceramic' : 'olive', 0, 0.62, -0.2, 1.3, 0.5, 2.6);
  for (const s of [1, -1]) {
    c.box('owner', s * 0.665, 0.64, -0.2, 0.03, 0.3, 1.9);
    c.rod('gunmetal', [s * 0.36, 0.8, 0.8], [s * 0.36, 1.5, 0.72], 0.16, 0.16, 12);
    c.rod('steel', [s * 0.36, 0.8, 0.8], [s * 0.36, 2.3, 0.62], 0.1, 0.08, 12);
  }
  c.box('greyDark', 0, 0.62, -1.75, 1.5, 0.9, 0.1, -0.55);
  c.within(0, 1.05, -1.3, {}, () => erector(c, 4.7 + level * 0.35, 0.38 + level * 0.04, 0.85, late));
  return 0.34;
}

/** The ground works and towers under the launchers. */
export function launcherWorks(k: Kit, kind: 'rocketpost' | 'rockettower' | 'missilesite', era: number): Works {
  const late = era >= 7;
  if (kind === 'rockettower') {
    const top = 1.55;
    // Tapered concrete shaft with ribs, a wider fighting deck, windows of the control room below it.
    k.cyl(CONCRETE, 0, 0, 0, 0.86, 0.98, 0.3, 8, Math.PI / 8);
    k.cyl(CONCRETE, 0, 0.3, 0, 0.5, 0.64, 0.86, 8, Math.PI / 8);
    k.cyl(CONCRETE, 0, 1.16, 0, 0.84, 0.54, 0.16, 8, Math.PI / 8);
    k.cyl(DARK, 0, 1.32, 0, 0.78, 0.78, 0.1, 8, Math.PI / 8);
    k.cyl(CONCRETE, 0, 1.42, 0, 0.9, 0.86, 0.13, 8, Math.PI / 8);
    k.cyl('iron', 0, top, 0, 0.6, 0.62, 0.015, 32);
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * TAU + Math.PI / 4;
      k.box(CONCRETE, Math.cos(a) * 0.6, 0.1, Math.sin(a) * 0.6, 0.3, 0.98, 0.14, -a);
      if (late) k.box('glow', Math.cos(a) * 0.76, 0.3, Math.sin(a) * 0.76, 0.02, 0.62, 0.05, -a);
    }
    for (let i = 0; i < 16; i++) {
      const [a, b] = [(i / 16) * TAU, ((i + 1) / 16) * TAU];
      k.cyl('iron', Math.cos(a) * 0.82, top, Math.sin(a) * 0.82, 0.009, 0.009, 0.15, 5);
      const [dx, dz] = [(Math.cos(b) - Math.cos(a)) * 0.82, (Math.sin(b) - Math.sin(a)) * 0.82];
      for (const y of [0.07, 0.15]) k.tube('iron', Math.cos(a) * 0.82, top + y, Math.sin(a) * 0.82, Math.hypot(dx, dz), 0.007, 0.007, 0, Math.atan2(-dz, dx));
    }
    k.box('iron', 0.86, 0.02, 0, 0.12, 0.42, 0.28);
    k.box('cloth', 0.62, 0.62, 0, 0.012, 0.42, 0.26);
    k.box('cloth', 0, 0.62, 0.62, 0.26, 0.42, 0.012);
    for (const s of [-1, 1]) k.box('iron', -0.3 + s * 0.08, 0, 0.92, 0.02, top, 0.02);
    for (let i = 0; i < 14; i++) k.box('iron', -0.3, 0.08 + i * 0.105, 0.92, 0.16, 0.013, 0.013);
    return { height: top + 1.1, muzzle: top + 0.5, mount: top, gun: 'salvo' };
  }
  if (kind === 'rocketpost') {
    // A dug-in ring of sandbags (later armour plates) round a concrete pad, spare pods beside the launcher.
    k.cyl(CONCRETE, 0, 0, 0, 0.7, 0.74, 0.14, 28);
    if (late) {
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * TAU + 0.39;
        if (i === 0) continue;
        k.box(CONCRETE, Math.cos(a) * 0.86, 0, Math.sin(a) * 0.86, 0.12, 0.34, 0.56, -a);
        k.box('glow', Math.cos(a) * 0.925, 0.2, Math.sin(a) * 0.925, 0.012, 0.03, 0.4, -a);
      }
    } else {
      for (let ring = 0; ring < 4; ring++) for (let i = 0; i < 24; i++) {
        const a = ((i + (ring % 2) * 0.5) / 24) * TAU;
        if (Math.abs(Math.atan2(Math.sin(a - Math.PI / 4), Math.cos(a - Math.PI / 4))) < 0.3) continue; // the way in
        k.sack(i % 5 === 2 ? '#9a8a64' : '#b3a37a', Math.cos(a) * (0.88 - ring * 0.015), 0.05 + ring * 0.085, Math.sin(a) * (0.88 - ring * 0.015), -a);
      }
    }
    for (const [x, z, yaw] of [[-0.56, 0.42, 0.6], [0.44, -0.58, -0.5]]) {
      k.box('olive', x, 0.14, z, 0.4, 0.15, 0.2, yaw);
      k.box('cloth', x, 0.29, z, 0.12, 0.012, 0.205, yaw);
    }
    return { height: 1.45, muzzle: 0.75, mount: 0.14, gun: 'salvo' };
  }
  // Missile site: a square hardened pad with hazard edges, blast walls, a control cabin and fuel tanks.
  k.box(CONCRETE, 0, 0, 0, 1.9, 0.14, 1.9);
  k.cyl(DARK, 0, 0.14, 0, 0.72, 0.72, 0.012, 32);
  for (let i = 0; i < 9; i++) for (const s of [1, -1]) {
    const u = -0.8 + i * 0.2;
    k.box(i % 2 ? DARK : '#d8b23a', u, 0.14, s * 0.9, 0.2, 0.012, 0.07);
    k.box(i % 2 ? DARK : '#d8b23a', s * 0.9, 0.14, u, 0.07, 0.012, 0.2);
  }
  k.box(CONCRETE, -0.85, 0.14, 0.2, 0.14, 0.42, 1.0);
  k.box(CONCRETE, 0.2, 0.14, -0.85, 1.0, 0.42, 0.14);
  if (late) {
    k.box('glow', -0.775, 0.42, 0.2, 0.012, 0.04, 0.86);
    k.box('glow', 0.2, 0.42, -0.775, 0.86, 0.04, 0.012);
  }
  k.box(late ? CONCRETE : 'olive', -0.68, 0.14, -0.68, 0.4, 0.4, 0.4);
  k.box(DARK, -0.475, 0.34, -0.68, 0.012, 0.1, 0.28);
  k.box('cloth', -0.68, 0.24, -0.475, 0.34, 0.16, 0.012);
  k.cyl('iron', -0.76, 0.54, -0.76, 0.012, 0.018, 0.7, 6);
  k.ball(late ? 'glow' : 'iron', -0.62, 0.6, -0.62, 0.09);
  for (const z of [0.56, 0.74]) k.tube('iron', 0.5, 0.24, z, 0.36, 0.075, 0.075);
  return { height: 2.1, muzzle: 1.2, mount: 0.15, gun: 'missile' };
}
