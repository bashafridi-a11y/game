import { HALF_H, HALF_W, screenToWorld, worldToScreen, type Vec2 } from '../engine/iso';

export const MIN_ZOOM = 0.45;
export const MAX_ZOOM = 3;

/**
 * Camera in zoom-1 screen space. (x, y) is the point at the viewport centre.
 * Zoom eases toward targetZoom each frame, anchored on the cursor.
 */
export class Camera {
  x = 0;
  y = 0;
  zoom = 1.5;
  targetZoom = 1.5;
  private anchor: { screen: Vec2; world: Vec2 } | null = null;
  viewW = 800;
  viewH = 600;

  constructor(private mapW: number, private mapH: number) {}

  /** The land changed size (a save from a game on another map was loaded). */
  setMap(w: number, h: number): void {
    this.mapW = w;
    this.mapH = h;
  }

  centerOnTile(tx: number, ty: number): void {
    const s = worldToScreen(tx, ty);
    this.x = s.x;
    this.y = s.y;
    this.clamp();
  }

  /** Viewport CSS pixel -> zoom-1 screen space. */
  viewToScreen(vx: number, vy: number): Vec2 {
    return { x: (vx - this.viewW / 2) / this.zoom + this.x, y: (vy - this.viewH / 2) / this.zoom + this.y };
  }

  /**
   * Ground lift in zoom-1 screen px at a world point, set when the renderer
   * draws terrain height (3D). Picking then finds the raised ground under the cursor.
   */
  liftAt: ((x: number, y: number) => number) | null = null;

  viewToWorld(vx: number, vy: number): Vec2 {
    const s = this.viewToScreen(vx, vy);
    let w = screenToWorld(s.x, s.y);
    if (this.liftAt) {
      // Raised ground draws higher on screen: walk the ray until it meets the surface.
      for (let k = 0; k < 4; k++) w = screenToWorld(s.x, s.y + this.liftAt(w.x, w.y));
    }
    return w;
  }

  pan(dx: number, dy: number): void {
    this.x += dx / this.zoom;
    this.y += dy / this.zoom;
    if (this.anchor) {
      // Panning mid-zoom moves the zoom anchor with the view.
      this.anchor.world.x += dx / this.zoom;
      this.anchor.world.y += dy / this.zoom;
    }
    this.clamp();
  }

  zoomAt(factor: number, vx: number, vy: number): void {
    this.targetZoom = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, this.targetZoom * factor));
    this.anchor = { screen: { x: vx, y: vy }, world: this.viewToScreen(vx, vy) };
  }

  update(dtMs: number): void {
    if (Math.abs(this.zoom - this.targetZoom) > 0.002) {
      const k = 1 - Math.exp(-dtMs / 70);
      this.zoom += (this.targetZoom - this.zoom) * k;
      if (this.anchor) {
        // Keep the anchored point under the cursor while zooming.
        this.x = this.anchor.world.x - (this.anchor.screen.x - this.viewW / 2) / this.zoom;
        this.y = this.anchor.world.y - (this.anchor.screen.y - this.viewH / 2) / this.zoom;
      }
      this.clamp();
    } else {
      this.zoom = this.targetZoom;
      this.anchor = null;
    }
  }

  private clamp(): void {
    // Keep the view centre inside the map diamond.
    const maxY = (this.mapW + this.mapH) * HALF_H;
    this.y = Math.max(0, Math.min(maxY, this.y));
    const t = this.y / HALF_H; // = x + y in tile units
    const right = Math.min(t, 2 * this.mapW - t) * HALF_W;
    const left = Math.min(t, 2 * this.mapH - t) * HALF_W;
    this.x = Math.max(-left, Math.min(right, this.x));
  }
}
