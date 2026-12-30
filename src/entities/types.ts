import type { ResourceName, Resources } from '../engine/state';
import type { ResearchItem } from './upgrades';

/**
 * Entity kinds and their static stats. Data only, no behaviour.
 * Display names change per era (see eras.ts); `name` is the fallback.
 * Unit hit points and damage scale with the owner's era (see statsFor).
 */
export type EntityKind =
  | 'capital' | 'house' | 'storehouse' | 'lumberyard' | 'quarry' | 'barracks' | 'stable' | 'workshop' | 'repairshop' | 'academy' | 'market' | 'mint' | 'farm' | 'factory' | 'airfield' | 'silo' | 'wall' | 'gate' | 'tower' | 'bombard' | 'castle' | 'dock'
  | 'worker' | 'melee' | 'ranged' | 'cavalry' | 'healer' | 'siege' | 'signature' | 'tank' | 'aircraft' | 'unique' | 'hero'
  | 'fisher' | 'warship' | 'siegeship' | 'transport' | 'submarine' | 'destroyer' | 'carrier' | 'missileship'
  | 'fighter' | 'bomber' | 'flaktrack' | 'flak'
  | 'satstation' | 'drone'
  | 'missiletruck' | 'salvotruck' | 'missilesite' | 'rocketpost' | 'rockettower'
  | 'saltcart';
/** What a building can queue: units, era advancement, strikes, satellite scans, raising a tower or castle a level (`fortify`), and research (see upgrades.ts). */
export type ProductionItem = EntityKind | 'advance' | 'strike' | 'scan' | 'fortify' | ResearchItem;

/** Is this queue item something that walks, rides, sails or flies out of the door? */
export function isUnitItem(item: ProductionItem): item is EntityKind {
  return item in KINDS;
}

export interface AttackDef {
  damage: number;
  /** Reach in tiles, measured edge to edge. */
  range: number;
  /** Seconds between attacks. */
  cooldown: number;
}

/**
 * A nation's own weapon (render/shots.ts draws it): heavy `bolt`s, `flame` jets, a `sunbeam` thrown by
 * mirrors, a `greatshot` from a giant gun, burning `firepot`s, `bullet`s of an early handgun, the
 * barrels of an `organ` gun together, or `rocket` arrows (with `salvo`).
 */
export type Fires = 'bolt' | 'flame' | 'sunbeam' | 'greatshot' | 'firepot' | 'bullet' | 'organ' | 'rocket';

