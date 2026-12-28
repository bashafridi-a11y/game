import { HIT_RADIUS, LEAD, STRAY_RADIUS, flightTicks, instant, lobbed, shotStyle } from '../entities/ballistics';
import { ResourceKind, idx, inBounds } from '../engine/map';
import { studyLevel } from '../entities/studies';
import { KINDS, flightAlt, kindDef } from '../entities/types';
import { underwater } from '../engine/depth';
import { SIM_DT, alive, defOf, type EntityId, type GameState, type Shot } from '../engine/state';
import { rankOf, speedFor, unitEra } from '../engine/stats';
import { grounded } from './airport';
import { SPLASH, damage, powerAgainst } from './combat';

/**
 * Shots in flight (`state.shots`): arrows, bullets, stones, shells, bombs. A
 * shot does its damage when and where it lands, even if whoever fired it has
 * died. Aimed shots follow their target; lobbed ones (entities/ballistics.ts)
 * come down where the gunner expected it to be, and can miss. Homing missiles
 * and salvo rockets have their own system (missiles.ts).
 */

function centre(s: GameState, id: EntityId): [number, number] {
  const p = s.c.position[id];
  const d = KINDS[s.c.kind[id]];
  return d.isBuilding ? [p.x + d.size / 2, p.y + d.size / 2] : [p.x, p.y];
}

/** How well this shooter leads a moving target (0..1). */
export function leadOf(s: GameState, id: EntityId): number {
  const level = KINDS[s.c.kind[id]].isBuilding ? studyLevel(s.players[s.c.owner[id]], 'ballistics') : rankOf(s, id);
  return LEAD[Math.min(level, LEAD.length - 1)];
}

/** Where a walking target will be after `ticks`, if it keeps to its path. */
function ahead(s: GameState, target: EntityId, ticks: number): [number, number] {
  let [x, y] = centre(s, target);
  const mv = s.c.mover[target];
  if (!mv) return [x, y];
  let left = Math.min(speedFor(s, target), mv.pace ?? mv.cap ?? Infinity) * ticks * SIM_DT;
  for (let i = 0; i + 1 < mv.path.length && left > 0; i += 2) {
    const d = Math.hypot(mv.path[i] - x, mv.path[i + 1] - y);
    const k = d <= left ? 1 : left / d;
    x += (mv.path[i] - x) * k;
    y += (mv.path[i + 1] - y) * k;
    left -= d;
  }
  return [x, y];
}

export interface ShotOpts {
  /** Blast radius in tiles (0 = only what it hits). */
  blast?: number;
  /** Fired by a dug-in machine gun. */
  gun?: boolean;
  /** Where round the target it is seen to land (spare shots of a volley). */
  ox?: number;
  oy?: number;
}

/** Fire one shot of strength `power` (before counters and armour) from `id` at `target`. */
export function loose(s: GameState, id: EntityId, target: EntityId, power: number, o: ShotOpts = {}): void {
  const kind = s.c.kind[id];
  const pl = s.players[s.c.owner[id]];
  const era = KINDS[kind].isBuilding ? pl.era : unitEra(pl, kind);
  const style = shotStyle(kind, era, defOf(s, id).fires);
  const [x0, y0] = centre(s, id);
  let [x, y] = centre(s, target);
  const ticks = flightTicks(style, kind, Math.hypot(x - x0, y - y0));
  const td = KINDS[s.c.kind[target]];
  const lob = lobbed(style, kind) && !td.flying;
  if (lob) [x, y] = ahead(s, target, ticks * leadOf(s, id));
  const shot: Shot = {
    player: pl.id, from: id, kind, era, style, target, x0, y0, x, y, alt: td.flying ? flightAlt(s.c.kind[target]) : 0,
    start: s.tick, impact: s.tick + ticks, power, blast: o.blast ?? 0, lob, gun: !!o.gun, ox: o.ox ?? 0, oy: o.oy ?? 0,
  };
  if (instant(style)) {
    land(s, shot);
    shot.power = 0; // what is left is only to be seen
  }
  s.shots.push(shot);
}

