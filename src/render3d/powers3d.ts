import type { EntityKind } from '../entities/types';
import type { Hat } from './folk';
import type { Champion, EngineWeapon, NationLook, Pattern } from './nations3d';

/**
 * How the powers of Part Two look (entities/powers.ts): headgear over the sculpted soldiers, the dye
 * of their uniforms, the paint of their machines and the weapon on their war engine. Read through
 * nations3d.ts, which joins these tables to those of the older nations.
 */
const look = (rifle: Hat, marine: Hat, exo: Hat, dye: string, coat: string, mark: string, pattern: Pattern): NationLook =>
  ({ melee: {}, ranged: {}, hats: { 4: rifle, 5: rifle, 6: marine, 7: exo }, dye, livery: { coat, mark, pattern } });

export const POWER_LOOKS: Record<string, NationLook> = {
  usa: look('pot', 'nethelm', 'nethelm', '#8b8460', '#8a8260', '#4f4a35', 'blotch'),
  russia: look('ushanka', 'ushanka', 'ushanka', '#8d8168', '#77785c', '#43452f', 'band'),
  prc: look('fieldcap', 'leafhelm', 'fieldcap', '#7d8160', '#8f9070', '#565b3c', 'digital'),
  britain: look('brodie', 'beret', 'brodie', '#93805a', '#96835c', '#4a4334', 'brush'),
  germany: look('flared', 'flared', 'flared', '#7f867c', '#8b8f84', '#595d4d', 'splinter'),
  france: look('ridge', 'kepi', 'ridge', '#8193a3', '#8c979c', '#5f5a48', 'lizard'),
  japan: look('neckcap', 'lacquerhelm', 'lacquerhelm', '#a1936a', '#a5966a', '#6a6238', 'reed'),
  italy: look('plumed', 'plumed', 'plumed', '#9aa08a', '#c2ab7c', '#76764f', 'speckle'),
  portugal: look('ribhelm', 'sidecap', 'ribhelm', '#8d8a80', '#97876a', '#5c5f45', 'streak'),
};

export const POWER_CHAMPIONS: Record<string, Partial<Record<EntityKind, Champion>>> = {
  usa: { unique: { rig: 'inf-rifleman', hat: 'broadhat', size: 1.05, dye: '#a08a5c' }, hero: { rig: 'inf-marine', hat: 'peaked', size: 1.2, dye: '#b3a070' } },
  russia: { unique: { rig: 'inf-marine', hat: 'ushanka', size: 1.1, dye: '#a79f92' }, hero: { rig: 'inf-rifleman', hat: 'ushanka', size: 1.24, dye: '#b9ab8c' } },
  prc: { unique: { rig: 'inf-marine', hat: 'leafhelm', size: 1.04, dye: '#6d7453' }, hero: { rig: 'inf-rifleman', hat: 'fieldcap', size: 1.2, dye: '#a2a079' } },
  britain: { unique: { rig: 'inf-marine', hat: 'beret', size: 1.06, dye: '#77694c' }, hero: { rig: 'inf-rifleman', hat: 'peaked', size: 1.18, dye: '#a78a5a' } },
  germany: { unique: { rig: 'inf-rifleman', hat: 'kepi', size: 1.05, dye: '#6f7a66' }, hero: { rig: 'inf-marine', hat: 'goggles', size: 1.2, dye: '#a0a59a' } },
  france: { unique: { rig: 'inf-rifleman', hat: 'beret', size: 1.05, dye: '#6d8194' }, hero: { rig: 'inf-rifleman', hat: 'kepi', size: 1.2, dye: '#9db0c0' } },
  japan: { unique: { rig: 'inf-rifleman', hat: 'lacquerhelm', size: 1.05, dye: '#857a58' }, hero: { rig: 'inf-rifleman', hat: 'neckcap', size: 1.18, dye: '#d8cfae' } },
  italy: { unique: { rig: 'inf-marine', hat: 'plumed', size: 1.05, dye: '#8b9078' }, hero: { rig: 'inf-rifleman', hat: 'goggles', size: 1.18, dye: '#b9a886' } },
  portugal: { unique: { rig: 'inf-rifleman', hat: 'sidecap', size: 1.05, dye: '#87907c' }, hero: { rig: 'inf-marine', hat: 'sidecap', size: 1.2, dye: '#d5d2c6' } },
};

export const POWER_ENGINES: Record<string, EngineWeapon> = {
  usa: 'organ', russia: 'rails', prc: 'rockets', britain: 'howitzer', germany: 'longgun', france: 'quadgun', japan: 'lance', italy: 'flamer', portugal: 'firepot',
};
