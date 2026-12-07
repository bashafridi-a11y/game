import type { Command } from '../engine/commands';
import { nearestFreeTiles } from '../engine/pathfinding';
import { idx, inBounds } from '../engine/map';
import { spawn, type EntityId, type GameState } from '../engine/state';
import { canAfford, canPlace, pay } from '../engine/world';
import { KINDS } from '../entities/types';
import { economySystem, orderBuild, orderGather, setIdle } from './economy';
import { groupMove, movementSystem, passableFn } from './movement';
import { cancelLast, enqueue, productionSystem } from './production';

/**
 * Systems advance one aspect of the state by exactly one fixed tick, in a
 * fixed order. They must not read wall-clock time, Math.random, or anything
 * from src/render or src/ui.
 */
export type System = (s: GameState, cmds: Command[]) => void;

/** Push units standing on a new building's footprint out to free tiles. */
function evictUnits(s: GameState, building: EntityId): void {
  const p = s.c.position[building];
  const size = KINDS[s.c.kind[building]].size;
  for (const id of s.entities) {
    if (KINDS[s.c.kind[id]].isBuilding) continue;
    const u = s.c.position[id];
    if (u.x >= p.x && u.y >= p.y && u.x < p.x + size && u.y < p.y + size) {
      const spot = nearestFreeTiles(s.map, u.x, u.y, 1, passableFn(s))[0];
      if (spot) {
        u.x = spot[0] + 0.5;
        u.y = spot[1] + 0.5;
      }
      delete s.c.mover[id];
    }
  }
}

function clearOrders(s: GameState, id: EntityId): void {
  delete s.c.mover[id];
  const w = s.c.worker[id];
  if (w) setIdle(w);
}

/** Apply one player command. Ignores orders for entities the player doesn't own. */
export function applyCommand(s: GameState, cmd: Command): void {
  const owned = cmd.ids.filter((id) => s.c.owner[id] === cmd.player && s.c.kind[id] !== undefined);
  const player = s.players[cmd.player];
  switch (cmd.type) {
    case 'move':
      for (const id of owned) clearOrders(s, id);
      groupMove(s, owned, cmd.x, cmd.y);
      break;
    case 'stop':
      for (const id of owned) clearOrders(s, id);
      break;
    case 'gather': {
      const tx = Math.floor(cmd.x);
      const ty = Math.floor(cmd.y);
      if (!inBounds(s.map, tx, ty) || s.map.resource[idx(s.map, tx, ty)] === 0) break;
      for (const id of owned) if (s.c.worker[id]) orderGather(s, id, tx, ty);
      break;
    }
    case 'build': {
      const def = KINDS[cmd.kind];
      const workers = owned.filter((id) => s.c.worker[id]);
      if (!def.buildable || !workers.length || !canPlace(s, cmd.kind, cmd.x, cmd.y) || !canAfford(player.resources, def.cost)) break;
      pay(player.resources, def.cost);
      const site = spawn(s, cmd.kind, cmd.player, cmd.x, cmd.y);
      s.c.construction[site] = 0;
      s.c.health[site] = 1;
      evictUnits(s, site);
      for (const id of workers) orderBuild(s, id, site);
      break;
    }
    case 'help': {
      if (s.c.owner[cmd.target] !== cmd.player || s.c.construction[cmd.target] === undefined) break;
      for (const id of owned) if (s.c.worker[id]) orderBuild(s, id, cmd.target);
      break;
    }
    case 'train':
      for (const id of owned) enqueue(s, id, cmd.item);
      break;
    case 'cancel':
      for (const id of owned) cancelLast(s, id);
      break;
    case 'rally':
      for (const id of owned) {
        const pr = s.c.production[id];
        if (pr) {
          pr.rallyX = cmd.x;
          pr.rallyY = cmd.y;
        }
      }
      break;
  }
}

export function commandSystem(s: GameState, cmds: Command[]): void {
  for (const cmd of cmds) applyCommand(s, cmd);
}

export const SYSTEMS: System[] = [commandSystem, (s) => economySystem(s), (s) => productionSystem(s), (s) => movementSystem(s)];

/** Advance the simulation by one fixed tick. */
export function step(s: GameState, cmds: Command[]): void {
  for (const sys of SYSTEMS) sys(s, cmds);
  s.tick++;
}
