import { AnimationClip, Box3, Group, Mesh, Object3D, Vector3, type Material } from 'three';
import { GLTFLoader, type GLTF } from 'three/addons/loaders/GLTFLoader.js';
import { clone as cloneSkinned } from 'three/addons/utils/SkeletonUtils.js';

/**
 * Loads the CC0 model packs in public/models (see public/models/CREDITS.md).
 * Everything is fetched once at startup; renderers ask for clones by name.
 * Until a model has arrived the renderer falls back to procedural shapes.
 */
const BASE = './models/';

export interface Bounds {
  size: Vector3;
  center: Vector3;
  min: Vector3;
}

export class Assets {
  private gltfs = new Map<string, GLTF>();
  private bounds = new Map<string, Bounds>();
  readonly clips = new Map<string, AnimationClip>();
  private loader = new GLTFLoader();
  loaded = 0;
  total = 0;
  done = false;

  async load(names: string[]): Promise<void> {
    this.total += names.length;
    const queue = [...names];
    const worker = async () => {
      for (let n = queue.shift(); n !== undefined; n = queue.shift()) {
        try {
          const g = await this.loader.loadAsync(BASE + n + '.glb');
          g.scene.traverse((o) => {
            if ((o as Mesh).isMesh) {
              o.castShadow = true;
              o.receiveShadow = true;
              const m = (o as Mesh).material as Material & { roughness?: number; metalness?: number };
              // Stylised packs ship glossy defaults; keep them matte so the sun reads.
              if (m.roughness !== undefined && m.roughness < 0.5) m.roughness = 0.75;
              if (m.metalness !== undefined && m.metalness > 0.3 && !n.startsWith('vehicles/')) m.metalness = 0.1;
            }
          });
          this.gltfs.set(n, g);
          if (n.startsWith('anims/') || n.startsWith('human/')) for (const c of g.animations) this.clips.set(c.name, c);
        } catch (e) {
          console.warn('model failed', n, e);
        }
        this.loaded++;
      }
    };
    await Promise.all([worker(), worker(), worker(), worker(), worker(), worker()]);
    this.done = true;
  }

  /** Add a model built in code (procedural hulls) under a name, as if loaded. */
  register(name: string, scene: Object3D): void {
    const g = new Group();
    g.add(scene);
    this.gltfs.set(name, { scene: g, scenes: [g], animations: [], cameras: [], asset: {}, parser: null, userData: {} } as unknown as GLTF);
    this.bounds.delete(name);
  }

  has(name: string): boolean {
    return this.gltfs.has(name);
  }

  gltf(name: string): GLTF | undefined {
    return this.gltfs.get(name);
  }

  /** A fresh copy of a model (skinned meshes get their own skeleton). */
  instance(name: string): Object3D | null {
    const g = this.gltfs.get(name);
    if (!g) return null;
    return cloneSkinned(g.scene);
  }

  /** Bounding box of a model's rest pose. */
  box(name: string): Bounds | null {
    let b = this.bounds.get(name);
    if (b) return b;
    const g = this.gltfs.get(name);
    if (!g) return null;
    g.scene.updateMatrixWorld(true);
    const box = new Box3().setFromObject(g.scene);
    b = { size: box.getSize(new Vector3()), center: box.getCenter(new Vector3()), min: box.min.clone() };
    this.bounds.set(name, b);
    return b;
  }

  /**
   * A copy of a model scaled so its footprint fits `fit` world units (or its
   * height is `height`), centred on the origin and standing on y = 0.
   */
  fitted(name: string, fit: { footprint?: number; height?: number; length?: number }, yaw = 0): Object3D | null {
    const inst = this.instance(name);
    const b = this.box(name);
    if (!inst || !b) return null;
    const k = fit.height ? fit.height / b.size.y
      : fit.length ? fit.length / Math.max(b.size.x, b.size.z)
      : fit.footprint! / Math.max(b.size.x, b.size.z);
    inst.scale.multiplyScalar(k);
    inst.position.set(-b.center.x * k, -b.min.y * k, -b.center.z * k);
    const wrap = new Object3D();
    wrap.add(inst);
    wrap.rotation.y = yaw;
    const out = new Object3D();
    out.add(wrap);
    return out;
  }
}
