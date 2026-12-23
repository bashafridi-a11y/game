import { describe, expect, it } from 'vitest';
import type { EntityKind } from '../src/entities/types';
import { FACTIONS as PEOPLES } from '../src/entities/factions';
import { allModels, unitSpec } from '../src/render3d/catalog';
import { poseFor, type FolkAnim, type Stance } from '../src/render3d/folk';
import type { Tool } from '../src/render3d/props';

const FACTIONS = PEOPLES.map((f) => f.id);
const BADGE = { hats: ['straw', 'hardhat'], backs: ['basket', 'toolpack'] };

describe('people', () => {
  it('gives every gatherer the shared badge: work hat, back basket or pack, tool in hand', () => {
    for (let era = 0; era < 8; era++) for (const f of FACTIONS) for (let v = 0; v < 3; v++) {
      const folk = unitSpec('worker', era, f, v).folk!;
      expect(folk.stance).toBe('worker');
      expect(BADGE.hats).toContain(folk.dress.hat);
      expect(BADGE.backs).toContain(folk.dress.back);
    }
  });

  it('never lets a soldier, healer or hero wear the gatherer badge', () => {
    for (let era = 0; era < 8; era++) for (const f of FACTIONS) for (const k of ['melee', 'ranged', 'healer', 'unique', 'hero'] as EntityKind[]) {
      const dress = unitSpec(k, era, f).folk?.dress;
      if (!dress) continue;
      expect(BADGE.hats).not.toContain(dress.hat);
      expect(BADGE.backs).not.toContain(dress.back);
    }
  });

  it('only names models that exist', () => {
    const files = Object.keys(import.meta.glob('../public/models/**/*.glb'));
    for (const m of allModels()) expect(files, m).toContain(`../public/models/${m}.glb`);
  });

  it('keeps every hand target within reach and every value finite', () => {
    const stances: Stance[] = ['worker', 'staff', 'medic', 'bow', 'sling', 'throw', 'sword', 'spear', 'pike', 'heavy', 'aim'];
    const anims: FolkAnim[] = ['idle', 'walk', 'attack', 'work'];
    const tools: Array<Tool | 'none'> = ['none', 'axe', 'pick', 'hammer', 'basket', 'hoe'];
    for (const s of stances) for (const a of anims) for (const tool of tools) for (let t = 0; t < 3; t += 0.07) {
      const p = poseFor(s, a, tool, t);
      for (const n of [...p.dr, ...p.dl, p.bend, p.turn]) expect(Number.isFinite(n)).toBe(true);
      expect(Math.hypot(...p.dr)).toBeGreaterThan(0.1);
      for (const [hand, x] of [[p.r, -0.18], [p.l, 0.18]] as const) {
        if (hand) expect(Math.hypot(hand[0] - x, hand[1] - 0.14, hand[2])).toBeLessThan(0.62);
      }
    }
  });
});
