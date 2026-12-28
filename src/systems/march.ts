import { inBounds } from '../engine/map';
import { findPath, lineClear, nearestFreeTiles, smoothPath } from '../engine/pathfinding';
import { speedFor } from '../engine/stats';
import { defOf, type EntityId, type GameState } from '../engine/state';
import { armOf, rowsOf, type Arm, type Drill, type Shape } from '../entities/formations';
import { KINDS, type UnitRole } from '../entities/types';
import { orderPath, passFor } from './movement';

/**
 * Marching in formation. The group finds one way to its goal and every unit walks it at its own place beside
 * and before the others. Whoever has less of the way left than the hindmost slows down until all are level, so
 * the shape forms in the first few steps and the marching order holds on the road, not just at the end.
 */

/** Room a unit needs in formation (tiles): riders, engines, vehicles and ships are bigger than men. */
const ROOM: Partial<Record<UnitRole, number>> = { cavalry: 1.3, siege: 1.7, vehicle: 1.7, air: 1.8, naval: 2.4 };
/** The group forms up this far down the road, if the road is longer than the formation is deep. */
const FORM_UP = 4;
/** Everyone ends with a step this long straight ahead, so that all face the same way. */
const LAST_STEP = 0.6;
/** Tiles searched for a leg round something in the way of one unit. */
const LEG_NODES = 3000;

/** Ticks between checks on who is ahead. */
const DRESS_EVERY = 5;
/** Ahead of the hindmost by this much (tiles) still counts as level. */
const LEVEL = 0.15;
/** Slowest a unit that is ahead walks (share of the group's speed): never quite still, so nobody can hold up the rest for good. */
const DAWDLE = 0.12;
/** Units further behind the middle of the group than this are not waited for. */
const STRAGGLER = 25;

/** Room to the side, as a share of the room to the front: pointed shapes are broad. */
const SPREAD: Record<Shape, number> = { ranks: 1, line: 1, column: 1, diamond: 1.7, arrow: 1.5 };

type Pass = (x: number, y: number) => boolean;

/** A place in the formation relative to its middle: tiles forward and to the side. */
export interface Place {
  fwd: number;
  side: number;
}

const roomFor = (s: GameState, id: EntityId) => ROOM[defOf(s, id).role ?? 'civilian'] ?? 1;

/** The arm a unit marches with; workers, carts, ships and aircraft have none. */
export function armOfUnit(s: GameState, id: EntityId): Arm | null {
  const d = defOf(s, id);
  return d.naval || d.isBuilding ? null : armOf(d.role);
}

/** Units in marching order, front to back, split by arm. */
function byArm(s: GameState, units: EntityId[], drill: Drill): EntityId[][] {
  const at = (id: EntityId) => {
    const arm = armOfUnit(s, id);
    // Unarmed carts, workers and transports go behind everyone who can fight; aircraft and warships have no arm.
    return arm ? drill.order.indexOf(arm) : defOf(s, id).role === 'civilian' ? 20 : 10;
  };
  const parts = new Map<number, EntityId[]>();
  for (const id of units) parts.set(at(id), [...(parts.get(at(id)) ?? []), id]);
  return [...parts.keys()].sort((a, b) => a - b).map((k) => parts.get(k)!);
}

/** Everyone's place in the formation, for a group facing (dx, dy). */
export function placesFor(s: GameState, units: EntityId[], drill: Drill, dx: number, dy: number): Map<EntityId, Place> {
  const ahead = (id: EntityId) => s.c.position[id].x * dx + s.c.position[id].y * dy;
  const aside = (id: EntityId) => s.c.position[id].x * -dy + s.c.position[id].y * dx;
  const parts = byArm(s, units, drill);
  // Within an arm those already in front stay there, and within a row everyone keeps their side: less crossing.
  const order = parts.flatMap((p) => p.sort((a, b) => ahead(b) - ahead(a) || a - b));
  const pointed = drill.shape === 'arrow' || drill.shape === 'diamond';
  // One spacing for a whole arrowhead or diamond, between what most need and what the biggest do.
  const rooms = order.map((id) => roomFor(s, id));
  const even = (Math.max(...rooms) + rooms.reduce((a, b) => a + b, 0) / rooms.length) / 2;
  const out = new Map<EntityId, Place>();
  let i = 0;
  let depth = 0;
  let before = 0;
  for (const n of rowsOf(drill.shape, parts.map((p) => p.length))) {
    const row = order.slice(i, i + n).sort((a, b) => aside(a) - aside(b) || a - b);
    const room = pointed ? even : Math.max(...row.map((id) => roomFor(s, id)));
    if (i) depth += (before + room) / 2;
    before = room;
    row.forEach((id, c) => out.set(id, { fwd: -depth, side: (c - (n - 1) / 2) * room * SPREAD[drill.shape] }));
    i += n;
  }
  for (const p of out.values()) p.fwd += depth / 2;
  return out;
}

