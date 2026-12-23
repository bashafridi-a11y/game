import {
  BufferAttribute,
  BufferGeometry,
  Color,
  CylinderGeometry,
  DataArrayTexture,
  DataTexture,
  DoubleSide,
  Euler,
  ExtrudeGeometry,
  FloatType,
  Group,
  LatheGeometry,
  LinearFilter,
  LinearMipmapLinearFilter,
  Matrix4,
  Mesh,
  MeshStandardMaterial,
  Path,
  PlaneGeometry,
  Quaternion,
  RGBAFormat,
  RepeatWrapping,
  SRGBColorSpace,
  Shape,
  SphereGeometry,
  Vector2,
  Vector3,
} from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { hash2 } from '../engine/rng';
import type { Team } from './catalog';
import { CONCRETE, DARK, Kit, METAL, STONE, STONE_DARK, WOOD, WOOD_DARK, plainMaterial } from './fortKit';
import { pbrTex } from './pbr';
import { Face, TRIM, flat } from './stoneCastle';
import type { TownStyle } from './townStyle';

/**
 * Parts and materials for the town buildings (townEarly, townClassic, townModern).
 * Colour names below are photo materials projected in world space, on top of the plain ones in fortKit;
 * the castle's own colours are translated, and any '#rrggbb' is a plain matt colour.
 */
export const TAU = Math.PI * 2;
/** Yaw of a Face looking toward +Z, the camera's left-hand side of a building. */
export const FRONT = -Math.PI / 2;

interface Photo {
  /** Texture set in textures/pbr, or one of the painted ones below. */
  tex: string;
  /** Repeats per tile. */
  scale: number;
  tint: string;
  /** Brightness: photos are darker than the surfaces they stand for. */
  gain: number;
  /** How much of the photo's own colour stays. */
  sat?: number;
  /** Rain streaks, dirt at the foot and broad tone patches (0..1). */
  wear?: number;
  metal?: number;
  rough?: number;
}

const PHOTO: Record<string, Photo> = {
  thatch: { tex: 'thatch', scale: 1.15, tint: '#dcc088', gain: 2.15, sat: 0.5, wear: 0.55 },
  thatchOld: { tex: 'thatch', scale: 1.15, tint: '#a08a62', gain: 1.5, sat: 0.5, wear: 0.6 },
  log: { tex: 'bark_oak', scale: 1.7, tint: '#a98560', gain: 1.9, sat: 0.6, wear: 0.3 },
  beam: { tex: 'wood_dark', scale: 1.8, tint: '#7d5a3c', gain: 2.0, sat: 0.6, wear: 0.2 },
  plank: { tex: 'wood_planks', scale: 1.7, tint: '#b98c5c', gain: 1.6, sat: 0.7, wear: 0.4 },
  plankGrey: { tex: 'wood_planks', scale: 1.7, tint: '#93836f', gain: 1.45, sat: 0.4, wear: 0.5 },
  daub: { tex: 'plaster', scale: 1.0, tint: '#c9a578', gain: 1.25, sat: 0.4, wear: 0.9 },
  lime: { tex: 'plaster', scale: 0.9, tint: '#efe4cc', gain: 1.2, sat: 0.3, wear: 0.6 },
  ochre: { tex: 'plaster', scale: 0.9, tint: '#dcb87c', gain: 1.2, sat: 0.3, wear: 0.6 },
  hide: { tex: 'plaster', scale: 1.6, tint: '#b28a5c', gain: 1.15, sat: 0.3, wear: 0.9, rough: 0.85 },
  hideDark: { tex: 'plaster', scale: 1.6, tint: '#7d5a3a', gain: 1.1, sat: 0.3, wear: 0.8, rough: 0.85 },
  bone: { tex: 'plaster', scale: 2, tint: '#e8dcc0', gain: 1.2, sat: 0.2 },
  rubble: { tex: 'stone_rubble', scale: 1.6, tint: '#b8ab98', gain: 2.0, sat: 0.4, wear: 0.6 },
  ashlar: { tex: 'stone_block', scale: 1.4, tint: '#c4b69c', gain: 2.3, sat: 0.35, wear: 0.6 },
  ashlarDark: { tex: 'stone_block', scale: 1.4, tint: '#98907f', gain: 2.1, sat: 0.35, wear: 0.7 },
  trim: { tex: 'plaster', scale: 0.9, tint: '#e6dfcc', gain: 1.2, sat: 0.15, wear: 0.35 },
  slab: { tex: 'plaster', scale: 0.8, tint: '#cfc4ae', gain: 1.15, sat: 0.2, wear: 0.7 },
  tiles: { tex: 'roof_clay', scale: 2.2, tint: '#cf9170', gain: 1.7, sat: 0.5, wear: 0.4 },
  slates: { tex: 'roof_slate', scale: 2.2, tint: '#8b9cb0', gain: 2.0, sat: 0.5, wear: 0.4 },
  brick: { tex: '@brick', scale: 2.3, tint: '#b0705a', gain: 1.15, sat: 1, wear: 0.6 },
  brickDark: { tex: '@brick', scale: 2.3, tint: '#8a5444', gain: 1.1, sat: 1, wear: 0.7 },
  brickPale: { tex: '@brick', scale: 2.3, tint: '#d2ac7e', gain: 1.15, sat: 1, wear: 0.6 },
  // Roofs and walls of the nations (townStyle.ts).
  shingle: { tex: 'wood_planks', scale: 2.4, tint: '#9a7a60', gain: 1.9, sat: 0.4, wear: 0.7 },
  seaSlate: { tex: 'roof_slate', scale: 2.2, tint: '#7ea3c4', gain: 2.1, sat: 0.4, wear: 0.4 },
  forgeSlate: { tex: 'roof_slate', scale: 2.2, tint: '#7c838e', gain: 2.0, sat: 0.3, wear: 0.5 },
  amberTile: { tex: 'roof_clay', scale: 2.2, tint: '#dc9a4e', gain: 1.75, sat: 0.4, wear: 0.4 },
  romanTile: { tex: 'roof_clay', scale: 2.2, tint: '#d59168', gain: 1.75, sat: 0.4, wear: 0.45 },
  jadeTile: { tex: 'roof_clay', scale: 2.4, tint: '#74bda6', gain: 1.95, sat: 0.12, wear: 0.35, rough: 0.75 },
  goldTile: { tex: 'roof_clay', scale: 2.4, tint: '#f0bd48', gain: 2.1, sat: 0.15, wear: 0.3, rough: 0.65 },
  oliveTile: { tex: 'roof_clay', scale: 2.4, tint: '#8cb884', gain: 1.8, sat: 0.12, wear: 0.35, rough: 0.75 },
  turquoise: { tex: 'roof_clay', scale: 3, tint: '#4dbcc4', gain: 1.9, sat: 0.08, wear: 0.25, rough: 0.65 },
  lead: { tex: 'metal_painted', scale: 1.4, tint: '#8c9aa6', gain: 1.4, sat: 0.1, wear: 0.4, metal: 0.25, rough: 0.5 },
  lacquer: { tex: 'wood_dark', scale: 1.8, tint: '#b5402c', gain: 1.9, sat: 0.2, wear: 0.15, rough: 0.6 },
  whitewash: { tex: 'plaster', scale: 0.9, tint: '#f3ecdc', gain: 1.25, sat: 0.2, wear: 0.5 },
  cream: { tex: 'plaster', scale: 0.9, tint: '#f0dfbb', gain: 1.22, sat: 0.3, wear: 0.55 },
  sandWash: { tex: 'plaster', scale: 0.9, tint: '#e6c794', gain: 1.2, sat: 0.3, wear: 0.65 },
  redEarth: { tex: 'plaster', scale: 0.9, tint: '#c98d62', gain: 1.15, sat: 0.3, wear: 0.7 },
  roseWash: { tex: 'plaster', scale: 0.9, tint: '#d99a7c', gain: 1.18, sat: 0.3, wear: 0.55 },
  pompeii: { tex: 'plaster', scale: 0.9, tint: '#b5533a', gain: 1.12, sat: 0.3, wear: 0.55 },
  honey: { tex: 'stone_block', scale: 1.4, tint: '#deb878', gain: 2.4, sat: 0.3, wear: 0.55 },
  sandstone: { tex: 'stone_block', scale: 1.4, tint: '#dcc194', gain: 2.4, sat: 0.3, wear: 0.55 },
  travertine: { tex: 'stone_block', scale: 1.3, tint: '#e4dac4', gain: 2.4, sat: 0.2, wear: 0.5 },
  ashlarPale: { tex: 'stone_block', scale: 1.4, tint: '#ccc8bc', gain: 2.35, sat: 0.2, wear: 0.6 },
  ashlarWarm: { tex: 'stone_block', scale: 1.4, tint: '#b39a80', gain: 2.2, sat: 0.35, wear: 0.65 },
  mudBrick: { tex: '@brick', scale: 2.6, tint: '#d6a970', gain: 1.15, sat: 1, wear: 0.65 },
  brickRoman: { tex: '@brick', scale: 2.6, tint: '#c47c58', gain: 1.15, sat: 1, wear: 0.55 },
  greyBrick: { tex: '@brick', scale: 2.4, tint: '#a3a39b', gain: 1.1, sat: 1, wear: 0.6 },
  copper: { tex: 'metal_painted', scale: 1.4, tint: '#7fb09a', gain: 1.35, sat: 0.1, wear: 0.6, rough: 0.7 },
  sheet: { tex: '@ribbed', scale: 2.2, tint: '#a9adad', gain: 1.0, sat: 1, wear: 0.7, metal: 0.25, rough: 0.6 },
  sheetRust: { tex: '@ribbed', scale: 2.2, tint: '#9a7a62', gain: 1.0, sat: 1, wear: 1, metal: 0.15, rough: 0.75 },
  sheetGreen: { tex: '@ribbed', scale: 2.2, tint: '#77805c', gain: 1.0, sat: 1, wear: 0.7, metal: 0.1, rough: 0.7 },
  sheetTan: { tex: '@ribbed', scale: 2.2, tint: '#c5b48e', gain: 1.05, sat: 1, wear: 0.6, metal: 0.1, rough: 0.7 },
  steelwork: { tex: 'metal_worn', scale: 1.6, tint: '#8e9296', gain: 1.5, sat: 0.3, wear: 0.5, metal: 0.5, rough: 0.5 },
  concrete: { tex: 'plaster', scale: 0.7, tint: '#bdb8ac', gain: 1.15, sat: 0.15, wear: 1 },
  concreteDark: { tex: 'plaster', scale: 0.7, tint: '#87847c', gain: 1.1, sat: 0.15, wear: 1 },
  concreteSand: { tex: 'plaster', scale: 0.7, tint: '#d2b88e', gain: 1.15, sat: 0.2, wear: 1 },
  concreteCool: { tex: 'plaster', scale: 0.7, tint: '#a3a9ae', gain: 1.12, sat: 0.12, wear: 1 },
  render: { tex: 'plaster', scale: 0.7, tint: '#e6dfd0', gain: 1.15, sat: 0.15, wear: 0.7 },
  tarmac: { tex: 'plaster', scale: 1.2, tint: '#55565a', gain: 1.1, sat: 0.1, wear: 0.4 },
  gravel: { tex: 'stone_rubble', scale: 2.6, tint: '#a59a88', gain: 1.6, sat: 0.3 },
  earth: { tex: 'plaster', scale: 1.3, tint: '#8d7250', gain: 1.1, sat: 0.3, wear: 0.4 },
  ceramic: { tex: '@panel', scale: 0.9, tint: '#e4e8ea', gain: 1.05, sat: 1, wear: 0.25, metal: 0.05, rough: 0.35 },
  ceramicDark: { tex: '@panel', scale: 0.9, tint: '#59626c', gain: 1.05, sat: 1, wear: 0.25, metal: 0.4, rough: 0.4 },
};

