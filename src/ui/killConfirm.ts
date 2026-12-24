import type { EntityId } from '../engine/state';

/** How long the question stands before the button forgets it was pressed. */
export const KILL_CONFIRM_MS = 4000;

/** Killing one's own units takes two presses for the same units, so a slip of the finger costs nobody. */
export class KillConfirm {
  private key = '';
  private until = 0;

  /** Waiting for the second press for exactly these units? */
  asked(ids: EntityId[], now: number): boolean {
    if (this.key !== ids.join()) this.key = ''; // another selection: start over
    return this.key !== '' && now < this.until;
  }

  /** A press: true when it is the second one. */
  press(ids: EntityId[], now: number): boolean {
    const go = this.asked(ids, now);
    this.key = go ? '' : ids.join();
    this.until = now + KILL_CONFIRM_MS;
    return go;
  }
}
