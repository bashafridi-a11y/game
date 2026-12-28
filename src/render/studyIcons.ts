import { rowsOf, type Shape } from '../entities/formations';
import type { StudyId } from '../entities/studies';
import { ASH, BRASS, GRAIN, IRON, LEAF, LINEN, STEEL, ball, drawResource, drawTool, glyphCanvas, shape, stroke, type G, type Ramp, type ResourceGlyph } from './glyphs';

/**
 * Icons for the studies (entities/studies.ts), in the same slim vector style
 * as the tool and resource glyphs, with a pip for every level learned.
 */
const PAPER: Ramp = ['#fdf4da', '#e9d8ab', '#b89a5e'];
const STONE: Ramp = ['#eceff0', '#b6bec4', '#6f7982'];
const CLAY: Ramp = ['#e9a37c', '#b9603c', '#6e3018'];
const GLASS: Ramp = ['#d8f2f4', '#7fc0c8', '#2f6d78'];

/** A small mark in a corner of the box: what the tool is for. */
function corner(g: G, draw: () => void, x = 11.5, y = 11.5, k = 0.5): void {
  g.save();
  g.translate(x, y);
  g.scale(k, k);
  draw();
  g.restore();
}

/** A two-wheeled cart, load on top. */
function cart(g: G, load: () => void): void {
  corner(g, load, 5.2, 0.4, 0.58);
  stroke(g, 'M17 14.6L22.4 11.6', 1.7, 'rgba(30, 22, 16, 0.85)');
  stroke(g, 'M17 14.6L22.4 11.6', 0.9, '#a9713c');
  shape(g, 'M2.6 11.6L18.8 11.6L17.4 16.6L4.2 16.6Z', ASH, [4, 11], [14, 18]);
  stroke(g, 'M3.4 13.4L18.2 13.4M3.9 15.1L17.8 15.1', 0.35, GRAIN);
  ball(g, 10.6, 17.8, 3.9, ASH);
  ball(g, 10.6, 17.8, 2.6, IRON);
  stroke(g, 'M10.6 14.3L10.6 21.3M7.1 17.8L14.1 17.8M8.1 15.3L13.1 20.3M13.1 15.3L8.1 20.3', 0.6, '#c99a5e');
}

function wheat(g: G, x: number, y: number): void {
  stroke(g, `M${x} ${y + 15}C${x} ${y + 9} ${x + 0.4} ${y + 5} ${x + 1} ${y}`, 0.9, '#b98a34');
  for (let i = 0; i < 4; i++)
    for (const s of [-1, 1]) {
      const cy = y + 1 + i * 2.3;
      shape(g, `M${x + 0.6} ${cy + 2}C${x + 0.6 + s * 2.8} ${cy + 1.4} ${x + 0.6 + s * 3} ${cy - 0.6} ${x + 0.6 + s * 2.2} ${cy - 1.8}C${x + 0.6 + s * 0.8} ${cy - 1} ${x + 0.6} ${cy} ${x + 0.6} ${cy + 2}Z`, BRASS, [x - 1, cy - 2], [x + 2, cy + 2], 0.3);
    }
}

/** A satellite: gold-foil body between two solar wings, centred on (x, y). */
function satellite(g: G, x: number, y: number, k: number): void {
  g.save();
  g.translate(x, y);
  g.rotate(-0.42);
  g.scale(k, k);
  const wing: Ramp = ['#8fb4e4', '#4a74b4', '#24406e'];
  stroke(g, 'M-9 0L9 0', 0.9, '#5a636b');
  for (const s of [-1, 1]) {
    shape(g, `M${s * 3.4} -2.4L${s * 10} -2.4L${s * 10} 2.4L${s * 3.4} 2.4Z`, wing, [-10, -3], [10, 3], 0.35);
    stroke(g, `M${s * 5.6} -2.3L${s * 5.6} 2.3M${s * 7.8} -2.3L${s * 7.8} 2.3M${s * 3.6} 0L${s * 9.8} 0`, 0.3, 'rgba(230, 240, 255, 0.7)');
  }
  shape(g, 'M-2.4 -3L2.4 -3L2.4 3L-2.4 3Z', BRASS, [-2, -3], [2, 3], 0.35);
  ball(g, 0, 4.2, 1.5, STEEL);
  g.restore();
}

