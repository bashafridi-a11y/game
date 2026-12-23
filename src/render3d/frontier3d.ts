import { BoxGeometry, CylinderGeometry, DoubleSide, RepeatWrapping, SRGBColorSpace, TextureLoader, Group, IcosahedronGeometry, Mesh, MeshBasicMaterial, MeshStandardMaterial, PlaneGeometry, type BufferGeometry, type Object3D, type Texture } from 'three';
import { hash2 } from '../engine/rng';
import type { GameState } from '../engine/state';
import { WAYSTONES, type CacheKind } from '../entities/frontier';
import type { Assets } from './assets';
import { groundY } from './height';

/** Crates, sacks and barrels heaped at a cache: model, x, z, footprint, yaw. */
const CACHE_PROPS: Record<CacheKind, Array<[string, number, number, number, number]>> = {
  food: [['hex/sack', -0.2, 0, 0.45, 0.4], ['hex/sack', 0.2, 0.15, 0.4, 1.7], ['ph/wine_barrel_01', 0.05, -0.3, 0.42, 0]],
  wood: [['ph/dead_tree_trunk', -0.09, -0.12, 1, 0.5], ['ph/dead_tree_trunk', 0.02, 0.03, 0.9, 0.62], ['ph/dead_tree_trunk', 0.12, 0.17, 1, 3.55]],
  gold: [['ph/wooden_crate_01', 0, 0, 0.5, 0.5], ['hex/sack', 0.38, 0.2, 0.32, 1]],
  wanderers: [['hex/tent', -0.1, -0.1, 0.95, 0.6], ['ph/stone_fire_pit', 0.5, 0.45, 0.4, 0]],
};
const NO_OWNER = '#d9d2c0';
const MENHIRS = 7;

/** A rough-hewn standing stone: a tapered, leaning, knobbly block with its foot at the origin. */
function menhir(seed: number, h: number): BufferGeometry {
  const g = new BoxGeometry(0.42, h, 0.27, 5, 9, 4);
  g.translate(0, h / 2, 0);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i);
    const y = p.getY(i);
    const z = p.getZ(i);
    const u = y / h;
    // Same bump for vertices sharing a place, so the faces stay joined.
    const n = (k: number) => hash2(Math.round(x * 90) + seed * 31, Math.round(y * 90) * 7 + Math.round(z * 90), k) - 0.5;
    const taper = 1.08 - 0.42 * u * u;
    const round = u > 0.85 ? 1 - (u - 0.85) * 2.2 : 1;
    p.setXYZ(i, x * taper * round + n(1) * 0.045 + (u * u * (hash2(seed, 2, 2) - 0.5)) / 6, y + (u > 0.95 ? x * (hash2(seed, 3, 3) - 0.3) * 0.7 : 0) + n(2) * 0.03, z * taper * round + n(3) * 0.045);
  }
  g.computeVertexNormals();
  return g;
}

function photo(file: string, color: boolean): Texture {
  const t = new TextureLoader().load(`./textures/pbr/${file}.jpg`);
  t.wrapS = t.wrapT = RepeatWrapping;
  t.repeat.set(0.5, 0.9);
  if (color) t.colorSpace = SRGBColorSpace;
  return t;
}

interface StoneView {
  owner: number;
  cloth: Mesh<PlaneGeometry, MeshStandardMaterial>;
  ember: Mesh<IcosahedronGeometry, MeshBasicMaterial>;
  baseY: number;
}

/** Stone circles with their holder's banner, and the caches still waiting to be found. */
export class Frontier3D {
  readonly root = new Group();
  private stones: StoneView[] = [];
  private caches = new Map<number, Object3D>();

  constructor(s: GameState, assets: Assets) {
    const rock = new MeshStandardMaterial({ map: photo('plaster_c', true), normalMap: photo('stone_rubble_n', false), color: '#8f8c80', roughness: 0.97 });
    const wood = new MeshStandardMaterial({ color: '#6b4a2c', roughness: 0.9 });
    s.frontier?.stones.forEach((w, n) => {
      const g = new Group();
      const y = groundY(s.map, w.x, w.y);
      g.position.set(w.x, y, w.y);
      for (let k = 0; k < MENHIRS; k++) {
        const a = (k / MENHIRS) * Math.PI * 2 + n;
        const holder = new Mesh(menhir(n * 10 + k, 1 + hash2(n, k, 3) * 0.55), rock);
        holder.castShadow = holder.receiveShadow = true;
        holder.position.set(Math.cos(a) * 1.8, -0.06, Math.sin(a) * 1.8);
        holder.rotation.set((hash2(n, k, 5) - 0.5) * 0.16, Math.PI / 2 - a, (hash2(n, k, 7) - 0.5) * 0.16);
        g.add(holder);
      }
      const pole = new Mesh(new CylinderGeometry(0.035, 0.05, 2.3, 8), wood);
      pole.position.y = 1.15;
      pole.castShadow = true;
      const cloth = new Mesh(new PlaneGeometry(0.85, 0.55, 10, 1), new MeshStandardMaterial({ color: NO_OWNER, roughness: 0.85, side: DoubleSide }));
      cloth.position.set(0.44, 1.95, 0);
      cloth.castShadow = true;
      const banner = new Group();
      banner.add(pole, cloth);
      banner.rotation.y = Math.PI / 4; // facing the camera
      const def = WAYSTONES.find((d) => d.id === w.id)!;
      const ember = new Mesh(new IcosahedronGeometry(0.11, 1), new MeshBasicMaterial({ color: def.color }));
      ember.position.y = 2.42;
      g.add(banner, ember);
      this.root.add(g);
      this.stones.push({ owner: -2, cloth, ember, baseY: 2.42 });
    });
    for (const c of s.frontier?.caches ?? []) {
      const g = new Group();
      g.position.set(c.x, groundY(s.map, c.x, c.y), c.y);
      for (const [model, x, z, size, yaw] of CACHE_PROPS[c.kind]) {
        const o = assets.fitted(model, { footprint: size }, yaw) ?? new Mesh(new BoxGeometry(size * 0.7, size * 0.6, size * 0.7), wood);
        const h = new Group();
        h.add(o);
        h.position.set(x, 0, z);
        g.add(h);
      }
      this.root.add(g);
      this.caches.set(c.id, g);
    }
  }

  update(s: GameState, t: number): void {
    s.frontier?.stones.forEach((w, i) => {
      const v = this.stones[i];
      if (!v) return;
      if (v.owner !== w.owner) {
        v.owner = w.owner;
        v.cloth.material.color.set(s.players[w.owner]?.color ?? NO_OWNER);
      }
      const pos = v.cloth.geometry.attributes.position;
      for (let k = 0; k < pos.count; k++) {
        const u = pos.getX(k) / 0.85 + 0.5;
        pos.setZ(k, Math.sin(u * 5 - t * 4 + i) * 0.09 * u);
      }
      pos.needsUpdate = true;
      v.cloth.geometry.computeVertexNormals();
      v.ember.position.y = v.baseY + Math.sin(t * 1.6 + i) * 0.05;
      v.ember.rotation.y = t;
    });
    if (this.caches.size === (s.frontier?.caches.length ?? 0)) return;
    const left = new Set(s.frontier?.caches.map((c) => c.id));
    for (const [id, o] of this.caches) {
      if (left.has(id)) continue;
      this.root.remove(o);
      this.caches.delete(id);
    }
  }
}
