import type { TowerGun } from './arms3d';
import { launcherWorks } from './launchers3d';
import { CylinderGeometry, Euler, SphereGeometry, Vector3 } from 'three';
import { eraStyle } from '../entities/eras';
import type { EntityKind } from '../entities/types';
import { stoneCastle } from './stoneCastle';
import { FORT_CONCRETE, DARK, STONE, STONE_DARK, WOOD, WOOD_DARK, type Kit } from './fortKit';

/**
 * Castles and the special towers (stone and shell, flak, launchers), one look per era
 * style and level. `k` collects the building, `w` the weapon on top, which
 * the renderer turns toward its target (it is modelled facing +X, its pivot
 * at `mount`). The camera sees the +X and +Z sides, so gates and banners go
 * there.
 */
export interface Works {
  height: number;
  /** Height shots leave from. */
  muzzle: number;
  mount?: number;
  /** A gun from arms3d.ts turning on the mount. */
  gun?: TowerGun;
}

const TAU = Math.PI * 2;
const Q = Math.PI / 4;

/** Merlons round a circular parapet. */
function ringMerlons(k: Kit, x: number, y: number, z: number, r: number, n: number, h = 0.15): void {
  for (let i = 0; i < n; i++) {
    const a = (i / n) * TAU;
    k.box(STONE, x + Math.cos(a) * r, y, z + Math.sin(a) * r, 0.09, h, ((TAU * r) / n) * 0.55, -a);
  }
}

/** A swallow-tailed team banner hanging flat on the +X (`side` 'x') or +Z face. */
function banner(k: Kit, x: number, top: number, z: number, side: 'x' | 'z', w = 0.24, h = 0.55): void {
  const [bw, bd] = side === 'x' ? [0.025, w] : [w, 0.025];
  k.box('cloth', x, top - h, z, bw, h, bd);
  for (const s of [-1, 1]) {
    const o = (s * w) / 3.4;
    k.box('cloth', x + (side === 'x' ? 0 : o), top - h - 0.1, z + (side === 'x' ? o : 0), side === 'x' ? 0.025 : w * 0.36, 0.1, side === 'x' ? w * 0.36 : 0.025);
  }
  k.box('gold', x + (side === 'x' ? 0.012 : 0), top - h * 0.62, z + (side === 'x' ? 0 : 0.012), side === 'x' ? 0.02 : w * 0.4, w * 0.4, side === 'x' ? w * 0.4 : 0.02);
  k.box(WOOD_DARK, x, top, z, side === 'x' ? 0.04 : w * 1.3, 0.03, side === 'x' ? w * 1.3 : 0.04);
}

/** Pole with a pennant streaming toward the viewer's right. */
function pennant(k: Kit, x: number, y: number, z: number, h = 0.5): void {
  k.cyl('iron', x, y, z, 0.012, 0.016, h, 6);
  k.box('cloth', x + 0.13, y + h - 0.17, z, 0.26, 0.15, 0.015);
  k.ball('gold', x, y + h, z, 0.028);
}

/**
 * What every tower gains with its level: II stands on a stepped plinth with
 * team banners, III on a taller one with corner posts, braziers and gilding.
 * Returns how far the tower itself is lifted.
 */
