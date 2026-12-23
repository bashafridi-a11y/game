import { HALF_W, worldToScreen } from '../engine/iso';
import { SIM_HZ, scanRadius, type GameState } from '../engine/state';

/** A satellite scan to draw: one under way, or the one being aimed. */
export interface ScanMark {
  x: number;
  y: number;
  r: number;
  /** Still being aimed: just the ring. */
  aim: boolean;
  /** Fades out over the last second, 1..0. */
  fade: number;
}

const CYAN = '143,230,255';

/** The player's own scans (everyone's for player -1, a spectator) and the one being aimed at `aim`. The enemy's stay secret. */
export function scanMarks(s: GameState, player: number, aim: { x: number; y: number } | null): ScanMark[] {
  const out: ScanMark[] = s.scans
    .filter((k) => player < 0 || k.player === player)
    .map((k) => ({ x: k.x, y: k.y, r: scanRadius(s, k.player), aim: false, fade: Math.max(0, Math.min(1, (k.until - s.tick) / SIM_HZ)) }));
  if (aim) out.push({ ...aim, r: scanRadius(s, Math.max(0, player)), aim: true, fade: 1 });
  return out;
}

/** A fine ring on the ground; under way, a faint beam sweeps round inside it. Drawn over the fog. */
export function drawScans(ctx: CanvasRenderingContext2D, marks: ScanMark[], left: number, top: number, zoom: number, timeMs: number, lift: (x: number, y: number) => number = () => 0): void {
  const k = Math.max(0.7, 1 / zoom);
  ctx.save();
  for (const m of marks) {
    const p = worldToScreen(m.x, m.y);
    ctx.save();
    ctx.translate(p.x - left, p.y - top - lift(m.x, m.y));
    ctx.scale(1, 0.5);
    ctx.globalAlpha = m.fade;
    // A world circle of radius r projects to an ellipse r*sqrt(2) half-widths wide.
    const r = m.r * HALF_W * Math.SQRT2;
    if (!m.aim) {
      const a = (timeMs / 1400) % (Math.PI * 2);
      const beam = ctx.createConicGradient(a, 0, 0);
      beam.addColorStop(0, `rgba(${CYAN},0)`);
      beam.addColorStop(0.8, `rgba(${CYAN},0)`);
      beam.addColorStop(1, `rgba(${CYAN},0.2)`);
      ctx.fillStyle = beam;
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.setLineDash(m.aim ? [9 * k, 7 * k] : []);
    ctx.lineWidth = 1.6 * k;
    ctx.strokeStyle = `rgba(${CYAN},${m.aim ? 0.9 : 0.6})`;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }
  ctx.restore();
}
