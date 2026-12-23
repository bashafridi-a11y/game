import { Mesh, type BufferGeometry, type Object3D } from 'three';
import { describe, expect, it } from 'vitest';
import { FACTIONS } from '../src/entities/factions';
import { KINDS, type EntityKind } from '../src/entities/types';
import { registerAir } from '../src/render3d/air3d';
import { kickAt, makeAction, swingAt } from '../src/render3d/action';
import { registerArms, towerGun } from '../src/render3d/arms3d';
import type { Assets } from '../src/render3d/assets';
import { unitSpec } from '../src/render3d/catalog';
import { registerEngines } from '../src/render3d/engines3d';
import { registerLaunchers } from '../src/render3d/launchers3d';
import { hasTrim, makeTrim } from '../src/render3d/trims3d';
import { registerVehicles } from '../src/render3d/vehicles3d';

const MACHINES: EntityKind[] = ['siege', 'tank', 'flaktrack', 'salvotruck', 'missiletruck', 'fighter', 'bomber', 'aircraft', 'cavalry', 'signature'];

/** Every vertex must be a real number: one bad ring or angle would make the whole craft vanish. */
function sound(o: Object3D): number {
  let n = 0;
  o.traverse((c) => {
    if (!(c instanceof Mesh)) return;
    const p = (c.geometry as BufferGeometry).attributes.position.array;
    for (let i = 0; i < p.length; i++) if (!Number.isFinite(p[i])) throw new Error(`bad vertex ${i} in ${c.name}`);
    n += p.length / 3;
  });
  return n;
}

describe('aircraft, guns and vehicles', () => {
  const models = new Map<string, Object3D>();
  const assets = { register: (name: string, o: Object3D) => { models.set(name, o); } } as unknown as Assets;
  registerAir(assets);
  registerArms(assets);
  registerVehicles(assets);
  registerLaunchers(assets);
  registerEngines(assets);

  for (const kind of MACHINES) {
    it(`has a sound model of the ${kind} in every era, with parts for each upgrade and rank`, () => {
      for (let era = KINDS[kind].minEra ?? 0; era < 8; era++) {
      for (const f of kind === 'signature' ? FACTIONS.map((x) => x.id) : ['ashen']) {
        const { ride } = unitSpec(kind, era, f, 0) as { ride: string };
        if (!ride.startsWith('proc/')) {
          expect(kind, `${ride} is ridden, not built`).toBe('cavalry');
          continue;
        }
        expect(sound(models.get(ride)!), ride).toBeGreaterThan(300);
        expect(hasTrim(ride), ride).toBe(true);
        const parts = (gear: number, rank: number) => (['hull', 'turret', 'recoil'] as const).reduce((n, p) => {
          const g = makeTrim(ride, p, gear, rank, '#3f6fb0');
          return g ? n + sound(g) : n;
        }, 0);
        const sizes = [[1, 0], [2, 0], [3, 0], [3, 1], [3, 2], [3, 3]].map(([gear, rank]) => parts(gear, rank));
        for (let i = 1; i < sizes.length; i++) expect(sizes[i], `${ride} step ${i}`).toBeGreaterThan(sizes[i - 1]);
      }
      }
    });
  }

  it('arms every tower at every level', () => {
    for (const [kind, first, last] of [['flak', 5, 7], ['bombard', 3, 5], ['castle', 3, 7], ['salvo', 6, 7], ['missile', 6, 7]] as const) {
      for (let era = first; era <= last; era++) for (let level = 1; level <= 3; level++) {
        const gun = towerGun(kind, era, level, '#3f6fb0');
        if (gun) expect(sound((gun as unknown as { root?: Object3D }).root ?? (gun as unknown as Object3D)), `${kind} ${era}`).toBeGreaterThan(100);
      }
    }
  });

  it('turns turrets the short way and settles on the target', () => {
    const tank = models.get('proc/mediumtank')!;
    const act = makeAction(tank)!;
    expect(act.hasTurret).toBe(true);
    for (let i = 0; i < 200; i++) act.aim(-3, 16);
    const q = tank.getObjectByName('turret')!.quaternion;
    expect(2 * Math.atan2(q.y, q.w)).toBeCloseTo(-3, 2);
  });

  it('kicks barrels back and swings throwing arms, then brings both home', () => {
    for (const name of ['proc/howitzer', 'proc/catapult', 'proc/trebuchet']) {
      const m = models.get(name)!;
      const part = m.getObjectByName(name === 'proc/howitzer' ? 'recoil' : name === 'proc/catapult' ? 'arm' : 'arm-long')!;
      const [p, q] = [part.position.clone(), part.quaternion.clone()];
      const act = makeAction(m)!;
      act.fire();
      act.update(80);
      act.update(80);
      expect(part.position.distanceTo(p) + part.quaternion.angleTo(q)).toBeGreaterThan(0.05);
      for (let i = 0; i < 200; i++) act.update(16);
      expect(part.position.distanceTo(p) + part.quaternion.angleTo(q)).toBeLessThan(1e-3);
    }
    expect(kickAt(-1) + swingAt(-1) + kickAt(5000) + swingAt(5000)).toBe(0);
  });
});
