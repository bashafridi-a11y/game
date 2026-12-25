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

/** Side in fog pixels of the blocks the land is projected in. */
const BLOCK = 64;
/** Projected blocks kept: several screens of them. */
const KEEP = 700;
/** How dark a tile is, by its fog state. */
const DARK = [1, 0.5, 0];

/** Which tiles the fog pixels of one block blend. The ground does not move, so this is worked out once. */
interface Block {
  /** Per pixel: the first of the four tiles it blends (-1 = off the map). */
  cells: Int32Array;
  /** And how far toward the next ones, across and down. */
  mix: Float32Array;
}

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
  /** Fog pixels the canvas holds: [x0, y0, x1, y1). */
  private fresh = [0, 0, 0, 0];
  private blocks = new Map<number, Block>();

  /** Only the fog in `view` is worked out: a large map holds many screens of it. `lift` (optional): screen px the ground is raised at a world point, so fog sits on plateaus. */
  update(m: TileMap, fog: Uint8Array, time: number, view: FogView, lift?: (x: number, y: number) => number): void {
    const w = m.width;
    const h = m.height;
    this.offsetX = h * HALF_W;
    const W = Math.ceil(((w + h) * HALF_W) / SCALE);
    const H = Math.ceil(((w + h) * HALF_H) / SCALE);
    const x0 = Math.floor((view.left + this.offsetX) / SCALE);
    const y0 = Math.floor(view.top / SCALE);
    const x1 = Math.ceil((view.left + view.width + this.offsetX) / SCALE);
    const y1 = Math.ceil((view.top + view.height) / SCALE);
    const f = this.fresh;
    const clip = (v: number, max: number) => Math.max(0, Math.min(max, v));
    const covered = this.canvas && clip(x0, W) >= f[0] && clip(y0, H) >= f[1] && clip(x1, W) <= f[2] && clip(y1, H) <= f[3];
    if (covered && time - this.last < 120) return;
    this.last = time;
    this.fresh = [clip(x0 - MARGIN, W), clip(y0 - MARGIN, H), clip(x1 + MARGIN, W), clip(y1 + MARGIN, H)];
    const [fx0, fy0, fx1, fy1] = this.fresh;
    if (fx1 <= fx0 || fy1 <= fy0) return;
    const [cw, ch] = [fx1 - fx0, fy1 - fy0];
    if (!this.canvas || this.canvas.width < cw || this.canvas.height < ch) {
      const [bw, bh] = [Math.max(cw, this.canvas?.width ?? 0), Math.max(ch, this.canvas?.height ?? 0)];
      [this.canvas, this.ctx] = makeCanvas(bw, bh);
      this.img = this.ctx.createImageData(bw, bh);
      const d = this.img.data;
      for (let o = 0; o < d.length; o += 4) d.set([10, 8, 6, 255], o);
    }
    const d = this.img!.data;
    const stride = this.canvas.width;
    if (this.blocks.size > KEEP) this.blocks.clear();
    for (let by = Math.floor(fy0 / BLOCK); by * BLOCK < fy1; by++)
      for (let bx = Math.floor(fx0 / BLOCK); bx * BLOCK < fx1; bx++) {
        const key = by * 4096 + bx;
        let b = this.blocks.get(key);
        if (!b) this.blocks.set(key, (b = this.project(w, h, bx * BLOCK, by * BLOCK, lift)));
        const { cells, mix } = b;
        const px1 = Math.min(fx1, (bx + 1) * BLOCK);
        for (let py = Math.max(fy0, by * BLOCK); py < Math.min(fy1, (by + 1) * BLOCK); py++) {
          const px0 = Math.max(fx0, bx * BLOCK);
          let p = (py - by * BLOCK) * BLOCK + px0 - bx * BLOCK;
          let o = ((py - fy0) * stride + px0 - fx0) * 4 + 3;
          for (let px = px0; px < px1; px++, p++, o += 4) {
            const i = cells[p];
            if (i < 0) {
              d[o] = 255; // off the map: opaque
              continue;
            }
            const fx = mix[p * 2];
            const fy = mix[p * 2 + 1];
            const r = fx > 0 ? 1 : 0;
            const u = fy > 0 ? w : 0;
            const a = DARK[fog[i]];
            const e = DARK[fog[i + r]];
            const c = DARK[fog[i + u]];
            d[o] = Math.round((a + (e - a) * fx + (c - a) * fy + (a - e - c + DARK[fog[i + u + r]]) * fx * fy) * 255);
          }
        }
      }
    this.ctx!.putImageData(this.img!, 0, 0, 0, 0, cw, ch);
  }

  /** Work out which tiles each fog pixel of a block blends. */
  private project(w: number, h: number, left: number, top: number, lift?: (x: number, y: number) => number): Block {
    const cells = new Int32Array(BLOCK * BLOCK).fill(-1);
    const mix = new Float32Array(BLOCK * BLOCK * 2);
    for (let py = 0; py < BLOCK; py++) {
      for (let px = 0; px < BLOCK; px++) {
        const sx = (left + px) * SCALE + SCALE / 2 - this.offsetX;
        const sy = (top + py) * SCALE + SCALE / 2;
        let x = sy / TILE_H + sx / TILE_W;
        let y = sy / TILE_H - sx / TILE_W;
        if (lift && x >= 0 && y >= 0 && x < w && y < h) {
          for (let k = 0; k < 2; k++) {
            const ly = sy + lift(x, y);
            x = ly / TILE_H + sx / TILE_W;
            y = ly / TILE_H - sx / TILE_W;
          }
        }
        if (x < -0.5 || y < -0.5 || x >= w + 0.5 || y >= h + 0.5) continue;
        const p = py * BLOCK + px;
        const u = Math.min(w - 1, Math.max(0, x - 0.5));
        const v = Math.min(h - 1, Math.max(0, y - 0.5));
        cells[p] = Math.floor(v) * w + Math.floor(u);
        mix[p * 2] = u - Math.floor(u);
        mix[p * 2 + 1] = v - Math.floor(v);
      }
    }
    return { cells, mix };
  }

  draw(b: CanvasRenderingContext2D, left: number, top: number, bw: number, bh: number): void {
    if (!this.canvas) return;
    const [fx0, fy0, fx1, fy1] = this.fresh;
    // Only the part of the canvas in use, or old fog left beside it would show.
    const x0 = Math.max(fx0, (left + this.offsetX) / SCALE);
    const y0 = Math.max(fy0, top / SCALE);
    const x1 = Math.min(fx1, (left + bw + this.offsetX) / SCALE);
    const y1 = Math.min(fy1, (top + bh) / SCALE);
    if (x1 <= x0 || y1 <= y0) return;
    b.imageSmoothingEnabled = true;
    b.drawImage(this.canvas, x0 - fx0, y0 - fy0, x1 - x0, y1 - y0, x0 * SCALE - this.offsetX - left, y0 * SCALE - top, (x1 - x0) * SCALE, (y1 - y0) * SCALE);
    b.imageSmoothingEnabled = false;
  }
}
