import { inBounds } from '../engine/map';
import { nearestFreeTiles } from '../engine/pathfinding';
import { alive, type EntityId, type GameState, type Guard } from '../engine/state';
import { speedFor } from '../engine/stats';
import { canReach, distToEntity, moveKey } from '../engine/world';
import { KINDS } from '../entities/types';
import { orderPath, passFor } from './movement';

/**
 * Standing guard. A guard has a post beside what it protects: a spot on the
 * ground, a building, or a unit (a cannon, a tank, a ship, a hero), whose
 * guards keep pace when it moves. Guards take on enemies who come near and
 * anyone who strikes what they protect, never chase far, and walk back to
 * their posts when it is over. If what they guard is lost they hold the spot.
 * State is `s.c.guard[id]`; target choice and chasing stay in combat.ts.
 */

/** Guards step in when an enemy comes this close (tiles) to what they protect... */
export const GUARD_RADIUS = 7;
/** ...and follow a foe no further than this from it. */
export const GUARD_LEASH = 13;
/** Ticks between looks at whether a guard is where it should be. */
const POST_EVERY = 10;
/** A guard with no way to its post looks again only this often. */
const NO_WAY_EVERY = 100;
/** How far off its post a guard may stand before it walks back. */
const SLACK = 0.9;
const FLYING_SLACK = 3.5;

/** Every fighting unit and healer can stand guard, whatever it moves on; workers have other jobs. */
export function canGuard(s: GameState, id: EntityId): boolean {
  return !!s.c.combat[id] && !s.c.worker[id] && KINDS[s.c.kind[id]].speed > 0;
}

/** Everyone guarding an entity. */
export function guardsOf(s: GameState, ward: EntityId): EntityId[] {
  return s.entities.filter((id) => s.c.guard[id]?.target === ward);
}

function halfOf(s: GameState, id: EntityId): number {
  const d = KINDS[s.c.kind[id]];
  return d.isBuilding ? d.size / 2 : 0;
}

/** Each tick: keep a guard's anchor on what it guards; when that is gone, on where it last stood. */
export function follow(s: GameState, id: EntityId): void {
  const g = s.c.guard[id];
  if (!g?.target) return;
  if (!alive(s, g.target)) {
    g.target = 0;
    return;
  }
  const p = s.c.position[g.target];
  const half = halfOf(s, g.target);
  g.x = p.x + half;
  g.y = p.y + half;
}

/** How far (tiles) an entity is from what `id` guards. */
export function fromWard(s: GameState, id: EntityId, other: EntityId): number {
  const g = s.c.guard[id];
  const p = s.c.position[other];
  const half = halfOf(s, other);
  const d = g.target && alive(s, g.target) ? distToEntity(s, p.x + half, p.y + half, g.target) : Math.hypot(p.x + half - g.x, p.y + half - g.y);
  return Math.max(0, d - half);
}

/** Send units to guard `ward` (0 = the spot at x, y). */
export function orderGuard(s: GameState, ids: EntityId[], ward: EntityId, x: number, y: number): void {
  if (!ids.length) return;
  if (ward) {
    const half = halfOf(s, ward);
    x = s.c.position[ward].x + half;
    y = s.c.position[ward].y + half;
    // Two units cannot guard each other: the older order gives way.
    for (let w = ward, n = 0; w && n < 50; n++) {
      const next = s.c.guard[w]?.target ?? 0;
      if (next && ids.includes(next)) {
        delete s.c.guard[w];
        break;
      }
      w = next;
    }
  }
  // Newcomers join the guards already there and the ring is shared out again.
  const all = ward ? [...new Set([...guardsOf(s, ward).filter((id) => s.c.owner[id] === s.c.owner[ids[0]]), ...ids])] : ids;
  // Soldiers, ships and aircraft each take the posts they can get to.
  const arm = (id: EntityId) => (KINDS[s.c.kind[id]].flying ? 2 : KINDS[s.c.kind[id]].naval ? 1 : 0);
  for (const a of [0, 1, 2]) {
    const units = all.filter((id) => arm(id) === a);
    if (!units.length) continue;
    const posts = ward ? (KINDS[s.c.kind[ward]].isBuilding ? postsRound(s, units, ward) : postsBeside(s, units, x, y)) : postsAt(s, units, x, y);
    if (!posts.length) continue;
    assign(s, units, posts, (id, px, py) => {
      s.c.guard[id] = { target: ward, x, y, dx: px - x, dy: py - y };
      const cb = s.c.combat[id];
      cb.passive = false;
      if (!cb.target) toPost(s, id);
    });
  }
}

