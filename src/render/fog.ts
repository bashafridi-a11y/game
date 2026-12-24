import { HALF_H, HALF_W, TILE_H, TILE_W } from '../engine/iso';
import type { TileMap } from '../engine/map';
import { makeCanvas } from './sprites';

/** The part of the picture on screen, in zoom-1 screen pixels. */
export interface FogView {
  left: number;
  top: number;
  width: number;
  height: number;
}
/** Fog pixels kept fresh past each edge of the view, so a pan does not show old fog. */
const MARGIN = 24;

/** Low-res scale: one fog pixel covers SCALE x SCALE screen pixels. */
const SCALE = 8;

/**
 * Soft fog of war. The per-tile fog states are interpolated into a small alpha
 * map (unexplored = opaque, explored = dim, visible = clear) which is scaled
 * up with smoothing, so fog edges fade instead of stepping tile by tile.
 */
export class SoftFog {
  private canvas: HTMLCanvasElement | null = null;
  private ctx: CanvasRenderingContext2D | null = null;
  private img: ImageData | null = null;
  private offsetX = 0;
  private last = -1e9;
  /** Fog pixels brought up to date last time: [x0, y0, x1, y1). */
  private fresh = [0, 0, 0, 0];
  private vals = new Float32Array(0);
  /** Per fog pixel: the first of the four tiles it blends (-1 = off the map), and how far toward the next ones. */
  private cells: Int32Array | null = null;
  private mix: Float32Array | null = null;

  /** Only the fog in `view` is worked out: a large map holds many screens of it. `lift` (optional): screen px the ground is raised at a world point, so fog sits on plateaus. */
  update(m: TileMap, fog: Uint8Array, time: number, view: FogView, lift?: (x: number, y: number) => number): void {
    const x0 = Math.floor((view.left + this.offsetX) / SCALE);
    const y0 = Math.floor(view.top / SCALE);
    const x1 = Math.ceil((view.left + view.width + this.offsetX) / SCALE);
    const y1 = Math.ceil((view.top + view.height) / SCALE);
    const f = this.fresh;
    const clip = (v: number, max: number) => Math.max(0, Math.min(max, v));
    if (this.canvas) {
      const { width: W, height: H } = this.canvas;
      const covered = clip(x0, W) >= f[0] && clip(y0, H) >= f[1] && clip(x1, W) <= f[2] && clip(y1, H) <= f[3];
      if (covered && time - this.last < 120) return;
    }
    this.last = time;
    const w = m.width;
    const h = m.height;
    if (!this.canvas) {
      const W = Math.ceil(((w + h) * HALF_W) / SCALE);
      const H = Math.ceil(((w + h) * HALF_H) / SCALE);
      [this.canvas, this.ctx] = makeCanvas(W, H);
      this.img = this.ctx.createImageData(W, H);
      this.offsetX = h * HALF_W;
      this.vals = new Float32Array(w * h);
    }
    if (!this.cells) {
      this.project(w, h, lift);
      return this.update(m, fog, time + 1000, view, lift); // now that the offset is known
    }
    const vals = this.vals;
    for (let i = 0; i < w * h; i++) vals[i] = fog[i] === 2 ? 0 : fog[i] === 1 ? 0.5 : 1;
    const d = this.img!.data;
    const cells = this.cells!;
    const mix = this.mix!;
    const { width: W, height: H } = this.canvas;
    this.fresh = [clip(x0 - MARGIN, W), clip(y0 - MARGIN, H), clip(x1 + MARGIN, W), clip(y1 + MARGIN, H)];
    const [fx0, fy0, fx1, fy1] = this.fresh;
    if (fx1 <= fx0 || fy1 <= fy0) return;
    for (let py = fy0; py < fy1; py++) for (let p = py * W + fx0, o = p * 4 + 3, end = py * W + fx1; p < end; p++, o += 4) {
      const i = cells[p];
      if (i < 0) continue; // off the map: stays opaque
      const fx = mix[p * 2];
      const fy = mix[p * 2 + 1];
      const r = fx > 0 ? 1 : 0;
      const u = fy > 0 ? w : 0;
      const a = vals[i];
      const b = vals[i + r];
      const c = vals[i + u];
      d[o] = Math.round((a + (b - a) * fx + (c - a) * fy + (a - b - c + vals[i + u + r]) * fx * fy) * 255);
    }
    this.ctx!.putImageData(this.img!, 0, 0, fx0, fy0, fx1 - fx0, fy1 - fy0);
  }

  /** Work out once which tiles each fog pixel blends (the ground does not move). */
  private project(w: number, h: number, lift?: (x: number, y: number) => number): void {
    const { width: W, height: H } = this.canvas!;
    const cells = (this.cells = new Int32Array(W * H).fill(-1));
    const mix = (this.mix = new Float32Array(W * H * 2));
    const d = this.img!.data;
    for (let py = 0; py < H; py++) {
      for (let px = 0; px < W; px++) {
        const sx = px * SCALE + SCALE / 2 - this.offsetX;
        const sy = py * SCALE + SCALE / 2;
        let x = sy / TILE_H + sx / TILE_W;
        let y = sy / TILE_H - sx / TILE_W;
        if (lift && x >= 0 && y >= 0 && x < w && y < h) {
          for (let k = 0; k < 2; k++) {
            const ly = sy + lift(x, y);
            x = ly / TILE_H + sx / TILE_W;
            y = ly / TILE_H - sx / TILE_W;
          }
        }
        const p = py * W + px;
        d.set([10, 8, 6, 255], p * 4);
        if (x < -0.5 || y < -0.5 || x >= w + 0.5 || y >= h + 0.5) continue;
        const u = Math.min(w - 1, Math.max(0, x - 0.5));
        const v = Math.min(h - 1, Math.max(0, y - 0.5));
        cells[p] = Math.floor(v) * w + Math.floor(u);
        mix[p * 2] = u - Math.floor(u);
        mix[p * 2 + 1] = v - Math.floor(v);
      }
    }
  }

  draw(b: CanvasRenderingContext2D, left: number, top: number, bw: number, bh: number): void {
    if (!this.canvas) return;
    b.imageSmoothingEnabled = true;
    b.drawImage(this.canvas, (left + this.offsetX) / SCALE, top / SCALE, bw / SCALE, bh / SCALE, 0, 0, bw, bh);
    b.imageSmoothingEnabled = false;
  }
}
