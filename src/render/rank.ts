import type { TechStat } from '../entities/upgrades';

/** Badge colours per veterancy rank (index 0 = no badge). */
export const RANK_COLORS = ['', '#d8b25a', '#e8e0c8', '#ffd84a'];

/**
 * Veterancy badge: one to three stacked chevrons, centred on (x, y) in canvas
 * pixels. Rank 3 also gets a small star so it reads at a glance.
 */
export function drawRankBadge(ctx: CanvasRenderingContext2D, x: number, y: number, rank: number, scale = 1, flare = false): void {
  if (rank <= 0) return;
  if (flare) {
    const g = ctx.createRadialGradient(x, y, 0, x, y, 9 * scale);
    g.addColorStop(0, 'rgba(255,220,90,0.85)');
    g.addColorStop(1, 'rgba(255,160,40,0)');
    ctx.fillStyle = g;
    ctx.fillRect(x - 9 * scale, y - 9 * scale, 18 * scale, 18 * scale);
  }
  const w = 4 * scale;
  const h = 2 * scale;
  const gap = 2.2 * scale;
  ctx.save();
  ctx.lineJoin = 'miter';
  ctx.lineCap = 'butt';
  for (let i = 0; i < Math.min(rank, 3); i++) {
    const cy = y + (i - (Math.min(rank, 3) - 1) / 2) * gap;
    ctx.beginPath();
    ctx.moveTo(x - w, cy - h / 2);
    ctx.lineTo(x, cy + h / 2);
    ctx.lineTo(x + w, cy - h / 2);
    ctx.lineWidth = 2.6 * scale;
    ctx.strokeStyle = '#140c06';
    ctx.stroke();
    ctx.lineWidth = 1.3 * scale;
    ctx.strokeStyle = RANK_COLORS[rank];
    ctx.stroke();
  }
  if (rank >= 3) {
    const sy = y - gap * 1.5 - 2.5 * scale;
    ctx.beginPath();
    for (let i = 0; i < 10; i++) {
      const a = -Math.PI / 2 + (i * Math.PI) / 5;
      const r = (i % 2 ? 1.1 : 2.6) * scale;
      ctx.lineTo(x + Math.cos(a) * r, sy + Math.sin(a) * r);
    }
    ctx.closePath();
    ctx.fillStyle = RANK_COLORS[3];
    ctx.strokeStyle = '#140c06';
    ctx.lineWidth = 0.8 * scale;
    ctx.fill();
    ctx.stroke();
  }
  ctx.restore();
}

