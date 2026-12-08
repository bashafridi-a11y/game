import {
  BackSide,
  Color,
  DataArrayTexture,
  DataTexture,
  ImageLoader,
  LinearFilter,
  LinearMipmapLinearFilter,
  Mesh,
  MeshPhysicalMaterial,
  MeshStandardMaterial,
  PlaneGeometry,
  PMREMGenerator,
  RGBAFormat,
  RepeatWrapping,
  SRGBColorSpace,
  Scene,
  ShaderMaterial,
  SphereGeometry,
  type Texture,
  type WebGLRenderer,
} from 'three';
import { ResourceKind, Terrain, idx, vertexHeight, type TileMap } from '../engine/map';
import { hash2 } from '../engine/rng';
import { Biome } from '../entities/maptypes';
import { HSTEP } from './height';

/** Ground photo layers in the `uGround` texture array (index = layer used in the shader). */
const GROUND_LAYERS = ['grass', 'grass2', 'dirt', 'sand', 'pebbles', 'snow', 'desert', 'arid', 'jungle', 'path', 'cliff', 'cliff_warm'];
const LAYER_PX = 512;

/** Load 512 px JPEGs into one repeating, mipmapped texture array (filled in as each image arrives). */
function texArray(names: string[], srgb: boolean): DataArrayTexture {
  const n = LAYER_PX * LAYER_PX * 4;
  const data = new Uint8Array(n * names.length).fill(128);
  const t = new DataArrayTexture(data, LAYER_PX, LAYER_PX, names.length);
  t.format = RGBAFormat;
  t.wrapS = t.wrapT = RepeatWrapping;
  t.magFilter = LinearFilter;
  t.minFilter = LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = 8;
  if (srgb) t.colorSpace = SRGBColorSpace;
  t.needsUpdate = true;
  const loader = new ImageLoader();
  names.forEach((name, k) => {
    loader.load(TEX + name + '.jpg', (img) => {
      const c = document.createElement('canvas');
      c.width = c.height = LAYER_PX;
      const g = c.getContext('2d', { willReadFrequently: true })!;
      g.drawImage(img, 0, 0, LAYER_PX, LAYER_PX);
      data.set(g.getImageData(0, 0, LAYER_PX, LAYER_PX).data, k * n);
      t.needsUpdate = true;
    });
  });
  return t;
}

/**
 * Textured terrain: CC0 photo textures (ambientCG, Poly Haven) blended per
 * pixel by splat maps baked from the map (grass, lush grass, forest floor,
 * shore sand, mine gravel), plus a separate animated water surface.
 */
const TEX = './textures/';
const RES = 8; // splat texels per tile

function noiseField(seed: number) {
  const L = 64;
  const a = new Float32Array(L * L);
  for (let j = 0; j < L; j++) for (let i = 0; i < L; i++) a[j * L + i] = hash2(i, j, seed);
  return (x: number, y: number) => {
    const xi = Math.floor(x);
    const yi = Math.floor(y);
    let fx = x - xi;
    let fy = y - yi;
    fx = fx * fx * (3 - 2 * fx);
    fy = fy * fy * (3 - 2 * fy);
    const x0 = xi & (L - 1);
    const y0 = yi & (L - 1);
    const x1 = (x0 + 1) & (L - 1);
    const y1 = (y0 + 1) & (L - 1);
    const p = a[y0 * L + x0] + (a[y0 * L + x1] - a[y0 * L + x0]) * fx;
    const q = a[y1 * L + x0] + (a[y1 * L + x1] - a[y1 * L + x0]) * fx;
    return p + (q - p) * fy;
  };
}

const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

export interface TerrainMeshes {
  ground: Mesh;
  water: Mesh;
  tick: (seconds: number) => void;
}

