import type { CommandQueue } from '../engine/commands';
import { ResourceKind, idx, inBounds } from '../engine/map';
import type { EntityId, GameState } from '../engine/state';
import type { SelectionController } from './selection';

/**
 * Context-sensitive right-click: workers gather resources and help build
 * their own construction sites; everyone else moves. (Attack orders join in
 * Step 5.) Returns true when the click was handled.
 */
export function installOrders(s: GameState, sel: SelectionController, cmds: CommandQueue, player: number): void {
  sel.rightClickHandler = (wx, wy, target) => {
    const own = sel.ownSelected().filter((id) => s.c.kind[id] && !s.c.construction[id] && s.c.position[id] && s.c.kind[id] !== 'capital');
    const workers = own.filter((id) => s.c.worker[id]);
    const others = own.filter((id) => !s.c.worker[id] && s.c.kind[id] !== 'house' && s.c.kind[id] !== 'storehouse' && s.c.kind[id] !== 'barracks');
    const moveOthers = () => others.length && cmds.push({ type: 'move', player, ids: others, x: wx, y: wy });

    if (target !== null && workers.length && s.c.owner[target] === player && s.c.construction[target] !== undefined) {
      cmds.push({ type: 'help', player, ids: workers, target });
      moveOthers();
      return true;
    }
    const tx = Math.floor(wx);
    const ty = Math.floor(wy);
    if (workers.length && inBounds(s.map, tx, ty) && s.map.resource[idx(s.map, tx, ty)] !== ResourceKind.None && target === null) {
      cmds.push({ type: 'gather', player, ids: workers, x: tx, y: ty });
      moveOthers();
      return true;
    }
    // Enemy under the cursor: attack it.
    if (target !== null && s.c.owner[target] !== player) {
      const fighters = own.filter((id) => s.c.combat[id] && s.c.position[id]);
      if (fighters.length) {
        cmds.push({ type: 'attack', player, ids: fighters, target });
        return true;
      }
    }
    return extraRightClick ? extraRightClick(wx, wy, target, own) : false;
  };
}

/** Hook for later steps (attack orders). */
export let extraRightClick: ((wx: number, wy: number, target: EntityId | null, own: EntityId[]) => boolean) | null = null;
export function setExtraRightClick(f: typeof extraRightClick): void {
  extraRightClick = f;
}
