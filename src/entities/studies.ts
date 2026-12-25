import type { ResourceName, Resources } from '../engine/state';
import type { EntityKind } from './types';

/**
 * Studies: technologies of a trade, researched at the building that does that
 * work (axes at the lumber yard, picks at the quarry...), and the sciences of
 * the academy. Each has three levels. Levels live in `player.tech` under
 * `study.<id>`; read the effect through `studyMul` / `studyAdd`.
 */
export type StudyId =
  | 'forestry' | 'timbercarts' | 'stonework' | 'goldwork' | 'orecarts' | 'farming' | 'foodcarts' | 'homes' | 'hardiness' | 'pace' | 'nets'
  | 'masonry' | 'construction' | 'ballistics' | 'medicine' | 'drill' | 'scholarship' | 'charging'
  | 'bargaining'
  | 'payload' | 'radar' | 'overhaul'
  | 'optics' | 'widebeam' | 'constellation';
export type StudyItem = `study.${StudyId}`;

export interface StudyDef {
  id: StudyId;
  /** Where it is researched. */
  building: EntityKind;
  /** Short button label. */
  label: string;
  /** Names of levels 1..3. */
  names: [string, string, string];
  /** Era each level needs. */
  eras: [number, number, number];
  /** Effect per level: a fraction for `studyMul`, an amount for `studyAdd`. */
  perLevel: number;
  /** Level 1 cost; later levels cost more (STUDY_COST_MUL). */
  cost: Partial<Resources>;
  /** Total effect in the player's words. */
  describe: (total: number) => string;
}

const pct = (t: number) => `${Math.round(t * 100)}%`;

