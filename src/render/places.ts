import { HALF_W, worldToScreen } from '../engine/iso';
import type { GameState } from '../engine/state';
import { GOAL, storyName, storyPlaces, storyUnits } from '../systems/mission';

/**
 * Name of each place a story chapter sends the player to, and the ring to reach
 * while its goal is open. Drawn over the world by both renderers, fog or no fog:
 * everyone knows the way to market. `lift` is the ground height in zoom-1 screen px.
 */
export function drawPlaces(ctx: CanvasRenderingContext2D, s: GameState, left: number, top: number, zoom: number, timeMs: number, lift: (x: number, y: number) => number = () => 0): void {
  const places = storyPlaces(s);
  if (!places.length) return;
  const k = Math.max(0.7, 1 / zoom);
  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  for (const w of places) {
    const q = worldToScreen(w.x, w.y);
    const x = q.x - left;
    const y = q.y - top - lift(w.x, w.y);
    if (s.mission!.goals[w.goal] === GOAL.open && !w.wait) {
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
    label(ctx, w.name, x, y - 78 - 8 * k, 17 * k, k);
  }
  ctx.restore();
}

function label(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, size: number, k: number): void {
  ctx.font = `600 ${size}px Palatino, Georgia, serif`;
  ctx.lineWidth = 4 * k;
  ctx.lineJoin = 'round';
  ctx.strokeStyle = 'rgba(12,8,4,0.85)';
  ctx.strokeText(text, x, y);
  ctx.fillStyle = '#ffe08a';
  ctx.fillText(text, x, y);
}

/**
 * The name and a pointer over each unit the story turns on (Dara the courier), above
 * woods and roofs. `interp` smooths the walk between ticks as the renderers do.
 */
export function drawStoryUnits(ctx: CanvasRenderingContext2D, s: GameState, left: number, top: number, zoom: number, timeMs: number, interp: { prev: Map<number, { x: number; y: number }>; alpha: number }, lift: (x: number, y: number) => number = () => 0): void {
  const ids = storyUnits(s);
  if (!ids.length) return;
  const k = Math.max(0.7, 1 / zoom);
  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  for (const id of ids) {
    const to = s.c.position[id];
    const from = interp.prev.get(id) ?? to;
    const p = { x: from.x + (to.x - from.x) * interp.alpha, y: from.y + (to.y - from.y) * interp.alpha };
    const q = worldToScreen(p.x, p.y);
    const x = q.x - left;
    const y = q.y - top - lift(p.x, p.y) - 58 - 2 * k * Math.sin(timeMs / 300);
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x - 6 * k, y - 8 * k);
    ctx.lineTo(x + 6 * k, y - 8 * k);
    ctx.closePath();
    ctx.lineWidth = 3 * k;
    ctx.lineJoin = 'round';
    ctx.strokeStyle = 'rgba(12,8,4,0.85)';
    ctx.stroke();
    ctx.fillStyle = '#ffe08a';
    ctx.fill();
    label(ctx, storyName(s, id)!.name, x, y - 13 * k, 15 * k, k);
  }
  ctx.restore();
}
