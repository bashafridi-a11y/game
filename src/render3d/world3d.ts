import {
  ACESFilmicToneMapping,
  Box3,
  EquirectangularReflectionMapping,
  PMREMGenerator,
  CanvasTexture,
  Color,
  DepthTexture,
  DirectionalLight,
  FogExp2,
  Group,
  HalfFloatType,
  HemisphereLight,
  LinearMipmapLinearFilter,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  type Object3D,
  PCFShadowMap,
  RepeatWrapping,
  type Material,
  Texture,
  TextureLoader,
  PlaneGeometry,
  RingGeometry,
  SRGBColorSpace,
  Scene,
  Vector2,
  Quaternion,
  Vector3,
  UnsignedIntType,
  WebGLRenderTarget,
  WebGLRenderer,
} from 'three';
import { drawHoverTile } from '../render/hover';
import { drawLoadMark, type ResourceGlyph } from '../render/glyphs';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { SMAAPass } from 'three/addons/postprocessing/SMAAPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { HDRLoader } from 'three/addons/loaders/HDRLoader.js';
import { treeMaterials } from './trees';
import { masonryRubble } from './rubble';
import { castAlone } from './stitch';
import { Xray, behindCover } from './xray';
import { HALF_W, worldToScreen } from '../engine/iso';
import { Terrain, ResourceKind, idx, inBounds } from '../engine/map';
import { becameField } from '../engine/world';
import { Biome } from '../entities/maptypes';
import { hash2 } from '../engine/rng';
import type { Command } from '../engine/commands';
import { defOf, type EntityId, type GameState, type Shot } from '../engine/state';
import { ERAS, eraStyle } from '../entities/eras';
import { AIRPORT_KINDS } from '../entities/airport';
import { airportOf, bayAt } from '../systems/airport';
import { KINDS, STRIKE, flightAlt, isSiege, kindDef, isVehicle, type EntityKind } from '../entities/types';
import { levelOf, maxHpFor, unitEra, unitLook } from '../engine/stats';
import { DIG, gunsWhenDug } from '../entities/digin';
import { PIT, layCover, makeCover, raiseCover, type Cover } from './digin3d';
import { drawRankBadge, drawRoutFlag } from '../render/rank';
import { drawFrontier } from '../render/frontier';
import { Frontier3D } from './frontier3d';
import { storyPlaces } from '../systems/mission';
import { drawCoins } from '../render/coins';
import { drawPlaces, drawStoryUnits } from '../render/places';
import { Places3D, registerCarts } from './places3d';
import { drawAttackLines, type AttackLines } from '../render/attackLines';
import { drawCrewBadges, type CrewBadge } from '../render/crew';
import { drawGuardMarks, type GuardMark } from '../render/guard';
import { drawRallyFlags, type RallyFlag } from '../render/rally';
import { drawScans, type ScanMark } from '../render/scans';
import type { Camera } from '../render/camera';
import { Missiles3D } from './missiles3d';
import { underwater } from '../engine/depth';
import { diveShade } from './diveShade';
import { arcHeight, instant } from '../entities/ballistics';
import { RANKS } from '../entities/upgrades';
import { Effects3D, type Projectile } from './effects3d';
import { shotLook } from './shotLooks';
import { SoftFog } from '../render/fog';
import { bakeGround } from '../render/ground';
import { tileFill } from '../render/sprites';
import { Assets } from './assets';
import { buildingGeometry } from './buildings3d';
import { HEIGHT_PX, aimCamera, makeCamera, project } from './camera3d';
import { allModels, teamOf } from './catalog';
import { registerNavy } from './navy3d';
import { makeWake, type Wake } from './wake';
import { makePier } from './yard3d';
import { registerAir } from './air3d';
import { registerArms } from './arms3d';
import { registerEngines } from './engines3d';
import { registerLaunchers } from './launchers3d';
import { inkWidth } from './craftKit';
import { registerVehicles } from './vehicles3d';
import { registerRecon } from './recon3d';
import { isSailable, type TileMap } from '../engine/map';
import { MAT } from './kit';
import { paving } from './airport3d';
import { makeModelBuilding, makeModelUnit, makeRubble, type ModelBuilding, type ModelUnit } from './models3d';
import { Nature } from './nature';
import { PictureBooth } from './pictures';
import { STEPS, makeQuality, pace } from './quality';
import { Scatter, inView, type ViewBox } from './scatter';
import { SeenLand } from './seenLand';
import { Wildlife } from './wildlife';
import { makeLand } from './cliffs';
import { makeTerrain, skyEnvironment, type TerrainMeshes } from './terrain3d';
import { makeTracks } from './tracks';
import { groundY } from './height';
import { isFort, makeBridges, makeFort, wallMask } from './fort3d';
import { type Action, makeAction } from './action';
import { GarrisonFlag, mannedBuildings, waveFlags } from './garrisonFlag';
import { follow, lookAhead, makeMotion, turnTo, type Motion } from './motion';
import { makeRig, rigKey, type Anim3, type Rig, type Tool3 } from './units3d';

type Interp = { prev: Map<EntityId, { x: number; y: number }>; alpha: number };
type OverlayState = {
  box: { x0: number; y0: number; x1: number; y1: number } | null;
  marker: { x: number; y: number; age: number } | null;
  rally?: RallyFlag[];
  scans?: ScanMark[];
  guards?: GuardMark[];
  /** Where each soldier of a group just sent off in formation will stand; `fade` 1 to 0. */
  places?: { spots: Array<[number, number]>; fade: number } | null;
  attacks?: { lines: AttackLines[]; age: number };
  ghost?: { kind: EntityKind; x: number; y: number; valid: boolean; player: number; level?: number; line?: Array<[number, number, boolean]> } | null;
};
/** Where a shot is seen to land: the spot, its height, the ground's height there, and whether that is water. */
type ShotEnd = { x: number; z: number; h: number; g: number; wet: boolean };
type Vis = { fog: Uint8Array | null; canSee: (id: EntityId) => boolean };

/** Share of a submarine's height above the water that goes under when it dives. */
const DIVE_DEPTH = 0.72;

interface Ent {
  key: string;
  obj: Group;
  rig?: Rig;
  mu?: ModelUnit;
  mb?: ModelBuilding;
  /** A tower's moving gun parts, and the tick of the last shot seen. */
  act?: Action | null;
  shot?: number;
  /** Flies over a building with soldiers inside (made the first time they go in). */
  flag?: GarrisonFlag;
  building: boolean;
  size: number;
  height: number;
  /** How the unit moves on screen (units only). */
  mo: Motion;
  ring: Mesh;
  /** Land units: their shape where trees or buildings hide them. */
  xray?: Xray;
  /** The cover a dug-in soldier stands behind (kept once built). */
  cover?: Cover;
  /** What it is. */
  kind: EntityKind;
  /** Art style of its era (buildings only): what it leaves behind when it falls. */
  style: number;
  /** When its ring appeared, for the pop on selection. */
  ringAt: number;
  x: number;
  z: number;
  /** Out of the player's sight: kept, not drawn. */
  hidden: boolean;
  /** Submarine: how far down it is, 0 (surface) to 1. */
  dive?: number;
  /** Its dark shape seen through the water while it is down. */
  shade?: Mesh;
  /** Flyers: eased ground height under them, roll and pitch, and how high they are (0 on the ground, 1 at full height). */
  air?: { y: number; bank: number; pitch: number; up: number };
  /** Aircraft that live at an airport: their share of full size when parked, so that they fit their bay. */
  parked?: number;
  /** Ships: the white water round the hull. */
  wake?: Wake;
}

/** An order just given: the units react at once, before the next sim tick carries it out. */
interface Heed {
  x: number;
  y: number;
  walk: boolean;
  until: number;
}
const HEED_MS = 180;
/** Longest an aircraft may be, nose to tail or wing to wing, to stand in its bay (tiles). */
const BAY_ROOM = 1.12;
/** Colours of the click marker and the target's ring, by what was ordered. */
const ORDER_COL: Partial<Record<Command['type'], string>> = { move: '#7dff7d', attack: '#ff5a42', attackMove: '#ff8a42', gather: '#ffd75a', help: '#ffd75a', garrison: '#7dc8ff', mend: '#ffd75a', guard: '#7dc8ff', rally: '#7dc8ff' };

interface Dying {
  obj: Group;
  t0: number;
  building: boolean;
  spin: number;
  mu?: ModelUnit;
  /** Ground height where it fell. */
  y0?: number;
  /** Shot-down aircraft: height, drift and heading at the moment it was hit. */
  fall?: { ground: number; alt: number; vx: number; vz: number; yaw: number; crashed: boolean };
  /** Sinking ships: heading and hull length. */
  sink?: { yaw: number; len: number };
}

/** How long a promotion is shown over the unit's head. */
const PROMOTION_MS = 2800;
/** Seconds a shot-down aircraft takes to reach the ground. */
const FALL_TIME = 1.3;

const MAX_ERA = ERAS.length - 1;
const RING_GEO = new RingGeometry(0.86, 1, 40).rotateX(-Math.PI / 2);
/** The same line round an airport would be half a tile wide. */
const WIDE_RING_GEO = new RingGeometry(0.93, 1, 64).rotateX(-Math.PI / 2);

/**
 * Trodden ground round a building: a worn patch that follows the footprint and frays into the grass,
 * sand or snow around it, so houses sit in their yards instead of on pristine lawn.
 */
const APRON_TINT: Record<Biome, string> = { [Biome.Temperate]: '#b39a78', [Biome.Jungle]: '#a3835f', [Biome.Desert]: '#cbb594', [Biome.Snow]: '#bdb4a8' };
const apronMats = new Map<Biome, MeshStandardMaterial>();
const APRON_GEO = new PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
let apronAlpha: CanvasTexture | null = null;
function apron(size: number, id: number, biome: Biome): Mesh {
  if (!apronAlpha) {
    const N = 128;
    const c = document.createElement('canvas');
    c.width = c.height = N;
    const g = c.getContext('2d')!;
    const im = g.createImageData(N, N);
    // Value noise, two octaves, to fray the edge.
    const cell = (x: number, y: number) => hash2(x, y, 77);
    const noise = (x: number, y: number) => {
      const [ix, iy] = [Math.floor(x), Math.floor(y)];
      const sm = (t: number) => t * t * (3 - 2 * t);
      const [fx, fy] = [sm(x - ix), sm(y - iy)];
      return (cell(ix, iy) * (1 - fx) + cell(ix + 1, iy) * fx) * (1 - fy) + (cell(ix, iy + 1) * (1 - fx) + cell(ix + 1, iy + 1) * fx) * fy;
    };
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const [u, v] = [Math.abs((x + 0.5) / N - 0.5) * 2, Math.abs((y + 0.5) / N - 0.5) * 2];
      const d = Math.pow(u ** 5 + v ** 5, 1 / 5); // rounded square: 1 at the edge of the patch
      const n = noise(x / 11, y / 11) * 0.65 + noise(x / 4, y / 4) * 0.35;
      const t = Math.min(1, Math.max(0, (0.97 - d - n * 0.3) / 0.2));
      const a = t * t * (3 - 2 * t) * (0.62 + n * 0.3);
      im.data.set([a * 255, a * 255, a * 255, 255], (y * N + x) * 4);
    }
    g.putImageData(im, 0, 0);
    apronAlpha = new CanvasTexture(c);
  }
  let mat = apronMats.get(biome);
  if (!mat) {
    const map = new TextureLoader().load(biome === Biome.Desert ? './textures/sand.jpg' : './textures/dirt.jpg');
    map.wrapS = map.wrapT = RepeatWrapping;
    map.colorSpace = SRGBColorSpace;
    map.repeat.set(2, 2);
    mat = new MeshStandardMaterial({ map, alphaMap: apronAlpha, transparent: true, depthWrite: false, roughness: 1, color: APRON_TINT[biome] });
    apronMats.set(biome, mat);
  }
  const m = new Mesh(APRON_GEO, mat);
  const k = size * 1.16 + 0.42;
  // Mirrored and turned by quarters, so neighbours never wear the same outline.
  m.scale.set(k * (hash2(id, 7, 1) > 0.5 ? 1 : -1), 1, k);
  m.rotation.y = Math.floor(hash2(id, 7, 2) * 4) * (Math.PI / 2);
  m.position.y = 0.01; // under the thinnest paving (townKit)
  m.receiveShadow = true;
  m.renderOrder = 0;
  return m;
}
/** Make a building see-through, for the placement preview. */
function ghostly(obj: Object3D): void {
  obj.traverse((o) => {
    const mesh = o as Mesh;
    if (!mesh.isMesh) return;
    if (mesh.name === 'ink') {
      mesh.visible = false; // seen through a faded machine, its outline would be a black lump
      return;
    }
    const fade = (m: Material) => {
      const c = m.clone();
      // Copies forget their shader changes: hand them on, so the ghost wears the finished look.
      c.onBeforeCompile = m.onBeforeCompile;
      c.customProgramCacheKey = m.customProgramCacheKey;
      c.transparent = true;
      c.opacity = 0.5;
      c.depthWrite = false;
      return c;
    };
    mesh.material = Array.isArray(mesh.material) ? mesh.material.map(fade) : fade(mesh.material);
    mesh.castShadow = false;
  });
}