export interface KindDef {
  name: string;
  /** Footprint in tiles (buildings); units use 1. */
  size: number;
  maxHp: number;
  isBuilding: boolean;
  /** Population capacity this entity provides (when complete). */
  popCap: number;
  /** Population this entity consumes. */
  pop: number;
  /** Line of sight in tiles. */
  sight: number;
  /** Movement speed in tiles per second (0 = static). */
  speed: number;
  cost: Partial<Resources>;
  /** Seconds to train (units) or to construct with one worker (buildings). */
  buildTime: number;
  /** What this building can produce (an empty list: only research, see STUDIES in studies.ts). */
  trains?: ProductionItem[];
  /** Workers can drop resources here. */
  dropSite?: boolean;
  /** A drop site only for these resources (default: everything). */
  accepts?: ResourceName[];
  attack?: AttackDef;
  /** Workers can construct it. */
  buildable?: boolean;
  /** First era (index into ERAS) in which it can be built or trained. */
  minEra?: number;
  /** Flies: ignores terrain and buildings; only anti-air attackers can hit it. */
  flying?: boolean;
  /** Can attack flying units. */
  antiAir?: boolean;
  /** Attacks only flying targets (flak). */
  airOnly?: boolean;
  /**
   * Flies like an aeroplane: never stops, turns in a curve, passes over its
   * target and comes round again, circles when idle (systems/flight.ts).
   * Flying units without it hover. The value is its turn rate, radians per second.
   */
  winged?: number;
  /** Flying height, in tiles above the ground (default HOVER_ALT; looks and picking only). */
  alt?: number;
  /** Damage multiplier against buildings. */
  vsBuildings?: number;
  /** Hit points regenerated per second. */
  regen?: number;
  /** Heals allies: hit points per second within `range` of attack (healers). */
  heal?: number;
  /** Only one may exist per player at a time (heroes). */
  maxOne?: boolean;
  /** Carries a gun from this era on: shoots this far, every `cooldown` seconds, instead of striking by hand. */
  firearm?: { era: number; range: number; cooldown: number };
  /** When its owner reaches this era, those already standing turn into another kind. `retired`: from then on the old kind can no longer be made. */
  becomes?: { era: number; kind: EntityKind; retired?: boolean };
  /** Counter class used by the bonus-damage table. */
  role?: UnitRole;
  /** Shots per attack at each level (see defences.ts), spread over different enemies in reach. */
  shots?: number[];
  /** Blast radius in tiles at each level: other enemy units this close to the target take SPLASH of the damage. */
  splash?: number[];
  /**
   * Fires a burst of small rockets that track by themselves (systems/missiles.ts): how many at each
   * level, how far round the target (tiles) they pick enemies of their own, and ticks between launches.
   * `attack.damage` is what one rocket does.
   */
  salvo?: { rockets: number[]; reach: number; gap: number };
  /** What it shoots, when a nation's weapon differs from the common one of its kind and era. */
  fires?: Fires;
  /** Can't hit anything closer than this (tiles). */
  minRange?: number;
  /** Firepower each sheltering soldier adds, as a share (default GARRISON_FIRE; workers count half). */
  garrisonFire?: number;
  /** Units that can shelter inside (each adds firepower to a building that shoots). */
  garrison?: number;
  /** Extra damage multiplier against these roles, on top of COUNTERS (unique units). */
  bonus?: Partial<Record<UnitRole, number>>;
  /** Wall or gate: built in lines, doesn't keep a player alive, low target priority. */
  fortification?: boolean;
  /** Sails: moves only on open water (see isSailable). */
  naval?: boolean;
  /** A finished building of this kind the owner must have before it can be trained. */
  needs?: EntityKind;
  /** Can travel under water, out of sight (engine/depth.ts). */
  dives?: boolean;
  /** Hears submarines this close (tiles). Before the Industrial Era half as far. */
  sonar?: number;
  /** Carries depth charges or torpedoes: can hit submarines under water, with this multiplier (it holds on the surface too). */
  depth?: number;
  /** Its weapon runs through the water: hits only ships and docks. */
  seaOnly?: boolean;
  /** A flight deck: builds aeroplanes, which circle it, follow it and are mended beside it. */
  deck?: boolean;
  /** Shoots homing missiles that take time to arrive (systems/missiles.ts): tiles per second, `under` for torpedoes. */
  missile?: { speed: number; under?: boolean };
  /** Buildings: a player may own this many at most, sites included. */
  limit?: number;
  /** Only a story chapter puts it on the map: never trained, never listed among the unlocks. */
  story?: boolean;
  /** Building that must stand on the shore of open water (docks). */
  coastal?: boolean;
}

/** Unit classes for counters: spear beats horse, horse beats bow, bow beats foot. */
export type UnitRole = 'infantry' | 'archer' | 'cavalry' | 'siege' | 'vehicle' | 'air' | 'support' | 'civilian' | 'naval';

/** Attacker role -> target role -> damage multiplier. Missing = 1. Buildings use vsBuildings. */
export const COUNTERS: Partial<Record<UnitRole, Partial<Record<UnitRole, number>>>> = {
  infantry: { cavalry: 1.5, siege: 2, vehicle: 0.6 },
  archer: { infantry: 1.3, support: 1.5, vehicle: 0.8, air: 0.7 },
  cavalry: { archer: 1.25, siege: 2, civilian: 1.5, vehicle: 0.5 },
  vehicle: { infantry: 2, archer: 1.25, cavalry: 2 },
  air: { vehicle: 1.75, siege: 1.75, naval: 1.5 },
  siege: { infantry: 1.25, archer: 1.25, naval: 1.5 },
  // Warships hunt siege ships and fishing boats, and win ship-to-ship fights against their own kind.
  naval: { naval: 1.2, siege: 1.5, civilian: 1.4 },
};

