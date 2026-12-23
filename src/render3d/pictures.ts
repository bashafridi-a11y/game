import { Box3, Group, HalfFloatType, Vector3, WebGLRenderTarget, type DirectionalLight, type Mesh, type Object3D, type OrthographicCamera, type Scene, type SkinnedMesh, type WebGLRenderer } from 'three';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import type { EntityKind } from '../entities/types';
import { KINDS } from '../entities/types';
import type { Assets } from './assets';
import { PITCH, makeCamera } from './camera3d';
import { teamOf } from './catalog';
import { isFort, makeFort } from './fort3d';
import { makeModelBuilding, makeModelUnit } from './models3d';

/** Room left round the model, as a share of the picture. */
const MARGIN = 1.08;
const DIST = 60;

/**
 * Still pictures of units and buildings for the windows: the very models of
 * the game, taken in the game's own scene and light (everything else hidden
 * for the shot), so the shaders already compiled for the world are used again.
 */
export class PictureBooth {
  private camera: OrthographicCamera = makeCamera();
  private raw: WebGLRenderTarget | null = null;
  private out: WebGLRenderTarget | null = null;
  private grade = new OutputPass();

  constructor(private gl: WebGLRenderer, private scene: Scene, private sun: DirectionalLight, private assets: Assets) {}

  /** The picture on a clear background, or null when the models are not there (yet). */
  take(kind: EntityKind, era: number, faction: string, color: string, w: number, h: number): HTMLCanvasElement | null {
    if (!this.assets.done) return null;
    const model = this.model(kind, era, faction, color);
    if (!model) return null;
    const { gl, scene, sun } = this;
    const stage = new Group();
    stage.position.copy(sun.target.position);
    stage.add(model);

    const hidden = scene.children.filter((o) => o.visible && !(o as { isLight?: boolean }).isLight && o !== sun.target && !hasLight(o));
    // Groups that hold lights stay (the number of lights is part of every shader); only their shapes go.
    const muted: Object3D[] = [];
    for (const o of scene.children)
      if (o.visible && !hidden.includes(o)) o.traverse((x) => {
        if (((x as Mesh).isMesh || (x as { isPoints?: boolean }).isPoints || (x as { isSprite?: boolean }).isSprite) && x.visible) muted.push(x);
      });
    for (const o of [...hidden, ...muted]) o.visible = false;
    const background = scene.background;
    const alpha = gl.getClearAlpha();
    const target = gl.getRenderTarget();
    scene.background = null;
    scene.add(stage);
    stage.updateMatrixWorld(true);
    this.aim(stage, w / h);
    const cam = sun.shadow.camera;
    const reach = KINDS[kind].size * 1.6 + 1;
    cam.left = cam.bottom = -reach;
    cam.right = cam.top = reach;
    cam.updateProjectionMatrix();
    try {
      this.size(w, h);
      gl.setClearAlpha(0);
      // The first shot shows how much of the frame the model really fills; the second closes in on it.
      this.closeIn(this.shoot(w, h), w, h);
      return toCanvas(this.shoot(w, h), w, h);
    } finally {
      scene.remove(stage);
      scene.background = background;
      gl.setClearAlpha(alpha);
      gl.setRenderTarget(target);
      for (const o of [...hidden, ...muted]) o.visible = true;
      // Only the picture is kept. Shapes shared with the world are sent again when next drawn.
      stage.traverse((o) => {
        (o as Mesh).geometry?.dispose();
        (o as SkinnedMesh).skeleton?.dispose();
      });
    }
  }

  private model(kind: EntityKind, era: number, faction: string, color: string): Object3D | null {
    const def = KINDS[kind];
    if (isFort(kind)) return makeFort(kind, era, teamOf(color), kind === 'wall' || kind === 'gate' ? 0b00010001 : 0, 0).root;
    if (def.isBuilding) {
      const b = makeModelBuilding(this.assets, kind, era, def.size, teamOf(color), 0, faction);
      if (b?.scaffold) b.scaffold.visible = false;
      return b?.root ?? null;
    }
    const u = makeModelUnit(this.assets, kind, era, faction, color);
    u?.update('idle', 0.4, 'none');
    return u?.root ?? null;
  }