/** Thin team-colour ring under each unit (subtle; the selection ring is brighter). */
const TEAM_RING_GEO = new RingGeometry(0.78, 1, 36).rotateX(-Math.PI / 2);
const RING_MAT = new MeshBasicMaterial({ color: '#f5e7a1', transparent: true, opacity: 0.95, depthWrite: false });
const HOVER_MAT = new MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.45, depthWrite: false });
const FOE_MAT = new MeshBasicMaterial({ color: '#ff5a42', transparent: true, opacity: 0.9, depthWrite: false });
const GHOST_MAT = new MeshStandardMaterial({ vertexColors: true, flatShading: true, transparent: true, opacity: 0.5, depthWrite: false });
/**
 * Where the sun stands. It shines from the left of the screen, a little toward the viewer, so of
 * the two walls the camera sees (+X and +Z) the left one is sunlit and the right one lies in shade.
 */
const SUN = new Vector3(-24, 34, 30);

const discMats = new Map<string, MeshBasicMaterial>();
const discMat = (color: string) => {
  let m = discMats.get(color);
  if (!m) discMats.set(color, (m = new MeshBasicMaterial({ color, transparent: true, opacity: 0.4, depthWrite: false })));
  return m;
};

/**
 * Filmic finishing pass: aerial perspective (distant ground, toward the top of
 * the screen, fades into a light warm haze), rich saturation with a warm tint,
 * a gentle S-curve, warm highlights and cool shadows, and a soft vignette.
 */
const GradeShader = {
  uniforms: { tDiffuse: { value: null }, uHaze: { value: new Color('#d8c9a4') }, uHazeAmt: { value: 0.035 } },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: `uniform sampler2D tDiffuse; uniform vec3 uHaze; uniform float uHazeAmt; varying vec2 vUv;
void main(){
  vec4 c = texture2D(tDiffuse, vUv);
  float haze = smoothstep(0.35, 1.0, vUv.y) * uHazeAmt;
  c.rgb = mix(c.rgb, uHaze, haze);
  float l = dot(c.rgb, vec3(0.2126, 0.7152, 0.0722));
  // Rich, warm, saturated look: classic hand-painted strategy-game palette.
  c.rgb = mix(vec3(l), c.rgb, 1.04);
  c.rgb *= vec3(1.04, 1.0, 0.95);
  // The curve is only valid up to 1: beyond it turns negative, and hot orange would go green.
  vec3 s = min(c.rgb, 1.0);
  c.rgb = s * s * (3.0 - 2.0 * s) * 0.2 + c.rgb * 0.8;
  c.rgb *= mix(vec3(0.95, 0.98, 1.04), vec3(1.04, 1.0, 0.95), smoothstep(0.1, 0.7, l));
  vec2 d = vUv - 0.5;
  c.rgb *= 1.0 - dot(d, d) * 0.3;
  gl_FragColor = vec4(max(c.rgb, 0.0), c.a);
}`,
};

/**
 * Real-time 3D renderer (three.js). Models come from CC0 packs (KayKit,
 * Quaternius, Kenney; see public/models/CREDITS.md), the ground is textured
 * with blended CC0 photo textures, and a post-processing chain adds ambient
 * occlusion, bloom, a colour grade and anti-aliasing. An orthographic camera
 * reproduces the 2D isometric projection exactly, so the camera, picking,
 * minimap and screen-space overlays line up without changes. Until the models
 * have loaded, procedural low-poly stand-ins are shown.
 *
 * Two stacked canvases: WebGL below for the world, a transparent 2D canvas
 * on top for fog, health bars, projectiles, fires and the drag box.
 * Reads GameState, never writes it.
 */
export class Renderer3D {
  /** Control-group number shown over a unit (0 = none). UI state, set by main.ts. */
  groupBadge: (id: EntityId) => number = () => 0;
  /** Unit or building under the cursor (UI state, set by main.ts): it gets a faint ring. */
  hoverId: EntityId | null = null;
  /** How tall an entity's model stands above the ground (0 before it is built). */
  heightOf = (id: EntityId): number => this.ents.get(id)?.height ?? 0;
  private heeds = new Map<EntityId, Heed>();
  /** The last order: tints the click marker and flashes the target. */
  private order: { color: string; target: EntityId; at: number } = { color: ORDER_COL.move!, target: 0, at: -1e9 };
  private gl: WebGLRenderer;
  private scene = new Scene();
  private camera = makeCamera();
  private sun = new DirectionalLight('#ffe9c4', 4.6);
  private hemi = new HemisphereLight('#c8dcff', '#4a3c28', 0.75);
  private ctx: CanvasRenderingContext2D;
  private composer: EffectComposer;
  private gtao: GTAOPass | null = null;
  private bloom: UnrealBloomPass;
  private smaa: SMAAPass;
  readonly assets = new Assets();
  private mode: 'none' | 'basic' | 'model' = 'none';
  private groundMesh: Mesh | null = null;
  private terrain: TerrainMeshes | null = null;
  private seenLand = new SeenLand(0, 0);
  private nature: Nature | null = null;
  private scatter: Scatter | null = null;
  private bridges: Group | null = null;
  private frontier: Frontier3D | null = null;
  private places: Places3D | null = null;
  private wildlife: Wildlife | null = null;
  private blocked = new Set<number>();
  private seed = -1;
  private ents = new Map<EntityId, Ent>();
  private dying: Dying[] = [];
  private tmp = new Vector3();
  private tmpQ = new Quaternion();
  private box = new Box3();
  private fx3 = new Effects3D();
  private missiles = new Missiles3D();
  /** Rank last seen per own unit, and the promotions being shown over their heads. */
  private ranks = new Map<EntityId, number>();
  private promoted: Array<{ id: EntityId; rank: number; t0: number }> = [];
  /** Shots seen in flight; one that is gone from the sim has landed. */
  private flying = new Map<Shot, { t: number; end: ShotEnd }>();
  /** How hard the ground is shaking (0..1), from heavy blows in view. */
  private quake = 0;
  private calm = window.matchMedia?.('(prefers-reduced-motion: reduce)');
  private blastsSeen = new Set<string>();
  private ghost: { key: string; obj: Object3D } | null = null;
  private fog = new SoftFog();
  private time = 0;
  private quality = makeQuality();
  private warmed = new Set<string>();
  private warming: Array<() => Object3D | undefined> = [];
  private warmTick = 0;
  /** Device pixels per point the world is drawn at. */
  private pixelRatio = 1;
  private okTile = tileFill('rgba(90,220,90,0.35)');
  private badTile = tileFill('rgba(230,60,50,0.4)');

  constructor(glCanvas: HTMLCanvasElement, private overlay: HTMLCanvasElement, opts: { fx?: 'low' | 'high' } = {}) {
    this.gl = new WebGLRenderer({ canvas: glCanvas, antialias: false, powerPreference: 'high-performance' });
    this.gl.outputColorSpace = SRGBColorSpace;
    this.gl.toneMapping = ACESFilmicToneMapping;
    this.gl.toneMappingExposure = 1.15;
    this.gl.shadowMap.enabled = true;
    castAlone(this.gl.shadowMap);
    this.gl.shadowMap.type = PCFShadowMap;
    this.gl.setClearColor('#0d0b08');
    this.ctx = overlay.getContext('2d')!;

    this.scene.background = new Color('#0d0b08');
    this.scene.environment = skyEnvironment(this.gl);
    this.scene.environmentIntensity = 0.45;
    // Image-based light from a real sky (Poly Haven HDRI, CC0).
    new HDRLoader().load('./textures/sky/day.hdr', (hdr) => {
      hdr.mapping = EquirectangularReflectionMapping;
      const pm = new PMREMGenerator(this.gl);
      this.scene.environment = pm.fromEquirectangular(hdr).texture;
      pm.dispose();
      hdr.dispose();
      this.scene.environmentIntensity = 0.5;
    });
    this.scene.add(this.hemi);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(4096, 4096);
    this.sun.shadow.bias = -0.0004;
    this.sun.shadow.normalBias = 0.015;
    this.sun.shadow.radius = 2.5;
    this.scene.add(this.sun, this.sun.target);
    this.scene.fog = new FogExp2('#0d0b08', 0.0012);

    // The picture's own depth is kept for the ambient occlusion pass, which would otherwise draw
    // the whole scene a third time to get it.
    const target = new WebGLRenderTarget(1, 1, { type: HalfFloatType, depthTexture: opts.fx === 'low' ? null : new DepthTexture(1, 1, UnsignedIntType) });
    this.composer = new EffectComposer(this.gl, target);
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    if (opts.fx !== 'low') {
      const gtao = new GTAOPass(this.scene, this.camera, 512, 512, { depthTexture: target.depthTexture! });
      this.gtao = gtao;
      const draw = gtao.render.bind(gtao);
      gtao.render = (gl, write, read, ...rest) => {
        gtao.gtaoMaterial.uniforms.tDepth.value = gtao.pdMaterial.uniforms.tDepth.value = read.depthTexture;
        draw(gl, write, read, ...rest);
      };
      this.gtao.blendIntensity = 0.85;
      this.gtao.updateGtaoMaterial({ radius: 0.35, distanceExponent: 1.5, thickness: 1, scale: 1, samples: 12 });
      this.gtao.updatePdMaterial({ lumaPhi: 10, depthPhi: 2, normalPhi: 3, radius: 6, rings: 2, samples: 12 });
      // Contact shadows are soft: on a Retina screen half the pixels (still one per point) look the same.
      const size = this.gtao.setSize.bind(this.gtao);
      this.gtao.setSize = (w, h) => {
        const k = this.pixelRatio > 1 ? 1 / this.pixelRatio : 1;
        size(Math.max(1, Math.round(w * k)), Math.max(1, Math.round(h * k)));
      };
      this.composer.addPass(this.gtao);
    }
    this.bloom = new UnrealBloomPass(new Vector2(512, 512), 0.14, 0.5, 0.95);
    // One broken pixel (not a number, or absurdly bright) would spread through the blur over half the screen: tame it.
    const glow = this.bloom.materialHighPassFilter;
    glow.fragmentShader = glow.fragmentShader.replace(/(vec4 texel = [^;]+;)/, '$1\n float sum = dot(texel, vec4(1.0));\n if (isnan(sum) || isinf(sum)) texel = vec4(0.0);\n texel = min(texel, vec4(40.0));');
    this.composer.addPass(this.bloom);
    this.composer.addPass(new ShaderPass(GradeShader));
    this.composer.addPass(new OutputPass());
    this.smaa = new SMAAPass();
    this.composer.addPass(this.smaa);

    this.scene.add(this.fx3.root, this.missiles.root);
    registerNavy(this.assets);
    registerAir(this.assets);
    registerArms(this.assets);
    registerLaunchers(this.assets);
    registerEngines(this.assets);
    registerCarts(this.assets);
    registerVehicles(this.assets);
    registerRecon(this.assets);
    void this.assets.load(allModels());
  }

  private booth: PictureBooth | null = null;
  /** A still of a unit or building for the windows (see pictures.ts), or null while models load. */
  picture = (kind: EntityKind, era: number, faction: string, color: string, w: number, h: number): HTMLCanvasElement | null => {
    this.booth ??= new PictureBooth(this.gl, this.scene, this.sun, this.assets);
    return this.mode === 'model' ? this.booth.take(kind, era, faction, color, w, h) : null;
  };

