import { flightAlt, type EntityKind } from '../entities/types';
import { eraStyle } from '../entities/eras';
import type { Dress, FolkSpec, Hat } from './folk';
import { CHAMPIONS, LOOKS, MODERN_WEAPONS, WAR_ENGINES } from './nations3d';
import type { Offhand, Weapon } from './props';
import type { Tack } from './gear';

/**
 * Which CC0 model represents each kind, era and faction (files in public/models).
 * Pure data: the renderer turns these specs into scene objects.
 *
 * Yaw offsets turn a model so that it faces +X, the renderer's forward axis.
 * KayKit and Quaternius characters face +Z (yaw +PI/2).
 */
export const FACE_Z = Math.PI / 2;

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
    case 'satstation': return { model: 'space/basemodule_B', fill: 0.9, flag: true };
    case 'dock': return { model: era >= 7 ? 'space/cargodepot_B' : 'space/cargodepot_A', fill: 0.7, flag: true, props: [['space/containers_A', -0.4, 0.4, 0.4]] };
    default: return { model: 'space/structure_low', fill: 0.9 };
  }
}

export interface UnitSpec {
  /** The model: a sculpted figure, a rider on a mount, or a machine. */
  ride: string;
  /** A villager rig dressed, armed and posed by folk.ts. */
  folk?: FolkSpec;
  rideLen?: number;
  rideYaw?: number;
  /** Real-surface materials for vehicles. */
  real?: boolean;
  hover?: number;
  /** Baked colours pulled toward this tint (nuclear-era ceramic armour). */
  tint?: string;
  /** Closed helmet with a glowing visor over the rig's own headgear. */
  visor?: boolean;
  /** Headgear of the nation, over the sculpted figure's own. */
  hat?: Hat;
  /** Uniform dye of the nation: baked colours pulled halfway toward it. */
  dye?: string;
  /** Rider: a bow in the left hand. */
  bow?: Offhand;
  /** Dress as at least this rank (heroes and elite riders). */
  minRank?: number;
  /** Fit the ride model to this height (whole rigged figures, e.g. foot soldiers) instead of rideLen. */
  rigH?: number;
  /** Horse tack and barding (realistic horses only). */
  tack?: Tack;
  /** Ship: sits with its waterline (the model's y = 0) on the water, hull below. */
  float?: boolean;
  /** Ship: its guns fire from the sides, so it turns a flank to the enemy. */
  broadside?: boolean;
  /** Ship: a model carried on deck (siege engine), fitted to `len` tiles, `y` tiles above the waterline and `z` ahead of the middle. */
  deck?: { model: string; len: number; y: number; z: number };
  /** A cart behind the horse: its model and length in tiles. */
  tow?: { model: string; len: number };
  /** Rocket pods on the roof (rocket artillery). */
  rack?: boolean;
  /** Paint the model's owner-colour material (`baked-owner`) in the team colour. */
  team?: boolean;
  /** Sculpted rig: a weapon held on its `prop` bone (the bone its clips aim a long gun with). */
  held?: Weapon;
}

/**
 * A person stands this many tiles tall: larger than life beside the houses, so that faces, arms and
 * colours can be told apart at playing distance.
 */
const H = 0.8;
/** Riders grow with the people on foot. */
const RIDER = 1.2;

/** A sculpted, rigged CC0 figure with its own idle/move/fight/die clips and owner-colour mask. */
const rig = (name: string, h = H): UnitSpec => ({ ride: `real/${name}`, rigH: h, rideYaw: FACE_Z, team: true });
/** A villager rig in an outfit from folk.ts. */
const folk = (spec: FolkSpec, woman = false, h = H): UnitSpec => ({ ride: woman ? 'real/worker-woman' : 'real/worker-man', rigH: woman ? h * 0.95 : h, rideYaw: FACE_Z, folk: spec });

const pick = <T,>(list: T[], era: number): T => list[Math.min(list.length - 1, era)];

/**
 * Gatherers share one badge in every age: pale work clothes, a wide sun hat (a yellow hard hat and
 * safety vest in modern times), a big basket on the back and a tool on the shoulder. No soldier
 * wears any of these.
 */
