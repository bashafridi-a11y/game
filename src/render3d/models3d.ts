import { isWorks, makeWorks } from './works3d';
import { youngField } from './fields';
import { AnimationMixer, BufferAttribute, CircleGeometry, Vector3, type BufferGeometry, Color, CylinderGeometry, Group, LoopOnce, Mesh, MeshStandardMaterial, type AnimationAction, type AnimationClip, type Material, type Object3D } from 'three';
import { eraStyle } from '../entities/eras';
import { KINDS, type EntityKind } from '../entities/types';
import type { Assets } from './assets';
import { gaitFor, makeGait, type GaitRig } from './gait';
import { FACE_Z, buildingSpec, unitSpec, type Team } from './catalog';
import { adornRank, adornRider, boneOf, dressHorse } from './gear';
import { dressFolk, makePoser, makeVisor, wearHat, type Load, type Poser } from './folk';
import { makeProp } from './props';
import { type Action, makeAction } from './action';
import { CART_WHEEL } from './places3d';
import { fitTrim, hasTrim } from './trims3d';
import { makeTown } from './town3d';
import { craftPaint, repaint } from './craftKit';
import { LOOKS } from './nations3d';
import { type Waterline, waterline } from './wake';
import { stitch } from './stitch';
import { lightFigure } from './figureShade';
import { pbrTex, realSurface, surfaceSet } from './pbr';
import type { Anim3, Tool3 } from './units3d';

/**
 * Scene objects: animated units (sculpted figures, dressed
 * villagers, mounts and vehicles) and buildings, all re-skinned with photo PBR
 * materials (see pbr.ts).
 */

/** Swap every material under `root` for its photo-textured counterpart. */
function reskin(root: Object3D, mode: 'building' | 'vehicle', era: number, team: Team, color: string): void {
  const set = surfaceSet(eraStyle(era), team);
  root.traverse((o) => {
    const mesh = o as Mesh;
    if (!mesh.isMesh) return;
    const mats = (Array.isArray(mesh.material) ? mesh.material : [mesh.material]).map((m: Material) => realSurface(m, mode, set, color));
    mesh.material = Array.isArray(mesh.material) ? mats : mats[0];
  });
}

export interface ModelUnit {
  root: Group;
  body: Group;
  height: number;
  /** Turrets, barrels and throwing arms, for machines that have them. */
  action: Action | null;
  /** Ships: the hull at the waterline, in tiles. */
  hull?: Waterline;
  /** Ships that fight with guns along their sides turn a flank to the enemy. */
  broadside?: boolean;
  /** Ships: where funnels smoke. */
  funnels: Object3D[];
  update: (anim: Anim3, dt: number, tool: Tool3, load?: Load | null, speed?: number) => void;
  die: () => void;
  /** Flyers: tip the craft about its own middle (after `update`). `bank` rolls into a turn, `pitch` raises the nose. */
  lean?: (yaw: number, bank: number, pitch: number) => void;
  /** How fast propellers, rotors and radars turn, 0 to 1. */
  throttle: (k: number) => void;
}

const hulls = new Map<string, Waterline>();
const ownerCache = new Map<string, MeshStandardMaterial>();
/**
 * Owner-colour parts of the realistic rigs: their texture is a lifted grey whose alpha is 0 where
 * the owner's colour goes, drawn as rgb * mix(owner, white, alpha).
 */
/**
 * Team colour on a rig's owner-masked cloth. `ornate` 1 is a parade caparison (gold hem and an
 * embroidered lattice); 0 is a plain wool uniform with a deeper dye and only a thin piped edge.
 */
