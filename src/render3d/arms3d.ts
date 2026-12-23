import type { Group } from 'three';
import type { Assets } from './assets';
import { missileGun, salvoGun } from './launchers3d';
import { Craft, type Paint, type V } from './craftKit';

/**
 * Guns, siege engines and flak carriers, built with `Craft` (craftKit.ts): metres,
 * front toward +Z, wheels at y = 0. Field pieces and vehicles are registered as
 * `proc/*` models; `towerGun` builds the weapons that turn on top of the flak
 * battery, the bombard tower and the castle (castle3d.ts).
 */

const TAU = Math.PI * 2;

// --- Shared parts -----------------------------------------------------------------------------

/** A cast bronze muzzle-loader along +Z, trunnions at z = 0; `r` is the radius at the breech, `len` the full length. */
export function bronzeBarrel(c: Craft, len: number, r: number): void {
  const b = -len * 0.42; // breech
  c.turn('bronze', 0, 0, b, [
    [-r * 1.5, 0], [-r * 1.45, r * 0.22], [-r * 1.2, r * 0.36], [-r * 0.9, r * 0.3], [-r * 0.65, r * 0.26], [-r * 0.4, r * 0.7], [-r * 0.08, r * 1.02],
    [0, r * 1.14], [r * 0.25, r * 1.14], [r * 0.32, r], [len * 0.22, r * 0.95], [len * 0.225, r * 1.05], [len * 0.25, r * 1.05], [len * 0.255, r * 0.88],
    [len * 0.44, r * 0.82], [len * 0.445, r * 0.92], [len * 0.47, r * 0.92], [len * 0.475, r * 0.76], [len * 0.86, r * 0.62], [len * 0.865, r * 0.7], [len * 0.885, r * 0.7],
    [len * 0.89, r * 0.62], [len * 0.96, r * 0.82], [len * 0.985, r * 0.86], [len, r * 0.8], [len, r * 0.44],
  ], 'z', 28);
  c.turn('dark', 0, 0, b, [[len + 0.002, r * 0.44], [len - r * 2, r * 0.42], [len - r * 2, 0]], 'z', 18);
  for (const s of [1, -1]) {
    c.rod('bronze', [s * r * 0.7, 0, 0], [s * r * 1.75, 0, 0], r * 0.3, r * 0.3, 14);
    // Lifting handles over the balance point.
    c.within(s * r * 0.36, r * 0.86, len * 0.02, {}, () => c.ring('bronze', 0, 0, 0, r * 0.3, r * 0.08, 'x', 14));
  }
  c.box('bronze', 0, r * 1.12, b + r * 0.6, r * 0.34, r * 0.2, r * 0.5);
  // Owner's shield cast on the chase.
  c.ring('gunmetal', 0, r * 0.8, len * 0.2, r * 0.26, r * 0.05, 'y', 14);
}

/** Pyramid of round shot. */
export function shotPile(c: Craft, x: number, z: number, r: number, n: number, p: Paint = 'iron'): void {
  for (let k = 0; k < n; k++) for (let i = 0; i < n - k; i++) for (let j = 0; j < n - k; j++) {
    c.ball(p, x + (i - (n - 1 - k) / 2) * r * 2, r + k * r * 1.45, z + (j - (n - 1 - k) / 2) * r * 2, r);
  }
}

/** Sprung bench, foot rest and handwheel for a gun layer on the side `s`. */
export function layerSeat(c: Craft, x: number, y: number, z: number, s: number): void {
  c.box('leather', x, y, z, 0.34, 0.08, 0.32);
  c.box('leather', x, y + 0.22, z - 0.17, 0.32, 0.3, 0.06, 0.15);
  c.rod('gunmetal', [x, y, z], [x - s * 0.25, y - 0.3, z + 0.15], 0.035);
  c.rod('gunmetal', [x, y - 0.25, z], [x, y - 0.45, z + 0.5], 0.03);
  c.box('gunmetal', x, y - 0.45, z + 0.5, 0.34, 0.04, 0.16);
  c.within(x - s * 0.02, y + 0.35, z + 0.42, { pitch: 0.4 }, () => {
    c.ring('steel', 0, 0, 0, 0.17, 0.018, 'z', 18);
    for (let i = 0; i < 3; i++) c.rod('steel', [0, 0, 0], [Math.cos(i * 2.09) * 0.17, Math.sin(i * 2.09) * 0.17, 0], 0.012, 0.012, 4);
  });
}

/** One quick-firing flak barrel along +Z with cooling jacket, recoil spring and flash hider; breech at z = 0. */
function flakBarrel(c: Craft, x: number, y: number, len: number, r: number): void {
  c.box('gunmetal', x, y, -0.05, r * 3.6, r * 4.2, 0.75);
  c.box('steel', x, y + r * 2.2, -0.1, r * 1.8, r * 0.6, 0.45);
  c.turn('gunmetal', x, y, 0.3, [[0, r * 1.7], [0.1, r * 1.9], [0.5, r * 1.9], [0.55, r * 1.25], [len * 0.55, r * 1.1], [len * 0.56, r * 0.9], [len - 0.42, r * 0.72], [len - 0.4, r * 1.1], [len - 0.02, r * 1.55], [len, r * 1.5], [len, r * 0.8], [len - 0.3, r * 0.6]], 'z', 14);
  for (let i = 0; i < 6; i++) c.ring('steel', x, y, 0.42 + i * 0.075, r * 1.85, r * 0.2, 'z', 14);
}

/**
 * A part of the hull that turns round the vertical axis at `z` on a ring at height `y`; `make` still builds in the
 * hull's own coordinates. Drawn `k` times larger than life, so the weapon is what you notice first.
 */
export function turretAt(c: Craft, y: number, z: number, make: (c: Craft) => void, k = 1.25): void {
  c.within(0, y, z, { scale: k }, () => c.sub('turret', (t) => t.within(0, -y, -z, {}, () => make(t))));
}

/** Tracks as separate links round sprung road wheels, with the hull above them. `skirt` is the depth of the side plates (0 = open). */
export function trackedHull(c: Craft, p: Paint, len: number, w: number, o: { wheels?: number; radius?: number; skirt?: number } = {}): void {
  const h = len / 2;
  c.slab(p, [[h, 1.02], [h - 0.55, 0.52], [-h + 0.5, 0.48], [-h, 0.85], [-h + 0.05, 1.5], [h - 1.5, 1.5], [h - 0.1, 1.18]], w - 0.26);
  for (const s of [1, -1]) {
    // Broad tracks: they fill the space under the fenders and show their cleats at both ends.
    const x = s * (w / 2 + 0.2);
    // The run of the track: over the return rollers, round sprocket and idler, flat on the ground.
    const r = 0.42;
    const [z0, z1] = [-h + 0.5, h - 0.55];
    const flat = z1 - z0;
    const total = flat * 2 + TAU * r;
    const n = Math.round(total / 0.24);
    for (let i = 0; i < n; i++) {
      const d = (i / n) * total;
      let [z, y, a] = [0, 0, 0];
      if (d < flat) [z, y, a] = [z0 + d, 0.03, 0];
      else if (d < flat + Math.PI * r) {
        const t = (d - flat) / r;
        [z, y, a] = [z1 + Math.sin(t) * r, 0.03 + r - Math.cos(t) * r, t];
      } else if (d < flat * 2 + Math.PI * r) [z, y, a] = [z1 - (d - flat - Math.PI * r), 0.03 + r * 2, Math.PI];
      else {
        const t = (d - flat * 2 - Math.PI * r) / r;
        [z, y, a] = [z0 - Math.sin(t) * r, 0.03 + r + Math.cos(t) * r, Math.PI + t];
      }
      c.within(x, y, z, { pitch: a }, () => {
        c.box('iron', 0, 0, 0, 0.64, 0.07, 0.2);
        c.box('gunmetal', 0, -0.055, 0, 0.66, 0.06, 0.08);
      });
    }
    for (const z of [z0, z1]) {
      c.turn('greyDark', x, 0.45, z, [[-0.28, 0], [-0.28, 0.32], [-0.14, 0.37], [0.14, 0.37], [0.28, 0.32], [0.28, 0.2], [0.22, 0.16], [0.34, 0.12], [0.34, 0]].map(([a, b]) => [a * s, b]) as Array<[number, number]>, 'x', 18);
      for (let i = 0; i < 8; i++) c.ball('steel', x + s * 0.28, 0.45 + Math.cos(i * 0.785) * 0.24, z + Math.sin(i * 0.785) * 0.24, 0.035);
    }
    const wheels = o.wheels ?? 6;
    const R = o.radius ?? 0.3;
    const skirt = o.skirt ?? 0.36;
    for (let i = 0; i < wheels; i++) {
      const z = z0 + 0.62 + (i * (flat - 1.24)) / (wheels - 1);
      c.turn('tyre', x, R + 0.05, z, [[-0.27, R - 0.1], [-0.27, R - 0.03], [-0.22, R], [0.22, R], [0.27, R - 0.03], [0.27, R - 0.1]], 'x', 20);
      c.turn(p, x, R + 0.05, z, [[0.18, R - 0.09], [0.26, R - 0.09], [0.2, R * 0.4], [0.31, 0.1], [0.31, 0]].map(([a, b]) => [a * s, b]) as Array<[number, number]>, 'x', 16);
    }
    for (let i = 0; i < 3; i++) c.turn('greyDark', x, 0.78, z0 + flat * (0.22 + i * 0.28), [[-0.24, 0], [-0.24, 0.09], [0.24, 0.09], [0.24, 0]], 'x', 12);
    // Fender, tool stowage, hinged skirt plates.
    c.box(p, x, 1.02, -0.05, 0.74, 0.07, len - 1.1);
    c.box(p, x, 1.0, h - 0.48, 0.74, 0.06, 0.32, -0.3);
    // The owner's stripe along the fender, broad enough to read from above.
    c.box('owner', x + s * 0.375, 1.0, -0.05, 0.025, 0.2, len - 1.5);
    c.box('owner', x + s * 0.24, 1.062, -0.05, 0.28, 0.02, len - 1.5);
    if (skirt) for (let i = 0; i < 5; i++) {
      const d = (len - 1.7) / 5;
      c.box(p, x + s * 0.34, 0.98 - skirt / 2, -h + 0.95 + d * (i + 0.5), 0.04, skirt, d - 0.05, 0, 0, s * 0.06);
      c.box('greyDark', x + s * 0.36, 0.93, -h + 0.95 + d * (i + 0.5), 0.03, 0.05, 0.18);
    }
  }
}

