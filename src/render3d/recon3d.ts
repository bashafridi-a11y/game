import {
  BoxGeometry,
  BufferGeometry,
  CylinderGeometry,
  DoubleSide,
  Group,
  LatheGeometry,
  Mesh,
  MeshStandardMaterial,
  Object3D,
  RingGeometry,
  SphereGeometry,
  TorusGeometry,
  Vector2,
  type Material,
} from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { Assets } from './assets';
import { pbrTex } from './pbr';

/**
 * Recon drones: a four-armed quadcopter with a camera ball (Modern Era) and a
 * silent disc on a ring of light (Nuclear Era). Bow toward +Z like the other
 * procedural craft; parts named `rotor` spin, and the `proc-owner` material is
 * repainted in the owner's colour by the unit builder.
 */
const shell = () => new MeshStandardMaterial({ name: 'proc-shell', color: '#cfd3d4', roughness: 0.45, metalness: 0.15, normalMap: pbrTex('metal_painted_n', false) });
const carbon = () => new MeshStandardMaterial({ name: 'proc-carbon', color: '#2b2f33', roughness: 0.6, metalness: 0.3 });
const owner = () => new MeshStandardMaterial({ name: 'proc-owner', color: '#b0402f', roughness: 0.55 });
const lens = (c = '#0d1a22') => new MeshStandardMaterial({ name: 'proc-lens', color: c, roughness: 0.08, metalness: 0.7 });
const light = (c: string) => new MeshStandardMaterial({ name: 'proc-light', color: c, emissive: c, emissiveIntensity: 1.6 });

/** One mesh per material, so a drone costs only a few draw calls. */
function mesh(g: Object3D, mat: Material, ...parts: BufferGeometry[]): Mesh {
  const m = new Mesh(parts.length > 1 ? mergeGeometries(parts.map((p) => (p.index ? p.toNonIndexed() : p)), false)! : parts[0], mat);
  m.castShadow = true;
  m.receiveShadow = true;
  g.add(m);
  return m;
}

/** A turned shape from its profile, listed top to bottom. */
const lathe = (pts: Array<[number, number]>, seg = 32) => new LatheGeometry(pts.map(([x, y]) => new Vector2(x, y)).reverse(), seg);

function quadcopter(): Group {
  const g = new Group();
  const arm = 0.62;
  const spots = [[1, 1], [1, -1], [-1, 1], [-1, -1]].map(([x, z]) => [x * arm, z * arm] as const);
  // A flattened, tapering hull with a raised avionics hump.
  mesh(g, shell(),
    new SphereGeometry(1, 28, 16).scale(0.3, 0.13, 0.52).translate(0, 0.42, 0.02),
    new SphereGeometry(1, 20, 12).scale(0.17, 0.1, 0.27).translate(0, 0.52, -0.1),
    ...spots.map(([x, z]) => lathe([[0, 0.1], [0.06, 0.1], [0.075, 0.04], [0.075, -0.05], [0.05, -0.09], [0, -0.09]], 16).translate(x, 0.46, z)));
  mesh(g, carbon(),
    ...spots.map(([x, z]) => new BoxGeometry(Math.hypot(x, z), 0.055, 0.085).translate(Math.hypot(x, z) / 2, 0, 0).rotateY(Math.atan2(-z, x)).translate(0, 0.44, 0)),
    // Skids and the gimbal's yoke.
    ...[-1, 1].flatMap((s) => [
      new CylinderGeometry(0.018, 0.018, 0.62, 8).rotateX(Math.PI / 2).translate(s * 0.26, 0.06, 0),
      ...[-0.18, 0.18].map((z) => new CylinderGeometry(0.014, 0.014, 0.32, 6).rotateZ(s * 0.3).translate(s * 0.215, 0.21, z)),
    ]),
    new CylinderGeometry(0.05, 0.08, 0.1, 12).translate(0, 0.29, 0.26),
    new CylinderGeometry(0.009, 0.009, 0.24, 5).translate(0.06, 0.68, -0.24));
  mesh(g, owner(),
    new SphereGeometry(1, 28, 8, 0, Math.PI * 2, 0, 0.62).scale(0.308, 0.134, 0.53).translate(0, 0.421, 0.02),
    ...spots.map(([x, z]) => new CylinderGeometry(0.079, 0.079, 0.03, 16).translate(x, 0.45, z)));
  mesh(g, lens(), new SphereGeometry(0.115, 20, 14).translate(0, 0.19, 0.28));
  mesh(g, light('#9fe8ff'), new SphereGeometry(0.045, 12, 8).translate(0, 0.17, 0.375));
  // Two-bladed propellers with a faint blur disc.
  const blur = new MeshStandardMaterial({ name: 'proc-blur', color: '#9aa4aa', transparent: true, opacity: 0.16, depthWrite: false, side: DoubleSide });
  const blade = carbon();
  for (const [x, z] of spots) {
    const r = new Group();
    r.name = 'rotor';
    r.position.set(x, 0.585, z);
    mesh(r, blade, ...[0, 1].map((i) => new BoxGeometry(0.33, 0.008, 0.045).rotateX(0.22).translate(0.17, 0, 0).rotateY(i * Math.PI)), new CylinderGeometry(0.03, 0.035, 0.05, 10));
    const disc = mesh(r, blur, new RingGeometry(0.05, 0.34, 28).rotateX(-Math.PI / 2));
    disc.castShadow = false;
    g.add(r);
  }
  return g;
}

function disc(): Group {
  const g = new Group();
  mesh(g, shell(),
    lathe([[0, 0.62], [0.2, 0.6], [0.42, 0.52], [0.78, 0.42], [0.82, 0.38], [0.76, 0.34], [0.5, 0.3]], 44),
    // Tail fins.
    ...[-1, 1].map((s) => new BoxGeometry(0.03, 0.2, 0.24).rotateX(-0.35).rotateZ(-s * 0.35).translate(s * 0.4, 0.56, -0.52)));
  mesh(g, carbon(),
    lathe([[0.52, 0.32], [0.44, 0.22], [0.24, 0.18], [0, 0.17]], 32),
    new TorusGeometry(0.6, 0.012, 5, 44).rotateX(Math.PI / 2).translate(0, 0.475, 0));
  mesh(g, owner(), ...[-1, 1].map((s) => new BoxGeometry(0.2, 0.02, 0.62).rotateZ(-s * 0.27).translate(s * 0.58, 0.485, -0.02)));
  mesh(g, lens('#123040'), new SphereGeometry(1, 24, 12).scale(0.2, 0.1, 0.26).translate(0, 0.585, 0.16), new SphereGeometry(0.12, 18, 12).translate(0, 0.19, 0.12));
  mesh(g, light('#7fdcff'), new TorusGeometry(0.4, 0.022, 8, 44).rotateX(Math.PI / 2).translate(0, 0.225, 0), new SphereGeometry(0.03, 8, 6).translate(0, 0.4, 0.82));
  return g;
}

export function registerRecon(assets: Assets): void {
  assets.register('proc/drone', quadcopter());
  assets.register('proc/drone-disc', disc());
}
