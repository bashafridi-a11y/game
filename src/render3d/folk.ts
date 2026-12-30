import {
  Bone, BoxGeometry, BufferAttribute, CanvasTexture, Color, CylinderGeometry, DoubleSide, Euler, Float32BufferAttribute, Group, IcosahedronGeometry,
  ConeGeometry, LatheGeometry, Matrix4, Mesh, MeshStandardMaterial, Quaternion, RepeatWrapping, SkinnedMesh, SphereGeometry, SRGBColorSpace, TorusGeometry,
  Uint16BufferAttribute, Vector2, Vector3, type BufferGeometry, type Material, type Object3D,
} from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { boneOf } from './gear';
import { pbrTex } from './pbr';
import { makeProp, wickerTexture, type Offhand, type Tool, type Weapon } from './props';

/**
 * Townsfolk and hand-dressed soldiers on the two sculpted villager rigs (real/worker-man and
 * real/worker-woman). One spec (`Dress`) sets the cloth colours and finish, painted in the
 * fragment shader over the baked texture, plus modelled clothing: hats, helmets, skirts, mantles,
 * cowls, back baskets and packs. `makePoser` moves the arms: two-bone IK holds tools and weapons
 * properly and swings them, over the rig's own idle and walk clips.
 *
 * Everything worn is authored in the mesh's own bind space (metres, feet at y = 0, facing +Z),
 * and `Wardrobe.put` hangs it on a bone through that bone's inverse bind matrix.
 */
export type Hat = 'none' | 'straw' | 'hardhat' | 'band' | 'cap' | 'cowl' | 'conical' | 'crested' | 'morion' | 'visor' | 'goggles' | 'crown'
  // Headgear of the nations (nations3d.ts).
  | 'galea' | 'officer' | 'turban' | 'turbanhelm' | 'feltcap' | 'veilhelm' | 'lamellar' | 'bork' | 'kettle' | 'sunhelm' | 'fez' | 'keffiyeh'
  // Worn on top of a modern helmet.
  | 'crestfin' | 'tassel' | 'aigrette' | 'foldcap' | 'neckveil'
  // Headgear of the powers of Part Two (powers3d.ts).
  | 'pot' | 'nethelm' | 'ushanka' | 'fieldcap' | 'leafhelm' | 'brodie' | 'beret' | 'flared' | 'ridge' | 'kepi' | 'neckcap' | 'lacquerhelm' | 'plumed' | 'ribhelm' | 'sidecap' | 'peaked' | 'broadhat';
export type Back = 'none' | 'basket' | 'toolpack' | 'quiver' | 'satchel' | 'medic' | 'boiler';

export interface Dress {
  /** Coat, tunic or gown colour. */
  coat: string;
  /** Trousers (or the woman's shawl). `team` uses the owner's colour. */
  legs: string;
  /** Shirt front (or the woman's bonnet). */
  shirt?: string;
  finish?: 'cloth' | 'hide' | 'mail' | 'plate' | 'bands' | 'lamellar';
  hat: Hat;
  back?: Back;
  /** Bare shins above low boots (Stone Age). */
  bareShins?: boolean;
  /** Orange safety vest with reflective bands. */
  hivis?: boolean;
  /** Leather or linen apron over the front. */
  apron?: string;
  /** Tunic skirt from the belt to mid-thigh; `team` uses the owner's colour. */
  skirt?: string;
  /** Shaggy fur over the shoulders. */
  fur?: string;
  cape?: boolean;
  pauldrons?: boolean;
}

/** How a figure holds its gear; see `poseFor`. */
export type Stance = 'worker' | 'staff' | 'medic' | 'bow' | 'sling' | 'throw' | 'sword' | 'spear' | 'pike' | 'heavy' | 'aim';

export interface FolkSpec {
  dress: Dress;
  stance: Stance;
  right?: Weapon;
  left?: Offhand;
}

/** What a gatherer is hauling, shown heaped in the back basket. */
export type Load = 'wood' | 'food' | 'gold' | 'stone';

// --- Shared materials and textures ---

let strawTex: CanvasTexture | null = null;
function strawTexture(): CanvasTexture {
  if (strawTex) return strawTex;
  const W = 128;
  const c = document.createElement('canvas');
  c.width = c.height = W;
  const g = c.getContext('2d')!;
  g.fillStyle = '#e3c069';
  g.fillRect(0, 0, W, W);
  // Coiled plaits: bands along the profile (v), each with slanted strands.
  for (let y = 0; y < W; y += 8) {
    g.fillStyle = 'rgba(110,72,18,0.55)';
    g.fillRect(0, y, W, 1.6);
    for (let x = 0; x < W; x += 5) {
      g.strokeStyle = (x / 5 + y / 8) % 3 < 1 ? 'rgba(255,238,170,0.7)' : 'rgba(150,104,36,0.45)';
      g.lineWidth = 1.4;
      g.beginPath();
      g.moveTo(x, y + 7);
      g.lineTo(x + 4, y + 2);
      g.stroke();
    }
  }
  strawTex = new CanvasTexture(c);
  strawTex.colorSpace = SRGBColorSpace;
  strawTex.wrapS = strawTex.wrapT = RepeatWrapping;
  strawTex.repeat.set(6, 1);
  return strawTex;
}

const matCache = new Map<string, MeshStandardMaterial>();
/** Flat-coloured worn material, cached by look. */
function mat(color: string, kind: 'cloth' | 'leather' | 'metal' | 'gloss' | 'fur' = 'cloth'): MeshStandardMaterial {
  const key = `${kind}|${color}`;
  let m = matCache.get(key);
  if (m) return m;
  m = new MeshStandardMaterial({ color, side: DoubleSide });
  if (kind === 'metal') {
    m.metalness = 0.65;
    m.roughness = 0.52;
    m.normalMap = pbrTex('metal_worn_n', false);
  } else if (kind === 'gloss') m.roughness = 0.35;
  else {
    m.roughness = kind === 'leather' ? 0.7 : 0.95;
    m.normalMap = pbrTex('plaster_n', false);
    m.normalScale.set(0.5, 0.5);
    if (kind === 'fur') m.flatShading = true;
  }
  matCache.set(key, m);
  return m;
}
function texMat(name: 'straw' | 'wicker'): MeshStandardMaterial {
  let m = matCache.get(name);
  if (!m) matCache.set(name, (m = new MeshStandardMaterial({ map: name === 'straw' ? strawTexture() : wickerTexture(), roughness: 0.95, side: DoubleSide })));
  return m;
}
let pleatTex: CanvasTexture | null = null;
/** Hanging cloth: soft vertical folds, a shadow under the belt and a stitched pale hem. */
function drapeMat(color: string): MeshStandardMaterial {
  const key = `drape|${color}`;
  let m = matCache.get(key);
  if (m) return m;
  if (!pleatTex) {
    const W = 256;
    const c = document.createElement('canvas');
    c.width = c.height = W;
    const g = c.getContext('2d')!;
    for (let x = 0; x < W; x++) {
      const f = Math.sin((x / W) * Math.PI * 2 * 11) * 0.5 + Math.sin((x / W) * Math.PI * 2 * 7 + 1) * 0.3;
      const v = Math.round(188 + f * 48);
      g.fillStyle = `rgb(${v},${v},${v})`;
      g.fillRect(x, 0, 1, W);
    }
    // three.js flips canvas rows: the bottom of the canvas is v = 0.
    g.fillStyle = 'rgba(255,240,200,0.75)';
    g.fillRect(0, 12, W, 9);
    g.fillStyle = 'rgba(0,0,0,0.3)';
    g.fillRect(0, 0, W, 5);
    const top = g.createLinearGradient(0, W, 0, W - 70);
    top.addColorStop(0, 'rgba(0,0,0,0.4)');
    top.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = top;
    g.fillRect(0, W - 70, W, 70);
    pleatTex = new CanvasTexture(c);
    pleatTex.colorSpace = SRGBColorSpace;
    pleatTex.wrapS = RepeatWrapping;
  }
  m = new MeshStandardMaterial({ color, map: pleatTex, roughness: 0.92, side: DoubleSide });
  matCache.set(key, m);
  return m;
}
const STEEL = '#b4b9bf';
const BRASS = '#c39a45';
const LEATHER = '#6a4427';

/** Merge a group into one mesh per material, so a dressed figure stays cheap to draw. */
function bake(src: Object3D): Object3D {
  src.updateMatrixWorld(true);
  const by = new Map<Material, BufferGeometry[]>();
  src.traverse((o) => {
    const m = o as Mesh;
    if (!m.isMesh) return;
    let g = m.geometry.clone().applyMatrix4(m.matrixWorld);
    if (g.index) g = g.toNonIndexed();
    for (const n of Object.keys(g.attributes)) if (n !== 'position' && n !== 'normal' && n !== 'uv') g.deleteAttribute(n);
    const list = by.get(m.material as Material);
    if (list) list.push(g);
    else by.set(m.material as Material, [g]);
  });
  const out = new Group();
  for (const [m, list] of by) {
    const mesh = new Mesh(mergeGeometries(list)!, m);
    // Buckles and trims are too small to cast a shadow worth a draw call.
    mesh.geometry.computeBoundingSphere();
    mesh.castShadow = mesh.geometry.boundingSphere!.radius > 0.16;
    mesh.receiveShadow = true;
    out.add(mesh);
  }
  return out;
}
const baked = new Map<string, Object3D>();
/** A copy of a baked accessory; geometry and materials are shared between all copies. */
function piece(key: string, build: () => Object3D): Object3D {
  let p = baked.get(key);
  if (!p) baked.set(key, (p = bake(build())));
  const c = new Group();
  c.add(p.clone());
  return c;
}

const add = (g: Group, geo: BufferGeometry, m: Material, x = 0, y = 0, z = 0): Mesh => {
  const o = new Mesh(geo, m);
  o.position.set(x, y, z);
  g.add(o);
  return o;
};
const lathe = (pts: Array<[number, number]>, seg = 22): LatheGeometry => new LatheGeometry(pts.map(([r, y]) => new Vector2(r, y)), seg);

