import {
  BufferGeometry,
  DataTexture,
  LinearFilter,
  RGBAFormat,
  Color,
  IcosahedronGeometry,
  DoubleSide,
  Float32BufferAttribute,
  LinearMipmapLinearFilter,
  MeshStandardMaterial,
  SRGBColorSpace,
  Vector3,
  type Material,
} from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { pbrTex } from './pbr';

/**
 * Procedural trees dressed in photo textures (ambientCG bark and leaf
 * atlases, CC0): a tapered, slightly bent trunk with branches, and a crown of
 * alpha-tested leaf cards whose normals point out of the crown so it shades
 * like a soft volume. Leaves sway in the wind in the vertex shader.
 * Geometry is normalised to height 1 so the scatter can size each instance.
 */
type Rand = () => number;
const rng = (seed: number): Rand => {
  let s = seed >>> 0 || 1;
  return () => {
    s ^= s << 13;
    s ^= s >>> 17;
    s ^= s << 5;
    return ((s >>> 0) % 100000) / 100000;
  };
};

export class Builder {
  pos: number[] = [];
  nrm: number[] = [];
  uv: number[] = [];
  col: number[] = [];
  idx: number[] = [];
  vert(p: Vector3, n: Vector3, u: number, v: number, c = 1): number {
    this.pos.push(p.x, p.y, p.z);
    this.nrm.push(n.x, n.y, n.z);
    this.uv.push(u, v);
    this.col.push(c, c, c);
    return this.pos.length / 3 - 1;
  }
  build(): BufferGeometry {
    const g = new BufferGeometry();
    g.setAttribute('position', new Float32BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new Float32BufferAttribute(this.nrm, 3));
    g.setAttribute('uv', new Float32BufferAttribute(this.uv, 2));
    g.setAttribute('color', new Float32BufferAttribute(this.col, 3));
    g.setIndex(this.idx);
    g.computeBoundingSphere();
    return g;
  }
}

/** A tapered tube along a polyline. */
function tube(b: Builder, pts: Vector3[], r0: number, r1: number, sides: number): void {
  const base = b.pos.length / 3;
  let v = 0;
  for (let i = 0; i < pts.length; i++) {
    const t = i / (pts.length - 1);
    const r = r0 + (r1 - r0) * t;
    const dir = (i < pts.length - 1 ? pts[i + 1].clone().sub(pts[i]) : pts[i].clone().sub(pts[i - 1])).normalize();
    const side = Math.abs(dir.y) < 0.95 ? new Vector3(0, 1, 0).cross(dir).normalize() : new Vector3(1, 0, 0);
    const up = dir.clone().cross(side).normalize();
    if (i > 0) v += pts[i].distanceTo(pts[i - 1]) / (2 * Math.PI * Math.max(r, 0.01)) * 0.5;
    for (let s = 0; s <= sides; s++) {
      const a = (s / sides) * Math.PI * 2;
      const n = side.clone().multiplyScalar(Math.cos(a)).addScaledVector(up, Math.sin(a));
      b.vert(pts[i].clone().addScaledVector(n, r), n, s / sides, v, 0.75 + 0.25 * t);
    }
  }
  const row = sides + 1;
  for (let i = 0; i < pts.length - 1; i++)
    for (let s = 0; s < sides; s++) {
      const a = base + i * row + s;
      b.idx.push(a, a + row, a + 1, a + 1, a + row, a + row + 1);
    }
}

/** One leaf card: a quad facing a random direction, normal bent out of the crown. */
function card(b: Builder, at: Vector3, centre: Vector3, size: number, r: Rand, droop = 0): void {
  const out = at.clone().sub(centre);
  if (out.lengthSq() < 1e-6) out.set(0, 1, 0);
  out.normalize();
  const n = new Vector3(r() - 0.5, r() - 0.5 + droop, r() - 0.5).normalize();
  const t = Math.abs(n.y) < 0.9 ? new Vector3(0, 1, 0).cross(n).normalize() : new Vector3(1, 0, 0).cross(n).normalize();
  const bt = n.clone().cross(t);
  const h = size / 2;
  const shade = 0.7 + 0.3 * Math.max(0, out.y) + (r() - 0.5) * 0.15;
  const k = b.pos.length / 3;
  const corners: Array<[number, number]> = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
  for (const [u, v] of corners) {
    const p = at.clone().addScaledVector(t, u * h).addScaledVector(bt, v * h);
    b.vert(p, out, (u + 1) / 2, (v + 1) / 2, shade);
  }
  b.idx.push(k, k + 1, k + 2, k, k + 2, k + 3);
}

