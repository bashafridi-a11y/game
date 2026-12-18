import type { EntityKind } from '../entities/types';
import { eraStyle } from '../entities/eras';
import type { Offhand, Outfit, Weapon } from './human';
import type { Tack } from './gear';

/**
 * Which CC0 model represents each kind, era and faction (files in public/models).
 * Pure data: the renderer turns these specs into scene objects.
 *
 * Yaw offsets turn a model so that it faces +X, the renderer's forward axis.
 * KayKit and Quaternius characters face +Z (yaw +PI/2).
 */
const FACE_Z = Math.PI / 2;

export type Team = 'blue' | 'red';

/** Nearest pack colour for a player colour. */
export function teamOf(color: string): Team {
  const r = parseInt(color.slice(1, 3), 16);
  const b = parseInt(color.slice(5, 7), 16);
  return b >= r ? 'blue' : 'red';
}

export interface BuildingSpec {
  model: string;
  /** Footprint fill (fraction of the tile footprint the model spans). */
  fill: number;
  yaw?: number;
  /** Planted banner in team colour for packs without team variants. */
  flag?: boolean;
  /** Props scattered around the footprint. */
  props?: Array<[string, number, number, number]>; // model, x, z (footprint-relative -0.5..0.5), size
}

export function buildingSpec(kind: EntityKind, era: number, team: Team, variant: number): BuildingSpec {
  const style = eraStyle(era);
  if (style === 0) {
    switch (kind) {
      case 'capital': return { model: 'rts/TownCenter_FirstAge_Level3', fill: 1.0, flag: true, props: [['rts/Logs', 0.42, -0.4, 0.5], ['ph/stone_fire_pit', -0.46, 0.46, 0.35]] };
      case 'house': return { model: ['rts/Houses_FirstAge_1_Level1', 'rts/Houses_FirstAge_2_Level2', 'rts/Houses_FirstAge_3_Level3'][era === 0 ? 0 : variant % 3], fill: 0.9 };
      case 'storehouse': return { model: 'rts/Storage_FirstAge_Level2', fill: 0.95, flag: true, props: [['ph/wooden_crate_01', -0.42, 0.44, 0.22], ['ph/wine_barrel_01', 0.44, 0.4, 0.18]] };
      case 'barracks': return { model: era === 0 ? 'rts/Barracks_FirstAge_Level1' : 'rts/Barracks_FirstAge_Level2', fill: 0.95, flag: true };
      case 'farm': return { model: 'rts/Farm_FirstAge_Level2_Wheat', fill: 0.95 };
      case 'dock': return { model: 'rts/Storage_FirstAge_Level2', fill: 0.62, flag: true, props: [['rts/Logs', -0.4, 0.38, 0.4], ['ph/wooden_barrels_01', 0.36, -0.4, 0.25]] };
      default: break;
    }
  }
  if (style === 1) {
    switch (kind) {
      case 'capital': return { model: `hex/castle_${team}`, fill: 1.0, props: [['hex/weaponrack', -0.45, 0.42, 0.35]] };
      case 'house': return { model: variant % 2 ? `hex/home_B_${team}` : `hex/home_A_${team}`, fill: 0.85 };
      case 'storehouse': return { model: variant % 2 ? `hex/market_${team}` : `hex/lumbermill_${team}`, fill: 0.95, props: [['ph/wooden_barrels_01', 0.44, 0.44, 0.3], ['ph/wooden_crate_01', -0.44, 0.42, 0.22]] };
      case 'barracks': return { model: `hex/barracks_${team}`, fill: 0.95, props: [['hex/tent', 0.42, -0.42, 0.45], ['ph/wooden_crate_01', -0.45, 0.44, 0.2]] };
      case 'farm': return { model: 'hex/grain', fill: 0.95 };
      case 'dock': return { model: `hex/lumbermill_${team}`, fill: 0.66, props: [['ph/wooden_barrels_01', 0.4, 0.4, 0.28], ['hex/crate_A_big', -0.42, 0.4, 0.22], ['hex/sack', -0.4, -0.42, 0.18]] };
      default: break;
    }
  }
  switch (kind) {
    case 'capital': return era >= 7 ? { model: 'space/basemodule_A', fill: 0.95, flag: true, props: [['space/lander_base', 0.45, -0.4, 0.5]] } : { model: 'city/building_H_withoutBase', fill: 0.95, flag: true, props: [['city/streetlight', 0.48, 0.48, 0.35]] };
    case 'house': return era >= 7 ? { model: 'space/structure_low', fill: 0.85 } : { model: `city/building_${'ABCDEFG'[variant % 7]}_withoutBase`, fill: 0.85 };
    case 'storehouse': return { model: variant % 2 ? 'space/cargodepot_B' : 'space/cargodepot_A', fill: 0.95, flag: true };
    case 'barracks': return { model: 'space/basemodule_B', fill: 0.95, flag: true };
    case 'farm': return { model: 'rts/Farm_FirstAge_Level2_Wheat', fill: 0.95 };
    case 'factory': return { model: 'space/basemodule_garage', fill: 0.95, flag: true, props: [['space/containers_A', -0.42, 0.42, 0.45]] };
    case 'airfield': return { model: 'space/landingpad_large', fill: 0.95, flag: true };
    case 'silo': return { model: 'space/drill_structure', fill: 0.9, flag: true };
    case 'dock': return { model: era >= 7 ? 'space/cargodepot_B' : 'space/cargodepot_A', fill: 0.7, flag: true, props: [['space/containers_A', -0.4, 0.4, 0.4]] };
    default: return { model: 'space/structure_low', fill: 0.9 };
  }
}

