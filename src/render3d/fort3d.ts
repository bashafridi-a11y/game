import {
  BoxGeometry,
  BufferGeometry,
  ConeGeometry,
  CylinderGeometry,
  Euler,
  Group,
  Quaternion,
  Vector3,
} from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { Terrain, idx, inBounds, type TileMap } from '../engine/map';
import { hash2 } from '../engine/rng';
import { eraStyle } from '../entities/eras';
import { isStronghold } from '../entities/defences';
import type { EntityKind } from '../entities/types';
import type { Team } from './catalog';
import { FORT_CONCRETE, DARK, Kit, METAL, STONE, STONE_DARK, WOOD, WOOD_DARK } from './fortKit';
import { towerGun, type TowerGun } from './arms3d';
import { castle, dressTower, specialTower } from './castle3d';
import { HSTEP } from './height';

/**
 * Procedural fortifications and bridges, photo-textured through the same
 * "real surface" material as the pack buildings (flat colours below are
 * classified into wood, stone, plaster and team roof).
 *
 * Walls join their neighbours: each wall tile draws a pier and half a
 * curtain toward every adjacent wall, gate or tower (8 directions), so lines
 * and corners connect seamlessly. Era styles: wooden palisade, stone curtain
 * wall with merlons, then concrete with wire.
 */

/** Neighbour directions, bit k of a wall mask (E, SE, S, SW, W, NW, N, NE in tile x/y). */
export const DIRS8: Array<[number, number]> = [[1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1], [0, -1], [1, -1]];

const LOG = new CylinderGeometry(0.05, 0.055, 1, 6);
const TIP = new ConeGeometry(0.05, 0.14, 6);

/** A run of sharpened stakes from a to b (local tile coords, y up). */
function palisade(k: Kit, ax: number, az: number, bx: number, bz: number, h: number, seed: number): void {
  const len = Math.hypot(bx - ax, bz - az);
  const n = Math.max(1, Math.round(len / 0.1));
  for (let i = 0; i < n; i++) {
    const t = (i + 0.5) / n;
    const x = ax + (bx - ax) * t;
    const z = az + (bz - az) * t;
    const hh = h * (0.9 + hash2(i, seed, 3) * 0.2);
    const lean = (hash2(i, seed, 4) - 0.5) * 0.06;
    k.add(LOG, hash2(i, seed, 5) > 0.5 ? WOOD : WOOD_DARK, new Vector3(x, hh / 2, z), new Euler(lean, 0, lean), new Vector3(1, hh, 1));
    k.add(TIP, WOOD, new Vector3(x, hh + 0.07, z));
  }
  // Binding rails.
  const yaw = -Math.atan2(bz - az, bx - ax);
  for (const y of [h * 0.3, h * 0.68]) k.box(WOOD_DARK, (ax + bx) / 2, y, (az + bz) / 2, len, 0.04, 0.13, yaw);
}

/** A stretch of curtain wall from a to b with merlons along both edges. */
function curtain(k: Kit, ax: number, az: number, bx: number, bz: number, h: number, thick: number, color: string, merlons: boolean): void {
  const len = Math.hypot(bx - ax, bz - az);
  const yaw = -Math.atan2(bz - az, bx - ax);
  const cx = (ax + bx) / 2;
  const cz = (az + bz) / 2;
  k.box(color, cx, 0, cz, len, h, thick, yaw);
  // Plinth.
  k.box(STONE_DARK, cx, 0, cz, len, 0.12, thick + 0.08, yaw);
  if (!merlons) return;
  const n = Math.max(1, Math.round(len / 0.2));
  const dx = (bx - ax) / len;
  const dz = (bz - az) / len;
  for (let i = 0; i < n; i += 2) {
    const t = (i + 0.5) / n;
    for (const side of [1, -1]) {
      const ox = -dz * side * (thick / 2 - 0.05);
      const oz = dx * side * (thick / 2 - 0.05);
      k.box(color, ax + (bx - ax) * t + ox, h, az + (bz - az) * t + oz, len / n, 0.14, 0.1, yaw);
    }
  }
}