/** Send a group to (x, y) in formation. */
export function marchTo(s: GameState, ids: EntityId[], x: number, y: number, drill: Drill): void {
  const movers = ids.filter((id) => KINDS[s.c.kind[id]].speed > 0);
  // Ships go to the water nearest the goal, land units to the land.
  for (const naval of [true, false]) {
    const units = movers.filter((id) => !!KINDS[s.c.kind[id]].naval === naval);
    if (units.length) march(s, units, x, y, drill);
  }
}

function march(s: GameState, units: EntityId[], x: number, y: number, drill: Drill): void {
  const m = s.map;
  let cx = 0;
  let cy = 0;
  for (const id of units) {
    cx += s.c.position[id].x / units.length;
    cy += s.c.position[id].y / units.length;
  }
  const faced = drill.faceX !== undefined && drill.faceY !== undefined && Math.hypot(drill.faceX, drill.faceY) > 0.01;

  // One way for all, found by whoever stands nearest the middle: on foot if anyone is.
  const walkers = units.filter((id) => !KINDS[s.c.kind[id]].flying);
  const lead = [...(walkers.length ? walkers : units)].sort((a, b) => far(s, a, cx, cy) - far(s, b, cx, cy) || a - b)[0];
  const pass = passFor(s, lead);
  const from = s.c.position[lead];
  const gx = Math.floor(x);
  const gy = Math.floor(y);
  // With no way there (or none needed) the group forms up round the lead.
  orderPath(s, lead, { x0: gx, y0: gy, x1: gx + 1, y1: gy + 1, adjacent: false }, x, y);
  const way = s.c.mover[lead]?.path ?? [from.x, from.y];
  delete s.c.mover[lead];
  const bends: Array<[number, number]> = [];
  for (let i = 0; i + 1 < way.length; i += 2) if (!bends.length || Math.hypot(way[i] - bends[bends.length - 1][0], way[i + 1] - bends[bends.length - 1][1]) > 0.01) bends.push([way[i], way[i + 1]]);
  const [endX, endY] = bends[bends.length - 1];

  // The direction of each leg; a group that hardly moves faces where it is told to.
  const start: [number, number] = [cx, cy];
  const legs = bends.map(([bx, by], i) => {
    const [ax, ay] = i ? bends[i - 1] : start;
    const len = Math.hypot(bx - ax, by - ay);
    return { len, dx: len > 0.3 ? (bx - ax) / len : 0, dy: len > 0.3 ? (by - ay) / len : 0 };
  });
  const last = legs[legs.length - 1];
  if (faced) {
    const len = Math.hypot(drill.faceX!, drill.faceY!);
    last.dx = drill.faceX! / len;
    last.dy = drill.faceY! / len;
  } else if (!last.dx && !last.dy) last.dx = last.dy = Math.SQRT1_2;
  const first = legs.length > 1 && (legs[0].dx || legs[0].dy) ? legs[0] : last;

  const places = placesFor(s, units, drill, first.dx, first.dy);
  const marchers = walkers.length ? walkers : units;
  const cap = Math.min(...marchers.map((id) => speedFor(s, id)));
  const wide = Math.max(...[...places.values()].map((p) => Math.abs(p.side)), 0.01);
  const deep = Math.max(...[...places.values()].map((p) => p.fwd));
  const road = legs.reduce((n, l) => n + l.len, 0);
  const key = s.tick * 100000 + lead;
  const taken = new Set<number>();

  for (const [id, place] of places) {
    const p = s.c.position[id];
    const flies = !!KINDS[s.c.kind[id]].flying;
    const ok: Pass = flies ? (tx, ty) => inBounds(m, tx, ty) : pass;
    const slot = slotAt(s, endX, endY, last.dx, last.dy, place, ok, taken);
    if (!slot) continue;
    taken.add(Math.floor(slot[1]) * m.width + Math.floor(slot[0]));
    const tile = { x0: Math.floor(slot[0]), y0: Math.floor(slot[1]), x1: Math.floor(slot[0]) + 1, y1: Math.floor(slot[1]) + 1, adjacent: false };
    if (KINDS[s.c.kind[id]].winged) {
      orderPath(s, id, tile, slot[0], slot[1]); // aeroplanes never slow down: they only share the goal
      continue;
    }
    const path: number[] = [];
    const togo: number[] = [];
    let level = NaN;
    /** The way walked since the last call ends where the group has `rest` tiles of the common road left. */
    const mark = (rest: number) => {
      let x = togo.length ? path[togo.length - 2] : p.x;
      let y = togo.length ? path[togo.length - 1] : p.y;
      const lens: number[] = [];
      for (let i = togo.length; i < path.length; i += 2) {
        lens.push(Math.hypot(path[i] - x, path[i + 1] - y));
        x = path[i];
        y = path[i + 1];
      }
      const walked = lens.reduce((a, b) => a + b, 0);
      // Until all have fallen in, what counts is how far each has to walk.
      const rate = Number.isNaN(level) || walked < 0.01 ? 1 : (level - rest) / walked;
      let after = walked;
      for (const l of lens) togo.push(rest + (after -= l) * rate, rate);
      level = rest;
    };
    let hx = p.x;
    let hy = p.y;
    /** Go on to a point if one can walk straight there. */
    const go = (tx: number, ty: number) => {
      if (!ok(Math.floor(tx), Math.floor(ty)) || !lineClear(m, hx, hy, tx, ty, ok)) return false;
      path.push(tx, ty);
      hx = tx;
      hy = ty;
      return true;
    };
    /** Go on to a point round whatever is in the way. */
    const round = (tx: number, ty: number) => {
      const gx = Math.floor(tx);
      const gy = Math.floor(ty);
      const tiles = findPath(m, Math.floor(hx), Math.floor(hy), { x0: gx, y0: gy, x1: gx + 1, y1: gy + 1, adjacent: false }, ok, LEG_NODES);
      if (tiles[tiles.length - 1] !== gy * m.width + gx) return false;
      path.push(...smoothPath(m, hx, hy, tiles, ok));
      path[path.length - 2] = hx = tx;
      path[path.length - 1] = hy = ty;
      return true;
    };

    // Form up a little way down the first leg, unless one is already past that point.
    if (legs[0].len > FORM_UP + deep + 2 && (legs[0].dx || legs[0].dy)) {
      const { dx, dy } = legs[0];
      const own = (p.x - cx) * dx + (p.y - cy) * dy;
      const f = Math.max(FORM_UP + place.fwd, Math.min(own + 1, legs[0].len - 1));
      if (go(cx + dx * f - dy * place.side, cy + dy * f + dx * place.side)) mark(road - f + place.fwd);
    }
    let rest = road;
    let lost = false;
    for (let k = 0; k < bends.length - 1 && !lost; k++) {
      // Abreast of each other round every bend, closing up where the bends come thick and fast.
      const a = legs[k];
      const b = legs[k + 1];
      const nx = a.dx + b.dx;
      const ny = a.dy + b.dy;
      const n = Math.hypot(nx, ny);
      const side = n > 0.2 ? place.side * Math.min(1, (Math.min(a.len, b.len) * 0.45) / wide) : 0;
      const [bx, by] = bends[k];
      const at = (share: number) => go(bx - (n ? ny / n : 0) * side * share, by + (n ? nx / n : 0) * side * share);
      if (!at(1) && !at(0.5) && !at(0)) lost = !round(bx, by);
      rest -= a.len;
      if (!lost) mark(rest + place.fwd);
    }
    const sx = slot[0] - last.dx * LAST_STEP;
    const sy = slot[1] - last.dy * LAST_STEP;
    if (!lost && (faced || Math.hypot(sx - hx, sy - hy) > 1) && go(sx, sy)) mark(LAST_STEP);
    if (lost || (!go(slot[0], slot[1]) && !round(slot[0], slot[1]))) {
      // No way beside the others: find one's own.
      if (!orderPath(s, id, tile, slot[0], slot[1])) continue;
    } else {
      mark(0);
      s.c.mover[id] = { path, togo, goalX: slot[0], goalY: slot[1], stuckTicks: 0 };
    }
    const mv = s.c.mover[id];
    mv.cap = cap;
    mv.march = key;
  }
  dress(s, [...places.keys()].filter((id) => s.c.mover[id]?.march === key));
}

