/**
 * Small smooth icons drawn as vector paths: the tool cursors and the resource
 * marks (top bar, and over a gatherer carrying a load). Every glyph is authored in a
 * GLYPH x GLYPH box with slim real-tool proportions, a hairline outline and one
 * light from the upper left, so it stays crisp at any size or pixel ratio.
 */
export type ToolGlyph = 'axe' | 'pick' | 'basket' | 'sickle' | 'hammer' | 'sack' | 'sword';
export type ResourceGlyph = 'wood' | 'food' | 'gold' | 'stone' | 'pop';

export const GLYPH = 24;
const EDGE = 'rgba(24, 16, 10, 0.92)';

type G = CanvasRenderingContext2D;
/** Colour stops, light side first. */
type Ramp = readonly [string, string];
const ASH: Ramp = ['#d9a968', '#8a5a2c'];
const STEEL: Ramp = ['#fbfdff', '#8e9aa8'];
const IRON: Ramp = ['#a9b3bf', '#4d5661'];
const BRASS: Ramp = ['#ffdf8a', '#b07a22'];
const WICKER: Ramp = ['#e3b878', '#a06f36'];
const BERRY: Ramp = ['#ff7d86', '#b01533'];
const LEAF: Ramp = ['#a6d465', '#4a8430'];

/** Fills an SVG path with a gradient from (x0, y0) to (x1, y1) and a hairline outline. */
function shape(g: G, d: string, ramp: Ramp, from: [number, number], to: [number, number], outline = 0.8): void {
  const p = new Path2D(d);
  // The outline goes under the fill, so only its outer half shows and thin parts stay thin.
  g.lineWidth = outline * 2;
  g.strokeStyle = EDGE;
  g.stroke(p);
  const f = g.createLinearGradient(...from, ...to);
  f.addColorStop(0, ramp[0]);
  f.addColorStop(1, ramp[1]);
  g.fillStyle = f;
  g.fill(p);
}

function stroke(g: G, d: string, width: number, color: string): void {
  g.lineWidth = width;
  g.strokeStyle = color;
  g.stroke(new Path2D(d));
}

function ball(g: G, x: number, y: number, r: number, ramp: Ramp): void {
  shape(g, `M${x - r} ${y}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0Z`, ramp, [x - r * 0.6, y - r], [x + r * 0.5, y + r], 0.8);
  g.fillStyle = 'rgba(255, 255, 255, 0.75)';
  g.beginPath();
  g.arc(x - r * 0.35, y - r * 0.4, r * 0.24, 0, Math.PI * 2);
  g.fill();
}

/** Runs `draw` with the origin at the box centre (plus an offset) and the tool's shaft leaning to the upper left. */
function leaning(g: G, deg: number, draw: () => void, dx = 0, dy = 0): void {
  g.save();
  g.translate(GLYPH / 2 + dx, GLYPH / 2 + dy);
  g.rotate((deg * Math.PI) / 180);
  draw();
  g.restore();
}

