import { studyMul } from '../entities/studies';
import { SIM_DT, alive, defOf, garrisonOf, removeEntity, say, type EntityId, type GameState } from '../engine/state';
import { idx, isPassable, isSailable, levelAt } from '../engine/map';
import { hiddenFrom, underwater } from '../engine/depth';
import { distToEntity, distToRect, canReach, moveKey, within } from '../engine/world';
import { nearestFreeTiles } from '../engine/pathfinding';
import { COUNTERS, KINDS, STRIKE, kindDef, type EntityKind } from '../entities/types';
import { ABILITIES, MAX_RANK, RANKS, TOP_RANK_RECHARGE, XP, rankForXp, type AbilityId } from '../entities/upgrades';
import { abilityOf, armourFor, baseReach, cooldownTicks, damageFor, dugGun, keepHealthRatio, levelOf, maxHpFor, rangeFor, unitEra } from '../engine/stats';
import { displayName, factionOf } from '../entities/factions';
import { orderPath, passFor } from './movement';
import { airborne, grounded, homeward } from './airport';
import { ahead } from './flight';
import { throughCover } from './digin';
import { launch, salvo } from './missiles';
import { doomed, gesture, loose } from './shots';
import { moraleOnDeath, shake } from './morale';
import { GUARD_LEASH, GUARD_RADIUS, follow, fromWard, keepPost } from './guard';
import { fellTrees } from './fell';
import { MORALE } from '../entities/upgrades';

/** Units are discs of this radius when measuring melee reach. */
const BODY = 0.3;
const SCAN_EVERY = 5;
const CHASE_REPATH = 12;
/** A fighter that struck within this many ticks keeps fighting up to this much (tiles) beyond its reach. */
const GRIP_TICKS = 50;
const GRIP = 0.2;

export function setPassive(s: GameState, id: EntityId): void {
  const cb = s.c.combat[id];
  if (cb && s.c.mover[id]) cb.passive = true;
}

export function orderAttack(s: GameState, id: EntityId, target: EntityId): void {
  const cb = s.c.combat[id];
  if (!cb) return;
  cb.target = target;
  cb.forced = true;
  cb.passive = false;
  cb.repath = 0;
}

export function orderAttackMove(s: GameState, id: EntityId, x: number, y: number): void {
  const cb = s.c.combat[id];
  if (!cb) return;
  cb.amX = x;
  cb.amY = y;
  cb.passive = false;
  cb.forced = false;
}

/** Edge-to-edge distance between two entities. */
export function gap(s: GameState, a: EntityId, b: EntityId): number {
  const pa = s.c.position[a];
  const da = KINDS[s.c.kind[a]];
  if (da.isBuilding) {
    const pb = s.c.position[b];
    const db = KINDS[s.c.kind[b]];
    const bx = db.isBuilding ? pb.x + db.size / 2 : pb.x;
    const by = db.isBuilding ? pb.y + db.size / 2 : pb.y;
    return Math.max(0, distToRect(bx, by, pa.x, pa.y, da.size, da.size) - (db.isBuilding ? db.size / 2 : BODY));
  }
  const raw = distToEntity(s, pa.x, pa.y, b);
  return Math.max(0, raw - BODY - (KINDS[s.c.kind[b]].isBuilding ? 0 : BODY));
}

function isEnemy(s: GameState, a: EntityId, b: EntityId): boolean {
  return s.c.owner[a] !== s.c.owner[b];
}

/** Can `a` hit `b` at all? Only anti-air attackers reach aircraft; healers don't fight. */
export function canHit(s: GameState, a: EntityId, b: EntityId): boolean {
  if (s.c.inside[b] !== undefined) return false; // sheltering: hit the building instead
  if (grounded(s, b)) return false; // standing in its bay: hit the airport instead
  const da = defOf(s, a);
  if (da.heal) return false;
  if (KINDS[s.c.kind[b]].flying ? !da.antiAir : da.airOnly) return false;
  const db = KINDS[s.c.kind[b]];
  if (da.seaOnly && !db.naval && !db.coastal) return false;
  // Under water: only depth charges and torpedoes, and only once someone has found it.
  if (underwater(s, b) && (!da.depth || hiddenFrom(s, b, s.c.owner[a]))) return false;
  // Swords and spears can't reach a ship; bows, guns, towers and other ships can.
  if (KINDS[s.c.kind[b]].naval && !da.naval && !da.isBuilding && !da.flying && baseReach(s, a) < 2) return false;
  return true;
}

