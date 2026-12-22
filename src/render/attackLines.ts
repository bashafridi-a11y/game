import { worldToScreen } from '../engine/iso';

/** One target (world centre) and the units ordered to attack it. */
export interface AttackLines {
  x: number;
  y: number;
  /** Half the footprint of a building; 0 for a unit. */
  half: number;
  flying: boolean;
  from: Array<{ x: number; y: number; flying: boolean; fighting: boolean }>;
}

/** How long after the order the lines stay bright, ms. */
export const ATTACK_FLASH_MS = 1400;
/** Room left round a unit at either end of its line, tiles. */
const UNIT_GAP = 0.45;

/**
 * Where the line from (x, y) meets the target. On a building that is its edge, between the way to its
 * middle and the nearest wall, so a group's lines spread along the front. Null when already touching.
 */
export function lineEnd(x: number, y: number, t: { x: number; y: number; half: number }): { x: number; y: number } | null {
  const dx = x - t.x;
  const dy = y - t.y;
  const d = Math.hypot(dx, dy);
  if (d < 1e-6) return null;
  const reach = t.half ? (d * t.half) / Math.max(Math.abs(dx), Math.abs(dy)) + 0.1 : UNIT_GAP;
  if (d - reach < UNIT_GAP + 0.2) return null;
  const end = { x: t.x + (dx / d) * reach, y: t.y + (dy / d) * reach };
  if (t.half) {
    const h = t.half + 0.1;
    end.x = (end.x + t.x + Math.max(-h, Math.min(h, dx))) / 2;
    end.y = (end.y + t.y + Math.max(-h, Math.min(h, dy))) / 2;
  }
  return end;
}

/**
 * Red lines from units to what they were ordered to attack, with dashes running toward the target
 * and a mark round it. Bright for a moment after the order (`age` ms ago), then quieter while the
 * units are on their way; a unit that is already trading blows drops its line.
 * `lift` is the height in zoom-1 screen px of a world point, for walkers or fliers.
 */
export function drawAttackLines(ctx: CanvasRenderingContext2D, groups: AttackLines[], age: number, left: number, top: number, zoom: number, timeMs: number, lift: (x: number, y: number, flying: boolean) => number = () => 0): void {
  const fresh = Math.min(1, Math.max(0, (ATTACK_FLASH_MS - age) / 500));
  // Zoomed far out, the lines keep a readable width on screen.
  const k = Math.max(0.7, 1 / zoom);
  const at = (x: number, y: number, flying: boolean) => {
    const p = worldToScreen(x, y);
    return { x: p.x - left, y: p.y - top - lift(x, y, flying) };
  };
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  for (const fighting of [false, true]) {
    const alpha = fighting ? fresh : 0.5 + 0.5 * fresh;
    if (alpha <= 0) continue;
    // All lines of a pass share one path, so a big army costs a few strokes and overlaps do not pile up.
    const lines = new Path2D();
    const heads = new Path2D();
    let any = false;
    for (const g of groups) {
      let n = 0;
      for (const u of g.from) {
        if (u.fighting !== fighting) continue;
        n++;
        const end = lineEnd(u.x, u.y, g);
        if (!end) continue;
        const d = Math.hypot(end.x - u.x, end.y - u.y);
        const a = at(u.x + ((end.x - u.x) / d) * UNIT_GAP, u.y + ((end.y - u.y) / d) * UNIT_GAP, u.flying);
        const b = at(end.x, end.y, g.flying);
        lines.moveTo(a.x, a.y);
        lines.lineTo(b.x, b.y);
        const ang = Math.atan2(b.y - a.y, b.x - a.x);
        heads.moveTo(b.x, b.y);
        for (const s of [-1, 1]) heads.lineTo(b.x - Math.cos(ang + s * 0.42) * 7 * k, b.y - Math.sin(ang + s * 0.42) * 7 * k);
        heads.closePath();
      }
      if (!n) continue;
      any = true;
      markTarget(lines, g, at, timeMs);
    }
    if (!any) continue;
    ctx.globalAlpha = alpha;
    ctx.setLineDash([]);
    ctx.strokeStyle = 'rgba(30,4,2,0.5)';
    ctx.lineWidth = 3.2 * k;
    ctx.stroke(lines);
    ctx.stroke(heads);
    ctx.strokeStyle = '#e2371f';
    ctx.lineWidth = 1.7 * k;
    ctx.stroke(lines);
    ctx.fillStyle = '#ff5a42';
    ctx.fill(heads);
    ctx.setLineDash([5 * k, 11 * k]);
    ctx.lineDashOffset = (-timeMs / 28) * k; // the bright dashes run toward the target
    ctx.strokeStyle = '#ffd0b0';
    ctx.lineWidth = 1.1 * k;
    ctx.stroke(lines);
  }
  ctx.restore();
}

/** Four corner brackets on the ground round the target, breathing slowly. */
function markTarget(path: Path2D, g: AttackLines, at: (x: number, y: number, flying: boolean) => { x: number; y: number }, timeMs: number): void {
  const r = (g.half || 0.42) + 0.08 + 0.05 * Math.sin(timeMs / 160);
  const arm = r * 0.45;
  for (const [sx, sy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
    const p = [at(g.x + sx * (r - arm), g.y + sy * r, g.flying), at(g.x + sx * r, g.y + sy * r, g.flying), at(g.x + sx * r, g.y + sy * (r - arm), g.flying)];
    path.moveTo(p[0].x, p[0].y);
    path.lineTo(p[1].x, p[1].y);
    path.lineTo(p[2].x, p[2].y);
  }
}