export type Grip = 'unarmed' | 'one' | 'two' | 'spear' | 'bow' | 'rifle' | 'pistol' | 'staff' | 'throw';

export interface UnitSpec {
  /** Realistic human (UAL mannequin) with an outfit and props in the hands. */
  human?: { outfit: Outfit; right?: Weapon; left?: Offhand };
  grip: Grip;
  /** Standing height in tiles. */
  scale: number;
  /** Vehicle, mount or machine model (rider sits on top when `human` is set). */
  ride?: string;
  rideLen?: number;
  rideYaw?: number;
  /** Height of the saddle as a fraction of the mount height. */
  seat?: number;
  /** Real-surface materials for vehicles. */
  real?: boolean;
  hover?: number;
  /** Rigged worker: tools are attached to the rig's right hand. */
  tools?: boolean;
  /** Fit the ride model to this height (whole rigged figures, e.g. foot soldiers) instead of rideLen. */
  rigH?: number;
  /** Horse tack and barding (realistic horses only). */
  tack?: Tack;
  /** Ship: sits with its waterline (the model's y = 0) on the water, hull below. */
  float?: boolean;
  /** Ship: a model carried on deck (siege engine), fitted to `len` tiles at `y` tiles above the waterline. */
  deck?: { model: string; len: number; y: number };
  /** Rocket pods on the roof (rocket artillery). */
  rack?: boolean;
  /** Paint the model's owner-colour material (`baked-owner`) in the team colour. */
  team?: boolean;
  /** Sculpted rig: a weapon held on its `prop` bone (the bone its clips aim a long gun with). */
  held?: Weapon;
}

const H = 0.62; // a person stands about 0.62 tiles tall
const P = { brown: '#5a4632', grey: '#4d4f52', olive: '#4a4c34', tan: '#8a7656', navy: '#2a3040', black: '#222326' };
type O = Outfit;
const furs: O = { armor: 'none', helmet: 'none', pants: P.brown, furs: true };
const peasant: O = { armor: 'none', helmet: 'none', pants: P.brown };
const workman: O = { armor: 'none', helmet: 'cap', pants: P.grey, long: true };
const leather: O = { armor: 'leather', helmet: 'cap', pants: P.brown };
const knight: O = { armor: 'plate', helmet: 'great', pants: P.grey, long: true, kit: { plume: true, cloak: true } };
const musketeer: O = { armor: 'none', helmet: 'cap', pants: P.navy, long: true, belts: true };
const future: O = { armor: 'plate', helmet: 'visor', pants: P.black, long: true };
const robe: O = { armor: 'robe', helmet: 'hood', pants: P.tan, long: true };

/** A sculpted, rigged CC0 figure with its own idle/move/fight/die clips and owner-colour mask. */
const rig = (name: string, h = H): UnitSpec => ({ ride: `real/${name}`, rigH: h, rideYaw: FACE_Z, grip: 'unarmed', scale: 1, team: true });