/** Flat-colour materials: [colour, roughness, metalness, glow]. */
const FLAT: Record<string, [string, number, number, number?]> = {
  pane: ['#36434a', 0.12, 0.55],
  paneLit: ['#e9b765', 0.4, 0, 0.35],
  curtain: ['#5a747c', 0.08, 0.7],
  white: ['#e9e6dc', 0.7, 0],
  black: ['#1c1d1f', 0.7, 0.1],
  rope: ['#b69a68', 0.95, 0],
  straw: ['#d9b660', 0.95, 0],
  sack: ['#c4a878', 0.95, 0],
  clay: ['#b56b42', 0.85, 0],
  grain: ['#e0b84e', 0.9, 0],
  fish: ['#a7b3b8', 0.4, 0.3],
  yellow: ['#e2ae2c', 0.6, 0.1],
  hazard: ['#c9482f', 0.6, 0.1],
  sage: ['#8a9a7c', 0.8, 0],
  green: ['#4e6a3c', 0.8, 0],
  crate: ['#9c7a4c', 0.85, 0],
  coal: ['#26241f', 0.8, 0.1],
  olive: ['#6a6e4c', 0.75, 0.1],
  boxRed: ['#a2492f', 0.6, 0.2],
  boxBlue: ['#46677f', 0.6, 0.2],
  boxOchre: ['#b98c3c', 0.6, 0.2],
};

