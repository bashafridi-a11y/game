import {
  BackSide,
  Color,
  DataTexture,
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
  TextureLoader,
  type Texture,
  type WebGLRenderer,
} from 'three';
import { ResourceKind, Terrain, idx, type TileMap } from '../engine/map';
import { hash2 } from '../engine/rng';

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
  const water = field((i) => (m.terrain[i] === Terrain.Water ? 1 : m.terrain[i] === Terrain.Shore ? 0.45 : 0));
  const deep = field((i) => (m.terrain[i] === Terrain.Water ? 1 : 0));
  const forest = field((i) => (m.resource[i] === ResourceKind.Tree ? 1 : 0));
  const rock = field((i) => (m.resource[i] === ResourceKind.Gold || m.resource[i] === ResourceKind.Stone ? 1 : 0));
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
      splat2[o + 2] = 0;
      splat2[o + 3] = 255;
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
  const loader = new TextureLoader();
  const tex = (name: string, srgb = true): Texture => {
    const t = loader.load(TEX + name + '.jpg');
    t.wrapS = t.wrapT = RepeatWrapping;
    t.minFilter = LinearMipmapLinearFilter;
    t.anisotropy = 8;
    if (srgb) t.colorSpace = SRGBColorSpace;
    return t;
  };
  const uniforms = {
    uSplat: { value: uSplat },
    uSplat2: { value: uSplat2 },
    uMapSize: { value: [w, h] },
    uGrass: { value: tex('grass') },
    uGrass2: { value: tex('grass2') },
    uDirt: { value: tex('dirt') },
    uSand: { value: tex('sand') },
    uPeb: { value: tex('pebbles') },
    uNormal: { value: tex('grass_n', false) },
  };

  const groundMat = new MeshStandardMaterial({ color: '#ffffff', roughness: 0.92, metalness: 0 });
  groundMat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, uniforms);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vWXZ;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvWXZ = (modelMatrix * vec4(transformed, 1.0)).xz;');
    sh.fragmentShader = sh.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
varying vec2 vWXZ;
uniform sampler2D uSplat, uSplat2, uGrass, uGrass2, uDirt, uSand, uPeb, uNormal;
uniform vec2 uMapSize;
vec3 sat(vec3 c, float s) { float l = dot(c, vec3(0.2126, 0.7152, 0.0722)); return mix(vec3(l), c, s); }`,
      )
      .replace(
        '#include <map_fragment>',
        `vec2 suv = vWXZ / uMapSize;
vec4 sp = texture2D(uSplat, suv);
vec4 sp2 = texture2D(uSplat2, suv);
mat2 rot = mat2(0.8, -0.6, 0.6, 0.8);
vec3 cg = mix(texture2D(uGrass, vWXZ * 0.45).rgb, texture2D(uGrass, rot * vWXZ * 0.13 + 0.31).rgb, 0.45);
vec3 cg2 = texture2D(uGrass2, rot * vWXZ * 0.3).rgb * 1.15;
vec3 cd = texture2D(uDirt, vWXZ * 0.5).rgb;
vec3 cs = texture2D(uSand, vWXZ * 0.55).rgb * 1.08;
vec3 cp = texture2D(uPeb, vWXZ * 0.7).rgb;
vec3 col = mix(cg, cg2, sp.a * 0.7);
// Natural, slightly dry meadow tones with large-scale variation so tiling never shows.
float macro = texture2D(uGrass2, vWXZ * 0.021).g;
float macro2 = texture2D(uDirt, vWXZ * 0.013 + 0.37).r;
col = sat(col, 0.78) * vec3(0.8, 0.84, 0.66);
col *= mix(0.78, 1.12, smoothstep(0.15, 0.65, macro));
col = mix(col, col * vec3(1.12, 1.0, 0.78), smoothstep(0.35, 0.7, macro2) * 0.6);
col = mix(col, cd * vec3(1.05, 0.98, 0.9), sp.r * 0.85);
col = mix(col, cp, sp.b);
col = mix(col, cs, sp.g);
// Wet sand at the waterline, dark silt below.
col *= mix(1.0, 0.72, smoothstep(0.0, 0.6, sp2.r));
col = mix(col, col * vec3(0.35, 0.45, 0.48), sp2.g);
diffuseColor.rgb *= col;`,
      )
      .replace(
        '#include <normal_fragment_maps>',
        `#include <normal_fragment_maps>
{
  vec3 tn = texture2D(uNormal, vWXZ * 0.45).xyz * 2.0 - 1.0;
  vec3 nW = normalize(vec3(tn.x * 0.6, 1.0, -tn.y * 0.6));
  normal = normalize((viewMatrix * vec4(nW, 0.0)).xyz);
}`,
      );
  };
  const geo = new PlaneGeometry(w + 24, h + 24).rotateX(-Math.PI / 2);
  const ground = new Mesh(geo, groundMat);
  ground.position.set(w / 2, 0, h / 2);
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
