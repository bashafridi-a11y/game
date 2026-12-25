import { AnimationAction, AnimationMixer, Group, LoopOnce, type Object3D } from 'three';
import { idx, inBounds, isPassable, Terrain, type TileMap } from '../engine/map';
import type { Assets } from './assets';
import { inView, type ViewBox } from './scatter';

/**
 * Ambient wildlife: herds of deer, wild horses, bison, caribou and foxes that graze and
 * wander on open grass. Render-only decoration (not part of the simulation), so it may use
 * Math.random. Animals keep away from buildings and units and run from nearby fighting.
 */

const TILE_M = 1.83 / 0.62; // metres per tile, from the human scale used for units

interface Species {
  model: string;
  /** Body length in metres. */
  len: number;
  herd: [number, number];
  speed: number;
  /** Clip names: idle (grazing), move (walk/run). */
  idle: RegExp;
  move?: RegExp;
  moveRate?: number;
  open: boolean;
}

const SPECIES: Species[] = [
  { model: 'real/deer', len: 1.55, herd: [3, 5], speed: 1.6, idle: /Idle$/, move: /Run$/, moveRate: 0.75, open: false },
  { model: 'real/horse-bay', len: 2.4, herd: [3, 4], speed: 1.2, idle: /^idle$/, move: /^move$/, moveRate: 0.7, open: true },
  { model: 'real/horse-chestnut', len: 2.4, herd: [2, 3], speed: 1.2, idle: /^idle$/, move: /^move$/, moveRate: 0.7, open: true },
  { model: 'real/horse-grey', len: 2.4, herd: [1, 2], speed: 1.2, idle: /^idle$/, move: /^move$/, moveRate: 0.7, open: true },
  { model: 'real/bison', len: 2.9, herd: [3, 5], speed: 0, idle: /^idle$/, open: true },
  { model: 'real/caribou', len: 2.0, herd: [2, 4], speed: 0, idle: /^idle$/, open: false },
  { model: 'real/fox', len: 0.9, herd: [1, 1], speed: 0, idle: /^idle$/, open: false },
];

interface Animal {
  sp: Species;
  obj: Object3D;
  mixer: AnimationMixer;
  idle?: AnimationAction;
  move?: AnimationAction;
  x: number;
  z: number;
  tx: number;
  tz: number;
  yaw: number;
  wait: number;
  moving: boolean;
}

/** Where a herd lives. Its animals exist only while the view is near. */
interface Herd {
  sp: Species;
  x: number;
  z: number;
  size: number;
  animals: Animal[] | null;
}
/** Tiles round a herd's home that its animals keep to, near enough. */
const RANGE = 20;

export class Wildlife {
  readonly root = new Group();
  private herds: Herd[] = [];

  constructor(private m: TileMap, private assets: Assets, starts: Array<{ x: number; y: number }>) {
    const herds = Math.round((m.width * m.height) / 380);
    let tries = 0;
    for (let h = 0; h < herds && tries < herds * 40; tries++) {
      const sp = SPECIES[Math.floor(Math.random() * SPECIES.length)];
      const cx = 3 + Math.random() * (m.width - 6);
      const cz = 3 + Math.random() * (m.height - 6);
      if (!this.open(cx, cz) || starts.some((p) => Math.hypot(p.x - cx, p.y - cz) < 14)) continue;
      // Forest animals want trees nearby; open-country ones want meadow.
      if (this.treesNear(cx, cz) !== !sp.open) continue;
      h++;
      this.herds.push({ sp, x: cx, z: cz, size: sp.herd[0] + Math.floor(Math.random() * (sp.herd[1] - sp.herd[0] + 1)), animals: null });
    }
  }

  private gather(h: Herd): Animal[] {
    const out: Animal[] = [];
    for (let i = 0; i < h.size; i++) {
      const x = h.x + (Math.random() - 0.5) * 3;
      const z = h.z + (Math.random() - 0.5) * 3;
      if (!this.open(x, z)) continue;
      const a = this.make(this.assets, h.sp, x, z);
      if (a) out.push(a);
    }
    return out;
  }

  /** The animals near the view: herds coming near are brought in one a frame, those left far behind are let go. */
  private *near(view: ViewBox): Generator<Animal> {
    let room = 1;
    for (const h of this.herds) {
      const close = inView(view, h.x - RANGE / 2, h.z - RANGE / 2, RANGE, 1.5);
      if (!h.animals && close && room-- > 0) h.animals = this.gather(h);
      else if (h.animals && !close && !inView(view, h.x - RANGE * 2, h.z - RANGE * 2, RANGE * 4, 1.5)) {
        for (const a of h.animals) this.root.remove(a.obj), a.mixer.stopAllAction();
        h.animals = null;
      }
      if (h.animals) yield* h.animals;
    }
  }

  private open(x: number, z: number): boolean {
    const tx = Math.floor(x);
    const ty = Math.floor(z);
    return inBounds(this.m, tx, ty) && isPassable(this.m, tx, ty) && this.m.terrain[idx(this.m, tx, ty)] === Terrain.Grass;
  }

