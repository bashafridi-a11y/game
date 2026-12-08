import {
  BoxGeometry, BufferGeometry, CanvasTexture, Color, ConeGeometry, CylinderGeometry, DoubleSide, Float32BufferAttribute, Group,
  Mesh, MeshStandardMaterial, Quaternion, SphereGeometry, SRGBColorSpace, TorusGeometry, Vector3, type Material, type Object3D,
} from 'three';
import { pbrTex } from './pbr';

/**
 * Procedural war gear: horse tack and barding, and soldiers' kit (cloaks, plumes, quivers,
 * scabbards, pauldrons, packs). Everything is built in the model's own rest-pose metres and then
 * re-parented onto bones with `attach`, so it rides along with the animation.
 */

export type Tack = 'blanket' | 'saddle' | 'barded' | 'shabraque';

export interface Kit {
  cloak?: boolean;
  plume?: boolean;
  quiver?: boolean;
  scabbard?: boolean;
  pauldrons?: boolean;
  pack?: boolean;
}

const GOLD = '#c9a44a';

let shared: Record<'leather' | 'darkLeather' | 'steel' | 'brass' | 'rope' | 'fur' | 'wood' | 'iron', MeshStandardMaterial> | null = null;
function M() {
  if (shared) return shared;
  const metalN = pbrTex('metal_worn_n', false);
  shared = {
    leather: new MeshStandardMaterial({ color: '#5a3820', roughness: 0.62, normalMap: pbrTex('plaster_n', false) }),
    darkLeather: new MeshStandardMaterial({ color: '#2e1d12', roughness: 0.6 }),
    steel: new MeshStandardMaterial({ color: '#c3c7cc', metalness: 0.95, roughness: 0.28, normalMap: metalN, side: DoubleSide }),
    brass: new MeshStandardMaterial({ color: '#c39a45', metalness: 0.9, roughness: 0.3 }),
    rope: new MeshStandardMaterial({ color: '#8d7650', roughness: 0.95 }),
    fur: new MeshStandardMaterial({ color: '#6e5238', roughness: 1, side: DoubleSide }),
    wood: new MeshStandardMaterial({ map: pbrTex('wood_dark_c'), roughness: 0.8 }),
    iron: new MeshStandardMaterial({ color: '#3a3c40', metalness: 0.8, roughness: 0.45 }),
  };
  shared.leather.normalScale.set(0.3, 0.3);
  return shared;
}

// --- Cloth textures (heraldic caparisons, trimmed saddle cloths, woven blankets) ---