/** Brick, ribbed sheet and panel surfaces painted on a canvas, with a normal map worked out from their relief. */
function paint(kind: string, normal: boolean): HTMLCanvasElement {
  const N = 256;
  const h = new Float32Array(N * N);
  const tone = new Float32Array(N * N);
  for (let y = 0; y < N; y++)
    for (let x = 0; x < N; x++) {
      const i = y * N + x;
      const grit = hash2(x, y, 3) * 0.12;
      if (kind === '@brick') {
        const row = Math.floor(y / 32);
        const u = (x + (row % 2) * 32) % N;
        const edge = Math.min(u % 64, 63 - (u % 64), y % 32, 31 - (y % 32));
        const brick = edge >= 2.5;
        h[i] = brick ? 1 - grit * 0.6 : 0.2;
        tone[i] = brick ? 0.72 + hash2(Math.floor(u / 64), row, 9) * 0.42 - grit : 1.25 - grit;
      } else if (kind === '@ribbed') {
        const w = Math.sin((x / N) * TAU * 16);
        const lap = y % 128 < 3;
        h[i] = 0.5 + w * 0.5;
        tone[i] = (0.88 + w * 0.12 - grit * 0.5) * (lap ? 0.7 : 1) * (0.94 + hash2(Math.floor(x / 64), Math.floor(y / 128), 4) * 0.12);
      } else {
        // Panels of uneven width with fine joints.
        const row = Math.floor(y / 64);
        const cut = 60 + Math.floor(hash2(row, 1, 6) * 120);
        const edge = Math.min(y % 64, Math.abs(x - cut), x, N - 1 - x);
        const joint = edge < 1.6;
        h[i] = joint ? 0 : 1;
        tone[i] = joint ? 0.5 : 0.94 + hash2(row, x < cut ? 0 : 1, 7) * 0.1 - grit * 0.15;
      }
    }
  const c = document.createElement('canvas');
  c.width = c.height = N;
  const g = c.getContext('2d')!;
  const im = g.createImageData(N, N);
  const at = (x: number, y: number) => h[((y + N) % N) * N + ((x + N) % N)];
  for (let y = 0; y < N; y++)
    for (let x = 0; x < N; x++) {
      const i = y * N + x;
      const px = normal
        ? [128 + (at(x - 1, y) - at(x + 1, y)) * 90, 128 + (at(x, y + 1) - at(x, y - 1)) * 90, 235]
        : [tone[i] * 205, tone[i] * 205, tone[i] * 205];
      im.data.set([px[0], px[1], px[2], 255], i * 4);
    }
  g.putImageData(im, 0, 0);
  return c;
}

/** Everything a vertex needs to know about its surface: one row of the palette texture. */
interface Surface {
  tint: Color;
  /** Layer in the photo array. */
  layer: number;
  scale: number;
  gain: number;
  sat: number;
  wear: number;
  rough: number;
  metal: number;
  glow: Color;
}

/** Photos in the array, in layer order; layer 0 is plain white for flat colours. */
const LAYERS = ['@flat', ...new Set(Object.values(PHOTO).map((d) => d.tex))];
const LAYER_PX = 512;
const PALETTE_ROWS = 256;

/**
 * All town surfaces share one material: the photos sit in a texture array and each vertex carries
 * the number of its palette row. So a building is one mesh and one draw call, however many
 * different things it is made of.
 */
class TownSurface {
  readonly material: MeshStandardMaterial;
  private rows = new Map<string, number>();
  private data = new Float32Array(PALETTE_ROWS * 4 * 4);
  private palette = new DataTexture(this.data, 4, PALETTE_ROWS, RGBAFormat, FloatType);

  constructor() {
    const maps = photoArray('_c', true);
    const nrms = photoArray('_n', false);
    this.material = new MeshStandardMaterial({ side: DoubleSide });
    const uniforms = { tMaps: { value: maps }, tNrms: { value: nrms }, tGrime: { value: pbrTex('plaster_c') }, tPal: { value: this.palette } };
    this.material.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, uniforms);
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', `#include <common>
attribute float surf;
uniform highp sampler2D tPal;
varying vec3 vTPos, vTNrm;
varying float vTUp;
varying vec4 vS0, vS1, vS2, vS3;`)
        .replace('#include <begin_vertex>', `#include <begin_vertex>
vTPos = (modelMatrix * vec4(transformed, 1.0)).xyz;
vTNrm = mat3(modelMatrix) * objectNormal;
vTUp = position.y;
int row = int(surf + 0.5);
vS0 = texelFetch(tPal, ivec2(0, row), 0);
vS1 = texelFetch(tPal, ivec2(1, row), 0);
vS2 = texelFetch(tPal, ivec2(2, row), 0);
vS3 = texelFetch(tPal, ivec2(3, row), 0);`);
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', `#include <common>
varying vec3 vTPos, vTNrm;
varying float vTUp;
varying vec4 vS0, vS1, vS2, vS3; // tint + layer; scale, gain, saturation, wear; roughness, metalness; glow
uniform highp sampler2DArray tMaps, tNrms;
uniform sampler2D tGrime;
vec3 gW;
vec2 gTop;`)
        .replace('#include <map_fragment>', `{
  vec3 n = normalize(vTNrm);
  gW = pow(abs(n), vec3(4.0));
  gW /= gW.x + gW.y + gW.z;
  vec3 p = vTPos * vS1.x;
  float layer = floor(vS0.w + 0.5);
  // Roof courses run along the eaves whichever way the slope faces.
  gTop = abs(n.x) > abs(n.z) ? p.zx : p.xz;
  vec3 c = texture(tMaps, vec3(p.zy, layer)).rgb * gW.x + texture(tMaps, vec3(gTop, layer)).rgb * gW.y + texture(tMaps, vec3(p.xy, layer)).rgb * gW.z;
  c = mix(vec3(dot(c, vec3(0.3, 0.55, 0.15))), c, vS1.z) * vS1.y;
  // Rain streaks, dirt at the foot and broad tone patches.
  float wear = vS1.w;
  float side = 1.0 - abs(n.y);
  float patchy = texture2D(tGrime, vTPos.xz * 0.21 + vTPos.y * 0.13).g;
  float streak = texture2D(tGrime, vec2((vTPos.x - vTPos.z) * 1.3, vTPos.y * 0.11)).g;
  float foot = smoothstep(0.34, 0.0, vTUp + (streak - 0.45) * 0.5) * side;
  c *= mix(1.0, 0.62 + patchy * 0.8, wear);
  c *= 1.0 - wear * (0.34 * smoothstep(0.52, 0.34, streak) * side + 0.38 * foot);
  // Roofs: odd replaced tiles, sun-bleached and damp patches, and moss where the damp stays.
  float slope = smoothstep(0.2, 0.45, abs(n.y)) * (1.0 - smoothstep(0.965, 0.995, abs(n.y))) * step(0.2, wear);
  float odd = fract(sin(dot(floor(gTop * vec2(5.0, 7.0)), vec2(12.9898, 78.233))) * 43758.5453);
  float damp = texture2D(tGrime, vTPos.xz * 0.47 + 0.31).g;
  c *= 1.0 + slope * (odd - 0.5) * 0.3;
  c *= mix(vec3(1.0), mix(vec3(1.12, 1.02, 0.9), vec3(0.84, 0.92, 0.98), smoothstep(0.32, 0.62, damp)), slope);
  // Walls catch light toward the eaves.
  c *= mix(0.88, 1.06, smoothstep(0.0, 1.1, vTUp));
  diffuseColor.rgb *= vS0.rgb * c;
  float moss = slope * wear * smoothstep(0.46, 0.62, damp) * smoothstep(0.35, 0.6, texture2D(tGrime, vTPos.zx * 1.9).g);
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.115, 0.125, 0.04), moss * 0.7);
}`)
        .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = vS2.x;')
        .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor = vS2.y;')
        .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += vS3.rgb;')
        .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
{
  vec3 n = normalize(vTNrm);
  vec3 p = vTPos * vS1.x;
  float layer = floor(vS0.w + 0.5);
  vec2 tx = texture(tNrms, vec3(p.zy, layer)).xy * 2.0 - 1.0;
  vec2 ty = texture(tNrms, vec3(gTop, layer)).xy * 2.0 - 1.0;
  vec2 tz = texture(tNrms, vec3(p.xy, layer)).xy * 2.0 - 1.0;
  vec3 up = abs(n.x) > abs(n.z) ? vec3(ty.y, 0.0, ty.x) : vec3(ty.x, 0.0, ty.y);
  vec3 d = vec3(0.0, tx.y, tx.x) * gW.x + up * gW.y + vec3(tz.x, tz.y, 0.0) * gW.z;
  normal = normalize((viewMatrix * vec4(normalize(n + d * 0.8), 0.0)).xyz) * (gl_FrontFacing ? 1.0 : -1.0);
}`);
    };
    this.material.customProgramCacheKey = () => 'town';
  }

  /** The palette row of a colour name, added on first use. */
  row(name: string, teamColor: string, glow?: string): number {
    const key = TEAMED.has(name) ? `${name}|${teamColor}` : name;
    let r = this.rows.get(key);
    if (r === undefined) {
      r = this.rows.size;
      if (r >= PALETTE_ROWS) throw new Error('town palette is full');
      this.rows.set(key, r);
      const s = surfaceOf(name, teamColor, glow);
      this.data.set([s.tint.r, s.tint.g, s.tint.b, s.layer, s.scale, s.gain, s.sat, s.wear, s.rough, s.metal, 0, 0, s.glow.r, s.glow.g, s.glow.b, 0], r * 16);
      this.palette.needsUpdate = true;
    }
    return r;
  }
}