// --- Headgear (built round the centre of the skull) ---

const DRAB = '#5d5a42', FIELD = '#5c635a', KHAKI = '#8b7a4e', FUR = '#6a625a';

/** Steel shell of a modern helmet (`rim`: how far the edge flares out and drops), with a band in the owner's colour. */
function shell(g: Group, color: string, cloth: Material, rim: Array<[number, number]>, high = 1.12): void {
  const steel = mat(color, 'leather');
  add(g, new SphereGeometry(0.134, 22, 11, 0, Math.PI * 2, 0, Math.PI * 0.52), steel, 0, 0.035, 0).scale.set(1, high, 1.17);
  if (rim.length) add(g, lathe([[0.13, 0.045], ...rim, [0.126, 0.03]], 26), steel).scale.z = 1.16;
  add(g, lathe([[0.137, 0.052], [0.1365, 0.088]], 24), cloth).scale.z = 1.165;
}

/** Soft cap: a flat round crown over a band, and a peak in front. */
function softCap(g: Group, crown: string, band: Material, r: number, h: number, peak: string | null): void {
  add(g, lathe([[0, 0.05 + h], [r * 0.93, 0.05 + h], [r, 0.035 + h], [0.128, 0.05]], 24), mat(crown, 'leather')).scale.z = 1.13;
  add(g, lathe([[0.128, 0.018], [0.133, 0.026], [0.131, 0.066]], 24), band).scale.z = 1.16;
  if (!peak) return;
  const p = add(g, new CylinderGeometry(0.105, 0.115, 0.012, 18, 1, false, -Math.PI / 2, Math.PI), mat(peak, 'leather'), 0, 0.022, 0.098);
  p.rotation.x = 0.3;
}

