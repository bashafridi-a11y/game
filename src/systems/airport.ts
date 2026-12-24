import { SIM_DT, alive, type Berth, type EntityId, type GameState } from '../engine/state';
import { speedFor } from '../engine/stats';
import { AIRPORT_KINDS, BAYS, RUNWAY_Y, bayCount } from '../entities/airport';
import { KINDS, type EntityKind } from '../entities/types';
import { angleTo, flightOf, orbit, steer } from './flight';

/**
 * Life at the airport. Every aircraft built there has a bay of its own
 * (`state.c.base` is the airport, `state.c.berth` the bay and what it is doing):
 * it stands parked until it has an order or sees an enemy, rolls out and takes
 * off, and once its target is gone it flies home, lands, taxis in and is
 * mended. Sent somewhere without a fight it stays there. Gunships rise and set
 * down straight from their bay. Aircraft without an airport stay in the air
 * until one of their own has a bay free. Carriers keep their planes in the air
 * (flight.ts).
 */

/** Share of the climb to full height made in a tick. */
const CLIMB = 0.035;
/** Ticks without an enemy before it turns for home. */
const CALM = 30;
/** Aircraft coming home still take on enemies this close to the airport (tiles). */
const HOME_SKY = 9;
/** Ticks between two take-offs; a landing keeps the runway two and a half times as long. */
const SPACING = 24;
/** Landing starts between these distances (tiles) from the airport. */
const FINAL_NEAR = 2.5;
const FINAL_FAR = 6.5;
/** Taxi speeds, tiles a second. */
const TAXI = 1.6;
const ROLL_OUT = 2.4;
/** Ticks of the take-off run along the runway, and when the wheels leave the ground. */
const RUN = 26;
const LIFT_OFF = 10;

/** The airport an aircraft is based at, 0 if none. */
export function airportOf(s: GameState, id: EntityId): EntityId {
  const b = s.c.base[id];
  return b !== undefined && s.c.kind[b] === 'airfield' ? b : 0;
}

/** Standing or rolling on the ground: nobody can shoot at it (the airport is the target). */
export function grounded(s: GameState, id: EntityId): boolean {
  const b = s.c.berth[id];
  return !!b && b.bay >= 0 && b.alt < 0.15;
}

/** Up in the air and free to fight. */
export function airborne(s: GameState, id: EntityId): boolean {
  const b = s.c.berth[id];
  return !b || ((b.phase === 'air' || b.phase === 'home') && b.alt > 0.6);
}

/** Its fight is over: on the way back it looks for no other, except over its own airport. */
export function homeward(s: GameState, id: EntityId): boolean {
  const b = s.c.berth[id];
  const field = airportOf(s, id);
  if (!b?.due || !field || s.c.guard[id] || s.c.combat[id].amX >= 0) return false;
  const [p, f] = [s.c.position[id], s.c.position[field]];
  return Math.hypot(p.x - f.x - KINDS.airfield.size / 2, p.y - f.y - KINDS.airfield.size / 2) > HOME_SKY;
}

/** Aircraft based at an airport. */
export function basedAt(s: GameState, field: EntityId): EntityId[] {
  return s.entities.filter((id) => s.c.base[id] === field);
}

/** Bays not yet taken or promised to an aircraft in the queue. */
export function baysFree(s: GameState, field: EntityId): number {
  const queued = s.c.production[field]?.queue.filter((q) => AIRPORT_KINDS.includes(q as EntityKind)).length ?? 0;
  return bayCount(s.players[s.c.owner[field]].era) - basedAt(s, field).length - queued;
}

/** Give an aircraft a bay at an airport of its own. False if there is no room. */
export function assignBay(s: GameState, id: EntityId, field: EntityId): boolean {
  if (s.c.kind[field] !== 'airfield' || s.c.construction[field] !== undefined || s.c.owner[field] !== s.c.owner[id] || !AIRPORT_KINDS.includes(s.c.kind[id])) return false;
  if (airportOf(s, id) === field) return true;
  if (baysFree(s, field) <= 0) return false;
  const taken = new Set(basedAt(s, field).map((o) => s.c.berth[o]?.bay));
  const bay = BAYS.findIndex((_, i) => !taken.has(i));
  s.c.base[id] = field;
  s.c.berth[id] = { bay, phase: 'air', alt: s.c.berth[id]?.alt ?? 1, due: !busy(s, id), calm: CALM, t: 0, x: 0, y: 0, h: 0, len: 0, dir: 1 };
  return true;
}

/** A new aircraft stands ready in its bay. */
export function parkNew(s: GameState, id: EntityId, field: EntityId): void {
  if (!assignBay(s, id, field)) return;
  const b = s.c.berth[id];
  const spot = bayAt(s, field, b.bay);
  s.c.position[id] = { x: spot.x, y: spot.y };
  b.phase = 'parked';
  b.alt = 0;
  if (KINDS[s.c.kind[id]].winged) flightOf(s, id).h = spot.h;
}

