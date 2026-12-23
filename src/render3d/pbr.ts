import {
  Color,
  LinearMipmapLinearFilter,
  MeshStandardMaterial,
  RepeatWrapping,
  SRGBColorSpace,
  TextureLoader,
  type Material,
  type Texture,
} from 'three';

/**
 * Photo-scanned PBR texture sets (ambientCG, CC0; see public/models/CREDITS.md)
 * and the "real surface" material that re-skins the stylised pack models:
 * each fragment's original flat colour is classified (roof, wood, stone,
 * plaster, metal) and replaced by the matching photo texture, sampled
 * triplanar in world space so no UVs are needed.
 */
const DIR = './textures/pbr/';
const loader = new TextureLoader();
const cache = new Map<string, Texture>();

export function pbrTex(name: string, srgb = true, ext = 'jpg'): Texture {
  const key = `${name}.${ext}`;
  let t = cache.get(key);
  if (t) return t;
  t = loader.load(DIR + key);
  t.wrapS = t.wrapT = RepeatWrapping;
  t.minFilter = LinearMipmapLinearFilter;
  t.anisotropy = 8;
  if (srgb) t.colorSpace = SRGBColorSpace;
  cache.set(key, t);
  return t;
}

/** 'masonry' is 'building' with pale, weathered stone: rain streaks, damp moss at the foot, richer team roofs. */
export type SurfaceMode = 'building' | 'vehicle' | 'masonry';

export interface SurfaceSet {
  roof: string;
  wall: string;
  wood: string;
  plaster: string;
}

/** Texture sets per era style: thatch and logs, then tiles and ashlar, then concrete and metal. */
export function surfaceSet(style: number, team: 'blue' | 'red'): SurfaceSet {
  if (style === 0) return { roof: 'thatch', wall: 'stone_rubble', wood: 'wood_dark', plaster: 'plaster' };
  if (style === 1) return { roof: team === 'blue' ? 'roof_slate' : 'roof_clay', wall: 'stone_block', wood: 'wood_dark', plaster: 'plaster' };
  return { roof: 'metal_painted', wall: 'plaster', wood: 'wood_planks', plaster: 'plaster' };
}

const VERT_PARS = `varying vec3 vWPos;\nvarying vec3 vWNrm;\nvarying float vLocY;`;
const VERT_MAIN = `
{
  vec4 wp = vec4(transformed, 1.0);
  #ifdef USE_INSTANCING
    wp = instanceMatrix * wp;
  #endif
  wp = modelMatrix * wp;
  vWPos = wp.xyz;
  vLocY = position.y;
  vWNrm = normalize(mat3(modelMatrix) * objectNormal);
}`;

const FRAG_PARS = `
varying vec3 vWPos;
varying vec3 vWNrm;
varying float vLocY;
uniform sampler2D tRoof, tRoofN, tWall, tWallN, tWood, tWoodN, tPlas, tPlasN;
uniform vec3 uTeam;
uniform float uScale;
vec3 tri(sampler2D t, vec3 p, vec3 w) {
  return texture2D(t, p.zy).rgb * w.x + texture2D(t, p.xz).rgb * w.y + texture2D(t, p.xy).rgb * w.z;
}
vec3 triN(sampler2D t, vec3 p, vec3 n, vec3 w) {
  // UDN blend of three planar normal maps into a world-space normal.
  vec3 tx = texture2D(t, p.zy).xyz * 2.0 - 1.0;
  vec3 ty = texture2D(t, p.xz).xyz * 2.0 - 1.0;
  vec3 tz = texture2D(t, p.xy).xyz * 2.0 - 1.0;
  tx = vec3(tx.xy + n.zy, n.x);
  ty = vec3(ty.xy + n.xz, n.y);
  tz = vec3(tz.xy + n.xy, n.z);
  return normalize(tx.zyx * w.x + ty.xzy * w.y + tz.xyz * w.z);
}
float hue(vec3 c) {
  float mx = max(c.r, max(c.g, c.b));
  float mn = min(c.r, min(c.g, c.b));
  float d = mx - mn + 1e-5;
  float h = mx == c.r ? mod((c.g - c.b) / d, 6.0) : mx == c.g ? (c.b - c.r) / d + 2.0 : (c.r - c.g) / d + 4.0;
  return h * 60.0;
}
`;