/**
 * Can `a` get within its reach of `b` at all? A ship needs water within range
 * of the target, a soldier on foot needs land within range of a ship.
 */
export function inStrikingDistance(s: GameState, a: EntityId, b: EntityId, reach: number): boolean {
  const da = KINDS[s.c.kind[a]];
  if (da.flying || da.speed <= 0) return true;
  const owner = s.c.owner[a];
  if (da.naval) return within(s, b, reach + BODY, (x, y) => isSailable(s.map, x, y));
  if (KINDS[s.c.kind[b]].naval) return within(s, b, reach + BODY, (x, y) => isPassable(s.map, x, y, owner));
  return true;
}

/**
 * Damage `a` deals to `b` per hit: era scaling, upgrades and rank of the
 * attacker, counters, building bonuses, then the target's cover and armour.
 */
export function hitDamage(s: GameState, a: EntityId, b: EntityId): number {
  const da = defOf(s, a);
  let dmg = powerAgainst(s, damageFor(s, a), s.c.kind[a], s.c.owner[a], b, dugGun(s, a));
  if (da.isBuilding && da.garrison) dmg *= garrisonBoost(s, a);
  return dmg * highGround(s, a, b);
}

/** Strength of a shot as it leaves: rank, upgrades and the garrison's help, before counters and armour. */
export function loosePower(s: GameState, id: EntityId): number {
  const d = defOf(s, id);
  return damageFor(s, id) * (d.isBuilding && d.garrison ? garrisonBoost(s, id) : 1);
}

/** The bonus for shooting down from higher ground. */
function highGround(s: GameState, a: EntityId, b: EntityId): number {
  const flying = KINDS[s.c.kind[a]].flying || KINDS[s.c.kind[b]].flying;
  return !flying && heightOf(s, a) > heightOf(s, b) ? HIGH_GROUND : 1;
}

/** What a blow of strength `power` from a kind of unit (`gun`: a dug-in machine gun) does to `b`: counters, bonuses, cover and armour. */
export function powerAgainst(s: GameState, power: number, kind: EntityKind, player: number, b: EntityId, gun = false): number {
  const da = kindDef(kind, s.players[player].faction);
  const db = defOf(s, b);
  if (db.isBuilding) power *= da.vsBuildings ?? (da.role === 'archer' ? 0.5 : 1);
  else if (db.role) power *= (da.role ? COUNTERS[da.role]?.[db.role] ?? 1 : 1) * (da.bonus?.[db.role] ?? 1);
  if (db.dives) power *= da.depth ?? 1;
  return power * throughCover(s, kind, player, b, gun) * (1 - armourFor(s, b));
}

/** Damage multiplier for shooting down from higher ground. */
export const HIGH_GROUND = 1.25;

/** Ground level under an entity (building centre). */
function heightOf(s: GameState, id: EntityId): number {
  const p = s.c.position[id];
  const d = KINDS[s.c.kind[id]];
  return levelAt(s.map, d.isBuilding ? p.x + d.size / 2 : p.x, d.isBuilding ? p.y + d.size / 2 : p.y);
}

/** Firepower each sheltering soldier adds to a building, as a share (KindDef.garrisonFire overrides it). */
export const GARRISON_FIRE = 0.4;

/**
 * A sheltering garrison shoots from the walls: each soldier adds 40% firepower (15% at a castle), each
 * worker half that. `joining` counts units as if they were inside already.
 */
export function garrisonBoost(s: GameState, building: EntityId, joining: EntityId[] = []): number {
  const each = defOf(s, building).garrisonFire ?? GARRISON_FIRE;
  let k = 1;
  for (const u of [...garrisonOf(s, building), ...joining]) k += s.c.worker[u] ? each / 2 : each;
  return k;
}

/** Most extra shots a garrison adds to a volley. */
export const MAX_CREW_SHOTS = 6;

/**
 * Extra shots loosed by the soldiers inside, one for every two (workers count half). They split the
 * volley's (boosted) damage into more shots, so it can hit more enemies. Blast weapons fire as before.
 */
