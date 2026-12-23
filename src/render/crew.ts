/** How many of a building's places are filled, where its plate goes (zoom-1 screen px). */
export interface CrewBadge {
  x: number;
  y: number;
  n: number;
  cap: number;
}

/** A small plate at the foot of each garrisoned building: a helmeted head and "5/15". Gold when it is full. */
export function drawCrewBadges(ctx: CanvasRenderingContext2D, crews: CrewBadge[], left: number, top: number, zoom: number): void {
  // Zoomed far out, the plate keeps a readable size on screen.
  const k = Math.max(1, 1.3 / zoom);
  for (const c of crews) {
    const text = `${c.n}/${c.cap}`;
    ctx.save();
    ctx.translate(c.x - left, c.y - top);
    ctx.scale(k, k);
    ctx.font = 'bold 7.5px "Avenir Next", "Segoe UI", sans-serif';
    ctx.textBaseline = 'middle';
    const w = ctx.measureText(text).width + 15;
    const ink = c.n >= c.cap ? '#f2c94c' : '#f3e4b8';
    ctx.beginPath();
    ctx.roundRect(-w / 2, -5.5, w, 11, 3);
    ctx.fillStyle = 'rgba(14,15,18,0.86)';
    ctx.fill();
    ctx.lineWidth = 0.6;
    ctx.strokeStyle = 'rgba(214,184,120,0.7)';
    ctx.stroke();
    ctx.fillStyle = ink;
    ctx.beginPath();
    ctx.arc(-w / 2 + 6, -1.6, 2, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(-w / 2 + 6, 3.6, 3.2, 2.8, 0, Math.PI, Math.PI * 2);
    ctx.fill();
    ctx.fillText(text, -w / 2 + 11, 0.4);
    ctx.restore();
  }
}
