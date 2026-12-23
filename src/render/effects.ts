import { worldToScreen } from '../engine/iso';
import { hash2 } from '../engine/rng';
import type { Sprite } from './sprites';

/**
 * Purely visual effects (render-side UI state, never touches the sim):
 * fading corpses, collapsing-building rubble and smoke, fires on damaged
 * buildings, and era-appropriate projectiles.
 */
type Ctx = CanvasRenderingContext2D;

export interface Remains {
  x: number;
  y: number;
  t0: number;
  building: boolean;
  size: number;
  sprite: Sprite;
}

export type ShotStyle = 'arrow' | 'stone' | 'bullet' | 'shell' | 'rocket' | 'heal' | 'beam' | 'flame' | 'plasma' | 'bomb' | 'flak' | 'bolt' | 'sunbeam' | 'greatshot' | 'firepot';

export interface Shot {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  t: number;
  style: ShotStyle;
  /** Height the shot leaves from, and (shots at aircraft) ends at, in pixels. */
  alt: number;
  alt1?: number;
}

const puff = (b: Ctx, x: number, y: number, r: number, a: number, col = '70,64,58') => {
  b.fillStyle = `rgba(${col},${a.toFixed(3)})`;
  b.beginPath();
  b.ellipse(Math.round(x), Math.round(y), r, r * 0.8, 0, 0, Math.PI * 2);
  b.fill();
};

export function drawRemains(b: Ctx, list: Remains[], time: number, left: number, top: number): Remains[] {
  const keep: Remains[] = [];
  for (const r of list) {
    const age = (time - r.t0) / 1000;
    const life = r.building ? 7 : 2.2;
    if (age > life) continue;
    keep.push(r);
    const c = r.building ? worldToScreen(r.x + r.size / 2, r.y + r.size / 2) : worldToScreen(r.x, r.y);
    const cx = c.x - left;
    const cy = c.y - top;
    if (!r.building) {
      // Corpse: the last frame sinks and fades, with a dust puff.
      const a = Math.max(0, 1 - age / life);
      b.globalAlpha = a * 0.85;
      const sp = r.sprite;
      const h = sp.canvas.height;
      const sink = Math.min(6, age * 6);
      b.drawImage(sp.canvas, 0, 0, sp.canvas.width, h - sink, Math.round(cx - sp.ax), Math.round(cy - sp.ay + sink), sp.canvas.width, h - sink);
      b.globalAlpha = 1;
      if (age < 0.6) puff(b, cx, cy - 3, 4 + age * 10, 0.45 * (1 - age / 0.6), '150,130,100');
      continue;
    }
    // Building: collapse flash, rubble mound, rising smoke.
    const R = r.size * 18;
    if (age < 0.4) puff(b, cx, cy - 10, R * (0.6 + age * 2), 0.6 * (1 - age / 0.4), '255,190,90');
    b.globalAlpha = Math.min(1, (life - age) / 2);
    for (let k = 0; k < 14 * r.size; k++) {
      const u = (hash2(k, r.size, 7) - 0.5) * 2 * R;
      const v = (hash2(k, r.size, 8) - 0.5) * R * 0.5;
      const s = 2 + Math.floor(hash2(k, 3, 9) * 4);
      b.fillStyle = hash2(k, 4, 9) > 0.5 ? '#6a5a48' : '#4a4036';
      b.fillRect(Math.round(cx + u), Math.round(cy + v - s), s + 1, s);
    }
    b.globalAlpha = 1;
    for (let k = 0; k < 5; k++) {
      const ph = (age * 0.6 + k / 5) % 1;
      puff(b, cx + (hash2(k, 1, 11) - 0.5) * R + ph * 10, cy - 8 - ph * 50, 5 + ph * 12, 0.35 * (1 - ph) * Math.min(1, (life - age) / 2));
    }
  }
  return keep;
}

/** Flames and smoke on a damaged building (hp below 60%). */
export function drawFire(b: Ctx, x: number, y: number, size: number, hp: number, id: number, time: number, left: number, top: number): void {
  const n = hp < 0.25 ? 3 : hp < 0.45 ? 2 : 1;
  for (let k = 0; k < n; k++) {
    const u = hash2(id, k, 21);
    const v = hash2(id, k, 22);
    const c = worldToScreen(x + 0.3 + u * (size - 0.6), y + 0.3 + v * (size - 0.6));
    const fx = c.x - left;
    const fy = c.y - top - 18 - hash2(id, k, 23) * 20;
    // Flame: stacked tongues that flicker independently.
    for (let t = 0; t < 4; t++) {
      const fl = Math.sin(time / (60 + t * 13) + k * 2 + id + t);
      const ox = (t - 1.5) * 3;
      const hgt = 7 + Math.round(fl * 2) + (t % 2 ? 0 : 3);
      b.fillStyle = '#c8381a';
      b.beginPath();
      b.ellipse(Math.round(fx + ox), Math.round(fy - hgt / 2), 3, hgt / 2 + 1, 0, 0, Math.PI * 2);
      b.fill();
      b.fillStyle = '#ff8a24';
      b.beginPath();
      b.ellipse(Math.round(fx + ox), Math.round(fy - hgt / 2 + 1), 2, hgt / 2 - 1, 0, 0, Math.PI * 2);
      b.fill();
    }
    b.fillStyle = '#ffe27a';
    b.fillRect(Math.round(fx - 2), Math.round(fy - 4), 4, 3);
    for (let j = 0; j < 3; j++) {
      const ph = (time / 2200 + j / 3 + u) % 1;
      puff(b, fx + ph * 8, fy - 10 - ph * 40, 3 + ph * 8, 0.4 * (1 - ph));
    }
  }
}

