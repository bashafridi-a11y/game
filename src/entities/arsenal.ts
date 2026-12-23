import type { EntityKind } from './types';

/**
 * What each people calls its soldiers and engines, era by era. Index = era (see ERAS); an empty
 * string means the common name from eras.ts, so everyone starts the Stone Age alike and the
 * nations part ways from the Bronze Age on. `signature` is a nation's own war engine (Medieval Era on).
 * Names come from history where a nation does; those of leaders and special units are our own.
 */
type Names = readonly [string, string, string, string, string, string, string, string];

export const ARSENAL: Record<string, Partial<Record<EntityKind, Names>>> = {
  ashen: {
    melee: ['', 'Bronze Axeman', 'Axe Raider', 'Great Axeman', 'Ember Pikeman', '', '', ''],
    ranged: ['', 'Clan Bowman', 'Ember Archer', 'Cinder Crossbowman', '', '', '', ''],
    signature: ['', '', '', 'Ember Slinger', 'Cinder Mortar', 'Pyre Crawler', 'Firestorm Launcher', 'Plasma Pyre'],
  },
  tide: {
    melee: ['', 'Trident Fighter', 'River Guard', 'Trident Guard', 'Boarding Pikeman', '', '', ''],
    ranged: ['', 'River Bowman', 'Reed Archer', 'Harbour Crossbowman', '', '', '', ''],
    signature: ['', '', '', 'Harpoon Ballista', 'Harpoon Gun', 'Steam Harpoon', 'Harpoon Launcher', 'Arc Harpoon'],
  },
  sun: {
    melee: ['', 'Gilded Spearman', 'Sickle Blade', 'Golden Guard', 'Golden Pikeman', '', '', ''],
    ranged: ['', 'Temple Bowman', 'Gilded Archer', 'Golden Crossbowman', '', '', '', ''],
    signature: ['', '', '', 'Golden Mirror', 'Sun Disc', 'Sun Disc Crawler', 'Solar Disc', 'Corona Projector'],
  },
  iron: {
    melee: ['', 'Bronze Halberdier', 'Iron Halberdier', 'Plate Halberdier', 'League Pikeman', '', '', ''],
    ranged: ['', 'League Bowman', 'League Archer', 'Winch Crossbowman', '', '', '', ''],
    signature: ['', '', '', 'Thunder Organ', 'Volley Organ', 'Crank Organ', 'Storm Organ', 'Pulse Organ'],
  },
  rome: {
    melee: ['', 'Hastatus', 'Legionary', 'Scutum Guard', 'Pike Legionary', 'Legion Rifleman', 'Cohort Infantry', 'Exo Legionary'],
    ranged: ['', 'Javelin Thrower', 'Pilum Thrower', 'Sagittarius', 'Legion Musketeer', 'Legion Marksman', 'Cohort Rocketeer', 'Rail Sagittarius'],
    cavalry: ['', 'Biga Chariot', 'Eques', 'Turma Lancer', 'Turma Dragoon', 'Turma Armoured Car', 'Aquila Buggy', 'Aquila Hover Bike'],
    signature: ['', '', '', 'Carroballista', 'Great Scorpion', 'Steam Ballista', 'Bolt Launcher', 'Magnetic Ballista'],
    tank: ['', '', '', '', '', 'Tortoise Landship', 'Aquila Battle Tank', 'Fusion Tortoise'],
  },
  china: {
    melee: ['', 'Dagger-Axe Warrior', 'Jian Swordsman', 'Glaive Guard', 'Banner Pikeman', 'Banner Rifleman', 'Dragon Infantry', 'Exo Glaive Guard'],
    ranged: ['', 'Bronze Crossbowman', 'Lever Crossbowman', 'Repeating Crossbowman', 'Banner Musketeer', 'Banner Sharpshooter', 'Fire Arrow Team', 'Rail Repeater'],
    cavalry: ['', 'Bronze Chariot', 'Steppe Lancer', 'Iron Pagoda Rider', 'Banner Dragoon', 'Banner Armoured Car', 'Jade Buggy', 'Jade Hover Bike'],
    signature: ['', '', '', 'Hundred Arrow Cart', 'Fire Crow Carriage', 'Rocket Arrow Crawler', 'Dragon Rain Launcher', 'Star Dragon Array'],
    tank: ['', '', '', '', '', 'Dragon Landship', 'Dragon Battle Tank', 'Jade Fusion Crawler'],
  },
  persia: {
    melee: ['', 'Wicker Shield Spearman', 'Royal Spearman', 'Mace Guard', 'Royal Pikeman', 'Lion Rifleman', 'Lion Infantry', 'Exo Lion Guard'],
    ranged: ['', 'Royal Bowman', 'Palace Archer', 'Royal Crossbowman', 'Tofangchi Musketeer', 'Lion Sharpshooter', 'Lion Rocket Team', 'Rail Archer'],
    cavalry: ['', 'Scythed Chariot', 'Nisean Rider', 'Clibanarius', 'Royal Dragoon', 'Lion Armoured Car', 'Lion Buggy', 'Huma Hover Bike'],
    signature: ['', '', '', 'Naphtha Cart', 'Naphtha Siphon', 'Naphtha Crawler', 'Fire Temple Tank', 'Star Fire Projector'],
    tank: ['', '', '', '', '', 'Lion Landship', 'Lion Battle Tank', 'Fusion Lion'],
  },
  saracen: {
    melee: ['', 'Desert Spearman', 'Saif Swordsman', 'Saif Guard', 'Emirate Pikeman', 'Emirate Rifleman', 'Emirate Infantry', 'Exo Saif Guard'],
    ranged: ['', 'Desert Bowman', 'Composite Archer', 'Damascus Crossbowman', 'Emirate Musketeer', 'Emirate Sharpshooter', 'Emirate Rocket Team', 'Rail Falconer'],
    cavalry: ['', 'Desert Chariot', 'Desert Rider', 'Faris Lancer', 'Emirate Dragoon', 'Emirate Armoured Car', 'Dune Buggy', 'Falcon Hover Bike'],
    signature: ['', '', '', 'Burning Mirror', 'Brass Sun Lens', 'Heliograph Crawler', 'Solar Lance', 'Noonday Beam'],
    tank: ['', '', '', '', '', 'Falcon Landship', 'Falcon Battle Tank', 'Fusion Falcon'],
  },
  ottoman: {
    melee: ['', 'Steppe Spearman', 'Kilij Swordsman', 'Kilij Guard', 'Azap Pikeman', 'Ottoman Rifleman', 'Anatolian Infantry', 'Exo Kilij Guard'],
    ranged: ['', 'Steppe Bowman', 'Horn Bow Archer', 'Tower Crossbowman', 'Long Gun Musketeer', 'Anatolian Sharpshooter', 'Anatolian Rocket Team', 'Rail Topchu'],
    cavalry: ['', 'Steppe Chariot', 'Akinji Raider', 'Sipahi Lancer', 'Sipahi Dragoon', 'Sipahi Armoured Car', 'Akinji Buggy', 'Akinji Hover Bike'],
    signature: ['', '', '', 'Bronze Bombard', 'Great Bombard', 'Giant Howitzer', 'Thunder Howitzer', 'Titan Bombard'],
    tank: ['', '', '', '', '', 'Bosphorus Landship', 'Anatolian Battle Tank', 'Fusion Bosphorus'],
  },
};