function ownerMaterial(src: MeshStandardMaterial, color: string, ornate = 1): MeshStandardMaterial {
  const key = `${src.uuid}|${color}|${ornate}`;
  let m = ownerCache.get(key);
  if (m) return m;
  m = src.clone();
  m.transparent = false;
  m.alphaTest = 0;
  const owner = { value: new Color(color) };
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uOwner = owner;
    sh.uniforms.uOrnate = { value: ornate };
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform vec3 uOwner;\nuniform float uOrnate;')
      .replace('#include <map_fragment>', `#ifdef USE_MAP
  vec4 ownTex = texture2D(map, vMapUv);
  float cloth = 1.0 - ownTex.a;
  // Embroidery: gold hem where the cloth ends, and a lattice of small gold-and-pale motifs.
  float edgeA = 0.0;
  for (int k = 0; k < 4; k++) {
    vec2 o = vec2(k == 0 ? 1.0 : k == 1 ? -1.0 : 0.0, k == 2 ? 1.0 : k == 3 ? -1.0 : 0.0) * 0.012;
    edgeA = max(edgeA, texture2D(map, vMapUv + o).a);
  }
  float hem = cloth * smoothstep(0.3, 0.8, edgeA) * mix(0.35, 1.0, uOrnate);
  vec2 g = vMapUv * 44.0;
  vec2 cell = fract(vec2(g.x + g.y, g.x - g.y) * 0.5) - 0.5;
  float motif = cloth * uOrnate * (1.0 - smoothstep(0.045, 0.075, length(cell))) * 0.8;
  float ring = cloth * uOrnate * (1.0 - smoothstep(0.012, 0.03, abs(length(cell) - 0.3))) * 0.5;
  vec3 dye = mix(uOwner * 0.5 + vec3(0.02), uOwner * 0.78, uOrnate);
  vec3 col = ownTex.rgb * mix(dye, vec3(1.0), ownTex.a);
  col = mix(col, vec3(0.85, 0.62, 0.24) * ownTex.rgb * 1.1, max(motif, hem));
  col = mix(col, mix(uOwner, vec3(1.0), 0.5) * ownTex.rgb, ring * 0.45);
  diffuseColor.rgb *= col;
  diffuseColor.a = 1.0;
#endif`);
  };
  m.customProgramCacheKey = () => 'owner';
  ownerCache.set(key, m);
  return m;
}

/**
 * Smooth shading for the decimated rigs: average face normals over every vertex that shares a
 * position (UV seams split vertices, so plain computeVertexNormals would leave facets).
 */
function smoothByPosition(g: BufferGeometry): void {
  if (g.userData.smoothed) return;
  g.userData.smoothed = true;
  const pos = g.attributes.position;
  const idx = g.index;
  const n = new Float32Array(pos.count * 3);
  const key = (i: number) => `${pos.getX(i).toFixed(4)},${pos.getY(i).toFixed(4)},${pos.getZ(i).toFixed(4)}`;
  const groups = new Map<string, number[]>();
  for (let i = 0; i < pos.count; i++) {
    const k = key(i);
    const l = groups.get(k);
    if (l) l.push(i);
    else groups.set(k, [i]);
  }
  const a = new Vector3(), b = new Vector3(), c = new Vector3(), f = new Vector3();
  const tri = idx ? idx.count / 3 : pos.count / 3;
  for (let t = 0; t < tri; t++) {
    const i0 = idx ? idx.getX(t * 3) : t * 3, i1 = idx ? idx.getX(t * 3 + 1) : t * 3 + 1, i2 = idx ? idx.getX(t * 3 + 2) : t * 3 + 2;
    a.fromBufferAttribute(pos, i0);
    b.fromBufferAttribute(pos, i1);
    c.fromBufferAttribute(pos, i2);
    f.subVectors(c, b).cross(a.sub(b));
    for (const i of [i0, i1, i2]) {
      n[i * 3] += f.x;
      n[i * 3 + 1] += f.y;
      n[i * 3 + 2] += f.z;
    }
  }
  const out = new Float32Array(pos.count * 3);
  for (const list of groups.values()) {
    f.set(0, 0, 0);
    for (const i of list) f.x += n[i * 3], f.y += n[i * 3 + 1], f.z += n[i * 3 + 2];
    f.normalize();
    for (const i of list) out.set([f.x, f.y, f.z], i * 3);
  }
  g.setAttribute('normal', new BufferAttribute(out, 3));
}

const steelCache = new Map<string, MeshStandardMaterial>();
/**
 * The rigs' single baked texture holds armour, leather and hide alike. Light, unsaturated texels
 * are armour: make them polished metal so they catch the sky, and leave the rest matte.
 */