export function crewShots(s: GameState, building: EntityId): number {
  const def = KINDS[s.c.kind[building]];
  if (!def.garrison || def.splash) return 0;
  let men = 0;
  for (const u of garrisonOf(s, building)) men += s.c.worker[u] ? 0.5 : 1;
  return Math.min(MAX_CREW_SHOTS, Math.ceil(men / 2));
}

/** Add experience; promotes (keeping the health ratio) when a threshold is crossed. */
export function gainXp(s: GameState, id: EntityId, amount: number): void {
  const v = s.c.vet[id];
  if (!v || amount <= 0) return;
  v.xp += amount;
  const r = rankForXp(v.xp);
  if (r <= v.rank) return;
  keepHealthRatio(s, [id], () => (v.rank = r));
  if (r === MAX_RANK) {
    const pl = s.players[s.c.owner[id]];
    const kind = s.c.kind[id];
    say(s, -1, pl.id, `A ${displayName(kind, unitEra(pl, kind), pl.faction)} has become ${RANKS[r].name}!`);
  }
}

/** Is this unit's battle move `ab` learned and recharged? */
function moveReady(s: GameState, id: EntityId, ab: AbilityId): boolean {
  const v = s.c.vet[id];
  return !!v && v.cd <= 0 && abilityOf(s, id) === ab;
}

/** Use the unit's battle move: start its recharge and any lasting effect. */
export function useMove(s: GameState, id: EntityId, ab: AbilityId): void {
  const v = s.c.vet[id];
  const def = ABILITIES[ab];
  v.cd = Math.round(def.cooldown * 20 * (v.rank >= MAX_RANK ? TOP_RANK_RECHARGE : 1));
  v.active = Math.round(def.duration * 20);
  v.used = s.tick;
}

/** Enemies (other than `target`) within `radius` of the target, nearest first. */
export function besides(s: GameState, attacker: EntityId, target: EntityId, radius: number): EntityId[] {
  const tp = s.c.position[target];
  return s.entities
    .filter((o) => o !== target && isEnemy(s, attacker, o) && !KINDS[s.c.kind[o]].isBuilding && canHit(s, attacker, o))
    .map((o) => [o, Math.hypot(s.c.position[o].x - tp.x, s.c.position[o].y - tp.y)] as const)
    .filter(([, d]) => d <= radius)
    .sort((a, b) => a[1] - b[1] || a[0] - b[0])
    .map(([o]) => o);
}

/** Share of a tower's damage dealt to enemies beside the one it hit. */
export const SPLASH = 0.6;
/** Blast radius of the Bombard move, in tiles. */
const BOMBARD_BLAST = 1.2;

/**
 * A tower, castle or many-barrelled engine fires: its shots go to different enemies in reach (spare
 * shots pile onto the first), and each blast also burns whoever stands close.
 */
function volley(s: GameState, id: EntityId, target: EntityId): void {
  const def = defOf(s, id);
  const lvl = levelOf(s, id);
  const own = def.shots?.[lvl - 1] ?? 1;
  const crew = crewShots(s, id);
  const shots = own + crew;
  const share = own / shots;
  const blast = def.splash?.[lvl - 1] ?? 0;
  const targets = [target];
  if (shots > 1) {
    const reach = rangeFor(s, id);
    const others = s.entities
      .filter((o) => o !== target && isEnemy(s, id, o) && !KINDS[s.c.kind[o]].isBuilding && canHit(s, id, o))
      .map((o) => [o, gap(s, id, o)] as const)
      .filter(([, d]) => d <= reach)
      .sort((a, b) => a[1] - b[1] || a[0] - b[0]);
    for (const [o] of others.slice(0, shots - 1)) targets.push(o);
  }
  const power = loosePower(s, id) * share;
  for (let k = 0; k < shots; k++) {
    const t = targets[k % targets.length];
    if (!alive(s, t)) continue; // light strikes at once
    // Spare shots land in a tight ring round their target.
    const ring = k < targets.length ? 0 : 0.3;
    loose(s, id, t, power * highGround(s, id, t), { blast, ox: ring * Math.cos(k * 2.4), oy: ring * Math.sin(k * 2.4) });
  }
}

/** Blast radius of a unit that drops bombs (0 = none). */
function blastOf(s: GameState, id: EntityId): number {
  return defOf(s, id).splash?.[0] ?? 0;
}