export function dressTower(k: Kit, style: number, level: number): number {
  if (level <= 1) return 0;
  const base = style === 2 ? FORT_CONCRETE : style === 0 ? STONE_DARK : STONE;
  const lift = level === 2 ? 0.2 : 0.42;
  k.box(STONE_DARK, 0, 0, 0, 1.84, lift * 0.55, 1.84);
  k.box(base, 0, lift * 0.55, 0, 1.7, lift * 0.45, 1.7);
  for (const [sx, sz] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) {
    if (level === 2) {
      k.box(base, sx * 0.8, 0, sz * 0.8, 0.22, lift + 0.12, 0.22);
      continue;
    }
    k.box(base, sx * 0.82, 0, sz * 0.82, 0.24, lift + 0.36, 0.24);
    k.box(STONE_DARK, sx * 0.82, lift + 0.36, sz * 0.82, 0.3, 0.06, 0.3);
    if (style === 2) {
      // A searchlight in its yoke, looking out over the corner.
      k.cyl('iron', sx * 0.82, lift + 0.42, sz * 0.82, 0.05, 0.06, 0.05, 12);
      const out = Math.atan2(-sz, sx);
      k.tube('iron', sx * 0.79, lift + 0.55, sz * 0.79, 0.15, 0.075, 0.09, 0.12, out);
      k.tube('pane', sx * 0.79 + Math.cos(out) * 0.146, lift + 0.568, sz * 0.79 - Math.sin(out) * 0.146, 0.008, 0.08, 0.08, 0.12, out);
    }
    else {
      // Braziers.
      k.cyl('iron', sx * 0.82, lift + 0.42, sz * 0.82, 0.1, 0.05, 0.1, 10);
      k.ball('fire', sx * 0.82, lift + 0.53, sz * 0.82, 0.065);
    }
  }
  if (level >= 3) k.box(style === 2 ? 'iron' : 'gold', 0, lift - 0.05, 0, 1.73, 0.035, 1.73);
  if (style === 2) {
    // Painted signs on the plinth, a hand rail along the two near sides.
    for (const [x, z, w, d] of [[0.925, 0.3, 0.012, 0.36], [0.3, 0.925, 0.36, 0.012]]) {
      k.box('cloth', x, 0.02, z, w, lift * 0.42, d);
    }
    if (level >= 3) for (const q of [0.14, 0.27]) {
      k.tube('iron', 0.83, lift + q, -0.7, 1.4, 0.009, 0.009, 0, -Math.PI / 2);
      k.tube('iron', -0.7, lift + q, 0.83, 1.4, 0.009, 0.009, 0);
    }
  } else {
    // Banners on their frames stand clear of the plinth, so nothing hides them.
    const top = lift + (level === 3 ? 0.42 : 0.3);
    banner(k, 0.965, top, 0.28, 'x', 0.22, 0.42);
    banner(k, 0.28, top, 0.965, 'z', 0.22, 0.42);
    for (const [x, z] of [[0.965, 0.28], [0.28, 0.965]]) {
      for (const s of [-1, 1]) k.cyl(WOOD_DARK, x + (z > x ? s * 0.15 : 0), 0, z + (x > z ? s * 0.15 : 0), 0.018, 0.02, top + 0.03, 6);
    }
  }
  k.lift = lift;
  return lift;
}

export function specialTower(k: Kit, kind: EntityKind, era: number): Works {
  if (kind === 'flak') return flak(k, era);
  if (kind === 'rocketpost' || kind === 'rockettower' || kind === 'missilesite') return launcherWorks(k, kind, era);
  return bombard(k, era);
}