function steelMaterial(src: MeshStandardMaterial, grade = 1, tint?: string, pull = 0.85): MeshStandardMaterial {
  const ck = `${src.uuid}|${grade}|${tint ?? ''}|${pull}`;
  let m = steelCache.get(ck);
  if (m) return m;
  m = src.clone();
  m.metalness = 0;
  m.roughness = 0.75;
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uGrade = { value: grade };
    // Ceramic armour: a pale tint that keeps the baked shading.
    sh.uniforms.uTint = { value: new Color(tint ?? '#ffffff') };
    sh.uniforms.uTintK = { value: tint ? pull : 0 };
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
uniform float uGrade, uTintK;
uniform vec3 uTint;
float steelOf(vec3 c) {
  float l = dot(c, vec3(0.333));
  float s = max(c.r, max(c.g, c.b)) - min(c.r, min(c.g, c.b));
  return (1.0 - smoothstep(0.04, 0.12, s)) * smoothstep(0.18, 0.45, l);
}`)
      .replace('#include <map_fragment>', `#include <map_fragment>
  float steel = steelOf(diffuseColor.rgb);
  // Gold trim along every edge of the plate (where steel meets cloth or leather in the texture).
  float e = 0.0;
  for (int k = 0; k < 4; k++) {
    vec2 o = vec2(k == 0 ? 1.0 : k == 1 ? -1.0 : 0.0, k == 2 ? 1.0 : k == 3 ? -1.0 : 0.0) * 0.0045;
    e = max(e, abs(steel - steelOf(texture2D(map, vMapUv + o).rgb)));
  }
  // Upgrades and ranks gild the plate: plain field steel at grade 0, full parade trim at 1.
  float trim = smoothstep(0.25, 0.6, e) * step(0.2, steel + e) * mix(0.25, 1.0, uGrade);
  // Fluting and an etched band pattern across the plate.
  float flute = 0.5 + 0.5 * sin(vMapUv.x * 900.0 + sin(vMapUv.y * 40.0) * 3.0);
  float etch = step(0.82, fract(vMapUv.y * 60.0)) * step(0.5, fract(vMapUv.x * 120.0 + vMapUv.y * 120.0)) * smoothstep(0.3, 0.8, uGrade);
  vec3 plate = diffuseColor.rgb * (0.78 + 0.12 * flute);
  plate = mix(plate, vec3(0.95, 0.74, 0.32), etch * 0.55);
  diffuseColor.rgb = mix(diffuseColor.rgb, plate, steel);
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(1.0, 0.76, 0.3), trim);
  steel = max(steel, trim);
  float gold = max(trim, etch * steel);
  diffuseColor.rgb = mix(diffuseColor.rgb, uTint * clamp(0.45 + dot(diffuseColor.rgb, vec3(0.333)) * 4.0, 0.45, 1.0), uTintK);`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n  roughnessFactor = mix(roughnessFactor, mix(mix(0.42, 0.3, uGrade), 0.22, gold), steel);')
      .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\n  metalnessFactor = mix(metalnessFactor, 0.92, steel);');
  };
  m.customProgramCacheKey = () => 'rigsteel';
  steelCache.set(ck, m);
  return m;
}

/** People are drawn a little broader than life, and their guns larger, to read from above. */
const STOUT = 1.14;
const GUN = 1.25;

let seedCounter = 0;

const dyes = new Map<string, string>();
/** The owner's colour as dyed wool and linen: deeper and less bright than paint. */
function clothDye(color: string): string {
  let d = dyes.get(color);
  if (!d) {
    const hsl = { h: 0, s: 0, l: 0 };
    const c = new Color(color);
    c.getHSL(hsl);
    dyes.set(color, (d = `#${c.setHSL(hsl.h, hsl.s * 0.74, hsl.l * 0.92).getHexString()}`));
  }
  return d;
}