export const STUDIES: StudyDef[] = [
  // Lumber yard.
  { id: 'forestry', building: 'lumberyard', label: 'Axes', names: ['Ground-Edge Axes', 'Two-Man Saws', 'Powered Saws'], eras: [0, 2, 5], perLevel: 0.12, cost: { food: 80, wood: 40 }, describe: (t) => `wood is cut ${pct(t)} faster` },
  { id: 'timbercarts', building: 'lumberyard', label: 'Timber carts', names: ['Drag Sledges', 'Log Wagons', 'Timber Trucks'], eras: [1, 3, 5], perLevel: 3, cost: { food: 60, wood: 80 }, describe: (t) => `workers carry ${t} more wood a trip` },
  // Quarry.
  { id: 'stonework', building: 'quarry', label: 'Stone picks', names: ['Antler Picks', 'Iron Wedges', 'Rock Drills'], eras: [0, 2, 5], perLevel: 0.12, cost: { food: 80, wood: 50 }, describe: (t) => `stone is cut ${pct(t)} faster` },
  { id: 'goldwork', building: 'quarry', label: 'Gold mining', names: ['Panning Trays', 'Shaft Props', 'Ore Crushers'], eras: [0, 2, 5], perLevel: 0.12, cost: { food: 90, wood: 60 }, describe: (t) => `gold is mined ${pct(t)} faster` },
  { id: 'orecarts', building: 'quarry', label: 'Ore carts', names: ['Hide Slings', 'Ore Barrows', 'Rail Wagons'], eras: [1, 3, 5], perLevel: 3, cost: { food: 60, wood: 80 }, describe: (t) => `workers carry ${t} more stone or gold a trip` },
  // Storehouse: food.
  { id: 'farming', building: 'storehouse', label: 'Farming', names: ['Seed Selection', 'Field Rotation', 'Mechanical Harvest'], eras: [0, 2, 5], perLevel: 0.12, cost: { food: 60, wood: 70 }, describe: (t) => `berries and crops are gathered ${pct(t)} faster` },
  { id: 'foodcarts', building: 'storehouse', label: 'Baskets', names: ['Woven Baskets', 'Grain Sacks', 'Harvest Crates'], eras: [1, 3, 5], perLevel: 3, cost: { food: 50, wood: 80 }, describe: (t) => `workers carry ${t} more food a trip` },
  // House.
  { id: 'homes', building: 'house', label: 'Bigger homes', names: ['Sleeping Lofts', 'Upper Floors', 'Tall Blocks'], eras: [1, 3, 5], perLevel: 1, cost: { wood: 120, stone: 30 }, describe: (t) => `every house shelters ${t} more` },
  // Capital: the workers themselves.
  { id: 'hardiness', building: 'capital', label: 'Hardy workers', names: ['Hide Jerkins', 'Work Leathers', 'Safety Gear'], eras: [0, 2, 5], perLevel: 0.25, cost: { food: 70 }, describe: (t) => `workers have ${pct(t)} more health` },
  { id: 'pace', building: 'capital', label: 'Paths', names: ['Trodden Paths', 'Paved Roads', 'Tarred Roads'], eras: [1, 3, 5], perLevel: 0.06, cost: { food: 100, stone: 40 }, describe: (t) => `workers walk ${pct(t)} faster` },
  // Dock.
  { id: 'nets', building: 'dock', label: 'Nets', names: ['Knotted Nets', 'Drag Nets', 'Sonar'], eras: [0, 2, 6], perLevel: 0.15, cost: { food: 50, wood: 80 }, describe: (t) => `fish are caught ${pct(t)} faster` },
  // Airfield and flak battery: the two sides of the air war.
  { id: 'payload', building: 'airfield', label: 'Bomb loads', names: ['Bomb Racks', 'High Explosive', 'Guided Bombs'], eras: [5, 6, 7], perLevel: 0.15, cost: { food: 150, gold: 120 }, describe: (t) => `bombers hit ${pct(t)} harder` },
  { id: 'radar', building: 'flak', label: 'Early warning', names: ['Sound Locators', 'Radar Sets', 'Tracking Arrays'], eras: [5, 6, 7], perLevel: 0.75, cost: { wood: 120, gold: 100 }, describe: (t) => `flak guns and flak vehicles reach ${t} tiles further` },
  // Repair workshop.
  { id: 'overhaul', building: 'repairshop', label: 'Faster repairs', names: ['Spare Wheels', 'Steam Hoists', 'Repair Robots'], eras: [2, 5, 7], perLevel: 0.25, cost: { wood: 120, gold: 60 }, describe: (t) => `damaged machines are repaired ${pct(t)} faster` },
  // Market.
  { id: 'bargaining', building: 'market', label: 'Bargaining', names: ['Honest Scales', 'Letters of Credit', 'Telegraph Prices'], eras: [1, 3, 5], perLevel: 0.06, cost: { food: 80, wood: 100 }, describe: (t) => `traders keep ${pct(t)} less of every swap` },
  // Academy: sciences that help everyone.
  { id: 'masonry', building: 'academy', label: 'Masonry', names: ['Dressed Stone', 'Buttresses', 'Steel Frames'], eras: [1, 3, 5], perLevel: 0.1, cost: { food: 120, stone: 80 }, describe: (t) => `buildings and walls have ${pct(t)} more health` },
  { id: 'construction', building: 'academy', label: 'Engineering', names: ['Plumb Lines', 'Treadwheel Cranes', 'Power Tools'], eras: [1, 3, 5], perLevel: 0.15, cost: { food: 120, wood: 80 }, describe: (t) => `workers build ${pct(t)} faster` },
  { id: 'ballistics', building: 'academy', label: 'Ballistics', names: ['Sighting Rods', 'Range Tables', 'Fire Control'], eras: [1, 3, 5], perLevel: 0.12, cost: { food: 100, wood: 60, gold: 60 }, describe: (t) => `towers, castles and the capital hit ${pct(t)} harder and lead moving targets better` },
  { id: 'medicine', building: 'academy', label: 'Medicine', names: ['Herb Lore', 'Anatomy', 'Antiseptics'], eras: [1, 3, 5], perLevel: 0.25, cost: { food: 100, gold: 50 }, describe: (t) => `healers mend ${pct(t)} faster` },
  { id: 'drill', building: 'academy', label: 'Logistics', names: ['Muster Rolls', 'Supply Trains', 'General Staff'], eras: [2, 4, 6], perLevel: 0.1, cost: { food: 160, gold: 80 }, describe: (t) => `every unit trains ${pct(t)} faster` },
  { id: 'scholarship', building: 'academy', label: 'Scholarship', names: ['Clay Tablets', 'Printed Books', 'Computing'], eras: [1, 4, 6], perLevel: 0.15, cost: { food: 120, gold: 60 }, describe: (t) => `all research goes ${pct(t)} faster` },
  // Strike silo.
  { id: 'charging', building: 'silo', label: 'Fast fuelling', names: ['Fast Fuelling', 'Twin Pumps', 'Hot Standby'], eras: [7, 7, 7], perLevel: 0.15, cost: { gold: 250, stone: 100 }, describe: (t) => `strikes charge ${pct(t)} faster` },
  // Satellite station.
  { id: 'optics', building: 'satstation', label: 'Optics', names: ['Zoom Lenses', 'Thermal Cameras', 'Deep Imaging'], eras: [6, 6, 7], perLevel: 1, cost: { food: 120, gold: 120 }, describe: (t) => `drones and the station see ${t} tile${t > 1 ? 's' : ''} further` },
  { id: 'widebeam', building: 'satstation', label: 'Wide scan', names: ['Swath Radar', 'Twin Pass', 'Full Sweep'], eras: [6, 7, 7], perLevel: 1.5, cost: { wood: 120, gold: 140 }, describe: (t) => `satellite scans uncover ${t} tiles more on every side` },
  { id: 'constellation', building: 'satstation', label: 'More satellites', names: ['Second Satellite', 'Relay Network', 'Constellation'], eras: [6, 6, 7], perLevel: 0.25, cost: { food: 100, gold: 180 }, describe: (t) => `satellite scans are ready ${pct(t)} sooner` },
];

