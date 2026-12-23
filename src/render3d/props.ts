import {
  BoxGeometry, CanvasTexture, CatmullRomCurve3, ConeGeometry, CylinderGeometry, DoubleSide, ExtrudeGeometry, Group, Mesh, MeshStandardMaterial, RepeatWrapping,
  Shape, ShapeGeometry, SphereGeometry, SRGBColorSpace, TorusGeometry, TubeGeometry, Vector3, type BufferGeometry, type Material, type Object3D,
} from 'three';
import { pbrTex } from './pbr';

/**
 * Hand-held props (weapons, tools, shields) built as small PBR meshes in metres. Everything is
 * oriented along +Y from the grip point, with blades, bow limbs and shield faces toward +Z, so
 * folk.ts and models3d.ts can aim them with one direction.
 */
export type Weapon =
  | 'club' | 'spear' | 'pike' | 'harpoon' | 'greataxe' | 'sword' | 'crossbow' | 'staff' | 'wrench' | 'sling' | 'bomb'
  // Arms of the nations (nations3d.ts).
  | 'gladius' | 'pilum' | 'saif' | 'kilij' | 'khopesh' | 'mace' | 'gurz' | 'waraxe' | 'trident' | 'halberd' | 'daggeraxe' | 'glaive' | 'firelance' | 'repeater';
export type Tool = 'axe' | 'pick' | 'hammer' | 'basket' | 'hoe';
export type Offhand = 'shield_round' | 'shield_kite' | 'bow' | 'scutum' | 'wickershield' | 'kalkan' | 'compbow';

// --- Props: weapons, tools, helmets (metres, built along +Y from the grip) ---

let wickerTex: CanvasTexture | null = null;
/** Basket weave: alternating over-and-under strands. */
export function wickerTexture(): CanvasTexture {
  if (wickerTex) return wickerTex;
  const W = 128, n = 8, q = W / n;
  const c = document.createElement('canvas');
  c.width = c.height = W;
  const g = c.getContext('2d')!;
  g.fillStyle = '#5b3f20';
  g.fillRect(0, 0, W, W);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const over = (x + y) % 2 === 0;
    const l = g.createLinearGradient(x * q, y * q, over ? x * q : x * q + q, over ? y * q + q : y * q);
    l.addColorStop(0, '#8d6433');
    l.addColorStop(0.5, over ? '#d6a864' : '#bd8c4c');
    l.addColorStop(1, '#8d6433');
    g.fillStyle = l;
    if (over) g.fillRect(x * q, y * q + 1.5, q, q - 3);
    else g.fillRect(x * q + 2.5, y * q, q - 5, q);
  }
  wickerTex = new CanvasTexture(c);
  wickerTex.colorSpace = SRGBColorSpace;
  wickerTex.wrapS = wickerTex.wrapT = RepeatWrapping;
  wickerTex.repeat.set(4, 1.5);
  return wickerTex;
}

let propMats: Record<'steel' | 'dark' | 'wood' | 'leather' | 'brass' | 'black' | 'cloth' | 'stone' | 'leaf' | 'berry' | 'wicker', MeshStandardMaterial> | null = null;
function mats() {
  if (propMats) return propMats;
  const metalN = pbrTex('metal_worn_n', false);
  propMats = {
    steel: new MeshStandardMaterial({ color: '#dfe3e8', metalness: 0.7, roughness: 0.46, normalMap: metalN }),
    dark: new MeshStandardMaterial({ color: '#5a5d62', metalness: 0.55, roughness: 0.55, normalMap: metalN }),
    wood: new MeshStandardMaterial({ map: pbrTex('wood_dark_c'), normalMap: pbrTex('wood_dark_n', false), roughness: 0.8 }),
    leather: new MeshStandardMaterial({ color: '#4a3020', roughness: 0.75 }),
    brass: new MeshStandardMaterial({ color: '#d9a640', metalness: 0.7, roughness: 0.38 }),
    black: new MeshStandardMaterial({ color: '#1d1f22', metalness: 0.5, roughness: 0.5 }),
    cloth: new MeshStandardMaterial({ color: '#c9b68c', roughness: 0.95 }),
    stone: new MeshStandardMaterial({ color: '#8f8b84', roughness: 0.95 }),
    leaf: new MeshStandardMaterial({ color: '#5d8a35', roughness: 0.9 }),
    berry: new MeshStandardMaterial({ color: '#b3263a', roughness: 0.45 }),
    wicker: new MeshStandardMaterial({ map: wickerTexture(), roughness: 0.95, side: DoubleSide }),
  };
  return propMats;
}