const texCache = new Map<string, CanvasTexture>();
function clothTexture(kind: 'heraldic' | 'trim' | 'woven' | 'cloak', team: string): CanvasTexture {
  const key = `${kind}|${team}`;
  const hit = texCache.get(key);
  if (hit) return hit;
  const W = 256;
  const c = document.createElement('canvas');
  c.width = W;
  c.height = W;
  const g = c.getContext('2d')!;
  const base = new Color(team).lerp(new Color('#3a3530'), 0.25);
  const css = (col: Color) => `#${col.getHexString()}`;
  const light = base.clone().lerp(new Color('#ffffff'), 0.55);
  const dark = base.clone().multiplyScalar(0.55);
  if (kind === 'heraldic') {
    // Team-colour field with faint vertical pleats, a gold hem all round and a roundel on each flank.
    g.fillStyle = css(base);
    g.fillRect(0, 0, W, W);
    for (let x = 0; x < W; x += 16) {
      g.fillStyle = 'rgba(0,0,0,0.08)';
      g.fillRect(x, 0, 6, W);
    }
    g.strokeStyle = GOLD;
    g.lineWidth = 10;
    g.strokeRect(5, 5, W - 10, W - 10);
    g.strokeStyle = css(dark);
    g.lineWidth = 3;
    g.strokeRect(13, 13, W - 26, W - 26);
    for (const x of [W * 0.2, W * 0.8]) {
      g.fillStyle = css(light);
      g.beginPath();
      g.arc(x, W / 2, W * 0.08, 0, Math.PI * 2);
      g.fill();
      g.strokeStyle = GOLD;
      g.lineWidth = 4;
      g.stroke();
      g.fillStyle = css(dark);
      g.beginPath();
      g.moveTo(x, W / 2 - W * 0.05);
      g.lineTo(x + W * 0.04, W / 2 + W * 0.035);
      g.lineTo(x - W * 0.04, W / 2 + W * 0.035);
      g.fill();
    }
  } else if (kind === 'trim') {
    g.fillStyle = css(base.clone().multiplyScalar(0.8));
    g.fillRect(0, 0, W, W);
    g.fillStyle = GOLD;
    g.fillRect(0, W - 22, W, 10);
    g.fillRect(0, W - 34, W, 4);
    g.fillRect(0, 0, 8, W);
    g.fillRect(W - 8, 0, 8, W);
  } else if (kind === 'woven') {
    const earth = ['#7a5a3a', '#a08060', '#5c4430', '#8c6c48'];
    for (let y = 0; y < W; y += 16) {
      g.fillStyle = earth[(y / 16) % earth.length];
      g.fillRect(0, y, W, 16);
    }
    g.fillStyle = css(base);
    g.fillRect(0, W * 0.4, W, 20);
    g.fillRect(0, W * 0.75, W, 10);
  } else {
    g.fillStyle = css(base.clone().multiplyScalar(0.7));
    g.fillRect(0, 0, W, W);
    g.fillStyle = css(dark);
    g.fillRect(0, W - 14, W, 14);
  }
  // Weave noise so the cloth does not read as flat paint.
  const img = g.getImageData(0, 0, W, W);
  for (let i = 0; i < img.data.length; i += 4) {
    const n = ((i / 4) % 2 === ((i / 4 / W) | 0) % 2 ? 1 : 0.9) * (0.9 + Math.random() * 0.12);
    img.data[i] *= n;
    img.data[i + 1] *= n;
    img.data[i + 2] *= n;
  }
  g.putImageData(img, 0, 0);
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  t.anisotropy = 4;
  texCache.set(key, t);
  return t;
}

const clothMats = new Map<string, MeshStandardMaterial>();
function clothMat(kind: 'heraldic' | 'trim' | 'woven' | 'cloak', team: string): MeshStandardMaterial {
  const key = `${kind}|${team}`;
  let m = clothMats.get(key);
  if (!m) {
    m = new MeshStandardMaterial({ map: clothTexture(kind, team), roughness: 0.9, side: DoubleSide, normalMap: pbrTex('plaster_n', false) });
    m.normalScale.set(0.5, 0.5);
    clothMats.set(key, m);
  }
  return m;
}

const plumeMats = new Map<string, MeshStandardMaterial>();
function plumeMat(team: string): MeshStandardMaterial {
  let m = plumeMats.get(team);
  if (!m) plumeMats.set(team, (m = new MeshStandardMaterial({ color: new Color(team).lerp(new Color('#ffffff'), 0.15), roughness: 1 })));
  return m;
}

// --- Geometry helpers ---

/** A sheet extruded along +Z from z0 to z1 through a cross-section profile in XY (u along the profile, v along Z). */
function drape(profile: Array<[number, number]>, z0: number, z1: number, segZ = 4, taper = 0): BufferGeometry {
  const pos: number[] = [];
  const uv: number[] = [];
  const index: number[] = [];
  let total = 0;
  const acc = [0];
  for (let i = 1; i < profile.length; i++) {
    total += Math.hypot(profile[i][0] - profile[i - 1][0], profile[i][1] - profile[i - 1][1]);
    acc.push(total);
  }
  for (let j = 0; j <= segZ; j++) {
    const t = j / segZ;
    const z = z0 + (z1 - z0) * t;
    const k = 1 - taper * t;
    for (let i = 0; i < profile.length; i++) {
      pos.push(profile[i][0] * k, profile[i][1], z);
      uv.push(acc[i] / total, t);
    }
  }
  const n = profile.length;
  for (let j = 0; j < segZ; j++) {
    for (let i = 0; i < n - 1; i++) {
      const a = j * n + i;
      index.push(a, a + n, a + 1, a + 1, a + n, a + n + 1);
    }
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new Float32BufferAttribute(uv, 2));
  g.setIndex(index);
  g.computeVertexNormals();
  return g;
}

