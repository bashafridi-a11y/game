import { eraStyle } from '../entities/eras';
import type { EntityKind } from '../entities/types';
import { CONCRETE, DARK, STONE, STONE_DARK, WOOD, WOOD_DARK, type Kit } from './fortKit';

/**
 * Castles and the special towers (repeater, bombard, fire), one look per era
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
  flame?: number;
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

/** Merlons round a square parapet of half-width r. */
function squareMerlons(k: Kit, x: number, y: number, z: number, r: number, n: number, color = STONE, h = 0.15): void {
  for (let i = 0; i < n; i++) {
    const t = -r + ((i + 0.5) / n) * 2 * r;
    const w = (r / n) * 1.15;
    for (const s of [-1, 1]) {
      k.box(color, x + t, y, z + s * r, w, h, 0.09);
      k.box(color, x + s * r, y, z + t, 0.09, h, w);
    }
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

/** Tall dark slit window on the +X or +Z face. */
function slit(k: Kit, x: number, y: number, z: number, side: 'x' | 'z', w = 0.06, h = 0.24): void {
  k.box(STONE_DARK, x, y - 0.03, z, side === 'x' ? 0.03 : w + 0.08, h + 0.07, side === 'x' ? w + 0.08 : 0.03);
  k.box(DARK, x, y, z, side === 'x' ? 0.05 : w, h, side === 'x' ? w : 0.05);
}

/** Interlocking log walls of a square blockhouse. */
function logWalls(k: Kit, r: number, y0: number, h: number): void {
  const n = Math.round(h / 0.13);
  for (let i = 0; i < n; i++) {
    const y = y0 + (i + 0.5) * (h / n);
    const c = i % 3 === 1 ? WOOD_DARK : WOOD;
    for (const s of [-1, 1]) {
      if (i % 2) k.tube(c, -r - 0.09, y, s * r, 2 * r + 0.18, 0.07, 0.07);
      else k.tube(c, s * r, y, r + 0.09, 2 * r + 0.18, 0.07, 0.07, 0, Math.PI / 2);
    }
  }
  k.box(WOOD_DARK, 0, y0, 0, 2 * r - 0.05, h, 2 * r - 0.05);
}

/**
 * What every tower gains with its level: II stands on a stepped plinth with
 * team banners, III on a taller one with corner posts, braziers and gilding.
 * Returns how far the tower itself is lifted.
 */
export function dressTower(k: Kit, style: number, level: number): number {
  if (level <= 1) return 0;
  const base = style === 2 ? CONCRETE : style === 0 ? STONE_DARK : STONE;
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
    if (style === 2) k.ball('gold', sx * 0.82, lift + 0.47, sz * 0.82, 0.07);
    else {
      // Braziers.
      k.cyl('iron', sx * 0.82, lift + 0.42, sz * 0.82, 0.1, 0.05, 0.1, 10);
      k.ball('fire', sx * 0.82, lift + 0.53, sz * 0.82, 0.065);
    }
  }
  if (level >= 3) k.box('gold', 0, lift - 0.05, 0, 1.73, 0.035, 1.73);
  banner(k, 0.87, lift + (level === 3 ? 0.42 : 0.3), 0.28, 'x', 0.22, 0.42);
  banner(k, 0.28, lift + (level === 3 ? 0.42 : 0.3), 0.87, 'z', 0.22, 0.42);
  for (const [x, z] of [[0.87, 0.28], [0.28, 0.87]]) {
    for (const s of [-1, 1]) k.cyl(WOOD_DARK, x + (z > x ? s * 0.15 : 0), 0, z + (x > z ? s * 0.15 : 0), 0.018, 0.02, lift + (level === 3 ? 0.45 : 0.33), 6);
  }
  k.lift = lift;
  return lift;
}

export function specialTower(k: Kit, w: Kit, kind: EntityKind, era: number, level: number): Works {
  if (kind === 'repeater') return repeater(k, w, era, level);
  if (kind === 'bombard') return bombard(k, w, era, level);
  return fireTower(k, w, era, level);
}

/** A slim square tower with an open fighting deck and a fast-shooting engine on it. */
function repeater(k: Kit, w: Kit, era: number, level: number): Works {
  const style = eraStyle(era);
  let top: number;
  if (style === 0) {
    top = 1.45;
    logWalls(k, 0.46, 0, top);
    k.box(DARK, 0.54, 0.05, -0.1, 0.05, 0.4, 0.24);
    k.box(WOOD, 0, top, 0, 1.36, 0.08, 1.36);
    for (const s of [-1, 1]) {
      k.box(WOOD_DARK, 0, top + 0.08, s * 0.65, 1.36, 0.22, 0.05);
      k.box(WOOD_DARK, s * 0.65, top + 0.08, 0, 0.05, 0.22, 1.36);
      // Struts under the deck.
      for (const o of [-0.35, 0.35]) {
        k.tube(WOOD_DARK, s * 0.5, top - 0.32, o, 0.36, 0.03, 0.03, s > 0 ? 1.1 : Math.PI - 1.1);
        k.tube(WOOD_DARK, o, top - 0.32, s * 0.5, 0.36, 0.03, 0.03, 1.1, s > 0 ? -Math.PI / 2 : Math.PI / 2);
      }
    }
    // Round shields hung on the deck rail.
    for (const o of [-0.38, 0, 0.38]) {
      k.tube('cloth', 0.67, top + 0.18, o, 0.03, 0.13, 0.13);
      k.tube('bronze', 0.69, top + 0.18, o, 0.04, 0.045, 0.04);
      k.tube('cloth', o, top + 0.18, 0.67, 0.03, 0.13, 0.13, 0, -Math.PI / 2);
      k.tube('bronze', o, top + 0.18, 0.69, 0.04, 0.045, 0.04, 0, -Math.PI / 2);
    }
  } else if (style === 1) {
    top = 1.7;
    k.cyl(STONE_DARK, 0, 0, 0, 0.74, 0.88, 0.4, 4, Q);
    k.box(STONE, 0, 0.4, 0, 0.98, top - 0.4, 0.98);
    k.box(STONE_DARK, 0, 0.98, 0, 1.03, 0.05, 1.03);
    for (const [sx, sz] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) k.box(STONE_DARK, sx * 0.47, 0.35, sz * 0.47, 0.14, top - 0.35, 0.14);
    // Corbels carry the wider deck.
    for (let i = 0; i < 5; i++) {
      const o = -0.44 + i * 0.22;
      for (const s of [-1, 1]) {
        k.box(STONE_DARK, o, top - 0.14, s * 0.55, 0.08, 0.14, 0.14);
        k.box(STONE_DARK, s * 0.55, top - 0.14, o, 0.14, 0.14, 0.08);
      }
    }
    k.box(STONE, 0, top, 0, 1.3, 0.12, 1.3);
    squareMerlons(k, 0, top + 0.12, 0, 0.6, 5);
    slit(k, 0.5, 0.62, 0, 'x');
    slit(k, 0.5, 1.15, 0, 'x');
    slit(k, 0, 1.15, 0.5, 'z');
    k.box(WOOD_DARK, 0, 0.05, 0.63, 0.28, 0.5, 0.08);
    top += 0.12;
  } else {
    top = 1.15;
    k.cyl(CONCRETE, 0, 0, 0, 0.62, 0.8, 0.45, 8, Math.PI / 8);
    k.cyl(CONCRETE, 0, 0.45, 0, 0.5, 0.56, 0.55, 8, Math.PI / 8);
    k.cyl(DARK, 0, 0.66, 0, 0.545, 0.55, 0.09, 8, Math.PI / 8);
    k.cyl('iron', 0, 1.0, 0, 0.66, 0.6, 0.15, 16);
    if (era >= 7) {
      k.cyl('glow', 0, 0.9, 0, 0.53, 0.53, 0.05, 16);
      k.cyl('glow', 0, 1.13, 0, 0.56, 0.56, 0.03, 16);
    } else for (let i = 0; i < 12; i++) {
      const a = (i / 12) * TAU;
      k.tube('#a59a7a', Math.cos(a) * 0.86 - 0.1 * Math.sin(a), 0.07, Math.sin(a) * 0.86 + 0.1 * Math.cos(a), 0.2, 0.08, 0.08, 0, a + Math.PI / 2);
    }
    k.box('cloth', 0.6, 0.2, 0.25, 0.1, 0.22, 0.2);
  }

  // The engine. Level III doubles it up.
  const twin = level >= 3;
  if (era <= 3) {
    w.cyl(WOOD_DARK, 0, 0, 0, 0.07, 0.14, 0.34, 8);
    for (const dy of twin ? [0.36, 0.62] : [0.36]) {
      w.box(WOOD, 0.05, dy, 0, 1.0, 0.09, 0.12);
      w.box(WOOD_DARK, -0.12, dy + 0.09, 0, 0.4, 0.17, 0.1); // the magazine of bolts
      w.box('bronze', 0.46, dy - 0.01, 0, 0.08, 0.12, 0.18);
      for (const s of [-1, 1]) {
        w.tube('iron', 0.46, dy + 0.05, 0, 0.56, 0.035, 0.018, 0, s * -(Math.PI / 2 + 0.32));
        w.tube('#d8ccaa', -0.02, dy + 0.06, 0, 0.6, 0.007, 0.007, 0, s * -(Math.PI / 2 - 0.55));
      }
      w.tube('iron', 0.3, dy + 0.11, 0, 0.42, 0.014, 0.01);
    }
    w.tube('iron', -0.36, 0.42, -0.16, 0.32, 0.018, 0.018, 0, -Math.PI / 2);
  } else if (era === 4) {
    // Volley gun: ranks of barrels on a wheeled bed.
    w.box(WOOD, -0.08, 0.14, 0, 0.72, 0.12, 0.5);
    for (const s of [-1, 1]) {
      w.tube(WOOD_DARK, 0, 0.17, s * 0.3, 0.05, 0.17, 0.17, 0, s * -Math.PI / 2);
      w.tube('iron', 0, 0.17, s * 0.34, 0.03, 0.05, 0.05, 0, s * -Math.PI / 2);
    }
    for (let row = 0; row < (twin ? 3 : 2); row++) for (let i = 0; i < 6; i++) w.tube('iron', -0.2, 0.31 + row * 0.1, -0.2 + i * 0.08, 0.72, 0.034, 0.03, 0.05);
    w.box('bronze', -0.2, 0.26, 0, 0.12, twin ? 0.36 : 0.26, 0.54);
    w.box('bronze', 0.22, 0.27, 0, 0.05, twin ? 0.34 : 0.24, 0.52);
  } else if (era === 5) {
    w.cyl('iron', 0, 0, 0, 0.12, 0.2, 0.26, 12);
    for (const dz of twin ? [-0.17, 0.17] : [0]) {
      w.tube('bronze', -0.3, 0.38, dz, 0.42, 0.13, 0.13);
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * TAU;
        w.tube('iron', 0.1, 0.38 + Math.sin(a) * 0.075, dz + Math.cos(a) * 0.075, 0.72, 0.026, 0.026);
      }
      w.tube('bronze', 0.62, 0.38, dz, 0.05, 0.12, 0.12);
      w.box('iron', -0.12, 0.5, dz, 0.1, 0.24, 0.09);
    }
    w.box('olive', 0.12, 0.16, 0, 0.04, 0.5, twin ? 0.86 : 0.62);
  } else if (era === 6) {
    w.cyl('olive', 0, 0, 0, 0.36, 0.42, 0.16, 16);
    w.box('olive', -0.08, 0.16, 0, 0.6, 0.3, 0.46);
    for (const s of [-1, 1]) for (const dy of twin ? [0.24, 0.4] : [0.32]) {
      w.tube('iron', 0.1, dy, s * 0.31, 0.85, 0.045, 0.035);
      w.tube('iron', 0.9, dy, s * 0.31, 0.1, 0.055, 0.055);
      w.tube('olive', -0.25, dy, s * 0.31, 0.35, 0.1, 0.1);
    }
    w.box(DARK, 0.23, 0.32, 0, 0.03, 0.08, 0.24);
    w.cyl('iron', -0.3, 0.46, 0, 0.02, 0.02, 0.22, 6);
    w.box('iron', -0.3, 0.68, 0, 0.05, 0.1, 0.34);
  } else {
    w.cyl('iron', 0, 0, 0, 0.3, 0.4, 0.18, 20);
    w.ball('iron', 0, 0.3, 0, 0.27);
    for (const s of twin ? [-1, 0, 1] : [-1, 1]) {
      const z = s * 0.17;
      w.tube('iron', 0.05, 0.32, z, 0.85, 0.05, 0.035);
      for (let i = 0; i < 4; i++) w.tube('glow', 0.32 + i * 0.14, 0.32, z, 0.05, 0.068, 0.068);
    }
    w.ball('glow', -0.18, 0.44, 0, 0.09);
  }
  return { height: top + 0.75, muzzle: top + 0.4, mount: top };
}