/** Does it send something through the air, rather than strike by hand? */
function shoots(s: GameState, id: EntityId): boolean {
  return rangeFor(s, id) >= 2 || !!defOf(s, id).winged || dugGun(s, id);
}

/** One attack from `id` on `target`, including offensive battle moves. */
function attackOnce(s: GameState, id: EntityId, target: EntityId): void {
  const kd = defOf(s, id);
  if (!kd.isBuilding && (kd.salvo || kd.shots)) {
    // Launchers and many-barrelled guns; the bombard move lets them fire twice at once.
    const fire = kd.salvo ? salvo : volley;
    fire(s, id, target);
    if (!moveReady(s, id, 'bombard')) return;
    useMove(s, id, 'bombard');
    if (alive(s, target) && alive(s, id)) fire(s, id, target);
    return;
  }
  if (kd.salvo) return salvo(s, id, target);
  if (kd.isBuilding) return kd.missile ? launch(s, id, target) : volley(s, id, target);
  let charge = 1;
  if (moveReady(s, id, 'charge')) {
    useMove(s, id, 'charge');
    charge = 2;
  }
  const blast = blastOf(s, id);
  const extra = moveReady(s, id, 'volley') ? besides(s, id, target, 1.5).slice(0, 2) : moveReady(s, id, 'bombard') ? besides(s, id, target, BOMBARD_BLAST) : [];
  if (extra.length) useMove(s, id, abilityOf(s, id)!);
  const bombard = extra.length > 0 && abilityOf(s, id) === 'bombard';
  if (KINDS[s.c.kind[id]].missile) {
    launch(s, id, target);
    for (const o of extra) launch(s, id, o, bombard ? SPLASH : 1);
    return;
  }
  if (shoots(s, id)) {
    const gun = dugGun(s, id);
    const power = loosePower(s, id);
    loose(s, id, target, power * charge * highGround(s, id, target), { gun, blast: bombard ? Math.max(blast, BOMBARD_BLAST) : blast });
    if (!bombard) for (const o of extra) if (alive(s, o)) loose(s, id, o, power * highGround(s, id, o), { gun });
    return;
  }
  const near = blast ? besides(s, id, target, blast) : [];
  damage(s, id, target, hitDamage(s, id, target) * charge);
  for (const o of near) if (alive(s, o)) damage(s, id, o, hitDamage(s, id, o) * SPLASH);
}

/** What an entity is worth as a foe, in "equal units" (its population; buildings 1, workers 0.5). */
function worth(s: GameState, id: EntityId): number {
  const d = KINDS[s.c.kind[id]];
  return d.isBuilding ? 1 : s.c.kind[id] === 'worker' ? 0.5 : d.pop;
}

/** How far (tiles) idle soldiers come to defend a building of their own. */
const DEFEND_RADIUS = 10;

/** May a guard take on this foe: is it within `limit` of what is guarded, or in reach from where the guard stands? */
function guardMay(s: GameState, id: EntityId, foe: EntityId, limit: number): boolean {
  return fromWard(s, id, foe) <= limit || gap(s, id, foe) <= rangeFor(s, id);
}

/** Does this side see the ground under an entity right now? */
function spotted(s: GameState, player: number, id: EntityId): boolean {
  const p = s.c.position[id];
  const half = KINDS[s.c.kind[id]].isBuilding ? KINDS[s.c.kind[id]].size / 2 : 0;
  return s.fog[player]?.[idx(s.map, Math.floor(p.x + half), Math.floor(p.y + half))] === 2;
}