/** Names whose look depends on the owner. */
const TEAMED = new Set(['cloth', 'awning', 'team', 'glow']);
/** The castle palette (fortKit, stoneCastle) in town materials, so castle parts can be used in towns. */
const CASTLE: Record<string, string> = { [STONE]: 'ashlar', [STONE_DARK]: 'ashlarDark', [TRIM]: 'trim', [WOOD]: 'plank', [WOOD_DARK]: 'beam', [CONCRETE]: 'concrete', [DARK]: 'black', [METAL]: 'steelwork' };

/** Is this a surface the town palette knows? (An unknown name would come out white.) */
export const isSurface = (name: string): boolean => /^#[0-9a-f]{6}$/i.test(name) || TEAMED.has(name) || name in CASTLE || name in PHOTO || name in FLAT || !!plainMaterial(name);

function surfaceOf(name: string, teamColor: string, glow?: string): Surface {
  name = CASTLE[name] ?? name;
  if (name === 'team') name = new Color(teamColor).b >= new Color(teamColor).r ? 'slates' : 'tiles';
  const d = PHOTO[name];
  if (d) return { tint: new Color(d.tint), layer: LAYERS.indexOf(d.tex), scale: d.scale, gain: d.gain, sat: d.sat ?? 0.5, wear: d.wear ?? 0, rough: d.rough ?? 0.92, metal: d.metal ?? 0, glow: new Color(0) };
  const plain = (tint: Color, rough: number, metal: number, light = new Color(0)): Surface => ({ tint, layer: 0, scale: 1, gain: 1, sat: 1, wear: 0, rough, metal, glow: light });
  if (name === 'cloth') return plain(new Color(teamColor), 0.85, 0);
  // Team cloth a little sun-bleached, for tents and stalls.
  if (name === 'awning') return plain(new Color(teamColor).lerp(new Color('#e8d9b8'), 0.22), 0.95, 0);
  if (name === 'glow') return plain(new Color(glow ?? teamColor), 0.6, 0, new Color(glow ?? teamColor).multiplyScalar(2.2));
  const f = FLAT[name];
  if (f) return plain(new Color(f[0]), f[1], f[2], new Color(f[0]).multiplyScalar(f[3] ?? 0));
  const m = plainMaterial(name);
  if (m) return plain(m.color.clone(), m.roughness, m.metalness, m.emissive.clone().multiplyScalar(m.emissiveIntensity));
  return plain(new Color(name), 0.9, 0);
}

/** The photos as one texture array; grey until they have all arrived. */
function photoArray(suffix: string, colour: boolean): DataArrayTexture {
  const px = LAYER_PX;
  const data = new Uint8Array(px * px * 4 * LAYERS.length);
  for (let i = 0; i < data.length; i += 4) data.set(i < px * px * 4 && colour ? [255, 255, 255, 255] : colour ? [120, 110, 95, 255] : [128, 128, 255, 255], i);
  const t = new DataArrayTexture(data, px, px, LAYERS.length);
  t.format = RGBAFormat;
  t.wrapS = t.wrapT = RepeatWrapping;
  t.minFilter = LinearMipmapLinearFilter;
  t.magFilter = LinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = 8;
  if (colour) t.colorSpace = SRGBColorSpace;
  t.needsUpdate = true;
  const c = document.createElement('canvas');
  c.width = c.height = px;
  const g = c.getContext('2d', { willReadFrequently: true })!;
  void Promise.all(
    LAYERS.map(async (name, layer) => {
      if (layer === 0) return;
      let src: CanvasImageSource;
      if (name.startsWith('@')) src = paint(name, !colour);
      else {
        const im = new Image();
        im.src = `./textures/pbr/${name}${suffix}.jpg`;
        await im.decode();
        src = im;
      }
      // Bottom row first, as WebGL counts.
      g.setTransform(1, 0, 0, -1, 0, px);
      g.drawImage(src, 0, 0, px, px);
      data.set(g.getImageData(0, 0, px, px).data, layer * px * px * 4);
    }),
  )
    .catch((e) => console.warn('town textures failed', e))
    .then(() => (t.needsUpdate = true));
  return t;
}

let surface: TownSurface | null = null;

/** A Kit with the town materials and a movable origin, so whole sub-buildings can be placed and turned. */
export class TownKit extends Kit {
  private frame: Matrix4 | null = null;
  /** The nation whose surfaces and roof shapes the building takes. */
  constructor(readonly style?: TownStyle) {
    super();
  }
  /** Points smoke rises from, in building space. */
  readonly smoke: Vector3[] = [];

  /** Draw `fn` with its origin at (x, y, z), turned by `yaw` and scaled. */
  within(x: number, y: number, z: number, yaw: number, fn: () => void, scale = 1): void {
    const old = this.frame;
    const m = new Matrix4().compose(new Vector3(x, y, z), new Quaternion().setFromEuler(new Euler(0, yaw, 0)), new Vector3(scale, scale, scale));
    this.frame = old ? old.clone().multiply(m) : m;
    fn();
    this.frame = old;
  }
  override add(geo: BufferGeometry, color: string, pos: Vector3, rot?: Euler, scale?: Vector3): void {
    super.add(geo, color, pos, rot, scale);
    if (this.frame) this.parts.get(color)!.at(-1)!.applyMatrix4(this.frame);
  }
  smokeAt(x: number, y: number, z: number): void {
    const p = new Vector3(x, y, z);
    this.smoke.push(this.frame ? p.applyMatrix4(this.frame) : p);
  }
  /** The surface names used so far. */
  get surfaces(): string[] {
    return [...this.parts.keys()];
  }

