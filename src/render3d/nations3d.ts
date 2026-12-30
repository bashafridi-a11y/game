import type { EntityKind } from '../entities/types';
import type { Dress, FolkSpec, Hat, Stance } from './folk';
import type { Tack } from './gear';
import { POWER_CHAMPIONS, POWER_ENGINES, POWER_LOOKS } from './powers3d';
import type { Offhand, Weapon } from './props';

/**
 * How each people's soldiers are armed and dressed, era by era. Pure data, read by catalog.ts.
 * Up to the Gunpowder Era soldiers on foot are dressed figures with the weapons of their nation;
 * from then on the sculpted soldiers wear its headgear and its dye over the common uniform.
 */
export interface NationLook {
  /** Foot soldiers on the dressed figure, by era (missing eras use the common look). */
  melee: Partial<Record<number, FolkSpec>>;
  ranged: Partial<Record<number, FolkSpec>>;
  /** Over the sculpted musketeer (4), rifleman (5), marine (6) and exo suit (7). */
  hats?: Partial<Record<number, Hat>>;
  /** Over riders, by era. */
  riderHats?: Partial<Record<number, Hat>>;
  /** Uniform dye for the sculpted soldiers and riders. */
  dye?: string;
  /** Marks and colours of its vehicles, engines, aircraft and ships (craftKit.ts). */
  livery: Livery;
}

/** A nation's paint for its machines: `coat` is the base colour, `mark` the second, drawn as `pattern`. */
export interface Livery {
  coat: string;
  mark: string;
  pattern: Pattern;
}
export type Pattern = 'eagle' | 'cloud' | 'scale' | 'star' | 'wave' | 'ember' | 'tide' | 'ray' | 'rivet'
  // Camouflage of the powers of Part Two.
  | 'blotch' | 'band' | 'digital' | 'brush' | 'splinter' | 'lizard' | 'reed' | 'speckle' | 'streak';
export const PATTERNS: Pattern[] = ['eagle', 'cloud', 'scale', 'star', 'wave', 'ember', 'tide', 'ray', 'rivet', 'blotch', 'band', 'digital', 'brush', 'splinter', 'lizard', 'reed', 'speckle', 'streak'];

const folk = (dress: Dress, stance: Stance, right?: Weapon, left?: Offhand): FolkSpec => ({ dress, stance, right, left });
const bow = (dress: Dress, left: Offhand = 'bow'): FolkSpec => ({ dress: { back: 'quiver', ...dress }, stance: 'bow', left });

const ASHEN: Dress = { coat: '#7a3a22', legs: '#4a3322', shirt: '#9a5a34', hat: 'band', fur: '#5a3f2a', skirt: 'team' };
const TIDE: Dress = { coat: '#55748a', legs: '#3b4a55', shirt: '#e8e2d0', hat: 'cap', skirt: 'team' };
const SUN: Dress = { coat: '#ead9a8', legs: '#b08a4a', shirt: '#fff3cf', hat: 'sunhelm', skirt: 'team' };
const IRON: Dress = { coat: '#5c5148', legs: '#46403a', shirt: '#cfc4b0', hat: 'kettle', skirt: 'team' };
const ROME: Dress = { coat: '#dfd3b8', legs: '#b58a62', shirt: '#efe6cf', hat: 'galea', skirt: 'team', bareShins: true };
const CHINA: Dress = { coat: '#5a4334', legs: '#3b332c', shirt: 'team', hat: 'lamellar', skirt: 'team' };
const PERSIA: Dress = { coat: '#c79a48', legs: '#7b4f6b', shirt: '#f0dfae', hat: 'feltcap', skirt: 'team' };
const SARACEN: Dress = { coat: '#ece4d0', legs: '#cbbd9c', shirt: '#ffffff', hat: 'turban', skirt: 'team' };
const OTTOMAN: Dress = { coat: '#8a5f4c', legs: '#d9ccb0', shirt: '#efe2c4', hat: 'turban', skirt: 'team' };

