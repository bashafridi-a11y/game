import type { ResourceName } from '../engine/state';
import { eraName } from './eras';
import { FACTION_PATCHES, kindDef, type EntityKind, type KindPatch } from './types';

/**
 * Playable cultures. Each has economic bonuses, a unique unit (trained at the
 * barracks, or the stables for riders, from the Medieval Era) and a hero (one at a time, from the Iron Age).
 * All names and designs are original to Epochs.
 */
export interface FactionDef {
  id: string;
  name: string;
  motto: string;
  /** One-line summary of bonuses for the menu. */
  bonusText: string[];
  gather: Partial<Record<ResourceName, number>>;
  /** Multiplier on wood costs of buildings. */
  buildingWood: number;
  /** Multiplier on era advance time. */
  advanceTime: number;
  /** Food per crop tile multiplier. */
  cropYield: number;
  /** Per-kind stat patches, including the unique unit and hero. */
  patches: Partial<Record<EntityKind, KindPatch>>;
  uniqueBlurb: string;
  heroBlurb: string;
  /** The campy commander voice used when this faction is the computer opponent. */
  taunts: {
    start: string;
    era: string; // {era}
    attack: string; // {n}
    lostBuilding: string; // {building}
    strike: string;
    win: string;
    lose: string;
    /** The commander pulls a losing attack back home. */
    retreat: string;
    playerEra: string; // {era}
  };
}

