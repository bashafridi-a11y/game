import { KINDS, damageOf, kindDef, maxHpOf, type EntityKind } from '../entities/types';
import { RANKS, STATS, lineOf, type LineId, type TechStat } from '../entities/upgrades';
import type { EntityId, GameState, Player } from './state';

/**
 * Effective stats of an entity: base kind and faction, the era of its unit
 * line, researched upgrades and veterancy rank. Everything that needs a unit's
 * max HP, damage, range or armour goes through here.
 */

/** The era a unit is equipped for: its line's refit era (never above the player's era). */
export function unitEra(pl: Pick<Player, 'era' | 'lineEra'>, kind: EntityKind): number {
  const line = lineOf(kind);
  if (!line) return pl.era;
  return Math.min(pl.era, Math.max(line.minEra, pl.lineEra?.[line.id] ?? 0));
}

/** Researched level of a stat for a line (0..3). */
export function techLevel(pl: Pick<Player, 'tech'>, line: LineId, stat: TechStat): number {
  return pl.tech?.[`${line}.${stat}`] ?? 0;
}

function techBonus(pl: Player, kind: EntityKind, stat: TechStat): number {
  const line = lineOf(kind);
  return line ? techLevel(pl, line.id, stat) * STATS[stat].perLevel : 0;
}

export function rankOf(s: GameState, id: EntityId): number {
  return s.c.vet[id]?.rank ?? 0;
}

function owner(s: GameState, id: EntityId): Player {
  return s.players[s.c.owner[id]];
}

export function maxHpFor(s: GameState, id: EntityId): number {
  const kind = s.c.kind[id];
  const pl = owner(s, id);
  if (!pl) return KINDS[kind].maxHp;
  if (KINDS[kind].isBuilding) return maxHpOf(kind, pl.era, pl.faction);
  const base = maxHpOf(kind, unitEra(pl, kind), pl.faction);
  return Math.round(base * (1 + techBonus(pl, kind, 'vitality')) * (1 + RANKS[rankOf(s, id)].hp));
}

export function damageFor(s: GameState, id: EntityId): number {
  const kind = s.c.kind[id];
  const pl = owner(s, id);
  if (KINDS[kind].isBuilding) return damageOf(kind, pl.era, pl.faction);
  return damageOf(kind, unitEra(pl, kind), pl.faction) * (1 + techBonus(pl, kind, 'attack')) * (1 + RANKS[rankOf(s, id)].damage);
}

/** Attack reach in tiles (ranged lines can research more; melee never changes). */
export function rangeFor(s: GameState, id: EntityId): number {
  const pl = owner(s, id);
  const base = kindDef(s.c.kind[id], pl.faction).attack?.range ?? 0;
  return base >= 2 ? base + techBonus(pl, s.c.kind[id], 'range') : base;
}

/** Fraction of incoming damage ignored (capped at one half). */
export function armourFor(s: GameState, id: EntityId): number {
  const kind = s.c.kind[id];
  if (KINDS[kind].isBuilding) return 0;
  return Math.min(0.5, techBonus(owner(s, id), kind, 'armour') + RANKS[rankOf(s, id)].armour);
}

/**
 * Run a change that alters max HP (era, research, rank) for some entities,
 * keeping each one's health ratio.
 */
export function keepHealthRatio(s: GameState, ids: EntityId[], change: () => void): void {
  const before = ids.map((id) => maxHpFor(s, id));
  change();
  ids.forEach((id, i) => {
    if (s.c.kind[id] === undefined || s.c.construction[id] !== undefined) return;
    const after = maxHpFor(s, id);
    if (after !== before[i]) s.c.health[id] = Math.round((s.c.health[id] * after) / before[i]);
  });
}

/**
 * Visual upgrade state for the renderer (read-only): `rank` is the veterancy
 * rank 0..3, `gear` the highest stat-upgrade level researched for the unit's
 * line 0..3, and `era` the line's refit era. Rebuild a model when any changes.
 */
export function unitLook(s: GameState, id: EntityId): { rank: number; gear: number; era: number } {
  const kind = s.c.kind[id];
  const pl = owner(s, id);
  const line = lineOf(kind);
  const gear = line ? Math.max(0, ...line.stats.map((st) => techLevel(pl, line.id, st))) : 0;
  return { rank: rankOf(s, id), gear, era: KINDS[kind].isBuilding ? pl.era : unitEra(pl, kind) };
}
