import {
  BoxGeometry,
  BufferAttribute,
  BufferGeometry,
  Color,
  CylinderGeometry,
  Data3DTexture,
  DoubleSide,
  Group,
  LinearFilter,
  Matrix4,
  Mesh,
  MeshStandardMaterial,
  type Object3D,
  BackSide,
  ShaderMaterial,
  RGFormat,
  SphereGeometry,
  TorusGeometry,
  Vector3,
} from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries, toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';
import { PATTERNS, type Livery } from './nations3d';
import { pbrTex } from './pbr';
import { shadeOf, type Shade } from './craftShade';

/**
 * Builder for the procedural war machines: aircraft (air3d.ts) and guns, siege
 * engines and flak carriers (arms3d.ts). Metres, front toward +Z, ground at y = 0.
 *
 * A craft is one mesh and one draw call (plus one per turning part, a group named
 * `spin-x|y|z`): colour and finish ride on the vertices, and one shared material
 * draws panel seams, camouflage, wear, wood grain and cloth from them. Parts
 * painted `owner` take the colour given to `craftPaint`.
 */

export type V = [number, number, number];
/** Wing or fin station, root to tip: see `Craft.wing` and `Craft.fin`. */
export type Station = [number, number, number, number, number];

/** How the shader finishes a surface. */
const PLAIN = 0, PANEL = 1, CLOTH = 2, WOOD = 3, BARE = 4, CAMO = 5, DIGI = 6, SAIL = 7, NAVY = 8;
interface Finish {
  color: string;
  rough: number;
  metal: number;
  /** One of the surface kinds above. */
  kind: number;
  glow?: number;
  owner?: boolean;
}
const FINISHES = {
  canvas: { color: '#cbbc92', rough: 0.9, metal: 0, kind: CLOTH },
  canvasDark: { color: '#6a6644', rough: 0.9, metal: 0, kind: CLOTH },
  silver: { color: '#b4b2a6', rough: 0.6, metal: 0.15, kind: CLOTH },
  greyLight: { color: '#a3abb0', rough: 0.5, metal: 0.2, kind: PANEL },
  grey: { color: '#929ca3', rough: 0.5, metal: 0.25, kind: CAMO },
  greyDark: { color: '#4d565d', rough: 0.55, metal: 0.3, kind: PANEL },
  // Field paint: warm khaki, chosen to stand clear of grass, forest, sand and snow alike.
  olive: { color: '#878062', rough: 0.62, metal: 0.1, kind: CAMO },
  oliveDark: { color: '#48453a', rough: 0.62, metal: 0.15, kind: PANEL },
  sand: { color: '#a08c62', rough: 0.95, metal: 0, kind: CLOTH },
  night: { color: '#2e343c', rough: 0.45, metal: 0.35, kind: PANEL },
  nightDark: { color: '#1b1f25', rough: 0.5, metal: 0.35, kind: PANEL },
  ceramic: { color: '#b9bdb8', rough: 0.5, metal: 0.12, kind: DIGI },
  concrete: { color: '#a9a598', rough: 0.95, metal: 0, kind: CLOTH },
  steel: { color: '#8b8f92', rough: 0.34, metal: 0.8, kind: BARE },
  gunmetal: { color: '#3b3f43', rough: 0.4, metal: 0.7, kind: BARE },
  iron: { color: '#46433f', rough: 0.6, metal: 0.6, kind: BARE },
  bronze: { color: '#6e5a40', rough: 0.42, metal: 0.85, kind: BARE },
  gold: { color: '#e2b24a', rough: 0.24, metal: 0.8, kind: BARE },
  mirror: { color: '#e6eef2', rough: 0.1, metal: 0.75, kind: PLAIN },
  brass: { color: '#b98d43', rough: 0.35, metal: 0.8, kind: BARE },
  heat: { color: '#5a4a42', rough: 0.45, metal: 0.75, kind: BARE },
  wood: { color: '#bb9c74', rough: 0.8, metal: 0, kind: WOOD },
  woodDark: { color: '#8c7256', rough: 0.85, metal: 0, kind: WOOD },
  rope: { color: '#b39c6c', rough: 0.95, metal: 0, kind: CLOTH },
  leather: { color: '#5c3b24', rough: 0.75, metal: 0, kind: CLOTH },
  stone: { color: '#96917f', rough: 0.95, metal: 0, kind: CLOTH },
  // Ships (shipKit.ts).
  sail: { color: '#ddd1b0', rough: 0.92, metal: 0, kind: SAIL },
  tar: { color: '#33271e', rough: 0.8, metal: 0, kind: WOOD },
  deckWood: { color: '#b99c74', rough: 0.85, metal: 0, kind: WOOD },
  skin: { color: '#b98360', rough: 0.7, metal: 0, kind: PLAIN },
  /** Pale smooth plating of Nuclear Era ships. */
  shell: { color: '#b9bfbb', rough: 0.45, metal: 0.15, kind: PANEL },
  black: { color: '#25282b', rough: 0.6, metal: 0.2, kind: PANEL },
  buff: { color: '#c39a5c', rough: 0.6, metal: 0.05, kind: PANEL },
  cream: { color: '#ddd5bf', rough: 0.6, metal: 0.03, kind: PANEL },
  antifoul: { color: '#7c3326', rough: 0.75, metal: 0.05, kind: PANEL },
  deckGrey: { color: '#5d6569', rough: 0.85, metal: 0.05, kind: PANEL },
  hullGrey: { color: '#69757d', rough: 0.55, metal: 0.25, kind: NAVY },
  navy: { color: '#aab4b9', rough: 0.55, metal: 0.2, kind: NAVY },
  netOrange: { color: '#b0602e', rough: 0.95, metal: 0, kind: CLOTH },
  dark: { color: '#15171a', rough: 0.7, metal: 0.2, kind: PLAIN },
  tyre: { color: '#232221', rough: 0.95, metal: 0, kind: PLAIN },
  glass: { color: '#1c3440', rough: 0.08, metal: 0.65, kind: PLAIN },
  white: { color: '#dcd9cf', rough: 0.55, metal: 0.05, kind: PLAIN },
  red: { color: '#9c3426', rough: 0.55, metal: 0.05, kind: PLAIN },
  yellow: { color: '#c79a2c', rough: 0.6, metal: 0.05, kind: PLAIN },
  lamp: { color: '#ffe9b0', rough: 0.3, metal: 0, kind: PLAIN, glow: 0.7 },
  burn: { color: '#ff8a3a', rough: 0.6, metal: 0, kind: PLAIN, glow: 1.5 },
  sunglow: { color: '#ffd873', rough: 0.4, metal: 0, kind: PLAIN, glow: 1.2 },
  glow: { color: '#5fd0ff', rough: 0.4, metal: 0, kind: PLAIN, glow: 1.7 },
  owner: { color: '#ffffff', rough: 0.55, metal: 0.1, kind: PANEL, owner: true },
  ownerCloth: { color: '#ffffff', rough: 0.9, metal: 0, kind: CLOTH, owner: true },
} satisfies Record<string, Finish>;
export type Paint = keyof typeof FINISHES;