function buildHat(hat: Hat, team: string): Object3D {
  const g = new Group();
  const cloth = mat(team);
  switch (hat) {
    case 'straw': {
      // Wide sun hat, the gatherers' badge: readable as a pale disc from the highest zoom.
      const brim = add(g, lathe([[0.02, 0.2], [0.07, 0.195], [0.105, 0.165], [0.118, 0.085], [0.13, 0.066], [0.19, 0.045], [0.262, 0.012], [0.267, 0.0], [0.19, 0.03], [0.12, 0.05]], 28), texMat('straw'));
      brim.scale.set(1, 1, 1.06);
      add(g, lathe([[0.1235, 0.07], [0.12, 0.118]]), cloth).scale.set(1, 1, 1.06);
      break;
    }
    case 'hardhat': {
      const y = mat('#f2b712', 'gloss');
      add(g, new SphereGeometry(0.137, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2), y, 0, 0.05, 0).scale.set(1, 1.08, 1.14);
      add(g, lathe([[0.13, 0.052], [0.175, 0.04], [0.17, 0.034]]), y, 0, 0, 0.012).scale.set(1, 1, 1.18);
      add(g, new TorusGeometry(0.14, 0.014, 5, 18, Math.PI).rotateY(Math.PI / 2), y, 0, 0.05, 0).scale.set(1.3, 1.08, 1.14);
      add(g, lathe([[0.139, 0.055], [0.138, 0.085]]), cloth).scale.set(1, 1, 1.14);
      break;
    }
    case 'band':
      add(g, lathe([[0.112, 0.03], [0.116, 0.05], [0.112, 0.07]]), cloth).scale.set(1, 1, 1.18);
      add(g, new BoxGeometry(0.03, 0.14, 0.012), cloth, 0.03, -0.02, -0.14).rotation.x = 0.25;
      add(g, new BoxGeometry(0.03, 0.11, 0.012), cloth, -0.01, -0.01, -0.142).rotation.x = 0.35;
      break;
    case 'cap':
      add(g, new SphereGeometry(0.122, 18, 9, 0, Math.PI * 2, 0, Math.PI * 0.53), mat(LEATHER, 'leather'), 0, 0.03, -0.005).scale.set(1, 1.12, 1.18);
      add(g, lathe([[0.118, 0.02], [0.13, 0.028], [0.124, 0.052]]), mat('#8c6239', 'leather')).scale.set(1, 1, 1.18);
      add(g, new SphereGeometry(0.018, 8, 6), mat(BRASS, 'metal'), 0, 0.165, -0.005);
      break;
    case 'cowl': {
      // Hood drawn up over the head, open at the face, with a pointed crown at the back.
      const h = new SphereGeometry(0.142, 20, 14, Math.PI / 2 + 0.78, Math.PI * 2 - 1.56, 0, Math.PI * 0.72);
      const p = h.attributes.position;
      for (let i = 0; i < p.count; i++) {
        const y = p.getY(i), z = p.getZ(i);
        if (z < 0 && y > 0) p.setXYZ(i, p.getX(i) * (1 - 0.25 * y / 0.142), y * 1.05, z * 1.22);
      }
      h.computeVertexNormals();
      add(g, h, cloth, 0, 0.02, 0).scale.set(1, 1.12, 1.08);
      break;
    }
    case 'conical':
      add(g, lathe([[0, 0.27], [0.03, 0.235], [0.08, 0.155], [0.118, 0.065], [0.126, 0.0]]), mat(STEEL, 'metal')).scale.set(1, 1, 1.16);
      add(g, lathe([[0.126, 0.0], [0.133, 0.01], [0.13, 0.035], [0.122, 0.04]]), mat(BRASS, 'metal')).scale.set(1, 1, 1.16);
      add(g, new BoxGeometry(0.024, 0.115, 0.012), mat(STEEL, 'metal'), 0, -0.035, 0.15);
      add(g, new CylinderGeometry(0.122, 0.15, 0.17, 18, 1, true, 0.75, Math.PI * 2 - 1.5), mat('#6f747a', 'metal'), 0, -0.07, -0.005).scale.set(1, 1, 1.12);
      break;
    case 'crested': {
      add(g, new SphereGeometry(0.128, 18, 10, 0, Math.PI * 2, 0, Math.PI * 0.55), mat(BRASS, 'metal'), 0, 0.03, 0).scale.set(1, 1.14, 1.17);
      for (const s of [-1, 1]) add(g, new BoxGeometry(0.012, 0.13, 0.08), mat(BRASS, 'metal'), s * 0.115, -0.05, 0.045);
      const crest = new TorusGeometry(0.17, 0.028, 6, 16, Math.PI * 0.95).rotateY(Math.PI / 2);
      add(g, crest, cloth, 0, 0.035, -0.02).scale.set(0.8, 1.05, 1.02);
      break;
    }
    case 'morion': {
      const brim = new CylinderGeometry(0.2, 0.2, 0.012, 24, 1);
      const p = brim.attributes.position;
      for (let i = 0; i < p.count; i++) p.setY(i, p.getY(i) + Math.pow(Math.abs(p.getZ(i)) / 0.2, 2) * 0.07);
      brim.computeVertexNormals();
      add(g, brim, mat(STEEL, 'metal'), 0, 0.035, 0).scale.set(0.82, 1, 1.12);
      add(g, new SphereGeometry(0.126, 18, 9, 0, Math.PI * 2, 0, Math.PI / 2), mat(STEEL, 'metal'), 0, 0.035, 0).scale.set(1, 1.2, 1.17);
      add(g, new TorusGeometry(0.15, 0.012, 5, 16, Math.PI).rotateY(Math.PI / 2), mat(BRASS, 'metal'), 0, 0.045, 0).scale.set(1, 1.1, 0.95);
      add(g, new SphereGeometry(0.035, 8, 6), cloth, 0.05, 0.13, -0.14).scale.set(0.6, 1.9, 1);
      break;
    }
    case 'visor':
      add(g, new SphereGeometry(0.138, 22, 14, 0, Math.PI * 2, 0, Math.PI * 0.66), mat('#d9dde0', 'gloss'), 0, 0.025, -0.005).scale.set(1, 1.1, 1.16);
      add(g, new SphereGeometry(0.142, 18, 8, Math.PI / 2 - 0.95, 1.9, 1.05, 0.75), visorGlass(), 0, 0.02, 0.004).scale.set(1, 1.05, 1.16);
      add(g, new TorusGeometry(0.142, 0.01, 5, 18, Math.PI).rotateY(Math.PI / 2), cloth, 0, 0.03, -0.005).scale.set(1.2, 1.08, 1.13);
      break;
    case 'goggles':
      add(g, new SphereGeometry(0.122, 18, 9, 0, Math.PI * 2, 0, Math.PI * 0.53), mat('#4a3322', 'leather'), 0, 0.03, -0.005).scale.set(1, 1.1, 1.18);
      for (const s of [-1, 1]) {
        add(g, new TorusGeometry(0.034, 0.011, 6, 14), mat(BRASS, 'metal'), s * 0.042, 0.075, 0.135).rotation.x = -0.35;
        add(g, new SphereGeometry(0.03, 10, 6), visorGlass(), s * 0.042, 0.075, 0.128).scale.z = 0.5;
      }
      break;
    case 'crown':
      add(g, lathe([[0.116, 0.04], [0.121, 0.045], [0.121, 0.085], [0.116, 0.085]]), mat('#e0b04a', 'metal')).scale.set(1, 1, 1.18);
      for (let i = 0; i < 9; i++) {
        const a = (i / 9) * Math.PI * 2;
        add(g, new CylinderGeometry(0.003, 0.014, 0.05, 4), mat('#e0b04a', 'metal'), Math.cos(a) * 0.119, 0.105, Math.sin(a) * 0.14);
      }
      break;
    case 'galea':
    case 'officer': {
      // Steel bowl, brow ridge, flared neck guard and cheek plates; the officer's crest runs ear to ear.
      const steel = mat(STEEL, 'metal'), brass = mat(BRASS, 'metal');
      add(g, new SphereGeometry(0.13, 20, 10, 0, Math.PI * 2, 0, Math.PI * 0.53), steel, 0, 0.03, 0).scale.set(1, 1.1, 1.17);
      add(g, new TorusGeometry(0.134, 0.012, 5, 16, Math.PI).rotateX(Math.PI / 2 + 0.12), brass, 0, 0.05, 0.004).scale.set(1, 1, 1.17);
      const guard = add(g, new CylinderGeometry(0.13, 0.2, 0.08, 16, 1, true, Math.PI * 0.62, Math.PI * 0.76), steel, 0, -0.045, -0.02);
      guard.scale.z = 1.1;
      for (const s of [-1, 1]) add(g, new BoxGeometry(0.014, 0.13, 0.075), brass, s * 0.115, -0.055, 0.06);
      const crest = new TorusGeometry(0.19, 0.036, 6, 18, Math.PI);
      const c = add(g, hat === 'galea' ? crest.rotateY(Math.PI / 2) : crest, cloth, 0, 0.035, 0);
      c.scale.set(hat === 'galea' ? 0.7 : 1.05, 1.15, hat === 'galea' ? 1 : 0.7);
      break;
    }
    case 'turban':
    case 'turbanhelm': {
      const linen = mat('#efe9da');
      // Wound cloth: stacked rolls, each turned a little, one of them in the owner's colour.
      for (let i = 0; i < 4; i++) {
        const o = add(g, new TorusGeometry(0.112 - i * 0.013, 0.036, 7, 20).rotateX(Math.PI / 2), i === 1 ? cloth : linen, 0, 0.055 + i * 0.03, -0.004);
        o.rotation.set(0.16 * (i % 2 ? 1 : -1), i * 1.3, 0.12 * (i % 2 ? -1 : 1));
        o.scale.z = 1.16;
      }
      if (hat === 'turbanhelm') {
        add(g, lathe([[0, 0.33], [0.008, 0.29], [0.018, 0.265], [0.05, 0.22], [0.095, 0.15], [0.1, 0.1]]), mat(STEEL, 'metal')).scale.z = 1.14;
        add(g, new CylinderGeometry(0.122, 0.165, 0.18, 18, 1, true, 0.7, Math.PI * 2 - 1.4), mat('#6f747a', 'metal'), 0, -0.065, -0.005).scale.z = 1.12;
        add(g, new BoxGeometry(0.02, 0.1, 0.01), mat(BRASS, 'metal'), 0, -0.02, 0.152);
      } else {
        add(g, new SphereGeometry(0.075, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2), linen, 0, 0.14, 0);
        const tail = add(g, new BoxGeometry(0.07, 0.24, 0.014), linen, 0.03, -0.06, -0.15);
        tail.rotation.x = 0.16;
      }
      break;
    }
    case 'feltcap':
      // The Persian court's tall fluted cap, with a ribbon tied behind.
      for (let i = 0; i < 16; i++) {
        const a = (i / 16) * Math.PI * 2;
        const f = add(g, new CylinderGeometry(0.031, 0.026, 0.2, 6), mat(i % 2 ? '#d8b45a' : '#c79f45', 'leather'), Math.cos(a) * 0.107, 0.12, Math.sin(a) * 0.124);
        f.rotation.set(Math.sin(a) * 0.1, 0, -Math.cos(a) * 0.1);
      }
      add(g, new CylinderGeometry(0.115, 0.11, 0.16, 18), mat('#b98f3c', 'leather'), 0, 0.12, 0).scale.z = 1.14;
      add(g, lathe([[0.13, 0.018], [0.136, 0.03], [0.132, 0.062]]), cloth).scale.z = 1.14;
      for (const s of [-1, 1]) add(g, new BoxGeometry(0.035, 0.2, 0.01), cloth, s * 0.03, -0.06, -0.155).rotation.set(0.2, 0, s * 0.12);
      break;
    case 'veilhelm':
      // Round fluted steel with a mail veil that leaves only the eyes.
      add(g, lathe([[0, 0.26], [0.012, 0.225], [0.05, 0.2], [0.1, 0.14], [0.128, 0.06], [0.13, 0.02]]), mat(STEEL, 'metal')).scale.z = 1.16;
      add(g, lathe([[0.13, 0.018], [0.14, 0.028], [0.133, 0.052]]), mat(BRASS, 'metal')).scale.z = 1.16;
      add(g, new CylinderGeometry(0.128, 0.175, 0.2, 20, 1, true, 0.55, Math.PI * 2 - 1.1), mat('#73787e', 'metal'), 0, -0.08, 0).scale.z = 1.14;
      add(g, new CylinderGeometry(0.13, 0.16, 0.12, 10, 1, true, -0.6, 1.2), mat('#73787e', 'metal'), 0, -0.12, 0).scale.z = 1.14;
      for (const s of [-1, 1]) add(g, new SphereGeometry(0.03, 8, 6), cloth, s * 0.055, 0.215, 0).scale.set(0.5, 2.3, 0.8);
      break;
    case 'lamellar': {
      // Riveted plates to a finial with a hanging tuft, and a flared neck guard of small plates.
      const iron = mat('#8a8780', 'metal'), brass = mat(BRASS, 'metal');
      add(g, lathe([[0, 0.24], [0.03, 0.215], [0.09, 0.15], [0.124, 0.07], [0.132, 0.01]], 10), iron).scale.z = 1.17;
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * Math.PI;
        const rib = add(g, new TorusGeometry(0.132, 0.007, 4, 16, Math.PI), brass, 0, 0.012, 0);
        rib.rotation.y = a;
        rib.scale.set(1.05, 1.62, 1.05);
      }
      const skirt = add(g, new CylinderGeometry(0.135, 0.21, 0.15, 18, 3, true, 0.72, Math.PI * 2 - 1.44), iron, 0, -0.06, -0.01);
      skirt.scale.z = 1.08;
      for (const y of [-0.02, -0.07, -0.12]) add(g, new TorusGeometry(0.16 + (-0.02 - y) * 0.42, 0.008, 4, 18, Math.PI * 2 - 1.5).rotateX(Math.PI / 2).rotateY(-Math.PI / 2 + 0.78 + Math.PI), cloth, 0, y, -0.01).scale.z = 1.08;
      add(g, new CylinderGeometry(0.006, 0.01, 0.11, 6), brass, 0, 0.28, 0);
      add(g, new SphereGeometry(0.05, 10, 7), cloth, 0, 0.29, -0.01).scale.set(0.85, 1.25, 0.85);
      break;
    }
    case 'bork': {
      // The tall white felt of the household troops: up from the brow, then folded down behind.
      const felt = mat('#f4f0e4'), gold = mat('#dfb24e', 'metal');
      add(g, lathe([[0.126, 0.02], [0.13, 0.075], [0.124, 0.08]]), gold).scale.z = 1.16;
      add(g, new CylinderGeometry(0.1, 0.124, 0.24, 18), felt, 0, 0.18, -0.01).scale.z = 1.12;
      add(g, new CylinderGeometry(0.1, 0.1, 0.2, 16).rotateZ(Math.PI / 2), felt, 0, 0.29, -0.03).scale.set(1, 0.55, 0.95);
      const fall = add(g, new BoxGeometry(0.19, 0.4, 0.03), felt, 0, 0.1, -0.165);
      fall.rotation.x = 0.16;
      add(g, new BoxGeometry(0.03, 0.15, 0.012), gold, 0, 0.15, 0.128);
      add(g, new SphereGeometry(0.026, 8, 6), cloth, 0, 0.27, 0.115).scale.set(0.6, 2.6, 0.6);
      break;
    }
    case 'kettle':
      add(g, new SphereGeometry(0.128, 20, 9, 0, Math.PI * 2, 0, Math.PI / 2), mat(STEEL, 'metal'), 0, 0.04, 0).scale.set(1, 1.1, 1.15);
      add(g, lathe([[0.126, 0.05], [0.205, 0.0], [0.2, -0.008], [0.126, 0.034]], 24), mat(STEEL, 'metal')).scale.z = 1.12;
      add(g, lathe([[0.131, 0.05], [0.132, 0.078], [0.128, 0.08]]), cloth).scale.z = 1.15;
      break;
    case 'sunhelm':
      // Gilded bowl under a disc of rays.
      add(g, new SphereGeometry(0.129, 18, 10, 0, Math.PI * 2, 0, Math.PI * 0.54), mat('#e0b04a', 'metal'), 0, 0.03, 0).scale.set(1, 1.12, 1.17);
      add(g, new CylinderGeometry(0.125, 0.165, 0.13, 18, 1, true, 0.8, Math.PI * 2 - 1.6), cloth, 0, -0.05, -0.005).scale.z = 1.12;
      add(g, new CylinderGeometry(0.06, 0.06, 0.018, 16).rotateX(Math.PI / 2), mat('#f0c65a', 'metal'), 0, 0.24, 0.03);
      for (let i = 0; i < 9; i++) {
        const a = -0.35 + (i / 8) * (Math.PI + 0.7);
        const ray = add(g, new CylinderGeometry(0.002, 0.013, 0.07, 4), mat('#f0c65a', 'metal'), Math.cos(a) * 0.09, 0.24 + Math.sin(a) * 0.09, 0.03);
        ray.rotation.z = a - Math.PI / 2;
      }
      break;
    case 'fez':
      add(g, new CylinderGeometry(0.092, 0.122, 0.17, 18), cloth, 0, 0.1, -0.005).scale.z = 1.14;
      add(g, new CylinderGeometry(0.005, 0.005, 0.1, 4), mat('#1c1a18'), 0.03, 0.2, -0.03).rotation.x = 1.2;
      add(g, new CylinderGeometry(0.012, 0.018, 0.09, 6), mat('#1c1a18'), 0.03, 0.15, -0.115);
      break;
    case 'keffiyeh': {
      // A headcloth to the shoulders under a doubled cord.
      const linen = mat('#efe9da');
      add(g, new SphereGeometry(0.142, 18, 10, 0, Math.PI * 2, 0, Math.PI * 0.5), linen, 0, 0.03, -0.004).scale.set(1, 1.1, 1.16);
      add(g, new CylinderGeometry(0.142, 0.21, 0.24, 18, 1, true, 0.62, Math.PI * 2 - 1.24), linen, 0, -0.09, -0.015).scale.z = 1.12;
      for (const y of [0.075, 0.1]) add(g, new TorusGeometry(0.139, 0.012, 5, 20).rotateX(Math.PI / 2), cloth, 0, y, -0.004).scale.z = 1.16;
      break;
    }
    case 'crestfin':
      add(g, new TorusGeometry(0.17, 0.026, 6, 18, Math.PI * 0.9).rotateY(Math.PI / 2).rotateX(0.16), cloth, 0, 0.02, -0.01).scale.set(0.8, 1.05, 1);
      break;
    case 'tassel':
      add(g, new CylinderGeometry(0.006, 0.02, 0.1, 6), mat(BRASS, 'metal'), 0, 0.2, 0);
      add(g, new ConeGeometry(0.075, 0.11, 10, 1, true), cloth, 0, 0.19, 0);
      break;
    case 'aigrette':
      for (const [x, r, k] of [[0, 0, 1], [-0.03, 0.22, 0.75], [0.03, -0.22, 0.75]] as const) {
        const f = add(g, new SphereGeometry(0.03, 8, 6), k === 1 ? cloth : mat('#f2efe6'), x, 0.2, 0.12);
        f.scale.set(0.5, 3 * k, 0.5);
        f.rotation.z = r;
      }
      add(g, new SphereGeometry(0.024, 8, 6), mat('#dfb24e', 'metal'), 0, 0.12, 0.145);
      break;
    case 'foldcap':
      add(g, new CylinderGeometry(0.085, 0.13, 0.12, 16), mat('#f4f0e4'), 0, 0.15, -0.02).scale.z = 1.1;
      add(g, new BoxGeometry(0.17, 0.32, 0.03), mat('#f4f0e4'), 0, 0.05, -0.17).rotation.x = 0.14;
      add(g, lathe([[0.139, 0.075], [0.138, 0.11]]), cloth).scale.z = 1.14;
      break;
    case 'neckveil':
      add(g, new CylinderGeometry(0.14, 0.2, 0.22, 18, 1, true, Math.PI * 0.5, Math.PI), mat('#efe9da'), 0, -0.07, -0.02).scale.z = 1.12;
      for (const y of [0.05, 0.075]) add(g, new TorusGeometry(0.146, 0.011, 5, 20).rotateX(Math.PI / 2), cloth, 0, y, -0.004).scale.z = 1.14;
      break;
    // The powers of Part Two. Plain colours, one clear outline each, never an emblem.
    case 'pot':
      shell(g, DRAB, cloth, [[0.146, 0.03], [0.142, 0.018]], 1.2);
      break;
    case 'nethelm': {
      shell(g, '#6f6a4c', cloth, [[0.148, 0.01], [0.14, -0.005]], 1.18);
      for (const s of [-1, 1]) add(g, new BoxGeometry(0.02, 0.09, 0.1), mat('#5f5a40', 'leather'), s * 0.132, -0.02, -0.01);
      add(g, new BoxGeometry(0.15, 0.05, 0.03), visorGlass(), 0, 0.135, 0.135).rotation.x = -0.5;
      break;
    }
    case 'ushanka': {
      const fur = mat(FUR, 'leather');
      add(g, new SphereGeometry(0.135, 18, 9, 0, Math.PI * 2, 0, Math.PI * 0.5), mat('#7d7566', 'leather'), 0, 0.05, -0.004).scale.set(1, 1.15, 1.14);
      add(g, new TorusGeometry(0.125, 0.044, 8, 20).rotateX(Math.PI / 2), fur, 0, 0.055, -0.004).scale.set(1, 1.35, 1.16);
      add(g, new BoxGeometry(0.15, 0.095, 0.03), fur, 0, 0.1, 0.165).rotation.x = -0.12;
      for (const s of [-1, 1]) add(g, new SphereGeometry(0.05, 9, 7), fur, s * 0.145, -0.03, -0.01).scale.set(0.5, 1.6, 1.05);
      add(g, new SphereGeometry(0.024, 8, 6), cloth, 0, 0.105, 0.183).scale.z = 0.45;
      break;
    }
    case 'fieldcap':
      softCap(g, '#6f7352', cloth, 0.142, 0.075, '#5c6044');
      break;
    case 'leafhelm': {
      shell(g, '#666b48', cloth, [[0.15, 0.012], [0.142, 0.0]], 1.14);
      for (let i = 0; i < 11; i++) {
        const a = i * 2.4, y = 0.07 + (i % 4) * 0.032, r = 0.15 - (i % 4) * 0.022;
        const l = add(g, new BoxGeometry(0.055, 0.012, 0.03), mat(i % 3 ? '#7b8448' : '#4f5a34', 'leather'), Math.cos(a) * r, y, Math.sin(a) * r * 1.15);
        l.rotation.set(0.5 * Math.sin(a * 3), -a, 0.7);
      }
      break;
    }
    case 'brodie':
      shell(g, '#6d6446', cloth, [[0.17, 0.03], [0.228, 0.014], [0.226, 0.004], [0.17, 0.018]], 0.88);
      break;
    case 'beret': {
      const b = add(g, new SphereGeometry(0.165, 20, 9, 0, Math.PI * 2, 0, Math.PI * 0.5), mat('#3f4a3c', 'leather'), -0.028, 0.06, -0.012);
      b.scale.set(1.08, 0.56, 1.12);
      b.rotation.z = 0.26;
      add(g, lathe([[0.126, 0.018], [0.131, 0.024], [0.129, 0.066]], 22), cloth).scale.z = 1.15;
      add(g, new SphereGeometry(0.02, 8, 6), mat(BRASS, 'metal'), 0.055, 0.095, 0.142).scale.z = 0.5;
      break;
    }
    case 'flared':
      shell(g, FIELD, cloth, [[0.142, -0.01], [0.176, -0.052], [0.17, -0.058], [0.136, -0.02]], 1.1);
      add(g, new BoxGeometry(0.17, 0.014, 0.05), mat(FIELD, 'leather'), 0, 0.03, 0.17).rotation.x = 0.34;
      break;
    case 'ridge':
      shell(g, '#6a7a88', cloth, [[0.168, 0.022], [0.17, 0.012], [0.14, 0.02]], 1.08);
      add(g, new TorusGeometry(0.15, 0.017, 6, 20, Math.PI * 0.86).rotateY(Math.PI / 2).rotateX(0.2), mat('#5a6a78', 'metal'), 0, 0.04, -0.005).scale.set(0.8, 1.08, 1.06);
      break;
    case 'kepi':
      softCap(g, '#5f7386', cloth, 0.118, 0.115, '#20201e');
      add(g, lathe([[0.124, 0.085], [0.121, 0.097]], 22), mat(BRASS, 'metal')).scale.z = 1.14;
      break;
    case 'neckcap': {
      softCap(g, KHAKI, cloth, 0.124, 0.085, '#6d5f3c');
      for (const [x, z, a] of [[0, -0.15, 0], [0.09, -0.115, 0.7], [-0.09, -0.115, -0.7]] as const) {
        const f = add(g, new BoxGeometry(0.075, 0.17, 0.01), mat('#9a895a', 'leather'), x, -0.055, z);
        f.rotation.set(0.16, -a, 0);
      }
      break;
    }
    case 'lacquerhelm':
      shell(g, '#4a4638', cloth, [[0.15, 0.0], [0.196, -0.036], [0.19, -0.042], [0.142, -0.01]], 1.04);
      for (const s of [-1, 1]) add(g, new CylinderGeometry(0.006, 0.013, 0.12, 6), mat(BRASS, 'metal'), s * 0.05, 0.16, 0.135).rotation.set(0.3, 0, -s * 0.5);
      break;
    case 'plumed': {
      shell(g, '#747a62', cloth, [[0.152, 0.02], [0.15, 0.01], [0.138, 0.016]], 1.12);
      for (let i = 0; i < 7; i++) {
        const f = add(g, new SphereGeometry(0.036, 7, 6), mat(i % 2 ? '#1d3026' : '#2c4636', 'leather'), 0.15 + (i % 2) * 0.012, 0.15 - i * 0.03, 0.03 - i * 0.034);
        f.scale.set(0.45, 1.5, 0.9);
        f.rotation.x = 0.8;
      }
      break;
    }
    case 'ribhelm':
      shell(g, '#77766a', cloth, [[0.172, 0.022], [0.205, 0.006], [0.2, -0.002], [0.16, 0.012]], 0.96);
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * Math.PI * 2;
        const rib = add(g, new BoxGeometry(0.012, 0.012, 0.1), mat('#8d8b7c', 'metal'), Math.cos(a) * 0.088, 0.135, Math.sin(a) * 0.103);
        rib.rotation.set(0.72, Math.PI / 2 - a, 0, 'YXZ');
      }
      break;
    case 'sidecap': {
      const c = add(g, new CylinderGeometry(0.05, 0.118, 0.13, 16), mat('#6c7058', 'leather'), 0.012, 0.105, -0.004);
      c.scale.set(0.8, 1, 1.4);
      c.rotation.z = -0.14;
      add(g, lathe([[0.118, 0.03], [0.123, 0.04], [0.118, 0.085]], 20), cloth).scale.set(0.95, 1, 1.24);
      break;
    }
    case 'peaked':
      softCap(g, '#8d8460', cloth, 0.178, 0.085, '#1c1b1a');
      add(g, new TorusGeometry(0.13, 0.008, 5, 18, Math.PI).rotateX(Math.PI / 2), mat(BRASS, 'metal'), 0, 0.032, 0.012).scale.z = 1.18;
      add(g, new SphereGeometry(0.026, 8, 6), mat(BRASS, 'metal'), 0, 0.09, 0.16).scale.z = 0.5;
      break;
    case 'broadhat': {
      const felt = mat('#9a8358', 'leather');
      add(g, lathe([[0, 0.215], [0.03, 0.225], [0.075, 0.2], [0.115, 0.12], [0.126, 0.04], [0.245, 0.03], [0.243, 0.02], [0.12, 0.024]], 26), felt).scale.z = 1.12;
      add(g, lathe([[0.131, 0.05], [0.127, 0.085]], 24), cloth).scale.z = 1.13;
      break;
    }
    case 'none': break;
  }
  return g;
}
let glass: MeshStandardMaterial | null = null;
function visorGlass(): MeshStandardMaterial {
  return (glass ??= new MeshStandardMaterial({ color: '#16324a', roughness: 0.08, metalness: 0.85, emissive: '#0b3a55', emissiveIntensity: 0.35 }));
}