function gatherer(era: number, woman: boolean): UnitSpec {
  const dress: Dress = era === 0
    ? { coat: '#c89a5e', legs: woman ? '#8a5a30' : '#9c6b3c', shirt: '#dcbf8e', finish: 'hide', hat: 'straw', back: 'basket', bareShins: !woman }
    : era <= 2 ? { coat: '#e2cda0', legs: woman ? '#a9793f' : '#8b6c47', hat: 'straw', back: 'basket' }
      : era <= 4 ? { coat: '#d9c08e', legs: woman ? '#7f5c38' : '#6f5a45', hat: 'straw', back: 'basket', apron: '#f0e8d4' }
        : era === 5 ? { coat: '#d6c7a4', legs: woman ? '#5d6472' : '#4c5f7d', hat: 'straw', back: 'basket', apron: '#8a5c33' }
          : { coat: '#d8d2c0', legs: '#46618a', hat: 'hardhat', back: 'toolpack', hivis: true };
  return folk({ dress, stance: 'worker' }, woman && era < 6);
}

/** The nation's own soldiers, or undefined where it uses the common look. */
function nationSpec(kind: EntityKind, era: number, faction: string): UnitSpec | undefined {
  const champion = CHAMPIONS[faction]?.[kind];
  if (champion) {
    if ('folk' in champion) return folk(champion.folk, champion.woman, H * champion.size);
    if ('rig' in champion) return { ...rig(champion.rig, H * champion.size), hat: champion.hat, dye: champion.dye };
    const { rider, len, hat, dye, tack, bow, minRank } = champion;
    return { ride: `real/${rider}`, rideLen: len * RIDER, rideYaw: FACE_Z, team: true, hat, dye, tack, bow, minRank };
  }
  const look = LOOKS[faction];
  if (!look) return undefined;
  const dressed = kind === 'melee' || kind === 'ranged' ? look[kind][era] : undefined;
  if (dressed) return folk(dressed);
  const hat = kind === 'melee' || kind === 'ranged' ? look.hats?.[era] : kind === 'cavalry' ? look.riderHats?.[era] : undefined;
  if (!hat) return undefined;
  const base = commonSpec(kind, era, '');
  // The crusader's surcoat bears a cross: other nations ride in their own gear on an armoured horse.
  if (base.ride === 'real/rider-crusader') return { ...base, ride: 'real/rider-warrior', tack: 'shabraque', hat, dye: look.dye };
  return { ...base, hat, dye: look.dye };
}

export function unitSpec(kind: EntityKind, era: number, faction: string, variant = 0): UnitSpec {
  return nationSpec(kind, era, faction) ?? commonSpec(kind, era, faction, variant);
}

