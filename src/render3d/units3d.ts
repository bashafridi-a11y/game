import { Group, Mesh, type BufferGeometry } from 'three';
import { isSiege, kindDef, type EntityKind } from '../entities/types';
import { MAT, MAT_GLOW, MAT_SHINY, ball, box, cone, cyl, merge, part, rock, shade, sphere } from './kit';

/**
 * Animated low-poly unit models. Each unit is a small rig (legs, torso,
 * head, arms with held items; horses, treads, turrets and rotors for the
 * rest) posed every frame from what the simulation says the unit is doing.
 * All designs are original to Nations Through Fire.
 */
export type Anim3 = 'idle' | 'walk' | 'attack' | 'work';
export type Tool3 = 'none' | 'axe' | 'pick' | 'basket' | 'hammer' | 'hoe';

export interface Look3 {
  kind: EntityKind;
  era: number;
  faction: string;
  team: string;
}

/** Hover height of aircraft, in world units. */
export const AIR_ALT = 0.75;

const SKIN = '#e0b48a';
const G = (g: BufferGeometry, mat = MAT) => {
  const m = new Mesh(g, mat);
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
};
const pivot = (x: number, y: number, z: number, ...kids: Mesh[]) => {
  const g = new Group();
  g.position.set(x, y, z);
  g.add(...kids);
  return g;
};

type Grip = 'swing' | 'spear' | 'bow' | 'sling' | 'gun' | 'launcher' | 'staff' | 'tool' | 'none';

interface Gear {
  grip: Grip;
  body: string; // torso material colour ('team' = team colour)
  legs: string;
  head: 'hair' | 'hood' | 'cap' | 'helm' | 'plume' | 'tricorn' | 'beret' | 'visor' | 'crown' | 'straw' | 'hardhat';
  weapon: () => BufferGeometry | null; // in right-arm space; hand at y = -0.26
  shield?: boolean;
  cape?: boolean;
  scale?: number;
  shiny?: boolean;
}

// Weapons, built in right-arm space (arm hangs along -Y, forward = +X).
const H = -0.26;
const sword = (len: number, col = '#d8d8e0') => () =>
  merge([
    part(box(0.03, 0.06, 0.03), '#6a4a2a', { p: [0.0, H, 0] }),
    part(box(0.02, 0.02, 0.12), '#b08a3a', { p: [0.03, H, 0] }),
    part(box(len, 0.035, 0.012), col, { p: [0.04 + len / 2, H, 0] }),
  ]);
const clubW = () => merge([part(cyl(0.02, 0.035, 0.3, 5), '#6e4a28', { p: [0.13, H, 0], r: [0, 0, -Math.PI / 2] }), part(ball(0.05), '#8a6234', { p: [0.28, H, 0] })]);
const axeW = (big: boolean) => () =>
  merge([
    part(cyl(0.015, 0.015, big ? 0.45 : 0.32, 5), '#7a5030', { p: [big ? 0.18 : 0.12, H, 0], r: [0, 0, -Math.PI / 2] }),
    part(box(big ? 0.1 : 0.07, big ? 0.14 : 0.09, 0.015), '#c8c8d0', { p: [big ? 0.38 : 0.26, H + 0.05, 0] }),
  ]);
const pickW = () => merge([part(cyl(0.015, 0.015, 0.3, 5), '#7a5030', { p: [0.12, H, 0], r: [0, 0, -Math.PI / 2] }), part(box(0.03, 0.22, 0.02), '#9a9aa4', { p: [0.27, H, 0], r: [0, 0, 0.3] })]);
const hammerW = () => merge([part(cyl(0.015, 0.015, 0.22, 5), '#7a5030', { p: [0.09, H, 0], r: [0, 0, -Math.PI / 2] }), part(box(0.05, 0.1, 0.05), '#6a6a72', { p: [0.2, H, 0] })]);
const basketW = () => merge([part(cyl(0.08, 0.06, 0.08, 8), '#b88a4a', { p: [0.04, H - 0.02, 0.06] }), part(ball(0.025), '#d43a52', { p: [0.03, H + 0.03, 0.06] }), part(ball(0.025), '#d43a52', { p: [0.07, H + 0.03, 0.04] })]);
const spearW = (len: number, tip = '#d8d8e0', pennant?: string) => () =>
  merge([
    part(cyl(0.012, 0.012, len, 5), '#8a6234', { p: [0.0, H, 0], r: [Math.PI / 2, 0, 0] }).rotateY(0).translate(0, 0, 0),
    part(cone(0.025, 0.09, 5), tip, { p: [0, H, len / 2 + 0.04], r: [Math.PI / 2, 0, 0] }),
    ...(pennant ? [part(box(0.012, 0.06, 0.09), pennant, { p: [0, H + 0.04, len / 2 - 0.08] })] : []),
  ]).rotateY(-Math.PI / 2);
