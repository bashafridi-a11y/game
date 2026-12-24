import {
  CustomBlending, DoubleSide, DynamicDrawUsage, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, OneFactor, OneMinusSrcAlphaFactor, PlaneGeometry, ShaderMaterial, type Color,
} from 'three';

/**
 * Two GPU-instanced helpers for weapon fire: `Streaks` draws glowing or dusty
 * lines that taper to a tail (tracers, trails behind arrows and rockets, tongues
 * of muzzle flame, flying embers), and `GroundMarks` lays shock rings and burnt
 * patches on the ground. Both are refilled by effects3d.ts.
 */
const ATTR = (geo: InstancedBufferGeometry, name: string, cap: number, size: number): InstancedBufferAttribute => {
  const a = new InstancedBufferAttribute(new Float32Array(cap * size), size).setUsage(DynamicDrawUsage);
  geo.setAttribute(name, a);
  return a;
};

function quads(): InstancedBufferGeometry {
  const base = new PlaneGeometry(1, 1);
  const geo = new InstancedBufferGeometry();
  geo.index = base.index;
  geo.setAttribute('position', base.getAttribute('position'));
  geo.instanceCount = 0;
  return geo;
}

/** Send only the filled part of a buffer to the GPU. */
function send(a: InstancedBufferAttribute, n: number): void {
  a.clearUpdateRanges();
  a.addUpdateRange(0, n * a.itemSize);
  a.needsUpdate = true;
}

const PREMULTIPLIED = { transparent: true, depthWrite: false, side: DoubleSide, blending: CustomBlending, blendSrc: OneFactor, blendDst: OneMinusSrcAlphaFactor } as const;

export class Streaks {
  readonly mesh: Mesh;
  private geo = quads();
  private a: InstancedBufferAttribute;
  private b: InstancedBufferAttribute;
  private col: InstancedBufferAttribute;
  private fade: InstancedBufferAttribute;
  private n = 0;

  constructor(private cap: number) {
    this.a = ATTR(this.geo, 'iA', cap, 4);
    this.b = ATTR(this.geo, 'iB', cap, 4);
    this.col = ATTR(this.geo, 'iCol', cap, 3);
    this.fade = ATTR(this.geo, 'iFade', cap, 3);
    this.mesh = new Mesh(this.geo, new ShaderMaterial({
      ...PREMULTIPLIED,
      vertexShader: `
attribute vec4 iA; // tail: position, width
attribute vec4 iB; // head: position, width
attribute vec3 iCol;
attribute vec3 iFade; // strength at the tail, at the head, and glow (1 = light, 0 = dust)
varying float vSide;
varying float vA;
varying float vGlow;
varying vec3 vCol;
void main() {
  float k = position.x + 0.5;
  vSide = position.y * 2.0;
  vA = mix(iFade.x, iFade.y, k);
  vGlow = iFade.z;
  vCol = iCol;
  vec3 toEye = vec3(viewMatrix[0][2], viewMatrix[1][2], viewMatrix[2][2]);
  vec3 side = cross(iB.xyz - iA.xyz, toEye);
  float len = length(side);
  side = len > 1e-5 ? side / len : vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
  vec3 wp = mix(iA.xyz, iB.xyz, k) + side * position.y * mix(iA.w, iB.w, k);
  gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.0);
}`,
      // Light has a white-hot core; dust keeps a darker edge so it shows on sand and snow too.
      fragmentShader: `
varying float vSide;
varying float vA;
varying float vGlow;
varying vec3 vCol;
void main() {
  float d = 1.0 - abs(vSide);
  float a = vA * smoothstep(0.0, 0.7, d);
  if (a < 0.004) discard;
  vec3 lit = mix(vCol, vec3(1.6, 1.5, 1.25), smoothstep(0.62, 1.0, d) * 0.65);
  vec3 dust = vCol * mix(0.35, 1.0, smoothstep(0.15, 0.6, d));
  gl_FragColor = vec4(mix(dust, lit, vGlow) * a, a * (1.0 - vGlow * 0.75));
}`,
    }));
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 7;
  }