// --- Things worn on the back ---

const BASKET = { x: 0, y: 1.27, z: -0.34, r: 0.2, h: 0.46 };
function buildBack(back: Back, team: string): Object3D {
  const g = new Group();
  switch (back) {
    case 'basket': {
      const b = BASKET;
      add(g, lathe([[0.02, -0.24], [0.135, -0.24], [0.15, -0.1], [0.18, 0.1], [0.2, 0.22]], 18), texMat('wicker'), b.x, b.y, b.z).scale.z = 0.85;
      add(g, new TorusGeometry(b.r, 0.018, 6, 22).rotateX(Math.PI / 2), texMat('wicker'), b.x, b.y + 0.22, b.z).scale.z = 0.85;
      // Owner's cloth tied round the middle.
      add(g, lathe([[0.168, -0.03], [0.181, 0.045]], 18), mat(team), b.x, b.y, b.z).scale.z = 0.87;
      break;
    }
    case 'toolpack': {
      const canvas = mat('#8f8258');
      add(g, new BoxGeometry(0.32, 0.4, 0.17), canvas, 0, 1.24, -0.27);
      add(g, new BoxGeometry(0.33, 0.1, 0.19), mat(team), 0, 1.42, -0.27);
      for (const s of [-1, 1]) add(g, new BoxGeometry(0.1, 0.16, 0.07), canvas, s * 0.1, 1.13, -0.38);
      break;
    }
    case 'quiver': {
      const q = new Group();
      add(q, new CylinderGeometry(0.06, 0.046, 0.5, 12, 1, true), mat(LEATHER, 'leather'));
      add(q, new TorusGeometry(0.06, 0.009, 5, 14).rotateX(Math.PI / 2), mat(BRASS, 'metal'), 0, 0.25, 0);
      for (let i = 0; i < 7; i++) {
        const x = Math.cos(i * 2.4) * 0.03, z = Math.sin(i * 2.4) * 0.03;
        add(q, new CylinderGeometry(0.004, 0.004, 0.2, 4), mat('#b99a63'), x, 0.3, z);
        add(q, new BoxGeometry(0.03, 0.09, 0.003), mat(i % 3 ? team : '#efe6d0'), x, 0.38, z).rotation.y = i;
        add(q, new BoxGeometry(0.003, 0.09, 0.03), mat(i % 3 ? team : '#efe6d0'), x, 0.38, z).rotation.y = i;
      }
      q.position.set(-0.07, 1.3, -0.23);
      q.rotation.z = 0.42;
      g.add(q);
      break;
    }
    case 'satchel':
      add(g, new BoxGeometry(0.1, 0.2, 0.24), mat(LEATHER, 'leather'), -0.27, 0.9, -0.03);
      add(g, new BoxGeometry(0.108, 0.1, 0.25), mat('#81552f', 'leather'), -0.27, 0.96, -0.03);
      add(g, new BoxGeometry(0.012, 0.03, 0.03), mat(BRASS, 'metal'), -0.33, 0.92, -0.03);
      break;
    case 'medic': {
      // White field pack with a green cross on the back and both sides.
      const white = mat('#f1eee4'), green = mat('#2e9b52');
      add(g, new BoxGeometry(0.32, 0.38, 0.17), white, 0, 1.24, -0.26);
      for (const [w, h] of [[0.2, 0.065], [0.065, 0.2]]) {
        add(g, new BoxGeometry(w, h, 0.012), green, 0, 1.24, -0.35);
        for (const s of [-1, 1]) add(g, new BoxGeometry(0.012, h, w * 0.7), green, s * 0.163, 1.24, -0.26);
      }
      break;
    }
    case 'boiler': {
      // The chief engineer's portable steam plant.
      const brass = mat(BRASS, 'metal'), iron = mat('#4b4f55', 'metal');
      add(g, new CylinderGeometry(0.15, 0.15, 0.36, 18), brass, 0, 1.24, -0.33);
      for (const y of [1.08, 1.4]) add(g, new CylinderGeometry(0.158, 0.158, 0.03, 18), iron, 0, y, -0.33);
      add(g, new SphereGeometry(0.15, 16, 6, 0, Math.PI * 2, 0, Math.PI / 2), brass, 0, 1.42, -0.33).scale.y = 0.5;
      add(g, new CylinderGeometry(0.035, 0.03, 0.34, 10), iron, 0.08, 1.62, -0.36);
      add(g, new CylinderGeometry(0.05, 0.035, 0.05, 10), iron, 0.08, 1.8, -0.36);
      add(g, new TorusGeometry(0.045, 0.01, 6, 14), iron, 0, 1.27, -0.485);
      break;
    }
    case 'none': break;
  }
  return g;
}