/** Inverted-U profile: an elliptical arc over the top from one side to the other, with straight skirts. */
function arch(cx: number, cy: number, rx: number, ry: number, skirtTo: number, steps = 14, from = Math.PI, to = 0): Array<[number, number]> {
  const pts: Array<[number, number]> = [];
  if (skirtTo < cy) pts.push([cx - rx * 1.03, skirtTo]);
  for (let i = 0; i <= steps; i++) {
    const a = from + (to - from) * (i / steps);
    pts.push([cx + Math.cos(a) * rx, cy + Math.sin(a) * ry]);
  }
  if (skirtTo < cy) pts.push([cx + rx * 1.03, skirtTo]);
  return pts;
}

function mesh(g: BufferGeometry, m: Material): Mesh {
  const o = new Mesh(g, m);
  o.castShadow = true;
  o.receiveShadow = true;
  return o;
}

/** A rod (strap, rein, pole) between two points. */
function rod(a: Vector3, b: Vector3, r: number, m: Material): Mesh {
  const d = b.clone().sub(a);
  const o = mesh(new CylinderGeometry(r, r, d.length(), 5), m);
  o.position.copy(a).add(b).multiplyScalar(0.5);
  o.quaternion.setFromUnitVectors(new Vector3(0, 1, 0), d.normalize());
  return o;
}

/** A ring around an axis direction at a point (noseband, browband). */
function ring(at: Vector3, axis: Vector3, r: number, tube: number, m: Material): Mesh {
  const o = mesh(new TorusGeometry(r, tube, 5, 16), m);
  o.position.copy(at);
  o.quaternion.setFromUnitVectors(new Vector3(0, 0, 1), axis.clone().normalize());
  return o;
}

/** Open half-tube shell along a direction (chanfron, crinet plates, peytral). */
function shell(at: Vector3, dir: Vector3, r: number, len: number, arc: number, m: Material, up = new Vector3(0, 1, 0)): Mesh {
  const g = new CylinderGeometry(r, r * 0.92, len, 14, 1, true, -arc / 2, arc);
  // Cylinder axis is +Y and its open side faces -Z; turn it so the axis runs along `dir` and the shell covers `up`.
  const o = mesh(g, m);
  const q1 = new Quaternion().setFromUnitVectors(new Vector3(0, 1, 0), dir.clone().normalize());
  const zAfter = new Vector3(0, 0, 1).applyQuaternion(q1);
  const upProj = up.clone().sub(dir.clone().normalize().multiplyScalar(up.dot(dir.clone().normalize()))).normalize();
  const ang = Math.atan2(zAfter.clone().cross(upProj).dot(dir.clone().normalize()), zAfter.dot(upProj));
  const q2 = new Quaternion().setFromAxisAngle(dir.clone().normalize(), ang);
  o.quaternion.copy(q2.multiply(q1));
  o.position.copy(at);
  return o;
}

// --- Horse tack ---

/**
 * Builds tack for the realistic horse rig (metres, facing +Z, `mount_*` bones) and attaches each
 * piece to the bone it moves with. `inst` is the horse's scene root in rest pose.
 */