  /** One tapering piece, from its tail (x0..) to its head (x1..). */
  add(x0: number, y0: number, z0: number, w0: number, a0: number, x1: number, y1: number, z1: number, w1: number, a1: number, c: Color, glow: number): void {
    if (this.n >= this.cap) return;
    const i = this.n++;
    this.a.setXYZW(i, x0, y0, z0, w0);
    this.b.setXYZW(i, x1, y1, z1, w1);
    this.col.setXYZ(i, c.r, c.g, c.b);
    this.fade.setXYZ(i, a0, a1, glow);
  }

  /** Show what was added since the last flush. */
  flush(): void {
    this.geo.instanceCount = this.n;
    if (this.n) for (const a of [this.a, this.b, this.col, this.fade]) send(a, this.n);
    this.n = 0;
  }
}

interface Mark {
  x: number; y: number; z: number;
  r: number;
  age: number; life: number;
  ring: boolean;
}

export class GroundMarks {
  readonly mesh: Mesh;
  private geo = quads();
  private at: InstancedBufferAttribute;
  private look: InstancedBufferAttribute;
  private list: Mark[] = [];

  constructor(private cap: number) {
    this.at = ATTR(this.geo, 'iAt', cap, 4);
    this.look = ATTR(this.geo, 'iLook', cap, 3);
    this.mesh = new Mesh(this.geo, new ShaderMaterial({
      ...PREMULTIPLIED,
      polygonOffset: true,
      polygonOffsetFactor: -4,
      polygonOffsetUnits: -4,
      vertexShader: `
attribute vec4 iAt; // position, radius
attribute vec3 iLook; // 1 = shock ring, strength, seed
varying vec2 vP;
varying vec3 vLook;
void main() {
  vP = position.xy * 2.0;
  vLook = iLook;
  gl_Position = projectionMatrix * viewMatrix * vec4(iAt.xyz + vec3(vP.x, 0.0, vP.y) * iAt.w, 1.0);
}`,
      fragmentShader: `
varying vec2 vP;
varying vec3 vLook;
void main() {
  float d = length(vP);
  float ang = atan(vP.y, vP.x);
  if (vLook.x > 0.5) {
    float a = smoothstep(0.4, 0.85, d) * (1.0 - smoothstep(0.85, 1.0, d)) * vLook.y;
    if (a < 0.004) discard;
    gl_FragColor = vec4(vec3(1.0, 0.86, 0.62) * a, a * 0.35);
  } else {
    // A burnt patch with a ragged edge and rays of thrown soot.
    float edge = 0.76 + 0.13 * sin(ang * 5.0 + vLook.z) + 0.1 * sin(ang * 11.0 + vLook.z * 2.7);
    float a = (1.0 - smoothstep(edge * 0.3, edge, d)) * vLook.y;
    if (a < 0.004) discard;
    gl_FragColor = vec4(vec3(0.02, 0.016, 0.012) * a, a);
  }
}`,
    }));
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 1;
  }

  add(ring: boolean, x: number, y: number, z: number, r: number, life: number): void {
    if (this.list.length >= this.cap) this.list.shift();
    this.list.push({ x, y: y + 0.04, z, r, age: 0, life, ring });
  }

  update(dt: number): void {
    if (!this.list.length && !this.geo.instanceCount) return;
    let n = 0;
    this.list = this.list.filter((m) => (m.age += dt) < m.life);
    for (const m of this.list) {
      const k = m.age / m.life;
      this.at.setXYZW(n, m.x, m.y, m.z, m.ring ? m.r * (0.15 + 0.85 * (1 - (1 - k) ** 3)) : m.r);
      this.look.setXYZ(n, m.ring ? 1 : 0, m.ring ? 0.42 * (1 - k) ** 1.5 : 0.8 * Math.min(1, m.age * 8) * Math.min(1, (1 - k) * 2.5), m.x * 7 + m.z * 3);
      n++;
    }
    this.geo.instanceCount = n;
    if (n) for (const a of [this.at, this.look]) send(a, n);
  }
}