/** Classification + texturing, run after the base colour is known (map_fragment). */
const FRAG_COLOR = `
vec3 wN = normalize(vWNrm);
vec3 bw = pow(abs(wN), vec3(4.0));
bw /= (bw.x + bw.y + bw.z);
vec3 P = vWPos * uScale;
vec3 orig = diffuseColor.rgb;
float L = dot(orig, vec3(0.2126, 0.7152, 0.0722));
float mx = max(orig.r, max(orig.g, orig.b));
float mn = min(orig.r, min(orig.g, orig.b));
float S = (mx - mn) / (mx + 1e-4);
float H = hue(orig);
// Class weights from the flat pack colour.
float wTeam = smoothstep(0.3, 0.55, S) * (
  #ifdef TEAM_BLUE
    smoothstep(25.0, 0.0, abs(H - 220.0) - 20.0)
  #else
    max(smoothstep(14.0, 4.0, H), smoothstep(340.0, 352.0, H)) * step(0.12, L)
  #endif
);
float wGreen = smoothstep(0.25, 0.45, S) * smoothstep(40.0, 10.0, abs(H - 115.0) - 30.0);
float wGold = smoothstep(0.45, 0.65, S) * smoothstep(12.0, 4.0, abs(H - 48.0) - 6.0) * step(0.35, L);
float wWood = smoothstep(0.18, 0.35, S) * smoothstep(14.0, 4.0, abs(H - 28.0) - 12.0) * (1.0 - wTeam) * (1.0 - wGold);
float wPlas = smoothstep(0.55, 0.75, L) * smoothstep(0.3, 0.15, S);
float wDark = smoothstep(0.1, 0.04, L);
float wWall = clamp(1.0 - wTeam - wGreen - wGold - wWood - wPlas - wDark, 0.0, 1.0);
vec3 cRoof = tri(tRoof, P * 1.5, bw);
vec3 cWall = tri(tWall, P * 0.9, bw);
vec3 cWood = tri(tWood, P * 1.1, bw);
vec3 cPlas = tri(tPlas, P * 0.6, bw);
#ifdef MASONRY
  // Broad tone patches, streaks below ledges, and moss where the damp rises.
  float patchy = texture2D(tPlas, P.xz * 0.11 + P.y * 0.07).g;
  float side = 1.0 - abs(wN.y);
  float streak = texture2D(tPlas, vec2((P.x - P.z) * 0.9, P.y * 0.07)).g;
  float stain = smoothstep(0.52, 0.34, streak) * side;
  float damp = smoothstep(0.55, 0.0, vLocY + (streak - 0.45) * 0.9) * side;
  float grey = dot(cWall, vec3(0.3, 0.45, 0.25));
  #ifdef CONCRETE_AGE
    cPlas *= vec3(1.06, 1.03, 0.97) * (0.78 + patchy * 0.45);
  #else
    cWall = mix(cWall, grey * vec3(1.2, 1.03, 0.82), 0.66) * (1.18 + patchy * 0.8);
    cPlas = mix(cPlas, vec3(0.62, 0.56, 0.45), 0.6) * (0.75 + grey * 1.1);
    cWall = mix(cWall, cWall * vec3(0.62, 0.72, 0.42), damp * 0.8);
    cRoof = mix(cRoof * 1.5, cRoof * vec3(1.35, 1.45, 0.95), smoothstep(0.45, 0.3, patchy) * 0.7);
  #endif
  cWall *= 1.0 - stain * 0.34;
  cPlas *= 1.0 - stain * 0.3 - damp * 0.28;
#endif
float roofL = dot(cRoof, vec3(0.33));
#ifdef VEHICLE
  // Painted steel: team-tinted paint over a worn-metal photo texture.
  vec3 paint = mix(orig, uTeam, 0.35) * (0.55 + roofL * 0.9);
  vec3 real = paint * (wTeam + wWall + wPlas + wGreen) + cWood * wWood + orig * (wGold + wDark);
#else
  // Natural roofs with only a hint of the team colour (banners and trim carry it).
  #ifdef MASONRY
    #ifdef TEAM_BLUE
      vec3 roof = mix(cRoof, cRoof * uTeam * 3.4, 0.5);
    #else
      vec3 roof = cRoof * vec3(0.72, 0.68, 0.7);
    #endif
  #else
    vec3 roof = mix(cRoof, cRoof * uTeam * 2.2, 0.14);
  #endif
  vec3 wall = cWall * (0.55 + L * 0.9);
  vec3 real = roof * wTeam + wall * wWall + cWood * 0.95 * wWood + cPlas * 1.02 * wPlas
    + orig * (0.75 + 0.5 * cWall.g) * wGreen + orig * wGold + orig * wDark;
#endif
diffuseColor.rgb = real;
float rClass = 0.72 * wTeam + 0.9 * wWall + 0.82 * wWood + 0.94 * wPlas + 0.8 * wGreen + 0.35 * wGold + 0.5 * wDark;
`;