/** Where a bay is on the map, and which way an aircraft stands in it. */
export function bayAt(s: GameState, field: EntityId, bay: number): { x: number; y: number; h: number } {
  const p = s.c.position[field];
  const b = BAYS[bay];
  return { x: p.x + b.x, y: p.y + b.y, h: b.h };
}

/** Has it anything to do away from its bay? */
function busy(s: GameState, id: EntityId): boolean {
  const cb = s.c.combat[id];
  return !!cb?.target || !!s.c.mover[id] || !!s.c.guard[id] || (cb?.amX ?? -1) >= 0;
}

/** Turn on the spot or while rolling. */
function pivot(s: GameState, id: EntityId, h: number): boolean {
  if (!KINDS[s.c.kind[id]].winged) return true;
  const f = flightOf(s, id);
  const da = angleTo(f.h, h);
  f.h += Math.max(-0.3, Math.min(0.3, da));
  return Math.abs(da) < 0.3;
}

/** Roll toward a point at `v` tiles a second. True on arrival. */
function roll(s: GameState, id: EntityId, x: number, y: number, v: number): boolean {
  const p = s.c.position[id];
  const [dx, dy] = [x - p.x, y - p.y];
  const d = Math.hypot(dx, dy);
  if (d <= v * SIM_DT) {
    p.x = x;
    p.y = y;
    return true;
  }
  pivot(s, id, Math.atan2(dy, dx));
  p.x += (dx / d) * v * SIM_DT;
  p.y += (dy / d) * v * SIM_DT;
  return false;
}

function runwayFree(s: GameState, field: EntityId): boolean {
  return (s.c.runway[field] ?? 0) <= s.tick;
}

/** Which way to take off: toward what it is after, but not into the edge of the map. */
function takeOffSide(s: GameState, id: EntityId, cx: number): number {
  const to = s.c.combat[id]?.target ? s.c.position[s.c.combat[id].target]?.x : s.c.mover[id]?.goalX;
  const dir = (to ?? s.map.width / 2) >= cx ? 1 : -1;
  const room = dir > 0 ? s.map.width - cx : cx;
  return room < 6 ? -dir : dir;
}

/** One tick of an aircraft's life. True when it was moved here: the rest of the time it flies like any other. */
export function berthTick(s: GameState, id: EntityId): boolean {
  const kind = s.c.kind[id];
  if (!AIRPORT_KINDS.includes(kind)) return false;
  let b = s.c.berth[id];
  if (s.c.base[id] !== undefined && !alive(s, s.c.base[id])) {
    delete s.c.base[id];
    if (b) b.due = true;
  }
  const field = airportOf(s, id);
  if (!field || !b) {
    // No bay (its airport fell, or it flies from a carrier): get up and stay up until there is room somewhere.
    if (b) {
      b.bay = -1;
      b.phase = 'air';
      b.alt = Math.min(1, b.alt + CLIMB);
    }
    if (s.c.base[id] === undefined && (s.tick + id) % 20 === 0) claim(s, id);
    return false;
  }
  b = s.c.berth[id];
  const winged = !!KINDS[kind].winged;
  const p = s.c.position[id];
  const fp = s.c.position[field];
  const [cx, ry] = [fp.x + KINDS.airfield.size / 2, fp.y + RUNWAY_Y];
  const bay = bayAt(s, field, b.bay);
  const wanted = busy(s, id);
  // The airport is being moved: wait in the air until it stands.
  const closed = s.c.construction[field] !== undefined;

  if (b.phase === 'air') {
    b.alt = Math.min(1, b.alt + CLIMB);
    if (s.c.combat[id]?.target) b.due = true;
    if (wanted) b.calm = 0;
    else if (!closed && b.due && ++b.calm >= CALM) b.phase = 'home';
    return false;
  }
  if (b.phase === 'home') {
    if (wanted || !b.due) {
      b.phase = 'air';
      return false;
    }
    b.alt = Math.min(1, b.alt + CLIMB);
    if (!winged) {
      if (roll(s, id, bay.x, bay.y, speedFor(s, id))) b.phase = 'land';
      return true;
    }
    const d = Math.hypot(cx - p.x, ry - p.y);
    if (d > FINAL_NEAR && d < FINAL_FAR && b.alt >= 1 && runwayFree(s, field)) startLanding(s, id, b, cx, field);
    else steer(s, id, orbit(p, cx, ry, 4.5), speedFor(s, id));
    return true;
  }
  if (b.phase === 'land') {
    if (wanted || !b.due) {
      b.phase = b.alt > 0.3 ? 'air' : 'roll';
      b.t = 0;
      b.dir = winged ? b.dir : 1;
      return b.phase === 'roll';
    }
    if (!winged) {
      b.alt = Math.max(0, b.alt - CLIMB);
      if (!b.alt) b.phase = 'parked';
      return true;
    }
    glide(s, id, b, cx - b.dir * 1.9, ry);
    return true;
  }
  if (b.phase === 'taxi') {
    b.alt = 0;
    if (wanted) {
      b.phase = 'roll';
      b.t = 0;
      b.dir = takeOffSide(s, id, cx);
    } else if (Math.abs(p.x - bay.x) > 0.01) roll(s, id, bay.x, ry, ROLL_OUT);
    else if (roll(s, id, bay.x, bay.y, TAXI)) b.phase = 'parked';
    return true;
  }
  if (b.phase === 'parked') {
    p.x = bay.x;
    p.y = bay.y;
    if (pivot(s, id, bay.h) && wanted && (!winged || runwayFree(s, field))) {
      b.phase = 'roll';
      b.t = 0;
      b.dir = takeOffSide(s, id, cx);
      if (winged) s.c.runway[field] = s.tick + SPACING;
    }
    return true;
  }
  // Rolling out and taking off.
  if (!winged) {
    b.alt += CLIMB;
    if (b.alt >= 0.6) takeOff(s, id, b);
    return true;
  }
  if (b.t === 0 && Math.abs(p.y - ry) > 0.01) {
    roll(s, id, p.x, ry, ROLL_OUT);
    return true;
  }
  b.t++;
  pivot(s, id, b.dir > 0 ? 0 : Math.PI);
  p.x = Math.max(0.5, Math.min(s.map.width - 0.5, p.x + b.dir * Math.min(speedFor(s, id), 0.8 + b.t * 0.16) * SIM_DT));
  if (b.t > LIFT_OFF) b.alt = Math.min(1, b.alt + CLIMB);
  if (b.t >= RUN) {
    flightOf(s, id).h = b.dir > 0 ? 0 : Math.PI;
    takeOff(s, id, b);
  }
  return true;
}

