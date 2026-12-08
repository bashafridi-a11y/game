import type { EntityKind } from '../entities/types';
import { eraStyle } from '../entities/eras';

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
      case 'capital': return { model: 'rts/TownCenter_FirstAge_Level3', fill: 1.0, flag: true, props: [['rts/Logs', 0.42, -0.4, 0.5]] };
      case 'house': return { model: ['rts/Houses_FirstAge_1_Level1', 'rts/Houses_FirstAge_2_Level2', 'rts/Houses_FirstAge_3_Level3'][era === 0 ? 0 : variant % 3], fill: 0.9 };
      case 'storehouse': return { model: 'rts/Storage_FirstAge_Level2', fill: 0.95, flag: true };
      case 'barracks': return { model: era === 0 ? 'rts/Barracks_FirstAge_Level1' : 'rts/Barracks_FirstAge_Level2', fill: 0.95, flag: true };
      case 'farm': return { model: 'rts/Farm_FirstAge_Level2_Wheat', fill: 0.95 };
      default: break;
    }
  }
  if (style === 1) {
    switch (kind) {
      case 'capital': return { model: `hex/castle_${team}`, fill: 1.0, props: [['hex/weaponrack', -0.45, 0.42, 0.35]] };
      case 'house': return { model: variant % 2 ? `hex/home_B_${team}` : `hex/home_A_${team}`, fill: 0.85 };
      case 'storehouse': return { model: variant % 2 ? `hex/market_${team}` : `hex/lumbermill_${team}`, fill: 0.95 };
      case 'barracks': return { model: `hex/barracks_${team}`, fill: 0.95, props: [['hex/tent', 0.42, -0.42, 0.45]] };
      case 'farm': return { model: 'hex/grain', fill: 0.95 };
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
    default: return { model: 'space/structure_low', fill: 0.9 };
  }
}

export type Grip = 'unarmed' | 'one' | 'two' | 'spear' | 'bow' | 'rifle' | 'pistol' | 'staff' | 'throw';

export interface UnitSpec {
  /** KayKit Rig_Medium character, if any. */
  char?: string;
  right?: string;
  left?: string;
  grip: Grip;
  scale: number;
  /** Vehicle, mount or machine model (rider sits on top when `char` is set). */
  ride?: string;
  rideLen?: number;
  rideYaw?: number;
  /** Height of the saddle as a fraction of the mount height. */
  seat?: number;
  /** Team tint strength for vehicle materials. */
  tint?: number;
  hover?: number;
}

const CHAR_SCALE = 0.36;

const pick = <T,>(list: T[], era: number): T => list[Math.min(list.length - 1, era)];

