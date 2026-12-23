import type { CoverStyle } from '../entities/digin';

type Ctx = CanvasRenderingContext2D;

let icon: HTMLCanvasElement | null = null;
/** Command button icon: a helmeted soldier with a gun behind sandbags. */
export function digIcon(): HTMLCanvasElement {
  if (icon) return icon;
  const px = 60; // Retina-sharp at the 30 px the buttons use
  icon = document.createElement('canvas');
  icon.width = icon.height = px;
  icon.style.width = icon.style.height = '30px';
  const g = icon.getContext('2d')!;
  g.scale(px / 30, px / 30);
  g.lineJoin = g.lineCap = 'round';
  g.strokeStyle = '#3a2a18';
  // Shoulders, face, helmet.
  g.lineWidth = 0.6;
  const blob = (fill: string, path: () => void) => {
    g.beginPath();
    path();
    g.fillStyle = fill;
    g.fill();
    g.stroke();
  };
  blob('#5f7a44', () => g.roundRect(7, 13, 12, 9, 4));
  blob('#e2b184', () => g.arc(13, 10.5, 3.6, 0, Math.PI * 2));
  blob('#7d9657', () => {
    g.arc(13, 9.6, 4.8, Math.PI, 0);
    g.closePath();
  });
  // Gun barrel over the bags.
  g.lineWidth = 2.6;
  g.beginPath();
  g.moveTo(14, 15);
  g.lineTo(27.5, 13);
  g.stroke();
  g.strokeStyle = '#a9b2bc';
  g.lineWidth = 1.5;
  g.stroke();
  // Two courses of bags.
  g.strokeStyle = '#3a2a18';
  g.lineWidth = 0.6;
  const bag = (x: number, y: number, w: number) => {
    const l = g.createLinearGradient(0, y, 0, y + 6);
    l.addColorStop(0, '#ecd6a0');
    l.addColorStop(1, '#b08d53');
    g.beginPath();
    g.roundRect(x, y, w, 5.6, 2.6);
    g.fillStyle = l;
    g.fill();
    g.stroke();
  };
  for (const x of [5, 12.6, 20.2]) bag(x - 1, 17, 7.4);
  for (const x of [1.4, 8.6, 15.8, 23]) bag(x - 0.6, 22.4, 7);
  return icon;
}

const FILL: Record<CoverStyle, [string, string]> = {
  stakes: ['#8a6238', '#5a3c20'],
  shields: ['#9a7044', '#5e4026'],
  gabions: ['#b08a52', '#6f522c'],
  sandbags: ['#c8ae78', '#83693e'],
  barrier: ['#cfe9f6', '#4aa8d8'],
};

/** Half the ring of cover for the pixel renderer: the back is drawn before the soldier, the front after. */
export function drawCover(b: Ctx, x: number, y: number, style: CoverStyle, front: boolean, up: number): void {
  const [fill, edge] = FILL[style];
  b.save();
  b.globalAlpha = up;
  b.strokeStyle = edge;
  b.fillStyle = fill;
  b.lineWidth = 1;
  const n = 5;
  for (let row = 0; row < 2; row++)
    for (let i = 0; i < n; i++) {
      const a = (front ? 0 : Math.PI) + ((i + 0.5 + (row % 2) * 0.15) / n) * Math.PI;
      const px = x + Math.cos(a) * (15 - row);
      const py = y + Math.sin(a) * 7 - 2 - row * 4;
      b.beginPath();
      b.roundRect(Math.round(px) - 4.5, Math.round(py) - 2.5, 9, 5, 2);
      b.fill();
      b.stroke();
    }
  b.restore();
}