/** A squat, massive tower built to carry one great engine. */
function bombard(k: Kit, w: Kit, era: number, level: number): Works {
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
    k.box(WOOD_DARK, 0.62, 0.02, 0.66, 0.1, 0.5, 0.3, Q);
    top += 0.08;
    // Shot piled ready behind the parapet.
    for (const [x, z] of [[-0.55, 0.3], [-0.42, 0.42], [-0.6, 0.12]]) k.ball(era === 4 ? 'iron' : STONE, x, top + 0.07, z, 0.08);
  } else {
    top = 0.95;
    k.cyl(CONCRETE, 0, 0, 0, 0.88, 1.0, 0.5, 8, Math.PI / 8);
    k.cyl(CONCRETE, 0, 0.5, 0, 0.8, 0.84, 0.35, 8, Math.PI / 8);
    k.cyl('iron', 0, 0.85, 0, 0.74, 0.78, 0.1, 24);
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * TAU + Q;
      k.box(CONCRETE, Math.cos(a) * 0.9, 0, Math.sin(a) * 0.9, 0.24, 0.72, 0.3, -a);
      if (era >= 7) k.box('glow', Math.cos(a) * 1.0, 0.3, Math.sin(a) * 1.0, 0.06, 0.3, 0.08, -a);
    }
    if (era >= 7) k.cyl('glow', 0, 0.62, 0, 0.83, 0.84, 0.05, 24);
    k.box('cloth', 0.93, 0.15, 0, 0.06, 0.24, 0.26);
    k.box('cloth', 0, 0.15, 0.93, 0.26, 0.24, 0.06);
  }

  const big = 1 + (level - 1) * 0.1;
  if (era <= 3) {
    // Mangonel: a frame, a wound rope bundle and a long arm with its bucket.
    for (const s of [-1, 1]) {
      w.box(WOOD_DARK, 0, 0.04, s * 0.27, 1.15, 0.12, 0.1);
      w.box(WOOD, 0.12, 0.16, s * 0.27, 0.1, 0.55 * big, 0.09);
      w.tube(WOOD, -0.42, 0.14, s * 0.27, 0.72, 0.035, 0.035, 0.72);
    }
    w.box(WOOD_DARK, 0.12, 0.16 + 0.55 * big, 0, 0.14, 0.12, 0.66);
    w.tube('#c8b080', -0.02, 0.2, 0.27, 0.54, 0.08, 0.08, 0, Math.PI / 2);
    w.tube(WOOD, -0.02, 0.2, 0, 0.98 * big, 0.055, 0.04, Math.PI - 0.62);
    w.ball(STONE, -0.8 * big, 0.88 * big - 0.05, 0, 0.13);
    w.cyl('iron', -0.8 * big, 0.68 * big, 0, 0.15, 0.08, 0.1, 12);
    w.tube('iron', -0.45, 0.22, 0.34, 0.68, 0.03, 0.03, 0, Math.PI / 2);
  } else if (era === 4) {
    w.box(WOOD, -0.18, 0.1, 0, 0.8, 0.2, 0.36);
    for (const s of [-1, 1]) for (const x of [-0.42, 0.08]) w.tube(WOOD_DARK, x, 0.13, s * 0.19, 0.08, 0.13, 0.13, 0, s * -Math.PI / 2);
    w.tube('bronze', -0.5, 0.36, 0, 1.45 * big, 0.17 * big, 0.12 * big, 0.12);
    for (const t of [0.05, 0.5, 0.95]) w.tube('bronze', -0.5 + t * 1.4 * big, 0.36 + t * 0.17, 0, 0.07, 0.19 * big - t * 0.045, 0.19 * big - t * 0.045, 0.12);
    w.ball('bronze', -0.56, 0.35, 0, 0.08);
  } else if (era === 5) {
    w.cyl('iron', 0, 0, 0, 0.42, 0.5, 0.12, 20);
    for (const s of [-1, 1]) w.box('olive', -0.05, 0.12, s * 0.24, 0.6, 0.36, 0.06);
    w.tube('iron', -0.4, 0.3, 0, 1.45 * big, 0.17 * big, 0.12 * big, 0.42);
    w.tube('olive', -0.3, 0.48, 0, 0.75, 0.06, 0.06, 0.42);
    w.box('olive', 0.2, 0.16, 0, 0.05, 0.6, 0.86);
  } else if (era === 6) {
    w.cyl('olive', 0, 0, 0, 0.36, 0.45, 0.16, 20);
    for (const s of [-1, 1]) w.box('olive', -0.1, 0.16, s * 0.4, 0.34, 0.3, 0.07);
    const rows = level >= 3 ? 3 : 2;
    const c = Math.cos(0.42);
    const n = Math.sin(0.42);
    for (let r = 0; r < rows; r++) for (let i = 0; i < 3; i++) {
      const up = 0.24 + r * 0.22;
      const x = -0.42 - n * r * 0.22;
      const z = (i - 1) * 0.22;
      w.tube('olive', x, up, z, 0.98, 0.105, 0.105, 0.42);
      w.tube(DARK, x + c * 0.97, up + n * 0.97, z, 0.02, 0.09, 0.09, 0.42);
      w.tube('#d9d5ca', x + c * 0.9, up + n * 0.9, z, 0.18, 0.07, 0.01, 0.42);
    }
  } else {
    w.cyl('iron', 0, 0, 0, 0.42, 0.5, 0.16, 24);
    w.box('iron', -0.32, 0.16, 0, 0.5, 0.36, 0.5);
    for (const s of [-1, 1]) {
      w.tube('iron', -0.2, 0.36, s * 0.13, 1.5 * big, 0.075, 0.05, 0.12);
      w.tube('glow', -0.05, 0.38, s * 0.045, 1.25 * big, 0.02, 0.02, 0.12);
    }
    for (let i = 0; i < 4; i++) w.tube('iron', 0.1 + i * 0.28, 0.4 + i * 0.034, 0.2, 0.4, 0.03, 0.03, 0, Math.PI / 2);
    w.ball('glow', -0.45, 0.58, 0, 0.12);
  }
  return { height: top + 1.05, muzzle: top + 0.5, mount: top };
}