export function makeTerrain(m: TileMap, seed: number): TerrainMeshes {
  const w = m.width;
  const h = m.height;
  // Tile fields, then blurred once so blends spread over neighbouring tiles.
  const field = (f: (i: number) => number) => {
    const raw = new Float32Array(w * h);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) raw[y * w + x] = f(idx(m, x, y));
    const out = new Float32Array(w * h);
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        let s = 0;
        let n = 0;
        for (let dy = -1; dy <= 1; dy++)
          for (let dx = -1; dx <= 1; dx++) {
            const xx = Math.min(w - 1, Math.max(0, x + dx));
            const yy = Math.min(h - 1, Math.max(0, y + dy));
            const k = dx === 0 && dy === 0 ? 4 : 1;
            s += raw[yy * w + xx] * k;
            n += k;
          }
        out[y * w + x] = s / n;
      }
    return out;
  };
  const wet = (t: number) => t === Terrain.Water || t === Terrain.Bridge;
  const water = field((i) => (wet(m.terrain[i]) ? 1 : m.terrain[i] === Terrain.Ford ? 0.95 : m.terrain[i] === Terrain.Shore ? 0.45 : 0));
  const deep = field((i) => (wet(m.terrain[i]) ? 1 : 0));
  const forest = field((i) => (m.resource[i] === ResourceKind.Tree ? 1 : 0));
  const rock = field((i) => (m.resource[i] === ResourceKind.Gold || m.resource[i] === ResourceKind.Stone || m.terrain[i] === Terrain.Ford ? 1 : 0));
  const snow = field((i) => (m.biome[i] === Biome.Snow ? 1 : 0));
  const desert = field((i) => (m.biome[i] === Biome.Desert ? 1 : 0));
  const jungle = field((i) => (m.biome[i] === Biome.Jungle ? 1 : 0));
  const cliffs = field((i) => (m.terrain[i] === Terrain.Cliff ? 1 : 0));
  const ramp = field((i) => (m.elev[i] & 1 ? 1 : 0));
  const sample = (f: Float32Array, x: number, y: number) => {
    const u = Math.min(w - 1, Math.max(0, x - 0.5));
    const v = Math.min(h - 1, Math.max(0, y - 0.5));
    const i0 = Math.floor(u);
    const j0 = Math.floor(v);
    const i1 = Math.min(w - 1, i0 + 1);
    const j1 = Math.min(h - 1, j0 + 1);
    const fx = u - i0;
    const fy = v - j0;
    const a = f[j0 * w + i0];
    const b = f[j0 * w + i1];
    const c = f[j1 * w + i0];
    const d = f[j1 * w + i1];
    return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy;
  };
  const n1 = noiseField(seed + 101);
  const n2 = noiseField(seed + 202);
  const n3 = noiseField(seed + 303);
  const W = w * RES;
  const H = h * RES;
  const splat = new Uint8Array(W * H * 4);
  const splat2 = new Uint8Array(W * H * 4);
  const splat3 = new Uint8Array(W * H * 4);
  for (let py = 0; py < H; py++) {
    for (let px = 0; px < W; px++) {
      const x = (px + 0.5) / RES;
      const y = (py + 0.5) / RES;
      // Domain warp so blend edges wander instead of following tiles.
      const wx = x + (n1(x * 0.35, y * 0.35) - 0.5) * 1.2;
      const wy = y + (n2(x * 0.35, y * 0.35) - 0.5) * 1.2;
      const fine = n3(x * 1.7, y * 1.7) - 0.5;
      const wv = sample(water, wx, wy);
      const sand = smooth(0.1, 0.32, wv + fine * 0.18);
      const dirt = Math.min(1, smooth(0.25, 0.75, sample(forest, wx, wy) + fine * 0.3) * 0.9 + smooth(0.68, 0.8, n1(x * 0.12 + 7, y * 0.12)) * 0.6);
      const peb = smooth(0.2, 0.55, sample(rock, wx, wy) + fine * 0.25);
      const lush = smooth(0.35, 0.7, n2(x * 0.09 + 3, y * 0.09 + 5));
      const o = (py * W + px) * 4;
      splat[o] = dirt * 255;
      splat[o + 1] = sand * 255;
      splat[o + 2] = peb * 255;
      splat[o + 3] = lush * 255;
      const dv = sample(deep, x, y);
      splat2[o] = smooth(0.25, 0.5, wv + fine * 0.1) * 255; // water surface alpha
      splat2[o + 1] = smooth(0.3, 0.95, dv) * 255; // depth
      splat2[o + 2] = smooth(0.3, 0.7, sample(ramp, wx, wy) + fine * 0.3) * 255; // trodden ramps
      splat2[o + 3] = smooth(0.35, 0.75, sample(cliffs, wx, wy) + fine * 0.3) * 255; // cliff rock
      const coarse = n2(x * 0.5 + 11, y * 0.5) - 0.5;
      splat3[o] = smooth(0.3, 0.7, sample(snow, wx, wy) + coarse * 0.35) * 255;
      splat3[o + 1] = smooth(0.3, 0.7, sample(desert, wx, wy) + coarse * 0.35) * 255;
      splat3[o + 2] = smooth(0.3, 0.7, sample(jungle, wx, wy) + coarse * 0.35) * 255;
      splat3[o + 3] = smooth(0.55, 0.85, n1(x * 0.07 + 2, y * 0.07 + 9)) * 255; // dry patches
    }
  }
  const mk = (data: Uint8Array) => {
    const t = new DataTexture(data, W, H, RGBAFormat);
    t.magFilter = LinearFilter;
    t.minFilter = LinearFilter;
    t.flipY = false;
    t.needsUpdate = true;
    return t;
  };
  const uSplat = mk(splat);
  const uSplat2 = mk(splat2);
  const uSplat3 = mk(splat3);
  const uniforms = {
    uSplat: { value: uSplat },
    uSplat2: { value: uSplat2 },
    uMapSize: { value: [w, h] },
    uSplat3: { value: uSplat3 },
    uGround: { value: texArray(GROUND_LAYERS, true) },
    uGroundN: { value: texArray(['grass_n', 'cliff_n'], false) },
  };

  const groundMat = new MeshStandardMaterial({ color: '#ffffff', roughness: 0.92, metalness: 0 });
  groundMat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, uniforms);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vWXZ;\nvarying vec3 vWP;\nvarying vec3 vWN;')
      .replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\nvWXZ = (modelMatrix * vec4(transformed, 1.0)).xz;\nvWP = (modelMatrix * vec4(transformed, 1.0)).xyz;\nvWN = normalize(mat3(modelMatrix) * objectNormal);',
      );
    sh.fragmentShader = sh.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