const bowW = (cross: boolean) => () =>
  cross
    ? merge([part(box(0.28, 0.035, 0.04), '#6e4a28', { p: [0.12, H, 0] }), part(box(0.03, 0.02, 0.22), '#4a3a2a', { p: [0.22, H, 0] })])
    : merge([part(cyl(0.012, 0.012, 0.5, 5), '#7a5030', { p: [0.06, H, 0], r: [0, 0, 0] }), part(cyl(0.003, 0.003, 0.48, 3), '#e8e0c8', { p: [0.02, H, 0] })]);
const slingW = () => merge([part(cyl(0.006, 0.006, 0.18, 3), '#a08050', { p: [0, H - 0.09, 0] }), part(ball(0.03), '#7a7a7a', { p: [0, H - 0.18, 0] })]);
const gunW = (len: number, stock: string, metal = '#2a2a2e', scope = false) => () =>
  merge([
    part(box(0.12, 0.045, 0.035), stock, { p: [-0.02, H, 0] }),
    part(box(len, 0.025, 0.025), metal, { p: [0.04 + len / 2, H + 0.01, 0] }),
    ...(scope ? [part(cyl(0.015, 0.015, 0.1, 6), '#1a1a1a', { p: [0.1, H + 0.045, 0], r: [0, 0, Math.PI / 2] })] : []),
  ]);
const launcherW = () => merge([part(cyl(0.04, 0.04, 0.5, 8), '#4e5a36', { p: [0.05, H + 0.02, 0], r: [0, 0, Math.PI / 2] }), part(cyl(0.045, 0.045, 0.04, 8), '#1a1a1a', { p: [0.3, H + 0.02, 0], r: [0, 0, Math.PI / 2] })]);
const staffW = (glow: string) => () => merge([part(cyl(0.012, 0.012, 0.6, 5), '#6e4a28', { p: [0, H + 0.12, 0] }), part(ball(0.04, 1), glow, { p: [0, H + 0.44, 0] })]);
const bombW = () => merge([part(ball(0.05, 1), '#2a2a2e', { p: [0.02, H - 0.02, 0] }), part(box(0.01, 0.05, 0.01), '#ff9a30', { p: [0.02, H + 0.04, 0] })]);

function gearFor(look: Look3): Gear {
  const { kind, era, faction } = look;
  switch (kind) {
    case 'worker':
      return { grip: 'tool', body: era >= 5 ? '#d8a030' : 'team', legs: era >= 5 ? '#3a4a6a' : '#5a4630', head: era >= 5 ? 'hardhat' : era >= 3 ? 'cap' : 'straw', weapon: () => null };
    case 'melee':
      if (era === 0) return { grip: 'swing', body: '#8a6a44', legs: '#6a4a2e', head: 'hair', weapon: clubW };
      if (era === 1) return { grip: 'spear', body: 'team', legs: '#5a4630', head: 'cap', weapon: spearW(0.7), shield: true };
      if (era === 2) return { grip: 'swing', body: '#9a9aa4', legs: '#5a4630', head: 'helm', weapon: sword(0.3), shield: true, shiny: true };
      if (era === 3) return { grip: 'swing', body: '#b8b8c4', legs: '#8a8a94', head: 'plume', weapon: sword(0.36), shield: true, shiny: true };
      if (era === 4) return { grip: 'spear', body: 'team', legs: '#3a3a44', head: 'helm', weapon: spearW(0.95) };
      if (era <= 6) return { grip: 'gun', body: '#5e6a44', legs: '#4e5a36', head: era === 5 ? 'cap' : 'helm', weapon: gunW(0.3, '#6a4a2a') };
      return { grip: 'gun', body: '#6a7484', legs: '#4a5260', head: 'visor', weapon: gunW(0.32, '#3a3a40', '#6ae0ff'), shiny: true };
    case 'ranged':
      if (era === 0) return { grip: 'sling', body: '#8a6a44', legs: '#6a4a2e', head: 'hair', weapon: slingW };
      if (era <= 2) return { grip: 'bow', body: 'team', legs: '#5a4630', head: era === 2 ? 'hood' : 'cap', weapon: bowW(false) };
      if (era === 3) return { grip: 'gun', body: '#9a9aa4', legs: '#5a4630', head: 'helm', weapon: bowW(true) };
      if (era === 4) return { grip: 'gun', body: 'team', legs: '#e8e0c8', head: 'tricorn', weapon: gunW(0.36, '#7a5030', '#4a4a4e') };
      if (era === 5) return { grip: 'gun', body: '#5e6a44', legs: '#4e5a36', head: 'cap', weapon: gunW(0.36, '#6a4a2a', '#2a2a2e', true) };
      if (era === 6) return { grip: 'launcher', body: '#5e6a44', legs: '#4e5a36', head: 'helm', weapon: launcherW };
      return { grip: 'gun', body: '#6a7484', legs: '#4a5260', head: 'visor', weapon: gunW(0.4, '#3a3a40', '#9ad8ff', true), shiny: true };
    case 'healer':
      return { grip: 'staff', body: era >= 5 ? '#f0f2f0' : '#e8dcc0', legs: era >= 5 ? '#f0f2f0' : '#e8dcc0', head: 'hood', weapon: staffW(era >= 5 ? '#6ad8ff' : '#6aff8a') };
    case 'unique':
      if (faction === 'ashen') return { grip: 'swing', body: '#8a5a34', legs: '#5a3a24', head: 'hair', weapon: axeW(true), scale: 1.08 };
      if (faction === 'tide') return { grip: 'spear', body: '#2a6a8a', legs: '#3a3a44', head: 'cap', weapon: spearW(0.8, '#e8e8f0') };
      return { grip: 'sling', body: '#7a7a84', legs: '#4a4a52', head: 'helm', weapon: bombW, shiny: true };
    case 'hero':
      return era >= 5
        ? { grip: 'gun', body: 'team', legs: '#2a2a30', head: 'beret', weapon: gunW(0.18, '#3a3a3a', '#8a8a92'), cape: true, scale: 1.2 }
        : { grip: 'swing', body: '#c8c8d4', legs: '#8a8a94', head: 'crown', weapon: sword(0.42, '#eaeaf2'), cape: true, scale: 1.2, shiny: true };
    default:
      return { grip: 'none', body: 'team', legs: '#5a4630', head: 'hair', weapon: () => null };
  }
}