/** Closest enemy within `radius` (edge distance). Units are preferred over buildings; `fresh` passes over those about to fall to shots in flight. */
function scan(s: GameState, id: EntityId, radius: number, fresh = false): EntityId {
  let best = 0;
  let bestScore = Infinity;
  const naval = !!KINDS[s.c.kind[id]].naval;
  const near = defOf(s, id).minRange ?? 0;
  const eyes = defOf(s, id).sight;
  // Fighters and flak vehicles go for aircraft first.
  const hunter = (defOf(s, id).bonus?.air ?? 0) >= 2;
  const guard = s.c.guard[id];
  for (const other of s.entities) {
    if (!isEnemy(s, id, other) || !canHit(s, id, other)) continue;
    const d = gap(s, id, other);
    if (d > radius || d < near) continue;
    // Guards leave alone whatever is no danger to what they protect.
    if (guard && ((KINDS[s.c.kind[other]].isBuilding && !KINDS[s.c.kind[other]].attack) || !guardMay(s, id, other, GUARD_RADIUS))) continue;
    // Beyond its own sight a long-range weapon needs someone of its side to see the target.
    if (d > eyes && KINDS[s.c.kind[id]].missile && !spotted(s, s.c.owner[id], other)) continue;
    // Across the water's edge: only if this unit can get within range.
    if ((naval || KINDS[s.c.kind[other]].naval) && d > rangeFor(s, id) && !inStrikingDistance(s, id, other, rangeFor(s, id))) continue;
    if (fresh && doomed(s, other)) continue;
    const def = KINDS[s.c.kind[other]];
    // Prefer fighters, then workers, then buildings.
    const score = d + (def.fortification ? 40 : def.isBuilding ? 30 : def.attack && s.c.kind[other] !== 'worker' ? 0 : 6) - (hunter && def.flying ? 12 : 0);
    if (score < bestScore) {
      bestScore = score;
      best = other;
    }
  }
  return best;
}

/** Path toward a target; returns false (without searching) when walls, cliffs or water cut it off. */
function chase(s: GameState, id: EntityId, target: EntityId): boolean {
  const tp = s.c.position[target];
  const td = KINDS[s.c.kind[target]];
  const p = s.c.position[id];
  const da = KINDS[s.c.kind[id]];
  if ((da.naval || td.naval || da.missile) && !da.flying) {
    // Across the water's edge: head for the nearest tile of our own element within range
    // (ships close in by water, soldiers shoot at ships from the shore).
    const half = td.isBuilding ? td.size / 2 : 0;
    const cx = tp.x + half;
    const cy = tp.y + half;
    const r = Math.max(1, Math.floor(rangeFor(s, id) + half));
    const pass = passFor(s, id);
    const spot = nearestFreeTiles(s.map, cx, cy, 1, da.missile ? (x, y) => pass(x, y) && canReach(s, moveKey(s, id), p.x, p.y, x, y, x + 1, y + 1) : pass, r)[0];
    if (!spot || !canReach(s, moveKey(s, id), p.x, p.y, spot[0], spot[1], spot[0] + 1, spot[1] + 1)) return false;
    orderPath(s, id, { x0: spot[0], y0: spot[1], x1: spot[0] + 1, y1: spot[1] + 1, adjacent: false });
    return true;
  } else if (!da.flying) {
    const x0 = td.isBuilding ? tp.x : Math.floor(tp.x);
    const y0 = td.isBuilding ? tp.y : Math.floor(tp.y);
    const size = td.isBuilding ? td.size : 1;
    if (!canReach(s, s.c.owner[id], p.x, p.y, x0, y0, x0 + size, y0 + size)) return false;
  }
  if (td.isBuilding) orderPath(s, id, { x0: tp.x, y0: tp.y, x1: tp.x + td.size, y1: tp.y + td.size, adjacent: true });
  else {
    const tx = Math.floor(tp.x);
    const ty = Math.floor(tp.y);
    orderPath(s, id, { x0: tx, y0: ty, x1: tx + 1, y1: ty + 1, adjacent: false }, tp.x, tp.y);
  }
  return true;
}

/** Remove a dead entity; AI commanders complain about lost buildings. */
export function kill(s: GameState, target: EntityId): void {
  const owner = s.players[s.c.owner[target]];
  const kind = s.c.kind[target];
  const ai = owner ? s.ai[owner.id] : undefined;
  if (ai && KINDS[kind].isBuilding && s.c.construction[target] === undefined && s.tick - ai.lastGrumble > 20 * 20) {
    ai.lastGrumble = s.tick;
    const name = displayName(kind, owner.era, owner.faction);
    say(s, owner.id, -1, factionOf(owner.faction).taunts.lostBuilding.replaceAll('{building}', name));
  }
  removeEntity(s, target);
}

