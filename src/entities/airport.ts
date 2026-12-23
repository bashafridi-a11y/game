import { KINDS, type EntityKind } from './types';

/**
 * The airport's ground plan, shared by the simulation (systems/airport.ts) and
 * the model (render3d/airport3d.ts): a runway along x with parking bays on both
 * sides. Offsets are tiles from the building's top corner.
 */

/** Aircraft that live at an airport: everything it builds. */
export const AIRPORT_KINDS = KINDS.airfield.trains as EntityKind[];

/** Middle of the runway. */
export const RUNWAY_Y = 2.7;

const COLUMNS = [0.7, 1.9, 3.1, 4.3];
/** Bays in the order they open: the row by the hangars first, then the middle and the ends of the front row. */
export const BAYS: ReadonlyArray<{ x: number; y: number; h: number }> = [
  ...COLUMNS.map((x) => ({ x, y: 1.65, h: Math.PI / 2 })),
  ...[1, 2, 0, 3].map((i) => ({ x: COLUMNS[i], y: 3.75, h: -Math.PI / 2 })),
];

/** How many aircraft one airport takes in an era: 4 in the Industrial, 6 in the Modern, 8 in the Nuclear Era. */
export function bayCount(era: number): number {
  return era <= 5 ? 4 : era === 6 ? 6 : 8;
}