  /** One mesh for the lot. */
  override build(_era: number, _team: Team, teamColor: string, glow?: string): Group {
    surface ??= new TownSurface();
    const all: BufferGeometry[] = [];
    for (const [color, list] of this.parts) {
      const row = surface.row(this.style?.paint[color] ?? color, teamColor, glow);
      for (const geo of list) {
        geo.setAttribute('surf', new BufferAttribute(new Uint8Array(geo.attributes.position.count).fill(row), 1));
        all.push(geo);
      }
    }
    const mesh = new Mesh(mergeGeometries(all, false)!, surface.material);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    const g = new Group();
    g.add(mesh);
    return g;
  }
}

// ---- Roofs -------------------------------------------------------------------------------------

/** A gable roof with real thickness: ridge along X, `h` high over a wall `w` deep, overhanging `eave` all round. */
export function gable(k: Kit, mat: string, x: number, y: number, z: number, l: number, w: number, h: number, eave = 0.07, thick = 0.05, yaw = 0): void {
  const b = w / 2 + eave;
  const drop = (h / (w / 2)) * eave;
  const s = new Shape();
  s.moveTo(-b, -drop);
  s.lineTo(0, h);
  s.lineTo(b, -drop);
  if (k instanceof TownKit && k.style?.swept) {
    // Eastern slopes flatten toward eaves that turn up.
    s.lineTo(b * 1.1, -drop + thick + h * 0.14);
    s.quadraticCurveTo(b * 0.55, h * 0.3 + thick, 0, h + thick * 2);
    s.quadraticCurveTo(-b * 0.55, h * 0.3 + thick, -b * 1.1, -drop + thick + h * 0.14);
  } else {
    s.lineTo(b, -drop + thick);
    s.lineTo(0, h + thick * 1.25);
    s.lineTo(-b, -drop + thick);
  }
  s.closePath();
  const g = new ExtrudeGeometry(s, { depth: l + eave * 2, bevelEnabled: false });
  g.translate(0, 0, -l / 2 - eave).rotateY(Math.PI / 2);
  k.add(g, mat, new Vector3(x, y, z), new Euler(0, yaw, 0));
}

/** The triangle of wall under a gable roof (ridge along X), as long as the wall. */
export function gableEnds(k: Kit, mat: string, x: number, y: number, z: number, l: number, w: number, h: number, yaw = 0): void {
  const s = new Shape();
  s.moveTo(-w / 2, 0);
  s.lineTo(w / 2, 0);
  s.lineTo(0, h);
  s.closePath();
  const g = flat(s, l);
  g.translate(0, 0, -l / 2).rotateY(Math.PI / 2);
  k.add(g, mat, new Vector3(x, y, z), new Euler(0, yaw, 0));
}

/** Deep, soft-shouldered thatch: a rounded coat over a gable with a stitched ridge roll. */
export function thatchRoof(k: Kit, x: number, y: number, z: number, l: number, w: number, h: number, yaw = 0, mat = 'thatch'): void {
  const e = 0.1;
  const b = w / 2 + e;
  const drop = (h / (w / 2)) * e * 0.8;
  const t = 0.1;
  const s = new Shape();
  s.moveTo(-b, -drop);
  s.lineTo(-b * 0.96, -drop - 0.03);
  s.lineTo(0, h - t * 0.9);
  s.lineTo(b * 0.96, -drop - 0.03);
  s.lineTo(b, -drop);
  s.quadraticCurveTo(b * 0.97, -drop + t * 1.05, b * 0.86, -drop + t * 1.15 + h * 0.12);
  s.quadraticCurveTo(b * 0.42, h * 0.68, w * 0.05, h + t * 0.5);
  s.quadraticCurveTo(0, h + t * 0.9, -w * 0.05, h + t * 0.5);
  s.quadraticCurveTo(-b * 0.42, h * 0.68, -b * 0.86, -drop + t * 1.15 + h * 0.12);
  s.quadraticCurveTo(-b * 0.97, -drop + t * 1.05, -b, -drop);
  const g = new ExtrudeGeometry(s, { depth: l + e * 1.2, bevelEnabled: true, bevelSize: 0.03, bevelThickness: 0.035, bevelSegments: 2, curveSegments: 6 });
  g.translate(0, 0, -l / 2 - e * 0.6).rotateY(Math.PI / 2);
  const at = (dx: number, dy: number, dz: number) => new Vector3(x + dx * Math.cos(yaw) + dz * Math.sin(yaw), y + dy, z - dx * Math.sin(yaw) + dz * Math.cos(yaw));
  k.add(g, mat, new Vector3(x, y, z), new Euler(0, yaw, 0));
  // Ridge roll with crossed hazel spars.
  const roll = new CylinderGeometry(0.045, 0.045, l + e * 1.4, 8).rotateZ(Math.PI / 2);
  k.add(roll, 'thatchOld', at(0, h + t * 0.55, 0), new Euler(0, yaw, 0));
  const n = Math.max(3, Math.round(l / 0.2));
  for (let i = 0; i < n; i++) {
    const u = -l / 2 + ((i + 0.5) / n) * l;
    for (const sd of [-1, 1]) {
      const bar = new CylinderGeometry(0.008, 0.008, 0.2, 4).rotateX(sd * (Math.PI / 2 - Math.atan2(h, w / 2)));
      k.add(bar, 'beam', at(u, h + t * 0.42, sd * 0.075), new Euler(0, yaw, 0));
    }
  }
}

/** Round thatched roof with stepped courses. */
export function roundThatch(k: Kit, x: number, y: number, z: number, r: number, h: number, mat = 'thatch'): void {
  const pts: Vector2[] = [new Vector2(r * 0.9, -0.06), new Vector2(r * 1.02, -0.06)];
  const n = 5;
  for (let i = 0; i < n; i++) {
    const t0 = i / n;
    const t1 = (i + 1) / n;
    pts.push(new Vector2(r * (1.02 - t0 * 0.98), t0 * h + 0.045), new Vector2(r * (1.02 - t1 * 0.98) + r * 0.035, t1 * h * 0.985));
  }
  pts.push(new Vector2(0.001, h + 0.05));
  k.add(new LatheGeometry(pts, 22), mat, new Vector3(x, y, z));
  k.cyl('thatchOld', x, y + h - 0.03, z, 0.03, r * 0.14, 0.12, 10);
}

/** A hipped roof with a soffit board. */
export function hipRoof(k: Kit, mat: string, geo: BufferGeometry, x: number, y: number, z: number, l: number, w: number, trim = 'beam'): void {
  k.box(trim, x, y - 0.035, z, l * 0.985, 0.04, w * 0.985);
  k.add(geo, mat, new Vector3(x, y, z));
}

