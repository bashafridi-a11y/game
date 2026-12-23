import type { Group } from 'three';
import { headlamp, jerrycan, trackedHull, turretAt } from './arms3d';
import type { Assets } from './assets';
import { Craft, type Paint } from './craftKit';

/** Tanks and scout cars, built with `Craft` (craftKit.ts): metres, front toward +Z, tracks and wheels at y = 0. */

/** A hatch lid with its hinge and handle. */
function hatch(c: Craft, p: Paint, x: number, y: number, z: number, r: number): void {
  c.turn(p, x, y, z, [[0, r * 1.12], [0.05, r * 1.12], [0.05, r], [0.09, r * 0.94], [0.1, 0]], 'y', 20);
  c.box('gunmetal', x, y + 0.1, z - r * 0.95, r * 0.9, 0.06, 0.08);
  c.rod('gunmetal', [x - r * 0.35, y + 0.13, z + r * 0.4], [x + r * 0.35, y + 0.13, z + r * 0.4], 0.016, 0.016, 5);
}

/** Pintle machine gun with its ammunition box. */
function machineGun(c: Craft, x: number, y: number, z: number, len = 1.0): void {
  c.within(x, y, z, {}, () => {
    c.rod('gunmetal', [0, -0.24, 0], [0, 0, 0], 0.035);
    c.box('gunmetal', 0, 0.05, -0.1, 0.1, 0.14, 0.5);
    c.turn('gunmetal', 0, 0.07, 0.15, [[0, 0.045], [len * 0.4, 0.045], [len * 0.42, 0.024], [len, 0.022], [len, 0.036], [len + 0.08, 0.036], [len + 0.08, 0.015]], 'z', 10);
    c.box('oliveDark', 0.14, 0.02, 0, 0.13, 0.18, 0.26);
    for (const s of [1, -1]) c.rod('gunmetal', [s * 0.05, 0.05, -0.35], [s * 0.08, 0.05, -0.47], 0.018, 0.018, 5);
  });
}

/** A steel cable looped along the hull side. */
function cable(c: Craft, x: number, y: number, z0: number, z1: number): void {
  c.rod('steel', [x, y, z0], [x, y, z1], 0.022, 0.022, 6);
  for (const z of [z0, z1]) c.ring('steel', x, y, z, 0.06, 0.02, 'x', 10);
}

