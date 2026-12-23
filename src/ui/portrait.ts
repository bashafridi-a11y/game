import { eraStyle } from '../entities/eras';
import { KINDS, type EntityKind } from '../entities/types';
import { buildingSprite, finishBuilding, type BuildingArt } from '../render/buildings';
import { unitFrame } from '../render/figure';
import { hearthCampSprite, keepSprite, makeCanvas } from '../render/sprites';

const cache = new Map<string, HTMLCanvasElement>();

type Taker = (kind: EntityKind, era: number, faction: string, color: string, w: number, h: number) => HTMLCanvasElement | null;
let taker: Taker | null = null;
/** Where stills of the real 3D models come from (null: only the flat drawings). */
export function setPictureSource(take: Taker | null): void {
  taker = take;
}
const stills = new Map<string, string>();
const asked = new Map<string, () => void>();
let queued = false;
/** Take one waiting still a frame. */
function takeNext(): void {
  queued = false;
  const [key, job] = asked.entries().next().value ?? [];
  if (key === undefined || !job) return;
  asked.delete(key);
  job();
  if (asked.size) wait();
}
function wait(): void {
  if (queued) return;
  queued = true;
  requestAnimationFrame(takeNext);
}

/**
 * Shows a unit in `img`: the flat drawing at once, and the still of its real model, with its
 * nation's own dress and weapons, as soon as that is taken (one a frame, then kept).
 */
export function showUnit(img: HTMLImageElement, kind: EntityKind, era: number, faction: string, color: string, size: number): void {
  const key = `${kind}|${era}|${faction}|${color}|${size}`;
  const still = stills.get(key);
  img.src = still ?? portrait(kind, era, faction, color, size).toDataURL();
  if (still || !taker || KINDS[kind].isBuilding) return;
  img.dataset.still = key;
  if (asked.has(key)) return;
  asked.set(key, () => {
    const c = taker?.(kind, era, faction, color, size * 2, size * 2);
    if (!c) return;
    stills.set(key, c.toDataURL());
    for (const el of document.querySelectorAll<HTMLImageElement>('img[data-still]')) if (el.dataset.still === key) el.src = stills.get(key)!;
  });
  wait();
}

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