export function drawTool(g: G, tool: ToolGlyph): void {
  g.lineCap = g.lineJoin = 'round';
  switch (tool) {
    case 'axe':
      leaning(g, -40, () => {
        // A gently curved haft with a flared foot, and a slim bearded head.
        shape(g, 'M-.75 -10L.8 -10C1 -4 .1 2 1.2 8.6L1.9 11L-.3 11.2C-1.3 5 -.9 0 -.75 -10Z', ASH, [-1, 0], [1.4, 0]);
        shape(g, 'M1.5 -9.3L-1.4 -9.2C-3.2 -9.3 -4.6 -10 -5.6 -11C-7 -8 -6.9 -4.8 -5.4 -2.4C-4.4 -4.4 -3 -5.5 -1.4 -5.8L1.5 -6Z', IRON, [-3, -10], [0, -5]);
        shape(g, 'M-5.6 -11C-7 -8 -6.9 -4.8 -5.4 -2.4C-4.9 -3.4 -4.5 -4 -4.1 -4.4C-5 -6.2 -5 -8.2 -4.2 -9.9Z', STEEL, [-7, -9], [-4, -4], 0);
      }, 1, 0.3);
      break;
    case 'pick':
      leaning(g, -40, () => {
        shape(g, 'M-.8 -9.5L.8 -9.5L1.05 11L-1.05 11Z', ASH, [-1, 0], [1.2, 0]);
        shape(g, 'M-8.8 -4.6C-6.2 -8.2 -3.4 -9.6 0 -9.7C3.4 -9.6 6.2 -8.2 8.8 -4.6C6 -6.8 3.4 -7.6 0 -7.6C-3.4 -7.6 -6 -6.8 -8.8 -4.6Z', STEEL, [0, -10], [0, -6]);
        shape(g, 'M-1.4 -10.2L1.4 -10.2L1.25 -6.8L-1.25 -6.8Z', IRON, [-1.4, -10], [1.4, -7], 0.6);
      });
      break;
    case 'basket':
      stroke(g, 'M5.4 13C5.4 2.6 18.6 2.6 18.6 13', 3, EDGE);
      stroke(g, 'M5.4 13C5.4 2.6 18.6 2.6 18.6 13', 1.2, '#c8955a');
      for (const [x, y] of [[8.6, 11.6], [15.4, 11.6], [12, 10.6]]) ball(g, x, y, 2.1, BERRY);
      shape(g, 'M4 13L20 13C19.8 17 18.4 19.6 16.6 20.6L7.4 20.6C5.6 19.6 4.2 17 4 13Z', WICKER, [5, 13], [18, 21]);
      stroke(g, 'M5 15.6C9 16.5 15 16.5 19 15.6M6 18.2C9.5 19 14.5 19 18 18.2', 0.7, 'rgba(92, 56, 20, 0.7)');
      stroke(g, 'M4.4 13.2L19.6 13.2', 1.2, '#f0cd94');
      break;
    case 'sickle':
      leaning(g, -28, () => {
        shape(g, 'M-1 3.6L1 3.6L1.3 10.6C.8 11.5 -.8 11.5 -1.3 10.6Z', ASH, [-1, 0], [1.2, 0]);
        // One long crescent, thickest at the belly, running out to a point.
        shape(g, 'M-.7 3.8C-.9 2.4 .4 1.5 2.3 .2C6 -2.6 5.2 -8.4 .6 -9.4C-2.2 -10 -5 -8.8 -6.8 -6C-5.2 -11 -.9 -12.6 2.8 -11.2C8.6 -9 9 -1.6 3.8 1.6C2 2.6 1 2.8 .8 3.8Z', STEEL, [-4, -11], [6, 2]);
      }, 0.6, 1);
      break;
    case 'hammer':
      leaning(g, -40, () => {
        shape(g, 'M-.75 -8L.75 -8L1.15 11L-1.15 11Z', ASH, [-1, 0], [1.2, 0]);
        shape(g, 'M-5 -10.2L-3.6 -10.2L-3 -9.7L2.4 -9.7L5.6 -8.4L5.6 -7.6L2.4 -6.3L-3 -6.3L-3.6 -5.8L-5 -5.8Z', IRON, [0, -10], [0, -6]);
        stroke(g, 'M-4.6 -9.6L-4.6 -6.4', 0.7, '#e6ecf2');
      });
      break;
    case 'sack':
      shape(g, 'M9.3 7.4C5.6 10.4 4 14 4.6 17.4C5 20 7.6 20.8 12 20.8C16.4 20.8 19 20 19.4 17.4C20 14 18.4 10.4 14.7 7.4Z', ['#ecd3a2', '#a67c46'], [7, 9], [17, 21]);
      shape(g, 'M8.6 3.8C10 4.6 11 3.4 12 4.2C13 3.4 14 4.6 15.4 3.8L14.5 7L9.5 7Z', ['#ecd3a2', '#b98f56'], [9, 4], [15, 7]);
      stroke(g, 'M9.2 7.2L14.8 7.2', 1.3, '#7a4f22');
      stroke(g, 'M8.4 12.4C7.4 14.2 7.2 15.8 7.5 17.4M15 11.4C16 13 16.6 14.6 16.7 16.2', 0.7, 'rgba(110, 74, 32, 0.55)');
      break;
    case 'sword':
      leaning(g, -45, () => {
        shape(g, 'M0 -13.6L1.4 -11L1.2 4.6L-1.2 4.6L-1.4 -11Z', STEEL, [-1.4, 0], [1.4, 0]);
        stroke(g, 'M0 -10.6L0 3.4', 0.5, 'rgba(70, 84, 100, 0.7)');
        shape(g, 'M-.7 5L.7 5L.8 9.4L-.8 9.4Z', ['#8a5a34', '#4c2c16'], [-1, 0], [1, 0]);
        shape(g, 'M-4.4 4.2L4.4 4.2L4.2 5.6L-4.2 5.6Z', BRASS, [0, 4], [0, 6], 0.9);
        ball(g, 0, 10.6, 1.3, BRASS);
      });
      break;
  }
}

