/**
 * Isometric projection math (2:1 diamond grid).
 *
 * World space: tile coordinates (x, y), floats allowed. Tile (0,0) is the top
 * corner of the map diamond; +x runs down-right, +y runs down-left.
 * Screen space: pixels at zoom 1, origin at the top corner of tile (0,0).
 *
 *   sx = (x - y) * TILE_W / 2
 *   sy = (x + y) * TILE_H / 2
 *
 *   x  = sy / TILE_H + sx / TILE_W
 *   y  = sy / TILE_H - sx / TILE_W
 */
export const TILE_W = 64;
export const TILE_H = 32;
export const HALF_W = TILE_W / 2;
export const HALF_H = TILE_H / 2;

export interface Vec2 {
  x: number;
  y: number;
}

/** World (tile) -> screen pixels at zoom 1. Returns the tile's top corner for integer coords. */
export function worldToScreen(x: number, y: number): Vec2 {
  return { x: (x - y) * HALF_W, y: (x + y) * HALF_H };
}

/** Screen pixels at zoom 1 -> world (tile) coordinates as floats. */
export function screenToWorld(sx: number, sy: number): Vec2 {
  return { x: sy / TILE_H + sx / TILE_W, y: sy / TILE_H - sx / TILE_W };
}

/** Screen pixels -> integer tile containing that point. */
export function screenToTile(sx: number, sy: number): Vec2 {
  const w = screenToWorld(sx, sy);
  return { x: Math.floor(w.x), y: Math.floor(w.y) };
}

/** Painter's-order depth key: larger is drawn later (in front). */
export function depthOf(x: number, y: number): number {
  return x + y;
}
