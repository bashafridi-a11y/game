import {
  BoxGeometry,
  Color,
  ConeGeometry,
  CylinderGeometry,
  Group,
  Mesh,
  MeshStandardMaterial,
  SphereGeometry,
  TorusGeometry,
  type BufferGeometry,
  type Material,
  type Object3D,
  type SkinnedMesh,
} from 'three';
import type { Assets } from './assets';
import { dressSoldier, makeLance, makeSabre, type Kit } from './gear';
import { pbrTex } from './pbr';

/**
 * Realistic-proportion soldiers and workers: the Quaternius Universal
 * Animation Library mannequin (CC0, 1.83 m, ~60 animations across UAL 1 and 2)
 * dressed by a shader that paints clothing regions from the bind pose (tunic in
 * team colour, trousers, belt, boots, skin, hair, mail or plate), plus helmets,
 * weapons and tools built as small PBR meshes and attached to the hand and
 * head bones.
 */
export type Armor = 'none' | 'leather' | 'mail' | 'plate' | 'modern' | 'robe';
export type Helmet = 'none' | 'hood' | 'cap' | 'kettle' | 'great' | 'steel' | 'visor';
export type Weapon =
  | 'club' | 'spear' | 'javelin' | 'axe' | 'greataxe' | 'sword' | 'halberd' | 'bow' | 'crossbow' | 'musket' | 'rifle'
  | 'smg' | 'staff' | 'wrench' | 'warhammer' | 'shotgun' | 'blaster' | 'lance' | 'sabre' | 'carbine';
export type Offhand = 'none' | 'shield_round' | 'shield_kite' | 'shield_riot' | 'bow';

export interface Outfit {
  armor: Armor;
  helmet: Helmet;
  /** Trouser colour. */
  pants: string;
  /** Sleeves to the wrist. */
  long?: boolean;
  /** Bare chest (Stone Age furs). */
  furs?: boolean;
  skin?: number;
  /** White cross-belts over the coat (musketeers). */
  belts?: boolean;
  /** Extra kit: cloak, plume, quiver, scabbard, pauldrons, pack. */
  kit?: Kit;
}

export const HUMAN_HEIGHT = 1.83;