const VERT = `attribute vec4 aSurf;
varying vec4 vSurf;
varying vec3 vAt, vFace, vTone;
varying vec2 vGrain;`;

const FRAG = `varying vec4 vSurf;
varying vec3 vAt, vFace, vTone;
varying vec2 vGrain;
uniform vec3 uOwner, uCoat, uMark;
uniform int uPattern;
uniform sampler2D tWood;
uniform sampler3D tShade;
uniform vec3 uShadeMin, uShadeSize;
uniform float uCell, uGround;
float gRough, gMetal, gRise, gOpen;
/** How much of the craft fills the space around a point: close by (r) and further out (g). */
vec2 filled(vec3 p) {
  vec3 q = (p - uShadeMin) / uShadeSize;
  vec3 out3 = max(abs(q - 0.5) - 0.5, 0.0) * uShadeSize;
  return texture(tShade, q).rg * (1.0 - smoothstep(0.0, uCell * 2.0, max(out3.x, max(out3.y, out3.z))));
}
float ch(vec3 p) { p = fract(p * 0.1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
float cn(vec3 p) {
  vec3 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(ch(i), ch(i + vec3(1, 0, 0)), f.x), mix(ch(i + vec3(0, 1, 0)), ch(i + vec3(1, 1, 0)), f.x), f.y),
             mix(mix(ch(i + vec3(0, 0, 1)), ch(i + vec3(1, 0, 1)), f.x), mix(ch(i + vec3(0, 1, 1)), ch(i + vec3(1, 1, 1)), f.x), f.y), f.z);
}`;

/** The nation's pattern (order of PATTERNS in nations3d.ts), 0 or 1 at a point of a surface measured in metres. */
const FRAG_PATTERN = `
float mark(vec2 p) {
  vec2 c = floor(p), f = fract(p) - 0.5;
  if (uPattern == 1) return step(0.68, fract(p.y * 0.42 - abs(fract(p.x * 0.5) - 0.5) * 0.7));
  if (uPattern == 2) { f = fract(p * 0.75 + vec2(0.5 * mod(floor(p.y * 0.75), 2.0), 0.0)) - 0.5; float a = atan(f.y, f.x), r = length(f); return step(r, 0.46) * step(0.0, sin(r * 26.0 - a)); }
  if (uPattern == 3) { p *= 1.5; p.x += 0.5 * mod(floor(p.y), 2.0); f = fract(p) - vec2(0.5, 0.0); float r = length(f); return step(0.42, r) * step(r, 0.56); }
  if (uPattern == 4) { f = abs(fract(p * 0.8) - 0.5); float s = min(max(f.x, f.y), (f.x + f.y) * 0.7071); return step(s, 0.24) * step(0.13, s); }
  if (uPattern == 5) return step(0.66, fract(p.y * 0.7 + 0.14 * sin(p.x * 4.4)));
  if (uPattern == 6) return step(fract(p.y * 0.5), 0.2 + 0.36 * abs(fract(p.x * 1.1 + 0.2 * sin(p.y * 3.0)) - 0.5) * 2.0);
  if (uPattern == 7) return step(fract(p.y * 0.55), 0.3 + 0.12 * sin(p.x * 3.6));
  if (uPattern == 8) { f = fract(p * 0.7) - 0.5; float r = length(f); return step(r, 0.14) + step(0.2, r) * step(r, 0.44) * step(0.35, sin(atan(f.y, f.x) * 8.0)); }
  // Camouflage of the powers: cloud shapes, broad bands, squares, brush strokes, splinters, lizard stripes, reeds, spots, streaks.
  vec3 q = vec3(p, 3.7);
  if (uPattern == 10) return step(0.55, cn(q * 1.3) * 0.75 + cn(q * 3.4) * 0.25);
  if (uPattern == 11) return step(0.52, fract((p.x + p.y * 1.4) * 0.34 + cn(q * 0.9) * 0.22));
  if (uPattern == 12) return step(0.54, cn(floor(q * vec3(5.0, 5.0, 1.0)) * vec3(0.32, 0.32, 1.0)) * 0.7 + ch(floor(q * vec3(5.0, 5.0, 1.0))) * 0.3);
  if (uPattern == 13) return step(0.55, cn(vec3(p.x * 0.6 + p.y * 0.25, p.y * 2.6, 1.0)));
  if (uPattern == 14) { vec2 a = p * 1.1; float t = fract(a.x * 0.6 + floor(a.y) * 0.37) - fract(a.y); return step(0.0, t) * step(0.3, ch(vec3(floor(a.x * 0.6 + floor(a.y) * 0.37), floor(a.y), 2.0))); }
  if (uPattern == 15) return step(0.6, cn(vec3(p.x * 1.1, p.y * 5.0, 6.0)) * 0.7 + cn(vec3(p.x * 2.6, p.y * 9.0, 2.0)) * 0.3);
  if (uPattern == 16) return step(0.6, cn(vec3(p.x * 6.0, p.y * 1.0 + floor(p.x * 3.0) * 0.4, 9.0)));
  if (uPattern == 17) return step(0.62, cn(q * 4.2));
  if (uPattern == 18) return step(0.58, cn(vec3(p.x * 3.2 + p.y * 0.8, p.y * 0.9, 4.0)) * 0.75 + cn(vec3(p.x * 7.0, p.y * 2.0, 1.0)) * 0.25);
  return step(0.6, fract(p.y * 0.38)) * step(0.06, abs(fract(p.y * 0.38) - 0.8));
}`;