/** The heap in the back basket while hauling. */
function buildLoad(load: Load): Object3D {
  const g = new Group();
  const { y, z } = BASKET;
  if (load === 'wood') {
    // Split logs standing in the basket, pale cut ends up.
    const bark = mat('#6b4524'), cut = mat('#e0bd83');
    for (let i = 0; i < 6; i++) {
      const a = i * 2.1, r = i ? 0.1 : 0;
      const log = new Group();
      add(log, new CylinderGeometry(0.05, 0.05, 0.62, 8), bark);
      add(log, new CylinderGeometry(0.043, 0.043, 0.012, 8), cut, 0, 0.312, 0);
      log.position.set(Math.cos(a) * r, y + 0.22 + (i % 3) * 0.05, z + Math.sin(a) * r * 0.85);
      log.rotation.set(Math.sin(a) * 0.14, 0, -Math.cos(a) * 0.14);
      g.add(log);
    }
  } else {
    const mats = load === 'food' ? [mat('#c42a3c', 'gloss'), mat('#d8523a', 'gloss'), mat('#5d8f35')]
      : load === 'gold' ? [mat('#f0b429', 'metal'), mat('#ffd257', 'metal'), mat('#a8792a')]
        : [mat('#a9a7a1'), mat('#8b8984'), mat('#c0beb7')];
    for (let i = 0; i < 20; i++) {
      const a = i * 2.4, r = 0.036 * Math.sqrt(i) * 1.05;
      const size = load === 'food' ? 0.052 : 0.062;
      const geo = load === 'food' ? new SphereGeometry(size, 8, 6) : new IcosahedronGeometry(size, 0);
      const o = add(g, geo, mats[i % 7 === 0 ? 2 : i % 2], Math.cos(a) * r, y + 0.33 - r * 0.7, z + Math.sin(a) * r * 0.85);
      o.rotation.set(i, i * 2, 0);
    }
  }
  return g;
}

/** Shaggy fur (or a cloth cape collar) over the shoulders: an oval cone with ragged tufts. */
function buildMantle(color: string, fur: boolean): Object3D {
  const g = new Group();
  const geo = lathe(fur ? [[0.1, 1.555], [0.15, 1.535], [0.22, 1.47], [0.262, 1.38], [0.255, 1.31], [0.2, 1.33]] : [[0.092, 1.57], [0.13, 1.54], [0.2, 1.475], [0.245, 1.39], [0.25, 1.33]], 30);
  const p = geo.attributes.position;
  if (fur) for (let i = 0; i < p.count; i++) {
    const n = Math.sin(p.getX(i) * 91 + p.getY(i) * 57) * Math.cos(p.getZ(i) * 83 - p.getY(i) * 31);
    const k = 1 + n * 0.07;
    p.setXYZ(i, p.getX(i) * k, p.getY(i) + n * 0.022, p.getZ(i) * k);
  }
  geo.computeVertexNormals();
  add(g, geo, mat(color, fur ? 'fur' : 'cloth'), 0, 0, -0.01).scale.z = 0.86;
  if (fur) add(g, new SphereGeometry(0.026, 8, 6), mat(BRASS, 'metal'), 0.05, 1.42, 0.2);
  return g;
}

function buildPauldrons(): [Object3D, Object3D] {
  const one = (s: number) => {
    const g = new Group();
    const steel = mat(STEEL, 'metal');
    for (let i = 0; i < 3; i++) {
      const o = add(g, new SphereGeometry(0.105 - i * 0.008, 14, 7, 0, Math.PI * 2, 0, Math.PI / 2), steel, s * (0.2 + i * 0.028), 1.43 - i * 0.045, -0.01);
      o.scale.set(0.95, 0.75, 1.1);
      o.rotation.z = -s * (0.45 + i * 0.12);
    }
    return g;
  };
  return [one(1), one(-1)];
}

// --- Dressing ---

/** Hangs bind-space pieces on a skinned figure's bones. */
class Wardrobe {
  readonly body: SkinnedMesh;
  private inst: Object3D;
  readonly woman: boolean;

  constructor(inst: Object3D) {
    this.inst = inst;
    this.woman = !!inst.getObjectByName('woman_hips');
    let body: SkinnedMesh | null = null;
    inst.traverse((o) => {
      const m = o as SkinnedMesh;
      if (m.isSkinnedMesh && !/001/.test((m.material as Material).name)) body ??= m;
    });
    this.body = body!;
  }

  bone(name: string): Bone | undefined {
    return this.inst.getObjectByName(this.woman ? `woman_${name}` : name) as Bone | undefined;
  }

  put(o: Object3D, bone: string): Object3D {
    const b = this.bone(bone);
    const sk = this.body.skeleton;
    const i = b ? sk.bones.indexOf(b) : -1;
    if (i < 0) return o;
    o.updateMatrix();
    o.applyMatrix4(new Matrix4().multiplyMatrices(sk.boneInverses[i], this.body.bindMatrix));
    b!.add(o);
    return o;
  }

