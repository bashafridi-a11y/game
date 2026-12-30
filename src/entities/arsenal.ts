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
  // The powers of Part Two: their names begin with the Industrial Era.
  usa: {
    melee: ['', '', '', '', '', 'Doughboy', 'Airborne Infantry', 'Exo Trooper Mk II'],
    ranged: ['', '', '', '', '', 'Prairie Sharpshooter', 'Longshot Rocket Team', 'Rail Marksman'],
    cavalry: ['', '', '', '', '', 'Prairie Scout Car', 'Coyote Buggy', 'Coyote Hover Bike'],
    signature: ['', '', '', '', '', 'Twin Rotary', 'Storm Rotary', 'Pulse Rotary'],
    tank: ['', '', '', '', '', 'Liberty Landship', 'Pioneer Battle Tank', 'Fusion Pioneer'],
  },
  russia: {
    melee: ['', '', '', '', '', 'Greatcoat Rifleman', 'Motor Rifleman', 'Exo Grenadier'],
    ranged: ['', '', '', '', '', 'Taiga Sharpshooter', 'Taiga Rocket Team', 'Rail Taiga Gunner'],
    cavalry: ['', '', '', '', '', 'Steppe Armoured Car', 'Steppe Buggy', 'Blizzard Hover Bike'],
    signature: ['', '', '', '', '', 'Rocket Rack', 'Thunder Rack', 'Aurora Rack'],
    tank: ['', '', '', '', '', 'Mammoth Landship', 'Mammoth Battle Tank', 'Fusion Mammoth'],
  },
  prc: {
    melee: ['', '', '', '', '', 'Field Rifleman', 'Column Infantry', 'Exo Column Guard'],
    ranged: ['', '', '', '', '', 'Ridge Sharpshooter', 'Ridge Rocket Team', 'Rail Ridge Gunner'],
    cavalry: ['', '', '', '', '', 'Yangtze Armoured Car', 'Yangtze Buggy', 'Cloud Hover Bike'],
    signature: ['', '', '', '', '', 'River Rocket Battery', 'River Dragon Battery', 'Celestial Battery'],
    tank: ['', '', '', '', '', 'Great River Landship', 'Great River Tank', 'Fusion River Crawler'],
  },
  britain: {
    melee: ['', '', '', '', '', 'Tommy', 'Paratrooper', 'Exo Fusilier'],
    ranged: ['', '', '', '', '', 'Highland Marksman', 'Shoulder Rocket Section', 'Rail Highlander'],
    cavalry: ['', '', '', '', '', 'Fenland Armoured Car', 'Fenland Buggy', 'Kestrel Hover Bike'],
    signature: ['', '', '', '', '', 'Siege Howitzer', 'Heavy Howitzer', 'Plasma Howitzer'],
    tank: ['', '', '', '', '', 'Lozenge Landship', 'Royal Oak Battle Tank', 'Fusion Oak'],
  },
  germany: {
    melee: ['', '', '', '', '', 'Field Grenadier', 'Panzergrenadier', 'Exo Grenadier Guard'],
    ranged: ['', '', '', '', '', 'Jaeger Marksman', 'Tank Hunter Team', 'Rail Jaeger'],
    cavalry: ['', '', '', '', '', 'Autobahn Armoured Car', 'Heath Buggy', 'Falke Hover Bike'],
    signature: ['', '', '', '', '', 'Long Gun', 'Rail Yard Gun', 'Magnetic Long Gun'],
    tank: ['', '', '', '', '', 'Iron Landship', 'Boar Battle Tank', 'Fusion Boar'],
  },
  france: {
    melee: ['', '', '', '', '', 'Poilu', 'Mountain Infantry', 'Exo Voltigeur'],
    ranged: ['', '', '', '', '', 'Alpine Marksman', 'Alpine Rocket Team', 'Rail Voltigeur'],
    cavalry: ['', '', '', '', '', 'Citadel Armoured Car', 'Camargue Buggy', 'Mistral Hover Bike'],
    signature: ['', '', '', '', '', 'Quick Battery', 'Rapid Battery', 'Ion Battery'],
    tank: ['', '', '', '', '', 'Verdun Landship', 'Gascon Battle Tank', 'Fusion Gascon'],
  },
  japan: {
    melee: ['', '', '', '', '', 'Island Rifleman', 'Coast Infantry', 'Exo Island Guard'],
    ranged: ['', '', '', '', '', 'Cedar Marksman', 'Cedar Rocket Team', 'Rail Cedar Gunner'],
    cavalry: ['', '', '', '', '', 'Kanto Armoured Car', 'Swallow Buggy', 'Swallow Hover Bike'],
    signature: ['', '', '', '', '', 'Lance Gun', 'Rail Lance', 'Lightning Lance'],
    tank: ['', '', '', '', '', 'Cedar Landship', 'Mountain Battle Tank', 'Fusion Mountain'],
  },
  italy: {
    melee: ['', '', '', '', '', 'Fante', 'Folgore Infantry', 'Exo Fante'],
    ranged: ['', '', '', '', '', 'Plumed Marksman', 'Dolomite Rocket Team', 'Rail Dolomite Gunner'],
    cavalry: ['', '', '', '', '', 'Riviera Armoured Car', 'Riviera Buggy', 'Stiletto Hover Bike'],
    signature: ['', '', '', '', '', 'Flame Carrier', 'Fire Column', 'Vesuvius Projector'],
    tank: ['', '', '', '', '', 'Apennine Landship', 'Ram Battle Tank', 'Fusion Ram'],
  },
  portugal: {
    melee: ['', '', '', '', '', 'Soldado', 'Atlantic Infantry', 'Exo Navigator'],
    ranged: ['', '', '', '', '', 'Cork Hill Marksman', 'Tagus Rocket Team', 'Rail Navigator'],
    cavalry: ['', '', '', '', '', 'Tagus Armoured Car', 'Algarve Buggy', 'Caravel Hover Bike'],
    signature: ['', '', '', '', '', 'Fire Mortar', 'Twin Fire Mortar', 'Star Mortar'],
    tank: ['', '', '', '', '', 'Tagus Landship', 'Navigator Battle Tank', 'Fusion Navigator'],
  },
};
