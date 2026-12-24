import { isSiege, kindDef, type EntityKind } from '../entities/types';
import { PAL } from './palette';
import { makeCanvas, shadeHex, type Sprite } from './sprites';

/**
 * Animated, procedurally drawn unit sprites.
 *
 * Every unit is drawn facing right from a small "rig" (legs, torso, head,
 * two arms and a held item), posed per animation frame, then outlined and
 * mirrored for left-facing. Original designs; nothing is traced or copied.
 */
export type Anim = 'idle' | 'walk' | 'attack' | 'work';
export type Tool = 'none' | 'axe' | 'pick' | 'basket' | 'hammer';

export const ANIM_FRAMES: Record<Anim, number> = { idle: 1, walk: 4, attack: 3, work: 2 };

type Ctx = CanvasRenderingContext2D;
const O = '#1a120c';

export interface UnitLook {
  kind: EntityKind;
  era: number;
  faction: string;
  color: string;
  tool: Tool;
}

// ---------------------------------------------------------------- primitives

function rect(ctx: Ctx, x: number, y: number, w: number, h: number, col: string): void {
  ctx.fillStyle = col;
  ctx.fillRect(Math.round(x), Math.round(y), w, h);
}

/** Thick pixel line. */
function line(ctx: Ctx, x0: number, y0: number, x1: number, y1: number, col: string, t = 1): void {
  ctx.fillStyle = col;
  const n = Math.max(1, Math.ceil(Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0))));
  const o = Math.floor(t / 2);
  for (let i = 0; i <= n; i++) {
    const x = Math.round(x0 + ((x1 - x0) * i) / n);
    const y = Math.round(y0 + ((y1 - y0) * i) / n);
    ctx.fillRect(x - o, y - o, t, t);
  }
}

function ellipse(ctx: Ctx, cx: number, cy: number, rx: number, ry: number, col: string): void {
  ctx.fillStyle = col;
  for (let y = -ry; y <= ry; y++) {
    const span = Math.round(rx * Math.sqrt(Math.max(0, 1 - (y * y) / (ry * ry))));
    ctx.fillRect(Math.round(cx - span), Math.round(cy + y), span * 2 + 1, 1);
  }
}

function groundShadow(ctx: Ctx, cx: number, cy: number, rx: number, ry: number): void {
  ctx.fillStyle = 'rgba(0,0,0,0.3)';
  ctx.beginPath();
  ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
  ctx.fill();
}

/** Dark 1px outline around every solid pixel; keeps soft shadows untouched. */
export function outline(c: HTMLCanvasElement, col = O): void {
  const ctx = c.getContext('2d')!;
  const { width: w, height: h } = c;
  const img = ctx.getImageData(0, 0, w, h);
  const d = img.data;
  const solid = new Uint8Array(w * h);
  for (let i = 0; i < w * h; i++) solid[i] = d[i * 4 + 3] > 160 ? 1 : 0;
  const r = parseInt(col.slice(1, 3), 16);
  const g = parseInt(col.slice(3, 5), 16);
  const b = parseInt(col.slice(5, 7), 16);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = y * w + x;
      if (solid[i]) continue;
      if ((x > 0 && solid[i - 1]) || (x < w - 1 && solid[i + 1]) || (y > 0 && solid[i - w]) || (y < h - 1 && solid[i + w])) {
        d[i * 4] = r;
        d[i * 4 + 1] = g;
        d[i * 4 + 2] = b;
        d[i * 4 + 3] = 255;
      }
    }
  }
  ctx.putImageData(img, 0, 0);
}

export function mirror(sp: Sprite): Sprite {
  const [c, ctx] = makeCanvas(sp.canvas.width, sp.canvas.height);
  ctx.scale(-1, 1);
  ctx.drawImage(sp.canvas, -sp.canvas.width, 0);
  return { canvas: c, ax: sp.canvas.width - sp.ax, ay: sp.ay };
}

// ---------------------------------------------------------------- humanoid rig

interface Pose {
  legF: number; // front foot x offset
  legB: number;
  bob: number;
  armF: number; // radians, 0 = hanging down, +pi/2 = pointing forward
  armB: number;
  item: number; // item angle (absolute), radians, same convention
  flash?: boolean;
  glow?: boolean;
}

function pose(anim: Anim, f: number, grip: Grip): Pose {
  if (anim === 'walk') {
    const s = [-3, 0, 3, 0][f];
    const sw = [0.5, 0, -0.5, 0][f];
    const p: Pose = { legF: s, legB: -s, bob: f % 2, armF: 0.25 - sw, armB: 0.1 + sw, item: 0 };
    p.item = grip === 'gun' || grip === 'spear' || grip === 'launcher' ? Math.PI / 2 : grip === 'bow' ? 0.15 : 2.6 - sw;
    if (grip === 'gun' || grip === 'launcher' || grip === 'spear') p.armF = 1.1;
    return p;
  }
  if (anim === 'attack') {
    switch (grip) {
      case 'swing':
        return [
          { legF: 2, legB: -2, bob: 0, armF: -2.5, armB: 0.4, item: -2.6 },
          { legF: 3, legB: -2, bob: 1, armF: 1.3, armB: -0.3, item: 1.9 },
          { legF: 3, legB: -2, bob: 1, armF: 0.6, armB: -0.2, item: 1.0 },
        ][f];
      case 'spear':
        return [
          { legF: 1, legB: -2, bob: 0, armF: 0.9, armB: 0.6, item: Math.PI / 2 },
          { legF: 4, legB: -2, bob: 1, armF: 1.5, armB: 1.0, item: Math.PI / 2 },
          { legF: 2, legB: -2, bob: 0, armF: 1.2, armB: 0.8, item: Math.PI / 2 },
        ][f];
      case 'bow':
        return { legF: 2, legB: -2, bob: 0, armF: Math.PI / 2, armB: 1.35 - (f === 0 ? 0.25 : 0), item: Math.PI / 2, flash: f === 1 };
      case 'sling':
        return [
          { legF: 1, legB: -2, bob: 0, armF: -2.3, armB: 0.3, item: -2.3 },
          { legF: 3, legB: -2, bob: 1, armF: 1.6, armB: -0.2, item: 1.6 },
          { legF: 2, legB: -2, bob: 0, armF: 0.8, armB: 0, item: 0.8 },
        ][f];
      case 'staff':
        return { legF: 1, legB: -1, bob: 0, armF: 2.6 - f * 0.1, armB: 0.3, item: 3.0, glow: true };
      case 'gun':
      case 'launcher':
        return { legF: 2, legB: -2, bob: 0, armF: f === 2 ? 1.4 : 1.55, armB: 1.2, item: f === 2 ? 1.45 : Math.PI / 2, flash: f === 1 };
      default:
        return { legF: 1, legB: -1, bob: 0, armF: 0.4 + f * 0.6, armB: 0.2, item: 0.4 + f * 0.6 };
    }
  }
  if (anim === 'work') {
    if (grip === 'basket') return { legF: 1, legB: -1, bob: f, armF: f ? 1.2 : 0.7, armB: f ? 1.0 : 0.6, item: 0 };
    return f === 0
      ? { legF: 2, legB: -2, bob: 0, armF: -2.4, armB: -2.2, item: -2.7 }
      : { legF: 2, legB: -2, bob: 1, armF: 1.1, armB: 1.0, item: 1.7 };
  }
  // idle
  const p: Pose = { legF: 1, legB: -1, bob: 0, armF: 0.15, armB: 0.05, item: 0.35 };
  if (grip === 'gun' || grip === 'launcher') {
    p.armF = 0.9;
    p.item = grip === 'launcher' ? 1.45 : 0.55;
  }
  if (grip === 'spear' || grip === 'staff') p.item = 3.1;
  if (grip === 'bow') p.item = 0.1;
  return p;
}

type Grip = 'swing' | 'spear' | 'bow' | 'sling' | 'gun' | 'launcher' | 'staff' | 'tool' | 'basket' | 'none';