export function makeModelUnit(assets: Assets, kind: EntityKind, era: number, faction: string, color: string, rank = 0, gear = 0, variant = 0): ModelUnit | null {
  const spec = { ...unitSpec(kind, era, faction, variant) };
  rank = Math.max(rank, spec.minRank ?? 0);
  // Promotion dress on the hand-dressed soldiers: pauldrons when Blooded or up-armoured, and
  // Storied veterans and fully researched lines step up a grade of armour.
  if (spec.folk && kind !== 'worker' && kind !== 'healer' && (rank > 0 || gear > 0)) {
    const d = { ...spec.folk.dress };
    if ((rank >= 1 || gear >= 1) && !d.fur) d.pauldrons = true;
    if (rank >= 3 || gear >= 3) d.finish = d.finish === 'mail' || d.finish === 'plate' ? 'plate' : 'mail';
    spec.folk = { ...spec.folk, dress: d };
  }
  const elite = /rider-(knight|crusader)/.test(spec.ride ?? '');
  const dye = clothDye(color);
  const root = new Group();
  const body = new Group();
  root.add(body);
  let height = 0.8;
  let rideTop = 0;
  let rideMixer: AnimationMixer | null = null;
  let rideActions: Record<string, AnimationAction> = {};
  let rideCur = '';
  const hover = spec.hover ?? 0;
  let folkDress: ReturnType<typeof dressFolk> | null = null;
  let poser: Poser | null = null;
  let gait: GaitRig | null = null;
  /** The bone a sculpted soldier's gun hangs on. */
  let gun: Object3D | null = null;
  let hull: Waterline | undefined;
  let cartWheels: Object3D | null = null;
  {
    const v = assets.fitted(spec.ride, spec.rigH ? { height: spec.rigH } : { length: spec.rideLen ?? 1 }, spec.rideYaw ?? 0);
    if (!v) return null;
    if (spec.tack) dressHorse(v.children[0].children[0], spec.tack, dye, era);
    if (elite) adornRider(v.children[0].children[0], dye, !spec.hat);
    const rigScene = v.children[0].children[0];
    if (spec.rigH || /rider-/.test(spec.ride)) adornRank(rigScene, rank, dye, elite, spec.ride.includes('rider-'));
    if (spec.folk) {
      // The rig's own farming tool is one of ours now; hide it.
      rigScene.traverse((o) => {
        if ((o as Mesh).isMesh && /001/.test(((o as Mesh).material as Material).name)) o.visible = false;
      });
      rigScene.traverse((o) => {
        if ((o as Mesh).isMesh) smoothByPosition((o as Mesh).geometry);
      });
      folkDress = dressFolk(rigScene, spec.folk.dress, dye, variant * 5 + seedCounter++ % 5);
      poser = makePoser(rigScene, spec.folk, dye);
    }
    gait = makeGait(rigScene);
    if (spec.visor) makeVisor(rigScene, dye);
    if (spec.hat) wearHat(rigScene, spec.hat, dye, spec.visor ? 1.26 : 1.12);
    if (spec.bow) {
      // Upright in the left hand, held clear of the horse's neck.
      const hand = boneOf(rigScene, 'hand.L') ?? boneOf(rigScene, 'forearm.L');
      if (hand) {
        const bow = makeProp(spec.bow, dye);
        rigScene.updateMatrixWorld(true);
        bow.position.copy(rigScene.worldToLocal(hand.getWorldPosition(new Vector3()))).add(new Vector3(0.12, 0.08, 0.16));
        bow.rotation.set(0.15, 0.35, -0.15);
        bow.scale.setScalar(1.35);
        rigScene.add(bow);
        bow.updateMatrixWorld(true);
        hand.attach(bow);
      }
    }
    if (spec.team || spec.rack) {
      v.traverse((o) => {
        const mesh = o as Mesh;
        if (!mesh.isMesh) return;
        const mm = mesh.material as MeshStandardMaterial;
        if (/rider-|inf-|worker-/.test(spec.ride ?? '')) smoothByPosition(mesh.geometry);
        if (/horse/.test(mm.name)) {
          // A grafted rider's horse (tools/assets/recipes): a matte, less saturated coat, not steel.
          const m = mm.clone();
          const l = (m.color.r + m.color.g + m.color.b) / 3;
          m.color.lerp(new Color(l, l, l), 0.3).multiplyScalar(0.85);
          m.roughness = 0.65;
          m.metalness = 0;
          mesh.material = m;
        } else if (mm.name === 'craft') {
          mesh.material = craftPaint(color, mesh.geometry.userData.shade, LOOKS[faction]?.livery);
        } else if (mm.name === 'proc-owner') {
          // Procedural hulls: sails, strakes and stripes simply take the owner's colour.
          const m = mm.clone();
          m.color.set(dye).multiplyScalar(0.85);
          mesh.material = m;
        } else if (spec.team && /owner/.test(mm.name)) mesh.material = ownerMaterial(mm, dye, (elite ? [0.35, 0.6, 0.85, 1] : [0, 0.15, 0.4, 0.75])[rank] ?? 0);
        else if (/rider-|inf-/.test(spec.ride ?? '') && mm.map) mesh.material = steelMaterial(mm, Math.min(1, (elite ? 0.5 : 0.15) + gear * 0.17 + rank * 0.12), spec.tint ?? spec.dye, spec.tint ? 0.85 : 0.3);
      });
    }
    if (spec.real) reskin(v, 'vehicle', era, color.startsWith('#') && parseInt(color.slice(5, 7), 16) >= parseInt(color.slice(1, 3), 16) ? 'blue' : 'red', color);
    if (spec.held) {
      // The rig's clips aim a long gun with its `prop` bone (the gun lies along the bone's +Y, centred on it).
      const prop = v.getObjectByName('prop');
      if (prop) {
        const grip = new Group();
        grip.add(makeProp(spec.held, dye));
        grip.position.y = -0.3;
        prop.add(grip);
      }
    }
    if (spec.rigH || /rider-/.test(spec.ride)) {
      if (spec.rigH) v.scale.set(STOUT, 1, STOUT);
      lightFigure(v);
      gun = v.getObjectByName('prop') ?? null;
      stitch(v, `${kind}|${era}|${faction}|${color}|${rank}|${gear}|${variant}`);
    }
    body.add(v);
    const b = assets.box(spec.ride)!;
    const k = spec.rigH ? spec.rigH / b.size.y : (spec.rideLen ?? 1) / Math.max(b.size.x, b.size.z);
    rideTop = b.size.y * k;
    // Ships float: the model's own y = 0 is its waterline, so the hull below it sinks out of sight.
    const draught = spec.float ? Math.min(0, b.min.y) * k : 0;
    v.position.y = hover + draught;
    if (spec.float) {
      rideTop += draught;
      let w = hulls.get(spec.ride);
      if (!w) hulls.set(spec.ride, (w = waterline(assets.gltf(spec.ride)!.scene)));
      hull = { len: w.len * k, beam: w.beam * k, mid: w.mid * k };
    }
    if (spec.deck) {
      const d = assets.fitted(spec.deck.model, { length: spec.deck.len });
      if (d) {
        repaint(d, color, LOOKS[faction]?.livery);
        d.position.set(spec.deck.z, spec.deck.y, 0);
        d.rotation.y = Math.PI / 2;
        body.add(d);
      }
    }
    if (spec.tow) {
      // The horse steps forward into the shafts and the cart rolls behind it.
      const t = assets.fitted(spec.tow.model, { length: spec.tow.len }, FACE_Z);
      if (t) {
        repaint(t, color, LOOKS[faction]?.livery);
        v.position.x = 0.42;
        t.position.x = -0.3;
        body.add(t);
        cartWheels = t.getObjectByName('wheels') ?? null;
      }
    }
    if (hasTrim(spec.ride)) fitTrim(v.children[0].children[0], spec.ride, gear, rank, color, LOOKS[faction]?.livery);
    if (spec.rack) {
      // Rocket pods: two banks of launch tubes on a tilted frame over the rear deck.
      const len = spec.rideLen ?? 1;
      const metal = new MeshStandardMaterial({ color: '#4d5236', roughness: 0.55, metalness: 0.4, normalMap: pbrTex('metal_painted_n', false) });
      const dark = new MeshStandardMaterial({ color: '#15160f', roughness: 0.8 });
      const rack = new Group();
      const tube = new CylinderGeometry(0.022 * len, 0.022 * len, 0.42 * len, 10).rotateZ(Math.PI / 2);
      const cap = new CircleGeometry(0.019 * len, 10).rotateY(Math.PI / 2);
      for (let r = 0; r < 2; r++) for (let c = 0; c < 4; c++) {
        const t = new Mesh(tube, metal);
        t.position.set(0, r * 0.048 * len, (c - 1.5) * 0.048 * len);
        const h = new Mesh(cap, dark);
        h.position.set(0.211 * len, t.position.y, t.position.z);
        rack.add(t, h);
      }
      rack.rotation.z = 0.32;
      rack.position.set(-0.12 * len, hover + rideTop * 1.02, 0);
      rack.traverse((o) => (o.castShadow = true));
      body.add(rack);
      rideTop += 0.1 * len;
    }
    height = hover + rideTop;
    const clips = assets.gltf(spec.ride)!.animations;
    if (clips.length) {
      rideMixer = new AnimationMixer(v);
      const find = (re: RegExp) => clips.find((c) => re.test(c.name));
      const entries: Array<[string, AnimationClip | undefined]> = [
        // A ridden horse stands to attention rather than grazing.
        ['idle', spec.tack && !/rider-/.test(spec.ride) ? undefined : find(/\|Idle$|^idle$/)],
        ['walk', find(/\|Walk$|Tank_Forward|^move$/)],
        ['run', find(/Gallop$|Tank_Forward|^move$/)],
        ['attack', find(/Attack_Kick|Tank_Forward|^fight$|^work$/)],
        ['work', find(/^work$/)],
        ['die', find(/^die$/)],
      ];
      rideActions = Object.fromEntries(entries.filter(([, c]) => c).map(([n, c]) => [n, rideMixer!.clipAction(c!)]));
    }
  }

  const playRide = (name: string) => {
    if (name === rideCur) return;
    const a = rideActions[name] ?? rideActions.idle;
    if (!a) {
      rideActions[rideCur]?.fadeOut(0.3);
      rideCur = name;
      return;
    }
    a.reset().play();
    const prev = rideActions[rideCur];
    if (prev) a.crossFadeFrom(prev, 0.2, false);
    rideCur = name;
  };
  const action = makeAction(body);
  // Propellers, rotors and radars (air3d.ts) turn on their own axis.
  const spinners: Array<[Object3D, 'x' | 'y' | 'z', number]> = [];
  root.traverse((o) => {
    if (/^spin-[xyz]$/.test(o.name)) spinners.push([o, o.name[5] as 'x' | 'y' | 'z', KINDS[kind].flying ? 26 : 1.6]);
  });
  // Drone propellers.
  const rotors: Object3D[] = [];
  body.traverse((o) => {
    if (o.name === 'rotor') rotors.push(o);
  });
  // Banks of oars pull together; funnels mark where their smoke rises.
  const oars: Array<{ o: Object3D; z: number; y: number }> = [];
  const funnels: Object3D[] = [];
  body.traverse((o) => {
    if (o.name === 'stroke') oars.push({ o, z: o.position.z, y: o.position.y });
    else if (o.name === 'smoke') funnels.push(o);
  });
  let pull = 0;
  let beat = Math.random() * 6;
  const mounted = !gait && /rider-|horse/.test(spec.ride);
  let dead = false;
  let power = 1;
  // Random phase so crowds do not move in lockstep.
  const offset = Math.random() * 2;
  let first = true;

  // The craft hangs `hover` above its foot point; tipping must turn it there, not swing it like a bell.
  const pivot = new Vector3(0, hover + rideTop * 0.4, 0);
  const swung = new Vector3();
  return {
    root,
    body,
    height,
    action,
    hull,
    broadside: spec.broadside,
    funnels,
    lean: hover ? (yaw, bank, pitch) => {
      body.rotation.set(bank, yaw, pitch, 'YXZ');
      body.position.add(swung.copy(pivot).applyEuler(body.rotation).negate().add(pivot));
    } : undefined,
    throttle(k) {
      power = k;
    },
    update(anim, dt, tool, load = null, speed = 0) {
      const s = dt / 1000;
      const stride = anim === 'walk' ? gaitFor(speed, mounted) : { rate: 1, reach: 1 };
      if (!dead) {
        if (rideMixer) playRide(anim === 'walk' ? (kind === 'cavalry' || spec.ride?.includes('horse') ? 'run' : 'walk') : anim === 'attack' && spec.ride?.includes('Tank') ? 'idle' : anim === 'attack' ? (spec.folk ? 'idle' : 'attack') : anim === 'work' && rideActions.work && (tool === 'basket' || tool === 'hoe') ? 'work' : 'idle');
        for (const [o, axis, rate] of spinners) o.rotation[axis] += rate * s * power;
        if (cartWheels && anim === 'walk') cartWheels.rotation.x += (speed / CART_WHEEL) * s;
        for (const r of rotors) r.rotation.y += s * 34 * power;
        if (oars.length) {
          pull += ((anim === 'walk' ? 1 : 0) - pull) * (1 - Math.exp(-s / 0.35));
          beat += s * 3.6;
          // Blades drive aft in the water, then lift and swing forward.
          for (const r of oars) {
            r.o.position.z = r.z + Math.cos(beat) * 0.62 * pull;
            r.o.position.y = r.y + Math.max(-0.12, -Math.sin(beat) * 0.6) * pull;
          }
        }
        if (hover) body.position.set(0, Math.sin(performance.now() / 450 + offset * 3) * 0.04, 0);
      }
      if (first && rideMixer) {
        rideMixer.update(offset);
        first = false;
      }
      if (!dead) {
        if (gait || mounted) (rideActions.run ?? rideActions.walk)?.setEffectiveTimeScale(stride.rate);
        gait?.before();
        poser?.before();
      }
      rideMixer?.update(s);
      gun?.scale.setScalar(GUN);
      if (!dead) {
        gait?.after(stride.reach, s);
        poser?.after(anim, tool, s);
        if (kind === 'worker') folkDress?.setLoad(load);
      }
    },
    die() {
      if (!dead) {
        // Hand the limbs back to the fall.
        gait?.before();
        poser?.before();
      }
      dead = true;
      const d = rideActions.die;
      if (d && rideMixer) {
        d.setLoop(LoopOnce, 1);
        d.clampWhenFinished = true;
        d.reset().play();
        const prev = rideActions[rideCur];
        if (prev && prev !== d) d.crossFadeFrom(prev, 0.2, false);
        rideCur = 'die';
      }
    },
  };
}

