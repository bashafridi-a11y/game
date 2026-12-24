import { Group } from 'three';
import { Terrain, idx, inBounds } from '../engine/map';
import { alive, type GameState, type StoryPlace } from '../engine/state';
import type { Assets } from './assets';
import { Craft, type Paint, type V } from './craftKit';
import { groundY } from './height';
import { cask, chest, sailor } from './shipKit';

/**
 * Story scenery: the salt carts of the caravan (`proc/saltcart`) and the open-air
 * market round a named place of a chapter. Metres, front toward +Z, ground at y = 0.
 */

/** Tiles per metre for the market's stalls, a little larger than life like the people. */
const M = 0.36;
const WHEEL = 0.74;
/** Radius of a salt cart's wheel in tiles, as drawn (the cart is 5.1 m long, fitted to 1.15 tiles). */
export const CART_WHEEL = WHEEL * (1.15 / 5.1);

/** A heap of coarse salt: a white mound with a few lumps on its flanks. */
function saltHeap(c: Craft, x: number, y: number, z: number, rx: number, h: number, rz: number): void {
  c.ball('white', x, y, z, rx, h, rz);
  for (let i = 0; i < 9; i++) {
    const a = i * 2.4;
    const t = 0.35 + (i % 4) * 0.17;
    c.ball('white', x + Math.cos(a) * rx * t, y + h * Math.sqrt(1 - t * t) * 0.93, z + Math.sin(a) * rz * t, rx * 0.2, h * 0.17, rz * 0.17);
  }
}

/** A two-wheeled cart: plank sides with the owner's cloth, a heap of salt, sacks, and the driver on the board. */
function saltCart(): Group {
  const c = new Craft(0.35);
  const W = 1.5;
  c.box('wood', 0, 0.92, -0.5, W, 0.12, 2.7);
  for (const s of [1, -1]) {
    c.box('woodDark', s * W / 2, 1.1, -0.5, 0.09, 0.3, 2.7);
    c.box('wood', s * W / 2, 1.42, -0.5, 0.09, 0.28, 2.7);
    c.box('ownerCloth', s * (W / 2 + 0.06), 1.26, -0.5, 0.03, 0.46, 1.5);
    for (const z of [-1.8, -0.5, 0.8]) c.box('woodDark', s * (W / 2 + 0.05), 1.25, z, 0.1, 0.75, 0.12);
    // Shafts, one on each side of the horse.
    c.rod('wood', [s * 0.62, 0.9, 0.8], [s * 0.42, 1.02, 3.2], 0.065, 0.05);
  }
  for (const z of [-1.85, 0.85]) c.box('wood', 0, 1.25, z, W, 0.62, 0.09);
  c.rod('woodDark', [-1.05, WHEEL, -0.5], [1.05, WHEEL, -0.5], 0.08);
  saltHeap(c, 0, 1.35, -0.6, 0.7, 0.75, 1.15);
  for (const [x, z, a] of [[0.35, -1.65, 0.3], [-0.32, -1.6, -0.4]]) c.within(x, 1.62, z, { yaw: a }, () => c.ball('canvas', 0, 0, 0, 0.32, 0.27, 0.24));
  c.box('woodDark', 0, 1.5, 0.95, 1.25, 0.08, 0.42);
  sailor(c, 0, 1.08, 0.95, 0, { coat: 'owner', legs: 'leather', hat: 'canvas', pose: 'sit' });
  // A wide straw brim over the driver's cap.
  c.turn('canvas', 0, 2.55, 0.97, [[0, 0.34], [0.04, 0.3], [0.05, 0]], 'y', 14);
  c.within(0, WHEEL, -0.5, {}, () => c.sub('wheels', (w) => {
    for (const s of [1, -1]) w.spoked(s * 0.98, 0, 0, WHEEL, 0.13, 10);
  }));
  return c.build();
}

export function registerCarts(assets: Assets): void {
  assets.register('proc/saltcart', saltCart());
}