export const KINDS: Record<EntityKind, KindDef> = {
  capital: { name: 'Capital', size: 3, maxHp: 2400, isBuilding: true, popCap: 5, pop: 0, sight: 8, speed: 0, cost: { wood: 300, stone: 100 }, buildTime: 120, trains: ['worker', 'healer', 'hero', 'advance'], dropSite: true, attack: { damage: 4, range: 6, cooldown: 2 }, antiAir: true, garrison: 10 },
  house: { name: 'House', size: 2, maxHp: 550, isBuilding: true, popCap: 5, pop: 0, sight: 3, speed: 0, cost: { wood: 30 }, buildTime: 15, trains: [], buildable: true },
  storehouse: { name: 'Storehouse', size: 2, maxHp: 800, isBuilding: true, popCap: 0, pop: 0, sight: 4, speed: 0, cost: { wood: 100 }, buildTime: 25, trains: [], dropSite: true, buildable: true },
  // Work yards: cheap drop sites for one trade; loads brought here are worth YARD_BONUS more (engine/resources.ts).
  lumberyard: { name: 'Lumber Yard', size: 2, maxHp: 700, isBuilding: true, popCap: 0, pop: 0, sight: 4, speed: 0, cost: { wood: 60 }, buildTime: 20, trains: [], dropSite: true, accepts: ['wood'], buildable: true },
  quarry: { name: 'Quarry', size: 2, maxHp: 800, isBuilding: true, popCap: 0, pop: 0, sight: 4, speed: 0, cost: { wood: 60 }, buildTime: 20, trains: [], dropSite: true, accepts: ['stone', 'gold'], buildable: true },
  barracks: { name: 'Barracks', size: 3, maxHp: 1200, isBuilding: true, popCap: 0, pop: 0, sight: 5, speed: 0, cost: { wood: 150 }, buildTime: 35, trains: ['melee', 'ranged', 'unique'], buildable: true },
  stable: { name: 'Stables', size: 3, maxHp: 1100, isBuilding: true, popCap: 0, pop: 0, sight: 5, speed: 0, cost: { wood: 140 }, buildTime: 32, trains: ['cavalry', 'tank'], buildable: true, minEra: 1 },
  workshop: { name: 'Siege Workshop', size: 3, maxHp: 1200, isBuilding: true, popCap: 0, pop: 0, sight: 5, speed: 0, cost: { wood: 160, stone: 40 }, buildTime: 35, trains: ['siege', 'signature'], buildable: true, minEra: 2 },
  // Puts damaged machines right, a few at a time, for part of their price (systems/mend.ts).
  repairshop: { name: 'Repair Workshop', size: 3, maxHp: 1200, isBuilding: true, popCap: 0, pop: 0, sight: 5, speed: 0, cost: { wood: 150, stone: 50 }, buildTime: 35, trains: [], buildable: true, minEra: 2 },
  academy: { name: 'Academy', size: 3, maxHp: 1100, isBuilding: true, popCap: 0, pop: 0, sight: 5, speed: 0, cost: { wood: 180, stone: 60 }, buildTime: 40, trains: [], buildable: true, minEra: 1 },
  // Swaps any resource for any other, and strikes coins for as long as it stands (entities/trade.ts).
  market: { name: 'Market', size: 3, maxHp: 900, isBuilding: true, popCap: 0, pop: 0, sight: 5, speed: 0, cost: { wood: 150 }, buildTime: 30, trains: [], buildable: true, minEra: 1 },
  mint: { name: 'Mint', size: 3, maxHp: 1200, isBuilding: true, popCap: 0, pop: 0, sight: 4, speed: 0, cost: { wood: 200, stone: 150 }, buildTime: 45, trains: ['fortify'], buildable: true, limit: 3, minEra: 2 },
  factory: { name: 'Factory', size: 3, maxHp: 1600, isBuilding: true, popCap: 0, pop: 0, sight: 5, speed: 0, cost: { wood: 250, stone: 150 }, buildTime: 45, trains: ['tank', 'flaktrack', 'salvotruck', 'missiletruck'], buildable: true, minEra: 5 },
  airfield: { name: 'Airport', size: 5, maxHp: 1800, isBuilding: true, popCap: 0, pop: 0, sight: 6, speed: 0, cost: { wood: 250, gold: 150, stone: 100 }, buildTime: 50, trains: ['fighter', 'bomber', 'aircraft'], buildable: true, minEra: 5 },
  silo: { name: 'Strike Silo', size: 2, maxHp: 2000, isBuilding: true, popCap: 0, pop: 0, sight: 4, speed: 0, cost: { wood: 300, gold: 500, stone: 400 }, buildTime: 60, trains: ['strike'], buildable: true, minEra: 7 },
  wall: { name: 'Wall', size: 1, maxHp: 700, isBuilding: true, popCap: 0, pop: 0, sight: 2, speed: 0, cost: { stone: 5, wood: 2 }, buildTime: 6, buildable: true, fortification: true },
  gate: { name: 'Gate', size: 1, maxHp: 900, isBuilding: true, popCap: 0, pop: 0, sight: 3, speed: 0, cost: { stone: 20, wood: 15 }, buildTime: 14, buildable: true, fortification: true },
  tower: { name: 'Tower', size: 2, maxHp: 1100, isBuilding: true, popCap: 0, pop: 0, sight: 9, speed: 0, cost: { wood: 50, stone: 125 }, buildTime: 40, buildable: true, trains: ['fortify'], attack: { damage: 5, range: 7, cooldown: 2 }, shots: [1, 1, 2], antiAir: true, garrison: 5, minEra: 1 },
  // The heavy guard tower: throws stones, then shells, and becomes the rocket tower in the Modern Era.
  bombard: { name: 'Stone Tower', size: 2, maxHp: 1400, isBuilding: true, popCap: 0, pop: 0, sight: 10, speed: 0, cost: { wood: 100, stone: 200, gold: 80 }, buildTime: 55, buildable: true, trains: ['fortify'], attack: { damage: 20, range: 9, cooldown: 4.5 }, splash: [1.2, 1.4, 1.8], minRange: 2.5, vsBuildings: 2, bonus: { siege: 1.6, vehicle: 1.6, naval: 1.6 }, garrison: 5, minEra: 3, becomes: { era: 6, kind: 'rockettower', retired: true } },
  // Air defence: blind to anything on the ground.
  flak: { name: 'Flak Battery', size: 2, maxHp: 1000, isBuilding: true, popCap: 0, pop: 0, sight: 11, speed: 0, cost: { wood: 120, stone: 100, gold: 70 }, buildTime: 40, buildable: true, trains: ['fortify'], attack: { damage: 12, range: 9, cooldown: 1.5 }, shots: [1, 1, 2], splash: [1.2, 1.4, 1.7], antiAir: true, airOnly: true, bonus: { air: 1.8 }, garrison: 5, garrisonFire: 0.2, minEra: 5 },
  // Launchers that track their targets by themselves: tubes full of small rockets, against aircraft and ground alike...
  rocketpost: { name: 'Rocket Post', size: 2, maxHp: 800, isBuilding: true, popCap: 0, pop: 0, sight: 9, speed: 0, cost: { wood: 100, stone: 80, gold: 90 }, buildTime: 35, buildable: true, trains: ['fortify'], attack: { damage: 3, range: 7.5, cooldown: 4.5 }, salvo: { rockets: [8, 10, 12], reach: 2.5, gap: 2 }, antiAir: true, vsBuildings: 0.6, bonus: { air: 1.5, vehicle: 0.8 }, minEra: 6 },
  rockettower: { name: 'Rocket Tower', size: 2, maxHp: 1400, isBuilding: true, popCap: 0, pop: 0, sight: 10, speed: 0, cost: { wood: 100, stone: 180, gold: 130 }, buildTime: 50, buildable: true, trains: ['fortify'], attack: { damage: 3.4, range: 8.5, cooldown: 3.5 }, salvo: { rockets: [6, 9, 12], reach: 3, gap: 2 }, antiAir: true, vsBuildings: 0.6, bonus: { air: 1.5, vehicle: 1.25 }, garrison: 5, garrisonFire: 0.2, minEra: 6 },
  // ...and one great missile that flies across half the map but is useless up close.
  missilesite: { name: 'Missile Site', size: 2, maxHp: 1000, isBuilding: true, popCap: 0, pop: 0, sight: 9, speed: 0, cost: { wood: 150, stone: 150, gold: 200 }, buildTime: 55, buildable: true, trains: ['fortify'], attack: { damage: 30, range: 13, cooldown: 9 }, missile: { speed: 9 }, splash: [1.4, 1.6, 2], minRange: 4, vsBuildings: 2, bonus: { siege: 1.4, vehicle: 1.4, naval: 1.6 }, minEra: 6 },
  castle: { name: 'Castle', size: 4, maxHp: 4200, isBuilding: true, popCap: 10, pop: 0, sight: 11, speed: 0, cost: { wood: 200, stone: 500, gold: 100 }, buildTime: 110, buildable: true, trains: ['unique', 'cavalry', 'siege', 'hero', 'fortify'], attack: { damage: 7, range: 8, cooldown: 1.6 }, shots: [4, 5, 6], antiAir: true, garrison: 15, garrisonFire: 0.15, minEra: 3 },
  dock: { name: 'Dock', size: 3, maxHp: 1500, isBuilding: true, popCap: 0, pop: 0, sight: 7, speed: 0, cost: { wood: 150 }, buildTime: 35, trains: ['fisher', 'warship', 'siegeship', 'transport', 'submarine', 'destroyer', 'carrier', 'missileship'], dropSite: true, buildable: true, coastal: true, sonar: 6 },
  farm: { name: 'Farm', size: 2, maxHp: 200, isBuilding: true, popCap: 0, pop: 0, sight: 1, speed: 0, cost: { wood: 60 }, buildTime: 10, buildable: true },
  // Placeholders: per-faction stats for these live in factions.ts.
  unique: { name: 'Unique Unit', size: 1, maxHp: 60, isBuilding: false, popCap: 0, pop: 1, sight: 6, speed: 1.4, cost: { food: 60, gold: 40 }, buildTime: 18, attack: { damage: 8, range: 0.7, cooldown: 1.5 }, minEra: 3, role: 'infantry' },
  hero: { name: 'Hero', size: 1, maxHp: 260, isBuilding: false, popCap: 0, pop: 1, sight: 8, speed: 1.6, cost: { food: 300, gold: 300 }, buildTime: 40, attack: { damage: 16, range: 0.8, cooldown: 1.4 }, minEra: 2, regen: 1.5, maxOne: true, antiAir: true, role: 'infantry' },
  cavalry: { name: 'Cavalry', size: 1, maxHp: 95, isBuilding: false, popCap: 0, pop: 1, sight: 6, speed: 2.3, cost: { food: 60, gold: 50 }, buildTime: 20, attack: { damage: 9, range: 0.7, cooldown: 1.6 }, minEra: 1, role: 'cavalry', becomes: { era: 5, kind: 'tank' } },
  healer: { name: 'Healer', size: 1, maxHp: 30, isBuilding: false, popCap: 0, pop: 1, sight: 7, speed: 1.3, cost: { food: 40, gold: 60 }, buildTime: 18, heal: 2, attack: { damage: 0, range: 4, cooldown: 1 }, minEra: 1, role: 'support' },
  worker: { name: 'Worker', size: 1, maxHp: 25, isBuilding: false, popCap: 0, pop: 1, sight: 4, speed: 1.6, cost: { food: 50 }, buildTime: 12, attack: { damage: 3, range: 0.6, cooldown: 1.5 }, role: 'civilian' },
  melee: { name: 'Infantry', size: 1, maxHp: 45, isBuilding: false, popCap: 0, pop: 1, sight: 5, speed: 1.4, cost: { food: 45, wood: 15, gold: 5 }, buildTime: 15, attack: { damage: 6, range: 0.7, cooldown: 1.5 }, firearm: { era: 5, range: 3, cooldown: 2.1 }, role: 'infantry' },
  ranged: { name: 'Ranged', size: 1, maxHp: 30, isBuilding: false, popCap: 0, pop: 1, sight: 7, speed: 1.5, cost: { food: 20, wood: 40, gold: 5 }, buildTime: 16, attack: { damage: 5, range: 5, cooldown: 2 }, antiAir: true, role: 'archer' },
  // The Salt Caravan's cargo: a horse, a driver and a heap of salt. It only drives; the escort does the fighting.
  saltcart: { name: 'Salt Cart', size: 1, maxHp: 45, isBuilding: false, popCap: 0, pop: 1, sight: 4, speed: 1.4, cost: {}, buildTime: 0, story: true, role: 'civilian' },
  siege: { name: 'Siege Engine', size: 1, maxHp: 60, isBuilding: false, popCap: 0, pop: 2, sight: 7, speed: 0.9, cost: { wood: 120, gold: 60 }, buildTime: 25, attack: { damage: 16, range: 6, cooldown: 4 }, vsBuildings: 3, minEra: 2, role: 'siege' },
  // A nation's own war engine: its weapon and stats live in factions.ts, its names in arsenal.ts.
  signature: { name: 'War Engine', size: 1, maxHp: 65, isBuilding: false, popCap: 0, pop: 3, sight: 8, speed: 0.9, cost: { wood: 130, gold: 110 }, buildTime: 30, attack: { damage: 14, range: 6.5, cooldown: 4 }, vsBuildings: 1, minEra: 3, role: 'siege' },
  tank: { name: 'Tank', size: 1, maxHp: 120, isBuilding: false, popCap: 0, pop: 2, sight: 7, speed: 1.3, cost: { wood: 100, gold: 150, stone: 50 }, buildTime: 30, attack: { damage: 16, range: 4, cooldown: 2.5 }, vsBuildings: 1.5, minEra: 5, role: 'vehicle' },
  // Ships sail on open water only (see isSailable in engine/map.ts).
  fisher: { name: 'Fishing Boat', size: 1, maxHp: 40, isBuilding: false, popCap: 0, pop: 1, sight: 5, speed: 1.7, cost: { wood: 60 }, buildTime: 14, naval: true, role: 'civilian' },
  warship: { name: 'Warship', size: 1, maxHp: 100, isBuilding: false, popCap: 0, pop: 2, sight: 8, speed: 1.9, cost: { wood: 140, gold: 40 }, buildTime: 26, attack: { damage: 7, range: 5, cooldown: 2 }, antiAir: true, naval: true, sonar: 3, depth: 0.5, minEra: 1, role: 'naval' },
  siegeship: { name: 'Siege Ship', size: 1, maxHp: 110, isBuilding: false, popCap: 0, pop: 3, sight: 8, speed: 1.3, cost: { wood: 180, gold: 90 }, buildTime: 34, attack: { damage: 18, range: 7, cooldown: 4.5 }, vsBuildings: 3, naval: true, minEra: 2, role: 'siege' },
  transport: { name: 'Transport', size: 1, maxHp: 140, isBuilding: false, popCap: 0, pop: 1, sight: 6, speed: 2, cost: { wood: 120 }, buildTime: 22, garrison: 8, naval: true, minEra: 1, role: 'naval' },
  // The modern fleet. Submarines slip past anyone without sonar; destroyers hunt them; a carrier is an airfield at sea, helpless
  // without escort; missile ships outrange everything but need others to see for them.
  submarine: { name: 'Submarine', size: 1, maxHp: 70, isBuilding: false, popCap: 0, pop: 2, sight: 6, speed: 2, cost: { wood: 110, gold: 110 }, buildTime: 30, attack: { damage: 26, range: 5.5, cooldown: 5 }, missile: { speed: 5, under: true }, seaOnly: true, dives: true, naval: true, sonar: 4, depth: 1, minEra: 5, role: 'naval' },
  destroyer: { name: 'Destroyer', size: 1, maxHp: 80, isBuilding: false, popCap: 0, pop: 2, sight: 9, speed: 2.4, cost: { wood: 120, gold: 70 }, buildTime: 24, attack: { damage: 4, range: 4.5, cooldown: 1.2 }, antiAir: true, naval: true, sonar: 8, depth: 2.2, minEra: 5, role: 'naval' },
  carrier: { name: 'Aircraft Carrier', size: 1, maxHp: 260, isBuilding: false, popCap: 0, pop: 4, sight: 10, speed: 1.2, cost: { wood: 260, gold: 300 }, buildTime: 55, trains: ['fighter', 'bomber'], deck: true, naval: true, needs: 'airfield', minEra: 6, role: 'naval' },
  missileship: { name: 'Missile Cruiser', size: 1, maxHp: 110, isBuilding: false, popCap: 0, pop: 3, sight: 8, speed: 1.4, cost: { wood: 160, gold: 220 }, buildTime: 42, attack: { damage: 30, range: 12, cooldown: 7 }, missile: { speed: 9 }, minRange: 4, splash: [1.2], vsBuildings: 2, naval: true, needs: 'academy', minEra: 6, role: 'siege' },
  aircraft: { name: 'Aircraft', size: 1, maxHp: 100, isBuilding: false, popCap: 0, pop: 2, sight: 9, speed: 2.6, cost: { wood: 120, gold: 200 }, buildTime: 30, attack: { damage: 11, range: 3, cooldown: 1.6 }, flying: true, antiAir: true, depth: 1, alt: 1.1, minEra: 6, role: 'air' },
  // Aeroplanes: fighters rule the sky but barely scratch the ground; bombers flatten towns but can't defend themselves.
  fighter: { name: 'Fighter', size: 1, maxHp: 75, isBuilding: false, popCap: 0, pop: 2, sight: 10, speed: 3.8, cost: { wood: 80, gold: 130 }, buildTime: 24, attack: { damage: 5, range: 3, cooldown: 0.6 }, flying: true, winged: 2.8, alt: 1.9, antiAir: true, vsBuildings: 0.3, bonus: { air: 3, naval: 0.6, vehicle: 0.5, siege: 0.6 }, minEra: 5, role: 'air' },
  bomber: { name: 'Bomber', size: 1, maxHp: 150, isBuilding: false, popCap: 0, pop: 3, sight: 8, speed: 2.3, cost: { wood: 150, gold: 240 }, buildTime: 36, attack: { damage: 34, range: 0.8, cooldown: 3 }, splash: [1.3], flying: true, winged: 1.6, alt: 1.6, vsBuildings: 3, depth: 1, minEra: 5, role: 'air' },
  flaktrack: { name: 'Flak Truck', size: 1, maxHp: 95, isBuilding: false, popCap: 0, pop: 2, sight: 9, speed: 1.5, cost: { wood: 90, gold: 100, stone: 20 }, buildTime: 24, attack: { damage: 5, range: 6, cooldown: 0.6 }, antiAir: true, vsBuildings: 0.3, bonus: { air: 2.4, infantry: 0.3, archer: 0.4, cavalry: 0.25, vehicle: 0.4, siege: 0.5, naval: 0.5 }, minEra: 5, role: 'vehicle' },
  // Launcher vehicles: a carrier of quick rocket salvos against aircraft and crowds, and the long arm of the army.
  salvotruck: { name: 'Salvo Truck', size: 1, maxHp: 100, isBuilding: false, popCap: 0, pop: 2, sight: 9, speed: 1.4, cost: { wood: 100, gold: 140, stone: 20 }, buildTime: 28, attack: { damage: 4.4, range: 6.5, cooldown: 4.8 }, salvo: { rockets: [8], reach: 2.5, gap: 2 }, antiAir: true, vsBuildings: 0.6, bonus: { air: 2, infantry: 0.8, cavalry: 0.8, vehicle: 0.7 }, minEra: 6, role: 'vehicle' },
  missiletruck: { name: 'Missile Truck', size: 1, maxHp: 90, isBuilding: false, popCap: 0, pop: 3, sight: 8, speed: 1, cost: { wood: 150, gold: 220, stone: 50 }, buildTime: 40, attack: { damage: 38, range: 11, cooldown: 7 }, missile: { speed: 9 }, splash: [1.2], minRange: 4, vsBuildings: 2.5, minEra: 6, role: 'siege' },
  // Reconnaissance: an unarmed eye in the sky and the ground station that flies it (systems/recon.ts).
  satstation: { name: 'Satellite Station', size: 3, maxHp: 1200, isBuilding: true, popCap: 0, pop: 0, sight: 13, speed: 0, cost: { wood: 200, gold: 250, stone: 150 }, buildTime: 45, trains: ['drone', 'scan'], buildable: true, minEra: 6 },
  drone: { name: 'Recon Drone', size: 1, maxHp: 25, isBuilding: false, popCap: 0, pop: 1, sight: 10, speed: 3.2, cost: { wood: 60, gold: 60 }, buildTime: 15, flying: true, sonar: 4, alt: 1, minEra: 6, role: 'air' },
};

