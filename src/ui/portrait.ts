import { eraStyle } from '../entities/eras';
import { KINDS, type EntityKind } from '../entities/types';
import { buildingSprite, finishBuilding, type BuildingArt } from '../render/buildings';
import { unitFrame } from '../render/figure';
import { hearthCampSprite, keepSprite, makeCanvas } from '../render/sprites';

const cache = new Map<string, HTMLCanvasElement>();

/**
 * A framed picture of a unit or building, drawn from the same procedural art
 * as the map, for the status panel and command buttons. Crisp integer scaling.
 */
export function portrait(kind: EntityKind, era: number, faction: string, color: string, size: number): HTMLCanvasElement {
  const key = `${kind}|${era}|${faction}|${color}|${size}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const def = KINDS[kind];
  const style = eraStyle(era);
  let src: HTMLCanvasElement;
  if (def.isBuilding) {
    const raw = kind === 'capital' && style === 0 ? hearthCampSprite(color) : kind === 'capital' && style === 1 ? keepSprite(color) : buildingSprite((kind === 'dock' ? 'storehouse' : kind) as BuildingArt, style, color, def.size);
    src = finishBuilding(raw, raw.ay + def.size * 32, false).canvas;
  } else {
    src = unitFrame({ kind, era, faction, color, tool: kind === 'worker' ? 'hammer' : 'none' }, 'idle', 0, 0).canvas;
  }
  const bounds = opaqueBounds(src);
  const scale = Math.max(1, Math.floor(Math.min(size / bounds.w, size / bounds.h)));
  const fit = Math.min(size / bounds.w, size / bounds.h);
  const [c, ctx] = makeCanvas(size, size);
  ctx.imageSmoothingEnabled = fit < 1;
  const s = fit < 1 ? fit : scale;
  const w = bounds.w * s;
  const h = bounds.h * s;
  ctx.drawImage(src, bounds.x, bounds.y, bounds.w, bounds.h, Math.round((size - w) / 2), Math.round((size - h) / 2), w, h);
  cache.set(key, c);
  return c;
}

function opaqueBounds(c: HTMLCanvasElement): { x: number; y: number; w: number; h: number } {
  const d = c.getContext('2d')!.getImageData(0, 0, c.width, c.height).data;
  let x0 = c.width;
  let y0 = c.height;
  let x1 = 0;
  let y1 = 0;
  for (let y = 0; y < c.height; y++)
    for (let x = 0; x < c.width; x++)
      if (d[(y * c.width + x) * 4 + 3] > 160) {
        if (x < x0) x0 = x;
        if (x > x1) x1 = x;
        if (y < y0) y0 = y;
        if (y > y1) y1 = y;
      }
  if (x1 < x0) return { x: 0, y: 0, w: c.width, h: c.height };
  return { x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 };
}