  /** Tell the renderer about the player's order, so units turn and step off in the very next frame. */
  heed(s: GameState, cmd: Command): void {
    const color = ORDER_COL[cmd.type];
    if (!color) return;
    let target = 0;
    let at: { x: number; y: number } | null = null;
    if (cmd.type === 'attack' || cmd.type === 'help' || cmd.type === 'garrison' || (cmd.type === 'mend' && cmd.target) || (cmd.type === 'guard' && cmd.target)) {
      target = cmd.target;
      const p = s.c.position[target];
      const half = KINDS[s.c.kind[target]]?.isBuilding ? KINDS[s.c.kind[target]].size / 2 : 0;
      if (p) at = { x: p.x + half, y: p.y + half };
    } else if (cmd.type === 'move' || cmd.type === 'attackMove' || cmd.type === 'guard') at = { x: cmd.x, y: cmd.y };
    else if (cmd.type === 'gather') at = { x: cmd.x + 0.5, y: cmd.y + 0.5 };
    this.order = { color, target, at: this.time };
    if (!at) return;
    for (const id of cmd.ids) {
      const p = s.c.position[id];
      if (!p || KINDS[s.c.kind[id]].speed <= 0 || (s.c.vet[id]?.rout ?? 0) > 0) continue;
      const d = Math.hypot(at.x - p.x, at.y - p.y);
      if (d < 0.3) continue;
      this.heeds.set(id, { ...at, walk: d > 2 && cmd.type !== 'attack', until: this.time + HEED_MS });
    }
  }

  resize(cam: Camera): void {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const w = this.overlay.clientWidth;
    const h = this.overlay.clientHeight;
    this.gl.setPixelRatio(dpr);
    this.gl.setSize(w, h, false);
    this.sizeWorld();
    this.overlay.width = Math.round(w * dpr);
    this.overlay.height = Math.round(h * dpr);
    cam.viewW = w;
    cam.viewH = h;
  }

  /**
   * Size the 3D picture: full Retina resolution when the machine keeps up (low fx: at most 1.5x),
   * less when `quality` found frames running late.
   */
  private sizeWorld(): void {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    this.pixelRatio = (this.gtao ? dpr : Math.min(dpr, 1.5)) * STEPS[this.quality.step];
    this.composer.setPixelRatio(this.pixelRatio);
    this.composer.setSize(this.overlay.clientWidth, this.overlay.clientHeight);
  }

  /** Rebuild the scene from the state on the next frame (after loading a save). */
  reset(): void {
    this.seed = -1;
    for (const d of this.dying) this.scene.remove(d.obj);
    this.dying = [];
    this.flying.clear();
    this.ranks.clear();
    this.promoted = [];
    this.blastsSeen.clear();
    this.heeds.clear();
  }

  private clearWorld(): void {
    for (const o of [this.groundMesh, this.terrain?.ground, this.terrain?.water, this.nature?.root, this.scatter?.root, this.wildlife?.root, this.bridges, this.frontier?.root, this.places?.root]) if (o) this.scene.remove(o);
    this.fog = new SoftFog();
    this.bridges = null;
    this.frontier = null;
    this.places = null;
    this.groundMesh = null;
    this.terrain?.dispose();
    this.terrain = null;
    this.nature = null;
    this.scatter?.dispose();
    this.scatter = null;
    this.wildlife = null;
    for (const e of this.ents.values()) {
      this.scene.remove(e.obj);
      if (e.cover) this.scene.remove(e.cover.root);
    }
    this.ents.clear();
    if (this.ghost) this.scene.remove(this.ghost.obj);
    this.ghost = null;
  }

  private setup(s: GameState): void {
    this.seed = s.seed;
    const m = s.map;
    this.clearWorld();
    // Sunlit snow sits above the usual bloom threshold: raise it on snowy maps so
    // only real highlights (fire, blasts, glints) glow instead of the whole ground.
    let snow = 0;
    for (let i = 0; i < m.biome.length; i++) if (m.biome[i] === Biome.Snow) snow++;
    this.bloom.threshold = snow > m.biome.length * 0.05 ? 2.4 : 0.95;
    this.bridges = makeBridges(m);
    this.scene.add(this.bridges);
    this.frontier = new Frontier3D(s, this.assets);
    this.scene.add(this.frontier.root);
    this.places = new Places3D(s);
    this.scene.add(this.places.root);
    if (this.assets.done) {
      this.mode = 'model';
      // Roads run to where each side's seat stands.
      const seats = s.entities.filter((id) => s.c.kind[id] === 'capital').map((id) => ({ x: s.c.position[id].x + KINDS.capital.size / 2, y: s.c.position[id].y + KINDS.capital.size / 2 }));
      for (const p of storyPlaces(s)) if (p.pen || s.mission!.places?.includes(p)) seats.push({ x: p.x, y: p.y });
      const land = makeLand(m, s.seed);
      const tracks = makeTracks(m, s.seed, seats);
      this.terrain = makeTerrain(m, s.seed, tracks, land, this.gl);
      this.seenLand = new SeenLand(m.width, m.height);
      this.scene.add(this.terrain.ground, this.terrain.water);
      this.scatter = new Scatter(m, s.seed, this.assets, land, tracks);
      this.scene.add(this.scatter.root);
      const homes = s.entities.filter((id) => KINDS[s.c.kind[id]].isBuilding).map((id) => s.c.position[id]);
      this.wildlife = new Wildlife(m, this.assets, homes);
      this.scene.add(this.wildlife.root);
      this.sun.intensity = 3.4;
      this.sun.color.set('#ffdfae');
      this.hemi.intensity = 0.25;
      return;
    }
    this.mode = 'basic';
    const tex = new CanvasTexture(bakeGround(m, s.seed, true).canvas);
    tex.colorSpace = SRGBColorSpace;
    tex.minFilter = LinearMipmapLinearFilter;
    tex.anisotropy = this.gl.capabilities.getMaxAnisotropy();
    const geo = new PlaneGeometry(m.width, m.height).rotateX(-Math.PI / 2);
    this.groundMesh = new Mesh(geo, new MeshStandardMaterial({ map: tex, roughness: 0.95, metalness: 0 }));
    this.groundMesh.position.set(m.width / 2, 0, m.height / 2);
    this.groundMesh.receiveShadow = true;
    this.scene.add(this.groundMesh);
    this.nature = new Nature(m, s.seed);
    this.scene.add(this.nature.root);
  }

  private makeEnt(key: string, building: boolean, inner: Object3D, ringR: number, color: string | null): Ent {
    const obj = new Group();
    obj.add(inner);
    const ring = new Mesh(RING_GEO, RING_MAT);
    ring.scale.setScalar(ringR);
    ring.position.y = 0.03;
    ring.renderOrder = 2;
    ring.visible = false;
    obj.add(ring);
    if (color) {
      // Team colour shown as a soft disc under every unit.
      const disc = new Mesh(TEAM_RING_GEO, discMat(color));
      disc.scale.setScalar(ringR * 0.75);
      disc.position.y = 0.02;
      disc.renderOrder = 1;
      obj.add(disc);
    }
    this.scene.add(obj);
    return { key, obj, building, size: 1, height: 1, mo: makeMotion(0, 0, 0), ring, ringAt: -1e9, x: 0, z: 0, hidden: false, kind: 'house', style: 0 };
  }