export function damage(s: GameState, attacker: EntityId, target: EntityId, amount: number): void {
  const before = s.c.health[target];
  s.c.health[target] -= amount;
  const dead = s.c.health[target] <= 0;
  if (attacker && alive(s, attacker) && s.c.vet[attacker]) {
    const share = Math.min(amount, Math.max(0, before)) / maxHpFor(s, target);
    gainXp(s, attacker, worth(s, target) * (share + (dead ? XP.killBonus : 0)));
    if (dead && !KINDS[s.c.kind[target]].isBuilding) shake(s, attacker, -MORALE.kill);
  }
  if (dead) {
    moraleOnDeath(s, target);
    kill(s, target);
    return;
  }
  if (!attacker) return;
  if (s.c.vet[target]) {
    gainXp(s, target, (XP.taken * amount) / maxHpFor(s, target));
    s.c.vet[target].hitAt = s.tick;
    // Defensive moves kick in when badly hurt.
    const ab = abilityOf(s, target);
    if ((ab === 'shieldWall' || ab === 'overdrive') && moveReady(s, target, ab) && s.c.health[target] < 0.6 * maxHpFor(s, target)) useMove(s, target, ab);
    shake(s, target, (MORALE.perDamage * amount) / maxHpFor(s, target));
    if (s.c.vet[target].rout) return; // broke and ran: no retaliation
  }
  // Retaliate if idle (and not a worker busy with a job).
  const cb = s.c.combat[target];
  const w = s.c.worker[target];
  if (cb && !cb.target && !cb.passive && canHit(s, target, attacker) && (!w || w.task === 'idle') && KINDS[s.c.kind[target]].speed > 0 && (!s.c.guard[target] || guardMay(s, target, attacker, GUARD_LEASH))) {
    cb.target = attacker;
    cb.forced = false;
  }
  // Soldiers standing about come running from further off when a building is hit.
  const home = KINDS[s.c.kind[target]].isBuilding;
  const half = home ? KINDS[s.c.kind[target]].size / 2 : 0;
  // Workers under attack drop their job and fight back only if idle; soldiers nearby help.
  if (s.tick % 2 === 0) {
    const tp = s.c.position[target];
    for (const ally of s.entities) {
      const ac = s.c.combat[ally];
      if (!ac || ac.target || ac.passive || s.c.inside[ally] !== undefined || s.c.owner[ally] !== s.c.owner[target] || s.c.worker[ally] || KINDS[s.c.kind[ally]].speed <= 0) continue;
      // Guards answer for their charge, wherever they are just now, and don't leave it for anyone else.
      if (s.c.guard[ally]) {
        if (canHit(s, ally, attacker) && guardMay(s, ally, attacker, GUARD_LEASH)) ac.target = attacker;
        continue;
      }
      const ap = s.c.position[ally];
      const sight = KINDS[s.c.kind[ally]].sight;
      const reach = home && !s.c.mover[ally] ? Math.max(sight, DEFEND_RADIUS) : sight;
      if (Math.hypot(ap.x - tp.x - half, ap.y - tp.y - half) <= reach && canHit(s, ally, attacker)) ac.target = attacker;
    }
  }
}