interface Gear {
  grip: Grip;
  /** Draws the held item from the hand along angle a. */
  item: (ctx: Ctx, hx: number, hy: number, a: number, p: Pose) => void;
  head: 'hair' | 'hood' | 'cap' | 'helm' | 'plume' | 'tricorn' | 'beret' | 'visor' | 'crown' | 'straw' | 'hardhat';
  armor: 'none' | 'fur' | 'mail' | 'plate' | 'coat' | 'fatigues' | 'exo' | 'robe';
  shield?: boolean;
  cape?: boolean;
  big?: boolean;
}

const dir = (a: number) => [Math.sin(a), Math.cos(a)] as const;

function blade(len: number, col: string, hilt = '#6a4a2a') {
  return (ctx: Ctx, hx: number, hy: number, a: number) => {
    const [dx, dy] = dir(a);
    line(ctx, hx - dx * 2, hy - dy * 2, hx, hy, hilt, 1);
    line(ctx, hx - dy * 2, hy + dx * 2, hx + dy * 2, hy - dx * 2, '#b08a3a', 1);
    line(ctx, hx, hy, hx + dx * len, hy + dy * len, col, 2);
    line(ctx, hx + dx * 1, hy + dy * 1, hx + dx * (len - 1), hy + dy * (len - 1), shadeHex(col, 1.25), 1);
  };
}

function club(ctx: Ctx, hx: number, hy: number, a: number): void {
  const [dx, dy] = dir(a);
  line(ctx, hx - dx, hy - dy, hx + dx * 8, hy + dy * 8, '#6e4a28', 2);
  ellipse(ctx, hx + dx * 9, hy + dy * 9, 2, 2, '#8a6234');
}

function axe(big: boolean) {
  return (ctx: Ctx, hx: number, hy: number, a: number) => {
    const [dx, dy] = dir(a);
    const L = big ? 11 : 8;
    line(ctx, hx - dx * 2, hy - dy * 2, hx + dx * L, hy + dy * L, '#7a5030', big ? 2 : 1);
    const ex = hx + dx * L;
    const ey = hy + dy * L;
    // Head on the forward side of the shaft.
    const px = dy;
    const py = -dx;
    for (let k = 0; k < (big ? 5 : 3); k++) line(ctx, ex - dx * k, ey - dy * k, ex - dx * k + px * (big ? 5 : 3), ey - dy * k + py * (big ? 5 : 3), k === 0 ? '#e0e0e8' : '#9a9aa4', 1);
  };
}

function pick(ctx: Ctx, hx: number, hy: number, a: number): void {
  const [dx, dy] = dir(a);
  line(ctx, hx - dx * 2, hy - dy * 2, hx + dx * 8, hy + dy * 8, '#7a5030', 1);
  const ex = hx + dx * 8;
  const ey = hy + dy * 8;
  line(ctx, ex - dy * 4, ey + dx * 4, ex + dy * 4, ey - dx * 4, '#a0a0a8', 1);
}

function hammer(ctx: Ctx, hx: number, hy: number, a: number): void {
  const [dx, dy] = dir(a);
  line(ctx, hx - dx, hy - dy, hx + dx * 6, hy + dy * 6, '#7a5030', 1);
  const ex = hx + dx * 7;
  const ey = hy + dy * 7;
  line(ctx, ex - dy * 2, ey + dx * 2, ex + dy * 2, ey - dx * 2, '#6a6a72', 2);
}

function basket(ctx: Ctx, hx: number, hy: number): void {
  rect(ctx, hx - 3, hy - 1, 6, 4, '#b88a4a');
  rect(ctx, hx - 3, hy - 1, 6, 1, '#d8aa6a');
  rect(ctx, hx - 2, hy - 2, 1, 1, '#d43a52');
  rect(ctx, hx + 1, hy - 2, 1, 1, '#d43a52');
}

function spear(len: number, tip = '#d8d8e0', pennant?: string) {
  return (ctx: Ctx, hx: number, hy: number, a: number) => {
    const [dx, dy] = dir(a);
    line(ctx, hx - dx * 6, hy - dy * 6, hx + dx * len, hy + dy * len, '#8a6234', 1);
    line(ctx, hx + dx * len, hy + dy * len, hx + dx * (len + 3), hy + dy * (len + 3), tip, 2);
    if (pennant) rect(ctx, hx + dx * (len - 3) - 1, hy + dy * (len - 3), 3, 2, pennant);
  };
}

function bow(ctx: Ctx, hx: number, hy: number, a: number, p: Pose, cross = false): void {
  if (cross) {
    const [dx, dy] = dir(a);
    line(ctx, hx - dx * 3, hy - dy * 3, hx + dx * 7, hy + dy * 7, '#6e4a28', 2);
    line(ctx, hx + dx * 6 - dy * 4, hy + dy * 6 + dx * 4, hx + dx * 6 + dy * 4, hy + dy * 6 - dx * 4, '#4a3a2a', 1);
    if (!p.flash) line(ctx, hx, hy - 1, hx + dx * 6, hy + dy * 6 - 1, '#d8d0b8', 1);
    return;
  }
  // Longbow held vertically in front of the hand.
  const bx = hx + 1;
  for (let k = -7; k <= 7; k++) rect(ctx, bx + Math.round(Math.cos((k / 7) * (Math.PI / 2)) * 3), hy + k, 1, 1, '#7a5030');
  const pull = p.armB > 1.2 ? 0 : 3;
  line(ctx, bx, hy - 7, bx - pull, hy, '#e8e0c8', 1);
  line(ctx, bx - pull, hy, bx, hy + 7, '#e8e0c8', 1);
  if (!p.flash) line(ctx, bx - pull, hy, bx + 6, hy, '#c8b088', 1);
}

function sling(ctx: Ctx, hx: number, hy: number, a: number): void {
  const [dx, dy] = dir(a);
  line(ctx, hx, hy, hx + dx * 5, hy + dy * 5, '#a08050', 1);
  rect(ctx, hx + dx * 6 - 1, hy + dy * 6 - 1, 2, 2, '#7a7a7a');
}

function gun(len: number, stock: string, metal = '#2a2a2e', scope = false) {
  return (ctx: Ctx, hx: number, hy: number, a: number, p: Pose) => {
    const [dx, dy] = dir(a);
    line(ctx, hx - dx * 5, hy - dy * 5 + 1, hx, hy + 1, stock, 2);
    line(ctx, hx, hy, hx + dx * len, hy + dy * len, metal, 1);
    if (scope) rect(ctx, hx + dx * 2, hy + dy * 2 - 2, 3, 1, '#1a1a1a');
    if (p.flash) {
      const fx = hx + dx * (len + 2);
      const fy = hy + dy * (len + 2);
      ellipse(ctx, fx, fy, 2, 1, '#ffd040');
      rect(ctx, fx - 1, fy, 2, 1, '#fff6c0');
    }
  };
}

function launcher(ctx: Ctx, hx: number, hy: number, _a: number, p: Pose): void {
  rect(ctx, hx - 9, hy - 5, 16, 3, '#4e5a36');
  rect(ctx, hx - 9, hy - 5, 16, 1, '#66744a');
  rect(ctx, hx - 10, hy - 5, 1, 3, '#1a1a1a');
  if (p.flash) {
    ellipse(ctx, hx + 9, hy - 4, 2, 1, '#ffd040');
    ellipse(ctx, hx - 12, hy - 4, 2, 2, 'rgba(200,200,200,0.9)');
  }
}

function staff(glowCol: string) {
  return (ctx: Ctx, hx: number, hy: number, _a: number, p: Pose) => {
    line(ctx, hx, hy - 12, hx, hy + 6, '#6e4a28', 1);
    rect(ctx, hx - 1, hy - 14, 3, 2, '#3aa850');
    if (p.glow) {
      ellipse(ctx, hx, hy - 14, 3, 3, glowCol);
      rect(ctx, hx, hy - 15, 1, 1, '#ffffff');
    }
  };
}

