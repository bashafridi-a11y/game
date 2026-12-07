import { HALF_W, TILE_H, worldToScreen } from '../engine/iso';
import { ResourceKind, Terrain, idx, inBounds } from '../engine/map';
import { hash2 } from '../engine/rng';
import type { EntityId, GameState } from '../engine/state';
import { ERAS } from '../entities/eras';
import { KINDS } from '../entities/types';
import { MIN_ZOOM, type Camera } from './camera';
import {
  berrySprite,
  goldSprite,
  grassTile,
  hearthCampSprite,
  keepSprite,
  laborerSprite,
  shoreTile,
  stoneSprite,
  tileOutline,
  treeSprite,
  waterTile,
  type Sprite,
} from './sprites';

const VARIANTS = 4;
const ERA_MEDIEVAL = ERAS.findIndex((e) => e.id === 'medieval');
const WATER_FRAMES = 8;

interface Drawable {
  depth: number;
  sprite: Sprite;
  sx: number;
  sy: number;
  selected?: boolean;
  /** Ground point for the selection ring (zoom-1 screen space). */
  ringX?: number;
  ringY?: number;
  ringR?: number;
}

/**
 * Draws the world. Reads GameState, never writes it.
 * The world is rendered at 1:1 pixel scale into a back buffer, which is then
 * scaled onto the visible canvas with smoothing off: crisp pixel art, no seams.
 */
export class Renderer {
  private ctx: CanvasRenderingContext2D;
  private back = document.createElement('canvas');
  private bctx: CanvasRenderingContext2D;
  private grass: HTMLCanvasElement[] = [];
  private shore: HTMLCanvasElement[] = [];
  private water: HTMLCanvasElement[] = [];
  private trees: Sprite[] = [];
  private berries: Sprite[] = [];
  private golds: Sprite[] = [];
  private stones: Sprite[] = [];
  private keeps = new Map<string, Sprite>();
  private camps = new Map<string, Sprite>();
  private laborers = new Map<string, Sprite>();
  private hoverCursor = tileOutline('rgba(255,240,180,0.9)');
  private time = 0;

  constructor(private canvas: HTMLCanvasElement) {
    this.ctx = canvas.getContext('2d')!;
    this.bctx = this.back.getContext('2d')!;
    for (let v = 0; v < VARIANTS; v++) {
      this.grass.push(grassTile(v));
      this.shore.push(shoreTile(v));
      this.trees.push(treeSprite(v));
      this.berries.push(berrySprite(v));
      this.golds.push(goldSprite(v));
      this.stones.push(stoneSprite(v));
    }
    for (let f = 0; f < WATER_FRAMES; f++) this.water.push(waterTile(f));
  }

  resize(cam: Camera): void {
    const dpr = window.devicePixelRatio || 1;
    const w = this.canvas.clientWidth;
    const h = this.canvas.clientHeight;
    this.canvas.width = Math.round(w * dpr);
    this.canvas.height = Math.round(h * dpr);
    cam.viewW = w;
    cam.viewH = h;
    // Big enough for the most zoomed-out view.
    this.back.width = Math.ceil(w / MIN_ZOOM) + 2;
    this.back.height = Math.ceil(h / MIN_ZOOM) + 2;
  }

  private spriteFor(cache: Map<string, Sprite>, color: string, make: (c: string) => Sprite): Sprite {
    let s = cache.get(color);
    if (!s) {
      s = make(color);
      cache.set(color, s);
    }
    return s;
  }