/** Industrial Era: a riveted medium tank with a rounded cast turret. */
function mediumTank(): Group {
  const c = new Craft(1.1, { stout: 1.2 });
  trackedHull(c, 'olive', 5.9, 1.7, { wheels: 5, radius: 0.37, skirt: 0 });
  // Upper hull over the tracks, sloped glacis with driver's flap, bow gun and spare links.
  c.slab('olive', [[2.6, 1.05], [1.62, 1.68], [-2.2, 1.7], [-2.85, 1.12]], 2.3, 0, { y: 1.5, by: 0.16 });
  c.within(0, 1.36, 2.13, { pitch: -1.0 }, () => {
    c.box('oliveDark', -0.5, 0, 0.03, 0.5, 0.34, 0.07);
    c.box('dark', -0.5, 0.03, 0.07, 0.3, 0.045, 0.02);
    for (let i = 0; i < 4; i++) c.box('gunmetal', 0.02 + i * 0.01, -0.27, 0.03, 0.9, 0.05, 0.1);
  });
  c.ball('oliveDark', 0.52, 1.36, 2.08, 0.19);
  c.turn('gunmetal', 0.52, 1.38, 2.2, [[0, 0.05], [0.25, 0.045], [0.26, 0.022], [0.5, 0.02]], 'z', 10);
  for (let i = -2; i <= 2; i++) c.box('gunmetal', i * 0.36, 0.82, 2.93, 0.3, 0.24, 0.07, -0.4);
  // Engine deck: grilles, exhausts in their guards, tool boxes, shovel, cable, cans.
  for (const s of [1, -1]) {
    for (let i = 0; i < 7; i++) c.box('dark', s * 0.42, 1.705, -1.15 - i * 0.13, 0.62, 0.02, 0.06);
    c.turn('heat', s * 0.62, 1.28, -2.8, [[-0.5, 0], [-0.5, 0.1], [0.2, 0.13], [0.2, 0]], 'z', 14);
    headlamp(c, s * 0.98, 1.22, 2.5, 0.12);
    c.box('oliveDark', s * 1.16, 1.2, -1.55, 0.42, 0.28, 0.95);
    c.box('gunmetal', s * 1.38, 1.22, -1.55, 0.02, 0.05, 0.12);
    c.rod('steel', [s * 0.62, 0.86, 2.86], [s * 0.62, 0.74, 3.02], 0.045);
    c.box('owner', s * 1.13, 1.34, 0.35, 0.03, 0.3, 0.62);
    c.box('white', s * 1.137, 1.34, 0.35, 0.03, 0.06, 0.62);
  }
  c.rod('wood', [1.12, 1.12, 0.2], [1.12, 1.12, 1.35], 0.025);
  c.box('gunmetal', 1.12, 1.12, 1.45, 0.2, 0.03, 0.26);
  cable(c, -1.2, 1.12, -0.6, 1.3);
  jerrycan(c, -0.98, 1.05, 1.75, Math.PI / 2);
  // Turret: cast shell with a bustle, cupola, vision slits, aerial and canvas roll.
  turretAt(c, 1.68, 0.25, (t) => {
    t.within(0, 1.68, 0.25, {}, () => {
      t.turn('gunmetal', 0, 0, 0, [[0, 0.92], [0.06, 0.92], [0.06, 0]], 'y', 30);
      t.body('olive', [[0.98, 0.42, 0.2, 0.36, 3], [0.8, 0.66, 0.3, 0.36, 3], [0.3, 0.86, 0.36, 0.38, 3.2], [-0.45, 0.88, 0.37, 0.39, 3.2], [-1.0, 0.7, 0.32, 0.42, 3.4], [-1.45, 0.6, 0.24, 0.46, 3.6]], 26);
      t.body('owner', [[0.3, 0.875, 0.14, 0.4, 3.2], [-0.45, 0.895, 0.14, 0.41, 3.2], [-1.0, 0.715, 0.14, 0.44, 3.4], [-1.46, 0.615, 0.12, 0.47, 3.6]], 26);
      t.turn('olive', -0.34, 0.7, -0.35, [[0, 0.34], [0.22, 0.32], [0.24, 0]], 'y', 20);
      for (let i = 0; i < 6; i++) t.box('dark', -0.34 + Math.cos(i * 1.047) * 0.325, 0.83, -0.35 + Math.sin(i * 1.047) * 0.325, 0.14, 0.05, 0.14, 0, -i * 1.047);
      hatch(t, 'oliveDark', -0.34, 0.92, -0.35, 0.24);
      hatch(t, 'oliveDark', 0.38, 0.74, -0.2, 0.22);
      machineGun(t, 0.3, 1.05, 0.25, 0.9);
      t.rod('canvasDark', [-0.5, 0.6, -1.5], [0.5, 0.6, -1.5], 0.13, 0.13, 12);
      for (const x of [-0.3, 0.3]) t.ring('leather', x, 0.6, -1.5, 0.135, 0.015, 'x', 12);
      t.rod('gunmetal', [0.5, 0.7, -0.9], [0.55, 2.2, -1.15], 0.014, 0.006, 4);
      for (const s of [1, -1]) {
        t.box('oliveDark', s * 0.8, 0.45, 0.42, 0.1, 0.12, 0.2);
        t.box('dark', s * 0.86, 0.45, 0.42, 0.02, 0.035, 0.14);
      }
      // Mantlet and long gun with a double-baffle brake.
      t.within(0, 0.4, 0.85, { pitch: 0.05 }, () => {
        t.turn('oliveDark', 0, 0, 0, [[-0.1, 0], [-0.1, 0.32], [0.16, 0.31], [0.3, 0.18], [0.3, 0]], 'z', 20);
        t.within(0, 0, 0, { scale: [1.6, 1.6, 1] }, () => t.sub('recoil', (b) => {
          b.turn('olive', 0, 0, 0.1, [[0, 0.14], [0.65, 0.13], [0.68, 0.1], [2.3, 0.08], [2.32, 0.1]], 'z', 16);
          b.turn('gunmetal', 0, 0, 2.42, [[0, 0.1], [0.03, 0.14], [0.14, 0.14], [0.15, 0.09], [0.22, 0.09], [0.23, 0.14], [0.36, 0.13], [0.38, 0.11], [0.38, 0.055], [0.1, 0.05]], 'z', 16);
        }));
        t.rod('gunmetal', [0.26, 0.02, 0.1], [0.26, 0.02, 0.55], 0.03, 0.025, 8);
      });
    });
  });
  return c.build();
}