export function dressHorse(inst: Object3D, tack: Tack, team: string, era: number): void {
  const m = M();
  const body: Object3D[] = [];
  const neck: Object3D[] = [];
  const head: Object3D[] = [];
  const BACK_Y = 1.5;

  // Head axis: poll to muzzle.
  const poll = new Vector3(0, 1.8, 0.88);
  const muzzle = new Vector3(0, 1.47, 1.2);
  const headDir = muzzle.clone().sub(poll).normalize();
  const along = (t: number) => poll.clone().lerp(muzzle, t);
  const strap = tack === 'blanket' ? m.rope : m.darkLeather;

  // Bridle: browband, noseband, cheek straps, bit rings.
  head.push(ring(along(0.12), headDir, 0.1, 0.012, strap), ring(along(0.72), headDir, 0.085, 0.012, strap));
  for (const sx of [-1, 1]) {
    head.push(rod(along(0.1).add(new Vector3(sx * 0.095, 0, 0)), along(0.85).add(new Vector3(sx * 0.07, -0.02, 0)), 0.009, strap));
    if (tack !== 'blanket') head.push(ring(along(0.9).add(new Vector3(sx * 0.075, -0.03, 0)), new Vector3(1, 0, 0), 0.025, 0.006, m.steel));
  }
  // Reins from the bit back to the withers.
  for (const sx of [-1, 1]) {
    neck.push(rod(along(0.9).add(new Vector3(sx * 0.075, -0.03, 0)), new Vector3(sx * 0.12, 1.62, 0.18), 0.008, strap));
  }

  if (tack === 'blanket') {
    body.push(mesh(drape(arch(0, 1.2, 0.33, 0.33, 1.08), -0.5, 0.1, 3), clothMat('woven', team)));
  } else {
    // Saddle cloth or full caparison under the saddle.
    if (tack === 'saddle') body.push(mesh(drape(arch(0, 1.2, 0.33, 0.33, 1.0), -0.55, 0.18, 3), clothMat('trim', team)));
    if (tack === 'shabraque') {
      body.push(mesh(drape(arch(0, 1.2, 0.335, 0.335, 0.92), -0.78, 0.22, 4), clothMat('trim', team)));
      // Rolled cloak behind the saddle and a carbine in its holster.
      const roll = mesh(new CylinderGeometry(0.07, 0.07, 0.5, 10), clothMat('cloak', team));
      roll.rotation.z = Math.PI / 2;
      roll.position.set(0, BACK_Y + 0.09, -0.52);
      body.push(roll);
      body.push(rod(new Vector3(0.36, 1.12, 0.12), new Vector3(0.38, 1.45, -0.45), 0.03, m.darkLeather));
      body.push(rod(new Vector3(0.38, 1.45, -0.45), new Vector3(0.39, 1.55, -0.6), 0.015, m.wood));
    }
    if (tack === 'barded') {
      // Caparison: heraldic cloth over back and sides down to the knees, front panel over the chest.
      body.push(mesh(drape(arch(0, 1.2, 0.35, 0.33, 0.72, 16), -0.95, 0.28, 5), clothMat('heraldic', team)));
      const rump = mesh(new CylinderGeometry(0.35, 0.37, 0.62, 14, 1, true, Math.PI / 2, Math.PI), clothMat('heraldic', team));
      rump.position.set(0, 1.08, -0.95);
      body.push(rump);
      const chest = mesh(new CylinderGeometry(0.36, 0.38, 0.56, 16, 1, true, -Math.PI / 2, Math.PI), clothMat('heraldic', team));
      chest.position.set(0, 1.0, 0.28);
      body.push(chest);
      // Peytral: steel breastplate over the chest cloth.
      const pey = mesh(new CylinderGeometry(0.38, 0.38, 0.3, 16, 1, true, -Math.PI / 2.6, Math.PI / 1.3), m.steel);
      pey.position.set(0, 1.22, 0.3);
      body.push(pey);
      // Crinet: overlapping plates down the crest of the neck.
      const withers = new Vector3(0, 1.62, 0.36);
      const nape = new Vector3(0, 1.9, 0.78);
      const nd = nape.clone().sub(withers);
      for (let i = 0; i < 5; i++) {
        const p = withers.clone().addScaledVector(nd, (i + 0.5) / 5);
        neck.push(shell(p, nd, 0.15 - i * 0.012, nd.length() / 5 + 0.03, Math.PI * 0.9, m.steel));
      }
      // Chanfron: plate down the face with a spike and a plume between the ears.
      head.push(shell(along(0.45), headDir, 0.105, 0.44, Math.PI * 0.95, m.steel, new Vector3(0, 0.6, 1)));
      const spike = mesh(new ConeGeometry(0.02, 0.14, 6), m.steel);
      spike.position.copy(along(0.25)).add(new Vector3(0, 0.07, 0.07));
      spike.quaternion.setFromUnitVectors(new Vector3(0, 1, 0), new Vector3(0, 0.5, 1).normalize());
      head.push(spike);
      const plume = mesh(new SphereGeometry(0.07, 8, 6), plumeMat(team));
      plume.scale.set(0.8, 1.6, 0.8);
      plume.position.copy(poll).add(new Vector3(0, 0.16, -0.04));
      head.push(plume);
    }
    // Saddle: seat, pommel, cantle (high on a war saddle), girth, stirrups.
    const war = tack === 'barded';
    body.push(mesh(drape(arch(0, BACK_Y - 0.27, 0.26, 0.31, BACK_Y - 0.16, 10), -0.38, 0.12, 2), m.leather));
    const pommel = mesh(new TorusGeometry(0.1, 0.035, 6, 10, Math.PI), m.leather);
    pommel.position.set(0, BACK_Y + 0.03, 0.12);
    body.push(pommel);
    const cantle = mesh(new CylinderGeometry(0.16, 0.16, war ? 0.2 : 0.09, 12, 1, true, Math.PI / 2, Math.PI), m.leather);
    cantle.position.set(0, BACK_Y + (war ? 0.1 : 0.05), -0.34);
    body.push(cantle);
    body.push(mesh(drape(arch(0, 1.2, 0.345, 0.36, 0.92, 16, Math.PI * 1.25, -Math.PI * 0.25), 0.0, 0.07, 1), m.darkLeather));
    for (const sx of [-1, 1]) {
      body.push(rod(new Vector3(sx * 0.3, BACK_Y - 0.05, -0.06), new Vector3(sx * 0.37, 1.0, -0.04), 0.012, m.darkLeather));
      const st = mesh(new TorusGeometry(0.05, 0.01, 5, 10), war || era >= 4 ? m.steel : m.iron);
      st.position.set(sx * 0.37, 0.96, -0.04);
      body.push(st);
    }
    // Breast collar for the lighter saddles.
    if (!war) {
      const collar = mesh(new TorusGeometry(0.33, 0.018, 5, 16, Math.PI), strap);
      collar.rotation.x = Math.PI / 2;
      collar.position.set(0, 1.2, 0.2);
      body.push(collar);
    }
  }

  inst.updateMatrixWorld(true);
  const bone = (n: string) => inst.getObjectByName(n) ?? inst;
  const put = (list: Object3D[], b: string) => {
    const target = bone(b);
    for (const o of list) {
      inst.add(o);
      o.updateMatrixWorld(true);
      target.attach(o);
    }
  };
  put(body, 'mount_back');
  put(neck, 'mount_neck');
  put(head, 'mount_head');
}