/** Runs in place of the plain base colour. */
const FRAG_COLOR = `{
  vec3 n = normalize(vFace) * (gl_FrontFacing ? 1.0 : -1.0);
  int kind = int(vSurf.z + 0.5);
  vec3 col = vTone * (vSurf.w < -0.5 ? uOwner : vec3(1.0));
  gRough = vSurf.x;
  gMetal = vSurf.y;
  float mottle = cn(vAt * 1.7 + 5.0);
  gRise = 0.0;
  // Shade in corners and under overhangs, measured in the craft's own volume; the ground counts as solid.
  float nearBy = filled(vAt + n * uCell * 1.5).r;
  float around = filled(vAt + n * uCell * 3.6).g;
  float floorOcc = clamp(0.5 - (vAt.y + n.y * 0.5) * 0.9, 0.0, 0.5) * uGround;
  gOpen = clamp(1.0 - nearBy * 1.15 - max(0.0, around - 0.04) * 1.5 - floorOcc * 0.8, 0.4, 1.0);
  // Outer edges stand in less than half-full space: that is where paint wears through.
  float ridge = smoothstep(0.34, 0.16, filled(vAt).r) * step(0.001, uCell);
  float chip = cn(vAt * 9.0) * 0.6 + cn(vAt * 23.0) * 0.4;
  if (kind == ${PANEL} || kind == ${CAMO} || kind == ${DIGI} || kind == ${NAVY}) {
    vec3 fa = abs(n);
    vec2 fq = fa.z > max(fa.x, fa.y) ? vAt.xy : fa.y > fa.x ? vAt.xz : vAt.zy;
    if (uPattern > 0 && kind == ${NAVY}) col = mix(col, uCoat * (dot(col, vec3(0.33)) + 0.35), 0.4);
    else if (uPattern > 0 && kind != ${PANEL}) {
      // A nation's own coat of paint, with its pattern in the second colour.
      col = mix(col, uCoat, 0.82);
      col = mix(col, uMark, mark(fq) * 0.62 * smoothstep(-0.5, 0.0, n.y));
    } else if (kind == ${CAMO}) {
      // Soft-edged disruptive paint on everything that does not face the ground.
      float blot = cn(vAt * vec3(0.75, 0.55, 0.6) + 11.0) * 0.8 + cn(vAt * 2.1) * 0.2;
      col = mix(col, col * vec3(0.66, 0.6, 0.52), smoothstep(0.52, 0.56, blot) * smoothstep(-0.5, 0.0, n.y));
    }
    if (kind == ${DIGI} && uPattern == 0) {
      // Blocky two-tone pattern of the last era.
      vec3 cube = floor(vAt / 0.16) * 0.16;
      float blot = cn(cube * vec3(0.8, 0.9, 0.7) + 3.0) * 0.72 + cn(cube * 3.1 + 7.0) * 0.28;
      col = mix(col, col * vec3(0.4, 0.44, 0.48), step(0.55, blot));
      col = mix(col, vec3(0.62, 0.64, 0.6), step(0.68, 1.0 - blot) * 0.5);
    }
    // Plates: thin seams, each plate a slightly different shade, a row of rivets inside the seam.
    vec3 a = abs(n);
    vec2 q = a.z > max(a.x, a.y) ? vAt.xy : a.y > a.x ? vAt.zx : vAt.zy;
    vec2 size = vec2(1.0, 1.9);
    vec2 cell = q / size + vec2(0.31, 0.18);
    vec2 px = fwidth(q) + 1e-4;
    vec2 edge = (0.5 - abs(fract(cell) - 0.5)) * size;
    float seen = 1.0 - smoothstep(0.04, 0.16, max(px.x, px.y));
    vec2 seam = 1.0 - smoothstep(vec2(0.006), vec2(0.006) + px * 0.9, edge);
    float line = max(seam.x, seam.y) * seen;
    col *= mix(1.0, 0.93 + 0.13 * ch(vec3(floor(cell), 3.0)), 1.0);
    vec2 rv = abs(fract(q / 0.13) - 0.5) * 0.13;
    float row = step(0.035, min(edge.x, edge.y)) * (1.0 - step(0.075, min(edge.x, edge.y)));
    float rivet = row * (1.0 - smoothstep(0.012, 0.012 + max(px.x, px.y), length(rv))) * (1.0 - smoothstep(0.015, 0.05, max(px.x, px.y)));
    col *= 1.0 - line * 0.5;
    col *= 1.0 + rivet * 0.35;
    gRise = rivet * 0.01 - line * 0.004;
    // Rain and oil streaks down the sides, then paint rubbed off along the edges.
    float streak = smoothstep(0.55, 0.85, cn(vec3(vAt.x * 6.0, vAt.y * 0.9, vAt.z * 6.0))) * (1.0 - a.y);
    col *= (0.9 + 0.2 * mottle) * (1.0 - 0.22 * streak);
    float worn = ridge * smoothstep(0.42, 0.62, chip);
    float scuff = smoothstep(0.76, 0.8, chip) * smoothstep(0.5, 0.7, mottle) * 0.3;
    worn = max(worn, scuff);
    col = mix(col, vec3(0.3, 0.29, 0.27), worn * 0.4);
    // A painted highlight along every outer edge keeps the shape readable from far away.
    col = mix(col, col * 1.5 + 0.05, ridge * (1.0 - worn) * 0.75);
    gRise -= worn * 0.004;
    gRough = clamp(gRough + (mottle - 0.5) * 0.22 + streak * 0.1, 0.1, 1.0);
    gMetal = mix(gMetal, 0.7, worn * 0.5);
  } else if (kind == ${CLOTH} || kind == ${SAIL}) {
    if (kind == ${SAIL} && uPattern > 0) col = mix(mix(col, uCoat, 0.45), uMark, mark(vAt.xy * 0.55) * 0.55);
    float weave = cn(vAt * 13.0);
    col *= (0.8 + 0.36 * mottle) * (0.88 + 0.24 * weave);
    gRise = weave * 0.012;
  } else if (kind == ${WOOD}) {
    vec3 grain = texture2D(tWood, vGrain * vec2(0.9, 0.35)).rgb;
    float lum = dot(grain, vec3(0.3, 0.5, 0.2));
    grain = mix(vec3(lum), grain, 0.3);
    col *= (0.3 + grain * 2.3) * (0.8 + 0.4 * mottle);
    // Sun and rain silver the tops and edges of old timber.
    col = mix(col, vec3(0.36, 0.33, 0.28), clamp(max(0.0, n.y) * 0.35 + ridge * 0.35, 0.0, 0.6) * (0.5 + 0.5 * chip));
    gRise = lum * 0.03;
  } else if (kind == ${BARE}) {
    float rub = cn(vAt * vec3(9.0, 9.0, 3.0));
    col *= 0.78 + 0.3 * rub + 0.16 * mottle;
    gRough = clamp(gRough + (rub - 0.5) * 0.3, 0.12, 1.0);
    col *= 1.0 + ridge * 0.35;
  }
  // Strong light from above: tops catch it, flanks and undersides fall away.
  if (vSurf.w <= 0.0) col *= mix(0.62, 1.16, smoothstep(-0.5, 0.95, n.y));
  // Dirt settles where nothing rubs it off, and dust is thrown up from below.
  if (vSurf.w <= 0.0) {
    float grime = smoothstep(0.85, 0.3, gOpen) * (0.55 + 0.45 * chip);
    col = mix(col, vec3(0.075, 0.062, 0.045), grime * 0.32);
    gRough = mix(gRough, 0.95, grime * 0.6);
    gMetal *= 1.0 - grime * 0.7;
  }
  diffuseColor.rgb = col;
}`;