/** Wall tile: a pier plus half a curtain toward each connected neighbour. */
function wall(k: Kit, era: number, mask: number, seed: number): void {
  const style = eraStyle(era);
  const ends: Array<[number, number]> = [];
  DIRS8.forEach(([dx, dy], b) => {
    if (mask & (1 << b)) ends.push([dx * 0.5, dy * 0.5]);
  });
  if (style === 0) {
    for (const [ex, ez] of ends) palisade(k, 0, 0, ex, ez, 0.9, seed + ex * 7 + ez * 13);
    k.add(new CylinderGeometry(0.08, 0.09, 1.05, 7), WOOD_DARK, new Vector3(0, 0.52, 0));
    k.add(new ConeGeometry(0.08, 0.16, 7), WOOD, new Vector3(0, 1.13, 0));
    if (!ends.length) palisade(k, -0.4, 0, 0.4, 0, 0.9, seed);
    return;
  }
  if (style === 1) {
    for (const [ex, ez] of ends) curtain(k, 0, 0, ex, ez, 0.95, 0.42, STONE, true);
    // Pier: a buttressed post a little taller than the curtain.
    k.box(STONE_DARK, 0, 0, 0, 0.5, 1.12, 0.5);
    k.box(STONE, 0, 1.12, 0, 0.56, 0.08, 0.56);
    if (!ends.length) curtain(k, -0.45, 0, 0.45, 0, 0.95, 0.42, STONE, true);
    return;
  }
  // Modern: poured concrete with a coil of wire on top; nuclear-era walls glow.
  for (const [ex, ez] of ends) {
    curtain(k, 0, 0, ex, ez, 0.85, 0.32, FORT_CONCRETE, false);
    const len = Math.hypot(ex, ez);
    const yaw = -Math.atan2(ez, ex);
    k.box(DARK, ex / 2, 0.88, ez / 2, len, 0.08, 0.12, yaw);
    if (era >= 7) k.box('glow', ex / 2, 0.55, ez / 2, len, 0.05, 0.34, yaw);
  }
  k.box(FORT_CONCRETE, 0, 0, 0, 0.4, 0.98, 0.4);
  if (era >= 7) k.box('glow', 0, 0.98, 0, 0.22, 0.06, 0.22);
  if (!ends.length) curtain(k, -0.45, 0, 0.45, 0, 0.85, 0.32, FORT_CONCRETE, false);
}

/** Gate: two posts or towers flanking a passage, doors or a barrier across it. */
function gate(k: Kit, era: number, mask: number): void {
  const style = eraStyle(era);
  // Walls run east-west (along x) unless the neighbours say north-south.
  const ew = (mask & 0b00010001) !== 0 || (mask & 0b01000100) === 0;
  const yaw = ew ? 0 : Math.PI / 2;
  const R = (x: number, z: number): [number, number] => (ew ? [x, z] : [z, x]);
  if (style === 0) {
    for (const s of [-1, 1]) {
      const [x, z] = R(s * 0.42, 0);
      k.add(new CylinderGeometry(0.1, 0.11, 1.35, 7), WOOD_DARK, new Vector3(x, 0.67, z));
      k.add(new ConeGeometry(0.1, 0.18, 7), WOOD, new Vector3(x, 1.43, z));
    }
    k.box(WOOD_DARK, 0, 1.12, 0, 0.98, 0.1, 0.16, yaw);
    // Doors swung half open.
    for (const s of [-1, 1]) {
      const [x, z] = R(s * 0.3, s * 0.14);
      k.box(WOOD, x, 0.02, z, 0.36, 0.95, 0.06, yaw + s * 0.9);
    }
    return;
  }
  if (style === 1) {
    for (const s of [-1, 1]) {
      const [x, z] = R(s * 0.38, 0);
      k.box(STONE, x, 0, z, 0.3, 1.45, 0.52);
      k.box(STONE_DARK, x, 1.45, z, 0.36, 0.1, 0.58);
      for (const m of [-1, 1]) {
        const [mx, mz] = R(s * 0.38, m * 0.2);
        k.box(STONE, mx, 1.55, mz, 0.3, 0.16, 0.1);
      }
    }
    k.box(STONE, 0, 1.0, 0, 0.5, 0.45, 0.5, yaw);
    k.box('team', 0, 0.62, 0, 0.3, 0.36, 0.54, yaw);
    for (const s of [-1, 1]) {
      const [x, z] = R(s * 0.16, s * 0.2);
      k.box(WOOD_DARK, x, 0.02, z, 0.24, 0.92, 0.05, yaw + s * 1.1);
    }
    return;
  }
  // Checkpoint: concrete pillars, a striped boom and a booth.
  for (const s of [-1, 1]) {
    const [x, z] = R(s * 0.4, 0);
    k.box(FORT_CONCRETE, x, 0, z, 0.22, 1.0, 0.36);
  }
  for (let i = 0; i < 5; i++) {
    const [x, z] = R(-0.3 + i * 0.15, 0.2);
    k.box(i % 2 ? 'team' : FORT_CONCRETE, x, 0.62, z, 0.15, 0.06, 0.06, yaw);
  }
  const [hx, hz] = R(0.4, -0.3);
  k.box(METAL, hx, 0, hz, 0.24, 0.62, 0.24);
  if (era >= 7) k.box('glow', 0, 1.0, 0, 0.9, 0.04, 0.06, yaw);
}