/** Modern Era: a low battle tank with a wedge turret and a long smoothbore gun. */
function battleTank(): Group {
  const c = new Craft(1.0, { stout: 1.2 });
  trackedHull(c, 'olive', 7.2, 2.1, { wheels: 7, radius: 0.33, skirt: 0.5 });
  c.slab('olive', [[3.5, 1.02], [2.0, 1.52], [-3.1, 1.58], [-3.5, 1.35], [-3.5, 1.02]], 2.9, 0, { y: 1.3, by: 0.1 });
  // Driver, headlights in guards, reactive blocks on the glacis, deck and louvred stern.
  hatch(c, 'oliveDark', 0, 1.42, 2.1, 0.3);
  for (const x of [-0.22, 0, 0.22]) c.box('glass', x, 1.47, 2.46, 0.18, 0.08, 0.05, -0.3);
  for (const s of [1, -1]) {
    headlamp(c, s * 1.12, 1.2, 3.08, 0.1);
    c.ring('gunmetal', s * 1.12, 1.24, 3.12, 0.17, 0.018, 'z', 14);
    for (let i = 0; i < 3; i++) for (let k = 0; k < 2; k++) c.box('olive', s * (0.45 + i * 0.3), 1.24 + k * 0.1 + 0.04, 3.02 - k * 0.32, 0.27, 0.07, 0.29, -0.32);
    for (let i = 0; i < 8; i++) c.box('dark', s * 0.62, 1.59, -1.75 - i * 0.15, 0.85, 0.02, 0.07);
    c.box('oliveDark', s * 0.62, 1.2, -3.52, 0.9, 0.3, 0.05);
    for (let i = 0; i < 5; i++) c.box('dark', s * 0.62, 1.1 + i * 0.055, -3.55, 0.8, 0.025, 0.03);
    c.box('red', s * 1.25, 1.2, -3.53, 0.12, 0.08, 0.03);
    c.rod('steel', [s * 0.7, 0.8, 3.38], [s * 0.7, 0.68, 3.55], 0.055);
    c.box('owner', s * 1.62, 0.8, -2.35, 0.03, 0.36, 0.8);
    c.box('white', s * 1.627, 0.8, -2.35, 0.03, 0.07, 0.8);
  }
  cable(c, 1.3, 1.56, -1.4, 1.2);
  cable(c, -1.3, 1.56, -1.4, 1.2);
  turretAt(c, 1.56, 0.1, (t) => {
    t.within(0, 1.56, 0.1, {}, () => {
      t.turn('gunmetal', 0, 0, 0, [[0, 1.1], [0.08, 1.1], [0.08, 0]], 'y', 34);
      // Core box, wedge cheeks either side of the gun, long bustle.
      t.slab('olive', [[1.1, 0.08], [1.1, 0.62], [0.2, 0.78], [-1.5, 0.78], [-2.35, 0.7], [-2.35, 0.24], [-1.1, 0.08]], 2.1, 0, { y: 0.5, by: 0.16 });
      for (const s of [1, -1]) {
        t.slab('olive', [[2.1, 0.32], [0.95, 0.68], [-0.5, 0.72], [-0.6, 0.12], [1.0, 0.1]], 0.78, s * 0.78);
        t.box('dark', s * 0.78, 0.5, 0.86, 0.8, 0.02, 0.02);
        t.box('olive', s * 1.18, 0.44, -1.35, 0.26, 0.42, 1.5);
        t.box('dark', s * 1.315, 0.44, -1.35, 0.01, 0.3, 0.02);
        t.box('owner', s * 1.318, 0.5, -1.35, 0.02, 0.2, 1.46);
        t.box('owner', s * 0.62, 0.79, -1.55, 0.3, 0.02, 1.1);
        // Smoke dischargers.
        for (let i = 0; i < 4; i++) t.within(s * (1.2 + (i % 2) * 0.1), 0.42 + Math.floor(i / 2) * 0.16, -0.42 + (i % 2) * 0.17, { yaw: s * 0.7, pitch: 0.4 }, () => t.turn('gunmetal', 0, 0, 0, [[0, 0], [0, 0.055], [0.24, 0.055], [0.24, 0.04], [0.2, 0]], 'z', 10));
        t.rod('gunmetal', [s * 0.75, 0.75, -2.1], [s * 0.8, 2.3, -2.4], 0.014, 0.006, 4);
      }
      // Bustle rack with packs, sights, hatches, roof gun.
      for (const y of [0.25, 0.45, 0.65]) t.rod('gunmetal', [-0.95, y, -2.8], [0.95, y, -2.8], 0.018, 0.018, 5);
      for (const s of [1, -1]) for (const y of [0.25, 0.65]) t.rod('gunmetal', [s * 0.95, y, -2.35], [s * 0.95, y, -2.8], 0.018, 0.018, 5);
      for (const [x, w, p] of [[-0.6, 0.55, 'canvasDark'], [0.02, 0.5, 'sand'], [0.6, 0.5, 'canvasDark']] as Array<[number, number, Paint]>) t.box(p, x, 0.44, -2.57, w, 0.36, 0.36);
      t.box('oliveDark', 0.5, 0.92, 0.35, 0.42, 0.32, 0.4);
      t.box('glass', 0.5, 0.93, 0.56, 0.3, 0.18, 0.02);
      t.turn('oliveDark', -0.5, 0.78, 0.1, [[0, 0.17], [0.3, 0.17], [0.42, 0.13], [0.42, 0]], 'y', 16);
      t.box('glass', -0.5, 1.0, 0.27, 0.18, 0.16, 0.03);
      hatch(t, 'oliveDark', 0.5, 0.78, -0.55, 0.3);
      hatch(t, 'oliveDark', -0.5, 0.78, -0.65, 0.27);
      machineGun(t, 0.5, 1.12, -0.2, 1.1);
      t.within(0, 0.38, 1.0, { pitch: 0.03 }, () => {
        t.box('oliveDark', 0, 0, 0.1, 0.6, 0.42, 0.5);
        t.within(0, 0, 0, { scale: [1.45, 1.45, 1] }, () => t.sub('recoil', (b) => {
          // Thermal sleeve in sections, fume extractor, muzzle sensor.
          b.turn('olive', 0, 0, 0.3, [[0, 0.17], [0.5, 0.17], [0.52, 0.13], [1.3, 0.125], [1.32, 0.115], [1.6, 0.115], [1.65, 0.17], [2.25, 0.17], [2.3, 0.11], [3.0, 0.105], [3.02, 0.095], [4.0, 0.09], [4.0, 0.06], [3.7, 0.055]], 'z', 18);
          for (const z of [0.9, 1.25, 2.75, 3.3]) b.turn('gunmetal', 0, 0, z, [[0, 0.132], [0.04, 0.132]], 'z', 16);
          b.turn('gunmetal', 0, 0, 4.2, [[0, 0.092], [0, 0.105], [0.12, 0.105], [0.12, 0.06]], 'z', 16);
          b.box('gunmetal', 0, 0.12, 4.22, 0.06, 0.06, 0.1);
        }));
      });
    });
  });
  return c.build();
}

