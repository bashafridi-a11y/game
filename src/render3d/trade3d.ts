import { BoxGeometry, CylinderGeometry, TorusGeometry } from 'three';
import { eraStyle } from '../entities/eras';
import { hash2 } from '../engine/rng';
import { DARK } from './fortKit';
import { barrel, crate, sacks } from './townKit';
import {
  CONCRETE, PLASTER, STONE, TRIM, WHITE, WOOD, WOOD_DARK, Spot, TAU, archway, banner, boards, cart, chimney, column, dome, flatRoof, framing,
  gableEnds, gableRoof, glowRing, pennant, plankDoor, roundStack, slab, window, type WorksKit,
} from './works3d';

/**
 * The market and the mint, one look per era, on the same kit as the other works
 * (works3d.ts). A market is a crowd of bright awnings round its hall; a mint is a
 * strongroom under a great gold coin, with more coin and strongboxes out front
 * the higher its level.
 */

/** A great struck coin standing upright, its face toward +Z (or +X with ry = 90°). */
function coin(f: Spot, x: number, y: number, z: number, r: number, ry = 0): void {
  f.put('gold', new CylinderGeometry(r, r, r * 0.16, 36).rotateX(Math.PI / 2), x, y, z, 0, ry);
  const at = (d: number): [number, number, number] => [x + Math.sin(ry) * d, y, z + Math.cos(ry) * d];
  // Struck in relief: a raised rim, a ring of beads and a square in the middle. No nation's own mark.
  f.put('gilt', new TorusGeometry(r * 0.92, r * 0.08, 8, 36), ...at(r * 0.08), 0, ry);
  f.put('bronze', new TorusGeometry(r * 0.76, r * 0.025, 6, 36), ...at(r * 0.08), 0, ry);
  f.put('bronze', new BoxGeometry(r * 0.66, r * 0.66, r * 0.06), ...at(r * 0.07), 0, ry, Math.PI / 4);
  f.put('gilt', new BoxGeometry(r * 0.5, r * 0.5, r * 0.12), ...at(r * 0.08), 0, ry, Math.PI / 4);
}
/** Coins in neat columns. */
function coins(f: Spot, x: number, z: number, n: number, y = 0): void {
  for (let i = 0; i < n; i++) {
    const a = i * 2.4;
    const d = 0.052 * Math.sqrt(i);
    const h = 0.04 + Math.floor(hash2(i, n, 7) * 5) * 0.022;
    f.cyl(i % 3 ? 'gold' : 'gilt', x + Math.cos(a) * d, y, z + Math.sin(a) * d, 0.034, 0.034, h, 12);
  }
}
/** Iron-bound strongbox, its lid thrown back over a heap of coin. */
function chest(f: Spot, x: number, z: number, s: number, ry = 0, steel = false): void {
  const c = new Spot(f.k, f.x + x, f.z + z, f.yaw + ry, f.y);
  c.box(steel ? 'steel' : WOOD, 0, 0, 0, s, s * 0.5, s * 0.6);
  for (const e of [-0.36, 0, 0.36]) c.box(steel ? DARK : 'iron', e * s, 0, 0, s * 0.08, s * 0.52, s * 0.63);
  c.put(steel ? 'steel' : WOOD, new BoxGeometry(s, s * 0.1, s * 0.6), 0, s * 0.72, -s * 0.36, -1.15);
  for (let i = 0; i < 9; i++) c.put('gold', new CylinderGeometry(s * 0.11, s * 0.11, s * 0.04, 12), (hash2(i, 1, 3) - 0.5) * s * 0.7, s * (0.5 + hash2(i, 2, 3) * 0.08), (hash2(i, 3, 3) - 0.5) * s * 0.36, hash2(i, 4, 3) * 0.8, 0, hash2(i, 5, 3) * 0.8);
}
/** Gold bars stacked crosswise. */
function bars(f: Spot, x: number, z: number, layers: number): void {
  for (let j = 0; j < layers; j++)
    for (let i = 0; i < 3; i++) {
      const o = (i - 1) * 0.095;
      f.put('gold', new CylinderGeometry(0.032, 0.046, 0.26, 4, 1).rotateY(Math.PI / 4).rotateZ(Math.PI / 2), x + (j % 2 ? o : 0), 0.035 + j * 0.056, z + (j % 2 ? 0 : o), 0, j % 2 ? Math.PI / 2 : 0);
    }
}
/** What the level puts in the yard: a strongbox, then more of them, then coin in heaps. */
function takings(f: Spot, era: number, level: number): void {
  const steel = era >= 5;
  chest(f, 0.95, 0.98, 0.3, 0.35, steel);
  coins(f, 0.62, 1.16, 5);
  if (level >= 2) {
    chest(f, 1.2, 0.55, 0.3, 0.9, steel);
    coins(f, 1.18, 1.22, 14);
    if (era >= 5) bars(f, 0.3, 1.22, 3);
  }
  if (level >= 3) {
    chest(f, 0.52, 0.85, 0.34, 0.1, steel);
    coins(f, 0.86, 1.3, 20);
    coins(f, 1.32, 0.92, 16);
    if (era >= 5) bars(f, -0.05, 1.22, 5);
  }
}