/** Give each post in turn to the nearest unit still without one. */
function assign(s: GameState, units: EntityId[], posts: Array<[number, number]>, give: (id: EntityId, x: number, y: number) => void): void {
  const left = [...units];
  for (let i = 0; i < units.length; i++) {
    const [px, py] = posts[i % posts.length];
    let best = 0;
    let bestD = Infinity;
    for (let k = 0; k < left.length; k++) {
      const p = s.c.position[left[k]];
      const d = Math.hypot(p.x - px, p.y - py);
      if (d < bestD) {
        bestD = d;
        best = k;
      }
    }
    give(left.splice(best, 1)[0], px, py);
  }
}

/** Mean position of a group. */
function middle(s: GameState, units: EntityId[]): [number, number] {
  let mx = 0;
  let my = 0;
  for (const id of units) {
    mx += s.c.position[id].x;
    my += s.c.position[id].y;
  }
  return [mx / units.length, my / units.length];
}

/** Spread `n` picks evenly over a ring of posts sorted by angle, starting from the side facing (mx, my). */
function spreadOver(ring: Array<[number, number]>, n: number, x: number, y: number, mx: number, my: number): Array<[number, number]> {
  const face = Math.atan2(my - y, mx - x);
  const turn = (p: [number, number]) => (Math.atan2(p[1] - y, p[0] - x) - face + Math.PI * 4 + 1e-6) % (Math.PI * 2);
  const sorted = [...ring].sort((a, b) => turn(a) - turn(b) || a[1] - b[1] || a[0] - b[0]);
  return Array.from({ length: Math.min(n, sorted.length) }, (_, i) => sorted[Math.floor((i * sorted.length) / Math.min(n, sorted.length))]);
}

/** Posts all round a building, leaving a lane along its walls for workers. */
function postsRound(s: GameState, units: EntityId[], ward: EntityId): Array<[number, number]> {
  const p = s.c.position[ward];
  const size = KINDS[s.c.kind[ward]].size;
  const cx = p.x + size / 2;
  const cy = p.y + size / 2;
  const open = passFor(s, units[0]);
  const flying = KINDS[s.c.kind[units[0]]].flying;
  const [mx, my] = middle(s, units);
  const out: Array<[number, number]> = [];
  for (let r = 2; r <= 9 && out.length < units.length; r++) {
    const ring: Array<[number, number]> = [];
    for (let ty = p.y - r; ty < p.y + size + r; ty++)
      for (let tx = p.x - r; tx < p.x + size + r; tx++) {
        const edge = tx === p.x - r || ty === p.y - r || tx === p.x + size + r - 1 || ty === p.y + size + r - 1;
        if (edge && inBounds(s.map, tx, ty) && open(tx, ty) && (flying || reaches(s, units[0], tx, ty))) ring.push([tx + 0.5, ty + 0.5]);
      }
    // At most every other tile, so there is room to walk between guards.
    const want = Math.min(units.length - out.length, Math.ceil(ring.length / 2));
    out.push(...spreadOver(ring, want, cx, cy, mx, my));
  }
  return out;
}

/** Posts in rings round a unit; they move with it, so terrain is looked at on the way (see `spot`). */
function postsBeside(s: GameState, units: EntityId[], x: number, y: number): Array<[number, number]> {
  const [mx, my] = middle(s, units);
  const face = Math.atan2(my - y, mx - x);
  const out: Array<[number, number]> = [];
  for (let r = 1.6, left = units.length; left > 0; r += 1.1) {
    const n = Math.min(left, Math.floor((Math.PI * 2 * r) / 1.4));
    for (let i = 0; i < n; i++) out.push([x + Math.cos(face + (i / n) * Math.PI * 2) * r, y + Math.sin(face + (i / n) * Math.PI * 2) * r]);
    left -= n;
  }
  return out;
}