const DRAW: Record<StudyId, (g: G) => void> = {
  forestry: (g) => drawTool(g, 'axe'),
  timbercarts: (g) => cart(g, () => drawResource(g, 'wood')),
  stonework: (g) => {
    drawTool(g, 'pick');
    corner(g, () => drawResource(g, 'stone'));
  },
  goldwork: (g) => {
    drawTool(g, 'pick');
    corner(g, () => drawResource(g, 'gold'));
  },
  orecarts: (g) => cart(g, () => drawResource(g, 'gold')),
  farming: (g) => {
    wheat(g, 7, 4);
    wheat(g, 16, 4);
    wheat(g, 11.5, 2.5);
    shape(g, 'M2 19.4C8 17.6 16 17.6 22 19.4L22 21.4C16 20.4 8 20.4 2 21.4Z', ['#9a6b42', '#6d4526', '#3f2614'], [4, 18], [14, 22], 0.35);
  },
  foodcarts: (g) => drawTool(g, 'basket'),
  homes: (g) => {
    shape(g, 'M5 11.4L19 11.4L19 20.6L5 20.6Z', LINEN, [6, 11], [18, 21]);
    stroke(g, 'M5.4 15.8L18.6 15.8M9.2 11.8L9.2 20.4M14.8 11.8L14.8 20.4', 0.6, '#6d4526');
    shape(g, 'M12 3L21.6 11.8L2.4 11.8Z', CLAY, [7, 4], [17, 12]);
    shape(g, 'M10.4 16.4L13.6 16.4L13.6 20.6L10.4 20.6Z', ['#8a5a34', '#4a2c16'], [10, 16], [14, 21], 0.3);
  },
  hardiness: (g) => {
    shape(g, 'M8 3.6L10.2 5.4C11.2 6.2 12.8 6.2 13.8 5.4L16 3.6L20.4 6.6L18.2 10.6L17 10L17.4 20.4C14 21.4 10 21.4 6.6 20.4L7 10L5.8 10.6L3.6 6.6Z', ['#c98f5a', '#8f5a30', '#52301a'], [6, 4], [18, 20]);
    stroke(g, 'M12 7L12 20.6', 0.6, 'rgba(40, 20, 8, 0.7)');
    stroke(g, 'M10.6 9L13.4 10.4M13.4 9L10.6 10.4M10.6 12L13.4 13.4M13.4 12L10.6 13.4', 0.5, '#ecd2a0');
    shape(g, 'M6.8 15.6L17.2 15.6L17.3 17.4L6.7 17.4Z', ['#6a4426', '#3a2412'], [8, 15], [16, 18], 0.3);
    shape(g, 'M10.8 15.2L13.2 15.2L13.2 17.8L10.8 17.8Z', BRASS, [11, 15], [13, 18], 0.3);
  },
  pace: (g) => {
    shape(g, 'M10.6 3L13.4 3C13.6 9 17 14 21.4 21.4L2.6 21.4C7 14 10.4 9 10.6 3Z', STONE, [6, 4], [18, 22]);
    stroke(g, 'M10.3 6.2L13.7 6.2M9.4 9.4L14.6 9.4M7.8 13L16.2 13M5.6 17L18.4 17M12 3.4L12 6M11 6.4L11 9.2M13.2 9.6L13.8 12.8M10 9.6L9.4 12.8M12 13.2L12 16.8M8 13.2L7 16.8M16 13.2L17 16.8M9.4 17.2L8.6 21M14.6 17.2L15.4 21', 0.45, 'rgba(50, 56, 62, 0.7)');
  },
  nets: (g) => {
    stroke(g, 'M4.6 5C9 9 15 9 19.4 5M3.4 9.4C8 14 16 14 20.6 9.4M4.2 14C8.6 18.4 15.4 18.4 19.8 14M4.6 5C3 10 4 15 8 20M19.4 5C21 10 20 15 16 20M9.6 7.6C8.6 12 9.4 17 11.4 21M14.4 7.6C15.4 12 14.6 17 12.6 21', 0.8, '#d8c394');
    shape(g, 'M5.4 13.2C8 9.6 13 9.4 16 12.6L19.4 10.2L18.8 16L16 13.8C13 17 8 16.8 5.4 13.2Z', ['#e6f3fa', '#8fb6cc', '#41687e'], [8, 10], [14, 17]);
    ball(g, 8.4, 12.7, 0.6, IRON);
    for (const x of [4.6, 12, 19.4]) ball(g, x, x === 12 ? 8 : 5, 1.2, CLAY);
  },
  overhaul: (g) => {
    drawTool(g, 'wrench');
    corner(g, () => {
      ball(g, 12, 12, 9, IRON);
      ball(g, 12, 12, 5.6, BRASS);
      stroke(g, 'M12 3.4L12 20.6M3.4 12L20.6 12M6 6L18 18M18 6L6 18', 1.2, '#4a5258');
    });
  },
  masonry: (g) => {
    for (const [x, y, w] of [[3, 15.6, 8.6], [12, 15.6, 9], [6, 10.4, 8.4], [14.8, 10.4, 6.2], [3, 10.4, 2.6], [9.4, 5.2, 8]]) shape(g, `M${x} ${y}h${w}v4.8h${-w}Z`, STONE, [x, y], [x + w, y + 5], 0.35);
  },
  construction: (g) => {
    stroke(g, 'M5.4 20.8L5.4 3.6L19 3.6M5.4 8.6L10.4 3.6', 2.4, 'rgba(30, 22, 16, 0.85)');
    stroke(g, 'M5.4 20.8L5.4 3.6L19 3.6M5.4 8.6L10.4 3.6', 1.5, '#b57d45');
    stroke(g, 'M17.4 4.2L17.4 12.4', 0.6, '#e8dcb8');
    shape(g, 'M13.6 12.4L21.2 12.4L21.2 17.6L13.6 17.6Z', STONE, [14, 12], [21, 18]);
    ball(g, 17.4, 4, 1.5, BRASS);
    shape(g, 'M2.6 20L10 20L10 21.8L2.6 21.8Z', ASH, [3, 20], [9, 22], 0.35);
  },
  ballistics: (g) => {
    stroke(g, 'M3 20.4C6 8 13 4.6 19 11.6', 0.8, 'rgba(255, 236, 180, 0.9)');
    for (const r of [5.2, 3.4, 1.5]) ball(g, 17.6, 15.6, r, r === 3.4 ? LINEN : ['#f0806a', '#c63a28', '#741a10']);
    ball(g, 7.2, 10.6, 2, IRON);
  },
  medicine: (g) => {
    shape(g, 'M4.4 11.6L19.6 11.6C19.2 16.4 16.6 19.4 14.2 20L14.8 21.4L9.2 21.4L9.8 20C7.4 19.4 4.8 16.4 4.4 11.6Z', STONE, [6, 12], [17, 21]);
    stroke(g, 'M14 12.4L19.4 3.6', 2.6, 'rgba(30, 22, 16, 0.85)');
    stroke(g, 'M14 12.4L19.4 3.6', 1.7, '#d9b27c');
    shape(g, 'M10.4 11.8C6 11 4.6 7.4 5.4 3.4C9.6 4.2 11.6 7.4 10.4 11.8Z', LEAF, [5, 4], [11, 11]);
    stroke(g, 'M10 11.2C9 8.4 7.6 6 6 4.4', 0.4, 'rgba(240, 252, 210, 0.7)');
  },
  drill: (g) => {
    stroke(g, 'M5.8 2.8L5.8 21.6', 1.8, 'rgba(30, 22, 16, 0.85)');
    stroke(g, 'M5.8 2.8L5.8 21.6', 1, '#b57d45');
    shape(g, 'M6.4 4C10 2.6 14 6 20.6 4.2L18 8.6L20.6 13C14 14.8 10 11.6 6.4 13Z', ['#9cc3f0', '#4f86cd', '#28508f'], [7, 4], [17, 14]);
    shape(g, 'M12.4 5.8L13.3 7.7L15.4 8L13.9 9.4L14.2 11.4L12.4 10.4L10.6 11.4L10.9 9.4L9.4 8L11.5 7.7Z', BRASS, [10, 6], [15, 11], 0.25);
    ball(g, 5.8, 2.8, 1.2, BRASS);
  },
  scholarship: (g) => {
    shape(g, 'M12 6.4C9.4 4.4 5.6 4 2.4 4.8L2.4 18.4C5.6 17.6 9.4 18 12 20C14.6 18 18.4 17.6 21.6 18.4L21.6 4.8C18.4 4 14.6 4.4 12 6.4Z', PAPER, [4, 5], [18, 20]);
    stroke(g, 'M12 6.6L12 19.8', 0.7, 'rgba(90, 60, 24, 0.8)');
    stroke(g, 'M4.4 8C6.4 7.6 8.6 7.9 10.4 8.8M4.4 10.8C6.4 10.4 8.6 10.7 10.4 11.6M4.4 13.6C6.4 13.2 8.6 13.5 10.4 14.4M19.6 8C17.6 7.6 15.4 7.9 13.6 8.8M19.6 10.8C17.6 10.4 15.4 10.7 13.6 11.6M19.6 13.6C17.6 13.2 15.4 13.5 13.6 14.4', 0.5, 'rgba(80, 54, 24, 0.65)');
  },
  charging: (g) => {
    shape(g, 'M6 5.4C6 3.6 14 3.6 14 5.4L14 20.6L6 20.6Z', ['#f2b04a', '#c9731e', '#6e3808'], [6, 5], [14, 20]);
    stroke(g, 'M6.2 9.4L13.8 9.4M6.2 15.8L13.8 15.8', 0.7, 'rgba(60, 28, 6, 0.6)');
    shape(g, 'M18.4 3.4L13 13L16.4 13L14.6 21L21.6 10.4L17.8 10.4Z', ['#fff6c0', '#ffd84a', '#d29a10'], [14, 4], [20, 20]);
    shape(g, 'M8.4 11L11.6 11L11.6 14L8.4 14Z', GLASS, [8, 11], [12, 14], 0.3);
  },
  optics: (g) => {
    // A gimballed camera.
    shape(g, 'M6 3.4L18 3.4L18 6.4L6 6.4Z', STEEL, [6, 3], [18, 7]);
    stroke(g, 'M5.4 6L5.4 13M18.6 6L18.6 13', 1.8, 'rgba(30, 34, 38, 0.9)');
    ball(g, 12, 13.2, 7, IRON);
    ball(g, 12, 14.2, 4.6, STEEL);
    ball(g, 12, 14.2, 3.4, GLASS);
    ball(g, 10.8, 13, 0.9, ['#ffffff', '#eefcff', '#c8eef4']);
  },
  widebeam: (g) => {
    // A satellite's beam spreading over the ground.
    shape(g, 'M12 6.4L21.6 18.2C18 21.4 6 21.4 2.4 18.2Z', ['rgba(190, 240, 250, 0.9)', 'rgba(110, 200, 220, 0.6)', 'rgba(60, 140, 165, 0.75)'], [12, 6], [12, 21], 0.3);
    stroke(g, 'M7.4 13.2C10 14.8 14 14.8 16.6 13.2M5 16C9 18.4 15 18.4 19 16', 0.7, 'rgba(255, 255, 255, 0.8)');
    satellite(g, 12, 4.6, 0.62);
  },
  constellation: (g) => {
    stroke(g, 'M3 20.6C7 16.4 17 16.4 21 20.6', 2, 'rgba(60, 140, 165, 0.9)');
    satellite(g, 12, 9.4, 1.05);
    stroke(g, 'M9.6 14.4C11 15.4 13 15.4 14.4 14.4M8 16.2C10.4 17.8 13.6 17.8 16 16.2', 0.8, 'rgba(120, 210, 230, 0.95)');
  },
  bargaining: (g) => {
    // A merchant's scales: a coin in one pan, goods in the other.
    stroke(g, 'M12 3.4L12 20M7.6 20.8L16.4 20.8', 2.2, 'rgba(30, 22, 16, 0.85)');
    stroke(g, 'M12 3.4L12 20M7.6 20.8L16.4 20.8', 1.3, '#d0a24a');
    stroke(g, 'M4.6 7.4L19.4 5', 1.8, 'rgba(30, 22, 16, 0.85)');
    stroke(g, 'M4.6 7.4L19.4 5', 1, '#fbe6a6');
    stroke(g, 'M4.6 7.4L2 14M4.6 7.4L7.2 14M19.4 5L16.8 11.6M19.4 5L22 11.6', 0.4, '#e8dcb8');
    ball(g, 4.6, 12.6, 1.9, ['#fff3b0', '#ffd84a', '#b98a10']);
    ball(g, 19.4, 10.2, 1.9, LEAF);
    shape(g, 'M1.4 14L7.8 14C7.2 16.4 2 16.4 1.4 14Z', BRASS, [2, 13], [7, 17], 0.35);
    shape(g, 'M16.2 11.6L22.6 11.6C22 14 16.8 14 16.2 11.6Z', BRASS, [17, 11], [22, 15], 0.35);
    ball(g, 12, 3.6, 1.4, BRASS);
  },
  payload: (g) => {
    // A finned bomb, nose down.
    shape(g, 'M8.4 2.6L15.6 2.6L14.4 7L9.6 7Z', IRON, [8, 3], [16, 7]);
    shape(g, 'M12 2.4L12.9 2.4L12.7 7L11.3 7L11.1 2.4Z', ASH, [11, 2], [13, 7], 0.3);
    shape(g, 'M9.6 6.6L14.4 6.6C17 9.2 17.4 14.6 12 21.4C6.6 14.6 7 9.2 9.6 6.6Z', ['#8a9270', '#59603f', '#2c3220'], [8, 8], [17, 18]);
    shape(g, 'M8 11.2C10.6 12.2 13.4 12.2 16 11.2L16.1 13C13.4 14 10.6 14 7.9 13Z', BRASS, [8, 11], [16, 14], 0.3);
    stroke(g, 'M10 8.4C8.9 10 8.8 12.4 9.6 15', 0.5, 'rgba(255, 255, 240, 0.55)');
  },
  radar: (g) => {
    // A dish on a tripod, sending.
    stroke(g, 'M11 13.4L7 21.4M11 13.4L15 21.4M8.4 18.4L13.6 18.4', 1.7, 'rgba(30, 22, 16, 0.85)');
    stroke(g, 'M11 13.4L7 21.4M11 13.4L15 21.4M8.4 18.4L13.6 18.4', 0.9, '#9aa3a8');
    shape(g, 'M4.4 4.6C3.4 10.6 8.2 15.6 14.6 14.8Z', STEEL, [5, 6], [13, 15]);
    stroke(g, 'M9.6 9.8L13.8 5.6', 1.1, 'rgba(30, 22, 16, 0.85)');
    stroke(g, 'M9.6 9.8L13.8 5.6', 0.6, '#d8dde0');
    ball(g, 14, 5.4, 1.2, BRASS);
    stroke(g, 'M16.4 2.8C17.6 4 17.8 5.8 17 7.2M18.8 1.6C20.8 3.8 21 6.8 19.6 9.2', 0.8, 'rgba(150, 225, 255, 0.9)');
  },
};

