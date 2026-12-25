import { storyName, storyPlaces, storyUnits } from '../systems/mission';
import { isSecondary } from './selection';
import { ResourceKind, Terrain, idx, inBounds } from '../engine/map';
import { scanRadius, type GameState } from '../engine/state';
import { KINDS } from '../entities/types';
import type { Camera } from '../render/camera';
import { screenToWorld } from '../engine/iso';

const TERRAIN_COL: Record<number, [number, number, number]> = {
  [Terrain.Grass]: [86, 128, 48],
  [Terrain.Water]: [40, 88, 150],
  [Terrain.Shore]: [200, 178, 122],
  [Terrain.Ford]: [86, 140, 170],
  [Terrain.Bridge]: [132, 96, 58],
  [Terrain.Cliff]: [96, 88, 80],
};
/** Ground colour by climate (temperate, jungle, desert, snow). */
const BIOME_COL: Array<[number, number, number]> = [[86, 128, 48], [52, 104, 40], [206, 178, 120], [226, 232, 238]];
const RES_COL: Record<number, [number, number, number]> = {
  [ResourceKind.Tree]: [30, 74, 30],
  [ResourceKind.Berries]: [190, 60, 80],
  [ResourceKind.Gold]: [240, 200, 60],
  [ResourceKind.Stone]: [170, 170, 170],
  [ResourceKind.Crop]: [196, 170, 80],
};

/**
 * Diamond minimap. Terrain is cached in an ImageData and re-baked only when
 * asked; units, buildings and the camera frustum are drawn on top each frame.
 */
export class Minimap {
  /** Right-click on the minimap (wired by main to the selection's context order). */
  onOrder: ((wx: number, wy: number) => void) | null = null;
  readonly canvas = document.createElement('canvas');
  private ctx: CanvasRenderingContext2D;
  private base: ImageData | null = null;
  private a = 0;
  private pixelTile = new Int32Array(0);
  /** Map width the pixels are laid out for. */
  private laid = 0;
  private frame: ImageData;
  /** Fog + visibility source (set by main). */
  vis: { fog: Uint8Array | null; canSee: (id: number) => boolean } = { fog: null, canSee: () => true };

  constructor(private s: GameState, private cam: Camera, readonly size = 220, private player = 0) {
    this.canvas.width = size;
    this.canvas.height = size / 2;
    this.canvas.className = 'minimap-canvas';
    this.ctx = this.canvas.getContext('2d')!;
    this.frame = this.ctx.createImageData(this.canvas.width, this.canvas.height);
    this.bake();
    let dragging = false;
    const jump = (e: PointerEvent) => {
      const r = this.canvas.getBoundingClientRect();
      const mx = ((e.clientX - r.left) / r.width) * this.canvas.width;
      const my = ((e.clientY - r.top) / r.height) * this.canvas.height;
      const w = this.toWorld(mx, my);
      this.cam.centerOnTile(w.x, w.y);
    };
    this.canvas.addEventListener('contextmenu', (e) => e.preventDefault());
    this.canvas.addEventListener('pointerdown', (e) => {
      if (isSecondary(e)) {
        // Right-click on the minimap: order the selection there.
        const r = this.canvas.getBoundingClientRect();
        const w = this.toWorld(((e.clientX - r.left) / r.width) * this.canvas.width, ((e.clientY - r.top) / r.height) * this.canvas.height);
        if (inBounds(this.s.map, Math.floor(w.x), Math.floor(w.y))) this.onOrder?.(w.x, w.y);
        return;
      }
      dragging = true;
      this.canvas.setPointerCapture(e.pointerId);
      jump(e);
    });
    this.canvas.addEventListener('pointermove', (e) => dragging && jump(e));
    this.canvas.addEventListener('pointerup', () => (dragging = false));
  }

  private toMini(x: number, y: number): { x: number; y: number } {
    return { x: (x - y) * this.a + this.size / 2, y: (x + y) * (this.a / 2) };
  }

  private toWorld(mx: number, my: number): { x: number; y: number } {
    const u = (mx - this.size / 2) / this.a;
    const v = my / (this.a / 2);
    return { x: (v + u) / 2, y: (v - u) / 2 };
  }

