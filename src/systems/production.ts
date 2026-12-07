import { nearestFreeTiles } from '../engine/pathfinding';
import { SIM_DT, populationOf, say, spawn, type EntityId, type GameState, type Resources } from '../engine/state';
import { canAfford, pay, refund } from '../engine/world';
import { ERAS } from '../entities/eras';
import { factionOf } from '../entities/factions';
import { ADVANCE_TIME, KINDS, STRIKE, maxHpOf, unlocked, type EntityKind, type ProductionItem } from '../entities/types';
import { groupMove, passableFn } from './movement';

export const MAX_QUEUE = 5;

/** Cost of a kind for a faction (Tidewardens build with less wood). */
export function costOf(kind: EntityKind, faction: string): Partial<Resources> {
  const c = { ...KINDS[kind].cost };
  if (KINDS[kind].isBuilding && c.wood) c.wood = Math.round(c.wood * factionOf(faction).buildingWood);
  return c;
}

export function itemCost(s: GameState, building: EntityId, item: ProductionItem): Partial<Resources> | null {
  const pl = s.players[s.c.owner[building]];
  if (item === 'advance') return ERAS[pl.era + 1]?.advanceCost ?? null;
  if (item === 'strike') return STRIKE.cost;
  return costOf(item, pl.faction);
}

export function itemTime(item: ProductionItem, faction = ''): number {
  if (item === 'advance') return ADVANCE_TIME * factionOf(faction).advanceTime;
  if (item === 'strike') return STRIKE.time;
  return KINDS[item].buildTime;
}

/** Why an item can't be queued right now, or null if it can. */
export function blockReason(s: GameState, building: EntityId, item: ProductionItem): string | null {
  const pr = s.c.production[building];
  if (!pr || s.c.construction[building] !== undefined) return 'Not ready';
  if (!KINDS[s.c.kind[building]].trains?.includes(item)) return 'Not trained here';
  if (pr.queue.length >= MAX_QUEUE) return 'Queue full';
  const player = s.players[s.c.owner[building]];
  const mine = (pred: (id: EntityId) => boolean) => s.entities.some((id) => s.c.owner[id] === player.id && pred(id));
  if (item === 'advance') {
    if (!ERAS[player.era + 1]) return 'Final era reached';
    if (mine((id) => !!s.c.production[id]?.queue.includes('advance'))) return 'Already advancing';
  } else if (item !== 'strike') {
    if (!unlocked(item, player.era)) return `Requires ${ERAS[KINDS[item].minEra ?? 0].name}`;
    if (KINDS[item].maxOne && mine((id) => s.c.kind[id] === item || !!s.c.production[id]?.queue.includes(item))) return 'Only one at a time';
  }
  const cost = itemCost(s, building, item);
  if (!cost || !canAfford(player.resources, cost)) return 'Not enough resources';
  return null;
}

/** Validate, charge and enqueue. Returns false if not allowed. */
export function enqueue(s: GameState, building: EntityId, item: ProductionItem): boolean {
  if (blockReason(s, building, item)) return false;
  const player = s.players[s.c.owner[building]];
  pay(player.resources, itemCost(s, building, item)!);
  s.c.production[building].queue.push(item);
  return true;
}

export function cancelLast(s: GameState, building: EntityId): void {
  const pr = s.c.production[building];
  if (!pr || !pr.queue.length) return;
  const item = pr.queue[pr.queue.length - 1];
  const cost = itemCost(s, building, item);
  pr.queue.pop();
  if (cost) refund(s.players[s.c.owner[building]].resources, cost);
  if (!pr.queue.length) pr.progress = 0;
}

function advanceEra(s: GameState, player: number): void {
  const pl = s.players[player];
  if (!ERAS[pl.era + 1]) return;
  const old = pl.era;
  pl.era++;
  // Upgrade existing units/buildings in place, keeping their health ratio.
  for (const id of s.entities) {
    if (s.c.owner[id] !== player) continue;
    const kind = s.c.kind[id];
    s.c.health[id] = Math.round((s.c.health[id] * maxHpOf(kind, pl.era, pl.faction)) / maxHpOf(kind, old, pl.faction));
  }
  for (const other of s.players) {
    if (other.id === player) continue;
    const taunts = factionOf(pl.faction).taunts;
    if (pl.ai) say(s, player, -1, taunts.era.replace('{era}', ERAS[pl.era].name));
    else if (other.ai) say(s, other.id, -1, factionOf(other.faction).taunts.playerEra.replace('{era}', ERAS[pl.era].name));
  }
}

/** Training queues, era research and silo charging. */
export function productionSystem(s: GameState): void {
  for (const id of [...s.entities]) {
    const pr = s.c.production[id];
    if (!pr || !pr.queue.length || s.c.construction[id] !== undefined) continue;
    const item = pr.queue[0];
    const owner = s.c.owner[id];
    if (item !== 'advance' && item !== 'strike') {
      const pop = populationOf(s, owner);
      if (pop.current + KINDS[item].pop > pop.max) continue; // housed out: wait
    }
    pr.progress += SIM_DT;
    if (pr.progress < itemTime(item, s.players[owner].faction)) continue;
    pr.progress = 0;
    pr.queue.shift();
    if (item === 'advance') {
      advanceEra(s, owner);
      continue;
    }
    if (item === 'strike') {
      pr.ready++;
      say(s, -1, owner, 'Strike charged and ready to launch.');
      continue;
    }
    const bp = s.c.position[id];
    const size = KINDS[s.c.kind[id]].size;
    const pass = KINDS[item].flying ? () => true : passableFn(s);
    const spot = nearestFreeTiles(s.map, bp.x + size / 2, bp.y + size + 0.5, 1, pass)[0];
    if (!spot) continue;
    const unit = spawn(s, item, owner, spot[0] + 0.5, spot[1] + 0.5);
    if (pr.rallyX >= 0) groupMove(s, [unit], pr.rallyX, pr.rallyY);
  }
}
