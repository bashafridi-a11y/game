import { GreaterDepth, type Mesh, type Object3D, ShaderMaterial, SkinnedMesh, Color, Mesh as MeshImpl } from 'three';
import { SHAPE, castOnly } from './stitch';
import { ResourceKind, idx, inBounds, type TileMap } from '../engine/map';

/**
 * Units hidden by trees or buildings show through them as a shape in their owner's colour: solid at
 * the rim, a fine screen of dots inside.
 *
 * Each mesh of the unit gets a twin drawn after the scenery and before the units themselves, only
 * where the scenery is nearer to the camera. The units then draw over their own twins, so a unit in
 * the open looks as it always did. A figure sewn together (stitch.ts) already has one mesh of its whole
 * shape, which casts its shadow; that serves as the twin. The twin exists and draws only while something could hide the unit.
 */

/** Draw order among opaque things: scenery 0, twins, then units. */
const TWIN_ORDER = 1;
const UNIT_ORDER = 2;
/** How much nearer (tiles) the scenery must be, so grass around the feet does not count. */
const CLEARANCE = 0.45;
/** Depth range of the world camera (see `makeCamera`), tiles. */
const DEPTH_RANGE = 599;
/** How many tiles in front of a unit a tree or a building can still cover it. */
const TREE_REACH = 3;
const BUILDING_REACH = 4;

const mats = new Map<string, ShaderMaterial>();

function twinMaterial(color: string): ShaderMaterial {
  let m = mats.get(color);
  if (m) return m;
  m = new ShaderMaterial({
    uniforms: { uColor: { value: new Color(color).multiplyScalar(0.8) } },
    vertexShader: `
      #include <common>
      #include <skinning_pars_vertex>
      varying vec3 vN;
      void main() {
        #include <beginnormal_vertex>
        #include <skinbase_vertex>
        #include <skinnormal_vertex>
        #include <defaultnormal_vertex>
        vN = transformedNormal;
        #include <begin_vertex>
        #include <skinning_vertex>
        #include <project_vertex>
        gl_Position.z -= ${((2 * CLEARANCE) / DEPTH_RANGE).toFixed(6)};
      }`,
    fragmentShader: `
      uniform vec3 uColor;
      varying vec3 vN;
      void main() {
        float rim = 1.0 - abs(normalize(vN).z);
        if (rim < 0.55 && mod(floor(gl_FragCoord.x) + floor(gl_FragCoord.y), 2.0) > 0.5) discard;
        gl_FragColor = vec4(uColor, 1.0);
      }`,
    depthFunc: GreaterDepth,
    depthWrite: false,
    fog: false,
    toneMapped: false,
  });
  mats.set(color, m);
  return m;
}

/** Could a tree or building between the camera and (x, y) hide a unit standing there? */
export function behindCover(m: TileMap, x: number, y: number): boolean {
  const tx = Math.floor(x);
  const ty = Math.floor(y);
  for (let k = 0; k <= BUILDING_REACH; k++)
    for (const [dx, dy] of [[k, k], [k + 1, k], [k, k + 1]]) {
      if (!inBounds(m, tx + dx, ty + dy)) continue;
      const i = idx(m, tx + dx, ty + dy);
      if (m.occupant[i] !== 0 || (k <= TREE_REACH && m.resource[i] === ResourceKind.Tree)) return true;
    }
  return false;
}

/** The see-through twins of one unit. */
export class Xray {
  private twins: Mesh[] | null = null;
  private shape: Mesh | null = null;
  private on = false;

  constructor(private unit: Object3D, private color: string) {
    unit.traverse((o) => {
      if (!(o as Mesh).isMesh) return;
      o.renderOrder = o.name === SHAPE ? TWIN_ORDER : UNIT_ORDER;
      if (o.name === SHAPE) this.shape = o as Mesh;
    });
  }

  show(on: boolean): void {
    if (on === this.on) return;
    this.on = on;
    if (on && !this.twins) this.twins = this.build();
    for (const t of this.twins ?? []) t.visible = on;
    if (this.shape) this.shape.material = on ? twinMaterial(this.color) : castOnly;
  }

  private build(): Mesh[] {
    const src: Mesh[] = [];
    this.unit.traverse((o) => {
      if ((o as Mesh).isMesh && o.name !== 'ink' && o.name !== SHAPE && !o.userData.shaped) src.push(o as Mesh);
    });
    const mat = twinMaterial(this.color);
    return src.map((o) => {
      let twin: Mesh;
      if ((o as SkinnedMesh).isSkinnedMesh) {
        const s = o as SkinnedMesh;
        const t = new SkinnedMesh(s.geometry, mat);
        t.bindMode = s.bindMode;
        t.bind(s.skeleton, s.bindMatrix);
        twin = t;
      } else twin = new MeshImpl(o.geometry, mat);
      twin.renderOrder = TWIN_ORDER;
      twin.frustumCulled = o.frustumCulled;
      o.add(twin); // moves, bends and hides with its original
      return twin;
    });
  }
}
