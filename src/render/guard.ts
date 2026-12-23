import { worldToScreen } from '../engine/iso';
import { drawTool, glyphCanvas } from './glyphs';

/** Something under guard (world centre) and where its guards are. */
export interface GuardMark {
  x: number;
  y: number;
  /** Half the footprint of a building; 0 for a unit or a spot on the ground. */
  half: number;
  /** A unit is guarded (the shield floats over its head). */
  unit: boolean;
  flying: boolean;
  from: Array<{ x: number; y: number; flying: boolean }>;
}

const SHIELD = 20;
let shield: HTMLCanvasElement | null = null;

/**
 * A blue line round whatever the selected units guard, a shield over it, and a
 * dotted line from every guard who is away from it. `lift` is the height in
 * zoom-1 screen px of a world point, for walkers or fliers.
 */
export function drawGuardMarks(ctx: CanvasRenderingContext2D, marks: GuardMark[], left: number, top: number, zoom: number, timeMs: number, lift: (x: number, y: number, flying: boolean) => number = () => 0): void {
  shield ??= glyphCanvas((g) => drawTool(g, 'guard'), 96);
  const k = Math.max(0.8, 1 / zoom);
  const at = (x: number, y: number, flying: boolean) => {
    const p = worldToScreen(x, y);
    return { x: p.x - left, y: p.y - top - lift(x, y, flying) };
  };
  ctx.save();
  ctx.lineCap = ctx.lineJoin = 'round';
  for (const m of marks) {
    const path = new Path2D();
    const r = m.half ? m.half + 0.35 : 0.62;
    const to = (x: number, y: number) => {
      const p = at(m.x + x, m.y + y, m.flying);
      return [p.x, p.y] as const;
    };
    if (m.half) {
      // Only the two near sides of a building: the far ones would run across its walls.
      const c = r * 0.6;
      path.moveTo(...to(-r, r));
      path.lineTo(...to(c, r));
      path.quadraticCurveTo(...to(r, r), ...to(r, c));
      path.lineTo(...to(r, -r));
    } else {
      for (let i = 0; i <= 32; i++) path.lineTo(...to(Math.cos((i / 16) * Math.PI) * r, Math.sin((i / 16) * Math.PI) * r));
    }
    const lines = new Path2D();
    for (const u of m.from) {
      const dx = u.x - m.x;
      const dy = u.y - m.y;
      const d = Math.hypot(dx, dy);
      if (d < m.half + 3.2) continue;
      const a = at(u.x, u.y, u.flying);
      const b = at(m.x + (dx / d) * (r + 0.1), m.y + (dy / d) * (r + 0.1), m.flying);
      lines.moveTo(a.x, a.y);
      lines.lineTo(b.x, b.y);
    }
    ctx.setLineDash([]);
    ctx.strokeStyle = 'rgba(6,16,34,0.55)';
    ctx.lineWidth = 3 * k;
    ctx.stroke(path);
    ctx.strokeStyle = '#8cc8ff';
    ctx.lineWidth = 1.5 * k;
    ctx.stroke(path);
    ctx.setLineDash([1.5 * k, 6 * k]);
    ctx.lineDashOffset = (-timeMs / 60) * k;
    ctx.strokeStyle = 'rgba(6,16,34,0.5)';
    ctx.lineWidth = 3.4 * k;
    ctx.stroke(lines);
    ctx.strokeStyle = '#a9d7ff';
    ctx.lineWidth = 2 * k;
    ctx.stroke(lines);
    // The shield: at the front corner of a building, over a unit, on the spot itself.
    const w = SHIELD * k;
    const p = m.half ? at(m.x + r * 0.9, m.y + r * 0.9, false) : at(m.x, m.y, m.flying);
    const y = m.half ? p.y : p.y - (m.unit ? 40 : 8 * k);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(shield, p.x - w / 2, y - w / 2, w, w);
  }
  ctx.restore();
}