/** Nuclear Era: a faceted heavy tank with an unmanned turret and two coil guns. */
function coilTank(): Group {
  const c = new Craft(0.9, { stout: 1.2 });
  trackedHull(c, 'ceramic', 7.0, 2.1, { wheels: 7, radius: 0.32, skirt: 0.62 });
  c.slab('ceramic', [[3.55, 1.0], [1.9, 1.72], [-0.6, 1.62], [-2.9, 1.74], [-3.5, 1.4], [-3.5, 1.0]], 2.95, 0, { y: 1.25, by: 0.26 });
  c.box('glass', 0, 1.6, 2.24, 1.3, 0.1, 0.06, -0.41);
  for (const s of [1, -1]) {
    headlamp(c, s * 1.08, 1.18, 3.12, 0.08);
    // Bolt-on facets over the front corners, cooling vanes, power pods with a thin light line.
    c.box('greyDark', s * 1.0, 1.42, 2.45, 0.7, 0.08, 0.9, -0.41);
    c.slab('greyDark', [[-1.4, 1.66], [-1.7, 2.02], [-3.0, 2.0], [-3.3, 1.55]], 0.6, s * 0.78);
    for (let i = 0; i < 7; i++) c.box('dark', s * 0.78, 2.02, -1.8 - i * 0.16, 0.46, 0.03, 0.08);
    c.box('glow', s * 1.085, 1.8, -2.3, 0.012, 0.03, 0.9);
    c.box('owner', s * 1.63, 0.76, -2.2, 0.03, 0.44, 0.9);
    for (let i = 0; i < 4; i++) c.box('greyDark', s * 1.635, 0.72, 2.1 - i * 0.95, 0.03, 0.3, 0.5);
    c.rod('steel', [s * 0.7, 0.8, 3.4], [s * 0.7, 0.68, 3.55], 0.05);
  }
  turretAt(c, 1.62, 0.2, (t) => {
    t.within(0, 1.62, 0.2, {}, () => {
      t.turn('gunmetal', 0, 0, 0, [[0, 1.05], [0.1, 1.05], [0.12, 0.95], [0.16, 0]], 'y', 34);
      t.slab('ceramic', [[1.5, 0.28], [0.7, 0.72], [-0.7, 0.82], [-1.75, 0.66], [-1.6, 0.18], [0.9, 0.12]], 1.15);
      for (const s of [1, -1]) {
        t.slab('ceramic', [[1.15, 0.24], [0.45, 0.62], [-0.8, 0.7], [-1.5, 0.52], [-1.3, 0.16], [0.7, 0.14]], 0.42, s * 0.78);
        t.box('owner', s * 0.78, 0.685, -0.2, 0.36, 0.03, 0.9, -0.05);
        // Missile box on each flank.
        t.within(s * 1.22, 0.5, -0.75, { pitch: 0.12 }, () => {
          t.box('greyDark', 0, 0, 0, 0.4, 0.5, 1.2);
          for (const [x, y] of [[-0.09, 0.11], [0.09, 0.11], [-0.09, -0.11], [0.09, -0.11]]) {
            t.turn('dark', x, y, 0.6, [[0.012, 0], [0.012, 0.075]], 'z', 14);
            t.turn('white', x, y, 0.55, [[0.02, 0.05], [0.08, 0.02], [0.09, 0]], 'z', 10);
          }
        });
        // Interceptor domes and aerials.
        t.ball('gunmetal', s * 0.42, 0.78, 0.25, 0.12);
        t.rod('gunmetal', [s * 0.4, 0.7, -1.5], [s * 0.42, 1.9, -1.7], 0.014, 0.006, 4);
      }
      t.turn('greyDark', 0, 0.78, -0.55, [[0, 0.24], [0.16, 0.22], [0.2, 0.15], [0.42, 0.13], [0.46, 0]], 'y', 18);
      t.box('glass', 0, 1.07, -0.41, 0.2, 0.14, 0.03);
      t.within(0, 0.42, 1.05, { pitch: 0.04 }, () => {
        t.box('greyDark', 0, 0, 0, 1.18, 0.5, 0.6);
        t.within(0, 0, 0, { scale: [1.3, 1.35, 1] }, () => t.sub('recoil', (b) => {
          for (const x of [-0.27, 0.27]) {
            b.turn('gunmetal', x, 0, 0.2, [[0, 0.15], [0.5, 0.15], [0.55, 0.095], [2.7, 0.08], [2.72, 0.12], [3.0, 0.11], [3.0, 0.05], [2.8, 0.045]], 'z', 16);
            for (let i = 0; i < 5; i++) b.turn('greyLight', x, 0, 0.95 + i * 0.36, [[0, 0.09], [0, 0.135], [0.15, 0.135], [0.15, 0.09]], 'z', 16);
            b.turn('glow', x, 0, 3.12, [[0, 0.055], [0.02, 0.055]], 'z', 14);
          }
        }));
      });
    });
  });
  return c.build();
}