export function drawShots(b: Ctx, shots: Shot[], left: number, top: number): void {
  for (const s of shots) {
    const a = worldToScreen(s.x0, s.y0);
    const c = worldToScreen(s.x1, s.y1);
    const t = s.t;
    const lift = s.style === 'bullet' || s.style === 'beam' || s.style === 'flak' || s.style === 'bomb' ? 0 : s.style === 'sunbeam' || s.style === 'bolt' ? 0 : s.style === 'shell' || s.style === 'stone' || s.style === 'greatshot' || s.style === 'firepot' ? 34 : s.style === 'rocket' ? 10 : 18;
    const x = a.x + (c.x - a.x) * t - left;
    const y = a.y + (c.y - a.y) * t - top - 14 - Math.sin(t * Math.PI) * lift - s.alt * (1 - (s.style === 'bomb' ? t * t : t)) - (s.alt1 ?? 0) * t;
    switch (s.style) {
      case 'bolt':
      case 'arrow': {
        const dx = (c.x - a.x) * 0.06;
        const dy = (c.y - a.y) * 0.06 - Math.cos(t * Math.PI) * 3;
        b.strokeStyle = '#f4ecd0';
        b.lineWidth = s.style === 'bolt' ? 2 : 1;
        b.beginPath();
        b.moveTo(Math.round(x - dx) + 0.5, Math.round(y - dy) + 0.5);
        b.lineTo(Math.round(x) + 0.5, Math.round(y) + 0.5);
        b.stroke();
        break;
      }
      case 'stone':
        b.fillStyle = '#5a5a5a';
        b.fillRect(Math.round(x) - 1, Math.round(y) - 1, 3, 3);
        b.fillStyle = '#9a9a9a';
        b.fillRect(Math.round(x) - 1, Math.round(y) - 1, 1, 1);
        break;
      case 'bullet':
        b.fillStyle = '#ffe890';
        b.fillRect(Math.round(x) - 1, Math.round(y), 3, 1);
        if (t > 0.85) puff(b, c.x - left, c.y - top - 10, 2, 0.6, '255,220,140');
        break;
      case 'sunbeam':
      case 'beam':
        b.strokeStyle = `rgba(${s.style === 'sunbeam' ? '255,215,110' : '140,230,255'},${(1 - t).toFixed(2)})`;
        b.lineWidth = s.style === 'sunbeam' ? 2 : 1;
        b.beginPath();
        b.moveTo(a.x - left + 0.5, a.y - top - 14 - s.alt + 0.5);
        b.lineTo(c.x - left + 0.5, c.y - top - 10 - (s.alt1 ?? 0) + 0.5);
        b.stroke();
        break;
      case 'flak':
        b.fillStyle = '#ffe890';
        b.fillRect(Math.round(x) - 1, Math.round(y) - 1, 2, 2);
        if (t > 0.7) puff(b, c.x - left, c.y - top - 14 - (s.alt1 ?? 0), 4, 0.7, '60,56,52');
        break;
      case 'bomb':
        b.fillStyle = '#26282a';
        b.fillRect(Math.round(x) - 1, Math.round(y) - 2, 3, 4);
        if (t > 0.85) puff(b, c.x - left, c.y - top - 6, 12, 0.8, '255,150,50');
        break;
      case 'greatshot':
      case 'shell':
      case 'rocket':
        b.fillStyle = s.style === 'rocket' ? '#e8e0d0' : '#2a2a2a';
        b.fillRect(Math.round(x) - 1, Math.round(y) - 1, 3, 2);
        for (let k = 1; k <= 4; k++) {
          const tt = Math.max(0, t - k * 0.04);
          const xx = a.x + (c.x - a.x) * tt - left;
          const yy = a.y + (c.y - a.y) * tt - top - 14 - Math.sin(tt * Math.PI) * lift - s.alt * (1 - tt);
          puff(b, xx, yy, 1 + k * 0.5, 0.35 - k * 0.07, '200,200,200');
        }
        if (t > 0.8) {
          const e = (t - 0.8) / 0.2;
          puff(b, c.x - left, c.y - top - 6, 3 + e * 8, 0.8 * (1 - e), '255,170,60');
        }
        break;
      case 'firepot':
      case 'flame':
      case 'plasma': {
        const rgb = s.style !== 'plasma' ? ['255,220,120', '255,140,40', '200,60,20'] : ['210,255,250', '110,220,255', '60,110,230'];
        for (let k = 0; k < 5; k++) {
          const tt = Math.max(0, t - k * 0.09);
          puff(b, a.x + (c.x - a.x) * tt - left, a.y + (c.y - a.y) * tt - top - 14 - Math.sin(tt * Math.PI) * lift, 2 + tt * 5, 0.75 - k * 0.12, rgb[Math.min(2, k >> 1)]);
        }
        break;
      }
      case 'heal':
        for (let k = 0; k < 3; k++) {
          const yy = c.y - top - 16 - t * 14 - k * 4;
          b.fillStyle = `rgba(140,255,160,${(1 - t).toFixed(2)})`;
          b.fillRect(Math.round(c.x - left - 3 + k * 3), Math.round(yy), 1, 3);
          b.fillRect(Math.round(c.x - left - 4 + k * 3), Math.round(yy + 1), 3, 1);
        }
        break;
    }
  }
}

/** Soft dark vignette around the screen edge (drawn in screen space). */
export function drawVignette(ctx: Ctx, w: number, h: number): void {
  const g = ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.45, w / 2, h / 2, Math.max(w, h) * 0.75);
  g.addColorStop(0, 'rgba(0,0,0,0)');
  g.addColorStop(1, 'rgba(8,6,4,0.35)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);
}