const FRAG_NORMAL = `
{
  vec3 nW = normalize(vWNrm);
  vec3 nb = triN(tWallN, P * 0.9, nW, bw) * wWall + triN(tWoodN, P * 1.1, nW, bw) * wWood
    + triN(tRoofN, P * 1.5, nW, bw) * wTeam + triN(tPlasN, P * 0.6, nW, bw) * wPlas;
  float k = wWall + wWood + wTeam + wPlas;
  vec3 nn = normalize(mix(nW, nb, clamp(k, 0.0, 1.0) * 0.85));
  normal = normalize((viewMatrix * vec4(nn, 0.0)).xyz);
}`;

const surfaceCache = new Map<string, Material>();

/**
 * A photo-textured copy of a pack material. Shared per (material, set, team),
 * so instancing and draw-call batching keep working.
 */
export function realSurface(m: Material, mode: SurfaceMode, set: SurfaceSet, teamColor: string): Material {
  const src = m as MeshStandardMaterial;
  if (!src.isMeshStandardMaterial) return m;
  const key = `${src.uuid}|${mode}|${set.roof}|${set.wall}|${teamColor}`;
  const hit = surfaceCache.get(key);
  if (hit) return hit;
  const mat = src.clone();
  mat.roughness = 1;
  mat.metalness = mode === 'vehicle' ? 0.45 : 0;
  mat.envMapIntensity = 0.9;
  const blue = new Color(teamColor).b >= new Color(teamColor).r;
  const uniforms = {
    tRoof: { value: pbrTex(set.roof + '_c') },
    tRoofN: { value: pbrTex(set.roof + '_n', false) },
    tWall: { value: pbrTex(set.wall + '_c') },
    tWallN: { value: pbrTex(set.wall + '_n', false) },
    tWood: { value: pbrTex(set.wood + '_c') },
    tWoodN: { value: pbrTex(set.wood + '_n', false) },
    tPlas: { value: pbrTex(set.plaster + '_c') },
    tPlasN: { value: pbrTex(set.plaster + '_n', false) },
    uTeam: { value: new Color(teamColor) },
    uScale: { value: 1.6 },
  };
  if (mode === 'vehicle') {
    uniforms.tRoof.value = pbrTex('metal_worn_c');
    uniforms.tRoofN.value = pbrTex('metal_worn_n', false);
  }
  mat.defines = { ...(mat.defines ?? {}), ...(blue ? { TEAM_BLUE: '' } : {}), ...(mode === 'vehicle' ? { VEHICLE: '' } : {}), ...(mode === 'masonry' ? { MASONRY: '', ...(set.wall === 'plaster' ? { CONCRETE_AGE: '' } : {}) } : {}) };
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, uniforms);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>\n${VERT_PARS}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\n${VERT_MAIN}`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>\n${FRAG_PARS}`)
      .replace('#include <map_fragment>', `#include <map_fragment>\n${FRAG_COLOR}`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>\nroughnessFactor = rClass;`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\n${FRAG_NORMAL}`);
  };
  mat.customProgramCacheKey = () => `real|${mode}|${blue}|${set.wall === 'plaster'}`;
  surfaceCache.set(key, mat);
  return mat;
}

/** Lay a photo over a material from above, in world space, so neighbouring pieces join without a seam. */
export function worldTextured(m: MeshStandardMaterial, tex: Texture, scale: number, key: string): void {
  m.onBeforeCompile = (sh) => {
    sh.uniforms.tWorld = { value: tex };
    sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>\n${VERT_PARS}`).replace('#include <begin_vertex>', `#include <begin_vertex>\n${VERT_MAIN}`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>\n${VERT_PARS}\nuniform sampler2D tWorld;`)
      .replace(
        '#include <map_fragment>',
        `{
  vec3 a = texture2D(tWorld, vWPos.xz * ${scale.toFixed(3)}).rgb;
  vec3 b = texture2D(tWorld, vWPos.zx * ${(scale * 2.7).toFixed(3)} + 0.37).rgb;
  diffuseColor.rgb *= a * 0.6 + b * 0.6;
}`,
      );
  };
  m.customProgramCacheKey = () => key;
}