  render(
    s: GameState,
    cam: Camera,
    dtMs: number,
    hover: { x: number; y: number } | null,
    selected: Set<EntityId>,
    interp: Interp,
    overlay: OverlayState,
    vis: Vis,
  ): void {
    this.time += dtMs;
    if (this.assets.done && document.hasFocus() && pace(this.quality, dtMs)) this.sizeWorld();
    const t = this.time / 1000;
    const gy = (x: number, z: number) => groundY(s.map, x, z);
    if (this.seed !== s.seed || this.mode === 'none' || (this.mode === 'basic' && this.assets.done)) this.setup(s);
    const models = this.mode === 'model';
    if (this.nature) this.nature.update();
    if (this.scatter && Math.floor(this.time / 500) !== Math.floor((this.time - dtMs) / 500)) {
      // Tiles under buildings get no ground clutter.
      this.blocked.clear();
      for (const id of s.entities) {
        const d = KINDS[s.c.kind[id]];
        if (!d.isBuilding) continue;
        const p = s.c.position[id];
        for (let y = -1; y <= d.size; y++) for (let x = -1; x <= d.size; x++) if (inBounds(s.map, p.x + x, p.y + y)) this.blocked.add(idx(s.map, p.x + x, p.y + y));
      }
    }
    const view: ViewBox = {
      left: cam.x - cam.viewW / 2 / cam.zoom, right: cam.x + cam.viewW / 2 / cam.zoom,
      top: cam.y - cam.viewH / 2 / cam.zoom, bottom: cam.y + cam.viewH / 2 / cam.zoom,
    };
    this.seenLand.update(vis.fog);
    this.scatter?.update(this.blocked, view, this.seenLand, cam.zoom);
    this.terrain?.tick(t);
    this.terrain?.stream(view, this.seenLand);
    this.frontier?.update(s, t);
    this.places?.update(s);
    if (this.wildlife) {
      // Animals keep clear of every unit and building and bolt from soldiers.
      const threats: Array<{ x: number; y: number }> = [];
      for (const id of s.entities) {
        const p = s.c.position[id];
        threats.push({ x: p.x + 0.5, y: p.y + 0.5 });
      }
      this.wildlife.update(Math.min(0.1, dtMs / 1000), vis.fog, threats, view);
    }
    if (models) this.warmUp(s);
    treeMaterials().wind.value = t;

    const dt = Math.min(0.1, dtMs / 1000);
    const bars: Array<{ x: number; y: number; w: number; hp: number; carry?: ResourceGlyph; rank?: number; flare?: boolean; fleeing?: boolean; group?: number }> = [];
    const alive = new Set<EntityId>();
    const crews: CrewBadge[] = [];
    const inside = new Map<EntityId, number>();
    for (const b of Object.values(s.c.inside)) inside.set(b, (inside.get(b) ?? 0) + 1);
    const manned = mannedBuildings(s);
    if (manned.size) waveFlags(t);

    for (const id of s.entities) {
      if (!vis.canSee(id) || s.c.inside[id] !== undefined) continue;
      alive.add(id);
      const kind = s.c.kind[id];
      const def = defOf(s, id);
      const pos = s.c.position[id];
      const owner = s.players[s.c.owner[id]];
      // Soldiers wear the gear of their owner's era.
      const era = def.isBuilding ? owner.era : unitEra(owner, kind);
      const cb = s.c.combat[id];
      const hpRatio = s.c.health[id] / maxHpFor(s, id);
      const rank = s.c.vet[id]?.rank ?? 0;
      // A battle move in use makes the badge flare.
      const flare = !!s.c.vet[id] && (s.c.vet[id].active > 0 || s.tick - s.c.vet[id].used < 15);
      const fleeing = (s.c.vet[id]?.rout ?? 0) > 0;
      const sel = selected.has(id);
      if (s.c.vet[id] && s.c.owner[id] === 0) {
        const was = this.ranks.get(id);
        if (was !== rank) this.ranks.set(id, rank);
        if (was !== undefined && rank > was) {
          this.promoted.push({ id, rank, t0: this.time });
          this.fx3.emit('promote', pos.x, gy(pos.x, pos.y) + (def.flying ? flightAlt(kind) : 0) + 0.1, pos.y, 18);
        }
      }

      if (def.isBuilding) {
        const style = eraStyle(era);
        const team = teamOf(owner.color);
        const variant = Math.floor(hash2(id, 5, 5) * 7);
        const fort = isFort(kind);
        const level = levelOf(s, id);
        const mask = kind === 'wall' || kind === 'gate' ? wallMask(s.map, pos.x, pos.y, (o) => s.c.owner[o] === s.c.owner[id] && isFort(s.c.kind[o])) : 0;
        const key = fort ? `f|${kind}|${era}|${team}|${mask}|${level}` : models ? `m|${kind}|${era}|${team}|${variant}|${owner.faction}|${level}|${pos.x},${pos.y}` : `b|${kind}|${style}|${owner.color}`;
        let e = this.ents.get(id);
        const was = e && { x: e.x, z: e.z };
        if (!e || e.key !== key) {
          if (e) this.scene.remove(e.obj);
          const mb = fort ? makeFort(kind, era, team, mask, id, level) : models ? makeModelBuilding(this.assets, kind, era, def.size, team, variant, owner.faction, level) : null;
          if (mb) {
            e = this.makeEnt(key, true, mb.root, def.size * 0.72, null);
            if (def.size > 4) e.ring.geometry = WIDE_RING_GEO;
            e.mb = mb;
            e.height = mb.height;
            if (!fort && kind !== 'farm') e.obj.add(apron(def.size, id, s.map.biome[Math.floor(pos.y + def.size / 2) * s.map.width + Math.floor(pos.x + def.size / 2)] as Biome));
            if (kind === 'dock') e.obj.add(makePier(def.size, waterSide(s.map, pos.x, pos.y, def.size), era, team, owner.color));
          } else {
            const mesh = new Mesh(buildingGeometry(kind, style, owner.color), MAT);
            mesh.castShadow = kind !== 'farm';
            mesh.receiveShadow = true;
            e = this.makeEnt(key, true, mesh, def.size * 0.72, null);
            e.height = 1.1;
          }
          e.size = def.size;
          e.kind = kind;
          e.style = style;
          this.ents.set(id, e);
        }
        if (e.hidden) {
          e.hidden = false;
          e.obj.visible = true;
        }
        const cx = pos.x + def.size / 2;
        const cz = pos.y + def.size / 2;
        if (was && (was.x !== cx || was.z !== cz)) {
          // Moved to a new place: dust where it came down and where it goes up.
          for (const [x0, z0] of [[was.x, was.z], [cx, cz]])
            for (let n = 0; n < 6 * def.size; n++) {
              const [x, z] = [x0 + (Math.random() - 0.5) * def.size, z0 + (Math.random() - 0.5) * def.size];
              this.fx3.emit('dust', x, gy(x0, z0) + 0.1, z, 1, 1.2);
            }
        }
        e.x = cx;
        e.z = cz;
        const by = gy(cx, cz);
        e.obj.position.set(cx, by, cz);
        e.obj.visible = inView(view, pos.x - 0.5, pos.y - 0.5, def.size + 1, by + e.height + (e.flag ? 3 : 1));
        const cons = s.c.construction[id];
        const k = cons !== undefined ? 0.08 + 0.92 * cons : 1;
        if (e.mb) {
          e.mb.model.scale.y = k;
          if (e.mb.scaffold) e.mb.scaffold.visible = cons !== undefined && cons < 0.95;
        } else e.obj.children[0].scale.y = cons !== undefined ? 0.12 + 0.88 * cons : 1;
        this.showRing(s, e, id, sel);
        if (e.mb?.turret && cb && cb.lastShot > 0) {
          // Swing the weapon round to its last target.
          const want = Math.atan2(-(cb.shotY - cz), cb.shotX - cx);
          const turn = want - e.mb.turret.rotation.y;
          e.mb.turret.rotation.y += Math.atan2(Math.sin(turn), Math.cos(turn)) * Math.min(1, dtMs / 70);
          // Its barrels run back, or its arm swings over, with every shot.
          if (e.act === undefined) e.act = makeAction(e.mb.turret);
          const act = e.act;
          if (act) {
            if (e.shot !== undefined && e.shot !== cb.lastShot) act.fire();
            act.update(dtMs);
          }
          e.shot = cb.lastShot;
        }
        // Soldiers inside: their flag flies over the roof, for friend and foe to see.
        if (manned.has(id) && !e.flag) e.flag = new GarrisonFlag(e.obj, e.mb, e.height, def.size, owner.color);
        e.flag?.update(manned.has(id), dt, cam.zoom);
        // The big dish follows its satellite across the sky.
        if (e.mb?.dish && cons === undefined) e.mb.dish.rotation.y = Math.sin(t * 0.22 + id) * 0.55;
        const top = e.height * k + by;
        if (cons === undefined && hpRatio < 0.6 && kind !== 'farm') {
          // Burning: flames licking over the roof, a column of black smoke, a flickering glow.
          const heat = 1 - hpRatio / 0.6;
          for (let f = 0; f < 3; f++) {
            if (Math.random() > dt * (10 + 30 * heat)) continue;
            const u = hash2(id, f, 21) - 0.5;
            const v = hash2(id, f, 22) - 0.5;
            this.fx3.emit('fire', cx + u * def.size * 0.6, top * (0.55 + hash2(id, f, 23) * 0.4), cz + v * def.size * 0.6, 1, 0.8 + heat);
          }
          if (Math.random() < dt * (2 + 4 * heat)) this.fx3.emit('blacksmoke', cx, top * 0.9, cz, 1, 0.6 + heat * 0.8);
          if (Math.random() < dt * 2) this.fx3.light(cx, top + 0.3, cz, 0.6, 6 + 10 * heat);
        } else if (cons === undefined && e.mb?.smoke?.length && Math.random() < dt * (kind === 'factory' || kind === 'workshop' || kind === 'repairshop' ? 3 : 1.5)) {
          // Chimneys and hearths of lived-in houses and working yards.
          const at = e.mb.smoke[Math.floor(Math.random() * e.mb.smoke.length)];
          this.fx3.emit('smoke', cx + at.x, by + at.y, cz + at.z, 1, kind === 'factory' || kind === 'workshop' || kind === 'repairshop' ? 0.8 : 0.45);
        }
        if (cons !== undefined && Math.random() < dt * 1.2) this.fx3.emit('dust', cx + (Math.random() - 0.5) * def.size, by, cz + (Math.random() - 0.5) * def.size, 1, 0.6);
        if (sel || hpRatio < 1) {
          const tp = project(cx, by + Math.max(0.3, e.height * k), cz);
          bars.push({ x: tp.x, y: tp.y - 8, w: Math.min(60, def.size * 16), hp: hpRatio });
        }
        const held = s.c.owner[id] === 0 ? inside.get(id) : undefined;
        if (held) {
          // At the foot of the near corner, clear of the health bar and the roofs.
          const tp = project(pos.x + def.size, by, pos.y + def.size);
          crews.push({ x: tp.x, y: tp.y + 4, n: held, cap: def.garrison ?? held });
        }
        continue;
      }

      // Units.
      const look = { kind, era, faction: owner.faction, team: owner.color };
      const ul = unitLook(s, id);
      const variant = kind === 'worker' || kind === 'saltcart' ? Math.floor(hash2(id, 3, 7) * 3) : 0;
      const key = models ? `m|${rigKey(look)}|${ul.rank}|${ul.gear}|${variant}` : `u|${rigKey(look)}`;
      let e = this.ents.get(id);
      if (!e || e.key !== key) {
        const mo = e?.mo ?? makeMotion(pos.x, pos.y, hash2(id, 1, 9) * Math.PI * 2);
        const ringAt = e?.ringAt ?? -1e9;
        const cover = e?.cover;
        if (e) this.scene.remove(e.obj);
        const big = isVehicle(kind) || kind === 'saltcart' || !!def.flying || def.role === 'cavalry';
        const mu = models ? makeModelUnit(this.assets, kind, era, owner.faction, owner.color, ul.rank, ul.gear, variant) : null;
        if (mu) {
          e = this.makeEnt(key, false, mu.root, big ? 0.48 : 0.34, owner.color);
          e.mu = mu;
          if (!def.flying && !def.naval) e.xray = new Xray(mu.root, owner.color);
          e.height = mu.height;
          if (mu.hull) {
            // Foam at the waterline, and a selection ring as long as the ship.
            const { len, beam, mid } = mu.hull;
            e.wake = makeWake(len, beam, hash2(id, 6, 2));
            e.wake.mesh.position.x = mid;
            mu.body.add(e.wake.mesh, e.ring);
            e.ring.position.x = mid;
            e.ring.position.y = 0.05;
            e.ring.userData.oval = [len * 0.6, Math.max(0.3, beam * 0.95)];
            e.obj.children.forEach((c) => {
              if ((c as Mesh).geometry === TEAM_RING_GEO) c.visible = false;
            });
          }
        } else {
          const rig = makeRig(look);
          e = this.makeEnt(key, false, rig.root, big ? 0.42 : 0.28, owner.color);
          e.rig = rig;
          e.height = rig.height;
        }
        e.mo = mo;
        e.kind = kind;
        // Flyers wear their ring in the air, where the pointer meets them.
        if (def.flying) e.ring.position.y = flightAlt(kind) - 0.06;
        if (e.mu && AIRPORT_KINDS.includes(kind)) {
          this.box.setFromObject(e.mu.body).getSize(this.tmp);
          e.parked = Math.min(1, BAY_ROOM / Math.max(this.tmp.x, this.tmp.z));
        }
        e.ringAt = ringAt;
        e.cover = cover;
        this.ents.set(id, e);
      }
      if (e.hidden) {
        e.hidden = false;
        e.obj.visible = true;
        e.mo.x = pos.x;
        e.mo.z = pos.y;
      }
      const pr = interp.prev.get(id);
      const sx = pr ? pr.x + (pos.x - pr.x) * interp.alpha : pos.x;
      const sz = pr ? pr.y + (pos.y - pr.y) * interp.alpha : pos.y;
      const mover = s.c.mover[id];
      const heed = this.heeds.get(id);
      if (heed && (heed.until < this.time || mover)) this.heeds.delete(id);
      follow(e.mo, sx, sz, !!mover?.path.length || !!def.winged, dt);
      const ix = (e.x = e.mo.x);
      const iz = (e.z = e.mo.z);
      let air = 0;
      if (def.flying) {
        // Aircraft ride over hills smoothly instead of hugging every step.
        const berth = s.c.berth[id];
        const a = (e.air ??= { y: gy(ix, iz), bank: 0, pitch: 0, up: berth?.alt ?? 1 });
        a.y += (gy(ix, iz) - a.y) * (1 - Math.exp(-dt / 0.5));
        // The stand-ins shown while models load only hover.
        a.up += (((e.mu && berth?.alt) ?? 1) - a.up) * (1 - Math.exp(-dt / 0.08));
        // At the airport it comes down to the ground, and is drawn small enough for its bay.
        const k = (e.parked ?? 1) + (1 - (e.parked ?? 1)) * a.up;
        const alt = flightAlt(kind);
        air = a.y + alt * (a.up - k) + (berth && berth.bay >= 0 ? paving(owner.era) * (1 - a.up) : 0);
        e.obj.children[0].scale.setScalar(k);
        e.ring.position.y = alt * k - 0.06 + 0.14 * (1 - a.up);
        e.mu?.throttle(berth && (berth.phase === 'parked' || berth.phase === 'taxi') ? (berth.phase === 'taxi' ? 0.4 : 0) : 1);
      }
      const uy = def.flying ? air : def.naval ? 0.02 - this.sink(s, e, id, dt) : gy(ix, iz);
      e.obj.position.set(ix, uy, iz);
      // Off screen: neither drawn nor animated.
      const onScreen = inView(view, ix - 1, iz - 1, 2, uy + e.height + 0.5);
      e.obj.visible = onScreen;
      if (onScreen) e.xray?.show(behindCover(s.map, ix, iz));
      if (def.naval) {
        // Ships ride the swell: a slow bob, pitch and roll, each on its own phase.
        const ph = t * 1.4 + hash2(id, 4, 4) * 6.3;
        e.obj.position.y += Math.sin(ph) * 0.012;
        e.obj.rotation.x = Math.sin(ph * 0.8 + 1) * 0.025;
        e.obj.rotation.z = Math.sin(ph * 0.6) * 0.03;
      }

      // Animation and facing come from the sim state each frame.
      const w = s.c.worker[id];
      const setOff = !!heed?.walk && !mover;
      const moving = e.mo.walking || setOff;
      const since = cb ? s.tick - cb.lastShot : 1e9;
      // A fighter shuffling to stay in reach goes on fighting; only one really on the move walks.
      const engaged = !!cb?.target && since >= 0 && since < 45 && e.mo.pathAge < 0.3;
      const striking = !!cb && since >= 0 && since < 20 && !!(cb.shotX || cb.shotY) && (!mover || engaged);
      let anim: Anim3 = 'idle';
      let face: [number, number] | null = null;
      if (striking) {
        // Being jostled in the press does not break the blow.
        anim = 'attack';
        face = [cb.shotX, cb.shotY];
      } else if (moving && !engaged) {
        anim = 'walk';
        if (mover) face = lookAhead(mover.path, ix, iz);
      } else if (w && w.phase === 'work' && w.task !== 'idle') {
        anim = 'work';
        if (w.task === 'gather') face = [w.resX + 0.5, w.resY + 0.5];
        else if (s.c.position[w.buildId]) {
          const bp = s.c.position[w.buildId];
          const bs = KINDS[s.c.kind[w.buildId]]?.size ?? 1;
          face = [bp.x + bs / 2, bp.y + bs / 2];
        }
      }
      // Between blows, keep watching the enemy.
      const foe = cb?.target && !mover ? s.c.position[cb.target] : undefined;
      if (foe && (striking || anim === 'idle')) {
        const half = KINDS[s.c.kind[cb!.target]].isBuilding ? KINDS[s.c.kind[cb!.target]].size / 2 : 0;
        face = [foe.x + half, foe.y + half];
      }
      // A turret does the turning: the hull stays as it stands.
      const turreted = !!e.mu?.action?.hasTurret;
      if (turreted && (striking || foe)) face = null;
      if (heed && !mover) face = [heed.x, heed.y];
      const yaw0 = e.mo.yaw;
      const flight = def.winged ? s.c.flight[id] : undefined;
      if (flight) {
        face = null; // an aeroplane points where it flies
        turnTo(e.mo, -flight.h, 0.07, dt);
      } else if (s.c.berth[id]?.phase === 'parked' && airportOf(s, id)) {
        face = null; // gunships settle square in their bay
        turnTo(e.mo, -bayAt(s, airportOf(s, id), s.c.berth[id].bay).h, 0.25, dt);
      }
      const machine = isVehicle(kind) || !!def.flying || !!def.naval;
      if (face) {
        const dx = face[0] - ix;
        const dz = face[1] - iz;
        if (dx * dx + dz * dz > 1e-4) {
          let to = Math.atan2(-dz, dx);
          // A ship of the line shows its nearer flank to the enemy.
          if (e.mu?.broadside && (striking || foe) && !mover && !heed) to += Math.sin(e.mo.yaw - to) >= 0 ? Math.PI / 2 : -Math.PI / 2;
          turnTo(e.mo, to, e.mu?.broadside ? 0.35 : machine ? 0.14 : 0.06, dt);
        }
      }
      if (moving) {
        const heavy = isVehicle(kind) || kind === 'saltcart' || kind === 'cavalry';
        if (!def.flying && !def.naval && Math.random() < dt * (heavy ? 7 : 0.9)) this.fx3.emit('dust', ix, uy, iz, 1, heavy ? 0.6 : 0.3);
      }
      if (onScreen && dt > 0 && s.c.mend[id]?.since >= 0 && !s.c.mend[id].broke && Math.random() < dt * 5) {
        // Under repair: sparks off the hull, an arc light in the later eras.
        const [ox, oz] = [(Math.random() - 0.5) * 0.7, (Math.random() - 0.5) * 0.7];
        const oy = uy + e.height * (0.25 + Math.random() * 0.45);
        this.fx3.emit('spark', ix + ox, oy, iz + oz, era >= 5 ? 5 : 3, 0.45);
        if (era >= 5) this.fx3.light(ix + ox, oy, iz + oz, 0.12, 3);
      }
      let tool: Tool3 = 'none';
      if (w) {
        if (w.task === 'build') tool = 'hammer';
        else if (w.task === 'gather' && w.phase !== 'toDrop') {
          const rk = w.resKind as ResourceKind;
          tool = rk === ResourceKind.Tree ? 'axe' : rk === ResourceKind.Gold || rk === ResourceKind.Stone ? 'pick' : rk === ResourceKind.Crop ? 'hoe' : 'basket';
        }
      }
      if (e.mu) {
        e.mu.body.rotation.y = e.mo.yaw;
        const act = e.mu.action;
        if (act) {
          if (cb && e.shot !== undefined && e.shot !== cb.lastShot) act.fire();
          e.shot = cb?.lastShot;
          const aimAt = cb?.target ? s.c.position[cb.target] : undefined;
          const half = aimAt && KINDS[s.c.kind[cb!.target]].isBuilding ? KINDS[s.c.kind[cb!.target]].size / 2 : 0;
          const to = aimAt ? [aimAt.x + half, aimAt.y + half] : striking ? [cb!.shotX, cb!.shotY] : null;
          act.aim(to ? Math.atan2(-(to[1] - iz), to[0] - ix) - e.mo.yaw : null, dtMs);
          act.update(dtMs);
        }
        if (onScreen) e.mu.update(anim, dtMs, tool, w && w.carry > 0 ? w.carryKind : null, setOff ? def.speed : e.mo.speed);
        if (onScreen && e.air && dt > 0) {
          // Lean into turns; gunships dip the nose to gather way.
          const rate = Math.atan2(Math.sin(e.mo.yaw - yaw0), Math.cos(e.mo.yaw - yaw0)) / dt;
          const ease = 1 - Math.exp(-dt / 0.25);
          // Wheels on the ground keep it level; it raises its nose to climb out and to touch down.
          const free = Math.max(0, e.air.up * 2 - 1);
          e.air.bank += (Math.max(-0.75, Math.min(0.75, -rate * (def.winged ? 0.34 : 0.12))) * free - e.air.bank) * ease;
          e.air.pitch += ((def.winged ? 0.9 * e.air.up * (1 - e.air.up) : -0.16 * free * Math.min(1, e.mo.speed / def.speed)) - e.air.pitch) * ease;
          e.mu.lean?.(e.mo.yaw, e.air.bank, e.air.pitch);
        }
        if (def.naval && onScreen) {
          if (e.wake) {
            // A dived submarine leaves only the thin trail of its periscope.
            const down = e.dive ?? 0;
            e.wake.update(moving ? (e.mo.speed / def.speed) * (1 - 0.7 * down) : 0, dt);
            e.wake.mesh.visible = moving || down < 0.5;
            e.wake.mesh.position.y = 0.04 + down * e.height * DIVE_DEPTH;
          }
          // Funnels smoke, thicker under way; a badly hit ship burns.
          for (const f of e.mu.funnels) if (Math.random() < dt * (moving ? 5 : 1.2)) {
            f.getWorldPosition(this.tmp);
            this.fx3.emit(era <= 5 && Math.random() < 0.5 ? 'blacksmoke' : 'smoke', this.tmp.x, this.tmp.y, this.tmp.z, 1, era <= 5 ? 0.3 : 0.22);
          }
          if (hpRatio < 0.5 && e.mu.hull && Math.random() < dt * (hpRatio < 0.25 ? 14 : 5)) {
            const at = (hash2(id, 8, 1 + Math.floor(Math.random() * 2)) - 0.5) * e.mu.hull.len * 0.6;
            const [bx, bz] = [ix + Math.cos(e.mo.yaw) * at, iz - Math.sin(e.mo.yaw) * at];
            this.fx3.emit(hpRatio < 0.25 ? 'blacksmoke' : 'smoke', bx, 0.24, bz, 1, 0.45);
            if (hpRatio < 0.25) this.fx3.emit('fire', bx, 0.2, bz, 1, 0.9);
          }
        }
        if (def.flying && hpRatio < 0.5 && Math.random() < dt * (hpRatio < 0.25 ? 16 : 7)) this.fx3.emit(hpRatio < 0.25 ? 'blacksmoke' : 'smoke', ix, e.air!.y + flightAlt(kind) * e.air!.up + 0.2, iz, 1, 0.5);
      } else {
        e.rig!.body.rotation.y = e.mo.yaw;
        // Each unit gets its own phase so a crowd does not move in lockstep.
        e.rig!.update(anim, t + hash2(id, 2, 3) * 3, tool, dtMs);
      }
      this.showCover(s, e, id, owner.color, era, dt, uy);
      this.showRing(s, e, id, sel);
      const carry = w && w.carry > 0 && w.carryKind ? w.carryKind : undefined;
      const group = this.groupBadge(id);
      if (sel || hpRatio < 1 || carry || rank || fleeing || group) {
        const top = project(ix, (e.air ? e.air.y + flightAlt(kind) * (e.air.up - 1) : uy) + e.height + 0.1, iz);
        const big = isVehicle(kind) || kind === 'saltcart' || kind === 'cavalry' || !!def.winged;
        bars.push({ x: top.x, y: top.y - 4, w: big ? 22 : 16, hp: sel || hpRatio < 1 ? hpRatio : -1, carry, rank, flare, fleeing, group });
      }
    }

    // Anything that vanished this frame dies: units fall, buildings collapse into rubble.
    for (const [id, e] of this.ents) {
      if (alive.has(id)) continue;
      if (s.c.kind[id] !== undefined) {
        // Still alive, just out of sight (fog, sheltering): keep the figure for its return.
        e.obj.visible = false;
        if (e.cover) e.cover.root.visible = false;
        e.hidden = true;
        continue;
      }
      this.ents.delete(id);
      if (e.cover) {
        this.scene.remove(e.cover.root);
        e.obj.children[0].position.y = 0;
      }
      if (e.hidden || (e.building && becameField(s, e.kind, e.x, e.z))) {
        this.scene.remove(e.obj); // fell unseen, or a farm that is a field of crops now
        continue;
      }
      e.ring.visible = false;
      e.obj.children.forEach((c) => {
        if ((c as Mesh).geometry === TEAM_RING_GEO) c.visible = false;
      });
      e.obj.visible = true;
      this.dying.push({ obj: e.obj, t0: this.time, building: e.building, spin: hash2(id, 4, 4) > 0.5 ? 1 : -1, mu: e.mu, y0: e.obj.position.y, fall: e.air && !e.building ? { ground: e.air.y, alt: flightAlt(e.kind) * e.air.up, vx: Math.cos(e.mo.yaw) * e.mo.speed, vz: -Math.sin(e.mo.yaw) * e.mo.speed, yaw: e.mo.yaw, crashed: false } : undefined, sink: e.mu?.hull && !e.building ? { yaw: e.mo.yaw, len: e.mu.hull.len } : undefined });
      if (e.wake) {
        e.wake.mesh.visible = false;
        this.fx3.explode(e.x, e.z, 0.8, 0.15);
      }
      if (e.air) this.fx3.explode(e.x, e.z, 0.45, e.air.y + flightAlt(e.kind) * e.air.up);
      e.xray?.show(false);
      e.mu?.die();
      const ey = gy(e.x, e.z);
      if (!e.building && !e.air && !e.wake) this.fx3.emit('dust', e.x, ey, e.z, 3, 0.4);
      if (e.building) {
        // Collapse: a burst of dust and debris, then smoke over the ruin.
        this.fx3.emit('dust', e.x, ey, e.z, 14 + 8 * e.size, 0.6 + e.size * 0.45);
        this.fx3.emit('debris', e.x, ey + 0.4, e.z, 12 + 6 * e.size, 0.5 + e.size * 0.2);
        this.fx3.emit('blacksmoke', e.x, ey + 0.5, e.z, 6, 0.6 + e.size * 0.25);
        const rb = models ? (e.style === 2 || (e.style === 1 && isFort(e.kind)) ? masonryRubble(e.size, e.style === 2, id) : makeRubble(this.assets, e.size)) : null;
        if (rb) {
          rb.position.set(e.x, ey, e.z);
          const g = new Group();
          g.add(rb);
          this.scene.add(g);
          this.dying.push({ obj: g, t0: this.time + 1400, building: true, spin: 0 });
        }
      }
    }
    this.dying = this.dying.filter((d) => {
      const age = (this.time - d.t0) / 1000;
      const life = d.sink ? 5 : d.spin === 0 ? 6 : d.building ? 2 : d.mu ? 3.2 : 2.4;
      if (age > life) {
        this.scene.remove(d.obj);
        return false;
      }
      const inner = d.obj.children[0];
      if (d.spin === 0) {
        // Rubble: appears as the building falls, then settles into the ground.
        d.obj.visible = age >= 0;
        d.obj.position.y = -Math.max(0, age - 4) * 0.25;
      } else if (d.building) {
        const k = Math.min(1, age / 1.4);
        inner.scale.y = Math.max(0.02, 1 - k * k);
        inner.rotation.z = 0.06 * d.spin * k;
        inner.position.x = Math.sin(age * 40) * 0.03 * (1 - k);
      } else if (d.sink && d.mu) {
        // Holed: she heels over, goes down by the head or stern, and the sea boils where she was.
        const { yaw, len } = d.sink;
        const k = Math.min(1, age / 4.6);
        const down = k * k;
        d.mu.update('idle', dtMs, 'none');
        d.obj.quaternion.setFromAxisAngle(this.tmp.set(-Math.sin(yaw), 0, -Math.cos(yaw)), d.spin * 0.5 * Math.min(1, age / 3) ** 1.5);
        d.obj.quaternion.multiply(this.tmpQ.setFromAxisAngle(this.tmp.set(Math.cos(yaw), 0, -Math.sin(yaw)), d.spin * 0.55 * Math.min(1, age / 2.4)));
        d.obj.position.y = (d.y0 ?? 0) - down * (0.5 + len * 0.42);
        const at = (Math.random() - 0.5) * len * 0.8;
        const [bx, bz] = [d.obj.position.x + Math.cos(yaw) * at, d.obj.position.z - Math.sin(yaw) * at];
        if (Math.random() < dt * 26) this.fx3.emit('steam', bx, 0.05, bz, 1, 1.1);
        if (k < 0.7 && Math.random() < dt * 14) this.fx3.emit('blacksmoke', bx, 0.2, bz, 1, 0.8);
        if (k < 0.5 && Math.random() < dt * 14) this.fx3.emit('fire', bx, 0.2, bz, 1, 1.2);
      } else if (d.fall && d.mu) {
        // Shot down: it spins on along its course, trailing smoke, and breaks up where it hits.
        const f = d.fall;
        const down = Math.min(1, age / FALL_TIME);
        if (!f.crashed) {
          d.obj.position.x += f.vx * dt * 0.8;
          d.obj.position.z += f.vz * dt * 0.8;
          d.mu.update('idle', dtMs, 'none');
          d.mu.lean?.(f.yaw + d.spin * age * 1.4, d.spin * age * 1.9, -0.7 * down);
          const ground = gy(d.obj.position.x, d.obj.position.z);
          const y = f.ground + f.alt * (1 - down * down);
          d.obj.position.y = d.y0! - f.alt * down * down;
          if (Math.random() < dt * 30) this.fx3.emit('blacksmoke', d.obj.position.x, y + 0.15, d.obj.position.z, 1, 0.7);
          if (Math.random() < dt * 20) this.fx3.emit('fire', d.obj.position.x, y + 0.1, d.obj.position.z, 1, 0.8);
          if (down >= 1 || y <= ground) {
            f.crashed = true;
            d.obj.visible = false;
            this.fx3.explode(d.obj.position.x, d.obj.position.z, 1, ground);
          }
        }
      } else if (d.mu) {
        d.mu.update('idle', dtMs, 'none');
        if (d.mu.root.children.length && !d.mu.root.getObjectByProperty('isSkinnedMesh', true)) {
          inner.rotation.z = -0.25 * Math.min(1, age / 0.6); // vehicles slump
        }
        d.obj.position.y = (d.y0 ?? 0) - Math.max(0, age - 2.2) * 0.4;
      } else {
        const fall = Math.min(1, age / 0.45);
        inner.rotation.x = d.spin * (Math.PI / 2) * fall * fall;
        inner.position.y = -Math.max(0, age - 1.2) * 0.35;
      }
      return true;
    });

    // Placement ghost.
    if (overlay.ghost) {
      const g = overlay.ghost;
      const owner = s.players[g.player];
      const style = eraStyle(owner.era);
      const size = KINDS[g.kind].size;
      const key = `${models}|${g.kind}|${owner.era}|${owner.color}|${owner.faction}|${g.level ?? 1}`;
      if (!this.ghost || this.ghost.key !== key) {
        if (this.ghost) this.scene.remove(this.ghost.obj);
        const fortKind = isFort(g.kind);
        const mb = fortKind ? makeFort(g.kind, owner.era, teamOf(owner.color), 0b00010001, 0, g.level ?? 1) : models ? makeModelBuilding(this.assets, g.kind, owner.era, size, teamOf(owner.color), 0, owner.faction) : null;
        let obj: Object3D;
        if (mb) {
          obj = mb.root;
          ghostly(obj);
        } else obj = new Mesh(buildingGeometry(g.kind, style, owner.color), GHOST_MAT);
        obj.renderOrder = 3;
        this.ghost = { key, obj };
        this.scene.add(obj);
      }
      this.ghost.obj.position.set(g.x + size / 2, gy(g.x + size / 2, g.y + size / 2), g.y + size / 2);
      this.ghost.obj.visible = true;
    } else if (this.ghost) this.ghost.obj.visible = false;

    // Strike blasts: one huge explosion, then a rising column of smoke.
    for (const k of s.blasts) {
      const key = `${k.x},${k.y},${k.impact}`;
      const tt = (s.tick - k.impact) / 20;
      if (!this.blastsSeen.has(key)) {
        this.blastsSeen.add(key);
        this.fx3.explode(k.x, k.y, 3, gy(k.x, k.y));
        for (let i = 0; i < 6; i++) {
          const ex = k.x + (Math.random() - 0.5) * STRIKE.radius;
          const ez = k.y + (Math.random() - 0.5) * STRIKE.radius;
          this.fx3.explode(ex, ez, 1.2, gy(ex, ez));
        }
      }
      if (tt < 2.5 && Math.random() < dt * 20) this.fx3.emit('blacksmoke', k.x, gy(k.x, k.y) + 0.5 + tt * 1.5, k.y, 1, 2.2);
    }
    this.drawShots(s, interp.alpha, vis, gy);
    this.missiles.update(s, interp.alpha, dt, this.fx3, gy, (x, y) => !vis.fog || vis.fog[Math.floor(y) * s.map.width + Math.floor(x)] === 2);
    this.fx3.update(dt);

    // Camera and the sun's shadow frustum follow the view.
    inkWidth(0.9 / (cam.zoom * 45));
    const [jx, jy] = this.shudder(cam, dt);
    const target = aimCamera(this.camera, cam.x + jx, cam.y + jy, cam.zoom, cam.viewW, cam.viewH);
    const reach = (Math.max(cam.viewW, cam.viewH) / (cam.zoom * 45)) * 0.75 + 4;
    const sh = this.sun.shadow.camera;
    sh.left = -reach;
    sh.right = reach;
    sh.top = reach;
    sh.bottom = -reach;
    sh.near = 1;
    sh.far = 120;
    sh.updateProjectionMatrix();
    // Snap to shadow texels so edges do not crawl while scrolling.
    const texel = (2 * reach) / this.sun.shadow.mapSize.x;
    const tgt = new Vector3(Math.round(target.x / texel) * texel, 0, Math.round(target.z / texel) * texel);
    this.sun.target.position.copy(tgt);
    this.sun.position.copy(tgt).add(SUN);
    this.sun.target.updateMatrixWorld();
    this.composer.render(dtMs / 1000);

    this.drawOverlay(s, cam, hover, overlay, vis, bars, crews, interp);
  }