function headGeo(kind: Gear['head'], team: string, era: number): BufferGeometry {
  const ps = [part(box(0.13, 0.13, 0.13), SKIN, { p: [0, 0.065, 0] }), part(box(0.02, 0.025, 0.03), '#1a1410', { p: [0.066, 0.08, -0.03] }), part(box(0.02, 0.025, 0.03), '#1a1410', { p: [0.066, 0.08, 0.03] })];
  const hat = (c: string, h = 0.05) => part(box(0.15, h, 0.15), c, { p: [0, 0.13 + h / 2 - 0.01, 0] });
  switch (kind) {
    case 'hair': ps.push(part(box(0.14, 0.05, 0.14), '#3a2414', { p: [-0.005, 0.13, 0] }), part(box(0.04, 0.1, 0.14), '#3a2414', { p: [-0.055, 0.08, 0] })); break;
    case 'straw': ps.push(part(cyl(0.14, 0.14, 0.015, 10), '#d8b866', { p: [0, 0.13, 0] }), part(cyl(0.06, 0.07, 0.05, 8), '#c8a656', { p: [0, 0.16, 0] })); break;
    case 'cap': ps.push(hat(shade(team, 0.7)), part(box(0.06, 0.015, 0.1), shade(team, 0.6), { p: [0.09, 0.13, 0] })); break;
    case 'hood': ps.push(part(box(0.16, 0.16, 0.16), era >= 5 ? '#e8ece8' : '#7a8a5a', { p: [-0.01, 0.075, 0] }), part(box(0.02, 0.1, 0.1), SKIN, { p: [0.075, 0.06, 0] })); break;
    case 'helm': ps.push(hat(era >= 5 ? '#4e5a36' : '#a8a8b2', 0.06), part(box(0.15, 0.05, 0.02), era >= 5 ? '#4e5a36' : '#a8a8b2', { p: [0, 0.1, 0.075] }), part(box(0.15, 0.05, 0.02), era >= 5 ? '#4e5a36' : '#a8a8b2', { p: [0, 0.1, -0.075] })); break;
    case 'plume': ps.push(hat('#b8b8c4', 0.06), part(box(0.1, 0.08, 0.03), team, { p: [-0.02, 0.2, 0] })); break;
    case 'tricorn': ps.push(part(cyl(0.12, 0.12, 0.03, 3), '#2a2a30', { p: [0, 0.14, 0] }), part(box(0.1, 0.05, 0.1), '#2a2a30', { p: [0, 0.17, 0] })); break;
    case 'beret': ps.push(part(cyl(0.085, 0.08, 0.04, 8), shade(team, 0.6), { p: [-0.01, 0.145, 0], r: [0, 0, 0.2] })); break;
    case 'hardhat': ps.push(part(sphere(0.085, 8, 5), '#f2c230', { p: [0, 0.12, 0], s: [1, 0.7, 1] }), part(cyl(0.1, 0.1, 0.012, 10), '#d0a020', { p: [0, 0.12, 0] })); break;
    case 'visor': ps.push(hat('#5a6474', 0.06), part(box(0.02, 0.04, 0.12), '#6ae0ff', { p: [0.07, 0.08, 0] })); break;
    case 'crown': ps.push(part(cyl(0.075, 0.075, 0.05, 8), '#f2c94c', { p: [0, 0.16, 0] }), part(box(0.02, 0.02, 0.02), '#e04040', { p: [0.075, 0.16, 0] })); break;
  }
  return merge(ps);
}

export interface Rig {
  root: Group;
  /** Rotates to face; children are posed. */
  body: Group;
  update: (anim: Anim3, t: number, tool: Tool3, dt: number) => void;
  height: number;
}

