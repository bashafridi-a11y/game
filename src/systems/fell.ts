import { ResourceKind, idx, inBounds } from '../engine/map';
import { nearestFreeTiles } from '../engine/pathfinding';
import { defOf, say, type EntityId, type GameState } from '../engine/state';
import { cooldownTicks, rangeFor, unitEra } from '../engine/stats';
import { canReach, moveKey } from '../engine/world';
import { lobbed, shotStyle } from '../entities/ballistics';
import { isSiege } from '../entities/types';
import { loosePower } from './combat';
import { orderPath, passFor } from './movement';
import { looseAt } from './shots';

/**
 * Clearing trees (`state.c.fell[id]`): siege engines throw at the trees round
 * the spot they were sent to until none are left there, driving closer when
 * they must. This opens a way through a forest; the wood is lost. They pay no
 * heed to enemies meanwhile, and any other order ends it.
 */

/** How far (tiles) from the chosen spot trees are brought down. */
export const FELL_RADIUS = 2.6;
/** Trees this close to where a heavy stone or shell lands go down with it; lighter shots take one at a time. */
const CRASH = 1;
/** Ticks between looks for a better way while driving. */
const REPATH = 12;

/** Catapults, trebuchets, cannon and the nations' war engines. */
export function canFell(s: GameState, id: EntityId): boolean {
  return isSiege(s.c.kind[id]) && !!s.c.combat[id];
}

function isTree(s: GameState, tx: number, ty: number): boolean {
  return inBounds(s.map, tx, ty) && s.map.resource[idx(s.map, tx, ty)] === ResourceKind.Tree;
}

function crashOf(s: GameState, id: EntityId): number {
  const kind = s.c.kind[id];
  const style = shotStyle(kind, unitEra(s.players[s.c.owner[id]], kind), defOf(s, id).fires);
  return lobbed(style, kind) || style === 'rocket' ? CRASH : 0.1;
}

const inRange = (s: GameState, id: EntityId, tx: number, ty: number): boolean => {
  const p = s.c.position[id];
  return Math.hypot(tx + 0.5 - p.x, ty + 0.5 - p.y) <= rangeFor(s, id);
};

/** The free tile nearest a tree that this engine can drive to and throw from. */
function standFor(s: GameState, id: EntityId, tx: number, ty: number): [number, number] | undefined {
  const p = s.c.position[id];
  const pass = passFor(s, id);
  const key = moveKey(s, id);
  const r = Math.max(1, Math.floor(rangeFor(s, id)));
  return nearestFreeTiles(s.map, tx + 0.5, ty + 0.5, 1, (x, y) => Math.hypot(x - tx, y - ty) <= r - 0.5 && pass(x, y) && canReach(s, key, p.x, p.y, x, y, x + 1, y + 1), r)[0];
}

/** Next tree for an engine: the one nearest the chosen spot that it can get at, sooner one that nobody else is after. */
function nextTree(s: GameState, id: EntityId, x: number, y: number): [number, number] | null {
  const taken: Array<[number, number]> = [];
  for (const o of s.entities) if (o !== id && s.c.fell[o]) taken.push([s.c.fell[o].treeX, s.c.fell[o].treeY]);
  const falling = s.shots.filter((m) => m.fell !== undefined && m.power > 0);
  const found: Array<{ tx: number; ty: number; score: number }> = [];
  const r = Math.ceil(FELL_RADIUS);
  const fog = s.fog[s.c.owner[id]];
  for (let ty = Math.floor(y) - r; ty <= Math.floor(y) + r; ty++)
    for (let tx = Math.floor(x) - r; tx <= Math.floor(x) + r; tx++) {
      const d = Math.hypot(tx + 0.5 - x, ty + 0.5 - y);
      if (d > FELL_RADIUS || !isTree(s, tx, ty) || !fog[idx(s.map, tx, ty)]) continue;
      const busy = taken.some(([a, b]) => Math.hypot(a - tx, b - ty) <= CRASH) || falling.some((m) => Math.hypot(m.x - tx - 0.5, m.y - ty - 0.5) <= m.fell!);
      found.push({ tx, ty, score: d + (busy ? 100 : 0) });
    }
  found.sort((a, b) => a.score - b.score || a.ty - b.ty || a.tx - b.tx);
  const t = found.find((f) => inRange(s, id, f.tx, f.ty) || standFor(s, id, f.tx, f.ty));
  return t ? [t.tx, t.ty] : null;
}

/** Send engines to clear the trees round (x, y). The caller has cleared their orders. */
export function orderFell(s: GameState, ids: EntityId[], x: number, y: number): void {
  if (!ids.length || !inBounds(s.map, Math.floor(x), Math.floor(y))) return;
  let sent = false;
  for (const id of ids) {
    const t = nextTree(s, id, x, y);
    if (!t) continue;
    s.c.fell[id] = { x, y, treeX: t[0], treeY: t[1] };
    sent = true;
  }
  if (!sent) say(s, -1, s.c.owner[ids[0]], 'Those trees are out of reach.');
}

/** Each tick of an engine clearing trees: throw, or drive to where it can. */
export function fellTrees(s: GameState, id: EntityId): void {
  const f = s.c.fell[id];
  const cb = s.c.combat[id];
  const due = cb.cooldown <= 0;
  // Before each throw, see whether the tree still stands and no other stone is about to land on it.
  if (!isTree(s, f.treeX, f.treeY) || (due && s.shots.some((m) => m.fell !== undefined && m.power > 0 && Math.hypot(m.x - f.treeX - 0.5, m.y - f.treeY - 0.5) <= m.fell))) {
    const t = nextTree(s, id, f.x, f.y);
    if (!t) {
      delete s.c.fell[id];
      delete s.c.mover[id];
      return;
    }
    [f.treeX, f.treeY] = t;
  }
  if (inRange(s, id, f.treeX, f.treeY)) {
    delete s.c.mover[id];
    if (!due) return;
    cb.cooldown = cooldownTicks(s, id);
    cb.lastShot = s.tick;
    cb.shotX = f.treeX + 0.5;
    cb.shotY = f.treeY + 0.5;
    looseAt(s, id, cb.shotX, cb.shotY, loosePower(s, id), crashOf(s, id));
    return;
  }
  if (s.c.mover[id] && (s.tick + id) % REPATH !== 0) return;
  const spot = standFor(s, id, f.treeX, f.treeY);
  if (spot) orderPath(s, id, { x0: spot[0], y0: spot[1], x1: spot[0] + 1, y1: spot[1] + 1, adjacent: false });
  else [f.treeX, f.treeY] = [-1, -1]; // cut off since: look for another
}

/**
 * The tree under a point of the picture, as the player sees it. Trees are
 * tall, so the crown drawn there belongs to one standing further forward;
 * only when there is none is it the tile itself.
 */
export function treeUnder(s: GameState, wx: number, wy: number): [number, number] | null {
  for (const k of [1.2, 0.6, 0]) {
    const tx = Math.floor(wx + k);
    const ty = Math.floor(wy + k);
    if (isTree(s, tx, ty)) return [tx, ty];
  }
  return null;
}
