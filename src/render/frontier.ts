import { HALF_W, worldToScreen } from '../engine/iso';
import { idx } from '../engine/map';
import type { GameState } from '../engine/state';
import { WAYSTONES, WAYSTONE_RADIUS } from '../entities/frontier';

/**
 * Ground circle, name and claim bar of each waystone the player has found, and
 * a glint over each cache in sight. Drawn over the world by both renderers.
 * `lift` is the ground height in zoom-1 screen px at a world point.
 */
export function drawFrontier(ctx: CanvasRenderingContext2D, s: GameState, fog: Uint8Array | null, left: number, top: number, zoom: number, timeMs: number, lift: (x: number, y: number) => number = () => 0): void {
  const f = s.frontier;
  if (!f) return;
  const seen = (x: number, y: number) => (fog ? fog[idx(s.map, Math.floor(x), Math.floor(y))] : 2);
  const at = (x: number, y: number) => {
    const p = worldToScreen(x, y);
    return { x: p.x - left, y: p.y - top - lift(x, y) };
  };
  const k = Math.max(0.7, 1 / zoom);
  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  for (const w of f.stones) {
    if (!seen(w.x, w.y)) continue;
    const p = at(w.x, w.y);
    const def = WAYSTONES.find((d) => d.id === w.id)!;
    const holder = s.players[w.owner]?.color;
    // World circle of radius r projects to an ellipse r*sqrt(2) half-widths wide.
    const rx = WAYSTONE_RADIUS * HALF_W * Math.SQRT2;
    ctx.beginPath();
    ctx.ellipse(p.x, p.y, rx, rx / 2, 0, 0, Math.PI * 2);
    ctx.setLineDash([7, 6]);
    ctx.lineDashOffset = w.contested ? -timeMs / 30 : 0;
    ctx.lineWidth = 1.6 * k;
    ctx.globalAlpha = 0.75;
    ctx.strokeStyle = w.contested ? '#ff6a4a' : holder ?? '#efe6cc';
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.globalAlpha = 1;
    const y = p.y - 106 - 6 * k;
    ctx.font = `600 ${9 * k}px Palatino, Georgia, serif`;
    ctx.lineWidth = 2.5 * k;
    ctx.strokeStyle = 'rgba(12,8,4,0.85)';
    ctx.strokeText(def.name, p.x, y);
    ctx.fillStyle = def.color;
    ctx.fillText(def.name, p.x, y);
    // The claim bar shows only while the stone is changing hands.
    if (w.hold > 0 && (w.hold < 1 || w.contested)) {
      const bw = 46 * k;
      ctx.fillStyle = 'rgba(12,8,4,0.85)';
      ctx.fillRect(p.x - bw / 2 - k, y + 3 * k, bw + 2 * k, 5 * k);
      ctx.fillStyle = s.players[w.side]?.color ?? '#fff';
      ctx.fillRect(p.x - bw / 2, y + 4 * k, bw * w.hold, 3 * k);
    }
  }
  for (const c of f.caches) {
    if (seen(c.x, c.y) !== 2) continue;
    const p = at(c.x, c.y);
    const r = (3.5 + Math.sin(timeMs / 260 + c.id) * 1.6) * k;
    ctx.fillStyle = '#fff1b0';
    ctx.beginPath();
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const q = i % 2 ? r * 0.3 : r;
      ctx.lineTo(p.x + Math.cos(a) * q, p.y - 26 + Math.sin(a) * q);
    }
    ctx.fill();
  }
  ctx.restore();
}
