import { nearestFreeTiles } from '../engine/pathfinding';
import { SIM_DT, populationOf, spawn, type EntityId, type GameState } from '../engine/state';
import { canAfford, pay, refund } from '../engine/world';
import { ERAS } from '../entities/eras';
import { ADVANCE_TIME, KINDS, maxHpOf, type ProductionItem } from '../entities/types';
import { groupMove, passableFn } from './movement';

export const MAX_QUEUE = 5;

export function itemCost(s: GameState, building: EntityId, item: ProductionItem) {
  if (item === 'advance') {
    const next = ERAS[s.players[s.c.owner[building]].era + 1];
    return next ? next.advanceCost : null;
  }
  return KINDS[item].cost;
}

export function itemTime(item: ProductionItem): number {
  return item === 'advance' ? ADVANCE_TIME : KINDS[item].buildTime;
}

/** Validate, charge and enqueue. Returns false if not allowed. */
export function enqueue(s: GameState, building: EntityId, item: ProductionItem): boolean {
  const pr = s.c.production[building];
  if (!pr || s.c.construction[building] !== undefined) return false;
  if (!KINDS[s.c.kind[building]].trains?.includes(item)) return false;
  if (pr.queue.length >= MAX_QUEUE) return false;
  const player = s.players[s.c.owner[building]];
  if (item === 'advance') {
    // One advance at a time, across all buildings.
    if (!ERAS[player.era + 1]) return false;
    for (const id of s.entities) if (s.c.owner[id] === player.id && s.c.production[id]?.queue.includes('advance')) return false;
  }
  const cost = itemCost(s, building, item);
  if (!cost || !canAfford(player.resources, cost)) return false;
  pay(player.resources, cost);
  pr.queue.push(item);
  return true;
}

export function cancelLast(s: GameState, building: EntityId): void {
  const pr = s.c.production[building];
  if (!pr || !pr.queue.length) return;
  const item = pr.queue.pop()!;
  const cost = itemCost(s, building, item);
  if (item === 'advance') {
    const next = ERAS[s.players[s.c.owner[building]].era + 1];
    if (next) refund(s.players[s.c.owner[building]].resources, next.advanceCost);
  } else if (cost) refund(s.players[s.c.owner[building]].resources, cost);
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
    s.c.health[id] = Math.round((s.c.health[id] * maxHpOf(kind, pl.era)) / maxHpOf(kind, old));
  }
}

/** Training queues and era research. */
export function productionSystem(s: GameState): void {
  for (const id of [...s.entities]) {
    const pr = s.c.production[id];
    if (!pr || !pr.queue.length || s.c.construction[id] !== undefined) continue;
    const item = pr.queue[0];
    const owner = s.c.owner[id];
    if (item !== 'advance') {
      const pop = populationOf(s, owner);
      if (pop.current + KINDS[item].pop > pop.max) continue; // housed out: wait
    }
    pr.progress += SIM_DT;
    if (pr.progress < itemTime(item)) continue;
    pr.progress = 0;
    pr.queue.shift();
    if (item === 'advance') {
      advanceEra(s, owner);
      continue;
    }
    const bp = s.c.position[id];
    const size = KINDS[s.c.kind[id]].size;
    const spot = nearestFreeTiles(s.map, bp.x + size / 2, bp.y + size + 0.5, 1, passableFn(s))[0];
    if (!spot) continue;
    const unit = spawn(s, item, owner, spot[0] + 0.5, spot[1] + 0.5);
    if (pr.rallyX >= 0) groupMove(s, [unit], pr.rallyX, pr.rallyY);
  }
}