export function headlamp(c: Craft, x: number, y: number, z: number, r = 0.12): void {
  c.turn('gunmetal', x, y, z, [[-r * 1.1, 0], [-r * 0.8, r * 0.7], [0, r * 1.1], [0.02, r * 1.1]], 'z', 14);
  c.turn('lamp', x, y, z, [[0.015, r * 0.95], [0.05, 0]], 'z', 14);
}

export function jerrycan(c: Craft, x: number, y: number, z: number, yaw = 0): void {
  c.within(x, y, z, { yaw }, () => {
    c.box('oliveDark', 0, 0.23, 0, 0.16, 0.44, 0.34);
    c.box('gunmetal', 0, 0.48, 0, 0.05, 0.05, 0.2);
    c.rod('oliveDark', [0, 0.44, 0.1], [0, 0.52, 0.16], 0.03);
  });
}

// --- Flak carriers -----------------------------------------------------------------------------

/** Industrial Era: a bonneted six-wheeled lorry with a four-barrelled flak mount on its bed. */
function flakTruck(): Group {
  const c = new Craft(1.1, { stout: 1.18 });
  // Ladder frame, axles, springs.
  for (const s of [1, -1]) c.box('oliveDark', s * 0.42, 0.82, -0.15, 0.13, 0.2, 6.5);
  for (const z of [2.35, -1.15, -2.35]) c.rod('gunmetal', [-0.95, 0.52, z], [0.95, 0.52, z], 0.08);
  c.rod('gunmetal', [0, 0.6, 1.5], [0, 0.55, -2.3], 0.055);
  // Bonnet with louvred sides, radiator shell, bumper.
  c.slab('olive', [[3.18, 0.9], [1.6, 0.9], [1.6, 1.92], [2.9, 1.8], [3.18, 1.62]], 1.06, 0, { y: 1.5, by: 0.12 });
  c.box('greyDark', 0, 1.32, 3.2, 0.86, 0.86, 0.07);
  for (let i = -4; i <= 4; i++) c.box('dark', i * 0.09, 1.3, 3.24, 0.045, 0.72, 0.03);
  c.turn('brass', 0, 1.8, 3.12, [[0, 0.07], [0.08, 0.05], [0.12, 0]], 'y', 10);
  c.box('oliveDark', 0, 0.8, 3.3, 1.95, 0.18, 0.09);
  for (const s of [1, -1]) c.box('oliveDark', s * 0.42, 0.82, 3.18, 0.12, 0.16, 0.24);
  for (const s of [1, -1]) {
    for (let i = 0; i < 6; i++) c.box('dark', s * 0.535, 1.25, 1.85 + i * 0.18, 0.02, 0.36, 0.05);
    headlamp(c, s * 0.66, 1.42, 3.12, 0.14);
    // Swept mudguard, running board, wheels.
    const guard: Array<[number, number]> = [[3.0, 0.78], [2.82, 1.06], [2.4, 1.18], [1.95, 1.08], [1.62, 0.72], [0.55, 0.66]];
    for (let i = 1; i < guard.length; i++) c.beam('olive', [s * 0.95, guard[i - 1][1], guard[i - 1][0]], [s * 0.95, guard[i][1], guard[i][0]], 0.46, 0.045);
    c.wheel(s * 0.98, 0.52, 2.35, 0.52, 0.28, s, 'olive');
    for (const z of [-1.15, -2.35]) {
      c.wheel(s * 0.78, 0.52, z, 0.52, 0.26, s, 'olive');
      c.wheel(s * 1.08, 0.52, z, 0.52, 0.26, s, 'olive');
    }
    for (const z of [-0.45, -3.05]) c.box('dark', s * 0.95, 0.72, z, 0.52, 0.42, 0.03);
    // Mirror on its arm, door with handle and owner's panel.
    c.rod('gunmetal', [s * 0.97, 2.25, 1.55], [s * 1.2, 2.35, 1.7], 0.015, 0.015, 4);
    c.box('gunmetal', s * 1.22, 2.3, 1.7, 0.04, 0.26, 0.16);
  }
  // Cab: doors, split windscreen, canvas top on hoops.
  c.slab('olive', [[1.62, 0.95], [0.35, 0.95], [0.35, 2.55], [1.42, 2.55], [1.62, 1.9]], 1.9);
  c.body('canvasDark', [[1.66, 0.96, 0.05, 2.6, 6], [1.3, 1.0, 0.13, 2.62, 5], [0.6, 1.0, 0.14, 2.62, 5], [0.24, 0.97, 0.06, 2.6, 6]], 20);
  for (const s of [1, -1]) {
    c.box('glass', s * 0.45, 2.24, 1.56, 0.78, 0.46, 0.03, -0.28);
    c.box('glass', s * 0.955, 2.24, 0.98, 0.02, 0.44, 0.74);
    c.box('dark', s * 0.957, 1.96, 0.98, 0.015, 0.03, 0.86);
    c.box('dark', s * 0.957, 1.55, 0.53, 0.015, 1.1, 0.02);
    c.box('owner', s * 0.965, 1.52, 1.0, 0.02, 0.44, 0.6);
    c.box('white', s * 0.972, 1.52, 1.0, 0.02, 0.09, 0.6);
    c.box('steel', s * 0.985, 1.82, 0.62, 0.03, 0.03, 0.12);
  }
  // Timber bed with stakes and dropped sides, tailboard, chains.
  c.box('oliveDark', 0, 1.02, -1.65, 2.2, 0.1, 3.7);
  for (let i = 0; i < 11; i++) c.box('wood', -1.08 + i * 0.216, 1.12, -1.65, 0.2, 0.08, 3.7);
  for (const s of [1, -1]) {
    for (const y of [1.28, 1.48]) c.box('wood', s * 1.22, y, -1.65, 0.06, 0.17, 3.7);
    for (let i = 0; i < 5; i++) c.box('oliveDark', s * 1.26, 1.34, -3.35 + i * 0.85, 0.05, 0.52, 0.08);
    c.box('owner', s * 1.29, 1.48, -1.65, 0.02, 0.15, 3.6);
    for (let i = 0; i < 2; i++) c.box('oliveDark', s * 0.78, 1.36, -3.1 + i * 0.52, 0.42, 0.36, 0.44);
    for (let i = 0; i < 4; i++) c.rod('brass', [s * (0.64 + i * 0.09), 1.54, -2.62], [s * (0.64 + i * 0.09), 1.72, -2.62], 0.032, 0.012, 8);
    jerrycan(c, s * 1.0, 0.68, 0.1, Math.PI / 2);
  }
  for (const y of [1.28, 1.48]) c.box('wood', 0, y, -3.52, 2.4, 0.17, 0.06);
  // Spare wheel behind the cab.
  c.within(0.62, 1.68, 0.22, { yaw: Math.PI / 2 }, () => c.wheel(0, 0, 0, 0.46, 0.22, 1, 'olive'));
  // The mount: pedestal, yoke, four barrels on a common cradle, drum magazines, shield and layers' seats.
  c.within(0, 1.16, -1.75, { scale: 1.25 }, () => c.sub('turret', (c) => {
    c.turn('oliveDark', 0, 0, 0, [[0, 0.82], [0.08, 0.82], [0.1, 0.5], [0.34, 0.42], [0.36, 0]], 'y', 24);
    for (const s of [1, -1]) {
      c.slab('oliveDark', [[-0.4, 0.3], [0.4, 0.3], [0.22, 1.2], [-0.12, 1.2]], 0.08, s * 0.52);
      layerSeat(c, s * 0.85, 0.75, -0.55, s);
    }
    c.within(0, 1.08, 0, { pitch: 0.82 }, () => {
      c.rod('steel', [-0.62, 0, 0], [0.62, 0, 0], 0.09, 0.09, 12);
      c.box('olive', 0, 0, -0.15, 0.78, 0.56, 0.62);
      c.sub('recoil-short', (b) => {
        for (const x of [-0.27, 0.27]) for (const y of [-0.17, 0.17]) flakBarrel(b, x, y, 2.6, 0.066);
      });
      for (const x of [-0.27, 0.27]) for (const y of [-0.17, 0.17]) {
        c.within(x * 1.95, y, 0.05, {}, () => c.turn('gunmetal', 0, 0, 0, [[-0.1, 0], [-0.1, 0.16], [0.1, 0.16], [0.1, 0]], 'x', 16));
      }
      // Slotted shield and a cartwheel sight.
      for (const s of [1, -1]) c.box('olive', s * 0.68, 0.05, 0.62, 0.62, 1.15, 0.05, 0, s * -0.25);
      c.box('olive', 0, 0.52, 0.66, 0.8, 0.3, 0.05);
      c.box('owner', 0.68, 0.18, 0.66, 0.34, 0.34, 0.03, 0, -0.25);
      c.box('owner', -0.68, 0.18, 0.66, 0.34, 0.34, 0.03, 0, 0.25);
      c.rod('steel', [0, 0.5, 0.3], [0, 0.88, 0.5], 0.016, 0.016, 4);
      for (const r of [0.06, 0.15]) c.ring('steel', 0, 0.95, 0.5, r, 0.01, 'z', 16);
    });
  }));
  return c.build();
}

