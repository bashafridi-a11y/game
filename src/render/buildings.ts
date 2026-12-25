import { TILE_H, TILE_W } from '../engine/iso';
import { hash2 } from '../engine/rng';
import { PAL } from './palette';
import { blob, makeCanvas, px, shadeHex, shadow, type Sprite } from './sprites';
import { outline } from './figure';

/**
 * Procedural building and soldier sprites for every era style:
 * 0 = primitive (Stone/Bronze/Iron), 1 = classic (Medieval/Gunpowder),
 * 2 = modern (Industrial/Modern/Nuclear).
 */
type Ctx = CanvasRenderingContext2D;

interface BoxStyle {
  wall: [string, string, string, string]; // lit, lit-alt, shade, mortar/line
  top: string;
  pattern: 'brick' | 'plank' | 'panel' | 'plain';
  roof: 'pyramid' | 'flat' | 'none';
  roofCols?: [string, string, string];
  windows?: string;
}

/** Isometric box: footprint centre (cx, cy) on the ground, half extents, wall height. */
export function isoBox(ctx: Ctx, cx: number, cy: number, halfW: number, halfH: number, height: number, st: BoxStyle): void {
  const face = (left: boolean) => {
    for (let x = left ? cx - halfW : cx; x <= (left ? cx : cx + halfW); x++) {
      const t = left ? (x - (cx - halfW)) / halfW : (cx + halfW - x) / halfW;
      const yb = cy + t * halfH;
      for (let y = Math.floor(yb - height); y <= yb; y++) {
        const ry = Math.floor(yb - y);
        let col = left ? st.wall[0] : st.wall[2];
        if (st.pattern === 'brick') {
          const row = Math.floor(ry / 4);
          const brick = (Math.floor((x + (row & 1) * 4) / 8) & 1) === 0;
          col = ry % 4 === 0 ? st.wall[3] : left ? (brick ? st.wall[0] : st.wall[1]) : brick ? st.wall[2] : shadeHex(st.wall[2], 0.9);
        } else if (st.pattern === 'plank') {
          col = x % 6 === 0 ? st.wall[3] : left ? st.wall[0] : st.wall[2];
          if (hash2(x, y, 3) > 0.94) col = st.wall[1];
        } else if (st.pattern === 'panel') {
          col = ry % 10 === 0 || x % 12 === 0 ? st.wall[3] : left ? st.wall[0] : st.wall[2];
        }
        const win = st.windows && ry % 12 >= 5 && ry % 12 <= 8 && Math.abs(x - cx) % 10 >= 3 && Math.abs(x - cx) % 10 <= 5 && ry < height - 4 && ry > 3;
        if (win) {
          // Window with a lit pane and a sill.
          col = ry % 12 === 8 ? '#d8cca8' : ry % 12 === 5 && Math.abs(x - cx) % 10 === 3 ? shadeHex(st.windows!, 1.8) : st.windows!;
          px(ctx, x, y, col);
          continue;
        }
        // Ambient occlusion near the ground, light near the top, fine grain, and a lit corner edge.
        let f = 0.8 + 0.2 * Math.min(1, ry / 10) + (hash2(x, y, 17) - 0.5) * 0.08;
        if (ry > height - 3) f *= 1.08;
        if (Math.abs(x - cx) < 1) f *= left ? 1.12 : 0.9;
        px(ctx, x, y, shadeHex(col, f));
      }
    }
  };
  face(true);
  face(false);
  const topY = cy - height;
  if (st.roof === 'pyramid' && st.roofCols) {
    const apex = topY - halfH * 1.6;
    tri(ctx, cx - halfW - 2, topY, cx, topY + halfH + 1, cx, apex, st.roofCols[0]);
    tri(ctx, cx, topY + halfH + 1, cx + halfW + 2, topY, cx, apex, st.roofCols[1]);
    // Shingle courses: darker lines parallel to the eaves, with staggered gaps.
    for (let r = 4; r < topY + halfH - apex; r += 4) {
      const t = r / (topY + halfH + 1 - apex);
      const yA = apex + r;
      for (const side of [-1, 1]) {
        const ex = cx + side * (halfW + 2) * t;
        const ey = apex + (topY - apex) * t;
        const n = Math.ceil(Math.abs(ex - cx));
        for (let i = 0; i <= n; i++) {
          if ((i + r) % 7 === 0) continue;
          const xx = cx + (side * i);
          const yy = yA + (ey - yA) * (i / Math.max(1, n));
          px(ctx, xx, yy, shadeHex(side < 0 ? st.roofCols[0] : st.roofCols[1], 0.78));
        }
      }
    }
    ctx.strokeStyle = st.roofCols[2];
    ctx.beginPath();
    ctx.moveTo(cx + 0.5, apex);
    ctx.lineTo(cx + 0.5, topY + halfH + 1);
    ctx.stroke();
  } else {
    ctx.fillStyle = st.top;
    ctx.beginPath();
    ctx.moveTo(cx, topY - halfH);
    ctx.lineTo(cx + halfW, topY);
    ctx.lineTo(cx, topY + halfH);
    ctx.lineTo(cx - halfW, topY);
    ctx.closePath();
    ctx.fill();
    if (st.roof === 'flat') {
      // Parapet edge.
      ctx.strokeStyle = st.wall[3];
      ctx.stroke();
    }
  }
  ctx.strokeStyle = PAL.outline;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(cx - halfW + 0.5, topY);
  ctx.lineTo(cx - halfW + 0.5, cy);
  ctx.lineTo(cx + 0.5, cy + halfH);
  ctx.lineTo(cx + halfW + 0.5, cy);
  ctx.lineTo(cx + halfW + 0.5, topY);
  ctx.stroke();
}