/** A barrel vault (hangars, huts): axis along X. */
export function vault(k: Kit, mat: string, x: number, y: number, z: number, l: number, w: number, h: number, yaw = 0, thick = 0.03): void {
  const s = new Shape();
  const n = 18;
  for (let i = 0; i <= n; i++) {
    const a = Math.PI * (i / n);
    const p: [number, number] = [Math.cos(a) * (w / 2), Math.sin(a) * h];
    if (i) s.lineTo(...p);
    else s.moveTo(...p);
  }
  for (let i = n; i >= 0; i--) {
    const a = Math.PI * (i / n);
    s.lineTo(Math.cos(a) * (w / 2 - thick), Math.sin(a) * (h - thick));
  }
  s.closePath();
  const g = flat(s, l);
  g.translate(0, 0, -l / 2).rotateY(Math.PI / 2);
  k.add(g, mat, new Vector3(x, y, z), new Euler(0, yaw, 0));
}

/** The half-round end wall of a vault. */
export function vaultEnd(k: Kit, mat: string, x: number, y: number, z: number, w: number, h: number, depth: number, yaw = 0): void {
  const s = new Shape();
  for (let i = 0; i <= 18; i++) {
    const a = Math.PI * (i / 18);
    if (i) s.lineTo(Math.cos(a) * (w / 2), Math.sin(a) * h);
    else s.moveTo(w / 2, 0);
  }
  s.closePath();
  const g = flat(s, depth);
  g.translate(0, 0, -depth / 2).rotateY(Math.PI / 2);
  k.add(g, mat, new Vector3(x, y, z), new Euler(0, yaw, 0));
}

// ---- Walls and openings ------------------------------------------------------------------------

/** Timber framing on a wall: posts, rails and corner braces. */
export function framing(f: Face, y: number, h: number, w: number, bays: number, braces = true, mat = 'beam'): void {
  const t = 0.034;
  for (let i = 0; i <= bays; i++) f.box(mat, 0.008, y, -w / 2 + (i / bays) * w, 0.03, h, t);
  for (const v of [0, 0.5, 1]) f.box(mat, 0.008, y + v * (h - t), 0, 0.03, t, w + t);
  if (!braces) return;
  for (const s of [-1, 1]) {
    const bw = w / bays;
    const len = Math.hypot(bw, h / 2);
    const g = new Shape();
    g.moveTo(-len / 2, -t / 2);
    g.lineTo(len / 2, -t / 2);
    g.lineTo(len / 2, t / 2);
    g.lineTo(-len / 2, t / 2);
    g.closePath();
    const b = flat(g, 0.024);
    b.rotateZ(s * Math.atan2(h / 2, bw));
    f.relief(mat, b, 0, y + h * 0.25 + t / 2, s * (w / 2 - bw / 2));
  }
}

/** Square window: glass, frame, sill, glazing bars and optional shutters. */
export function casement(f: Face, y: number, along: number, w: number, h: number, o: { frame?: string; shutters?: string; lit?: boolean; bars?: [number, number]; sill?: boolean } = {}): void {
  const fr = o.frame ?? 'beam';
  f.box(o.lit ? 'glass' : 'pane', 0.004, y, along, 0.014, h, w);
  for (const s of [-1, 1]) f.box(fr, 0.012, y - 0.012, along + s * (w / 2 + 0.008), 0.034, h + 0.024, 0.02);
  f.box(fr, 0.012, y + h, along, 0.038, 0.022, w + 0.04);
  if (o.sill !== false) f.box(fr, 0.02, y - 0.02, along, 0.055, 0.02, w + 0.06);
  const [nx, ny] = o.bars ?? [1, 1];
  for (let i = 1; i <= nx; i++) f.box(fr, 0.008, y, along - w / 2 + (i / (nx + 1)) * w, 0.018, h, 0.008);
  for (let i = 1; i <= ny; i++) f.box(fr, 0.008, y + (i / (ny + 1)) * h, along, 0.018, 0.008, w);
  if (o.shutters) for (const s of [-1, 1]) {
    f.box(o.shutters, 0.014, y, along + s * (w * 0.98 + 0.02), 0.018, h, w * 0.48);
    for (const v of [0.2, 0.75]) f.box(fr, 0.022, y + h * v, along + s * (w * 0.98 + 0.02), 0.014, 0.012, w * 0.48);
  }
}

/** Plank door with a frame, iron straps and a doorstep. */
export function door(f: Face, y: number, along: number, w: number, h: number, o: { mat?: string; frame?: string; step?: string; double?: boolean } = {}): void {
  const fr = o.frame ?? 'beam';
  f.box('black', 0.0, y, along, 0.012, h, w);
  const n = Math.max(3, Math.round(w / 0.045));
  for (let i = 0; i < n; i++) f.box(o.mat ?? 'plank', 0.008, y, along - w / 2 + ((i + 0.5) / n) * w, 0.018 + (i % 2) * 0.004, h - 0.01, (w / n) * 0.88);
  for (const v of [0.18, 0.76]) f.box('iron', 0.02, y + h * v, along, 0.012, 0.018, w * 0.9);
  if (o.double) f.box('black', 0.02, y, along, 0.01, h, 0.008);
  for (const s of [-1, 1]) f.box(fr, 0.014, y, along + s * (w / 2 + 0.018), 0.045, h, 0.036);
  f.box(fr, 0.016, y + h, along, 0.052, 0.036, w + 0.085);
  if (o.step) f.box(o.step, 0.06, y - 0.03, along, 0.12, 0.045, w + 0.1);
}

/** Outline of a round-headed arch standing on y = 0. */
function roundPath<T extends Path>(p: T, w: number, h: number): T {
  const r = w / 2;
  p.moveTo(-r, 0);
  p.lineTo(-r, h - r);
  for (let i = 1; i <= 10; i++) p.lineTo(-Math.cos((i / 10) * Math.PI) * r, h - r + Math.sin((i / 10) * Math.PI) * r);
  p.lineTo(r, 0);
  p.closePath();
  return p;
}
export const roundArch = (w: number, h: number, depth: number): BufferGeometry => flat(roundPath(new Shape(), w, h), depth);
export function roundFrame(w: number, h: number, rim: number, depth: number): BufferGeometry {
  const s = roundPath(new Shape(), w + rim * 2, h + rim);
  s.holes.push(roundPath(new Path(), w, h));
  return flat(s, depth);
}

/** Round-headed opening: dark, glazed or closed by doors, in a raised stone surround. */
export function archway(f: Face, y: number, along: number, w: number, h: number, fill: string, trim: string, out = 0): void {
  f.relief(fill, roundArch(w, h, 0.012), out, y, along);
  f.relief(trim, roundFrame(w, h, 0.035, 0.04), out, y, along);
}