function humanoid(look: Look3): Rig {
  const gear = gearFor(look);
  const team = look.team;
  const body = gear.body === 'team' ? team : gear.body;
  const mat = gear.shiny ? MAT_SHINY : MAT;
  const root = new Group();
  const rig = new Group();
  root.add(rig);
  const legGeo = merge([part(box(0.085, 0.3, 0.09), gear.legs, { p: [0, -0.15, 0] }), part(box(0.11, 0.05, 0.1), '#3a2618', { p: [0.015, -0.3, 0] })]);
  const legL = pivot(0, 0.33, 0.055, G(legGeo));
  const legR = pivot(0, 0.33, -0.055, G(legGeo));
  const torsoParts = [part(box(0.15, 0.28, 0.24), body, { p: [0, 0.47, 0] }, 0.05), part(box(0.155, 0.04, 0.245), '#3a2a18', { p: [0, 0.36, 0] }), part(box(0.02, 0.03, 0.03), '#c8a040', { p: [0.078, 0.36, 0] })];
  if (gear.body !== 'team') torsoParts.push(part(box(0.02, 0.2, 0.12), team, { p: [0.078, 0.48, 0] }), part(box(0.02, 0.2, 0.12), team, { p: [-0.078, 0.48, 0] }));
  if (look.kind === 'healer') torsoParts.push(part(box(0.18, 0.2, 0.26), body, { p: [0, 0.27, 0] }), part(box(0.02, 0.05, 0.05), '#3aa850', { p: [0.08, 0.5, 0] }));
  if (gear.cape) torsoParts.push(part(box(0.025, 0.42, 0.26), shade(team, 0.7), { p: [-0.09, 0.4, 0], r: [0, 0, -0.12] }));
  if (gear.shiny) torsoParts.push(part(box(0.1, 0.06, 0.3), shade(body, 1.1), { p: [0, 0.6, 0] }));
  const torso = G(merge(torsoParts), mat);
  const head = G(headGeo(gear.head, team, look.era));
  head.position.y = 0.61;
  const armCol = gear.body === 'team' ? shade(team, 0.85) : body;
  const armGeo = merge([part(box(0.065, 0.24, 0.065), armCol, { p: [0, -0.12, 0] }), part(box(0.06, 0.05, 0.06), SKIN, { p: [0, -0.25, 0] })]);
  const armL = pivot(0, 0.58, 0.15, G(armGeo, mat));
  const armR = pivot(0, 0.58, -0.15, G(armGeo, mat));
  const weapon = gear.weapon();
  if (weapon) armR.add(G(weapon, gear.grip === 'staff' ? MAT_GLOW : MAT));
  if (gear.grip === 'bow') {
    // The bow is held in the left hand; move the weapon across.
    armR.remove(armR.children[1]);
    armL.add(G(weapon!));
  }
  if (gear.shield) {
    const sh = G(merge([part(cyl(0.12, 0.12, 0.025, 10), team, { r: [Math.PI / 2, 0, 0] }), part(cyl(0.035, 0.035, 0.03, 8), '#e8d070', { p: [0, 0, 0.005], r: [Math.PI / 2, 0, 0] })]));
    sh.position.set(0.02, -0.17, 0.05);
    armL.add(sh);
  }
  // Worker tools, swapped by job.
  const tools: Partial<Record<Tool3, Mesh>> = {};
  if (look.kind === 'worker') {
    for (const [k, f] of [['axe', axeW(false)], ['pick', pickW], ['hammer', hammerW], ['basket', basketW]] as const) {
      tools[k] = G(f());
      tools[k]!.visible = false;
      armR.add(tools[k]!);
    }
  }
  rig.add(legL, legR, torso, head, armL, armR);
  const sc = gear.scale ?? 1;
  rig.scale.setScalar(sc);
  let shownTool: Tool3 = 'none';
  const update = (anim: Anim3, t: number, job: Tool3) => {
    const tool = job === 'hoe' ? 'basket' : job; // the stand-ins have no hoe
    if (look.kind === 'worker' && tool !== shownTool) {
      if (tools[shownTool]) tools[shownTool]!.visible = false;
      if (tools[tool]) tools[tool]!.visible = true;
      shownTool = tool;
    }
    let lL = 0, lR = 0, aL = 0.08, aR = 0.15, lean = 0, bob = 0;
    const grip = gear.grip;
    if (anim === 'walk') {
      const s = Math.sin(t * 10);
      lL = s * 0.6;
      lR = -s * 0.6;
      aL = -s * 0.5;
      aR = s * 0.5;
      bob = Math.abs(Math.cos(t * 10)) * 0.025;
      if (grip === 'gun' || grip === 'launcher') aR = 1.1;
      if (grip === 'spear') aR = 0.9;
    } else if (anim === 'attack') {
      const p = (t * 2.2) % 1; // one strike per ~0.45 s
      if (grip === 'swing' || grip === 'tool' || grip === 'sling') {
        // Wind up over the head, then strike.
        aR = p < 0.45 ? 3.0 * (p / 0.45) : 3.0 - (p - 0.45) * 4.2;
        aR = Math.max(0.2, Math.min(3.0, aR));
        aR = Math.PI - aR + 0.4;
        lean = p > 0.45 && p < 0.7 ? 0.15 : 0;
        lL = 0.3;
        lR = -0.25;
      } else if (grip === 'spear') {
        aR = 1.3 + (p < 0.3 ? p : 0.3 - (p - 0.3) * 0.4) * 1.2;
        aL = 1.0;
        lL = 0.35;
        lR = -0.3;
        lean = p < 0.3 ? 0.12 : 0;
      } else if (grip === 'bow') {
        aL = Math.PI / 2;
        aR = Math.PI / 2 - (p < 0.6 ? p * 0.6 : 0);
        lL = 0.25;
        lR = -0.2;
      } else if (grip === 'staff') {
        aR = 2.6 + Math.sin(t * 6) * 0.15;
      } else {
        aR = Math.PI / 2 - (p < 0.15 ? 0.15 : 0);
        aL = 1.3;
        lL = 0.25;
        lR = -0.2;
      }
    } else if (anim === 'work') {
      const p = (t * 1.6) % 1;
      if (tool === 'basket') {
        aR = 0.6 + Math.sin(t * 5) * 0.3;
        aL = 0.6 + Math.cos(t * 5) * 0.3;
        lean = 0.25;
      } else {
        const up = p < 0.5 ? p / 0.5 : 1 - (p - 0.5) / 0.15;
        aR = 0.4 + Math.max(0, up) * 2.4;
        aL = aR * 0.9;
        lean = p > 0.5 && p < 0.7 ? 0.18 : 0.02;
      }
      lL = 0.25;
      lR = -0.2;
    } else {
      // Idle: gentle breathing and resting weapon pose.
      bob = Math.sin(t * 2) * 0.005;
      if (grip === 'gun' || grip === 'launcher') aR = 0.9;
      if (grip === 'spear' || grip === 'staff') aR = 0.25;
    }
    legL.rotation.z = lL;
    legR.rotation.z = lR;
    armL.rotation.z = aL;
    armR.rotation.z = aR;
    rig.rotation.z = -lean;
    rig.position.y = bob;
  };
  return { root, body: rig, update, height: 0.78 * sc };
}

