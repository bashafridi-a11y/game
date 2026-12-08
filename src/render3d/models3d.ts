import { AnimationMixer, Color, Group, LoopOnce, Mesh, type AnimationAction, type AnimationClip, type Material, type Object3D } from 'three';
import type { EntityKind } from '../entities/types';
import type { Assets } from './assets';
import { TOOL_MODEL, buildingSpec, clipFor, unitSpec, type Team } from './catalog';
import type { Anim3, Tool3 } from './units3d';

/**
 * Scene objects built from the model packs: animated units (KayKit characters
 * on a shared skeleton, mounts and vehicles) and buildings with team banners.
 */
const FACE_Z = Math.PI / 2;

function tintCopy(root: Object3D, color: string, amount: number): void {
  if (amount <= 0) return;
  const team = new Color(color);
  root.traverse((o) => {
    const mesh = o as Mesh;
    if (!mesh.isMesh) return;
    const mats = (Array.isArray(mesh.material) ? mesh.material : [mesh.material]).map((m) => {
      const c = m.clone() as Material & { color?: Color };
      if (c.color) {
        // Tint the larger, lighter body panels; leave dark details (tracks, glass) alone.
        const l = c.color.r + c.color.g + c.color.b;
        if (l > 0.25) c.color.lerp(team, amount);
      }
      return c;
    });
    mesh.material = Array.isArray(mesh.material) ? mats : mats[0];
  });
}

export interface ModelUnit {
  root: Group;
  body: Group;
  height: number;
  update: (anim: Anim3, dt: number, tool: Tool3) => void;
  die: () => void;
}

export function makeModelUnit(assets: Assets, kind: EntityKind, era: number, faction: string, color: string): ModelUnit | null {
  const spec = unitSpec(kind, era, faction);
  const root = new Group();
  const body = new Group();
  root.add(body);
  let height = 0.8;
  let rideTop = 0;
  let rideMixer: AnimationMixer | null = null;
  let rideActions: Record<string, AnimationAction> = {};
  let rideCur = '';
  const hover = spec.hover ?? 0;
  if (spec.ride) {
    const v = assets.fitted(spec.ride, { length: spec.rideLen ?? 1 }, spec.rideYaw ?? 0);
    if (!v) return null;
    tintCopy(v, color, spec.tint ?? 0);
    v.position.y = hover;
    body.add(v);
    const b = assets.box(spec.ride)!;
    const k = (spec.rideLen ?? 1) / Math.max(b.size.x, b.size.z);
    rideTop = b.size.y * k;
    height = hover + rideTop;
    const clips = assets.gltf(spec.ride)!.animations;
    if (clips.length) {
      rideMixer = new AnimationMixer(v);
      const find = (re: RegExp) => clips.find((c) => re.test(c.name));
      const entries: Array<[string, AnimationClip | undefined]> = [
        ['idle', find(/\|Idle$/)],
        ['walk', find(/\|Walk$|Tank_Forward/)],
        ['run', find(/Gallop$|Tank_Forward/)],
        ['attack', find(/Attack_Kick|Tank_Forward/)],
      ];
      rideActions = Object.fromEntries(entries.filter(([, c]) => c).map(([n, c]) => [n, rideMixer!.clipAction(c!)]));
    }
  }

  let mixer: AnimationMixer | null = null;
  const actions = new Map<string, AnimationAction>();
  let current: AnimationAction | null = null;
  const tools: Partial<Record<Tool3, Object3D>> = {};
  let shownTool: Tool3 = 'none';
  if (spec.char) {
    const c = assets.instance('chars/' + spec.char);
    if (!c) return null;
    c.scale.setScalar(spec.scale);
    c.rotation.y = FACE_Z;
    if (spec.ride) {
      c.position.y = rideTop * (spec.seat ?? 0.55) - 0.12;
      c.position.x = -0.02;
    }
    body.add(c);
    const hold = (slot: string, model?: string) => {
      if (!model) return null;
      const bone = c.getObjectByName(slot);
      const item = assets.instance(model);
      if (bone && item) bone.add(item);
      return item;
    };
    hold('handslotr', spec.right);
    hold('handslotl', spec.left);
    if (kind === 'worker') {
      for (const [t, model] of Object.entries(TOOL_MODEL)) {
        const item = hold(t === 'basket' ? 'handslotl' : 'handslotr', model);
        if (item) {
          item.visible = false;
          tools[t as Tool3] = item;
        }
      }
    }
    mixer = new AnimationMixer(c);
    height = Math.max(height, (spec.ride ? c.position.y : 0) + 2.3 * spec.scale);
  }

  const play = (name: string, once = false) => {
    if (!mixer) return;
    let a = actions.get(name);
    if (!a) {
      const clip = assets.clips.get(name);
      if (!clip) return;
      a = mixer.clipAction(clip);
      if (once) {
        a.setLoop(LoopOnce, 1);
        a.clampWhenFinished = true;
      }
      actions.set(name, a);
    }
    if (a === current) return;
    a.reset().play();
    if (current) a.crossFadeFrom(current, 0.18, false);
    current = a;
  };
  const playRide = (name: string) => {
    const a = rideActions[name] ?? rideActions.idle;
    if (!a || name === rideCur) return;
    a.reset().play();
    const prev = rideActions[rideCur];
    if (prev) a.crossFadeFrom(prev, 0.2, false);
    rideCur = name;
  };
  let dead = false;
  // Random phase so crowds do not move in lockstep.
  const offset = Math.random() * 2;
  let first = true;

  return {
    root,
    body,
    height,
    update(anim, dt, tool) {
      const s = dt / 1000;
      if (!dead) {
        if (kind === 'worker' && tool !== shownTool) {
          if (tools[shownTool]) tools[shownTool]!.visible = false;
          if (tools[tool]) tools[tool]!.visible = true;
          shownTool = tool;
        }
        if (spec.char) play(spec.ride ? (anim === 'attack' ? clipFor('attack', spec.grip, tool) : clipFor('ride', spec.grip, tool)) : clipFor(anim, spec.grip, tool));
        if (rideMixer) playRide(anim === 'walk' ? (kind === 'cavalry' || spec.ride?.includes('Horse') ? 'run' : 'walk') : anim === 'attack' && spec.ride?.includes('Tank') ? 'idle' : anim === 'attack' ? 'attack' : 'idle');
        if (hover) body.position.y = Math.sin(performance.now() / 450 + offset * 3) * 0.04;
      }
      if (first && mixer) {
        mixer.update(offset);
        first = false;
      }
      mixer?.update(s);
      rideMixer?.update(s);
    },
    die() {
      dead = true;
      if (spec.char && !spec.ride) play(clipFor('death', spec.grip, 'none'), true);
    },
  };
}