function commonSpec(kind: EntityKind, era: number, faction: string, variant = 0): UnitSpec {
  switch (kind) {
    case 'worker':
      return gatherer(era, variant % 3 === 2);
    case 'melee':
      return pick<UnitSpec>([
        rig('inf-warrior'),
        // Spearman: bronze crested helmet, leather jerkin, round shield.
        folk({ dress: { coat: '#7d5230', legs: '#5a4530', shirt: 'team', hat: 'crested', skirt: 'team', bareShins: true }, stance: 'spear', right: 'spear', left: 'shield_round' }),
        // Swordsman: mail shirt and nasal helm.
        folk({ dress: { coat: 'team', legs: '#4f4436', shirt: 'team', finish: 'mail', hat: 'conical', skirt: 'team' }, stance: 'sword', right: 'sword', left: 'shield_round' }),
        // Man-at-Arms: great helm, mail, surcoat, kite shield and sword (tools/assets/graft.mjs).
        rig('inf-manatarms'),
        // Pikeman: breastplate, morion and a long pike.
        folk({ dress: { coat: 'team', legs: '#c9b68c', shirt: 'team', finish: 'plate', hat: 'morion', skirt: 'team' }, stance: 'pike', right: 'pike' }),
        rig('inf-rifleman'),
        rig('inf-marine'),
        { ...rig('inf-marine', H * 1.04), tint: '#dfe4e8', visor: true },
      ], era);
    case 'ranged':
      return pick<UnitSpec>([
        // Slinger: dark hides, fur mantle, headband.
        folk({ dress: { coat: '#6b472a', legs: '#54391f', shirt: '#7a5533', finish: 'hide', hat: 'band', back: 'satchel', bareShins: true, fur: '#4e3824', skirt: 'team' }, stance: 'sling', right: 'sling' }),
        folk({ dress: { coat: '#75502e', legs: '#5d4a33', shirt: 'team', hat: 'cap', back: 'quiver', skirt: 'team' }, stance: 'bow', left: 'bow' }),
        folk({ dress: { coat: '#4f5b36', legs: '#4d3c2a', shirt: 'team', hat: 'cowl', back: 'quiver', skirt: '#4a5533' }, stance: 'bow', left: 'bow' }),
        // Crossbowman: helm, mail and surcoat on the musketeer's rig, crossbow on its prop bone.
        { ...rig('inf-crossbowman'), held: 'crossbow' },
        rig('inf-musketman'),
        rig('inf-rifleman'),
        rig('inf-marine'),
        { ...rig('inf-marine'), tint: '#9fb0c0', visor: true },
      ], era);
    case 'healer':
      // White dress in every age; herbs and a crook first, a field pack with a green cross later.
      return era <= 4
        ? folk({ dress: { coat: '#f3efe2', legs: 'team', shirt: '#ffffff', hat: 'none', back: 'satchel' }, stance: 'staff', right: 'staff' }, true)
        : folk({ dress: { coat: '#f3f1ea', legs: era >= 6 ? '#dfe3e6' : 'team', shirt: '#ffffff', hat: era >= 6 ? 'visor' : 'none', back: 'medic', apron: era === 5 ? '#ffffff' : undefined }, stance: 'medic' }, era === 5);
    case 'cavalry':
      // Sculpted, rigged rider-and-horse models (one skin, their own idle/move/fight/die clips).
      // Stone and Bronze: the sculpted warrior on a bay horse (tools/assets/recipes/rider-warrior.json).
      if (era <= 4) {
        const r = (['rider-warrior', 'rider-warrior', 'rider-crusader', 'rider-knight', 'rider-dragoon'] as const)[era];
        return { ride: `real/${r}`, rideLen: 0.86 * RIDER, rideYaw: FACE_Z, team: true, ...(era < 2 ? { tack: 'blanket' as Tack } : {}) };
      }
      return era >= 7 ? { ...engine('proc/skimmer', 1.15), hover: 0.1 } : era === 6 ? engine('proc/scoutcar', 1.25) : engine('proc/armouredcar', 1.25);
    case 'siege':
      return pick<UnitSpec>([
        engine('proc/catapult', 1.2),
        engine('proc/catapult', 1.2),
        engine('proc/catapult', 1.2),
        engine('proc/trebuchet', 1.35),
        engine('proc/fieldcannon', 1.35),
        engine('proc/howitzer', 1.9),
        engine('proc/rockettruck', 1.65),
        engine('proc/railcrawler', 1.65),
      ], era);
    case 'saltcart':
      return { ride: `real/horse-${(['bay', 'chestnut', 'grey'] as const)[variant % 3]}`, rideLen: 0.92, rideYaw: FACE_Z, tack: 'blanket', tow: { model: 'proc/saltcart', len: 1.15 } };
    case 'signature':
      return warEngine(faction, era);
    case 'tank':
      return engine(era <= 5 ? 'proc/mediumtank' : era === 6 ? 'proc/battletank' : 'proc/coiltank', era <= 5 ? 1.7 : 1.9);
    // Every aircraft (air3d.ts), flak carrier, gun and siege engine (arms3d.ts) is a procedural model.
    case 'aircraft':
      return flyer(kind, era >= 7 ? 'proc/tiltfan' : 'proc/helicopter', era >= 7 ? 1.55 : 1.85);
    case 'fighter':
      return era <= 5 ? flyer(kind, 'proc/pursuit', 1.5) : era === 6 ? flyer(kind, 'proc/interceptor', 1.8) : flyer(kind, 'proc/arrowhead', 1.75);
    case 'bomber':
      return era <= 5 ? flyer(kind, 'proc/twinbomber', 2.2) : era === 6 ? flyer(kind, 'proc/heavybomber', 2.4) : flyer(kind, 'proc/nightwing', 2.4);
    case 'flaktrack':
      return engine(era <= 5 ? 'proc/flaktruck' : era === 6 ? 'proc/rocketcarrier' : 'proc/pulsecrawler', 1.6);
    case 'salvotruck':
      return era >= 7 ? engine('proc/swarmcrawler', 1.6) : engine('proc/salvotruck', 1.65);
    case 'missiletruck':
      return era >= 7 ? engine('proc/starfallcarrier', 2.0) : engine('proc/missiletruck', 2.15);
    case 'drone':
      return flyer(kind, era >= 7 ? 'proc/drone-disc' : 'proc/drone', 0.92);
    // Every ship is built in code (shipsSail.ts, shipsSteam.ts).
    case 'fisher':
      return era === 0 ? ship('raft', 0.78) : era <= 2 ? ship('skiff', 0.95) : era <= 4 ? ship('smack', 1.15) : era === 5 ? ship('steam-trawler', 1.35) : era === 6 ? ship('stern-trawler', 1.4) : ship('harvester', 1.35);
    case 'warship':
      if (era === 4) return { ...ship('frigate', 2.2), broadside: true };
      return ship((['war-galley', 'war-galley', 'trireme', 'war-cog', 'frigate', 'ironclad', 'destroyer', 'storm-cutter'] as const)[era], [1.8, 1.8, 2.1, 1.7, 2.2, 2.3, 2.5, 2.4][era]);
    case 'siegeship':
      return era <= 2 ? { ...ship('catapult-barge', 1.9), deck: { model: 'proc/catapult', len: 0.5, y: 0.14, z: 0.3 } }
        : era === 3 ? { ...ship('mangonel-hulk', 2.0), deck: { model: 'proc/trebuchet', len: 0.55, y: 0.18, z: 0.3 } }
          : era === 4 ? ship('bomb-ketch', 2.0) : era === 5 ? ship('river-monitor', 2.2) : era === 6 ? ship('cruiser', 2.9) : ship('rail-dreadnought', 3.0);
    case 'transport':
      return era <= 2 ? ship('cargo-barge', 1.6) : era === 3 ? ship('troop-cog', 1.75) : era === 4 ? ship('troop-ship', 2.1) : era === 5 ? ship('steam-transport', 2.4) : era === 6 ? ship('landing-craft', 2.0) : ship('hover-lander', 1.8);
    // The modern fleet (shipsFleet.ts, shipsCarrier.ts). Lengths in tiles.
    case 'submarine':
      return ship(`sub-${steelAge(era)}`, 1.7);
    case 'destroyer':
      return ship(`escort-${steelAge(era)}`, 1.9);
    case 'carrier':
      return ship(`carrier-${steelAge(Math.max(6, era))}`, 3.4);
    case 'missileship':
      return ship(`missileship-${steelAge(Math.max(6, era))}`, 2.6);
    case 'unique':
      if (faction === 'ashen') return folk({ dress: { coat: '#7a3420', legs: '#4a2f1e', shirt: '#a05a34', finish: 'hide', hat: 'band', fur: '#5a3a26', skirt: 'team', bareShins: true }, stance: 'heavy', right: 'greataxe' }, false, H * 1.08);
      if (faction === 'tide') return folk({ dress: { coat: '#3d5568', legs: '#2f3d4a', shirt: '#e8e2d0', hat: 'cowl', back: 'satchel', skirt: '#35495a' }, stance: 'throw', right: 'harpoon' });
      if (faction === 'sun') return { ride: 'real/rider-crusader', rideLen: 0.88 * RIDER, rideYaw: FACE_Z, team: true, minRank: 1 };
      return folk({ dress: { coat: '#5c5148', legs: '#3d3a38', shirt: '#d8cdb8', hat: 'goggles', back: 'satchel', apron: '#7b4d28' }, stance: 'throw', right: 'bomb' });
    case 'hero':
      if (faction === 'ashen') return folk({ dress: { coat: '#5e2b1c', legs: '#3f291b', shirt: '#8a4a2a', finish: 'plate', hat: 'crown', fur: '#6b4a30', skirt: 'team', cape: true, pauldrons: true }, stance: 'heavy', right: 'greataxe' }, false, H * 1.22);
      if (faction === 'tide') return { ...rig('inf-musketman', H * 1.18), minRank: 3 };
      if (faction === 'sun') return { ride: 'real/rider-knight', rideLen: 0.98 * RIDER, rideYaw: FACE_Z, team: true, minRank: 3 };
      return folk({ dress: { coat: '#6a4a32', legs: '#3f3a36', shirt: '#efe6cf', hat: 'goggles', back: 'boiler', apron: '#8a5528' }, stance: 'heavy', right: 'wrench' }, false, H * 1.18);
    default:
      return gatherer(era, false);
  }
}