/** Anti-aircraft battery: long guns in a sandbagged pit, rockets on a launcher, or a pulse lance. */
function flak(k: Kit, era: number): Works {
  if (era <= 5) {
    // Gun pit: concrete ring, sandbag breastwork, ready ammunition round the inside.
    k.cyl(FORT_CONCRETE, 0, 0, 0, 0.92, 0.98, 0.16, 28);
    for (let ring = 0; ring < 3; ring++) for (let i = 0; i < 22; i++) {
      const a = ((i + (ring % 2) * 0.5) / 22) * TAU;
      if (ring > 0 && Math.abs(Math.atan2(Math.sin(a - Q), Math.cos(a - Q))) < 0.32) continue; // the way in
      k.add(new SphereGeometry(1, 8, 6), i % 5 === 2 ? '#9a8a64' : '#b3a37a', new Vector3(Math.cos(a) * (0.86 - ring * 0.02), 0.2 + ring * 0.09, Math.sin(a) * (0.86 - ring * 0.02)), new Euler(0, -a, 0), new Vector3(0.075, 0.055, 0.14));
    }
    for (const a of [0.2, 2.4, 3.6, 5.2]) {
      const [x, z] = [Math.cos(a) * 0.62, Math.sin(a) * 0.62];
      k.box('olive', x, 0.16, z, 0.24, 0.13, 0.15, -a);
      for (let i = 0; i < 3; i++) k.cyl('bronze', x + (i - 1) * 0.06, 0.29, z, 0.018, 0.022, 0.1, 8);
    }
    k.cyl('iron', 0, 0.16, 0, 0.34, 0.4, 0.12, 20);
    for (let i = 0; i < 4; i++) k.box('iron', Math.cos(i * Q * 2) * 0.42, 0.16, Math.sin(i * Q * 2) * 0.42, 0.4, 0.05, 0.1, -i * Q * 2);
    // Range finder and the crew's shell table.
    k.tube('olive', -0.55, 0.52, 0.42, 0.36, 0.03, 0.03, 0, 0.7);
    k.cyl('iron', -0.42, 0.16, 0.31, 0.015, 0.05, 0.36, 8);
    return { height: 1.9, muzzle: 1.6, mount: 0.17, gun: 'flak' };
  }
  // Later: a hardened pad with a blast ring, control cabin and search radar.
  k.cyl(FORT_CONCRETE, 0, 0, 0, 0.93, 1.0, 0.2, 8, Math.PI / 8);
  k.cyl(era >= 7 ? 'iron' : FORT_CONCRETE, 0, 0.2, 0, 0.72, 0.78, 0.14, 8, Math.PI / 8);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * TAU;
    k.box(i % 2 ? '#d8b23a' : DARK, Math.cos(a) * 0.86, 0.2, Math.sin(a) * 0.86, 0.05, 0.015, 0.34, -a);
  }
  if (era === 6) {
    k.box('olive', -0.66, 0.2, -0.62, 0.42, 0.36, 0.36);
    k.box(DARK, -0.44, 0.36, -0.62, 0.012, 0.1, 0.24);
    k.cyl('iron', -0.72, 0.56, -0.62, 0.02, 0.02, 0.42, 6);
    k.add(new CylinderGeometry(0.24, 0.24, 0.16, 14, 1, true, -0.8, 1.6), 'olive', new Vector3(-0.78, 1.02, -0.7), new Euler(0, 0.8, 0));
    for (let i = 0; i < 5; i++) {
      const a = i * 0.4;
      k.box('iron', -0.78 + Math.sin(a) * 0.245, 0.93, -0.7 + Math.cos(a) * 0.245, 0.012, 0.18, 0.012);
    }
    k.tube('iron', -0.72, 0.96, -0.62, 0.3, 0.012, 0.008, 0.25, -Q);
    for (const [x, z] of [[0.68, -0.6], [-0.62, 0.66]]) {
      k.box('olive', x, 0.2, z, 0.42, 0.14, 0.2);
      k.box('cloth', x, 0.34, z, 0.44, 0.012, 0.1);
    }
    return { height: 1.7, muzzle: 1.3, mount: 0.34, gun: 'flak' };
  }
  k.cyl('glow', 0, 0.34, 0, 0.62, 0.62, 0.015, 40);
  k.cyl('iron', 0, 0.34, 0, 0.59, 0.6, 0.03, 40);
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * TAU + Q;
    k.box('iron', Math.cos(a) * 0.76, 0.2, Math.sin(a) * 0.76, 0.2, 0.46, 0.16, -a);
    k.box('glow', Math.cos(a) * 0.87, 0.3, Math.sin(a) * 0.87, 0.02, 0.24, 0.06, -a);
  }
  return { height: 2.0, muzzle: 1.6, mount: 0.36, gun: 'flak' };
}