const CLOTHS = ['cloth', '#7d4a63', '#c9883a', '#5f8a78', 'cloth', '#b5533a'];
/** A stall facing +Z: striped awning on four poles, a counter, goods in baskets. */
function stall(f: Spot, x: number, z: number, yaw: number, seed: number, w = 0.7, steel = false): void {
  const s = new Spot(f.k, x, z, yaw);
  const pole = steel ? 'steel' : WOOD_DARK;
  const d = 0.46;
  for (const e of [1, -1]) {
    s.cyl(pole, (e * w) / 2, 0, d / 2, 0.014, 0.018, 0.5, 7);
    s.cyl(pole, (e * w) / 2, 0, -d / 2, 0.014, 0.018, 0.66, 7);
  }
  // Awning in stripes, with a scalloped valance along the front.
  const n = 7;
  const own = CLOTHS[seed % CLOTHS.length];
  const len = Math.hypot(d + 0.14, 0.18);
  for (let i = 0; i < n; i++) {
    const cx = -w / 2 - 0.03 + ((i + 0.5) * (w + 0.06)) / n;
    const c = i % 2 ? '#c9bc9f' : own;
    s.put(c, new BoxGeometry((w + 0.06) / n, 0.014, len), cx, 0.58, 0.02, Math.atan2(0.18, d + 0.14));
    s.put(c, slab([[-0.05, 0], [0, -0.055], [0.05, 0], [0.05, 0.03], [-0.05, 0.03]], 0.01), cx, 0.485, d / 2 + 0.088);
  }
  s.box(steel ? 'steel' : WOOD, 0, 0.19, 0.08, w - 0.06, 0.03, 0.24);
  s.box(own, 0, 0.02, 0.19, w - 0.08, 0.17, 0.012);
  const goods: string[] = [['#c2412e', '#d98a2b', 'green'], ['grain', 'straw', '#8a5a34'], ['clay', 'clay', 'bronze'], ['fish', 'fish', '#c2412e'], ['#7a4f9a', '#3f6f9a', '#c9a23a'], ['green', '#d9b03a', '#c2412e']][seed % 6];
  for (let i = 0; i < 3; i++) {
    const gx = (i - 1) * (w * 0.29);
    s.cyl('crate', gx, 0.22, 0.08, 0.085, 0.065, 0.05, 12);
    for (let j = 0; j < 6; j++) s.ball(goods[i], gx + Math.cos(j * 1.05) * (j ? 0.045 : 0), 0.285 + (j ? 0 : 0.022), 0.08 + Math.sin(j * 1.05) * (j ? 0.045 : 0), 0.028);
  }
}

