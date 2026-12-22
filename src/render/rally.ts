import { worldToScreen } from '../engine/iso';

/** A rally point to mark with a flag, and the buildings (world centres) that send units there. */
export interface RallyFlag {
  x: number;
  y: number;
  color: string;
  from: Array<{ x: number; y: number }>;
}

const POLE = 34;
const CLOTH_W = 21;
const CLOTH_H = 13;

/**
 * Waving team-colour flags at the rally points of the selected buildings, with a
 * dashed trail from each building. Drawn over the world so trees never hide them.
 * `lift` is the ground height in zoom-1 screen px at a world point.
 */
export function drawRallyFlags(ctx: CanvasRenderingContext2D, flags: RallyFlag[], left: number, top: number, zoom: number, timeMs: number, lift: (x: number, y: number) => number = () => 0): void {
  const at = (x: number, y: number) => {
    const p = worldToScreen(x, y);
    return { x: p.x - left, y: p.y - top - lift(x, y) };
  };
  // Zoomed far out, the flag keeps a readable size on screen.
  const k = Math.max(1, 1 / zoom);
  ctx.save();
  ctx.lineCap = 'round';
  for (const f of flags) {
    const to = at(f.x, f.y);
    for (const b of f.from) {
      const a = at(b.x, b.y);
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(to.x, to.y);
      ctx.setLineDash([5 * k, 5 * k]);
      ctx.lineDashOffset = (-timeMs / 60) * k; // the dashes run toward the flag
      ctx.strokeStyle = 'rgba(20,12,6,0.55)';
      ctx.lineWidth = 2.4 * k;
      ctx.stroke();
      ctx.strokeStyle = 'rgba(255,240,190,0.85)';
      ctx.lineWidth = 1.1 * k;
      ctx.stroke();
    }
  }
  ctx.setLineDash([]);
  for (const f of flags) {
    const p = at(f.x, f.y);
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.scale(k, k);
    drawFlag(ctx, f.color, timeMs);
    ctx.restore();
  }
  ctx.restore();
}

/** One flag with the foot of its pole at the origin. */
function drawFlag(ctx: CanvasRenderingContext2D, color: string, timeMs: number): void {
  // Ground ring and the pole's soft shadow.
  ctx.fillStyle = 'rgba(10,6,2,0.35)';
  ctx.beginPath();
  ctx.ellipse(0, 0, 7, 3.5, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = color;
  ctx.lineWidth = 1.2;
  ctx.stroke();

  // Pole: dark outline, wood, brass finial.
  ctx.strokeStyle = '#1c1108';
  ctx.lineWidth = 2.8;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(0, -POLE);
  ctx.stroke();
  ctx.strokeStyle = '#b58a54';
  ctx.lineWidth = 1.4;
  ctx.stroke();
  ctx.fillStyle = '#f0cf6a';
  ctx.strokeStyle = '#1c1108';
  ctx.lineWidth = 0.6;
  ctx.beginPath();
  ctx.arc(0, -POLE - 1.2, 1.8, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Swallow-tailed cloth: a wave that grows toward the free end.
  const y0 = -POLE + 1.5;
  const wave = (u: number) => Math.sin(u * 5 - timeMs / 170) * 2.2 * u;
  const N = 14;
  ctx.beginPath();
  ctx.moveTo(0.7, y0);
  for (let i = 1; i <= N; i++) ctx.lineTo(0.7 + (i / N) * CLOTH_W, y0 + wave(i / N));
  ctx.lineTo(0.7 + CLOTH_W * 0.76, y0 + CLOTH_H / 2 + wave(0.76));
  for (let i = N; i >= 0; i--) ctx.lineTo(0.7 + (i / N) * CLOTH_W, y0 + CLOTH_H + wave(i / N));
  ctx.closePath();
  ctx.fillStyle = color;
  ctx.fill();
  // Folds: light and shade follow the slope of the wave.
  const folds = ctx.createLinearGradient(0.7, 0, 0.7 + CLOTH_W, 0);
  for (let i = 0; i <= N; i++) {
    const u = i / N;
    const slope = Math.cos(u * 5 - timeMs / 170) * Math.min(1, u * 1.6);
    folds.addColorStop(u, slope > 0 ? `rgba(0,0,0,${0.38 * slope})` : `rgba(255,255,255,${-0.32 * slope})`);
  }
  ctx.fillStyle = folds;
  ctx.fill();
  ctx.strokeStyle = 'rgba(20,12,6,0.9)';
  ctx.lineWidth = 0.8;
  ctx.lineJoin = 'round';
  ctx.stroke();
}