/** A market stall: four posts, a striped awning sloping to the front, a counter of goods and its keeper. */
function stall(goods: 'salt' | 'fish' | 'jars', stripe: Paint, keeper: Paint): (c: Craft) => void {
  return (c) => {
    const [w, d] = [2.5, 1.5];
    for (const sx of [1, -1]) for (const [z, h] of [[d / 2, 1.95], [-d / 2, 2.35]]) c.rod('wood', [sx * w / 2, 0, z], [sx * w / 2, h, z], 0.06);
    const bands = 7;
    for (let i = 0; i < bands; i++) {
      const x = ((i + 0.5) / bands - 0.5) * (w + 0.4);
      const p: Paint = i % 2 ? 'sail' : stripe;
      c.box(p, x, 2.16, 0.05, (w + 0.4) / bands, 0.05, d + 0.6, -0.26);
      c.box(p, x, 1.82, d / 2 + 0.32, (w + 0.4) / bands, 0.26, 0.04);
    }
    c.box('wood', 0, 0.85, d / 2 - 0.15, w - 0.1, 0.08, 0.75);
    c.box('woodDark', 0, 0.42, d / 2 + 0.12, w - 0.2, 0.8, 0.07);
    for (let i = 0; i < 4; i++) {
      const x = (i - 1.5) * 0.58;
      const z = d / 2 - 0.12;
      if (goods === 'salt') saltHeap(c, x, 0.9, z, 0.24, 0.24, 0.25);
      else if (goods === 'fish') for (let j = 0; j < 3; j++) c.ball('silver', x + (j - 1) * 0.15, 0.94, z, 0.06, 0.05, 0.27);
      else c.turn(i % 2 ? 'leather' : 'buff', x, 0.89, z, [[0, 0], [0, 0.12], [0.2, 0.2], [0.36, 0.1], [0.42, 0.13], [0.42, 0]], 'y', 12);
    }
    sailor(c, 0.2, 0, -0.25, 0, { coat: keeper, legs: 'leather', hat: 'canvas' });
  };
}

/** Salt waiting for a ship: heaps, sacks, casks and chests. */
function saltStore(c: Craft): void {
  saltHeap(c, 0, 0, 0, 1.0, 0.95, 0.9);
  for (const [x, z] of [[1.2, 0.7], [1.45, 0.2], [0.95, 1.15]]) c.ball('canvas', x, 0.26, z, 0.32, 0.3, 0.27);
  cask(c, -1.2, 0, 0.55);
  cask(c, -1.35, 0, -0.2);
  chest(c, -0.5, 0, 1.25, 0.8, 0.5, 0.5, 0.3);
}

/** A tall pole with the owner's streamer, one each side of the way in. */
function gatePost(c: Craft): void {
  c.rod('wood', [0, 0, 0], [0, 4.2, 0], 0.09, 0.06);
  c.ball('gold', 0, 4.28, 0, 0.13);
  c.rod('woodDark', [-0.1, 3.9, 0], [1.0, 3.9, 0], 0.045);
  c.box('ownerCloth', 0.5, 3.0, 0, 0.85, 1.7, 0.04);
}

/** Where things stand round the market building: offset in tiles, turn (0 faces +Z, toward the viewer's left), make. */
const MARKET: Array<{ at: [number, number]; yaw: number; make: (c: Craft) => void }> = [
  { at: [-0.75, 2.1], yaw: 0, make: stall('fish', 'owner', 'canvasDark') },
  { at: [0.55, 2.1], yaw: 0, make: stall('salt', 'red', 'canvas') },
  { at: [2.1, 0.55], yaw: Math.PI / 2, make: stall('jars', 'owner', 'leather') },
  { at: [2.1, -0.75], yaw: Math.PI / 2, make: stall('salt', 'red', 'sail') },
  { at: [2.05, 2.05], yaw: 0.5, make: saltStore },
  { at: [-2.5, 1.0], yaw: Math.PI / 4, make: gatePost },
  { at: [1.0, -2.5], yaw: Math.PI / 4, make: gatePost },
];

const open = (s: GameState, x: number, y: number) => {
  const [tx, ty] = [Math.floor(x), Math.floor(y)];
  if (!inBounds(s.map, tx, ty)) return false;
  const i = idx(s.map, tx, ty);
  return (s.map.terrain[i] === Terrain.Grass || s.map.terrain[i] === Terrain.Shore) && !s.map.resource[i] && !s.map.occupant[i];
};

/** The stalls, salt and banners of every named place; they go when its building falls. */
export class Places3D {
  readonly root = new Group();
  private sites: Array<{ place: StoryPlace; group: Group }> = [];

  constructor(s: GameState) {
    for (const place of s.mission?.places ?? []) {
      if (place.plain || !alive(s, place.building)) continue;
      const color = s.players[s.c.owner[place.building]].color;
      const group = new Group();
      for (const p of MARKET) {
        const at: V = [place.x + p.at[0], 0, place.y + p.at[1]];
        if (!open(s, at[0], at[2])) continue;
        at[1] = groundY(s.map, at[0], at[2]);
        const c = new Craft();
        p.make(c);
        const g = c.build(color);
        g.position.set(...at);
        g.rotation.y = p.yaw;
        g.scale.setScalar(M);
        group.add(g);
      }
      this.root.add(group);
      this.sites.push({ place, group });
    }
  }

  update(s: GameState): void {
    for (const { place, group } of this.sites) group.visible = alive(s, place.building);
  }
}