export function unitSpec(kind: EntityKind, era: number, faction: string): UnitSpec {
  const s = CHAR_SCALE;
  switch (kind) {
    case 'worker':
      return { char: pick(['Caveman', 'Farmer_A', 'Farmer_A', 'Farmer_B', 'Farmer_B', 'Engineer', 'Engineer', 'Robot_One'], era), grip: 'unarmed', scale: s };
    case 'melee':
      return pick<UnitSpec>([
        { char: 'Caveman', right: 'items/Caveman_Club', grip: 'one', scale: s },
        { char: 'Barbarian', right: 'items/spear_A', grip: 'spear', scale: s },
        { char: 'Barbarian', right: 'items/axe_1handed', left: 'items/shield_round_color', grip: 'one', scale: s },
        { char: 'Knight', right: 'items/sword_1handed', left: 'items/shield_square_color', grip: 'one', scale: s },
        { char: 'Knight', right: 'items/halberd', grip: 'spear', scale: s },
        { char: 'ToySoldier', right: 'items/ToySoldier_Rifle', grip: 'rifle', scale: s * 0.9 },
        { char: 'Survivalist', right: 'items/shotgun', left: 'items/ballistic_shield', grip: 'pistol', scale: s },
        { char: 'Robot_One', right: 'items/hammer_B', grip: 'two', scale: s * 1.05 },
      ], era);
    case 'ranged':
      return pick<UnitSpec>([
        { char: 'Caveman', right: 'items/Caveman_Spear', grip: 'throw', scale: s },
        { char: 'Ranger', left: 'items/bow_withString', grip: 'bow', scale: s },
        { char: 'Ranger', left: 'items/bow_withString', grip: 'bow', scale: s },
        { char: 'Ranger', right: 'items/crossbow_2handed', grip: 'rifle', scale: s },
        { char: 'Marksman', right: 'items/Marksman_Rifle', grip: 'rifle', scale: s },
        { char: 'Marksman', right: 'items/Marksman_Rifle', grip: 'rifle', scale: s },
        { char: 'ToySoldier', right: 'items/ToySoldier_Rifle', grip: 'rifle', scale: s * 0.9 },
        { char: 'SpaceRanger', right: 'items/SpaceRanger_Rifle', grip: 'rifle', scale: s },
      ], era);
    case 'healer':
      return pick<UnitSpec>([
        { char: 'Druid', right: 'items/druid_staff', grip: 'staff', scale: s },
        { char: 'Druid', right: 'items/druid_staff', grip: 'staff', scale: s },
        { char: 'Druid', right: 'items/druid_staff', grip: 'staff', scale: s },
        { char: 'Cleric', right: 'items/staff', grip: 'staff', scale: s },
        { char: 'Cleric', right: 'items/staff', grip: 'staff', scale: s },
        { char: 'Hiker', grip: 'staff', scale: s },
      ], era);
    case 'cavalry':
      if (era >= 7) return { ride: 'space/spacetruck', rideLen: 0.9, rideYaw: FACE_Z, grip: 'unarmed', scale: 1, tint: 0.35, hover: 0.12 };
      if (era >= 6) return { ride: 'vehicles/car', rideLen: 1.15, rideYaw: FACE_Z, grip: 'unarmed', scale: 1, tint: 0.4 };
      return {
        ride: era >= 5 ? 'vehicles/Horse_White' : 'vehicles/Horse', rideLen: 0.95, rideYaw: FACE_Z, seat: 0.55, scale: s * 0.9,
        ...pick<Partial<UnitSpec>>([
          { char: 'Barbarian', right: 'items/spear_A', grip: 'spear' },
          { char: 'Barbarian', right: 'items/spear_A', grip: 'spear' },
          { char: 'Barbarian', right: 'items/axe_1handed', grip: 'one' },
          { char: 'Knight', right: 'items/sword_1handed', left: 'items/shield_square_color', grip: 'one' },
          { char: 'Knight', right: 'items/halberd', grip: 'spear' },
          { char: 'ToySoldier', right: 'items/sword_1handed', grip: 'one' },
        ], era),
      } as UnitSpec;
    case 'siege':
      return pick<UnitSpec>([
        { ride: 'vehicles/siege-catapult', rideLen: 1.2, grip: 'unarmed', scale: 1, tint: 0 },
        { ride: 'vehicles/siege-catapult', rideLen: 1.2, grip: 'unarmed', scale: 1, tint: 0 },
        { ride: 'vehicles/siege-catapult', rideLen: 1.2, grip: 'unarmed', scale: 1, tint: 0 },
        { ride: 'vehicles/siege-trebuchet', rideLen: 1.3, grip: 'unarmed', scale: 1, tint: 0 },
        { ride: 'vehicles/siege-ballista', rideLen: 1.2, grip: 'unarmed', scale: 1, tint: 0 },
        { ride: 'vehicles/Tank3', rideLen: 1.45, rideYaw: Math.PI, grip: 'unarmed', scale: 1, tint: 0.35 },
      ], era);
    case 'tank':
      return pick<UnitSpec>([
        { ride: 'vehicles/Tank4', rideLen: 1.5, rideYaw: Math.PI, grip: 'unarmed', scale: 1, tint: 0.3 },
        { ride: 'vehicles/Tank4', rideLen: 1.5, rideYaw: Math.PI, grip: 'unarmed', scale: 1, tint: 0.3 },
        { ride: 'vehicles/Tank4', rideLen: 1.5, rideYaw: Math.PI, grip: 'unarmed', scale: 1, tint: 0.3 },
        { ride: 'vehicles/Tank4', rideLen: 1.5, rideYaw: Math.PI, grip: 'unarmed', scale: 1, tint: 0.3 },
        { ride: 'vehicles/Tank4', rideLen: 1.5, rideYaw: Math.PI, grip: 'unarmed', scale: 1, tint: 0.3 },
        { ride: 'vehicles/Tank4', rideLen: 1.5, rideYaw: Math.PI, grip: 'unarmed', scale: 1, tint: 0.3 },
        { ride: 'vehicles/Tank', rideLen: 1.55, rideYaw: Math.PI, grip: 'unarmed', scale: 1, tint: 0.35 },
        { ride: 'vehicles/Tank2', rideLen: 1.6, rideYaw: Math.PI, grip: 'unarmed', scale: 1, tint: 0.4 },
      ], era);
    case 'aircraft':
      return era >= 7
        ? { ride: 'vehicles/Bob', rideLen: 1.5, rideYaw: FACE_Z, grip: 'unarmed', scale: 1, tint: 0.3, hover: 0.75 }
        : { ride: 'space/lander_A', rideLen: 1.2, grip: 'unarmed', scale: 1, tint: 0.35, hover: 0.75 };
    case 'unique':
      if (faction === 'ashen') return { char: 'Barbarian', right: 'items/axe_2handed', grip: 'two', scale: s * 1.1 };
      if (faction === 'tide') return { char: 'Rogue_Hooded', right: 'items/crossbow_2handed', grip: 'rifle', scale: s };
      if (faction === 'sun') return { char: 'Paladin', right: 'items/halberd', grip: 'spear', scale: s * 0.9, ride: 'vehicles/Horse_White', rideLen: 1.0, rideYaw: FACE_Z, seat: 0.55 };
      return { char: 'Survivalist', grip: 'throw', scale: s };
    case 'hero':
      if (faction === 'ashen') return { char: 'Barbarian', right: 'items/axe_2handed', grip: 'two', scale: s * 1.35 };
      if (faction === 'tide') return { char: 'Marksman', right: 'items/Marksman_Rifle', grip: 'rifle', scale: s * 1.25 };
      if (faction === 'sun') return { char: 'Paladin', right: 'items/sword_1handed', left: 'items/shield_square_color', grip: 'one', scale: s * 1.05, ride: 'vehicles/Horse_White', rideLen: 1.15, rideYaw: FACE_Z, seat: 0.55 };
      return { char: 'Engineer', right: 'items/engineer_Wrench', grip: 'one', scale: s * 1.35 };
    default:
      return { char: 'Farmer_A', grip: 'unarmed', scale: s };
  }
}

