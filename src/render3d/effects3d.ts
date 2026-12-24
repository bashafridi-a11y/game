import {
  AdditiveBlending,
  BoxGeometry,
  BufferAttribute,
  ConeGeometry,
  CylinderGeometry,
  IcosahedronGeometry,
  CanvasTexture,
  Color,
  DynamicDrawUsage,
  Group,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  InstancedMesh,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  NormalBlending,

  PlaneGeometry,
  PointLight,
  Quaternion,
  ShaderMaterial,
  SphereGeometry,
  Vector3,
  type Blending,
  type BufferGeometry,
} from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { ShotStyle } from '../entities/ballistics';
import type { EntityKind } from '../entities/types';
import { puffsBetween, shotLook, type Trail } from './shotLooks';
import { GroundMarks, Streaks } from './streaks';

/**
 * Render-side visual effects in 3D (never touches the sim): a GPU-instanced
 * billboard particle system (smoke, fire, sparks, dust, debris, flashes) with
 * a few pooled point lights for fire and explosions, plus 3D projectiles
 * (arrows, stones, shells, rockets, tracers, beams).
 */
export type PKind = 'smoke' | 'blacksmoke' | 'fire' | 'spark' | 'dust' | 'flash' | 'debris' | 'muzzle' | 'heal' | 'steam' | 'plasma' | 'promote' | 'gunsmoke' | 'earth';

interface P {
  x: number; y: number; z: number;
  vx: number; vy: number; vz: number;
  age: number; life: number;
  s0: number; s1: number;
  c0: Color; c1: Color; a0: number; a1: number;
  g: number; drag: number;
  rot: number; vr: number;
}

function puffTexture(soft: boolean): CanvasTexture {
  const S = 128;
  const c = document.createElement('canvas');
  c.width = c.height = S;
  const ctx = c.getContext('2d')!;
  if (soft) {
    const g = ctx.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S / 2);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(0.35, 'rgba(255,255,255,0.55)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, S, S);
  } else {
    // Billowy smoke: overlapping soft blobs.
    let seed = 7;
    const r = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    for (let i = 0; i < 22; i++) {
      const a = r() * Math.PI * 2;
      const d = r() * S * 0.22;
      const x = S / 2 + Math.cos(a) * d;
      const y = S / 2 + Math.sin(a) * d;
      const rad = S * (0.14 + r() * 0.16);
      const g = ctx.createRadialGradient(x, y, 0, x, y, rad);
      g.addColorStop(0, 'rgba(255,255,255,0.35)');
      g.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, S, S);
    }
  }
  const t = new CanvasTexture(c);
  return t;
}

const VERT = `
attribute vec3 iPos;
attribute vec4 iCol;
attribute vec2 iSR;
varying vec2 vUv;
varying vec4 vCol;
void main() {
  vUv = uv;
  vCol = iCol;
  vec3 right = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
  vec3 up = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
  float c = cos(iSR.y), s = sin(iSR.y);
  vec2 q = vec2(position.x * c - position.y * s, position.x * s + position.y * c) * iSR.x;
  vec3 wp = iPos + right * q.x + up * q.y;
  gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.0);
  // A little nearer the eye, so the ground does not cut puffs off in a straight line.
  gl_Position.z -= 0.0016 * gl_Position.w;
}`;
const FRAG = `
uniform sampler2D map;
varying vec2 vUv;
varying vec4 vCol;
void main() {
  vec4 t = texture2D(map, vUv);
  gl_FragColor = vec4(vCol.rgb * t.rgb, vCol.a * t.a);
  if (gl_FragColor.a < 0.004) discard;
}`;

