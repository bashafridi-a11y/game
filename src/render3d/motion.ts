/**
 * How a unit on screen follows its unit in the simulation. The sim moves units in straight
 * 20 Hz steps and nudges crowded ones apart; drawn raw, that starts and stops dead, twitches,
 * and flips between standing and walking. `follow` gives the drawn unit a little weight: it eases
 * into and out of a march, soaks up nudges, and only walks when it is really going somewhere.
 * Pure (no three.js), so it is unit tested.
 */
export interface Motion {
  x: number;
  z: number;
  yaw: number;
  /** Drawn ground speed, tiles per second (smoothed). */
  speed: number;
  walking: boolean;
  /** Seconds it has been on a path (0 = none). */
  pathAge: number;
}

/**
 * Seconds for the drawn unit to close ~63 % of the distance to the sim's position. Tight on the
 * march, so an order shows at once; looser when standing, to ease the halt and soak up nudges.
 */
const FOLLOW = 0.006;
const SETTLE = 0.06;
/** Further than this is a teleport (unloading, eviction): jump. */
const SNAP = 1.2;
/** Without a path: pushed faster than this steps aside on its feet, and stands again below the second. */
const SHOVED = 0.7;
const SETTLED = 0.25;

export function makeMotion(x: number, z: number, yaw: number): Motion {
  return { x, z, yaw, speed: 0, walking: false, pathAge: 0 };
}

/** Move the drawn unit toward the sim position (x, z); `onPath` = it has somewhere to go. */
export function follow(m: Motion, x: number, z: number, onPath: boolean, dt: number): void {
  if (dt <= 0) return;
  const dx = x - m.x;
  const dz = z - m.z;
  if (Math.hypot(dx, dz) > SNAP) {
    m.x = x;
    m.z = z;
  } else {
    const k = 1 - Math.exp(-dt / (onPath ? FOLLOW : SETTLE));
    m.x += dx * k;
    m.z += dz * k;
    m.speed += ((Math.hypot(dx, dz) * k) / dt - m.speed) * (1 - Math.exp(-dt / 0.07));
  }
  m.pathAge = onPath ? m.pathAge + dt : 0;
  // On a path but held up in a crowd: stand rather than march on the spot.
  m.walking = onPath ? m.pathAge < 0.25 || m.speed > (m.walking ? 0.1 : 0.2) : m.speed > (m.walking ? SETTLED : SHOVED);
}

/** Turn toward `want` the short way round; `ease` is the time constant in seconds. */
export function turnTo(m: Motion, want: number, ease: number, dt: number): void {
  const d = Math.atan2(Math.sin(want - m.yaw), Math.cos(want - m.yaw));
  m.yaw += d * (1 - Math.exp(-dt / ease));
}

/** Where a unit on a path looks: its next waypoint, or the one after when it is about to round it. */
export function lookAhead(path: number[], x: number, z: number): [number, number] | null {
  for (let i = 0; i + 1 < path.length; i += 2) if (Math.hypot(path[i] - x, path[i + 1] - z) > 0.3) return [path[i], path[i + 1]];
  return null;
}