function tri(ctx: Ctx, x1: number, y1: number, x2: number, y2: number, x3: number, y3: number, col: string): void {
  ctx.fillStyle = col;
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.lineTo(x3, y3);
  ctx.closePath();
  ctx.fill();
}

function ground(ctx: Ctx, ox: number, oy: number, size: number, col: string): void {
  const fw = size * TILE_W;
  const fh = size * TILE_H;
  ctx.fillStyle = col;
  ctx.beginPath();
  ctx.moveTo(ox, oy);
  ctx.lineTo(ox + fw / 2, oy + fh / 2);
  ctx.lineTo(ox, oy + fh);
  ctx.lineTo(ox - fw / 2, oy + fh / 2);
  ctx.closePath();
  ctx.fill();
}

function flag(ctx: Ctx, x: number, y: number, color: string, h = 18): void {
  px(ctx, x, y - h, '#2a2016', 1, h);
  px(ctx, x + 1, y - h, color, 9, 6);
  px(ctx, x + 1, y - h + 5, shadeHex(color, 0.7), 9, 1);
}

/** Dome hut made of hides (primitive dwellings). */
export function hut(ctx: Ctx, cx: number, by: number, r: number, hgt: number, salt: number): void {
  shadow(ctx, cx + 4, by, r + 4, r / 2.4);
  for (let y = 0; y < hgt; y++) {
    const span = r * Math.sqrt(1 - Math.pow(1 - y / hgt, 2));
    for (let x = -span; x <= span; x++) {
      const stripe = Math.floor((x + r) / 5) & 1;
      const lit = x < -span / 4;
      const base = lit ? (stripe ? '#c79a62' : '#b5874f') : stripe ? '#9a7040' : '#875f33';
      px(ctx, cx + x, by - hgt + y, hash2(Math.round(x + cx), y, salt) > 0.93 ? '#5e4024' : base);
    }
  }
  px(ctx, cx - 2, by - hgt - 5, '#4a3018', 1, 6);
  px(ctx, cx + 2, by - hgt - 4, '#4a3018', 1, 5);
  px(ctx, cx - 3, by - 9, '#2a1a0e', 6, 9);
}

const STYLE_BOX: Record<number, Record<'house' | 'storehouse' | 'barracks' | 'capital', BoxStyle>> = {
  1: {
    house: { wall: ['#d8c8a0', '#c9b88e', '#a89770', '#5a4630'], top: '#844a33', pattern: 'plank', roof: 'pyramid', roofCols: ['#9a5a3a', '#6b3b2a', '#3a2016'] },
    storehouse: { wall: ['#9c7a4c', '#8a6a40', '#6e5232', '#3a2816'], top: '#6b5a3a', pattern: 'plank', roof: 'pyramid', roofCols: ['#8a7a5a', '#6a5a3a', '#3a2a1a'] },
    barracks: { wall: PAL.wall as [string, string, string, string], top: '#8a8070', pattern: 'brick', roof: 'pyramid', roofCols: ['#7a4a3a', '#5a3428', '#2a1810'] },
    capital: { wall: PAL.wall as [string, string, string, string], top: '#8a8070', pattern: 'brick', roof: 'none' },
  },
  2: {
    house: { wall: ['#b5563c', '#a44a32', '#7e3826', '#e8dcc8'], top: '#5a5a5a', pattern: 'brick', roof: 'flat', windows: '#2a3a4a' },
    storehouse: { wall: ['#9aa3a8', '#8a9398', '#6a7378', '#4a5358'], top: '#7a8388', pattern: 'panel', roof: 'flat' },
    barracks: { wall: ['#7a7f55', '#6e734a', '#555a38', '#3a3e26'], top: '#6a6f48', pattern: 'panel', roof: 'flat', windows: '#1e2418' },
    capital: { wall: ['#c8c8c0', '#b8b8b0', '#8e8e88', '#6a6a66'], top: '#9a9a94', pattern: 'panel', roof: 'flat', windows: '#2a3a52' },
  },
};

export type BuildingArt = 'house' | 'storehouse' | 'barracks' | 'capital' | 'farm' | 'factory' | 'airfield' | 'silo' | 'wall' | 'gate' | 'tower' | 'bombard' | 'flak' | 'rocketpost' | 'rockettower' | 'missilesite' | 'castle' | 'lumberyard' | 'quarry' | 'stable' | 'workshop' | 'repairshop' | 'academy' | 'market' | 'mint' | 'satstation';

const FORT_BOX: Record<number, BoxStyle> = {
  0: { wall: ['#8a6234', '#7a5428', '#5e4020', '#3a2814'], top: '#9a7040', pattern: 'plank', roof: 'none' },
  1: { wall: PAL.wall as [string, string, string, string], top: '#8a8070', pattern: 'brick', roof: 'none' },
  2: { wall: ['#c8c4b8', '#b8b4a8', '#8e8a80', '#6a6660'], top: '#a8a49a', pattern: 'panel', roof: 'none' },
};

