import { Color, type Material, type Mesh, MeshStandardMaterial, type Object3D } from 'three';

/**
 * The light that makes a small figure stand out. At playing distance a person is about forty pixels
 * tall, so sun and sky alone leave a flat patch of colour. Every material of a figure gets a pale edge
 * on the sunny side, a dark edge on the other, and legs that sink into the shade of the ground.
 */
const FRAG = `{
  // View space: x right, y up, z toward the viewer.
  float edge = 1.0 - clamp(normal.z, 0.0, 1.0);
  float sunny = clamp(dot(normal, vec3(-0.62, 0.78, 0.1)), 0.0, 1.0);
  float away = clamp(dot(normal, vec3(0.75, -0.6, 0.0)) + 0.25, 0.0, 1.0);
  outgoingLight *= 1.0 - 0.6 * smoothstep(0.35, 0.95, edge) * away;
  outgoingLight *= mix(0.55, 1.0, vStand);
  outgoingLight += (diffuseColor.rgb * 0.9 + 0.1) * uRim * smoothstep(0.35, 0.9, edge) * sunny * vStand;
}
#include <opaque_fragment>`;

const rim = { value: new Color('#fff0d2') };
const lit = new WeakSet<Material>();

function light(m: MeshStandardMaterial): void {
  if (lit.has(m)) return;
  lit.add(m);
  const own = m.onBeforeCompile;
  const key = m.customProgramCacheKey();
  m.onBeforeCompile = (sh, gl) => {
    own.call(m, sh, gl);
    sh.uniforms.uRim = rim;
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying float vStand;')
      // Rigs stand on their own origin; what they wear or hold hangs clear of the ground.
      .replace('#include <project_vertex>', `#include <project_vertex>
#ifdef USE_SKINNING
  vStand = smoothstep(-0.05, 0.42, (modelMatrix * vec4(transformed, 1.0)).y - modelMatrix[3].y);
#else
  vStand = 1.0;
#endif`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vStand;\nuniform vec3 uRim;')
      .replace('#include <opaque_fragment>', FRAG);
  };
  m.customProgramCacheKey = () => `${key}|figure`;
  m.needsUpdate = true;
}

/** Light every part of a person or rider (see above). Materials are shared, so each is changed once. */
export function lightFigure(root: Object3D): void {
  root.traverse((o) => {
    const mesh = o as Mesh;
    if (!mesh.isMesh) return;
    for (const m of Array.isArray(mesh.material) ? mesh.material : [mesh.material]) if (m instanceof MeshStandardMaterial && m.name !== 'craft') light(m);
  });
}