/** Industrial Era: a riveted armoured car on spoked wheels, its machine gun in a round tower. */
function armouredCar(): Group {
  const c = new Craft(1.1, { stout: 1.2 });
  for (const s of [1, -1]) {
    for (const z of [1.7, -1.45]) {
      c.wheel(s * 0.88, 0.52, z, 0.52, 0.26, s, 'oliveDark');
      // Long curved mudguards.
      c.box('oliveDark', s * 0.9, 1.1, z, 0.4, 0.05, 0.85);
      for (const q of [1, -1]) c.box('oliveDark', s * 0.9, 0.96, z + q * 0.56, 0.4, 0.05, 0.45, q * 0.75);
    }
    c.box('oliveDark', s * 0.9, 0.55, 0.12, 0.38, 0.06, 1.9);
    headlamp(c, s * 0.5, 1.12, 2.62, 0.15);
    // Side door between rows of rivets, vision slits, the owner's broad mark.
    c.box('owner', s * 0.8, 1.2, -0.1, 0.04, 0.5, 1.15);
    c.box('white', s * 0.81, 1.2, -0.1, 0.04, 0.1, 1.15);
    c.box('dark', s * 0.78, 1.66, 0.55, 0.05, 0.07, 0.34);
    for (let i = 0; i < 9; i++) c.box('gunmetal', s * 0.79, 1.5, -1.7 + i * 0.3, 0.03, 0.035, 0.035);
    c.box('wood', s * 0.92, 0.72, 0.1, 0.24, 0.22, 0.8);
  }
  c.beam('gunmetal', [-0.8, 0.52, 1.7], [0.8, 0.52, 1.7], 0.1);
  c.beam('gunmetal', [-0.8, 0.52, -1.45], [0.8, 0.52, -1.45], 0.1);
  // Narrow armoured bonnet with a louvred nose, tall square cab, sloped stern.
  c.slab('olive', [[2.5, 0.62], [2.5, 1.22], [0.95, 1.42], [0.95, 0.62]], 1.0, 0, { y: 1.15, by: 0.08 });
  for (let i = 0; i < 6; i++) c.box('dark', 0, 0.76 + i * 0.075, 2.51, 0.66, 0.035, 0.03);
  c.slab('olive', [[1.1, 0.62], [1.1, 1.42], [0.8, 1.9], [-1.5, 1.9], [-2.2, 1.4], [-2.2, 0.62]], 1.54, 0, { y: 1.45, by: 0.12 });
  c.box('dark', 0, 1.7, 0.96, 0.9, 0.08, 0.05, -0.55);
  c.box('oliveDark', 0, 1.82, 0.93, 1.0, 0.05, 0.16, -0.3);
  c.within(0, 1.05, -2.34, { yaw: Math.PI / 2 }, () => c.wheel(0, 0, 0, 0.44, 0.22, 1, 'oliveDark'));
  c.rod('canvasDark', [-0.6, 1.98, -1.25], [0.6, 1.98, -1.25], 0.11, 0.11, 12);
  turretAt(c, 1.9, -0.25, (t) => {
    t.within(0, 1.9, -0.25, {}, () => {
      t.turn('olive', 0, 0, 0, [[0, 0.66], [0.5, 0.62], [0.58, 0.54], [0.62, 0]], 'y', 26);
      t.turn('owner', 0, 0.16, 0, [[0, 0.668], [0.17, 0.655]], 'y', 26);
      hatch(t, 'oliveDark', 0, 0.6, -0.15, 0.24);
      t.box('greyDark', 0, 0.3, 0.6, 0.34, 0.3, 0.12);
      t.within(0, 0.3, 0.6, { scale: [1.9, 1.9, 1.15] }, () => t.sub('recoil-short', (b) => machineGun(b, 0, -0.06, 0, 1.0)));
    });
  });
  return c.build();
}