/** A guided rocket along +Z, nose at `len`. */
function rocket(c: Craft, len: number, r: number): void {
  c.turn('white', 0, 0, 0, [[0, r * 0.8], [0.08, r], [len * 0.62, r], [len * 0.72, r * 0.98]], 'z', 18);
  c.turn('greyLight', 0, 0, 0, [[len * 0.72, r * 0.98], [len * 0.84, r * 0.74], [len * 0.94, r * 0.36], [len, 0]], 'z', 18);
  c.turn('red', 0, 0, 0, [[len * 0.66, r * 1.015], [len * 0.7, r * 1.01]], 'z', 18);
  c.turn('dark', 0, 0, 0, [[0.012, 0], [0, r * 0.75]], 'z', 14);
  for (const k of [0.3, 0.5]) c.turn('greyDark', 0, 0, 0, [[len * k, r * 1.01], [len * k + 0.03, r * 1.01]], 'z', 18);
  for (let i = 0; i < 4; i++) {
    c.within(0, 0, 0, { roll: i * (Math.PI / 2) + Math.PI / 4 }, () => {
      c.fin('greyDark', [[r * 0.9, 0, len * 0.17, len * 0.16, 0.03], [r * 2.5, 0, len * 0.09, len * 0.08, 0.02]]);
      c.fin('greyDark', [[r * 0.9, 0, len * 0.56, len * 0.1, 0.03], [r * 2.0, 0, len * 0.5, len * 0.05, 0.02]]);
    });
  }
}

/** Modern Era: a tracked rocket carrier with four rockets on a raised launcher and a radar. */
function rocketCarrier(): Group {
  const c = new Craft(1.0, { stout: 1.18 });
  trackedHull(c, 'olive', 6.6, 2.1);
  // Glacis, driver's hatch and vision blocks, deck grilles, exhaust, tow hooks.
  c.slab('olive', [[2.55, 1.45], [2.35, 1.78], [0.9, 1.84], [0.8, 1.45]], 1.7);
  for (const x of [-0.42, 0, 0.42]) c.box('glass', x, 1.68, 2.48, 0.3, 0.14, 0.04, -0.4);
  c.turn('oliveDark', -0.4, 1.82, 1.55, [[0, 0.3], [0.06, 0.28], [0.08, 0]], 'y', 18);
  c.box('gunmetal', -0.4, 1.92, 1.3, 0.24, 0.05, 0.06);
  for (let i = 0; i < 7; i++) c.box('dark', 0.45, 1.525, -2.75 + i * 0.12, 0.8, 0.02, 0.055);
  c.rod('heat', [-0.9, 1.6, -2.0], [-0.9, 1.6, -3.2], 0.12, 0.12, 14);
  for (const s of [1, -1]) {
    headlamp(c, s * 0.82, 1.28, 3.15, 0.1);
    c.rod('steel', [s * 0.6, 0.85, 3.22], [s * 0.6, 0.72, 3.36], 0.05);
    c.box('oliveDark', s * 1.28, 1.2, -1.9, 0.5, 0.3, 1.1);
    c.rod('wood', [s * 1.42, 1.1, 0.3], [s * 1.42, 1.1, 1.7], 0.025);
    c.box('gunmetal', s * 1.42, 1.1, 1.75, 0.2, 0.03, 0.24);
    c.rod('gunmetal', [s * 0.95, 1.5, -3.1], [s * 0.95, 3.0, -3.3], 0.014, 0.006, 4);
  }
  turretAt(c, 1.5, -0.7, (c) => {
    // Turntable, cabin with owner's panels, and the launcher arms.
    c.turn('oliveDark', 0, 1.5, -0.7, [[0, 1.0], [0.1, 1.0], [0.14, 0.85], [0.3, 0.8]], 'y', 28);
    c.slab('olive', [[0.05, 1.78], [-0.1, 2.55], [-1.2, 2.62], [-1.45, 1.78]], 1.0);
    for (const s of [1, -1]) {
      c.box('owner', s * 0.51, 2.2, -0.7, 0.03, 0.42, 0.8);
      c.box('white', s * 0.518, 2.2, -0.7, 0.03, 0.08, 0.8);
      c.slab('oliveDark', [[-1.3, 1.8], [-0.2, 1.8], [-0.5, 2.55], [-0.95, 2.55]], 0.09, s * 0.62);
      c.rod('steel', [s * 0.7, 1.9, -0.1], [s * 0.7, 2.75, 0.2], 0.06, 0.045);
    }
    c.rod('gunmetal', [-1.25, 2.45, -0.75], [1.25, 2.45, -0.75], 0.09, 0.09, 12);
    c.within(0, 2.45, -0.75, { pitch: 0.6 }, () => {
      for (const s of [1, -1]) {
        c.box('oliveDark', s * 0.98, 0.06, 0.1, 0.9, 0.09, 0.9);
        for (const k of [0, 1]) {
          const x = s * (0.72 + k * 0.52);
          c.box('oliveDark', x, 0.14, 0.15, 0.09, 0.1, 2.9);
          c.within(x, 0.36, -1.35, {}, () => rocket(c, 3.5, 0.145));
        }
      }
    });
    // Search radar: a curved mesh reflector with ribs, turning on its mast.
    c.rod('oliveDark', [0, 2.6, -1.15], [0, 3.45, -1.15], 0.1, 0.07, 10);
    c.spin('y', 0, 3.5, -1.15, (r) => {
      r.turn('gunmetal', 0, -0.05, 0, [[0, 0.13], [0.12, 0.13], [0.12, 0]], 'y', 14);
      const at = (a: number, y: number): V => [Math.sin(a) * 1.15, y, 0.95 - Math.cos(a) * 1.15];
      for (let i = 0; i < 8; i++) {
        const [a, b] = [-0.62 + i * 0.155, -0.62 + (i + 1) * 0.155];
        for (let k = 0; k < 5; k++) r.rod('steel', at(a, 0.1 + k * 0.14), at(b, 0.1 + k * 0.14), 0.017, 0.017, 4);
        r.rod('olive', at(a, 0.06), at(a, 0.7), 0.022, 0.022, 4);
      }
      r.rod('olive', at(0.62, 0.06), at(0.62, 0.7), 0.022, 0.022, 4);
      r.rod('steel', [0, 0.05, 0], [0, 0.35, 0.6], 0.025, 0.02, 5);
      r.box('dark', 0, 0.38, 0.62, 0.2, 0.14, 0.1);
    });
  });
  return c.build();
}

/** The pulse projector shared by crawler and tower: coils in a cage round a glowing core, along +Z. */
function pulseHead(c: Craft, coils: number): void {
  c.turn('gunmetal', 0, 0, 0, [[-0.95, 0], [-0.95, 0.24], [-0.8, 0.34], [-0.2, 0.36], [-0.15, 0.28], [0.35, 0.3], [0.4, 0.42], [0.5, 0.42], [0.52, 0.2]], 'z', 26);
  for (let i = 0; i < 5; i++) c.ring('greyDark', 0, 0, -0.75 + i * 0.13, 0.36, 0.03, 'z', 26);
  c.rod('glow', [0, 0, 0.4], [0, 0, 0.75 + coils * 0.34], 0.07, 0.035, 10);
  const r = (i: number) => 0.62 - i * 0.075;
  for (let i = 0; i < coils; i++) {
    const z = 0.65 + i * 0.34;
    c.turn('ceramic', 0, 0, z, [[-0.06, r(i) - 0.07], [-0.06, r(i)], [0.06, r(i)], [0.06, r(i) - 0.07], [-0.06, r(i) - 0.07]], 'z', 30);
    c.ring('glow', 0, 0, z, r(i) - 0.085, 0.018, 'z', 30);
    c.ring('gunmetal', 0, 0, z, r(i) + 0.01, 0.018, 'z', 30);
  }
  for (let k = 0; k < 4; k++) {
    const a = k * (Math.PI / 2) + Math.PI / 4;
    const at = (rr: number, z: number): V => [Math.cos(a) * rr, Math.sin(a) * rr, z];
    c.rod('gunmetal', at(0.4, 0.42), at(r(0) + 0.02, 0.62), 0.04);
    c.rod('gunmetal', at(r(0) + 0.02, 0.62), at(r(coils - 1) + 0.02, 0.68 + (coils - 1) * 0.34), 0.035, 0.028);
  }
}