/** Dark hexagonal tower crowned by an open fire (later: fuel tanks and a flame projector). */
function fireTower(k: Kit, w: Kit, era: number, level: number): Works {
  const style = eraStyle(era);
  if (style <= 1) {
    const top = style === 0 ? 1.4 : 1.65;
    if (style === 0) {
      // Field-stone foot, timber upper works.
      k.cyl(STONE_DARK, 0, 0, 0, 0.6, 0.76, 0.7, 6);
      k.cyl(WOOD, 0, 0.7, 0, 0.52, 0.56, top - 0.7, 6);
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * TAU + Math.PI / 2;
        k.cyl(WOOD_DARK, Math.cos(a) * 0.55, 0.6, Math.sin(a) * 0.55, 0.05, 0.06, top - 0.6, 7);
      }
      k.cyl(WOOD_DARK, 0, 1.0, 0, 0.59, 0.59, 0.06, 6);
    } else {
      k.cyl(STONE_DARK, 0, 0, 0, 0.64, 0.82, 0.5, 6);
      k.cyl(STONE_DARK, 0, 0.5, 0, 0.54, 0.6, top - 0.5, 6);
      k.cyl(STONE, 0, 1.0, 0, 0.62, 0.62, 0.07, 6);
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * TAU + Math.PI / 2;
        k.cyl(STONE, Math.cos(a) * 0.56, 0.3, Math.sin(a) * 0.56, 0.06, 0.1, top - 0.3, 6);
      }
    }
    k.cyl(STONE, 0, top, 0, 0.74, 0.56, 0.16, 6);
    k.cyl(STONE_DARK, 0, top + 0.16, 0, 0.74, 0.74, 0.1, 6);
    // Fire-lit windows.
    for (const [x, z, side] of [[0.5, 0, 'x'], [0, 0.5, 'z']] as const) {
      const r = side === 'z' ? 0.53 : 0.48;
      k.box(DARK, x ? r : 0, 1.12, z ? r : 0, side === 'x' ? 0.1 : 0.16, 0.28, side === 'x' ? 0.16 : 0.1);
      k.box('fire', x ? r + 0.035 : 0, 1.14, z ? r + 0.035 : 0, side === 'x' ? 0.05 : 0.1, 0.2, side === 'x' ? 0.1 : 0.05);
    }
    // Cauldrons slung on arms over the parapet.
    const pots = level >= 3 ? 6 : level === 2 ? 4 : 3;
    for (let i = 0; i < pots; i++) {
      const a = (i / pots) * TAU + 0.3;
      const [c, s] = [Math.cos(a), Math.sin(a)];
      k.tube(WOOD_DARK, c * 0.5, top + 0.36, s * 0.5, 0.5, 0.035, 0.03, 0, -a);
      k.cyl('iron', c * 0.92, top + 0.2, s * 0.92, 0.008, 0.008, 0.16, 5);
      k.cyl('iron', c * 0.92, top + 0.05, s * 0.92, 0.12, 0.07, 0.15, 12);
      k.cyl('fire', c * 0.92, top + 0.19, s * 0.92, 0.095, 0.095, 0.02, 12);
    }
    // The great brazier.
    k.cyl('iron', 0, top + 0.26, 0, 0.42, 0.2, 0.26, 16);
    k.cyl(level >= 3 ? 'gold' : 'bronze', 0, top + 0.5, 0, 0.45, 0.45, 0.05, 16);
    for (const [x, z, r] of [[0, 0, 0.2], [0.17, 0.08, 0.13], [-0.14, 0.12, 0.13], [0.02, -0.18, 0.14]]) k.ball('fire', x, top + 0.55, z, r);
    if (era === 4) {
      // Brass siphon that turns to the enemy.
      w.tube('bronze', 0.1, 0, 0, 0.85, 0.09, 0.05, 0.05);
      w.tube('bronze', 0.93, 0.045, 0, 0.12, 0.1, 0.12, 0.05);
    }
    return { height: top + 1.0, muzzle: top + 0.6, mount: top + 0.36, flame: top + 0.62 };
  }
  // Modern: armoured pump house with fuel tanks and a projector; nuclear: a caged plasma orb.
  k.cyl(CONCRETE, 0, 0, 0, 0.66, 0.84, 0.5, 6);
  k.cyl('iron', 0, 0.5, 0, 0.5, 0.56, 0.4, 6);
  if (era <= 6) {
    for (const [x, z] of [[-0.62, 0.55], [0.55, -0.62], ...(level >= 2 ? [[-0.7, -0.62]] : [])]) {
      k.cyl('cloth', x, 0.08, z, 0.22, 0.22, 0.62, 16);
      k.ball('cloth', x, 0.7, z, 0.22);
      k.cyl('iron', x, 0.3, z, 0.232, 0.232, 0.05, 16);
      k.cyl('bronze', x, 0.88, z, 0.03, 0.03, 0.1, 8);
      k.tube('bronze', x, 0.93, z, 0.6, 0.025, 0.025, 0, Math.atan2(z, -x));
    }
    w.cyl('olive', 0, 0, 0, 0.36, 0.42, 0.26, 16);
    w.ball('olive', 0, 0.26, 0, 0.3);
    for (const z of level >= 3 ? [-0.13, 0.13] : [0]) {
      w.tube('iron', 0.1, 0.34, z, 0.72, 0.075, 0.06, 0.06);
      w.tube(DARK, 0.8, 0.382, z, 0.14, 0.06, 0.1, 0.06);
      w.ball('fire', 0.95, 0.39, z, 0.045);
    }
    return { height: 1.6, muzzle: 1.25, mount: 0.9 };
  }
  k.cyl('glow', 0, 0.62, 0, 0.55, 0.55, 0.05, 6);
  for (let i = 0; i < 3 + level; i++) {
    const a = (i / (3 + level)) * TAU;
    const [c, s] = [Math.cos(a), Math.sin(a)];
    k.tube('iron', c * 0.45, 0.85, s * 0.45, 0.55, 0.06, 0.045, 1.25, -a);
    k.tube('iron', c * 0.62, 1.36, s * 0.62, 0.62, 0.045, 0.015, Math.PI - 0.95, -a);
  }
  k.cyl('iron', 0, 0.9, 0, 0.14, 0.3, 0.2, 16);
  k.ball('glow', 0, 1.38, 0, 0.26 + level * 0.02);
  return { height: 2.0, muzzle: 1.38, flame: 1.4 };
}