/** Modern Era: a four-wheeled armoured scout car with a ring-mounted machine gun. */
function scoutCar(): Group {
  const c = new Craft(1.1, { stout: 1.2 });
  for (const s of [1, -1]) {
    for (const z of [1.5, -1.45]) {
      c.wheel(s * 1.0, 0.58, z, 0.58, 0.44, s, 'olive');
      // Squared arches.
      c.box('oliveDark', s * 0.98, 1.22, z, 0.5, 0.06, 1.1);
      c.box('owner', s * 1.235, 1.22, z, 0.02, 0.11, 1.1);
      for (const q of [1, -1]) c.box('oliveDark', s * 0.98, 1.07, z + q * 0.64, 0.5, 0.06, 0.38, q * -0.95);
      c.rod('gunmetal', [0, 0.55, z], [s * 0.85, 0.52, z], 0.07);
    }
    c.box('oliveDark', s * 0.86, 0.62, 0.02, 0.3, 0.08, 1.5);
    headlamp(c, s * 0.62, 1.08, 2.42, 0.11);
    c.rod('steel', [s * 0.45, 0.72, 2.4], [s * 0.45, 0.62, 2.55], 0.045);
    // Doors with thick glass, handle, owner's mark; mirror; whip aerial; cans at the back.
    c.box('olive', s * 0.93, 1.06, 0.12, 0.06, 0.78, 1.15);
    c.box('glass', s * 0.86, 1.72, 0.2, 0.05, 0.32, 0.72, 0, 0, s * 0.3);
    c.box('owner', s * 0.965, 1.08, 0.12, 0.02, 0.44, 0.95);
    c.box('white', s * 0.97, 1.08, 0.12, 0.02, 0.09, 0.95);
    c.box('steel', s * 0.97, 1.32, -0.3, 0.03, 0.03, 0.13);
    c.rod('gunmetal', [s * 0.86, 1.5, 0.95], [s * 1.14, 1.6, 1.05], 0.014, 0.014, 4);
    c.box('gunmetal', s * 1.15, 1.58, 1.05, 0.04, 0.24, 0.15);
    c.rod('gunmetal', [s * 0.78, 1.4, -2.05], [s * 0.82, 2.9, -2.35], 0.013, 0.005, 4);
    jerrycan(c, s * 0.62, 0.92, -2.42);
    c.box('red', s * 0.8, 1.0, -2.31, 0.1, 0.07, 0.03);
  }
  // Faceted body: bonnet, cab, sloped stern.
  c.slab('olive', [[2.3, 0.72], [2.36, 1.12], [1.12, 1.4], [-2.2, 1.44], [-2.3, 0.8], [-2.0, 0.6], [2.0, 0.56]], 1.72, 0, { y: 1.2, by: 0.08 });
  c.slab('olive', [[1.12, 1.38], [0.62, 1.94], [-1.1, 1.96], [-1.75, 1.42]], 1.72, 0, { y: 1.6, by: 0.18 });
  for (const s of [1, -1]) c.box('glass', s * 0.34, 1.68, 0.9, 0.6, 0.5, 0.04, -0.73);
  c.box('oliveDark', 0, 1.68, 0.91, 0.07, 0.62, 0.05, -0.73);
  for (let i = 0; i < 6; i++) c.box('dark', 0, 0.84 + i * 0.055, 2.36, 0.8, 0.028, 0.03);
  c.box('oliveDark', 0, 0.7, 2.44, 1.9, 0.16, 0.12);
  for (let i = 0; i < 5; i++) c.box('dark', 0, 1.362 - i * 0.029, 1.45 + i * 0.13, 0.6, 0.02, 0.06, -0.2);
  c.turn('gunmetal', 0, 0.72, 2.52, [[-0.16, 0.08], [0.16, 0.08]], 'x', 12);
  // Roof rack aft, spare wheel on the stern, stowed rolls.
  c.within(0, 1.12, -2.44, { yaw: Math.PI / 2 }, () => c.wheel(0, 0, 0, 0.46, 0.26, 1, 'olive'));
  c.rod('canvasDark', [-0.55, 1.6, -1.62], [0.55, 1.6, -1.62], 0.13, 0.13, 12);
  c.box('oliveDark', -0.4, 1.52, -2.0, 0.6, 0.2, 0.36);
  turretAt(c, 1.95, -0.3, (t) => {
    t.within(0, 1.95, -0.3, {}, () => {
      t.turn('oliveDark', 0, 0, 0, [[0, 0.52], [0.1, 0.52], [0.1, 0.42], [0.02, 0.42], [0.02, 0]], 'y', 24);
      for (const s of [1, -1]) t.box('olive', s * 0.36, 0.34, 0.32, 0.42, 0.5, 0.05, 0.15, s * 0.5);
      for (const s of [1, -1]) t.box('olive', s * 0.5, 0.28, -0.08, 0.05, 0.38, 0.6);
      t.box('owner', 0, 0.28, -0.42, 0.6, 0.22, 0.04);
      t.within(0, 0.38, 0.3, { scale: [1.8, 1.7, 1.2] }, () => t.sub('recoil-short', (b) => machineGun(b, 0, 0, 0, 1.25)));
    });
  });
  return c.build();
}