class Pool {
  list: P[] = [];
  mesh: Mesh;
  private pos: InstancedBufferAttribute;
  private col: InstancedBufferAttribute;
  private sr: InstancedBufferAttribute;
  private geo: InstancedBufferGeometry;
  constructor(private cap: number, blending: Blending, soft: boolean) {
    const base = new PlaneGeometry(1, 1);
    this.geo = new InstancedBufferGeometry();
    this.geo.index = base.index;
    this.geo.setAttribute('position', base.getAttribute('position'));
    this.geo.setAttribute('uv', base.getAttribute('uv'));
    this.pos = new InstancedBufferAttribute(new Float32Array(cap * 3), 3).setUsage(DynamicDrawUsage);
    this.col = new InstancedBufferAttribute(new Float32Array(cap * 4), 4).setUsage(DynamicDrawUsage);
    this.sr = new InstancedBufferAttribute(new Float32Array(cap * 2), 2).setUsage(DynamicDrawUsage);
    this.geo.setAttribute('iPos', this.pos);
    this.geo.setAttribute('iCol', this.col);
    this.geo.setAttribute('iSR', this.sr);
    this.geo.instanceCount = 0;
    const mat = new ShaderMaterial({
      uniforms: { map: { value: puffTexture(soft) } },
      vertexShader: VERT,
      fragmentShader: FRAG,
      transparent: true,
      depthWrite: false,
      blending,
    });
    this.mesh = new Mesh(this.geo, mat);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = blending === AdditiveBlending ? 6 : 5;
  }
  add(p: P): void {
    if (this.list.length >= this.cap) this.list.shift();
    this.list.push(p);
  }
  update(dt: number): void {
    const keep: P[] = [];
    const c = new Color();
    let n = 0;
    for (const p of this.list) {
      p.age += dt;
      if (p.age >= p.life) continue;
      keep.push(p);
      const k = p.age / p.life;
      p.vy -= p.g * dt;
      const d = Math.max(0, 1 - p.drag * dt);
      p.vx *= d; p.vy *= d; p.vz *= d;
      p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
      if (p.y < 0 && p.g > 0) { p.y = 0; p.vy *= -0.3; p.vx *= 0.5; p.vz *= 0.5; }
      p.rot += p.vr * dt;
      c.copy(p.c0).lerp(p.c1, k);
      const fadeIn = Math.min(1, p.age / Math.min(0.15, p.life * 0.2));
      const a = (p.a0 + (p.a1 - p.a0) * k) * fadeIn;
      this.pos.setXYZ(n, p.x, p.y, p.z);
      this.col.setXYZW(n, c.r, c.g, c.b, a);
      this.sr.setXY(n, p.s0 + (p.s1 - p.s0) * Math.sqrt(k), p.rot);
      n++;
    }
    this.list = keep;
    this.geo.instanceCount = n;
    this.pos.needsUpdate = this.col.needsUpdate = this.sr.needsUpdate = true;
  }
}

/** One thing in the air: from, to, progress 0..1, height of the arc above the straight line, and what it is. */
export interface Projectile {
  x0: number; y0: number; h0: number;
  x1: number; y1: number; h1: number;
  t: number; arc: number;
  style: ShotStyle;
  /** Progress when it was last drawn, and who fired it. */
  was: number;
  kind: EntityKind;
  era: number;
}

/** A hot splinter or tongue of flame that draws itself as a streak. */
interface Ember {
  x: number; y: number; z: number;
  vx: number; vy: number; vz: number;
  age: number; life: number;
  /** Length as seconds of flight, or (tongues) in tiles along v, which then does not move it. */
  len: number;
  w: number;
  c: Color;
  still: boolean;
}

/** A solid lump of earth or masonry thrown up by a blast. */
interface Chunk {
  x: number; y: number; z: number;
  vx: number; vy: number; vz: number;
  ground: number; size: number; age: number; life: number; spin: number;
}
const CHUNKS = 260;
const EMBERS = 900;
const BEAM = new Color('#4fc8ff');
const HOT = new Color('#ff9a30').multiplyScalar(1.5);
const TONGUE = new Color('#ffb648').multiplyScalar(1.5);

/** A coloured part of a small projectile model. */
function tint(g: BufferGeometry, color: string): BufferGeometry {
  const c = new Color(color);
  const n = g.getAttribute('position').count;
  const a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) a.set([c.r, c.g, c.b], i * 3);
  g.setAttribute('color', new BufferAttribute(a, 3));
  return g.index ? g.toNonIndexed() : g;
}

/** Shaft, iron head and pale fletching; the tip points along +X at the origin. */
function arrowGeometry(): BufferGeometry {
  return mergeGeometries([
    tint(new BoxGeometry(0.36, 0.014, 0.014).translate(-0.22, 0, 0), '#7a5c3a'),
    tint(new ConeGeometry(0.018, 0.06, 4).rotateZ(-Math.PI / 2).translate(-0.02, 0, 0), '#b8bcc0'),
    tint(new BoxGeometry(0.08, 0.042, 0.004).translate(-0.35, 0, 0), '#c9b892'),
    tint(new BoxGeometry(0.08, 0.004, 0.042).translate(-0.35, 0, 0), '#c9b892'),
  ])!;
}

/** Pale tube, red nose and tail fins. */
function rocketGeometry(): BufferGeometry {
  return mergeGeometries([
    tint(new CylinderGeometry(0.035, 0.035, 0.24, 8).rotateZ(Math.PI / 2), '#d8d6cc'),
    tint(new ConeGeometry(0.035, 0.09, 8).rotateZ(-Math.PI / 2).translate(0.165, 0, 0), '#a8392a'),
    tint(new BoxGeometry(0.07, 0.13, 0.008).translate(-0.1, 0, 0), '#6a6c6a'),
    tint(new BoxGeometry(0.07, 0.008, 0.13).translate(-0.1, 0, 0), '#6a6c6a'),
  ])!;
}

