import { TILE_H, TILE_W } from '../engine/iso';

/** Share of the tile the mark covers. */
const SCALE = 0.56;

/**
 * Marks the ground tile under the mouse: a small hairline diamond with brighter
 * corners, centred on (x, y). `px` is one screen pixel in the context's units, so
 * the lines stay equally fine at every zoom.
 */
export function drawHoverTile(g: CanvasRenderingContext2D, x: number, y: number, px: number): void {
  const w = (TILE_W / 2) * SCALE;
  const h = (TILE_H / 2) * SCALE;
  const corners = [[0, -h], [w, 0], [0, h], [-w, 0]];
  const diamond = new Path2D();
  const ticks = new Path2D();
  corners.forEach(([cx, cy], i) => {
    const [ax, ay] = corners[(i + 3) % 4];
    const [bx, by] = corners[(i + 1) % 4];
    diamond.lineTo(x + cx, y + cy);
    // A quarter of each side, running into the corner.
    ticks.moveTo(x + cx + (ax - cx) / 4, y + cy + (ay - cy) / 4);
    ticks.lineTo(x + cx, y + cy);
    ticks.lineTo(x + cx + (bx - cx) / 4, y + cy + (by - cy) / 4);
  });
  diamond.closePath();
  g.save();
  g.lineCap = g.lineJoin = 'round';
  const line = (path: Path2D, width: number, color: string) => {
    g.lineWidth = width * px;
    g.strokeStyle = color;
    g.stroke(path);
  };
  line(ticks, 2.2, 'rgba(30, 22, 10, 0.3)');
  line(diamond, 0.75, 'rgba(255, 244, 205, 0.4)');
  line(ticks, 1, 'rgba(255, 246, 214, 0.95)');
  g.restore();
}