/** Posts on the free tiles nearest a spot, skipping those other guards of this player already hold. */
function postsAt(s: GameState, units: EntityId[], x: number, y: number): Array<[number, number]> {
  const open = passFor(s, units[0]);
  const held = new Set<number>();
  for (const id of s.entities) {
    const g = s.c.guard[id];
    if (g && s.c.owner[id] === s.c.owner[units[0]] && !units.includes(id)) held.add(Math.floor(g.y + g.dy) * s.map.width + Math.floor(g.x + g.dx));
  }
  const free = (tx: number, ty: number) => open(tx, ty) && !held.has(ty * s.map.width + tx);
  const near = nearestFreeTiles(s.map, x, y, units.length, (tx, ty) => free(tx, ty) && (!!KINDS[s.c.kind[units[0]]].flying || reaches(s, units[0], tx, ty)));
  // No way there at all: stand as close as the ground allows.
  const tiles = near.length ? near : nearestFreeTiles(s.map, x, y, units.length, free);
  if (units.length === 1 && tiles.length && tiles[0][0] === Math.floor(x) && tiles[0][1] === Math.floor(y)) return [[x, y]];
  return tiles.map(([tx, ty]) => [tx + 0.5, ty + 0.5]);
}

function reaches(s: GameState, id: EntityId, tx: number, ty: number): boolean {
  const p = s.c.position[id];
  return canReach(s, moveKey(s, id), p.x, p.y, tx, ty, tx + 1, ty + 1);
}

/** Where a guard should be right now: its post, led a little when what it guards is on the move. */
function spot(s: GameState, id: EntityId, g: Guard): [number, number] {
  let x = g.x + g.dx;
  let y = g.y + g.dy;
  const mv = g.target ? s.c.mover[g.target] : undefined;
  if (mv?.path.length) {
    const p = s.c.position[g.target];
    const d = Math.hypot(mv.path[0] - p.x, mv.path[1] - p.y) || 1;
    const lead = Math.min(1.5, d);
    x += ((mv.path[0] - p.x) / d) * lead;
    y += ((mv.path[1] - p.y) / d) * lead;
  }
  x = Math.max(0.5, Math.min(s.map.width - 0.5, x));
  y = Math.max(0.5, Math.min(s.map.height - 0.5, y));
  const open = passFor(s, id);
  if (open(Math.floor(x), Math.floor(y))) return [x, y];
  const t = nearestFreeTiles(s.map, x, y, 1, open)[0];
  return t ? [t[0] + 0.5, t[1] + 0.5] : [s.c.position[id].x, s.c.position[id].y];
}

/** Walk (sail, fly) to the post unless already there or on the way. */
function toPost(s: GameState, id: EntityId): void {
  const g = s.c.guard[id];
  const p = s.c.position[id];
  const mv = s.c.mover[id];
  const flying = !!KINDS[s.c.kind[id]].flying;
  const [x, y] = spot(s, id, g);
  const d = Math.hypot(x - p.x, y - p.y);
  const lead = g.target ? s.c.mover[g.target] : undefined;
  if (!mv && d <= (flying ? FLYING_SLACK : SLACK)) return;
  if (!mv || Math.hypot(mv.goalX - x, mv.goalY - y) > 0.8) {
    const tx = Math.floor(x);
    const ty = Math.floor(y);
    if (!flying && !reaches(s, id, tx, ty) && (s.tick + id) % NO_WAY_EVERY !== 0) return;
    orderPath(s, id, { x0: tx, y0: ty, x1: tx + 1, y1: ty + 1, adjacent: false }, x, y);
  }
  // Beside a marching ward, keep its pace; when behind, hurry.
  const now = s.c.mover[id];
  if (now) {
    // (its spot is led by 1.5 tiles, so that far off is exactly in step).
    if (lead && d < 3) now.cap = Math.min(speedFor(s, g.target), lead.cap ?? Infinity) * (d < 1.8 ? 1 : 1.25);
    else delete now.cap;
  }
}

/** Called each tick for a guard with nobody to fight (or to heal). */
export function keepPost(s: GameState, id: EntityId): void {
  if ((s.tick + id) % POST_EVERY === 0) toPost(s, id);
}
