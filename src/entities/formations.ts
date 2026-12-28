import type { UnitRole } from './types';

/** The shape a marching group keeps. */
export type Shape = 'ranks' | 'line' | 'arrow' | 'diamond' | 'column';

/** The arms of an army, as far as its marching order goes. */
export type Arm = 'foot' | 'horse' | 'missile' | 'siege' | 'healer';

/** How a group marches: its shape, and which arm goes ahead of which. */
export interface Drill {
  shape: Shape;
  /** Front to back; every arm once. */
  order: Arm[];
  /** Which way to face, for a group that forms up where it stands. */
  faceX?: number;
  faceY?: number;
}

export const SHAPES: Array<{ id: Shape; name: string; text: string }> = [
  { id: 'ranks', name: 'Ranks', text: 'a solid block, a few rows deep' },
  { id: 'line', name: 'Line', text: 'one straight line, shoulder to shoulder; each arm makes a line of its own' },
  { id: 'arrow', name: 'Arrowhead', text: 'a point in front that widens to the rear' },
  { id: 'diamond', name: 'Diamond', text: 'a point in front and behind, strongest in the middle' },
  { id: 'column', name: 'Column', text: 'long and narrow, for bridges, fords and forest paths' },
];

export const ARMS: Record<Arm, { name: string; roles: UnitRole[] }> = {
  foot: { name: 'Infantry', roles: ['infantry'] },
  horse: { name: 'Cavalry', roles: ['cavalry', 'vehicle'] },
  missile: { name: 'Archers', roles: ['archer'] },
  siege: { name: 'Artillery', roles: ['siege'] },
  healer: { name: 'Healers', roles: ['support'] },
};

/** The marching order a new player starts with. */
export const USUAL_ORDER: Arm[] = ['foot', 'horse', 'missile', 'siege', 'healer'];

export const DEFAULT_DRILL: Drill = { shape: 'ranks', order: USUAL_ORDER };

/** The arm a role belongs to; workers, ships and aircraft have none and follow at the back. */
export function armOf(role: UnitRole | undefined): Arm | null {
  for (const a of Object.keys(ARMS) as Arm[]) if (role && ARMS[a].roles.includes(role)) return a;
  return null;
}

/** Any list of arms made whole: known arms once each, the missing ones added in the usual order. */
export function fullOrder(list: unknown): Arm[] {
  const known = (Array.isArray(list) ? list : []).filter((a): a is Arm => typeof a === 'string' && Object.hasOwn(ARMS, a));
  return [...new Set([...known, ...USUAL_ORDER])];
}

/** Move an arm to the head of the marching order. */
export function toFront(order: Arm[], arm: Arm): Arm[] {
  return [arm, ...order.filter((a) => a !== arm)];
}

/** Longest straight line; more units than this make a second one behind it. */
const LINE_MAX = 24;

/**
 * How many stand in each row, front to back. `parts` are the sizes of the arms in marching order. Ranks, lines
 * and columns start a new row for each arm; an arrowhead or diamond is one shape filled from its point back.
 */
export function rowsOf(shape: Shape, parts: number[]): number[] {
  const n = parts.reduce((a, b) => a + b, 0);
  if (!n) return [];
  if (shape === 'arrow') return arrowRows(n);
  if (shape === 'diamond') return diamondRows(n);
  const width = shape === 'line' ? LINE_MAX : shape === 'column' ? (n > 30 ? 4 : n > 12 ? 3 : 2) : Math.max(2, Math.ceil(Math.sqrt(n * 2)));
  const rows: number[] = [];
  for (const p of parts) for (let left = p; left > 0; left -= width) rows.push(Math.min(left, width));
  return rows;
}

function arrowRows(n: number): number[] {
  const rows: number[] = [];
  for (let w = 1; n > 0; w++) {
    rows.push(Math.min(w, n));
    n -= w;
  }
  return rows;
}

function diamondRows(n: number): number[] {
  if (n < 4) return n < 3 ? Array<number>(n).fill(1) : [1, 2];
  const k = Math.floor(Math.sqrt(n));
  const up = Array.from({ length: k }, (_, i) => i + 1);
  const rows = [...up, ...up.slice(0, -1).reverse()];
  let extra = n - k * k;
  while (extra >= k) {
    rows.splice(k, 0, k);
    extra -= k;
  }
  // One over widens the middle; more make another row of their own width on the way to the rear point.
  if (extra === 1) rows[k - 1]++;
  else if (extra) rows.splice(rows.lastIndexOf(extra), 0, extra);
  return rows;
}