export interface TreeGeo {
  trunk: BufferGeometry;
  leaves: BufferGeometry;
}

export function broadleafTree(seed: number): TreeGeo {
  const r = rng(seed * 7919 + 13);
  const trunk = new Builder();
  const leaves = new Builder();
  const H = 1;
  const lean = new Vector3((r() - 0.5) * 0.08, 0, (r() - 0.5) * 0.08);
  const trunkTop = 0.42 + r() * 0.1;
  const pts: Vector3[] = [];
  for (let i = 0; i <= 5; i++) {
    const t = i / 5;
    pts.push(new Vector3(lean.x * t * t + (r() - 0.5) * 0.015, t * trunkTop * H, lean.z * t * t + (r() - 0.5) * 0.015));
  }
  tube(trunk, pts, 0.045, 0.026, 7);
  const top = pts[pts.length - 1];
  const crown = top.clone().add(new Vector3(0, 0.26, 0));
  const blobs: Array<[Vector3, number]> = [[crown.clone(), 0.24 + r() * 0.05]];
  const nb = 5 + Math.floor(r() * 3);
  for (let i = 0; i < nb; i++) {
    const a = (i / nb) * Math.PI * 2 + r() * 0.6;
    const rad = 0.13 + r() * 0.08;
    const hgt = crown.y - 0.08 + r() * 0.22;
    const c = new Vector3(top.x + Math.cos(a) * rad, hgt, top.z + Math.sin(a) * rad);
    blobs.push([c, 0.14 + r() * 0.07]);
    // A branch out to each blob.
    const mid = top.clone().lerp(c, 0.5).add(new Vector3(0, 0.03, 0));
    tube(trunk, [top.clone().add(new Vector3(0, -0.06, 0)), mid, c.clone().lerp(top, 0.25)], 0.018, 0.006, 5);
  }
  for (const [c, rad] of blobs) {
    const n = Math.round(rad * rad * 1900);
    for (let i = 0; i < n; i++) {
      // Points biased to the blob surface so the crown reads as foliage, not a ball.
      const d = new Vector3(r() - 0.5, (r() - 0.5) * 0.85, r() - 0.5).normalize();
      const p = c.clone().addScaledVector(d, rad * (0.55 + 0.45 * Math.sqrt(r())));
      card(leaves, p, crown, 0.11 + r() * 0.05, r);
    }
  }
  return { trunk: trunk.build(), leaves: leaves.build() };
}

export function pineTree(seed: number): TreeGeo {
  const r = rng(seed * 104729 + 7);
  const trunk = new Builder();
  const leaves = new Builder();
  const pts = [0, 0.25, 0.5, 0.75, 0.98].map((y) => new Vector3((r() - 0.5) * 0.01, y, (r() - 0.5) * 0.01));
  tube(trunk, pts, 0.032, 0.006, 6);
  const tiers = 7 + Math.floor(r() * 3);
  for (let i = 0; i < tiers; i++) {
    const t = i / (tiers - 1);
    const y = 0.16 + t * 0.8;
    const rad = 0.2 * (1 - t) + 0.035;
    const n = Math.round(14 + rad * 110);
    for (let k = 0; k < n; k++) {
      const a = (k / n) * Math.PI * 2 + r() * 0.5;
      const rr = rad * (0.35 + 0.65 * r());
      const p = new Vector3(Math.cos(a) * rr, y - rr * 0.35 + (r() - 0.5) * 0.04, Math.sin(a) * rr);
      card(leaves, p, new Vector3(0, y - 0.1, 0), 0.09 + rad * 0.3 + r() * 0.03, r, -0.6);
    }
  }
  return { trunk: trunk.build(), leaves: leaves.build() };
}

/**
 * Dense foliage clusters painted from a leaf-atlas photo: hundreds of small,
 * rotated single leaves (or sprigs). The result is uploaded as raw pixels so
 * transparent texels keep a leaf colour, which avoids pale fringes in the mips.
 */