/** Target acquisition, chasing, attacking and deaths. */
export function combatSystem(s: GameState): void {
  for (const id of [...s.entities]) {
    if (!alive(s, id) || s.c.inside[id] !== undefined) continue;
    const cb = s.c.combat[id];
    const def = defOf(s, id);
    follow(s, id);
    // Regeneration (heroes, berserkers, Storied veterans).
    const vetRegen = RANKS[s.c.vet[id]?.rank ?? 0].regen;
    if ((def.regen || vetRegen) && s.c.construction[id] === undefined) {
      const max = maxHpFor(s, id);
      if (s.c.health[id] < max) s.c.health[id] = Math.min(max, s.c.health[id] + ((def.regen ?? 0) + vetRegen * max) * SIM_DT);
    }
    const vet = s.c.vet[id];
    if (vet) {
      if (vet.cd > 0) vet.cd--;
      if (vet.active > 0) vet.active--;
      if (vet.rout > 0) continue; // fleeing: no fighting or healing
    }
    if (!cb) continue;
    if (def.heal) {
      const busy = healer(s, id, def.heal * studyMul(s.players[s.c.owner[id]], 'medicine'), def.attack!.range, def.sight);
      if (!busy && s.c.guard[id]) keepPost(s, id);
      continue;
    }
    const reach = rangeFor(s, id);
    // Behind cover, or sent for repairs, a unit fights whoever comes in reach and chases nobody.
    const mobile = def.speed > 0 && !(s.c.dug[id] >= 0) && !s.c.mend[id];
    if (cb.cooldown > 0) cb.cooldown--;
    if (s.c.construction[id] !== undefined) continue;
    // An engine sent to clear trees sticks to that, whoever is about.
    if (s.c.fell[id]) cb.passive = true;
    else if (cb.passive && !s.c.mover[id]) cb.passive = false;

    if (cb.target && (!alive(s, cb.target) || !canHit(s, id, cb.target))) {
      cb.target = 0;
      cb.forced = false;
    }
    // A missile site only keeps firing at what its side still sees.
    if (cb.target && !mobile && def.missile && !spotted(s, s.c.owner[id], cb.target)) cb.target = 0;
    const w = s.c.worker[id];
    const busyWorker = w && w.task !== 'idle';
    // Look for trouble.
    if (!cb.target && !cb.passive && !busyWorker && !homeward(s, id) && (s.tick + id) % SCAN_EVERY === 0) {
      const guard = s.c.guard[id];
      const idleOrAm = !s.c.mover[id] || cb.amX >= 0 || !!guard;
      if (!mobile) cb.target = scan(s, id, reach);
      else if (idleOrAm && !w) cb.target = scan(s, id, guard ? Math.max(def.sight, GUARD_RADIUS * 2) : def.missile ? Math.max(def.sight, reach) : def.sight);
      else if (w && !s.c.mover[id]) cb.target = scan(s, id, 1.2); // workers only defend themselves up close
    }
    if (!cb.target) {
      if (s.c.fell[id]) {
        fellTrees(s, id);
        continue;
      }
      if (s.c.guard[id]) keepPost(s, id);
      // Resume attack-move.
      if (cb.amX >= 0 && mobile && !s.c.mover[id]) {
        const p = s.c.position[id];
        if (Math.hypot(p.x - cb.amX, p.y - cb.amY) > 2) {
          const tx = Math.floor(cb.amX);
          const ty = Math.floor(cb.amY);
          if (!orderPath(s, id, { x0: tx, y0: ty, x1: tx + 1, y1: ty + 1, adjacent: false })) cb.amX = -1;
        } else cb.amX = -1;
      }
      continue;
    }
    // Don't waste a shot on someone who is as good as dead: take the next one in reach.
    if (!cb.forced && cb.cooldown <= 0 && s.shots.length && shoots(s, id) && doomed(s, cb.target)) cb.target = scan(s, id, reach, true) || cb.target;
    const target = cb.target;
    const d = gap(s, id, target);
    // Once blows are being traded a jostle does not break contact.
    const hold = mobile && cb.lastShot > 0 && s.tick - cb.lastShot <= GRIP_TICKS ? GRIP : 0;
    if (d <= reach + hold && d >= (def.minRange ?? 0)) {
      if (mobile && !def.winged) delete s.c.mover[id];
      const tp = s.c.position[target];
      const td = KINDS[s.c.kind[target]];
      // An aeroplane's guns point forward; bombs fall wherever it is over.
      if (cb.cooldown <= 0 && airborne(s, id) && (!def.winged || def.attack!.range < 2 || ahead(s, id, tp.x + (td.isBuilding ? td.size / 2 : 0), tp.y + (td.isBuilding ? td.size / 2 : 0)))) {
        cb.cooldown = cooldownTicks(s, id);
        cb.lastShot = s.tick;
        cb.shotX = tp.x + (td.isBuilding ? td.size / 2 : 0);
        cb.shotY = tp.y + (td.isBuilding ? td.size / 2 : 0);
        attackOnce(s, id, target);
        if (!alive(s, target)) cb.target = 0;
      }
      continue;
    }
    // Out of reach (or too close for a missile: leave it to the escorts).
    if (!mobile || (def.minRange && d < def.minRange)) {
      cb.target = 0;
      cb.forced = false;
      continue;
    }
    const guarding = !cb.forced && !!s.c.guard[id];
    const leash = cb.forced || guarding ? 1e9 : def.sight * 2;
    if (d > leash || (guarding && fromWard(s, id, target) > GUARD_LEASH)) {
      cb.target = 0;
      delete s.c.mover[id];
      continue;
    }
    if (def.winged) {
      // It steers at its target itself (flight.ts).
      delete s.c.mover[id];
      continue;
    }
    if (--cb.repath <= 0 || !s.c.mover[id]) {
      cb.repath = CHASE_REPATH;
      if (!chase(s, id, target)) {
        // Out of reach on foot: drop it and look for something else.
        cb.target = 0;
        cb.forced = false;
        delete s.c.mover[id];
        continue;
      }
    }
  }
}