function gearFor(look: UnitLook): Gear {
  const { kind, era, faction, tool } = look;
  const none = () => undefined;
  switch (kind) {
    case 'worker': {
      const item = tool === 'axe' ? axe(false) : tool === 'pick' ? pick : tool === 'hammer' ? hammer : tool === 'basket' ? basket : none;
      return { grip: tool === 'basket' ? 'basket' : tool === 'none' ? 'none' : 'tool', item, head: era >= 5 ? 'hardhat' : era >= 3 ? 'cap' : 'straw', armor: era >= 5 ? 'coat' : 'none' };
    }
    case 'melee':
      if (era === 0) return { grip: 'swing', item: club, head: 'hair', armor: 'fur' };
      if (era === 1) return { grip: 'spear', item: spear(12), head: 'cap', armor: 'fur', shield: true };
      if (era === 2) return { grip: 'swing', item: blade(9, '#c8c8d0'), head: 'helm', armor: 'mail', shield: true };
      if (era === 3) return { grip: 'swing', item: blade(11, '#dcdce4'), head: 'plume', armor: 'plate', shield: true };
      if (era === 4) return { grip: 'spear', item: spear(16), head: 'helm', armor: 'coat' };
      if (era <= 6) return { grip: 'gun', item: gun(11, '#6a4a2a'), head: era === 5 ? 'cap' : 'helm', armor: 'fatigues' };
      return { grip: 'gun', item: gun(12, '#3a3a40', '#6ae0ff'), head: 'visor', armor: 'exo' };
    case 'ranged':
      if (era === 0) return { grip: 'sling', item: sling, head: 'hair', armor: 'fur' };
      if (era <= 2) return { grip: 'bow', item: (c, x, y, a, p) => bow(c, x, y, a, p), head: era === 2 ? 'hood' : 'cap', armor: 'none' };
      if (era === 3) return { grip: 'gun', item: (c, x, y, a, p) => bow(c, x, y, a, p, true), head: 'helm', armor: 'mail' };
      if (era === 4) return { grip: 'gun', item: gun(13, '#7a5030', '#4a4a4e'), head: 'tricorn', armor: 'coat' };
      if (era === 5) return { grip: 'gun', item: gun(13, '#6a4a2a', '#2a2a2e', true), head: 'cap', armor: 'fatigues' };
      if (era === 6) return { grip: 'launcher', item: launcher, head: 'helm', armor: 'fatigues' };
      return { grip: 'gun', item: gun(15, '#3a3a40', '#9ad8ff', true), head: 'visor', armor: 'exo' };
    case 'healer':
      return { grip: 'staff', item: staff(era >= 5 ? 'rgba(120,220,255,0.8)' : 'rgba(120,255,140,0.8)'), head: 'hood', armor: 'robe' };
    case 'unique':
      if (faction === 'ashen') return { grip: 'swing', item: axe(true), head: 'hair', armor: 'fur' };
      if (faction === 'tide') return { grip: 'spear', item: spear(14, '#e8e8f0'), head: 'cap', armor: 'coat' };
      if (faction === 'iron') return { grip: 'sling', item: (c, x, y) => { ellipse(c, x + 1, y, 2, 2, '#2a2a2e'); rect(c, x + 1, y - 3, 1, 2, '#ff9a30'); }, head: 'helm', armor: 'plate' };
      return { grip: 'spear', item: spear(16, '#f2c94c', '#f2c94c'), head: 'plume', armor: 'plate', shield: true };
    case 'hero':
      return {
        grip: era >= 5 ? 'gun' : 'swing',
        item: era >= 5 ? gun(9, '#3a3a3a', '#8a8a92') : blade(13, '#eaeaf2'),
        head: era >= 5 ? 'beret' : 'crown',
        armor: era >= 5 ? 'coat' : 'plate',
        cape: true,
        big: true,
      };
    default:
      return { grip: 'none', item: none, head: 'hair', armor: 'none' };
  }
}