const far = (s: GameState, id: EntityId, x: number, y: number) => Math.hypot(s.c.position[id].x - x, s.c.position[id].y - y);

/** A free spot for a place in the formation round (x, y), on ground one can walk straight to from there. */
function slotAt(s: GameState, x: number, y: number, dx: number, dy: number, p: Place, ok: Pass, taken: Set<number>): [number, number] | null {
  const m = s.map;
  const free = (tx: number, ty: number) => ok(tx, ty) && !taken.has(ty * m.width + tx);
  const sx = x + dx * p.fwd - dy * p.side;
  const sy = y + dy * p.fwd + dx * p.side;
  if (ok(Math.floor(sx), Math.floor(sy)) && lineClear(m, x, y, sx, sy, ok)) {
    // Places lie a tile or more apart but may share a tile where they straddle its edges: that is no clash.
    return [sx, sy];
  }
  const inSight = (tx: number, ty: number) => free(tx, ty) && lineClear(m, x, y, tx + 0.5, ty + 0.5, ok);
  const alt = nearestFreeTiles(m, sx, sy, 1, inSight)[0] ?? nearestFreeTiles(m, x, y, 1, free, 20)[0];
  return alt ? [alt[0] + 0.5, alt[1] + 0.5] : null;
}

/** How far a unit still has to go, in tiles of the group's common road: the same for all who are in their places. */
function left(s: GameState, id: EntityId): number {
  const { path, togo } = s.c.mover[id];
  let { x, y } = s.c.position[id];
  if (togo?.length) return togo[0] + togo[1] * Math.hypot(path[0] - x, path[1] - y);
  let sum = 0;
  for (let i = 0; i + 1 < path.length; i += 2) {
    sum += Math.hypot(path[i] - x, path[i + 1] - y);
    x = path[i];
    y = path[i + 1];
  }
  return sum;
}