/** Strike: cost and charge time of one silo launch, and its blast. */
export const STRIKE = { cost: { food: 200, gold: 400 }, time: 90, radius: 3.5, warnTicks: 60, unitDamage: 500, buildingDamage: 1600 };

/** Satellite scan: cost and charge time (s) of one pass, the circle it uncovers (tiles) and for how long (s). */
export const SCAN = { cost: { gold: 120 }, time: 40, radius: 8, seconds: 12 };

/** Does this building send out units, new or repaired (so a rally point makes sense)? */
export function hasRally(kind: EntityKind): boolean {
  return kind === 'repairshop' || !!KINDS[kind].trains?.some(isUnitItem);
}

export function unlocked(kind: EntityKind, era: number): boolean {
  const { minEra = 0, becomes } = KINDS[kind];
  return era >= minEra && !(becomes?.retired && era >= becomes.era);
}

/** Military kinds (for AI and HUD grouping). */
/** Things on wheels or tracks: they turn slowly, raise dust and rumble. */
export function isVehicle(kind: EntityKind): boolean {
  return kind === 'tank' || kind === 'siege' || kind === 'signature' || kind === 'flaktrack' || kind === 'salvotruck' || kind === 'missiletruck';
}

/** Slow engines from the siege workshop: no use for scouting and quick errands. */
export function isSiege(kind: EntityKind): boolean {
  return kind === 'siege' || kind === 'signature';
}

