import { HALF_W, worldToScreen } from '../engine/iso';
import { SIM_HZ, type EntityId, type GameState } from '../engine/state';
import { levelOf } from '../engine/stats';
import { mintRate } from '../entities/trade';
import { KINDS } from '../entities/types';

/** Seconds between two marks over a mint, and how long each one shows. */
const EVERY = 12;
const SHOWN = 2;

/**
 * "+6 gold" rising from the player's own mints now and then. The gold itself
 * comes in evenly (systems/trade.ts); the figure is what came since the last one.
 */
export function drawCoins(ctx: CanvasRenderingContext2D, s: GameState, sees: (id: EntityId) => boolean, left: number, top: number, zoom: number, lift: (x: number, y: number) => number = () => 0, player = 0): void {
  for (const id of s.entities) {
    if (s.c.kind[id] !== 'mint' || s.c.owner[id] !== player || s.c.construction[id] !== undefined || !sees(id)) continue;
    const u = ((s.tick / SIM_HZ + id * 3.7) % EVERY) / SHOWN;
    if (u >= 1) continue;
    const { x, y } = s.c.position[id];
    const half = KINDS.mint.size / 2;
    const q = worldToScreen(x + half, y + half);
    const px = q.x - left;
    const py = q.y - top - lift(x + half, y + half) - HALF_W * 2.6 - 16 * Math.sqrt(u);
    ctx.save();
    ctx.globalAlpha = Math.min(1, u * 6, (1 - u) * 3);
    ctx.textAlign = 'center';
    ctx.lineJoin = 'round';
    ctx.font = `700 ${13 / zoom}px system-ui, sans-serif`;
    ctx.lineWidth = 3 / zoom;
    ctx.strokeStyle = 'rgba(20,12,4,0.9)';
    ctx.fillStyle = '#ffd76a';
    const text = `+${Math.round((mintRate(levelOf(s, id)) * EVERY) / 60)} gold`;
    ctx.strokeText(text, px, py);
    ctx.fillText(text, px, py);
    ctx.restore();
  }
}