// --- Soldiers' kit (mannequin rest pose: T-pose, metres, +Z forward) ---

export function dressSoldier(inst: Object3D, kit: Kit, team: string): void {
  const m = M();
  const parts: Array<[Object3D, string]> = [];
  if (kit.cloak) {
    // A cape from the shoulders to the knees, falling behind the back.
    // Hung from the middle of the back so a twisting torso does not swing it far out.
    const g = new CylinderGeometry(0.19, 0.29, 0.78, 14, 4, true, Math.PI * 0.6, Math.PI * 0.8);
    const c = mesh(g, clothMat('cloak', team));
    c.position.set(0, 1.1, -0.05);
    parts.push([c, 'spine_02']);
    const clasp = mesh(new SphereGeometry(0.022, 8, 6), m.brass);
    clasp.position.set(0.13, 1.44, 0.07);
    parts.push([clasp, 'spine_03']);
  }
  if (kit.plume) {
    const p = mesh(new SphereGeometry(0.05, 8, 6), plumeMat(team));
    p.scale.set(0.7, 1.5, 1.8);
    p.position.set(0, 1.92, -0.02);
    parts.push([p, 'Head']);
  }
  if (kit.quiver) {
    const q = new Group();
    q.add(mesh(new CylinderGeometry(0.055, 0.045, 0.55, 10, 1, true), m.leather));
    for (let i = 0; i < 6; i++) {
      const a = mesh(new CylinderGeometry(0.004, 0.004, 0.62, 4), m.wood);
      a.position.set(Math.cos(i) * 0.025, 0.08, Math.sin(i) * 0.025);
      const f = mesh(new BoxGeometry(0.03, 0.07, 0.002), plumeMat(team));
      f.position.set(a.position.x, 0.36, a.position.z);
      q.add(a, f);
    }
    q.position.set(0.1, 1.28, -0.17);
    q.rotation.z = -0.35;
    parts.push([q, 'spine_03']);
    parts.push([rod(new Vector3(0.17, 1.45, 0.08), new Vector3(-0.14, 1.0, 0.1), 0.012, m.darkLeather), 'spine_03']);
  }
  if (kit.scabbard) {
    const s = mesh(new BoxGeometry(0.05, 0.8, 0.025), m.darkLeather);
    s.position.set(0.17, 0.62, -0.02);
    s.rotation.x = 0.35;
    const tip = mesh(new BoxGeometry(0.055, 0.06, 0.03), m.brass);
    tip.position.set(0.17, 0.25, -0.16);
    parts.push([s, 'pelvis'], [tip, 'pelvis']);
  }
  if (kit.pauldrons) {
    for (const sx of [-1, 1]) {
      const p = mesh(new SphereGeometry(0.1, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2), m.steel);
      p.scale.set(1.15, 0.8, 1.05);
      p.position.set(sx * 0.2, 1.43, -0.04);
      p.rotation.z = -sx * 0.5;
      parts.push([p, sx > 0 ? 'upperarm_l' : 'upperarm_r']);
    }
  }
  if (kit.pack) {
    const olive = new MeshStandardMaterial({ color: '#4c5136', roughness: 0.9 });
    const b = mesh(new BoxGeometry(0.3, 0.38, 0.16), olive);
    b.position.set(0, 1.22, -0.2);
    const roll = mesh(new CylinderGeometry(0.06, 0.06, 0.34, 8), olive);
    roll.rotation.z = Math.PI / 2;
    roll.position.set(0, 1.45, -0.2);
    parts.push([b, 'spine_03'], [roll, 'spine_03']);
    for (const sx of [-1, 1]) {
      const pouch = mesh(new BoxGeometry(0.08, 0.09, 0.06), olive);
      pouch.position.set(sx * 0.1, 0.98, 0.13);
      parts.push([pouch, 'pelvis']);
    }
  }
  if (!parts.length) return;
  inst.updateMatrixWorld(true);
  for (const [o, b] of parts) {
    const target = inst.getObjectByName(b) ?? inst;
    inst.add(o);
    o.updateMatrixWorld(true);
    target.attach(o);
  }
}

