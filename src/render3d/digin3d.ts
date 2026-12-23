import { BoxGeometry, BufferAttribute, type BufferGeometry, Color, CylinderGeometry, Euler, Group, Matrix4, Mesh, MeshStandardMaterial, Quaternion, SphereGeometry, Vector3 } from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { hash2 } from '../engine/rng';
import { coverOf, type CoverStyle } from '../entities/digin';
import { pbrTex } from './pbr';

/**
 * What a dug-in soldier stands behind: a ring of cover with a trodden pit
 * inside, in the style of the era, and the machine gun of later ages. Each
 * ring is one mesh with colours on its vertices (plus the glow of the nuclear
 * barrier), built once per look and shared.
 */

/** Centre line of the ring, tiles: a tile's width across, so neighbours just touch. */
const R = 0.37;
/** How far the soldier sinks into the pit, tiles. */
export const PIT = 0.11;

class Parts {
  readonly list: BufferGeometry[] = [];
  add(geo: BufferGeometry, color: string, at: Vector3, rot = new Euler(), scale = new Vector3(1, 1, 1)): void {
    const g = geo.index ? geo.toNonIndexed() : geo;
    g.applyMatrix4(new Matrix4().compose(at, new Quaternion().setFromEuler(rot), scale));
    const c = new Color(color);
    const pos = g.attributes.position;
    const nor = g.attributes.normal;
    const col = new Float32Array(pos.count * 3);
    for (let i = 0; i < pos.count; i++) {
      // Grubby and shaded toward the ground and on undersides, sun-bleached on top.
      const k = 0.62 + 0.26 * Math.min(1, Math.max(0, pos.getY(i) / 0.16)) + 0.16 * nor.getY(i);
      col.set([c.r * k, c.g * k, c.b * k], i * 3);
    }
    g.setAttribute('color', new BufferAttribute(col, 3));
    this.list.push(g);
  }
  mesh(mat: MeshStandardMaterial): Mesh {
    const m = new Mesh(mergeGeometries(this.list), mat);
    m.castShadow = m.receiveShadow = true;
    return m;
  }
}

let matteMat: MeshStandardMaterial | null = null;
const matte = () => (matteMat ??= new MeshStandardMaterial({ vertexColors: true, roughness: 0.95, normalMap: pbrTex('plaster_n', false) }));
let metalMat: MeshStandardMaterial | null = null;
const metal = () => (metalMat ??= new MeshStandardMaterial({ vertexColors: true, roughness: 0.42, metalness: 0.55 }));
let glowMat: MeshStandardMaterial | null = null;
const glow = () => (glowMat ??= new MeshStandardMaterial({ color: '#7fd8ff', emissive: new Color('#39b4ff'), emissiveIntensity: 1.5, transparent: true, opacity: 0.42, depthWrite: false, roughness: 0.2 }));

/** A filled sack lying along X: plump in the middle, flattened, pinched at the tied ends. */
function sack(len: number, h: number, w: number): BufferGeometry {
  const g = new SphereGeometry(1, 12, 8);
  const p = g.attributes.position;
  const box = (v: number, e: number) => Math.sign(v) * Math.abs(v) ** e;
  for (let i = 0; i < p.count; i++) p.setXYZ(i, box(p.getX(i), 0.7) * len / 2, box(p.getY(i), 0.75) * h / 2, box(p.getZ(i), 0.7) * w / 2);
  g.computeVertexNormals();
  return g;
}

/** Loose earth thrown up at the foot of the ring, and the trodden floor inside. */
function earth(k: Parts, bank: number, seed: number): void {
  k.add(new CylinderGeometry(R + 0.02, R + 0.06, 0.02, 24), '#6b5438', new Vector3(0, 0.006, 0));
  const n = 16;
  for (let i = 0; i < n; i++) {
    const a = ((i + hash2(seed, i, 1) * 0.6) / n) * Math.PI * 2;
    const s = 0.8 + hash2(seed, i, 2) * 0.5;
    k.add(new SphereGeometry(1, 7, 5), hash2(seed, i, 3) > 0.5 ? '#7d6444' : '#6d553a', new Vector3(Math.cos(a) * (R + 0.015), 0, Math.sin(a) * (R + 0.015)), new Euler(0, -a, 0), new Vector3(0.07 * s, bank * s, 0.1));
  }
}

