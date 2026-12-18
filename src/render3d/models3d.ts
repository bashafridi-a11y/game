import { AnimationMixer, BufferAttribute, CircleGeometry, Vector3, type BufferGeometry, Color, CylinderGeometry, Group, LoopOnce, Mesh, MeshStandardMaterial, type AnimationAction, type AnimationClip, type Material, type Object3D } from 'three';
import { eraStyle } from '../entities/eras';
import type { EntityKind } from '../entities/types';
import type { Assets } from './assets';
import { buildingSpec, clipFor, unitSpec, type Team } from './catalog';
import { adornRank, adornRider, dressHorse, upArmour } from './gear';
import { makeHuman, makeProp } from './human';
import { pbrTex, realSurface, surfaceSet } from './pbr';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import type { Anim3, Tool3 } from './units3d';

/**
 * Scene objects: animated units (realistic UAL mannequins with outfits and
 * props, mounts and vehicles) and buildings, all re-skinned with photo PBR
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

/** Props are built along +Y from the grip; this turns them to lie across the closed fist. */
const GRIP_X = Math.PI / 2;
const FACE_Z = Math.PI / 2;

export interface ModelUnit {
  root: Group;
  body: Group;
  height: number;
  update: (anim: Anim3, dt: number, tool: Tool3, carrying?: boolean) => void;
  die: () => void;
}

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
function steelMaterial(src: MeshStandardMaterial, grade = 1): MeshStandardMaterial {
  const ck = `${src.uuid}|${grade}`;
  let m = steelCache.get(ck);
  if (m) return m;
  m = src.clone();
  m.metalness = 0;
  m.roughness = 0.75;
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uGrade = { value: grade };
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
uniform float uGrade;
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
  float gold = max(trim, etch * steel);`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n  roughnessFactor = mix(roughnessFactor, mix(mix(0.42, 0.3, uGrade), 0.22, gold), steel);')
      .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\n  metalnessFactor = mix(metalnessFactor, 0.92, steel);');
  };
  m.customProgramCacheKey = () => 'rigsteel';
  steelCache.set(ck, m);
  return m;
}

export function makeModelUnit(assets: Assets, kind: EntityKind, era: number, faction: string, color: string, rank = 0, gear = 0, variant = 0): ModelUnit | null {
  const spec = { ...unitSpec(kind, era, faction, variant) };
  // Promotion dress on the hand-dressed mannequins: pauldrons when Blooded, a plume when
  // Hardened; Storied veterans and fully upgraded lines get heavier armour.
  if (spec.human && (rank > 0 || gear > 0)) {
    const o = spec.human.outfit;
    const kit = { ...o.kit };
    if (rank >= 1 && (o.armor === 'mail' || o.armor === 'plate' || o.armor === 'leather')) kit.pauldrons = true;
    if (rank >= 2) kit.plume = true;
    // Storied veterans and fully researched lines step up a grade of armour.
    const steps = (rank >= 3 ? 1 : 0) + (gear >= 3 ? 1 : 0);
    const ladder = ['leather', 'mail', 'plate'] as const;
    const at = ladder.indexOf(o.armor as (typeof ladder)[number]);
    const armor = at >= 0 ? ladder[Math.min(2, at + steps)] : o.armor;
    spec.human = { ...spec.human, outfit: { ...o, armor, kit } };
  }
  const elite = /rider-(knight|crusader)/.test(spec.ride ?? '');
  const root = new Group();
  const body = new Group();
  root.add(body);
  let height = 0.8;
  let rideTop = 0;
  let rideMixer: AnimationMixer | null = null;
  let rideActions: Record<string, AnimationAction> = {};
  let rideCur = '';
  const hover = spec.hover ?? 0;
  let rigInst: Object3D | null = null;
  if (spec.ride) {
    const v = assets.fitted(spec.ride, spec.rigH ? { height: spec.rigH } : { length: spec.rideLen ?? 1 }, spec.rideYaw ?? 0);
    if (!v) return null;
    if (spec.ride.includes('Horse')) {
      // Coat: matte, less saturated, with a fine hair-like normal texture; smooth
      // normals so the low-poly body reads as a rounded animal, not facets.
      v.traverse((o) => {
        const mesh = o as Mesh;
        if (!mesh.isMesh) return;
        if (!mesh.geometry.userData.smooth) {
          const g = mergeVertices(mesh.geometry.clone().deleteAttribute('normal'), 1e-3);
          g.computeVertexNormals();
          g.userData.smooth = true;
          mesh.geometry = g;
        }
        const m = (mesh.material as MeshStandardMaterial).clone();
        const l = (m.color.r + m.color.g + m.color.b) / 3;
        m.color.lerp(new Color(l, l, l), 0.35).multiplyScalar(l > 0.6 ? 0.72 : 0.85);
        m.roughness = 0.62;
        m.normalMap = pbrTex('plaster_n', false);
        m.normalScale.set(0.4, 0.4);
        mesh.material = m;
      });
    }
    if (spec.tack) dressHorse(v.children[0].children[0], spec.tack, color, era);
    if (elite) adornRider(v.children[0].children[0], color);
    if (spec.tools) rigInst = v.children[0].children[0];
    if (spec.rigH) adornRank(v.children[0].children[0], rank, color, elite, spec.ride.includes('rider-'));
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
        } else if (mm.name === 'proc-owner') {
          // Procedural hulls: sails, strakes and stripes simply take the owner's colour.
          const m = mm.clone();
          m.color.set(color).multiplyScalar(0.85);
          mesh.material = m;
        } else if (spec.team && /owner/.test(mm.name)) mesh.material = ownerMaterial(mm, color, (elite ? [0.35, 0.6, 0.85, 1] : [0, 0.15, 0.4, 0.75])[rank] ?? 0);
        else if (/rider-|inf-/.test(spec.ride ?? '') && mm.map) mesh.material = steelMaterial(mm, Math.min(1, (elite ? 0.5 : 0.15) + gear * 0.17 + rank * 0.12));
      });
    }
    if (spec.real) reskin(v, 'vehicle', era, color.startsWith('#') && parseInt(color.slice(5, 7), 16) >= parseInt(color.slice(1, 3), 16) ? 'blue' : 'red', color);
    if (spec.held) {
      // The rig's clips aim a long gun with its `prop` bone (the gun lies along the bone's +Y, centred on it).
      const prop = v.getObjectByName('prop');
      if (prop) {
        const grip = new Group();
        grip.add(makeProp(spec.held, color));
        grip.position.y = -0.3;
        prop.add(grip);
      }
    }
    body.add(v);
    const b = assets.box(spec.ride)!;
    const k = spec.rigH ? spec.rigH / b.size.y : (spec.rideLen ?? 1) / Math.max(b.size.x, b.size.z);
    rideTop = b.size.y * k;
    // Ships float: the model's own y = 0 is its waterline, so the hull below it sinks out of sight.
    const draught = spec.float ? Math.min(0, b.min.y) * k : 0;
    v.position.y = hover + draught;
    if (spec.float) rideTop += draught;
    if (spec.deck) {
      const d = assets.fitted(spec.deck.model, { length: spec.deck.len });
      if (d) {
        reskin(d, 'vehicle', era, color.startsWith('#') && parseInt(color.slice(5, 7), 16) >= parseInt(color.slice(1, 3), 16) ? 'blue' : 'red', color);
        d.position.y = spec.deck.y;
        body.add(d);
      }
    }
    if (!spec.rigH && !/horse/i.test(spec.ride) && (rank > 0 || gear > 0)) {
      const type = kind === 'tank' ? 'tank' : kind === 'aircraft' ? 'air' : /real\/(gaz|uaz)/.test(spec.ride) ? 'car' : kind === 'siege' ? 'siege' : null;
      if (type) {
        // Bounds from the asset's own box (hidden helper meshes would skew a scene-graph box),
        // turned by rideYaw into body space: forward +X, centred, standing on the ground.
        const yaw = spec.rideYaw ?? 0;
        const c = Math.abs(Math.cos(yaw)), sn = Math.abs(Math.sin(yaw));
        const hx = (b.size.x * c + b.size.z * sn) * k / 2, hz = (b.size.x * sn + b.size.z * c) * k / 2;
        // Some packs model the hull along Z: fit the kit along the long axis.
        const kitG = new Group();
        if (hz > hx) kitG.rotation.y = Math.PI / 2;
        const lx = Math.max(hx, hz), lz = Math.min(hx, hz);
        upArmour(kitG, { min: new Vector3(-lx, hover, -lz), max: new Vector3(lx, hover + rideTop, lz) }, gear, rank, color, type);
        body.add(kitG);
      }
    }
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

  let mixer: AnimationMixer | null = null;
  const actions = new Map<string, AnimationAction>();
  let current: AnimationAction | null = null;
  const tools: Partial<Record<Tool3, Object3D>> = {};
  let shownTool: Tool3 = 'none';
  if (spec.human) {
    const hum = makeHuman(assets, spec.human.outfit, color, spec.scale);
    if (!hum) return null;
    const c = hum.root;
    c.rotation.y = FACE_Z;
    if (spec.ride) {
      c.position.y = rideTop * (spec.seat ?? 0.6) - spec.scale * 0.2;
      c.position.x = -0.04;
    }
    body.add(c);
    const hold = (side: 'R' | 'L', prop?: Parameters<typeof makeProp>[0]) => {
      if (!prop) return null;
      const bone = hum.bone(side === 'R' ? 'hand_r' : 'hand_l');
      if (!bone) return null;
      const item = makeProp(prop, color);
      const grip = new Group();
      grip.add(item);
      grip.position.set(0, 0.08, side === 'R' ? 0.02 : 0.02);
      grip.rotation.x = GRIP_X;
      if (prop === 'bow') grip.rotation.set(0, 0, 0);
      bone.add(grip);
      return grip;
    };
    hold('R', spec.human.right);
    hold('L', spec.human.left);
    if (kind === 'worker') {
      for (const t of ['axe', 'pick', 'hammer', 'basket'] as Tool3[]) {
        const item = hold(t === 'basket' ? 'L' : 'R', t === 'axe' ? 'axe_tool' : (t as 'pick'));
        if (item) {
          item.visible = false;
          tools[t] = item;
        }
      }
    }
    mixer = new AnimationMixer(c);
    height = Math.max(height, (spec.ride ? c.position.y : 0) + spec.scale);
  }

  if (rigInst && kind === 'worker') {
    // Tools in the villager rig's hands. The rig is in metres like the props, and its bones
    // carry the fit scale, so props need no extra scaling. Blender bones run along +Y, so the
    // shaft (prop +Y) is turned across the palm (bone X) for a fist grip.
    const right = rigInst.getObjectByName('handR') ?? rigInst.getObjectByName('woman_handR');
    const left = rigInst.getObjectByName('handL') ?? rigInst.getObjectByName('woman_handL');
    // The villager outfits are plain homespun: a team-coloured sash and neckerchief, painted
    // in the shader from bind-pose (geometry) coordinates, mark the side.
    const woman = !!rigInst.getObjectByName('woman_hips');
    rigInst.traverse((o) => {
      const mesh = o as Mesh;
      if (!mesh.isMesh) return;
      mesh.material = villagerCloth(mesh.material as MeshStandardMaterial, color, woman);
    });
    for (const t of ['axe', 'pick', 'hammer', 'basket'] as Tool3[]) {
      const hand = t === 'basket' ? left : right;
      if (!hand) continue;
      const item = makeProp(t === 'axe' ? 'axe_tool' : (t as 'pick'), color);
      const grip = new Group();
      grip.add(item);
      if (t === 'basket') grip.position.set(0, 0.1, 0);
      else {
        grip.rotation.set(0, 0, -Math.PI / 2);
        grip.position.set(0, 0.07, 0.02);
      }
      grip.visible = false;
      hand.add(grip);
      tools[t] = grip;
    }
  }

  const play = (name: string, once = false) => {
    if (!mixer) return;
    let a = actions.get(name);
    if (!a) {
      const clip = assets.clips.get(name);
      if (!clip) return;
      a = mixer.clipAction(clip);
      if (once) {
        a.setLoop(LoopOnce, 1);
        a.clampWhenFinished = true;
      }
      actions.set(name, a);
    }
    if (a === current) return;
    a.reset().play();
    if (current) a.crossFadeFrom(current, 0.18, false);
    current = a;
  };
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
  let dead = false;
  // Random phase so crowds do not move in lockstep.
  const offset = Math.random() * 2;
  let first = true;

  return {
    root,
    body,
    height,
    update(anim, dt, tool, carrying = false) {
      const s = dt / 1000;
      if (!dead) {
        if (kind === 'worker' && tool !== shownTool) {
          if (tools[shownTool]) tools[shownTool]!.visible = false;
          if (tools[tool]) tools[tool]!.visible = true;
          shownTool = tool;
        }
        if (spec.human) play(spec.ride ? clipFor('ride', spec.grip, tool) : clipFor(anim, spec.grip, tool, carrying));
        if (rideMixer) playRide(anim === 'walk' ? (kind === 'cavalry' || spec.ride?.includes('horse') ? 'run' : 'walk') : anim === 'attack' && spec.ride?.includes('Tank') ? 'idle' : anim === 'attack' ? 'attack' : anim === 'work' && rideActions.work ? 'work' : 'idle');
        if (hover) body.position.y = Math.sin(performance.now() / 450 + offset * 3) * 0.04;
      }
      if (first && mixer) {
        mixer.update(offset);
        first = false;
      }
      mixer?.update(s);
      rideMixer?.update(s);
    },
    die() {
      dead = true;
      if (spec.human && !spec.ride) play(clipFor('death', spec.grip, 'none'), true);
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
}

export function makeModelBuilding(assets: Assets, kind: EntityKind, era: number, size: number, team: Team, variant: number): ModelBuilding | null {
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
  const scaffold = kind === 'farm' ? null : assets.fitted('hex/scaffolding', { footprint: size * 0.95 });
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

/** Paints a team-coloured waist sash and neckerchief onto a villager rig's baked material. */
function villagerCloth(src: MeshStandardMaterial, color: string, woman: boolean): MeshStandardMaterial {
  const m = src.clone();
  const team = new Color(color);
  // Geometry-space bands (metres, standing on y = 0, centred on x = 0).
  const sash = woman ? [0.98, 1.06, 0.2] : [0.96, 1.04, 0.19];
  const kerchief = woman ? [1.36, 1.43, 0.13] : [1.44, 1.51, 0.13];
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uTeamCloth = { value: team };
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vBindPos;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvBindPos = position;');
    const band = (b: number[]) => `(step(${b[0].toFixed(3)}, vBindPos.y) * step(vBindPos.y, ${b[1].toFixed(3)}) * step(abs(vBindPos.x), ${b[2].toFixed(3)}))`;
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vBindPos;\nuniform vec3 uTeamCloth;')
      .replace('#include <map_fragment>', `#include <map_fragment>
        float clothK = max(${band(sash)}, ${band(kerchief)});
        float lum = dot(diffuseColor.rgb, vec3(0.299, 0.587, 0.114));
        diffuseColor.rgb = mix(diffuseColor.rgb, uTeamCloth * (0.45 + lum * 1.4), clothK);`);
  };
  m.customProgramCacheKey = () => `villager-cloth-${woman ? 1 : 0}`;
  return m;
}