/** Classical column with base and capital. */
export function column(k: Kit, mat: string, x: number, y: number, z: number, r: number, h: number): void {
  k.box(mat, x, y, z, r * 2.8, 0.04, r * 2.8);
  k.cyl(mat, x, y + 0.04, z, r * 1.15, r * 1.3, 0.03, 14);
  k.cyl(mat, x, y + 0.07, z, r * 0.86, r, h - 0.14, 14);
  k.cyl(mat, x, y + h - 0.075, z, r * 1.3, r * 0.9, 0.04, 14);
  k.box(mat, x, y + h - 0.036, z, r * 2.8, 0.036, r * 2.8);
}

/** Low pitched pediment over a portico: `w` wide along the face. */
export function pediment(f: Face, mat: string, out: number, y: number, along: number, w: number, h: number, depth: number): void {
  const s = new Shape();
  s.moveTo(-w / 2, 0);
  s.lineTo(w / 2, 0);
  s.lineTo(0, h);
  s.closePath();
  f.relief(mat, flat(s, depth), out, y, along);
}

/** Chimney stack with a cap and clay pots; smoke rises from it. */
export function chimney(k: TownKit, mat: string, x: number, y: number, z: number, h: number, w = 0.13, d = 0.1, pots = 1, cap = '#e2dccb'): void {
  k.box(mat, x, y, z, w, h, d);
  k.box(cap, x, y + h - 0.05, z, w + 0.035, 0.03, d + 0.035);
  k.box(mat, x, y + h - 0.02, z, w * 1.02, 0.03, d * 1.02);
  for (let i = 0; i < pots; i++) k.cyl('clay', x + (i - (pots - 1) / 2) * (w / Math.max(1, pots)) * 0.95, y + h + 0.01, z, 0.018, 0.024, 0.07, 8);
  k.smokeAt(x, y + h + 0.1, z);
}

// ---- Yard clutter ------------------------------------------------------------------------------

export function barrel(k: Kit, x: number, z: number, s = 1, y = 0): void {
  const g = new LatheGeometry([[0, 0], [0.056, 0], [0.068, 0.045], [0.071, 0.085], [0.068, 0.125], [0.056, 0.17], [0.05, 0.17], [0.048, 0.155], [0, 0.155]].map(([a, b]) => new Vector2(a * s, b * s)), 12);
  k.add(g, 'plank', new Vector3(x, y, z));
  for (const v of [0.035, 0.13]) k.cyl('iron', x, y + v * s, z, 0.069 * s, 0.069 * s, 0.014 * s, 12);
}

export function crate(k: Kit, x: number, z: number, s = 0.18, yaw = 0, y = 0): void {
  k.box('plank', x, y, z, s, s, s, yaw);
  for (const v of [0, 1 - 0.14]) k.box('beam', x, y + v * s, z, s * 1.06, s * 0.14, s * 1.06, yaw);
  const c = Math.cos(yaw);
  const n = Math.sin(yaw);
  for (const a of [-1, 1]) for (const b of [-1, 1]) {
    const [dx, dz] = [a * s * 0.47, b * s * 0.47];
    k.box('beam', x + dx * c + dz * n, y, z - dx * n + dz * c, s * 0.14, s, s * 0.14, yaw);
  }
}

export function sacks(k: Kit, x: number, z: number, n: number, seed: number, mat = 'sack'): void {
  for (let i = 0; i < n; i++) {
    const row = i < 3 ? 0 : 1;
    const g = new SphereGeometry(0.07, 10, 7);
    const a = hash2(i, seed, 1) * TAU;
    k.add(g, mat, new Vector3(x + ((i % 3) - 1 + row * 0.5) * 0.1 + Math.cos(a) * 0.012, 0.045 + row * 0.075, z + Math.sin(a) * 0.02), new Euler(0, a, 0), new Vector3(1.05, 0.72, 0.8));
  }
}

/** A tidy stack of logs lying along X. */
export function logPile(k: Kit, x: number, z: number, len: number, rows: number, yaw = 0, r = 0.035): void {
  for (let row = 0; row < rows; row++) for (let i = 0; i < rows - row; i++) {
    const off = (i - (rows - row - 1) / 2) * r * 2.05;
    const g = new CylinderGeometry(r, r, len * (0.94 + hash2(i, row, 2) * 0.1), 8).rotateZ(Math.PI / 2);
    k.add(g, 'log', new Vector3(x + off * Math.sin(yaw), r + row * r * 1.75, z + off * Math.cos(yaw)), new Euler(0, yaw, 0));
  }
}

/** Sharpened stakes from (x0, z0) to (x1, z1). */
export function stakes(k: Kit, x0: number, z0: number, x1: number, z1: number, h: number, r = 0.04, mat = 'log'): void {
  const len = Math.hypot(x1 - x0, z1 - z0);
  const n = Math.max(2, Math.round(len / (r * 1.95)));
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const [x, z] = [x0 + (x1 - x0) * t, z0 + (z1 - z0) * t];
    const hh = h * (0.93 + hash2(i, Math.round(x0 * 50 + z0 * 7), 5) * 0.14);
    k.cyl(mat, x, 0, z, r * 0.92, r, hh, 7);
    k.cone('plank', x, hh, z, r * 0.92, r * 2.2, 7);
  }
  const yaw = Math.atan2(-(z1 - z0), x1 - x0);
  for (const y of [h * 0.3, h * 0.74]) k.box('beam', (x0 + x1) / 2, y, (z0 + z1) / 2, len, 0.035, r * 2.4, yaw);
}

/** Post-and-rail fence. */
export function fence(k: Kit, x0: number, z0: number, x1: number, z1: number, h = 0.2, mat = 'beam'): void {
  const len = Math.hypot(x1 - x0, z1 - z0);
  const n = Math.max(1, Math.round(len / 0.28));
  for (let i = 0; i <= n; i++) k.box(mat, x0 + ((x1 - x0) * i) / n, 0, z0 + ((z1 - z0) * i) / n, 0.03, h * 1.1, 0.03);
  const yaw = Math.atan2(-(z1 - z0), x1 - x0);
  for (const v of [0.4, 0.85]) k.box(mat, (x0 + x1) / 2, h * v, (z0 + z1) / 2, len, 0.022, 0.018, yaw);
}

/** Round shield hung on a wall: hide or cloth face, rim and boss. */
export function shieldOn(f: Face, y: number, along: number, r: number, mat = 'cloth'): void {
  const disc = (rr: number, d: number) => new CylinderGeometry(rr, rr, d, 16).rotateX(Math.PI / 2);
  f.relief('bronze', disc(r, 0.02), 0.012, y, along);
  f.relief(mat, disc(r * 0.86, 0.03), 0.014, y, along);
  f.relief('bronze', new SphereGeometry(r * 0.28, 10, 6), 0.026, y, along);
}

/** Straw man on a post, for weapon drill. */
export function dummy(k: Kit, x: number, z: number, yaw = 0): void {
  k.cyl('beam', x, 0, z, 0.018, 0.022, 0.42, 6);
  k.add(new SphereGeometry(0.075, 10, 8), 'straw', new Vector3(x, 0.3, z), new Euler(), new Vector3(0.85, 1.35, 0.75));
  k.add(new SphereGeometry(0.045, 8, 6), 'sack', new Vector3(x, 0.46, z));
  k.add(new CylinderGeometry(0.016, 0.016, 0.34, 6).rotateX(Math.PI / 2), 'beam', new Vector3(x, 0.35, z), new Euler(0, yaw, 0));
  k.box('cloth', x, 0.25, z, 0.135, 0.035, 0.135, yaw);
}