  /** Fit the map to the panel: which tile each pixel shows. */
  private layOut(): void {
    const m = this.s.map;
    this.laid = m.width;
    this.a = this.size / (2 * m.width);
    this.pixelTile = new Int32Array(this.canvas.width * this.canvas.height).fill(-1);
    for (let py = 0; py < this.canvas.height; py++)
      for (let px = 0; px < this.canvas.width; px++) {
        const w = this.toWorld(px + 0.5, py + 0.5);
        const tx = Math.floor(w.x);
        const ty = Math.floor(w.y);
        if (tx >= 0 && ty >= 0 && tx < m.width && ty < m.height) this.pixelTile[py * this.canvas.width + px] = idx(m, tx, ty);
      }
  }

  bake(): void {
    const m = this.s.map;
    if (this.laid !== m.width) this.layOut();
    const img = this.ctx.createImageData(this.canvas.width, this.canvas.height);
    for (let py = 0; py < this.canvas.height; py++) {
      for (let px = 0; px < this.canvas.width; px++) {
        const w = this.toWorld(px + 0.5, py + 0.5);
        const tx = Math.floor(w.x);
        const ty = Math.floor(w.y);
        if (tx < 0 || ty < 0 || tx >= m.width || ty >= m.height) continue;
        const i = idx(m, tx, ty);
        let col = RES_COL[m.resource[i]] ?? (m.terrain[i] === Terrain.Grass ? BIOME_COL[m.biome[i]] : TERRAIN_COL[m.terrain[i]]);
        if (m.resource[i] === ResourceKind.Tree && m.biome[i] === 3) col = [60, 90, 70];
        // Higher ground reads lighter.
        const lift = 1 + (m.elev[i] >> 1) * 0.12;
        const o = (py * this.canvas.width + px) * 4;
        img.data[o] = Math.min(255, col[0] * lift);
        img.data[o + 1] = Math.min(255, col[1] * lift);
        img.data[o + 2] = Math.min(255, col[2] * lift);
        img.data[o + 3] = 255;
      }
    }
    this.base = img;
  }

