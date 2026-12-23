import { drawFrontier } from './frontier';
import { drawHoverTile } from './hover';
import { drawLoadMark, type ResourceGlyph } from './glyphs';
import { drawAttackLines, type AttackLines } from './attackLines';
import { drawScans, type ScanMark } from './scans';
import { drawGuardMarks, type GuardMark } from './guard';
import { drawRallyFlags, type RallyFlag } from './rally';
import { HALF_W, TILE_H, worldToScreen } from '../engine/iso';
import { ResourceKind, idx, inBounds } from '../engine/map';
import { hash2 } from '../engine/rng';
import { defOf, type EntityId, type GameState } from '../engine/state';
import { eraStyle } from '../entities/eras';
import { DIG, coverOf, type CoverStyle } from '../entities/digin';
import { KINDS, STRIKE, isSiege, type EntityKind } from '../entities/types';
import { baseReach, dugGun, maxHpFor, unitEra } from '../engine/stats';
import { buildingSprite, finishBuilding, footprintSprite, type BuildingArt } from './buildings';
import { bakeGround, drawWaterGlints, type Ground } from './ground';
import { SoftFog } from './fog';
import { drawFire, drawRemains, drawShots, drawVignette, type Remains, type Shot } from './effects';
import { drawCover } from './digin';
import { shotStyle, shotTicks } from './shots';
import { ALTITUDE, lookKey, mirror, unitFrame, type Anim, type Tool } from './figure';
import { MIN_ZOOM, type Camera } from './camera';
import {
  berrySprite,
  goldSprite,
  hearthCampSprite,
  keepSprite,
  stoneSprite,
  cropTile,
  tileFill,
  treeSprite,
  type Sprite,
} from './sprites';