/** Seconds a spent arrow stands in the ground, and how many are kept. */
const STUCK_LIFE = 9;
const STUCK_MAX = 160;

const rnd = (a: number, b: number) => a + Math.random() * (b - a);

export class Effects3D {
  readonly root = new Group();
  private alpha = new Pool(5000, NormalBlending, false);
  private glow = new Pool(3000, AdditiveBlending, true);
  private lights: Array<{ l: PointLight; t: number; life: number; power: number }> = [];
  // Projectiles.
  private arrows: InstancedMesh;
  private rockets: InstancedMesh;
  private stones: InstancedMesh;
  /** Spent arrows standing in the ground. */
  private stuck: Array<{ m: Matrix4; age: number; x: number; y: number; z: number; burning: boolean }> = [];
  private balls: InstancedMesh;
  private tracers: InstancedMesh;
  private beams: InstancedMesh;
  private chunkMesh: InstancedMesh;
  private streaks = new Streaks(5000);
  private marks = new GroundMarks(120);
  private embers: Ember[] = [];
  private chunks: Chunk[] = [];
  private trailColors = new Map<Trail, Color>();
  /** Heavy blows since the renderer last looked: where, and how hard. It shakes the view a little. */
  jolts: Array<{ x: number; z: number; power: number }> = [];
  private rays: InstancedMesh;

  constructor() {
    this.root.add(this.alpha.mesh, this.glow.mesh, this.streaks.mesh, this.marks.mesh);
    for (let i = 0; i < 4; i++) {
      const l = new PointLight('#ff9a4a', 0, 6, 2);
      this.root.add(l);
      this.lights.push({ l, t: 0, life: 0, power: 0 });
    }
    this.arrows = new InstancedMesh(arrowGeometry(), new MeshStandardMaterial({ vertexColors: true, roughness: 0.8 }), 400 + STUCK_MAX);
    this.rockets = new InstancedMesh(rocketGeometry(), new MeshStandardMaterial({ vertexColors: true, roughness: 0.6 }), 200);
    this.stones = new InstancedMesh(new IcosahedronGeometry(0.06, 0), new MeshStandardMaterial({ color: '#8d877c', roughness: 0.95, flatShading: true }), 200);
    this.balls = new InstancedMesh(new SphereGeometry(0.05, 8, 6), new MeshStandardMaterial({ color: '#3a3a3a', roughness: 0.6, metalness: 0.4 }), 200);
    this.tracers = new InstancedMesh(new BoxGeometry(0.34, 0.03, 0.03), new MeshBasicMaterial({ color: '#ffd890', blending: AdditiveBlending, transparent: true, depthWrite: false }), 400);
    this.beams = new InstancedMesh(new BoxGeometry(1, 0.025, 0.025), new MeshBasicMaterial({ color: '#8fe6ff', blending: AdditiveBlending, transparent: true, depthWrite: false }), 100);
    // Gathered sunlight: a broad golden shaft.
    this.rays = new InstancedMesh(new CylinderGeometry(0.035, 0.07, 1, 8, 1, true).rotateZ(Math.PI / 2), new MeshBasicMaterial({ color: '#ffd46a', blending: AdditiveBlending, transparent: true, opacity: 0.85, depthWrite: false }), 60);
    this.chunkMesh = new InstancedMesh(new IcosahedronGeometry(0.5, 0), new MeshStandardMaterial({ color: '#6b5a45', roughness: 1, flatShading: true }), CHUNKS);
    for (const m of [this.arrows, this.rockets, this.stones, this.balls, this.tracers, this.beams, this.rays, this.chunkMesh]) {
      m.instanceMatrix.setUsage(DynamicDrawUsage);
      m.count = 0;
      m.frustumCulled = false;
      m.castShadow = m === this.balls || m === this.stones || m === this.rockets || m === this.chunkMesh;
      this.root.add(m);
    }
  }

  private add(pool: Pool, x: number, y: number, z: number, o: Partial<P> & { c0: Color; c1?: Color }): void {
    pool.add({
      x, y, z, vx: 0, vy: 0, vz: 0, age: 0, life: 1, s0: 0.2, s1: 0.4, a0: 1, a1: 0, g: 0, drag: 0, rot: Math.random() * 6.28, vr: rnd(-0.6, 0.6),
      ...o, c1: o.c1 ?? o.c0,
    });
  }

