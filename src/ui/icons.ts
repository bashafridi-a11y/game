import { PAL } from '../render/palette';

/** Tiny procedural 16x16 resource icons for the top bar. */
function icon(draw: (p: (x: number, y: number, c: string, w?: number, h?: number) => void) => void): string {
  const c = document.createElement('canvas');
  c.width = 16;
  c.height = 16;
  const ctx = c.getContext('2d')!;
  draw((x, y, col, w = 1, h = 1) => {
    ctx.fillStyle = col;
    ctx.fillRect(x, y, w, h);
  });
  return c.toDataURL();
}

export const ICONS = {
  wood: icon((p) => {
    p(2, 5, PAL.bark[0], 12, 4);
    p(2, 9, PAL.bark[1], 12, 4);
    p(2, 5, PAL.bark[2], 12, 1);
    p(2, 9, PAL.bark[2], 12, 1);
    p(12, 5, '#c8a06a', 2, 4);
    p(12, 9, '#d8b07a', 2, 4);
  }),
  food: icon((p) => {
    p(5, 2, PAL.leaf[2], 6, 3);
    p(3, 5, PAL.berry[0], 10, 8);
    p(4, 4, PAL.berry[0], 8, 10);
    p(5, 6, PAL.berry[1], 3, 3);
    p(10, 10, PAL.berry[2], 3, 3);
  }),
  gold: icon((p) => {
    p(3, 6, PAL.gold[3], 10, 7);
    p(4, 5, PAL.gold[0], 8, 7);
    p(5, 6, PAL.gold[1], 4, 3);
    p(6, 6, PAL.gold[2], 2, 1);
  }),
  stone: icon((p) => {
    p(2, 7, PAL.rock[3], 12, 6);
    p(3, 6, PAL.rock[1], 10, 6);
    p(4, 6, PAL.rock[2], 5, 3);
    p(5, 6, PAL.rock[4], 2, 1);
  }),
  pop: icon((p) => {
    p(6, 2, PAL.skin, 4, 4);
    p(4, 7, '#2f6fd6', 8, 6);
    p(5, 13, '#4a3a28', 2, 2);
    p(9, 13, '#4a3a28', 2, 2);
  }),
};
