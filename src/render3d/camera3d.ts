import { OrthographicCamera, Vector3 } from 'three';
import { HALF_W, screenToWorld } from '../engine/iso';

/**
 * 3D camera that reproduces the 2D isometric projection exactly, so the
 * existing camera, input, picking and minimap code keep working unchanged.
 *
 * World mapping: three.js X = tile x, Z = tile y, Y = height (1 unit = 1 tile).
 * A dimetric view (yaw 45 deg, pitch 30 deg) shows a tile as a 2:1 diamond:
 *   screenX = (x - z) * 32,  screenY = (x + z) * 16 - y * HEIGHT_PX
 */
export const PX_PER_UNIT = HALF_W / Math.SQRT1_2; // 45.25 px per world unit on the ground diagonal
export const PITCH = Math.PI / 6;
export const HEIGHT_PX = PX_PER_UNIT * Math.cos(PITCH); // screen px per unit of height

const DIST = 200;
const BACK = new Vector3(Math.cos(PITCH) * Math.SQRT1_2, Math.sin(PITCH), Math.cos(PITCH) * Math.SQRT1_2);

/** Zoom-1 screen position of a 3D world point (x, height, z). */
export function project(x: number, h: number, z: number): { x: number; y: number } {
  return { x: (x - z) * HALF_W, y: (x + z) * (HALF_W / 2) - h * HEIGHT_PX };
}

export function makeCamera(): OrthographicCamera {
  const c = new OrthographicCamera(-1, 1, 1, -1, 1, DIST * 2 + 200);
  c.up.set(0, 1, 0);
  return c;
}

/** Point the camera at the zoom-1 screen centre (camX, camY) with the given zoom and view size (CSS px). */
export function aimCamera(c: OrthographicCamera, camX: number, camY: number, zoom: number, viewW: number, viewH: number): Vector3 {
  const g = screenToWorld(camX, camY);
  const target = new Vector3(g.x, 0, g.y);
  c.position.copy(target).addScaledVector(BACK, DIST);
  c.lookAt(target);
  const hw = viewW / (2 * zoom * PX_PER_UNIT);
  const hh = viewH / (2 * zoom * PX_PER_UNIT);
  c.left = -hw;
  c.right = hw;
  c.top = hh;
  c.bottom = -hh;
  c.updateProjectionMatrix();
  c.updateMatrixWorld();
  return target;
}