const cache = new Map<string, HTMLCanvasElement>();

/** Square icon for a study with `level` pips. */
export function studyIcon(id: StudyId, level: number, size = 60): HTMLCanvasElement {
  const key = `${id}|${level}|${size}`;
  let c = cache.get(key);
  if (!c) {
    c = glyphCanvas((g) => {
      g.lineCap = g.lineJoin = 'round';
      DRAW[id](g);
      for (let i = 0; i < level; i++) ball(g, 2.6 + i * 3.2, 21.8, 1.3, STEEL.map((_, k) => ['#fff3b0', '#ffd84a', '#b98a10'][k]));
    }, size);
    cache.set(key, c);
  }
  return c;
}

/** Market button: a resource with an arrow out of the player's stock, or into it. */
export function goodsIcon(kind: ResourceGlyph, into: boolean, size = 60): HTMLCanvasElement {
  const key = `goods|${kind}|${into}|${size}`;
  const c = cache.get(key) ?? glyphCanvas((g) => {
    corner(g, () => drawResource(g, kind), into ? 5.4 : 0, 2.4, 0.78);
    const d = into ? 'M1.6 20.6L8.4 20.6M5.6 17.8L8.6 20.6L5.6 23.2' : 'M15.4 20.6L22.2 20.6M19.4 17.8L22.4 20.6L19.4 23.2';
    stroke(g, d, 2.6, 'rgba(30, 22, 16, 0.85)');
    stroke(g, d, 1.5, into ? '#a6dc78' : '#f0d48a');
  }, size);
  cache.set(key, c);
  return c;
}

