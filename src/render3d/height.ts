import { surfaceHeight, type TileMap } from '../engine/map';

/** World units of height per half level of elevation (a plateau of level 1 stands 2 * HSTEP tall). */
export const HSTEP = 0.75;

/** Ground height (three.js Y) at a world point. */
export function groundY(m: TileMap, x: number, y: number): number {
  return surfaceHeight(m, x, y) * HSTEP;
}