varying vec2 vWXZ;
varying vec3 vWP;
varying vec3 vWN;
uniform sampler2D uSplat, uSplat2, uSplat3;
// All ground photos share one texture array (and normals another) to stay well under 16 texture units.
uniform highp sampler2DArray uGround, uGroundN;
vec4 tG(float layer, vec2 uv) { return texture(uGround, vec3(uv, layer)); }
vec4 tN(float layer, vec2 uv) { return texture(uGroundN, vec3(uv, layer)); }
float gCliff;
vec3 cliffTri(float t, vec3 p, vec3 n) {
  vec3 w = pow(abs(n), vec3(4.0));
  w /= (w.x + w.y + w.z);
  return tG(t, p.zy * 0.33).rgb * w.x + tG(t, p.xz * 0.33).rgb * w.y + tG(t, p.xy * 0.33).rgb * w.z;
}
uniform vec2 uMapSize;
vec3 sat(vec3 c, float s) { float l = dot(c, vec3(0.2126, 0.7152, 0.0722)); return mix(vec3(l), c, s); }`,
      )
      .replace(
        '#include <map_fragment>',
        `vec2 suv = vWXZ / uMapSize;
vec4 sp = texture2D(uSplat, suv);
vec4 sp2 = texture2D(uSplat2, suv);
mat2 rot = mat2(0.8, -0.6, 0.6, 0.8);
vec3 cg = mix(tG(0.0, vWXZ * 0.45).rgb, tG(0.0, rot * vWXZ * 0.13 + 0.31).rgb, 0.45);
vec3 cg2 = tG(1.0, rot * vWXZ * 0.3).rgb * 1.15;
vec3 cd = tG(2.0, vWXZ * 0.5).rgb;
vec3 cs = tG(3.0, vWXZ * 0.55).rgb * 1.08;
vec3 cp = tG(4.0, vWXZ * 0.7).rgb;
vec3 col = mix(cg, cg2, sp.a * 0.7);
// Natural, slightly dry meadow tones with large-scale variation so tiling never shows.
float macro = tG(1.0, vWXZ * 0.021).g;
float macro2 = tG(2.0, vWXZ * 0.013 + 0.37).r;
col = sat(col, 1.0) * vec3(0.9, 0.98, 0.62);
col *= mix(0.78, 1.12, smoothstep(0.15, 0.65, macro));
col = mix(col, col * vec3(1.12, 1.0, 0.78), smoothstep(0.35, 0.7, macro2) * 0.6);
col = mix(col, cd * vec3(1.05, 0.98, 0.9), sp.r * 0.85);
col = mix(col, cp, sp.b);
col = mix(col, cs, sp.g);
// Wet sand at the waterline, dark silt below.
col *= mix(1.0, 0.72, smoothstep(0.0, 0.6, sp2.r));
col = mix(col, col * vec3(0.35, 0.45, 0.48), sp2.g);
// Climate: jungle, desert and snow ground over the temperate base.
vec4 sp3 = texture2D(uSplat3, suv);
vec3 cj = mix(tG(8.0, vWXZ * 0.5).rgb, tG(8.0, rot * vWXZ * 0.17 + 0.2).rgb, 0.4) * vec3(0.95, 1.12, 0.85);
cj = mix(cj, cd * vec3(0.8, 0.85, 0.7), sp.r * 0.75);
col = mix(col, cj, sp3.b * (1.0 - sp.g));
vec3 cdes = mix(tG(6.0, vWXZ * 0.22).rgb, tG(6.0, rot * vWXZ * 0.07 + 0.5).rgb, 0.5) * vec3(1.06, 0.98, 0.86);
cdes = mix(cdes, tG(7.0, vWXZ * 0.35).rgb * vec3(1.05, 0.95, 0.85), sp3.a * 0.65);
cdes = mix(cdes, cp * vec3(1.1, 1.0, 0.85), sp.b * 0.8);
col = mix(col, cdes, sp3.g * (1.0 - sp2.g));
vec3 csn = mix(tG(5.0, vWXZ * 0.3).rgb, tG(5.0, rot * vWXZ * 0.09 + 0.7).rgb, 0.5) * vec3(0.86, 0.89, 0.97);
csn = mix(csn, mix(csn, cd, 0.45), sp.r * 0.5 + sp.b * 0.4);
col = mix(col, csn, sp3.r * (1.0 - sp2.g * 0.8));
// Worn earth on ramps.
col = mix(col, tG(9.0, vWXZ * 0.45).rgb * vec3(1.0, 0.95, 0.85), sp2.b * 0.75);
// Rock on steep slopes (cliffs), warm sandstone in the desert; snow settles on top.
vec3 nG = normalize(vWN);
gCliff = max(smoothstep(0.3, 0.55, 1.0 - nG.y), sp2.a);
vec3 crock = mix(cliffTri(10.0, vWP, nG), cliffTri(11.0, vWP, nG) * vec3(1.1, 0.95, 0.8), sp3.g);
crock *= mix(0.75, 1.05, smoothstep(0.0, 1.4, vWP.y));
col = mix(col, crock, gCliff);
diffuseColor.rgb *= col;`,
      )
      .replace(
        '#include <normal_fragment_maps>',
        `#include <normal_fragment_maps>
{
  vec3 tn = tN(0.0, vWXZ * 0.45).xyz * 2.0 - 1.0;
  vec3 nG = normalize(vWN);
  vec3 nW = normalize(nG + vec3(tn.x * 0.6, 0.0, -tn.y * 0.6) * (1.0 - gCliff));
  // Cliff faces: rock normal map on the dominant side plane.
  vec3 an = abs(nG);
  vec3 rn = (an.x > an.z ? tN(1.0, vWP.zy * 0.33).xyz : tN(1.0, vWP.xy * 0.33).xyz) * 2.0 - 1.0;
  vec3 tA = an.x > an.z ? vec3(0.0, 0.0, 1.0) : vec3(1.0, 0.0, 0.0);
  vec3 bA = vec3(0.0, 1.0, 0.0);
  nW = normalize(mix(nW, normalize(nG + (tA * rn.x + bA * rn.y) * 0.9), gCliff));
  normal = normalize((viewMatrix * vec4(nW, 0.0)).xyz);
}`,
      );
  };
  // Ground mesh, two quads per tile, lifted to the elevation map. Slopes get
  // a little rocky jitter so cliffs don't read as clean ramps.
  const SUB = 2;
  const geo = new PlaneGeometry(w + 24, h + 24, (w + 24) * SUB, (h + 24) * SUB).rotateX(-Math.PI / 2);
  const pos = geo.attributes.position;
  const vh = (vx: number, vy: number) => vertexHeight(m, Math.max(0, Math.min(w, vx)), Math.max(0, Math.min(h, vy)));
  for (let k = 0; k < pos.count; k++) {
    const x = pos.getX(k) + w / 2;
    const z = pos.getZ(k) + h / 2;
    const cx = Math.max(0, Math.min(w, x));
    const cz = Math.max(0, Math.min(h, z));
    const x0 = Math.floor(cx);
    const z0 = Math.floor(cz);
    const u = cx - x0;
    const v = cz - z0;
    const a = vh(x0, z0);
    const b = vh(x0 + 1, z0);
    const c = vh(x0, z0 + 1);
    const d = vh(x0 + 1, z0 + 1);
    let y = (a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v) * HSTEP;
    const steep = Math.max(a, b, c, d) - Math.min(a, b, c, d) >= 2;
    if (steep) y += (n3(x * 2.3, z * 2.3) - 0.5) * 0.28 + (n1(x * 5.1, z * 5.1) - 0.5) * 0.12;
    pos.setY(k, y);
  }
  geo.computeVertexNormals();
  const ground = new Mesh(geo, groundMat);
  ground.position.set(w / 2, 0, h / 2);
  ground.castShadow = true;
  ground.receiveShadow = true;

  // Water: transparent, glossy, with animated ripples in the normal.
  const waterUniforms = { uSplat2: { value: uSplat2 }, uMapSize: { value: [w, h] }, uTime: { value: 0 } };
  const waterMat = new MeshPhysicalMaterial({ color: '#2f7f9a', roughness: 0.06, metalness: 0, transparent: true, depthWrite: false, envMapIntensity: 1.1, specularIntensity: 1, ior: 1.33 });
  waterMat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, waterUniforms);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vWXZ;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvWXZ = (modelMatrix * vec4(transformed, 1.0)).xz;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vWXZ;\nuniform sampler2D uSplat2;\nuniform vec2 uMapSize;\nuniform float uTime;')
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
vec4 s2 = texture2D(uSplat2, vWXZ / uMapSize);
diffuseColor.rgb = mix(vec3(0.05, 0.13, 0.12), vec3(0.008, 0.03, 0.045), s2.g);
diffuseColor.a = s2.r * mix(0.7, 0.985, s2.g);
if (diffuseColor.a < 0.01) discard;`,
      )
      .replace(
        '#include <normal_fragment_maps>',
        `#include <normal_fragment_maps>
{
  vec2 p = vWXZ;
  float t = uTime;
  float dx = cos(p.x * 3.1 + t * 1.3) * 0.5 + cos((p.x + p.y) * 5.3 - t * 1.9) * 0.35 + cos(p.x * 9.7 - p.y * 4.1 + t * 2.7) * 0.15;
  float dz = cos(p.y * 2.7 - t * 1.1) * 0.5 + cos((p.y - p.x) * 4.9 + t * 1.6) * 0.35 + cos(p.y * 11.3 + p.x * 3.3 - t * 3.1) * 0.15;
  vec3 nW = normalize(vec3(dx * 0.07, 1.0, dz * 0.07));
  normal = normalize((viewMatrix * vec4(nW, 0.0)).xyz);
}`,
      );
  };
  const waterMesh = new Mesh(new PlaneGeometry(w, h).rotateX(-Math.PI / 2), waterMat);
  waterMesh.position.set(w / 2, 0.035, h / 2);
  waterMesh.renderOrder = 1;
  return { ground, water: waterMesh, tick: (s) => (waterUniforms.uTime.value = s) };
}

/** A soft sky-gradient environment map so glossy and metal surfaces reflect something. */
export function skyEnvironment(gl: WebGLRenderer): Texture {
  const s = new Scene();
  const mat = new ShaderMaterial({
    side: BackSide,
    uniforms: { top: { value: new Color('#9cc4ee') }, mid: { value: new Color('#e9e2cf') }, bottom: { value: new Color('#5b5a45') } },
    vertexShader: 'varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: 'uniform vec3 top, mid, bottom; varying vec3 vP; void main(){ float y = vP.y; vec3 c = y > 0.0 ? mix(mid, top, pow(y, 0.6)) : mix(mid, bottom, pow(-y, 0.4)); gl_FragColor = vec4(c, 1.0); }',
  });
  s.add(new Mesh(new SphereGeometry(10, 32, 16), mat));
  const pm = new PMREMGenerator(gl);
  const rt = pm.fromScene(s, 0.02);
  pm.dispose();
  return rt.texture;
}