/** Tower on a 2x2 footprint. Returns its height. */
function tower(k: Kit, era: number): number {
  const style = eraStyle(era);
  if (style === 0) {
    // Log watchtower on four splayed legs with a team-coloured roof.
    const P = 1.55;
    for (const [sx, sz] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) {
      const base = new Vector3(sx * 0.62, 0, sz * 0.62);
      const top = new Vector3(sx * 0.45, P, sz * 0.45);
      const mid = base.clone().add(top).multiplyScalar(0.5);
      const dir = top.clone().sub(base);
      const q = new Quaternion().setFromUnitVectors(new Vector3(0, 1, 0), dir.clone().normalize());
      const e = new Euler().setFromQuaternion(q);
      k.add(new CylinderGeometry(0.06, 0.075, dir.length(), 6), WOOD_DARK, mid, e);
    }
    // Cross braces.
    for (const y of [0.5, 1.05]) {
      k.box(WOOD, 0, y, 0.56 - y * 0.1, 1.1 - y * 0.2, 0.05, 0.05);
      k.box(WOOD, 0, y, -0.56 + y * 0.1, 1.1 - y * 0.2, 0.05, 0.05);
      k.box(WOOD, 0.56 - y * 0.1, y, 0, 0.05, 0.05, 1.1 - y * 0.2);
      k.box(WOOD, -0.56 + y * 0.1, y, 0, 0.05, 0.05, 1.1 - y * 0.2);
    }
    k.box(WOOD, 0, P, 0, 1.15, 0.08, 1.15);
    for (const s of [1, -1]) {
      k.box(WOOD_DARK, 0, P + 0.08, s * 0.55, 1.15, 0.32, 0.05);
      k.box(WOOD_DARK, s * 0.55, P + 0.08, 0, 0.05, 0.32, 1.15);
    }
    for (const [sx, sz] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) k.box(WOOD_DARK, sx * 0.52, P, sz * 0.52, 0.06, 0.62, 0.06);
    k.add(new ConeGeometry(0.95, 0.6, 4), 'team', new Vector3(0, P + 0.92, 0), new Euler(0, Math.PI / 4, 0));
    k.add(new LadderGeo(), WOOD, new Vector3(0.62, 0, 0.1));
    return P + 1.2;
  }
  if (style === 1) {
    // Round stone keep tower: battered base, arrow slits, parapet and a conical roof.
    k.add(new CylinderGeometry(0.62, 0.72, 0.5, 18), STONE_DARK, new Vector3(0, 0.25, 0));
    k.add(new CylinderGeometry(0.58, 0.62, 1.6, 18), STONE, new Vector3(0, 1.3, 0));
    k.add(new CylinderGeometry(0.7, 0.6, 0.14, 18), STONE_DARK, new Vector3(0, 2.15, 0));
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      k.box(STONE, Math.cos(a) * 0.63, 2.22, Math.sin(a) * 0.63, 0.16, 0.2, 0.12, -a + Math.PI / 2);
    }
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + 0.4;
      for (const y of [0.9, 1.55]) k.box(DARK, Math.cos(a) * 0.6, y, Math.sin(a) * 0.6, 0.05, 0.22, 0.05, -a);
    }
    k.add(new ConeGeometry(0.66, 0.85, 18), 'team', new Vector3(0, 2.65, 0));
    k.box(WOOD_DARK, 0, 0, 0.6, 0.26, 0.5, 0.08);
    return 3.1;
  }
  if (era <= 6) {
    // Concrete pillbox with a firing slit, sandbags and (modern) a gun turret.
    k.add(new CylinderGeometry(0.72, 0.8, 0.7, 8), FORT_CONCRETE, new Vector3(0, 0.35, 0));
    k.add(new CylinderGeometry(0.74, 0.74, 0.08, 8), DARK, new Vector3(0, 0.5, 0));
    k.add(new CylinderGeometry(0.8, 0.76, 0.14, 8), FORT_CONCRETE, new Vector3(0, 0.77, 0));
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * Math.PI * 2;
      k.add(new CylinderGeometry(0.09, 0.09, 0.22, 6), '#a59a7a', new Vector3(Math.cos(a) * 0.9, 0.08, Math.sin(a) * 0.9), new Euler(Math.PI / 2, -a, 0));
    }
    k.add(new CylinderGeometry(0.28, 0.32, 0.26, 10), METAL, new Vector3(0, 0.97, 0));
    k.add(new CylinderGeometry(0.04, 0.04, 0.7, 6), METAL, new Vector3(0.38, 1.0, 0), new Euler(0, 0, Math.PI / 2));
    k.box('team', 0, 0.84, 0, 0.3, 0.03, 0.3);
    return 1.4;
  }
  // Defense pylon: a tapered spire with a glowing core.
  k.add(new CylinderGeometry(0.7, 0.82, 0.3, 6), FORT_CONCRETE, new Vector3(0, 0.15, 0));
  k.add(new CylinderGeometry(0.16, 0.4, 2.1, 6), METAL, new Vector3(0, 1.35, 0));
  k.add(new CylinderGeometry(0.2, 0.2, 0.5, 8), 'glow', new Vector3(0, 2.4, 0));
  k.add(new ConeGeometry(0.22, 0.45, 6), METAL, new Vector3(0, 2.88, 0));
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2;
    k.box(METAL, Math.cos(a) * 0.45, 0.3, Math.sin(a) * 0.45, 0.14, 1.0, 0.14, -a);
  }
  return 3.1;
}

