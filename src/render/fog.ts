import { HALF_H, HALF_W, TILE_H, TILE_W } from '../engine/iso';
import type { TileMap } from '../engine/map';
import { makeCanvas } from './sprites';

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
  private vals = new Float32Array(0);
  /** Per fog pixel: the first of the four tiles it blends (-1 = off the map), and how far toward the next ones. */
  private cells: Int32Array | null = null;
  private mix: Float32Array | null = null;

  /** `lift` (optional): screen px the ground is raised at a world point, so fog sits on plateaus. */
  update(m: TileMap, fog: Uint8Array, time: number, lift?: (x: number, y: number) => number): void {
    if (time - this.last < 120 && this.canvas) return;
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
    if (!this.cells) this.project(w, h, lift);
    const vals = this.vals;
    for (let i = 0; i < w * h; i++) vals[i] = fog[i] === 2 ? 0 : fog[i] === 1 ? 0.5 : 1;
    const d = this.img!.data;
    const cells = this.cells!;
    const mix = this.mix!;
    for (let p = 0, o = 3; p < cells.length; p++, o += 4) {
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
    this.ctx!.putImageData(this.img!, 0, 0);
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
