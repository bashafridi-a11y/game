import { CanvasTexture, CylinderGeometry, DoubleSide, Group, Mesh, MeshStandardMaterial, PlaneGeometry, Raycaster, SphereGeometry, SRGBColorSpace, Vector3, type Object3D } from 'three';
import type { EntityId, GameState } from '../engine/state';
import type { ModelBuilding } from './models3d';

/** Buildings with soldiers inside. Gatherers taking shelter raise no flag. */
export function mannedBuildings(s: GameState): Set<EntityId> {
  const out = new Set<EntityId>();
  for (const [id, b] of Object.entries(s.c.inside)) if (!s.c.worker[Number(id)]) out.add(b);
  return out;
}

const POLE = 1.25;
const W = 0.86;
const H = 0.54;
/** The pole goes this far into the roof, so that it never floats over a slope. */
const SUNK = 0.15;
const HOIST_S = 0.7;

const poleGeo = new CylinderGeometry(0.016, 0.024, POLE + SUNK, 8);
poleGeo.translate(0, (POLE - SUNK) / 2, 0);
const knobGeo = new SphereGeometry(0.045, 10, 8);
/** One cloth for every flag: they all fly in the same wind, and it is waved once a frame. */
const clothGeo = new PlaneGeometry(W, H, 18, 4);
clothGeo.translate(W / 2, 0, 0);
const rest = Float32Array.from(clothGeo.attributes.position.array);
const poleMat = new MeshStandardMaterial({ color: '#4a3524', roughness: 0.7 });
const knobMat = new MeshStandardMaterial({ color: '#e3b84a', roughness: 0.35, metalness: 0.7 });
const cloths = new Map<string, MeshStandardMaterial>();

/** The owner's colour with a gold hem and crossed swords, swallow-tailed. */
function clothMaterial(color: string): MeshStandardMaterial {
  const known = cloths.get(color);
  if (known) return known;
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 160;
  const g = c.getContext('2d')!;
  const outline = (m: number) => {
    g.beginPath();
    g.moveTo(m, m);
    g.lineTo(256 - m * 2, m);
    g.lineTo(204 - m, 80);
    g.lineTo(256 - m * 2, 160 - m);
    g.lineTo(m, 160 - m);
    g.closePath();
  };
  outline(1);
  g.fillStyle = '#1c1108';
  g.fill();
  outline(7);
  g.fillStyle = color;
  g.fill();
  g.lineWidth = 9;
  g.strokeStyle = '#f0c95a';
  outline(13);
  g.stroke();
  for (const side of [-1, 1]) {
    g.save();
    g.translate(100, 82);
    g.rotate(side * 0.78);
    for (const [ink, grow] of [['#1c1108', 4], ['#fff3cf', 0]] as const) {
      g.fillStyle = ink;
      g.beginPath();
      g.moveTo(-6 - grow, 24);
      g.lineTo(-6 - grow, -44);
      g.lineTo(0, -58 - grow * 1.5);
      g.lineTo(6 + grow, -44);
      g.lineTo(6 + grow, 24);
      g.closePath();
      g.fill();
      g.fillRect(-19 - grow, 22 - grow, 38 + grow * 2, 8 + grow * 2);
      g.fillRect(-4 - grow, 28, 8 + grow * 2, 20 + grow);
    }
    g.restore();
  }
  const map = new CanvasTexture(c);
  map.colorSpace = SRGBColorSpace;
  map.anisotropy = 8;
  const mat = new MeshStandardMaterial({ map, emissive: '#ffffff', emissiveMap: map, emissiveIntensity: 0.22, alphaTest: 0.5, side: DoubleSide, roughness: 0.85 });
  cloths.set(color, mat);
  return mat;
}

/** Ripple the shared cloth. Call once a frame while any flag flies. */
export function waveFlags(t: number): void {
  const p = clothGeo.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const u = rest[i * 3] / W;
    const y = rest[i * 3 + 1];
    p.setXYZ(i, rest[i * 3] * (1 - 0.05 * u), y - u * u * 0.05 + Math.sin(u * 5 - t * 5.2) * 0.022 * u, Math.sin(u * 7 - t * 5.2 + y) * 0.085 * u);
  }
  p.needsUpdate = true;
  clothGeo.computeVertexNormals();
}

/** The highest standing place on a building (its own space), leaning to the back, clear of a swinging gun. */
function perch(obj: Object3D, mb: ModelBuilding, size: number): Vector3 {
  obj.updateMatrixWorld(true);
  const ray = new Raycaster();
  const from = new Vector3();
  const down = new Vector3(0, -1, 0);
  const parts = mb.model.children.includes(mb.turret!) ? mb.model.children.filter((c) => c !== mb.turret) : [mb.model];
  let best = new Vector3(0, mb.height * 0.8, 0);
  let top = -Infinity;
  for (let i = -3; i <= 3; i++) {
    for (let j = -3; j <= 3; j++) {
      const [x, z] = [(i / 3) * size * 0.36, (j / 3) * size * 0.36];
      if (mb.turret && Math.hypot(x, z) < size * 0.3) continue;
      ray.set(from.set(x, mb.height + 5, z).add(obj.position), down);
      const hit = ray.intersectObjects(parts, true)[0];
      if (!hit) continue;
      const y = hit.point.y - obj.position.y;
      const score = y - (x + z) * 0.08;
      if (score > top) {
        top = score;
        best = new Vector3(x, y, z);
      }
    }
  }
  return best;
}

/** The flag over a building that soldiers hold: hoisted as they go in, gone when the last one leaves. */
export class GarrisonFlag {
  readonly root = new Group();
  private readonly cloth: Mesh;
  private up = 0;

  constructor(obj: Object3D, mb: ModelBuilding | undefined, height: number, size: number, color: string) {
    if (mb) this.root.position.copy(perch(obj, mb, size));
    else this.root.position.y = height;
    const pole = new Mesh(poleGeo, poleMat);
    const knob = new Mesh(knobGeo, knobMat);
    knob.position.y = POLE + 0.03;
    this.cloth = new Mesh(clothGeo, clothMaterial(color));
    // Square to the camera, near enough, so that the swords always read.
    this.cloth.rotation.y = 0.65;
    for (const m of [pole, this.cloth]) m.castShadow = true;
    this.root.add(pole, knob, this.cloth);
    this.root.name = 'garrison-flag';
    obj.add(this.root);
  }

  /** `zoom`: zoomed far out, the flag keeps a readable size on screen. */
  update(manned: boolean, dt: number, zoom: number): void {
    this.root.visible = manned;
    this.up = manned ? Math.min(1, this.up + dt / HOIST_S) : 0;
    const ease = 1 - (1 - this.up) ** 3;
    this.cloth.position.y = H / 2 + 0.05 + (POLE - H - 0.07) * ease;
    this.root.scale.setScalar(Math.max(1, 1.1 / zoom));
  }
}