/** Formation buttons: the shape as men seen from above, marching up the button; `loose` is no formation at all. */
export function formationIcon(shape: Shape | 'loose', size = 60): HTMLCanvasElement {
  const key = `formation|${shape}|${size}`;
  const c = cache.get(key) ?? glyphCanvas((g) => {
    const rows = shape === 'loose' ? [] : rowsOf(shape, [{ ranks: 12, line: 6, arrow: 10, diamond: 9, column: 8 }[shape]]);
    const [dx, dy] = shape === 'line' ? [3.7, 0] : [4.3, 4.3];
    const men: Array<[number, number]> = shape === 'loose' ? [[5, 8], [11.5, 4.5], [18.5, 9], [8, 15.5], [14.5, 13], [19.5, 18.5], [4.5, 20]]
      : rows.flatMap((n, r) => Array.from({ length: n }, (_, i): [number, number] => [12 + (i - (n - 1) / 2) * dx, 12 + (r - (rows.length - 1) / 2) * dy]));
    for (const [x, y] of men) {
      g.beginPath();
      g.arc(x, y, 1.55, 0, Math.PI * 2);
      g.fillStyle = '#f0d48a';
      g.fill();
      g.lineWidth = 0.5;
      g.strokeStyle = 'rgba(30, 22, 16, 0.85)';
      g.stroke();
    }
  }, size);
  cache.set(key, c);
  return c;
}