/** Archery butt: a straw boss with painted rings on an easel, facing +X when yaw is 0. */
export function target(k: Kit, x: number, z: number, yaw: number): void {
  const f = new Face(k, x, z, yaw);
  const disc = (r: number, d: number) => new CylinderGeometry(r, r, d, 18).rotateX(Math.PI / 2);
  f.relief('straw', disc(0.14, 0.05), 0, 0.27, 0);
  for (const [r, m, d] of [[0.115, 'white', 0.056], [0.08, 'cloth', 0.062], [0.045, 'white', 0.068], [0.02, 'gilt', 0.074]] as [number, string, number][]) f.relief(m, disc(r, d), 0, 0.27, 0);
  for (const s of [-1, 1]) f.box('beam', -0.03, 0, s * 0.09, 0.02, 0.44, 0.02);
}

/** Rack of spears leaning in a frame along the wall direction. */
export function spearRack(k: Kit, x: number, z: number, yaw: number, n = 5): void {
  const f = new Face(k, x, z, yaw);
  const w = n * 0.07;
  for (const s of [-1, 1]) f.box('beam', 0, 0, (s * w) / 2, 0.04, 0.28, 0.03);
  f.box('beam', 0, 0.24, 0, 0.05, 0.03, w + 0.06);
  for (let i = 0; i < n; i++) {
    const u = (i - (n - 1) / 2) * 0.07;
    const p = f.point(0.01, u);
    k.tube('beam', p.x, 0, p.z, 0.56, 0.008, 0.008, Math.PI / 2 - 0.08, yaw + Math.PI);
    k.cone('iron', f.point(-0.036, u).x, 0.55, f.point(-0.036, u).z, 0.018, 0.08, 5);
  }
}

/** Ridge tent in the owner's cloth, ridge along X. */
export function tent(k: TownKit, x: number, z: number, l: number, w: number, h: number, yaw = 0, mat = 'awning'): void {
  k.within(x, 0, z, yaw, () => {
    gable(k, mat, 0, 0, 0, l, w, h, 0.03, 0.02);
    gableEnds(k, 'sack', 0, 0, 0, l * 0.9, w * 0.92, h * 0.95);
    for (const s of [-1, 1]) {
      const f = new Face(k, (s * l * 0.9) / 2, 0, s > 0 ? 0 : Math.PI);
      const o = new Shape();
      o.moveTo(-w * 0.16, 0);
      o.lineTo(w * 0.16, 0);
      o.lineTo(0, h * 0.72);
      o.closePath();
      f.relief('black', flat(o, 0.012), 0, 0, 0);
      k.cyl('beam', s * (l / 2 + 0.02), 0, 0, 0.012, 0.012, h + 0.08, 6);
    }
  });
}

/** Two-wheeled handcart; `load` fills the bed. */
export function cart(k: TownKit, x: number, z: number, yaw: number, load?: string): void {
  k.within(x, 0, z, yaw, () => {
    k.box('plank', 0, 0.12, 0, 0.36, 0.025, 0.2);
    for (const s of [-1, 1]) {
      k.box('plank', 0, 0.14, s * 0.1, 0.36, 0.07, 0.014);
      const wheel = new Shape();
      for (let i = 0; i <= 20; i++) {
        const a = (i / 20) * TAU;
        if (i) wheel.lineTo(Math.cos(a) * 0.1, Math.sin(a) * 0.1);
        else wheel.moveTo(0.1, 0);
      }
      const hole = new Path();
      hole.absarc(0, 0, 0.08, 0, TAU);
      wheel.holes.push(hole);
      k.add(flat(wheel, 0.02), 'beam', new Vector3(0, 0.1, s * 0.13 - 0.01));
      for (let i = 0; i < 3; i++) k.add(new CylinderGeometry(0.007, 0.007, 0.17, 5), 'beam', new Vector3(0, 0.1, s * 0.13), new Euler(0, 0, (i / 3) * Math.PI));
      k.tube('beam', 0.16, 0.12, s * 0.07, 0.24, 0.01, 0.008, -0.25);
    }
    if (load) for (let i = 0; i < 7; i++) k.add(new SphereGeometry(0.05, 8, 6), load, new Vector3(-0.13 + (i % 4) * 0.085, 0.17 + (i > 3 ? 0.03 : 0), i > 3 ? 0.03 : -0.04));
  });
}

/** Ring of stones with embers. */
export function hearth(k: TownKit, x: number, z: number, r: number): void {
  const n = Math.round(r * 60);
  for (let i = 0; i < n; i++) {
    const a = (i / n) * TAU;
    k.add(new SphereGeometry(0.035 + hash2(i, 4, 4) * 0.018, 7, 5), 'rubble', new Vector3(x + Math.cos(a) * r, 0.02, z + Math.sin(a) * r), new Euler(0, a, 0), new Vector3(1, 0.8, 1.2));
  }
  k.cyl('coal', x, 0, z, r * 0.8, r * 0.85, 0.025, 14);
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * TAU;
    k.tube('log', x + Math.cos(a) * r * 0.65, 0.02, z + Math.sin(a) * r * 0.65, r * 0.85, 0.016, 0.013, 0.7, -a + Math.PI);
  }
  for (let i = 0; i < 3; i++) k.cone('fire', x + (i - 1) * r * 0.22, 0.03, z + (i % 2) * r * 0.2, r * 0.2, r * 0.8 + (i % 2) * 0.05, 6);
  k.smokeAt(x, 0.35, z);
}

/** Line of drying cloth between two poles (one in the owner's colour). */
export function washing(k: Kit, x0: number, z0: number, x1: number, z1: number, h = 0.36): void {
  for (const [x, z] of [[x0, z0], [x1, z1]]) k.cyl('beam', x, 0, z, 0.012, 0.014, h, 6);
  const yaw = Math.atan2(-(z1 - z0), x1 - x0);
  const len = Math.hypot(x1 - x0, z1 - z0);
  k.box('rope', (x0 + x1) / 2, h - 0.02, (z0 + z1) / 2, len, 0.006, 0.006, yaw);
  const mats = ['white', 'cloth', 'sack', 'white'];
  const n = Math.max(2, Math.floor(len / 0.15));
  for (let i = 0; i < n; i++) {
    const t = (i + 0.5) / n;
    const s = 0.12 + hash2(i, 5, 6) * 0.05;
    k.add(new PlaneGeometry(0.1, s), mats[i % 4], new Vector3(x0 + (x1 - x0) * t, h - 0.02 - s / 2, z0 + (z1 - z0) * t), new Euler(0, yaw, 0));
  }
}

/** Stone-kerbed or gravel patch the building stands on. */
export function yard(k: Kit, mat: string, w: number, d: number, h = 0.03): void {
  k.box(mat, 0, 0, 0, w, h, d);
}