/** Nuclear Era: a low crawler whose coils throw pulses into the sky. */
function pulseCrawler(): Group {
  const c = new Craft(0.8, { stout: 1.18 });
  trackedHull(c, 'ceramic', 6.4, 2.2);
  // Faceted superstructure, sensor strip, armour tiles, radiators.
  c.slab('ceramic', [[2.7, 1.45], [2.15, 1.95], [0.7, 2.1], [-2.4, 2.1], [-2.95, 1.7], [-2.95, 1.45]], 2.1, 0, { y: 1.8, by: 0.22 });
  c.box('glass', 0, 1.77, 2.4, 1.4, 0.13, 0.05, -0.75);
  c.box('glow', 0, 1.62, 2.57, 1.4, 0.03, 0.03, -0.75);
  for (const s of [1, -1]) {
    headlamp(c, s * 0.8, 1.32, 3.1, 0.08);
    for (let i = 0; i < 4; i++) c.box('greyLight', s * 1.03, 1.66, 1.4 - i * 1.05, 0.06, 0.34, 0.95, 0, 0, s * 0.12);
    for (let i = 0; i < 6; i++) c.box('dark', s * 0.5, 2.11, -1.55 - i * 0.13, 0.6, 0.03, 0.06);
    c.box('owner', s * 0.6, 2.115, 1.05, 0.34, 0.03, 0.75);
    c.rod('gunmetal', [s * 0.8, 2.0, -2.4], [s * 0.8, 3.0, -2.6], 0.014, 0.006, 4);
  }
  turretAt(c, 2.08, -0.35, (c) => {
    // Turntable and yoke carrying the projector.
    c.turn('gunmetal', 0, 2.08, -0.35, [[0, 0.95], [0.08, 0.95], [0.1, 0.8], [0.26, 0.74], [0.26, 0]], 'y', 32);
    c.ring('glow', 0, 2.19, -0.35, 0.82, 0.018, 'y', 36);
    for (const s of [1, -1]) {
      c.slab('ceramic', [[-0.95, 2.3], [0.25, 2.3], [-0.05, 3.15], [-0.6, 3.15]], 0.16, s * 0.52);
      c.box('owner', s * 0.61, 2.66, -0.35, 0.03, 0.42, 0.4);
      c.rod('steel', [s * 0.42, 2.35, 0.2], [s * 0.36, 2.85, 0.15], 0.05);
    }
    c.within(0, 2.95, -0.33, { pitch: 0.78 }, () => pulseHead(c, 4));
  });
  return c.build();
}

// --- Siege engines and field guns ------------------------------------------------------------------

/** Iron strap round a timber. */
export function strap(c: Craft, x: number, y: number, z: number, w: number, h: number, d: number): void {
  c.box('iron', x, y, z, w, h, d);
}

/** Bundle of twisted rope across X. */
export function skein(c: Craft, y: number, z: number, half: number, r: number): void {
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * TAU;
    c.rod('rope', [-half, y + Math.cos(a) * r * 0.62, z + Math.sin(a) * r * 0.62], [half, y + Math.cos(a + 1.4) * r * 0.62, z + Math.sin(a + 1.4) * r * 0.62], r * 0.42, r * 0.42, 6);
  }
}

/** Stone to Iron Age: a wheeled catapult (one arm in a rope skein, with a sling cup). `tower` leaves off wheels and pennant. */
function catapult(c: Craft, tower = false): void {
  const y = tower ? 0.16 : 0.62;
  const w = 0.72;
  for (const s of [1, -1]) {
    c.beam('wood', [s * w, y, -1.9], [s * w, y, 1.9], 0.24, 0.3);
    for (const z of [-1.65, -0.5, 1.2, 1.78]) strap(c, s * w, y, z, 0.27, 0.33, 0.07);
    // Uprights and raking braces that take the blow of the arm.
    c.beam('wood', [s * w, y, 0.72], [s * w, y + 1.75, 0.6], 0.22, 0.26);
    c.beam('woodDark', [s * w, y + 0.1, 1.72], [s * w, y + 1.4, 0.72], 0.15, 0.18);
    c.beam('woodDark', [s * w, y + 0.1, -0.35], [s * w, y + 1.3, 0.55], 0.14, 0.16);
    strap(c, s * w, y + 1.32, 0.62, 0.26, 0.09, 0.32);
    c.ball('iron', s * (w + 0.13), y + 1.32, 0.62, 0.05);
    // Skein washers with their levers.
    c.turn('bronze', s * (w + 0.12), y + 0.02, 0.05, [[0, 0.27], [0.09, 0.27], [0.1, 0.2], [0.1, 0]].map(([a, b]) => [a * s, b]) as Array<[number, number]>, 'x', 18);
    c.box('iron', s * (w + 0.26), y + 0.02, 0.05, 0.05, 0.62, 0.07, 0.5);
    if (!tower) for (const z of [-1.3, 1.3]) c.spoked(s * (w + 0.36), 0.55, z, 0.55, 0.13, 10);
  }
  if (!tower) for (const z of [-1.3, 1.3]) c.rod('woodDark', [-w - 0.5, 0.55, z], [w + 0.5, 0.55, z], 0.075);
  for (const z of [-1.8, 0.95, 1.82]) c.beam('wood', [-w, y, z], [w, y, z], 0.2, 0.22);
  // Cross-head with its padded stop of hides.
  c.beam('wood', [-w - 0.18, y + 1.78, 0.6], [w + 0.18, y + 1.78, 0.6], 0.26, 0.24);
  c.rod('leather', [-0.36, y + 1.62, 0.44], [0.36, y + 1.62, 0.44], 0.17, 0.17, 14);
  for (const x of [-0.27, 0, 0.27]) c.ring('rope', x, y + 1.62, 0.44, 0.175, 0.025, 'x', 14);
  skein(c, y + 0.02, 0.05, w, 0.2);
  // The arm, drawn down to the winch, bound with rope, a stone in its cup.
  c.within(0, y + 0.05, 0.05, { pitch: Math.PI - 0.42 }, () => c.sub('arm', (a) => {
    a.rod('wood', [0, 0, -0.18], [0, 0, 2.05], 0.12, 0.085, 10);
    for (const z of [0.35, 0.42, 0.49, 1.3, 1.37, 1.75]) a.ring('rope', 0, 0, z, 0.11, 0.025, 'z', 12);
    // Turned back upright: the cup opens to the sky.
    a.within(0, 0, 2.12, { pitch: Math.PI + 0.42 }, () => {
      a.turn('woodDark', 0, 0.02, 0, [[0, 0], [0.02, 0.17], [0.14, 0.28], [0.17, 0.28], [0.08, 0.17], [0.06, 0]], 'y', 18);
      a.sub('load', (l) => l.ball('stone', 0, 0.24, 0, 0.2));
    });
  }));
  const cup: V = [0, y + 0.05 + Math.sin(0.42) * 2.12, 0.05 - Math.cos(0.42) * 2.12];
  // Winch with bars and ratchet, rope up to the arm.
  c.rod('wood', [-w - 0.2, y + 0.3, -1.45], [w + 0.2, y + 0.3, -1.45], 0.1, 0.1, 10);
  for (const s of [1, -1]) {
    c.beam('wood', [s * w, y + 0.1, -1.45], [s * w, y + 0.42, -1.45], 0.16, 0.22);
    for (const a of [0.4, 0.4 + Math.PI / 2]) c.rod('woodDark', [s * (w + 0.24), y + 0.3 - Math.sin(a) * 0.36, -1.45 - Math.cos(a) * 0.36], [s * (w + 0.24), y + 0.3 + Math.sin(a) * 0.36, -1.45 + Math.cos(a) * 0.36], 0.028);
  }
  for (let i = 0; i < 6; i++) c.ring('rope', -0.13 + i * 0.05, y + 0.3, -1.45, 0.115, 0.024, 'x', 12);
  c.sub('load', (l) => l.rod('rope', [0, y + 0.4, -1.45], [0, cup[1] - 0.08, cup[2] + 0.35], 0.022, 0.022, 5));
  if (!tower) {
    // Pennant and a rack of stones between the beams.
    c.rod('wood', [w, y + 1.85, 0.6], [w, y + 2.9, 0.6], 0.028);
    c.slab('ownerCloth', [[0.58, y + 2.88], [-0.32, y + 2.7], [0.58, y + 2.48]], 0.02, w);
    c.box('woodDark', 0, y - 0.12, 1.4, 1.2, 0.06, 0.6);
    for (const [x, z] of [[-0.3, 1.4], [0.05, 1.32], [0.35, 1.45]]) c.ball('stone', x, y + 0.07, z, 0.16);
    c.box('ownerCloth', 0, y + 1.78, 0.735, 0.9, 0.2, 0.02);
  }
}