  emit(kind: PKind, x: number, y: number, z: number, n = 1, scale = 1): void {
    for (let i = 0; i < n; i++) {
      switch (kind) {
        case 'smoke':
          this.add(this.alpha, x + rnd(-0.04, 0.04), y, z + rnd(-0.04, 0.04), { vx: rnd(0.02, 0.08), vy: rnd(0.25, 0.4), vz: rnd(-0.02, 0.04), life: rnd(3.5, 5.5), s0: 0.12 * scale, s1: 0.7 * scale, c0: new Color('#d8d4cc'), c1: new Color('#9a9890'), a0: 0.55, a1: 0, drag: 0.15 });
          break;
        case 'blacksmoke':
          this.add(this.alpha, x + rnd(-0.1, 0.1), y, z + rnd(-0.1, 0.1), { vx: rnd(0.04, 0.12), vy: rnd(0.4, 0.7), vz: rnd(-0.03, 0.06), life: rnd(3, 4.5), s0: 0.25 * scale, s1: 1.3 * scale, c0: new Color('#2a2622'), c1: new Color('#57534e'), a0: 0.75, a1: 0, drag: 0.2 });
          break;
        case 'steam':
          this.add(this.alpha, x, y, z, { vy: rnd(0.3, 0.5), vx: rnd(-0.05, 0.05), life: rnd(1.5, 2.5), s0: 0.1 * scale, s1: 0.5 * scale, c0: new Color('#ffffff'), a0: 0.35, a1: 0 });
          break;
        case 'fire':
          this.add(this.glow, x + rnd(-0.08, 0.08) * scale, y, z + rnd(-0.08, 0.08) * scale, { vy: rnd(0.4, 0.9), vx: rnd(-0.05, 0.05), life: rnd(0.4, 0.8), s0: 0.22 * scale, s1: 0.05 * scale, c0: new Color('#ffcf6a'), c1: new Color('#c4300a'), a0: 0.95, a1: 0.0, drag: 0.5 });
          break;
        case 'spark':
          this.add(this.glow, x, y, z, { vx: rnd(-1.5, 1.5) * scale, vy: rnd(0.6, 2.2) * scale, vz: rnd(-1.5, 1.5) * scale, g: 4, life: rnd(0.3, 0.8), s0: 0.04, s1: 0.015, c0: new Color('#fff1b0'), c1: new Color('#ff6a10'), a0: 1, a1: 0.2, drag: 1 });
          break;
        case 'muzzle':
          this.add(this.glow, x, y, z, { life: 0.11, s0: 0.34 * scale, s1: 0.16 * scale, c0: new Color('#fff0b0'), a0: 1, a1: 0 });
          break;
        case 'flash':
          this.add(this.glow, x, y, z, { life: 0.22, s0: 0.7 * scale, s1: 1.7 * scale, c0: new Color('#fff4d0'), c1: new Color('#ff7a20'), a0: 0.9, a1: 0 });
          break;
        case 'dust':
          this.add(this.alpha, x + rnd(-0.1, 0.1) * scale, y + 0.03, z + rnd(-0.1, 0.1) * scale, { vx: rnd(-0.3, 0.3) * scale, vy: rnd(0.05, 0.25), vz: rnd(-0.3, 0.3) * scale, life: rnd(1, 2.2), s0: 0.15 * scale, s1: 0.75 * scale, c0: new Color('#b5a585'), c1: new Color('#a39478'), a0: 0.45, a1: 0, drag: 1.5 });
          break;
        case 'debris':
          this.add(this.alpha, x, y, z, { vx: rnd(-1.6, 1.6) * scale, vy: rnd(1, 3) * scale, vz: rnd(-1.6, 1.6) * scale, g: 6, life: rnd(0.8, 1.4), s0: 0.06 * scale, s1: 0.05 * scale, c0: new Color('#3a3128'), a0: 1, a1: 0.8, drag: 0.3, vr: rnd(-8, 8) });
          break;
        case 'gunsmoke':
          // Thick pale powder smoke that swells fast and then hangs.
          this.add(this.alpha, x + rnd(-0.05, 0.05) * scale, y + rnd(-0.03, 0.05) * scale, z + rnd(-0.05, 0.05) * scale, { vx: rnd(-0.1, 0.14), vy: rnd(0.08, 0.3), vz: rnd(-0.1, 0.1), life: rnd(1.1, 2.1), s0: rnd(0.14, 0.24) * scale, s1: rnd(0.6, 0.95) * scale, c0: new Color('#f1ece0'), c1: new Color('#b4b0a6'), a0: 0.8, a1: 0, drag: 0.6 });
          break;
        case 'earth':
          // A dark fountain of soil: up fast, then falling back.
          this.add(this.alpha, x + rnd(-0.12, 0.12) * scale, y + 0.05, z + rnd(-0.12, 0.12) * scale, { vx: rnd(-0.7, 0.7) * scale, vy: rnd(1.2, 3.1) * Math.sqrt(scale), vz: rnd(-0.7, 0.7) * scale, g: 4.5, life: rnd(0.6, 1.2), s0: 0.2 * scale, s1: 0.6 * scale, c0: new Color('#5d4a34'), c1: new Color('#94805f'), a0: 0.9, a1: 0, drag: 0.9 });
          break;
        case 'plasma':
          this.add(this.glow, x + rnd(-0.08, 0.08) * scale, y, z + rnd(-0.08, 0.08) * scale, { vy: rnd(0.2, 0.6), vx: rnd(-0.1, 0.1), life: rnd(0.3, 0.6), s0: 0.2 * scale, s1: 0.04 * scale, c0: new Color('#aef6ff'), c1: new Color('#2a6af0'), a0: 0.9, a1: 0, drag: 0.5 });
          break;
        case 'promote': {
          // A ring of gold sparks rising round the feet.
          const a = (i / n) * Math.PI * 2;
          this.add(this.glow, x + Math.cos(a) * 0.3, y, z + Math.sin(a) * 0.3, { vy: rnd(0.5, 1), life: rnd(0.8, 1.3), s0: 0.09, s1: 0.02, c0: new Color('#ffe9a0'), c1: new Color('#e09a20'), a0: 1, a1: 0 });
          break;
        }
        case 'heal':
          this.add(this.glow, x + rnd(-0.15, 0.15), y + rnd(0, 0.3), z + rnd(-0.15, 0.15), { vy: rnd(0.3, 0.6), life: rnd(0.6, 1), s0: 0.08, s1: 0.02, c0: new Color('#9dff9a'), c1: new Color('#3fbf5a'), a0: 0.9, a1: 0 });
          break;
      }
    }
  }

