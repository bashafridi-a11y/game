import { AdditiveBlending, ConeGeometry, CylinderGeometry, BoxGeometry, Group, Mesh, MeshBasicMaterial, MeshStandardMaterial, Vector3 } from 'three';
import type { GameState, Missile } from '../engine/state';
import { KINDS, flightAlt } from '../entities/types';
import { isSalvo, missileKey } from '../systems/missiles';
import type { Effects3D } from './effects3d';
import type { Trail } from './shotLooks';

/**
 * Missiles and torpedoes in flight (`GameState.missiles`): a finned missile
 * climbs out of its tube, arcs over and comes down on a trail of smoke; a
 * torpedo runs just below the surface, drawing a line of white water.
 */
interface Look {
  /** Length in tiles. */
  size: number;
  /** Height of the tube it leaves from, in tiles above the ground or water. */
  tube: number;
  /** Size of the explosion. */
  boom: number;
  /** Height of the arc against a full missile's (1), for the small rockets of a salvo. */
  arc?: number;
}
const LOOKS: Partial<Record<Missile['kind'], Look>> = {
  submarine: { size: 0.34, tube: 0, boom: 0.8 },
  missileship: { size: 0.5, tube: 0.55, boom: 1.1 },
  missiletruck: { size: 0.85, tube: 0.95, boom: 1.2 },
  missilesite: { size: 0.95, tube: 1.3, boom: 1.4 },
  salvotruck: { size: 0.3, tube: 0.65, boom: 0.35, arc: 0.4 },
  signature: { size: 0.24, tube: 0.55, boom: 0.3, arc: 0.55 },
  rocketpost: { size: 0.32, tube: 0.8, boom: 0.38, arc: 0.4 },
  rockettower: { size: 0.32, tube: 2.05, boom: 0.38, arc: 0.25 },
};
const PLAIN: Look = { size: 0.42, tube: 0.5, boom: 0.9 };

/** The jet of flame behind a missile, and behind the small rockets of a salvo (length and width in tiles). */
const JET: Trail = { len: 1.7, width: 0.34, color: '#ff7a1e', glow: 1, alpha: 1, parts: 4 };
const SMALL_JET: Trail = { len: 1.2, width: 0.2, color: '#ff8424', glow: 1, alpha: 1, parts: 3 };

const lookOf = (m: Missile): Look => LOOKS[m.kind] ?? PLAIN;

interface Shown {
  m: Missile;
  obj: Group;
  /** Distance since the last puff of trail. */
  puff: number;
  at: Vector3;
  /** Height above the ground of what it follows, for aircraft. */
  alt: number;
  visible: boolean;
}

const BODY = new MeshStandardMaterial({ color: '#d9dbd6', roughness: 0.4, metalness: 0.3 });
const NOSE = new MeshStandardMaterial({ color: '#9c3426', roughness: 0.5 });
const DARK = new MeshStandardMaterial({ color: '#23282d', roughness: 0.5, metalness: 0.5 });
const BURN = new MeshBasicMaterial({ color: '#ffb35a', blending: AdditiveBlending, transparent: true, depthWrite: false });

/** One missile, one tile long, nose toward +Z. */
function model(under: boolean): Group {
  const g = new Group();
  const add = (geo: ConstructorParameters<typeof Mesh>[0], mat: ConstructorParameters<typeof Mesh>[1], z: number, roll = 0) => {
    const m = new Mesh(geo, mat);
    m.position.z = z;
    m.rotation.z = roll;
    m.castShadow = !under;
    g.add(m);
  };
  const r = 0.085;
  add(new CylinderGeometry(r, r, 0.74, 12).rotateX(Math.PI / 2), under ? DARK : BODY, 0);
  add(new ConeGeometry(r, 0.24, 12).rotateX(Math.PI / 2), under ? DARK : NOSE, 0.48);
  for (const roll of [0, Math.PI / 2]) {
    add(new BoxGeometry(0.4, 0.014, 0.16), DARK, -0.32, roll + Math.PI / 4);
    if (!under) add(new BoxGeometry(0.28, 0.012, 0.1), DARK, 0.12, roll + Math.PI / 4);
  }
  if (!under) add(new ConeGeometry(0.075, 0.42, 10).rotateX(-Math.PI / 2), BURN, -0.56);
  return g;
}

/** Where a missile is, `u` of the way (0..1) through its flight. */
export function missileAt(m: Missile, u: number, h0: number, h1: number, out: Vector3): Vector3 {
  const under = !!KINDS[m.kind].missile?.under;
  // It leaves slowly, straight up, and gathers speed; a torpedo runs at one speed.
  const k = under ? u : Math.pow(u, 1.55);
  const peak = Math.min(4.2, 1.3 + 0.24 * Math.hypot(m.x - m.x0, m.y - m.y0)) * (lookOf(m).arc ?? 1);
  return out.set(m.x0 + (m.x - m.x0) * k, h0 + (h1 - h0) * k + (under ? 0 : Math.sin(Math.PI * Math.pow(u, 0.8)) * peak), m.y0 + (m.y - m.y0) * k);
}