/** Medieval Era: a counterweight trebuchet on a braced frame. */
function trebuchet(): Group {
  const c = new Craft(0.3);
  const top = 3.35;
  for (const s of [1, -1]) {
    const x = s * 0.72;
    c.beam('wood', [x, 0.5, -2.2], [x, 0.5, 2.2], 0.22, 0.26);
    // A-frame: two legs, a king post, a tie half way up, straps and pegs.
    c.beam('wood', [x, 0.55, 1.35], [x, top, 0.08], 0.19, 0.22);
    c.beam('wood', [x, 0.55, -1.35], [x, top, -0.08], 0.19, 0.22);
    c.beam('wood', [x, 0.55, 0], [x, top + 0.12, 0], 0.17, 0.2);
    c.beam('woodDark', [x, 1.7, -0.82], [x, 1.7, 0.82], 0.13, 0.15);
    c.beam('woodDark', [x, 0.55, 0.75], [x, 1.7, 0.05], 0.1, 0.12);
    c.beam('woodDark', [x, 0.55, -0.75], [x, 1.7, -0.05], 0.1, 0.12);
    c.box('iron', x, top + 0.04, 0, 0.27, 0.24, 0.3);
    c.turn('iron', x + s * 0.13, top + 0.04, 0, [[0, 0.13], [0.06, 0.13], [0.09, 0.07], [0.09, 0]].map(([a, b]) => [a * s, b]) as Array<[number, number]>, 'x', 14);
    for (const z of [-2.0, -1.35, 0, 1.35, 2.0]) strap(c, x, 0.5, z, 0.25, 0.29, 0.06);
    // Outriggers hold the frame upright.
    c.beam('woodDark', [s * 1.35, 0.5, 0], [x, 2.0, 0], 0.12, 0.14);
    for (const z of [-1.7, 1.7]) c.spoked(s * 1.08, 0.46, z, 0.46, 0.13, 8);
  }
  for (const z of [-1.7, 1.7]) c.rod('woodDark', [-1.2, 0.46, z], [1.2, 0.46, z], 0.07);
  for (const z of [-2.1, 0, 2.1]) c.beam('wood', [-1.4 + Math.abs(z) * 0.3, 0.5, z], [1.4 - Math.abs(z) * 0.3, 0.5, z], 0.17, 0.2);
  c.rod('iron', [-0.8, top + 0.04, 0], [0.8, top + 0.04, 0], 0.07, 0.07, 10);
  // The beam at rest: long arm drawn down behind, weight box swinging in front.
  const a = 0.62;
  const on = (t: number): V => [0, top + 0.04 + Math.sin(a) * t, Math.cos(a) * t];
  c.within(0, top + 0.04, 0, { pitch: a }, () => c.sub('arm-long', (b) => {
    b.beam('wood', [0, 0, -3.55], [0, 0, 1.35], 0.17, 0.2);
    b.beam('woodDark', [0, 0, -1.2], [0, 0, 1.3], 0.23, 0.26);
    for (const t of [-3.1, -2.4, -1.7, -1.1, -0.5, 0.5, 1.15]) b.box(t < -1.2 ? 'rope' : 'iron', 0, 0, t, t < -1.2 ? 0.2 : 0.26, t < -1.2 ? 0.23 : 0.29, 0.1);
    b.within(0, 0, 1.3, { pitch: -a }, () => b.sub('hang', (h) => {
      for (const s of [1, -1]) h.beam('iron', [s * 0.17, 0, 0], [s * 0.22, -0.75, 0], 0.05, 0.09);
      h.rod('iron', [-0.24, 0, 0], [0.24, 0, 0], 0.05);
      // Box of planks, bound in iron, heaped with stones.
      const by = -1.55;
      h.slab('woodDark', [[-0.42, by], [0.42, by], [0.58, by + 0.85], [-0.58, by + 0.85]], 0.98);
      for (const y of [0.16, 0.66]) h.box('iron', 0, by + y, 0, 1.02, 0.07, 0.9 + y * 0.36);
      for (const s of [1, -1]) h.box('ownerCloth', s * 0.505, by + 0.42, 0, 0.02, 0.4, 0.5);
      for (const [x, z, r] of [[-0.28, -0.2, 0.2], [0.05, 0.2, 0.22], [0.3, -0.12, 0.19], [-0.25, 0.28, 0.17], [0.02, -0.28, 0.18]]) h.ball('stone', x, by + 0.88, z, r);
    }));
  }));
  // Sling: ropes to a leather pouch with the shot in the trough, and the line down to the windlass.
  c.sub('load', (l) => {
    const tip = on(-3.5);
    for (const s of [1, -1]) l.rod('rope', [0, tip[1], tip[2]], [s * 0.13, 0.78, -0.95], 0.02, 0.02, 4);
    l.body('leather', [[-0.65, 0.08, 0.05, 0.75], [-0.95, 0.2, 0.13, 0.74], [-1.25, 0.08, 0.05, 0.75]], 12);
    l.ball('stone', 0, 0.85, -0.95, 0.17);
    l.rod('rope', [0, 1.05, -1.95], on(-3.1), 0.022, 0.022, 4);
  });
  c.box('wood', 0, 0.62, -0.5, 0.5, 0.06, 3.0);
  // Windlass at the back.
  c.rod('wood', [-0.95, 0.95, -1.95], [0.95, 0.95, -1.95], 0.11, 0.11, 12);
  for (const s of [1, -1]) {
    c.beam('wood', [s * 0.72, 0.55, -1.95], [s * 0.72, 1.12, -1.95], 0.15, 0.2);
    for (const q of [0.3, 1.35, 2.4]) c.rod('woodDark', [s * 0.98, 0.95 - Math.sin(q) * 0.45, -1.95 - Math.cos(q) * 0.45], [s * 0.98, 0.95 + Math.sin(q) * 0.45, -1.95 + Math.cos(q) * 0.45], 0.03);
  }
  for (let i = 0; i < 7; i++) c.ring('rope', -0.15 + i * 0.05, 0.95, -1.95, 0.125, 0.025, 'x', 12);
  // Banner on the king posts.
  c.rod('wood', [0.72, top, 0], [0.72, top + 1.2, 0], 0.03);
  c.slab('ownerCloth', [[-0.02, top + 1.18], [-0.95, top + 1.0], [-0.02, top + 0.72]], 0.02, 0.72);
  return c.build();
}

/** Gunpowder Era: a bronze field gun on a split-trail carriage with spoked wheels. */
function fieldCannon(): Group {
  const c = new Craft(0.35);
  const R = 0.78;
  for (const s of [1, -1]) {
    c.spoked(s * 0.78, R, 0.1, R, 0.12, 14);
    // Cheeks sweep down into the trail.
    c.slab('wood', [[0.75, 0.82], [0.72, 1.02], [0.3, 1.08], [-0.55, 0.9], [-2.45, 0.16], [-2.55, 0.02], [-2.35, 0.0], [-0.5, 0.58], [0.4, 0.66]], 0.13, s * 0.29);
    for (const [z, y] of [[0.5, 0.88], [-0.4, 0.78], [-1.2, 0.48]]) {
      strap(c, s * 0.29, y, z, 0.15, 0.06, 0.34);
      c.ball('iron', s * 0.37, y, z, 0.035);
    }
    c.box('iron', s * 0.29, 1.1, 0.1, 0.15, 0.08, 0.34);
    // Limber chests by the axle, chains, rammer and sponge slung on the cheeks.
    c.box('woodDark', s * 0.53, 1.02, 0.12, 0.3, 0.26, 0.5);
    c.box('ownerCloth', s * 0.53, 1.16, 0.12, 0.31, 0.03, 0.51);
    strap(c, s * 0.53, 1.02, 0.12, 0.32, 0.05, 0.52);
    c.rod('wood', [s * 0.4, 0.86, 0.5], [s * 0.4, 0.3, -1.9], 0.022);
    c.turn(s > 0 ? 'canvas' : 'iron', s * 0.4, 0.88, 0.5, [[0, 0], [0, 0.07], [0.2, 0.07], [0.2, 0]], 'z', 10);
  }
  c.rod('woodDark', [-0.86, R, 0.1], [0.86, R, 0.1], 0.1, 0.1, 10);
  for (const [z, y] of [[0.45, 0.8], [-0.7, 0.62], [-1.6, 0.3], [-2.35, 0.1]]) c.beam('woodDark', [-0.29, y, z], [0.29, y, z], 0.12, 0.13);
  c.ring('iron', 0, 0.16, -2.62, 0.11, 0.03, 'y', 14);
  c.rod('wood', [0, 0.25, -2.2], [0, 0.75, -2.75], 0.03);
  // Elevating screw under the breech.
  c.rod('iron', [0, 0.55, -0.72], [0, 1.02, -0.72], 0.045);
  c.rod('iron', [-0.16, 0.72, -0.72], [0.16, 0.72, -0.72], 0.022);
  c.within(0, 1.17, 0.12, { pitch: 0.1 }, () => c.sub('recoil-short', (b) => bronzeBarrel(b, 2.6, 0.285)));
  shotPile(c, 0.62, -1.25, 0.095, 3);
  c.turn('woodDark', -0.68, 0, -1.2, [[0, 0.17], [0.34, 0.2], [0.34, 0.17], [0.08, 0.15], [0.08, 0]], 'y', 14);
  c.turn('iron', -0.68, 0, -1.2, [[0.08, 0.18], [0.12, 0.184]], 'y', 14);
  return c.build();
}

/** A long steel gun along +Z with recoil cylinders and muzzle brake; trunnions at the origin. */
export function howitzerBarrel(c: Craft, len: number, r: number): void {
  c.box('gunmetal', 0, 0, -0.95, r * 3.1, r * 3.3, 0.6);
  c.box('steel', 0, 0, -1.27, r * 2.0, r * 2.4, 0.07);
  c.rod('steel', [r * 1.4, r, -1.2], [r * 2.4, r * 1.6, -1.35], 0.025);
  c.turn('oliveDark', 0, 0, -0.65, [[0, r * 1.45], [0.8, r * 1.4], [0.85, r * 1.15], [len * 0.45, r * 1.05], [len * 0.455, r * 0.88], [len - 0.45, r * 0.72], [len - 0.44, r]], 'z', 22);
  c.turn('gunmetal', 0, 0, len - 1.09, [[0, r], [0.02, r * 1.35], [0.14, r * 1.35], [0.15, r * 0.95], [0.22, r * 0.95], [0.23, r * 1.35], [0.38, r * 1.3], [0.4, r * 1.1], [0.4, r * 0.6], [0.1, r * 0.55]], 'z', 20);
  // Cradle under the barrel, recuperator above.
  c.box('olive', 0, -r * 1.75, 0.15, r * 2.0, r * 1.1, 1.9);
  for (const s of [1, -1]) c.turn('olive', s * r * 0.75, r * 1.75, -0.7, [[0, 0], [0, r * 0.52], [1.7, r * 0.52], [1.75, r * 0.3], [2.05, r * 0.3], [2.05, 0]], 'z', 12);
}

