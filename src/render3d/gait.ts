import type { Object3D, Quaternion } from 'three';

/**
 * Matches a rig's stride to the ground it covers, so feet plant instead of skating. Every sculpted
 * rig has one 1-second walk clip whose feet cover about 0.45 tiles a second (measured), a third of
 * marching speed. Going faster takes quicker steps and longer ones: `gaitFor` splits
 * the difference, and `makeGait` lengthens the stride by swinging the thighs further than the clip does.
 */
export interface Gait {
  /** Clip playback rate. */
  rate: number;
  /** How far the legs swing, relative to the clip. */
  reach: number;
}

const STRIDE_FOOT = 0.45;
const STRIDE_HORSE = 1.15;
const MAX_REACH = 1.7;

/** Stride for a ground speed (tiles per second). A horse only quickens: its clip is already a gallop. */
export function gaitFor(speed: number, mounted: boolean): Gait {
  if (mounted) return { rate: Math.min(2, Math.max(0.6, speed / STRIDE_HORSE)), reach: 1 };
  const k = Math.max(0.5, speed / STRIDE_FOOT);
  const reach = Math.min(MAX_REACH, Math.max(1, Math.sqrt(k)));
  return { rate: Math.min(2.4, k / reach), reach };
}

export interface GaitRig {
  /** Call before the mixer: it skips tracks that did not change, so hand back what it last wrote. */
  before: () => void;
  /** Call after the mixer: stretch the stride by `reach`. */
  after: (reach: number, dt: number) => void;
}

/** Null for rigs without human legs of their own (horses with riders, machines). */
export function makeGait(inst: Object3D): GaitRig | null {
  if (inst.getObjectByName('mount_fore_upperL')) return null;
  const legs: Array<{ b: Object3D; rest: Quaternion; raw: Quaternion; share: number }> = [];
  for (const [name, share] of [['thighL', 1], ['thighR', 1], ['shinL', 0.45], ['shinR', 0.45]] as const) {
    const b = inst.getObjectByName(name) ?? inst.getObjectByName(`woman_${name}`);
    if (b) legs.push({ b, rest: b.quaternion.clone(), raw: b.quaternion.clone(), share });
  }
  if (legs.length < 4) return null;
  let now = 1;
  return {
    before() {
      for (const l of legs) l.b.quaternion.copy(l.raw);
    },
    after(reach, dt) {
      now += (reach - now) * (1 - Math.exp(-dt / 0.08));
      for (const l of legs) {
        l.raw.copy(l.b.quaternion);
        const k = 1 + (now - 1) * l.share;
        // Past 1, slerp swings on beyond the clip's pose.
        if (k > 1.001) l.b.quaternion.copy(l.rest).slerp(l.raw, k);
      }
    },
  };
}
