import { speedFor } from '../engine/stats';
import { idx, inBounds, isPassable, isSailable } from '../engine/map';
import { findPath, lineClear, nearestFreeTiles, smoothPath, type Goal } from '../engine/pathfinding';
import { SIM_DT, type EntityId, type GameState } from '../engine/state';
import { KINDS } from '../entities/types';
import { moveKey, regionLabels } from '../engine/world';
import { berthTick } from './airport';
import { fly, mendAircraft } from './flight';

const ARRIVE_EPS = 0.06;
const UNIT_RADIUS = 0.28;
/** Ships keep at least this far apart (hulls are bigger than soldiers). */
const SHIP_GAP = 1.1;
/** Aircraft keep at least this far apart. */
const AIR_GAP = 0.8;

/** Walkability for a player's ground units (their own gates are open to them). */
export function passableFn(s: GameState, player = -1) {
  return (x: number, y: number) => isPassable(s.map, x, y, player);
}

/** Where ships can go. */
export function sailableFn(s: GameState) {
  return (x: number, y: number) => isSailable(s.map, x, y);
}

/** Where a unit can move: ships on water, aircraft anywhere on the map, the rest on foot (own gates open). */
export function passFor(s: GameState, id: EntityId) {
  const d = KINDS[s.c.kind[id]];
  if (d.flying) return (x: number, y: number) => inBounds(s.map, x, y);
  if (d.naval) return sailableFn(s);
  return passableFn(s, s.c.owner[id]);
}

/** A way found by one of a marching group; the others near it join it instead of each searching the whole map. */
interface Road {
  tiles: number[];
  /** Bends of the straightened road: [index into tiles, x, y]. */
  bends?: Array<[number, number, number]>;
}
/** Shorter ways than this (tiles) are searched for one by one. */
const ROAD_MIN = 40;
/** A follower joins the road this far past the point nearest to it, and leaves it this far before the end. */
const ROAD_JOIN = 6;
const ROAD_LEAVE = 10;
/** Tiles searched for each short leg to or from the road. */
const LEG_NODES = 1200;

/** The road as straight stretches from its start to where followers leave it. */
function straighten(s: GameState, road: Road, leave: number, pass: (x: number, y: number) => boolean): Array<[number, number, number]> {
  const w = s.map.width;
  const r = road.tiles;
  const pts = smoothPath(s.map, (r[0] % w) + 0.5, ((r[0] / w) | 0) + 0.5, r.slice(1, leave + 1), pass);
  const out: Array<[number, number, number]> = [];
  let i = 1;
  for (let k = 0; k < pts.length; k += 2) {
    const t = Math.floor(pts[k + 1]) * w + Math.floor(pts[k]);
    while (r[i] !== t) i++;
    out.push([i, pts[k], pts[k + 1]]);
  }
  return out;
}

/** The first unit's road with a leg of one's own at either end; null if there is no road worth joining. */
function byRoad(s: GameState, sx: number, sy: number, goal: Goal, pass: (x: number, y: number) => boolean, road: Road, from: { x: number; y: number }): { path: number[]; last: number } | null {
  const r = road.tiles;
  if (r.length < ROAD_MIN) return null;
  const w = s.map.width;
  const leave = r.length - ROAD_LEAVE;
  let near = 0;
  let nearD = Infinity;
  for (let i = 0; i < leave; i++) {
    const d = Math.hypot((r[i] % w) - sx, ((r[i] / w) | 0) - sy);
    if (d < nearD) {
      nearD = d;
      near = i;
    }
  }
  const join = near + ROAD_JOIN;
  if (nearD > ROAD_MIN / 2 || join >= leave) return null;
  const at = (i: number) => ({ x: r[i] % w, y: (r[i] / w) | 0 });
  const j = at(join);
  const on = findPath(s.map, sx, sy, { x0: j.x, y0: j.y, x1: j.x + 1, y1: j.y + 1, adjacent: false }, pass, LEG_NODES);
  if (on[on.length - 1] !== r[join]) return null;
  const l = at(leave);
  const off = findPath(s.map, l.x, l.y, goal, pass, LEG_NODES);
  road.bends ??= straighten(s, road, leave, pass);
  const path = smoothPath(s.map, from.x, from.y, on, pass);
  const ahead = road.bends.filter(([i]) => i > join);
  // From where one joins, the next bend may lie round a corner.
  if (ahead.length && !lineClear(s.map, j.x + 0.5, j.y + 0.5, ahead[0][1], ahead[0][2], pass)) path.push(...smoothPath(s.map, j.x + 0.5, j.y + 0.5, r.slice(join + 1, ahead[0][0]), pass));
  for (const [, x, y] of ahead) path.push(x, y);
  path.push(...smoothPath(s.map, l.x + 0.5, l.y + 0.5, off, pass));
  return { path, last: off.length ? off[off.length - 1] : r[leave] };
}