function flyer(kind: EntityKind, model: string, len: number): UnitSpec {
  return { ride: model, rideLen: len, rideYaw: FACE_Z, team: true, hover: flightAlt(kind) };
}

/** A gun, siege engine or flak carrier from arms3d.ts. */
function engine(model: string, len: number): UnitSpec {
  return { ride: model, rideLen: len, rideYaw: FACE_Z, team: true };
}

/** The shape a nation's war engine takes in each age (engines3d.ts): horse-drawn cart, iron-tyred carriage, crawler, hover-age crawler. */
function warEngine(faction: string, era: number): UnitSpec {
  const weapon = WAR_ENGINES[faction] ?? 'bolt';
  const motor = (MODERN_WEAPONS as string[]).includes(weapon);
  const age = era <= 3 && !motor ? 'cart' : era === 4 && !motor ? 'carriage' : era <= 6 ? 'crawler' : 'nova';
  return engine(`proc/${weapon}-${age}`, (weapon === 'bombard' || weapon === 'longgun' ? 1.25 : 1) * [1.35, 1.4, 1.58, 1.62][['cart', 'carriage', 'crawler', 'nova'].indexOf(age)]);
}

/** Which of the three steel navies an era sails. */
function steelAge(era: number): string {
  return era <= 5 ? 'industrial' : era === 6 ? 'modern' : 'nuclear';
}