/** Nuclear Era: a two-seat skimmer riding on four lift fans. */
function skimmer(): Group {
  const c = new Craft(0, { afloat: true });
  c.body('ceramic', [[2.5, 0.1, 0.06, 0.62, 2.6], [2.0, 0.42, 0.2, 0.68, 3], [0.9, 0.66, 0.36, 0.78, 3.2], [-0.6, 0.7, 0.4, 0.82, 3.2], [-1.7, 0.55, 0.34, 0.86, 3], [-2.2, 0.36, 0.22, 0.88, 2.8]], 26);
  c.body('glass', [[1.35, 0.1, 0.05, 1.02], [0.9, 0.36, 0.22, 1.08], [0.15, 0.42, 0.34, 1.14], [-0.6, 0.34, 0.24, 1.16], [-0.95, 0.1, 0.08, 1.14]], 20);
  c.ring('greyDark', 0, 1.2, 0.05, 0.44, 0.035, 'z', 18);
  c.box('greyDark', 0, 1.18, -1.4, 0.5, 0.16, 0.9);
  for (let i = 0; i < 5; i++) c.box('dark', 0, 1.27, -1.1 - i * 0.14, 0.36, 0.02, 0.07);
  for (const s of [1, -1]) {
    headlamp(c, s * 0.24, 0.66, 2.2, 0.07);
    for (const z of [1.15, -1.25]) {
      c.beam('greyDark', [s * 0.55, 0.72, z], [s * 0.95, 0.62, z], 0.3, 0.14);
      // Ducted fan: ring, hub, vanes, a soft glow beneath.
      c.turn('ceramic', s * 1.28, 0.44, z, [[0, 0.4], [0.04, 0.47], [0.26, 0.5], [0.32, 0.44], [0.32, 0.38], [0, 0.36], [0, 0.4]], 'y', 26);
      c.turn('owner', s * 1.28, 0.6, z, [[0, 0.498], [0.06, 0.5]], 'y', 26);
      c.turn('gunmetal', s * 1.28, 0.5, z, [[0, 0], [0, 0.1], [0.2, 0.1], [0.24, 0]], 'y', 12);
      for (let i = 0; i < 8; i++) c.box('gunmetal', s * 1.28 + Math.cos(i * 0.785) * 0.24, 0.62, z + Math.sin(i * 0.785) * 0.24, 0.28, 0.02, 0.09, 0, -i * 0.785, 0);
      c.ring('glow', s * 1.28, 0.42, z, 0.37, 0.016, 'y', 24);
    }
    c.fin('owner', [[1.0, 0.4, -1.4, 0.8, 0.07], [1.6, 0.62, -1.85, 0.45, 0.04]].map((q) => [q[0], s * q[1], q[2], q[3], q[4]] as [number, number, number, number, number]));
    c.box('owner', s * 0.69, 0.86, -0.35, 0.05, 0.16, 0.8);
    c.turn('gunmetal', s * 0.3, 0.88, -2.1, [[-0.3, 0.13], [-0.32, 0.1], [-0.05, 0.08], [0.1, 0.15]], 'z', 14);
    c.turn('glow', s * 0.3, 0.88, -2.1, [[-0.2, 0.09], [-0.19, 0]], 'z', 12);
  }
  // Chin gun.
  c.within(0, 0.42, 1.25, {}, () => c.sub('turret', (t) => {
    t.ball('greyDark', 0, 0, 0, 0.2);
    for (const x of [-0.07, 0.07]) t.turn('gunmetal', x, -0.03, 0.1, [[0, 0.045], [0.4, 0.045], [0.42, 0.028], [1.0, 0.025], [1.0, 0.012]], 'z', 10);
  }));
  return c.build();
}

export function registerVehicles(assets: Assets): void {
  assets.register('proc/mediumtank', mediumTank());
  assets.register('proc/battletank', battleTank());
  assets.register('proc/coiltank', coilTank());
  assets.register('proc/armouredcar', armouredCar());
  assets.register('proc/scoutcar', scoutCar());
  assets.register('proc/skimmer', skimmer());
}
