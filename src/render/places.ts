import { HALF_W, worldToScreen } from '../engine/iso';
import type { GameState } from '../engine/state';
import { GOAL } from '../systems/mission';

/**
 * Name of each place a story chapter sends the player to, and the ring to reach
 * while its goal is open. Drawn over the world by both renderers, fog or no fog:
 * everyone knows the way to market. `lift` is the ground height in zoom-1 screen px.
 */
export function drawPlaces(ctx: CanvasRenderingContext2D, s: GameState, left: number, top: number, zoom: number, timeMs: number, lift: (x: number, y: number) => number = () => 0): void {
  const places = s.mission?.places;
  if (!places?.length) return;
  const k = Math.max(0.7, 1 / zoom);
  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  for (const w of places) {
    const q = worldToScreen(w.x, w.y);
    const x = q.x - left;
    const y = q.y - top - lift(w.x, w.y);
    if (s.mission!.goals[w.goal] === GOAL.open) {
      // World circle of radius r projects to an ellipse r*sqrt(2) half-widths wide.
      const rx = w.r * HALF_W * Math.SQRT2;
      ctx.beginPath();
      ctx.ellipse(x, y, rx, rx / 2, 0, 0, Math.PI * 2);
      ctx.setLineDash([10, 8]);
      ctx.lineDashOffset = -timeMs / 60;
      ctx.lineWidth = 2 * k;
      ctx.strokeStyle = 'rgba(255,211,90,0.8)';
      ctx.stroke();
      ctx.setLineDash([]);
    }
    const ty = y - 78 - 8 * k;
    ctx.font = `600 ${17 * k}px Palatino, Georgia, serif`;
    ctx.lineWidth = 4 * k;
    ctx.lineJoin = 'round';
    ctx.strokeStyle = 'rgba(12,8,4,0.85)';
    ctx.strokeText(w.name, x, ty);
    ctx.fillStyle = '#ffe08a';
    ctx.fillText(w.name, x, ty);
  }
  ctx.restore();
}