/** Industrial Era: a steel howitzer with a gun shield on split trails. */
function howitzer(): Group {
  const c = new Craft(0.7, { stout: 1.18 });
  for (const s of [1, -1]) {
    c.wheel(s * 0.98, 0.58, 0.25, 0.58, 0.24, s, 'olive');
    // Trails spread behind, each ending in a spade.
    c.beam('olive', [s * 0.36, 0.62, 0.0], [s * 1.05, 0.2, -3.2], 0.17, 0.21);
    for (const t of [0.3, 0.7]) c.box('oliveDark', s * (0.36 + 0.69 * t), 0.62 - 0.42 * t + 0.02, -3.2 * t, 0.2, 0.25, 0.09, 0, s * -0.21);
    c.box('gunmetal', s * 1.08, 0.14, -3.32, 0.52, 0.42, 0.05, 0.5, s * -0.21);
    c.rod('steel', [s * 0.98, 0.45, -2.9], [s * 1.2, 0.5, -2.75], 0.025);
    // Shield: sloped wings with a rolled edge, rivets and the owner's bar.
    c.box('olive', s * 0.66, 1.18, 0.62, 0.86, 1.1, 0.05, 0.2, s * 0.22);
    c.box('olive', s * 0.66, 0.5, 0.66, 0.6, 0.35, 0.04, -0.3, s * 0.1);
    c.box('owner', s * 0.72, 1.36, 0.685, 0.62, 0.34, 0.03, 0.2, s * 0.22);
    c.box('dark', s * 0.4, 1.42, 0.665, 0.12, 0.07, 0.04, 0.2, s * 0.22);
    c.slab('oliveDark', [[-0.42, 0.7], [0.42, 0.7], [0.2, 1.28], [-0.2, 1.28]], 0.08, s * 0.24);
  }
  layerSeat(c, 0.62, 0.86, -0.55, 1);
  layerSeat(c, -0.62, 0.86, -0.55, -1);
  c.rod('gunmetal', [-0.95, 0.58, 0.25], [0.95, 0.58, 0.25], 0.09, 0.09, 10);
  c.turn('oliveDark', 0, 0.55, 0.05, [[0, 0.42], [0.14, 0.4], [0.16, 0]], 'y', 18);
  c.within(0, 1.22, 0.05, { pitch: 0.34, scale: [1.4, 1.4, 1] }, () => c.sub('recoil', (b) => howitzerBarrel(b, 3.7, 0.125)));
  // Shells stacked by the trail.
  for (let i = 0; i < 4; i++) {
    const x = 0.02 + (i - 1.5) * 0.16;
    c.rod('brass', [x, 0.075, -2.35], [x, 0.075, -1.95], 0.07, 0.07, 10);
    c.turn('oliveDark', x, 0.075, -1.95, [[0, 0.07], [0.12, 0.065], [0.3, 0]], 'z', 10);
  }
  return c.build();
}

/** Six by six lorry with an armoured cab, used by the rocket artillery. */
function rocketTruck(): Group {
  const c = new Craft(1.1, { stout: 1.18 });
  for (const s of [1, -1]) {
    c.box('oliveDark', s * 0.45, 0.88, -0.2, 0.15, 0.24, 6.7);
    for (const z of [2.35, -1.3, -2.55]) {
      c.wheel(s * 1.02, 0.58, z, 0.58, 0.38, s, 'olive');
      c.box('oliveDark', s * 1.02, 1.24, z, 0.5, 0.06, 1.24);
    }
    c.box('oliveDark', s * 1.0, 0.8, 0.55, 0.42, 0.5, 1.2);
    c.box('dark', s * 1.22, 0.8, 0.55, 0.02, 0.36, 1.0);
    jerrycan(c, s * 1.08, 1.02, -0.4, Math.PI / 2);
  }
  for (const z of [2.35, -1.3, -2.55]) c.rod('gunmetal', [-0.95, 0.58, z], [0.95, 0.58, z], 0.09);
  // Cab over the front axle: raked screen, doors, roof hatch, bull bar.
  c.slab('olive', [[3.35, 1.0], [1.3, 1.0], [1.3, 2.72], [2.75, 2.72], [3.32, 1.85]], 2.16, 0, { y: 2.2, by: 0.1 });
  for (const s of [1, -1]) {
    c.box('glass', s * 0.49, 2.28, 3.06, 0.84, 0.78, 0.04, -0.58);
    c.box('glass', s * 1.045, 2.26, 2.3, 0.03, 0.5, 0.78, 0, 0, s * 0.12);
    c.box('dark', s * 1.083, 1.6, 2.78, 0.012, 1.1, 0.025);
    c.box('dark', s * 1.083, 1.6, 1.82, 0.012, 1.1, 0.025);
    c.box('owner', s * 1.086, 1.62, 2.3, 0.02, 0.46, 0.92);
    c.box('owner', s * 1.11, 1.17, -1.55, 0.02, 0.13, 3.7);
    c.box('steel', s * 1.1, 1.86, 2.62, 0.03, 0.04, 0.14);
    headlamp(c, s * 0.8, 1.22, 3.36, 0.12);
    c.rod('gunmetal', [s * 1.05, 2.45, 3.0], [s * 1.32, 2.5, 3.05], 0.016, 0.016, 4);
    c.box('gunmetal', s * 1.33, 2.36, 3.05, 0.05, 0.42, 0.18);
    c.rod('gunmetal', [s * 0.62, 0.8, 3.55], [s * 0.62, 1.6, 3.5], 0.035);
  }
  for (const y of [0.95, 1.3, 1.6]) c.rod('gunmetal', [-0.8, y, 3.54], [0.8, y, 3.54], 0.03);
  for (let i = 0; i < 5; i++) c.box('dark', 0, 1.1 + i * 0.1, 3.36, 1.0, 0.045, 0.04);
  c.box('oliveDark', 0, 0.82, 3.46, 2.2, 0.24, 0.12);
  c.turn('oliveDark', 0.42, 2.72, 2.0, [[0, 0.36], [0.07, 0.34], [0.09, 0]], 'y', 18);
  // Bed, stowage, spare wheel, stabiliser legs.
  c.box('oliveDark', 0, 1.16, -1.55, 2.2, 0.14, 4.0);
  c.box('olive', -0.55, 1.62, 0.68, 0.95, 0.8, 0.62);
  c.within(0.55, 1.78, 0.75, { yaw: Math.PI / 2 }, () => c.wheel(0, 0, 0, 0.5, 0.26, 1, 'olive'));
  for (const s of [1, -1]) {
    c.rod('steel', [s * 0.95, 1.1, -3.45], [s * 1.0, 0.25, -3.45], 0.06);
    c.turn('gunmetal', s * 1.0, 0.18, -3.45, [[0, 0.2], [0.07, 0.17], [0.09, 0]], 'y', 14);
  }
  turretAt(c, 1.22, -2.0, (c) => {
    // Launcher: twelve tubes in a braced frame on a turntable, two rams beneath.
    c.turn('oliveDark', 0, 1.22, -2.0, [[0, 0.95], [0.12, 0.92], [0.16, 0.7], [0.28, 0.66], [0.28, 0]], 'y', 26);
    for (const s of [1, -1]) {
      c.slab('olive', [[-2.9, 1.45], [-1.6, 1.45], [-2.3, 2.12], [-2.75, 2.12]], 0.1, s * 0.6);
      c.rod('steel', [s * 0.3, 1.5, -1.2], [s * 0.3, 2.15, -1.15], 0.06, 0.05);
    }
    c.within(0, 2.02, -2.5, { pitch: 0.42 }, () => tubeRack(c, 4, 3, 3.2, 0.17));
  });
  return c.build();
}

/** Bank of launch tubes along +Z, resting on the frame's origin near the back. */
export function tubeRack(c: Craft, across: number, up: number, len: number, r: number): void {
  const step = r * 2.25;
  const w = across * step;
  for (let j = 0; j < up; j++) for (let i = 0; i < across; i++) {
    const x = (i - (across - 1) / 2) * step;
    const y = r * 1.3 + j * step;
    c.turn('olive', x, y, -0.55, [[0, r * 0.75], [0, r], [len, r], [len, r * 0.84], [len - 0.35, r * 0.82]], 'z', 16);
    c.turn('dark', x, y, -0.55, [[len - 0.3, r * 0.82], [len - 0.28, 0]], 'z', 14);
    c.turn('greyLight', x, y, -0.55, [[len - 0.45, r * 0.66], [len - 0.2, r * 0.5], [len - 0.02, 0]], 'z', 14);
    c.turn('dark', x, y, -0.55, [[0.02, 0], [0.01, r * 0.75]], 'z', 12);
  }
  for (const z of [-0.35, len * 0.36, len * 0.72]) {
    for (const s of [1, -1]) c.box('oliveDark', s * (w / 2 + 0.04), up * step * 0.5 + r * 0.15, z, 0.07, up * step + 0.12, 0.12);
    for (const y of [0.0, up * step + r * 0.3]) c.box('oliveDark', 0, y, z, w + 0.15, 0.07, 0.12);
  }
  for (const s of [1, -1]) c.box('owner', s * (w / 2 + 0.03), up * step * 0.5 + r * 0.15, len * 0.16, 0.03, up * step * 0.55, len * 0.24);
}