  /** A skirt skinned to the hips and thighs, so it swings with the stride. */
  skirt(material: Material, hem: number, flare: number): void {
    const key = `skirt|${hem}|${flare}`;
    const sk = this.body.skeleton;
    const idx = (n: string) => sk.bones.indexOf(this.bone(n)!);
    let geo = skirts.get(key);
    if (!geo) {
      const top = 1.03;
      const pts: Array<[number, number]> = [];
      for (let i = 0; i <= 5; i++) pts.push([0.17 + flare * Math.pow(i / 5, 0.7), top + (hem - top) * (i / 5)]);
      geo = lathe(pts, 32);
      const p = geo.attributes.position;
      const ji: number[] = [], jw: number[] = [];
      for (let i = 0; i < p.count; i++) {
        const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
        const low = Math.min(1, Math.max(0, (top - y) / (top - hem)));
        // Pleats deepen toward the hem.
        const k = 1 + Math.sin(Math.atan2(z, x) * 11) * 0.045 * low;
        p.setXYZ(i, x * k, y, z * k * 0.9);
        const leg = low * 0.7, l = Math.min(1, Math.max(0, x / 0.2 + 0.5));
        ji.push(idx('hips'), idx('thighL'), idx('thighR'), 0);
        jw.push(1 - leg, leg * l, leg * (1 - l), 0);
      }
      geo.computeVertexNormals();
      geo.setAttribute('skinIndex', new Uint16BufferAttribute(ji, 4));
      geo.setAttribute('skinWeight', new Float32BufferAttribute(jw, 4));
      skirts.set(key, geo);
    }
    const m = new SkinnedMesh(geo, material);
    m.castShadow = true;
    m.receiveShadow = true;
    m.frustumCulled = false;
    this.body.parent!.add(m);
    m.position.copy(this.body.position);
    m.quaternion.copy(this.body.quaternion);
    m.scale.copy(this.body.scale);
    m.bind(sk, this.body.bindMatrix);
  }
}
const skirts = new Map<string, LatheGeometry>();

const dressMats = new Map<string, MeshStandardMaterial>();
/**
 * Repaints a villager's baked texture from bind-pose coordinates: skin and hair stay, while coat,
 * shirt, trousers, straps, apron and team sash take the outfit's colours with the baked folds.
 */
function dressMaterial(src: MeshStandardMaterial, d: Dress, team: string, woman: boolean, tone: number): MeshStandardMaterial {
  const key = `${src.uuid}|${JSON.stringify(d)}|${team}|${tone}`;
  const hit = dressMats.get(key);
  if (hit) return hit;
  const m = src.clone();
  const pickC = (c: string) => new Color(c === 'team' ? team : c);
  const strapped = d.back && d.back !== 'none' && d.back !== 'satchel' && d.back !== 'quiver';
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, {
      uTeamC: { value: new Color(team) },
      uCoat: { value: pickC(d.coat) },
      uLegs: { value: pickC(d.legs) },
      uShirt: { value: pickC(d.shirt ?? '#efe6cf') },
      uApron: { value: pickC(d.apron ?? '#000000') },
      uSkinT: { value: new Color(SKIN_TONES[tone % SKIN_TONES.length]) },
      // x: finish (0 cloth, 1 hide, 2 mail, 3 plate), y: bare shins, z: safety vest, w: back straps
      uMode: { value: [{ cloth: 0, hide: 1, mail: 2, plate: 3, bands: 4, lamellar: 5 }[d.finish ?? 'cloth'], d.bareShins ? 1 : 0, d.hivis ? 1 : 0, strapped ? 1 : 0] },
      uWear: { value: [d.apron ? 1 : 0, woman ? 1 : 0] },
    });
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vBindPos;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvBindPos = position;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vBindPos;\nuniform vec3 uTeamC, uCoat, uLegs, uShirt, uApron, uSkinT;\nuniform vec4 uMode;\nuniform vec2 uWear;')
      .replace('#include <map_fragment>', `#include <map_fragment>
  vec3 b = vBindPos;
  float ax = abs(b.x);
  float woman = uWear.y;
  float lum = dot(diffuseColor.rgb, vec3(0.3, 0.59, 0.11));
  float skinK = smoothstep(1.5, 1.8, diffuseColor.r / max(diffuseColor.g, 0.004)) * smoothstep(0.07, 0.14, lum);
  float neckY = mix(1.54, 1.47, woman);
  float headK = step(neckY, b.y);
  float bootTop = mix(0.2, 0.13, woman);
  float bootK = step(b.y, bootTop);
  // Baked folds, kept as shading on the new dyes.
  float darkCloth = woman * step(lum, 0.045) * step(1.0, b.y);
  float fold = clamp(lum / mix(0.09, 0.028, darkCloth), 0.5, 1.45);
  float weave = 0.94 + 0.06 * sin(b.y * 700.0) * sin((b.x + b.z) * 700.0);
  float legsK = (1.0 - woman) * step(b.y, 0.87) * step(ax, 0.275);
  vec3 dress = mix(uCoat, uLegs, max(legsK, darkCloth));
  float linen = step(0.2, lum);
  dress = mix(dress * fold, uShirt * clamp(lum / 0.45, 0.6, 1.15), linen);
  dress *= weave;
  float metalK = 0.0, roughK = 0.92;
  float torsoK = step(0.9, b.y) * (1.0 - linen);
  if (uMode.x > 0.5 && uMode.x < 1.5) {
    // Hide: blotched, stitched skins.
    float blot = sin(b.x * 23.0 + sin(b.y * 17.0) * 2.0) * sin(b.y * 19.0 + b.z * 21.0);
    dress *= 1.0 + 0.16 * blot;
    dress = mix(dress, dress * 0.45, step(abs(fract(b.y * 6.5 + sin(b.x * 9.0) * 0.12) - 0.5), 0.035));
    roughK = 0.98;
  } else if (uMode.x > 1.5 && uMode.x < 2.5) {
    float rings = 0.72 + 0.28 * sin(b.y * 330.0) * sin((b.x + b.z) * 330.0);
    dress = mix(dress, vec3(0.44, 0.46, 0.49) * rings * mix(1.0, fold, 0.5), torsoK);
    metalK = 0.65 * torsoK;
    roughK = mix(0.92, 0.45, torsoK);
  } else if (uMode.x > 3.5 && uMode.x < 4.5) {
    // Iron hoops round the trunk and over the shoulders, with brass hinges down the front.
    float bandK = torsoK * step(ax, 0.27) * step(0.98, b.y);
    float row = fract(b.y * 21.0);
    float hoop = smoothstep(0.0, 0.16, row) * (1.0 - 0.35 * smoothstep(0.7, 1.0, row));
    dress = mix(dress, vec3(0.6, 0.61, 0.63) * mix(0.32, 1.0, hoop) * mix(1.0, fold, 0.3), bandK);
    dress = mix(dress, vec3(0.75, 0.56, 0.22), bandK * step(ax, 0.012) * step(0.0, b.z) * step(0.4, row));
    metalK = 0.8 * bandK * hoop;
    roughK = mix(0.92, 0.38, bandK);
  } else if (uMode.x > 4.5) {
    // Small plates in staggered rows, laced with the owner's cord.
    float row = b.y * 17.0;
    float col = atan(b.x, b.z) * 6.0 + 0.5 * mod(floor(row), 2.0);
    vec2 pl = fract(vec2(col, row));
    float gapK = max(step(pl.x, 0.13), step(pl.y, 0.18));
    vec3 plateC = mix(uCoat, vec3(0.5, 0.46, 0.4), 0.55) * (0.75 + 0.5 * pl.y);
    dress = mix(dress, mix(plateC, mix(uCoat, uTeamC, 0.3) * 0.3, gapK) * mix(1.0, fold, 0.4), torsoK);
    metalK = 0.55 * torsoK * (1.0 - gapK);
    roughK = mix(0.92, 0.45, torsoK * (1.0 - gapK));
  } else if (uMode.x > 2.5) {
    float chestK = torsoK * step(ax, 0.2) * step(1.0, b.y);
    dress = mix(dress, vec3(0.58, 0.6, 0.64) * mix(1.0, fold, 0.35), chestK);
    dress = mix(dress, vec3(0.75, 0.56, 0.22), chestK * step(ax, 0.007) * step(0.0, b.z));
    metalK = 0.88 * chestK;
    roughK = mix(0.92, 0.33, chestK);
  }
  if (uMode.y > 0.5) dress = mix(dress, vec3(0.62, 0.34, 0.25) * uSkinT * (0.8 + 0.2 * fold), legsK * step(b.y, 0.46) * (1.0 - bootK));
  if (uMode.z > 0.5) {
    float vest = step(0.98, b.y) * step(ax, 0.185);
    dress = mix(dress, vec3(1.0, 0.3, 0.02) * fold, vest);
    float tape = vest * max(step(abs(b.y - 1.12), 0.024), step(abs(ax - 0.105), 0.022) * step(1.12, b.y));
    dress = mix(dress, vec3(0.9, 0.92, 0.8), tape);
  }
  if (uWear.x > 0.5) {
    float ap = step(0.04, b.z) * step(ax, mix(0.17, 0.15, step(1.0, b.y))) * step(mix(0.62, 0.32, woman), b.y) * step(b.y, mix(1.36, 1.24, woman));
    dress = mix(dress, uApron * mix(1.0, fold, 0.6) * weave, ap);
  }
  if (uMode.w > 0.5) {
    float strap = step(abs(ax - 0.1), 0.02) * step(1.08, b.y) * step(-0.02, b.z);
    dress = mix(dress, vec3(0.17, 0.085, 0.035), strap);
  }
  // Owner's colours: a broad sash and a neckerchief.
  float sash = step(mix(0.955, 0.975, woman), b.y) * step(b.y, mix(1.045, 1.06, woman)) * step(ax, 0.21);
  float kerchief = step(mix(1.45, 1.36, woman), b.y) * step(b.y, mix(1.535, 1.44, woman)) * step(ax, 0.13);
  float ownK = max(sash, kerchief);
  dress = mix(dress, uTeamC * (0.55 + 0.4 * fold), ownK);
  metalK *= 1.0 - ownK;
  roughK = mix(roughK, 0.9, ownK);
  // Boots keep their baked leather, a little lighter.
  dress = mix(dress, diffuseColor.rgb * 1.7, bootK);
  vec3 skin = diffuseColor.rgb * uSkinT;
  // Hair, brows and beard stay as painted; a woman's bonnet takes the shirt colour.
  vec3 headC = mix(diffuseColor.rgb, uShirt * clamp(lum / 0.26, 0.5, 1.2), woman * step(0.12, lum));
  diffuseColor.rgb = mix(mix(dress, headC, headK), skin, skinK);
  float clothK = (1.0 - headK) * (1.0 - skinK);
  metalK *= clothK;`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n  roughnessFactor = mix(0.62, roughK, clothK);')
      .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\n  metalnessFactor = metalK;');
  };
  m.customProgramCacheKey = () => 'folk-dress';
  dressMats.set(key, m);
  return m;
}
// Multiplied over the baked (rather pink) skin.
const SKIN_TONES = ['#fffbe8', '#f6e6c4', '#e3c79c', '#fff6da', '#b98f69'];