/** Maps wider than this look for a way round a closed goal before searching the land for one. */
const WIDE = 200;
/** How far from a goal nobody can walk to the nearest ground that one can is looked for, in tiles. */
const NEAR_GOAL = 60;

/**
 * On the widest maps, a goal that can't be walked to (a tile built over, an island) is swapped for the
 * nearest tile that can: finding that out by searching would walk the whole land, long enough to feel.
 */
function openGoal(s: GameState, id: EntityId, sx: number, sy: number, goal: Goal): Goal {
  const m = s.map;
  if (m.width <= WIDE) return goal;
  const lab = regionLabels(s, moveKey(s, id));
  const here = lab[idx(m, sx, sy)];
  if (here < 0) return goal;
  const out = goal.adjacent ? 1 : 0;
  for (let r = 0; r <= NEAR_GOAL; r++) {
    let best: [number, number] | null = null;
    let bestD = Infinity;
    const y1 = goal.y1 - 1 + out + r;
    const x1 = goal.x1 - 1 + out + r;
    for (let y = goal.y0 - out - r; y <= y1; y++)
      for (let x = goal.x0 - out - r; x <= x1; x += r && y > goal.y0 - out - r && y < y1 ? Math.max(1, x1 - goal.x0 + out + r) : 1) {
        if (!inBounds(m, x, y) || lab[idx(m, x, y)] !== here) continue;
        if (!r) return goal;
        const d = Math.hypot(x - sx, y - sy);
        if (d < bestD) {
          bestD = d;
          best = [x, y];
        }
      }
    if (best) return { x0: best[0], y0: best[1], x1: best[0] + 1, y1: best[1] + 1, adjacent: false };
  }
  return goal;
}

/**
 * Give an entity a path to a goal rectangle. Returns false if no progress
 * is possible. `finalX/finalY` is the exact end point (defaults to the
 * centre of the last tile).
 */
export function orderPath(s: GameState, id: EntityId, goal: Goal, finalX?: number, finalY?: number, roads?: Road[]): boolean {
  const p = s.c.position[id];
  if (KINDS[s.c.kind[id]].flying) {
    // Aircraft fly straight to the goal centre (or exact point).
    const gx = finalX ?? (goal.x0 + goal.x1) / 2;
    const gy = finalY ?? (goal.y0 + goal.y1) / 2;
    const tx = Math.max(0.5, Math.min(s.map.width - 0.5, gx));
    const ty = Math.max(0.5, Math.min(s.map.height - 0.5, gy));
    s.c.mover[id] = { path: [tx, ty], goalX: tx, goalY: ty, stuckTicks: 0 };
    return true;
  }
  const pass = passFor(s, id);
  const sx = Math.floor(p.x);
  const sy = Math.floor(p.y);
  // A scattered group needs more than one road: whoever is far from those found so far adds one of their own.
  let joined: ReturnType<typeof byRoad> = null;
  for (const r of roads ?? []) if ((joined = byRoad(s, sx, sy, goal, pass, r, p))) break;
  const tiles = joined ? [joined.last] : findPath(s.map, sx, sy, openGoal(s, id, sx, sy, goal), pass);
  if (roads && !joined && tiles.length >= ROAD_MIN) roads.push({ tiles });
  let path = joined ? joined.path : smoothPath(s.map, p.x, p.y, tiles, pass);
  if (finalX !== undefined && finalY !== undefined && tiles.length) {
    const last = tiles[tiles.length - 1];
    const lx = last % s.map.width;
    const ly = (last / s.map.width) | 0;
    // Only use the exact point if it is inside the final tile.
    if (Math.floor(finalX) === lx && Math.floor(finalY) === ly) {
      path[path.length - 2] = finalX;
      path[path.length - 1] = finalY;
    }
  }
  if (!tiles.length) {
    // Already in the goal tile, or nothing reachable: settle on the exact point if close.
    if (finalX !== undefined && finalY !== undefined && Math.floor(finalX) === sx && Math.floor(finalY) === sy) path = [finalX, finalY];
    else {
      delete s.c.mover[id];
      return false;
    }
  }
  s.c.mover[id] = { path, goalX: path[path.length - 2], goalY: path[path.length - 1], stuckTicks: 0 };
  return true;
}