const pick = <T,>(list: T[], era: number): T => list[Math.min(list.length - 1, era)];
/** A soldier; kit that follows from the gear (scabbard for blades, quiver for bows, pauldrons on plate, pack on fatigues). */
const man = (outfit: O, grip: Grip, right?: Weapon, left?: Offhand, scale = H): UnitSpec => {
  const kit = { ...(outfit.kit ?? {}) };
  if (right === 'sword' || right === 'sabre') kit.scabbard = true;
  if (right === 'bow' || left === 'bow' || right === 'crossbow') kit.quiver = true;
  if (outfit.armor === 'plate' && outfit.helmet !== 'visor') kit.pauldrons = true;
  if (outfit.armor === 'modern') kit.pack = true;
  return { human: { outfit: { ...outfit, kit }, right, left }, grip, scale };
};

export function unitSpec(kind: EntityKind, era: number, faction: string, variant = 0): UnitSpec {
  switch (kind) {
    case 'worker':
      // Bronze to Industrial: sculpted villagers, men and women (variant picks).
      if (era >= 1 && era <= 5) return { ...rig(variant % 3 === 2 ? 'worker-woman' : 'worker-man', variant % 3 === 2 ? H * 0.95 : H), tools: true };
      return man(pick([furs, peasant, peasant, peasant, peasant, workman, workman, { ...workman, helmet: 'visor', armor: 'modern' } as O], era), 'unarmed');
    case 'melee':
      return pick<UnitSpec>([
        rig('inf-warrior'),
        rig('inf-warrior'),
        man(leather, 'one', 'axe', 'shield_round'),
        // Man-at-Arms: great helm, mail, surcoat, kite shield and sword (tools/assets/graft.mjs).
        rig('inf-manatarms'),
        rig('inf-musketman'),
        rig('inf-rifleman'),
        rig('inf-marine'),
        man(future, 'two', 'warhammer'),
      ], era);
    case 'ranged':
      return pick<UnitSpec>([
        man(furs, 'throw', 'javelin'),
        man(leather, 'bow', undefined, 'bow'),
        man({ ...leather, armor: 'mail' }, 'bow', undefined, 'bow'),
        // Crossbowman: helm, mail and surcoat on the musketeer's rig, crossbow on its prop bone.
        { ...rig('inf-crossbowman'), held: 'crossbow' },
        rig('inf-musketman'),
        rig('inf-rifleman'),
        rig('inf-marine'),
        man(future, 'rifle', 'blaster'),
      ], era);
    case 'healer':
      return pick<UnitSpec>([
        man(robe, 'staff', 'staff'),
        man(robe, 'staff', 'staff'),
        man(robe, 'staff', 'staff'),
        man({ ...robe, helmet: 'none' }, 'staff', 'staff'),
        man({ ...robe, helmet: 'none' }, 'staff', 'staff'),
        man({ ...workman, helmet: 'none' }, 'staff'),
      ], era);
    case 'cavalry':
      // Sculpted, rigged rider-and-horse models (one skin, their own idle/move/fight/die clips).
      // Stone and Bronze: the sculpted warrior on a bay horse (tools/assets/recipes/rider-warrior.json).
      if (era <= 5) {
        const r = (['rider-warrior', 'rider-warrior', 'rider-crusader', 'rider-knight', 'rider-dragoon', 'rider-cavalry'] as const)[era];
        return { ride: `real/${r}`, rideLen: 0.86, rideYaw: FACE_Z, grip: 'unarmed', scale: 1, team: true, ...(era < 2 ? { tack: 'blanket' as Tack } : {}) };
      }
      return { ride: 'real/gaz', rideLen: 1.15, rideYaw: FACE_Z, grip: 'unarmed', scale: 1, hover: era >= 7 ? 0.1 : 0 };
    case 'siege':
      return pick<UnitSpec>([
        { ride: 'vehicles/siege-catapult', rideLen: 1.2, grip: 'unarmed', scale: 1, real: true },
        { ride: 'vehicles/siege-catapult', rideLen: 1.2, grip: 'unarmed', scale: 1, real: true },
        { ride: 'vehicles/siege-catapult', rideLen: 1.2, grip: 'unarmed', scale: 1, real: true },
        { ride: 'vehicles/siege-trebuchet', rideLen: 1.3, grip: 'unarmed', scale: 1, real: true },
        { ride: 'ph/cannon_01', rideLen: 1.1, rideYaw: FACE_Z, grip: 'unarmed', scale: 1 },
        { ride: 'ph/cannon_01', rideLen: 1.3, rideYaw: FACE_Z, grip: 'unarmed', scale: 1 },
        { ride: 'real/uaz', rideLen: 1.3, rideYaw: FACE_Z, grip: 'unarmed', scale: 1, rack: true },
      ], era);
    case 'tank':
      return era >= 6 ? { ride: 'real/abrams', rideLen: 1.7, rideYaw: FACE_Z, grip: 'unarmed', scale: 1 }
        : { ride: 'real/t12', rideLen: 1.5, rideYaw: FACE_Z, grip: 'unarmed', scale: 1 };
    case 'aircraft':
      return era >= 7
        ? { ride: 'real/stealth', rideLen: 2.1, rideYaw: FACE_Z, grip: 'unarmed', scale: 1, hover: 0.9, team: true }
        : { ride: 'real/bomber', rideLen: 1.9, rideYaw: FACE_Z, grip: 'unarmed', scale: 1, hover: 0.8, team: true };
    // Ships: civ-clone's realistic sailing ship, frigate, ironclad and transport (CC0), and
    // procedural hulls (navy3d.ts) for the raft, skiff, trawler, galley, destroyer and cruiser.
    case 'fisher':
      return ship(era === 0 ? 'proc/raft' : era <= 4 ? 'proc/skiff' : 'proc/trawler', era === 0 ? 0.6 : era <= 4 ? 0.75 : 0.95);
    case 'warship':
      return era <= 2 ? ship('proc/galley', 1.5) : era === 3 ? ship('real/ship-sail', 1.5) : era === 4 ? ship('real/ship-frigate', 1.8) : era === 5 ? ship('real/ship-ironclad', 1.9) : ship('proc/destroyer', 2.1);
    case 'siegeship':
      return era <= 3 ? { ...ship('proc/galley', 1.6), deck: { model: era <= 2 ? 'vehicles/siege-catapult' : 'vehicles/siege-trebuchet', len: 0.45, y: 0.14 } }
        : era === 4 ? ship('real/ship-frigate', 1.9) : era === 5 ? ship('real/ship-ironclad', 2.0) : ship('proc/cruiser', 2.3);
    case 'transport':
      return era <= 4 ? ship('real/ship-sail', 1.6) : ship('real/ship-transport', 2.2);
    case 'unique':
      if (faction === 'ashen') return man({ ...furs, helmet: 'none' }, 'two', 'greataxe', undefined, H * 1.1);
      if (faction === 'tide') return man({ ...leather, helmet: 'hood' }, 'rifle', 'crossbow');
      if (faction === 'sun') return { ...man(knight, 'spear', 'lance', 'shield_kite'), ride: 'real/horse-grey', rideLen: 0.86, rideYaw: FACE_Z, seat: 0.7, tack: 'barded' };
      return man({ ...workman, armor: 'leather' }, 'throw', 'wrench');
    case 'hero':
      if (faction === 'ashen') return man({ ...furs, armor: 'leather', helmet: 'none' }, 'two', 'greataxe', undefined, H * 1.25);
      if (faction === 'tide') return man({ ...musketeer, helmet: 'kettle' }, 'rifle', 'rifle', undefined, H * 1.2);
      if (faction === 'sun') return { ...man(knight, 'one', 'sword', 'shield_kite', H * 1.05), ride: 'real/horse-grey', rideLen: 0.9, rideYaw: FACE_Z, seat: 0.7, tack: 'barded' };
      return man({ ...workman, armor: 'leather', helmet: 'steel' }, 'one', 'wrench', undefined, H * 1.25);
    default:
      return man(peasant, 'unarmed');
  }
}