function humanoid(look: UnitLook, anim: Anim, frame: number): Sprite {
  const gear = gearFor(look);
  const W = 44;
  const H = 46;
  const [c, ctx] = makeCanvas(W, H);
  const fx = 20; // foot centre x
  const fy = 40; // ground line
  const k = gear.big ? 1.18 : 1;
  const p = pose(anim, frame, gear.grip);
  groundShadow(ctx, fx, fy, 7 * k, 2.5);
  const team = look.color;
  const teamD = shadeHex(team, 0.68);
  const teamL = shadeHex(team, 1.25);
  const skin = PAL.skin;
  const skinD = '#b88a62';
  const legLen = Math.round(10 * k);
  const torso = Math.round(10 * k);
  const hipY = fy - legLen - p.bob;
  const shY = hipY - torso;
  const hx = fx;

  const legCol = gear.armor === 'exo' ? '#4a5260' : gear.armor === 'fatigues' ? '#4e5a36' : gear.armor === 'plate' ? '#8a8a94' : '#4a3a28';
  const bootCol = gear.armor === 'fur' || gear.armor === 'none' ? '#5a3d20' : '#2a2018';
  const drawLeg = (off: number, back: boolean) => {
    const col = back ? shadeHex(legCol, 0.7) : legCol;
    line(ctx, hx + (back ? -1 : 1), hipY, hx + off + (back ? -1 : 1), fy - 1, col, 3);
    rect(ctx, hx + off + (back ? -2 : 0), fy - 1, 4, 2, back ? shadeHex(bootCol, 0.75) : bootCol);
  };
  const shoulder = { x: hx + 1, y: shY + 2 };
  const armLen = Math.round(9 * k);
  const handOf = (a: number) => ({ x: shoulder.x + Math.sin(a) * armLen, y: shoulder.y + Math.cos(a) * armLen });
  const sleeve = gear.armor === 'robe' ? '#e0d4b8' : gear.armor === 'exo' ? '#5a6474' : gear.armor === 'plate' ? '#a8a8b4' : gear.armor === 'fatigues' ? '#5a6640' : team;

  // Cape behind everything.
  if (gear.cape) {
    const sw = anim === 'walk' ? (frame % 2) : 0;
    for (let y = shY + 1; y < fy - 3; y++) rect(ctx, hx - 5 - Math.floor((y - shY) / 5) - sw, y, 5, 1, y % 3 ? teamD : shadeHex(team, 0.55));
  }
  // Back arm + shield.
  const hb = handOf(p.armB);
  line(ctx, shoulder.x - 2, shoulder.y, hb.x - 2, hb.y, shadeHex(sleeve, 0.7), 2);
  rect(ctx, hb.x - 2, hb.y, 2, 2, skinD);
  drawLeg(p.legB, true);

  // Torso.
  const tw = Math.round(8 * k);
  const tx = hx - Math.floor(tw / 2);
  const body = gear.armor === 'robe' ? '#e8dcc0' : gear.armor === 'exo' ? '#6a7484' : gear.armor === 'plate' ? '#b8b8c4' : gear.armor === 'mail' ? '#9a9aa4' : gear.armor === 'fatigues' ? '#5e6a44' : gear.armor === 'fur' ? '#8a6a44' : team;
  for (let y = shY; y < hipY + 1; y++) {
    rect(ctx, tx, y, tw, 1, body);
    rect(ctx, tx + tw - 2, y, 2, 1, shadeHex(body, 0.72));
    rect(ctx, tx, y, 1, 1, shadeHex(body, 1.15));
  }
  if (gear.armor === 'mail') for (let y = shY + 1; y < hipY; y += 2) for (let x = tx + (y % 4 ? 0 : 1); x < tx + tw - 1; x += 2) rect(ctx, x, y, 1, 1, '#7a7a84');
  if (gear.armor === 'robe') rect(ctx, tx - 1, hipY - 2, tw + 2, fy - hipY, '#e8dcc0'); // robe skirt
  if (gear.armor === 'robe') rect(ctx, tx + tw - 1, hipY - 2, 2, fy - hipY, '#c4b694');
  // Team colour: tabard / sash / shoulder patch so every unit reads as its owner.
  if (body !== team) {
    rect(ctx, tx + 2, shY + 1, tw - 4, torso - 2, team);
    rect(ctx, tx + tw - 4, shY + 1, 2, torso - 2, teamD);
    rect(ctx, tx + 2, shY + 1, tw - 4, 1, teamL);
  }
  rect(ctx, tx, hipY - 2, tw, 1, '#3a2a18'); // belt
  rect(ctx, tx + 2, hipY - 2, 1, 1, '#c8a040');
  if (gear.shield) {
    const sx = hb.x - 5;
    const sy = hb.y - 6;
    ellipse(ctx, sx + 2, sy + 4, 3, 5, teamD);
    ellipse(ctx, sx + 2, sy + 4, 2, 4, team);
    rect(ctx, sx + 2, sy + 3, 1, 2, '#e8d070');
  }

  // Front leg.
  drawLeg(p.legF, false);

  // Head.
  const hs = Math.round(6 * k);
  const headX = hx - Math.floor(hs / 2) + 1;
  const headY = shY - hs - 1;
  rect(ctx, hx, shY - 1, 2, 2, skinD); // neck
  rect(ctx, headX, headY, hs, hs, skin);
  rect(ctx, headX, headY + hs - 1, hs, 1, skinD);
  rect(ctx, headX + hs - 2, headY + 2, 1, 1, '#1a1410'); // eye
  rect(ctx, headX + hs - 1, headY + 3, 1, 1, skinD); // nose
  const hat = (col: string) => rect(ctx, headX - 1, headY - 1, hs + 2, 3, col);
  switch (gear.head) {
    case 'hair':
      rect(ctx, headX - 1, headY - 1, hs + 1, 3, '#3a2414');
      rect(ctx, headX - 1, headY, 2, 4, '#3a2414');
      break;
    case 'straw':
      rect(ctx, headX - 3, headY, hs + 6, 1, '#c8a656');
      rect(ctx, headX, headY - 2, hs, 2, '#d9b866');
      break;
    case 'cap':
      hat(teamD);
      rect(ctx, headX + hs - 1, headY + 1, 2, 1, teamD);
      break;
    case 'hood':
      rect(ctx, headX - 1, headY - 1, hs + 1, hs, gear.armor === 'robe' ? '#d8ccb0' : '#5a6a3a');
      rect(ctx, headX + 1, headY + 1, hs - 1, hs - 2, skin);
      rect(ctx, headX + hs - 2, headY + 2, 1, 1, '#1a1410');
      break;
    case 'helm':
      hat(look.era >= 5 ? '#4e5a36' : '#a8a8b2');
      rect(ctx, headX - 1, headY + 2, 1, 3, look.era >= 5 ? '#3e4a28' : '#8a8a94');
      break;
    case 'plume':
      hat('#b8b8c4');
      rect(ctx, headX + 1, headY - 4, 3, 3, team);
      rect(ctx, headX, headY - 5, 2, 2, teamL);
      break;
    case 'tricorn':
      rect(ctx, headX - 2, headY - 1, hs + 4, 2, '#2a2a30');
      rect(ctx, headX, headY - 3, hs, 2, '#2a2a30');
      break;
    case 'beret':
      rect(ctx, headX - 1, headY - 2, hs + 1, 3, teamD);
      break;
    case 'hardhat':
      rect(ctx, headX - 1, headY - 2, hs + 2, 3, '#f2c230');
      rect(ctx, headX - 2, headY, hs + 4, 1, '#d0a020');
      break;
    case 'visor':
      hat('#5a6474');
      rect(ctx, headX + 1, headY + 2, hs, 2, '#6ae0ff');
      break;
    case 'crown':
      rect(ctx, headX - 1, headY - 1, hs + 1, 2, '#3a2414');
      rect(ctx, headX, headY - 3, hs, 2, '#f2c94c');
      for (let i = 0; i < hs; i += 2) rect(ctx, headX + i, headY - 4, 1, 1, '#f2c94c');
      rect(ctx, headX + 2, headY - 3, 1, 1, '#e04040');
      break;
  }
  if (gear.armor === 'plate' || gear.armor === 'exo') {
    rect(ctx, tx - 1, shY, 3, 3, gear.armor === 'exo' ? '#7a8494' : '#c8c8d4'); // pauldron
  }

  // Front arm with held item.
  const hf = handOf(p.armF);
  const two = gear.grip === 'gun' || gear.grip === 'launcher' || gear.grip === 'tool';
  if (gear.grip === 'launcher') gear.item(ctx, shoulder.x + 2, shoulder.y + 1, p.item, p);
  line(ctx, shoulder.x, shoulder.y, hf.x, hf.y, sleeve, 2);
  rect(ctx, shoulder.x, shoulder.y, 2, 1, shadeHex(sleeve, 1.2));
  if (gear.grip !== 'launcher') gear.item(ctx, hf.x, hf.y, p.item, p);
  rect(ctx, hf.x, hf.y, 2, 2, skin);
  if (two && anim === 'attack') rect(ctx, hf.x - 3, hf.y + 1, 2, 2, skinD);

  outline(c);
  return { canvas: c, ax: fx, ay: fy };
}

// ---------------------------------------------------------------- cavalry

function horseRider(look: UnitLook, anim: Anim, frame: number): Sprite {
  const [c, ctx] = makeCanvas(52, 50);
  const gx = 24;
  const gy = 44;
  groundShadow(ctx, gx, gy, 14, 3.5);
  const coat = look.faction === 'sun' && look.kind === 'unique' ? '#e8e0d0' : look.era <= 1 ? '#8a6234' : look.era % 2 ? '#5a3a24' : '#3a2a20';
  const coatD = shadeHex(coat, 0.72);
  const run = anim === 'walk' || anim === 'attack';
  const f = run ? frame % 4 : 0;
  const by = gy - 14 - (run && f % 2 ? 1 : 0);
  // Legs (gallop cycle).
  const legs = run ? [[-3, 3], [2, -2], [3, -3], [-2, 2]][f] : [0, 0];
  const legAt = (x: number, sw: number, back: boolean) => {
    line(ctx, gx + x, by + 6, gx + x + sw, gy - 1, back ? coatD : coat, 2);
    rect(ctx, gx + x + sw - 1, gy - 1, 3, 1, '#1a1410');
  };
  legAt(-7, legs[1], true);
  legAt(8, legs[0], true);
  // Body.
  ellipse(ctx, gx, by + 2, 11, 5, coat);
  for (let x = -10; x <= 10; x++) rect(ctx, gx + x, by + 5, 1, 2, coatD);
  rect(ctx, gx - 8, by - 2, 14, 1, shadeHex(coat, 1.15));
  legAt(-5, legs[0], false);
  legAt(10, legs[1], false);
  // Neck & head.
  line(ctx, gx + 9, by, gx + 14, by - 8, coat, 4);
  ellipse(ctx, gx + 16, by - 9, 3, 2, coat);
  rect(ctx, gx + 18, by - 9, 2, 2, coatD);
  rect(ctx, gx + 16, by - 10, 1, 1, '#1a1410');
  line(ctx, gx + 11, by - 7, gx + 8, by - 1, '#2a1a0e', 2); // mane
  line(ctx, gx - 11, by, gx - 14, by + 6 + (f % 2), '#2a1a0e', 2); // tail
  // Barding / saddle cloth in team colour.
  rect(ctx, gx - 4, by - 3, 9, 7, look.color);
  rect(ctx, gx - 4, by + 3, 9, 1, shadeHex(look.color, 0.65));
  if (look.era >= 3) rect(ctx, gx - 4, by - 3, 9, 1, '#e8d070');
  // Rider: torso, head, lance/sword.
  const rx = gx;
  const ry = by - 4;
  rect(ctx, rx - 3, ry - 9, 7, 9, look.era >= 3 ? '#b8b8c4' : look.color);
  rect(ctx, rx + 2, ry - 9, 2, 9, shadeHex(look.era >= 3 ? '#b8b8c4' : look.color, 0.72));
  rect(ctx, rx - 1, ry - 8, 3, 6, look.color);
  rect(ctx, rx - 2, ry - 15, 6, 6, PAL.skin);
  rect(ctx, rx + 2, ry - 13, 1, 1, '#1a1410');
  rect(ctx, rx - 3, ry - 16, 8, 3, look.era >= 3 ? '#a8a8b2' : '#3a2414');
  if (look.era >= 3) rect(ctx, rx, ry - 19, 2, 3, look.color);
  const atk = anim === 'attack';
  const lanceA = atk ? [1.1, 1.57, 1.4][frame] : 2.7;
  const [dx, dy] = dir(lanceA);
  const hx = rx + 4;
  const hy = ry - 6;
  line(ctx, hx - dx * 6, hy - dy * 6, hx + dx * 16, hy + dy * 16, look.era >= 3 ? '#d8d8e0' : '#8a6234', 1);
  rect(ctx, hx + dx * 14 - 1, hy + dy * 14 - 1, 3, 2, look.color);
  rect(ctx, hx - 1, hy, 2, 2, PAL.skin);
  outline(c);
  return { canvas: c, ax: gx, ay: gy };
}