/** A squat, massive tower built to carry one great engine. */
function bombard(k: Kit, era: number): Works {
  const style = eraStyle(era);
  let top: number;
  if (style <= 1) {
    top = 1.2;
    k.cyl(STONE_DARK, 0, 0, 0, 0.84, 0.96, 0.45, 24);
    k.cyl(STONE, 0, 0.45, 0, 0.8, 0.84, top - 0.45, 24);
    k.cyl(STONE_DARK, 0, 0.78, 0, 0.85, 0.85, 0.05, 24);
    k.cyl(STONE_DARK, 0, top - 0.1, 0, 0.92, 0.8, 0.12, 24);
    k.cyl(STONE, 0, top, 0, 0.92, 0.92, 0.08, 24);
    ringMerlons(k, 0, top + 0.08, 0, 0.86, 14, 0.17);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * TAU + 0.26;
      k.box(STONE_DARK, Math.cos(a) * 0.86, 0, Math.sin(a) * 0.86, 0.22, 0.85, 0.2, -a);
      k.box(DARK, Math.cos(a + 0.52) * 0.81, 0.86, Math.sin(a + 0.52) * 0.81, 0.06, 0.2, 0.06, -a - 0.52);
    }
    k.box(STONE_DARK, 0.655, 0, 0.655, 0.1, 0.62, 0.42, -Q);
    k.box(WOOD_DARK, 0.68, 0, 0.68, 0.1, 0.5, 0.28, -Q);
    for (const y of [0.12, 0.36]) k.box('iron', 0.684, y, 0.684, 0.1, 0.03, 0.29, -Q);
    top += 0.08;
    // Shot piled ready behind the parapet.
    for (const [x, z] of [[-0.55, 0.3], [-0.42, 0.42], [-0.6, 0.12]]) k.ball(era === 4 ? 'iron' : STONE, x, top + 0.07, z, 0.08);
  } else {
    top = 0.95;
    k.cyl(FORT_CONCRETE, 0, 0, 0, 0.88, 1.0, 0.5, 8, Math.PI / 8);
    k.cyl(FORT_CONCRETE, 0, 0.5, 0, 0.8, 0.84, 0.35, 8, Math.PI / 8);
    k.cyl(FORT_CONCRETE, 0, 0.85, 0, 0.78, 0.82, 0.1, 32);
    k.cyl('iron', 0, 0.94, 0, 0.6, 0.62, 0.02, 32);
    // Guard rail round the deck, access ladder, blast door, vision slits, vents.
    for (let i = 0; i < 16; i++) {
      const [a, b] = [(i / 16) * TAU, ((i + 1) / 16) * TAU];
      k.cyl('iron', Math.cos(a) * 0.75, 0.95, Math.sin(a) * 0.75, 0.009, 0.009, 0.15, 5);
      const [dx, dz] = [(Math.cos(b) - Math.cos(a)) * 0.75, (Math.sin(b) - Math.sin(a)) * 0.75];
      for (const y of [1.02, 1.1]) k.tube('iron', Math.cos(a) * 0.75, y, Math.sin(a) * 0.75, Math.hypot(dx, dz), 0.007, 0.007, 0, Math.atan2(-dz, dx));
    }
    for (const s of [0, 1]) for (const u of [-0.42, 0.42]) {
      const c = 0.8;
      const [x, z] = s ? [u, c] : [c, u];
      k.box(DARK, x, 0.62, z, s ? 0.2 : 0.05, 0.05, s ? 0.05 : 0.2);
      k.box(FORT_CONCRETE, x, 0.68, z, s ? 0.26 : 0.12, 0.03, s ? 0.12 : 0.26);
    }
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * TAU + Q;
      k.box(FORT_CONCRETE, Math.cos(a) * 0.9, 0, Math.sin(a) * 0.9, 0.24, 0.72, 0.3, -a);
    }
    k.box('iron', 0.95, 0.02, 0, 0.05, 0.4, 0.26);
    k.box(DARK, 0.972, 0.28, 0, 0.012, 0.05, 0.12);
    for (const u of [-0.09, 0.09]) k.box('olive', 0.975, 0.06, u, 0.015, 0.3, 0.02);
    k.box(FORT_CONCRETE, 0.95, 0.42, 0, 0.16, 0.05, 0.36);
    for (const s of [-1, 1]) k.box('iron', s * 0.09, 0, 0.965, 0.02, 0.95, 0.02);
    for (let i = 0; i < 9; i++) k.box('iron', 0, 0.08 + i * 0.1, 0.965, 0.18, 0.014, 0.014);
    k.box('cloth', 0.965, 0.5, 0, 0.012, 0.15, 0.3);
  }

  return { height: top + 1.05, muzzle: top + 0.5, mount: top, gun: 'bombard' };
}

/** The castle (4x4 tiles): curtain walls, corner towers, gatehouse and keep, by era and level. */
export function castle(k: Kit, w: Kit, era: number, level: number): Works {
  return eraStyle(era) === 2 ? fortress(k, w, era, level) : stoneCastle(k, era, level);
}

/** Handrail on thin posts from (ax, az) to (bx, bz), axis-aligned. */
function railing(k: Kit, ax: number, az: number, bx: number, bz: number, y: number): void {
  const len = Math.hypot(bx - ax, bz - az);
  const along = Math.abs(bx - ax) > Math.abs(bz - az);
  for (const h of [0.07, 0.14]) k.box('iron', (ax + bx) / 2, y + h, (az + bz) / 2, along ? len : 0.012, 0.012, along ? 0.012 : len);
  const n = Math.round(len / 0.24);
  for (let i = 0; i <= n; i++) k.box('iron', ax + ((bx - ax) * i) / n, y, az + ((bz - az) * i) / n, 0.014, 0.15, 0.014);
}