function part(g: BufferGeometry, m: Material, x = 0, y = 0, z = 0, rx = 0, rz = 0): Mesh {
  const mesh = new Mesh(g, m);
  mesh.position.set(x, y, z);
  mesh.rotation.set(rx, 0, rz);
  mesh.castShadow = true;
  return mesh;
}

/** An axe head with a flared, curved bit: cut from a flat outline in the YZ plane, edge toward +Z. */
function axeHead(size: number): BufferGeometry {
  const o = new Shape();
  o.moveTo(-0.12, -0.22);
  o.lineTo(0.25, -0.2);
  o.quadraticCurveTo(0.6, -0.3, 0.85, -0.62);
  o.quadraticCurveTo(1.12, 0, 0.85, 0.55);
  o.quadraticCurveTo(0.6, 0.24, 0.25, 0.2);
  o.lineTo(-0.12, 0.2);
  o.closePath();
  const g = new ExtrudeGeometry(o, { depth: 0.12, bevelEnabled: true, bevelThickness: 0.05, bevelSize: 0.05, bevelSegments: 1, curveSegments: 5 });
  // Outline x becomes +Z (the edge), outline y stays up, the thickness lies across.
  return g.translate(0, 0, -0.06).rotateY(-Math.PI / 2).scale(size, size, size);
}

/**
 * A single-edged blade cut from a flat outline: `centre(u)` bends its spine (toward +Z), `width(u)` is
 * how broad it is, u running 0 (guard) to 1 (tip). The edge faces +Z.
 */
function curvedBlade(len: number, y0: number, centre: (u: number) => number, width: (u: number) => number): BufferGeometry {
  const o = new Shape();
  const n = 14;
  for (let i = 0; i <= n; i++) {
    const u = i / n;
    const [x, y] = [centre(u) + width(u) * 0.62, y0 + len * u];
    if (i) o.lineTo(x, y);
    else o.moveTo(x, y);
  }
  for (let i = n; i >= 0; i--) o.lineTo(centre(i / n) - width(i / n) * 0.38, y0 + (len * i) / n - 0.001);
  o.closePath();
  return new ExtrudeGeometry(o, { depth: 0.008, bevelEnabled: true, bevelThickness: 0.004, bevelSize: 0.004, bevelSegments: 1 }).translate(0, 0, -0.004).rotateY(-Math.PI / 2);
}
/** Narrows to a point over the last part of the blade. */
const toTip = (u: number, from = 0.82): number => (u < from ? 1 : Math.sqrt(Math.max(0.0004, 1 - (u - from) / (1 - from))));

const teamCloth = new Map<string, MeshStandardMaterial>();
function clothOf(team: string): MeshStandardMaterial {
  let m = teamCloth.get(team);
  if (!m) teamCloth.set(team, (m = new MeshStandardMaterial({ color: team, roughness: 0.9, side: DoubleSide })));
  return m;
}

