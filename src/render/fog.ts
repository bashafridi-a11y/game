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
    for (let i = 0; i < w * h; i++) this.vals[i] = fog[i] === 2 ? 0 : fog[i] === 1 ? 0.5 : 1;
    const { width: W, height: H } = this.canvas;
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
        const o = (py * W + px) * 4;
        let a = 1;
        if (x >= -0.5 && y >= -0.5 && x < w + 0.5 && y < h + 0.5) a = this.sample(w, h, x, y);
        d[o] = 10;
        d[o + 1] = 8;
        d[o + 2] = 6;
        d[o + 3] = Math.round(a * 255);
      }
    }
    this.ctx!.putImageData(this.img!, 0, 0);
  }

  private sample(w: number, h: number, x: number, y: number): number {
    const u = Math.min(w - 1, Math.max(0, x - 0.5));
    const v = Math.min(h - 1, Math.max(0, y - 0.5));
    const i0 = Math.floor(u);
    const j0 = Math.floor(v);
    const i1 = Math.min(w - 1, i0 + 1);
    const j1 = Math.min(h - 1, j0 + 1);
    const fx = u - i0;
    const fy = v - j0;
    const a = this.vals[j0 * w + i0];
    const b = this.vals[j0 * w + i1];
    const c = this.vals[j1 * w + i0];
    const e = this.vals[j1 * w + i1];
    return a + (b - a) * fx + (c - a) * fy + (a - b - c + e) * fx * fy;
  }

  draw(b: CanvasRenderingContext2D, left: number, top: number, bw: number, bh: number): void {
    if (!this.canvas) return;
    b.imageSmoothingEnabled = true;
    b.drawImage(this.canvas, (left + this.offsetX) / SCALE, top / SCALE, bw / SCALE, bh / SCALE, 0, 0, bw, bh);
    b.imageSmoothingEnabled = false;
  }
}