/** Does this kind run on an engine in this era? Riders swap their horses for cars when the tanks arrive. */
export function motorised(kind: EntityKind, era: number): boolean {
  return isVehicle(kind) || (kind === 'cavalry' && era >= KINDS.cavalry.becomes!.era);
}

export const ARMY_KINDS: EntityKind[] = ['melee', 'ranged', 'cavalry', 'siege', 'signature', 'tank', 'aircraft', 'flaktrack', 'salvotruck', 'missiletruck'];
/** Aeroplanes (the AI runs them as a separate wing, see systems/aiAir.ts). */
export const WING_KINDS: EntityKind[] = ['fighter', 'bomber'];
/** Fighting ships (the AI runs them as a separate fleet). */
export const FLEET_KINDS: EntityKind[] = ['warship', 'siegeship', 'submarine', 'destroyer', 'missileship'];

/** Height of hovering flyers, in tiles above the ground. */
export const HOVER_ALT = 0.75;
/** How high a kind flies (0 = on the ground). */
export function flightAlt(kind: EntityKind): number {
  const d = KINDS[kind];
  return d.flying ? d.alt ?? HOVER_ALT : 0;
}

/** Time to advance to the next era, in seconds. */
export const ADVANCE_TIME = 30;

/** Era multiplier for unit HP and damage: each era is a meaningful upgrade. */
export function eraScale(era: number): number {
  return 1 + 0.3 * era;
}

