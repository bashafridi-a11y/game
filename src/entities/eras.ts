/**
 * Eras: the advancement ladder from the Stone Age to the Nuclear Era.
 * Data-driven so new eras can be inserted without touching systems. Each era
 * can rename era-flavoured entities (e.g. the capital) and, later, unlock
 * units, buildings and techs by id.
 */
export interface EraDef {
  id: string;
  name: string;
  /** Cost to advance INTO this era. */
  advanceCost: { food: number; wood: number; gold: number; stone: number };
  /** Display names that change per era, keyed by entity kind. */
  names: Partial<Record<string, string>>;
  /** Entity kinds unlocked in this era (filled in as content lands). */
  unlocks: string[];
}

export const ERAS: EraDef[] = [
  {
    id: 'stone', name: 'Stone Age', advanceCost: { food: 0, wood: 0, gold: 0, stone: 0 },
    names: { lumberyard: 'Timber Stack', quarry: 'Stone Pit', capital: 'Hearth Camp', worker: 'Gatherer', melee: 'Clubman', ranged: 'Slinger', house: 'Hut', storehouse: 'Cache Pit', barracks: 'War Camp', farm: 'Garden Plot', wall: 'Palisade', gate: 'Stake Gate', tower: 'Lookout', dock: 'Canoe Landing', fisher: 'Fishing Raft' },
    unlocks: ['capital', 'worker', 'house', 'storehouse', 'lumberyard', 'quarry', 'barracks', 'melee', 'ranged', 'dock', 'fisher'],
  },
  { id: 'bronze', name: 'Bronze Age', advanceCost: { food: 400, wood: 150, gold: 0, stone: 0 }, names: { lumberyard: 'Lumber Yard', quarry: 'Quarry', stable: 'Stables', academy: 'House of Learning', cavalry: 'Chariot', healer: 'Herbalist', capital: 'Longhouse', farm: 'Farm', worker: 'Laborer', melee: 'Spearman', ranged: 'Bowman', storehouse: 'Storehouse', barracks: 'Barracks', tower: 'Watchtower', dock: 'Jetty', fisher: 'Fishing Boat', warship: 'War Galley', transport: 'Cargo Barge' }, unlocks: ['stable', 'academy', 'warship', 'transport'] },
  { id: 'iron', name: 'Iron Age', advanceCost: { food: 600, wood: 250, gold: 100, stone: 0 }, names: { workshop: 'Siege Workshop', academy: 'Academy', cavalry: 'Horseman', capital: 'Stockade Hall', melee: 'Swordsman', ranged: 'Archer', house: 'Cottage', siege: 'Stone Thrower', wall: 'Stone Wall', gate: 'Gatehouse', tower: 'Guard Tower', repeater: 'Dart Tower', firetower: 'Fire Pot Tower', dock: 'Harbour', warship: 'Trireme', siegeship: 'Catapult Barge' }, unlocks: ['workshop', 'siege', 'siegeship', 'repeater', 'firetower'] },
  { id: 'medieval', name: 'Medieval Era', advanceCost: { food: 800, wood: 300, gold: 250, stone: 100 }, names: { academy: 'University', cavalry: 'Knight', healer: 'Physician', capital: 'Keep', melee: 'Man-at-Arms', ranged: 'Crossbowman', siege: 'Trebuchet', signature: 'War Engine', repeater: 'Repeater Tower', bombard: 'Catapult Tower', firetower: 'Oil Tower', castle: 'Castle', dock: 'Dockyard', warship: 'War Cog', siegeship: 'Mangonel Hulk', transport: 'Troop Cog' }, unlocks: ['signature', 'bombard', 'castle'] },
  { id: 'gunpowder', name: 'Gunpowder Era', advanceCost: { food: 1000, wood: 400, gold: 400, stone: 200 }, names: { workshop: 'Cannon Foundry', cavalry: 'Dragoon', capital: 'Citadel', melee: 'Pikeman', ranged: 'Musketeer', siege: 'Bombard', wall: 'Rampart', tower: 'Bastion', repeater: 'Volley Gun Tower', bombard: 'Cannon Tower', firetower: 'Fire Siphon Tower', castle: 'Star Fort', dock: 'Shipyard', warship: 'Frigate', siegeship: 'Bomb Ketch', transport: 'Troopship' }, unlocks: [] },
  { id: 'industrial', name: 'Industrial Era', advanceCost: { food: 1200, wood: 500, gold: 600, stone: 300 }, names: { lumberyard: 'Sawmill', quarry: 'Mine Works', stable: 'Cavalry Depot', workshop: 'Artillery Works', academy: 'Institute', cavalry: 'Hussar', healer: 'Field Medic', capital: 'Town Hall', worker: 'Worker', melee: 'Rifleman', ranged: 'Sharpshooter', house: 'Row House', storehouse: 'Depot', siege: 'Field Gun', tank: 'Landship', airfield: 'Aerodrome', fighter: 'Pursuit Fighter', bomber: 'Twin-Engine Bomber', flaktrack: 'Flak Truck', flak: 'Flak Battery', factory: 'Motor Works', wall: 'Brick Wall', gate: 'Iron Gate', tower: 'Gun Turret', repeater: 'Crank Gun Tower', bombard: 'Howitzer Tower', firetower: 'Flame Turret', castle: 'Grand Fortress', dock: 'Steam Dock', fisher: 'Trawler', warship: 'Ironclad', siegeship: 'River Monitor', transport: 'Steam Transport', submarine: 'Dive Boat', destroyer: 'Torpedo Hunter' }, unlocks: ['submarine', 'destroyer', 'tank', 'factory', 'flaktrack', 'airfield', 'fighter', 'bomber', 'flak'] },
  { id: 'modern', name: 'Modern Era', advanceCost: { food: 1500, wood: 600, gold: 800, stone: 400 }, names: { lumberyard: 'Timber Plant', quarry: 'Mining Plant', stable: 'Motor Pool', workshop: 'Rocket Works', academy: 'Research Lab', cavalry: 'Recon Buggy', capital: 'Command Post', worker: 'Engineer', melee: 'Infantry', ranged: 'Rocket Team', house: 'Apartment', storehouse: 'Supply Depot', barracks: 'Training Base', siege: 'Rocket Battery', tank: 'Battle Tank', factory: 'Vehicle Plant', aircraft: 'Gunship', fighter: 'Interceptor', bomber: 'Heavy Bomber', flaktrack: 'Rocket Carrier', flak: 'Skyguard Launcher', airfield: 'Airport', wall: 'Concrete Barrier', gate: 'Checkpoint', satstation: 'Satellite Station', drone: 'Recon Drone', tower: 'Pillbox', repeater: 'Autocannon Nest', bombard: 'Missile Battery', castle: 'Stronghold', dock: 'Naval Yard', warship: 'Battle Cruiser', siegeship: 'Bombardment Ship', transport: 'Landing Craft', submarine: 'Attack Submarine', destroyer: 'Destroyer', carrier: 'Aircraft Carrier', missileship: 'Missile Cruiser', salvotruck: 'Salvo Truck', missiletruck: 'Missile Truck', rocketpost: 'Rocket Post', rockettower: 'Rocket Tower', missilesite: 'Missile Site' }, unlocks: ['salvotruck', 'missiletruck', 'rocketpost', 'rockettower', 'missilesite', 'carrier', 'missileship', 'aircraft', 'satstation', 'drone'] },
  { id: 'nuclear', name: 'Nuclear Era', advanceCost: { food: 2000, wood: 800, gold: 1200, stone: 600 }, names: { quarry: 'Core Extractor', stable: 'Hover Bay', workshop: 'Plasma Forge', academy: 'Science Complex', cavalry: 'Hover Bike', healer: 'Nanomedic', capital: 'Command Hub', melee: 'Exo Trooper', ranged: 'Rail Gunner', house: 'Habitat', siege: 'Plasma Mortar', tank: 'Fusion Crawler', aircraft: 'Skyhammer', fighter: 'Arrowhead', bomber: 'Night Wing', flaktrack: 'Pulse Crawler', flak: 'Sky Lance', airfield: 'Sky Port', silo: 'Doomsday Silo', satstation: 'Orbital Uplink', drone: 'Watcher Drone', wall: 'Force Wall', tower: 'Defense Pylon', repeater: 'Pulse Turret', bombard: 'Rail Battery', firetower: 'Plasma Projector', castle: 'Aegis Fortress', dock: 'Sea Citadel', fisher: 'Harvester Skiff', warship: 'Storm Cutter', siegeship: 'Rail Dreadnought', transport: 'Hover Lander', submarine: 'Abyss Hunter', destroyer: 'Arc Destroyer', carrier: 'Sky Citadel', missileship: 'Arsenal Ship', salvotruck: 'Swarm Crawler', missiletruck: 'Starfall Carrier', rocketpost: 'Swarm Post', rockettower: 'Swarm Tower', missilesite: 'Starfall Site' }, unlocks: ['silo'] },
];

/** Art style bucket for an era: 0 = primitive, 1 = classic, 2 = modern. */
export function eraStyle(era: number): 0 | 1 | 2 {
  return era <= 2 ? 0 : era <= 4 ? 1 : 2;
}

/** The display name of an entity kind in a given era (falls back to earlier eras). */
export function eraName(kind: string, era: number, fallback: string): string {
  for (let e = Math.min(era, ERAS.length - 1); e >= 0; e--) {
    const n = ERAS[e].names[kind];
    if (n) return n;
  }
  return fallback;
}