/** Round corner tower of a castle. Returns its top. */
function drum(k: Kit, x: number, z: number, r: number, h: number, roof: boolean, gilded: boolean): number {
  k.cyl(STONE_DARK, x, 0, z, r, r * 1.22, 0.4, 20);
  k.cyl(STONE, x, 0.4, z, r * 0.96, r, h - 0.4, 20);
  k.cyl(STONE_DARK, x, h * 0.62, z, r * 1.03, r * 1.03, 0.05, 20);
  k.cyl(STONE_DARK, x, h - 0.1, z, r * 1.2, r * 0.96, 0.12, 20);
  k.cyl(STONE, x, h, z, r * 1.2, r * 1.2, 0.08, 20);
  ringMerlons(k, x, h + 0.08, z, r * 1.13, 10, 0.13);
  for (const a of [0.2, Math.PI / 2 - 0.2]) k.box(DARK, x + Math.cos(a) * r * 0.97, h * 0.72, z + Math.sin(a) * r * 0.97, 0.05, 0.2, 0.055, -a);
  if (!roof) return h + 0.22;
  k.cyl(STONE, x, h + 0.08, z, r * 0.8, r * 0.8, 0.16, 18);
  k.cone('team', x, h + 0.24, z, r * 1.02, r * 1.75, 20);
  k.ball(gilded ? 'gold' : 'iron', x, h + 0.26 + r * 1.75, z, 0.045);
  return h + 0.24 + r * 1.75;
}