  /** Look at the model from the game's own angle, as close as it fits. */
  private aim(o: Object3D, aspect: number): void {
    const c = this.camera;
    const box = new Box3();
    o.traverseVisible((x) => {
      if ((x as Mesh).isMesh) box.expandByObject(x, false);
    });
    const mid = box.getCenter(new Vector3());
    c.position.copy(mid).add(new Vector3(Math.cos(PITCH) * Math.SQRT1_2, Math.sin(PITCH), Math.cos(PITCH) * Math.SQRT1_2).multiplyScalar(DIST));
    c.lookAt(mid);
    c.updateMatrixWorld();
    let x = 0.05;
    let y0 = Infinity;
    let y1 = -Infinity;
    const p = new Vector3();
    for (let i = 0; i < 8; i++) {
      p.set(i & 1 ? box.max.x : box.min.x, i & 2 ? box.max.y : box.min.y, i & 4 ? box.max.z : box.min.z).applyMatrix4(c.matrixWorldInverse);
      x = Math.max(x, Math.abs(p.x));
      y0 = Math.min(y0, p.y);
      y1 = Math.max(y1, p.y);
    }
    const half = Math.max((y1 - y0) / 2, x / aspect) * MARGIN;
    const cy = (y0 + y1) / 2;
    c.left = -half * aspect;
    c.right = half * aspect;
    c.top = cy + half;
    c.bottom = cy - half;
    c.near = 1;
    c.far = DIST * 2;
    c.updateProjectionMatrix();
  }

  private size(w: number, h: number): void {
    if (this.raw?.width === w && this.raw.height === h) return;
    this.raw?.dispose();
    this.out?.dispose();
    this.raw = new WebGLRenderTarget(w, h, { type: HalfFloatType, samples: 4 });
    this.out = new WebGLRenderTarget(w, h, { depthBuffer: false });
  }

  /** One shot; pixel rows run from the bottom up. */
  private shoot(w: number, h: number): Uint8Array {
    const { gl } = this;
    gl.setRenderTarget(this.raw);
    gl.clear();
    gl.render(this.scene, this.camera);
    this.grade.renderToScreen = false;
    this.grade.render(gl, this.out!, this.raw!, 0, false);
    const px = new Uint8Array(w * h * 4);
    gl.readRenderTargetPixels(this.out!, 0, 0, w, h, px);
    return px;
  }

  /** Narrow the view to the part of the picture that is not empty, keeping its proportions. */
  private closeIn(px: Uint8Array, w: number, h: number): void {
    let x0 = w;
    let x1 = -1;
    let y0 = h;
    let y1 = -1;
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++)
        if (px[(y * w + x) * 4 + 3] > 40) {
          x0 = Math.min(x0, x);
          x1 = Math.max(x1, x);
          y0 = Math.min(y0, y);
          y1 = Math.max(y1, y);
        }
    if (x1 < 0) return;
    const c = this.camera;
    const sx = (c.right - c.left) / w;
    const sy = (c.top - c.bottom) / h;
    const cx = c.left + ((x0 + x1 + 1) / 2) * sx;
    const cy = c.bottom + ((y0 + y1 + 1) / 2) * sy;
    const half = Math.max(((y1 - y0 + 1) / 2) * sy, (((x1 - x0 + 1) / 2) * sx * h) / w) * MARGIN;
    c.left = cx - (half * w) / h;
    c.right = cx + (half * w) / h;
    c.top = cy + half;
    c.bottom = cy - half;
    c.updateProjectionMatrix();
  }
}

function toCanvas(px: Uint8Array, w: number, h: number): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const g = c.getContext('2d')!;
  const img = g.createImageData(w, h);
  for (let y = 0; y < h; y++) img.data.set(px.subarray((h - 1 - y) * w * 4, (h - y) * w * 4), y * w * 4);
  g.putImageData(img, 0, 0);
  return c;
}

function hasLight(o: Object3D): boolean {
  let yes = false;
  o.traverse((x) => {
    if ((x as { isLight?: boolean }).isLight) yes = true;
  });
  return yes;
}