/** Two long rails with glowing seams, capacitors and a breech along +Z. */
export function railBarrel(c: Craft, len: number): void {
  c.slab('greyDark', [[-1.3, -0.3], [0.5, -0.34], [0.7, -0.2], [0.7, 0.2], [0.4, 0.42], [-1.1, 0.42], [-1.3, 0.25]], 0.86);
  for (const s of [1, -1]) {
    c.slab('nightDark', [[0.4, -0.2], [len, -0.1], [len + 0.18, -0.02], [len, 0.12], [0.4, 0.24]], 0.15, s * 0.19);
    c.rod('glow', [s * 0.09, 0.03, 0.6], [s * 0.09, 0.02, len], 0.028, 0.022, 6);
    c.box('owner', s * 0.445, 0.06, -0.5, 0.03, 0.34, 0.9);
    for (let i = 0; i < 4; i++) c.turn('gunmetal', s * 0.3, 0.42, -1.0 + i * 0.36, [[0, 0.13], [0.24, 0.13], [0.27, 0.09], [0.27, 0]], 'y', 14);
    for (let i = 0; i < 4; i++) c.ring('glow', s * 0.3, 0.6, -1.0 + i * 0.36, 0.132, 0.012, 'y', 14);
  }
  // Clamps that hold the rails together against their own push.
  for (let i = 0; i < 5; i++) {
    const z = 0.95 + (i * (len - 1.3)) / 4;
    const h = 0.52 - i * 0.05;
    for (const s of [1, -1]) c.box('ceramic', s * 0.3, 0.02, z, 0.09, h, 0.2);
    for (const s of [1, -1]) c.box('ceramic', 0, 0.02 + s * h * 0.5, z, 0.66, 0.08, 0.2);
  }
}

/** Nuclear Era: a rail gun on a tracked carriage. */
function railCrawler(): Group {
  const c = new Craft(0.8, { stout: 1.18 });
  trackedHull(c, 'ceramic', 6.2, 2.1);
  c.slab('ceramic', [[2.7, 1.45], [2.2, 1.85], [1.0, 1.92], [0.8, 1.45]], 1.8, 0, { y: 1.7, by: 0.14 });
  c.box('glass', 0, 1.7, 2.42, 1.2, 0.12, 0.05, -0.7);
  for (const s of [1, -1]) {
    headlamp(c, s * 0.8, 1.32, 3.0, 0.08);
    c.box('greyDark', s * 0.72, 1.68, -2.4, 0.55, 0.4, 1.0);
    for (let i = 0; i < 5; i++) c.box('dark', s * 0.72, 1.89, -2.75 + i * 0.17, 0.42, 0.02, 0.08);
  }
  turretAt(c, 1.48, -0.6, (c) => {
    // Turning part of the rail gun.
    c.turn('gunmetal', 0, 1.48, -0.6, [[0, 1.0], [0.1, 1.0], [0.14, 0.86], [0.3, 0.8], [0.3, 0]], 'y', 30);
    c.ring('glow', 0, 1.62, -0.6, 0.9, 0.018, 'y', 34);
    for (const s of [1, -1]) c.slab('ceramic', [[-1.4, 1.7], [0.1, 1.7], [-0.25, 2.62], [-0.95, 2.62]], 0.17, s * 0.58);
    c.within(0, 2.35, -0.55, { pitch: 0.2, scale: [1.15, 1.25, 1] }, () => c.sub('recoil', (b) => railBarrel(b, 4.3)));
  });
  return c.build();
}

// --- Tower weapons ---------------------------------------------------------------------------------

/** What `towerGun` can put on a tower. */
export type TowerGun = 'flak' | 'bombard' | 'castle' | 'salvo' | 'missile';

/**
 * The weapon that turns on top of a tower, in tile units and facing +X like every turret.
 * `level` (1 to 3) adds barrels, tubes and coils.
 */
export function towerGun(kind: TowerGun, era: number, level: number, owner: string): Group {
  const c = new Craft();
  let scale = 0.36;
  if (kind === 'salvo') scale = salvoGun(c, era, level);
  else if (kind === 'missile') scale = missileGun(c, era, level);
  else if (kind === 'flak' && era <= 5) flakMount(c, level);
  else if (kind === 'flak' && era === 6) samLauncher(c, level);
  else if (kind === 'flak') {
    // Pulse lance: turntable, yoke, longer coils with every level.
    c.turn('gunmetal', 0, 0, 0, [[0, 1.25], [0.14, 1.25], [0.2, 1.05], [0.5, 0.95], [0.5, 0]], 'y', 34);
    c.ring('glow', 0, 0.32, 0, 1.06, 0.022, 'y', 38);
    for (const s of [1, -1]) {
      c.slab('ceramic', [[-0.85, 0.45], [0.75, 0.45], [0.35, 1.75], [-0.35, 1.75]], 0.24, s * 0.72);
      c.box('owner', s * 0.855, 1.05, 0, 0.03, 0.62, 0.55);
      c.rod('steel', [s * 0.55, 0.55, 0.75], [s * 0.42, 1.35, 0.6], 0.07);
      c.box('greyDark', s * 0.55, 0.75, -0.95, 0.45, 0.7, 0.4);
    }
    c.within(0, 1.5, 0, { pitch: 1.0, scale: 1.3 }, () => pulseHead(c, 4 + level));
  } else if (kind === 'castle') {
    scale = 0.36;
    garrisonCarriage(c, 1);
    c.within(0, 0.86, 0.15, { pitch: 0.12 }, () => c.sub('recoil-short', (b) => bronzeBarrel(b, 3.1, 0.36)));
  } else if (era <= 3) {
    scale = 0.38 + level * 0.02;
    catapult(c, true);
  } else if (era === 4) {
    scale = 0.38 + level * 0.025;
    garrisonCarriage(c, 1);
    c.within(0, 0.86, 0.15, { pitch: 0.12 }, () => c.sub('recoil-short', (b) => bronzeBarrel(b, 3.4, 0.4)));
  } else if (era === 5) {
    // Coast gun: a turning platform, cheeks, a box shield with sloped plates.
    scale = 0.3 + level * 0.015;
    c.turn('gunmetal', 0, 0, 0, [[0, 1.75], [0.12, 1.75], [0.14, 1.5], [0.34, 1.45], [0.34, 0]], 'y', 34);
    for (let i = 0; i < 20; i++) c.ball('steel', Math.cos(i * 0.314) * 1.62, 0.14, Math.sin(i * 0.314) * 1.62, 0.045);
    for (const s of [1, -1]) {
      c.slab('oliveDark', [[-1.15, 0.34], [0.95, 0.34], [0.5, 1.5], [-0.35, 1.5]], 0.14, s * 0.48);
      c.slab('olive', [[0.75, 0.36], [1.12, 0.36], [0.72, 2.15], [-0.7, 2.25], [-0.7, 1.9], [0.35, 1.7]], 0.07, s * 1.18);
      c.box('olive', s * 0.76, 1.1, 0.98, 0.84, 1.65, 0.07, 0.23);
      c.box('owner', s * 0.8, 1.35, 0.965, 0.5, 0.34, 0.04, 0.23);
      layerSeat(c, s * 0.85, 0.85, -0.7, s);
    }
    c.box('olive', 0, 2.12, 0.02, 2.42, 0.07, 1.5, -0.06);
    c.box('olive', 0, 1.82, 0.8, 0.72, 0.5, 0.07, 0.23);
    c.within(0, 1.32, 0.1, { pitch: 0.36 }, () => c.sub('recoil', (b) => howitzerBarrel(b, 4.9, 0.25)));
    // Loading tray and ready rounds.
    c.box('gunmetal', 0, 0.72, -1.45, 0.5, 0.06, 0.8, -0.2);
    c.within(0, 0.86, -1.8, { pitch: -0.2 }, () => c.turn('brass', 0, 0, 0, [[0, 0], [0, 0.14], [0.5, 0.14], [0.52, 0.12], [0.8, 0]], 'z', 14));
  } else if (era === 6) {
    scale = 0.32;
    c.turn('oliveDark', 0, 0, 0, [[0, 1.45], [0.14, 1.42], [0.2, 1.15], [0.45, 1.05], [0.45, 0]], 'y', 32);
    for (const s of [1, -1]) {
      c.slab('olive', [[-1.3, 0.42], [0.5, 0.42], [-0.25, 1.35], [-0.95, 1.35]], 0.13, s * 0.98);
      c.rod('steel', [s * 0.45, 0.5, 0.85], [s * 0.45, 1.25, 0.95], 0.08, 0.06);
    }
    c.box('oliveDark', 0, 0.85, -1.05, 1.1, 0.8, 0.5);
    c.within(0, 1.2, -0.5, { pitch: 0.45 }, () => tubeRack(c, 4, level >= 3 ? 4 : 2 + (level - 1), 3.0, 0.19));
  } else {
    scale = 0.33;
    c.turn('gunmetal', 0, 0, 0, [[0, 1.5], [0.14, 1.5], [0.2, 1.25], [0.5, 1.15], [0.5, 0]], 'y', 34);
    c.ring('glow', 0, 0.34, 0, 1.25, 0.022, 'y', 38);
    for (const s of [1, -1]) c.slab('ceramic', [[-1.0, 0.45], [0.8, 0.45], [0.35, 1.4], [-0.55, 1.4]], 0.2, s * 0.62);
    c.within(0, 1.2, 0, { pitch: 0.2, scale: [1.15, 1.25, 1] }, () => c.sub('recoil', (b) => railBarrel(b, 4.0 + level * 0.3)));
  }
  const g = c.build(owner);
  g.scale.setScalar(scale * 1.15);
  g.rotation.y = Math.PI / 2;
  return g;
}