/** Raised rivets and grain, sunk seams: tilts the normal by the slope of `gRise` (metres). */
const FRAG_BUMP = `{
  vec3 sx = dFdx(-vViewPosition), sy = dFdy(-vViewPosition);
  float unit = length(sx) / max(length(dFdx(vAt)), 1e-6);
  vec3 r1 = cross(sy, normal), r2 = cross(normal, sx);
  float det = dot(sx, r1);
  vec3 grad = sign(det) * (dFdx(gRise) * r1 + dFdy(gRise) * r2) * unit;
  vec3 bent = abs(det) * normal - grad * 0.8;
  // Edge-on or tiny faces have no slope to read: keep the plain normal rather than divide by zero.
  float len = length(bent);
  if (len > 1e-10 && len < 1e10) normal = bent / len;
}`;

/** Corners get little of the sky and less of the sun's bounce. */
const FRAG_SHADE = `reflectedLight.indirectDiffuse *= gOpen;
reflectedLight.indirectSpecular *= gOpen * gOpen;
reflectedLight.directDiffuse *= mix(1.0, gOpen, 0.55);
reflectedLight.directSpecular *= gOpen;`;

const paints = new Map<string, MeshStandardMaterial>();
/** The material of a craft in an owner's colour, with the volume that shades its corners. */
export function craftPaint(owner = '#b0402f', shade: Shade | null = null, livery?: Livery): MeshStandardMaterial {
  const key = `${owner}|${shade?.id ?? 0}|${livery?.pattern ?? ''}|${livery?.coat ?? ''}`;
  let m = paints.get(key);
  if (m) return m;
  m = new MeshStandardMaterial({ name: 'craft', side: DoubleSide });
  const uniforms = {
    uOwner: { value: new Color(owner).multiplyScalar(0.95) },
    uCoat: { value: new Color(livery?.coat ?? '#ffffff') },
    uMark: { value: new Color(livery?.mark ?? '#ffffff') },
    uPattern: { value: livery ? PATTERNS.indexOf(livery.pattern) + 1 : 0 },
    tShade: { value: shade?.tex ?? (EMPTY ??= emptyVolume()) },
    uShadeMin: { value: shade?.min ?? new Vector3() },
    uShadeSize: { value: shade?.size ?? new Vector3(1, 1, 1) },
    uCell: { value: shade?.cell ?? 0 },
    uGround: { value: shade?.ground ? 1 : 0 },
  };
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, uniforms, { tWood: { value: pbrTex('wood_dark_c') } });
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>\n${VERT}\nattribute vec3 aTone;\nattribute vec2 aGrain;`)
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvSurf = aSurf;\nvTone = aTone;\nvGrain = aGrain;\nvAt = position;\nvFace = normal;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>\n${FRAG}\n${FRAG_PATTERN}`)
      .replace('#include <map_fragment>', FRAG_COLOR)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = gRough;')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = gMetal;')
      .replace('#include <normal_fragment_maps>', FRAG_BUMP)
      .replace('#include <aomap_fragment>', FRAG_SHADE)
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += vTone * max(vSurf.w, 0.0);');
  };
  m.customProgramCacheKey = () => 'craft';
  paints.set(key, m);
  return m;
}