  /**
   * Build each building and unit look of this era and the next once, a few frames apart, so the first
   * hut to be placed or knight to appear does not freeze the picture while its materials compile.
   */
  private warmUp(s: GameState): void {
    if (!this.warmed.has('fields')) {
      this.warmed.add('fields');
      this.warming.push(() => this.scatter?.warmFields());
    }
    for (const p of s.players)
      for (const era of [p.era, p.era + 1]) {
        const key = `${p.faction}|${p.color}|${era}`;
        if (era > MAX_ERA || this.warmed.has(key)) continue;
        this.warmed.add(key);
        const team = teamOf(p.color);
        for (const kind of Object.keys(KINDS) as EntityKind[]) {
          const def = KINDS[kind];
          if (!def.isBuilding || isFort(kind) || (def.minEra ?? 0) > era) continue;
          // The solid building with its scaffolding, then the see-through copy shown while placing it.
          const make = () => makeModelBuilding(this.assets, kind, era, def.size, team, 0, p.faction)?.root;
          this.warming.push(make, () => {
            const o = make();
            if (o) ghostly(o);
            return o;
          });
        }
        this.warming.push(() => makeCover('', era, p.color, era >= DIG.gunEra, 0).root);
        for (const kind of Object.keys(KINDS) as EntityKind[]) {
          if (!KINDS[kind].isBuilding && (KINDS[kind].minEra ?? 0) <= era) 
            this.warming.push(() => {
              const o = makeModelUnit(this.assets, kind, era, p.faction, p.color)?.root;
              if (o) new Xray(o, p.color).show(true);
              return o;
            });
        }
      }
    if (!this.warming.length || ++this.warmTick % 4) return;
    const o = this.warming.shift()!();
    if (!o) return;
    // Shaders depend on where they draw: compiled for the screen, they would all be built again for
    // the post-processing buffer the world is really drawn into.
    const target = this.gl.getRenderTarget();
    this.gl.setRenderTarget(this.composer.readBuffer);
    this.gl.compile(o, this.camera, this.scene);
    this.gl.setRenderTarget(target);
    // Compiling leaves the pictures behind: send those across now too.
    o.traverse((x) => {
      const mat = (x as Mesh).material;
      for (const m of Array.isArray(mat) ? mat : mat ? [mat] : [])
        for (const v of Object.values(m)) if (v instanceof Texture && v.image) this.gl.initTexture(v);
    });
  }