  render(
    s: GameState,
    cam: Camera,
    dtMs: number,
    hover: { x: number; y: number } | null,
    selected: Set<EntityId>,
    interp: { prev: Map<EntityId, { x: number; y: number }>; alpha: number },
    overlay: { box: { x0: number; y0: number; x1: number; y1: number } | null; marker: { x: number; y: number; age: number } | null },
  ): void {
    this.time += dtMs;
    const bw = Math.ceil(cam.viewW / cam.zoom) + 2;
    const bh = Math.ceil(cam.viewH / cam.zoom) + 2;
    // Integer top-left of the view in zoom-1 screen space.
    const left = Math.floor(cam.x - cam.viewW / 2 / cam.zoom);
    const top = Math.floor(cam.y - cam.viewH / 2 / cam.zoom);
    const b = this.bctx;
    b.imageSmoothingEnabled = false;
    b.fillStyle = '#0d0b08';
    b.fillRect(0, 0, bw, bh);

    const m = s.map;
    // Visible tile range from the four corners of the view.
    const corners = [
      [left, top],
      [left + bw, top],
      [left, top + bh],
      [left + bw, top + bh],
    ].map(([sx, sy]) => ({ x: sy / TILE_H + sx / (HALF_W * 2), y: sy / TILE_H - sx / (HALF_W * 2) }));
    const minX = Math.max(0, Math.floor(Math.min(...corners.map((c) => c.x))) - 2);
    const maxX = Math.min(m.width - 1, Math.ceil(Math.max(...corners.map((c) => c.x))) + 1);
    const minY = Math.max(0, Math.floor(Math.min(...corners.map((c) => c.y))) - 2);
    const maxY = Math.min(m.height - 1, Math.ceil(Math.max(...corners.map((c) => c.y))) + 1);

    const waterFrame = Math.floor(this.time / 220) % WATER_FRAMES;
    const drawables: Drawable[] = [];

    // Ground pass.
    for (let y = minY; y <= maxY; y++) {
      for (let x = minX; x <= maxX; x++) {
        const p = worldToScreen(x, y);
        const dx = p.x - HALF_W - left;
        const dy = p.y - top;
        if (dx > bw || dy > bh || dx < -HALF_W * 2 || dy < -TILE_H) continue;
        const i = idx(m, x, y);
        const v = Math.floor(hash2(x, y, s.seed) * VARIANTS);
        const t = m.terrain[i];
        const tile = t === Terrain.Water ? this.water[(waterFrame + ((x + y) & 3)) % WATER_FRAMES] : t === Terrain.Shore ? this.shore[v] : this.grass[v];
        b.drawImage(tile, dx, dy);

        const r = m.resource[i] as ResourceKind;
        if (r !== ResourceKind.None) {
          const pool = r === ResourceKind.Tree ? this.trees : r === ResourceKind.Berries ? this.berries : r === ResourceKind.Gold ? this.golds : this.stones;
          const c = worldToScreen(x + 0.5, y + 0.5);
          drawables.push({ depth: x + y + 1, sprite: pool[v], sx: c.x, sy: c.y });
        }
      }
    }

    // Entities.
    for (const id of s.entities) {
      const kind = s.c.kind[id];
      const pos = s.c.position[id];
      const owner = s.players[s.c.owner[id]];
      const def = KINDS[kind];
      if (def.isBuilding) {
        // Capital art follows the owner's era: camp until the Medieval Era.
        const medieval = owner.era >= ERA_MEDIEVAL;
        const sp = this.spriteFor(medieval ? this.keeps : this.camps, owner.color, medieval ? keepSprite : hearthCampSprite);
        const c = worldToScreen(pos.x, pos.y);
        const mid = worldToScreen(pos.x + def.size / 2, pos.y + def.size / 2);
        drawables.push({ depth: pos.x + pos.y + def.size, sprite: sp, sx: c.x, sy: c.y, selected: selected.has(id), ringX: mid.x, ringY: mid.y, ringR: def.size * HALF_W * 0.95 });
      } else {
        const sp = this.spriteFor(this.laborers, owner.color, laborerSprite);
        const pr = interp.prev.get(id);
        const ix = pr ? pr.x + (pos.x - pr.x) * interp.alpha : pos.x;
        const iy = pr ? pr.y + (pos.y - pr.y) * interp.alpha : pos.y;
        const c = worldToScreen(ix, iy);
        drawables.push({ depth: ix + iy, sprite: sp, sx: c.x, sy: c.y, selected: selected.has(id) });
      }
    }

    // Move-order marker: shrinking diamond on the ground.
    if (overlay.marker && overlay.marker.age < 600) {
      const mk = worldToScreen(overlay.marker.x, overlay.marker.y);
      const k = 1 - overlay.marker.age / 600;
      b.strokeStyle = `rgba(120,255,120,${k})`;
      b.lineWidth = 1;
      b.beginPath();
      const r = 4 + 8 * k;
      b.moveTo(mk.x - left, mk.y - top - r / 2);
      b.lineTo(mk.x - left + r, mk.y - top);
      b.lineTo(mk.x - left, mk.y - top + r / 2);
      b.lineTo(mk.x - left - r, mk.y - top);
      b.closePath();
      b.stroke();
    }

    // Hover cursor sits on the ground, under objects.
    if (hover && inBounds(m, hover.x, hover.y)) {
      const p = worldToScreen(hover.x, hover.y);
      b.drawImage(this.hoverCursor, p.x - HALF_W - left, p.y - top);
    }

    drawables.sort((a, c) => a.depth - c.depth || a.sx - c.sx);
    for (const d of drawables) {
      const x = Math.round(d.sx - d.sprite.ax - left);
      const y = Math.round(d.sy - d.sprite.ay - top);
      if (x > bw || y > bh || x + d.sprite.canvas.width < 0 || y + d.sprite.canvas.height < 0) continue;
      if (d.selected) {
        b.strokeStyle = '#f5e7a1';
        b.lineWidth = 1;
        b.beginPath();
        const rx = d.ringR ?? 7;
        b.ellipse(Math.round((d.ringX ?? d.sx) - left) + 0.5, Math.round((d.ringY ?? d.sy) - top) + 0.5, rx, rx / 2, 0, 0, Math.PI * 2);
        b.stroke();
      }
      b.drawImage(d.sprite.canvas, x, y);
    }

    // Blit back buffer to the screen, scaled, sub-pixel offset preserved.
    const dpr = window.devicePixelRatio || 1;
    const ctx = this.ctx;
    ctx.imageSmoothingEnabled = false;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = '#0d0b08';
    ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);
    const fracX = cam.x - cam.viewW / 2 / cam.zoom - left;
    const fracY = cam.y - cam.viewH / 2 / cam.zoom - top;
    const scale = cam.zoom * dpr;
    ctx.drawImage(this.back, 0, 0, bw, bh, -fracX * scale, -fracY * scale, bw * scale, bh * scale);

    // Drag-select box in screen space.
    if (overlay.box) {
      const { x0, y0, x1, y1 } = overlay.box;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.fillStyle = 'rgba(255,245,200,0.08)';
      ctx.strokeStyle = '#f5e7a1';
      ctx.lineWidth = 1;
      const x = Math.min(x0, x1) + 0.5;
      const y = Math.min(y0, y1) + 0.5;
      ctx.fillRect(x, y, Math.abs(x1 - x0), Math.abs(y1 - y0));
      ctx.strokeRect(x, y, Math.abs(x1 - x0), Math.abs(y1 - y0));
      ctx.setTransform(1, 0, 0, 1, 0, 0);
    }
  }
}
