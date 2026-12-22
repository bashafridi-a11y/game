import type { Camera } from '../render/camera';
import { isKey, keyOf, settings } from './settings';

const PAN_SPEED = 900; // view px per second at zoom 1
const PAN_EASE = 60; // ms to pick up (or lose) most of the pan speed
const EDGE = 14; // px from window edge that triggers edge panning
const KEY_ZOOM = 1.25;
export const DEFAULT_ZOOM = 1.5;

/** Zoom factor for one wheel event: a notched wheel click (~100 px) is about 1.2x; smooth wheels and trackpads scale with delta. */
export function wheelZoom(deltaY: number, speed = 1, invert = false): number {
  const d = Math.max(-120, Math.min(120, deltaY)) * (invert ? -1 : 1);
  return Math.exp(-d * 0.0018 * speed);
}

export function isTyping(e: Event): boolean {
  const t = e.target as HTMLElement | null;
  return !!t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable);
}

/**
 * Camera input, following the Controls settings: pan keys (WASD and arrows),
 * edge panning, middle-drag pan, zoom toward the cursor with the mouse wheel,
 * trackpad pinch, and the zoom keys. The Trackpad scheme makes two-finger
 * scrolling pan instead of zoom.
 */
export class CameraInput {
  private keys = new Set<string>();
  /** Current key and edge pan speed (view px per second). */
  private vx = 0;
  private vy = 0;
  mouse = { x: -1, y: -1, inside: false };
  /** Set while a modal (menu, help) is open: no edge panning or keys. */
  blocked = () => false;

  constructor(private cam: Camera, target: HTMLElement) {
    window.addEventListener('keydown', (e) => {
      if (e.metaKey || e.ctrlKey || isTyping(e) || this.blocked()) return;
      this.keys.add(e.key.toLowerCase());
      const cx = this.cam.viewW / 2;
      const cy = this.cam.viewH / 2;
      const z = Math.pow(KEY_ZOOM, settings().zoomSpeed);
      if (isKey(e, 'zoomIn')) this.cam.zoomAt(z, cx, cy);
      else if (isKey(e, 'zoomOut')) this.cam.zoomAt(1 / z, cx, cy);
    });
    window.addEventListener('keyup', (e) => this.keys.delete(e.key.toLowerCase()));
    window.addEventListener('blur', () => this.keys.clear());
    window.addEventListener('mousemove', (e) => {
      this.mouse.x = e.clientX;
      this.mouse.y = e.clientY;
      this.mouse.inside = true;
    });
    document.addEventListener('mouseleave', () => (this.mouse.inside = false));
    target.addEventListener(
      'wheel',
      (e) => {
        e.preventDefault();
        const st = settings();
        const unit = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? 400 : 1;
        const dx = e.deltaX * unit;
        const dy = e.deltaY * unit;
        if (e.ctrlKey) {
          // Pinch-to-zoom (macOS sends it as a wheel event with ctrlKey).
          this.cam.zoomAt(Math.exp(-dy * 0.01 * st.zoomSpeed * (st.invertZoom ? -1 : 1)), e.clientX, e.clientY);
        } else if (st.scheme === 'trackpad' || e.altKey) {
          this.cam.pan(dx * st.panSpeed, dy * st.panSpeed);
        } else if (e.shiftKey) {
          this.cam.pan(dy * st.panSpeed, 0);
        } else if (Math.abs(dx) > Math.abs(dy)) {
          this.cam.pan(dx * st.panSpeed, 0);
        } else if (dy !== 0) {
          this.cam.zoomAt(wheelZoom(dy, st.zoomSpeed, st.invertZoom), e.clientX, e.clientY);
        }
      },
      { passive: false },
    );
    // Middle-button drag pans the map.
    let drag: { x: number; y: number } | null = null;
    target.addEventListener('mousedown', (e) => {
      if (e.button !== 1) return;
      e.preventDefault();
      drag = { x: e.clientX, y: e.clientY };
    });
    window.addEventListener('mousemove', (e) => {
      if (!drag) return;
      this.cam.pan(drag.x - e.clientX, drag.y - e.clientY);
      drag = { x: e.clientX, y: e.clientY };
    });
    window.addEventListener('mouseup', (e) => {
      if (e.button === 1) drag = null;
    });
  }

  update(dtMs: number): void {
    if (this.blocked()) {
      this.keys.clear();
      this.vx = this.vy = 0;
      return;
    }
    const st = settings();
    const k = this.keys;
    let kx = 0;
    let ky = 0;
    if (k.has(keyOf('panLeft')) || k.has('arrowleft')) kx -= 1;
    if (k.has(keyOf('panRight')) || k.has('arrowright')) kx += 1;
    if (k.has(keyOf('panUp')) || k.has('arrowup')) ky -= 1;
    if (k.has(keyOf('panDown')) || k.has('arrowdown')) ky += 1;
    let ex = 0;
    let ey = 0;
    if (st.edgeScroll && this.mouse.inside && document.hasFocus()) {
      const { x, y } = this.mouse;
      if (x >= 0 && x < EDGE) ex -= 1;
      if (x > window.innerWidth - EDGE) ex += 1;
      if (y >= 0 && y < EDGE) ey -= 1;
      if (y > window.innerHeight - EDGE) ey += 1;
    }
    let vx = 0;
    let vy = 0;
    for (const [dx, dy, mul] of [[kx, ky, st.panSpeed], [ex, ey, st.edgeSpeed]]) {
      if (!dx && !dy) continue;
      const len = Math.hypot(dx, dy);
      vx += (dx / len) * PAN_SPEED * mul;
      vy += (dy / len) * PAN_SPEED * mul;
    }
    // Ease the glide in and out instead of jerking to full speed.
    const ease = 1 - Math.exp(-dtMs / PAN_EASE);
    this.vx += (vx - this.vx) * ease;
    this.vy += (vy - this.vy) * ease;
    if (Math.hypot(this.vx, this.vy) < 4) this.vx = this.vy = 0;
    else this.cam.pan((this.vx * dtMs) / 1000, (this.vy * dtMs) / 1000);
  }
}