  /** Cover goes up as the soldier digs in and drops as it leaves; behind it the soldier crouches in the pit. */
  private showCover(s: GameState, e: Ent, id: EntityId, team: string, era: number, dt: number, y: number): void {
    const at = s.c.dug[id];
    const digging = at !== undefined && at >= 0;
    if (!digging && !e.cover) return;
    const armed = gunsWhenDug(s.c.kind[id], era);
    const key = `${era}|${team}|${armed}`;
    if (digging && e.cover?.key !== key) {
      if (e.cover) this.scene.remove(e.cover.root);
      const up = e.cover?.up ?? 0;
      e.cover = makeCover(key, era, team, armed, hash2(id, 8, 1) * Math.PI * 2);
      e.cover.up = up;
      this.scene.add(e.cover.root);
    }
    const c = e.cover!;
    // The cover stays on its spot while the soldier walks away from it.
    if (digging) {
      c.root.position.set(e.x, y, e.z);
      const d = 0.4;
      const g = (ax: number, az: number) => groundY(s.map, e.x + ax, e.z + az);
      const [w, o, n, m] = [g(-d, 0), g(d, 0), g(0, -d), g(0, d)];
      layCover(c, (o - w) / (2 * d), (m - n) / (2 * d), Math.max(0, g(0, 0) - (w + o + n + m) / 4));
    }
    const up = digging ? Math.max(Math.min(1, (s.tick - at) / DIG.ticks), Math.min(c.up, 1)) : Math.max(0, c.up - dt * 3);
    if (digging && up < 1 && e.obj.visible && Math.random() < dt * 14) {
      const a = Math.random() * Math.PI * 2;
      this.fx3.emit('dust', e.x + Math.cos(a) * 0.36, y, e.z + Math.sin(a) * 0.36, 1, 0.35);
    }
    raiseCover(c, up, e.mo.yaw);
    if (!e.obj.visible) c.root.visible = false;
    e.obj.children[0].position.y = digging ? -PIT * up : 0;
    if (up <= 0) {
      this.scene.remove(c.root);
      e.cover = undefined;
    }
  }

  /** How far below its waterline a ship sits: submarines slide under and up again, only the periscope staying out. */
  private sink(s: GameState, e: Ent, id: EntityId, dt: number): number {
    if (!s.c.sub[id]) return 0;
    const want = underwater(s, id) ? 1 : 0;
    e.dive = e.dive === undefined ? want : e.dive + Math.max(-dt / 1.6, Math.min(dt / 1.6, want - e.dive));
    const k = e.dive * e.dive * (3 - 2 * e.dive);
    const depth = k * e.height * DIVE_DEPTH;
    e.ring.position.y = 0.03 + depth;
    if (k > 0 && !e.shade) e.obj.add((e.shade = diveShade()));
    if (e.shade) {
      e.shade.visible = k > 0.05;
      e.shade.position.y = 0.02 + depth;
      e.shade.rotation.y = e.mo.yaw;
      e.shade.scale.set(1.9, 1, 0.5);
    }
    return depth;
  }