export const LOOKS: Record<string, NationLook> = {
  ashen: {
    melee: {
      1: folk({ ...ASHEN, finish: 'hide', bareShins: true }, 'sword', 'waraxe', 'shield_round'),
      2: folk({ ...ASHEN, finish: 'mail' }, 'sword', 'waraxe', 'shield_round'),
      3: folk({ ...ASHEN, finish: 'mail', hat: 'conical' }, 'heavy', 'greataxe'),
      4: folk({ ...ASHEN, finish: 'plate', hat: 'conical' }, 'pike', 'halberd'),
    },
    ranged: { 1: bow({ ...ASHEN, finish: 'hide', bareShins: true }), 2: bow({ ...ASHEN, finish: 'hide', hat: 'cowl' }) },
    livery: { coat: '#8a6248', mark: '#4b2a1c', pattern: 'ember' },
  },
  tide: {
    melee: {
      1: folk({ ...TIDE, bareShins: true }, 'spear', 'trident', 'shield_round'),
      2: folk({ ...TIDE, finish: 'mail' }, 'sword', 'sword', 'kalkan'),
      3: folk({ ...TIDE, finish: 'mail', hat: 'conical' }, 'spear', 'trident', 'shield_kite'),
      4: folk({ ...TIDE, finish: 'plate', hat: 'morion' }, 'pike', 'pike'),
    },
    ranged: { 1: bow({ ...TIDE, bareShins: true }), 2: bow({ ...TIDE, hat: 'cowl' }) },
    livery: { coat: '#a9b4b4', mark: '#5f7f8c', pattern: 'tide' },
  },
  sun: {
    melee: {
      1: folk({ ...SUN, bareShins: true }, 'spear', 'spear', 'kalkan'),
      2: folk(SUN, 'sword', 'khopesh', 'kalkan'),
      3: folk({ ...SUN, finish: 'plate' }, 'sword', 'khopesh', 'shield_kite'),
      4: folk({ ...SUN, finish: 'plate' }, 'pike', 'glaive'),
    },
    ranged: { 1: bow({ ...SUN, hat: 'band', bareShins: true }), 2: bow(SUN) },
    livery: { coat: '#dcc68c', mark: '#b98a35', pattern: 'ray' },
  },
  iron: {
    melee: {
      1: folk({ ...IRON, bareShins: true }, 'pike', 'halberd'),
      2: folk({ ...IRON, finish: 'mail' }, 'pike', 'halberd'),
      3: folk({ ...IRON, finish: 'plate' }, 'pike', 'halberd'),
      4: folk({ ...IRON, finish: 'plate', hat: 'morion' }, 'pike', 'pike'),
    },
    ranged: { 1: bow({ ...IRON, hat: 'cap', bareShins: true }), 2: bow({ ...IRON, finish: 'mail' }) },
    livery: { coat: '#9a958a', mark: '#5e5c58', pattern: 'rivet' },
  },
  rome: {
    melee: {
      1: folk({ ...ROME, hat: 'crested' }, 'spear', 'spear', 'scutum'),
      2: folk({ ...ROME, finish: 'bands' }, 'sword', 'gladius', 'scutum'),
      3: folk({ ...ROME, finish: 'bands', bareShins: false, pauldrons: true }, 'sword', 'gladius', 'scutum'),
      4: folk({ ...ROME, finish: 'bands', bareShins: false }, 'pike', 'pike'),
    },
    ranged: {
      1: folk({ ...ROME, hat: 'band' }, 'throw', 'pilum'),
      2: folk({ ...ROME, finish: 'mail' }, 'throw', 'pilum'),
      3: bow({ ...ROME, finish: 'mail', bareShins: false }, 'compbow'),
    },
    hats: { 4: 'galea', 5: 'crestfin', 6: 'crestfin', 7: 'crestfin' },
    riderHats: { 1: 'crested', 2: 'galea', 3: 'galea', 4: 'galea' },
    dye: '#a58f78',
    livery: { coat: '#c9b391', mark: '#7f3b30', pattern: 'eagle' },
  },
  china: {
    melee: {
      1: folk({ ...CHINA, bareShins: true, hat: 'cap' }, 'pike', 'daggeraxe'),
      2: folk({ ...CHINA, finish: 'lamellar' }, 'sword', 'sword', 'kalkan'),
      3: folk({ ...CHINA, finish: 'lamellar' }, 'pike', 'glaive'),
      4: folk({ ...CHINA, finish: 'lamellar', coat: '#6b5440' }, 'pike', 'pike'),
    },
    ranged: { 1: bow({ ...CHINA, hat: 'cap' }), 2: bow({ ...CHINA, finish: 'lamellar' }), 3: folk({ ...CHINA, finish: 'lamellar', back: 'quiver' }, 'aim', 'repeater') },
    hats: { 4: 'lamellar', 5: 'tassel', 6: 'tassel', 7: 'tassel' },
    riderHats: { 1: 'lamellar', 2: 'lamellar', 3: 'lamellar', 4: 'lamellar' },
    dye: '#7a6248',
    livery: { coat: '#b8925f', mark: '#5d7a62', pattern: 'cloud' },
  },
  persia: {
    melee: {
      1: folk(PERSIA, 'spear', 'spear', 'wickershield'),
      2: folk({ ...PERSIA, finish: 'lamellar' }, 'spear', 'spear', 'wickershield'),
      3: folk({ ...PERSIA, finish: 'mail', hat: 'veilhelm' }, 'sword', 'mace', 'kalkan'),
      4: folk({ ...PERSIA, finish: 'plate', hat: 'veilhelm' }, 'pike', 'pike'),
    },
    ranged: { 1: bow(PERSIA), 2: bow({ ...PERSIA, finish: 'lamellar' }, 'compbow'), 3: bow({ ...PERSIA, finish: 'mail', hat: 'veilhelm' }, 'compbow') },
    hats: { 4: 'feltcap', 5: 'aigrette', 6: 'aigrette', 7: 'aigrette' },
    riderHats: { 1: 'feltcap', 2: 'feltcap', 3: 'veilhelm', 4: 'feltcap' },
    dye: '#a8834a',
    livery: { coat: '#d0a765', mark: '#6d4a66', pattern: 'scale' },
  },
  saracen: {
    melee: {
      1: folk(SARACEN, 'spear', 'spear', 'kalkan'),
      2: folk({ ...SARACEN, finish: 'mail', hat: 'turbanhelm' }, 'sword', 'saif', 'kalkan'),
      3: folk({ ...SARACEN, finish: 'lamellar', hat: 'turbanhelm', coat: '#d8c79c' }, 'sword', 'saif', 'kalkan'),
      4: folk({ ...SARACEN, finish: 'mail', hat: 'turbanhelm' }, 'pike', 'pike'),
    },
    ranged: { 1: bow(SARACEN), 2: bow({ ...SARACEN, finish: 'mail' }, 'compbow'), 3: bow({ ...SARACEN, finish: 'mail', hat: 'turbanhelm' }, 'compbow') },
    hats: { 4: 'turban', 5: 'keffiyeh', 6: 'keffiyeh', 7: 'neckveil' },
    riderHats: { 1: 'turban', 2: 'turban', 3: 'turbanhelm', 4: 'turban' },
    dye: '#c9b083',
    livery: { coat: '#e0d2ac', mark: '#4f8078', pattern: 'star' },
  },
  ottoman: {
    melee: {
      1: folk({ ...OTTOMAN, hat: 'cap', fur: '#6b5138' }, 'spear', 'spear', 'kalkan'),
      2: folk({ ...OTTOMAN, finish: 'mail' }, 'sword', 'kilij', 'kalkan'),
      3: folk({ ...OTTOMAN, finish: 'mail', hat: 'turbanhelm', pauldrons: true }, 'sword', 'kilij', 'kalkan'),
      4: folk({ ...OTTOMAN, finish: 'plate', hat: 'bork' }, 'pike', 'halberd'),
    },
    ranged: { 1: bow({ ...OTTOMAN, hat: 'cap' }, 'compbow'), 2: bow(OTTOMAN, 'compbow'), 3: bow({ ...OTTOMAN, finish: 'mail', hat: 'turbanhelm' }, 'compbow') },
    hats: { 4: 'bork', 5: 'fez', 6: 'foldcap', 7: 'foldcap' },
    riderHats: { 1: 'turban', 2: 'turban', 3: 'turbanhelm', 4: 'bork' },
    dye: '#8f6f5c',
    livery: { coat: '#bf9d7c', mark: '#8a3f3a', pattern: 'wave' },
  },
  ...POWER_LOOKS,
};