// ---------------------------------------------------------------- machines

function treads(ctx: Ctx, x: number, y: number, w: number, frame: number): void {
  rect(ctx, x, y, w, 6, '#26261f');
  rect(ctx, x + 1, y + 1, w - 2, 4, '#3a3a32');
  for (let i = (frame % 3); i < w - 1; i += 3) rect(ctx, x + i, y + 1, 1, 4, '#5a5a50');
  for (let i = 3; i < w - 2; i += 6) ellipse(ctx, x + i, y + 3, 1, 1, '#6a6a60');
}

function tankSprite(look: UnitLook, anim: Anim, frame: number): Sprite {
  const [c, ctx] = makeCanvas(56, 44);
  const gx = 26;
  const gy = 38;
  groundShadow(ctx, gx, gy - 1, 20, 5);
  const era = look.era;
  const hull = era >= 7 ? '#5a6a7a' : era >= 6 ? '#55603c' : '#6e6450';
  const f = anim === 'walk' ? frame : 0;
  const recoil = anim === 'attack' && frame === 1 ? -2 : 0;
  if (era <= 5) {
    // Landship: tall rhomboid hull wrapped in tracks.
    treads(ctx, gx - 20, gy - 8, 40, f);
    for (let k = 0; k < 10; k++) rect(ctx, gx - 18 + k, gy - 9 - k, 36 - k * 2, 1, k < 2 ? shadeHex(hull, 0.75) : hull);
    rect(ctx, gx - 8, gy - 22, 16, 4, shadeHex(hull, 1.15));
    for (let x = gx - 16; x < gx + 16; x += 4) rect(ctx, x, gy - 12, 1, 1, '#2a2a22');
    rect(ctx, gx - 6, gy - 17, 10, 3, look.color);
    line(ctx, gx + 10 + recoil, gy - 14, gx + 20 + recoil, gy - 14, '#2a2a2a', 2);
    if (anim === 'attack' && frame === 1) ellipse(ctx, gx + 23, gy - 14, 3, 2, '#ffd040');
  } else {
    treads(ctx, gx - 20, gy - 8, 40, f);
    rect(ctx, gx - 18, gy - 14, 36, 6, hull);
    rect(ctx, gx - 18, gy - 14, 36, 1, shadeHex(hull, 1.3));
    rect(ctx, gx - 18, gy - 9, 36, 1, shadeHex(hull, 0.7));
    // Turret.
    ellipse(ctx, gx - 2 + recoil / 2, gy - 18, 8, 4, shadeHex(hull, 1.12));
    rect(ctx, gx - 8, gy - 19, 12, 2, look.color);
    line(ctx, gx + 5 + recoil, gy - 19, gx + 23 + recoil, gy - 19, '#2a2a2a', 2);
    rect(ctx, gx + 21 + recoil, gy - 20, 3, 3, '#1a1a1a');
    if (era >= 7) {
      rect(ctx, gx - 6, gy - 23, 5, 3, '#6ae0ff');
      rect(ctx, gx - 5, gy - 24, 3, 1, '#c8f6ff');
    } else rect(ctx, gx - 4, gy - 23, 4, 2, '#3a3a32'); // hatch
    if (anim === 'attack' && frame === 1) {
      ellipse(ctx, gx + 27, gy - 19, 3, 2, '#ffd040');
      rect(ctx, gx + 26, gy - 19, 3, 1, '#fff6c0');
    }
  }
  outline(c);
  return { canvas: c, ax: gx, ay: gy };
}

/** Boats and ships: a hull on the water, sails in team colour early on, grey steel later. */
function shipSprite(look: UnitLook, anim: Anim, frame: number): Sprite {
  const [c, ctx] = makeCanvas(64, 52);
  const gx = 30;
  const gy = 44;
  const { kind, era } = look;
  const small = kind === 'fisher';
  const len = small ? 14 : kind === 'transport' ? 24 : 22;
  const steel = era >= 5;
  const hull = steel ? (era >= 6 ? '#8a9299' : '#4a4c50') : '#7a5a3a';
  // Water ripples round the hull.
  ellipse(ctx, gx, gy - 1, len + 4, 4, 'rgba(220,240,255,0.35)');
  const bob = anim === 'walk' ? frame % 2 : 0;
  const top = gy - 6 - bob;
  for (let k = 0; k < 5; k++) rect(ctx, gx - len + k * 2, top + k, (len - k * 2) * 2, 1, k === 0 ? shadeHex(hull, 1.25) : k > 3 ? shadeHex(hull, 0.7) : hull);
  rect(ctx, gx + len - 2, top - 1, 4, 3, shadeHex(hull, 0.9)); // bow
  if (!steel) {
    // Mast and sail.
    const h = small ? 12 : 22;
    line(ctx, gx, top, gx, top - h, '#4a3424', 2);
    rect(ctx, gx - (small ? 4 : 8), top - h + 2, small ? 8 : 16, Math.round(h * 0.6), look.color);
    rect(ctx, gx - (small ? 4 : 8), top - h + 2, small ? 8 : 16, 1, shadeHex(look.color, 1.3));
    if (kind === 'warship' || kind === 'siegeship') for (let x = gx - len + 4; x < gx + len - 4; x += 4) line(ctx, x, top + 3, x - 2, top + 7, '#3a2a1a', 1);
    if (kind === 'siegeship') rect(ctx, gx + 8, top - 4, 6, 4, '#5e4020');
  } else {
    // Superstructure, funnel and a gun.
    rect(ctx, gx - 6, top - 7, 12, 7, shadeHex(hull, 1.15));
    rect(ctx, gx - 6, top - 3, 12, 2, look.color);
    rect(ctx, gx - 12, top - 10, 4, 10, '#2a2a2a');
    if (kind !== 'fisher' && kind !== 'transport') line(ctx, gx + 8, top - 3, gx + 18, top - 5, '#1a1a1a', 2);
  }
  if (anim === 'attack' && frame === 1 && kind !== 'fisher' && kind !== 'transport') ellipse(ctx, gx + len + 2, top - 4, 3, 2, '#ffd040');
  outline(c);
  return { canvas: c, ax: gx, ay: gy };
}