const RING: Record<CoverStyle, (k: Parts, team: string) => void> = {
  sandbags(k) {
    earth(k, 0.02, 5);
    const tones = ['#9c8455', '#8a7348', '#a8915f', '#7f6a43', '#958052'];
    for (let row = 0; row < 3; row++) {
      const r = R - row * 0.014;
      const n = 12;
      for (let i = 0; i < n; i++) {
        const j = (s: number) => hash2(row * 31 + i, s, 11) - 0.5;
        const a = ((i + (row % 2) * 0.5) / n) * Math.PI * 2;
        // A bag laid a little askew here and there; the top course has settled.
        k.add(sack(0.215, 0.078, 0.125), tones[Math.floor(hash2(i, row, 3) * tones.length)],
          new Vector3(Math.cos(a) * (r + j(1) * 0.012), 0.036 + row * 0.06 + j(2) * 0.006, Math.sin(a) * (r + j(1) * 0.012)),
          new Euler(j(3) * 0.12, -a + Math.PI / 2 + j(4) * 0.16, j(5) * 0.1));
      }
    }
  },
  stakes(k) {
    earth(k, 0.065, 9);
    const n = 15;
    for (let i = 0; i < n; i++) {
      const j = (s: number) => hash2(i, s, 23) - 0.5;
      const a = ((i + j(1) * 0.3) / n) * Math.PI * 2;
      const len = 0.27 + j(2) * 0.05;
      const lean = 0.62 + j(3) * 0.2;
      const dir = new Vector3(Math.cos(a) * Math.sin(lean), Math.cos(lean), Math.sin(a) * Math.sin(lean));
      const rot = new Euler().setFromQuaternion(new Quaternion().setFromUnitVectors(new Vector3(0, 1, 0), dir));
      const foot = new Vector3(Math.cos(a) * (R - 0.07), -0.01, Math.sin(a) * (R - 0.07));
      k.add(new CylinderGeometry(0.017, 0.021, len, 7), i % 3 ? '#8d6a42' : '#7a5834', foot.clone().addScaledVector(dir, len / 2), rot);
      // Fire-hardened point, cut pale.
      k.add(new CylinderGeometry(0.001, 0.017, 0.06, 7), '#dcb981', foot.clone().addScaledVector(dir, len + 0.03), rot);
    }
    // Rails lashed round the stakes.
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      k.add(new CylinderGeometry(0.013, 0.013, 0.31, 6), '#6b4c2c', new Vector3(Math.cos(a) * R * 0.98, 0.115, Math.sin(a) * R * 0.98), new Euler(0, -a + Math.PI / 2, Math.PI / 2 + (i % 2 ? 0.06 : -0.06), 'YXZ'));
    }
  },
  shields(k, owner) {
    // Weathered paint, not fresh.
    const team = `#${new Color(owner).lerp(new Color('#4a3a28'), 0.4).getHexString()}`;
    const pale = '#a8966c';
    earth(k, 0.035, 13);
    const n = 8;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      const out = (d: number, y: number) => new Vector3(Math.cos(a) * d, y, Math.sin(a) * d);
      const rot = new Euler(0, -a, 0.14, 'YXZ');
      const w = 0.255, h = 0.25;
      // Planks with a painted field, a pale band and an iron boss; a stake props it from behind.
      k.add(new BoxGeometry(0.022, h, w), '#7a5836', out(R, h / 2), rot);
      k.add(new BoxGeometry(0.026, h - 0.05, w - 0.045), i % 2 ? team : pale, out(R + 0.001, h / 2), rot);
      k.add(new BoxGeometry(0.03, 0.035, w - 0.045), i % 2 ? pale : team, out(R + 0.001, h / 2), rot);
      k.add(new SphereGeometry(0.032, 8, 6), '#9aa0a6', out(R + 0.016, h / 2), rot, new Vector3(0.7, 1, 1));
      k.add(new CylinderGeometry(0.011, 0.011, 0.24, 6), '#5d4226', out(R - 0.06, 0.09), new Euler(0, -a, -0.75, 'YXZ'));
    }
  },
  gabions(k) {
    earth(k, 0.02, 17);
    const n = 9;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      const at = (y: number) => new Vector3(Math.cos(a) * R, y, Math.sin(a) * R);
      const h = 0.2 + (hash2(i, 1, 29) - 0.5) * 0.02;
      k.add(new CylinderGeometry(0.122, 0.112, h, 14), '#a27c46', at(h / 2));
      // Woven bands of withies.
      for (let b = 0; b < 5; b++) k.add(new CylinderGeometry(0.128, 0.128, 0.016, 14), b % 2 ? '#bd965a' : '#86632f', at(0.022 + (b * (h - 0.03)) / 4));
      // Heaped earth on top.
      k.add(new SphereGeometry(0.108, 10, 5, 0, Math.PI * 2, 0, Math.PI / 2), '#7a5f40', at(h - 0.004), new Euler(0, i, 0), new Vector3(1, 0.42, 1));
      for (let s = 0; s < 4; s++) k.add(new CylinderGeometry(0.006, 0.006, 0.05, 5), '#6b4c2c', at(h + 0.015).add(new Vector3(Math.cos(s * 1.57 + i) * 0.115, 0, Math.sin(s * 1.57 + i) * 0.115)));
    }
  },
  barrier(k, team) {
    k.add(new CylinderGeometry(R + 0.05, R + 0.075, 0.035, 32), '#8d959c', new Vector3(0, 0.014, 0));
    k.add(new CylinderGeometry(R - 0.04, R - 0.04, 0.012, 32), '#3a4148', new Vector3(0, 0.032, 0));
    const n = 8;
    for (let i = 0; i < n; i++) {
      const a = ((i + 0.5) / n) * Math.PI * 2;
      const at = (d: number, y: number) => new Vector3(Math.cos(a) * d, y, Math.sin(a) * d);
      // Ceramic pylons with an owner's stripe.
      k.add(new BoxGeometry(0.06, 0.22, 0.062), '#e4e9ec', at(R, 0.11), new Euler(0, -a, 0));
      k.add(new BoxGeometry(0.064, 0.03, 0.066), team, at(R, 0.15), new Euler(0, -a, 0));
      k.add(new BoxGeometry(0.046, 0.02, 0.048), '#4a545c', at(R, 0.228), new Euler(0, -a, 0));
    }
  },
};

