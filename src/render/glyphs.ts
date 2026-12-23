/**
 * Small smooth icons drawn as vector paths: the tool cursors and the resource
 * marks (top bar, and over a gatherer carrying a load). Every glyph is authored in a
 * GLYPH x GLYPH box with slim real-tool proportions, a hairline outline, bevelled
 * edges and one light from the upper left, so it stays crisp at any size or pixel ratio.
 * `glyphCanvas` adds a soft shadow, which lifts the glyph off grass, sand and snow alike.
 */
export type ToolGlyph = 'axe' | 'pick' | 'basket' | 'sickle' | 'hammer' | 'sack' | 'sword' | 'garrison' | 'guard' | 'wrench';
export type ResourceGlyph = 'wood' | 'food' | 'gold' | 'stone' | 'pop';

export const GLYPH = 24;
const EDGE = 'rgba(30, 22, 16, 0.85)';

export type G = CanvasRenderingContext2D;
type Point = [number, number];
/** Colour stops across a surface, light side first. */
export type Ramp = readonly string[];
export const ASH: Ramp = ['#e6c08a', '#c08a50', '#7d5128'];
export const STEEL: Ramp = ['#ffffff', '#d3dae1', '#8794a2'];
export const IRON: Ramp = ['#98a2ad', '#626c77', '#363e48'];
export const BRASS: Ramp = ['#fbe6a6', '#d0a24a', '#855a1c'];
const WICKER: Ramp = ['#e6c794', '#bf9258', '#80562b'];
export const LINEN: Ramp = ['#f3e6c8', '#d3b988', '#8f7044'];
const BERRY: Ramp = ['#f0707a', '#c2263f', '#6f0f26'];
export const LEAF: Ramp = ['#b5d67c', '#6f9f45', '#3c6428'];
const BARK: Ramp = ['#a87c50', '#74502f', '#432b18'];
export const GRAIN = 'rgba(84, 50, 20, 0.45)';

function blend(g: G, ramp: Ramp, from: Point, to: Point): CanvasGradient {
  const f = g.createLinearGradient(...from, ...to);
  ramp.forEach((c, i) => f.addColorStop(i / (ramp.length - 1), c));
  return f;
}

/** Fills an SVG path with `ramp` running between two points, with a hairline outline and a bevelled rim. */
export function shape(g: G, d: string, ramp: Ramp, from: Point, to: Point, outline = 0.45): void {
  const p = new Path2D(d);
  // The outline goes under the fill, so only its outer half shows and thin parts stay thin.
  g.lineWidth = outline * 2;
  g.strokeStyle = EDGE;
  g.stroke(p);
  g.fillStyle = blend(g, ramp, from, to);
  g.fill(p);
  g.save();
  g.clip(p);
  g.lineWidth = 0.7;
  g.strokeStyle = blend(g, ['rgba(255, 255, 255, 0.65)', 'rgba(255, 255, 255, 0)', 'rgba(20, 10, 4, 0.4)'], from, to);
  g.stroke(p);
  g.restore();
}

export function stroke(g: G, d: string, width: number, color: string): void {
  g.lineWidth = width;
  g.strokeStyle = color;
  g.stroke(new Path2D(d));
}