let EMPTY: Data3DTexture | null = null;
function emptyVolume(): Data3DTexture {
  const t = new Data3DTexture(new Uint8Array(2), 1, 1, 1);
  t.format = RGFormat;
  t.minFilter = t.magFilter = LinearFilter;
  t.needsUpdate = true;
  return t;
}

/**
 * A fine dark line round every machine: the same shape turned inside out and pushed outward by about a
 * pixel on screen, so the line is as thin from close up as from far away.
 */
const ink = new ShaderMaterial({
  name: 'ink',
  side: BackSide,
  vertexShader: `
    void main() {
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      if (aInk < 0.5) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
      vec2 out2 = (normalMatrix * normal).xy;
      float d = max(length(out2), 1e-4);
      gl_Position.xy += out2 / d * min(d * 3.0, 1.0) * vec2(projectionMatrix[0][0], projectionMatrix[1][1]) * uWidth * gl_Position.w;
    }`.replace('void main', 'uniform float uWidth;\n    attribute float aInk;\n    void main'),
  fragmentShader: 'void main() { gl_FragColor = vec4(0.012, 0.01, 0.008, 1.0); }',
  uniforms: { uWidth: { value: 0.012 } },
});
/** Set the outline's width in tiles; the renderer keeps it at the same number of pixels at every zoom. */
export function inkWidth(tiles: number): void {
  ink.uniforms.uWidth.value = tiles;
}

/** Paint every craft part under `root` in an owner's colour, keeping each part's own shading. */
export function repaint(root: Object3D, owner: string, livery?: Livery): void {
  root.traverse((o) => {
    const mesh = o as Mesh;
    if (mesh.isMesh && (mesh.material as MeshStandardMaterial).name === 'craft') mesh.material = craftPaint(owner, mesh.geometry.userData.shade as Shade | undefined, livery);
  });
}

