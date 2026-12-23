import { Box3, Mesh, NormalBlending, type Object3D, PlaneGeometry, ShaderMaterial, Vector2, Vector3 } from 'three';

/**
 * White water round a ship: a thin line of foam lapping the hull at rest; under way a bow wave,
 * foam streaming along the sides, a churned trail astern and the two spreading arms of the wake.
 * One flat sheet just above the sea, drawn in the shader; it turns with the ship (bow toward +X).
 */
export interface Wake {
  mesh: Mesh;
  /** `way` is the share of full speed, 0 to 1. */
  update(way: number, seconds: number): void;
}

const VERT = `varying vec2 vP;
void main() {
  vec4 w = modelMatrix * vec4(position, 1.0);
  vP = position.xz;
  gl_Position = projectionMatrix * viewMatrix * w;
}`;
const FRAG = `varying vec2 vP;
uniform vec2 uHull;
uniform float uWay, uTime, uSeed;
float h(vec2 p) { p = fract(p * vec2(123.34, 345.45)); p += dot(p, p + 34.345); return fract(p.x * p.y); }
float sq(float x) { return x * x; } // a negative number to a power is undefined on some graphics chips
float n(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }
void main() {
  float L = uHull.x, B = uHull.y;
  float side = abs(vP.y);
  // Along the hull: 0 at the bow, 1 at the stern, more astern.
  float a = (L - vP.x) / (2.0 * L);
  vec2 q = vec2(vP.x + uTime * (0.08 + uWay * 1.5), vP.y) + uSeed;
  float lace = n(q * vec2(9.0, 15.0)) * 0.55 + n(q * vec2(23.0, 31.0)) * 0.45;
  float wide = B * (a < 0.0 ? 0.0 : a < 0.35 ? pow(a / 0.35, 0.6) : a < 1.0 ? 1.0 - 0.25 * pow((a - 0.35) / 0.65, 3.0) : 0.75);
  float off = side - wide;
  // Foam line where the sea meets the plating.
  float end = smoothstep(-0.05, 0.02, a) * (1.0 - smoothstep(0.98, 1.05, a));
  float lap = exp(-sq(max(off, 0.0) / 0.035)) * end * (0.22 + 0.2 * sin(uTime * 1.3 + vP.x * 7.0 + uSeed));
  // Bow wave folding outward and running aft.
  float run = clamp(a, 0.0, 1.2);
  float bow = exp(-sq((off - run * 0.16) / (0.025 + run * 0.07))) * smoothstep(-0.03, 0.05, a) * exp(-run * 1.5);
  // Churned water astern.
  float back = max(a - 0.93, 0.0);
  float churn = smoothstep(0.0, 0.05, back) * exp(-back * 1.9) * exp(-sq(side / (B * 0.62 + back * 0.16)) * 1.6);
  // The arms of the wake.
  float arm = exp(-sq((side - B * 0.5 - max(a, 0.0) * L * 0.42) / (0.03 + max(a, 0.0) * 0.05))) * smoothstep(0.25, 0.6, a) * exp(-a * 0.95) * 0.55;
  float way = smoothstep(0.02, 0.9, uWay);
  float foam = lap * smoothstep(0.35, 0.65, lace) + way * (bow * smoothstep(0.18, 0.6, lace + bow * 0.35) * 1.1 + churn * smoothstep(0.25, 0.7, lace + churn * 0.35) + arm * smoothstep(0.35, 0.75, lace));
  float edge = 1.0 - smoothstep(0.85, 1.0, max((L - vP.x) / (L * 5.0), side / (L * 1.6)));
  float alpha = clamp(foam, 0.0, 0.88) * edge;
  if (alpha < 0.01) discard;
  gl_FragColor = vec4(vec3(0.62, 0.7, 0.72) * (0.8 + 0.35 * lace), alpha);
}`;

const sheets = new Map<string, PlaneGeometry>();

/** Foam for a hull `len` by `beam` tiles. */
export function makeWake(len: number, beam: number, seed: number): Wake {
  const L = len / 2;
  const key = len.toFixed(3);
  let g = sheets.get(key);
  if (!g) sheets.set(key, (g = new PlaneGeometry(len * 2.6, len * 1.6).rotateX(-Math.PI / 2).translate(-len * 0.75, 0, 0)));
  const m = new ShaderMaterial({
    vertexShader: VERT,
    fragmentShader: FRAG,
    transparent: true,
    depthWrite: false,
    blending: NormalBlending,
    uniforms: { uHull: { value: new Vector2(L, beam / 2) }, uWay: { value: 0 }, uTime: { value: 0 }, uSeed: { value: seed * 40 } },
  });
  const mesh = new Mesh(g, m);
  mesh.position.y = 0.04;
  mesh.renderOrder = 1.5;
  mesh.name = 'wake';
  let eased = 0;
  let clock = 0;
  return {
    mesh,
    update(way, s) {
      eased += (Math.min(1, way) - eased) * (1 - Math.exp(-s / 0.5));
      clock += s * (1 + eased * 0.5);
      m.uniforms.uWay.value = eased;
      m.uniforms.uTime.value = clock;
    },
  };
}

export interface Waterline {
  len: number;
  beam: number;
  /** How far the hull's middle lies ahead of the model's. */
  mid: number;
}

/** The hull of a ship model where it meets the sea (its y = 0), in the model's own units; oars and outreach don't count. */
export function waterline(model: Object3D): Waterline {
  const all = new Box3().setFromObject(model);
  const cut = new Box3();
  const p = new Vector3();
  model.updateMatrixWorld(true);
  const walk = (o: Object3D): void => {
    if (o.name === 'stroke') return;
    const g = (o as Mesh).isMesh ? (o as Mesh).geometry.attributes.position : undefined;
    if (g) for (let i = 0; i < g.count; i++) {
      p.fromBufferAttribute(g, i).applyMatrix4(o.matrixWorld);
      if (p.y > -0.75 && p.y < 0.6) cut.expandByPoint(p);
    }
    o.children.forEach(walk);
  };
  walk(model);
  if (cut.isEmpty()) cut.copy(all);
  return { len: cut.max.z - cut.min.z, beam: cut.max.x - cut.min.x, mid: (cut.max.z + cut.min.z - all.max.z - all.min.z) / 2 };
}