  /** Selection ring (with a quick pop when it appears), hover ring, and the flash on an order's target. */
  private showRing(s: GameState, e: Ent, id: EntityId, sel: boolean): void {
    const flash = this.order.target === id && this.time - this.order.at < 500 && Math.floor((this.time - this.order.at) / 125) % 2 === 0;
    const show = sel || flash || this.hoverId === id;
    if (!show) {
      e.ring.visible = false;
      return;
    }
    const mine = s.c.owner[id] === 0;
    const mat = flash && !mine ? FOE_MAT : sel || flash ? RING_MAT : mine ? HOVER_MAT : FOE_MAT;
    if (!e.ring.visible || e.ring.material !== mat) {
      e.ring.material = mat;
      e.ringAt = this.time;
    }
    e.ring.visible = true;
    const r = (e.ring.userData.r ??= e.ring.scale.x) as number;
    const pop = 1 + 0.4 * Math.max(0, 1 - (this.time - e.ringAt) / 160);
    const oval = e.ring.userData.oval as [number, number] | undefined;
    if (oval) e.ring.scale.set(oval[0] * pop, 1, oval[1] * pop);
    else e.ring.scale.setScalar(r * pop);
  }

  /** "Hardened: +35% attack, +16% defence" rising over a unit that has just been promoted. */
  private drawPromotions(b: CanvasRenderingContext2D, s: GameState, vis: Vis, left: number, top: number, zoom: number): void {
    this.promoted = this.promoted.filter((p) => this.time - p.t0 < PROMOTION_MS && s.c.position[p.id]);
    b.save();
    b.textAlign = 'center';
    b.lineJoin = 'round';
    for (const p of this.promoted) {
      if (!vis.canSee(p.id) || s.c.inside[p.id] !== undefined) continue;
      const u = (this.time - p.t0) / PROMOTION_MS;
      const at = s.c.position[p.id];
      const alt = flightAlt(s.c.kind[p.id]);
      const c = project(at.x, groundY(s.map, at.x, at.y) + alt, at.y);
      const r = RANKS[p.rank];
      const x = c.x - left;
      const y = c.y - top - (KINDS[s.c.kind[p.id]].size > 1 || isVehicle(s.c.kind[p.id]) ? 66 : 54) - 12 * Math.sqrt(u);
      b.globalAlpha = Math.min(1, u * 8, (1 - u) * 4);
      b.strokeStyle = 'rgba(20,12,4,0.9)';
      b.lineWidth = 3 / zoom;
      for (const [text, dy, size, color] of [[r.name, 0, 13, '#ffd76a'], [`+${Math.round(r.damage * 100)}% attack  +${Math.round(r.armour * 100)}% defence`, 13, 11, '#fff3d0']] as const) {
        b.font = `700 ${size / zoom}px system-ui, sans-serif`;
        b.strokeText(text, x, y + dy / zoom);
        b.fillStyle = color;
        b.fillText(text, x, y + dy / zoom);
      }
    }
    b.restore();
  }

  /**
   * Heavy blows in view shake the picture by a pixel or three for a moment (zoom-1 px offset).
   * Only the drawing moves: the camera, the pointer and the health bars stay put.
   */
  private shudder(cam: Camera, dt: number): [number, number] {
    for (const j of this.fx3.jolts) {
      const at = worldToScreen(j.x, j.z);
      const off = Math.max(Math.abs(at.x - cam.x) / cam.viewW, Math.abs(at.y - cam.y) / cam.viewH) * cam.zoom;
      if (off < 0.6) this.quake = Math.min(1, this.quake + j.power * 0.3 * (1 - off));
    }
    this.fx3.jolts.length = 0;
    if (this.quake < 0.02 || this.calm?.matches) {
      this.quake = 0;
      return [0, 0];
    }
    const px = (3 * this.quake) / cam.zoom;
    const t = this.time / 1000;
    this.quake *= Math.exp(-7 * dt);
    return [Math.sin(t * 71) * px, Math.sin(t * 93 + 1) * px * 0.8];
  }

  /** Every arrow, bullet and shell in the air: muzzle flashes, flight and what happens where it lands. */
  private drawShots(s: GameState, alpha: number, vis: Vis, gy: (x: number, y: number) => number): void {
    const seen = (x: number, y: number) => !vis.fog || vis.fog[Math.floor(y) * s.map.width + Math.floor(x)] === 2;
    const list: Projectile[] = [];
    const now = new Set<Shot>();
    for (const m of s.shots) {
      now.add(m);
      const t = Math.max(0, Math.min(1, (s.tick - m.start + alpha) / (m.impact - m.start)));
      const h0 = this.muzzleOf(m, gy(m.x0, m.y0));
      let f = this.flying.get(m);
      const fresh = !f;
      if (!f) this.flying.set(m, (f = { t, end: { x: 0, z: 0, h: 0, g: 0, wet: false } }));
      this.endOf(s, m, gy, f.end);
      if (fresh) {
        // After a load or a hitch shots turn up half way: no flash for those.
        if (s.tick - m.start <= 4 && seen(m.x0, m.y0)) this.muzzle(s, m, h0, gy(m.x0, m.y0));
        if (instant(m.style) && seen(m.x, m.y)) this.impact(m, f.end);
      }
      const was = Math.min(f.t, t);
      f.t = t;
      const { x, z, h } = f.end;
      if (!seen(m.x0 + (x - m.x0) * t, m.y0 + (z - m.y0) * t)) continue;
      list.push({ x0: m.x0, y0: m.y0, h0, x1: x, y1: z, h1: h, t, was, arc: m.alt ? 0 : arcHeight(m.style, m.kind, Math.hypot(m.x - m.x0, m.y - m.y0)), style: m.style, kind: m.kind, era: m.era });
    }
    for (const [m, f] of this.flying) {
      if (now.has(m)) continue;
      this.flying.delete(m);
      if (!instant(m.style) && seen(m.x, m.y)) this.impact(m, f.end);
    }
    this.fx3.projectiles(list);
  }

  /** Where a shot is seen to land: on the near wall of a building, not hidden in the middle of it. */
  private endOf(s: GameState, m: Shot, gy: (x: number, y: number) => number, out: ShotEnd): void {
    out.x = m.x + m.ox;
    out.z = m.y + m.oy;
    out.g = gy(m.x, m.y);
    out.h = m.alt ? out.g + m.alt + 0.15 : m.lob ? out.g : out.g + 0.3;
    out.wet = s.map.terrain[Math.floor(m.y) * s.map.width + Math.floor(m.x)] === Terrain.Water;
    const foe = s.c.kind[m.target];
    if (!foe || !KINDS[foe].isBuilding || m.fell !== undefined) return;
    const d = Math.hypot(m.x - m.x0, m.y - m.y0);
    const back = Math.min(d * 0.8, KINDS[foe].size * 0.46);
    out.x -= ((m.x - m.x0) / (d || 1)) * back;
    out.z -= ((m.y - m.y0) / (d || 1)) * back;
    out.h = out.g + Math.min(0.75, 0.25 + KINDS[foe].size * 0.15);
  }

  /** Height a shot leaves from. */
  private muzzleOf(m: Shot, ground: number): number {
    const def = KINDS[m.kind];
    if (def.naval) return 0.35;
    return ground + (def.flying ? flightAlt(m.kind) + 0.12 : def.isBuilding ? this.ents.get(m.from)?.mb?.muzzle ?? 1.1 : m.kind === 'flaktrack' ? 0.6 : m.kind === 'tank' || isSiege(m.kind) ? 0.4 : m.gun ? 0.27 : 0.45);
  }

  /** Flash and smoke as a gun fires. */
  private muzzle(s: GameState, m: Shot, h0: number, g0: number): void {
    const { style, x0, y0 } = m;
    if (style !== 'bullet' && style !== 'flak' && style !== 'shell' && style !== 'rocket' && style !== 'greatshot') return;
    const dx = m.x - x0;
    const dy = m.y - y0;
    const def = KINDS[m.kind];
    const d = Math.max(0.6, Math.hypot(dx, dy));
    // The flash is out at the end of the barrel: over the cover for a machine gun, off the wall for a tower.
    const reach = m.gun ? 0.58 : def.isBuilding ? def.size * 0.3 : def.flying ? 0.3 : isSiege(m.kind) || m.kind === 'tank' ? 0.72 : 0.38;
    const out = Math.min(0.5, reach / d);
    const [fx, fz] = [x0 + dx * out, y0 + dy * out];
    const organ = kindDef(m.kind, s.players[m.player].faction).fires === 'organ';
    if (style === 'greatshot') {
      // The great gun wraps itself in white smoke and shakes the dust from the ground.
      this.fx3.gunfire(fx, h0, fz, dx, dy, 2.6, 12);
      this.fx3.emit('dust', x0, g0, y0, 8, 1.3);
      this.fx3.sparks(fx, h0, fz, 8, 0.6);
      this.fx3.jolts.push({ x: x0, z: y0, power: 1 });
      this.fx3.light(fx, h0 + 0.4, fz, 0.25, 14);
    } else if (style === 'bullet' || style === 'flak') this.fx3.gunfire(fx, h0, fz, dx, dy, style === 'flak' ? 1 : 0.8, organ ? 2 : m.era <= 5 && !m.gun && !def.flying ? 2 : 1);
    else if (style === 'rocket') {
      // The rocket leaves on a jet of flame and a cloud blown out behind the tube.
      this.fx3.gunfire(x0 - (dx / d) * 0.25, h0, y0 - (dy / d) * 0.25, -dx, -dy, 1.2, 6);
      this.fx3.emit('muzzle', fx, h0, fz, 1, 1.3);
    } else {
      const heavy = isSiege(m.kind) || def.isBuilding || m.kind === 'siegeship';
      this.fx3.gunfire(fx, h0, fz, dx, dy, heavy ? 1.9 : 1.5, heavy ? 8 : 5);
      if (!def.isBuilding && !def.naval) this.fx3.emit('dust', x0, g0, y0, 3, 0.8);
      this.fx3.light(fx, h0 + 0.3, fz, 0.15, heavy ? 8 : 5);
    }
    const ship = this.ents.get(m.from);
    if (ship?.mu?.broadside) {
      // The whole gun deck speaks: flashes and smoke along the engaged side.
      const yaw = ship.mo.yaw;
      const flank = Math.sign(Math.sin(yaw) * dx + Math.cos(yaw) * dy) || 1;
      for (let g = -3; g <= 3; g++) {
        const gx = x0 + Math.cos(yaw) * g * 0.17 + Math.sin(yaw) * flank * 0.3;
        const gz = y0 - Math.sin(yaw) * g * 0.17 + Math.cos(yaw) * flank * 0.3;
        this.fx3.gunfire(gx, 0.16, gz, Math.sin(yaw) * flank, Math.cos(yaw) * flank, 0.9, 0);
        this.fx3.emit('gunsmoke', gx, 0.18, gz, 2, 0.8);
      }
    }
  }