/** Submarine button: the boat at the waterline with an arrow down (dive) or up (surface). */
export function moveIcon(size = 60): HTMLCanvasElement {
  const c = cache.get(`move|${size}`) ?? glyphCanvas((g) => {
    // A house on its way: the old plot dashed, the new one solid.
    stroke(g, 'M2.6 19.4L2.6 13.4L6 10.4L8.4 12.4M2.6 19.4L8 19.4', 1, 'rgba(240, 212, 138, 0.55)');
    shape(g, 'M11.4 13L11.4 20L21 20L21 13L16.2 8.6Z', IRON, [12, 9], [20, 20]);
    shape(g, 'M14.8 20L14.8 15.6L17.6 15.6L17.6 20Z', ['#5b4028', '#3a2817'], [15, 15], [17, 20]);
    stroke(g, 'M4 7.4C7 3.2 12.4 2.8 15.4 5.4M15.8 2.4L15.8 6L12.2 6', 1.5, '#f0d48a');
  }, size);
  cache.set(`move|${size}`, c);
  return c;
}

export function diveIcon(down: boolean, size = 60): HTMLCanvasElement {
  const key = `dive|${down}|${size}`;
  const c = cache.get(key) ?? glyphCanvas((g) => {
    shape(g, 'M3 12.4C3 10.6 6 9.8 9 9.7L9.6 6.4L13.6 6.4L14.2 9.7C18 9.8 21 11 21 12.4C21 14 17.6 15 12 15C6.4 15 3 14.2 3 12.4Z', IRON, [12, 6], [12, 15]);
    stroke(g, 'M12.6 6.4L12.6 3.6L14.4 3.6', 0.9, '#3a4046');
    stroke(g, 'M2 11.4C4 10.4 5.4 12.4 7.4 11.4M16.6 11.4C18.6 10.4 20 12.4 22 11.4', 0.9, 'rgba(150, 215, 235, 0.95)');
    stroke(g, down ? 'M12 16.6L12 21.4M9.8 19.4L12 21.6L14.2 19.4' : 'M12 21.8L12 17M9.8 19L12 16.8L14.2 19', 1.5, '#f0d48a');
  }, size);
  cache.set(key, c);
  return c;
}
