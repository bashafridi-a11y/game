import { describe, expect, it } from 'vitest';
import { shotStyle } from '../src/entities/ballistics';
import type { EntityKind } from '../src/entities/types';
import { puffsBetween, shotLook } from '../src/render3d/shotLooks';

const look = (kind: EntityKind, era: number) => shotLook(shotStyle(kind, era), kind, era);

describe('how shots look', () => {
  it('draws a streak behind every shot that flies', () => {
    for (const style of ['arrow', 'bolt', 'stone', 'bullet', 'flak', 'shell', 'greatshot', 'rocket', 'firepot', 'bomb'] as const) {
      const { trail } = shotLook(style, 'ranged', 2);
      expect(trail, style).toBeDefined();
      expect(trail!.len).toBeGreaterThan(0.5);
    }
  });

  it('sets medieval boulders and castle arrows alight, and nothing else from bows and slings', () => {
    expect(look('siege', 3).burning).toBe(true);
    expect(look('bombard', 3).burning).toBe(true);
    expect(look('castle', 3).burning).toBe(true);
    expect(look('siege', 2).burning).toBe(false);
    expect(look('ranged', 0).burning).toBe(false);
    expect(look('ranged', 3).burning).toBe(false);
    expect(look('tower', 3).burning).toBe(false);
    expect(look('siege', 5).burning).toBe(false);
  });

  it('gives an engine a broader streak than a soldier', () => {
    expect(look('siege', 2).trail!.width).toBeGreaterThan(look('ranged', 0).trail!.width * 2);
  });
});

describe('puffs along a flight', () => {
  it('are the same at any frame rate', () => {
    const total = (frames: number) => {
      let n = 0;
      for (let i = 0; i < frames; i++) n += puffsBetween(i / frames, (i + 1) / frames, 8, 0.16);
      return n;
    };
    expect(total(7)).toBe(50);
    expect(total(60)).toBe(total(7));
    expect(total(240)).toBe(total(7));
  });

  it('stop while the game is paused', () => {
    expect(puffsBetween(0.4, 0.4, 8, 0.1)).toBe(0);
  });
});