export interface ModelBuilding {
  root: Group;
  /** The part that rises during construction. */
  model: Object3D;
  scaffold: Object3D | null;
  height: number;
}

export function makeModelBuilding(assets: Assets, kind: EntityKind, era: number, size: number, team: Team, variant: number): ModelBuilding | null {
  const spec = buildingSpec(kind, era, team, variant);
  const model = assets.fitted(spec.model, { footprint: size * spec.fill }, spec.yaw ?? 0);
  if (!model) return null;
  const root = new Group();
  const rise = new Group();
  rise.add(model);
  root.add(rise);
  const b = assets.box(spec.model)!;
  const height = (b.size.y * size * spec.fill) / Math.max(b.size.x, b.size.z);
  if (spec.flag) {
    const f = assets.fitted(`hex/flag_${team}`, { height: Math.min(1.1, 0.45 + size * 0.2) });
    if (f) {
      f.position.set(size * 0.44, 0, -size * 0.44);
      rise.add(f);
    }
  }
  for (const [name, x, z, s] of spec.props ?? []) {
    const p = assets.fitted(name, { footprint: s });
    if (p) {
      p.position.set(x * size, 0, z * size);
      rise.add(p);
    }
  }
  const scaffold = kind === 'farm' ? null : assets.fitted('hex/scaffolding', { footprint: size * 0.95 });
  if (scaffold) {
    scaffold.visible = false;
    root.add(scaffold);
  }
  return { root, model: rise, scaffold, height };
}

export function makeRubble(assets: Assets, size: number): Object3D | null {
  return assets.fitted('hex/destroyed', { footprint: size * 0.9 });
}