/** Healers walk to the most hurt ally nearby and mend them. Returns whether there is anyone to look after. */
function healer(s: GameState, id: EntityId, rate: number, range: number, sight: number): boolean {
  const p = s.c.position[id];
  const owner = s.players[s.c.owner[id]];
  let best = 0;
  let bestNeed = 0;
  for (const other of s.entities) {
    if (other === id || s.c.owner[other] !== owner.id || KINDS[s.c.kind[other]].isBuilding || s.c.inside[other] !== undefined) continue;
    const need = maxHpFor(s, other) - s.c.health[other];
    if (need <= 0.5) continue;
    const o = s.c.position[other];
    const d = Math.hypot(o.x - p.x, o.y - p.y);
    if (d > sight || (s.c.guard[id] && d > range && fromWard(s, id, other) > GUARD_RADIUS)) continue;
    const score = need - d * 2;
    if (!best || score > bestNeed) {
      best = other;
      bestNeed = score;
    }
  }
  if (!best) return false;
  if (moveReady(s, id, 'triage')) {
    useMove(s, id, 'triage');
    for (const ally of s.entities) {
      if (s.c.owner[ally] !== owner.id || KINDS[s.c.kind[ally]].isBuilding) continue;
      const a = s.c.position[ally];
      if (Math.hypot(a.x - p.x, a.y - p.y) > 3) continue;
      const max = maxHpFor(s, ally);
      const healed = Math.min(max - s.c.health[ally], max * 0.25);
      if (healed > 0) {
        s.c.health[ally] += healed;
        gainXp(s, id, (XP.healed * healed) / max);
      }
    }
  }
  const o = s.c.position[best];
  if (Math.hypot(o.x - p.x, o.y - p.y) <= range) {
    if (!s.c.combat[id].passive) delete s.c.mover[id];
    const max = maxHpFor(s, best);
    const healed = Math.min(max - s.c.health[best], rate * SIM_DT);
    s.c.health[best] += healed;
    gainXp(s, id, (XP.healed * healed) / max);
    const cb = s.c.combat[id];
    if (s.tick - cb.lastShot > 20) {
      cb.lastShot = s.tick;
      cb.shotX = o.x;
      cb.shotY = o.y;
      gesture(s, id, best);
    }
  } else if (!s.c.mover[id]) {
    orderPath(s, id, { x0: Math.floor(o.x), y0: Math.floor(o.y), x1: Math.floor(o.x) + 1, y1: Math.floor(o.y) + 1, adjacent: true });
  }
  return true;
}

/** Superweapon impacts: heavy damage in a radius, friend and foe alike. */
export function strikeSystem(s: GameState): void {
  s.blasts = s.blasts.filter((b) => s.tick - b.impact < 60);
  if (!s.strikes.length) return;
  const due = s.strikes.filter((k) => k.impact <= s.tick);
  if (!due.length) return;
  s.strikes = s.strikes.filter((k) => k.impact > s.tick);
  for (const k of due) {
    s.blasts.push(k);
    for (const id of [...s.entities]) {
      if (!alive(s, id) || s.c.inside[id] !== undefined) continue;
      const def = KINDS[s.c.kind[id]];
      const p = s.c.position[id];
      const cx = def.isBuilding ? p.x + def.size / 2 : p.x;
      const cy = def.isBuilding ? p.y + def.size / 2 : p.y;
      const d = Math.hypot(cx - k.x, cy - k.y) - (def.isBuilding ? def.size / 2 : 0);
      if (d > STRIKE.radius) continue;
      const falloff = 1 - Math.max(0, d) / (STRIKE.radius * 1.5);
      damage(s, 0, id, (def.isBuilding ? STRIKE.buildingDamage : STRIKE.unitDamage) * falloff);
    }
  }
}