/**
 * Rock seen from every side: a photo projected along the three axes, darker near the ground, with
 * optional veins of gold (and the pale quartz it comes in) wandering through it.
 */
export function rockTextured(m: MeshStandardMaterial, tex: Texture, normal: Texture, scale: number, veins: boolean): void {
  m.onBeforeCompile = (sh) => {
    sh.uniforms.tRock = { value: tex };
    sh.uniforms.tRockN = { value: normal };
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>\n${VERT_PARS}\nvarying float vLift;`)
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>\n${VERT_MAIN}
#ifdef USE_INSTANCING
  vWNrm = normalize(mat3(modelMatrix) * mat3(instanceMatrix) * objectNormal);
#endif
vLift = position.y;`,
      );
    sh.fragmentShader = sh.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
${VERT_PARS}
varying float vLift;
uniform sampler2D tRock, tRockN;
float gVein;
float h31(vec3 p) { p = fract(p * 0.1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
float n3(vec3 p) {
  vec3 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(h31(i), h31(i + vec3(1, 0, 0)), f.x), mix(h31(i + vec3(0, 1, 0)), h31(i + vec3(1, 1, 0)), f.x), f.y),
             mix(mix(h31(i + vec3(0, 0, 1)), h31(i + vec3(1, 0, 1)), f.x), mix(h31(i + vec3(0, 1, 1)), h31(i + vec3(1, 1, 1)), f.x), f.y), f.z);
}`,
      )
      .replace(
        '#include <map_fragment>',
        `gVein = 0.0;
{
  vec3 n = normalize(vWNrm);
  vec3 w = pow(abs(n), vec3(4.0));
  w /= w.x + w.y + w.z;
  vec3 p = vWPos * ${scale.toFixed(3)};
  vec3 c = texture2D(tRock, p.zy).rgb * w.x + texture2D(tRock, p.xz).rgb * w.y + texture2D(tRock, p.xy).rgb * w.z;
  c = mix(vec3(dot(c, vec3(0.3, 0.6, 0.1))), c, 0.35) * 1.5;
  // Dust on the ledges, damp and shade at the foot.
  c *= mix(0.86, 1.14, smoothstep(0.1, 0.8, n.y)) * mix(0.62, 1.0, smoothstep(0.0, 0.16, vLift));
  diffuseColor.rgb *= c;
${
  veins
    ? `  vec3 q = vWPos + (n3(vWPos * 5.0) - 0.5) * 0.22;
  float ridge = 1.0 - abs(n3(q * vec3(4.6, 3.4, 4.6)) * 2.0 - 1.0);
  float rich = smoothstep(0.3, 0.55, n3(vWPos * 2.3 + 7.0));
  float quartz = smoothstep(0.86, 0.95, ridge) * rich;
  gVein = smoothstep(0.93, 0.965, ridge + (n3(vWPos * 30.0) - 0.5) * 0.1) * rich;
  diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(1.4, 1.25, 0.95), quartz * 0.7);
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.86, 0.58, 0.07), gVein);`
    : ''
}
}`,
      )
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, 0.36, gVein);')
      .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor = mix(metalnessFactor, 0.8, gVein);')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += vec3(0.07, 0.045, 0.0) * gVein;')
      .replace(
        '#include <normal_fragment_maps>',
        `#include <normal_fragment_maps>
{
  vec3 n = normalize(vWNrm);
  vec3 w = pow(abs(n), vec3(4.0));
  w /= w.x + w.y + w.z;
  vec3 p = vWPos * ${scale.toFixed(3)};
  vec2 tx = texture2D(tRockN, p.zy).xy * 2.0 - 1.0;
  vec2 ty = texture2D(tRockN, p.xz).xy * 2.0 - 1.0;
  vec2 tz = texture2D(tRockN, p.xy).xy * 2.0 - 1.0;
  vec3 d = vec3(0.0, tx.y, tx.x) * w.x + vec3(ty.x, 0.0, ty.y) * w.y + vec3(tz.x, tz.y, 0.0) * w.z;
  normal = normalize((viewMatrix * vec4(normalize(n + d * 0.7), 0.0)).xyz);
}`,
      );
  };
  m.customProgramCacheKey = () => `rock${veins}`;
}