/** A cavalry lance (≈3.2 m) with a vamplate and a team pennant, along +Y from the grip. */
export function makeLance(team: string): Object3D {
  const m = M();
  const g = new Group();
  const shaft = mesh(new CylinderGeometry(0.02, 0.03, 3.2, 8), m.wood);
  shaft.position.y = 1.0;
  const tip = mesh(new ConeGeometry(0.028, 0.25, 6), m.steel);
  tip.position.y = 2.7;
  const vamp = mesh(new ConeGeometry(0.1, 0.18, 12, 1, true), m.steel);
  vamp.position.y = 0.14;
  vamp.rotation.x = Math.PI;
  const flag = mesh(new BufferGeometry().setFromPoints([new Vector3(0, 2.5, 0), new Vector3(0, 2.25, 0), new Vector3(0, 2.38, 0.42)]), clothMat('cloak', team));
  flag.geometry.computeVertexNormals();
  g.add(shaft, tip, vamp, flag);
  return g;
}

/** A curved cavalry sabre with a brass guard, along +Y from the grip. */
export function makeSabre(): Object3D {
  const m = M();
  const g = new Group();
  // Blade: short segments bending gently back along a curve.
  let p = new Vector3(0, 0.08, 0);
  for (let i = 0; i < 7; i++) {
    const a = 0.03 + i * 0.035;
    const q = p.clone().add(new Vector3(0, Math.cos(a), -Math.sin(a)).multiplyScalar(0.12));
    const seg = mesh(new BoxGeometry(0.006, 0.125, 0.034 - i * 0.002), m.steel);
    seg.position.copy(p).add(q).multiplyScalar(0.5);
    seg.rotation.x = -a;
    g.add(seg);
    p = q;
  }
  const grip = mesh(new CylinderGeometry(0.016, 0.016, 0.13, 6), m.darkLeather);
  grip.position.y = -0.02;
  const guard = mesh(new TorusGeometry(0.05, 0.006, 4, 10, Math.PI), m.brass);
  guard.position.set(0, 0.0, 0.03);
  guard.rotation.y = Math.PI / 2;
  g.add(grip, guard);
  return g;
}