const VERT = `
varying vec3 vBind;
`;
const FRAG = `
varying vec3 vBind;
uniform vec3 uTeam, uPants, uSkin, uHair;
uniform float uArmor, uLong, uFurs, uBeard, uHairStyle, uBelts;
uniform sampler2D tCloth, tLeather;
float h3(vec3 p) { return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
`;
// Region masks in the T-pose bind space (metres, +Z forward, +Y up).
const PAINT = `
{
  vec3 b = vBind;
  float ax = abs(b.x);
  float head = step(1.53, b.y) * step(ax, 0.16);
  float hand = step(0.66, ax);
  float fore = step(0.42, ax) * (1.0 - hand);
  float upper = step(0.19, ax) * step(1.25, b.y) * (1.0 - fore - hand);
  float torso = step(0.95, b.y) * step(b.y, 1.53) * (1.0 - upper - fore - hand);
  float belt = step(0.9, b.y) * step(b.y, 0.99) * step(ax, 0.2);
  float legs = step(b.y, 0.95) * step(0.12, b.y);
  float boots = step(b.y, 0.12);
  // Hair: crop, long (to the shoulders) or shaved; covers the crown, the back and over the ears.
  float hairTop = step(1.765, b.y) + step(b.z, 0.0) * step(mix(1.66, 1.52, step(0.5, uHairStyle)), b.y) + step(0.085, ax) * step(1.67, b.y) * step(b.z, 0.07);
  float hair = head * clamp(hairTop, 0.0, 1.0) * step(uHairStyle, 1.5);
  vec3 skin = uSkin;
  vec2 cuv = vec2(b.x + b.z, b.y) * 3.0;
  vec3 cloth = texture2D(tCloth, cuv).rgb;
  float clothL = dot(cloth, vec3(0.333)) * 1.6;
  vec3 leather = texture2D(tLeather, cuv * 0.7).rgb * 0.55;
  vec3 tunic = uTeam * (0.55 + 0.45 * clothL);
  vec3 trousers = uPants * (0.6 + 0.4 * clothL);
  // Mail: tight ring pattern; plate: smooth polished steel; modern: olive fatigues with webbing.
  float rings = 0.75 + 0.25 * sin(b.x * 420.0) * sin(b.y * 420.0);
  vec3 mail = vec3(0.42, 0.43, 0.45) * rings;
  vec3 plate = vec3(0.4, 0.41, 0.43);
  vec3 col = skin;
  float rough = 0.6;
  float metal = 0.0;
  vec3 body = tunic;
  float tabard = step(ax, 0.13) * step(0.02, b.z);
  if (uArmor > 1.5 && uArmor < 2.5) { body = mix(mail, tunic, tabard); metal = 0.7 * (1.0 - tabard); rough = mix(0.45, 0.85, tabard); }
  else if (uArmor > 2.5 && uArmor < 3.5) { body = mix(plate, tunic, tabard * 0.9); metal = 0.85 * (1.0 - tabard); rough = mix(0.3, 0.85, tabard); }
  else if (uArmor > 3.5 && uArmor < 4.5) { body = mix(vec3(0.26, 0.28, 0.2) * (0.7 + 0.5 * clothL), tunic, step(ax, 0.09) * step(1.25, b.y)); rough = 0.9; }
  else if (uArmor > 0.5 && uArmor < 1.5) { body = mix(leather * 1.3, tunic, step(1.35, b.y)); rough = 0.75; }
  else { rough = 0.88; }
  if (uFurs > 0.5) body = mix(skin, vec3(0.32, 0.22, 0.13) * (0.6 + clothL * 0.5), step(b.y, 1.18) + step(0.08, ax) * step(1.38, b.y) * step(b.y, 1.5));
  col = mix(col, body, torso);
  col = mix(col, uArmor > 2.5 && uArmor < 3.5 ? plate : tunic, upper);
  col = mix(col, uLong > 0.5 ? (uArmor > 1.5 && uArmor < 3.5 ? mail : tunic * 0.9) : skin, fore);
  col = mix(col, trousers, legs);
  col = mix(col, uArmor > 2.5 && uArmor < 3.5 ? plate * 0.9 : trousers, legs * step(0.5, uArmor) * step(2.5, uArmor) * step(uArmor, 3.5));
  col = mix(col, leather * 0.8, belt);
  // Cross-belts and brass buttons on a coat.
  float xb = (step(abs(b.x - (b.y - 1.2) * 0.75), 0.022) + step(abs(-b.x - (b.y - 1.2) * 0.75), 0.022)) * torso * uBelts;
  col = mix(col, vec3(0.86, 0.84, 0.78), clamp(xb, 0.0, 1.0));
  float btn = torso * uBelts * step(0.04, b.z) * step(ax, 0.012) * step(fract(b.y * 14.0), 0.35);
  col = mix(col, vec3(0.78, 0.62, 0.28), btn);
  col = mix(col, leather * 0.7, boots);
  col = mix(col, uHair, hair);
  // Face: eyes, brows, nose shading, lips and an optional beard (front of the head, +Z).
  float face = head * smoothstep(0.05, 0.085, b.z);
  float eye = 1.0 - smoothstep(0.007, 0.011, length(vec2(ax - 0.036, (b.y - 1.700) * 1.4)));
  float iris = 1.0 - smoothstep(0.003, 0.0055, length(vec2(ax - 0.036, b.y - 1.700)));
  float brow = step(abs(b.y - 1.727 + (ax - 0.04) * 0.15), 0.0055) * step(0.016, ax) * step(ax, 0.06);
  float lips = step(abs(b.y - 1.614), 0.0055) * (1.0 - smoothstep(0.018, 0.026, ax));
  float nose = step(1.632, b.y) * step(b.y, 1.69) * smoothstep(0.004, 0.016, ax) * step(ax, 0.022);
  float beard = uBeard * step(b.y, 1.648) * smoothstep(0.03, 0.06, b.z) * (1.0 - lips) * step(ax, 0.075);
  float cheek = (1.0 - smoothstep(0.0, 0.025, length(vec2(ax - 0.05, b.y - 1.655))));
  vec3 fc = col;
  fc = mix(fc, fc * vec3(1.06, 0.92, 0.9), cheek * 0.5);
  fc = mix(fc, fc * 0.82, nose * 0.6);
  fc = mix(fc, vec3(0.92, 0.9, 0.86), eye);
  fc = mix(fc, vec3(0.08, 0.06, 0.05), iris);
  fc = mix(fc, uHair * 0.8, brow);
  fc = mix(fc, col * vec3(0.72, 0.45, 0.42), lips);
  fc = mix(fc, uHair * 0.9, beard);
  col = mix(col, fc, face * (1.0 - hair));
  col = mix(col, uArmor > 3.5 && uArmor < 4.5 ? vec3(0.08) : col, hand * step(3.5, uArmor));
  float skinMask = (1.0 - torso - upper - legs - boots - belt) * (1.0 - hair);
  metal *= torso;
  rough = mix(0.88, rough, torso);
  rough = mix(rough, 0.55, skinMask);
  diffuseColor.rgb = col * (0.94 + 0.12 * h3(floor(b * 40.0)));
  metalnessFactor = metal;
  roughnessFactor = rough;
}
`;