  /** A full explosion: flash, fireball, flying embers, clods of earth, a shock ring, a burnt patch and a rolling column of smoke. */
  explode(x: number, z: number, scale = 1, y = 0, wet = false): void {
    const root = Math.sqrt(scale);
    this.emit('flash', x, y + 0.3 * scale, z, 1, scale);
    this.emit('fire', x, y + 0.15, z, Math.round(6 + 8 * scale), 0.7 + scale * 1.5);
    this.sparks(x, y + 0.25, z, Math.round(18 * root), 1.1 * root);
    // Separate billows, not one ball: some low and wide, some riding up on the heat.
    for (let i = 0, n = Math.round(4 + 6 * scale); i < n; i++) this.emit('blacksmoke', x + rnd(-0.4, 0.4) * root, y + rnd(0.15, 0.8) * root, z + rnd(-0.4, 0.4) * root, 1, rnd(0.35, 0.75) * root);
    for (let i = 0; i < 7 * root; i++) this.emit('fire', x + rnd(-0.35, 0.35) * root, y + rnd(0.1, 0.6) * root, z + rnd(-0.35, 0.35) * root, 1, rnd(1.8, 3.2) * root);
    this.ground(x, z, scale, y, wet);
    if (!wet) this.marks.add(false, x, y, z, 0.95 * root, 14);
    this.light(x, y + 0.8 * scale, z, 0.4, 13 * scale);
  }

  /** What a heavy blow does to the ground: a ring of driven dust, a fountain of soil and lumps; on water a white column. */
  ground(x: number, z: number, scale: number, y: number, wet = false): void {
    const root = Math.sqrt(scale);
    if (scale >= 0.6) this.marks.add(true, x, y, z, 1.35 * root, 0.3);
    if (wet) for (let k = 0; k < 4; k++) this.emit('steam', x, y + 0.1 + k * 0.24 * root, z, 4, (1.3 - k * 0.2) * root);
    else {
      this.emit('earth', x, y, z, Math.round(9 * scale) + 3, root);
      for (let i = 0; i < 7 * scale; i++) this.emit('dust', x + rnd(-0.5, 0.5) * root, y, z + rnd(-0.5, 0.5) * root, 1, rnd(0.6, 1.3) * root);
      this.lumps(x, y, z, Math.round(9 * root), root);
    }
    if (scale >= 0.7) this.jolts.push({ x, z, power: scale });
  }

