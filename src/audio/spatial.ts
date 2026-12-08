import { HALF_H, HALF_W } from '../engine/iso';

/** The parts of the camera that positional audio needs (see render/camera.ts). */
export interface Listener {
  x: number;
  y: number;
  zoom: number;
  viewW: number;
  viewH: number;
}

export interface Placement {
  /** 0..1 loudness from distance to the view. */
  gain: number;
  /** -1 (left) .. 1 (right). */
  pan: number;
}

/**
 * Where a world point sits relative to the screen, as loudness and stereo pan.
 * Full volume anywhere on screen, then a smooth fade to silence one screen
 * width/height beyond the edge. Zooming far out makes the whole field a
 * little quieter, as if the listener rose with the camera.
 */
export function placeSound(wx: number, wy: number, cam: Listener): Placement {
  const sx = (wx - wy) * HALF_W;
  const sy = (wx + wy) * HALF_H;
  const halfW = Math.max(1, cam.viewW / 2);
  const halfH = Math.max(1, cam.viewH / 2);
  const dx = ((sx - cam.x) * cam.zoom) / halfW;
  const dy = ((sy - cam.y) * cam.zoom) / halfH;
  const d = Math.max(Math.abs(dx), Math.abs(dy));
  let gain = d <= 1 ? 1 - 0.15 * d : Math.max(0, 1 - (d - 1)) ** 2 * 0.85;
  gain *= 0.65 + 0.35 * Math.min(1, cam.zoom / 1.5);
  const pan = Math.max(-1, Math.min(1, dx)) * 0.7;
  return { gain, pan };
}