function ship(model: string, len: number): UnitSpec {
  return { ride: `proc/${model}`, rideLen: len, rideYaw: FACE_Z, team: true, float: true };
}

/** Every model the game may show, for preloading. */
export function allModels(): string[] {
  const out = new Set<string>(['hex/scaffolding', 'hex/destroyed', 'hex/flag_blue', 'hex/flag_red']);
  const kinds: EntityKind[] = ['capital', 'house', 'storehouse', 'barracks', 'farm', 'factory', 'airfield', 'silo', 'dock', 'satstation'];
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
    const units: EntityKind[] = ['worker', 'melee', 'ranged', 'healer', 'cavalry', 'siege', 'signature', 'tank', 'aircraft', 'fighter', 'bomber', 'flaktrack', 'salvotruck', 'missiletruck', 'unique', 'hero', 'fisher', 'warship', 'siegeship', 'transport', 'drone', 'submarine', 'destroyer', 'carrier', 'missileship'];
    for (const f of Object.keys(LOOKS)) {
      for (const k of units) {
        for (const v of [0, 2]) {
          const u = unitSpec(k, era, f, v);
          for (const m of [u.ride, u.deck?.model]) if (m && !m.startsWith('proc/')) out.add(m);
        }
      }
    }
  }
  for (const n of NATURE_MODELS) out.add(n);
  for (const n of ['real/deer', 'real/horse-bay', 'real/horse-chestnut', 'real/horse-grey', 'real/bison', 'real/caribou', 'real/fox']) out.add(n);
  // What lies at the caches (frontier3d.ts).
  for (const n of ['hex/sack', 'hex/tent', 'ph/wooden_crate_01', 'ph/wine_barrel_01', 'ph/stone_fire_pit']) out.add(n);
  out.add('real/fish-tuna');
  return [...out];
}

export const TREES_BROAD = ['proc/broad/0', 'proc/broad/1', 'proc/broad/2', 'proc/broad/3'];
export const TREES_PINE = ['proc/pine/0', 'proc/pine/1', 'proc/pine/2'];
export const GOLD = ['proc/gold/0', 'proc/gold/1', 'proc/gold/2'];
export const STONE = ['proc/stone/0', 'proc/stone/1', 'proc/stone/2'];
export const BERRIES = ['proc/berry/0', 'proc/berry/1', 'proc/berry/2'];
export const GRASS = ['proc/grass/0', 'proc/grass/1', 'proc/grass/2'];
/** `n` single plants or rocks out of a scanned set ('@k' picks the k-th mesh). */
const each = (set: string, n: number, look = ''): string[] => Array.from({ length: n }, (_, k) => `${set}@${k}${look}`);
/** Loose stones: mossy grey, desert sandstone, and fresh rubble the colour of the cliffs. */
export const ROCKS = [...each('ph/rock_moss_set_01', 6, '#grey'), ...each('ph/rock_moss_set_02', 7, '#grey')];
export const ROCKS_SAND = [...each('ph/rock_moss_set_01', 6, '#sand'), ...each('ph/rock_moss_set_02', 7, '#sand')];
export const SHRUBS = each('ph/shrub_03', 4);
export const FERNS = each('ph/fern_02', 4);
/** Ground clutter: [models, height, weight near forest, weight in open grass]. */
export const DECOR: Array<[string[], number, number, number]> = [
  [each('ph/grass_medium_02', 5), 0.2, 1.5, 3],
  [FERNS, 0.2, 4, 0.4],
  [SHRUBS, 0.28, 3, 1.2],
  [ROCKS, 0.12, 1.5, 0.7],
  [['ph/tree_stump_01'], 0.2, 0.6, 0],
  [['ph/dead_tree_trunk'], 0.14, 0.3, 0],
];
const NATURE_MODELS = [...new Set(DECOR.flatMap((d) => d[0].map((n) => n.split(/[@#]/)[0])))];