/** Square icon for a research button: the stat's symbol plus level pips. */
export function techIcon(stat: TechStat | 'upgrades', level: number, size = 30): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d')!;
  const s = size / 30;
  g.scale(s, s);
  g.lineCap = 'round';
  g.lineJoin = 'round';
  const ink = '#f0dca0';
  const dark = '#1a120a';
  const stroke = (w: number, col: string, path: () => void) => {
    g.beginPath();
    path();
    g.lineWidth = w + 2;
    g.strokeStyle = dark;
    g.stroke();
    g.lineWidth = w;
    g.strokeStyle = col;
    g.stroke();
  };
  if (stat === 'attack') {
    stroke(2.2, '#e8e8f0', () => {
      g.moveTo(8, 22);
      g.lineTo(22, 8);
    });
    stroke(2.2, '#c89040', () => {
      g.moveTo(7, 17);
      g.lineTo(13, 23);
    });
  } else if (stat === 'armour') {
    g.beginPath();
    g.moveTo(15, 5);
    g.lineTo(24, 8);
    g.quadraticCurveTo(24, 20, 15, 25);
    g.quadraticCurveTo(6, 20, 6, 8);
    g.closePath();
    g.fillStyle = '#8a98b0';
    g.fill();
    g.lineWidth = 1.5;
    g.strokeStyle = dark;
    g.stroke();
    g.fillStyle = ink;
    g.fillRect(14, 8, 2, 13);
  } else if (stat === 'vitality') {
    g.fillStyle = dark;
    g.fillRect(11, 6, 8, 18);
    g.fillRect(6, 11, 18, 8);
    g.fillStyle = '#e05048';
    g.fillRect(12, 7, 6, 16);
    g.fillRect(7, 12, 16, 6);
  } else if (stat === 'range') {
    stroke(1.6, ink, () => g.arc(15, 15, 8, 0, Math.PI * 2));
    stroke(1.6, ink, () => {
      g.moveTo(15, 3);
      g.lineTo(15, 10);
      g.moveTo(15, 20);
      g.lineTo(15, 27);
      g.moveTo(3, 15);
      g.lineTo(10, 15);
      g.moveTo(20, 15);
      g.lineTo(27, 15);
    });
  } else {
    // Upgrades: an upward arrow over an anvil.
    g.fillStyle = '#5a5048';
    g.fillRect(7, 19, 16, 4);
    g.fillRect(11, 23, 8, 3);
    stroke(2.4, '#7ad860', () => {
      g.moveTo(15, 17);
      g.lineTo(15, 5);
      g.moveTo(10, 10);
      g.lineTo(15, 5);
      g.lineTo(20, 10);
    });
  }
  for (let i = 0; i < level && stat !== 'upgrades'; i++) {
    g.fillStyle = dark;
    g.fillRect(2 + i * 4, 25, 3, 3);
    g.fillStyle = '#ffd84a';
    g.fillRect(2.5 + i * 4, 25.5, 2, 2);
  }
  return c;
}

/** A small fluttering white flag over a routing unit (pole foot at x, y). */
export function drawRoutFlag(ctx: CanvasRenderingContext2D, x: number, y: number, timeMs: number): void {
  const w = Math.sin(timeMs / 110) * 1.2;
  ctx.save();
  ctx.fillStyle = '#140c06';
  ctx.fillRect(x - 0.5, y - 13, 2, 13);
  ctx.beginPath();
  ctx.moveTo(x + 1, y - 13);
  ctx.quadraticCurveTo(x + 5, y - 14 + w, x + 9, y - 12 + w);
  ctx.lineTo(x + 9, y - 7 + w);
  ctx.quadraticCurveTo(x + 5, y - 9 + w, x + 1, y - 8);
  ctx.closePath();
  ctx.fillStyle = '#f4f0e6';
  ctx.strokeStyle = '#140c06';
  ctx.lineWidth = 1;
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

/** The town alarm bell; `ringing` adds sound waves. */
export function bellIcon(ringing: boolean, size = 30): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d')!;
  g.scale(size / 30, size / 30);
  g.lineCap = 'round';
  g.lineJoin = 'round';
  g.strokeStyle = '#1a120a';
  g.lineWidth = 1.5;
  g.fillStyle = '#8a5a20';
  g.beginPath();
  g.arc(15, 23.5, 2.6, 0, Math.PI * 2);
  g.fill();
  g.stroke();
  const brass = g.createLinearGradient(7, 0, 23, 0);
  brass.addColorStop(0, '#a8701c');
  brass.addColorStop(0.4, '#ffe08a');
  brass.addColorStop(1, '#b07820');
  g.fillStyle = brass;
  g.beginPath();
  g.moveTo(6, 22);
  g.quadraticCurveTo(9.5, 19, 9.5, 13);
  g.quadraticCurveTo(9.5, 6, 15, 6);
  g.quadraticCurveTo(20.5, 6, 20.5, 13);
  g.quadraticCurveTo(20.5, 19, 24, 22);
  g.closePath();
  g.fill();
  g.stroke();
  if (ringing) {
    g.strokeStyle = '#ff7a50';
    g.lineWidth = 2;
    for (const [from, to] of [[-0.6, 0.6], [Math.PI - 0.6, Math.PI + 0.6]]) {
      g.beginPath();
      g.arc(15, 13, 11.5, from, to);
      g.stroke();
    }
  }
  return c;
}
