import { type Object3D, Quaternion, Vector3 } from 'three';

/**
 * Moving parts of guns and siege engines, found by name in a model built with craftKit.ts:
 * `turret` swings round to the target, `recoil` (or `recoil-short`) kicks back along its own Z,
 * `arm` is a throwing arm that swings over, `hang` a weight that stays upright under it, and
 * `load` the shot and ropes that are gone until the engine is wound again, `missile` a great
 * missile that is gone until the next one is loaded.
 */
export interface Action {
  hasTurret: boolean;
  /** Turn the turrets toward this heading, measured from the hull; null brings them back to rest. */
  aim(yaw: number | null, ms: number): void;
  fire(): void;
  update(ms: number): void;
}

/** How far a barrel has run back (0 to 1) this long after its shot: a hard kick, then a slow return. */
export function kickAt(ms: number): number {
  if (ms < 0 || ms > 700) return 0;
  return ms < 50 ? ms / 50 : (1 - (ms - 50) / 650) ** 2;
}

/** How far a throwing arm has swung (0 at rest, 1 against its stop) this long after release. */
export function swingAt(ms: number): number {
  if (ms < 0 || ms > 2300) return 0;
  if (ms < 160) return (ms / 160) ** 2;
  if (ms < 560) return 1 - 0.07 * Math.sin(((ms - 160) / 400) * Math.PI * 2) * (1 - (ms - 160) / 400);
  const t = (ms - 560) / 1740;
  return 1 - t * t * (3 - 2 * t);
}

/** A great missile is back on its launcher after this long (ms), just before the next can fly. */
const RELOAD = 5500;
const TURN = 0.0028; // radians per ms
const X = new Vector3(1, 0, 0);
const Y = new Vector3(0, 1, 0);
/** The same angle between -PI and PI. */
const near = (a: number): number => Math.atan2(Math.sin(a), Math.cos(a));

export function makeAction(root: Object3D): Action | null {
  const turrets: Array<{ o: Object3D; rest: number; yaw: number }> = [];
  const barrels: Array<{ o: Object3D; home: Vector3; back: Vector3 }> = [];
  const arms: Array<{ o: Object3D; home: Quaternion; far: number }> = [];
  const loads: Object3D[] = [];
  const missiles: Object3D[] = [];
  root.traverse((o) => {
    if (o.name === 'turret') {
      // An after turret rests looking astern.
      const rest = Math.abs(o.quaternion.y) > 1e-4 ? 2 * Math.atan2(o.quaternion.y, o.quaternion.w) : 0;
      turrets.push({ o, rest, yaw: rest });
    }
    else if (o.name.startsWith('recoil')) barrels.push({ o, home: o.position.clone(), back: new Vector3(0, 0, o.name === 'recoil' ? -0.32 : -0.1).applyQuaternion(o.quaternion) });
    else if (o.name.startsWith('arm')) arms.push({ o, home: o.quaternion.clone(), far: o.name === 'arm' ? 1.3 : 2.0 });
    else if (o.name === 'hang') arms.push({ o, home: o.quaternion.clone(), far: -2.0 });
    else if (o.name === 'load') loads.push(o);
    else if (o.name === 'missile') missiles.push(o);
  });
  if (!turrets.length && !barrels.length && !arms.length && !missiles.length) return null;
  const q = new Quaternion();
  let since = 1e9;
  return {
    hasTurret: turrets.length > 0,
    aim(want, ms) {
      for (const t of turrets) {
        // With several turrets the deckhouses are in the way: each keeps to its own arc.
        let to = want ?? t.rest;
        if (want !== null && turrets.length > 1) to = t.rest + Math.max(-2.3, Math.min(2.3, near(want - t.rest)));
        // Swing within that arc rather than through the deckhouse.
        const d = turrets.length > 1 ? near(to - t.rest) - near(t.yaw - t.rest) : near(to - t.yaw);
        t.yaw += Math.max(-TURN * ms, Math.min(TURN * ms, d * Math.min(1, ms / 90)));
        t.o.quaternion.setFromAxisAngle(Y, t.yaw);
      }
    },
    fire() {
      since = 0;
    },
    update(ms) {
      if (since > RELOAD + 500) return;
      since += ms;
      const k = kickAt(since);
      for (const b of barrels) b.o.position.copy(b.home).addScaledVector(b.back, k);
      const a = swingAt(since);
      for (const r of arms) r.o.quaternion.copy(r.home).multiply(q.setFromAxisAngle(X, r.far * a));
      for (const l of loads) l.visible = a < 0.02;
      for (const m of missiles) m.visible = since > RELOAD;
    },
  };
}