/** Curtain wall along one side of the castle, with a wall-walk and merlons. */
function rampart(k: Kit, ax: number, az: number, bx: number, bz: number, h: number, t: number, hoarding: boolean): void {
  const len = Math.hypot(bx - ax, bz - az);
  const along = Math.abs(bx - ax) > Math.abs(bz - az);
  const cx = (ax + bx) / 2;
  const cz = (az + bz) / 2;
  const box = (c: string, y: number, l: number, hh: number, d: number, off = 0) =>
    along ? k.box(c, cx, y, cz + off, l, hh, d) : k.box(c, cx + off, y, cz, d, hh, l);
  box(STONE, 0, len, h, t);
  box(STONE_DARK, 0, len, 0.22, t + 0.12);
  box(STONE_DARK, h - 0.06, len, 0.06, t + 0.08);
  const out = Math.sign(along ? cz : cx);
  const n = Math.round(len / 0.2);
  for (let i = 0; i < n; i += 2) {
    const u = -len / 2 + ((i + 0.5) / n) * len;
    for (const s of [out, -out]) {
      const o = (t / 2 - 0.04) * s;
      if (along) k.box(STONE, cx + u, h, cz + o, len / n, s === out ? 0.15 : 0.07, 0.08);
      else k.box(STONE, cx + o, h, cz + u, 0.08, s === out ? 0.15 : 0.07, len / n);
    }
  }
  if (!hoarding) return;
  // Timber gallery hung outside the parapet, with a shingled lean-to roof.
  box(WOOD, h - 0.08, len * 0.92, 0.26, 0.12, out * (t / 2 + 0.06));
  box(WOOD_DARK, h + 0.2, len * 0.95, 0.05, t + 0.2, out * 0.06);
}