/** The special towers: each carries its weapon on the roof so the icons are easy to tell apart. */
function towerSprite(ctx: CanvasRenderingContext2D, kind: 'bombard' | 'flak' | 'rocketpost' | 'rockettower' | 'missilesite', style: number, ox: number, front: number, color: string): void {
  const box = FORT_BOX[style];
  const low = kind === 'flak' || kind === 'rocketpost' || kind === 'missilesite';
  const wide = kind === 'bombard' || low;
  const height = low ? 12 : wide ? 32 : 42;
  const hw = wide ? 24 : 17;
  const hh = wide ? 12 : 8;
  const footY = front - 22;
  isoBox(ctx, ox, footY, hw, hh, height, box);
  const top = footY - height;
  flag(ctx, ox - hw + 4, top + 4, color, 14);
  const wood = style === 2 ? '#4a5358' : '#6e4a28';
  const metal = style === 2 ? '#2a3034' : '#3a3a3a';
  if (kind === 'bombard') {
    if (style === 0) {
      // Throwing arm with a boulder.
      px(ctx, ox - 12, top - 2, wood, 26, 3);
      for (let i = 0; i < 20; i++) px(ctx, ox + 8 - i, top - 2 - i, wood, 3, 2);
      blob(ctx, ox - 13, top - 24, 6, 6, (dx) => (dx < 0 ? '#a8a49a' : '#6f6b64'));
    } else {
      // One very large gun.
      px(ctx, ox - 10, top - 4, wood, 20, 6);
      for (let i = 0; i < 26; i++) px(ctx, ox - 8 + i, top - 6 - (i >> 1), metal, 2, 9);
      px(ctx, ox + 17, top - 20, '#8a8a8a', 3, 11);
    }
  } else if (kind === 'rocketpost' || kind === 'rockettower') {
    // A tilted block of tubes with red-tipped rockets.
    px(ctx, ox - 5, top - 8, metal, 10, 10);
    for (let i = 0; i < 4; i++) for (let j = 0; j < 14; j++) px(ctx, ox - 16 + i * 6 + j, top - 8 - j + i * 3, i % 2 ? '#59603f' : '#6e774f', 5, 6);
    for (let i = 0; i < 4; i++) {
      blob(ctx, ox + i * 6, top - 21 + i * 3, 3, 3, () => '#23261c');
      px(ctx, ox - 1 + i * 6, top - 22 + i * 3, '#d2452e', 2, 2);
    }
    px(ctx, ox - 14, top - 2, color, 22, 3);
  } else if (kind === 'missilesite') {
    // One great missile raised on its rail.
    for (let i = 0; i < 34; i++) px(ctx, ox - 16 + (i >> 1), top - 2 - i, metal, 5, 2);
    for (let i = 0; i < 40; i++) px(ctx, ox - 13 + (i >> 1), top - 6 - i, i > 33 ? '#c23a28' : i > 24 && i < 28 ? color : '#e6e2d6', i > 37 ? 4 : 8, 2);
    px(ctx, ox - 17, top - 12, '#59603f', 5, 8);
    px(ctx, ox - 3, top - 6, '#59603f', 5, 8);
  } else {
    // Two long guns pointing at the sky behind sandbags.
    for (const o of [-7, 5]) for (let i = 0; i < 30; i++) px(ctx, ox + o + (i >> 1) - 6, top - 6 - i, i > 25 ? '#1a1e20' : metal, 4, 2);
    px(ctx, ox - 14, top - 10, '#59603f', 24, 10);
    px(ctx, ox - 14, top - 5, color, 24, 3);
    for (let i = 0; i < 6; i++) blob(ctx, ox - 20 + i * 8, top + 7 - Math.abs(i - 2.5) * 2, 5, 3, (_, dy) => (dy < 0 ? '#c4b488' : '#94845a'));
  }
}

/** Castle: four corner towers round a tall keep. */
function castleSprite(ctx: CanvasRenderingContext2D, style: number, ox: number, oy: number, front: number, fw: number, fh: number, color: string): void {
  const st = FORT_BOX[Math.max(1, style)];
  const midY = oy + fh / 2;
  const tower = (x: number, y: number, h: number): void => {
    isoBox(ctx, x, y, 15, 7, h, st);
    if (style < 2) for (let i = 0; i < 16; i++) px(ctx, x - i, y - h - 26 + i, i % 4 ? '#5a6a78' : '#44525e', i * 2 + 1, 1);
    else px(ctx, x - 2, y - h - 20, '#2a3034', 18, 4);
  };
  tower(ox, midY - fh / 2 + 16, 44);
  isoBox(ctx, ox, midY, fw / 2 - 30, fh / 2 - 15, 24, st);
  isoBox(ctx, ox, midY, 34, 17, 74, st);
  for (const dx of [-16, -6, 5, 15]) px(ctx, ox + dx, midY - 44, '#1e1e1e', 2, 8);
  flag(ctx, ox, midY - 74, color, 24);
  tower(ox - fw / 2 + 32, midY, 44);
  tower(ox + fw / 2 - 32, midY, 44);
  tower(ox, front - 16, 40);
  px(ctx, ox - 46, front - 54, color, 8, 14);
  px(ctx, ox + 38, front - 54, color, 8, 14);
}