/** Animation clip names (KayKit Rig_Medium) per action and grip. */
export function clipFor(action: 'idle' | 'walk' | 'attack' | 'work' | 'death' | 'ride', grip: Grip, tool: string): string {
  switch (action) {
    case 'idle': return grip === 'two' || grip === 'spear' ? 'Melee_2H_Idle' : grip === 'bow' ? 'Ranged_Bow_Idle' : 'Idle_A';
    case 'walk': return grip === 'rifle' ? 'Running_HoldingRifle' : 'Walking_A';
    case 'ride': return 'Sit_Chair_Idle';
    case 'death': return 'Death_A';
    case 'work':
      return tool === 'axe' ? 'Chopping' : tool === 'pick' ? 'Pickaxing' : tool === 'hammer' ? 'Hammering' : tool === 'basket' ? 'Working_A' : 'Work_A';
    case 'attack':
      switch (grip) {
        case 'one': return 'Melee_1H_Attack_Chop';
        case 'two': return 'Melee_2H_Attack_Chop';
        case 'spear': return 'Melee_2H_Attack_Stab';
        case 'bow': return 'Ranged_Bow_Release';
        case 'rifle': return 'Ranged_2H_Shoot';
        case 'pistol': return 'Ranged_1H_Shoot';
        case 'staff': return 'Ranged_Magic_Spellcasting';
        case 'throw': return 'Throw';
        default: return 'Melee_Unarmed_Attack_Punch_A';
      }
  }
}

export const TOOL_MODEL: Record<string, string> = { axe: 'items/tool_axe', pick: 'items/tool_pickaxe', hammer: 'items/tool_hammer', basket: 'items/Food_Basket_A_Berries' };

/** Every model the game may show, for preloading. */
export function allModels(): string[] {
  const out = new Set<string>(['hex/scaffolding', 'hex/destroyed', 'hex/flag_blue', 'hex/flag_red']);
  const kinds: EntityKind[] = ['capital', 'house', 'storehouse', 'barracks', 'farm', 'factory', 'airfield', 'silo'];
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
    const units: EntityKind[] = ['worker', 'melee', 'ranged', 'healer', 'cavalry', 'siege', 'tank', 'aircraft', 'unique', 'hero'];
    for (const f of ['ashen', 'tide', 'sun', 'iron']) {
      for (const k of units) {
        const u = unitSpec(k, era, f);
        if (u.char) out.add('chars/' + u.char);
        if (u.right) out.add(u.right);
        if (u.left) out.add(u.left);
        if (u.ride) out.add(u.ride);
      }
    }
  }
  for (const t of Object.values(TOOL_MODEL)) out.add(t);
  for (const n of NATURE_MODELS) out.add(n);
  for (const a of ['General', 'MovementBasic', 'CombatMelee', 'CombatRanged', 'Tools', 'Simulation']) out.add('anims/' + a);
  return [...out];
}

export const TREES_BROAD = ['nature/CommonTree_1', 'nature/CommonTree_2', 'nature/CommonTree_3', 'nature/CommonTree_4', 'nature/CommonTree_5'];
export const TREES_PINE = ['nature/PineTree_1', 'nature/PineTree_2', 'nature/PineTree_3', 'nature/PineTree_4', 'nature/PineTree_5'];
export const GOLD = ['rts/Resource_Gold_1', 'rts/Resource_Gold_2', 'rts/Resource_Gold_3'];
export const STONE = ['rts/Resource_Rock_1', 'rts/Resource_Rock_2', 'rts/Resource_Rock_3'];
export const BERRIES = ['nature/BushBerries_1', 'nature/BushBerries_2'];
export const WHEAT = ['nature/Wheat_1', 'nature/Wheat_2', 'nature/Wheat_3', 'nature/Wheat_4'];
export const DECOR = ['nature/Grass', 'nature/Grass_2', 'nature/Grass_Short', 'nature/Flowers', 'nature/Plant_1', 'nature/Bush_1', 'nature/Bush_2', 'nature/Rock_Moss_1', 'nature/Rock_Moss_2', 'nature/TreeStump'];
const NATURE_MODELS = [...TREES_BROAD, ...TREES_PINE, ...GOLD, ...STONE, ...BERRIES, ...WHEAT, ...DECOR];