/** Spread a group over free tiles around a point and path each unit there. */
/** Front-to-back order of roles in a formation: melee in front, missiles and siege behind. */
const RANK_ORDER: Record<string, number> = { infantry: 0, cavalry: 1, vehicle: 1, support: 2, archer: 2, civilian: 3, siege: 3, air: 4 };

/**
 * Move a group. Plain moves spread units over the free tiles nearest the
 * target. With `formation`, units line up in ranks facing the direction of
 * travel (melee in front, missile and siege behind) and march at the speed
 * of the slowest member so the group arrives together.
 */
export function groupMove(s: GameState, ids: EntityId[], x: number, y: number, formation = false): void {
  const movers = ids.filter((id) => KINDS[s.c.kind[id]].speed > 0);
  // Ships and land units each go to the free spots nearest the target in their own element.
  const fleet = movers.filter((id) => KINDS[s.c.kind[id]].naval);
  const units = movers.filter((id) => !KINDS[s.c.kind[id]].naval);
  if (fleet.length) moveGroup(s, fleet, x, y, formation, sailableFn(s), 20);
  if (!units.length) return;
  const flying = units.every((id) => KINDS[s.c.kind[id]].flying);
  const pass = flying ? (tx: number, ty: number) => tx >= 0 && ty >= 0 && tx < s.map.width && ty < s.map.height : passableFn(s, s.c.owner[units[0]]);
  moveGroup(s, units, x, y, formation, pass, 12);
}

function moveGroup(s: GameState, units: EntityId[], x: number, y: number, formation: boolean, pass: (x: number, y: number) => boolean, maxR: number): void {
  if (formation && units.length > 1) {
    formationMove(s, units, x, y, pass);
    return;
  }
  const spots = nearestFreeTiles(s.map, x, y, units.length, pass, maxR);
  if (!spots.length) return;
  // Assign closest units to closest spots for a tidy formation (deterministic order).
  const order = [...units].sort((a, b) => {
    const pa = s.c.position[a];
    const pb = s.c.position[b];
    return Math.hypot(pa.x - x, pa.y - y) - Math.hypot(pb.x - x, pb.y - y) || a - b;
  });
  const roads: Road[] = [];
  order.forEach((id, i) => {
    const [tx, ty] = spots[Math.min(i, spots.length - 1)];
    const exact = units.length === 1 && Math.floor(x) === tx && Math.floor(y) === ty;
    orderPath(s, id, { x0: tx, y0: ty, x1: tx + 1, y1: ty + 1, adjacent: false }, exact ? x : tx + 0.5, exact ? y : ty + 0.5, roads);
  });
}

/** Formation slots: ranks perpendicular to the direction of travel, 1 tile apart. */
export function formationSlots(n: number, cx: number, cy: number, dirX: number, dirY: number): Array<[number, number]> {
  const cols = Math.max(2, Math.ceil(Math.sqrt(n * 2)));
  const out: Array<[number, number]> = [];
  for (let i = 0; i < n; i++) {
    const r = Math.floor(i / cols);
    const inRow = Math.min(cols, n - r * cols);
    const c = (i % cols) - (inRow - 1) / 2;
    // Perpendicular (-dirY, dirX) across the rank, back along -dir per rank.
    out.push([cx + -dirY * c - dirX * r, cy + dirX * c - dirY * r]);
  }
  return out;
}