/** The working clutter of a real fortress: seams, bolts, rails, pipes, ladders, lamps, sandbags, vents. */
function fittings(k: Kit, nuclear: boolean, deck: number, bx: number, bz: number): void {
  // Tie-bolt holes in the concrete, on the sides in view.
  for (let i = 0; i < 12; i++) {
    const u = -1.02 + i * 0.185;
    k.box(DARK, 1.585, 0.97, u, 0.008, 0.02, 0.02);
    k.box(DARK, u, 0.97, 1.585, 0.02, 0.02, 0.008);
  }
  // Rails round the deck and the roof.
  railing(k, 1.54, -0.95, 1.54, 0.95, 1.04);
  railing(k, -0.95, 1.54, 0.95, 1.54, 1.04);
  railing(k, bx + 0.78, bz - 0.78, bx + 0.78, bz + 0.1, deck);
  railing(k, bx - 0.78, bz + 0.78, bx + 0.1, bz + 0.78, deck);
  // Steel door, ladder and pipes on the command block.
  const wall = bz + 0.75;
  k.box('iron', bx - 0.42, 1.04, wall + 0.012, 0.22, 0.36, 0.03);
  k.box('gilt', bx - 0.42, 1.41, wall + 0.03, 0.1, 0.02, 0.05);
  k.box(DARK, bx - 0.35, 1.2, wall + 0.03, 0.02, 0.06, 0.02);
  for (const s of [-1, 1]) k.box('iron', bx + 0.77, 1.04, bz - 0.3 + s * 0.06, 0.02, deck - 1.02, 0.014);
  for (let y = 1.1; y < deck; y += 0.075) k.box('iron', bx + 0.775, y, bz - 0.3, 0.018, 0.012, 0.12);
  for (const [o, r] of [[-0.52, 0.03], [-0.6, 0.022]]) {
    k.cyl('bronze', bx + 0.79, 1.04, bz + o, r, r, deck - 1.1, 10);
    for (const y of [1.2, deck - 0.2]) k.box('iron', bx + 0.79, y, bz + o, 0.08, 0.025, 0.08);
  }
  // Ventilators with cowls and grilles.
  for (const [x, z] of [[0.95, -1.05], [1.2, -0.75], [-1.05, 0.95]]) {
    k.cyl('iron', x, 1.04, z, 0.075, 0.09, 0.2, 14);
    k.ball('iron', x, 1.27, z, 0.095);
    k.tube(DARK, x + 0.03, 1.27, z + 0.03, 0.07, 0.07, 0.07, 0, -Math.PI / 4);
  }
  k.box('olive', 0.95, 1.04, -0.3, 0.46, 0.18, 0.4);
  for (let i = 0; i < 6; i++) k.box(DARK, 0.78 + i * 0.068, 1.215, -0.3, 0.03, 0.014, 0.33);
  // Floodlights over the doors and on the block.
  for (const s of [-1, 1]) {
    k.box('iron', s * 0.36, 0.78, 1.9, 0.02, 0.12, 0.02);
    k.box('iron', s * 0.36, 0.88, 1.93, 0.1, 0.07, 0.07);
    k.box('glass', s * 0.36, 0.885, 1.968, 0.08, 0.055, 0.01);
  }
  for (const o of [-0.62, 0.62]) {
    k.box('iron', bx + 0.8, deck - 0.16, bz + o, 0.07, 0.07, 0.1);
    k.box('glass', bx + 0.838, deck - 0.155, bz + o, 0.01, 0.055, 0.08);
  }
  // Checkpoint in front of the gate: sandbags, striped barrier and bollards.
  for (const s of [-1, 1]) for (let row = 0; row < 3; row++) for (let i = 0; i < 4 - row; i++) {
    const x = s * (0.62 + (i + row / 2) * 0.13);
    k.add(new SphereGeometry(0.075, 8, 6), '#a08c62', new Vector3(x, 0.035 + row * 0.06, 1.99 + (i % 2) * 0.012), undefined, new Vector3(1, 0.55, 0.65));
  }
  if (!nuclear) for (const [x, z] of [[1.0, 0.45], [1.12, 0.55], [1.02, 0.62]]) {
    k.cyl('olive', x, 1.04, z, 0.06, 0.06, 0.17, 12);
    for (const y of [1.09, 1.15]) k.cyl('iron', x, y, z, 0.064, 0.064, 0.01, 12);
  }
}