export function market(k: WorksKit, era: number): number {
  const f = new Spot(k);
  const style = eraStyle(era);
  if (era <= 2) {
    // Stalls round a trodden square; the traders' store at the back, on stone columns from the Iron Age.
    const stone = era === 2;
    f.box('earth', 0, 0, 0.1, 2.85, 0.014, 2.6);
    const h = new Spot(k, -0.25, -0.88);
    const [L, W, wall] = [2.1, 0.95, 0.72];
    h.box(STONE, 0, 0, 0, L + 0.06, 0.07, W + 0.06);
    h.box(stone ? PLASTER : 'daub', 0, 0.05, -0.12, L - 0.1, wall - 0.05, W - 0.3);
    for (let i = 0; i < 6; i++) {
      const x = -L / 2 + 0.08 + (i * (L - 0.16)) / 5;
      if (stone) column(h, TRIM, x, 0.07, W / 2 - 0.08, wall - 0.07, 0.05);
      else h.cyl('log', x, 0.05, W / 2 - 0.08, 0.036, 0.045, wall - 0.05, 9);
    }
    h.box(WOOD_DARK, 0, wall - 0.03, W / 2 - 0.08, L, 0.07, 0.08);
    gableEnds(h, stone ? PLASTER : WOOD_DARK, wall, L - 0.08, W, 0.42);
    gableRoof(h, stone ? 'tiles' : 'roof', wall, L, W, 0.42, stone ? 0.05 : 0.09, 0.09);
    plankDoor(h, 0.1, 0.06, W / 2 - 0.26, 0.28, 0.46);
    for (const x of [-0.7, 0.75]) barrel(k, h.x + x, h.z + 0.28, 0.85, 0.07);
    stall(f, -0.95, 0.32, 0, 0);
    stall(f, -0.02, 0.36, 0, 1);
    stall(f, 0.95, 0.05, Math.PI / 2 - 0.3, 2);
    stall(f, -0.75, 1.12, 0.12, 3);
    stall(f, 0.98, 1.02, 0.35, 4, 0.62);
    cart(f, 0.15, 1.18, 0.5, 'stone');
    sacks(k, 1.2, -0.72, 5, 4);
    crate(k, 1.12, -1.12, 0.2, 0.3);
    crate(k, 1.12, -1.12, 0.16, -0.2, 0.2);
    pennant(f, -1.4, 1.4, 1.2, style);
    return 1.2;
  }
  if (era <= 4) {
    // Market hall: an upper floor over open arches, a clock turret on the ridge, stalls in front.
    const late = era === 4;
    f.box('slab', 0, 0, 0, 2.86, 0.02, 2.86);
    const h = new Spot(k, -0.05, -0.6);
    const [L, W] = [2.5, 1.3];
    const low = 0.62;
    const top = 1.14;
    h.box(DARK, 0, 0, 0, L - 0.24, low, W - 0.24);
    for (const [yaw, len, out] of [[0, L, W / 2], [Math.PI / 2, W, L / 2]] as const) {
      const n = yaw ? 2 : 4;
      const side = new Spot(k, h.x + (yaw ? out : 0), h.z + (yaw ? 0 : out), yaw);
      for (let i = 0; i <= n; i++) {
        const x = -len / 2 + 0.07 + (i * (len - 0.14)) / n;
        side.box(STONE, x, 0, -0.07, 0.16, 0.1, 0.16);
        side.box(TRIM, x, 0, -0.07, 0.12, low, 0.12);
      }
      for (let i = 0; i < n; i++) {
        const w = (len - 0.14) / n;
        const x = -len / 2 + 0.07 + (i + 0.5) * w;
        side.put(TRIM, new TorusGeometry(w / 2 - 0.07, 0.035, 6, 18, Math.PI), x, low - w / 2 + 0.06, -0.05);
        for (const e of [1, -1]) side.put(TRIM, slab([[0, 0], [0, -w * 0.32], [-w * 0.1, -w * 0.12], [-w * 0.3, 0]].map(([a, b]) => [a * e, b] as [number, number]), 0.07), x + e * (w / 2 - 0.05), low, -0.07);
      }
    }
    h.box('slab', 0, low, 0, L + 0.08, 0.06, W + 0.08);
    h.box(late ? TRIM : PLASTER, 0, low + 0.06, 0, L, top - low - 0.06, W);
    const front = new Spot(k, h.x, h.z + W / 2);
    const end = new Spot(k, h.x + L / 2, h.z, Math.PI / 2);
    if (!late) {
      framing(front, 0.005, low + 0.06, L, top - low - 0.06, 7);
      framing(end, 0.005, low + 0.06, W, top - low - 0.06, 4);
    }
    for (const x of [-0.89, -0.54, -0.18, 0.18, 0.54, 0.89]) window(front, x, low + 0.17, 0.01, 0.15, 0.24);
    for (const x of [-0.33, 0, 0.33]) window(end, x, low + 0.17, 0.01, 0.15, 0.24);
    gableEnds(h, late ? TRIM : PLASTER, top, L - 0.02, W, 0.62);
    gableRoof(h, 'roof', top, L, W, 0.62, 0.05, 0.09);
    // Turret with a clock.
    const t = new Spot(k, h.x, h.z, 0, top + 0.45);
    t.box(late ? TRIM : WOOD_DARK, 0, 0, 0, 0.36, 0.52, 0.36);
    for (const yaw of [0, Math.PI / 2]) {
      const c = new Spot(k, h.x, h.z, yaw, top + 0.45);
      c.put('gilt', new CylinderGeometry(0.12, 0.12, 0.02, 24).rotateX(Math.PI / 2), 0, 0.34, 0.185);
      c.put(PLASTER, new CylinderGeometry(0.098, 0.098, 0.024, 24).rotateX(Math.PI / 2), 0, 0.34, 0.19);
      c.box(DARK, 0, 0.34, 0.203, 0.012, 0.075, 0.006);
      c.box(DARK, 0.022, 0.335, 0.203, 0.05, 0.012, 0.006);
    }
    if (late) dome(t, 'copper', 0, 0.52, 0, 0.23, 1.1);
    else t.put('roof', new CylinderGeometry(0.01, 0.31, 0.42, 4).rotateY(Math.PI / 4), 0, 0.73, 0);
    t.cyl('gold', 0, late ? 0.76 : 0.92, 0, 0.004, 0.014, 0.18, 6);
    banner(front, 0, low + 0.1, 0.06, 0.0001 + 0.2, 0.42);
    stall(f, -0.92, 0.62, 0, 0);
    stall(f, 0.0, 0.62, 0, 5);
    stall(f, 0.95, 0.66, 0.35, 1);
    stall(f, -0.5, 1.18, 0.05, 2, 0.62);
    barrel(k, 0.28, 1.2);
    barrel(k, 0.46, 1.28, 0.9);
    crate(k, 0.8, 1.24, 0.2, 0.3);
    sacks(k, 1.14, 1.22, 4, 8);
    pennant(f, -1.4, 1.4, 1.25, style);
    return 2.25;
  }
  if (era === 5) {
    // Iron and glass: a tall vaulted hall between brick ends.
    f.box('slab', 0, 0, 0, 2.86, 0.02, 2.86);
    const h = new Spot(k, 0, -0.5);
    const [L, W, wall] = [2.6, 1.5, 0.72];
    h.box('brick', 0, 0, 0, L, wall, W);
    h.box(TRIM, 0, 0, 0, L + 0.05, 0.1, W + 0.05);
    h.box(TRIM, 0, wall - 0.03, 0, L + 0.06, 0.06, W + 0.06);
    const front = new Spot(k, 0, h.z + W / 2);
    const end = new Spot(k, L / 2, h.z, Math.PI / 2);
    for (let i = 0; i < 6; i++) {
      const x = -1.08 + i * 0.432;
      archway(front, TRIM, x, 0.06, 0, 0.33, 0.56, 0.03);
      archway(front, i === 2 || i === 3 ? DARK : 'glass', x, 0.06, 0.012, 0.26, 0.51, 0.03);
    }
    // The vault: glass over iron ribs, facing the end with a great fan window.
    const R = W / 2 - 0.04;
    h.put('curtain', new CylinderGeometry(R, R, L - 0.12, 32, 1, false, 0, Math.PI).rotateZ(Math.PI / 2).rotateX(-Math.PI / 2), 0, wall, 0);
    for (let i = 0; i <= 10; i++) h.put('steel', new TorusGeometry(R + 0.008, i % 5 ? 0.012 : 0.024, 6, 28, Math.PI), -L / 2 + 0.06 + (i * (L - 0.12)) / 10, wall, 0, 0, Math.PI / 2);
    for (let i = 1; i < 8; i++) {
      const a = (i * Math.PI) / 8;
      h.box('steel', 0, wall + Math.sin(a) * R - 0.006, Math.cos(a) * R, L - 0.12, 0.014, 0.014);
    }
    h.box('steel', 0, wall + R, 0, L - 0.3, 0.09, 0.2);
    for (let i = 1; i < 6; i++) end.bar(TRIM, [0, wall, 0.0], [Math.cos((i * Math.PI) / 6) * R, wall + Math.sin((i * Math.PI) / 6) * R, 0.0], 0.012);
    end.put('gilt', new CylinderGeometry(0.17, 0.17, 0.03, 26).rotateX(Math.PI / 2), 0, wall + 0.3, 0.02);
    end.put(PLASTER, new CylinderGeometry(0.14, 0.14, 0.035, 26).rotateX(Math.PI / 2), 0, wall + 0.3, 0.026);
    end.box(DARK, 0, wall + 0.3, 0.046, 0.014, 0.11, 0.006);
    end.box(DARK, 0.034, wall + 0.294, 0.046, 0.07, 0.014, 0.006);
    archway(end, TRIM, 0, 0.04, 0, 0.5, 0.62, 0.03);
    archway(end, DARK, 0, 0.04, 0.012, 0.42, 0.56, 0.03);
    for (const x of [-0.5, 0.5]) window(end, x, 0.22, 0.005, 0.2, 0.32);
    stall(f, -0.95, 0.72, 0, 0);
    stall(f, -0.02, 0.76, 0, 1);
    stall(f, 0.92, 0.74, 0, 3);
    stall(f, -0.5, 1.22, 0, 5, 0.62);
    crate(k, 0.35, 1.25, 0.22, 0.1);
    crate(k, 0.6, 1.27, 0.18, 0.5);
    barrel(k, 0.98, 1.25);
    barrel(k, 1.18, 1.22);
    pennant(f, -1.4, 1.4, 1.25, 2);
    return 1.6;
  }
  const nuclear = era >= 7;
  const white = nuclear ? WHITE : 'render';
  f.box(nuclear ? 'ceramicDark' : 'slab', 0, 0, 0, 2.86, 0.02, 2.86);
  // Trade centre: a glass tower over a trading floor wrapped in a price board; containers wait beside it.
  const p = new Spot(k, -0.15, -0.5);
  p.box(white, 0, 0, 0, 2.3, 0.1, 1.5);
  p.box('curtain', 0, 0.1, 0, 2.22, 0.42, 1.42);
  for (let i = 0; i <= 9; i++) p.box(white, -1.11 + i * 0.2467, 0.1, 0.71, 0.022, 0.42, 0.03);
  for (let i = 0; i <= 6; i++) p.box(white, 1.11, 0.1, -0.71 + i * 0.2367, 0.03, 0.42, 0.022);
  p.box(DARK, 0, 0.5, 0, 2.36, 0.17, 1.56);
  for (let i = 0; i < 22; i++) {
    // Prices running round the board.
    const up = hash2(i, era, 2) > 0.4;
    const c = nuclear ? 'glow' : up ? '#7ddc6a' : '#e8604a';
    if (i < 13) p.box(c, -1.08 + i * 0.18, 0.535 + (i % 2) * 0.03, 0.782, 0.1, 0.055, 0.006);
    else p.box(c, 1.182, 0.535 + (i % 2) * 0.03, -0.68 + (i - 13) * 0.165, 0.006, 0.055, 0.09);
  }
  const deck = new Spot(k, p.x, p.z, 0, 0.67);
  flatRoof(deck, 0, 2.3, 1.5, white);
  if (nuclear) {
    // Three cargo rings round a slim spire.
    const t = new Spot(k, -0.35, -0.6, 0, 0.7);
    t.cyl(white, 0, 0, 0, 0.2, 0.42, 0.3, 28);
    t.cyl('curtain', 0, 0.3, 0, 0.13, 0.2, 1.15, 28);
    for (const [y, r] of [[0.5, 0.42], [0.85, 0.34], [1.2, 0.26]]) {
      t.put(WHITE, new TorusGeometry(r, 0.055, 10, 40), 0, y, 0, Math.PI / 2);
      glowRing(t, 0, y + 0.05, 0, r, 0.014);
      for (let i = 0; i < 4; i++) t.bar(WHITE, [0, y, 0], [Math.cos((i * TAU) / 4) * r, y, Math.sin((i * TAU) / 4) * r], 0.014);
    }
    t.cyl('steel', 0, 1.45, 0, 0.008, 0.05, 0.35, 8);
    t.ball('glow', 0, 1.82, 0, 0.04);
  } else {
    const t = new Spot(k, -0.4, -0.6, 0, 0.68);
    t.box('curtain', 0, 0, 0, 0.92, 1.2, 0.86);
    for (let i = 0; i <= 5; i++) t.box(white, 0, i * 0.24 - 0.012, 0, 0.95, 0.028, 0.89);
    for (const x of [-0.46, -0.155, 0.155, 0.46]) t.box(white, x, 0, 0.432, 0.022, 1.2, 0.02);
    for (const z of [-0.43, -0.145, 0.145, 0.43]) t.box(white, 0.462, 0, z, 0.02, 1.2, 0.022);
    t.box('cloth', 0, 1.2, 0, 0.97, 0.09, 0.91);
    t.cyl('steel', 0.2, 1.29, -0.1, 0.006, 0.02, 0.4, 7);
    deck.box('steel', 0.75, 0.03, -0.2, 0.4, 0.14, 0.34);
  }
  // Containers in the yard, and a last row of stalls: some things never change.
  for (const [x, z, y, c] of [[1.17, -0.75, 0, 'boxRed'], [1.17, -0.1, 0, 'boxBlue'], [1.17, -0.42, 0.24, 'boxOchre']] as const) {
    f.box(nuclear ? WHITE : c, x, y + 0.02, z, 0.27, 0.23, 0.6);
    for (let i = 0; i < 7; i++) f.box(nuclear ? 'glow' : DARK, x + 0.137, y + 0.05, z - 0.25 + i * 0.083, 0.004, nuclear ? 0.012 : 0.17, 0.012);
  }
  stall(f, -0.95, 0.68, 0, 0, 0.66, true);
  stall(f, -0.1, 0.68, 0, 5, 0.66, true);
  stall(f, 0.78, 0.72, 0, 1, 0.66, true);
  for (const x of [-0.6, 0.35]) {
    f.box(white, x, 0, 1.22, 0.42, 0.07, 0.24);
    for (const e of [-0.1, 0.1]) f.ball('ivy', x + e, 0.12, 1.22, 0.09);
  }
  pennant(f, -1.4, 1.4, 1.2, 2);
  return nuclear ? 2.3 : 1.95;
}

