import type { Camera } from '../render/camera';

const PAN_SPEED = 900; // view px per second at zoom 1
const EDGE = 14; // px from window edge that triggers edge panning

/**
 * Camera input: WASD / arrows, mouse edge panning, wheel + trackpad.
 * Mac trackpads send two-finger scroll as wheel events (pan) and pinch as
 * wheel events with ctrlKey (zoom). A notched mouse wheel zooms.
 */
export class CameraInput {
  private keys = new Set<string>();
  mouse = { x: -1, y: -1, inside: false };

  constructor(private cam: Camera, target: HTMLElement) {
    window.addEventListener('keydown', (e) => {
      if (e.metaKey || e.ctrlKey) return;
      this.keys.add(e.key.toLowerCase());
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
        const looksLikeMouseWheel = e.deltaMode === 1 || (e.deltaX === 0 && Math.abs(e.deltaY) >= 50 && Number.isInteger(e.deltaY));
        if (e.ctrlKey) {
          this.cam.zoomAt(Math.exp(-e.deltaY * 0.01), e.clientX, e.clientY);
        } else if (looksLikeMouseWheel) {
          this.cam.zoomAt(e.deltaY < 0 ? 1.2 : 1 / 1.2, e.clientX, e.clientY);
        } else {
          this.cam.pan(e.deltaX, e.deltaY);
        }
      },
      { passive: false },
    );
  }

  update(dtMs: number): void {
    let dx = 0;
    let dy = 0;
    const k = this.keys;
    if (k.has('a') || k.has('arrowleft')) dx -= 1;
    if (k.has('d') || k.has('arrowright')) dx += 1;
    if (k.has('w') || k.has('arrowup')) dy -= 1;
    if (k.has('s') || k.has('arrowdown')) dy += 1;
    if (this.mouse.inside && document.hasFocus()) {
      const { x, y } = this.mouse;
      if (x >= 0 && x < EDGE) dx -= 1;
      if (x > window.innerWidth - EDGE) dx += 1;
      if (y >= 0 && y < EDGE) dy -= 1;
      if (y > window.innerHeight - EDGE) dy += 1;
    }
    if (dx || dy) {
      const len = Math.hypot(dx, dy);
      const step = (PAN_SPEED * dtMs) / 1000;
      this.cam.pan((dx / len) * step, (dy / len) * step);
    }
  }
}