export interface ModelBuilding {
  root: Group;
  /** The part that rises during construction. */
  model: Object3D;
  scaffold: Object3D | null;
  height: number;
  /** Fortifications only: see FortModel. */
  muzzle?: number;
  turret?: Object3D;
  /** A big dish that turns on its pedestal (satellite station). */
  dish?: Object3D;
  /** Where chimneys and hearths smoke, in building space. */
  smoke?: Vector3[];
}

export function makeModelBuilding(assets: Assets, kind: EntityKind, era: number, size: number, team: Team, variant: number, faction = '', level = 1): ModelBuilding | null {
  if (kind === 'farm') {
    // Ploughed at once, then the crop comes up as the work goes on.
    const { bed, shoots } = youngField(size);
    const root = new Group();
    root.add(bed, shoots);
    return { root, model: shoots, scaffold: null, height: 0.3 };
  }
  if (isWorks(kind)) {
    // The buildings of the trades and arms, with loaded models (horses, engines) standing in their yards.
    const works = makeWorks(assets, kind, era, size, team, faction, level);
    for (const p of works.props) if (p.name.startsWith('proc/')) repaint(p, team === 'blue' ? '#3f6fb0' : '#b0402f');
    const root = new Group();
    root.add(works.model, works.scaffold);
    return { root, ...works };
  }
  const town = makeTown(kind, era, size, team, variant, faction);
  if (town) {
    const root = new Group();
    town.scaffold.visible = false;
    root.add(town.model, town.scaffold);
    return { root, ...town };
  }
  const spec = buildingSpec(kind, era, team, variant);
  const model = assets.fitted(spec.model, { footprint: size * spec.fill }, spec.yaw ?? 0);
  if (!model) return null;
  const teamColor = team === 'blue' ? '#3f6fb0' : '#b0402f';
  reskin(model, 'building', era, team, teamColor);
  const root = new Group();
  const rise = new Group();
  rise.add(model);
  root.add(rise);
  const b = assets.box(spec.model)!;
  const height = (b.size.y * size * spec.fill) / Math.max(b.size.x, b.size.z);
  if (spec.flag) {
    const f = assets.fitted(`hex/flag_${team}`, { height: Math.min(1.1, 0.45 + size * 0.2) });
    if (f) {
      f.position.set(size * 0.44, 0, -size * 0.44);
      rise.add(f);
    }
  }
  for (const [name, x, z, s] of spec.props ?? []) {
    const p = assets.fitted(name, { footprint: s });
    if (p) {
      if (!name.startsWith('ph/')) reskin(p, 'building', era, team, teamColor);
      p.position.set(x * size, 0, z * size);
      rise.add(p);
    }
  }
  const scaffold = assets.fitted('hex/scaffolding', { footprint: size * 0.95 });
  if (scaffold) {
    reskin(scaffold, 'building', 1, team, teamColor);
    scaffold.visible = false;
    root.add(scaffold);
  }
  return { root, model: rise, scaffold, height };
}

export function makeRubble(assets: Assets, size: number): Object3D | null {
  const r = assets.fitted('hex/destroyed', { footprint: size * 0.9 });
  if (r) reskin(r, 'building', 1, 'red', '#6a5a4a');
  return r;
}