  private treesNear(x: number, z: number): boolean {
    let n = 0;
    for (let dy = -3; dy <= 3; dy++) for (let dx = -3; dx <= 3; dx++) {
      const tx = Math.floor(x) + dx;
      const ty = Math.floor(z) + dy;
      if (inBounds(this.m, tx, ty) && this.m.resource[idx(this.m, tx, ty)] === 1) n++;
    }
    return n >= 4;
  }

  private make(assets: Assets, sp: Species, x: number, z: number): Animal | null {
    const len = (sp.len / TILE_M) * (0.92 + Math.random() * 0.16);
    const obj = assets.fitted(sp.model, { length: len }, Math.PI / 2);
    if (!obj) return null;
    const holder = new Group();
    holder.add(obj);
    obj.traverse((o) => {
      o.castShadow = true;
      o.receiveShadow = true;
      o.frustumCulled = false;
    });
    const clips = assets.gltf(sp.model)?.animations ?? [];
    const mixer = new AnimationMixer(obj);
    const find = (re?: RegExp) => (re ? clips.find((c) => re.test(c.name)) : undefined);
    const ic = find(sp.idle);
    const mc = find(sp.move);
    const idle = ic ? mixer.clipAction(ic) : undefined;
    const move = mc ? mixer.clipAction(mc) : undefined;
    if (move) move.timeScale = sp.moveRate ?? 1;
    idle?.play();
    mixer.update(Math.random() * 8);
    const yaw = Math.random() * Math.PI * 2;
    holder.position.set(x, 0, z);
    holder.rotation.y = yaw;
    this.root.add(holder);
    return { sp, obj: holder, mixer, idle, move, x, z, tx: x, tz: z, yaw, wait: 3 + Math.random() * 12, moving: false };
  }

  /** Advance grazing and wandering; hide animals the player cannot see. */
  update(dt: number, fog: Uint8Array | null, threats: Array<{ x: number; y: number }>, view: ViewBox): void {
    for (const a of this.near(view)) {
      let flee = false;
      if (a.sp.speed > 0) {
        for (const t of threats) {
          if (Math.abs(t.x - a.x) < 5 && Math.abs(t.y - a.z) < 5) {
            flee = true;
            if (!a.moving || a.wait > -1) {
              const ang = Math.atan2(a.z - t.y, a.x - t.x) + (Math.random() - 0.5) * 0.8;
              this.go(a, a.x + Math.cos(ang) * 6, a.z + Math.sin(ang) * 6);
              a.wait = -2;
            }
            break;
          }
        }
        if (!a.moving) {
          a.wait -= dt;
          if (a.wait <= 0) this.go(a, a.x + (Math.random() - 0.5) * 6, a.z + (Math.random() - 0.5) * 6);
        } else {
          const dx = a.tx - a.x;
          const dz = a.tz - a.z;
          const d = Math.hypot(dx, dz);
          const sp = ((a.sp.speed * (flee ? 2.2 : 1)) / TILE_M) * dt * 1.4;
          if (d < 0.05 || !this.open(a.x + (dx / d) * 0.4, a.z + (dz / d) * 0.4)) this.stop(a);
          else {
            a.x += (dx / d) * Math.min(sp, d);
            a.z += (dz / d) * Math.min(sp, d);
            const want = Math.atan2(-dz, dx);
            let dy = want - a.yaw;
            while (dy > Math.PI) dy -= Math.PI * 2;
            while (dy < -Math.PI) dy += Math.PI * 2;
            a.yaw += dy * Math.min(1, dt * 4);
          }
        }
      }
      a.obj.position.set(a.x, 0, a.z);
      a.obj.rotation.y = a.yaw;
      const tx = Math.floor(a.x);
      const ty = Math.floor(a.z);
      a.obj.visible = (!fog || fog[idx(this.m, tx, ty)] === 2) && inView(view, a.x - 1, a.z - 1, 2, 1.5);
      // Out of sight, a figure leaves the scene, so its bones cost nothing.
      if (a.obj.visible !== (a.obj.parent !== null)) a.obj.visible ? this.root.add(a.obj) : this.root.remove(a.obj);
      if (a.obj.visible) a.mixer.update(dt);
    }
  }

  private go(a: Animal, x: number, z: number): void {
    if (!this.open(x, z) || !a.move) {
      a.wait = 2 + Math.random() * 4;
      return;
    }
    a.tx = x;
    a.tz = z;
    if (!a.moving) {
      a.move.reset().play();
      if (a.idle) a.move.crossFadeFrom(a.idle, 0.3, false);
    }
    a.moving = true;
  }

  private stop(a: Animal): void {
    a.moving = false;
    a.wait = 6 + Math.random() * 18;
    if (a.idle && a.move) {
      a.idle.reset().play();
      a.idle.crossFadeFrom(a.move, 0.4, false);
    }
  }

  /** Unused for now: a fallen animal plays its clip once. */
  static once(a: AnimationAction): void {
    a.setLoop(LoopOnce, 1);
    a.clampWhenFinished = true;
  }
}