/** The modern fleet's special hulls: a low cigar with a tower, a long flat deck, a hull carrying slanted launch tubes. */
function fleetSprite(look: UnitLook, anim: Anim, frame: number): Sprite {
  const [c, ctx] = makeCanvas(68, 52);
  const gx = 33;
  const gy = 44;
  const { kind, era, color } = look;
  const hull = kind === 'submarine' ? (era >= 7 ? '#30363f' : '#454b50') : era >= 7 ? '#6d7680' : '#8a9299';
  const bob = anim === 'walk' ? frame % 2 : 0;
  const len = kind === 'carrier' ? 30 : 25;
  const top = gy - (kind === 'submarine' ? 5 : 7) - bob;
  ellipse(ctx, gx, gy - 1, len + 2, 4, 'rgba(220,240,255,0.35)');
  if (kind === 'submarine') {
    ellipse(ctx, gx, top + 3, len - 2, 4, hull);
    line(ctx, gx - len + 8, top, gx + len - 10, top, shadeHex(hull, 1.5), 1);
    rect(ctx, gx - 4, top - 8, 11, 8, shadeHex(hull, 1.15)); // tower
    rect(ctx, gx - 4, top - 5, 11, 2, color);
    line(ctx, gx + 3, top - 8, gx + 3, top - 15, '#2a2d30', 2); // periscope
    rect(ctx, gx + 3, top - 16, 4, 2, '#2a2d30');
    rect(ctx, gx - len + 1, top - 3, 3, 6, shadeHex(hull, 0.8)); // rudder
  } else {
    for (let k = 0; k < 6; k++) rect(ctx, gx - len + k * 2, top + k, (len - k * 2) * 2 + 2, 1, k === 0 ? shadeHex(hull, 1.25) : k > 4 ? shadeHex(hull, 0.7) : hull);
    if (kind === 'carrier') {
      rect(ctx, gx - len - 1, top - 2, len * 2 + 4, 3, '#3d4247'); // flight deck
      for (let x = gx - len + 3; x < gx + len; x += 6) rect(ctx, x, top - 1, 3, 1, '#e8e4d0');
      rect(ctx, gx + 2, top - 11, 9, 9, shadeHex(hull, 1.15)); // island
      rect(ctx, gx + 2, top - 6, 9, 2, color);
      line(ctx, gx + 6, top - 11, gx + 6, top - 17, '#2a2d30', 1);
      for (const x of [gx - 22, gx - 11, gx + 18]) {
        rect(ctx, x, top - 4, 7, 2, color);
        line(ctx, x + 2, top - 6, x + 4, top - 2, shadeHex(color, 1.3), 1);
      }
    } else {
      rect(ctx, gx + 6, top - 9, 9, 9, shadeHex(hull, 1.15)); // bridge
      rect(ctx, gx + 6, top - 4, 9, 2, color);
      line(ctx, gx + 10, top - 9, gx + 10, top - 16, '#2a2d30', 1);
      for (const x of [gx - 20, gx - 12, gx - 4]) {
        line(ctx, x, top - 1, x + 8, top - 9, '#2e3338', 4); // tubes
        line(ctx, x + 7, top - 8, x + 8, top - 9, color, 3);
      }
    }
  }
  if (anim === 'attack' && frame === 1 && kind === 'missileship') ellipse(ctx, gx + 2, top - 13, 4, 3, '#ffd040');
  outline(c);
  return { canvas: c, ax: gx, ay: gy };
}

function siegeSprite(look: UnitLook, anim: Anim, frame: number): Sprite {
  const [c, ctx] = makeCanvas(56, 48);
  const gx = 26;
  const gy = 42;
  groundShadow(ctx, gx, gy - 1, 18, 4.5);
  const era = look.era;
  const wheel = (x: number, r: number, spin: number) => {
    ellipse(ctx, x, gy - r, r, r, '#4a3018');
    ellipse(ctx, x, gy - r, r - 1, r - 1, '#8a6234');
    const a = spin * 0.8;
    line(ctx, x - Math.cos(a) * (r - 1), gy - r - Math.sin(a) * (r - 1), x + Math.cos(a) * (r - 1), gy - r + Math.sin(a) * (r - 1), '#4a3018', 1);
    rect(ctx, x, gy - r, 1, 1, '#2a1a0e');
  };
  const spin = anim === 'walk' ? frame : 0;
  if (era <= 3) {
    // Wooden thrower: frame, arm and counterweight/basket.
    rect(ctx, gx - 16, gy - 9, 32, 3, '#6e4a28');
    rect(ctx, gx - 16, gy - 9, 32, 1, '#9a6e40');
    line(ctx, gx - 4, gy - 8, gx, gy - 22, '#5a3a1e', 2);
    line(ctx, gx + 4, gy - 8, gx, gy - 22, '#5a3a1e', 2);
    const armA = anim === 'attack' ? [-0.4, 1.2, 0.9][frame] : -0.4;
    const ex = gx + Math.cos(Math.PI + armA) * 16;
    const ey = gy - 22 + Math.sin(Math.PI + armA) * 16;
    line(ctx, gx - (ex - gx) * 0.35, gy - 22 - (ey - gy + 22) * 0.35, ex, ey, '#8a6234', 2);
    if (era >= 3) rect(ctx, gx - (ex - gx) * 0.35 - 3, gy - 22 - (ey - gy + 22) * 0.35, 6, 6, '#4a4a4e');
    if (!(anim === 'attack' && frame >= 1)) ellipse(ctx, ex, ey, 2, 2, '#8a8a8a');
    rect(ctx, gx - 6, gy - 12, 12, 3, look.color);
    wheel(gx - 12, 4, spin);
    wheel(gx + 12, 4, spin);
  } else if (era <= 5) {
    // Bombard / field gun.
    const rec = anim === 'attack' && frame === 1 ? -2 : 0;
    rect(ctx, gx - 14, gy - 10, 22, 4, '#6e4a28');
    line(ctx, gx - 10 + rec, gy - 14, gx + 14 + rec, gy - 19, era === 5 ? '#3e4430' : '#4a4a50', 5);
    line(ctx, gx - 10 + rec, gy - 16, gx + 14 + rec, gy - 21, era === 5 ? '#5a6440' : '#6a6a72', 1);
    ellipse(ctx, gx + 15 + rec, gy - 19, 2, 3, '#1a1a1a');
    rect(ctx, gx - 8, gy - 10, 10, 2, look.color);
    if (anim === 'attack' && frame === 1) {
      ellipse(ctx, gx + 20, gy - 21, 4, 3, '#ffd040');
      ellipse(ctx, gx + 24, gy - 24, 4, 3, 'rgba(210,210,210,0.85)');
    }
    wheel(gx - 6, 6, spin);
  } else {
    // Rocket battery truck / plasma mortar platform.
    rect(ctx, gx - 20, gy - 14, 40, 7, era >= 7 ? '#5a6a7a' : '#4e5a36');
    rect(ctx, gx - 20, gy - 14, 40, 1, era >= 7 ? '#7a8a9a' : '#66744a');
    rect(ctx, gx + 10, gy - 21, 10, 7, era >= 7 ? '#4a5a6a' : '#3e4830');
    rect(ctx, gx + 13, gy - 20, 6, 3, '#8ab0c8');
    for (let k = 0; k < 3; k++) line(ctx, gx - 18, gy - 17 - k * 3, gx + 6, gy - 22 - k * 3, '#3a3a3a', 2);
    rect(ctx, gx - 12, gy - 14, 14, 2, look.color);
    if (anim === 'attack' && frame === 1) {
      ellipse(ctx, gx + 9, gy - 26, 3, 2, era >= 7 ? '#a0f0ff' : '#ffd040');
      ellipse(ctx, gx - 20, gy - 18, 4, 3, 'rgba(210,210,210,0.85)');
    }
    for (const x of [-14, 0, 14]) {
      ellipse(ctx, gx + x, gy - 4, 4, 4, '#1e1e1e');
      ellipse(ctx, gx + x, gy - 4, 2, 2, '#5a5a5a');
    }
  }
  outline(c);
  return { canvas: c, ax: gx, ay: gy };
}