function ship(model: string, len: number): UnitSpec {
  return { ride: model, rideLen: len, rideYaw: FACE_Z, grip: 'unarmed', scale: 1, team: true, float: true };
}

/** Animation clip names (Quaternius Universal Animation Library) per action and grip. */
export function clipFor(action: 'idle' | 'walk' | 'attack' | 'work' | 'death' | 'ride', grip: Grip, tool: string, carrying = false): string {
  switch (action) {
    case 'idle': return grip === 'rifle' || grip === 'pistol' ? 'Pistol_Idle_Loop' : grip === 'one' || grip === 'two' || grip === 'spear' ? 'Sword_Idle' : 'Idle_Loop';
    case 'walk': return carrying ? 'Walk_Carry_Loop' : grip === 'unarmed' || grip === 'staff' ? 'Walk_Loop' : 'Jog_Fwd_Loop';
    case 'ride': return 'Sitting_Idle_Loop';
    case 'death': return 'Death01';
    case 'work':
      return tool === 'axe' ? 'TreeChopping_Loop' : tool === 'pick' ? 'TreeChopping_Loop' : tool === 'hammer' ? 'Fixing_Kneeling' : tool === 'basket' ? 'Farm_Harvest' : 'Interact';
    case 'attack':
      switch (grip) {
        case 'one': return 'Sword_Regular_A';
        case 'two': return 'Sword_Regular_B';
        case 'spear': return 'Sword_Attack';
        case 'bow': return 'Pistol_Shoot';
        case 'rifle': return 'Pistol_Shoot';
        case 'pistol': return 'Pistol_Shoot';
        case 'staff': return 'Spell_Simple_Shoot';
        case 'throw': return 'OverhandThrow';
        default: return 'Punch_Jab';
      }
  }
}