/** Dress a fresh rig instance. The returned `setLoad` shows what a gatherer hauls. */
export function dressFolk(inst: Object3D, d: Dress, team: string, seed: number): { setLoad: (l: Load | null) => void } {
  const w = new Wardrobe(inst);
  inst.traverse((o) => {
    const m = o as Mesh;
    if (!m.isMesh) return;
    if (m === w.body) m.material = dressMaterial(m.material as MeshStandardMaterial, d, team, w.woman, seed);
    m.frustumCulled = false;
  });
  const low = w.woman ? -0.1 : 0; // the woman's shoulders and head sit lower
  const place = (o: Object3D, bone: string, x = 0, y = 0, z = 0) => {
    o.position.set(x, y, z);
    w.put(o, bone);
  };
  if (d.hat !== 'none') {
    place(piece(`hat|${d.hat}|${team}`, () => buildHat(d.hat, team)), 'head', w.woman ? 0.008 : -0.012, w.woman ? 1.585 : 1.69, w.woman ? -0.025 : 0.005);
    if (d.hat === 'cowl') place(piece(`cowl|${team}`, () => buildMantle(team, false)), 'chest', -0.012, low, 0);
  }
  if (d.back && d.back !== 'none') place(piece(`back|${d.back}|${team}`, () => buildBack(d.back!, team)), d.back === 'satchel' ? 'hips' : 'chest', 0, low, 0);
  if (d.fur) place(piece(`fur|${d.fur}`, () => buildMantle(d.fur!, true)), 'chest', -0.012, low, 0);
  if (d.pauldrons) {
    place(piece('pauldron|1', () => buildPauldrons()[0]), 'upper_armL', -0.012, low, 0);
    place(piece('pauldron|-1', () => buildPauldrons()[1]), 'upper_armR', -0.012, low, 0);
  }
  if (d.cape) {
    place(piece(`cape|${team}`, () => {
      const g = new Group();
      const geo = new CylinderGeometry(0.2, 0.34, 1.0, 22, 5, true, Math.PI * 0.62, Math.PI * 0.76);
      const p = geo.attributes.position as BufferAttribute;
      for (let i = 0; i < p.count; i++) {
        const k = 1 + Math.sin(Math.atan2(p.getZ(i), p.getX(i)) * 14) * 0.05 * (0.5 - p.getY(i));
        p.setXYZ(i, p.getX(i) * k, p.getY(i), p.getZ(i) * k);
      }
      geo.computeVertexNormals();
      // The cloth texture hangs from v = 0; a cylinder's v runs the other way.
      const uv = geo.attributes.uv as BufferAttribute;
      for (let i = 0; i < uv.count; i++) uv.setY(i, 1 - uv.getY(i));
      add(g, geo, drapeMat(team), 0, 0.98, -0.02).scale.z = 0.85;
      return g;
    }), 'chest', 0, low, 0);
  }
  if (d.skirt && !w.woman) w.skirt(drapeMat(d.skirt === 'team' ? team : d.skirt), 0.62, 0.11);

  const loads = new Map<Load, Object3D>();
  let shown: Load | null = null;
  return {
    setLoad(l) {
      if (l === shown || d.back !== 'basket' && d.back !== 'toolpack') return;
      if (shown) loads.get(shown)!.visible = false;
      shown = l;
      if (!l) return;
      let o = loads.get(l);
      if (!o) {
        o = piece(`load|${l}`, () => buildLoad(l));
        place(o, 'chest', 0, low, 0);
        loads.set(l, o);
      }
      o.visible = true;
    },
  };
}

/** Headgear of the wearer's nation over a sculpted soldier's or rider's own helmet, hung on the head bone. */
export function wearHat(inst: Object3D, hat: Hat, team: string, k = 1.12): void {
  const head = boneOf(inst, 'head');
  if (!head) return;
  inst.updateMatrixWorld(true);
  const h = piece(`hat|${hat}|${team}`, () => buildHat(hat, team));
  const at = inst.worldToLocal(head.getWorldPosition(new Vector3()));
  h.position.set(at.x, at.y + 0.1, at.z + 0.01);
  h.scale.setScalar(k);
  inst.add(h);
  h.updateMatrixWorld(true);
  head.attach(h);
}

/** A closed ceramic helmet over a sculpted soldier's own headgear (nuclear era). */
export function makeVisor(inst: Object3D, team: string): void {
  const head = inst.getObjectByName('head');
  if (!head) return;
  const h = piece(`hat|visor|${team}`, () => buildHat('visor', team));
  h.position.set(0, 0.1, 0.01);
  h.scale.setScalar(1.12);
  head.add(h);
}

// --- Arm poses ---

type V3 = [number, number, number];
/** One moment of a pose, in the chest's frame (+X the figure's left, +Y up, +Z ahead; shoulders at (±0.18, 0.14, 0)). */
export interface Pose {
  /** Right and left hand targets; without one the arm follows the clip. */
  r?: V3;
  l?: V3;
  /** The left hand grips the right hand's shaft this far along it (two-handed holds). */
  grip2?: number;
  /** Which way the right and left items point. */
  dr: V3;
  dl: V3;
  /** Lean forward and turn (radians) at the spine. */
  bend: number;
  turn: number;
}

const mix = (a: number, b: number, k: number) => a + (b - a) * k;
const mix3 = (a: V3, b: V3, k: number): V3 => [mix(a[0], b[0], k), mix(a[1], b[1], k), mix(a[2], b[2], k)];
const smooth = (x: number) => x * x * (3 - 2 * x);
/** Swing cycle: 1 = struck, winds back to 0 by `p` 0.55, then falls fast. */
function swing(p: number): number {
  const q = p - Math.floor(p);
  return q < 0.55 ? 1 - smooth(q / 0.55) : q < 0.7 ? Math.pow((q - 0.55) / 0.15, 1.6) : 1;
}

export type FolkAnim = 'idle' | 'walk' | 'attack' | 'work';

