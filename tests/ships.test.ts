import { Mesh, type BufferGeometry, type Object3D } from 'three';
import { describe, expect, it } from 'vitest';
import { KINDS, type EntityKind } from '../src/entities/types';
import type { Assets } from '../src/render3d/assets';
import { unitSpec } from '../src/render3d/catalog';
import { registerNavy } from '../src/render3d/navy3d';
import { waterline } from '../src/render3d/wake';

const SHIPS: EntityKind[] = ['fisher', 'warship', 'siegeship', 'transport'];

describe('ships', () => {
  const models = new Map<string, Object3D>();
  registerNavy({ register: (name: string, o: Object3D) => { models.set(name, o); } } as unknown as Assets);

  it('are all built from real numbers and sit in the water', () => {
    expect(models.size).toBeGreaterThanOrEqual(25);
    for (const [name, o] of models) {
      let n = 0;
      o.traverse((c) => {
        if (!(c instanceof Mesh)) return;
        const p = (c.geometry as BufferGeometry).attributes.position.array;
        for (let i = 0; i < p.length; i++) if (!Number.isFinite(p[i])) throw new Error(`bad vertex ${i} in ${name}`);
        n += p.length / 3;
      });
      expect(n, name).toBeGreaterThan(300);
      for (const v of Object.values(waterline(o))) if (typeof v === 'number') expect(Number.isFinite(v), name).toBe(true);
    }
  });

  it('have a model for every ship in every era', () => {
    for (const kind of SHIPS) for (let era = KINDS[kind].minEra ?? 0; era < 8; era++) {
      const { ride } = unitSpec(kind, era, 'ashen', 0) as { ride: string };
      expect(ride.startsWith('proc/') && models.has(ride), `${kind} era ${era}: ${ride}`).toBe(true);
    }
  });
});