/** A glossy round fruit or knob. */
export function ball(g: G, x: number, y: number, r: number, ramp: Ramp): void {
  g.beginPath();
  g.arc(x, y, r, 0, Math.PI * 2);
  g.lineWidth = 0.8;
  g.strokeStyle = EDGE;
  g.stroke();
  const f = g.createRadialGradient(x - r * 0.35, y - r * 0.4, r * 0.1, x, y, r * 1.05);
  ramp.forEach((c, i) => f.addColorStop(i / (ramp.length - 1), c));
  g.fillStyle = f;
  g.fill();
  g.fillStyle = 'rgba(255, 255, 255, 0.7)';
  g.beginPath();
  g.ellipse(x - r * 0.38, y - r * 0.45, r * 0.24, r * 0.15, -0.7, 0, Math.PI * 2);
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
        // A curved haft with a swelled foot; the head has a dark cheek and a ground, bright bit.
        shape(g, 'M-.65 -9.6L.65 -9.6C.9 -4 .1 2 1.1 8.4C1.5 9.6 1.9 10.2 1.7 11C1.1 11.6 .1 11.6 -.4 11.1C-1.3 5 -.8 0 -.65 -9.6Z', ASH, [-0.9, 0], [1.3, 0]);
        stroke(g, 'M.1 -4C.1 0 -.4 3 .3 9', 0.25, GRAIN);
        shape(g, 'M1.5 -8.7C.6 -9 -.6 -9 -1.4 -8.7C-3 -8.8 -4.5 -9.6 -5.7 -10.8C-7 -8 -6.9 -4.6 -5.2 -2C-4.4 -4 -3 -5.3 -1.4 -5.7C-.6 -5.4 .6 -5.4 1.5 -5.7Z', IRON, [-3, -10], [-1, -4]);
        shape(g, 'M-5.7 -10.8C-7 -8 -6.9 -4.6 -5.2 -2C-4.9 -2.9 -4.5 -3.6 -4 -4.2C-5 -6 -5 -8 -4.3 -9.7C-4.8 -10 -5.3 -10.4 -5.7 -10.8Z', STEEL, [-6.6, -9], [-4, -4], 0);
        stroke(g, 'M-1.3 -8.1L-1.3 -6.3', 0.35, 'rgba(255, 255, 255, 0.35)');
      }, 1, 0.3);
      break;
    case 'pick':
      leaning(g, -40, () => {
        shape(g, 'M-.65 -9L.65 -9L.95 10.4C.8 11.4 -.8 11.4 -.95 10.4Z', ASH, [-0.8, 0], [1.1, 0]);
        stroke(g, 'M.15 -5L.1 9', 0.25, GRAIN);
        // One forged bar: chunky at the eye, tapering to points.
        shape(g, 'M-9 -4.2C-6.6 -7.6 -3.8 -9.2 -1.3 -9.6L1.3 -9.6C3.8 -9.2 6.6 -7.6 9 -4.2C6.2 -6.4 3.8 -7.3 1.3 -7.4L-1.3 -7.4C-3.8 -7.3 -6.2 -6.4 -9 -4.2Z', STEEL, [-1, -9.6], [1, -6]);
        shape(g, 'M-1.25 -9.9L1.25 -9.9L1.05 -6.7L-1.05 -6.7Z', IRON, [-1.4, -10], [1.4, -7], 0.3);
      });
      break;
    case 'basket':
      stroke(g, 'M5.6 13C5.4 2.8 18.6 2.8 18.4 13', 1.9, EDGE);
      stroke(g, 'M5.6 13C5.4 2.8 18.6 2.8 18.4 13', 1.1, '#a97a45');
      stroke(g, 'M5.5 12C5.6 2.9 18.4 2.9 18.5 12', 0.35, 'rgba(255, 232, 190, 0.8)');
      for (const [x, y] of [[7.6, 12.2], [16.4, 12.2], [10.4, 11.2], [13.7, 11], [12, 12.4]]) ball(g, x, y, 1.7, BERRY);
      shape(g, 'M11 9.6C11.4 8 12.8 7.4 14.4 7.8C14 9.4 12.6 10.2 11 9.6Z', LEAF, [11, 8], [14, 10], 0.3);
      shape(g, 'M4.2 13.2L19.8 13.2C19.5 17 18.3 19.4 16.6 20.4C13.6 21 10.4 21 7.4 20.4C5.7 19.4 4.5 17 4.2 13.2Z', WICKER, [5, 13], [17, 22]);
      // Weave: three bands crossed by upright ribs.
      stroke(g, 'M4.8 15.5C9 16.5 15 16.5 19.2 15.5M5.5 17.4C9.4 18.4 14.6 18.4 18.5 17.4M6.6 19.2C10 20 14 20 17.4 19.2', 0.4, 'rgba(76, 46, 16, 0.6)');
      stroke(g, 'M7.4 14.2L8.6 20.2M10.4 14.2L10.8 20.6M13.6 14.2L13.2 20.6M16.6 14.2L15.4 20.2', 0.35, 'rgba(76, 46, 16, 0.4)');
      shape(g, 'M4 12.6C9 13.2 15 13.2 20 12.6L19.9 14C15 14.6 9 14.6 4.1 14Z', WICKER, [5, 12], [12, 15.5], 0.35);
      break;
    case 'sickle':
      leaning(g, -28, () => {
        shape(g, 'M-.85 4L.85 4C.7 6 1.4 8 1.15 10.4C.8 11.3 -.8 11.3 -1.15 10.4C-1.4 8 -.7 6 -.85 4Z', ASH, [-1, 0], [1.2, 0]);
        // One long crescent, thickest at the belly, running out to a point, with its edge ground inside.
        shape(g, 'M-.5 3.8C-.7 2.4 .4 1.5 2.3 .2C6 -2.6 5.2 -8.4 .6 -9.4C-2.2 -10 -5 -8.8 -6.8 -6C-5.2 -10.8 -.9 -12.3 2.6 -10.9C8 -8.8 8.4 -1.8 3.5 1.4C1.7 2.5 .8 2.8 .6 3.8Z', IRON, [-4, -11], [5, 2]);
        shape(g, 'M2.3 .2C6 -2.6 5.2 -8.4 .6 -9.4C-2.2 -10 -5 -8.8 -6.8 -6C-5 -9.7 -2 -10.8 1 -10.3C6.4 -9.2 7 -2.8 2.3 .2Z', STEEL, [-4, -10], [6, 0], 0);
        shape(g, 'M-.95 3.6L.95 3.6L.95 4.8L-.95 4.8Z', BRASS, [-1, 0], [1, 0], 0.3);
      }, 0.6, 1);
      break;
    case 'hammer':
      leaning(g, -40, () => {
        shape(g, 'M-.6 -8L.6 -8C.7 -2 1.1 4 1.05 10.4C.8 11.4 -.8 11.4 -1.05 10.4C-1.1 4 -.7 -2 -.6 -8Z', ASH, [-0.8, 0], [1.1, 0]);
        stroke(g, 'M.15 -4L.1 9', 0.25, GRAIN);
        // A flat striking face, a waisted neck and a wedge peen.
        shape(g, 'M-4.9 -10L-3.7 -10C-3.3 -9.4 -2.6 -9.2 -1.4 -9.4L1.4 -9.4C3 -9.2 4.4 -8.6 5.7 -7.7C4.4 -7 3 -6.5 1.4 -6.4L-1.4 -6.4C-2.6 -6.5 -3.3 -6.3 -3.7 -5.8L-4.9 -5.8Z', IRON, [-1, -10], [0, -5.6]);
        shape(g, 'M-4.9 -10L-4.1 -10L-4.1 -5.8L-4.9 -5.8Z', STEEL, [0, -10], [0, -5.6], 0);
      });
      break;
    case 'sack':
      shape(g, 'M9.8 7.6C6.2 10.2 4.4 14 4.9 17.4C5.3 19.9 7.8 20.6 12 20.6C16.2 20.6 18.7 19.9 19.1 17.4C19.6 14 17.8 10.2 14.2 7.6Z', LINEN, [7, 8], [17, 21]);
      shape(g, 'M8.9 4.2C10 4.8 11 3.7 12 4.4C13 3.7 14 4.8 15.1 4.2C14.9 5.4 14.4 6.4 14.2 7.2L9.8 7.2C9.6 6.4 9.1 5.4 8.9 4.2Z', LINEN, [9, 3], [15, 9]);
      stroke(g, 'M11 8.4C9.4 10.6 8.4 13 8.3 15.6M13 8.4C14.6 10.4 15.6 12.6 15.8 14.8M12 8.6C12.2 10 12.1 11 11.8 12.2', 0.35, 'rgba(96, 66, 30, 0.5)');
      stroke(g, 'M9.6 7.4C11 7.9 13 7.9 14.4 7.4', 1.5, EDGE);
      stroke(g, 'M9.6 7.4C11 7.9 13 7.9 14.4 7.4', 0.8, '#a5713a');
      break;
    case 'sword':
      leaning(g, -45, () => {
        // Two ground faces meet on the midrib: the left catches the light.
        shape(g, 'M0 -13.4C.7 -12.4 1.1 -11.4 1.15 -10.4L1 4.6L-1 4.6L-1.15 -10.4C-1.1 -11.4 -.7 -12.4 0 -13.4Z', ['#aab5c0', '#76828f'], [0, -13], [0, 5]);
        shape(g, 'M0 -13.4C-.7 -12.4 -1.1 -11.4 -1.15 -10.4L-1 4.6L0 4.6Z', STEEL, [-1, -13], [0.6, 8], 0);
        shape(g, 'M-.6 5L.6 5L.7 9.6L-.7 9.6Z', ['#8d6242', '#5a3821', '#321c10'], [-0.8, 0], [0.8, 0]);
        stroke(g, 'M-.6 6.2L.6 5.8M-.6 7.4L.6 7M-.6 8.6L.6 8.2', 0.3, 'rgba(240, 210, 160, 0.55)');
        shape(g, 'M-4.2 5.4C-4.6 4.6 -4.2 4 -3.6 4.1C-1.6 4.5 1.6 4.5 3.6 4.1C4.2 4 4.6 4.6 4.2 5.4C1.6 5.5 -1.6 5.5 -4.2 5.4Z', BRASS, [-1, 4], [1, 5.8]);
        ball(g, 0, 10.4, 1.1, BRASS);
      });
      break;
    case 'garrison':
      // A small stone tower with an open door, and an arrow leading in.
      shape(g, 'M8.2 21.2L8.8 9.4L7.4 8.2L7.4 3.4L10 3.4L10 5.2L12.4 5.2L12.4 3.4L15.2 3.4L15.2 5.2L17.6 5.2L17.6 3.4L20.2 3.4L20.2 8.2L18.8 9.4L19.4 21.2Z', ['#f1ede2', '#c3bdae', '#7f7a70'], [8, 4], [20, 21]);
      stroke(g, 'M8.8 9.4L18.8 9.4M9 12L10.8 12M16.6 12.4L18.6 12.4M17.4 15.6L18.8 15.6', 0.4, 'rgba(60, 54, 44, 0.55)');
      shape(g, 'M10.9 21.2L10.9 15.6C10.9 11.8 16.7 11.8 16.7 15.6L16.7 21.2Z', ['#4a3826', '#1c140c'], [11, 12], [16, 21], 0.3);
      shape(g, 'M2.2 16.2L8.6 16.2L8.6 13.6L14.2 17.6L8.6 21.6L8.6 19L2.2 19Z', ['#fff0b0', '#f2c94c', '#b17a1c'], [6, 13], [9, 22]);
      break;
    case 'wrench':
      // An open-ended spanner, jaws up and to the left like the working edge of the other tools.
      leaning(g, -40, () => {
        shape(g, 'M-1.5 -4.6L1.5 -4.6L1.3 7.4C2.9 8 3.2 9.6 2.6 10.8C1.6 12.2 -1.6 12.2 -2.6 10.8C-3.2 9.6 -2.9 8 -1.3 7.4Z', STEEL, [-1.6, 0], [1.8, 0]);
        shape(g, 'M-2 -11.4C-4.6 -10.6 -5.4 -7.8 -4.2 -5.6C-3.2 -3.8 -1.6 -3.4 0 -3.4C1.6 -3.4 3.2 -3.8 4.2 -5.6C5.4 -7.8 4.6 -10.6 2 -11.4L2 -7.4L0 -6.2L-2 -7.4Z', STEEL, [-4, -11], [4, -4]);
        stroke(g, 'M-.5 -2.6L-.4 6.4', 0.6, 'rgba(40, 50, 60, 0.45)');
        ball(g, 0, 9.7, 1, ['#4a5258', '#2c3338', '#16191c']);
      });
      break;
    case 'guard':
      // A heater shield: steel rim, blue field in two tones, brass boss.
      shape(g, 'M12 2.2C14.6 3.7 17.6 4.4 20.4 4.4C20.8 12 18.4 18.2 12 21.8C5.6 18.2 3.2 12 3.6 4.4C6.4 4.4 9.4 3.7 12 2.2Z', STEEL, [5, 3], [18, 20]);
      shape(g, 'M12 4.3C14.1 5.4 16.4 6 18.6 6.1C18.7 11.9 16.8 16.6 12 19.6C7.2 16.6 5.3 11.9 5.4 6.1C7.6 6 9.9 5.4 12 4.3Z', ['#8fc4f7', '#3f7fd0', '#1f478c'], [6, 5], [17, 19], 0.25);
      shape(g, 'M12 4.3C14.1 5.4 16.4 6 18.6 6.1C18.7 11.9 16.8 16.6 12 19.6Z', ['rgba(10, 28, 70, 0.28)', 'rgba(10, 28, 70, 0.4)'], [12, 5], [18, 18], 0);
      ball(g, 12, 11, 2.3, BRASS);
      break;
  }
}