/** Painted faces of the nations' shields, `scutum` (gold rays from the boss) and `kalkan` (rings of wound cane). */
function nationFace(kind: 'scutum' | 'kalkan', team: string): CanvasTexture {
  const key = `${kind}|${team}`;
  const hit = shieldTex.get(key);
  if (hit) return hit;
  const W = 128;
  const c = document.createElement('canvas');
  c.width = c.height = W;
  const g = c.getContext('2d')!;
  g.fillStyle = team;
  g.fillRect(0, 0, W, W);
  if (kind === 'scutum') {
    g.strokeStyle = '#e8c45a';
    g.lineWidth = 7;
    g.strokeRect(5, 5, W - 10, W - 10);
    g.fillStyle = '#e8c45a';
    // Rays from the boss and a barb at each corner.
    for (let i = 0; i < 8; i++) {
      const a = (i * Math.PI) / 4 + Math.PI / 8;
      g.beginPath();
      g.moveTo(64 + Math.cos(a - 0.22) * 18, 64 + Math.sin(a - 0.22) * 18);
      g.lineTo(64 + Math.cos(a) * 50, 64 + Math.sin(a) * 50);
      g.lineTo(64 + Math.cos(a + 0.22) * 18, 64 + Math.sin(a + 0.22) * 18);
      g.fill();
    }
  } else {
    // A cylinder's cap maps the disc straight on: rings round the middle.
    for (let r = 60; r > 6; r -= 9) {
      g.strokeStyle = r % 18 === 6 ? '#efe2b8' : 'rgba(0,0,0,0.28)';
      g.lineWidth = r % 18 === 6 ? 4 : 2;
      g.beginPath();
      g.arc(64, 64, r, 0, Math.PI * 2);
      g.stroke();
    }
    for (let i = 0; i < 40; i++) {
      const a = (i / 40) * Math.PI * 2;
      g.strokeStyle = 'rgba(0,0,0,0.12)';
      g.lineWidth = 1;
      g.beginPath();
      g.moveTo(64, 64);
      g.lineTo(64 + Math.cos(a) * 64, 64 + Math.sin(a) * 64);
      g.stroke();
    }
  }
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  shieldTex.set(key, t);
  return t;
}

/** A tall shield bent round the body: `half` the angle it spans each way on a cylinder of radius `r`. */
function tallShield(kind: 'scutum' | 'wickershield', team: string): Object3D {
  const M = mats();
  const wicker = kind === 'wickershield';
  const [r, half, h] = wicker ? [0.75, 0.38, 1.02] : [0.42, 0.72, 0.98];
  const g = new Group();
  const face = wicker ? M.wicker : new MeshStandardMaterial({ map: nationFace('scutum', team), roughness: 0.6, side: DoubleSide });
  const bent = (rr: number, hh: number, m: Material, y = 0) => part(new CylinderGeometry(rr, rr, hh, 14, 1, true, -half, half * 2), m, 0, y);
  const edge = wicker ? M.wood : M.brass;
  g.add(bent(r, h, face), bent(r - 0.014, h, M.wood));
  for (const s of [-1, 1]) {
    const rim = part(new TorusGeometry(r, 0.014, 5, 16, half * 2).rotateX(Math.PI / 2).rotateY(-Math.PI / 2 + half), edge, 0, (s * h) / 2);
    g.add(rim, part(new CylinderGeometry(0.014, 0.014, h, 5), edge, Math.sin(half) * r * s, 0, Math.cos(half) * r));
  }
  if (wicker) for (const y of [-0.26, 0.26]) g.add(bent(r + 0.008, 0.11, clothOf(team), y));
  else g.add(part(new BoxGeometry(0.035, h * 0.8, 0.02), M.brass, 0, 0, r + 0.006), part(new SphereGeometry(0.085, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2).rotateX(Math.PI / 2), M.brass, 0, 0, r));
  g.position.set(0, wicker ? 0.05 : -0.04, 0.1 - r);
  const wrap = new Group();
  wrap.add(g);
  return wrap;
}

const shieldTex = new Map<string, CanvasTexture>();
/** A painted shield face: team field, pale cross-band and a studded rim, with worn paint. */
function shieldFace(kind: 'round' | 'kite', team: string): CanvasTexture {
  const key = `${kind}|${team}`;
  const hit = shieldTex.get(key);
  if (hit) return hit;
  const W = 128;
  const c = document.createElement('canvas');
  c.width = c.height = W;
  const g = c.getContext('2d')!;
  g.fillStyle = team;
  g.fillRect(0, 0, W, W);
  g.fillStyle = 'rgba(240,228,198,0.9)';
  if (kind === 'round') {
    // Four quarters: two in the team colour, two pale.
    g.fillRect(0, 0, W / 2, W / 2);
    g.fillRect(W / 2, W / 2, W / 2, W / 2);
  } else {
    g.fillRect(W * 0.42, 0, W * 0.16, W);
    g.fillRect(0, W * 0.24, W, W * 0.14);
  }
  g.strokeStyle = 'rgba(0,0,0,0.22)';
  g.lineWidth = 1.5;
  for (let x = 0; x <= W; x += W / 6) {
    g.beginPath();
    g.moveTo(x, 0);
    g.lineTo(x, W);
    g.stroke();
  }
  g.strokeStyle = 'rgba(60,40,22,0.35)';
  g.lineWidth = 1;
  for (let i = 0; i < 26; i++) {
    const x = (i * 37) % W, y = (i * 61) % W;
    g.beginPath();
    g.moveTo(x, y);
    g.lineTo(x + 9, y + ((i % 5) - 2) * 3);
    g.stroke();
  }
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  shieldTex.set(key, t);
  return t;
}