/** A hall with a pitched roof; the ridge runs along X. */
function hall(k: Kit, x: number, z: number, l: number, w: number, h: number): void {
  k.box('#d9cdb4', x, 0, z, l, h, w);
  for (const s of [-1, 1]) for (let i = 0; i <= 4; i++) k.box(WOOD_DARK, x - l / 2 + (i / 4) * l, 0, z + (s * w) / 2, 0.05, h, 0.03);
  k.box(WOOD_DARK, x, h * 0.5, z, l + 0.02, 0.05, w + 0.04);
  k.box(WOOD_DARK, x, h - 0.04, z, l + 0.08, 0.06, w + 0.1);
  // Two sloping slabs meeting at the ridge.
  const rise = w * 0.62;
  const steps = 5;
  for (let i = 0; i < steps; i++) k.box('team', x, h + (i / steps) * rise, z, l + 0.16, rise / steps + 0.01, (w + 0.2) * (1 - (i + 0.35) / steps));
  k.box(WOOD_DARK, x, h + rise, z, l + 0.18, 0.04, 0.07);
}

/** The castle (4x4 tiles): curtain walls, corner towers, gatehouse and keep, by era and level. */
export function castle(k: Kit, w: Kit, era: number, level: number): Works {
  return eraStyle(era) === 2 ? fortress(k, w, era, level) : stoneCastle(k, w, era, level);
}