export const STUDY_LEVELS = 3;
const STUDY_COST_MUL = [1, 2, 3.5];

const BY_ID = new Map(STUDIES.map((d) => [d.id, d]));

export function isStudy(item: string): item is StudyItem {
  return item.startsWith('study.');
}

export function studyOf(item: StudyItem): StudyDef {
  return BY_ID.get(item.slice(6) as StudyId)!;
}

/** Studies offered at a building, in button order. */
export function studiesAt(building: EntityKind): StudyDef[] {
  return STUDIES.filter((d) => d.building === building);
}

export function studyCost(d: StudyDef, level: number): Partial<Resources> {
  const out: Partial<Resources> = {};
  for (const [k, v] of Object.entries(d.cost) as [ResourceName, number][]) out[k] = Math.round((v * STUDY_COST_MUL[level - 1]) / 5) * 5;
  return out;
}

type Learned = { tech?: Record<string, number> };

/** Level a player has reached in a study (0..3). */
export function studyLevel(pl: Learned, id: StudyId): number {
  return pl.tech?.[`study.${id}`] ?? 0;
}

/** Multiplier from a study: 1 before any level. */
export function studyMul(pl: Learned, id: StudyId): number {
  return 1 + studyAdd(pl, id);
}

/** Flat amount from a study: 0 before any level. */
export function studyAdd(pl: Learned, id: StudyId): number {
  return studyLevel(pl, id) * BY_ID.get(id)!.perLevel;
}

/** The studies that speed up gathering a resource, and the load carried per trip. */
export const GATHER_STUDY: Record<ResourceName, StudyId> = { wood: 'forestry', stone: 'stonework', gold: 'goldwork', food: 'farming' };
export const CARRY_STUDY: Record<ResourceName, StudyId> = { wood: 'timbercarts', stone: 'orecarts', gold: 'orecarts', food: 'foodcarts' };
