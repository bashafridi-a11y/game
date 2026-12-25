/** Side in tiles of the blocks the land is kept in. */
const BLOCK = 8;
/** The fog is read through a part at a time: all of it every this many frames. */
const ROUNDS = 8;

/**
 * Which land the player has ever seen, in blocks, so that what lies under solid fog need not be drawn.
 * On a large map that is most of what the window covers. Land never goes back to unexplored, so a block
 * is only looked at until it opens.
 */
export class SeenLand {
  private cols: number;
  private rows: number;
  private open: Uint8Array;
  private all = false;
  private round = -1;

  constructor(private w: number, private h: number) {
    this.cols = Math.ceil(w / BLOCK);
    this.rows = Math.ceil(h / BLOCK);
    this.open = new Uint8Array(this.cols * this.rows);
  }

  /** Take in this frame's fog (0 = unexplored); null when the whole map is shown. */
  update(fog: Uint8Array | null): void {
    this.all = !fog;
    if (!fog) return;
    const first = this.round < 0;
    this.round = (this.round + 1) % ROUNDS;
    for (let k = first ? 0 : this.round; k < this.open.length; k += first ? 1 : ROUNDS) if (!this.open[k]) this.open[k] = this.look(fog, k) ? 1 : 0;
  }

  private look(fog: Uint8Array, k: number): boolean {
    const x0 = (k % this.cols) * BLOCK;
    const y0 = Math.floor(k / this.cols) * BLOCK;
    for (let y = y0; y < Math.min(this.h, y0 + BLOCK); y++) for (let x = x0; x < Math.min(this.w, x0 + BLOCK); x++) if (fog[y * this.w + x]) return true;
    return false;
  }

  /**
   * Is any land in this square, or within `rings` blocks round it, explored? One ring (8 tiles) takes in
   * everything tall enough to rise out of the fog's edge.
   */
  near(x0: number, y0: number, size: number, rings = 1): boolean {
    if (this.all) return true;
    const cx1 = Math.min(this.cols - 1, Math.floor((x0 + size - 1) / BLOCK) + rings);
    const cy1 = Math.min(this.rows - 1, Math.floor((y0 + size - 1) / BLOCK) + rings);
    for (let cy = Math.max(0, Math.floor(y0 / BLOCK) - rings); cy <= cy1; cy++)
      for (let cx = Math.max(0, Math.floor(x0 / BLOCK) - rings); cx <= cx1; cx++) if (this.open[cy * this.cols + cx]) return true;
    return false;
  }
}