/** A simple ladder leaning against the tower. */
class LadderGeo extends BufferGeometry {
  constructor() {
    super();
    const parts: BufferGeometry[] = [];
    for (const s of [-0.09, 0.09]) parts.push(new BoxGeometry(0.03, 1.6, 0.03).translate(0, 0.8, s).rotateZ(0.12));
    for (let i = 0; i < 7; i++) parts.push(new BoxGeometry(0.02, 0.02, 0.2).translate(0.1 + i * -0.03, 0.15 + i * 0.22, 0).rotateZ(0.12));
    const m = mergeGeometries(parts.map((p) => p.toNonIndexed()), false)!;
    this.copy(m);
  }
}

export interface FortModel {
  root: Group;
  model: Group;
  scaffold: null;
  height: number;
  /** Height shots leave from. */
  muzzle: number;
  /** A weapon that turns to face its target (rest pose faces +X). */
  turret?: Group;
  /** Height of an open flame on top (fire towers, braziers). */
  flame?: number;
}

/** Kinds drawn by makeFort. */
export function isFort(kind: EntityKind): boolean {
  return kind === 'wall' || kind === 'gate' || isStronghold(kind);
}

/** Finished towers and castles by look: a castle takes long enough to model that building it twice would stutter. */
const built = new Map<string, FortModel>();

/** Another copy of a model, sharing its geometry and materials. */
function copyFort(m: FortModel): FortModel {
  const root = new Group();
  const model = new Group();
  root.add(model);
  let turret: Group | undefined;
  for (const part of m.model.children) {
    const c = part.clone() as Group;
    if (part === m.turret) turret = c;
    model.add(c);
  }
  return { ...m, root, model, turret };
}

/** Model for a wall, gate, tower or castle. `mask` holds connected neighbours (see DIRS8), `level` is 1..3. */
export function makeFort(kind: EntityKind, era: number, team: Team, mask: number, seed: number, level = 1): FortModel {
  if (!isStronghold(kind)) return buildFort(kind, era, team, mask, seed, level);
  const key = `${kind}|${era}|${team}|${level}`;
  let m = built.get(key);
  if (!m) built.set(key, (m = buildFort(kind, era, team, mask, seed, level)));
  return copyFort(m);
}

function buildFort(kind: EntityKind, era: number, team: Team, mask: number, seed: number, level: number): FortModel {
  const k = new Kit();
  const w = new Kit();
  let height = 1.1;
  let muzzle = 1;
  let mount = 0;
  let flame: number | undefined;
  let gun: TowerGun | undefined;
  if (kind === 'wall') wall(k, era, mask, seed);
  else if (kind === 'gate') {
    gate(k, era, mask);
    height = 1.5;
  } else if (kind === 'castle') ({ height, muzzle, mount = 0, gun } = castle(k, w, era, level));
  else {
    const top = dressTower(k, eraStyle(era), level);
    if (kind === 'tower') {
      height = tower(k, era);
      muzzle = height * 0.72;
      if (level >= 3 && era <= 4) k.ball('gold', 0, height + 0.02, 0, 0.07);
    } else ({ height, muzzle, mount = 0, flame, gun } = specialTower(k, w, kind, era, level));
    height += top;
    muzzle += top;
    mount += top;
    if (flame !== undefined) flame += top;
  }
  const teamColor = team === 'blue' ? '#3f6fb0' : '#b0402f';
  const root = new Group();
  const rise = new Group();
  rise.add(k.build(era, team, teamColor));
  let turret: Group | undefined;
  if (!w.empty || gun) {
    turret = w.build(era, team, teamColor);
    if (gun) turret.add(towerGun(gun, era, level, teamColor));
    turret.position.y = mount;
    rise.add(turret);
  }
  root.add(rise);
  return { root, model: rise, scaffold: null, height, muzzle, turret, flame };
}