/** The work yards, stables, siege workshop and academy: each shows the tool of its trade. */
function worksSprite(ctx: CanvasRenderingContext2D, kind: 'lumberyard' | 'quarry' | 'stable' | 'workshop' | 'repairshop' | 'academy' | 'market' | 'mint', style: number, ox: number, front: number, fw: number, fh: number, color: string): void {
  const modern = style === 2;
  const plank: BoxStyle = modern
    ? { wall: ['#9aa3a8', '#8a9398', '#6a7378', '#4a5358'], top: '#7a8388', pattern: 'panel', roof: 'flat' }
    : { wall: ['#a07a4a', '#8a6a40', '#6e5232', '#3a2816'], top: '#6b5a3a', pattern: 'plank', roof: 'pyramid', roofCols: style ? ['#a0563a', '#7a3e2a', '#3a2016'] : ['#c09a5a', '#94743e', '#4a3818'] };
  const wood = '#7a5230';
  if (kind === 'lumberyard') {
    isoBox(ctx, ox - 10, front - 26, 20, 10, 16, plank);
    // Stacked logs, cut ends toward us.
    for (const [i, row] of [3, 2, 1].entries())
      for (let k = 0; k < row; k++) {
        const x = ox + 8 + k * 9 + i * 4.5;
        const y = front - 14 - i * 8;
        px(ctx, x - 6, y - 7, '#5e3e22', 8, 8);
        blob(ctx, x + 2, y - 3, 4, 4, (dx, dy) => (dx * dx + dy * dy < 4 ? '#b98a50' : '#e2bd86'));
      }
    flag(ctx, ox - 28, front - 34, color, 18);
  } else if (kind === 'quarry') {
    blob(ctx, ox, front - 20, 27, 11, (_dx, dy) => (dy < -4 ? '#7c7a74' : dy < 0 ? '#5e5c57' : '#46443f'));
    for (const [x, y, w, h] of [[-24, -20, 13, 10], [-14, -13, 14, 10], [2, -10, 12, 9], [-8, -22, 11, 8]]) {
      px(ctx, ox + x, front + y - h, '#d3d5d3', w, 3);
      px(ctx, ox + x, front + y - h + 3, '#a3a7a8', w, h - 3);
    }
    blob(ctx, ox + 19, front - 14, 6, 5, (dx) => (dx < 0 ? '#ffd968' : '#c98a22'));
    // A lifting crane over the pit.
    const beam = modern ? '#e0a020' : wood;
    px(ctx, ox + 5, front - 58, beam, 3, 40);
    for (let i = 0; i < 24; i++) px(ctx, ox + 7 - i, front - 58 + (i >> 2), beam, 2, 3);
    px(ctx, ox - 15, front - 52, '#d8caa0', 1, 14);
    px(ctx, ox - 19, front - 39, '#d3d5d3', 9, 6);
    flag(ctx, ox + 25, front - 24, color, 16);
  } else if (kind === 'stable') {
    isoBox(ctx, ox, front - 16, fw / 2 - 22, fh / 2 - 12, 26, plank);
    // Open stalls and a horseshoe sign.
    for (const x of [-46, -30, -14]) px(ctx, ox + x + 4, front - 34 + (x + 46) / 4, '#1e140c', 11, 15);
    ctx.strokeStyle = '#2a1a0e';
    ctx.lineWidth = 8;
    ctx.beginPath();
    ctx.arc(ox + 26, front - 40, 12, Math.PI * 0.75, Math.PI * 2.25);
    ctx.stroke();
    ctx.strokeStyle = modern ? '#d8dde2' : '#e0b860';
    ctx.lineWidth = 5;
    ctx.stroke();
    flag(ctx, ox, front - 72, color, 22);
  } else if (kind === 'workshop') {
    isoBox(ctx, ox + 14, front - 26, fw / 2 - 34, fh / 2 - 16, 26, plank);
    // An engine on its wheels out front.
    px(ctx, ox - 40, front - 26, wood, 40, 5);
    for (let i = 0; i < 26; i++) px(ctx, ox - 14 - i, front - 28 - i, modern ? '#4a5358' : wood, 4, 3);
    blob(ctx, ox - 40, front - 55, 5, 5, (dx) => (dx < 0 ? '#c8c6be' : '#7a7770'));
    for (const x of [-34, -8]) {
      blob(ctx, ox + x, front - 18, 8, 8, () => '#3a2414');
      blob(ctx, ox + x, front - 18, 5, 5, () => '#b98a50');
      blob(ctx, ox + x, front - 18, 2, 2, () => '#3a2414');
    }
    flag(ctx, ox + 40, front - 52, color, 20);
  } else if (kind === 'repairshop') {
    isoBox(ctx, ox, front - 22, fw / 2 - 26, fh / 2 - 13, 26, plank);
    // Two open bays, a spare wheel and a great spanner for a sign.
    for (const x of [-44, -22]) px(ctx, ox + x, front - 44 + (x + 44) / 2, '#1e140c', 16, 22);
    blob(ctx, ox + 30, front - 16, 9, 9, () => '#2a2018');
    blob(ctx, ox + 30, front - 16, 5, 5, () => (modern ? '#c8ced2' : '#b98a50'));
    ctx.lineCap = 'round';
    for (const [w, c] of [[9, '#2a1a0e'], [5, '#e8edf0']] as const) {
      ctx.strokeStyle = c;
      ctx.lineWidth = w;
      ctx.beginPath();
      ctx.moveTo(ox + 8, front - 42);
      ctx.lineTo(ox + 24, front - 62);
      ctx.moveTo(ox + 33, front - 66);
      ctx.arc(ox + 28, front - 67, 6, 0.2, Math.PI * 1.45);
      ctx.stroke();
    }
    flag(ctx, ox - 40, front - 56, color, 20);
  } else if (kind === 'market') {
    // Three striped stalls heaped with goods.
    for (const [x, y, c] of [[-34, -34, color], [30, -36, '#c9883a'], [-4, -10, color]] as const) {
      const [bx, by] = [ox + x, front + y];
      for (const e of [-19, 17]) px(ctx, bx + e, by - 34, wood, 3, 34);
      px(ctx, bx - 20, by - 14, modern ? '#8a9398' : '#a07a4a', 41, 5);
      px(ctx, bx - 18, by - 9, modern ? '#4a5358' : '#6e5232', 37, 8);
      for (let i = 0; i < 4; i++) blob(ctx, bx - 13 + i * 9, by - 17, 4, 4, () => ['#c2412e', '#e0b84e', '#6f9f45', '#d98a2b'][i]);
      for (let i = 0; i < 8; i++) {
        px(ctx, bx - 24 + i * 6, by - 46, i % 2 ? '#efe6d0' : c, 6, 13);
        px(ctx, bx - 23 + i * 6, by - 33, i % 2 ? '#cfc6b0' : c, 4, 3);
      }
    }
    flag(ctx, ox + 2, front - 62, color, 20);
  } else if (kind === 'mint') {
    // A strongroom under a great coin.
    const stone: BoxStyle = { wall: modern ? ['#c6cace', '#aeb4b8', '#868e94', '#4a5358'] : ['#c8bda6', '#b3a78e', '#857a64', '#4c4434'], top: '#8d8676', pattern: 'panel', roof: 'none' };
    isoBox(ctx, ox, front - 12, fw / 2 - 26, fh / 2 - 13, 32, stone);
    px(ctx, ox - 32, front - 36, '#2a1a0e', 14, 20);
    const y = front - 66;
    blob(ctx, ox, y, 21, 21, () => '#6e4a0e');
    blob(ctx, ox, y, 19, 19, (dx, dy) => (dx + dy < -8 ? '#fff0b0' : dx + dy < 10 ? '#f0c040' : '#c08a20'));
    blob(ctx, ox, y, 14, 14, () => '#b98218');
    blob(ctx, ox, y, 12, 12, (dx, dy) => (dx + dy < 0 ? '#f7d25e' : '#e0ac30'));
    px(ctx, ox - 4, y - 4, '#8a5c10', 9, 9);
    for (let i = 0; i < 3; i++) blob(ctx, ox + 22 + i * 9, front - 18 - i * 3, 5, 3, () => '#f0c040');
    flag(ctx, ox + 40, front - 44, color, 20);
  } else {
    // Academy: a columned front under a pediment or dome.
    const stone: BoxStyle = { wall: style ? ['#e8e2d2', '#d8d0bc', '#a8a08c', '#6a6250'] : ['#d8b888', '#c4a272', '#957648', '#54401f'], top: '#c8c0ac', pattern: 'panel', roof: 'none' };
    isoBox(ctx, ox, front - 12, fw / 2 - 20, fh / 2 - 10, 8, stone);
    isoBox(ctx, ox, front - 24, fw / 2 - 34, fh / 2 - 17, 28, stone);
    for (let i = 0; i < 4; i++) {
      px(ctx, ox - 44 + i * 13, front - 50 + i * 5, '#fbf6e8', 5, 28);
      px(ctx, ox + 5 + i * 13, front - 35 - i * 5, '#cfc6b0', 5, 28);
    }
    const domeCol = modern ? ['#bfe4ee', '#6aa8bc'] : style ? ['#6f9a8c', '#466e62'] : ['#c09a5a', '#8a6c38'];
    blob(ctx, ox, front - 64, 24, 18, (dx) => domeCol[dx < 0 ? 0 : 1]);
    px(ctx, ox - 2, front - 90, '#e0b860', 4, 10);
    flag(ctx, ox + 34, front - 56, color, 20);
  }
}

