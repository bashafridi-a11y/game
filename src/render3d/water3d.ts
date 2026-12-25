import { type IUniform, Mesh, MeshPhysicalMaterial, PlaneGeometry } from 'three';

/** How far into the baked water field (`uSplat2.r`) the water's edge lies. */
const SHORELINE = 0.36;

/**
 * Lakes, rivers and the sea: clear green shallows over the bed, darkening to deep blue, small waves
 * that catch the sun, foam lapping at the shore and streaming over fords, and a rim of ice in the snow.
 */
export function makeWater(w: number, h: number, pad: number, shared: Record<string, IUniform>): { mesh: Mesh; tick: (seconds: number) => void } {
  const uTime = { value: 0 };
  const mat = new MeshPhysicalMaterial({ color: '#2f7f9a', roughness: 0.2, metalness: 0, transparent: true, depthWrite: false, envMapIntensity: 1, specularIntensity: 1, ior: 1.33 });
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, shared, { uTime });
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vWXZ;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvWXZ = (modelMatrix * vec4(transformed, 1.0)).xz;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vWXZ;\nuniform sampler2D uSplat2, uSplat3, uNoise;\nuniform vec2 uMapSize, uWindow;\nuniform float uTime;\nfloat gFoam, gIce;')
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
vec2 suv = clamp(vWXZ, vec2(0.0625), uMapSize - 0.0625) / uWindow;
vec4 s2 = texture2D(uSplat2, suv);
float cold = texture2D(uSplat3, suv).r;
vec4 na = texture2D(uNoise, vWXZ * 0.13 + vec2(uTime * 0.006, 0.0));
vec4 nb = texture2D(uNoise, vWXZ * 0.41 - vec2(uTime * 0.012, uTime * 0.009));
vec4 nc = texture2D(uNoise, vWXZ * 0.23);
// The edge breathes in and out as small waves run up the sand.
float edge = ${SHORELINE} + (nc.r - 0.5) * 0.07 + sin(uTime * 0.8 + nc.g * 14.0) * 0.007;
float into = s2.r - edge;
if (into < 0.0) discard;
// Fords stay shallow all the way over.
float ford = smoothstep(0.25, 0.5, into) * (1.0 - smoothstep(0.05, 0.4, s2.g));
float shallow = max(1.0 - smoothstep(0.02, 0.6, into), ford);
float deep = s2.g * s2.g;
vec3 c = mix(vec3(0.018, 0.092, 0.115), vec3(0.055, 0.2, 0.19), shallow);
c = mix(c, vec3(0.01, 0.055, 0.094), deep);
// Broad patches of darker and lighter water, and pale crests where small waves meet.
c *= 0.62 + 0.8 * na.g;
c += vec3(0.03, 0.065, 0.07) * smoothstep(0.55, 0.72, nb.r * 0.55 + nc.g * 0.45) * (0.4 + 0.6 * na.r);
float a = mix(mix(0.9, 0.34, shallow), 0.97, deep) * smoothstep(0.0, 0.012, into);
// Foam: a lace line at the edge, and thinner lines rolling in behind it.
float lace = smoothstep(0.42, 0.66, nb.r * 0.6 + nb.g * 0.4 + (na.r - 0.5) * 0.35);
float roll = smoothstep(0.86, 1.0, sin(into * 58.0 + uTime * 0.9 + nc.r * 7.0));
gFoam = exp(-into * into / 0.0009) * (0.45 + 0.55 * lace);
gFoam = max(gFoam, roll * lace * (1.0 - smoothstep(0.04, 0.24, into)) * 0.6);
// Fords and narrows: broken water over the stones.
gFoam = max(gFoam, ford * smoothstep(0.56, 0.7, nb.g * 0.45 + nc.g * 0.55) * 0.5);
gFoam *= 1.0 - cold;
c = mix(c, vec3(0.62, 0.7, 0.7), gFoam);
a = max(a, gFoam * 0.92);
// Ice shelves along frozen shores, breaking into floes.
float shelf = cold * (0.2 + (na.g - 0.5) * 0.35 + (nc.g - 0.5) * 0.12);
float seam = abs(texture2D(uNoise, vWXZ * 0.055 + 0.4).r - 0.5);
float crack = smoothstep(0.004, 0.014, seam);
gIce = cold * (1.0 - smoothstep(shelf - 0.01, shelf + 0.01, into)) * mix(0.3, 1.0, crack);
// Milky and snow-dusted by the bank, thin and dark toward open water.
c = mix(c, mix(vec3(0.12, 0.24, 0.32), vec3(0.4, 0.47, 0.54), smoothstep(0.16, 0.0, into - (nc.r - 0.5) * 0.14)), gIce);
a = mix(a, 0.94, gIce);
vec2 off = max(max(-vWXZ, vWXZ - uMapSize), 0.0);
c *= mix(1.0, 0.16, smoothstep(0.0, 6.0, max(off.x, off.y)));
diffuseColor = vec4(c, a);`,
      )
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(mix(roughnessFactor, 0.8, gFoam), 0.38, gIce);')
      .replace(
        '#include <normal_fragment_maps>',
        `#include <normal_fragment_maps>
{
  // Two sheets of small waves crossing each other over a slow swell.
  vec2 s = texture2D(uNoise, vWXZ * 0.21 + vec2(uTime * 0.021, uTime * 0.013)).ba + texture2D(uNoise, vec2(-vWXZ.y, vWXZ.x) * 0.34 + vec2(uTime * 0.027, -uTime * 0.018)).ba - 1.0;
  s += (texture2D(uNoise, vWXZ * 0.05 - uTime * 0.004).ba - 0.5) * 0.7;
  vec3 nW = normalize(vec3(s.x, 0.0, s.y) * mix(0.3, 0.03, gIce) + vec3(0.0, 1.0, 0.0));
  normal = normalize((viewMatrix * vec4(nW, 0.0)).xyz);
}`,
      );
  };
  const mesh = new Mesh(new PlaneGeometry(w + pad * 2, h + pad * 2).rotateX(-Math.PI / 2), mat);
  mesh.position.set(w / 2, 0.035, h / 2);
  mesh.renderOrder = 1;
  return { mesh, tick: (s) => (uTime.value = s) };
}