function horse(look: Look3): Rig {
  const team = look.team;
  const coat = look.kind === 'unique' ? '#e8e0d0' : look.era <= 1 ? '#8a6234' : look.era % 2 ? '#5a3a24' : '#3a2a20';
  const armored = look.era >= 3;
  const root = new Group();
  const rig = new Group();
  root.add(rig);
  if (look.era >= 5) {
    // Motorised recon: buggy or hover bike.
    const hover = look.era >= 7;
    const chassis = G(merge([
      part(box(0.6, 0.12, 0.34), hover ? '#5a6a7a' : '#4e5a36', { p: [0, hover ? 0.3 : 0.2, 0] }),
      part(box(0.2, 0.1, 0.3), team, { p: [-0.1, hover ? 0.4 : 0.31, 0] }),
      part(box(0.1, 0.04, 0.32), '#8ab0c8', { p: [0.18, hover ? 0.42 : 0.33, 0], r: [0, 0, 0.4] }),
      part(box(0.22, 0.025, 0.025), '#2a2a2a', { p: [0.15, hover ? 0.5 : 0.42, 0] }),
      ...(hover ? [part(cyl(0.12, 0.14, 0.04, 10), '#6ad8ff', { p: [0, 0.18, 0] })] : [[0.22, 0.17], [-0.22, 0.17], [0.22, -0.17], [-0.22, -0.17]].map(([x, z]) => part(cyl(0.08, 0.08, 0.06, 10), '#1e1e1e', { p: [x, 0.08, z], r: [Math.PI / 2, 0, 0] }))),
    ]), hover ? MAT_GLOW : MAT);
    const driver = G(merge([part(box(0.12, 0.16, 0.18), team, { p: [-0.05, 0.45, 0] }), part(box(0.1, 0.1, 0.1), SKIN, { p: [-0.05, 0.58, 0] }), part(box(0.11, 0.04, 0.11), '#4e5a36', { p: [-0.05, 0.64, 0] })]));
    rig.add(chassis, driver);
    return {
      root, body: rig, height: 0.7,
      update: (anim, t) => {
        rig.position.y = look.era >= 7 ? Math.sin(t * 3) * 0.03 : anim === 'walk' ? Math.abs(Math.sin(t * 18)) * 0.015 : 0;
        rig.rotation.z = anim === 'attack' ? Math.sin(t * 30) * 0.02 : 0;
      },
    };
  }
  const bodyG = G(merge([
    part(box(0.56, 0.24, 0.22), coat, { p: [0, 0.48, 0] }, 0.06),
    part(box(0.16, 0.3, 0.14), coat, { p: [0.3, 0.64, 0], r: [0, 0, -0.5] }),
    part(box(0.22, 0.11, 0.12), coat, { p: [0.42, 0.78, 0], r: [0, 0, 0.35] }),
    part(box(0.12, 0.18, 0.04), '#2a1a0e', { p: [0.24, 0.72, 0], r: [0, 0, -0.5] }),
    part(box(0.05, 0.22, 0.05), '#2a1a0e', { p: [-0.3, 0.42, 0], r: [0, 0, 0.5] }),
    part(box(0.26, 0.2, 0.25), team, { p: [-0.02, 0.5, 0] }),
    ...(armored ? [part(box(0.58, 0.06, 0.26), '#e8d070', { p: [0, 0.4, 0] }), part(box(0.18, 0.12, 0.15), '#b8b8c4', { p: [0.42, 0.8, 0], r: [0, 0, 0.35] })] : []),
  ]));
  const legGeo = merge([part(box(0.06, 0.34, 0.06), shade(coat, 0.85), { p: [0, -0.17, 0] }), part(box(0.07, 0.04, 0.07), '#1a1410', { p: [0, -0.34, 0] })]);
  const legs = [[0.2, 0.07], [0.2, -0.07], [-0.2, 0.07], [-0.2, -0.07]].map(([x, z]) => pivot(x, 0.38, z, G(legGeo)));
  const rider = new Group();
  rider.position.set(-0.02, 0.6, 0);
  const rbody = armored ? '#b8b8c4' : team;
  rider.add(G(merge([part(box(0.14, 0.24, 0.2), rbody, { p: [0, 0.12, 0] }), part(box(0.02, 0.16, 0.1), team, { p: [0.072, 0.13, 0] })]), armored ? MAT_SHINY : MAT));
  const rh = G(headGeo(armored ? 'plume' : look.era >= 1 ? 'cap' : 'hair', team, look.era));
  rh.position.y = 0.25;
  rider.add(rh);
  const arm = pivot(0, 0.22, -0.13, G(merge([part(box(0.06, 0.22, 0.06), shade(rbody, 0.9), { p: [0, -0.11, 0] })])));
  const lance = G(merge([part(cyl(0.012, 0.015, 0.95, 5), armored ? '#d8d8e0' : '#8a6234', { p: [0.0, -0.22, 0], r: [0, 0, Math.PI / 2] }), part(box(0.02, 0.06, 0.08), team, { p: [0.36, -0.2, 0] })]));
  arm.add(lance);
  rider.add(arm);
  rig.add(bodyG, ...legs, rider);
  return {
    root, body: rig, height: 1.05,
    update: (anim, t) => {
      const run = anim === 'walk' || anim === 'attack';
      const g = t * 13;
      legs.forEach((l, i) => (l.rotation.z = run ? Math.sin(g + [0, 0.5, 2.6, 3.1][i]) * 0.55 : 0));
      rig.position.y = run ? Math.abs(Math.sin(g)) * 0.03 : 0;
      bodyG.rotation.z = run ? Math.sin(g) * 0.04 : 0;
      arm.rotation.z = anim === 'attack' ? 1.3 + Math.sin(t * 14) * 0.3 : 0.5;
    },
  };
}