/** Which neighbouring tiles hold a connecting fortification (same owner). */
export function wallMask(m: TileMap, x: number, y: number, joins: (occupant: number) => boolean): number {
  let mask = 0;
  DIRS8.forEach(([dx, dy], b) => {
    const nx = x + dx;
    const ny = y + dy;
    if (!inBounds(m, nx, ny)) return;
    const o = m.occupant[idx(m, nx, ny)];
    if (o && joins(o)) mask |= 1 << b;
  });
  // A diagonal link is redundant when both orthogonal neighbours already join it.
  for (let b = 1; b < 8; b += 2) {
    const a = (b + 7) % 8;
    const c = (b + 1) % 8;
    if (mask & (1 << b) && mask & (1 << a) && mask & (1 << c)) mask &= ~(1 << b);
  }
  return mask;
}

/**
 * Wooden bridges over every group of bridge tiles: a plank deck on piers
 * with railings, spanning onto both banks.
 */
export function makeBridges(m: TileMap): Group {
  const root = new Group();
  const seen = new Uint8Array(m.width * m.height);
  for (let i = 0; i < seen.length; i++) {
    if (seen[i] || m.terrain[i] !== Terrain.Bridge) continue;
    let x0 = 1e9;
    let x1 = -1;
    let y0 = 1e9;
    let y1 = -1;
    const q = [i];
    seen[i] = 1;
    while (q.length) {
      const c = q.pop()!;
      const x = c % m.width;
      const y = (c / m.width) | 0;
      x0 = Math.min(x0, x);
      x1 = Math.max(x1, x);
      y0 = Math.min(y0, y);
      y1 = Math.max(y1, y);
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = x + dx;
        const ny = y + dy;
        if (!inBounds(m, nx, ny)) continue;
        const ni = idx(m, nx, ny);
        if (!seen[ni] && m.terrain[ni] === Terrain.Bridge) {
          seen[ni] = 1;
          q.push(ni);
        }
      }
    }
    const k = new Kit();
    const len = x1 - x0 + 1 + 0.9;
    const wid = y1 - y0 + 1 - 0.1;
    const cx = (x0 + x1 + 1) / 2;
    const cz = (y0 + y1 + 1) / 2;
    const deckY = 0.24;
    // Planks across the span, slightly irregular.
    const n = Math.round(len / 0.16);
    for (let p = 0; p < n; p++) {
      const x = cx - len / 2 + (p + 0.5) * (len / n);
      k.box(p % 3 ? WOOD : WOOD_DARK, x, deckY, cz + (hash2(p, x0, 2) - 0.5) * 0.04, len / n - 0.015, 0.06, wid + (hash2(p, y0, 3) - 0.5) * 0.06);
    }
    // Stringers, railings and posts.
    for (const s of [-1, 1]) {
      const z = cz + s * (wid / 2 - 0.04);
      k.box(WOOD_DARK, cx, deckY - 0.12, cz + s * (wid / 2 - 0.25), len, 0.12, 0.1);
      k.box(WOOD, cx, deckY + 0.42, z, len, 0.05, 0.06);
      k.box(WOOD, cx, deckY + 0.22, z, len, 0.04, 0.05);
      const posts = Math.round(len / 0.5);
      for (let p = 0; p <= posts; p++) k.box(WOOD_DARK, cx - len / 2 + (p / posts) * len, deckY, z, 0.07, 0.5, 0.07);
    }
    // Piers down into the river.
    const piers = Math.max(1, Math.round(len / 1.4));
    for (let p = 1; p < piers; p++) {
      const x = cx - len / 2 + (p / piers) * len;
      for (const s of [-1, 1]) k.add(new CylinderGeometry(0.08, 0.1, 0.7, 7), WOOD_DARK, new Vector3(x, deckY - 0.35, cz + s * (wid / 2 - 0.2)));
    }
    const g = k.build(3, 'blue', '#3f6fb0');
    // Ends rest on the banks (lifted to their height).
    g.position.y = Math.max(0, Math.min(m.elev[idx(m, Math.max(0, x0 - 1), y0)], m.elev[idx(m, Math.min(m.width - 1, x1 + 1), y0)])) * HSTEP;
    root.add(g);
  }
  return root;
}