function stoneCastle(k: Kit, w: Kit, era: number, level: number): Works {
  const W = 1.55;
  const h = 0.9 + level * 0.08;
  const guns = era >= 4;
  k.box(STONE_DARK, 0, 0, 0, 2 * W, 0.05, 2 * W); // courtyard paving
  rampart(k, -W, -W, W, -W, h, 0.3, false);
  rampart(k, -W, -W, -W, W, h, 0.3, false);
  rampart(k, W, -W, W, W, h, 0.3, level >= 2 && !guns);
  rampart(k, -W, W, -0.5, W, h, 0.3, level >= 2 && !guns);
  rampart(k, 0.5, W, W, W, h, 0.3, level >= 2 && !guns);

  const th = 1.5 + level * 0.14;
  for (const [sx, sz] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) {
    if (guns) {
      // Star-fort bastion: an arrowhead of low, thick masonry with cannon.
      const [x, z] = [sx * W * 1.02, sz * W * 1.02];
      k.cyl(STONE_DARK, x, 0, z, 0.58, 0.68, 0.35, 4, 0);
      k.cyl(STONE, x, 0.35, z, 0.54, 0.58, h - 0.2, 4, 0);
      k.cyl(STONE_DARK, x, h + 0.15, z, 0.6, 0.6, 0.07, 4, 0);
      const a = Math.atan2(sz, sx);
      for (const d of level >= 3 ? [-0.75, 0, 0.75] : [-0.45, 0.45]) {
        k.tube('bronze', x + Math.cos(a + d) * 0.02, h + 0.33, z + Math.sin(a + d) * 0.02, 0.55, 0.075, 0.055, 0.04, -(a + d));
        k.box(WOOD_DARK, x + Math.cos(a + d) * 0.1, h + 0.22, z + Math.sin(a + d) * 0.1, 0.24, 0.07, 0.14, -(a + d));
      }
    } else drum(k, sx * W, sz * W, 0.36, th, true, level >= 3);
  }

  // Gatehouse on the viewer's left-hand face.
  for (const s of [-1, 1]) drum(k, s * 0.42, W + 0.06, 0.26, h + 0.42, !guns, level >= 3);
  k.box(STONE, 0, 0, W, 0.62, h + 0.3, 0.5);
  squareMerlons(k, 0, h + 0.3, W, 0.24, 3);
  k.box(DARK, 0, 0, W + 0.24, 0.36, 0.52, 0.04);
  k.tube(DARK, 0, 0.52, W + 0.22, 0.04, 0.18, 0.18, 0, -Math.PI / 2);
  for (let i = 0; i < 4; i++) k.box('iron', -0.135 + i * 0.09, 0.16, W + 0.265, 0.02, 0.5, 0.02);
  for (const y of [0.28, 0.44, 0.58]) k.box('iron', 0, y, W + 0.265, 0.32, 0.02, 0.02);
  k.box(WOOD, 0, 0.02, W + 0.42, 0.38, 0.04, 0.34); // drawbridge
  banner(k, 0, h + 0.22, W + 0.27, 'z', 0.2, 0.26);

  // The keep.
  const kx = -0.3;
  const kz = -0.3;
  const kr = 0.68;
  const kh = 2.0 + level * 0.28;
  k.cyl(STONE_DARK, kx, 0, kz, kr * 1.45, kr * 1.65, 0.5, 4, Q);
  k.box(STONE, kx, 0.4, kz, kr * 2, kh - 0.4, kr * 2);
  for (const y of [1.15, 1.75]) k.box(STONE_DARK, kx, y, kz, kr * 2 + 0.06, 0.05, kr * 2 + 0.06);
  for (let i = 0; i < 6; i++) {
    const o = -kr + 0.12 + i * ((2 * kr - 0.24) / 5);
    for (const s of [-1, 1]) {
      k.box(STONE_DARK, kx + o, kh - 0.14, kz + s * (kr + 0.05), 0.08, 0.14, 0.12);
      k.box(STONE_DARK, kx + s * (kr + 0.05), kh - 0.14, kz + o, 0.12, 0.14, 0.08);
    }
  }
  k.box(STONE, kx, kh, kz, kr * 2 + 0.24, 0.1, kr * 2 + 0.24);
  squareMerlons(k, kx, kh + 0.1, kz, kr + 0.08, 6);
  for (const o of [-0.34, 0.34]) for (const y of [1.3, ...(level >= 2 ? [1.92] : [])]) {
    slit(k, kx + kr, y, kz + o, 'x', 0.1, 0.28);
    slit(k, kx + o, y, kz + kr, 'z', 0.1, 0.28);
  }
  banner(k, kx + kr + 0.03, kh - 0.2, kz, 'x', 0.3, 0.8);
  banner(k, kx, kh - 0.2, kz + kr + 0.03, 'z', 0.3, 0.8);
  let height = kh + 0.7;
  if (guns) {
    // Domed gun platform with a heavy cannon that turns to the enemy.
    k.cyl(STONE_DARK, kx, kh + 0.1, kz, 0.5, 0.52, 0.18, 24);
    height = kh + 0.9;
  } else {
    // Stair turrets at the keep's corners and a steep roof between them.
    for (const [sx, sz] of level >= 3 ? [[1, -1], [-1, 1], [-1, -1], [1, 1]] : level === 2 ? [[1, -1], [-1, 1]] : [[-1, -1]]) {
      const [x, z] = [kx + sx * kr, kz + sz * kr];
      k.cyl(STONE, x, kh - 0.7, z, 0.2, 0.2, 1.05, 16);
      k.cyl(STONE_DARK, x, kh - 0.86, z, 0.2, 0.06, 0.18, 16);
      k.cyl(STONE_DARK, x, kh + 0.33, z, 0.24, 0.2, 0.07, 16);
      k.cone('team', x, kh + 0.4, z, 0.25, 0.5, 16);
      k.ball(level >= 3 ? 'gold' : 'iron', x, kh + 0.92, z, 0.035);
    }
    k.cone('team', kx, kh + 0.1, kz, kr * 1.08, 0.75, 4, Q);
    pennant(k, kx, kh + 0.8, kz, 0.6);
    height = kh + 1.4;
  }
  if (level >= 3) k.box('gold', kx, kh + 0.03, kz, kr * 2 + 0.27, 0.04, kr * 2 + 0.27);

  // Courtyard life: a timbered hall, barrels and hay.
  hall(k, 0.92, -0.75, 0.62, 0.72, 0.5);
  for (const [x, z] of [[0.7, 0.9], [0.86, 0.98], [0.76, 1.08]]) {
    k.cyl(WOOD, x, 0.05, z, 0.07, 0.07, 0.17, 10);
    k.cyl('iron', x, 0.11, z, 0.075, 0.075, 0.02, 10);
  }
  k.cone('#c8a858', -1.05, 0.05, 0.95, 0.22, 0.3, 10);
  pennant(k, 1.55, guns ? h + 0.2 : th + 0.85, 1.55, 0.35);

  if (guns) {
    // On its turntable: the pivot sits at the castle's centre, so keep the gun close to it.
    k.box(STONE, 0, 0, 0, 0.5, 0.2, 0.5);
    w.box(WOOD, -0.1, 0.02, 0, 0.7, 0.18, 0.34);
    w.tube('bronze', -0.4, 0.3, 0, 1.15, 0.14, 0.1, 0.12);
    w.tube('bronze', 0.68, 0.43, 0, 0.07, 0.13, 0.13, 0.12);
    for (const s of [-1, 1]) for (const x of [-0.34, 0.12]) w.tube(WOOD_DARK, x, 0.1, s * 0.17, 0.07, 0.11, 0.11, 0, s * -Math.PI / 2);
    return { height, muzzle: kh + 0.55, mount: kh + 0.28 };
  }
  return { height, muzzle: kh * 0.8 };
}