/** Building sprite for a kind/era style/owner colour. Anchor = footprint top corner. */
export function buildingSprite(kind: BuildingArt, style: number, color: string, size: number): Sprite {
  const fw = size * TILE_W;
  const fh = size * TILE_H;
  const extra = 110;
  const [c, ctx] = makeCanvas(fw + 4, fh + extra);
  const ox = (fw + 4) / 2;
  const oy = extra;
  const midY = oy + fh / 2;
  const front = oy + fh;
  if (kind === 'bombard' || kind === 'flak' || kind === 'rocketpost' || kind === 'rockettower' || kind === 'missilesite') {
    towerSprite(ctx, kind, style, ox, front, color);
    return { canvas: c, ax: ox, ay: oy };
  }
  if (kind === 'castle') {
    castleSprite(ctx, style, ox, oy, front, fw, fh, color);
    return { canvas: c, ax: ox, ay: oy };
  }
  if (kind === 'wall' || kind === 'gate' || kind === 'tower') {
    // Fortifications: a block of palisade, masonry or concrete; towers carry a banner.
    const st = FORT_BOX[style];
    const inset = kind === 'tower' ? 8 : 6;
    const height = kind === 'tower' ? 48 : kind === 'gate' ? 24 : 18;
    isoBox(ctx, ox, front - inset, fw / 2 - inset * 2 + 2, fh / 2 - inset + 2, height, st);
    if (kind === 'gate') px(ctx, ox - 4, front - inset - 14, '#2a1a0e', 8, 14);
    if (kind === 'tower') flag(ctx, ox, front - inset - height - fh / 2 + inset, color, 20);
    return { canvas: c, ax: ox, ay: oy };
  }
  if (kind === 'farm') {
    // Tilled field with furrows and corner stakes (crops appear once finished).
    ground(ctx, ox, oy, size, '#6e5232');
    for (let k = 1; k < 8; k++) {
      const t = k / 8;
      ctx.strokeStyle = '#4e3820';
      ctx.beginPath();
      ctx.moveTo(ox - fw / 2 + t * fw / 2, midY - t * fh / 2 + 0.5);
      ctx.lineTo(ox + t * fw / 2, midY + fh / 2 - t * fh / 2 + 0.5);
      ctx.stroke();
    }
    for (const [dx, dy] of [[0, 0], [fw / 2, fh / 2], [0, fh], [-fw / 2, fh / 2]]) px(ctx, ox + dx - 1, oy + dy - 8, '#8a6234', 2, 8);
    flag(ctx, ox + fw / 2 - 4, midY - 2, color, 12);
    return { canvas: c, ax: ox, ay: oy };
  }
  if (kind === 'factory' || kind === 'airfield' || kind === 'silo') {
    ground(ctx, ox, oy, size, 'rgba(0,0,0,0)');
    const inset = 10;
    if (kind === 'factory') {
      const st: BoxStyle = { wall: ['#8a5a44', '#7a4e3a', '#5e3a2a', '#3a2418'], top: '#5a5a5a', pattern: 'brick', roof: 'flat', windows: '#e0c070' };
      isoBox(ctx, ox, front - inset, fw / 2 - inset * 2, fh / 2 - inset, 30, st);
      const topY = front - inset - 30;
      for (const [dx, h] of [[-14, 34], [0, 42], [14, 30]]) {
        px(ctx, ox + dx - 3, topY - h + 6, '#4a4a4a', 6, h);
        px(ctx, ox + dx - 3, topY - h + 6, '#c8312b', 6, 2);
        px(ctx, ox + dx - 4, topY - h, '#9a9a9a', 8, 3); // smoke puff
      }
      flag(ctx, ox + 24, topY + 8, color, 18);
    } else if (kind === 'airfield') {
      // Paved field, runway along x with bays on both sides, hangar and control tower at the back.
      const at = (u: number, v: number): [number, number] => [ox + ((u - v) * fw) / 2, midY + ((u + v - 1) * fh) / 2];
      const quad = (u0: number, v0: number, u1: number, v1: number, color: string) => {
        ctx.fillStyle = color;
        ctx.beginPath();
        for (const [u, v] of [[u0, v0], [u1, v0], [u1, v1], [u0, v1]]) ctx.lineTo(...at(u, v));
        ctx.fill();
      };
      quad(0.02, 0.02, 0.98, 0.98, '#8e8a80');
      quad(0.02, 0.45, 0.98, 0.63, '#3a3a3a');
      for (let k = 0; k < 7; k++) quad(0.08 + k * 0.13, 0.53, 0.15 + k * 0.13, 0.55, '#e8e8e0');
      for (let k = 0; k < 4; k++) for (const v of [0.24, 0.67]) quad(0.05 + k * 0.24, v, 0.23 + k * 0.24, v + 0.18, '#55534e');
      const st: BoxStyle = { wall: ['#c8c8c0', '#b8b8b0', '#8e8e88', '#6a6a66'], top: '#9a9a94', pattern: 'panel', roof: 'flat', windows: '#2a3a52' };
      const [hx, hy] = at(0.3, 0.2);
      isoBox(ctx, hx, hy, 26, 13, 20, st);
      const [tx, ty] = at(0.84, 0.18);
      isoBox(ctx, tx, ty, 9, 5, 44, st);
      px(ctx, tx - 9, ty - 58, '#6ab0d8', 18, 8); // tower cab
      px(ctx, tx - 10, ty - 61, '#5a5a5a', 20, 3);
      flag(ctx, tx, ty - 62, color, 16);
    } else {
      // Silo: concrete pad, hazard ring, sliding hatch with the warhead visible.
      blob(ctx, ox, midY, fw / 2 - 12, fh / 2 - 6, (dx, dy) => ((Math.floor((Math.atan2(dy, dx) + 4) * 4) & 1) ? '#e0c030' : '#2a2a2a'));
      blob(ctx, ox, midY, fw / 2 - 18, fh / 2 - 10, (dx) => (dx < 0 ? '#a8a8a0' : '#8a8a84'));
      blob(ctx, ox, midY - 2, 10, 5, () => '#1e1e1e');
      px(ctx, ox - 3, midY - 22, '#d8d8d8', 6, 18);
      px(ctx, ox - 2, midY - 26, '#c8312b', 4, 4);
      px(ctx, ox + 3, midY - 20, '#a8a8a8', 1, 16);
      flag(ctx, ox + fw / 2 - 12, midY, color, 18);
    }
    return { canvas: c, ax: ox, ay: oy };
  }
  if (kind === 'satstation') {
    // Concrete pad, control hut and one big white dish turned to the sky.
    ground(ctx, ox, oy, size, '#a8a59c');
    const st: BoxStyle = { wall: ['#d8d4c8', '#c6c2b6', '#9c988e', '#74716a'], top: '#a4a29a', pattern: 'panel', roof: 'flat', windows: '#2a3a52' };
    isoBox(ctx, ox + 24, front - 20, 20, 10, 18, st);
    px(ctx, ox + 8, front - 34, color, 32, 3);
    const [dx, dy] = [ox - 12, midY - 34];
    for (let i = 0; i < 30; i++) px(ctx, dx - 3 - (i >> 2), dy + 6 + i, i % 4 ? '#7c838a' : '#5c636a', 7 + (i >> 1), 1);
    // The bowl: a tilted ellipse, lit rim, shaded hollow, feed on its struts.
    const oval = (rx: number, ry: number, ex: number, ey: number, fill: string) => {
      ctx.fillStyle = fill;
      ctx.beginPath();
      ctx.ellipse(ex, ey, rx, ry, -0.62, 0, Math.PI * 2);
      ctx.fill();
    };
    oval(30, 23, dx - 2, dy + 3, '#8f979c');
    oval(30, 22, dx, dy, '#f4f4ee');
    oval(27, 19, dx, dy, '#c3cace');
    oval(20, 13, dx + 3, dy + 3, '#dfe4e5');
    ctx.strokeStyle = '#4a5158';
    ctx.lineWidth = 1.5;
    for (const [sx, sy] of [[-20, 12], [22, -12], [10, 14]]) {
      ctx.beginPath();
      ctx.moveTo(dx + sx, dy + sy);
      ctx.lineTo(dx + 14, dy - 22);
      ctx.stroke();
    }
    blob(ctx, dx + 14, dy - 22, 4, 4, () => '#c8312b');
    flag(ctx, ox + fw / 2 - 16, midY, color, 18);
    return { canvas: c, ax: ox, ay: oy };
  }
  if (kind === 'lumberyard' || kind === 'quarry' || kind === 'stable' || kind === 'workshop' || kind === 'repairshop' || kind === 'academy' || kind === 'market' || kind === 'mint') {
    worksSprite(ctx, kind, style, ox, front, fw, fh, color);
    return { canvas: c, ax: ox, ay: oy };
  }
  if (style === 0) {
    if (kind === 'house') {
      hut(ctx, ox, front - 14, 18, 24, 11);
    } else if (kind === 'storehouse') {
      // Lean-to with log pile and baskets.
      for (let k = 0; k < 5; k++) {
        const y = midY + 2 - k * 4;
        px(ctx, ox - 24 + k * 2, y, PAL.bark[k % 2], 30 - k * 4, 4);
        px(ctx, ox - 24 + k * 2, y, '#c8a06a', 2, 4);
      }
      blob(ctx, ox + 16, midY + 10, 7, 5, (dx) => (dx < 0 ? '#b88a4a' : '#8a6234'));
      px(ctx, ox - 2, midY - 30, '#4a3018', 2, 30);
      px(ctx, ox + 22, midY - 18, '#4a3018', 2, 18);
      tri(ctx, ox - 8, midY - 30, ox + 30, midY - 18, ox + 26, midY - 24, '#a07848');
      tri(ctx, ox - 8, midY - 30, ox - 6, midY - 22, ox + 30, midY - 18, '#8a6234');
    } else {
      // War camp: palisade ring around a hut with a banner.
      hut(ctx, ox, midY + 6, 22, 30, 21);
      for (let a = 0; a < 40; a++) {
        const t = (a / 40) * Math.PI * 2;
        if (Math.sin(t) > 0.2 && Math.abs(Math.cos(t)) < 0.35) continue; // gate gap
        const x = ox + Math.cos(t) * (fw / 2 - 12);
        const y = midY + Math.sin(t) * (fh / 2 - 6);
        px(ctx, x, y - 16, '#6e4a28', 3, 16);
        px(ctx, x, y - 18, '#8a6234', 3, 2);
      }
      flag(ctx, ox + 26, midY - 6, color, 26);
    }
    return { canvas: c, ax: ox, ay: oy };
  }
  const st = STYLE_BOX[style][kind];
  const inset = size === 2 ? 8 : 10;
  const height = kind === 'house' ? 26 : kind === 'storehouse' ? 24 : kind === 'capital' ? 52 : 34;
  isoBox(ctx, ox, front - inset, fw / 2 - inset * 2, fh / 2 - inset, height, st);
  const topY = front - inset - height;
  if (kind === 'storehouse') {
    // Crates out front.
    for (const [dx, dy] of [[-18, -4], [-8, 2], [10, 0]]) {
      px(ctx, ox + dx, front + dy - 14, style === 2 ? '#5a7a9a' : '#a07a4a', 8, 7);
      px(ctx, ox + dx, front + dy - 14, style === 2 ? '#7a9aba' : '#c09a6a', 8, 1);
    }
  }
  if (kind === 'barracks') flag(ctx, ox, topY - fh / 2 + inset - (st.roof === 'pyramid' ? 22 : 0), color, 22);
  if (kind === 'capital') {
    // Modern HQ: second tier, antenna, rooftop pad.
    isoBox(ctx, ox, topY + fh / 2 - inset, fw / 5, fh / 5, 30, st);
    const t2 = topY + fh / 2 - inset - 30;
    px(ctx, ox, t2 - 34, '#3a3a3a', 1, 34);
    px(ctx, ox - 3, t2 - 34, '#c8312b', 7, 2);
    flag(ctx, ox + 14, t2 + 4, color, 20);
  }
  if (kind === 'house' && style === 1) px(ctx, ox - fw / 4 + 4, front - inset - fh / 4 - 6, '#3a2414', 5, 9);
  return { canvas: c, ax: ox, ay: oy };
}