  draw(): void {
    const ctx = this.ctx;
    const s = this.s;
    if (this.base) {
      const fog = this.vis.fog;
      const src = this.base.data;
      const dst = this.frame.data;
      for (let i = 0; i < this.pixelTile.length; i++) {
        const t = this.pixelTile[i];
        const o = i * 4;
        const f = t < 0 ? 0 : fog ? fog[t] : 2;
        const k = t < 0 ? 0 : f === 2 ? 1 : f === 1 ? 0.5 : 0;
        dst[o] = src[o] * k;
        dst[o + 1] = src[o + 1] * k;
        dst[o + 2] = src[o + 2] * k;
        dst[o + 3] = t < 0 ? 0 : 255;
      }
      ctx.putImageData(this.frame, 0, 0);
    }
    for (const id of s.entities) {
      if (!this.vis.canSee(id) || s.c.inside[id] !== undefined) continue;
      const p = s.c.position[id];
      const def = KINDS[s.c.kind[id]];
      const c = this.toMini(p.x + def.size / 2, p.y + def.size / 2);
      const r = def.isBuilding ? 3 : 1.5;
      ctx.fillStyle = '#000';
      ctx.fillRect(Math.round(c.x - r - 1), Math.round(c.y - r / 2 - 1), Math.round(r * 2 + 2), Math.round(r + 2));
      ctx.fillStyle = s.players[s.c.owner[id]].color;
      ctx.fillRect(Math.round(c.x - r), Math.round(c.y - r / 2), Math.round(r * 2), Math.max(1, Math.round(r)));
    }
    // Waystones are marked from the start (goals to head for); caches once found.
    for (const w of s.frontier?.stones ?? []) {
      const c = this.toMini(w.x, w.y);
      ctx.beginPath();
      ctx.moveTo(c.x, c.y - 5);
      ctx.lineTo(c.x + 5, c.y);
      ctx.lineTo(c.x, c.y + 5);
      ctx.lineTo(c.x - 5, c.y);
      ctx.closePath();
      ctx.fillStyle = s.players[w.owner]?.color ?? '#efe6cc';
      ctx.fill();
      ctx.strokeStyle = w.contested ? '#ff5a3a' : '#1a120a';
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }
    // The places a story chapter sends you to, named.
    for (const w of storyPlaces(s)) {
      const c = this.toMini(w.x, w.y);
      ctx.beginPath();
      ctx.arc(c.x, c.y, w.short ? 6.5 : 5.5, 0, Math.PI * 2);
      if (w.short) {
        ctx.fillStyle = '#1a120a';
        ctx.fill();
      }
      ctx.strokeStyle = '#1a120a';
      ctx.lineWidth = 3.5;
      ctx.stroke();
      ctx.strokeStyle = '#ffd35a';
      ctx.lineWidth = 1.8;
      ctx.stroke();
      ctx.font = '600 11px Palatino, Georgia, serif';
      ctx.textAlign = 'center';
      ctx.lineWidth = 3;
      ctx.strokeStyle = 'rgba(12,8,4,0.9)';
      // A numbered stop carries its number inside the ring.
      const ty = w.short ? c.y + 4 : c.y - 9;
      // A long name near the edge moves in, so all of it can be read.
      const half = w.short ? 0 : ctx.measureText(w.name).width / 2 + 3;
      const tx = Math.max(half, Math.min(this.size - half, c.x));
      if (!w.short) ctx.strokeText(w.name, tx, ty);
      ctx.fillStyle = '#ffe08a';
      ctx.fillText(w.short ?? w.name, tx, ty);
    }
    // Whoever the story turns on: a gold dot each, and the name when there is only one.
    const lead = storyUnits(s);
    for (const id of lead) {
      const p = s.c.position[id];
      const c = this.toMini(p.x, p.y);
      ctx.beginPath();
      ctx.arc(c.x, c.y, 3.2, 0, Math.PI * 2);
      ctx.fillStyle = '#ffd35a';
      ctx.fill();
      ctx.strokeStyle = '#1a120a';
      ctx.lineWidth = 1.5;
      ctx.stroke();
      if (lead.length > 1) continue;
      const name = storyName(s, id)!.name;
      ctx.font = '600 11px Palatino, Georgia, serif';
      ctx.textAlign = 'left';
      ctx.lineWidth = 3;
      ctx.strokeStyle = 'rgba(12,8,4,0.9)';
      ctx.strokeText(name, c.x + 6, c.y + 4);
      ctx.fillStyle = '#ffe08a';
      ctx.fillText(name, c.x + 6, c.y + 4);
    }
    ctx.fillStyle = '#ffe98a';
    for (const k of s.frontier?.caches ?? []) {
      if (this.vis.fog && !this.vis.fog[idx(s.map, Math.floor(k.x), Math.floor(k.y))]) continue;
      const c = this.toMini(k.x, k.y);
      ctx.fillRect(c.x - 1.5, c.y - 1.5, 3, 3);
    }
    // Names may reach past the edge of the land; scans and the view stay on it.
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(this.size / 2, 0);
    ctx.lineTo(this.size, this.size / 4);
    ctx.lineTo(this.size / 2, this.size / 2);
    ctx.lineTo(0, this.size / 4);
    ctx.clip();
    // Satellite scans of ours: the ring they uncover.
    ctx.strokeStyle = '#8fe6ff';
    ctx.lineWidth = 1;
    for (const k of s.scans) {
      if (k.player !== this.player && this.vis.fog) continue;
      const c = this.toMini(k.x, k.y);
      const r = scanRadius(s, k.player) * this.a * Math.SQRT2;
      ctx.beginPath();
      ctx.ellipse(c.x, c.y, r, r / 2, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
    // Camera frustum: project the four view corners into the minimap.
    const cam = this.cam;
    const pts = [
      [0, 0],
      [cam.viewW, 0],
      [cam.viewW, cam.viewH],
      [0, cam.viewH],
    ].map(([vx, vy]) => {
      const sp = cam.viewToScreen(vx, vy);
      const w = screenToWorld(sp.x, sp.y);
      return this.toMini(w.x, w.y);
    });
    ctx.strokeStyle = '#fff6c8';
    ctx.lineWidth = 1;
    ctx.beginPath();
    pts.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
    ctx.closePath();
    ctx.stroke();
    ctx.restore();
  }
}