function formationMove(s: GameState, units: EntityId[], x: number, y: number, pass: (x: number, y: number) => boolean): void {
  let mx = 0;
  let my = 0;
  for (const id of units) {
    mx += s.c.position[id].x;
    my += s.c.position[id].y;
  }
  mx /= units.length;
  my /= units.length;
  const len = Math.hypot(x - mx, y - my) || 1;
  const dx = (x - mx) / len;
  const dy = (y - my) / len;
  // Front ranks first; within a role, keep the unit's side of the group (less crossing).
  const side = (id: EntityId) => (s.c.position[id].x - mx) * -dy + (s.c.position[id].y - my) * dx;
  const order = [...units].sort((a, b) => (RANK_ORDER[KINDS[s.c.kind[a]].role ?? 'civilian'] ?? 3) - (RANK_ORDER[KINDS[s.c.kind[b]].role ?? 'civilian'] ?? 3) || a - b);
  const slots = formationSlots(order.length, x, y, dx, dy);
  const cols = Math.max(2, Math.ceil(Math.sqrt(order.length * 2)));
  // Within each rank, sort members by their current side so they don't cross paths.
  for (let r = 0; r * cols < order.length; r++) {
    const rank = order.slice(r * cols, (r + 1) * cols).sort((a, b) => side(a) - side(b) || a - b);
    order.splice(r * cols, rank.length, ...rank);
  }
  const taken = new Set<number>();
  const free = (tx: number, ty: number) => pass(tx, ty) && !taken.has(ty * s.map.width + tx);
  const marchers = order.filter((id) => !KINDS[s.c.kind[id]].flying);
  const cap = marchers.length ? Math.min(...marchers.map((id) => speedFor(s, id))) : 0;
  const roads: Road[] = [];
  order.forEach((id, i) => {
    // Snap each slot to its own tile centre (slots sit 1 tile apart, so rounding keeps them distinct).
    let tx = Math.round(slots[i][0] - 0.5);
    let ty = Math.round(slots[i][1] - 0.5);
    let fx = tx + 0.5;
    let fy = ty + 0.5;
    if (!free(tx, ty)) {
      const alt = nearestFreeTiles(s.map, fx, fy, 1, free)[0];
      if (!alt) return;
      [tx, ty] = alt;
      fx = tx + 0.5;
      fy = ty + 0.5;
    }
    taken.add(ty * s.map.width + tx);
    if (orderPath(s, id, { x0: tx, y0: ty, x1: tx + 1, y1: ty + 1, adjacent: false }, fx, fy, roads) && !KINDS[s.c.kind[id]].flying) {
      const mv = s.c.mover[id];
      if (mv) mv.cap = cap;
    }
  });
}

/** Advance units along their paths, then push overlapping units apart. */
export function movementSystem(s: GameState): void {
  mendAircraft(s);
  for (const id of s.entities) {
    if (KINDS[s.c.kind[id]].flying && berthTick(s, id)) continue;
    if (KINDS[s.c.kind[id]].winged) {
      fly(s, id);
      continue;
    }
    const mv = s.c.mover[id];
    if (!mv) continue;
    const pass = passFor(s, id);
    const p = s.c.position[id];
    let budget = Math.min(speedFor(s, id), mv.pace ?? mv.cap ?? Infinity) * SIM_DT;
    const flies = !!KINDS[s.c.kind[id]].flying;
    while (budget > 0 && mv.path.length) {
      const tx = mv.path[0];
      const ty = mv.path[1];
      const dx = tx - p.x;
      const dy = ty - p.y;
      const d = Math.hypot(dx, dy);
      if (d <= budget + ARRIVE_EPS) {
        p.x = tx;
        p.y = ty;
        budget -= d;
        mv.path.splice(0, 2);
        mv.togo?.splice(0, 2);
      } else {
        const nx = p.x + (dx / d) * budget;
        const ny = p.y + (dy / d) * budget;
        if (!flies && !pass(Math.floor(nx), Math.floor(ny)) && pass(Math.floor(p.x), Math.floor(p.y))) {
          // Path was blocked (e.g. a building appeared): repath.
          mv.stuckTicks++;
          break;
        }
        p.x = nx;
        p.y = ny;
        budget = 0;
      }
    }
    if (mv.stuckTicks > 0) {
      const gx = Math.floor(mv.goalX);
      const gy = Math.floor(mv.goalY);
      orderPath(s, id, { x0: gx, y0: gy, x1: gx + 1, y1: gy + 1, adjacent: false }, mv.goalX, mv.goalY);
      const now = s.c.mover[id];
      if (now && mv.march !== undefined) {
        now.cap = mv.cap;
        now.march = mv.march;
        now.pace = mv.pace;
      }
    } else if (!mv.path.length) {
      delete s.c.mover[id];
    }
  }
  separate(s);
}

