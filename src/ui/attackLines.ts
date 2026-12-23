import type { EntityId, GameState } from '../engine/state';
import { KINDS, flightAlt } from '../entities/types';
import type { AttackLines } from '../render/attackLines';

/** Ticks after its last blow during which a unit counts as already fighting. */
const FIGHTING_TICKS = 60;

/**
 * Selected own units that were ordered to attack something, grouped by target. Targets the player
 * cannot see are left out, so a line never gives away an enemy in the fog. Positions are
 * interpolated between ticks like the units themselves.
 */
export function attackLines(
  s: GameState,
  selected: Iterable<EntityId>,
  player: number,
  canSee: (id: EntityId) => boolean,
  interp: { prev: Map<EntityId, { x: number; y: number }>; alpha: number },
): AttackLines[] {
  const at = (id: EntityId) => {
    const p = s.c.position[id];
    const q = interp.prev.get(id) ?? p;
    return { x: q.x + (p.x - q.x) * interp.alpha, y: q.y + (p.y - q.y) * interp.alpha };
  };
  const out = new Map<EntityId, AttackLines>();
  for (const id of selected) {
    const cb = s.c.combat[id];
    if (!cb?.forced || !cb.target || s.c.owner[id] !== player || s.c.inside[id] || !s.c.position[id]) continue;
    const foe = cb.target;
    if (!s.c.position[foe] || s.c.owner[foe] === player || !canSee(foe)) continue;
    let g = out.get(foe);
    if (!g) {
      const def = KINDS[s.c.kind[foe]];
      const p = at(foe);
      const half = def.isBuilding ? def.size / 2 : 0;
      out.set(foe, (g = { x: p.x + half, y: p.y + half, half, alt: flightAlt(s.c.kind[foe]), from: [] }));
    }
    g.from.push({ ...at(id), alt: flightAlt(s.c.kind[id]), fighting: s.tick - cb.lastShot < FIGHTING_TICKS });
  }
  return [...out.values()];
}
