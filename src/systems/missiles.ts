import { alive, defOf, type EntityId, type GameState, type Missile } from '../engine/state';
import { damageFor, levelOf, unitEra } from '../engine/stats';
import { giveAway, underwater } from '../engine/depth';
import { KINDS, kindDef, type KindDef } from '../entities/types';
import { SPLASH, besides, damage, garrisonBoost, powerAgainst } from './combat';

/**
 * Missiles and torpedoes (kinds with `KindDef.missile`): fired at a target,
 * they follow it and hit when they arrive, whatever has become of the unit that
 * fired them. If the target is gone they come down where it last was.
 */
/** A missile climbs out of its tube for this long before it covers any ground. */
const LIFT_TICKS = 10;
/** Shortest flight, so even a close shot is seen. */
const MIN_TICKS = 8;

function centre(s: GameState, id: EntityId): [number, number] {
  const p = s.c.position[id];
  const d = KINDS[s.c.kind[id]];
  return d.isBuilding ? [p.x + d.size / 2, p.y + d.size / 2] : [p.x, p.y];
}

/** Send one off from `id` at `target`; `share` scales its damage. */
export function launch(s: GameState, id: EntityId, target: EntityId, share = 1): void {
  const kind = s.c.kind[id];
  const spec = KINDS[kind].missile!;
  const [x0, y0] = centre(s, id);
  const [x, y] = centre(s, target);
  const flight = Math.max(MIN_TICKS, Math.round((Math.hypot(x - x0, y - y0) / spec.speed) * 20)) + (spec.under ? 0 : LIFT_TICKS);
  const pl = s.players[s.c.owner[id]];
  s.missiles.push({ player: pl.id, from: id, kind, era: KINDS[kind].isBuilding ? pl.era : unitEra(pl, kind), target, x0, y0, x, y, start: s.tick, impact: s.tick + flight, power: damageFor(s, id) * share, blast: KINDS[kind].splash?.[levelOf(s, id) - 1] ?? 0 });
  giveAway(s, id);
}

/** Speed of salvo rockets, tiles per second. */
const ROCKET_SPEED = 11;

/**
 * Fire a burst of small rockets (kinds with `KindDef.salvo`) one after another. Each follows a
 * target of its own: they are dealt out in turn over the enemies round the one aimed at.
 */
export function salvo(s: GameState, id: EntityId, target: EntityId): void {
  const kind = s.c.kind[id];
  const def = defOf(s, id);
  const spec = def.salvo!;
  const [x0, y0] = centre(s, id);
  const pl = s.players[s.c.owner[id]];
  const era = def.isBuilding ? pl.era : unitEra(pl, kind);
  const power = damageFor(s, id) * (def.garrison ? garrisonBoost(s, id) : 1);
  const targets = [target, ...besides(s, id, target, spec.reach)];
  const n = spec.rockets[Math.min(levelOf(s, id), spec.rockets.length) - 1];
  for (let k = 0; k < n; k++) {
    const t = targets[k % targets.length];
    const [x, y] = centre(s, t);
    const start = s.tick + k * spec.gap;
    s.missiles.push({ player: pl.id, from: id, kind, era, target: t, x0, y0, x, y, start, impact: start + Math.max(MIN_TICKS, Math.round((Math.hypot(x - x0, y - y0) / ROCKET_SPEED) * 20)), power, blast: 0 });
  }
}

/** The stats of whatever fired it (its nation may have its own). */
const makerOf = (s: GameState, m: Missile): KindDef => kindDef(m.kind, s.players[m.player].faction);

/** Is this one small rocket of a salvo, rather than a big missile or a torpedo? */
export function isSalvo(m: Missile): boolean {
  return !KINDS[m.kind].missile;
}

/** Does the blast of a missile reach `id` at all? */
function caught(s: GameState, m: Missile, def: KindDef, id: EntityId): boolean {
  const d = KINDS[s.c.kind[id]];
  if (s.c.owner[id] === m.player || d.isBuilding || d.flying || s.c.inside[id] !== undefined || (underwater(s, id) && !def.depth)) return false;
  return Math.hypot(s.c.position[id].x - m.x, s.c.position[id].y - m.y) <= m.blast;
}

/** A salvo rocket whose target is gone turns to the nearest enemy round there; 0 when there is none. */
function seek(s: GameState, m: Missile, reach: number): EntityId {
  let best = 0;
  let near = reach;
  for (const id of s.entities) {
    if (s.c.owner[id] === m.player || s.c.inside[id] !== undefined || s.c.health[id] === undefined || underwater(s, id)) continue;
    const d = KINDS[s.c.kind[id]];
    if (d.fortification || (d.flying && !makerOf(s, m).antiAir)) continue;
    const [x, y] = centre(s, id);
    const far = Math.max(0, Math.hypot(x - m.x, y - m.y) - (d.isBuilding ? d.size / 2 : 0));
    if (far < near) [best, near] = [id, far];
  }
  return best;
}

/** Names one missile, for whoever draws it or plays its sounds. */
export function missileKey(m: Missile): string {
  // A salvo rocket may change its target on the way, but never leaves together with another.
  if (isSalvo(m)) return `${m.from}:${m.start}`;
  return `${m.from}:${m.start}:${m.target}:${m.impact}`;
}

export function missileSystem(s: GameState): void {
  if (!s.missiles.length) return;
  const due: Missile[] = [];
  for (const m of s.missiles) {
    const spec = makerOf(s, m).salvo;
    if (spec) {
      if (m.start >= s.tick) {
        // Still in its tube: it leaves from where the launcher is now, or is lost with it.
        if (!alive(s, m.from)) {
          m.impact = -1;
          continue;
        }
        [m.x0, m.y0] = centre(s, m.from);
      }
      if (!alive(s, m.target) || s.c.inside[m.target] !== undefined) m.target = seek(s, m, spec.reach);
    }
    if (alive(s, m.target) && s.c.inside[m.target] === undefined) [m.x, m.y] = centre(s, m.target);
    if (m.impact <= s.tick) due.push(m);
  }
  s.missiles = s.missiles.filter((m) => m.impact > s.tick);
  for (const m of due) {
    const def = makerOf(s, m);
    const by = alive(s, m.from) ? m.from : 0;
    const near = m.blast ? s.entities.filter((id) => id !== m.target && caught(s, m, def, id)) : [];
    if (alive(s, m.target) && s.c.inside[m.target] === undefined) damage(s, by, m.target, powerAgainst(s, m.power, m.kind, m.player, m.target));
    for (const id of near) if (alive(s, id)) damage(s, by && alive(s, by) ? by : 0, id, powerAgainst(s, m.power, m.kind, m.player, id) * SPLASH);
  }
}