/** Soft collision: overlapping units nudge apart; never into blocked tiles. */
function separate(s: GameState): void {
  const m = s.map;
  const buckets = new Map<number, EntityId[]>();
  const units: EntityId[] = [];
  const fleet: EntityId[] = [];
  const air: EntityId[] = [];
  for (const id of s.entities) {
    if (KINDS[s.c.kind[id]].speed <= 0 || s.c.inside[id] !== undefined) continue;
    if (KINDS[s.c.kind[id]].flying) {
      const phase = s.c.berth[id]?.phase ?? 'air';
      if (phase === 'air' || phase === 'home') air.push(id);
      continue;
    }
    if (KINDS[s.c.kind[id]].naval) {
      fleet.push(id);
      continue;
    }
    const p = s.c.position[id];
    const k = idx(m, Math.floor(p.x), Math.floor(p.y));
    let b = buckets.get(k);
    if (!b) buckets.set(k, (b = []));
    b.push(id);
    units.push(id);
  }
  // Ships keep apart from each other only (land units pass along the shore beside them), and so do aircraft.
  spread(s, fleet, SHIP_GAP);
  spread(s, air, AIR_GAP);
  const minD = UNIT_RADIUS * 2;
  for (const a of units) {
    const pa = s.c.position[a];
    const tx = Math.floor(pa.x);
    const ty = Math.floor(pa.y);
    for (let oy = -1; oy <= 1; oy++) {
      for (let ox = -1; ox <= 1; ox++) {
        if (!inBounds(m, tx + ox, ty + oy)) continue;
        const list = buckets.get(idx(m, tx + ox, ty + oy));
        if (!list) continue;
        for (const b of list) {
          if (b <= a) continue;
          const pb = s.c.position[b];
          let dx = pb.x - pa.x;
          let dy = pb.y - pa.y;
          let d = Math.hypot(dx, dy);
          if (d >= minD - SLACK) continue;
          if (d < 1e-4) {
            // Deterministic tie-break for stacked units.
            dx = ((a * 7 + b * 13) % 5) - 2 || 1;
            dy = ((a * 11 + b * 3) % 5) - 2 || 1;
            d = Math.hypot(dx, dy);
          }
          // Moving units yield less than idle ones so groups flow through.
          const push = (minD - SLACK - d) * 0.5;
          // Someone behind cover or under repair stays put: the other goes round.
          const fa = s.c.dug[a] >= 0 || s.c.mend[a]?.since >= 0;
          const fb = s.c.dug[b] >= 0 || s.c.mend[b]?.since >= 0;
          const ma = fa ? 0 : fb ? 1 : s.c.mover[a] ? 0.35 : 0.65;
          const mb = fb ? 0 : fa ? 1 : s.c.mover[b] ? 0.35 : 0.65;
          nudge(s, a, (-dx / d) * push * ma, (-dy / d) * push * ma);
          nudge(s, b, (dx / d) * push * mb, (dy / d) * push * mb);
        }
      }
    }
  }
}

/** Push every pair in a small group of ships or aircraft at least `gap` apart. */
function spread(s: GameState, ids: EntityId[], gap: number): void {
  for (let i = 0; i < ids.length; i++)
    for (let j = i + 1; j < ids.length; j++) {
      const a = ids[i];
      const b = ids[j];
      const pa = s.c.position[a];
      const pb = s.c.position[b];
      let dx = pb.x - pa.x;
      let dy = pb.y - pa.y;
      let d = Math.hypot(dx, dy);
      if (d >= gap) continue;
      if (d < 1e-4) {
        dx = ((a * 7 + b * 13) % 5) - 2 || 1;
        dy = ((a * 11 + b * 3) % 5) - 2 || 1;
        d = Math.hypot(dx, dy);
      }
      const push = (gap - d) * 0.3;
      nudge(s, a, (-dx / d) * push, (-dy / d) * push);
      nudge(s, b, (dx / d) * push, (dy / d) * push);
    }
}

/** Overlap (tiles) two units put up with before they push: stops a settled crowd from trembling. */
const SLACK = 0.03;

function nudge(s: GameState, id: EntityId, dx: number, dy: number): void {
  const p = s.c.position[id];
  const path = s.c.mover[id]?.path;
  if (path?.length && !s.c.combat[id]?.target) {
    // A unit on the march is shouldered aside, not shoved back the way it came. (One closing on an
    // enemy does give way, or it would press in, be pushed out of reach and step in again.)
    const hx = path[0] - p.x;
    const hy = path[1] - p.y;
    const h = Math.hypot(hx, hy);
    if (h > 0.05) {
      const back = (dx * hx + dy * hy) / h;
      if (back < 0) {
        dx -= (hx / h) * back;
        dy -= (hy / h) * back;
      }
    }
  }
  const nx = p.x + dx;
  const ny = p.y + dy;
  if (passFor(s, id)(Math.floor(nx), Math.floor(ny))) {
    p.x = nx;
    p.y = ny;
  }
}