/** Throw a shot of strength `power` at the trees on the ground at (x, y): it brings down those within `radius`, and strikes any enemy it lands on. */
export function looseAt(s: GameState, id: EntityId, x: number, y: number, power: number, radius: number): void {
  const kind = s.c.kind[id];
  const pl = s.players[s.c.owner[id]];
  const era = unitEra(pl, kind);
  const style = shotStyle(kind, era, defOf(s, id).fires);
  const { x: x0, y: y0 } = s.c.position[id];
  const shot: Shot = {
    player: pl.id, from: id, kind, era, style, target: 0, x0, y0, x, y, alt: 0,
    start: s.tick, impact: s.tick + flightTicks(style, kind, Math.hypot(x - x0, y - y0)), power, blast: 0, lob: true, gun: false, fell: radius, ox: 0, oy: 0,
  };
  if (instant(style)) {
    land(s, shot);
    shot.power = 0;
  }
  s.shots.push(shot);
}

/** Bring down every tree whose tile centre is within `radius` of (x, y). The wood is lost. */
function flatten(s: GameState, x: number, y: number, radius: number): void {
  for (let ty = Math.floor(y - radius); ty <= y + radius; ty++)
    for (let tx = Math.floor(x - radius); tx <= x + radius; tx++) {
      if (!inBounds(s.map, tx, ty) || Math.hypot(tx + 0.5 - x, ty + 0.5 - y) > radius) continue;
      const i = idx(s.map, tx, ty);
      if (s.map.resource[i] !== ResourceKind.Tree) continue;
      s.map.resource[i] = ResourceKind.None;
      s.map.amount[i] = 0;
    }
}

/** Are the shots already on their way to `id` enough to kill it? */
export function doomed(s: GameState, id: EntityId): boolean {
  let left = s.c.health[id];
  for (const m of s.shots) {
    if (m.target !== id || m.power <= 0 || m.lob) continue;
    left -= powerAgainst(s, m.power, m.kind, m.player, id, m.gun);
    if (left <= 0) return true;
  }
  return false;
}

/** Something only to be looked at: a healer's touch. */
export function gesture(s: GameState, id: EntityId, target: EntityId): void {
  loose(s, id, target, 0);
}

/** Can a stray shot or its blast hurt `id`? */
function exposed(s: GameState, m: Shot, id: EntityId): boolean {
  const d = KINDS[s.c.kind[id]];
  if (s.c.owner[id] === m.player || d.isBuilding || s.c.inside[id] !== undefined || underwater(s, id) || grounded(s, id)) return false;
  const def = kindDef(m.kind, s.players[m.player].faction);
  // A shell bursts either in the sky or on the ground.
  return d.flying ? m.alt > 0 && !!def.antiAir : m.alt === 0 && !def.airOnly;
}

const offBy = (s: GameState, m: Shot, id: EntityId): number => Math.hypot(s.c.position[id].x - m.x, s.c.position[id].y - m.y);

function land(s: GameState, m: Shot): void {
  if (m.power <= 0) return;
  if (m.fell !== undefined) flatten(s, m.x, m.y, m.fell);
  // An aircraft that has landed meanwhile is out of reach, as in `canHit`.
  let hit = alive(s, m.target) && s.c.inside[m.target] === undefined && !grounded(s, m.target) ? m.target : 0;
  if (hit && m.lob && !KINDS[s.c.kind[hit]].isBuilding && offBy(s, m, hit) > HIT_RADIUS) hit = 0;
  const stray = m.lob ? HIT_RADIUS : STRAY_RADIUS;
  const near = !hit || m.blast ? s.entities.filter((id) => id !== hit && exposed(s, m, id) && offBy(s, m, id) <= Math.max(stray, m.blast)) : [];
  if (!hit) {
    // It flies on into whoever stands there instead.
    let best = stray;
    for (const id of near) if (offBy(s, m, id) < best) [hit, best] = [id, offBy(s, m, id)];
  }
  const by = () => (alive(s, m.from) ? m.from : 0);
  const burnt = m.blast ? near.filter((id) => id !== hit && offBy(s, m, id) <= m.blast) : [];
  if (hit) damage(s, by(), hit, powerAgainst(s, m.power, m.kind, m.player, hit, m.gun));
  for (const id of burnt) if (alive(s, id)) damage(s, by(), id, powerAgainst(s, m.power, m.kind, m.player, id, m.gun) * SPLASH);
}

export function shotSystem(s: GameState): void {
  if (!s.shots.length) return;
  for (const m of s.shots) if (!m.lob && m.power > 0 && alive(s, m.target) && s.c.inside[m.target] === undefined) [m.x, m.y] = centre(s, m.target);
  const due = s.shots.filter((m) => m.impact <= s.tick);
  if (!due.length) return;
  s.shots = s.shots.filter((m) => m.impact > s.tick);
  for (const m of due) land(s, m);
}
