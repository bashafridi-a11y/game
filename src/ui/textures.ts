import { hash2 } from '../engine/rng';

/**
 * Procedural stone and wood textures for the 90s-style HUD chrome,
 * generated once and exposed as CSS custom properties (data URLs).
 */
function tex(w: number, h: number, paint: (x: number, y: number) => string): string {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      ctx.fillStyle = paint(x, y);
      ctx.fillRect(x, y, 1, 1);
    }
  }
  return c.toDataURL();
}

function rgb(r: number, g: number, b: number): string {
  return `rgb(${r | 0},${g | 0},${b | 0})`;
}

export function stoneTexture(): string {
  // Staggered ashlar blocks with mortar lines and speckle.
  return tex(64, 32, (x, y) => {
    const row = Math.floor(y / 8);
    const off = row % 2 ? 8 : 0;
    const bx = Math.floor((x + off) / 16);
    const mortar = y % 8 === 0 || (x + off) % 16 === 0;
    if (mortar) return rgb(52, 48, 44);
    const tone = 98 + hash2(bx, row, 3) * 30;
    const n = (hash2(x, y, 4) - 0.5) * 18;
    const bevel = y % 8 === 1 || (x + off) % 16 === 1 ? 16 : y % 8 === 7 ? -14 : 0;
    const v = tone + n + bevel;
    return rgb(v, v * 0.95, v * 0.88);
  });
}

export function woodTexture(): string {
  // Horizontal planks with grain.
  return tex(64, 32, (x, y) => {
    const plank = Math.floor(y / 8);
    if (y % 8 === 0) return rgb(40, 24, 12);
    const grain = Math.sin(x * 0.25 + hash2(plank, 0, 6) * 20 + Math.sin(y * 0.9) * 1.5) * 10;
    const base = 96 + hash2(plank, 1, 6) * 22 + grain + (hash2(x, y, 7) - 0.5) * 10;
    const knot = hash2(Math.floor(x / 4), plank, 8) > 0.97 ? -30 : 0;
    return rgb(base + knot, (base + knot) * 0.62, (base + knot) * 0.34);
  });
}

export function installTextures(): void {
  const root = document.documentElement.style;
  root.setProperty('--tex-stone', `url(${stoneTexture()})`);
  root.setProperty('--tex-wood', `url(${woodTexture()})`);
}
