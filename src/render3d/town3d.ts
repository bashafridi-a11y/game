import { Box3, Group, type Object3D, type Vector3 } from 'three';
import type { EntityKind } from '../entities/types';
import { drawAirport } from './airport3d';
import type { Team } from './catalog';
import { classicTown } from './townClassic';
import { earlyTown } from './townEarly';
import { TownKit } from './townKit';
import { modernTown, stationDish } from './townModern';
import { nationTown } from './townNations';
import { TOWN_STYLES } from './townStyle';

/**
 * The town: houses, stores, barracks, capitals, factories, airfields, silos
 * and docks, built in code for every era. Each design is built once per era,
 * team and variant; every building on the map shares its geometry.
 */
export interface TownModel {
  /** The part that rises during construction. */
  model: Object3D;
  scaffold: Object3D;
  height: number;
  /** Chimneys and hearths, in building space. */
  smoke: Vector3[];
  /** A dish that turns on its own (part of `model`). */
  dish?: Object3D;
}

export const TEAM_COLOR: Record<Team, string> = { blue: '#3f6fb0', red: '#b0402f' };
export const GLOW: Record<Team, string> = { blue: '#58c8ff', red: '#ff7a4a' };
/** How many different houses each era has. */
export const HOUSES = [3, 3, 3, 4, 3, 3, 3, 2];
const cache = new Map<string, TownModel | null>();

/** Draw a building into the kit; false when towns have no design for the kind. */
export function drawTown(k: TownKit, kind: EntityKind, era: number, v: number, team: Team): boolean {
  if (kind === 'airfield') return drawAirport(k, era);
  if (k.style && nationTown(k, kind, era, v, k.style)) return true;
  return era <= 2 ? earlyTown(k, kind, era, v) : era <= 4 ? classicTown(k, kind, era, v, team === 'blue') : modernTown(k, kind, era, v);
}

export function makeTown(kind: EntityKind, era: number, size: number, team: Team, variant: number, faction = ''): TownModel | null {
  const v = kind === 'house' ? variant % HOUSES[era] : 0;
  const key = `${kind}|${era}|${team}|${v}|${faction}`;
  let t = cache.get(key);
  if (t === undefined) {
    const k = new TownKit(TOWN_STYLES[faction]);
    if (!drawTown(k, kind, era, v, team)) t = null;
    else {
      const model = k.build(era, team, TEAM_COLOR[team], GLOW[team]);
      if (kind === 'satstation') {
        const d = new TownKit();
        const at = stationDish(d, era);
        const head = d.build(era, team, TEAM_COLOR[team], GLOW[team]);
        head.name = 'dish';
        head.position.copy(at);
        model.add(head);
      }
      const height = new Box3().setFromObject(model).max.y;
      t = { model, scaffold: scaffolding(size, Math.min(height, size * 0.75), era, team), height, smoke: k.smoke };
    }
    cache.set(key, t);
  }
  if (!t) return null;
  const model = t.model.clone();
  return { ...t, model, scaffold: t.scaffold.clone(), dish: model.getObjectByName('dish') };
}

/** Poles, planks and ladders round a building site. */
export function scaffolding(size: number, h: number, era: number, team: Team): Group {
  const k = new TownKit();
  const pole = era >= 6 ? 'iron' : 'log';
  const w = size / 2 - 0.08;
  const n = Math.max(2, Math.round(size / 0.55));
  const lifts = Math.max(1, Math.round(h / 0.5));
  for (const side of [0, 1]) for (let i = 0; i <= n; i++) {
    const u = -w + (i / n) * 2 * w;
    for (const o of [w, w - 0.2]) k.cyl(pole, side ? o : u, 0, side ? u : o, 0.014, 0.018, h + 0.16, 6);
  }
  for (let l = 1; l <= lifts; l++) {
    const y = (l / lifts) * h - 0.04;
    k.box('plank', 0, y, w - 0.1, 2 * w, 0.02, 0.18);
    k.box('plank', w - 0.1, y, 0, 0.18, 0.02, 2 * w);
    k.tube(pole, -w, y - 0.03, w, 2 * w, 0.011, 0.011);
    k.tube(pole, w, y - 0.03, -w, 2 * w, 0.011, 0.011, 0, -Math.PI / 2);
  }
  for (let i = 0; i < n; i += 2) {
    const u = -w + (i / n) * 2 * w;
    const d = (2 * w) / n;
    k.tube(pole, u, 0.02, w + 0.01, Math.hypot(d, h), 0.01, 0.01, Math.atan2(h, d));
    k.tube(pole, w + 0.01, 0.02, u, Math.hypot(d, h), 0.01, 0.01, Math.atan2(h, d), -Math.PI / 2);
  }
  return k.build(era, team, TEAM_COLOR[team]);
}