/** Industrial to Nuclear Era fortress: sloped concrete, gun turrets and a command block. */
function fortress(k: Kit, w: Kit, era: number, level: number): Works {
  const nuclear = era >= 7;
  const steel = nuclear ? 'iron' : 'olive';
  // Sloped apron and main deck.
  k.cyl(CONCRETE, 0, 0, 0, 2.35, 2.72, 0.42, 4, Q);
  k.box(CONCRETE, 0, 0.42, 0, 3.0, 0.5, 3.0);
  k.box(DARK, 0, 0.6, 0, 3.03, 0.08, 2.3);
  k.box(DARK, 0, 0.6, 0, 2.3, 0.08, 3.03);
  k.box(CONCRETE, 0, 0.92, 0, 3.16, 0.12, 3.16);
  if (nuclear) {
    k.box('glow', 0, 0.8, 0, 3.04, 0.05, 3.04);
    k.cyl('glow', 0, 0.36, 0, 2.38, 2.42, 0.04, 4, Q);
  }
  for (const s of [-1, 1]) for (const o of [-0.9, -0.3, 0.3, 0.9]) {
    k.box(CONCRETE, s * 1.56, 0.1, o, 0.22, 0.85, 0.14);
    k.box(CONCRETE, o, 0.1, s * 1.56, 0.14, 0.85, 0.22);
  }
  // Blast doors.
  k.box(CONCRETE, 0, 0, 1.72, 0.9, 0.78, 0.4);
  k.box('iron', 0, 0.02, 1.93, 0.62, 0.6, 0.04);
  k.box(DARK, 0, 0.02, 1.955, 0.02, 0.6, 0.02);
  for (let i = 0; i < 6; i++) k.box(i % 2 ? DARK : 'gold', -0.375 + i * 0.15, 0.64, 1.94, 0.15, 0.07, 0.04);

  // Corner turrets, guns facing out.
  for (const [sx, sz] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) {
    const [x, z] = [sx * 1.36, sz * 1.36];
    const a = Math.atan2(sz, sx);
    if (nuclear) {
      k.cyl(CONCRETE, x, 0, z, 0.36, 0.5, 1.2, 8);
      k.cyl('iron', x, 1.2, z, 0.12, 0.3, 0.7 + level * 0.12, 8);
      k.ball('glow', x, 2.05 + level * 0.12, z, 0.13 + level * 0.015);
      for (let i = 0; i < 3; i++) k.cyl('glow', x, 1.3 + i * 0.2, z, 0.27 - i * 0.045, 0.27 - i * 0.045, 0.035, 12);
      continue;
    }
    k.cyl(CONCRETE, x, 0, z, 0.44, 0.52, 1.12, 12);
    k.cyl(steel, x, 1.12, z, 0.38, 0.42, 0.12, 18);
    k.ball(steel, x, 1.22, z, 0.32);
    for (const d of level >= 2 ? [-0.1, 0.1] : [0]) k.tube('iron', x + Math.sin(a) * d, 1.32, z - Math.cos(a) * d, 0.8, 0.055, 0.045, 0.1, -a);
    k.box('cloth', x + (sx > 0 ? 0.45 : -0.45), 0.55, z, 0.05, 0.28, 0.26);
  }

  // Command block, higher with each level.
  const bh = 0.62 + level * 0.18;
  const bx = -0.35;
  const bz = -0.35;
  k.box(CONCRETE, bx, 1.04, bz, 1.5, bh, 1.5);
  k.box(nuclear ? 'glow' : DARK, bx, 1.04 + bh * 0.55, bz, 1.53, 0.12, 1.53);
  k.box(CONCRETE, bx, 1.04 + bh, bz, 1.62, 0.1, 1.62);
  banner(k, bx + 0.78, 1.04 + bh * 0.95, bz + 0.45, 'x', 0.26, 0.5);
  banner(k, bx + 0.45, 1.04 + bh * 0.95, bz + 0.78, 'z', 0.26, 0.5);
  const deck = 1.14 + bh;
  // Masts, radar and vents along the back edge.
  k.cyl('iron', bx - 0.6, deck, bz - 0.6, 0.02, 0.035, 0.9, 8);
  k.box('iron', bx - 0.6, deck + 0.6, bz - 0.6, 0.4, 0.02, 0.02);
  k.box('iron', bx - 0.6, deck + 0.75, bz - 0.6, 0.26, 0.02, 0.02);
  k.cyl('iron', bx + 0.55, deck, bz - 0.6, 0.03, 0.05, 0.28, 8);
  k.tube(CONCRETE, bx + 0.52, deck + 0.36, bz - 0.58, 0.1, 0.05, 0.26, 0.5, -0.9);
  k.box('iron', bx - 0.55, deck, bz + 0.55, 0.26, 0.14, 0.26);
  pennant(k, bx + 0.7, deck, bz + 0.7, 0.55);
  // Crates and sandbags on the open deck.
  for (const [x, z] of [[0.85, 0.7], [0.85, 0.95], [0.6, 0.95]]) k.box('olive', x, 1.04, z, 0.2, 0.16, 0.2);
  if (level >= 3) {
    k.box('gold', bx, deck - 0.05, bz, 1.65, 0.035, 1.65);
    k.box('gold', 0, 0.99, 0, 3.19, 0.035, 3.19);
  }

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
    for (const s of [-1, 1]) {
      w.tube('iron', 0.3, 0.34, s * 0.17, 1.05, 0.085, 0.06, 0.1);
      w.tube('iron', 1.3, 0.44, s * 0.17, 0.09, 0.09, 0.09, 0.1);
    }
  }
  return { height: deck + 1.1, muzzle: deck + 0.4, mount: deck + 0.02 };
}