// --- Ornaments for the sculpted rider rigs (metres, rider faces +Z, shield on the left arm) ---

const emblemCache = new Map<string, CanvasTexture>();
function emblemTexture(team: string): CanvasTexture {
  let t = emblemCache.get(team);
  if (t) return t;
  const W = 256;
  const c = document.createElement('canvas');
  c.width = W;
  c.height = W;
  const g = c.getContext('2d')!;
  // Kite-shaped field in team colour, gold border, a pale chevron and a gold sun.
  const kite = () => {
    g.beginPath();
    g.moveTo(W * 0.12, W * 0.08);
    g.lineTo(W * 0.88, W * 0.08);
    g.quadraticCurveTo(W * 0.9, W * 0.6, W * 0.5, W * 0.97);
    g.quadraticCurveTo(W * 0.1, W * 0.6, W * 0.12, W * 0.08);
    g.closePath();
  };
  kite();
  g.fillStyle = `#${new Color(team).getHexString()}`;
  g.fill();
  g.save();
  kite();
  g.clip();
  g.fillStyle = 'rgba(255,255,255,0.75)';
  g.beginPath();
  g.moveTo(W * 0.1, W * 0.62);
  g.lineTo(W * 0.5, W * 0.36);
  g.lineTo(W * 0.9, W * 0.62);
  g.lineTo(W * 0.9, W * 0.74);
  g.lineTo(W * 0.5, W * 0.48);
  g.lineTo(W * 0.1, W * 0.74);
  g.fill();
  g.restore();
  g.fillStyle = GOLD;
  g.beginPath();
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    const r = i % 2 ? W * 0.07 : W * 0.13;
    g.lineTo(W * 0.5 + Math.cos(a) * r, W * 0.22 + Math.sin(a) * r);
  }
  g.fill();
  kite();
  g.strokeStyle = GOLD;
  g.lineWidth = 12;
  g.stroke();
  t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  emblemCache.set(team, t);
  return t;
}

/** Crest and plume on the helmet, emblem on the shield, for the rigged knights. */
export function adornRider(inst: Object3D, team: string): void {
  const m = M();
  const head: Object3D[] = [];
  const arm: Object3D[] = [];
  const crest = mesh(new BoxGeometry(0.025, 0.05, 0.24), m.brass);
  crest.position.set(-0.01, 2.545, -0.08);
  head.push(crest);
  // Plume: a sweep of feathers in the team colour, tipped pale, falling back over the shoulders.
  const pale = new MeshStandardMaterial({ color: '#f2efe6', roughness: 1 });
  for (let i = 0; i < 9; i++) {
    const t = i / 8;
    const f = mesh(new SphereGeometry(0.045, 8, 6), i % 3 === 2 ? pale : plumeMat(team));
    f.scale.set(0.45, 0.5, 2.2);
    f.position.set(-0.01 + (i % 2 ? 0.02 : -0.02), 2.6 + Math.sin(t * 2.4) * 0.05 - t * t * 0.15, -0.03 - t * 0.4);
    f.rotation.x = -0.2 - t * 0.8;
    head.push(f);
  }
  const emblem = new Mesh(new BufferGeometry(), new MeshStandardMaterial({ map: emblemTexture(team), transparent: true, alphaTest: 0.4, roughness: 0.5, metalness: 0.2, side: DoubleSide }));
  const geo = new BoxGeometry(0.001, 0.46, 0.34);
  emblem.geometry = geo;
  emblem.position.set(0.515, 1.76, 0.04);
  arm.push(emblem);
  inst.updateMatrixWorld(true);
  const put = (list: Object3D[], b: string) => {
    const target = inst.getObjectByName(b) ?? inst;
    for (const o of list) {
      inst.add(o);
      o.updateMatrixWorld(true);
      target.attach(o);
    }
  };
  put(head, 'head');
  put(arm, 'forearm.L');
}
