import type { CommandQueue } from '../engine/commands';
import { ResourceKind, idx, inBounds } from '../engine/map';
import type { EntityId, GameState } from '../engine/state';
import { takes } from '../engine/world';
import { canHit } from '../systems/combat';
import type { SelectionController } from './selection';
import { AIRPORT_KINDS } from '../entities/airport';
import { KINDS } from '../entities/types';
import { needsRepair } from '../systems/economy';
import { canMend, isRepairShop } from '../systems/mend';
import { planGarrison } from './garrison';

/**
 * Context-sensitive right-click (classic RTS rules): on an enemy, attack; on
 * a resource, workers gather; on an own building, workers build, repair or
 * drop off what they carry, soldiers garrison it if it takes them in and damaged machines go in
 * for repairs at a repair workshop; anywhere else, move. Returns true when handled.
 */
export function installOrders(s: GameState, sel: SelectionController, cmds: CommandQueue, player: number): void {
  sel.rightClickHandler = (wx, wy, target) => {
    let own = sel.ownSelected().filter((id) => s.c.kind[id] && !s.c.construction[id] && s.c.position[id] && s.c.kind[id] !== 'capital');
    // Damaged machines on an own repair workshop: in for repairs. The rest of the group carries on below.
    let sent = false;
    if (target !== null && isRepairShop(s, target, player)) {
      const worn = own.filter((id) => canMend(s, id));
      if (worn.length) {
        cmds.push({ type: 'mend', player, ids: worn, target });
        own = own.filter((id) => !worn.includes(id));
        sent = true;
        if (!own.length) return true;
      }
    }
    const workers = own.filter((id) => s.c.worker[id]);
    const others = own.filter((id) => !s.c.worker[id] && !KINDS[s.c.kind[id]].isBuilding);
    const moveOthers = () => others.length && cmds.push({ type: 'move', player, ids: others, x: wx, y: wy });
    /** As many as fit go inside; the other soldiers wait beside the building. */
    const garrison = (units: EntityId[]): boolean => {
      const plan = target !== null ? planGarrison(s, player, units, target) : null;
      if (!plan?.go.length) return false;
      const wait = plan.ship ? [] : others.filter((id) => !plan.go.includes(id));
      if (wait.length) cmds.push({ type: 'move', player, ids: wait, x: wx, y: wy });
      cmds.push({ type: 'garrison', player, ids: plan.go, target: target! });
      return true;
    };

    const ownBuilding = target !== null && s.c.owner[target] === player && KINDS[s.c.kind[target]].isBuilding;
    const canHelp = ownBuilding && (s.c.construction[target!] !== undefined || needsRepair(s, target!) || workers.some((id) => s.c.worker[id].carry > 0 && takes(s.c.kind[target!], s.c.worker[id].carryKind)));
    if (target !== null && workers.length && canHelp) {
      cmds.push({ type: 'help', player, ids: workers, target });
      if (!garrison(others)) moveOthers();
      return true;
    }
    const tx = Math.floor(wx);
    const ty = Math.floor(wy);
    if (workers.length && inBounds(s.map, tx, ty) && s.map.resource[idx(s.map, tx, ty)] !== ResourceKind.None && target === null) {
      cmds.push({ type: 'gather', player, ids: workers, x: tx, y: ty });
      moveOthers();
      return true;
    }
    // Own tower, castle or capital: shelter inside (workers only take cover in towers and castles; at the capital they drop off).
    // Own transport: board it.
    if (garrison(own)) return true;
    // Own carrier: aeroplanes make it their base.
    if (target !== null && s.c.owner[target] === player && KINDS[s.c.kind[target]]?.deck) {
      const planes = own.filter((id) => KINDS[s.c.kind[id]].winged);
      if (planes.length) {
        cmds.push({ type: 'base', player, ids: planes, target });
        return true;
      }
    }
    // Own airport: aircraft come home to it.
    if (ownBuilding && s.c.kind[target!] === 'airfield' && s.c.construction[target!] === undefined) {
      const planes = own.filter((id) => AIRPORT_KINDS.includes(s.c.kind[id]));
      if (planes.length) {
        cmds.push({ type: 'base', player, ids: planes, target: target! });
        return true;
      }
    }
    // Enemy under the cursor: attack it.
    if (target !== null && s.c.owner[target] !== player) {
      const fighters = own.filter((id) => s.c.combat[id] && s.c.position[id] && !(KINDS[s.c.kind[id]].seaOnly && !canHit(s, id, target)));
      if (fighters.length) {
        cmds.push({ type: 'attack', player, ids: fighters, target });
        return true;
      }
    }
    if (sent) {
      // (Left to the caller, a plain move would take the damaged ones along.)
      cmds.push({ type: 'move', player, ids: own, x: wx, y: wy });
      return true;
    }
    return extraRightClick ? extraRightClick(wx, wy, target, own) : false;
  };
}

/** Hook for later steps (attack orders). */
export let extraRightClick: ((wx: number, wy: number, target: EntityId | null, own: EntityId[]) => boolean) | null = null;
export function setExtraRightClick(f: typeof extraRightClick): void {
  extraRightClick = f;
}