function foliageTexture(file: string, cols: number, rows: number, stamps: number, scale: number, seed: number): DataTexture {
  const S = 512;
  const data = new Uint8Array(S * S * 4);
  const tex = new DataTexture(data, S, S, RGBAFormat);
  tex.colorSpace = SRGBColorSpace;
  tex.minFilter = LinearMipmapLinearFilter;
  tex.magFilter = LinearFilter;
  tex.generateMipmaps = true;
  tex.anisotropy = 4;
  const img = new Image();
  img.onload = () => {
    const c = document.createElement('canvas');
    c.width = c.height = S;
    const ctx = c.getContext('2d')!;
    const r = rng(seed);
    const cw = img.width / cols;
    const ch = img.height / rows;
    for (let i = 0; i < stamps; i++) {
      // Ragged outline: denser in the middle, sparse sprigs reaching the card edge.
      const d = Math.pow(r(), 0.75) * S * 0.47;
      const a = r() * Math.PI * 2;
      ctx.save();
      ctx.translate(S / 2 + Math.cos(a) * d, S / 2 + Math.sin(a) * d);
      ctx.rotate(r() * Math.PI * 2);
      const w = S * scale * (0.7 + r() * 0.6);
      const cx = Math.floor(r() * cols);
      const cy = Math.floor(r() * rows);
      ctx.drawImage(img, cx * cw, cy * ch, cw, ch, -w / 2, -w / 2, w, w * (ch / cw));
      ctx.restore();
    }
    const px = ctx.getImageData(0, 0, S, S).data;
    // Average leaf colour, used to fill transparent texels.
    let sr = 0, sg = 0, sb = 0, n = 0;
    for (let i = 0; i < px.length; i += 4) if (px[i + 3] > 200) { sr += px[i]; sg += px[i + 1]; sb += px[i + 2]; n++; }
    const ar = n ? sr / n : 60, ag = n ? sg / n : 80, ab = n ? sb / n : 40;
    for (let y = 0; y < S; y++)
      for (let x = 0; x < S; x++) {
        const i = (y * S + x) * 4;
        // Inner leaves are shaded by the outer ones.
        const rr = Math.hypot(x - S / 2, y - S / 2) / (S * 0.45);
        const k = 0.88 + 0.14 * Math.min(1, rr);
        if (px[i + 3] < 8) {
          data[i] = ar * 0.7; data[i + 1] = ag * 0.7; data[i + 2] = ab * 0.7; data[i + 3] = 0;
        } else {
          data[i] = Math.min(255, px[i] * k); data[i + 1] = Math.min(255, px[i + 1] * k); data[i + 2] = Math.min(255, px[i + 2] * k); data[i + 3] = px[i + 3];
        }
      }
    tex.needsUpdate = true;
  };
  img.src = './textures/pbr/' + file;
  return tex;
}

let mats: { bark: Material; barkPine: Material; leaves: Material; needles: Material; wind: { value: number } } | null = null;

