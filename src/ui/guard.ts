import type { EntityId, GameState } from '../engine/state';
import { displayName } from '../entities/factions';
import { unitEra } from '../engine/stats';
import { KINDS, flightAlt } from '../entities/types';
import type { GuardMark } from '../render/guard';
import { guardsOf } from '../systems/guard';

/** Name of what an entity id stands for, in its owner's words. */
function nameOf(s: GameState, id: EntityId): string {
  const o = s.players[s.c.owner[id]];
  const kind = s.c.kind[id];
  return displayName(kind, KINDS[kind].isBuilding ? o.era : unitEra(o, kind), o.faction);
}

/** Status line about standing guard: what this unit guards, or how many guard it. */
export function guardLine(s: GameState, id: EntityId): string | null {
  const bits: string[] = [];
  const g = s.c.guard[id];
  if (g) bits.push(`Guarding: ${g.target && s.c.kind[g.target] !== undefined ? nameOf(s, g.target) : 'this place'}`);
  const n = guardsOf(s, id).length;
  if (n) bits.push(`Guarded by ${n}`);
  return bits.length ? bits.join('   ·   ') : null;
}

/**
 * What the player's selected units are guarding, one mark per place, building or
 * unit. Selecting a guarded building or unit shows its guards the same way.
 */
export function guardMarks(s: GameState, selected: ReadonlySet<EntityId>, player: number, interp: { prev: Map<EntityId, { x: number; y: number }>; alpha: number }): GuardMark[] {
  const at = (id: EntityId) => {
    const p = s.c.position[id];
    const q = interp.prev.get(id) ?? p;
    return { x: q.x + (p.x - q.x) * interp.alpha, y: q.y + (p.y - q.y) * interp.alpha };
  };
  const out = new Map<string, GuardMark>();
  for (const id of s.entities) {
    const g = s.c.guard[id];
    if (!g || s.c.owner[id] !== player || s.c.inside[id] !== undefined || !(selected.has(id) || (g.target && selected.has(g.target)))) continue;
    const ward = g.target && s.c.position[g.target] ? g.target : 0;
    // Everyone sent to one spot shares its centre.
    const key = ward ? `u${ward}` : `${g.x.toFixed(2)},${g.y.toFixed(2)}`;
    let m = out.get(key);
    if (!m) {
      const def = ward ? KINDS[s.c.kind[ward]] : undefined;
      const half = def?.isBuilding ? def.size / 2 : 0;
      const p = ward ? at(ward) : g;
      out.set(key, (m = { x: p.x + half, y: p.y + half, half, unit: !!ward && !half, alt: ward ? flightAlt(s.c.kind[ward]) : 0, from: [] }));
    }
    m.from.push({ ...at(id), alt: flightAlt(s.c.kind[id]) });
  }
  return [...out.values()];
}