/** Stepped wooden carriage on four small truck wheels, for guns behind a parapet. */
function garrisonCarriage(c: Craft, k: number): void {
  for (const s of [1, -1]) {
    c.slab('wood', [[0.95, 0.28], [0.95, 0.72], [0.4, 0.84], [-0.1, 0.84], [-0.1, 0.68], [-0.55, 0.68], [-0.55, 0.52], [-1.0, 0.52], [-1.0, 0.36], [-1.4, 0.36], [-1.4, 0.2]], 0.17, s * 0.44 * k);
    for (const z of [0.62, -1.05]) {
      c.turn('woodDark', s * 0.66, 0.24, z, [[-0.08, 0], [-0.08, 0.24], [0.08, 0.24], [0.08, 0]], 'x', 20);
      c.turn('iron', s * 0.66, 0.24, z, [[-0.085, 0.235], [-0.085, 0.25], [0.085, 0.25], [0.085, 0.235]], 'x', 20);
      c.turn('iron', s * 0.75, 0.24, z, [[0, 0.075], [0.05, 0.06], [0.05, 0]].map(([a, b]) => [a * s, b]) as Array<[number, number]>, 'x', 10);
    }
    c.box('iron', s * 0.44, 0.88, 0.15, 0.19, 0.08, 0.42);
    for (const z of [0.7, -0.32, -0.78]) c.ball('iron', s * 0.54, 0.5, z, 0.045);
    c.ring('iron', s * 0.55, 0.42, -0.5, 0.1, 0.022, 'x', 14);
  }
  for (const z of [0.62, -1.05]) c.beam('woodDark', [-0.62, 0.24, z], [0.62, 0.24, z], 0.16, 0.16);
  c.box('woodDark', 0, 0.42, -0.35, 0.74, 0.12, 1.5);
  c.slab('wood', [[-0.55, 0.48], [-1.05, 0.48], [-1.05, 0.72], [-0.55, 0.6]], 0.3);
  // Training tackle: ropes coiled on the deck.
  for (let i = 0; i < 3; i++) c.ring('rope', 0.85, 0.04 + i * 0.05, -1.35, 0.24 - i * 0.02, 0.035, 'y', 18);
}

/** Heavy flak: long barrels over a cross-shaped mount with seats, rammer and fuse setter. */
function flakMount(c: Craft, level: number): void {
  c.turn('gunmetal', 0, 0, 0, [[0, 0.95], [0.1, 0.95], [0.14, 0.7], [0.55, 0.52], [0.62, 0.72], [0.74, 0.72], [0.74, 0]], 'y', 28);
  c.turn('oliveDark', 0, 0.74, 0, [[0, 0.8], [0.08, 0.8], [0.1, 0]], 'y', 28);
  const twin = level >= 3;
  const half = twin ? 0.62 : 0.42;
  for (const s of [1, -1]) {
    c.slab('oliveDark', [[-0.62, 0.82], [0.52, 0.82], [0.18, 1.85], [-0.3, 1.85]], 0.11, s * half);
    c.turn('gunmetal', s * (half + 0.05), 1.62, -0.06, [[0, 0.2], [0.09, 0.2], [0.12, 0.12], [0.12, 0]].map(([a, b]) => [a * s, b]) as Array<[number, number]>, 'x', 16);
    layerSeat(c, s * (half + 0.42), 1.25, -0.45, s);
    // Shield wings folded back round the crew.
    c.box('olive', s * (half + 0.42), 1.42, 0.72, 0.8, 1.35, 0.05, 0.12, s * 0.32);
    c.box('owner', s * (half + 0.44), 1.6, 0.752, 0.42, 0.42, 0.03, 0.12, s * 0.32);
  }
  c.rod('gunmetal', [-half - 0.1, 1.62, -0.06], [half + 0.1, 1.62, -0.06], 0.1, 0.1, 12);
  c.within(0, 1.62, -0.06, { pitch: 0.95 }, () => {
    c.sub('recoil', (c) => {
    for (const x of twin ? [-0.27, 0.27] : [0]) {
      const r = 0.14;
      c.box('gunmetal', x, 0, -0.75, 0.4, 0.42, 0.62);
      c.box('steel', x, 0, -1.08, 0.26, 0.3, 0.06);
      c.box('olive', x, -0.24, 0.2, 0.3, 0.2, 2.1);
      for (const q of [-0.085, 0.085]) c.turn('olive', x + q, 0.23, -0.6, [[0, 0], [0, 0.065], [1.9, 0.065], [1.95, 0.04], [2.3, 0.04], [2.3, 0]], 'z', 12);
      const n = 4.5 + level * 0.2;
      c.turn('gunmetal', x, 0, -0.45, [[0, r * 1.8], [0.9, r * 1.7], [0.95, r * 1.35], [n * 0.45, r * 1.25], [n * 0.455, r * 1.05], [n - 0.45, r * 0.78], [n - 0.44, r * 1.15], [n - 0.3, r * 1.45], [n - 0.05, r * 1.45], [n, r * 1.3], [n, r * 0.7], [n - 0.3, r * 0.6]], 'z', 18);
      for (const k of [0.16, 0.27]) c.turn('dark', x, 0, -0.45, [[n - k, r * 1.47], [n - k + 0.05, r * 1.47]], 'z', 16);
    }
    });
    // Loading tray with a round in it.
    c.box('steel', 0.34 + (twin ? 0.3 : 0), 0.02, -0.75, 0.2, 0.04, 0.8);
    c.turn('brass', 0.34 + (twin ? 0.3 : 0), 0.12, -1.1, [[0, 0], [0, 0.075], [0.5, 0.075], [0.52, 0.06], [0.75, 0]], 'z', 10);
  });
  // Balance springs in front of the trunnions.
  for (const s of [1, -1]) c.rod('steel', [s * half * 0.6, 0.9, 0.4], [s * half * 0.6, 1.75, 0.5], 0.06, 0.05);
}

/** Rockets ready on an elevating launcher: two, four, then six. */
function samLauncher(c: Craft, level: number): void {
  c.turn('gunmetal', 0, 0, 0, [[0, 1.2], [0.1, 1.2], [0.12, 1.02]], 'y', 30);
  c.turn('olive', 0, 0.1, 0, [[0, 1.02], [0.3, 0.92], [0.36, 0.8], [0.36, 0]], 'y', 30);
  for (const s of [1, -1]) {
    c.slab('olive', [[-0.8, 0.4], [0.6, 0.4], [0.15, 1.6], [-0.4, 1.6]], 0.15, s * 0.4);
    c.box('owner', s * 0.485, 0.95, -0.12, 0.03, 0.45, 0.5);
    c.box('white', s * 0.492, 0.95, -0.12, 0.03, 0.09, 0.5);
    c.rod('steel', [s * 0.24, 0.45, 0.65], [s * 0.24, 1.35, 0.75], 0.075, 0.055);
    c.rod('dark', [s * 0.4, 0.5, -0.85], [s * 0.3, 1.3, -0.45], 0.04);
  }
  c.box('oliveDark', 0, 0.75, -0.9, 0.6, 0.62, 0.42);
  c.rod('gunmetal', [-1.35, 1.52, -0.12], [1.35, 1.52, -0.12], 0.11, 0.11, 12);
  const rows = level >= 3 ? 2 : 1;
  const cols = level >= 2 ? [0.58, 1.12] : [0.72];
  c.within(0, 1.52, -0.12, { pitch: 0.8 }, () => {
    c.box('oliveDark', 0, 0.1, 0.1, 2.5, 0.12, 0.5);
    for (const s of [1, -1]) for (const x of cols) for (let r = 0; r < rows; r++) {
      const y = 0.22 + r * 0.62;
      c.box('oliveDark', s * x, y, 0.1, 0.11, 0.12, 2.6);
      if (r) c.box('oliveDark', s * x, y - 0.3, 0.1, 0.07, 0.6, 0.3);
      c.within(s * x, y + 0.23, -1.25, {}, () => rocket(c, 3.3, 0.155));
    }
  });
}

/** Register the flak carriers, siege engines and field guns as named models. */
export function registerArms(assets: Assets): void {
  assets.register('proc/flaktruck', flakTruck());
  assets.register('proc/rocketcarrier', rocketCarrier());
  assets.register('proc/pulsecrawler', pulseCrawler());
  const cat = new Craft(0.3);
  catapult(cat);
  assets.register('proc/catapult', cat.build());
  assets.register('proc/trebuchet', trebuchet());
  assets.register('proc/fieldcannon', fieldCannon());
  assets.register('proc/howitzer', howitzer());
  assets.register('proc/rockettruck', rocketTruck());
  assets.register('proc/railcrawler', railCrawler());
}