export const FACTIONS: FactionDef[] = [
  {
    id: 'ashen',
    name: 'Ashen Clans',
    motto: 'We are what the fire could not take.',
    bonusText: ['Wood gathered 20% faster', 'Foot soldiers move 15% faster', 'Unique: Cinder Berserker (regenerates)'],
    gather: { wood: 1.2 },
    buildingWood: 1,
    advanceTime: 1,
    cropYield: 1,
    patches: {
      melee: { speed: 1.6 },
      unique: { name: 'Cinder Berserker', maxHp: 60, speed: 1.65, attack: { damage: 9, range: 0.7, cooldown: 1.3 }, regen: 1, role: 'infantry' },
      hero: { name: 'Brannagh the Unburnt', maxHp: 320, attack: { damage: 20, range: 0.8, cooldown: 1.2 }, regen: 2.5, role: 'infantry' },
    },
    uniqueBlurb: 'Fast axe-swinging infantry that heals itself between fights.',
    heroBlurb: 'Brannagh the Unburnt: a towering warrior who shrugs off wounds.',
    taunts: {
      start: 'Brannagh here! Your little camp smells like kindling. I brought matches.',
      era: 'The {era}! My clans grow bigger axes. Much bigger.',
      attack: 'Wave {n}! CHAAARGE! Last one to their flagpole cooks dinner!',
      lostBuilding: 'My {building}! That was my FAVOURITE {building}!',
      strike: 'I have a very large firework, and it has your name on it!',
      win: 'Hah! Ashes to ashes, and you to the ashes!',
      lose: 'Bah! Next time I bring two Brannaghs!',
      retreat: 'Back to the fire, lads! We are not running, we are fetching bigger axes!',
      playerEra: 'Ooh, the {era}. Fancy. Still flammable, though.',
    },
  },
  {
    id: 'tide',
    name: 'Tidewardens',
    motto: 'The river gives, the river keeps.',
    bonusText: ['Farms yield 50% more food', 'Buildings cost 15% less wood', 'Unique: Harpoon Thrower (beats cavalry and siege)'],
    gather: {},
    buildingWood: 0.85,
    advanceTime: 1,
    cropYield: 1.5,
    patches: {
      unique: { name: 'Harpoon Thrower', maxHp: 50, speed: 1.5, attack: { damage: 7, range: 4, cooldown: 1.8 }, antiAir: true, role: 'archer', bonus: { cavalry: 3, siege: 1.6, vehicle: 1.6 } },
      hero: { name: 'Admiral Quillon Vane', maxHp: 240, speed: 1.7, attack: { damage: 14, range: 5, cooldown: 1.4 }, antiAir: true, role: 'archer' },
    },
    uniqueBlurb: 'Ranged skirmisher whose barbed harpoons punish riders and engines.',
    heroBlurb: 'Admiral Quillon Vane: a dead-eye with a spyglass and too many medals.',
    taunts: {
      start: 'Admiral Vane, at your disservice! Do try to keep your boots dry.',
      era: 'Splendid! The {era} has arrived, and it brought ME more medals.',
      attack: 'Fleet wave {n}, away! Mind the splash, darling.',
      lostBuilding: 'You sank my {building}! How terribly rude.',
      strike: 'Silo primed. Consider this a very, very big tidal wave.',
      win: 'Another victory for the river. Pip pip!',
      lose: 'Retreat! Er, strategic sailing in the other direction!',
      retreat: 'All hands, come about! This is a tactical tide, not a retreat.',
      playerEra: 'The {era}? How quaint. We had that ages ago.',
    },
  },
  {
    id: 'sun',
    name: 'Sunspire Dominion',
    motto: 'All roads end at the golden gate.',
    bonusText: ['Gold gathered 25% faster', 'Eras advance 25% faster', 'Unique: Sun Lancer (armoured cavalry)'],
    gather: { gold: 1.25 },
    buildingWood: 1,
    advanceTime: 0.75,
    cropYield: 1,
    patches: {
      // The Lancers ride: they train at the stables.
      barracks: { trains: ['melee', 'ranged'] },
      stable: { trains: ['cavalry', 'unique'] },
      unique: { name: 'Sun Lancer', maxHp: 90, speed: 2.1, attack: { damage: 9, range: 0.8, cooldown: 1.7 }, role: 'cavalry' },
      hero: { name: 'Empress Saffira', maxHp: 300, speed: 2.2, attack: { damage: 17, range: 0.9, cooldown: 1.3 }, regen: 1.5, role: 'cavalry' },
    },
    uniqueBlurb: 'Heavy lancers in gilded armour that ride down archers.',
    heroBlurb: 'Empress Saffira: rides a golden charger, never misses a parade.',
    taunts: {
      start: 'Kneel before Empress Saffira! Or at least curtsy. Curtsying is fine.',
      era: 'Behold, the {era}! Have it gilded at once!',
      attack: 'Wave {n}, ride! And polish your armour on the way, we are being watched!',
      lostBuilding: 'My {building}! Do you know what gold leaf COSTS?',
      strike: 'The Dominion has a sun of its own now. Look up. Smile.',
      win: 'As foretold. Someone fetch me a bigger crown.',
      lose: 'This is merely a... tactical abdication.',
      retreat: 'Fall back! The Empress has decided this battlefield is beneath her.',
      playerEra: 'The {era}? Adorable. Shall I send you a gift basket?',
    },
  },
  {
    id: 'iron',
    name: 'Ironmarch League',
    motto: 'Measure twice, siege once.',
    bonusText: ['Buildings have 25% more hit points', 'Siege engines and tanks have 25% more hit points', 'Unique: Bombardier (blasts buildings)'],
    gather: { stone: 1.15 },
    buildingWood: 1,
    advanceTime: 1,
    cropYield: 1,
    patches: {
      siege: { maxHp: 75 },
      tank: { maxHp: 150 },
      capital: { maxHp: 3000 },
      house: { maxHp: 690 },
      storehouse: { maxHp: 1000 },
      barracks: { maxHp: 1500 },
      castle: { maxHp: 5250 },
      unique: { name: 'Bombardier', maxHp: 50, speed: 1.2, attack: { damage: 10, range: 4.5, cooldown: 2.6 }, vsBuildings: 2.5, role: 'archer' },
      hero: { name: 'Chief Engineer Odo Gearwright', maxHp: 280, speed: 1.4, attack: { damage: 18, range: 5, cooldown: 1.8 }, vsBuildings: 2, regen: 1.5, antiAir: true, role: 'archer' },
    },
    uniqueBlurb: 'Grenadiers with fizzing charges that crack walls.',
    heroBlurb: 'Chief Engineer Odo Gearwright: carries a wrench the size of a door.',
    taunts: {
      start: 'Odo Gearwright reporting! I have drawn up 400 pages of plans to defeat you.',
      era: 'The {era}! New blueprints! New gears! New, louder explosions!',
      attack: 'Assault wave {n}, as per diagram 7-B! Go go go!',
      lostBuilding: 'You dented my {building}! That was load-bearing!',
      strike: 'Strike silo calibrated to within one sheep. Fire in the hole!',
      win: 'Exactly as calculated. Well, give or take a catapult.',
      lose: 'Back to the drawing board. Literally. I have a very large board.',
      retreat: 'Recall the crews! Nobody touch the wreckage, it is still under warranty.',
      playerEra: 'The {era}? Your engineering is still held together with string.',
    },
  },
];

for (const f of FACTIONS) FACTION_PATCHES[f.id] = f.patches;

export function factionOf(id: string): FactionDef {
  return FACTIONS.find((f) => f.id === id) ?? FACTIONS[0];
}

/** Display name for a kind owned by a player of this era and faction. */
export function displayName(kind: EntityKind, era: number, faction: string): string {
  const def = kindDef(kind, faction);
  return kind === 'unique' || kind === 'hero' ? def.name : eraName(kind, era, def.name);
}
