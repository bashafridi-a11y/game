import type { Drill } from '../entities/formations';
import { marchTo } from './march';
import type { Command } from '../engine/commands';
import { nearestFreeTiles } from '../engine/pathfinding';
import { idx, inBounds } from '../engine/map';
import { alarmOn, alarmWorkers, allClear, assignShelter, letOut } from './alarm';
import { SIM_HZ, defOf, say, spawn, type EntityId, type GameState } from '../engine/state';
import { canAfford, canPlace, limitReached, pay, takes } from '../engine/world';
import { KINDS, SCAN, STRIKE, hasRally } from '../entities/types';
import { factionOf } from '../entities/factions';
import { canDigIn, digIn } from './digin';
import { rangeFor } from '../engine/stats';
import { canHit, gap, orderAttack, orderAttackMove, setPassive } from './combat';
import { canGather, needsRepair, orderBuild, orderDropOff, orderGather, setIdle } from './economy';
import { available } from './unlocks';
import { groupMove, passableFn } from './movement';
import { cancelLast, costOf, enqueue } from './production';
import { proclaim } from './decrees';
import { moveSpotBlock, relocate } from './relocate';
import { startSurvey } from './recon';
import { airportOf, assignBay } from './airport';
import { canGuard, orderGuard } from './guard';
import { choose } from './mission';
import { putDown } from './putDown';
import { canFell, orderFell } from './fell';
import { isMarket, trade } from './trade';
import { bestShop, canMend, isRepairShop, orderMend } from './mend';

/** Push units standing on a new building's footprint out to free tiles. */
function evictUnits(s: GameState, building: EntityId): void {
  const p = s.c.position[building];
  const size = KINDS[s.c.kind[building]].size;
  for (const id of s.entities) {
    if (KINDS[s.c.kind[id]].isBuilding || KINDS[s.c.kind[id]].flying || KINDS[s.c.kind[id]].naval || s.c.inside[id] !== undefined) continue;
    const u = s.c.position[id];
    if (u.x >= p.x && u.y >= p.y && u.x < p.x + size && u.y < p.y + size) {
      const spot = nearestFreeTiles(s.map, u.x, u.y, 1, passableFn(s, s.c.owner[id]))[0];
      if (spot) {
        u.x = spot[0] + 0.5;
        u.y = spot[1] + 0.5;
      }
      delete s.c.mover[id];
      delete s.c.dug[id];
    }
  }
}

function clearOrders(s: GameState, id: EntityId): void {
  delete s.c.mover[id];
  delete s.c.enter[id];
  delete s.c.dug[id];
  delete s.c.recall[id];
  delete s.c.survey[id];
  delete s.c.guard[id];
  delete s.c.fell[id];
  delete s.c.mend[id];
  if (s.c.berth[id]) s.c.berth[id].due = false;
  const w = s.c.worker[id];
  if (w) setIdle(w);
  const cb = s.c.combat[id];
  if (cb) {
    cb.target = 0;
    cb.amX = -1;
  }
}

/** Clear orders but leave a dug-in soldier behind its cover. */
function clearInPlace(s: GameState, id: EntityId): void {
  const dug = s.c.dug[id];
  clearOrders(s, id);
  if (dug >= 0) s.c.dug[id] = dug;
}

/** Slack (tiles) in which a dug-in soldier told to attack waits for the target rather than leave its cover. */
const HOLD_SLACK = 0.6;

function sendGroup(s: GameState, ids: EntityId[], x: number, y: number, formation?: boolean | Drill): void {
  if (typeof formation === 'object' && ids.length > 1) marchTo(s, ids, x, y, formation);
  else groupMove(s, ids, x, y, !!formation);
}