/** Keep one marching group level: those ahead slow down, the hindmost hurry at their own best speed. */
function dress(s: GameState, group: EntityId[]): void {
  const togo = group.map((id) => left(s, id));
  const sorted = [...togo].sort((a, b) => a - b);
  const middle = sorted[sorted.length >> 1] ?? 0;
  const hindmost = Math.max(0, ...togo.filter((d) => d <= middle + STRAGGLER));
  const spread = hindmost - (sorted[0] ?? 0);
  group.forEach((id, i) => {
    const mv = s.c.mover[id];
    const cap = mv.cap ?? speedFor(s, id);
    const ahead = hindmost - togo[i];
    if (ahead > LEVEL) mv.pace = cap * Math.max(DAWDLE, 1 - (ahead - LEVEL) * 0.9);
    else mv.pace = ahead < 0 || spread > LEVEL * 3 ? speedFor(s, id) : cap;
  });
}

/** Every few ticks, keep all marching groups in step. */
export function marchSystem(s: GameState): void {
  if (s.tick % DRESS_EVERY) return;
  const groups = new Map<number, EntityId[]>();
  for (const id of s.entities) {
    const key = s.c.mover[id]?.march;
    if (key === undefined) continue;
    const g = groups.get(key);
    if (g) g.push(id);
    else groups.set(key, [id]);
  }
  for (const g of groups.values()) dress(s, g);
}