/** Worker/soldier figure. role: 0 worker, 1 melee, 2 ranged. */
export function unitSprite(color: string, style: number, role: 0 | 1 | 2): Sprite {
  const [c, ctx] = makeCanvas(24, 28);
  const X = 4; // left padding for weapons
  shadow(ctx, X + 8, 25, 5, 2);
  const o = PAL.outline;
  const legs = style === 2 ? '#3e4430' : '#4a3a28';
  px(ctx, X + 5, 19, legs, 2, 5);
  px(ctx, X + 9, 19, legs, 2, 5);
  px(ctx, X + 4, 24, o, 3, 1);
  px(ctx, X + 9, 24, o, 3, 1);
  // Torso: primitive soldiers wear furs with an owner-coloured sash.
  const body = role > 0 && style === 0 ? '#8a6a44' : color;
  px(ctx, X + 4, 11, body, 8, 9);
  px(ctx, X + 10, 11, shadeHex(body.startsWith('#') ? body : '#888888', 0.7), 2, 9);
  if (role > 0 && style === 0) px(ctx, X + 4, 13, color, 8, 2);
  px(ctx, X + 4, 15, '#5a3d20', 8, 1);
  px(ctx, X + 3, 12, PAL.skin, 1, 5);
  px(ctx, X + 12, 12, PAL.skin, 1, 5);
  // Head.
  px(ctx, X + 6, 7, PAL.skin, 4, 4);
  px(ctx, X + 8, 8, o);
  if (role === 0) {
    const hat = style === 2 ? '#f2c230' : '#c8a656';
    px(ctx, X + 4, 6, hat, 8, 1);
    px(ctx, X + 6, 4, style === 2 ? '#e0b020' : '#d9b866', 4, 2);
  } else if (style === 0) {
    px(ctx, X + 6, 6, '#3a2414', 4, 2); // hair
  } else {
    const helm = style === 1 ? '#a8a8a8' : '#5a6440';
    px(ctx, X + 5, 5, helm, 6, 3);
    px(ctx, X + 6, 4, shadeHex(helm, 1.2), 4, 1);
  }
  if (role === 1) {
    if (style === 0) px(ctx, X + 13, 6, '#6e4a28', 2, 10); // club
    else if (style === 1) {
      px(ctx, X + 13, 3, '#d8d8e0', 1, 12); // blade
      px(ctx, X + 12, 13, '#5a3d20', 3, 1);
      px(ctx, X + 1, 11, color, 3, 8); // shield
      px(ctx, X + 1, 11, shadeHex(color, 1.3), 1, 8);
    } else {
      px(ctx, X + 6, 13, '#2a2a2a', 12, 2); // rifle
      px(ctx, X + 17, 12, '#c0c0c0', 3, 1);
    }
  } else if (role === 2) {
    if (style === 0) {
      px(ctx, X + 13, 8, '#a08050', 1, 6); // sling
      px(ctx, X + 12, 14, '#7a7a7a', 2, 2);
    } else if (style === 1) {
      for (let k = 0; k < 13; k++) px(ctx, X + 14 + Math.round(Math.sin((k / 12) * Math.PI) * 3), 5 + k, '#7a5030'); // bow
      px(ctx, X + 14, 5, '#e8e0c8', 1, 13);
    } else {
      px(ctx, X - 2, 8, '#4e5a36', 16, 3); // launcher tube on shoulder
      px(ctx, X - 3, 8, '#2a2a2a', 1, 3);
    }
  }
  return { canvas: c, ax: X + 8, ay: 24 };
}