function takeOff(s: GameState, id: EntityId, b: Berth): void {
  b.phase = 'air';
  b.calm = 0;
  // Whatever it went up for is gone already: come straight back.
  if (!busy(s, id)) b.due = true;
}

function startLanding(s: GameState, id: EntityId, b: Berth, cx: number, field: EntityId): void {
  const p = s.c.position[id];
  b.phase = 'land';
  b.dir = p.x < cx ? 1 : -1;
  b.t = 0;
  b.x = p.x;
  b.y = p.y;
  b.h = flightOf(s, id).h;
  b.len = Math.hypot(cx - b.dir * 1.9 - p.x, s.c.position[field].y + RUNWAY_Y - p.y);
  s.c.runway[field] = s.tick + SPACING * 2.5;
}

/** The approach: a curve from where it turned in to the runway's end, sinking all the way. */
function glide(s: GameState, id: EntityId, b: Berth, x1: number, y1: number): void {
  const p = s.c.position[id];
  b.t++;
  const u = Math.min(1, b.t / Math.max(20, ((b.len * 1.2) / (speedFor(s, id) * 0.75)) * 20));
  const [u2, u3] = [u * u, u * u * u];
  const [a, m0, c, m1] = [2 * u3 - 3 * u2 + 1, (u3 - 2 * u2 + u) * b.len, 3 * u2 - 2 * u3, (u3 - u2) * b.len];
  const x = Math.max(0.5, Math.min(s.map.width - 0.5, a * b.x + m0 * Math.cos(b.h) + c * x1 + m1 * b.dir));
  const y = Math.max(0.5, Math.min(s.map.height - 0.5, a * b.y + m0 * Math.sin(b.h) + c * y1));
  if (Math.hypot(x - p.x, y - p.y) > 1e-3) pivot(s, id, Math.atan2(y - p.y, x - p.x));
  p.x = x;
  p.y = y;
  const v = Math.max(0, (u - 0.2) / 0.8);
  b.alt = Math.min(b.alt, 1 - v * v * (3 - 2 * v));
  if (u >= 1) {
    b.phase = 'taxi';
    b.alt = 0;
  }
}

/** Look for the nearest airport of its own with a bay to spare. */
function claim(s: GameState, id: EntityId): void {
  const p = s.c.position[id];
  let best = 0;
  let bestD = Infinity;
  for (const o of s.entities) {
    if (s.c.kind[o] !== 'airfield' || s.c.owner[o] !== s.c.owner[id] || s.c.construction[o] !== undefined || baysFree(s, o) <= 0) continue;
    const d = Math.hypot(s.c.position[o].x - p.x, s.c.position[o].y - p.y);
    if (d < bestD) [best, bestD] = [o, d];
  }
  if (best) assignBay(s, id, best);
}