function treads(len: number, z: number): Mesh {
  return G(merge([part(box(len, 0.14, 0.12), '#2a2a24', { p: [0, 0.07, z] }), ...[-0.3, -0.1, 0.1, 0.3].map((x) => part(cyl(0.06, 0.06, 0.13, 8), '#5a5a50', { p: [x * len, 0.07, z], r: [Math.PI / 2, 0, 0] }))]));
}

function tank(look: Look3): Rig {
  const team = look.team;
  const era = look.era;
  const hull = era >= 7 ? '#5a6a7a' : era >= 6 ? '#55603c' : '#6e6450';
  const root = new Group();
  const rig = new Group();
  root.add(rig);
  const turret = new Group();
  const barrel = new Group();
  if (era <= 5) {
    // Landship: tall rhomboid armoured box with side guns.
    rig.add(G(merge([
      part(box(0.9, 0.3, 0.5), hull, { p: [0, 0.2, 0] }, 0.06),
      part(box(0.7, 0.16, 0.46), shade(hull, 1.1), { p: [0, 0.42, 0] }),
      part(box(0.92, 0.1, 0.12), '#2a2a24', { p: [0, 0.06, 0.24] }),
      part(box(0.92, 0.1, 0.12), '#2a2a24', { p: [0, 0.06, -0.24] }),
      part(box(0.3, 0.08, 0.47), team, { p: [-0.1, 0.36, 0] }),
    ])));
    turret.position.set(0.15, 0.36, 0);
    barrel.add(G(merge([part(cyl(0.03, 0.03, 0.35, 8), '#2a2a2a', { p: [0.17, 0, 0], r: [0, 0, Math.PI / 2] })])));
    turret.add(barrel);
  } else {
    rig.add(treads(0.85, 0.2), treads(0.85, -0.2));
    rig.add(G(merge([part(box(0.82, 0.16, 0.36), hull, { p: [0, 0.2, 0] }, 0.05), part(box(0.2, 0.08, 0.3), shade(hull, 0.85), { p: [0.4, 0.17, 0], r: [0, 0, 0.5] })])));
    turret.position.set(-0.05, 0.28, 0);
    turret.add(G(merge([
      part(cyl(0.18, 0.2, 0.13, 8), shade(hull, 1.12), { p: [0, 0.065, 0] }, 0.05),
      part(box(0.2, 0.04, 0.3), team, { p: [-0.04, 0.12, 0] }),
      ...(era >= 7 ? [part(ball(0.06, 1), '#6ae0ff', { p: [-0.08, 0.16, 0] })] : [part(cyl(0.05, 0.05, 0.03, 8), '#3a3a32', { p: [-0.06, 0.15, 0.06] })]),
    ]), era >= 7 ? MAT_GLOW : MAT));
    barrel.position.set(0.12, 0.07, 0);
    barrel.add(G(merge([part(cyl(0.025, 0.03, 0.5, 8), '#2a2a2a', { p: [0.25, 0, 0], r: [0, 0, Math.PI / 2] }), part(cyl(0.04, 0.04, 0.06, 8), '#1a1a1a', { p: [0.5, 0, 0], r: [0, 0, Math.PI / 2] })])));
    turret.add(barrel);
  }
  rig.add(turret);
  return {
    root, body: rig, height: 0.6,
    update: (anim, t) => {
      rig.position.y = anim === 'walk' ? Math.abs(Math.sin(t * 20)) * 0.01 : 0;
      const p = (t * 1.2) % 1;
      barrel.position.x = (era <= 5 ? 0 : 0.12) - (anim === 'attack' && p < 0.15 ? 0.06 : 0);
      rig.rotation.z = anim === 'attack' && p < 0.1 ? -0.03 : 0;
    },
  };
}