function shield(kind: 'round' | 'kite', team: string): Object3D {
  const M = mats();
  const g = new Group();
  const o = new Shape();
  if (kind === 'round') o.absarc(0, 0, 0.34, 0, Math.PI * 2, false);
  else {
    o.moveTo(-0.27, 0.36);
    o.quadraticCurveTo(0, 0.46, 0.27, 0.36);
    o.quadraticCurveTo(0.29, -0.12, 0, -0.56);
    o.quadraticCurveTo(-0.29, -0.12, -0.27, 0.36);
  }
  const rim = new ExtrudeGeometry(o, { depth: 0.012, bevelEnabled: true, bevelThickness: 0.012, bevelSize: 0.016, bevelSegments: 2, curveSegments: 20 });
  const face = new ShapeGeometry(o, 20);
  const p = face.attributes.position, uv = face.attributes.uv;
  for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) / 0.7 + 0.5, (p.getY(i) + (kind === 'kite' ? 0.1 : 0)) / (kind === 'kite' ? 1 : 0.7) + 0.5);
  const paint = new MeshStandardMaterial({ map: shieldFace(kind, team), roughness: 0.7 });
  g.add(part(rim, kind === 'round' ? M.brass : M.steel), part(face, paint, 0, 0, 0.026));
  g.add(part(new SphereGeometry(0.075, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2).rotateX(Math.PI / 2), M.steel, 0, 0, 0.02));
  g.position.z = 0.07;
  const wrap = new Group();
  wrap.add(g);
  return wrap;
}

/**
 * Arms are drawn stouter than life ([across, along]): a true spear shaft is thinner than a pixel at
 * playing distance.
 */
const HEFT: Partial<Record<Weapon | Tool | Offhand, [number, number]>> = {
  spear: [1.75, 1.05], pike: [1.8, 1], harpoon: [1.5, 1.05], pilum: [2, 1.05], trident: [1.4, 1.08], halberd: [1.55, 1.05], daggeraxe: [1.6, 1.05], glaive: [1.5, 1.08], firelance: [1.7, 1.05],
  sword: [1.7, 1.2], gladius: [1.6, 1.3], saif: [1.5, 1.2], kilij: [1.5, 1.2], khopesh: [1.5, 1.25], greataxe: [1.35, 1.08], waraxe: [1.4, 1.2], mace: [1.6, 1.25], gurz: [1.4, 1.1], club: [1.5, 1.2],
  staff: [1.2, 1.05], crossbow: [1.3, 1.15], repeater: [1.2, 1.15], axe: [1.4, 1.15], pick: [1.4, 1.15], hammer: [1.4, 1.2], hoe: [1.4, 1.05], wrench: [1.3, 1.1],
  bow: [1.35, 1.12], compbow: [1.35, 1.15], shield_round: [1.12, 1.12], kalkan: [1.15, 1.15],
};

/** A hand-held prop, oriented along +Y from the grip point. */
export function makeProp(kind: Weapon | Tool | Offhand, team: string): Object3D {
  const g = new Group();
  const [across, along] = HEFT[kind] ?? [1, 1];
  const prop = buildProp(kind, team);
  prop.scale.set(across, along, across);
  g.add(prop);
  return g;
}

