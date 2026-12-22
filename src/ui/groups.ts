import type { EntityId, GameState } from '../engine/state';
import type { Camera } from '../render/camera';
import { KINDS } from '../entities/types';
import { isCmd, type SelectionController } from './selection';
import { isTyping } from './input';
import { isKey } from './settings';

/**
 * Control groups (UI state only): Cmd/Ctrl + 1..9 assigns the selection,
 * Shift + number adds to the group, the number selects it, and a quick
 * second press centres the camera on it. Also the idle-worker and
 * all-military hotkeys.
 */
export class ControlGroups {
  readonly groups = new Map<number, Set<EntityId>>();
  private lastPress = { n: -1, t: 0 };
  /** Set while a modal is open. */
  blocked = () => false;

  constructor(private s: GameState, private sel: SelectionController, private cam: Camera, private player: number) {
    window.addEventListener('keydown', (e) => {
      if (isTyping(e) || this.blocked()) return;
      if (isKey(e, 'idleWorker')) {
        this.nextIdle();
        e.preventDefault();
        return;
      }
      if (isKey(e, 'allArmy')) {
        this.sel.selectArmy();
        e.preventDefault();
        return;
      }
      const n = digit(e);
      if (n === null) return;
      // Cmd on a Mac (Ctrl also works there), Ctrl elsewhere.
      if (isCmd(e) || e.ctrlKey) {
        e.preventDefault();
        this.assign(n, this.sel.ownSelected());
      } else if (e.shiftKey) {
        e.preventDefault();
        this.add(n, this.sel.ownSelected());
      } else if (!e.altKey && !e.ctrlKey && !e.metaKey) {
        e.preventDefault();
        const now = performance.now();
        const again = this.lastPress.n === n && now - this.lastPress.t < 400;
        this.lastPress = { n, t: now };
        this.select(n);
        if (again) this.centreOn([...this.sel.selected]);
      }
    });
  }

  /** Select the next idle worker and bring it into view. */
  nextIdle(): void {
    const id = this.sel.nextIdleWorker();
    if (id !== null) this.centreOn([id]);
  }

  assign(n: number, ids: EntityId[]): void {
    // A unit belongs to one group at a time.
    for (const g of this.groups.values()) for (const id of ids) g.delete(id);
    this.groups.set(n, new Set(ids));
  }

  add(n: number, ids: EntityId[]): void {
    for (const [k, g] of this.groups) if (k !== n) for (const id of ids) g.delete(id);
    const g = this.groups.get(n) ?? new Set<EntityId>();
    for (const id of ids) g.add(id);
    this.groups.set(n, g);
  }

  select(n: number): void {
    const g = this.groups.get(n);
    if (!g) return;
    this.prune();
    this.sel.selected.clear();
    for (const id of g) this.sel.selected.add(id);
  }

  /** Group number of a unit (0 = none), for the badge over it. */
  groupOf(id: EntityId): number {
    for (const [n, g] of this.groups) if (g.has(id)) return n;
    return 0;
  }

  prune(): void {
    for (const g of this.groups.values()) for (const id of g) if (this.s.c.kind[id] === undefined || this.s.c.owner[id] !== this.player) g.delete(id);
  }

  centreOn(ids: EntityId[]): void {
    const live = ids.filter((id) => this.s.c.position[id]);
    if (!live.length) return;
    let x = 0;
    let y = 0;
    for (const id of live) {
      const p = this.s.c.position[id];
      const half = KINDS[this.s.c.kind[id]].isBuilding ? KINDS[this.s.c.kind[id]].size / 2 : 0;
      x += p.x + half;
      y += p.y + half;
    }
    this.cam.centerOnTile(x / live.length, y / live.length);
  }
}

/** 1..9 from the top row or numpad (uses e.code so Shift+1 still reads as 1). */
export function digit(e: { code?: string; key: string }): number | null {
  const m = /^(?:Digit|Numpad)([1-9])$/.exec(e.code ?? '') ?? /^([1-9])$/.exec(e.key);
  return m ? Number(m[1]) : null;
}