export function mint(k: WorksKit, era: number, level = 1): number {
  const f = new Spot(k);
  const style = eraStyle(era);
  if (era <= 4) {
    // A squat stone strongroom, the smelting furnace at its side, a great coin over the door.
    const iron = era === 2;
    f.box(iron ? 'earth' : 'slab', 0, 0, 0.1, 2.8, 0.016, 2.6);
    const h = new Spot(k, 0.12, -0.55);
    const [L, W] = [1.95, 1.35];
    const wall = iron ? 0.82 : 1.0;
    h.box(STONE, 0, 0, 0, L + 0.1, 0.16, W + 0.1);
    h.box(iron ? STONE : TRIM, 0, 0, 0, L, wall, W);
    h.box('slab', 0, wall - 0.03, 0, L + 0.08, 0.06, W + 0.08);
    // Buttresses: these walls keep people out.
    for (const x of [-L / 2 + 0.06, -0.36, 0.36, L / 2 - 0.06]) {
      h.box(STONE, x, 0, W / 2 + 0.05, 0.14, wall * 0.62, 0.14);
      h.put('slab', slab([[0, 0], [0.13, 0], [0, 0.15]], 0.14).rotateY(-Math.PI / 2), x, wall * 0.62, W / 2 - 0.005);
    }
    for (const z of [-W / 2 + 0.06, 0, W / 2 - 0.06]) {
      h.box(STONE, L / 2 + 0.05, 0, z, 0.14, wall * 0.62, 0.14);
      h.put('slab', slab([[0, 0], [0.13, 0], [0, 0.15]], 0.14), L / 2 - 0.005, wall * 0.62, z);
    }
    const front = new Spot(k, h.x, h.z + W / 2);
    const end = new Spot(k, h.x + L / 2, h.z, Math.PI / 2);
    archway(front, 'slab', 0, 0, 0, 0.42, 0.56, 0.05);
    archway(front, WOOD_DARK, 0, 0, 0.02, 0.33, 0.5, 0.045);
    for (const v of [0.1, 0.24, 0.38]) front.box('iron', 0, v, 0.068, 0.32, 0.022, 0.012);
    // Barred slits high in the wall.
    for (const s of [front, end]) for (const x of s === front ? [-0.65, 0.65] : [-0.32, 0.32]) {
      s.box('slab', x, wall * 0.52, 0, 0.26, 0.24, 0.03);
      s.box('glass', x, wall * 0.52 + 0.03, 0.012, 0.19, 0.18, 0.02);
      for (const e of [-0.05, 0, 0.05]) s.box('iron', x + e, wall * 0.52 + 0.02, 0.026, 0.012, 0.2, 0.012);
    }
    let top: number;
    if (era === 4) {
      // Balustrade and a gilded dome.
      flatRoof(new Spot(k, h.x, h.z, 0, wall), 0.02, L, W, TRIM);
      h.cyl(TRIM, 0, wall, 0, 0.42, 0.45, 0.26, 28);
      for (let i = 0; i < 8; i++) h.box('glass', Math.cos((i * TAU) / 8) * 0.43, wall + 0.08, Math.sin((i * TAU) / 8) * 0.43, 0.09, 0.13, 0.09, -(i * TAU) / 8);
      h.cyl('slab', 0, wall + 0.26, 0, 0.48, 0.46, 0.04, 28);
      dome(h, level >= 3 ? 'gold' : 'copper', 0, wall + 0.3, 0, 0.43, 0.9);
      h.cyl('gold', 0, wall + 0.68, 0, 0.006, 0.03, 0.22, 8);
      top = wall + 0.85;
    } else {
      // Four-sided roof.
      h.put(iron ? 'tiles' : 'roof', new CylinderGeometry(0.16, 0.76, 0.5, 4, 1).rotateY(Math.PI / 4).scale((L + 0.22) / 1.075, 1, (W + 0.22) / 1.075), 0, wall + 0.27, 0);
      h.box(WOOD_DARK, 0, wall + 0.5, 0, 0.44, 0.05, 0.3);
      if (level >= 3) {
        h.ball('gold', 0, wall + 0.62, 0, 0.08);
        h.cyl('gold', 0, wall + 0.66, 0, 0.004, 0.02, 0.2, 6);
      }
      top = wall + 0.55;
    }
    // The sign, on both sides the player sees.
    const r = 0.27;
    front.box(era === 4 ? TRIM : 'slab', 0, wall - 0.05, 0.02, 0.66, 0.2, 0.14);
    coin(f, front.x, wall + 0.3, front.z + 0.06, r);
    end.box(era === 4 ? TRIM : 'slab', 0, wall - 0.05, 0.02, 0.6, 0.2, 0.14);
    coin(f, end.x + 0.06, wall + 0.27, end.z, r * 0.9, Math.PI / 2);
    // Furnace, bellows and the die-striker's block.
    chimney(f, era === 4 ? 'brick' : STONE, -1.18, -0.7, 0.3, iron ? 1.45 : 1.75);
    f.box(STONE, -1.18, 0, -0.32, 0.4, 0.34, 0.42);
    f.put('fire', new BoxGeometry(0.2, 0.14, 0.02), -1.18, 0.14, -0.1);
    f.box('fire', -1.18, 0.34, -0.32, 0.24, 0.02, 0.24);
    f.cyl('coal', -1.18, 0, 0.12, 0.1, 0.17, 0.09, 10);
    f.cyl('log', -0.68, 0, 0.72, 0.13, 0.14, 0.2, 14);
    f.cyl('iron', -0.68, 0.2, 0.72, 0.06, 0.07, 0.06, 14);
    f.cyl('gold', -0.68, 0.26, 0.72, 0.045, 0.045, 0.014, 14);
    f.bar(WOOD, [-0.58, 0.4, 0.72], [-0.3, 0.46, 0.76], 0.014);
    f.box('iron', -0.6, 0.33, 0.72, 0.08, 0.14, 0.09);
    // Ingots cooling on a bench.
    boards(f, -0.2, 1.2, 0.5, 0.2, 2);
    for (let i = 0; i < 4; i++) f.box('gold', -0.38 + i * 0.12, 0.09, 1.2, 0.05, 0.035, 0.13);
    if (level >= 2) for (const x of [-0.62, 0.62]) banner(front, x, 0.08, 0.13, 0.17, 0.34);
    takings(f, era, level);
    pennant(f, -1.4, 1.4, 1.25, style);
    return top + 0.15;
  }
  if (era === 5) {
    // State Mint: a brick press hall behind a columned stone front, with the furnace stack.
    f.box('slab', 0, 0, 0, 2.86, 0.02, 2.86);
    const h = new Spot(k, 0, -0.55);
    const [L, W, wall] = [2.5, 1.35, 1.05];
    h.box(TRIM, 0, 0, 0, L + 0.06, 0.14, W + 0.06);
    h.box('brick', 0, 0.1, 0, L, wall - 0.1, W);
    h.box(TRIM, 0, wall - 0.03, 0, L + 0.08, 0.08, W + 0.08);
    flatRoof(new Spot(k, h.x, h.z, 0, wall), 0.05, L, W, TRIM);
    for (let i = 0; i < 3; i++) h.put('roof', slab([[-0.3, 0], [0.3, 0], [0.3, 0.26]], W - 0.5), -0.7 + i * 0.7, wall + 0.08, -0.15);
    const end = new Spot(k, L / 2, h.z, Math.PI / 2);
    for (const x of [-0.42, 0, 0.42]) for (const y of [0.2, 0.62]) window(end, x, y, 0.005, 0.2, 0.28);
    const front = new Spot(k, 0, h.z + W / 2);
    for (const x of [-0.98, 0.98]) for (const y of [0.2, 0.62]) window(front, x, y, 0.005, 0.2, 0.28);
    const p = new Spot(k, 0, front.z);
    for (let i = 0; i < 3; i++) p.box(TRIM, 0, i * 0.045, 0.24 - i * 0.05, 1.5 - i * 0.06, 0.045, 0.5);
    for (let i = 0; i < 6; i++) column(p, PLASTER, -0.6 + i * 0.24, 0.135, 0.3, 0.82, 0.055);
    p.box(PLASTER, 0, 0.955, 0.15, 1.44, 0.13, 0.44);
    const ped = new Spot(k, 0, p.z + 0.15, Math.PI / 2);
    gableEnds(ped, PLASTER, 1.085, 0.42, 1.44, 0.4);
    gableRoof(ped, 'roof', 1.085, 0.44, 1.44, 0.4, 0.035, 0.04);
    plankDoor(p, 0, 0.13, 0.005, 0.3, 0.55);
    coin(f, 0, 1.25, p.z + 0.4, 0.15);
    // The great coin on the roof line, seen from both sides.
    h.box(TRIM, 0, wall + 0.05, 0.05, 0.62, 0.3, 0.3);
    coin(h, 0, wall + 0.62, h.z + 0.6, 0.34, 0.6);
    roundStack(f, 'brick', -1.05, -1.1, 0.15, 2.05);
    if (level >= 2) for (const x of [-0.72, 0.72]) banner(front, x, 0.3, 0.03, 0.17, 0.42);
    if (level >= 3) roundStack(f, 'brick', -0.65, -1.12, 0.13, 1.85);
    takings(f, era, level);
    pennant(f, -1.4, 1.4, 1.3, 2);
    return 2.0;
  }
  const nuclear = era >= 7;
  const white = nuclear ? WHITE : CONCRETE;
  f.box(nuclear ? 'ceramicDark' : 'tarmac', 0, 0, 0, 2.86, 0.02, 2.86);
  // Treasury: a bunker with a round vault door standing open to the yard.
  const h = new Spot(k, -0.05, -0.6);
  const [L, W, wall] = [2.4, 1.4, 0.95];
  h.box(white, 0, 0, 0, L + 0.16, 0.2, W + 0.16);
  h.box(white, 0, 0, 0, L, wall, W);
  flatRoof(new Spot(k, h.x, h.z, 0, wall), 0, L, W, white);
  for (const x of [-1.05, -0.72, 0.72, 1.05]) h.box(nuclear ? 'glow' : 'pane', x, 0.42, W / 2 + 0.002, nuclear ? 0.03 : 0.1, 0.42, 0.012);
  for (const z of [-0.45, 0, 0.45]) h.box(nuclear ? 'glow' : 'pane', L / 2 + 0.002, 0.42, z, 0.012, 0.42, nuclear ? 0.03 : 0.1);
  h.box('cloth', 0, wall - 0.1, 0, L + 0.03, 0.06, W + 0.03);
  const v = new Spot(k, h.x, h.z + W / 2);
  v.put('steel', new TorusGeometry(0.37, 0.06, 10, 36), 0, 0.43, 0.02);
  v.put(DARK, new CylinderGeometry(0.35, 0.35, 0.03, 32).rotateX(Math.PI / 2), 0, 0.43, 0.01);
  v.put('gold', new CylinderGeometry(0.22, 0.22, 0.02, 24).rotateX(Math.PI / 2), 0, 0.43, 0.025);
  // The door on its hinge, bolts round the rim and a wheel in the middle.
  const door = new Spot(k, v.x - 0.5, v.z + 0.3, -1.05, 0);
  door.put('steel', new CylinderGeometry(0.35, 0.35, 0.1, 36).rotateX(Math.PI / 2), 0, 0.43, 0);
  for (let i = 0; i < 12; i++) door.put('bronze', new CylinderGeometry(0.022, 0.022, 0.13, 8).rotateX(Math.PI / 2), Math.cos((i * TAU) / 12) * 0.29, 0.43 + Math.sin((i * TAU) / 12) * 0.29, 0);
  for (const s of [1, -1]) door.put(nuclear ? 'glow' : 'yellow', new TorusGeometry(0.12, 0.016, 8, 24), 0, 0.43, s * 0.07);
  // Coin over the roof: a sign on a plinth, or one hanging in a ring of light.
  const roof = wall + (nuclear ? 0.62 : 0.5);
  h.box(white, 0, wall, 0.1, 0.8, 0.16, 0.5);
  if (nuclear) {
    for (const e of [0, Math.PI / 2]) f.put('glow', new TorusGeometry(0.47, 0.014, 6, 40), h.x, roof, h.z + 0.1, 0, 0.6 + e);
    glowRing(f, h.x, wall + 0.17, h.z + 0.1, 0.3, 0.016);
  }
  coin(f, h.x, roof, h.z + 0.1, 0.34, 0.6);
  h.box('steel', -0.8, wall + 0.03, -0.2, 0.42, 0.16, 0.36);
  h.box('steel', 0.85, wall + 0.03, -0.25, 0.3, 0.12, 0.3);
  if (level >= 2) for (const x of [-0.88, 0.88]) banner(v, x, 0.34, 0.03, 0.18, 0.46);
  if (level >= 3) for (const x of [-1.05, 1.05]) {
    h.cyl(white, x, wall, 0.5, 0.1, 0.12, 0.26, 18);
    h.ball(nuclear ? 'glow' : 'gold', x, wall + 0.32, 0.5, 0.09);
  }
  takings(f, era, level);
  bars(f, -0.45, 1.24, 2 + level);
  // Bollards along the road.
  for (let i = 0; i < 6; i++) f.cyl(nuclear ? 'glow' : 'yellow', -1.32 + i * 0.1, 0.02, 0.85 + (i % 2) * 0.001, 0.02, 0.025, 0.14, 8);
  pennant(f, -1.4, 1.4, 1.2, 2);
  return roof + 0.36;
}