/** Overrides a faction applies to a kind (unique units, heroes, bonuses). */
export type KindPatch = Partial<Omit<KindDef, 'attack'>> & { attack?: Partial<AttackDef> };

/** Faction-specific stat patches, registered by factions.ts (avoids an import cycle). */
export const FACTION_PATCHES: Record<string, Partial<Record<EntityKind, KindPatch>>> = {};
const merged = new Map<string, KindDef>();

/** Full stats of a kind for a faction ('' = base). */
export function kindDef(kind: EntityKind, faction = ''): KindDef {
  const key = `${faction}|${kind}`;
  let d = merged.get(key);
  if (!d) {
    const base = KINDS[kind];
    const patch = FACTION_PATCHES[faction]?.[kind];
    d = patch ? { ...base, ...patch, attack: base.attack || patch.attack ? ({ ...base.attack, ...patch.attack } as AttackDef) : undefined } : base;
    merged.set(key, d);
  }
  return d;
}

/** How far a kind reaches in an era, before upgrades: soldiers with a `firearm` stop striking by hand once they carry it. */
export function reachOf(def: KindDef, era: number): number {
  return def.firearm && era >= def.firearm.era ? def.firearm.range : def.attack?.range ?? 0;
}

export function maxHpOf(kind: EntityKind, era: number, faction = ''): number {
  const d = kindDef(kind, faction);
  return Math.round(d.isBuilding ? d.maxHp * (1 + 0.15 * era) : d.maxHp * eraScale(era));
}

export function damageOf(kind: EntityKind, era: number, faction = ''): number {
  return (kindDef(kind, faction).attack?.damage ?? 0) * eraScale(era);
}