/** Aircraft hover ALTITUDE px above their ground point; the shadow stays below. */
export const ALTITUDE = 30;

function aircraftSprite(look: UnitLook, anim: Anim, frame: number, tick: number): Sprite {
  const [c, ctx] = makeCanvas(56, 72);
  const gx = 28;
  const gy = 66;
  groundShadow(ctx, gx, gy - 1, 12, 3);
  const y = gy - ALTITUDE - 10;
  const jet = look.era >= 7;
  const body = jet ? '#7a8a9a' : '#5a6440';
  const [b2, ctx2] = makeCanvas(56, 72);
  if (jet) {
    for (let k = 0; k < 9; k++) rect(ctx2, gx - 10 + k, y - 4 + k, 22 - k * 2, 1, shadeHex(body, 0.9));
    rect(ctx2, gx - 16, y, 32, 4, body);
    rect(ctx2, gx - 16, y, 32, 1, shadeHex(body, 1.3));
    rect(ctx2, gx + 6, y - 1, 6, 2, '#8ab0c8');
    rect(ctx2, gx - 8, y + 1, 10, 2, look.color);
    rect(ctx2, gx - 18, y + 1, 2 + (tick % 2), 2, '#ffb040');
    if (anim === 'attack' && frame === 1) ellipse(ctx2, gx + 18, y + 2, 2, 1, '#a0f0ff');
  } else {
    ellipse(ctx2, gx + 4, y + 2, 9, 5, body);
    ellipse(ctx2, gx + 9, y + 1, 4, 3, '#8ab0c8');
    rect(ctx2, gx - 18, y, 16, 3, body);
    rect(ctx2, gx - 20, y - 4, 3, 7, body);
    rect(ctx2, gx - 4, y + 2, 9, 2, look.color);
    line(ctx2, gx - 4, y + 8, gx + 12, y + 8, '#2a2a2a', 1);
    rect(ctx2, gx + 4, y - 4, 1, 3, '#1a1a1a');
    // Rotor blur alternates between two blade positions.
    if (tick % 2) line(ctx2, gx - 14, y - 5, gx + 22, y - 5, 'rgba(30,30,30,0.85)', 1);
    else line(ctx2, gx - 8, y - 6, gx + 16, y - 4, 'rgba(30,30,30,0.85)', 1);
    if (anim === 'attack' && frame === 1) ellipse(ctx2, gx + 14, y + 6, 2, 1, '#ffd040');
  }
  outline(b2);
  ctx.drawImage(b2, 0, 0);
  return { canvas: c, ax: gx, ay: gy };
}

/** Aeroplanes seen from the side: propeller fighter and bomber, jets, heavy bomber, flying wing. */
function planeSprite(look: UnitLook, anim: Anim, frame: number, tick: number): Sprite {
  const [c, ctx] = makeCanvas(64, 76);
  const gx = 32;
  const gy = 70;
  const big = look.kind === 'bomber';
  groundShadow(ctx, gx, gy - 1, big ? 16 : 11, 3);
  const y = gy - ALTITUDE - 12;
  const [b2, g] = makeCanvas(64, 76);
  const spinning = (x: number) => rect(g, x, y - (tick % 2 ? 5 : 3), 1, tick % 2 ? 11 : 7, '#3a2a1a');
  if (look.era <= 5) {
    // Propeller aeroplanes: a pale fighter, a khaki bomber with an engine on the wing and a twin tail.
    const len = big ? 24 : 16;
    const body = big ? '#878062' : '#a3abb0';
    for (let k = 0; k < 6; k++) rect(g, gx - len + k * 2, y - 3 + k, len * 2 - k * 3, 1, shadeHex(body, 1.2 - k * 0.1));
    for (let k = 0; k < (big ? 9 : 6); k++) rect(g, gx - 5 + k, y + 2 + k, big ? 11 : 9, 1, shadeHex(body, 0.8));
    rect(g, gx - len - 1, y - (big ? 11 : 9), big ? 6 : 5, big ? 9 : 7, look.color);
    rect(g, gx + len - 4, y - 3, 4, 6, big ? '#8ab0c8' : look.color);
    rect(g, gx - (big ? -8 : 2), y - 6, 7, 3, '#8ab0c8');
    if (big) rect(g, gx + 2, y + 3, 11, 5, '#4d565d');
    spinning(gx + (big ? 14 : len + 1));
  } else {
    const dark = look.era >= 7;
    const body = dark ? '#3a414c' : big ? '#6b7364' : '#8b949b';
    const len = big ? 25 : 20;
    for (let k = 0; k < 6; k++) rect(g, gx - len + k, y - 3 + k, len * 2 - k * (dark ? 5 : 3), 1, shadeHex(body, 1.25 - k * 0.12));
    for (let k = 0; k < 9; k++) rect(g, gx - 10 + k * 2 - (big ? 4 : 6), y + 2 + k, big ? 12 - k : 10 - k, 1, shadeHex(body, 0.8));
    for (let k = 0; k < 8; k++) rect(g, gx - len + Math.round(k / 2), y - 4 - k, 8 - k, 1, k > 4 ? look.color : body);
    rect(g, gx + len - 14, y - 5, 7, 3, '#8ab0c8');
    rect(g, gx - 6, y - 2, 9, 2, look.color);
    rect(g, gx - len - 3, y - 1, 2 + (tick % 2), 2, dark ? '#6ad8ff' : '#ffb040');
  }
  if (anim === 'attack' && frame === 1 && !big) ellipse(g, gx + 23, y + 1, 3, 2, look.era >= 7 ? '#a0f0ff' : '#ffd040');
  outline(b2);
  ctx.drawImage(b2, 0, 0);
  return { canvas: c, ax: gx, ay: gy };
}

/** Recon drone: a quadcopter with a camera ball, later a finned disc on a ring of light. */
function droneSprite(look: UnitLook, tick: number): Sprite {
  const [c, ctx] = makeCanvas(56, 72);
  const gx = 28;
  const gy = 66;
  groundShadow(ctx, gx, gy - 1, 9, 2);
  const y = gy - ALTITUDE - 6;
  const [b2, ctx2] = makeCanvas(56, 72);
  if (look.era >= 7) {
    ellipse(ctx2, gx, y + 1, 13, 5, '#59626c');
    ellipse(ctx2, gx, y, 12, 4, '#dfe5e8');
    ellipse(ctx2, gx, y - 2, 6, 3, '#aab6bd');
    rect(ctx2, gx - 11, y, 5, 2, look.color);
    rect(ctx2, gx + 7, y, 5, 2, look.color);
    ellipse(ctx2, gx, y + 5, 6, 1, tick % 2 ? '#8fe6ff' : '#58c8ff');
  } else {
    line(ctx2, gx - 13, y - 3, gx + 13, y + 3, '#3c4248', 2);
    line(ctx2, gx + 13, y - 3, gx - 13, y + 3, '#3c4248', 2);
    ellipse(ctx2, gx, y, 7, 4, '#c9ced1');
    rect(ctx2, gx - 5, y - 2, 10, 2, look.color);
    ellipse(ctx2, gx + 1, y + 5, 3, 2, '#1c1d20');
    rect(ctx2, gx + 2, y + 5, 1, 1, '#8fd8f0');
    for (const [dx, dy] of [[-13, -3], [13, -3], [-13, 3], [13, 3]]) {
      rect(ctx2, gx + dx, y + dy - 3, 1, 3, '#1c1d20');
      const w = tick % 2 ? 6 : 4;
      line(ctx2, gx + dx - w, y + dy - 4, gx + dx + w, y + dy - 4, 'rgba(40,44,48,0.8)', 1);
    }
  }
  outline(b2);
  ctx.drawImage(b2, 0, 0);
  return { canvas: c, ax: gx, ay: gy };
}

