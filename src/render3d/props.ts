import {
  BoxGeometry, CanvasTexture, ConeGeometry, CylinderGeometry, DoubleSide, ExtrudeGeometry, Group, Mesh, MeshStandardMaterial, RepeatWrapping,
  Shape, ShapeGeometry, SphereGeometry, SRGBColorSpace, TorusGeometry, type BufferGeometry, type Material, type Object3D,
} from 'three';
import { pbrTex } from './pbr';

/**
 * Hand-held props (weapons, tools, shields) built as small PBR meshes in metres. Everything is
 * oriented along +Y from the grip point, with blades, bow limbs and shield faces toward +Z, so
 * folk.ts and models3d.ts can aim them with one direction.
 */
export type Weapon =
  | 'club' | 'spear' | 'pike' | 'harpoon' | 'greataxe' | 'sword' | 'crossbow' | 'staff' | 'wrench' | 'sling' | 'bomb';
export type Tool = 'axe' | 'pick' | 'hammer' | 'basket' | 'hoe';
export type Offhand = 'shield_round' | 'shield_kite' | 'bow';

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
    steel: new MeshStandardMaterial({ color: '#a9adb2', metalness: 0.6, roughness: 0.5, normalMap: metalN }),
    dark: new MeshStandardMaterial({ color: '#5a5d62', metalness: 0.55, roughness: 0.55, normalMap: metalN }),
    wood: new MeshStandardMaterial({ map: pbrTex('wood_dark_c'), normalMap: pbrTex('wood_dark_n', false), roughness: 0.8 }),
    leather: new MeshStandardMaterial({ color: '#4a3020', roughness: 0.75 }),
    brass: new MeshStandardMaterial({ color: '#b08a3a', metalness: 0.65, roughness: 0.5 }),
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

/** A hand-held prop, oriented along +Y from the grip point. */
export function makeProp(kind: Weapon | Tool | Offhand, team: string): Object3D {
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
      // Lies along +Y from the trigger hand; stock behind, prod ahead.
      const len = 0.8;
      g.add(part(new BoxGeometry(0.05, len * 0.6, 0.09), M.wood, 0, len * 0.1));
      g.add(part(new CylinderGeometry(0.014, 0.014, len * 0.55, 6), M.dark, 0, len * 0.6, 0.02));
      g.add(part(new BoxGeometry(0.6, 0.03, 0.03), M.wood, 0, len * 0.45));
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
    case 'shield_round': return shield('round', team);
    case 'shield_kite': return shield('kite', team);
    case 'basket':
      g.add(part(new CylinderGeometry(0.17, 0.12, 0.17, 12, 1, true), M.wicker, 0, -0.1, 0.08), part(new TorusGeometry(0.17, 0.014, 5, 16).rotateX(Math.PI / 2), M.wicker, 0, -0.015, 0.08));
      for (let i = 0; i < 9; i++) g.add(part(new SphereGeometry(0.045, 6, 5), M.berry, Math.cos(i * 2.4) * 0.035 * Math.sqrt(i), -0.03, 0.08 + Math.sin(i * 2.4) * 0.035 * Math.sqrt(i)));
      break;
  }
  return g;
}