  /** Hot splinters that streak out and fall. */
  sparks(x: number, y: number, z: number, n: number, speed: number): void {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const v = rnd(1.2, 3.6) * speed;
      this.ember({ x, y, z, vx: Math.cos(a) * v, vy: rnd(1, 3.8) * speed, vz: Math.sin(a) * v, life: rnd(0.25, 0.7), len: 0.07, w: 0.05, c: HOT, still: false });
    }
  }

  /** The flash at a muzzle: a tongue of flame along the barrel (toward dx, dz), side jets on big guns, and powder smoke. */
  gunfire(x: number, y: number, z: number, dx: number, dz: number, scale: number, smoke: number): void {
    const len = Math.hypot(dx, dz) || 1;
    const [ux, uz] = [dx / len, dz / len];
    this.emit('muzzle', x, y, z, 1, scale);
    const tongue = (vx: number, vz: number, l: number, w: number) => this.ember({ x, y, z, vx, vy: 0, vz, life: 0.11, len: l, w, c: TONGUE, still: true });
    tongue(ux, uz, 0.6 * scale, 0.2 * scale);
    if (scale >= 1) {
      tongue(ux * 0.6 - uz, uz * 0.6 + ux, 0.28 * scale, 0.13 * scale);
      tongue(ux * 0.6 + uz, uz * 0.6 - ux, 0.28 * scale, 0.13 * scale);
    }
    for (let i = 0; i < smoke; i++) this.emit('gunsmoke', x + ux * i * 0.11 * scale, y, z + uz * i * 0.11 * scale, 1, scale * 0.7);
  }

  private ember(e: Omit<Ember, 'age'>): void {
    if (this.embers.length >= EMBERS) return;
    this.embers.push({ ...e, age: 0 });
  }

  /** Solid clods that tumble out of a blast and lie a moment where they fall. */
  private lumps(x: number, y: number, z: number, n: number, scale: number): void {
    for (let i = 0; i < n && this.chunks.length < CHUNKS; i++) {
      const a = Math.random() * Math.PI * 2;
      const v = rnd(0.4, 1.7) * scale;
      this.chunks.push({ x, y: y + 0.1, z, vx: Math.cos(a) * v, vy: rnd(1.6, 3.6) * Math.sqrt(scale), vz: Math.sin(a) * v, ground: y, size: rnd(0.07, 0.19) * scale, age: 0, life: rnd(1.3, 2.4), spin: rnd(4, 14) });
    }
  }

  private updateBits(dt: number): void {
    this.embers = this.embers.filter((e) => (e.age += dt) < e.life);
    for (const e of this.embers) {
      const k = 1 - e.age / e.life;
      if (e.still) {
        const l = e.len * (0.6 + 0.4 * k);
        // The flame is broad at the muzzle and runs out to a point.
        this.streaks.add(e.x + e.vx * l, e.y, e.z + e.vz * l, 0, 0.5 * k, e.x, e.y, e.z, e.w, Math.min(1, k * 1.6), e.c, 1);
        continue;
      }
      e.vy -= 6 * dt;
      e.x += e.vx * dt; e.y += e.vy * dt; e.z += e.vz * dt;
      this.streaks.add(e.x - e.vx * e.len, e.y - e.vy * e.len, e.z - e.vz * e.len, 0, 0, e.x, e.y, e.z, e.w, k, e.c, 1);
    }
    let n = 0;
    this.chunks = this.chunks.filter((c) => (c.age += dt) < c.life);
    for (const c of this.chunks) {
      if (c.y > c.ground || c.vy > 0) {
        c.vy -= 8 * dt;
        c.x += c.vx * dt; c.y += c.vy * dt; c.z += c.vz * dt;
        if (c.y <= c.ground) {
          c.y = c.ground;
          c.vy = c.vy < -1 ? -c.vy * 0.3 : 0;
          c.vx *= 0.5; c.vz *= 0.5; c.spin *= 0.5;
        }
      }
      const k = c.size * Math.min(1, (c.life - c.age) * 3);
      this.q.setFromAxisAngle(this.dir.set(c.vz, 0.2, -c.vx).normalize(), c.spin * Math.min(c.age, 1));
      this.chunkMesh.setMatrixAt(n++, this.m.compose(this.v.set(c.x, c.y, c.z), this.q, this.sc.set(k, k * 0.8, k * 1.1)));
    }
    this.chunkMesh.count = n;
    if (n) this.chunkMesh.instanceMatrix.needsUpdate = true;
  }

  /** Borrow a pooled point light for a short flash or a fire's glow. */
  light(x: number, y: number, z: number, life: number, power: number): void {
    const slot = this.lights.reduce((a, b) => (a.life - a.t < b.life - b.t ? a : b));
    slot.l.position.set(x, y, z);
    slot.t = 0;
    slot.life = life;
    slot.power = power;
  }

  /** Move everything on and show it, with the streaks added since the last call. */
  update(dt: number): void {
    this.alpha.update(dt);
    this.glow.update(dt);
    this.marks.update(dt);
    this.updateBits(dt);
    this.streaks.flush();
    for (const a of this.stuck) {
      a.age += dt;
      if (a.burning && a.age < 2.5 && Math.random() < dt * 14) this.emit('fire', a.x, a.y, a.z, 1, 0.5 * (1 - a.age / 3));
    }
    this.stuck = this.stuck.filter((a) => a.age < STUCK_LIFE);
    for (const s of this.lights) {
      s.t += dt;
      const k = Math.max(0, 1 - s.t / Math.max(0.01, s.life));
      s.l.intensity = s.power * k * (0.85 + Math.random() * 0.3);
    }
  }

  private m = new Matrix4();
  private q = new Quaternion();
  private v = new Vector3();
  private sc = new Vector3(1, 1, 1);
  private dir = new Vector3();
  private X = new Vector3(1, 0, 0);

  /** Leave a spent arrow (or a heavy bolt) standing in the ground at (x, z), leaning back the way it came. */
  stick(fromX: number, fromZ: number, x: number, ground: number, z: number, heavy: boolean, burning = false): void {
    const len = Math.hypot(x - fromX, z - fromZ) || 1;
    this.dir.set((x - fromX) / len + rnd(-0.2, 0.2), -rnd(0.8, 1.3), (z - fromZ) / len + rnd(-0.2, 0.2)).normalize();
    this.q.setFromUnitVectors(this.X, this.dir);
    if (heavy) this.sc.set(1.9, 3, 3);
    else this.sc.set(1.25, 1.7, 1.7);
    this.v.set(x + rnd(-0.28, 0.28), ground - 0.03, z + rnd(-0.28, 0.28));
    this.stuck.push({ m: new Matrix4().compose(this.v, this.q, this.sc), age: 0, x: this.v.x, y: ground + 0.25, z: this.v.z, burning });
    if (this.stuck.length > STUCK_MAX) this.stuck.shift();
  }

  /** A streak through these points of a path, brightest at the head (`at(0)`), gone at the tail (`at(1)`). */
  trail(look: Trail, at: (k: number, out: Vector3) => Vector3, strength = 1): void {
    let c = this.trailColors.get(look);
    if (!c) this.trailColors.set(look, (c = new Color(look.color).multiplyScalar(1 + look.glow * 0.5)));
    const a = at(0, new Vector3());
    const b = new Vector3();
    for (let i = 0; i < look.parts; i++) {
      const k0 = 1 - i / look.parts;
      const k1 = 1 - (i + 1) / look.parts;
      at(1 - k1, b);
      const w = (k: number) => look.width * (0.25 + 0.75 * k);
      this.streaks.add(b.x, b.y, b.z, w(k1), look.alpha * strength * k1, a.x, a.y, a.z, w(k0), look.alpha * strength * k0, c, look.glow);
      a.copy(b);
    }
  }

  /** Draw this frame's projectiles. */
  projectiles(list: Projectile[]): void {
    let na = 0, nb = 0, nt = 0, nbeam = 0, nray = 0, nr = 0, ns = 0;
    for (const a of this.stuck) this.arrows.setMatrixAt(na++, a.m);
    const maxArrows = 400 + STUCK_MAX;
    // A true parabola: what goes up comes down as steeply.
    const pos = (s: Projectile, t: number, out: Vector3) =>
      out.set(s.x0 + (s.x1 - s.x0) * t, s.h0 + (s.h1 - s.h0) * t + 4 * t * (1 - t) * s.arc, s.y0 + (s.y1 - s.y0) * t);
    const p0 = new Vector3();
    const p1 = new Vector3();
    for (const s of list) {
      if (s.style === 'beam' || s.style === 'sunbeam') {
        const ray = s.style === 'sunbeam';
        if (ray ? nray >= 60 : nbeam >= 100) continue;
        p0.set(s.x0, s.h0, s.y0);
        p1.set(s.x1, s.h1, s.y1);
        const len = p0.distanceTo(p1);
        this.dir.subVectors(p1, p0).normalize();
        this.q.setFromUnitVectors(this.X, this.dir);
        this.v.addVectors(p0, p1).multiplyScalar(0.5);
        if (ray) {
          // It swells, holds and dies away; sparks dance where it burns.
          const k = Math.min(1, s.t * 6) * Math.min(1, (1 - s.t) * 3);
          this.sc.set(len, k, k);
          this.rays.setMatrixAt(nray++, this.m.compose(this.v, this.q, this.sc));
          if (Math.random() < 0.4) this.emit('spark', p1.x, p1.y, p1.z, 1, 0.35);
          continue;
        }
        this.streaks.add(p0.x, p0.y, p0.z, 0.2 * (1 - s.t), 0.8, p1.x, p1.y, p1.z, 0.26 * (1 - s.t), 0.9, BEAM, 1);
        this.sc.set(len, 1 - s.t, 1 - s.t);
        this.beams.setMatrixAt(nbeam++, this.m.compose(this.v, this.q, this.sc));
        continue;
      }
      // Bombs start level with the plane and fall ever faster.
      const path = (t: number, out: Vector3) => {
        pos(s, t, out);
        if (s.style === 'bomb') out.y = s.h0 + (s.h1 - s.h0) * t * t;
        return out;
      };
      path(s.t, p0);
      path(Math.min(1, s.t + 0.02), p1);
      const look = shotLook(s.style, s.kind, s.era);
      const { big, burning } = look;
      const dist = Math.max(0.5, Math.hypot(s.x1 - s.x0, s.y1 - s.y0));
      const trail = look.trail;
      if (trail) this.trail(trail, (k, out) => path(Math.max(0, s.t - (k * trail.len) / dist), out));
      /** Leave something every `gap` tiles along the way it came since the last frame. */
      const shed = (gap: number, puff: (x: number, y: number, z: number) => void) => {
        const n = Math.min(12, puffsBetween(s.was, s.t, dist, gap));
        for (let i = 0; i < n; i++) {
          path(s.was + ((s.t - s.was) * (i + 1)) / n, this.v);
          puff(this.v.x, this.v.y, this.v.z);
        }
      };
      this.dir.subVectors(p1, p0);
      if (this.dir.lengthSq() < 1e-8) this.dir.set(1, 0, 0);
      this.dir.normalize();
      this.q.setFromUnitVectors(this.X, this.dir);
      this.sc.set(1.35, 2.1, 2.1);
      if (s.style === 'bolt') {
        // A spear-sized bolt.
        this.sc.set(2.2, 4.2, 4.2);
        if (na < maxArrows) this.arrows.setMatrixAt(na++, this.m.compose(p0, this.q, this.sc));
      } else if (s.style === 'arrow') {
        if (na < maxArrows) this.arrows.setMatrixAt(na++, this.m.compose(p0, this.q, this.sc));
        if (burning) {
          shed(0.4, (x, y, z) => this.emit('blacksmoke', x, y, z, 1, 0.2));
        }
      } else if (s.style === 'bullet' || s.style === 'flak') {
        this.sc.set(1, 1, 1);
        if (nt < 400) this.tracers.setMatrixAt(nt++, this.m.compose(p0, this.q, this.sc));
      } else if (s.style === 'flame' || s.style === 'plasma') {
        // A rolling jet: puffs along the stream, widening as it goes.
        const kind = s.style === 'flame' ? 'fire' : 'plasma';
        for (let k = 0; k < 3; k++) {
          const t = Math.max(0, s.t - k * 0.1);
          pos(s, t, p1);
          this.emit(kind, p1.x, p1.y, p1.z, 2, 0.8 + t * 1.6);
        }
      } else if (s.style !== 'heal') {
        if (s.style === 'rocket') {
          this.sc.setScalar(big ? 1.9 : 1.4);
          if (nr < 200) this.rockets.setMatrixAt(nr++, this.m.compose(p0, this.q, this.sc));
        } else if (s.style === 'stone') {
          // Boulders tumble as they fly.
          const k = big ? 2.9 : 0.8;
          this.q.setFromAxisAngle(this.dir.set(-this.dir.z, 0.3, this.dir.x).normalize(), -s.t * 9);
          if (ns < 200) this.stones.setMatrixAt(ns++, this.m.compose(p0, this.q, this.sc.set(k, k, k)));
        } else {
          const k = s.style === 'bomb' ? 1.7 : s.style === 'greatshot' ? 2.8 : s.style === 'firepot' ? 1.9 : big ? 1.7 : 1.15;
          // Shells and bombs are longer than they are wide; the great gun throws a round ball.
          this.sc.set(k * (s.style === 'shell' || s.style === 'bomb' ? 2 : 1), k, k);
          if (nb < 200) this.balls.setMatrixAt(nb++, this.m.compose(p0, this.q, this.sc));
        }
        // What it leaves behind in the air.
        if (s.style === 'rocket') {
          shed(0.11, (x, y, z) => this.emit('gunsmoke', x, y, z, 1, big ? 0.75 : 0.5));
          shed(0.3, (x, y, z) => this.emit('fire', x, y, z, 1, 0.6));
        } else if (burning) {
          shed(0.16, (x, y, z) => this.emit('fire', x, y, z, 2, 1.5));
          shed(0.32, (x, y, z) => this.emit('blacksmoke', x, y, z, 1, 0.42));
        } else if (s.style === 'greatshot') shed(0.25, (x, y, z) => this.emit('gunsmoke', x, y, z, 1, 0.6));
        else if (s.style === 'shell') shed(big ? 0.4 : 0.7, (x, y, z) => this.emit('steam', x, y, z, 1, big ? 0.7 : 0.4));
        else if (s.style === 'stone' && big) shed(0.3, (x, y, z) => this.emit('dust', x, y, z, 1, 0.35));
      }
    }
    this.arrows.count = na;
    this.rockets.count = nr;
    this.stones.count = ns;
    this.balls.count = nb;
    this.tracers.count = nt;
    this.beams.count = nbeam;
    this.rays.count = nray;
    for (const m of [this.arrows, this.rockets, this.stones, this.balls, this.tracers, this.beams, this.rays]) m.instanceMatrix.needsUpdate = true;
  }
}


