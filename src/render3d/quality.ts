/**
 * Keeps the frame rate up by trading picture resolution, the one cost that grows with the size of
 * the window. When frames run late the world is drawn at fewer pixels and scaled up; it climbs
 * back when there is time to spare. Text, health bars and the HUD are always at full resolution.
 * Pure, so it is unit tested.
 */
export interface Quality {
  /** Index into STEPS. */
  step: number;
  /** Frame times being gathered, ms. */
  frames: number[];
  /** Seconds before a sharper step may be tried; doubles each time one proves too much. */
  patience: number;
  /** Seconds at the current step. */
  held: number;
  /** The last change was a step up (so an immediate drop means it was too much). */
  climbed: boolean;
  /** Frame time at full resolution, when it was found too slow. */
  full: number;
  /** Seconds left before resolution is tried again, after it turned out not to be what slows the game. */
  rest: number;
}

/** Share of the full resolution, per side. */
export const STEPS = [1, 0.85, 0.72, 0.6, 0.5];
const WINDOW = 45;
/** Below about 50 frames a second: too slow. */
const LATE = 20;
/** Within 60 Hz pace. */
const EASY = 17.5;
const FIRST_PATIENCE = 12;

export function makeQuality(): Quality {
  return { step: 0, frames: [], patience: FIRST_PATIENCE, held: 0, climbed: false, full: 0, rest: 0 };
}

/** Record one frame interval. Returns true when the resolution step changed. */
export function pace(q: Quality, dtMs: number): boolean {
  if (dtMs <= 0 || dtMs >= 200) return false; // a stall (loading, hidden window) says nothing about drawing speed
  q.held += dtMs / 1000;
  q.frames.push(dtMs);
  if (q.frames.length < WINDOW) return false;
  const mid = [...q.frames].sort((a, b) => a - b)[WINDOW >> 1];
  q.frames.length = 0;
  q.rest = Math.max(0, q.rest - (mid * WINDOW) / 1000);
  if (mid > LATE && q.step === STEPS.length - 1 && mid > q.full * 0.9) {
    // Fewer pixels bought nothing: something else is slow, so give the sharp picture back.
    q.step = 0;
    q.rest = 120;
    q.held = 0;
    return true;
  }
  if (q.rest > 0) return false;
  if (mid > LATE && q.step < STEPS.length - 1) {
    if (q.step === 0) q.full = mid;
    if (q.climbed && q.held < 6) q.patience = Math.min(300, q.patience * 2);
    q.step = Math.min(STEPS.length - 1, q.step + (mid > 32 ? 2 : 1));
    q.climbed = false;
    q.held = 0;
    return true;
  }
  if (mid < EASY && q.step > 0 && q.held > q.patience) {
    q.step--;
    q.climbed = true;
    q.held = 0;
    return true;
  }
  return false;
}