function siege(look: Look3): Rig {
  const team = look.team;
  const era = look.era;
  const root = new Group();
  const rig = new Group();
  root.add(rig);
  const wheel = (x: number, z: number, r: number) => part(cyl(r, r, 0.05, 10), '#5a3a1e', { p: [x, r, z], r: [Math.PI / 2, 0, 0] }, 0.1);
  if (era <= 3) {
    // Throwing engine: frame, uprights, a swinging arm with a counterweight.
    rig.add(G(merge([
      part(box(0.8, 0.07, 0.4), '#7a5232', { p: [0, 0.16, 0] }, 0.1),
      part(box(0.06, 0.45, 0.06), '#5a3a1e', { p: [0, 0.4, 0.16] }),
      part(box(0.06, 0.45, 0.06), '#5a3a1e', { p: [0, 0.4, -0.16] }),
      part(box(0.3, 0.06, 0.42), team, { p: [-0.22, 0.22, 0] }),
      wheel(0.3, 0.22, 0.12), wheel(-0.3, 0.22, 0.12), wheel(0.3, -0.22, 0.12), wheel(-0.3, -0.22, 0.12),
    ])));
    const arm = pivot(0, 0.6, 0, G(merge([
      part(box(0.85, 0.05, 0.05), '#8a6234', { p: [-0.15, 0, 0] }),
      part(era >= 3 ? box(0.16, 0.16, 0.16) : ball(0.07), era >= 3 ? '#4a4a4e' : '#8a8a8a', { p: era >= 3 ? [0.28, -0.06, 0] : [-0.56, 0.04, 0] }),
      ...(era >= 3 ? [part(ball(0.06), '#8a8a8a', { p: [-0.56, 0.04, 0] })] : []),
    ])));
    rig.add(arm);
    return {
      root, body: rig, height: 0.8,
      update: (anim, t) => {
        const p = (t * 0.55) % 1;
        arm.rotation.z = anim === 'attack' ? (p < 0.2 ? -0.3 - p * 6 : -1.5 + Math.min(1.2, (p - 0.2) * 2)) : -0.3;
      },
    };
  }
  if (era <= 5) {
    rig.add(G(merge([
      part(box(0.6, 0.06, 0.24), '#6e4a28', { p: [-0.1, 0.18, 0] }),
      wheel(0.05, 0.18, 0.18), wheel(0.05, -0.18, 0.18),
      part(box(0.3, 0.04, 0.03), team, { p: [-0.2, 0.22, 0.13] }),
    ])));
    const barrel = pivot(0.05, 0.3, 0, G(merge([part(cyl(0.06, 0.08, 0.6, 10), era === 5 ? '#3e4430' : '#4a4a50', { p: [0.2, 0, 0], r: [0, 0, Math.PI / 2] }, 0.05)]), MAT_SHINY));
    barrel.rotation.z = 0.3;
    rig.add(barrel);
    return {
      root, body: rig, height: 0.6,
      update: (anim, t) => {
        const p = (t * 0.6) % 1;
        barrel.position.x = 0.05 - (anim === 'attack' && p < 0.12 ? 0.08 : 0);
      },
    };
  }
  const truck = era >= 7 ? '#5a6a7a' : '#4e5a36';
  rig.add(G(merge([
    part(box(0.95, 0.16, 0.38), truck, { p: [0, 0.24, 0] }, 0.05),
    part(box(0.25, 0.22, 0.36), shade(truck, 0.85), { p: [0.4, 0.42, 0] }),
    part(box(0.03, 0.1, 0.3), '#8ab0c8', { p: [0.53, 0.45, 0] }),
    part(box(0.3, 0.04, 0.39), team, { p: [-0.1, 0.33, 0] }),
    ...[-0.32, 0, 0.32].flatMap((x) => [part(cyl(0.1, 0.1, 0.06, 10), '#1e1e1e', { p: [x, 0.1, 0.2], r: [Math.PI / 2, 0, 0] }), part(cyl(0.1, 0.1, 0.06, 10), '#1e1e1e', { p: [x, 0.1, -0.2], r: [Math.PI / 2, 0, 0] })]),
  ])));
  const rack = pivot(-0.15, 0.36, 0, G(merge([0, 1, 2].flatMap((r) => [0, 1, 2].map((c) => part(cyl(0.035, 0.035, 0.5, 6), era >= 7 ? '#c8d8e8' : '#3a3a3a', { p: [0.1, 0.05 + r * 0.075, -0.08 + c * 0.08], r: [0, 0, Math.PI / 2] }))))));
  rack.rotation.z = 0.45;
  rig.add(rack);
  return { root, body: rig, height: 0.7, update: () => undefined };
}

