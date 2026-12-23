import {
  BoxGeometry,
  BufferGeometry,
  Color,
  ConeGeometry,
  CylinderGeometry,
  DoubleSide,
  Euler,
  Group,
  Matrix4,
  Mesh,
  MeshStandardMaterial,
  Quaternion,
  SphereGeometry,
  Vector3,
  type Material,
} from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { eraStyle } from '../entities/eras';
import type { Team } from './catalog';
import { realSurface, surfaceSet } from './pbr';

/** Palette and mesh builder for the procedural walls, towers and castles. */
export const WOOD = '#7a5232';
export const WOOD_DARK = '#5a3a22';
export const STONE = '#8f8b82';
export const STONE_DARK = '#6f6b64';
export const CONCRETE = '#bdb8ad';
/** Weathered concrete of bunkers, gun towers and sea walls: darker, so the weapons on top stand out. */
export const FORT_CONCRETE = '#918c81';
export const DARK = '#141414';
export const METAL = '#3a3d40';

/**
 * Collects boxes, cylinders and other parts by colour and merges them into one
 * mesh per colour. Plain hex colours go through the photo-textured "real
 * surface" material (wood, stone, plaster, team roof); the named ones below
 * are plain materials: 'cloth' (team banners), 'iron', 'bronze', 'gold',
 * 'gilt' (gold thread), 'glass' (lamplit windows), 'ivy', 'fire' (glowing embers) and 'glow' (nuclear-era energy).
 */
export class Kit {
  /** Added to every part's height (a building standing on a plinth). */
  lift = 0;
  protected parts = new Map<string, BufferGeometry[]>();
  get empty(): boolean {
    return this.parts.size === 0;
  }
  add(geo: BufferGeometry, color: string, pos: Vector3, rot = new Euler(), scale = new Vector3(1, 1, 1)): void {
    const g = geo.index ? geo.toNonIndexed() : geo.clone();
    g.deleteAttribute('uv');
    pos.y += this.lift;
    g.applyMatrix4(new Matrix4().compose(pos, new Quaternion().setFromEuler(rot), scale));
    let l = this.parts.get(color);
    if (!l) this.parts.set(color, (l = []));
    l.push(g);
  }
  box(color: string, x: number, y: number, z: number, w: number, h: number, d: number, yaw = 0): void {
    this.add(new BoxGeometry(w, h, d), color, new Vector3(x, y + h / 2, z), new Euler(0, yaw, 0));
  }
  /** Upright cylinder standing on (x, y, z). */
  cyl(color: string, x: number, y: number, z: number, rTop: number, rBot: number, h: number, seg = 18, yaw = 0): void {
    this.add(new CylinderGeometry(rTop, rBot, h, seg), color, new Vector3(x, y + h / 2, z), new Euler(0, yaw, 0));
  }
  /** Upright cone or pyramid roof standing on (x, y, z). */
  cone(color: string, x: number, y: number, z: number, r: number, h: number, seg = 18, yaw = 0): void {
    this.add(new ConeGeometry(r, h, seg), color, new Vector3(x, y + h / 2, z), new Euler(0, yaw, 0));
  }
  /** A sandbag lying round (x, y, z), its long side across `yaw`. */
  sack(color: string, x: number, y: number, z: number, yaw: number): void {
    this.add(new SphereGeometry(1, 8, 6), color, new Vector3(x, y, z), new Euler(0, yaw, 0), new Vector3(0.075, 0.055, 0.14));
  }
  ball(color: string, x: number, y: number, z: number, r: number): void {
    this.add(new SphereGeometry(r, 14, 10), color, new Vector3(x, y, z));
  }
  /** A tube from (x, y, z) pointing along +X, raised by `pitch`: gun barrels, axles (with `yaw` = 90 degrees). */
  tube(color: string, x: number, y: number, z: number, len: number, r0: number, r1: number, pitch = 0, yaw = 0): void {
    const dir = new Vector3(Math.cos(pitch) * Math.cos(yaw), Math.sin(pitch), -Math.cos(pitch) * Math.sin(yaw));
    const q = new Quaternion().setFromUnitVectors(new Vector3(0, 1, 0), dir);
    this.add(new CylinderGeometry(r1, r0, len, 12), color, new Vector3(x, y, z).addScaledVector(dir, len / 2), new Euler().setFromQuaternion(q));
  }
  build(era: number, team: Team, teamColor: string, glow?: string): Group {
    const g = new Group();
    const set = surfaceSet(eraStyle(era), team);
    for (const [color, list] of this.parts) {
      const geo = mergeGeometries(list, false)!;
      let mat: Material;
      if (color === 'glow') mat = new MeshStandardMaterial({ color: glow ?? teamColor, emissive: new Color(glow ?? teamColor), emissiveIntensity: 2.2 });
      else if (PLAIN[color]) mat = PLAIN[color]();
      else if (color === 'cloth') mat = clothMat(teamColor);
      else mat = realSurface(baseMat(color === 'team' ? teamColor : color), 'masonry', set, teamColor);
      const mesh = new Mesh(geo, mat);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      g.add(mesh);
    }
    return g;
  }
}

const baseCache = new Map<string, MeshStandardMaterial>();
function baseMat(color: string): MeshStandardMaterial {
  let m = baseCache.get(color);
  if (!m) baseCache.set(color, (m = new MeshStandardMaterial({ color, roughness: 0.9 })));
  return m;
}

const plainCache = new Map<string, MeshStandardMaterial>();
function plain(key: string, make: () => MeshStandardMaterial): MeshStandardMaterial {
  let m = plainCache.get(key);
  if (!m) plainCache.set(key, (m = make()));
  return m;
}
const PLAIN: Record<string, () => MeshStandardMaterial> = {
  iron: () => plain('iron', () => new MeshStandardMaterial({ color: '#4a4e52', roughness: 0.45, metalness: 0.7 })),
  bronze: () => plain('bronze', () => new MeshStandardMaterial({ color: '#a8763a', roughness: 0.35, metalness: 0.8 })),
  glass: () => plain('glass', () => new MeshStandardMaterial({ color: '#2b2430', roughness: 0.25, metalness: 0.2, emissive: new Color('#ffa545'), emissiveIntensity: 0.32 })),
  ivy: () => plain('ivy', () => new MeshStandardMaterial({ color: '#4c6a2a', roughness: 0.9, side: DoubleSide })),
  ivyDark: () => plain('ivyDark', () => new MeshStandardMaterial({ color: '#33501f', roughness: 0.9, side: DoubleSide })),
  gilt: () => plain('gilt', () => new MeshStandardMaterial({ color: '#e8b84a', roughness: 0.6 })),
  gold: () => plain('gold', () => new MeshStandardMaterial({ color: '#e0ac3c', roughness: 0.3, metalness: 0.85 })),
  olive: () => plain('olive', () => new MeshStandardMaterial({ color: '#5d6248', roughness: 0.6, metalness: 0.3 })),
  fire: () => plain('fire', () => new MeshStandardMaterial({ color: '#6a2c00', emissive: new Color('#ff8000'), emissiveIntensity: 0.9 })),
};
/** One of the named plain materials ('iron', 'gold', 'glass'...). */
export const plainMaterial = (name: string): MeshStandardMaterial | undefined => PLAIN[name]?.();
function clothMat(teamColor: string): MeshStandardMaterial {
  return plain(`cloth|${teamColor}`, () => new MeshStandardMaterial({ color: teamColor, roughness: 0.85, side: DoubleSide }));
}