/** Flak vehicles: raised guns on a lorry, rockets on tracks, or a pulse dish. */
function flakSprite(look: UnitLook, anim: Anim, frame: number): Sprite {
  const [c, ctx] = makeCanvas(56, 50);
  const gx = 26;
  const gy = 44;
  groundShadow(ctx, gx, gy - 1, 19, 5);
  const era = look.era;
  const hull = era >= 7 ? '#a9afb4' : '#59603f';
  if (era <= 5) {
    rect(ctx, gx - 18, gy - 12, 36, 5, hull);
    rect(ctx, gx + 6, gy - 21, 8, 10, shadeHex(hull, 1.15));
    rect(ctx, gx + 8, gy - 19, 5, 4, '#8ab0c8');
    rect(ctx, gx + 6, gy - 13, 8, 2, look.color);
    for (const x of [-12, -4, 12]) ellipse(ctx, gx + x, gy - 4, 4, 4, '#1e1e1e');
  } else {
    treads(ctx, gx - 19, gy - 8, 38, anim === 'walk' ? frame : 0);
    rect(ctx, gx - 17, gy - 14, 34, 6, hull);
    rect(ctx, gx - 6, gy - 18, 12, 4, look.color);
  }
  for (const o of era === 6 ? [0, 4, 8] : era >= 7 ? [2] : [0, 4]) {
    line(ctx, gx - 12 + o, gy - 15, gx + 2 + o, gy - 34, era === 6 ? '#e2dfd5' : era >= 7 ? '#6ad8ff' : '#2a2a2a', era >= 7 ? 3 : 2);
    if (era === 6) rect(ctx, gx + 2 + o, gy - 36, 2, 3, '#a83a2a');
  }
  if (anim === 'attack' && frame === 1) ellipse(ctx, gx + 6, gy - 37, 3, 3, era >= 7 ? '#a0f0ff' : '#ffd040');
  outline(c);
  return { canvas: c, ax: gx, ay: gy };
}

/** A horse and a two-wheeled cart heaped with salt. */
function cartSprite(look: UnitLook, anim: Anim, frame: number): Sprite {
  const [c, ctx] = makeCanvas(64, 44);
  const gx = 32;
  const gy = 38;
  groundShadow(ctx, gx, gy - 1, 26, 5);
  // Horse in the shafts.
  const step = anim === 'walk' && frame % 2 ? 2 : 0;
  for (const x of [8, 11, 20, 23]) line(ctx, gx + x, gy - 10, gx + x + (x % 2 ? step : -step), gy - 1, '#5a3a22', 2);
  ellipse(ctx, gx + 15, gy - 13, 10, 5, '#7a4e2c');
  line(ctx, gx + 22, gy - 15, gx + 27, gy - 24, '#7a4e2c', 5);
  ellipse(ctx, gx + 29, gy - 24, 4, 2, '#7a4e2c');
  rect(ctx, gx + 11, gy - 18, 7, 6, look.color);
  line(ctx, gx - 4, gy - 11, gx + 18, gy - 11, '#8a6238', 2);
  // Cart, salt and wheel.
  ellipse(ctx, gx - 14, gy - 17, 11, 6, '#f4f2ea');
  rect(ctx, gx - 27, gy - 16, 25, 7, '#8a6238');
  rect(ctx, gx - 27, gy - 14, 25, 2, look.color);
  ellipse(ctx, gx - 14, gy - 7, 7, 7, '#5f4122');
  ellipse(ctx, gx - 14, gy - 7, 5, 5, '#a87c4a');
  ellipse(ctx, gx - 14, gy - 7, 2, 2, '#3a2816');
  outline(c);
  return { canvas: c, ax: gx, ay: gy };
}

/** Launcher trucks: a tilted block of rocket tubes, or one great missile on its rail. */
function launcherSprite(look: UnitLook, anim: Anim, frame: number): Sprite {
  const [c, ctx] = makeCanvas(64, 50);
  const gx = 32;
  const gy = 44;
  groundShadow(ctx, gx, gy - 1, 24, 5);
  const late = look.era >= 7;
  const hull = late ? '#a9afb4' : '#59603f';
  if (late) treads(ctx, gx - 22, gy - 8, 44, anim === 'walk' ? frame : 0);
  else for (const x of [-17, -8, 4, 15]) ellipse(ctx, gx + x, gy - 4, 4, 4, '#1e1e1e');
  rect(ctx, gx - 22, gy - 13, 44, 5, hull);
  rect(ctx, gx + 12, gy - 22, 10, 10, shadeHex(hull, 1.15));
  rect(ctx, gx + 16, gy - 20, 5, 4, late ? '#6ad8ff' : '#8ab0c8');
  rect(ctx, gx - 22, gy - 11, 44, 2, look.color);
  if (look.kind === 'salvotruck') {
    for (let i = 0; i < 4; i++) line(ctx, gx - 16 + i * 4, gy - 15, gx - 4 + i * 4, gy - 31, i % 2 ? shadeHex(hull, 0.75) : shadeHex(hull, 1.25), 4);
    for (let i = 0; i < 4; i++) ellipse(ctx, gx - 4 + i * 4, gy - 32, 2, 2, late ? '#6ad8ff' : '#a83a2a');
  } else {
    line(ctx, gx - 18, gy - 14, gx + 6, gy - 30, shadeHex(hull, 0.7), 3);
    if (!(anim === 'attack' && frame === 1)) {
      line(ctx, gx - 18, gy - 19, gx + 5, gy - 34, '#e2dfd5', 6);
      line(ctx, gx + 5, gy - 34, gx + 10, gy - 37, late ? '#6ad8ff' : '#a83a2a', 4);
      line(ctx, gx - 20, gy - 24, gx - 15, gy - 15, look.color, 3);
    }
  }
  if (anim === 'attack' && frame === 1) ellipse(ctx, gx - 18, gy - 17, 4, 4, '#ffd040');
  outline(c);
  return { canvas: c, ax: gx, ay: gy };
}

/** Build one animation frame (facing right). `tick` drives rotor/exhaust flicker. */
export function unitFrame(look: UnitLook, anim: Anim, frame: number, tick = 0): Sprite {
  const { kind, faction } = look;
  if (kindDef(kind, faction).role === 'cavalry') return horseRider(look, anim, frame);
  if (kind === 'tank') return tankSprite(look, anim, frame);
  if (kind === 'saltcart') return cartSprite(look, anim, frame);
  if (isSiege(kind)) return siegeSprite(look, anim, frame);
  if (kind === 'aircraft') return aircraftSprite(look, anim, frame, tick);
  if (kind === 'fighter' || kind === 'bomber') return planeSprite(look, anim, frame, tick);
  if (kind === 'flaktrack') return flakSprite(look, anim, frame);
  if (kind === 'salvotruck' || kind === 'missiletruck') return launcherSprite(look, anim, frame);
  if (kind === 'drone') return droneSprite(look, tick);
  if (kind === 'submarine' || kind === 'carrier' || kind === 'missileship') return fleetSprite(look, anim, frame);
  if (kind === 'fisher' || kind === 'warship' || kind === 'siegeship' || kind === 'transport' || kind === 'destroyer') return shipSprite(look, anim, frame);
  return humanoid(look, anim, frame);
}

/** Which inputs change a unit's art (for the sprite cache key). */
export function lookKey(look: UnitLook): string {
  const { kind, era, faction, tool } = look;
  if (kind === 'unique') return `${kind}|${faction}|${era >= 5 ? 1 : 0}`;
  if (kind === 'worker') return `${kind}|${era >= 5 ? 2 : era >= 3 ? 1 : 0}|${tool}`;
  if (kind === 'hero' || kind === 'healer') return `${kind}|${era >= 5 ? 1 : 0}`;
  if (kind === 'cavalry') return `${kind}|${Math.min(era, 4)}`;
  if (isSiege(kind)) return `${kind}|${era <= 3 ? (era >= 3 ? 1 : 0) : era <= 5 ? 2 : era >= 7 ? 4 : 3}`;
  return `${kind}|${era}`;
}