export function drawResource(g: G, kind: ResourceGlyph): void {
  g.lineCap = g.lineJoin = 'round';
  switch (kind) {
    case 'wood': {
      // Three split logs, stacked, cut ends toward us.
      const log = (x: number, y: number) => {
        shape(g, `M${x} ${y - 3.2}L${x + 9.4} ${y - 5.4}A3.2 3.2 0 0 1 ${x + 9.4} ${y + 1}L${x} ${y + 3.2}Z`, ['#a8713c', '#5b3518'], [x + 4, y - 5], [x + 6, y + 3]);
        shape(g, `M${x - 2.7} ${y}a2.7 3.2 0 1 0 5.4 0a2.7 3.2 0 1 0 -5.4 0Z`, ['#f6d9a4', '#d3a263'], [x - 2, y - 3], [x + 2, y + 3], 0.6);
        stroke(g, `M${x - 1.2} ${y}a1.2 1.5 0 1 0 2.4 0a1.2 1.5 0 1 0 -2.4 0`, 0.6, 'rgba(140, 88, 38, 0.8)');
      };
      log(7.2, 8.8);
      log(3.8, 15.6);
      log(10.4, 17);
      break;
    }
    case 'food':
      stroke(g, 'M8.4 13C8.8 9 10.4 6 13.4 4M15.8 14C15.8 10 15 6.6 13.4 4', 2.4, EDGE);
      stroke(g, 'M8.4 13C8.8 9 10.4 6 13.4 4M15.8 14C15.8 10 15 6.6 13.4 4', 1, '#7fae48');
      shape(g, 'M13.2 4.4C15 1.6 18.6 1.6 21 3.8C18.8 6.6 15.6 7 13.2 4.4Z', LEAF, [14, 2], [19, 7]);
      ball(g, 7.8, 15.6, 4.3, BERRY);
      ball(g, 16.4, 17, 4.1, BERRY);
      break;
    case 'gold':
      shape(g, 'M3 16.4L6 8.6L12.6 5L19 8L21.4 15L17 19.6L8 20Z', ['#ffd75e', '#b87912'], [6, 6], [18, 20]);
      g.fillStyle = 'rgba(255, 246, 196, 0.9)';
      g.fill(new Path2D('M6 8.6L12.6 5L13.4 10.4L8.6 13Z'));
      g.fillStyle = 'rgba(146, 88, 6, 0.4)';
      g.fill(new Path2D('M13.4 10.4L21.4 15L17 19.6L8 20L8.6 13Z'));
      break;
    case 'stone':
      shape(g, 'M2.8 17.6L5 10.4L10.6 6L17 7.4L21.4 13.6L20.4 19L6 19.8Z', ['#d3d8dc', '#7a828a'], [6, 6], [17, 20]);
      g.fillStyle = 'rgba(255, 255, 255, 0.6)';
      g.fill(new Path2D('M5 10.4L10.6 6L17 7.4L11.4 11.6Z'));
      g.fillStyle = 'rgba(58, 66, 76, 0.38)';
      g.fill(new Path2D('M11.4 11.6L17 7.4L21.4 13.6L20.4 19L13 19.4Z'));
      break;
    case 'pop':
      shape(g, 'M4.6 20.4C4.6 15.4 7.6 12.8 12 12.8C16.4 12.8 19.4 15.4 19.4 20.4Z', ['#78b0f5', '#2a5fb4'], [7, 13], [16, 21]);
      shape(g, 'M8.2 7.6a3.8 4.1 0 1 0 7.6 0a3.8 4.1 0 1 0 -7.6 0Z', ['#ffe0bd', '#c98f62'], [9, 4], [15, 11]);
      break;
  }
}

/** A `size` px square canvas with one glyph filling it. */
export function glyphCanvas(draw: (g: G) => void, size: number): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d')!;
  g.scale(size / GLYPH, size / GLYPH);
  draw(g);
  return c;
}

const sprites = new Map<ResourceGlyph, HTMLCanvasElement>();
/** Draws the load mark over a gatherer, `size` world px wide and centred on (x, y). */
export function drawLoadMark(g: G, kind: ResourceGlyph, x: number, y: number, size = 8): void {
  let c = sprites.get(kind);
  if (!c) sprites.set(kind, (c = glyphCanvas((k) => drawResource(k, kind), 48)));
  const smooth = g.imageSmoothingEnabled;
  g.imageSmoothingEnabled = true;
  g.imageSmoothingQuality = 'high';
  g.drawImage(c, x - size / 2, y - size / 2, size, size);
  g.imageSmoothingEnabled = smooth;
}