const VARIANTS = 4;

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
  /** Fraction of the sprite visible from the bottom (construction). */
  clip?: number;
  /** Health ratio to draw a bar for. */
  hp?: number;
  barY?: number;
  barW?: number;
  /** Colour of a carried resource bundle. */
  carry?: ResourceGlyph;
  alpha?: number;
  /** A dug-in soldier's cover, and how much of it stands (0..1). */
  cover?: { style: CoverStyle; up: number };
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
  private trees: Sprite[] = [];
  private berries: Sprite[] = [];
  private golds: Sprite[] = [];
  private stones: Sprite[] = [];
  private sprites = new Map<string, Sprite>();
  private okTile = tileFill('rgba(90,220,90,0.35)');
  private crops = [0, 1, 2, 3].map((k) => cropTile(k));
  private badTile = tileFill('rgba(230,60,50,0.4)');
  private time = 0;
  private ground: Ground | null = null;
  private groundSeed = -1;
  private fog = new SoftFog();
  private facing = new Map<EntityId, number>();
  private seen = new Map<EntityId, Remains>();
  private remains: Remains[] = [];

  constructor(private canvas: HTMLCanvasElement) {
    this.ctx = canvas.getContext('2d')!;
    this.bctx = this.back.getContext('2d')!;
    for (let v = 0; v < VARIANTS; v++) {
      this.trees.push(treeSprite(v));
      this.berries.push(berrySprite(v));
      this.golds.push(goldSprite(v));
      this.stones.push(stoneSprite(v));
    }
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

  /** Finished (outlined, shadow-casting) building sprite for a kind/era style/colour. */
  private buildingArt(kind: EntityKind, style: number, color: string): Sprite {
    return this.cached(`b|${kind}|${style}|${color}`, () => {
      const size = KINDS[kind].size;
      const raw =
        kind === 'capital' && style === 0 ? hearthCampSprite(color)
        : kind === 'capital' && style === 1 ? keepSprite(color)
        : buildingSprite((kind === 'dock' ? 'storehouse' : kind) as BuildingArt, style, color, size);
      const flat = kind === 'farm' || kind === 'airfield' || kind === 'silo';
      return finishBuilding(raw, raw.ay + size * TILE_H, !flat);
    });
  }

  private cached(key: string, make: () => Sprite): Sprite {
    let sp = this.sprites.get(key);
    if (!sp) {
      sp = make();
      this.sprites.set(key, sp);
    }
    return sp;
  }

  render(
    s: GameState,
    cam: Camera,
    dtMs: number,
    hover: { x: number; y: number } | null,
    selected: Set<EntityId>,
    interp: { prev: Map<EntityId, { x: number; y: number }>; alpha: number },
    overlay: {
      box: { x0: number; y0: number; x1: number; y1: number } | null;
      marker: { x: number; y: number; age: number } | null;
      rally?: RallyFlag[];
      scans?: ScanMark[];
      guards?: GuardMark[];
      attacks?: { lines: AttackLines[]; age: number };
      ghost?: { kind: EntityKind; x: number; y: number; valid: boolean; player: number } | null;
    },
    vis: { fog: Uint8Array | null; canSee: (id: EntityId) => boolean },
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

    const drawables: Drawable[] = [];

    // Ground: one baked canvas for the whole map, plus animated water glints.
    if (!this.ground || this.groundSeed !== s.seed) {
      this.ground = bakeGround(m, s.seed);
      this.groundSeed = s.seed;
    }
    const g0 = this.ground;
    {
      const sx0 = left + g0.offsetX;
      const cx0 = Math.max(0, sx0);
      const cy0 = Math.max(0, top);
      const cx1 = Math.min(g0.canvas.width, sx0 + bw);
      const cy1 = Math.min(g0.canvas.height, top + bh);
      if (cx1 > cx0 && cy1 > cy0) b.drawImage(g0.canvas, cx0, cy0, cx1 - cx0, cy1 - cy0, cx0 - sx0, cy0 - top, cx1 - cx0, cy1 - cy0);
    }
    drawWaterGlints(b, g0, this.time, left, top, bw, bh);
    for (let y = minY; y <= maxY; y++) {
      for (let x = minX; x <= maxX; x++) {
        const i = idx(m, x, y);
        if (vis.fog && vis.fog[i] === 0) continue; // unexplored: nothing to show
        const v = Math.floor(hash2(x, y, s.seed) * VARIANTS);
        const p = worldToScreen(x, y);
        const dx = p.x - HALF_W - left;
        const dy = p.y - top;
        const r = m.resource[i] as ResourceKind;
        if (r === ResourceKind.Crop) {
          b.drawImage(this.crops[Math.min(3, Math.floor((m.amount[i] / 176) * 4))], dx, dy);
        } else if (r !== ResourceKind.None) {
          const pool = r === ResourceKind.Tree ? this.trees : r === ResourceKind.Berries ? this.berries : r === ResourceKind.Gold ? this.golds : this.stones;
          const c = worldToScreen(x + 0.5, y + 0.5);
          drawables.push({ depth: x + y + 1, sprite: pool[v], sx: c.x, sy: c.y });
        }
      }
    }

    // Remains of anything that died since last frame (drawn on the ground, under the living).
    for (const [id, r] of this.seen) {
      if (s.c.kind[id] === undefined) {
        this.remains.push({ ...r, t0: this.time });
        this.facing.delete(id);
      }
    }
    this.remains = drawRemains(b, this.remains, this.time, left, top);

    // Entities.
    const shots: Shot[] = [];
    const seen = new Map<EntityId, Remains>();
    const fires: Array<[number, number, number, number, number]> = [];
    for (const m of s.missiles) {
      if (m.start > s.tick || (vis.fog && vis.fog[Math.floor(m.y) * s.map.width + Math.floor(m.x)] !== 2)) continue;
      shots.push({ x0: m.x0, y0: m.y0, x1: m.x, y1: m.y, t: Math.min(1, (s.tick + interp.alpha - m.start) / (m.impact - m.start)), style: KINDS[m.kind].missile?.under ? 'bullet' : 'rocket', alt: 0, alt1: 0 });
    }
    for (const id of s.entities) {
      if (!vis.canSee(id) || s.c.inside[id] !== undefined) continue;
      const kind = s.c.kind[id];
      const pos = s.c.position[id];
      const cb = s.c.combat[id];
      const era = KINDS[kind].isBuilding ? s.players[s.c.owner[id]].era : unitEra(s.players[s.c.owner[id]], kind);
      if (cb && !KINDS[kind].missile && !defOf(s, id).salvo && (baseReach(s, id) >= 2 || KINDS[kind].heal || KINDS[kind].winged || dugGun(s, id))) {
        const age = s.tick - cb.lastShot + interp.alpha;
        const dur = shotTicks(kind, era, defOf(s, id).fires);
        if (age >= 0 && age < dur) {
          const sx = KINDS[kind].isBuilding ? pos.x + KINDS[kind].size / 2 : pos.x;
          const sy = KINDS[kind].isBuilding ? pos.y + KINDS[kind].size / 2 : pos.y;
          const at = [cb.shotX, cb.shotY, ...(cb.extra ?? [])];
          for (let k = 0; k < at.length; k += 2) shots.push({ x0: sx, y0: sy, x1: at[k], y1: at[k + 1], t: age / dur, style: shotStyle(kind, era, defOf(s, id).fires), alt: KINDS[kind].flying ? ALTITUDE : 0, alt1: cb.shotAlt ? ALTITUDE : 0 });
        }
      }
      const owner = s.players[s.c.owner[id]];
      const def = KINDS[kind];
      const style = eraStyle(owner.era);
      const maxHp = maxHpFor(s, id);
      const hpRatio = s.c.health[id] / maxHp;
      if (def.isBuilding) {
        const sp = this.buildingArt(kind, style, owner.color);
        const c = worldToScreen(pos.x, pos.y);
        if (kind !== 'farm') seen.set(id, { x: pos.x, y: pos.y, t0: 0, building: true, size: def.size, sprite: sp });
        if (s.c.construction[id] === undefined && hpRatio < 0.6 && kind !== 'farm') fires.push([pos.x, pos.y, def.size, hpRatio, id]);
        if (kind !== 'farm') {
          const fp = this.cached(`fp|${def.size}|${style}|${id % 3}`, () => footprintSprite(def.size, style === 0 ? 'dirt' : style === 1 ? 'stone' : 'concrete', 31 + (id % 3)));
          b.drawImage(fp.canvas, Math.round(c.x - fp.ax - left), Math.round(c.y - fp.ay - top));
        }
        const mid = worldToScreen(pos.x + def.size / 2, pos.y + def.size / 2);
        const cons = s.c.construction[id];
        drawables.push({
          depth: pos.x + pos.y + def.size, sprite: sp, sx: c.x, sy: c.y, selected: selected.has(id),
          ringX: mid.x, ringY: mid.y, ringR: def.size * HALF_W * 0.95,
          clip: cons !== undefined ? 0.25 + 0.75 * cons : undefined,
          hp: selected.has(id) || hpRatio < 1 ? hpRatio : undefined,
          barY: c.y - 14,
        });
      } else {
        const pr = interp.prev.get(id);
        const ix = pr ? pr.x + (pos.x - pr.x) * interp.alpha : pos.x;
        const iy = pr ? pr.y + (pos.y - pr.y) * interp.alpha : pos.y;
        const c = worldToScreen(ix, iy);
        const w = s.c.worker[id];
        // Animation state is derived from the sim each frame (UI-only facing memory).
        const moving = !!pr && (Math.abs(pos.x - pr.x) > 1e-4 || Math.abs(pos.y - pr.y) > 1e-4);
        let face = this.facing.get(id) ?? (hash2(id, 1, 9) > 0.5 ? 1 : -1);
        let anim: Anim = 'idle';
        let frame = 0;
        const since = cb ? s.tick - cb.lastShot : 1e9;
        const faceTo = (tx: number, ty: number) => {
          const d = tx - ty - (pos.x - pos.y);
          if (Math.abs(d) > 0.05) face = d > 0 ? 1 : -1;
        };
        if (cb && since >= 0 && since < 9 && (cb.shotX || cb.shotY)) {
          anim = 'attack';
          frame = Math.min(2, Math.floor(since / 3));
          faceTo(cb.shotX, cb.shotY);
        } else if (moving) {
          anim = 'walk';
          frame = Math.floor(this.time / 130 + id * 0.37) % 4;
          faceTo(pos.x + (pos.x - pr!.x) * 10, pos.y + (pos.y - pr!.y) * 10);
        } else if (w && w.phase === 'work' && w.task !== 'idle') {
          anim = 'work';
          frame = Math.floor(this.time / 260 + id * 0.5) % 2;
          if (w.task === 'gather') faceTo(w.resX + 0.5, w.resY + 0.5);
          else if (s.c.position[w.buildId]) {
            const bp = s.c.position[w.buildId];
            const bs = KINDS[s.c.kind[w.buildId]]?.size ?? 1;
            faceTo(bp.x + bs / 2, bp.y + bs / 2);
          }
        }
        this.facing.set(id, face);
        let tool: Tool = 'none';
        if (w) {
          if (w.task === 'build') tool = 'hammer';
          else if (w.task === 'gather' && w.phase !== 'toDrop') {
            const rk = w.resKind as ResourceKind;
            tool = rk === ResourceKind.Tree ? 'axe' : rk === ResourceKind.Gold || rk === ResourceKind.Stone ? 'pick' : 'basket';
          }
        }
        const look = { kind, era, faction: owner.faction, color: owner.color, tool };
        const flick = def.flying ? Math.floor(this.time / 60) % 2 : 0;
        const key = `f|${lookKey(look)}|${owner.color}|${anim}|${frame}|${face}|${flick}`;
        const sp = this.cached(key, () => {
          const base = this.cached(`f|${lookKey(look)}|${owner.color}|${anim}|${frame}|1|${flick}`, () => unitFrame(look, anim, frame, flick));
          return face === 1 ? base : mirror(base);
        });
        const fly = def.flying ? ALTITUDE : 0;
        seen.set(id, { x: ix, y: iy, t0: 0, building: false, size: 1, sprite: sp });
        const tall = defOf(s, id).role === 'cavalry' ? 42 : kind === 'hero' ? 40 : kind === 'tank' || isSiege(kind) ? 32 : 34;
        drawables.push({
          depth: fly ? 1e6 + ix + iy : ix + iy, sprite: sp, sx: c.x, sy: c.y, selected: selected.has(id),
          ringR: kind === 'tank' || isSiege(kind) || kind === 'cavalry' ? 13 : 8,
          hp: selected.has(id) || hpRatio < 1 ? hpRatio : undefined,
          carry: w && w.carry > 0 && w.carryKind ? w.carryKind : undefined,
          barY: c.y - tall - fly,
          barW: kind === 'tank' || isSiege(kind) || kind === 'cavalry' ? 22 : 16,
          cover: s.c.dug[id] >= 0 ? { style: coverOf(era).style, up: Math.min(1, (s.tick - s.c.dug[id]) / DIG.ticks) } : undefined,
        });
      }
    }

    // Placement ghost.
    if (overlay.ghost) {
      const g = overlay.ghost;
      const owner = s.players[g.player];
      const style = eraStyle(owner.era);
      const sp = this.buildingArt(g.kind, style, owner.color);
      const c = worldToScreen(g.x, g.y);
      drawables.push({ depth: 1e9, sprite: sp, sx: c.x, sy: c.y, alpha: 0.45 });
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
      const p = worldToScreen(hover.x + 0.5, hover.y + 0.5);
      drawHoverTile(b, p.x - left, p.y - top, 1);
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
      if (d.cover) drawCover(b, d.sx - left, d.sy - top, d.cover.style, false, d.cover.up);
      if (d.alpha !== undefined) b.globalAlpha = d.alpha;
      if (d.clip !== undefined) {
        // Under construction: the building rises from its footprint.
        const h = d.sprite.canvas.height;
        const visible = Math.round(h * d.clip);
        b.drawImage(d.sprite.canvas, 0, h - visible, d.sprite.canvas.width, visible, x, y + h - visible, d.sprite.canvas.width, visible);
// (the footprint ground shows the site)
      } else b.drawImage(d.sprite.canvas, x, y);
      b.globalAlpha = 1;
      if (d.cover) drawCover(b, d.sx - left, d.sy - top, d.cover.style, true, d.cover.up);
      if (d.carry) drawLoadMark(b, d.carry, d.sx - left - 5, d.sy - top - 20);
      if (d.hp !== undefined) {
        const w = d.barW ?? (d.ringR ? Math.min(60, d.ringR) : 16);
        const bx = Math.round((d.ringX ?? d.sx) - left - w / 2);
        const by = Math.round((d.barY ?? d.sy - 30) - top);
        b.fillStyle = '#1a0806';
        b.fillRect(bx - 1, by - 1, w + 2, 4);
        b.fillStyle = d.hp > 0.5 ? '#5ad040' : d.hp > 0.25 ? '#e0c030' : '#e04030';
        b.fillRect(bx, by, Math.max(1, Math.round(w * d.hp)), 2);
      }
    }

    // Fires on damaged buildings, projectiles, and remains of the fallen.
    for (const [fx, fy, fs, fhp, fid] of fires) drawFire(b, fx, fy, fs, fhp, fid, this.time, left, top);
    drawShots(b, shots, left, top);
    this.seen = seen;

    // Fog of war: a low-res alpha map blitted with smoothing for soft edges.
    if (vis.fog) {
      this.fog.update(m, vis.fog, this.time);
      this.fog.draw(b, left, top, bw, bh);
    }

    drawFrontier(b, s, vis.fog, left, top, cam.zoom, this.time);
    if (overlay.attacks?.lines.length) drawAttackLines(b, overlay.attacks.lines, overlay.attacks.age, left, top, cam.zoom, this.time);
    if (overlay.guards?.length) drawGuardMarks(b, overlay.guards, left, top, cam.zoom, this.time);
    if (overlay.rally?.length) drawRallyFlags(b, overlay.rally, left, top, cam.zoom, this.time);
    if (overlay.scans?.length) drawScans(b, overlay.scans, left, top, cam.zoom, this.time);

    // Strikes: pulsing target ring while incoming, then an expanding fireball and shock ring.
    const R = STRIKE.radius;
    for (const k of s.strikes) {
      const c = worldToScreen(k.x, k.y);
      const pulse = 0.5 + 0.5 * Math.sin(this.time / 90);
      b.strokeStyle = `rgba(255,60,40,${0.5 + 0.5 * pulse})`;
      b.lineWidth = 1;
      b.beginPath();
      b.ellipse(Math.round(c.x - left) + 0.5, Math.round(c.y - top) + 0.5, R * HALF_W, (R * HALF_W) / 2, 0, 0, Math.PI * 2);
      b.stroke();
      b.beginPath();
      b.moveTo(c.x - left - 6, c.y - top);
      b.lineTo(c.x - left + 6, c.y - top);
      b.moveTo(c.x - left, c.y - top - 3);
      b.lineTo(c.x - left, c.y - top + 3);
      b.stroke();
    }
    for (const k of s.blasts) {
      const t = Math.min(1, (s.tick - k.impact + interp.alpha) / 60);
      const c = worldToScreen(k.x, k.y);
      const cx = c.x - left;
      const cy = c.y - top;
      const rr = R * HALF_W * (0.3 + 1.2 * t);
      b.fillStyle = `rgba(255,${Math.round(220 - 160 * t)},60,${0.85 * (1 - t)})`;
      b.beginPath();
      b.ellipse(cx, cy, rr, rr / 2, 0, 0, Math.PI * 2);
      b.fill();
      // Mushroom column.
      const h = 70 * Math.min(1, t * 3);
      b.fillStyle = `rgba(90,80,70,${0.8 * (1 - t)})`;
      b.fillRect(Math.round(cx - 6), Math.round(cy - h), 12, Math.round(h));
      b.beginPath();
      b.ellipse(cx, cy - h, 22 * (0.5 + t), 12 * (0.5 + t), 0, 0, Math.PI * 2);
      b.fill();
      b.fillStyle = `rgba(255,240,180,${1 - t})`;
      b.beginPath();
      b.ellipse(cx, cy - 4, 10 * (1 - t) + 2, 5 * (1 - t) + 1, 0, 0, Math.PI * 2);
      b.fill();
    }

    // Placement ghost footprint, drawn over everything so it is always readable.
    if (overlay.ghost) {
      const g = overlay.ghost;
      const size = KINDS[g.kind].size;
      for (let ty = g.y; ty < g.y + size; ty++) {
        for (let tx = g.x; tx < g.x + size; tx++) {
          const p = worldToScreen(tx, ty);
          b.drawImage(g.valid ? this.okTile : this.badTile, p.x - HALF_W - left, p.y - top);
        }
      }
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
    drawVignette(ctx, this.canvas.width, this.canvas.height);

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