const outfitCache = new Map<string, Material>();
const SKINS = ['#c99b7d', '#a8765a', '#7d5440', '#e0b598', '#5e3d2c'];
const HAIRS = ['#2a1d14', '#4a3222', '#141110', '#6b4a2e', '#8a8070'];

function outfitMaterial(src: Material, o: Outfit, team: string, seed: number): Material {
  const key = `${src.uuid}|${JSON.stringify(o)}|${team}|${seed % 15}`;
  const hit = outfitCache.get(key);
  if (hit) return hit;
  const m = new MeshStandardMaterial({ color: '#ffffff', roughness: 0.7, metalness: 0 });
  const armorId = { none: 0, leather: 1, mail: 2, plate: 3, modern: 4, robe: 0 }[o.armor];
  const uniforms = {
    uTeam: { value: new Color(team).multiplyScalar(0.85) },
    uPants: { value: new Color(o.pants) },
    uSkin: { value: new Color(SKINS[(o.skin ?? seed) % SKINS.length]) },
    uHair: { value: new Color(HAIRS[seed % HAIRS.length]) },
    uArmor: { value: armorId },
    uLong: { value: o.long || o.armor === 'robe' ? 1 : 0 },
    uFurs: { value: o.furs ? 1 : 0 },
    uBelts: { value: o.belts ? 1 : 0 },
    uBeard: { value: (seed * 7) % 3 === 0 ? 1 : 0 },
    uHairStyle: { value: [0, 0, 1, 0, 2][(seed * 3) % 5] },
    tCloth: { value: pbrTex('plaster_c') },
    tLeather: { value: pbrTex('wood_dark_c') },
  };
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, uniforms);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>\n${VERT}`)
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvBind = position;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>\n${FRAG}`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>')
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\n${PAINT}`);
  };
  m.customProgramCacheKey = () => 'outfit';
  outfitCache.set(key, m);
  return m;
}

// --- Props: weapons, tools, helmets (metres, built along +Y from the grip) ---

let propMats: Record<'steel' | 'dark' | 'wood' | 'leather' | 'brass' | 'black' | 'cloth', MeshStandardMaterial> | null = null;
function mats() {
  if (propMats) return propMats;
  const metalN = pbrTex('metal_worn_n', false);
  propMats = {
    steel: new MeshStandardMaterial({ color: '#b9bcc0', metalness: 0.95, roughness: 0.32, normalMap: metalN }),
    dark: new MeshStandardMaterial({ color: '#4a4d52', metalness: 0.8, roughness: 0.45, normalMap: metalN }),
    wood: new MeshStandardMaterial({ map: pbrTex('wood_dark_c'), normalMap: pbrTex('wood_dark_n', false), roughness: 0.8 }),
    leather: new MeshStandardMaterial({ color: '#4a3020', roughness: 0.75 }),
    brass: new MeshStandardMaterial({ color: '#b08a3a', metalness: 0.9, roughness: 0.35 }),
    black: new MeshStandardMaterial({ color: '#1d1f22', metalness: 0.5, roughness: 0.5 }),
    cloth: new MeshStandardMaterial({ color: '#6b5a44', roughness: 0.95 }),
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

/** A hand-held prop, oriented along +Y from the grip point. */
export function makeProp(kind: Weapon | 'axe_tool' | 'pick' | 'hammer' | 'basket' | Offhand, team: string): Object3D {
  const M = mats();
  const g = new Group();
  const shaft = (len: number, r = 0.016, m: Material = M.wood) => part(new CylinderGeometry(r, r, len, 6), m, 0, len / 2 - 0.15);
  switch (kind) {
    case 'club': g.add(part(new CylinderGeometry(0.045, 0.022, 0.6, 7), M.wood, 0, 0.18)); break;
    case 'spear': case 'javelin':
      g.add(shaft(kind === 'spear' ? 1.9 : 1.4), part(new ConeGeometry(0.035, 0.2, 4), M.steel, 0, (kind === 'spear' ? 1.9 : 1.4) - 0.05));
      break;
    case 'axe': case 'axe_tool':
      g.add(shaft(0.75), part(new BoxGeometry(0.03, 0.16, 0.18), M.steel, 0, 0.5, 0.08));
      break;
    case 'greataxe':
      g.add(shaft(1.3), part(new BoxGeometry(0.035, 0.3, 0.3), M.steel, 0, 0.95, 0.12));
      break;
    case 'pick':
      g.add(shaft(0.8), part(new BoxGeometry(0.03, 0.04, 0.5), M.dark, 0, 0.6, 0));
      break;
    case 'hammer': case 'warhammer':
      g.add(shaft(kind === 'hammer' ? 0.45 : 1.1), part(new BoxGeometry(0.08, 0.08, kind === 'hammer' ? 0.14 : 0.24), M.dark, 0, kind === 'hammer' ? 0.28 : 0.9));
      break;
    case 'sword':
      g.add(part(new CylinderGeometry(0.016, 0.016, 0.14, 6), M.leather, 0, 0.0), part(new BoxGeometry(0.2, 0.025, 0.03), M.brass, 0, 0.08));
      g.add(part(new BoxGeometry(0.05, 0.75, 0.008), M.steel, 0, 0.47));
      break;
    case 'halberd':
      g.add(shaft(2.0), part(new BoxGeometry(0.02, 0.25, 0.22), M.steel, 0, 1.6, 0.1), part(new ConeGeometry(0.03, 0.25, 4), M.steel, 0, 1.95));
      break;
    case 'staff':
      g.add(shaft(1.7, 0.02), part(new SphereGeometry(0.05, 10, 8), M.brass, 0, 1.58));
      break;
    case 'wrench':
      g.add(part(new BoxGeometry(0.04, 0.45, 0.02), M.dark, 0, 0.15), part(new TorusGeometry(0.05, 0.015, 6, 10, 4.5), M.dark, 0, 0.4));
      break;
    case 'lance': return makeLance(team);
    case 'sabre': return makeSabre();
    case 'musket': case 'carbine': case 'rifle': case 'smg': case 'shotgun': case 'blaster': case 'crossbow': {
      // Long guns lie along +Y from the trigger hand; stock behind, barrel ahead.
      const len = kind === 'smg' ? 0.55 : kind === 'carbine' ? 0.95 : kind === 'musket' ? 1.35 : kind === 'crossbow' ? 0.8 : 1.05;
      const body = kind === 'blaster' ? M.black : kind === 'crossbow' || kind === 'musket' || kind === 'carbine' ? M.wood : M.dark;
      g.add(part(new BoxGeometry(0.05, len * 0.6, 0.09), body, 0, len * 0.1));
      g.add(part(new CylinderGeometry(0.014, 0.014, len * 0.55, 6), kind === 'blaster' ? M.brass : M.dark, 0, len * 0.6, 0.02));
      if (kind === 'crossbow') g.add(part(new BoxGeometry(0.6, 0.03, 0.03), M.wood, 0, len * 0.45));
      if (kind === 'smg' || kind === 'rifle') g.add(part(new BoxGeometry(0.03, 0.06, 0.12), M.black, 0, 0.12, -0.07));
      break;
    }
    case 'bow': {
      const arc = part(new TorusGeometry(0.62, 0.014, 5, 18, 2.1), M.wood, 0, 0, 0, 0, 0);
      arc.rotation.z = Math.PI / 2 - 1.05;
      arc.position.x = -0.55;
      g.add(arc);
      break;
    }
    case 'shield_round': {
      const s = part(new CylinderGeometry(0.33, 0.33, 0.04, 18), new MeshStandardMaterial({ map: pbrTex('wood_planks_c'), color: new Color(team).lerp(new Color('#ffffff'), 0.35), roughness: 0.8 }), 0, 0.05, 0.08, Math.PI / 2);
      g.add(s, part(new SphereGeometry(0.06, 8, 6), M.steel, 0, 0.05, 0.1));
      break;
    }
    case 'shield_kite': {
      const face = new MeshStandardMaterial({ color: new Color(team).multiplyScalar(0.85), roughness: 0.65 });
      const s = part(new ConeGeometry(0.32, 0.9, 3, 1), face, 0, -0.05, 0.08);
      s.scale.z = 0.12;
      s.rotation.x = Math.PI;
      g.add(s);
      break;
    }
    case 'shield_riot':
      g.add(part(new BoxGeometry(0.5, 0.9, 0.03), new MeshStandardMaterial({ color: '#2a3036', metalness: 0.6, roughness: 0.4, transparent: true, opacity: 0.85 }), 0, 0.1, 0.1));
      break;
    case 'basket':
      g.add(part(new CylinderGeometry(0.14, 0.1, 0.14, 10, 1, true), M.cloth, 0, -0.05, 0.1));
      break;
    default: break;
  }
  return g;
}

function makeHelmet(h: Helmet): Object3D | null {
  if (h === 'none') return null;
  const M = mats();
  const g = new Group();
  const r = 0.125;
  if (h === 'hood') {
    const hood = part(new SphereGeometry(r * 1.12, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.62), M.cloth, 0, 0.1, -0.01);
    g.add(hood);
  } else if (h === 'cap') {
    g.add(part(new SphereGeometry(r * 1.05, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2), M.leather, 0, 0.1, 0));
  } else if (h === 'kettle') {
    g.add(part(new SphereGeometry(r * 1.05, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2), M.steel, 0, 0.11, 0), part(new CylinderGeometry(r * 1.8, r * 1.8, 0.012, 16), M.steel, 0, 0.11, 0));
  } else if (h === 'great') {
    g.add(part(new CylinderGeometry(r * 1.05, r * 1.08, 0.3, 14), M.steel, 0, 0.1, 0.0), part(new BoxGeometry(0.2, 0.015, 0.02), M.black, 0, 0.12, r * 1.06));
  } else if (h === 'steel') {
    g.add(part(new SphereGeometry(r * 1.15, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2), new MeshStandardMaterial({ color: '#4b5140', roughness: 0.8 }), 0, 0.1, 0));
  } else {
    g.add(part(new SphereGeometry(r * 1.2, 14, 10), new MeshStandardMaterial({ color: '#d8dcdf', roughness: 0.3, metalness: 0.3 }), 0, 0.11, 0));
    g.add(part(new SphereGeometry(r * 0.9, 12, 8, -0.9, 1.8, 0.9, 1.0), new MeshStandardMaterial({ color: '#203040', roughness: 0.1, metalness: 0.9 }), 0, 0.11, 0.03));
  }
  return g;
}

export interface Human {
  root: Object3D;
  /** Bone lookup by name, e.g. hand_r (Unreal-style skeleton). */
  bone: (name: string) => Object3D | undefined;
}

let seedCounter = 0;

export function makeHuman(assets: Assets, outfit: Outfit, team: string, height: number): Human | null {
  const inst = assets.instance('human/mannequin');
  if (!inst) return null;
  const seed = seedCounter++;
  inst.traverse((o) => {
    const sm = o as SkinnedMesh;
    if (!sm.isMesh) return;
    sm.material = outfitMaterial(sm.material as Material, outfit, team, seed);
    sm.castShadow = true;
    sm.receiveShadow = true;
    sm.frustumCulled = false;
  });
  if (outfit.kit) dressSoldier(inst, outfit.kit, team);
  // Natural variety: nobody in a crowd is quite the same height or build.
  const k = height / HUMAN_HEIGHT;
  const tall = 0.95 + ((seed * 37) % 11) / 100;
  const broad = 0.95 + ((seed * 53) % 13) / 100;
  inst.scale.set(k * broad, k * tall, k * broad);
  const bone = (name: string) => inst.getObjectByName(name);
  const helm = makeHelmet(outfit.helmet);
  const head = bone('Head');
  if (helm && head) head.add(helm);
  return { root: inst, bone };
}