/** The arm pose for a stance at time `t` (seconds since the action began). Pure, so it can be tested. */
export function poseFor(stance: Stance, anim: FolkAnim, tool: Tool | 'none', t: number): Pose {
  const rest: Pose = { dr: [0, 0.5, 0.85], dl: [0, 1, 0.1], bend: 0, turn: 0 };
  const strike = (r0: V3, d0: V3, r1: V3, d1: V3, k: number, bend0: number, bend1: number, turn0 = 0, turn1 = 0): Pose => ({
    ...rest, r: mix3(r0, r1, k), dr: mix3(d0, d1, k), bend: mix(bend0, bend1, k), turn: mix(turn0, turn1, k),
  });
  // Attacks start at the moment of the blow or shot, so the cycle begins just before the strike.
  const hit = swing(0.55 + t / 1.0);
  switch (stance) {
    case 'worker': {
      if (anim === 'work' && tool === 'axe') return { ...strike([-0.3, 0.3, -0.02], [-0.45, 0.75, -0.55], [0.06, -0.06, 0.42], [0.45, -0.12, 0.9], swing(t / 1.15), -0.05, 0.3, -0.55, 0.3), grip2: -0.14 };
      if ((anim === 'work' && tool === 'pick') || anim === 'attack') return { ...strike([-0.1, 0.42, 0.08], [0.05, 0.75, -0.7], [-0.02, -0.16, 0.42], [0, -0.3, 1], anim === 'attack' ? hit : swing(t / 1.25), -0.12, 0.5), grip2: -0.14 };
      if (anim === 'work' && tool === 'hammer') return { ...strike([-0.2, 0.16, 0.22], [0, 0.95, -0.25], [-0.08, -0.06, 0.4], [0.1, 0.1, 1], swing(t / 0.62), 0.12, 0.24), l: [0.14, -0.14, 0.36] };
      if (anim === 'work') return rest; // stooping to pick or hoe: the rig's own work clip
      // Between jobs the tool rides on the right shoulder: a worker always reads as a worker.
      return tool === 'basket' ? { ...rest, l: [0.16, -0.12, 0.3], dl: [0, 1, 0] } : { ...rest, r: [-0.23, -0.05, 0.2], dr: [-0.12, 0.62, -0.75] };
    }
    case 'staff':
      if (anim === 'attack') return { ...rest, r: [-0.2, 0.2, 0.34], dr: [0, 1, 0.12], l: [0.2, 0.06, 0.4], bend: -0.05 };
      return { ...rest, r: [-0.27, -0.06, 0.26 + (anim === 'walk' ? Math.sin(t * 6.3) * 0.07 : 0)], dr: [0.02, 1, anim === 'walk' ? Math.sin(t * 6.3) * 0.16 : 0.03] };
    case 'medic':
      return anim === 'attack' ? { ...rest, r: [-0.09, -0.02, 0.4], l: [0.09, -0.02, 0.4], bend: 0.16 } : rest;
    case 'bow': {
      if (anim !== 'attack') return { ...rest, l: [0.27, -0.24, 0.16], dl: [-0.12, 0.93, 0.35] };
      // Loose at t = 0, then reach for the string and draw to the cheek again.
      const draw = smooth(Math.min(1, Math.max(0, (t - 0.25) / 0.5)));
      return { ...rest, l: [0.16, 0.16, 0.5], dl: [-0.1, 1, 0.04], r: mix3([-0.02, 0.17, 0.32], [-0.12, 0.19, 0.12], draw), turn: -0.45 };
    }
    case 'sling': {
      if (anim !== 'attack') return { ...rest, r: [-0.26, -0.24, 0.1], dr: [0, -1, 0.05] };
      const a = t * 13;
      return { ...rest, r: [-0.24, 0.36, 0.08], dr: [Math.cos(a), 0.35, Math.sin(a)], l: [0.2, 0.05, 0.36], turn: -0.2 };
    }
    case 'throw':
      if (anim === 'attack') return { ...strike([-0.26, 0.3, -0.12], [0.02, 0.18, 1], [-0.08, 0.16, 0.46], [0.05, -0.1, 1], hit, -0.12, 0.22, -0.4, 0.25), l: [0.24, 0.04, 0.32] };
      return { ...rest, r: [-0.27, -0.06, 0.22], dr: [0.02, 1, 0.1] };
    case 'sword':
      if (anim === 'attack') return { ...strike([-0.3, 0.32, 0.02], [-0.3, 0.8, -0.5], [0.02, -0.08, 0.44], [0.55, -0.2, 0.8], hit, -0.05, 0.22, -0.35, 0.3), l: [0.2, 0.0, 0.28], dl: [0, 1, 0] };
      return { ...rest, r: [-0.26, -0.14, 0.24], dr: [0.08, 0.72, 0.6], l: [0.25, -0.04, 0.22], dl: [0, 1, 0] };
    case 'spear':
      if (anim === 'attack') return { ...strike([-0.24, 0.02, -0.04], [0.06, 0.05, 1], [-0.12, 0.02, 0.44], [0.06, 0.02, 1], hit, 0, 0.2, -0.45, 0.2), l: [0.2, 0.0, 0.28], dl: [0, 1, 0] };
      return { ...rest, r: [-0.27, -0.05, 0.24], dr: [0.02, 1, 0.06], l: [0.25, -0.04, 0.22], dl: [0, 1, 0] };
    case 'pike':
      if (anim === 'attack') return { ...strike([-0.22, -0.08, -0.06], [0.1, 0.08, 1], [-0.12, -0.04, 0.24], [0.1, 0.06, 1], hit, 0.05, 0.2, -0.5, -0.2), grip2: 0.36 };
      return { ...rest, r: [-0.25, -0.05, 0.24], dr: [0.02, 1, 0.02] };
    case 'heavy':
      if (anim === 'attack') return { ...strike([-0.12, 0.42, 0.04], [-0.3, 0.7, -0.65], [0.04, -0.12, 0.42], [0.3, -0.25, 0.95], hit, -0.15, 0.42, -0.3, 0.3), grip2: 0.24 };
      return { ...rest, r: [-0.16, -0.2, 0.28], dr: [0.62, 0.72, 0.1], grip2: 0.32 };
    case 'aim':
      // A crossbow in both hands: level at the cheek to shoot, across the body on the march.
      if (anim === 'attack') return { ...rest, r: [-0.1, 0.14, 0.24 - 0.05 * Math.max(0, 1 - t * 5)], dr: [0.06, 0.02, 1], grip2: 0.26, turn: -0.2 };
      return { ...rest, r: [-0.2, -0.16, 0.22], dr: [0.62, 0.42, 0.66], grip2: 0.26 };
  }
}

const Y = new Vector3(0, 1, 0);

/** Drives a figure's arms and spine over its clips, and aims what it holds. */
export interface Poser {
  before: () => void;
  after: (anim: FolkAnim, tool: Tool | 'none', dt: number) => void;
}

export function makePoser(inst: Object3D, spec: FolkSpec, team: string): Poser {
  const w = new Wardrobe(inst);
  const spine = w.bone('spine')!;
  const arms = (['R', 'L'] as const).map((s) => {
    const up = w.bone(`upper_arm${s}`)!, fore = w.bone(`forearm${s}`)!, hand = w.bone(`hand${s}`)!;
    return {
      sign: s === 'R' ? -1 : 1, shoulder: w.bone(`shoulder${s}`)!, up, fore, hand,
      upRest: up.quaternion.clone(), foreRest: fore.quaternion.clone(),
      l1: fore.position.length(), l2: hand.position.length(),
      weight: 0, at: new Vector3(), dir: new Vector3(0, 1, 0), item: new Group(), primed: false,
    };
  });
  const [right, left] = arms;
  const held = (k: Weapon | Tool | Offhand) => piece(`prop|${k}|${team}`, () => makeProp(k, team));
  for (const a of arms) {
    a.item.userData.loose = true; // turns in the hand (see stitch.ts)
    a.hand.add(a.item);
  }
  if (spec.right) right.item.add(held(spec.right));
  if (spec.left) left.item.add(held(spec.left));
  // The gatherer's tools; the last one used stays in hand between jobs.
  const tools = new Map<Tool, Object3D>();
  let shown: Tool | null = null;
  const show = (t: Tool) => {
    if (t === shown) return;
    if (shown) tools.get(shown)!.visible = false;
    let o = tools.get(t);
    if (!o) {
      o = held(t);
      (t === 'basket' ? left : right).item.add(o);
      tools.set(t, o);
    }
    o.visible = true;
    shown = t;
  };

  const driven = [spine, ...arms.flatMap((a) => [a.up, a.fore])];
  const saved = driven.map((b) => b.quaternion.clone());
  let last: FolkAnim = 'idle';
  let lastTool: Tool | 'none' = 'none';
  let time = 0;
  let bend = 0, turn = 0;
  const q = new Quaternion(), q2 = new Quaternion(), sq = new Quaternion();
  const v = new Vector3(), S = new Vector3(), T = new Vector3(), D = new Vector3(), P = new Vector3(), E = new Vector3();
  const e = new Euler();

  const solve = (a: (typeof arms)[number], target: V3 | undefined, dir: V3, k: number) => {
    a.weight += ((target ? 1 : 0) - a.weight) * k;
    a.dir.lerp(v.set(...dir).normalize(), k);
    if (a.dir.lengthSq() < 1e-4) a.dir.set(...dir);
    if (target) {
      if (a.primed) a.at.lerp(v.set(...target), k);
      else a.at.set(...target);
      a.primed = true;
    }
    if (a.weight > 0.01 && a.primed) {
      // Two-bone IK in the chest's frame: elbow down and out.
      sq.copy(a.shoulder.quaternion);
      S.copy(a.up.position).applyQuaternion(sq).add(a.shoulder.position);
      D.subVectors(a.at, S);
      const d = Math.min(a.l1 + a.l2 - 0.002, Math.max(Math.abs(a.l1 - a.l2) + 0.01, D.length()));
      D.normalize();
      const along = (a.l1 * a.l1 - a.l2 * a.l2 + d * d) / (2 * d);
      const out = Math.sqrt(Math.max(0, a.l1 * a.l1 - along * along));
      P.set(a.sign * 0.7, -1, -0.35);
      P.addScaledVector(D, -P.dot(D)).normalize();
      E.copy(S).addScaledVector(D, along).addScaledVector(P, out);
      T.copy(S).addScaledVector(D, d);
      // Upper arm: from its rest direction to the elbow, keeping the rest twist.
      sq.invert();
      v.copy(a.fore.position).applyQuaternion(a.upRest).normalize();
      P.subVectors(E, S).normalize().applyQuaternion(sq);
      q.setFromUnitVectors(v, P).multiply(a.upRest);
      a.up.quaternion.slerp(q, a.weight);
      // Forearm, in the (blended) upper arm's frame.
      q2.copy(a.shoulder.quaternion).multiply(q).invert();
      v.copy(a.hand.position).applyQuaternion(a.foreRest).normalize();
      P.subVectors(T, E).normalize().applyQuaternion(q2);
      q.setFromUnitVectors(v, P).multiply(a.foreRest);
      a.fore.quaternion.slerp(q, a.weight);
    }
    // Aim the item in the chest's frame whatever the hand is doing.
    if (a.item.children.length) {
      q.copy(a.shoulder.quaternion).multiply(a.up.quaternion).multiply(a.fore.quaternion).multiply(a.hand.quaternion).invert();
      a.item.quaternion.copy(q).multiply(q2.setFromUnitVectors(Y, v.copy(a.dir).normalize()));
      a.item.position.copy(a.hand.position).normalize().applyQuaternion(q2.copy(a.hand.quaternion).invert()).multiplyScalar(0.045);
    }
  };

  return {
    // The mixer skips tracks whose value did not change, so give it back what it last wrote.
    before() {
      driven.forEach((b, i) => b.quaternion.copy(saved[i]));
    },
    after(anim, tool, dt) {
      driven.forEach((b, i) => saved[i].copy(b.quaternion));
      if (anim !== last || tool !== lastTool) time = 0;
      last = anim;
      lastTool = tool;
      time += dt;
      if (spec.stance === 'worker') show(tool !== 'none' ? tool : shown ?? 'axe');
      const inUse: Tool | 'none' = tool !== 'none' ? tool : shown ?? 'none';
      const p = poseFor(spec.stance, anim, inUse, time);
      const k = 1 - Math.exp(-dt * (anim === 'attack' || anim === 'work' ? 22 : 9));
      bend += (p.bend - bend) * k;
      turn += (p.turn - turn) * k;
      spine.quaternion.multiply(q.setFromEuler(e.set(bend, turn, 0)));
      solve(right, p.r, p.dr, k);
      let l = p.l;
      if (p.grip2 !== undefined) l = [right.at.x + right.dir.x * p.grip2, right.at.y + right.dir.y * p.grip2, right.at.z + right.dir.z * p.grip2];
      solve(left, l, p.dl, k);
    },
  };
}