/** Shared tree materials (call once the renderer exists). Wind time lives in `wind.value`. */
export function treeMaterials() {
  if (mats) return mats;
  const wind = { value: 0 };
  const sway = (m: MeshStandardMaterial, amount: number, foliage = false) => {
    m.onBeforeCompile = (sh) => {
      sh.uniforms.uWind = wind;
      // Foliage keeps the crown-shaped normal on both faces (no back-face flip), so a crown shades as one soft volume.
      if (foliage) sh.fragmentShader = sh.fragmentShader.replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nnormal = normalize(vNormal);');
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', '#include <common>\nuniform float uWind;')
        .replace(
          '#include <begin_vertex>',
          `#include <begin_vertex>
{
  vec3 o = vec3(0.0);
  #ifdef USE_INSTANCING
    o = instanceMatrix[3].xyz;
  #endif
  float ph = o.x * 0.7 + o.z * 0.9;
  float k = smoothstep(0.15, 1.0, position.y) * ${amount.toFixed(3)};
  transformed.x += (sin(uWind * 1.3 + ph) * 0.6 + sin(uWind * 3.1 + ph * 2.0 + position.y * 9.0) * 0.4) * k;
  transformed.z += (cos(uWind * 1.1 + ph * 1.3) * 0.5 + sin(uWind * 2.7 + position.x * 11.0) * 0.3) * k;
}`,
        );
    };
    m.customProgramCacheKey = () => `sway${amount}${foliage}`;
  };
  const bark = new MeshStandardMaterial({ map: pbrTex('bark_oak_c'), normalMap: pbrTex('bark_oak_n', false), roughness: 0.95, vertexColors: true });
  const barkPine = new MeshStandardMaterial({ map: pbrTex('bark_pine_c'), normalMap: pbrTex('bark_pine_n', false), roughness: 0.95, vertexColors: true });
  bark.map!.repeat.set(1, 1);
  const leaves = new MeshStandardMaterial({
    map: foliageTexture('leaves_broad.png', 3, 3, 650, 0.075, 11),
    alphaTest: 0.42,
    side: DoubleSide,
    roughness: 0.92,
    vertexColors: true,
    color: new Color('#9fb27e'),
  });
  const needles = new MeshStandardMaterial({
    map: foliageTexture('leaves_pine.png', 1, 3, 120, 0.26, 23),
    alphaTest: 0.4,
    side: DoubleSide,
    roughness: 0.82,
    vertexColors: true,
    color: new Color('#e2f0c8'),
    emissive: new Color('#0c1408'),
  });
  sway(leaves, 0.016, true);
  sway(needles, 0.011, true);
  leaves.envMapIntensity = needles.envMapIntensity = 0.55;
  sway(bark, 0.016);
  sway(barkPine, 0.011);
  mats = { bark, barkPine, leaves, needles, wind };
  return mats;
}

/** A clump of crossed grass-blade cards (photo blades, alpha tested), height 1. */
export function grassClump(seed: number, cards = 3): BufferGeometry {
  const r = rng(seed * 31 + 5);
  const b = new Builder();
  for (let i = 0; i < cards; i++) {
    const a = (i / cards) * Math.PI + r() * 0.4;
    const ox = (r() - 0.5) * 0.5;
    const oz = (r() - 0.5) * 0.5;
    const w = 0.55 + r() * 0.3;
    const dx = Math.cos(a) * w;
    const dz = Math.sin(a) * w;
    const n = new Vector3(0, 1, 0);
    const k = b.pos.length / 3;
    const h = 0.75 + r() * 0.25;
    b.vert(new Vector3(ox - dx, 0, oz - dz), n, 0, 0, 0.7);
    b.vert(new Vector3(ox + dx, 0, oz + dz), n, 1, 0, 0.7);
    b.vert(new Vector3(ox + dx, h, oz + dz), n, 1, 1, 1);
    b.vert(new Vector3(ox - dx, h, oz - dz), n, 0, 1, 1);
    b.idx.push(k, k + 1, k + 2, k, k + 2, k + 3);
  }
  return b.build();
}