export function drawResource(g: G, kind: ResourceGlyph): void {
  g.lineCap = g.lineJoin = 'round';
  switch (kind) {
    case 'wood': {
      // Three cut logs, stacked, ends toward us.
      const log = (x: number, y: number) => {
        shape(g, `M${x} ${y - 3.1}L${x + 9.6} ${y - 5.3}A2.6 3.1 0 0 1 ${x + 9.6} ${y + 0.9}L${x} ${y + 3.1}Z`, BARK, [x + 4, y - 4.6], [x + 5.4, y + 2.4]);
        stroke(g, `M${x + 3.4} ${y - 1.8}L${x + 8.6} ${y - 3}M${x + 4} ${y + 0.4}L${x + 9.6} ${y - 0.9}`, 0.35, 'rgba(36, 20, 8, 0.5)');
        shape(g, `M${x - 2.6} ${y}a2.6 3.1 0 1 0 5.2 0a2.6 3.1 0 1 0 -5.2 0Z`, ['#f7e2ba', '#e2bd86', '#bb8a50'], [x - 2, y - 3], [x + 2, y + 3], 0.35);
        for (const k of [0.32, 0.66]) stroke(g, `M${x - 2.6 * k} ${y}a${2.6 * k} ${3.1 * k} 0 1 0 ${5.2 * k} 0a${2.6 * k} ${3.1 * k} 0 1 0 ${-5.2 * k} 0`, 0.35, 'rgba(136, 88, 42, 0.65)');
      };
      log(7.4, 8.8);
      log(4, 15.4);
      log(10.6, 16.8);
      break;
    }
    case 'food':
      stroke(g, 'M7.8 12.6C8.2 9 10 6.2 13.2 4.2M16 13.6C16 10 15.2 6.8 13.2 4.2', 1.6, EDGE);
      stroke(g, 'M7.8 12.6C8.2 9 10 6.2 13.2 4.2M16 13.6C16 10 15.2 6.8 13.2 4.2', 0.8, '#86a455');
      shape(g, 'M13.2 4.4C14.8 1.8 18.4 1.6 21 3.9C18.8 6.4 15.6 6.9 13.2 4.4Z', LEAF, [15, 2], [18, 7]);
      stroke(g, 'M13.8 4.4C16 3.8 18 3.6 20 3.9', 0.35, 'rgba(236, 250, 200, 0.7)');
      ball(g, 7.6, 15.8, 4.2, BERRY);
      ball(g, 16.5, 17, 4, BERRY);
      break;
    case 'gold':
      facets(g, 'M3 16.4L6 8.8L12.4 5.2L18.6 8L21.2 14.8L17 19.4L8 19.8Z', [
        ['M6 8.8L12.4 5.2L12.8 9.8L8.4 12.4Z', '#fff0b8'], ['M12.4 5.2L18.6 8L16.6 11.4L12.8 9.8Z', '#f7cf62'],
        ['M3 16.4L6 8.8L8.4 12.4L7.6 16.2Z', '#f0c050'], ['M8.4 12.4L12.8 9.8L16.6 11.4L15.4 15.8L7.6 16.2Z', '#e2a733'],
        ['M18.6 8L21.2 14.8L15.4 15.8L16.6 11.4Z', '#b87a1c'], ['M3 16.4L7.6 16.2L8 19.8Z', '#c48a26'], ['M7.6 16.2L15.4 15.8L17 19.4L8 19.8Z', '#a3670f'], ['M15.4 15.8L21.2 14.8L17 19.4Z', '#865208'],
      ]);
      break;
    case 'stone':
      facets(g, 'M2.8 17.4L5 10.6L10.4 6.4L16.8 7.6L21.2 13.4L20.2 18.8L6 19.6Z', [
        ['M5 10.6L10.4 6.4L12 10.6L8 13Z', '#eff2f3'], ['M10.4 6.4L16.8 7.6L16 11.8L12 10.6Z', '#ccd2d6'],
        ['M2.8 17.4L5 10.6L8 13L7.4 16.8Z', '#bcc3c8'], ['M8 13L12 10.6L16 11.8L15 16.6L7.4 16.8Z', '#a2abb2'],
        ['M16.8 7.6L21.2 13.4L20.2 18.8L15 16.6L16 11.8Z', '#747e87'], ['M2.8 17.4L7.4 16.8L6 19.6Z', '#868f97'], ['M7.4 16.8L15 16.6L20.2 18.8L6 19.6Z', '#5d666f'],
      ]);
      break;
    case 'pop':
      shape(g, 'M4.8 20.2C4.8 15.8 7.4 13.4 10 13L14 13C16.6 13.4 19.2 15.8 19.2 20.2Z', ['#9cc3f0', '#4f86cd', '#28508f'], [7, 12], [16, 22]);
      shape(g, 'M10.3 10.6L13.7 10.6L13.9 13.2C13 14.6 11 14.6 10.1 13.2Z', ['#c98f66', '#a56d48'], [11, 11], [13, 14], 0.3);
      shape(g, 'M8.6 7.6C8.6 5 10 3.6 12 3.6C14 3.6 15.4 5 15.4 7.6C15.4 10.2 13.8 12 12 12C10.2 12 8.6 10.2 8.6 7.6Z', ['#fbe0c4', '#e3b08a', '#b57a55'], [9.4, 4], [15, 12]);
      shape(g, 'M8.4 7.6C8 4.6 9.6 2.8 12 2.8C14.4 2.8 16 4.6 15.6 7.6C15 6.4 14.6 5.8 13.8 5.6C12 6 10.4 5.9 9.4 5.7C8.9 6.2 8.6 6.8 8.4 7.6Z', ['#8a6242', '#553621', '#321e12'], [9, 3], [15, 8], 0.3);
      break;
  }
}

