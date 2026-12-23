import { say, type EntityId, type GameState } from '../engine/state';
import { keepHealthRatio } from '../engine/stats';
import { ERAS } from '../entities/eras';
import { displayName, factionOf } from '../entities/factions';
import { KINDS, type EntityKind } from '../entities/types';
import { MORALE } from '../entities/upgrades';

/**
 * A new era: everything a player owns moves into it at once, buildings and
 * troops alike. Most kinds only change name, looks and strength; a kind with
 * `becomes` (cavalry) turns into another one.
 */
export function advanceEra(s: GameState, player: number): void {
  const pl = s.players[player];
  if (!ERAS[pl.era + 1]) return;
  const own = s.entities.filter((id) => s.c.owner[id] === player);
  const was = pl.era;
  const kinds = new Set(own.map((id) => s.c.kind[id]));
  keepHealthRatio(s, own, () => {
    pl.era++;
    for (const id of own) convert(s, id, pl.era);
  });
  announce(s, player, was, kinds);
  for (const other of s.players) {
    if (other.id === player) continue;
    const taunts = factionOf(pl.faction).taunts;
    if (pl.ai) say(s, player, -1, taunts.era.replace('{era}', ERAS[pl.era].name));
    else if (other.ai) say(s, other.id, -1, factionOf(other.faction).taunts.playerEra.replace('{era}', ERAS[pl.era].name));
  }
}

/**
 * Turn a unit into the kind it becomes in this era, if any. It stays the same
 * unit: its orders, rank and experience carry over (and so do the player's
 * selection and control groups, which go by id).
 */
function convert(s: GameState, id: EntityId, era: number): void {
  const next = KINDS[s.c.kind[id]].becomes;
  if (next?.era !== era) return;
  s.c.kind[id] = next.kind;
  const v = s.c.vet[id];
  if (v) {
    // A battle move of the old kind does not run on in the new one.
    v.active = 0;
    if (v.rout > 0) {
      // Riders who were fleeing turn round in their tanks.
      v.rout = 0;
      v.morale = Math.max(v.morale, MORALE.rallyAt);
      s.c.combat[id].passive = false;
    }
  }
}

/** Tell the player what their troops and their army's buildings have become. */
function announce(s: GameState, player: number, was: number, had: Set<EntityKind>): void {
  const pl = s.players[player];
  const changes = (kinds: EntityKind[]) => kinds.filter((k) => had.has(k)).flatMap((k) => {
    const next = KINDS[k].becomes;
    const before = displayName(k, was, pl.faction);
    const now = displayName(next?.era === pl.era ? next.kind : k, pl.era, pl.faction);
    return now === before ? [] : [`${before} → ${now}`];
  });
  const troops = changes(['melee', 'ranged', 'cavalry', 'siege', 'signature']);
  const buildings = changes(['barracks', 'stable', 'workshop', 'bombard']);
  if (troops.length) say(s, -1, player, `Your troops are re-equipped: ${troops.join(', ')}.`);
  if (buildings.length) say(s, -1, player, `Your buildings are converted: ${buildings.join(', ')}.`);
}
