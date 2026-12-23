import { Terrain, idx, inBounds } from './map';
import { KINDS, damageOf, kindDef, maxHpOf, reachOf, type EntityKind } from '../entities/types';
import { ABILITY_BY_ROLE, ABILITY_RANK, MORALE, RANKS, STATS, lineOf, type AbilityId, type LineId, type TechStat } from '../entities/upgrades';
import { decreeMul } from '../entities/decrees';
import { studyAdd, studyMul } from '../entities/studies';
import { DEFENCE_LEVELS } from '../entities/defences';
import { DIG, gunsWhenDug } from '../entities/digin';
import { underwater } from './depth';
import type { EntityId, GameState, Player } from './state';

/**
 * Effective stats of an entity: base kind and faction, its owner's era, researched upgrades and veterancy rank. Everything that needs a unit's
 * max HP, damage, range or armour goes through here.
 */

/** The era a unit is equipped for: every unit is re-equipped the moment its owner advances (systems/advance.ts). */
export function unitEra(pl: Pick<Player, 'era'>, _kind: EntityKind): number {
  return pl.era;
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

/** Level 1..3 of a tower or castle (everything else is level 1). */
export function levelOf(s: GameState, id: EntityId): number {
  return s.c.level[id] ?? 1;
}

function owner(s: GameState, id: EntityId): Player {
  return s.players[s.c.owner[id]];
}

/** Is the soldier behind finished cover? */
export function dugIn(s: GameState, id: EntityId): boolean {
  const at = s.c.dug[id];
  return at !== undefined && at >= 0 && s.tick - at >= DIG.ticks;
}

/** Is it a foot soldier manning a dug-in machine gun? */
export function dugGun(s: GameState, id: EntityId): boolean {
  return dugIn(s, id) && gunsWhenDug(s.c.kind[id], unitEra(owner(s, id), s.c.kind[id]));
}

/** Basic reach of an entity in tiles, with the weapon of its owner's era. Under 2 it strikes by hand. */
export function baseReach(s: GameState, id: EntityId): number {
  const pl = owner(s, id);
  return reachOf(kindDef(s.c.kind[id], pl.faction), pl.era);
}

/** What digging in changes for this soldier's weapon, if it is dug in. */
function dugBonus(s: GameState, id: EntityId): { range: number; damage: number } | null {
  if (!dugIn(s, id)) return null;
  if (dugGun(s, id)) return DIG.gun;
  return baseReach(s, id) >= 2 ? DIG.missile : DIG.hand;
}

export function maxHpFor(s: GameState, id: EntityId): number {
  const kind = s.c.kind[id];
  const pl = owner(s, id);
  if (!pl) return KINDS[kind].maxHp;
  if (KINDS[kind].isBuilding) return Math.round(maxHpOf(kind, pl.era, pl.faction) * DEFENCE_LEVELS[levelOf(s, id) - 1].hp * decreeMul(pl.decrees, 'hp', 'building') * studyMul(pl, 'masonry'));
  const base = maxHpOf(kind, unitEra(pl, kind), pl.faction);
  const hardy = kind === 'worker' ? studyMul(pl, 'hardiness') : 1;
  return Math.round(base * hardy * decreeMul(pl.decrees, 'hp', kindDef(kind, pl.faction).role) * (1 + techBonus(pl, kind, 'vitality')) * (1 + RANKS[rankOf(s, id)].hp));
}

export function damageFor(s: GameState, id: EntityId): number {
  const kind = s.c.kind[id];
  const pl = owner(s, id);
  if (KINDS[kind].isBuilding) return damageOf(kind, pl.era, pl.faction) * DEFENCE_LEVELS[levelOf(s, id) - 1].damage * decreeMul(pl.decrees, 'attack', 'building') * studyMul(pl, 'ballistics');
  const shaken = (s.c.vet[id]?.morale ?? 100) < MORALE.waver ? MORALE.waverDamage : 1;
  return damageOf(kind, unitEra(pl, kind), pl.faction) * (kind === 'bomber' ? studyMul(pl, 'payload') : 1) * decreeMul(pl.decrees, 'attack', kindDef(kind, pl.faction).role) * (1 + techBonus(pl, kind, 'attack')) * (1 + RANKS[rankOf(s, id)].damage) * shaken * (dugBonus(s, id)?.damage ?? 1);
}

/** Attack reach in tiles (ranged lines can research more; digging in adds some, or a machine gun's reach). */
export function rangeFor(s: GameState, id: EntityId): number {
  const pl = owner(s, id);
  const kind = s.c.kind[id];
  const base = baseReach(s, id) + (kind === 'flak' || kind === 'flaktrack' ? studyAdd(pl, 'radar') : 0);
  if (dugGun(s, id)) return DIG.gun.range;
  const dug = dugBonus(s, id)?.range ?? 0;
  return base >= 2 ? base + dug + techBonus(pl, s.c.kind[id], 'range') + DEFENCE_LEVELS[levelOf(s, id) - 1].range : base + dug;
}

/** Is the unit fleeing after its morale broke? */
export function routing(s: GameState, id: EntityId): boolean {
  return (s.c.vet[id]?.rout ?? 0) > 0;
}

/** The battle move a unit has learned (from ABILITY_RANK on), if any. */
export function abilityOf(s: GameState, id: EntityId): AbilityId | undefined {
  if (rankOf(s, id) < ABILITY_RANK) return undefined;
  const role = kindDef(s.c.kind[id], owner(s, id).faction).role;
  return role ? ABILITY_BY_ROLE[role] : undefined;
}

/** Is a lasting move (shield wall, overdrive, rapid fire) running right now? */
export function moveActive(s: GameState, id: EntityId, ab: AbilityId): boolean {
  return (s.c.vet[id]?.active ?? 0) > 0 && abilityOf(s, id) === ab;
}

/** Fraction of incoming damage ignored (capped at one half, more while a defensive move runs). */
export function armourFor(s: GameState, id: EntityId): number {
  const kind = s.c.kind[id];
  if (KINDS[kind].isBuilding) return 0;
  const base = Math.min(0.5, techBonus(owner(s, id), kind, 'armour') + RANKS[rankOf(s, id)].armour);
  if (moveActive(s, id, 'shieldWall')) return Math.min(0.75, base + 0.4);
  if (moveActive(s, id, 'overdrive')) return Math.min(0.7, base + 0.2);
  return base;
}

/** Speed multiplier while wading a ford. */
export const FORD_SPEED = 0.6;

/** Speed multiplier for a submarine under water. */
export const DIVED_SPEED = 0.75;

/** Movement speed in tiles per second (rank, overdrive, fords). */
export function speedFor(s: GameState, id: EntityId): number {
  const base = kindDef(s.c.kind[id], owner(s, id).faction).speed;
  if (KINDS[s.c.kind[id]].isBuilding) return base;
  // Wading through a ford slows ground units.
  const p = s.c.position[id];
  const wading = !KINDS[s.c.kind[id]].flying && !KINDS[s.c.kind[id]].naval && inBounds(s.map, Math.floor(p.x), Math.floor(p.y)) && s.map.terrain[idx(s.map, Math.floor(p.x), Math.floor(p.y))] === Terrain.Ford;
  const paths = s.c.kind[id] === 'worker' ? studyMul(owner(s, id), 'pace') : 1;
  return base * paths * (1 + RANKS[rankOf(s, id)].speed) * (moveActive(s, id, 'overdrive') ? 1.5 : 1) * (wading ? FORD_SPEED : 1) * (underwater(s, id) ? DIVED_SPEED : 1);
}

/** Ticks between attacks (rank and rapid fire). */
export function cooldownTicks(s: GameState, id: EntityId): number {
  const def = kindDef(s.c.kind[id], owner(s, id).faction);
  const gun = dugGun(s, id);
  // A machine gun's rate counts from the blow of the weapon it replaces, not from the slower rifle.
  const rifle = def.firearm && !gun && owner(s, id).era >= def.firearm.era ? def.firearm.cooldown : undefined;
  const base = (rifle ?? def.attack?.cooldown ?? 1) * 20;
  if (KINDS[s.c.kind[id]].isBuilding) return Math.round(base);
  return Math.max(1, Math.round((base / (1 + RANKS[rankOf(s, id)].rate)) * (moveActive(s, id, 'rapidFire') ? 0.5 : 1) / (gun ? DIG.gun.rate : 1)));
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

/** Turn a player's towers of a retired kind into what they are in this era (`KindDef.becomes`); level, garrison, queue and share of health stay. */
export function renewTowers(s: GameState, player: number): void {
  const era = s.players[player].era;
  const old = s.entities.filter((id) => {
    const next = KINDS[s.c.kind[id]].becomes;
    return s.c.owner[id] === player && next?.retired && era >= next.era;
  });
  keepHealthRatio(s, old, () => {
    for (const id of old) s.c.kind[id] = KINDS[s.c.kind[id]].becomes!.kind;
  });
}

/**
 * Visual upgrade state for the renderer (read-only): `rank` is the veterancy
 * rank 0..3, `gear` the highest stat-upgrade level researched for the unit's
 * line 0..3, and `era` the one it is equipped for. Rebuild a model when any changes.
 */
export function unitLook(s: GameState, id: EntityId): { rank: number; gear: number; era: number } {
  const kind = s.c.kind[id];
  const pl = owner(s, id);
  const line = lineOf(kind);
  const gear = line ? Math.max(0, ...line.stats.map((st) => techLevel(pl, line.id, st))) : 0;
  return { rank: rankOf(s, id), gear, era: KINDS[kind].isBuilding ? pl.era : unitEra(pl, kind) };
}