/** A cut stone or nugget: a silhouette and its flat faces, each lit on its own. */
function facets(g: G, outline: string, faces: ReadonlyArray<readonly [string, string]>): void {
  stroke(g, outline, 0.9, EDGE);
  for (const [d, color] of faces) {
    const p = new Path2D(d);
    g.fillStyle = g.strokeStyle = color;
    g.lineWidth = 0.15; // closes the seams between faces
    g.fill(p);
    g.stroke(p);
  }
}

/** A `size` px square canvas with one glyph filling it, over a soft shadow. */
export function glyphCanvas(draw: (g: G) => void, size: number): HTMLCanvasElement {
  const layer = () => {
    const c = document.createElement('canvas');
    c.width = c.height = size;
    return c;
  };
  const k = size / GLYPH;
  const art = layer();
  const a = art.getContext('2d')!;
  a.scale(k, k);
  draw(a);
  const out = layer();
  const g = out.getContext('2d')!;
  // Shadow offset and blur are in canvas pixels, whatever the transform.
  g.shadowColor = 'rgba(0, 0, 0, 0.6)';
  g.shadowBlur = 1.6 * k;
  g.shadowOffsetX = 0.3 * k;
  g.shadowOffsetY = 0.7 * k;
  g.drawImage(art, 0, 0);
  return out;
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