/** Low armour plates and the field between the pylons of the nuclear barrier. */
function field(): Mesh {
  const list: BufferGeometry[] = [];
  const n = 8;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    const g = new BoxGeometry(0.008, 0.165, 0.235);
    g.applyMatrix4(new Matrix4().compose(new Vector3(Math.cos(a) * R * 0.94, 0.115, Math.sin(a) * R * 0.94), new Quaternion().setFromEuler(new Euler(0, -a, 0)), new Vector3(1, 1, 1)));
    list.push(g);
  }
  return new Mesh(mergeGeometries(list), glow());
}

/** The machine gun on its tripod, muzzle along +X, standing at the origin on the ground. */
function gun(era: number, team: string): Group {
  const k = new Parts();
  const v = (x: number, y: number, z: number) => new Vector3(x, y, z);
  const along = new Euler(0, 0, -Math.PI / 2);
  const y = 0.265;
  const steel = era >= 7 ? '#dfe5e9' : era === 6 ? '#33373a' : '#4c5148';
  // Tripod over the bags.
  for (const [x, z] of [[0.36, -0.05], [0.36, 0.05], [0.17, 0]]) {
    const top = v(0.27, y - 0.02, 0);
    const foot = v(x, 0.12, z);
    const d = top.clone().sub(foot);
    k.add(new CylinderGeometry(0.007, 0.009, d.length(), 6), '#2d3033', foot.clone().addScaledVector(d, 0.5), new Euler().setFromQuaternion(new Quaternion().setFromUnitVectors(v(0, 1, 0), d.clone().normalize())));
  }
  // Receiver, grips, feed.
  k.add(new BoxGeometry(0.15, 0.052, 0.042), steel, v(0.225, y, 0));
  k.add(new BoxGeometry(0.016, 0.06, 0.03), '#6b4a2c', v(0.142, y, 0));
  if (era <= 5) {
    // Water jacket, brass cap, belt from a box.
    k.add(new CylinderGeometry(0.03, 0.03, 0.2, 12), '#5a6054', v(0.4, y + 0.004, 0), along);
    k.add(new CylinderGeometry(0.032, 0.032, 0.016, 12), '#b98f3e', v(0.5, y + 0.004, 0), along);
    k.add(new CylinderGeometry(0.011, 0.011, 0.06, 8), '#26292b', v(0.53, y + 0.004, 0), along);
  } else if (era === 6) {
    k.add(new CylinderGeometry(0.017, 0.017, 0.14, 10), '#2a2d30', v(0.37, y, 0), along);
    k.add(new CylinderGeometry(0.01, 0.01, 0.16, 8), '#1d1f21', v(0.51, y, 0), along);
    k.add(new CylinderGeometry(0.016, 0.016, 0.03, 8), '#1d1f21', v(0.59, y, 0), along);
  } else {
    for (const z of [-0.016, 0.016]) k.add(new BoxGeometry(0.26, 0.022, 0.013), '#cfd6da', v(0.42, y, z));
    k.add(new BoxGeometry(0.03, 0.045, 0.055), team, v(0.33, y, 0));
  }
  if (era < 7) {
    k.add(new BoxGeometry(0.06, 0.055, 0.05), '#5c6a3a', v(0.23, y - 0.03, 0.07));
    k.add(new BoxGeometry(0.034, 0.012, 0.05), '#c79a45', v(0.23, y + 0.012, 0.045));
  }
  const g = new Group();
  g.add(k.mesh(metal()));
  if (era >= 7) {
    const m = new Mesh(new BoxGeometry(0.24, 0.012, 0.014), glow());
    m.position.set(0.42, y, 0);
    g.add(m);
  }
  return g;
}