/** Skin stretched over rings of points (each the same count), closed at both ends. */
export function loft(rings: V[][]): BufferGeometry {
  const n = rings[0].length;
  const pos: number[] = rings.flat(2);
  const index: number[] = [];
  for (let r = 0; r + 1 < rings.length; r++) for (let i = 0; i < n; i++) {
    const [a, b] = [r * n + i, r * n + ((i + 1) % n)];
    index.push(a, a + n, b, b, a + n, b + n);
  }
  for (const [r, flip] of [[0, false], [rings.length - 1, true]] as const) {
    const c = pos.length / 3;
    pos.push(...[0, 1, 2].map((k) => rings[r].reduce((s, p) => s + p[k], 0) / n));
    for (let i = 0; i < n; i++) {
      const [a, b] = [r * n + i, r * n + ((i + 1) % n)];
      index.push(...(flip ? [c, b, a] : [c, a, b]));
    }
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
  g.setIndex(index);
  return toCreasedNormals(g, 0.62);
}

/**
 * A shape turned on a lathe round +Z from its outline, [z, radius] from the back:
 * barrels, wheels, nozzles. Every corner of the outline stays sharp; an outline
 * that turns back inside itself makes a bore.
 */
function turned(profile: Array<[number, number]>, seg: number): BufferGeometry {
  const pos: number[] = [];
  const nor: number[] = [];
  for (let k = 0; k + 1 < profile.length; k++) {
    const [z0, r0] = profile[k];
    const [z1, r1] = profile[k + 1];
    const len = Math.hypot(z1 - z0, r0 - r1);
    if (len < 1e-6) continue;
    const [nr, nz] = [(z1 - z0) / len, (r0 - r1) / len];
    for (let i = 0; i < seg; i++) {
      const at = (j: number, r: number, z: number) => {
        const a = (j / seg) * Math.PI * 2;
        const [c, s] = [Math.cos(a), Math.sin(a)];
        pos.push(c * r, s * r, z);
        nor.push(c * nr, s * nr, nz);
      };
      if (r0 > 1e-6) {
        at(i, r0, z0);
        at(i + 1, r0, z0);
        at(i, r1, z1);
      }
      if (r1 > 1e-6) {
        at(i + 1, r0, z0);
        at(i + 1, r1, z1);
        at(i, r1, z1);
      }
    }
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
  g.setAttribute('normal', new BufferAttribute(new Float32Array(nor), 3));
  return g;
}

/** Unit airfoil: [distance from the leading edge, height], both in fractions. */
const AIRFOIL: Array<[number, number]> = [[0, 0], [0.015, 0.2], [0.06, 0.38], [0.2, 0.62], [0.45, 0.55], [0.75, 0.25], [1, 0.02], [0.75, -0.14], [0.45, -0.3], [0.2, -0.32], [0.06, -0.24], [0.015, -0.13]];
const wingTop = (u: number): number => {
  for (let i = 1; i <= 6; i++) {
    const [[u0, h0], [u1, h1]] = [AIRFOIL[i - 1], AIRFOIL[i]];
    if (u <= u1) return h0 + ((h1 - h0) * (u - u0)) / (u1 - u0);
  }
  return 0;
};

const m4 = new Matrix4();

/** Collects painted parts and merges them into one mesh. */
export class Craft {
  private parts: BufferGeometry[] = [];
  private subs: Group[] = [];
  private frame = new Matrix4();

  /** `dust` is how high road dust climbs up a ground vehicle, in metres; `afloat` hulls get no shade from the ground at y = 0; `stout` widens the whole craft; `ink` is the least breadth, in metres, of a part that gets an outline. */
  constructor(private dust = 0, private o: { afloat?: boolean; stout?: number; ink?: number } = {}) {
    if (o.stout) this.frame.makeScale(o.stout, 1, 1);
  }

  /** Add a finished shape, set at `at` inside the current frame. Wood grain follows its longest side. */
  add(p: Paint, geo: BufferGeometry, x = 0, y = 0, z = 0, turn?: Matrix4): void {
    const f: Finish = FINISHES[p];
    const g = geo.index ? geo.toNonIndexed() : geo;
    g.computeBoundingBox();
    const span = g.boundingBox!.max.clone().sub(g.boundingBox!.min).toArray();
    const long = span.indexOf(Math.max(...span));
    const [b, c] = [0, 1, 2].filter((i) => i !== long);
    const src = g.attributes.position;
    const count = src.count;
    const grain = new Float32Array(count * 2);
    const seed = this.parts.length * 0.37;
    for (let i = 0; i < count; i++) {
      const v = [src.getX(i), src.getY(i), src.getZ(i)];
      grain[i * 2] = v[b] + v[c] + seed;
      grain[i * 2 + 1] = v[long] + seed;
    }
    const m = new Matrix4().makeTranslation(x, y, z);
    if (turn) m.multiply(turn);
    g.applyMatrix4(m.premultiply(this.frame));
    // Fine detail (wires, ribs, louvres) and doped canvas get no outline: it would only clutter them.
    // A big, busy hull is outlined only round its `ink`-sized masses.
    const mid = span[b] + span[c] - Math.min(span[b], span[c]);
    const inked = f.kind !== CLOTH && Math.min(...span) > (this.o.ink ? 0.5 : 0.1) && Math.max(...span) > 0.3 && mid > (this.o.ink ?? 0) ? 1 : 0;
    const col = new Color(f.color);
    const tone = new Float32Array(count * 3);
    const surf = new Float32Array(count * 4);
    const clay = new Color('#8a7a5c');
    const t = new Color();
    for (let i = 0; i < count; i++) {
      t.copy(col);
      const h = src.getY(i);
      if (this.dust && !f.glow && !f.owner && h < this.dust) t.lerp(clay, 0.42 * (1 - Math.max(0, h) / this.dust));
      t.toArray(tone, i * 3);
      surf.set([f.rough, f.metal, f.kind, f.owner ? -1 : f.glow ?? 0], i * 4);
    }
    const out = new BufferGeometry();
    out.setAttribute('position', g.attributes.position);
    out.setAttribute('normal', g.attributes.normal);
    out.setAttribute('aTone', new BufferAttribute(tone, 3));
    out.setAttribute('aSurf', new BufferAttribute(surf, 4));
    out.setAttribute('aInk', new BufferAttribute(new Float32Array(count).fill(inked), 1));
    out.setAttribute('aGrain', new BufferAttribute(grain, 2));
    this.parts.push(out);
  }
  /** Build `make` in a frame moved to (x, y, z), its front raised by `pitch`, turned by `yaw`, tipped by `roll`; `scale` as [x, y, z] makes it stouter one way. */
  within(x: number, y: number, z: number, o: { pitch?: number; yaw?: number; roll?: number; scale?: number | V }, make: () => void): void {
    const old = this.frame.clone();
    this.frame.multiply(m4.makeTranslation(x, y, z));
    if (o.yaw) this.frame.multiply(m4.makeRotationY(o.yaw));
    if (o.pitch) this.frame.multiply(m4.makeRotationX(-o.pitch));
    if (o.roll) this.frame.multiply(m4.makeRotationZ(o.roll));
    if (o.scale) this.frame.multiply(typeof o.scale === 'number' ? m4.makeScale(o.scale, o.scale, o.scale) : m4.makeScale(...o.scale));
    make();
    this.frame.copy(old);
  }
  /** A block with softened edges that catch the light. */
  box(p: Paint, x: number, y: number, z: number, w: number, h: number, d: number, pitch = 0, yaw = 0, roll = 0): void {
    const least = Math.min(w, h, d);
    const g = least < 0.2 ? new BoxGeometry(w, h, d) : new RoundedBoxGeometry(w, h, d, 1, Math.min(0.05, least * 0.22));
    const turn = pitch || yaw || roll ? new Matrix4().makeRotationY(yaw).multiply(new Matrix4().makeRotationX(-pitch)).multiply(new Matrix4().makeRotationZ(roll)) : undefined;
    this.add(p, g, x, y, z, turn);
  }
  /** A rod or strut from `a` to `b`. */
  rod(p: Paint, a: V, b: V, r0: number, r1 = r0, seg = 8): void {
    this.add(p, new CylinderGeometry(r1, r0, 1, seg).rotateX(Math.PI / 2).translate(0, 0, 0.5).scale(1, 1, Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2])), ...a, aim(a, b));
  }
  /** A square timber from `a` to `b`. */
  beam(p: Paint, a: V, b: V, w: number, h = w): void {
    const len = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
    this.add(p, new RoundedBoxGeometry(w, h, len, 1, Math.min(0.035, Math.min(w, h) * 0.18)).translate(0, 0, len / 2), ...a, aim(a, b));
  }
  ball(p: Paint, x: number, y: number, z: number, rx: number, ry = rx, rz = rx): void {
    this.add(p, new SphereGeometry(1, ...(Math.max(rx, ry, rz) < 0.06 ? [6, 4] as const : Math.max(rx, ry, rz) < 0.35 ? [10, 7] as const : [16, 12] as const)).scale(rx, ry, rz), x, y, z);
  }
  ring(p: Paint, x: number, y: number, z: number, r: number, tube: number, axis: 'x' | 'y' | 'z' = 'z', seg = 28): void {
    const g = new TorusGeometry(r, tube, 6, seg);
    this.add(p, axis === 'y' ? g.rotateX(Math.PI / 2) : axis === 'x' ? g.rotateY(Math.PI / 2) : g, x, y, z);
  }
  /** A lathe shape: outline [distance, radius] along `axis` from (x, y, z). */
  turn(p: Paint, x: number, y: number, z: number, profile: Array<[number, number]>, axis: 'x' | 'y' | 'z' = 'z', seg = 20): void {
    const g = turned(profile, seg);
    this.add(p, axis === 'y' ? g.rotateX(-Math.PI / 2) : axis === 'x' ? g.rotateY(Math.PI / 2) : g, x, y, z);
  }
  /** A road wheel in the YZ plane: rounded tyre, dished rim, hub and nuts on the side facing out (`side` = sign of x). */
  wheel(x: number, y: number, z: number, r: number, w: number, side = Math.sign(x) || 1, rim: Paint = 'oliveDark'): void {
    const h = w / 2;
    this.turn('tyre', x, y, z, [[-h, r * 0.6], [-h, r * 0.86], [-h * 0.6, r], [h * 0.6, r], [h, r * 0.86], [h, r * 0.6]], 'x', 22);
    // Tread blocks.
    for (let i = 0; i < 18; i++) {
      const a = (i / 18) * Math.PI * 2;
      this.add('tyre', new BoxGeometry(w * 0.86, 0.03, r * 0.16), x, y + Math.cos(a) * r, z + Math.sin(a) * r, new Matrix4().makeRotationX(a));
    }
    const f = side * h;
    this.within(x, y, z, { yaw: side > 0 ? 0 : Math.PI }, () => {
      this.turn(rim, 0, 0, 0, [[Math.abs(f) * 0.9, r * 0.62], [Math.abs(f), r * 0.58], [Math.abs(f) * 0.45, r * 0.46], [Math.abs(f) * 0.45, r * 0.24], [Math.abs(f) * 1.05, r * 0.18], [Math.abs(f) * 1.05, 0]], 'x', 18);
      for (let i = 0; i < 6; i++) this.ball('steel', Math.abs(f) * 0.5, Math.cos(i * 1.047) * r * 0.34, Math.sin(i * 1.047) * r * 0.34, r * 0.05);
    });
  }
  /** A wooden cartwheel with spokes, felloes, an iron tyre and a hub. */
  spoked(x: number, y: number, z: number, r: number, w: number, spokes = 12): void {
    this.turn('wood', x, y, z, [[-w / 2, r * 0.82], [-w / 2, r * 0.97], [w / 2, r * 0.97], [w / 2, r * 0.82], [-w / 2, r * 0.82]], 'x', 28);
    this.turn('iron', x, y, z, [[-w * 0.55, r * 0.965], [-w * 0.55, r], [w * 0.55, r], [w * 0.55, r * 0.965]], 'x', 28);
    this.turn('woodDark', x, y, z, [[-w * 1.3, 0], [-w * 1.3, r * 0.1], [-w * 0.6, r * 0.17], [w * 0.6, r * 0.17], [w * 1.3, r * 0.1], [w * 1.3, 0]], 'x', 14);
    for (const s of [-1, 1]) this.turn('iron', x + s * w, y, z, [[-0.02, r * 0.15], [0.02, r * 0.15]], 'x', 14);
    for (let i = 0; i < spokes; i++) {
      const a = (i / spokes) * Math.PI * 2;
      this.rod('wood', [x, y + Math.cos(a) * r * 0.14, z + Math.sin(a) * r * 0.14], [x, y + Math.cos(a) * r * 0.86, z + Math.sin(a) * r * 0.86], w * 0.3, w * 0.24, 6);
    }
  }
  /**
   * A body along Z: stations [z, half width, half height, centre y, squareness].
   * Squareness 2 is an ellipse, higher is boxier, lower is a diamond.
   */
  body(p: Paint, stations: Array<[number, number, number, number, number?]>, seg = 24, x = 0): void {
    this.add(p, loft(stations.map(([z, rx, ry, y, sq = 2]) => {
      const ring: V[] = [];
      for (let i = 0; i < seg; i++) {
        const a = ((i + 0.5) / seg) * Math.PI * 2;
        const [c, s] = [Math.cos(a), Math.sin(a)];
        ring.push([x + Math.sign(c) * Math.abs(c) ** (2 / sq) * rx, y + Math.sign(s) * Math.abs(s) ** (2 / sq) * ry, z]);
      }
      return ring;
    })));
  }
  /** A flat-sided hull: `outline` [z, y] seen from the side, stretched from -w/2 to w/2; `inset` narrows the points above `y`. */
  slab(p: Paint, outline: Array<[number, number]>, w: number, x = 0, inset?: { y: number; by: number }): void {
    const half = (y: number) => w / 2 - (inset && y > inset.y ? inset.by : 0);
    this.add(p, loft([-1, 1].map((s) => outline.map(([z, y]): V => [x + s * half(y), y, z]))));
  }
  /** A wing or tailplane: stations [x, y, leading edge z, chord, thickness] from root to tip; `both` mirrors it. */
  wing(p: Paint, stations: Station[], both = true): void {
    for (const side of both ? [1, -1] : [1]) {
      this.add(p, loft(stations.map(([x, y, z, chord, t]) => AIRFOIL.map(([u, v]): V => [x * side, y + v * t, z - u * chord]))));
    }
  }
  /** An upright fin: stations [y, x, leading edge z, chord, thickness] from root to tip. */
  fin(p: Paint, stations: Station[], both = false): void {
    for (const side of both ? [1, -1] : [1]) {
      this.add(p, loft(stations.map(([y, x, z, chord, t]) => AIRFOIL.map(([u, v]): V => [x * side + v * t, y, z - u * chord]))));
    }
  }
  /** A band in `p` right round both wings from span `x0` to `x1`. */
  stripe(p: Paint, st: Station[], x0: number, x1: number): void {
    const at = (x: number): Station => {
      let i = 1;
      while (i < st.length - 1 && x > st[i][0]) i++;
      const k = (x - st[i - 1][0]) / (st[i][0] - st[i - 1][0]);
      const v = st[i].map((b, j) => st[i - 1][j] + (b - st[i - 1][j]) * k);
      return [x, v[1], v[2] + 0.012, v[3] + 0.024, v[4] + 0.035];
    };
    this.wing(p, [at(x0), at(x1)]);
  }
  /** Point on a wing's upper skin, `u` along the chord at span `x`. */
  private skin(st: Station[], x: number, u: number, lift: number): V {
    let i = 1;
    while (i < st.length - 1 && Math.abs(x) > st[i][0]) i++;
    const [a, b] = [st[i - 1], st[i]];
    const k = (Math.abs(x) - a[0]) / (b[0] - a[0]);
    const at = (j: number) => a[j] + (b[j] - a[j]) * k;
    return [x, at(1) + wingTop(Math.min(1, Math.max(0, u))) * at(4) + lift, at(2) - u * at(3)];
  }
  /** Seams of flaps and ailerons, drawn on both wings: [span, chord fraction] to the next. */
  seams(st: Station[], ...lines: Array<Array<[number, number]>>): void {
    for (const s of [1, -1]) for (const l of lines) for (let i = 1; i < l.length; i++) this.rod('dark', this.skin(st, l[i - 1][0] * s, l[i - 1][1], 0.002), this.skin(st, l[i][0] * s, l[i][1], 0.002), 0.018, 0.018, 4);
  }
  /** The owner's emblem on both wings: a disc in a pale ring, following the skin. */
  emblem(st: Station[], x: number, u: number, r: number): void {
    for (const s of [1, -1]) {
      const mid = this.skin(st, x * s, u, 0);
      const disc = (p: Paint, r0: number, r1: number) => {
        const pos: number[] = [];
        const at = (rr: number, a: number) => {
          const px = x * s + Math.cos(a) * rr;
          const [, , nose] = this.skin(st, px, 0, 0);
          const [, , tail] = this.skin(st, px, 1, 0);
          pos.push(...this.skin(st, px, (nose - mid[2] - Math.sin(a) * rr) / (nose - tail), 0.022));
        };
        for (let k = 0; k < 3; k++) for (let i = 0; i < 24; i++) {
          const [a, b] = [(i / 24) * Math.PI * 2, ((i + 1) / 24) * Math.PI * 2];
          const [q0, q1] = [r0 + ((r1 - r0) * k) / 3, r0 + ((r1 - r0) * (k + 1)) / 3];
          at(q0, a), at(q0, b), at(q1, a), at(q1, a), at(q0, b), at(q1, b);
        }
        const g = new BufferGeometry();
        g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
        g.setAttribute('normal', new BufferAttribute(new Float32Array(pos.length).map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
        this.add(p, g);
      };
      disc('white', r * 0.72, r);
      disc('owner', 0, r * 0.72);
    }
  }
  /** A turning part built by `make` around its own hub. */
  spin(axis: 'x' | 'y' | 'z', x: number, y: number, z: number, make: (c: Craft) => void): void {
    this.within(x, y, z, {}, () => this.sub(`spin-${axis}`, make));
  }
  /**
   * A part that moves by itself, built by `make` around the current frame's origin. `turret` swings
   * round Y toward the target, `recoil` kicks back along its own Z when the gun fires.
   */
  sub(name: string, make: (c: Craft) => void): void {
    const c = new Craft(0, { afloat: true, ink: this.o.ink });
    make(c);
    const g = c.build();
    g.name = name;
    g.applyMatrix4(this.frame);
    this.subs.push(g);
  }
  build(owner?: string): Group {
    const g = new Group();
    if (this.o.stout) g.userData.stout = this.o.stout;
    if (this.parts.length) {
      const geo = mergeGeometries(this.parts, false)!;
      const shade = shadeOf(geo, !this.o.afloat);
      geo.userData.shade = shade;
      const m = new Mesh(geo, craftPaint(owner, shade));
      m.castShadow = true;
      m.receiveShadow = true;
      const line = new Mesh(geo, ink);
      line.name = 'ink';
      g.add(m, line);
    }
    for (const s of this.subs) g.add(s);
    if (owner) repaint(g, owner);
    return g;
  }
}

/** Rotation that carries +Z onto the direction from `a` to `b`. */
function aim(a: V, b: V): Matrix4 {
  const o = new Group();
  o.lookAt(new Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]));
  o.updateMatrix();
  return o.matrix.clone();
}