/** Every model the game may show, for preloading. */
export function allModels(): string[] {
  const out = new Set<string>(['hex/scaffolding', 'hex/destroyed', 'hex/flag_blue', 'hex/flag_red']);
  const kinds: EntityKind[] = ['capital', 'house', 'storehouse', 'barracks', 'farm', 'factory', 'airfield', 'silo', 'dock'];
  for (let era = 0; era < 8; era++) {
    for (const team of ['blue', 'red'] as Team[]) {
      for (const k of kinds) {
        for (let v = 0; v < 7; v++) {
          const b = buildingSpec(k, era, team, v);
          out.add(b.model);
          for (const p of b.props ?? []) out.add(p[0]);
        }
      }
    }
    const units: EntityKind[] = ['worker', 'melee', 'ranged', 'healer', 'cavalry', 'siege', 'tank', 'aircraft', 'unique', 'hero', 'fisher', 'warship', 'siegeship', 'transport'];
    for (const f of ['ashen', 'tide', 'sun', 'iron']) {
      for (const k of units) {
        for (const v of [0, 2]) {
          const u = unitSpec(k, era, f, v);
          if (u.ride && !u.ride.startsWith('proc/')) out.add(u.ride);
          if (u.deck) out.add(u.deck.model);
        }
      }
    }
  }
  for (const n of NATURE_MODELS) out.add(n);
  for (const n of ['real/deer', 'real/horse-bay', 'real/horse-chestnut', 'real/horse-grey', 'real/bison', 'real/caribou', 'real/fox']) out.add(n);
  out.add('real/fish-tuna');
  out.add('human/mannequin');
  out.add('human/anims2');
  return [...out];
}

export const TREES_BROAD = ['proc/broad/0', 'proc/broad/1', 'proc/broad/2', 'proc/broad/3'];
export const TREES_PINE = ['proc/pine/0', 'proc/pine/1', 'proc/pine/2'];
export const GOLD = ['ph/rock_07#gold', 'ph/rock_09#gold', 'ph/rock_07#gold'];
export const STONE = ['ph/rock_moss_set_01#grey', 'ph/stone_01#grey', 'ph/rock_07#grey', 'ph/namaqualand_boulder_03#grey'];
export const BERRIES = ['ph/shrub_03#berry', 'ph/shrub_04#berry'];
export const WHEAT = ['proc/wheat/0', 'proc/wheat/1', 'proc/wheat/2', 'proc/wheat/3'];
export const GRASS = ['proc/grass/0', 'proc/grass/1', 'proc/grass/2'];
/** Ground clutter: [model, height, weight near forest, weight in open grass]. */
export const DECOR: Array<[string, number, number, number]> = [
  ['ph/grass_medium_02', 0.2, 1, 3],
  ['ph/fern_02', 0.22, 3, 0.4],
  ['ph/shrub_03', 0.3, 2, 0.6],
  ['ph/rock_moss_set_01', 0.16, 1.5, 0.5],
  ['ph/rock_moss_set_02', 0.16, 1.5, 0.5],
  ['ph/rock_07', 0.12, 0.6, 0.6],
  ['ph/tree_stump_01', 0.2, 1, 0.15],
  ['ph/dead_tree_trunk', 0.18, 0.6, 0.05],
];
const NATURE_MODELS = [...GOLD, ...STONE, ...BERRIES, ...DECOR.map((d) => d[0])].map((n) => n.split('#')[0]);