function aircraft(look: Look3): Rig {
  const team = look.team;
  const jet = look.era >= 7;
  const body = jet ? '#7a8a9a' : '#5a6440';
  const root = new Group();
  const rig = new Group();
  root.add(rig);
  rig.position.y = AIR_ALT;
  let rotor: Group | null = null;
  if (jet) {
    rig.add(G(merge([
      part(box(0.8, 0.1, 0.14), body, { p: [0, 0, 0] }, 0.05),
      part(cone(0.07, 0.22, 6), body, { p: [0.5, 0, 0], r: [0, 0, -Math.PI / 2] }),
      part(box(0.4, 0.03, 0.8), shade(body, 0.9), { p: [-0.1, 0, 0] }),
      part(box(0.18, 0.16, 0.03), shade(body, 0.85), { p: [-0.32, 0.09, 0] }),
      part(box(0.14, 0.05, 0.1), '#8ab0c8', { p: [0.22, 0.07, 0] }),
      part(box(0.3, 0.035, 0.82), team, { p: [-0.12, 0.005, 0] }),
      part(cyl(0.05, 0.04, 0.06, 8), '#ffb040', { p: [-0.42, 0, 0], r: [0, 0, Math.PI / 2] }),
    ]), MAT_SHINY));
  } else {
    rig.add(G(merge([
      part(sphere(0.2, 10, 8), body, { p: [0.05, 0, 0], s: [1.4, 0.9, 0.9] }, 0.05),
      part(sphere(0.12, 8, 6), '#8ab0c8', { p: [0.24, 0.03, 0], s: [1, 0.8, 1] }),
      part(box(0.5, 0.06, 0.06), body, { p: [-0.35, 0.03, 0] }),
      part(box(0.06, 0.16, 0.03), body, { p: [-0.58, 0.08, 0] }),
      part(box(0.2, 0.05, 0.26), team, { p: [0, 0.12, 0] }),
      part(box(0.5, 0.02, 0.02), '#2a2a2a', { p: [0.05, -0.2, 0.12] }),
      part(box(0.5, 0.02, 0.02), '#2a2a2a', { p: [0.05, -0.2, -0.12] }),
      part(box(0.1, 0.06, 0.4), '#3a3a3a', { p: [0, -0.06, 0] }),
    ])));
    rotor = new Group();
    rotor.position.set(0.05, 0.2, 0);
    rotor.add(G(merge([part(box(1.0, 0.012, 0.05), '#1a1a1a'), part(box(0.05, 0.012, 1.0), '#1a1a1a'), part(cyl(0.03, 0.03, 0.06, 6), '#3a3a3a', { p: [0, -0.03, 0] })])));
    rig.add(rotor);
  }
  return {
    root, body: rig, height: AIR_ALT + 0.35,
    update: (anim, t, _tool, dt) => {
      rig.position.y = AIR_ALT + Math.sin(t * 2.2) * 0.04;
      if (rotor) rotor.rotation.y += dt * 0.04;
      rig.rotation.z = anim === 'walk' ? -0.12 : 0;
    },
  };
}

export function makeRig(look: Look3): Rig {
  const { kind, faction } = look;
  if (kindDef(kind, faction).role === 'cavalry') return horse(look);
  if (kind === 'tank') return tank(look);
  if (isSiege(kind) || kind === 'saltcart') return siege(look);
  if (kind === 'aircraft' || kind === 'drone') return aircraft(look);
  return humanoid(look);
}

/** A rig must be rebuilt when its look changes (era bucket, faction, colour). */
export function rigKey(look: Look3): string {
  return `${look.kind}|${look.era}|${look.faction}|${look.team}`;
}

export { rock };
