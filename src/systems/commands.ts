import type { Command } from '../engine/commands';
import { nearestFreeTiles } from '../engine/pathfinding';
import { idx, inBounds } from '../engine/map';
import { say, spawn, type EntityId, type GameState } from '../engine/state';
import { canAfford, canPlace, pay } from '../engine/world';
import { KINDS, STRIKE, unlocked } from '../entities/types';
import { factionOf } from '../entities/factions';
import { orderAttack, orderAttackMove, setPassive } from './combat';
import { needsRepair, orderBuild, orderDropOff, orderGather, setIdle } from './economy';
import { groupMove, passableFn } from './movement';
import { cancelLast, costOf, enqueue } from './production';

/** Push units standing on a new building's footprint out to free tiles. */
function evictUnits(s: GameState, building: EntityId): void {
  const p = s.c.position[building];
  const size = KINDS[s.c.kind[building]].size;
  for (const id of s.entities) {
    if (KINDS[s.c.kind[id]].isBuilding || KINDS[s.c.kind[id]].flying) continue;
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
  const cb = s.c.combat[id];
  if (cb) {
    cb.target = 0;
    cb.amX = -1;
  }
}

/** Apply one player command. Ignores orders for entities the player doesn't own. */
export function applyCommand(s: GameState, cmd: Command): void {
  // Routing units ignore orders until they rally.
  const owned = cmd.ids.filter((id) => s.c.owner[id] === cmd.player && s.c.kind[id] !== undefined && !(s.c.vet[id]?.rout > 0));
  const player = s.players[cmd.player];
  switch (cmd.type) {
    case 'move':
      for (const id of owned) clearOrders(s, id);
      groupMove(s, owned, cmd.x, cmd.y, !!cmd.formation);
      // Moving units ignore enemies until they arrive.
      for (const id of owned) setPassive(s, id);
      break;
    case 'attack':
      if (s.c.kind[cmd.target] === undefined || s.c.owner[cmd.target] === cmd.player) break;
      for (const id of owned) {
        if (!s.c.combat[id] || KINDS[s.c.kind[id]].speed <= 0) continue;
        clearOrders(s, id);
        orderAttack(s, id, cmd.target);
      }
      break;
    case 'strike': {
      const silo = owned.find((id) => s.c.kind[id] === 'silo' && (s.c.production[id]?.ready ?? 0) > 0);
      if (silo === undefined || !inBounds(s.map, Math.floor(cmd.x), Math.floor(cmd.y))) break;
      s.c.production[silo].ready--;
      s.strikes.push({ player: cmd.player, x: cmd.x, y: cmd.y, impact: s.tick + STRIKE.warnTicks });
      if (player.ai) say(s, cmd.player, -1, factionOf(player.faction).taunts.strike);
      for (const other of s.players) if (other.id !== cmd.player) say(s, -1, other.id, 'WARNING: enemy strike launched! Impact in 3 seconds.');
      break;
    }
    case 'attackMove': {
      const army = owned.filter((id) => s.c.combat[id] && KINDS[s.c.kind[id]].speed > 0);
      for (const id of army) clearOrders(s, id);
      groupMove(s, army, cmd.x, cmd.y, !!cmd.formation);
      for (const id of army) orderAttackMove(s, id, cmd.x, cmd.y);
      break;
    }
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
      const cost = costOf(cmd.kind, player.faction);
      if (!def.buildable || !unlocked(cmd.kind, player.era) || !workers.length || !canPlace(s, cmd.kind, cmd.x, cmd.y) || !canAfford(player.resources, cost)) break;
      pay(player.resources, cost);
      const site = spawn(s, cmd.kind, cmd.player, cmd.x, cmd.y);
      s.c.construction[site] = 0;
      s.c.health[site] = 1;
      evictUnits(s, site);
      for (const id of workers) orderBuild(s, id, site);
      break;
    }
    case 'help': {
      // Workers on an own building: build it, repair it, or drop off what they carry.
      if (s.c.owner[cmd.target] !== cmd.player || s.c.kind[cmd.target] === undefined) break;
      const workers = owned.filter((id) => s.c.worker[id]);
      if (s.c.construction[cmd.target] !== undefined || needsRepair(s, cmd.target)) {
        for (const id of workers) orderBuild(s, id, cmd.target);
      } else if (KINDS[s.c.kind[cmd.target]].dropSite) {
        for (const id of workers) orderDropOff(s, id);
      }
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