/** Apply one player command. Ignores orders for entities the player doesn't own. */
export function applyCommand(s: GameState, cmd: Command): void {
  // Routing units ignore orders until they rally; sheltering units until let out.
  const owned = cmd.ids.filter((id) => s.c.owner[id] === cmd.player && s.c.kind[id] !== undefined && !(s.c.vet[id]?.rout > 0) && s.c.inside[id] === undefined);
  const player = s.players[cmd.player];
  switch (cmd.type) {
    case 'move':
      for (const id of owned) {
        clearOrders(s, id);
        if (!airportOf(s, id)) delete s.c.base[id]; // away from its carrier for good (an airport keeps its bay)
      }
      sendGroup(s, owned, cmd.x, cmd.y, cmd.formation);
      // Moving units ignore enemies until they arrive.
      for (const id of owned) setPassive(s, id);
      break;
    case 'attack':
      if (s.c.kind[cmd.target] === undefined || s.c.owner[cmd.target] === cmd.player) break;
      for (const id of owned) {
        if (!s.c.combat[id] || KINDS[s.c.kind[id]].speed <= 0) continue;
        // From behind cover, shoot what is in reach; anything further off means getting up.
        if (canHit(s, id, cmd.target) && gap(s, id, cmd.target) <= rangeFor(s, id) + HOLD_SLACK) clearInPlace(s, id);
        else clearOrders(s, id);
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
    case 'scan': {
      const st = owned.find((id) => s.c.kind[id] === 'satstation' && (s.c.production[id]?.ready ?? 0) > 0);
      if (st === undefined || !inBounds(s.map, Math.floor(cmd.x), Math.floor(cmd.y))) break;
      s.c.production[st].ready--;
      s.scans.push({ player: cmd.player, x: cmd.x, y: cmd.y, until: s.tick + SCAN.seconds * SIM_HZ });
      break;
    }
    case 'survey':
      for (const id of owned) {
        if (s.c.kind[id] !== 'drone') continue;
        clearOrders(s, id);
        startSurvey(s, id);
      }
      break;
    case 'dive':
      for (const id of owned) if (s.c.sub[id]) s.c.sub[id].up = !cmd.down;
      break;
    case 'base':
      if (s.c.kind[cmd.target] === 'airfield') {
        for (const id of owned) {
          if (!assignBay(s, id, cmd.target)) continue;
          clearOrders(s, id);
          s.c.berth[id].due = true;
        }
        break;
      }
      if (s.c.kind[cmd.target] === undefined || !KINDS[s.c.kind[cmd.target]].deck || s.c.owner[cmd.target] !== cmd.player) break;
      for (const id of owned) {
        if (!KINDS[s.c.kind[id]].winged) continue;
        clearOrders(s, id);
        s.c.base[id] = cmd.target;
      }
      break;
    case 'attackMove': {
      const army = owned.filter((id) => s.c.combat[id] && KINDS[s.c.kind[id]].speed > 0);
      for (const id of army) clearOrders(s, id);
      sendGroup(s, army, cmd.x, cmd.y, cmd.formation);
      for (const id of army) {
        // After a fight on the way, those in a formation go on to their own places in it.
        const mv = s.c.mover[id];
        if (mv?.march !== undefined) orderAttackMove(s, id, mv.goalX, mv.goalY);
        else orderAttackMove(s, id, cmd.x, cmd.y);
      }
      break;
    }
    case 'guard': {
      const ward = cmd.target;
      if (ward && (s.c.kind[ward] === undefined || s.c.owner[ward] !== cmd.player)) break;
      if (!ward && !inBounds(s.map, Math.floor(cmd.x), Math.floor(cmd.y))) break;
      const guards = owned.filter((id) => id !== ward && canGuard(s, id));
      for (const id of guards) clearOrders(s, id);
      orderGuard(s, guards, ward, cmd.x, cmd.y);
      break;
    }
    case 'fell': {
      const engines = owned.filter((id) => canFell(s, id));
      for (const id of engines) clearOrders(s, id);
      orderFell(s, engines, cmd.x, cmd.y);
      break;
    }
    case 'mend':
      if (cmd.target && !isRepairShop(s, cmd.target, cmd.player)) break;
      for (const id of owned) {
        if (!canMend(s, id)) continue;
        const shop = cmd.target || bestShop(s, id);
        if (!shop || s.c.mend[id]?.shop === shop) continue;
        clearOrders(s, id);
        orderMend(s, id, shop);
        setPassive(s, id); // no stopping to fight on the way
      }
      break;
    case 'stop':
      for (const id of owned) clearInPlace(s, id);
      break;
    case 'dig': {
      // Those already behind cover stay as they are.
      const change = owned.filter((id) => (cmd.on ? !(s.c.dug[id] >= 0) && canDigIn(s, id) : s.c.dug[id] !== undefined));
      for (const id of change) clearOrders(s, id);
      if (cmd.on) digIn(s, change);
      break;
    }
    case 'gather': {
      const tx = Math.floor(cmd.x);
      const ty = Math.floor(cmd.y);
      if (!inBounds(s.map, tx, ty) || s.map.resource[idx(s.map, tx, ty)] === 0) break;
      // Workers take land resources, fishing boats the fish.
      for (const id of owned) if (canGather(s, id, s.map.resource[idx(s.map, tx, ty)])) orderGather(s, id, tx, ty);
      break;
    }
    case 'build': {
      const def = KINDS[cmd.kind];
      const workers = owned.filter((id) => s.c.kind[id] === 'worker');
      const cost = costOf(cmd.kind, player.faction);
      if (!def.buildable || !available(s, cmd.player, cmd.kind) || limitReached(s, cmd.player, cmd.kind) || !workers.length || !canPlace(s, cmd.kind, cmd.x, cmd.y) || !canAfford(player.resources, cost)) break;
      pay(player.resources, cost);
      const site = spawn(s, cmd.kind, cmd.player, cmd.x, cmd.y);
      s.c.construction[site] = 0;
      s.c.health[site] = 1;
      evictUnits(s, site);
      for (const id of workers) orderBuild(s, id, site);
      break;
    }
    case 'buildLine': {
      const def = KINDS[cmd.kind];
      const workers = owned.filter((id) => s.c.kind[id] === 'worker');
      if (!def.buildable || def.size !== 1 || !available(s, cmd.player, cmd.kind) || !workers.length) break;
      const cost = costOf(cmd.kind, player.faction);
      let first: EntityId = 0;
      for (const [x, y] of lineTiles(cmd.x0, cmd.y0, cmd.x1, cmd.y1).slice(0, MAX_LINE)) {
        if (!canPlace(s, cmd.kind, x, y) || !canAfford(player.resources, cost)) continue;
        pay(player.resources, cost);
        const site = spawn(s, cmd.kind, cmd.player, x, y);
        s.c.construction[site] = 0;
        s.c.health[site] = 1;
        evictUnits(s, site);
        if (!first) first = site;
      }
      // Builders start at the first segment and work along the line.
      if (first) for (const id of workers) orderBuild(s, id, first);
      break;
    }
    case 'relocate': {
      const id = owned[0];
      const [x, y] = [Math.floor(cmd.x), Math.floor(cmd.y)];
      if (id === undefined || moveSpotBlock(s, id, x, y)) break;
      relocate(s, id, x, y);
      evictUnits(s, id);
      break;
    }
    case 'garrison': {
      const b = cmd.target;
      const cap = s.c.kind[b] !== undefined ? defOf(s, b).garrison ?? 0 : 0;
      if (!cap || s.c.owner[b] !== cmd.player || s.c.construction[b] !== undefined) break;
      const ship = !KINDS[s.c.kind[b]].isBuilding;
      const boarding: EntityId[] = [];
      for (const id of owned) {
        if (id === b || !(ship ? canBoard(s, id) : canShelter(s, id))) continue;
        clearOrders(s, id);
        s.c.enter[id] = b;
        boarding.push(id);
      }
      // An idle transport sails in to the shore nearest its passengers.
      if (ship && boarding.length && !s.c.mover[b]) {
        const p = s.c.position[boarding[0]];
        groupMove(s, [b], p.x, p.y);
      }
      break;
    }
    case 'ungarrison':
      for (const id of cmd.ids) if (s.c.owner[id] === cmd.player && s.c.kind[id] !== undefined && KINDS[s.c.kind[id]].garrison) letOut(s, id);
      break;
    case 'putDown':
      putDown(s, cmd.ids, cmd.player); // broken troops too: it is no order for them to refuse
      break;
    case 'alarm': {
      if (!owned.some((id) => s.c.kind[id] === 'capital' && s.c.construction[id] === undefined)) break;
      if (!cmd.on) {
        if (!alarmOn(s, cmd.player)) break;
        allClear(s, cmd.player);
        say(s, -1, cmd.player, 'All clear! Everyone back to work.');
        break;
      }
      const workers = alarmWorkers(s, cmd.player);
      const going = assignShelter(s, cmd.player, workers);
      if (!going.length) break;
      for (const [id, b] of going) {
        const job = { ...s.c.worker[id] };
        clearOrders(s, id);
        s.c.recall[id] = job;
        s.c.enter[id] = b;
      }
      const left = workers.length - going.length;
      say(s, -1, cmd.player, `Alarm! ${going.length} running for shelter${left ? `, no room for ${left} (build towers for more)` : ''}.`);
      break;
    }
    case 'help': {
      // Workers on an own building: build it, repair it, or drop off what they carry.
      if (s.c.owner[cmd.target] !== cmd.player || s.c.kind[cmd.target] === undefined) break;
      const workers = owned.filter((id) => s.c.worker[id]);
      if (s.c.construction[cmd.target] !== undefined || needsRepair(s, cmd.target)) {
        for (const id of workers) orderBuild(s, id, cmd.target);
      } else if (KINDS[s.c.kind[cmd.target]].dropSite) {
        // Fishing boats unload only at docks.
        for (const id of workers) if (takes(s.c.kind[cmd.target], s.c.worker[id].carryKind) && (s.c.kind[id] !== 'fisher' || s.c.kind[cmd.target] === 'dock')) orderDropOff(s, id);
      }
      break;
    }
    case 'choose':
      choose(s, cmd.player, cmd.option);
      break;
    case 'decree':
      proclaim(s, cmd.player, cmd.decree);
      break;
    case 'trade': {
      const market = owned.find((id) => isMarket(s, id, cmd.player));
      if (market !== undefined) trade(s, cmd.player, market, cmd.give, cmd.get, cmd.amount);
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
        if (pr && hasRally(s.c.kind[id])) {
          pr.rallyX = cmd.x;
          pr.rallyY = cmd.y;
        }
      }
      break;
  }
}

/** Longest wall line one order can lay. */
const MAX_LINE = 40;

/** Tiles on a line between two tiles (8-connected; diagonal steps still block movement). */
export function lineTiles(x0: number, y0: number, x1: number, y1: number): Array<[number, number]> {
  x0 = Math.floor(x0);
  y0 = Math.floor(y0);
  x1 = Math.floor(x1);
  y1 = Math.floor(y1);
  const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0));
  const out: Array<[number, number]> = [];
  for (let k = 0; k <= n; k++) {
    const t = n ? k / n : 0;
    out.push([Math.round(x0 + (x1 - x0) * t), Math.round(y0 + (y1 - y0) * t)]);
  }
  return out;
}

/** Foot soldiers, workers, healers and heroes can shelter; machines, carts and riders can't. */
export function canShelter(s: GameState, id: EntityId): boolean {
  const role = defOf(s, id).role;
  return !KINDS[s.c.kind[id]].isBuilding && s.c.kind[id] !== 'saltcart' && (role === 'infantry' || role === 'archer' || role === 'civilian' || role === 'support');
}

/** Anyone who walks can board a transport (soldiers, riders, machines, workers); ships and aircraft can't. */
export function canBoard(s: GameState, id: EntityId): boolean {
  const d = KINDS[s.c.kind[id]];
  return !d.isBuilding && !d.naval && !d.flying && d.speed > 0;
}

export function commandSystem(s: GameState, cmds: Command[]): void {
  for (const cmd of cmds) applyCommand(s, cmd);
}