export class Missiles3D {
  readonly root = new Group();
  private shown = new Map<string, Shown>();
  private next = new Vector3();

  update(s: GameState, alpha: number, dt: number, fx: Effects3D, groundAt: (x: number, y: number) => number, visible: (x: number, y: number) => boolean): void {
    const now = s.tick + alpha;
    const live = new Set<string>();
    for (const m of s.missiles) {
      if (m.start > now) continue;
      const key = missileKey(m);
      live.add(key);
      const under = !!KINDS[m.kind].missile?.under;
      const small = isSalvo(m);
      const look = lookOf(m);
      const water = !!KINDS[m.kind].naval;
      const h0 = under ? -0.03 : (water ? 0 : groundAt(m.x0, m.y0)) + look.tube;
      const foe = s.c.kind[m.target];
      const alt = foe && KINDS[foe].flying ? flightAlt(foe) : (this.shown.get(key)?.alt ?? 0);
      const h1 = under ? -0.03 : groundAt(m.x, m.y) + 0.15 + alt;
      const u = Math.min(1, (now - m.start) / Math.max(1, m.impact - m.start));
      let e = this.shown.get(key);
      if (!e) {
        e = { m, obj: model(under), puff: 0, at: new Vector3(), alt: 0, visible: false };
        e.obj.scale.setScalar(look.size);
        missileAt(m, u, h0, h1, e.at);
        this.root.add(e.obj);
        this.shown.set(key, e);
        if (visible(m.x0, m.y0)) {
          if (under) fx.emit('steam', m.x0, 0.05, m.y0, 4, 0.5);
          else {
            // The jet blows back out of the tube as it leaves.
            fx.gunfire(m.x0, h0, m.y0, m.x0 - m.x, m.y0 - m.y, small ? 1.1 : 2.2, small ? 4 : 12);
            if (!small) {
              fx.sparks(m.x0, h0, m.y0, 10, 0.7);
              fx.light(m.x0, h0 + 0.3, m.y0, 0.3, 10);
            }
          }
        }
      }
      e.m = { ...m };
      e.alt = alt;
      const p = missileAt(m, u, h0, h1, new Vector3());
      missileAt(m, Math.min(1, u + 0.02), h0, h1, this.next);
      e.obj.position.copy(p);
      if (this.next.distanceToSquared(p) > 1e-8) e.obj.lookAt(this.next);
      e.visible = e.obj.visible = visible(p.x, p.z);
      if (!under && e.visible) {
        const jet = small ? SMALL_JET : JET;
        const back = jet.len / Math.max(1, Math.hypot(m.x - m.x0, m.y - m.y0));
        fx.trail(jet, (k, out) => missileAt(m, Math.max(0, u - k * back), h0, h1, out));
      }
      e.puff += p.distanceTo(e.at);
      // A trail every so many tiles, however fast the frames come.
      const gap = under ? 0.12 : small ? 0.15 : 0.12;
      const from = e.at.clone();
      const len = Math.max(1e-6, p.distanceTo(from));
      for (let d = gap - (e.puff - len); d <= len && e.visible; d += gap) {
        const t = Math.max(0, d / len);
        const [x, y, z] = [from.x + (p.x - from.x) * t, from.y + (p.y - from.y) * t, from.z + (p.z - from.z) * t];
        if (under) fx.emit('steam', x, 0.05, z, 1, 0.3);
        else {
          fx.emit('gunsmoke', x, y, z, 1, small ? 0.5 : 0.85);
          if (dt > 0) fx.emit('fire', x, y, z, 1, small ? 0.4 : 0.8);
        }
      }
      e.puff %= gap;
      e.at.copy(p);
    }
    for (const [key, e] of this.shown) {
      if (live.has(key)) continue;
      this.shown.delete(key);
      this.root.remove(e.obj);
      const { m } = e;
      if (m.impact > now + 1 || !visible(m.x, m.y)) continue; // a loaded save, or it fell unseen
      if (KINDS[m.kind].missile?.under) {
        // A column of white water, then the blast.
        for (let k = 0; k < 5; k++) fx.emit('steam', m.x, 0.1 + k * 0.22, m.y, 5, 1.1 - k * 0.12);
        fx.explode(m.x, m.y, lookOf(m).boom * 0.6, 0.1, true);
      } else if (e.alt) {
        // An air burst: a flash, a dark puff and a few hot splinters.
        fx.emit('flash', e.at.x, e.at.y, e.at.z, 1, 0.5);
        fx.sparks(e.at.x, e.at.y, e.at.z, 8, 0.7);
        fx.emit('blacksmoke', e.at.x, e.at.y, e.at.z, 2, 0.4);
      } else fx.explode(m.x, m.y, lookOf(m).boom, groundAt(m.x, m.y), !!s.c.kind[m.target] && !!KINDS[s.c.kind[m.target]].naval);
    }
  }
}
