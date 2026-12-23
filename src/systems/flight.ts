import { SIM_DT, alive, type EntityId, type Flight, type GameState } from '../engine/state';
import { maxHpFor, speedFor } from '../engine/stats';
import { KINDS } from '../entities/types';

/**
 * How aeroplanes fly (kinds with `KindDef.winged`). They never stop: they head
 * for where they are sent, turning no faster than their turn rate, and circle
 * there; with a target they fly over it, carry on past and come round for
 * another pass. Hovering flyers (gunships, drones) do not use this: they move
 * like everyone else in movement.ts, only in a straight line.
 */
/** How far past the target a pass carries on, in turning radii plus this many tiles. */
const PASS = 1.5;
/** Aircraft beside their own airport mend this share of their health a second, once left alone for MEND_CALM ticks; twice that in their bay. */
export const MEND_RATE = 0.03;
export const MEND_RANGE = 5;
const MEND_CALM = 100;

/** Angle from heading `a` to heading `b`, the short way round. */
export function angleTo(a: number, b: number): number {
  return Math.atan2(Math.sin(b - a), Math.cos(b - a));
}

/** The flight record of an aeroplane (made on its first tick in the air). */
export function flightOf(s: GameState, id: EntityId): Flight {
  const p = s.c.position[id];
  return (s.c.flight[id] ??= { h: (id * 2.39996) % (Math.PI * 2), ax: p.x, ay: p.y, out: false });
}

/** Is `(x, y)` ahead of the aeroplane, close enough to its nose to shoot at? */
export function ahead(s: GameState, id: EntityId, x: number, y: number): boolean {
  const p = s.c.position[id];
  return Math.abs(angleTo(flightOf(s, id).h, Math.atan2(y - p.y, x - p.x))) < 0.9;
}

/** The carrier an aeroplane is based on, while it floats (0 for one based at an airport). */
export function carrierOf(s: GameState, id: EntityId): EntityId {
  const b = s.c.base[id];
  if (b === undefined || s.c.kind[b] === 'airfield') return 0;
  if (alive(s, b)) return b;
  delete s.c.base[id];
  return 0;
}

/** Fly one aeroplane for one tick. */
export function fly(s: GameState, id: EntityId): void {
  const def = KINDS[s.c.kind[id]];
  const p = s.c.position[id];
  const f = flightOf(s, id);
  const speed = speedFor(s, id);
  const radius = speed / def.winged!;
  const mv = s.c.mover[id];
  const target = s.c.combat[id]?.target ?? 0;
  let want = f.h;
  if (target && alive(s, target)) {
    const td = KINDS[s.c.kind[target]];
    const tp = s.c.position[target];
    const half = td.isBuilding ? td.size / 2 : 0;
    const dx = tp.x + half - p.x;
    const dy = tp.y + half - p.y;
    const d = Math.hypot(dx, dy);
    const to = Math.atan2(dy, dx);
    if (f.out) f.out = d < radius * 2 + PASS;
    // Over the target, or it slipped inside the turning circle: fly on and come round again.
    else if (d < 0.5 || (d < radius * 2 && Math.abs(angleTo(f.h, to)) > 1)) f.out = true;
    if (!f.out) want = to;
    f.ax = p.x;
    f.ay = p.y;
  } else if (mv?.path.length) {
    f.out = false;
    const gx = mv.path[mv.path.length - 2];
    const gy = mv.path[mv.path.length - 1];
    want = Math.atan2(gy - p.y, gx - p.x);
    f.ax = gx;
    f.ay = gy;
    if (Math.hypot(gx - p.x, gy - p.y) < radius + 0.4) delete s.c.mover[id];
  } else {
    // Circle: along the tangent, leaning in when too far out and out when too close.
    f.out = false;
    const ship = carrierOf(s, id);
    if (ship) {
      // Based on a carrier: circle it wherever it goes.
      f.ax = s.c.position[ship].x;
      f.ay = s.c.position[ship].y;
    }
    want = orbit(p, f.ax, f.ay, radius * 1.3);
  }
  steer(s, id, want, speed);
}

/** Heading for circling a point at a distance. */
export function orbit(p: { x: number; y: number }, x: number, y: number, ring: number): number {
  const dx = p.x - x;
  const dy = p.y - y;
  const lean = Math.max(-1, Math.min(1, (Math.hypot(dx, dy) - ring) / ring)) * (Math.PI / 2);
  return Math.atan2(dy, dx) + Math.PI / 2 + lean;
}

/** Fly on for one tick, turning toward heading `want`. */
export function steer(s: GameState, id: EntityId, want: number, speed: number): void {
  const p = s.c.position[id];
  const f = flightOf(s, id);
  const { width, height } = s.map;
  // Turn back before the edge of the world.
  if (p.x < 1.5 || p.y < 1.5 || p.x > width - 1.5 || p.y > height - 1.5) want = Math.atan2(height / 2 - p.y, width / 2 - p.x);
  const turn = KINDS[s.c.kind[id]].winged! * SIM_DT;
  f.h += Math.max(-turn, Math.min(turn, angleTo(f.h, want)));
  p.x = Math.max(0.5, Math.min(width - 0.5, p.x + Math.cos(f.h) * speed * SIM_DT));
  p.y = Math.max(0.5, Math.min(height - 0.5, p.y + Math.sin(f.h) * speed * SIM_DT));
}

/** Ground crews: damaged aircraft near a finished airfield or a carrier of their own are patched up. */
export function mendAircraft(s: GameState): void {
  let fields: EntityId[] | undefined;
  for (const id of s.entities) {
    if (!KINDS[s.c.kind[id]].flying) continue;
    const max = maxHpFor(s, id);
    const parked = s.c.berth[id]?.phase === 'parked';
    if (s.c.health[id] >= max || (!parked && s.tick - (s.c.vet[id]?.hitAt ?? -MEND_CALM) < MEND_CALM)) continue;
    fields ??= s.entities.filter((b) => (s.c.kind[b] === 'airfield' || KINDS[s.c.kind[b]].deck) && s.c.construction[b] === undefined);
    const p = s.c.position[id];
    const near = (b: EntityId) => {
      const half = KINDS[s.c.kind[b]].isBuilding ? KINDS.airfield.size / 2 : 0;
      return Math.hypot(s.c.position[b].x + half - p.x, s.c.position[b].y + half - p.y) <= MEND_RANGE;
    };
    if (fields.some((b) => s.c.owner[b] === s.c.owner[id] && near(b))) s.c.health[id] = Math.min(max, s.c.health[id] + max * MEND_RATE * (parked ? 2 : 1) * SIM_DT);
  }
}