/** Dark outline plus a soft shadow cast to the lower right (light from the upper left). */
export function finishBuilding(sp: Sprite, pivotY: number, shadowed = true): Sprite {
  outline(sp.canvas, '#1a120c');
  if (!shadowed) return sp;
  const k = 0.75;
  const sq = 0.42;
  const src = sp.canvas;
  const extra = Math.ceil(k * sq * 1.6 * pivotY) + 6;
  const [c, ctx] = makeCanvas(src.width + extra, src.height);
  const [sil, sctx] = makeCanvas(src.width, src.height);
  sctx.drawImage(src, 0, 0);
  sctx.globalCompositeOperation = 'source-in';
  sctx.fillStyle = '#0a0806';
  sctx.fillRect(0, 0, src.width, src.height);
  ctx.globalAlpha = 0.32;
  ctx.setTransform(1, 0, -k * sq * 1.6, sq, k * sq * 1.6 * pivotY, (1 - sq) * pivotY);
  ctx.drawImage(sil, 0, 0);
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.globalAlpha = 1;
  ctx.drawImage(src, 0, 0);
  return { canvas: c, ax: sp.ax, ay: sp.ay };
}

/** Packed-earth (or concrete) patch under a building, with a ragged dithered edge. */
export function footprintSprite(size: number, kind: 'dirt' | 'stone' | 'concrete', salt: number): Sprite {
  const fw = size * TILE_W;
  const fh = size * TILE_H;
  const pad = 10;
  const [c, ctx] = makeCanvas(fw + pad * 2, fh + pad * 2);
  const ox = fw / 2 + pad;
  const oy = pad;
  const base = kind === 'concrete' ? [104, 104, 98] : kind === 'stone' ? [118, 106, 86] : [116, 92, 60];
  for (let y = 0; y < fh + pad * 2; y++) {
    for (let x = 0; x < fw + pad * 2; x++) {
      const dx = (x - ox) / (fw / 2);
      const dy = (y - oy - fh / 2) / (fh / 2);
      const dn = Math.abs(dx) + Math.abs(dy);
      const r = hash2(x, y, salt);
      const edge = 1.0 + (hash2(Math.floor(x / 3), Math.floor(y / 3), salt + 1) - 0.5) * 0.16;
      if (dn > edge) continue;
      const fade = dn > edge - 0.12 ? (edge - dn) / 0.12 : 1;
      if (r > fade + 0.15) continue;
      let t = 0.9 + r * 0.2;
      if (kind === 'concrete' && (Math.abs(((x - ox) / 2 + (y - oy)) % 16) < 1 || Math.abs((-(x - ox) / 2 + (y - oy)) % 16) < 1)) t = 0.8;
      if (kind !== 'concrete' && r > 0.94) t = 1.25;
      const a = Math.min(1, fade * 1.4) * (kind === 'dirt' ? 0.92 : 1);
      ctx.fillStyle = `rgba(${Math.round(base[0] * t)},${Math.round(base[1] * t)},${Math.round(base[2] * t)},${a.toFixed(2)})`;
      ctx.fillRect(x, y, 1, 1);
    }
  }
  return { canvas: c, ax: ox, ay: oy };
}