/** Special units and leaders of the nations: a dressed figure, or a sculpted one in the nation's headgear. */
export type Champion =
  | { folk: FolkSpec; woman?: boolean; size: number }
  | { rig: string; hat: Hat; size: number; dye?: string }
  | { rider: string; hat: Hat; len: number; dye?: string; tack?: Tack; bow?: Offhand; minRank?: number };

export const CHAMPIONS: Record<string, Partial<Record<EntityKind, Champion>>> = {
  rome: {
    unique: { folk: folk({ ...ROME, coat: '#b9a98a', finish: 'bands', pauldrons: true, bareShins: false }, 'sword', 'gladius', 'scutum'), size: 1.1 },
    hero: { folk: folk({ ...ROME, coat: '#efe6d0', finish: 'plate', hat: 'officer', cape: true, pauldrons: true }, 'sword', 'gladius', 'kalkan'), size: 1.2 },
  },
  china: {
    unique: { folk: folk({ ...CHINA, coat: '#7a4a30', finish: 'lamellar', pauldrons: true }, 'pike', 'firelance'), size: 1.06 },
    hero: { folk: folk({ coat: '#7d3f36', legs: '#e6d3a0', shirt: '#f3e6c4', finish: 'lamellar', hat: 'lamellar', cape: true, pauldrons: true }, 'pike', 'glaive'), woman: true, size: 1.2 },
  },
  persia: {
    unique: { folk: folk({ ...PERSIA, coat: '#d9b05a', finish: 'lamellar', legs: '#6d4a66' }, 'spear', 'spear', 'wickershield'), size: 1.06 },
    hero: { rider: 'rider-knight', hat: 'crown', len: 0.98, dye: '#c79a58', minRank: 3 },
  },
  saracen: {
    unique: { rider: 'rider-warrior', hat: 'turban', len: 0.86, dye: '#c0a070', tack: 'saddle', bow: 'compbow' },
    hero: { rider: 'rider-knight', hat: 'turbanhelm', len: 0.98, dye: '#efe6cc', minRank: 3 },
  },
  ottoman: {
    unique: { rig: 'inf-musketman', hat: 'bork', size: 1.04, dye: '#a05f4c' },
    hero: { folk: folk({ ...OTTOMAN, coat: '#7a4636', finish: 'plate', hat: 'turban', fur: '#b79a6c', cape: true }, 'heavy', 'gurz'), size: 1.22 },
  },
  ...POWER_CHAMPIONS,
};

/** The weapon each people's war engine carries (engines3d.ts). */
export type EngineWeapon = 'bolt' | 'harpoon' | 'rockets' | 'siphon' | 'mirror' | 'sundisc' | 'bombard' | 'firepot' | 'organ' | ModernWeapon;
/** Built for motor carriers only: the powers of Part Two have no carts. */
export type ModernWeapon = 'rails' | 'howitzer' | 'longgun' | 'quadgun' | 'lance' | 'flamer';
export const MODERN_WEAPONS: ModernWeapon[] = ['rails', 'howitzer', 'longgun', 'quadgun', 'lance', 'flamer'];
export const WAR_ENGINES: Record<string, EngineWeapon> = {
  ashen: 'firepot', tide: 'harpoon', sun: 'sundisc', iron: 'organ', rome: 'bolt', china: 'rockets', persia: 'siphon', saracen: 'mirror', ottoman: 'bombard',
  ...POWER_ENGINES,
};