  /** What is seen where a shot lands. */
  private impact(m: Shot, end: ShotEnd): void {
    const fx = this.fx3;
    const { x, z, h, g, wet } = end;
    const { big, burning } = shotLook(m.style, m.kind, m.era);
    /** Hits on a wall burst there; the rest on the ground. */
    const wall = !m.alt && h > g + 0.35;
    const y = wall ? h - 0.3 : g;
    if (m.alt && (m.style === 'flak' || m.style === 'rocket')) {
      // An air burst: a flash, a black puff that hangs in the sky, a few hot splinters.
      const [bx, by, bz] = [x + (Math.random() - 0.5) * 0.5, h + (Math.random() - 0.5) * 0.4, z + (Math.random() - 0.5) * 0.5];
      fx.emit('flash', bx, by, bz, 1, 0.55);
      fx.sparks(bx, by, bz, 8, 0.7);
      fx.emit('blacksmoke', bx, by, bz, m.style === 'rocket' ? 6 : 4, 0.55);
      return;
    }
    if (m.fell) {
      // Trees come down: splinters fly and the dust hangs where they stood.
      fx.emit('debris', x, g + 0.7, z, 14, 0.9);
      for (const [dx, dz] of [[0, 0], [0.8, 0], [-0.8, 0], [0, 0.8], [0, -0.8]]) fx.emit('dust', x + dx * Math.min(1, m.fell), g + 0.1, z + dz * Math.min(1, m.fell), 5, 1.2);
    }
    switch (m.style) {
      case 'bomb': return fx.explode(x, z, 1.3, y, wet);
      case 'greatshot': return fx.explode(x, z, 1.4, y, wet);
      case 'shell':
      case 'rocket': return fx.explode(x, z, big ? 1 : 0.65, y, wet);
      case 'stone':
        // A boulder throws up earth, and fire if it was burning; a slingstone only a puff of dust.
        if (!big) return fx.emit('dust', x, g, z, 3, 0.55);
        if (burning) {
          fx.explode(x, z, 0.85, y, wet);
          fx.emit('fire', x, y + 0.1, z, 14, 2.4);
        } else fx.ground(x, z, 0.95, y, wet);
        return;
      case 'arrow':
      case 'bolt': {
        if (m.alt) return;
        const heavy = m.style === 'bolt';
        if (heavy) {
          fx.emit('debris', x, h, z, 6, 0.55);
          fx.sparks(x, h, z, 5, 0.6);
        }
        if (burning) {
          fx.emit('fire', x, h - 0.1, z, 4, 1);
          fx.sparks(x, h, z, 4, 0.45);
        }
        if (wet) return fx.emit('steam', x, g, z, 2, 0.5);
        fx.emit('dust', x, y, z, heavy ? 6 : 2, heavy ? 0.9 : 0.45);
        // Into a wall it splinters; in the ground it stands.
        return wall ? undefined : fx.stick(m.x0, m.y0, x, g, z, heavy, burning);
      }
      case 'bullet':
        fx.sparks(x, h, z, 4, 0.5);
        fx.emit('muzzle', x, h, z, 1, 0.45);
        if (!m.alt) fx.emit(wet ? 'steam' : 'dust', x, y, z, 2, 0.45);
        return;
      case 'flame':
        fx.emit('fire', x, g + 0.1, z, 14, 2.2);
        fx.emit('smoke', x, g + 0.3, z, 1, 0.5);
        return fx.light(x, g + 0.6, z, 0.4, 12);
      case 'plasma': return fx.emit('plasma', x, g + 0.1, z, 14, 2);
      case 'firepot':
        fx.explode(x, z, 0.75, y, wet);
        return fx.emit('fire', x, y + 0.1, z, 22, 2.6);
      case 'sunbeam':
        fx.emit('fire', x, h - 0.15, z, 6, 1);
        return fx.emit('smoke', x, h, z, 1, 0.4);
      case 'heal': return fx.emit('heal', x, g + 0.2, z, 6);
      case 'beam':
        fx.sparks(x, h, z, 6, 0.6);
        return fx.emit('plasma', x, h, z, 3, 1);
    }
  }

  /** Screen-space layer: fog, glints, markers, bars, projectiles, fires, strikes, drag box. */
  private drawOverlay(
    s: GameState,
    cam: Camera,
    hover: { x: number; y: number } | null,
    overlay: OverlayState,
    vis: Vis,
    bars: Array<{ x: number; y: number; w: number; hp: number; carry?: ResourceGlyph; rank?: number; flare?: boolean; fleeing?: boolean; group?: number }>,
    crews: CrewBadge[],
    interp: Interp,
  ): void {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const ctx = this.ctx;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, this.overlay.width, this.overlay.height);
    const z = cam.zoom * dpr;
    ctx.setTransform(z, 0, 0, z, 0, 0);
    ctx.imageSmoothingEnabled = false;
    const left = cam.x - cam.viewW / 2 / cam.zoom;
    const top = cam.y - cam.viewH / 2 / cam.zoom;
    const bw = cam.viewW / cam.zoom + 2;
    const bh = cam.viewH / cam.zoom + 2;
    const b = ctx;
    const m = s.map;

    if (overlay.marker && overlay.marker.age < 600) {
      const mk = worldToScreen(overlay.marker.x, overlay.marker.y);
      const x = mk.x - left;
      const y = mk.y - top - groundY(m, overlay.marker.x, overlay.marker.y) * HEIGHT_PX;
      // Two rings closing on the spot, in the colour of the order.
      const u = overlay.marker.age / 600;
      b.strokeStyle = this.time - this.order.at < 700 ? this.order.color : ORDER_COL.move!;
      for (const lag of [0, 0.22]) {
        const k = Math.min(1, Math.max(0, (u - lag) / (1 - lag)));
        const r = 15 * (1 - k) * (1 - k) + 2;
        b.globalAlpha = (1 - k) * (u < lag ? 0 : 1);
        b.lineWidth = 1.6;
        b.beginPath();
        b.ellipse(x, y, r, r / 2, 0, 0, Math.PI * 2);
        b.stroke();
      }
      b.globalAlpha = 1;
    }
    if (overlay.places) {
      b.globalAlpha = Math.min(1, overlay.places.fade * 1.6) * 0.85;
      b.strokeStyle = 'rgba(20, 30, 12, 0.7)';
      b.fillStyle = ORDER_COL.move!;
      b.lineWidth = 0.7;
      for (const [px, py] of overlay.places.spots) {
        const p = worldToScreen(px, py);
        b.beginPath();
        b.ellipse(p.x - left, p.y - top - groundY(m, px, py) * HEIGHT_PX, 4.4, 2.2, 0, 0, Math.PI * 2);
        b.fill();
        b.stroke();
      }
      b.globalAlpha = 1;
    }
    if (hover && inBounds(m, hover.x, hover.y) && !overlay.ghost) {
      const p = worldToScreen(hover.x + 0.5, hover.y + 0.5);
      drawHoverTile(b, p.x - left, p.y - top - groundY(m, hover.x + 0.5, hover.y + 0.5) * HEIGHT_PX, 1 / cam.zoom);
    }


    if (vis.fog) {
      this.fog.update(m, vis.fog, this.time, { left, top, width: bw, height: bh }, (x, y) => groundY(m, x, y) * HEIGHT_PX);
      this.fog.draw(b, left, top, bw, bh);
    }

    if (overlay.attacks?.lines.length)
      drawAttackLines(b, overlay.attacks.lines, overlay.attacks.age, left, top, cam.zoom, this.time, (x, y, alt) => (groundY(m, x, y) + alt) * HEIGHT_PX);

    this.drawPromotions(b, s, vis, left, top, cam.zoom);
    for (const d of bars) {
      const bx = Math.round(d.x - left - d.w / 2);
      const by = Math.round(d.y - top);
      if (d.hp >= 0) {
        b.fillStyle = '#1a0806';
        b.fillRect(bx - 1, by - 1, d.w + 2, 4);
        b.fillStyle = d.hp > 0.5 ? '#5ad040' : d.hp > 0.25 ? '#e0c030' : '#e04030';
        b.fillRect(bx, by, Math.max(1, Math.round(d.w * d.hp)), 2);
      }
      if (d.rank) drawRankBadge(b, bx - 6, by + 1, d.rank, 1.3, d.flare);
      if (d.fleeing) drawRoutFlag(b, bx + d.w / 2, by - 3, this.time);
      if (d.group) {
        // Control-group number tag to the right of the bar.
        const gx = bx + d.w + (d.carry ? 9 : 2);
        b.fillStyle = 'rgba(12,12,14,0.85)';
        b.fillRect(gx, by - 4, 6, 7);
        b.fillStyle = '#f1d27a';
        b.font = 'bold 6px sans-serif';
        b.textBaseline = 'top';
        b.fillText(String(d.group), gx + 1.2, by - 3.5);
      }
      if (d.carry) {
        // Beside the bar, or centred over the head when nothing else is shown there.
        const alone = d.hp < 0 && !d.rank && !d.group;
        drawLoadMark(b, d.carry, alone ? bx + d.w / 2 : bx + d.w + 5, by + 1);
      }
    }

    drawCoins(b, s, (id) => vis.canSee(id), left, top, cam.zoom, (x, y) => groundY(m, x, y) * HEIGHT_PX);
    drawCrewBadges(b, crews, left, top, cam.zoom);
    drawFrontier(b, s, vis.fog, left, top, cam.zoom, this.time, (x, y) => groundY(m, x, y) * HEIGHT_PX);
    drawPlaces(b, s, left, top, cam.zoom, this.time, (x, y) => groundY(m, x, y) * HEIGHT_PX);
    drawStoryUnits(b, s, left, top, cam.zoom, this.time, interp, (x, y) => groundY(m, x, y) * HEIGHT_PX);
    if (overlay.guards?.length) drawGuardMarks(b, overlay.guards, left, top, cam.zoom, this.time, (x, y, alt) => (groundY(m, x, y) + alt) * HEIGHT_PX);
    if (overlay.rally?.length) drawRallyFlags(b, overlay.rally, left, top, cam.zoom, this.time, (x, y) => groundY(m, x, y) * HEIGHT_PX);
    if (overlay.scans?.length) drawScans(b, overlay.scans, left, top, cam.zoom, this.time, (x, y) => groundY(m, x, y) * HEIGHT_PX);

    const R = STRIKE.radius;
    for (const k of s.strikes) {
      const c = worldToScreen(k.x, k.y);
      const pulse = 0.5 + 0.5 * Math.sin(this.time / 90);
      b.strokeStyle = `rgba(255,60,40,${0.5 + 0.5 * pulse})`;
      b.lineWidth = 1;
      b.beginPath();
      b.ellipse(c.x - left, c.y - top, R * HALF_W, (R * HALF_W) / 2, 0, 0, Math.PI * 2);
      b.stroke();
      b.beginPath();
      b.moveTo(c.x - left - 6, c.y - top);
      b.lineTo(c.x - left + 6, c.y - top);
      b.moveTo(c.x - left, c.y - top - 3);
      b.lineTo(c.x - left, c.y - top + 3);
      b.stroke();
    }
    if (overlay.ghost) {
      const g = overlay.ghost;
      const size = KINDS[g.kind].size;
      const lift = (tx: number, ty: number) => groundY(s.map, tx + 0.5, ty + 0.5) * HEIGHT_PX;
      if (g.line) {
        for (const [tx, ty, ok] of g.line) {
          const p = worldToScreen(tx, ty);
          b.drawImage(ok ? this.okTile : this.badTile, p.x - HALF_W - left, p.y - top - lift(tx, ty));
        }
      } else {
        for (let ty = g.y; ty < g.y + size; ty++) {
          for (let tx = g.x; tx < g.x + size; tx++) {
            const p = worldToScreen(tx, ty);
            b.drawImage(g.valid ? this.okTile : this.badTile, p.x - HALF_W - left, p.y - top - lift(tx, ty));
          }
        }
      }
    }

    ctx.setTransform(1, 0, 0, 1, 0, 0);
    if (!this.assets.done) {
      // Models stream in at startup; procedural stand-ins are shown meanwhile.
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.fillStyle = 'rgba(0,0,0,0.55)';
      ctx.fillRect(12, 48, 190, 22);
      ctx.fillStyle = '#f5e7a1';
      ctx.font = '12px Georgia, serif';
      ctx.fillText(`Loading models ${this.assets.loaded}/${this.assets.total}`, 20, 63);
      ctx.setTransform(1, 0, 0, 1, 0, 0);
    }
    if (overlay.box) {
      const { x0, y0, x1, y1 } = overlay.box;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.fillStyle = 'rgba(255,245,200,0.08)';
      ctx.strokeStyle = '#f5e7a1';
      ctx.lineWidth = 1;
      const x = Math.min(x0, x1) + 0.5;
      const y = Math.min(y0, y1) + 0.5;
      ctx.fillRect(x, y, Math.abs(x1 - x0), Math.abs(y1 - y0));
      ctx.strokeRect(x, y, Math.abs(x1 - x0), Math.abs(y1 - y0));
      ctx.setTransform(1, 0, 0, 1, 0, 0);
    }
  }
}

/** Which side of a dock's footprint faces the most water: 0 +X, 1 +Z (map y), 2 -X, 3 -Z. */
function waterSide(m: TileMap, x: number, y: number, size: number): number {
  const counts = [0, 0, 0, 0];
  for (let k = 0; k < size; k++) {
    if (isSailable(m, x + size, y + k)) counts[0]++;
    if (isSailable(m, x + k, y + size)) counts[1]++;
    if (isSailable(m, x - 1, y + k)) counts[2]++;
    if (isSailable(m, x + k, y - 1)) counts[3]++;
  }
  return counts.indexOf(Math.max(...counts));
}