function buildProp(kind: Weapon | Tool | Offhand, team: string): Object3D {
  const M = mats();
  const g = new Group();
  /** A shaft of length `len` whose butt sits `below` the grip. */
  const shaft = (len: number, r = 0.018, below = 0.15, m: Material = M.wood) => part(new CylinderGeometry(r * 0.9, r, len, 7), m, 0, len / 2 - below);
  const leaf = (len: number, w: number, y: number, m: Material = M.steel) => {
    const b = part(new ConeGeometry(w, len, 4), m, 0, y + len / 2);
    b.scale.z = 0.35;
    return b;
  };
  switch (kind) {
    case 'club': g.add(part(new CylinderGeometry(0.055, 0.024, 0.65, 8), M.wood, 0, 0.18)); break;
    case 'spear':
      g.add(shaft(2.0, 0.017, 0.8), leaf(0.26, 0.045, 1.18), part(new CylinderGeometry(0.024, 0.024, 0.08, 7), M.brass, 0, 1.17));
      break;
    case 'pike':
      g.add(shaft(3.0, 0.018, 0.95), leaf(0.26, 0.04, 2.04), part(new CylinderGeometry(0.024, 0.024, 0.2, 7), M.steel, 0, 1.98));
      break;
    case 'harpoon': {
      g.add(shaft(1.7, 0.02, 0.7), leaf(0.24, 0.05, 0.98));
      for (const s of [-1, 1]) g.add(part(new ConeGeometry(0.016, 0.13, 4), M.steel, s * 0.045, 0.98, 0, 0, s * 2.5));
      for (let i = 0; i < 3; i++) g.add(part(new TorusGeometry(0.026, 0.009, 5, 10).rotateX(Math.PI / 2), M.cloth, 0, 0.2 + i * 0.02));
      break;
    }
    case 'axe':
      g.add(shaft(0.95, 0.021, 0.2), part(axeHead(0.24), M.steel, 0, 0.66));
      break;
    case 'greataxe': {
      const back = part(axeHead(0.27), M.steel, 0, 0.95);
      back.rotation.y = Math.PI;
      g.add(shaft(1.5, 0.022, 0.4), part(axeHead(0.36), M.steel, 0, 0.95), back, leaf(0.16, 0.03, 1.08));
      break;
    }
    case 'pick': {
      // A curved double-pointed head: two tapering spikes sweeping down from the eye.
      g.add(shaft(0.95, 0.021, 0.2), part(new BoxGeometry(0.05, 0.08, 0.09), M.dark, 0, 0.68));
      for (const s of [-1, 1]) {
        const spike = part(new ConeGeometry(0.03, 0.34, 5), M.steel, 0, 0.65, s * 0.19);
        spike.rotation.x = s * (Math.PI / 2 + 0.22);
        g.add(spike);
      }
      break;
    }
    case 'hammer':
      g.add(shaft(0.55, 0.019, 0.14), part(new BoxGeometry(0.09, 0.09, 0.2), M.dark, 0, 0.4));
      break;
    case 'hoe':
      g.add(shaft(1.35, 0.018, 0.4));
      g.add(part(new BoxGeometry(0.16, 0.02, 0.2), M.dark, 0, 0.92, 0.1, 0.35));
      break;
    case 'sword': {
      g.add(part(new CylinderGeometry(0.017, 0.017, 0.14, 7), M.leather), part(new SphereGeometry(0.03, 8, 6), M.brass, 0, -0.09));
      g.add(part(new BoxGeometry(0.03, 0.028, 0.22), M.brass, 0, 0.08));
      const blade = part(new CylinderGeometry(0.018, 0.034, 0.74, 4, 1).rotateY(Math.PI / 4), M.steel, 0, 0.46);
      blade.scale.x = 0.28;
      const tip = part(new ConeGeometry(0.018, 0.09, 4).rotateY(Math.PI / 4), M.steel, 0, 0.875);
      tip.scale.x = 0.28;
      g.add(blade, tip);
      break;
    }
    case 'staff':
      // A herbalist's crook: a hooked head with a bundle of leaves tied below it.
      g.add(shaft(1.75, 0.02, 0.95), part(new TorusGeometry(0.09, 0.018, 6, 14, Math.PI * 1.4).rotateY(Math.PI / 2).rotateX(-0.9), M.wood, 0, 0.87, 0.07));
      for (let i = 0; i < 6; i++) {
        const a = part(new SphereGeometry(0.04, 6, 4), M.leaf, Math.cos(i) * 0.03, 0.74 - (i % 3) * 0.05, 0.03 + Math.sin(i) * 0.03);
        a.scale.set(0.6, 1.5, 0.6);
        g.add(a);
      }
      break;
    case 'wrench': {
      g.add(part(new BoxGeometry(0.035, 0.75, 0.07), M.dark, 0, 0.25));
      const jaw = part(new TorusGeometry(0.085, 0.032, 6, 12, 4.4).rotateY(Math.PI / 2).rotateX(0.95), M.steel, 0, 0.7);
      g.add(jaw);
      break;
    }
    case 'sling':
      g.add(part(new CylinderGeometry(0.006, 0.006, 0.42, 4), M.leather, 0.02, 0.21, 0, 0, 0.05), part(new CylinderGeometry(0.006, 0.006, 0.42, 4), M.leather, -0.02, 0.21, 0, 0, -0.05));
      g.add(part(new SphereGeometry(0.05, 8, 6), M.stone, 0, 0.44));
      break;
    case 'bomb':
      g.add(part(new SphereGeometry(0.095, 14, 10), M.black, 0, 0.06), part(new CylinderGeometry(0.03, 0.03, 0.04, 8), M.brass, 0, 0.16));
      g.add(part(new CylinderGeometry(0.007, 0.007, 0.1, 4), M.cloth, 0.015, 0.22, 0, 0, -0.3));
      break;
    case 'crossbow': {
      // Lies along +Y from the trigger hand; stock behind, bent steel prod ahead.
      g.add(part(new BoxGeometry(0.05, 0.62, 0.075), M.wood, 0, 0.12), part(new BoxGeometry(0.044, 0.2, 0.12), M.wood, 0, -0.2, -0.02), part(new BoxGeometry(0.03, 0.34, 0.012), M.brass, 0, 0.24, 0.042));
      for (const s of [-1, 1]) {
        const limb = new CatmullRomCurve3([new Vector3(0, 0.42, 0.02), new Vector3(s * 0.16, 0.41, 0.02), new Vector3(s * 0.29, 0.33, 0.02), new Vector3(s * 0.34, 0.24, 0.02)]);
        const str = new CatmullRomCurve3([new Vector3(s * 0.34, 0.24, 0.045), new Vector3(0, 0.12, 0.05)]);
        g.add(part(new TubeGeometry(limb, 14, 0.019, 6), M.steel), part(new TubeGeometry(str, 1, 0.005, 4), M.cloth));
      }
      // Stirrup, lashing, trigger and a bolt on the string.
      g.add(part(new TorusGeometry(0.05, 0.01, 5, 14), M.dark, 0, 0.5, 0.0), part(new BoxGeometry(0.075, 0.06, 0.1), M.leather, 0, 0.41, 0.0));
      g.add(part(new CylinderGeometry(0.008, 0.008, 0.2, 4), M.dark, 0, -0.06, -0.06, 0.35), part(new CylinderGeometry(0.009, 0.009, 0.42, 5), M.wood, 0, 0.32, 0.062), part(new ConeGeometry(0.02, 0.07, 4), M.steel, 0, 0.56, 0.062));
      break;
    }
    case 'bow': {
      // Limbs up and down, belly toward -Z where the string runs; the grip is at the origin.
      const R = 0.78, half = 0.82;
      const arc = part(new TorusGeometry(R, 0.017, 6, 26, half * 2), M.wood);
      arc.geometry.rotateZ(-half).rotateY(-Math.PI / 2);
      arc.position.z = -R;
      const y = Math.sin(half) * R, z = Math.cos(half) * R - R;
      g.add(arc, part(new CylinderGeometry(0.004, 0.004, y * 2, 4), M.cloth, 0, 0, z), part(new CylinderGeometry(0.024, 0.024, 0.13, 8), M.leather));
      break;
    }
    case 'gladius': {
      // Short, broad and straight, with a wooden ball grip.
      g.add(part(new CylinderGeometry(0.018, 0.018, 0.13, 7), M.leather), part(new SphereGeometry(0.036, 8, 6), M.wood, 0, -0.09), part(new BoxGeometry(0.05, 0.045, 0.11), M.wood, 0, 0.08));
      const blade = part(new CylinderGeometry(0.042, 0.046, 0.46, 4, 1).rotateY(Math.PI / 4), M.steel, 0, 0.33);
      const tip = part(new ConeGeometry(0.042, 0.13, 4).rotateY(Math.PI / 4), M.steel, 0, 0.625);
      blade.scale.x = tip.scale.x = 0.25;
      g.add(blade, tip);
      break;
    }
    case 'pilum':
      // Half ash, half thin iron, with the weight at the joint.
      g.add(shaft(1.15, 0.019, 0.55), part(new CylinderGeometry(0.009, 0.011, 0.62, 6), M.dark, 0, 0.9), part(new SphereGeometry(0.045, 8, 6), M.dark, 0, 0.6), leaf(0.12, 0.024, 1.2));
      break;
    case 'saif':
    case 'kilij':
    case 'khopesh': {
      g.add(part(new CylinderGeometry(0.017, 0.017, 0.14, 7), M.leather), part(new SphereGeometry(0.028, 8, 6), M.brass, 0, -0.085, -0.012), part(new BoxGeometry(0.026, 0.024, 0.2), M.brass, 0, 0.08));
      const shape: [number, (u: number) => number, (u: number) => number] =
        kind === 'saif' ? [0.86, (u) => -0.24 * u * u, (u) => 0.062 * toTip(u, 0.7)]
          : kind === 'kilij' ? [0.78, (u) => -0.3 * Math.pow(u, 2.2), (u) => (0.056 + 0.055 * Math.max(0, Math.min(1, (u - 0.55) / 0.12))) * toTip(u, 0.8)]
            : [0.72, (u) => (u < 0.38 ? 0 : 0.17 * Math.sin(((u - 0.38) / 0.62) * Math.PI)), (u) => (u < 0.38 ? 0.05 : 0.082) * toTip(u, 0.9)];
      g.add(part(curvedBlade(shape[0], 0.09, shape[1], shape[2]), kind === 'khopesh' ? M.brass : M.steel));
      break;
    }
    case 'mace':
    case 'gurz': {
      const big = kind === 'gurz';
      const [y, r] = big ? [0.92, 0.12] : [0.56, 0.062];
      g.add(shaft(big ? 1.3 : 0.7, 0.02, big ? 0.4 : 0.14, big ? M.dark : M.wood), part(new SphereGeometry(r, 12, 8), big ? M.brass : M.steel, 0, y));
      for (let i = 0; i < 6; i++) {
        const f = part(new BoxGeometry(0.014, r * 2.4, r * 1.2), big ? M.brass : M.steel, Math.sin((i * Math.PI) / 3) * r, y, Math.cos((i * Math.PI) / 3) * r);
        f.rotation.y = (i * Math.PI) / 3;
        g.add(f);
      }
      break;
    }
    case 'waraxe':
      g.add(shaft(0.85, 0.02, 0.2), part(axeHead(0.29), M.steel, 0, 0.56), leaf(0.1, 0.022, 0.64));
      break;
    case 'trident':
      g.add(shaft(1.75, 0.018, 0.75), part(new BoxGeometry(0.26, 0.03, 0.03), M.steel, 0, 1.0), leaf(0.36, 0.034, 1.0));
      for (const s of [-1, 1]) g.add(part(new CylinderGeometry(0.012, 0.014, 0.16, 5), M.steel, s * 0.12, 1.08), leaf(0.17, 0.032, 1.15).translateX(s * 0.12));
      break;
    case 'halberd': {
      const beak = part(new ConeGeometry(0.03, 0.2, 4), M.steel, 0, 1.12, -0.12, -Math.PI / 2);
      g.add(shaft(2.0, 0.019, 0.8), part(axeHead(0.32), M.steel, 0, 1.1), beak, leaf(0.34, 0.03, 1.18));
      break;
    }
    case 'daggeraxe': {
      const blade = part(new ConeGeometry(0.05, 0.36, 4), M.brass, 0, 1.06, 0.2, Math.PI / 2);
      blade.scale.x = 0.3;
      g.add(shaft(1.95, 0.018, 0.75), blade, part(new BoxGeometry(0.02, 0.07, 0.12), M.brass, 0, 1.06, -0.06), leaf(0.24, 0.036, 1.18, M.brass));
      g.add(part(new ConeGeometry(0.035, 0.14, 7), clothOf(team), 0, 0.93));
      break;
    }
    case 'glaive':
      // A broad curved blade on a long shaft, a tuft in the owner's colour below it.
      g.add(shaft(1.75, 0.02, 0.72), part(new CylinderGeometry(0.032, 0.024, 0.09, 8), M.brass, 0, 1.02));
      g.add(part(curvedBlade(0.6, 1.05, (u) => -0.16 * u * u, (u) => (0.085 + 0.05 * Math.sin(u * 2.6)) * toTip(u, 0.72)), M.steel));
      g.add(part(new ConeGeometry(0.05, 0.2, 8), clothOf(team), 0, 0.92));
      break;
    case 'firelance': {
      g.add(shaft(2.1, 0.019, 0.8), leaf(0.24, 0.036, 1.3));
      // The bamboo tube lashed under the spearhead, its mouth still glowing.
      g.add(part(new CylinderGeometry(0.046, 0.04, 0.52, 9), new MeshStandardMaterial({ color: '#c9a35c', roughness: 0.7 }), 0, 1.04, 0.055));
      for (const y of [0.84, 1.02, 1.2]) g.add(part(new CylinderGeometry(0.05, 0.05, 0.03, 9), y === 1.02 ? clothOf(team) : M.leather, 0, y, 0.055));
      g.add(part(new SphereGeometry(0.036, 8, 6), new MeshStandardMaterial({ color: '#ff9a3a', emissive: '#ff6a10', emissiveIntensity: 1.6 }), 0, 1.31, 0.055));
      break;
    }
    case 'repeater': {
      // Lies along +Y like the crossbow: a deep stock, the bolt box on top and its cocking lever.
      g.add(part(new BoxGeometry(0.055, 0.66, 0.07), M.wood, 0, 0.12), part(new BoxGeometry(0.07, 0.34, 0.15), M.wood, 0, 0.22, 0.1), part(new BoxGeometry(0.076, 0.05, 0.155), clothOf(team), 0, 0.3, 0.1));
      g.add(part(new CylinderGeometry(0.012, 0.012, 0.42, 6), M.dark, 0, 0.06, 0.2, 0.9));
      for (const s of [-1, 1]) g.add(part(new BoxGeometry(0.34, 0.034, 0.026), M.wood, s * 0.16, 0.42, 0.02, 0, -s * 0.22));
      break;
    }
    case 'compbow': {
      // Short, recurved and horn-tipped; the string runs on the -Z side.
      const half: Array<[number, number]> = [[0, 0], [0.16, 0.045], [0.34, -0.02], [0.47, -0.13], [0.55, -0.17], [0.62, -0.13]];
      const pts = [...half.slice(1).reverse().map(([y, z]) => new Vector3(0, -y, z)), ...half.map(([y, z]) => new Vector3(0, y, z))];
      g.add(part(new TubeGeometry(new CatmullRomCurve3(pts), 30, 0.019, 6), M.wood), part(new CylinderGeometry(0.004, 0.004, 1.14, 4), M.cloth, 0, 0, -0.165));
      g.add(part(new CylinderGeometry(0.027, 0.027, 0.13, 8), clothOf(team)));
      for (const s of [-1, 1]) g.add(part(new SphereGeometry(0.024, 6, 5), M.brass, 0, s * 0.62, -0.13));
      break;
    }
    case 'scutum': return tallShield('scutum', team);
    case 'wickershield': return tallShield('wickershield', team);
    case 'kalkan': {
      const paint = new MeshStandardMaterial({ map: nationFace('kalkan', team), roughness: 0.75 });
      const dish = part(new CylinderGeometry(0.2, 0.3, 0.05, 24).rotateX(Math.PI / 2), paint, 0, 0, 0.09);
      g.add(dish, part(new TorusGeometry(0.3, 0.014, 5, 24), M.brass, 0, 0, 0.066), part(new SphereGeometry(0.09, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2).rotateX(Math.PI / 2), M.brass, 0, 0, 0.11));
      break;
    }
    case 'shield_round': return shield('round', team);
    case 'shield_kite': return shield('kite', team);
    case 'basket':
      g.add(part(new CylinderGeometry(0.17, 0.12, 0.17, 12, 1, true), M.wicker, 0, -0.1, 0.08), part(new TorusGeometry(0.17, 0.014, 5, 16).rotateX(Math.PI / 2), M.wicker, 0, -0.015, 0.08));
      for (let i = 0; i < 9; i++) g.add(part(new SphereGeometry(0.045, 6, 5), M.berry, Math.cos(i * 2.4) * 0.035 * Math.sqrt(i), -0.03, 0.08 + Math.sin(i * 2.4) * 0.035 * Math.sqrt(i)));
      break;
  }
  return g;
}
