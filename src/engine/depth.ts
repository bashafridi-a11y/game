import { KINDS } from '../entities/types';
import { alive, defOf, type EntityId, type GameState } from './state';

/**
 * Submarines. Under water one is unseen and out of reach, except by sides that
 * know where it is: something of theirs with sonar is near, a ship or drone
 * is right on top of it, or it has just fired. Knowing lasts a moment
 * (`Dive.seen`) and is shared by the whole side.
 */
/** Any enemy ship this close notices a submarine, sonar or not. */
const BUMP = 1.5;
/** First era with proper listening gear; lookouts before that manage half the distance. */
const SONAR_ERA = 5;
/** Ticks a contact lasts after the last ping, and after the submarine fires. */
const PING = 30;
export const WAKE_TICKS = 80;
export const DIVE_EVERY = 4;

/** Is it a submarine travelling under water? */
export function underwater(s: GameState, id: EntityId): boolean {
  const d = s.c.sub[id];
  return !!d && !d.up;
}

/** Is it under water without `player` knowing where? Its owner always knows. */
export function hiddenFrom(s: GameState, id: EntityId, player: number): boolean {
  return underwater(s, id) && s.c.owner[id] !== player && (s.c.sub[id].seen[player] ?? 0) <= s.tick;
}

/** How far an entity hears submarines, in tiles (0 = not at all). */
export function sonarOf(s: GameState, id: EntityId): number {
  const def = defOf(s, id);
  if (def.sonar) return def.sonar * (s.players[s.c.owner[id]].era < SONAR_ERA ? 0.5 : 1);
  return def.naval ? BUMP : 0;
}

/** Give a submarine's position away to everyone until its torpedo wake fades. */
export function giveAway(s: GameState, id: EntityId): void {
  const d = s.c.sub[id];
  if (d) for (const p of s.players) d.seen[p.id] = Math.max(d.seen[p.id] ?? 0, s.tick + WAKE_TICKS);
}

/** Who hears which submarine. */
export function sonarSystem(s: GameState): void {
  if (s.tick % DIVE_EVERY !== 0) return;
  const subs = s.entities.filter((id) => underwater(s, id));
  if (!subs.length) return;
  const ears = s.entities.filter((id) => s.c.inside[id] === undefined && s.c.construction[id] === undefined && sonarOf(s, id) > 0);
  for (const id of subs) {
    const p = s.c.position[id];
    for (const e of ears) {
      const o = s.c.owner[e];
      if (o === s.c.owner[id] || !alive(s, e)) continue;
      const q = s.c.position[e];
      const half = KINDS[s.c.kind[e]].isBuilding ? KINDS[s.c.kind[e]].size / 2 : 0;
      if (Math.hypot(q.x + half - p.x, q.y + half - p.y) <= sonarOf(s, e) + half) s.c.sub[id].seen[o] = Math.max(s.c.sub[id].seen[o] ?? 0, s.tick + PING);
    }
  }
}