/** Industrial to Nuclear Era fortress: sloped concrete, gun turrets and a command block. */
function fortress(k: Kit, w: Kit, era: number, level: number): Works {
  const nuclear = era >= 7;
  const steel = nuclear ? 'iron' : 'olive';
  // Sloped apron and main deck.
  k.cyl(FORT_CONCRETE, 0, 0, 0, 2.35, 2.72, 0.42, 4, Q);
  k.box(FORT_CONCRETE, 0, 0.42, 0, 3.0, 0.5, 3.0);
  k.box(DARK, 0, 0.6, 0, 3.03, 0.08, 2.3);
  k.box(DARK, 0, 0.6, 0, 2.3, 0.08, 3.03);
  k.box(FORT_CONCRETE, 0, 0.92, 0, 3.16, 0.12, 3.16);
  if (nuclear) {
    k.box('glow', 0, 0.8, 0, 3.04, 0.05, 3.04);
    k.cyl('glow', 0, 0.36, 0, 2.38, 2.42, 0.04, 4, Q);
  }
  for (const s of [-1, 1]) for (const o of [-0.9, -0.3, 0.3, 0.9]) {
    k.box(FORT_CONCRETE, s * 1.56, 0.1, o, 0.22, 0.85, 0.14);
    k.box(FORT_CONCRETE, o, 0.1, s * 1.56, 0.14, 0.85, 0.22);
  }
  // Blast doors.
  k.box(FORT_CONCRETE, 0, 0, 1.72, 0.9, 0.78, 0.4);
  k.box('iron', 0, 0.02, 1.93, 0.62, 0.6, 0.04);
  k.box(DARK, 0, 0.02, 1.955, 0.02, 0.6, 0.02);
  for (let i = 0; i < 6; i++) k.box(i % 2 ? DARK : 'gold', -0.375 + i * 0.15, 0.64, 1.94, 0.15, 0.07, 0.04);

  // Corner turrets, guns facing out.
  for (const [sx, sz] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) {
    const [x, z] = [sx * 1.36, sz * 1.36];
    const a = Math.atan2(sz, sx);
    if (nuclear) {
      k.cyl(FORT_CONCRETE, x, 0, z, 0.36, 0.5, 1.2, 8);
      k.cyl('iron', x, 1.2, z, 0.12, 0.3, 0.7 + level * 0.12, 8);
      k.ball('glow', x, 2.05 + level * 0.12, z, 0.13 + level * 0.015);
      for (let i = 0; i < 3; i++) k.cyl('glow', x, 1.3 + i * 0.2, z, 0.27 - i * 0.045, 0.27 - i * 0.045, 0.035, 12);
      continue;
    }
    k.cyl(FORT_CONCRETE, x, 0, z, 0.44, 0.52, 1.12, 12);
    k.cyl(steel, x, 1.12, z, 0.38, 0.42, 0.12, 18);
    k.ball(steel, x, 1.22, z, 0.32);
    for (const d of level >= 2 ? [-0.1, 0.1] : [0]) k.tube('iron', x + Math.sin(a) * d, 1.32, z - Math.cos(a) * d, 0.8, 0.055, 0.045, 0.1, -a);
    k.box('cloth', x + (sx > 0 ? 0.45 : -0.45), 0.55, z, 0.05, 0.28, 0.26);
  }

  // Command block, higher with each level.
  const bh = 0.62 + level * 0.18;
  const bx = -0.35;
  const bz = -0.35;
  k.box(FORT_CONCRETE, bx, 1.04, bz, 1.5, bh, 1.5);
  k.box(nuclear ? 'glow' : DARK, bx, 1.04 + bh * 0.55, bz, 1.53, 0.12, 1.53);
  k.box(FORT_CONCRETE, bx, 1.04 + bh, bz, 1.62, 0.1, 1.62);
  banner(k, bx + 0.78, 1.04 + bh * 0.95, bz + 0.45, 'x', 0.26, 0.5);
  banner(k, bx + 0.45, 1.04 + bh * 0.95, bz + 0.78, 'z', 0.26, 0.5);
  const deck = 1.14 + bh;
  // Masts, radar and vents along the back edge.
  k.cyl('iron', bx - 0.6, deck, bz - 0.6, 0.02, 0.035, 0.9, 8);
  k.box('iron', bx - 0.6, deck + 0.6, bz - 0.6, 0.4, 0.02, 0.02);
  k.box('iron', bx - 0.6, deck + 0.75, bz - 0.6, 0.26, 0.02, 0.02);
  k.cyl('iron', bx + 0.55, deck, bz - 0.6, 0.03, 0.05, 0.28, 8);
  k.tube(FORT_CONCRETE, bx + 0.52, deck + 0.36, bz - 0.58, 0.1, 0.05, 0.26, 0.5, -0.9);
  k.box('iron', bx - 0.55, deck, bz + 0.55, 0.26, 0.14, 0.26);
  pennant(k, bx + 0.7, deck, bz + 0.7, 0.55);
  // Crates and sandbags on the open deck.
  for (const [x, z] of [[0.85, 0.7], [0.85, 0.95], [0.6, 0.95]]) k.box('olive', x, 1.04, z, 0.2, 0.16, 0.2);
  if (level >= 3) {
    k.box('gold', bx, deck - 0.05, bz, 1.65, 0.035, 1.65);
    k.box('gold', 0, 0.99, 0, 3.19, 0.035, 3.19);
  }

  fittings(k, nuclear, deck, bx, bz);

  // The great gun, on the block's roof (its pivot is the castle's centre, just inside the block's corner).
  k.cyl('iron', 0, 1.04, 0, 0.5, 0.56, bh + 0.12, 24);
  if (nuclear) {
    w.cyl('iron', 0, 0, 0, 0.4, 0.5, 0.2, 24);
    w.ball('iron', 0, 0.24, 0, 0.36);
    for (const s of [-1, 1]) {
      w.tube('iron', 0.1, 0.34, s * 0.14, 1.25, 0.075, 0.045, 0.1);
      for (let i = 0; i < 4; i++) w.tube('glow', 0.45 + i * 0.2, 0.38 + i * 0.02, s * 0.14, 0.06, 0.09, 0.09, 0.1);
    }
    w.ball('glow', -0.22, 0.52, 0, 0.13);
    return { height: deck + 1.2, muzzle: deck + 0.4, mount: deck + 0.02 };
  }
  if (era === 6) {
    // Missile box.
    w.cyl('olive', 0, 0, 0, 0.4, 0.48, 0.18, 20);
    for (let r = 0; r < 2; r++) for (let i = 0; i < 4; i++) {
      const z = (i - 1.5) * 0.2;
      const x = -0.4 - Math.sin(0.35) * r * 0.2;
      w.tube('olive', x, 0.3 + r * 0.2, z, 0.95, 0.095, 0.095, 0.35);
      w.tube('#d9d5ca', x + Math.cos(0.35) * 0.88, 0.3 + r * 0.2 + Math.sin(0.35) * 0.88, z, 0.16, 0.06, 0.01, 0.35);
    }
  } else {
    w.cyl('olive', 0, 0, 0, 0.44, 0.5, 0.16, 20);
    w.box('olive', -0.08, 0.16, 0, 0.8, 0.32, 0.66);
    // Sloped mantlet, rivets, hatch, sight and stowage.
    w.add(new CylinderGeometry(0.2, 0.33, 0.24, 4), 'olive', new Vector3(0.26, 0.32, 0), new Euler(Math.PI / 4, 0, -Math.PI / 2, 'ZXY'));
    for (const s of [-1, 1]) for (let i = 0; i < 7; i++) for (const y of [0.2, 0.44]) w.box('iron', -0.42 + i * 0.11, y, s * 0.332, 0.018, 0.018, 0.01);
    w.cyl('iron', -0.2, 0.48, 0.14, 0.1, 0.11, 0.03, 16);
    w.cyl('iron', -0.2, 0.51, 0.14, 0.02, 0.02, 0.03, 8);
    w.box('iron', 0.1, 0.48, -0.18, 0.12, 0.08, 0.1);
    w.box('glass', 0.163, 0.5, -0.18, 0.008, 0.04, 0.07);
    w.box(WOOD, -0.52, 0.2, 0, 0.1, 0.16, 0.46);
    for (const s of [-1, 1]) {
      w.tube('iron', 0.3, 0.34, s * 0.17, 1.05, 0.085, 0.06, 0.1);
      w.tube('iron', 1.26, 0.436, s * 0.17, 0.05, 0.09, 0.09, 0.1);
      w.tube('iron', 1.35, 0.445, s * 0.17, 0.05, 0.09, 0.09, 0.1);
      w.tube('olive', 0.3, 0.34, s * 0.17, 0.4, 0.11, 0.1, 0.1);
    }
  }
  return { height: deck + 1.1, muzzle: deck + 0.4, mount: deck + 0.02 };
}