/** Low plants: tips sway with the trees' wind, and blades take the light like the ground under them. */
export function plantSway(m: MeshStandardMaterial, amount: number): void {
  const wind = treeMaterials().wind;
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uWind = wind;
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float uWind;')
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
{
  vec3 o = vec3(0.0);
  #ifdef USE_INSTANCING
  o = instanceMatrix[3].xyz;
  #endif
  float ph = o.x * 0.9 + o.z * 0.6;
  float k = position.y * position.y * ${amount.toFixed(3)};
  transformed.x += (sin(uWind * 2.1 + ph) + 0.5 * sin(uWind * 4.3 + ph * 3.0)) * k;
  transformed.z += cos(uWind * 1.7 + ph * 1.2) * k * 0.6;
}`,
      );
    // Blades take the light like the ground under them: normals point up.
    sh.fragmentShader = sh.fragmentShader.replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nnormal = normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz);');
  };
  m.customProgramCacheKey = () => `plant${amount}`;
}

let vegMats: { grass: MeshStandardMaterial } | null = null;

/** Meadow grass: the photo blade texture, swaying with the trees' wind. */
export function vegetationMaterials() {
  if (vegMats) return vegMats;
  const blades = pbrTex('grass_blades', true, 'png');
  blades.wrapS = blades.wrapT = 1001; // ClampToEdge
  const make = (color: string) => {
    const m = new MeshStandardMaterial({ map: blades, alphaTest: 0.35, side: DoubleSide, roughness: 0.9, vertexColors: true, color: new Color(color) });
    plantSway(m, 0.09);
    return m;
  };
  vegMats = { grass: make('#c8d183') };
  return vegMats;
}

/** A berry bush: a low mound of leaves with bunches of fruit at its surface. Height 1. */
export function berryBush(seed: number): { leaves: BufferGeometry; fruit: BufferGeometry } {
  const r = rng(seed * 2711 + 5);
  const leaves = new Builder();
  const fruit: BufferGeometry[] = [];
  const heart = new Vector3(0, 0.3, 0);
  const mounds = 4 + Math.floor(r() * 2);
  for (let k = 0; k < mounds; k++) {
    const a = (k / mounds) * Math.PI * 2 + r();
    const out = k === 0 ? 0 : 0.32 + r() * 0.12;
    const rad = k === 0 ? 0.5 : 0.33 + r() * 0.1;
    const c = new Vector3(Math.cos(a) * out, k === 0 ? 0.45 : 0.3, Math.sin(a) * out);
    const spot = () => new Vector3(r() - 0.5, r() * 0.75 - 0.2, r() - 0.5).normalize();
    for (let i = 0; i < Math.round(rad * 150); i++) card(leaves, c.clone().addScaledVector(spot(), rad * (0.6 + 0.4 * Math.sqrt(r()))), heart, 0.26 + r() * 0.1, r);
    for (let i = 0; i < Math.round(rad * 24); i++) {
      const at = c.clone().addScaledVector(spot(), rad * 1.08);
      for (let q = 0; q < 4; q++) {
        const s = 0.034 + r() * 0.016;
        fruit.push(new IcosahedronGeometry(s, 0).translate(at.x + (r() - 0.5) * 0.12, Math.max(0.05, at.y - r() * 0.1), at.z + (r() - 0.5) * 0.12));
      }
    }
  }
  return { leaves: leaves.build(), fruit: mergeGeometries(fruit)! };
}

/**
 * A palm: a leaning, ringed trunk and a crown of arching fronds, each a rib
 * with narrow leaflets down both sides. Height 1.
 */
export function palmTree(seed: number): TreeGeo {
  const r = rng(seed * 4241 + 7);
  const trunk = new Builder();
  const lean = new Vector3(r() - 0.5, 0, r() - 0.5).normalize().multiplyScalar(0.12 + r() * 0.12);
  const pts: Vector3[] = [];
  const H = 0.78;
  for (let i = 0; i <= 8; i++) {
    const t = i / 8;
    pts.push(new Vector3(lean.x * t * t, t * H, lean.z * t * t));
  }
  tube(trunk, pts, 0.032, 0.022, 7);
  const top = pts[pts.length - 1];
  const fronds = new Builder();
  const n = 9 + Math.floor(r() * 4);
  for (let f = 0; f < n; f++) {
    const a = (f / n) * Math.PI * 2 + r() * 0.4;
    const dir = new Vector3(Math.cos(a), 0, Math.sin(a));
    const len = 0.34 + r() * 0.12;
    const rise = 0.1 + r() * 0.14;
    const side = new Vector3(-dir.z, 0, dir.x);
    const SEG = 7;
    let prev: Vector3 | null = null;
    for (let i = 0; i <= SEG; i++) {
      const t = i / SEG;
      // Arch up, then droop.
      const p = top.clone().addScaledVector(dir, len * t).add(new Vector3(0, rise * Math.sin(t * Math.PI * 0.8) - t * t * 0.18, 0));
      if (prev) {
        const w = 0.09 * Math.sin(Math.PI * Math.min(1, t * 1.15)) + 0.012;
        const droop = new Vector3(0, -w * 0.55, 0);
        const shade = 0.75 + 0.25 * t;
        for (const sgn of [1, -1]) {
          const k = fronds.pos.length / 3;
          const nrm = new Vector3(0, 1, 0).addScaledVector(side, sgn * 0.4).normalize();
          fronds.vert(prev, nrm, 0, 0, shade);
          fronds.vert(p, nrm, 1, 0, shade);
          fronds.vert(p.clone().addScaledVector(side, sgn * w).add(droop).addScaledVector(dir, -0.02), nrm, 1, 1, shade * 0.9);
          fronds.vert(prev.clone().addScaledVector(side, sgn * w).add(droop).addScaledVector(dir, -0.04), nrm, 0, 1, shade * 0.9);
          fronds.idx.push(k, k + 1, k + 2, k, k + 2, k + 3);
        }
      }
      prev = p;
    }
  }
  // Coconuts under the crown.
  for (let c = 0; c < 3; c++) {
    const a = r() * Math.PI * 2;
    const p = top.clone().add(new Vector3(Math.cos(a) * 0.03, -0.025, Math.sin(a) * 0.03));
    tube(trunk, [p, p.clone().add(new Vector3(0, -0.035, 0))], 0.018, 0.012, 5);
  }
  return { trunk: trunk.build(), leaves: fronds.build() };
}

/** A columnar cactus with a couple of arms. Height 1. */
export function cactus(seed: number): BufferGeometry {
  const r = rng(seed * 733 + 3);
  const b = new Builder();
  tube(b, [new Vector3(0, 0, 0), new Vector3(0, 0.5, 0), new Vector3(0, 0.9, 0), new Vector3(0, 1, 0)], 0.09, 0.07, 8);
  const arms = 1 + Math.floor(r() * 2);
  for (let k = 0; k < arms; k++) {
    const a = r() * Math.PI * 2;
    const d = new Vector3(Math.cos(a), 0, Math.sin(a));
    const y0 = 0.3 + r() * 0.25;
    const out = 0.16 + r() * 0.06;
    tube(b, [d.clone().multiplyScalar(0.05).setY(y0), d.clone().multiplyScalar(out).setY(y0 + 0.04), d.clone().multiplyScalar(out).setY(y0 + 0.3 + r() * 0.15)], 0.055, 0.045, 7);
  }
  return b.build();
}

let palmMats: { frond: MeshStandardMaterial; cactus: MeshStandardMaterial; snowNeedles: MeshStandardMaterial; snowLeaves: MeshStandardMaterial } | null = null;

/** Palm fronds, cactus skin, and snow-dusted copies of the tree foliage. */
export function climateMaterials() {
  if (palmMats) return palmMats;
  const tm = treeMaterials();
  const wind = tm.wind;
  const frond = new MeshStandardMaterial({ color: new Color('#6f8f3a'), side: DoubleSide, roughness: 0.8, vertexColors: true });
  frond.onBeforeCompile = (sh) => {
    sh.uniforms.uWind = wind;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform float uWind;').replace(
      '#include <begin_vertex>',
      `#include <begin_vertex>
{
  vec3 o = vec3(0.0);
  #ifdef USE_INSTANCING
    o = instanceMatrix[3].xyz;
  #endif
  float ph = o.x * 0.8 + o.z * 0.7;
  float k = smoothstep(0.6, 1.0, position.y) * 0.02 * length(position.xz) * 8.0;
  transformed.y += sin(uWind * 2.3 + ph + length(position.xz) * 12.0) * k;
}`,
    );
  };
  frond.customProgramCacheKey = () => 'frond';
  const cactusMat = new MeshStandardMaterial({ map: pbrTex('bark_pine_c'), color: new Color('#a9c98a'), roughness: 0.8, vertexColors: true });
  // Snow settles on the upward-facing parts of a crown.
  const frost = (src: Material, key: string) => {
    const m = (src as MeshStandardMaterial).clone();
    const prev = (src as MeshStandardMaterial).onBeforeCompile;
    m.onBeforeCompile = (sh, gl) => {
      prev.call(m, sh, gl);
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', '#include <common>\nvarying float vUp;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvUp = normal.y * 0.6 + position.y * 0.5;');
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying float vUp;')
        .replace('#include <map_fragment>', '#include <map_fragment>\ndiffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.9, 0.93, 0.98), smoothstep(0.25, 0.75, vUp) * 0.85);');
    };
    m.customProgramCacheKey = () => key;
    return m;
  };
  palmMats = { frond, cactus: cactusMat, snowNeedles: frost(tm.needles, 'snowNeedles'), snowLeaves: frost(tm.leaves, 'snowLeaves') };
  return palmMats;
}