const cache = new Map<string, Group>();
function shared(key: string, make: () => Group): Group {
  let g = cache.get(key);
  if (!g) cache.set(key, (g = make()));
  return g.clone();
}

export interface Cover {
  key: string;
  root: Group;
  /** Tilts the ring to the slope it stands on; the gun stays level. */
  bed: Group;
  /** Everything that rises out of the ground. */
  ring: Group;
  /** The machine gun, turned with the soldier (null for those without). */
  gun: Group | null;
  /** 0 (bare ground) to 1 (finished). */
  up: number;
}

export function makeCover(key: string, era: number, team: string, armed: boolean, turn: number): Cover {
  const { style } = coverOf(era);
  const ring = shared(`${style}|${team}`, () => {
    const k = new Parts();
    RING[style](k, team);
    const g = new Group();
    g.add(k.mesh(matte()));
    if (style === 'barrier') g.add(field());
    return g;
  });
  ring.rotation.y = turn;
  const bed = new Group();
  bed.add(ring);
  const root = new Group();
  root.add(bed);
  const g = armed ? shared(`gun|${Math.min(7, Math.max(5, era))}|${team}`, () => gun(era, team)) : null;
  if (g) root.add(g);
  return { key, root, bed, ring, gun: g, up: 0 };
}

const UP = new Vector3(0, 1, 0);
const slope = new Vector3();
/** Lay the ring on ground that rises by `dx` and `dz` per tile along the two axes, `sink` below the soldier's feet (a crest). */
export function layCover(c: Cover, dx: number, dz: number, sink: number): void {
  c.bed.position.y = -sink;
  c.bed.quaternion.setFromUnitVectors(UP, slope.set(-dx, 1, -dz).normalize());
}

/** Raise (or let drop) the cover to `up`; the gun goes on once the ring stands. */
export function raiseCover(c: Cover, up: number, yaw: number): void {
  c.up = up;
  c.root.visible = up > 0.01;
  c.ring.scale.set(0.9 + 0.1 * up, Math.max(0.05, up), 0.9 + 0.1 * up);
  if (c.gun) {
    c.gun.visible = up > 0.75;
    c.gun.rotation.y = yaw;
  }
}
