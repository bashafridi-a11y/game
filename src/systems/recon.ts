import { idx } from '../engine/map';
import { nextFloat } from '../engine/rng';
import { defOf, type EntityId, type GameState } from '../engine/state';
import { rangeFor } from '../engine/stats';
import { orderPath } from './movement';

/**
 * Reconnaissance: satellite scans run out, and recon drones on survey pick
 * the next place to look at.
 */
const EVERY = 10;
/** Places a drone weighs up before each leg. */
const LOOKS = 14;
/** Tiles a drone keeps clear of guns its side knows about. */
const BERTH = 2;
/** Tiles a drone stays inside the map edge, where half its view would be wasted. */
const EDGE = 4;

/** Put a drone on survey; it sets off at the next check. */
export function startSurvey(s: GameState, id: EntityId): void {
  const p = s.c.position[id];
  s.c.survey[id] = { x: p.x, y: p.y };
}

export function reconSystem(s: GameState): void {
  if (s.scans.length) s.scans = s.scans.filter((k) => k.until > s.tick);
  if (s.tick % EVERY !== 0) return;
  for (const id of s.entities) if (s.c.survey[id] && !s.c.mover[id]) nextLeg(s, id);
}

/** Enemy buildings that shoot at aircraft and stand on ground this player has explored: [x, y, reach]. */
function knownGuns(s: GameState, player: number): Array<[number, number, number]> {
  const out: Array<[number, number, number]> = [];
  const fog = s.fog[player];
  for (const id of s.entities) {
    if (s.c.owner[id] === player || s.c.construction[id] !== undefined) continue;
    const d = defOf(s, id);
    if (!d.isBuilding || !d.attack || !d.antiAir) continue;
    const p = s.c.position[id];
    const half = d.size / 2;
    if (fog?.[idx(s.map, Math.floor(p.x + half), Math.floor(p.y + half))]) out.push([p.x + half, p.y + half, rangeFor(s, id) + half + BERTH]);
  }
  return out;
}

/** Does the straight flight from a to b pass within reach of any gun? */
export function crossesGuns(guns: Array<[number, number, number]>, ax: number, ay: number, bx: number, by: number): boolean {
  const dx = bx - ax;
  const dy = by - ay;
  const len2 = dx * dx + dy * dy || 1;
  return guns.some(([gx, gy, r]) => {
    const t = Math.max(0, Math.min(1, ((gx - ax) * dx + (gy - ay) * dy) / len2));
    return Math.hypot(ax + dx * t - gx, ay + dy * t - gy) < r;
  });
}

/** Fly on to the most useful of a few random spots: unexplored land first, then land out of sight, not where a sister drone is heading. */
function nextLeg(s: GameState, id: EntityId): void {
  const owner = s.c.owner[id];
  const fog = s.fog[owner];
  const p = s.c.position[id];
  const { width, height } = s.map;
  const guns = knownGuns(s, owner);
  const sisters = s.entities.filter((o) => o !== id && s.c.owner[o] === owner && s.c.survey[o]).map((o) => s.c.survey[o]);
  let best: { x: number; y: number } | null = null;
  let bestScore = 0;
  // Already inside a gun's reach? Then any way out will do, as long as it ends clear.
  const inside = crossesGuns(guns, p.x, p.y, p.x, p.y);
  for (let i = 0; i < LOOKS; i++) {
    const x = EDGE + nextFloat(s.rng) * (width - 2 * EDGE);
    const y = EDGE + nextFloat(s.rng) * (height - 2 * EDGE);
    if (inside ? crossesGuns(guns, x, y, x, y) : crossesGuns(guns, p.x, p.y, x, y)) continue;
    const seen = fog ? fog[idx(s.map, Math.floor(x), Math.floor(y))] : 2;
    let score = seen === 0 ? 100 : seen === 1 ? 60 : 20;
    score -= Math.hypot(x - p.x, y - p.y) * 0.6;
    for (const o of sisters) score -= Math.max(0, 14 - Math.hypot(x - o.x, y - o.y)) * 3;
    if (!best || score > bestScore) {
      best = { x, y };
      bestScore = score;
    }
  }
  if (!best) return;
  s.c.survey[id] = best;
  const tx = Math.floor(best.x);
  const ty = Math.floor(best.y);
  orderPath(s, id, { x0: tx, y0: ty, x1: tx + 1, y1: ty + 1, adjacent: false }, best.x, best.y);
}
