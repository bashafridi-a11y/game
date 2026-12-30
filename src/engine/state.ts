import type { ShotStyle } from '../entities/ballistics';
import { studyAdd } from '../entities/studies';
import type { EntityKind, ProductionItem } from '../entities/types';
import { KINDS, SCAN, isUnitItem, kindDef } from '../entities/types';
import { earnsXp } from '../entities/upgrades';
import { maxHpFor } from './stats';
import { DEFAULT_DIFFICULTY, DIFFICULTIES, difficulty } from '../entities/difficulty';
import { ORIGINALS } from '../entities/factions';
import { POWERS } from '../entities/powers';
import { createRng, type RngState } from './rng';
import { generateMap, idx, inBounds, isPassable, type Homeland, type TileMap, startSpots } from './map';
import { nearestFreeTiles } from './pathfinding';
import { canPlace } from './world';
import { layFrontier, type Frontier } from './frontier';
import { firstEra, type PartId } from '../entities/parts';
import { layTown } from './opening';

/**
 * Centralised, serializable game state. Plain data only: no classes, no
 * functions, no DOM or render objects. Entities use a struct-of-records ECS:
 * an entity is an integer id; each component lives in its own record.
 */
export type EntityId = number;

/** Tiles a held waystone sees round itself. */
const WAYSTONE_SIGHT = 6;

export interface Position {
  /** World tile coordinates (float). For buildings: the footprint's top tile. */
  x: number;
  y: number;
}

export interface Resources {
  wood: number;
  food: number;
  gold: number;
  stone: number;
}

export interface Player {
  id: number;
  name: string;
  color: string;
  resources: Resources;
  /** Index into ERAS. */
  era: number;
  /** Controlled by the computer. */
  ai: boolean;
  defeated: boolean;
  /** FactionDef id. */
  faction: string;
  /** Researched upgrade levels by TechId (e.g. 'foot.attack': 2). */
  tech: Record<string, number>;
  /** Decrees proclaimed so far, one per era reached (entities/decrees.ts). */
  decrees: string[];
  /** What each resource fetches at the market, as a share of its usual price (entities/trade.ts). */
  prices: Resources;
}

/** A pending or recent superweapon strike. */
export interface Strike {
  player: number;
  x: number;
  y: number;
  /** Tick of impact. */
  impact: number;
}

export interface Message {
  tick: number;
  /** Speaking player (-1 = system). */
  from: number;
  /** Audience: a player id, or -1 for everyone. */
  to: number;
  text: string;
  /** Story missions: the speaking character's name and colour (overrides `from`). */
  who?: string;
  color?: string;
}

/** A named spot a chapter sends the player to: marked on the map and the minimap from the start. */
export interface StoryPlace {
  name: string;
  x: number;
  y: number;
  /** Arriving within this many tiles counts. */
  r: number;
  /** The goal that is met here; the ring on the ground goes once it is settled. */
  goal: string;
  /** The building at its heart, and what that is called. */
  building?: EntityId;
  title?: string;
  /** A number for the minimap, drawn inside the ring in place of the name. */
  short?: string;
  /** Just the building: no market stalls round it. */
  plain?: boolean;
  /** A prison pen stands here, with the captives inside, until the goal is met. */
  pen?: boolean;
  /** Not the next stop on the way: no ring yet, or no longer. */
  wait?: boolean;
}

/** Progress of a story mission (scripts in systems/mission.ts, story in entities/campaign.ts). */
export interface MissionState {
  /** ChapterDef id. */
  id: string;
  /** Goal id -> GOAL_* status. */
  goals: Record<string, number>;
  /** Script event id -> tick it fired. */
  fired: Record<string, number>;
  /** Script counters and ticks (deadlines, wave counts, difficulty). */
  vars: Record<string, number>;
  /** Named entity lists the script tracks (raiders, smelters, the hero). */
  groups: Record<string, EntityId[]>;
  /** Named spots on the map (absent in chapters without any). */
  places?: StoryPlace[];
  /** '' while playing, then 'won' or 'lost'. */
  result: '' | 'won' | 'lost';
}

/** Movement order in progress: flat list of world waypoints [x0, y0, x1, y1, ...]. */
export interface Mover {
  path: number[];
  goalX: number;
  goalY: number;
  /** Tick at which to recompute the path if blocked. */
  stuckTicks: number;
  /** March speed cap (tiles/s) while moving in formation: the group's slowest unit. */
  cap?: number;
  /** The formation it marches in (systems/march.ts): units with the same number keep level with each other. */
  march?: number;
  /**
   * For each waypoint of `path`: tiles of the group's common road left there, and how many of them each tile
   * walked towards it counts for (the outside of a bend is longer than the inside).
   */
  togo?: number[];
  /** Speed for now (tiles/s), to keep its place in that formation. */
  pace?: number;
}

export type ResourceName = 'wood' | 'food' | 'gold' | 'stone';

/** Worker job state machine. */
export interface WorkerJob {
  task: 'idle' | 'gather' | 'build';
  /** gather: toRes -> work -> toDrop -> toRes ...; build: toSite -> work. */
  phase: 'toRes' | 'work' | 'toDrop' | 'toSite';
  resX: number;
  resY: number;
  /** ResourceKind being gathered (kept after the tile is depleted). */
  resKind: number;
  carryKind: ResourceName | null;
  carry: number;
  /** Fractional progress toward the next unit of resource. */
  work: number;
  buildId: EntityId;
  /** Ticks without progress toward the current target; gives up when high. */
  stuck: number;
}

export interface Production {
  queue: ProductionItem[];
  /** Seconds spent on queue[0]. */
  progress: number;
  /** Charged strikes (silos) or satellite scans (satellite stations) waiting to be used. */
  ready: number;
  rallyX: number;
  rallyY: number;
}

export interface Combat {
  /** Current target entity, 0 if none. */
  target: EntityId;
  /** Ticks until the next attack is ready. */
  cooldown: number;
  /** Attack-move destination (-1 = none). */
  amX: number;
  amY: number;
  /** Ignore enemies until the current move finishes. */
  passive: boolean;
  /** Target was ordered by the player (chase further, never auto-switch). */
  forced: boolean;
  /** Tick of the last attack and where it was aimed (for facing and sounds). */
  lastShot: number;
  shotX: number;
  shotY: number;
  /** Ticks until the chase path is refreshed. */
  repath: number;
}

/** Where an aeroplane is heading (flown by systems/flight.ts). */
export interface Flight {
  /** Heading in radians: 0 flies along +x, PI / 2 along +y. */
  h: number;
  /** The point it circles when it has nothing to do. */
  ax: number;
  ay: number;
  /** Flying on past the target before it turns back. */
  out: boolean;
}

/** An aircraft's bay at its airport and what it is doing there (see systems/airport.ts). */
export interface Berth {
  /** Index into BAYS, -1 while it has none. */
  bay: number;
  /** In the air, flying home, coming in to land, rolling to its bay, standing in it, or rolling out to take off. */
  phase: 'air' | 'home' | 'land' | 'taxi' | 'parked' | 'roll';
  /** Height: 0 on the ground, 1 at its flying height. */
  alt: number;
  /** Goes home as soon as it has nothing to do (it has been in a fight, or was called back). */
  due: boolean;
  /** Ticks since it last had something to do. */
  calm: number;
  /** Ticks into a landing or take-off run, where the landing began, its heading and distance then, and the way along the runway (1 or -1 in x). */
  t: number;
  x: number;
  y: number;
  h: number;
  len: number;
  dir: number;
}

/** Battle experience of a fighting unit (veterancy). */
export interface Veteran {
  xp: number;
  /** Index into RANKS; only ever goes up. */
  rank: number;
  /** Ticks until the unit's battle move is ready again. */
  cd: number;
  /** Ticks left on a lasting move (shield wall, overdrive, rapid fire). */
  active: number;
  /** Tick the move was last used (for effects). */
  used: number;
  /** Morale 0..100 (see MORALE). */
  morale: number;
  /** Ticks left fleeing after breaking (0 = holding). */
  rout: number;
  /** Tick the unit was last hit. */
  hitAt: number;
}

export interface AiState {
  waves: number;
  nextAttack: number;
  /** Gather split tweak per think, for variety. */
  thinkCount: number;
  /** Tick of the last complaint about a lost building. */
  lastGrumble: number;
  /** Has the commander introduced themselves. */
  greeted: boolean;
  /** Difficulty index into DIFFICULTIES (0 easy, 1 normal, 2 hard, 3 brutal). */
  level: number;
  /** Where the current attack wave is headed (-1 = none). */
  waveX: number;
  waveY: number;
  /** Has the outer wall been laid out. */
  walled: boolean;
  /** Workers are sheltering from a raid. */
  bell: boolean;
  /** Tick the raid bell last rang. */
  bellAt: number;
  /** Enemy fighters seen lately, by role (fades over time). */
  intel: Record<string, number>;
  /** Strength of the biggest enemy army seen lately (fades over time). */
  foePower: number;
  /** Unit out scouting (0 = none), and when the next scout goes. */
  scout: EntityId;
  nextScout: number;
  /** Units in the current attack wave, its strength at launch, and the tick it started mustering (-1 = not mustering). */
  wave: EntityId[];
  wavePower: number;
  musterAt: number;
  /** Riders out raiding, and when the next raid may go. */
  raiders: EntityId[];
  nextRaid: number;
  /** Enemy fighters near home at the last think (to spot a repelled attack). */
  homeThreat: number;
  /** When the fleet next sails against the enemy coast. */
  nextFleet: number;
  /** Soldiers sent to claim a waystone or fetch a cache, and when the next party may go. */
  party: EntityId[];
  nextParty: number;
  /** Aeroplanes out on a bombing raid, the building they are after (0 = none), and when the next raid may go. */
  airRaid: EntityId[];
  airTarget: EntityId;
  nextAirRaid: number;
}

/** A standing guard order (see systems/guard.ts). */
export interface Guard {
  /** Building or unit being guarded, 0 for a spot on the ground. */
  target: EntityId;
  /** Centre of what is guarded (kept up to date while it lives). */
  x: number;
  y: number;
  /** This unit's post, as an offset from that centre. */
  dx: number;
  dy: number;
}

/** Siege engine clearing trees (see systems/fell.ts): where it was sent, and the tree it is after. */
export interface Felling {
  x: number;
  y: number;
  treeX: number;
  treeY: number;
}

export interface Components {
  kind: Record<EntityId, EntityKind>;
  owner: Record<EntityId, number>;
  position: Record<EntityId, Position>;
  health: Record<EntityId, number>;
  mover: Record<EntityId, Mover>;
  worker: Record<EntityId, WorkerJob>;
  production: Record<EntityId, Production>;
  /** Present while a building is a construction site: 0..1 complete. */
  construction: Record<EntityId, number>;
  /** Finished building being set up again on a new spot -> how long that takes (see systems/relocate.ts). */
  moving: Record<EntityId, Moving>;
  combat: Record<EntityId, Combat>;
  vet: Record<EntityId, Veteran>;
  /** Tower or castle -> its level (2 or 3; absent = 1). See entities/defences.ts. */
  level: Record<EntityId, number>;
  /** Unit -> building it is sheltering in (garrisoned units are off the field). */
  inside: Record<EntityId, EntityId>;
  /** Unit -> building it is walking to, to garrison. */
  enter: Record<EntityId, EntityId>;
  /** Soldier digging in -> tick it began on its cover, or -1 while it walks to the spot (see systems/digin.ts). */
  dug: Record<EntityId, number>;
  /** Worker called in by the alarm -> the job it left (see systems/alarm.ts). */
  recall: Record<EntityId, WorkerJob>;
  /** Aeroplane -> its heading and the point it circles (see systems/flight.ts). */
  flight: Record<EntityId, Flight>;
  /** Recon drone patrolling by itself -> the spot it is flying to (see systems/recon.ts). */
  survey: Record<EntityId, Position>;
  /** Unit -> the place, building or unit it was told to guard. */
  guard: Record<EntityId, Guard>;
  /** Siege engine -> the trees it was told to clear. */
  fell: Record<EntityId, Felling>;
  /** Machine -> the repair workshop it was sent to (see systems/mend.ts). */
  mend: Record<EntityId, Mending>;
  /** Submarine -> on the surface or under water, and who knows where it is (see engine/depth.ts). */
  sub: Record<EntityId, Dive>;
  /** Aircraft -> the carrier (systems/flight.ts) or airport (systems/airport.ts) it is based at. */
  base: Record<EntityId, EntityId>;
  /** Aircraft -> its bay at the airport. */
  berth: Record<EntityId, Berth>;
  /** Airport -> tick at which its runway is clear again. */
  runway: Record<EntityId, number>;
}

export interface Moving {
  /** Seconds until it stands again without help. */
  time: number;
}

export interface Mending {
  shop: EntityId;
  /** Tick when work on it began, -1 while it is on the way or waiting for a free bay. */
  since: number;
  /** Failed attempts to find a way there. */
  tries: number;
  /** Work has stopped: its owner cannot pay. */
  broke?: boolean;
}

export interface Dive {
  /** Sailing on the surface: faster, sees further, plain to see. */
  up: boolean;
  /** Per player: the tick until which they know where it is while it is under water. */
  seen: number[];
}

/** An arrow, bullet, stone, shell or bomb in flight (systems/shots.ts). */
export interface Shot {
  player: number;
  /** Who fired it, and that shooter's kind and era then (it may be gone when this lands). */
  from: EntityId;
  kind: EntityKind;
  era: number;
  style: ShotStyle;
  target: EntityId;
  /** Where it left, and where it comes down. */
  x0: number;
  y0: number;
  x: number;
  y: number;
  /** Height above the ground it was aimed at (0 = on the ground). */
  alt: number;
  /** Ticks it was fired and lands. */
  start: number;
  impact: number;
  /** Damage before counters, cover and armour (0 = only to be seen), and blast radius in tiles. */
  power: number;
  blast: number;
  /** Comes down at (x, y) whatever the target does. */
  lob: boolean;
  /** From a dug-in machine gun. */
  gun: boolean;
  /** Thrown at trees: it brings down those within this many tiles (absent = it leaves trees alone). */
  fell?: number;
  /** Spare shots of a volley are seen to land this far beside the target. */
  ox: number;
  oy: number;
}

/** A missile or torpedo on its way (systems/missiles.ts). */
export interface Missile {
  player: number;
  /** Who fired it, and that unit's kind and era then (it may be gone when this lands). */
  from: EntityId;
  kind: EntityKind;
  era: number;
  /** 0 = unguided: it comes down at (x, y). */
  target: EntityId;
  /** Launch point, and where it is heading: the target, or the last place it was. */
  x0: number;
  y0: number;
  x: number;
  y: number;
  /** Launch tick (may lie ahead) and landing tick. */
  start: number;
  impact: number;
  /** Damage before counters and armour, and blast radius in tiles (0 = only the target). */
  power: number;
  blast: number;
}

/** A satellite looking down on a spot until `until`. */
export interface Scan {
  player: number;
  x: number;
  y: number;
  until: number;
}

export interface GameState {
  tick: number;
  seed: number;
  rng: RngState;
  map: TileMap;
  players: Player[];
  nextId: EntityId;
  entities: EntityId[];
  c: Components;
  /** Per player: 0 unexplored, 1 explored (shrouded), 2 visible. */
  fog: Uint8Array[];
  ai: Record<number, AiState>;
  /** Winning player id, -1 while the game is running. */
  winner: number;
  strikes: Strike[];
  /** Impacts in the last few seconds, for effects. */
  blasts: Strike[];
  /** Satellite scans under way. */
  scans: Scan[];
  /** Arrows, bullets, stones, shells and bombs in flight. */
  shots: Shot[];
  /** Missiles and torpedoes in flight. */
  missiles: Missile[];
  messages: Message[];
  /** Waystones and caches (skirmishes only). */
  frontier?: Frontier;
  /** Which part of the game a skirmish belongs to (entities/parts.ts); absent = every era. */
  part?: PartId;
  /** Present while playing a story mission. */
  mission?: MissionState;
}

/** A story character's line, shown to everyone in the message feed. */
export function sayAs(s: GameState, who: string, color: string, text: string): void {
  s.messages.push({ tick: s.tick, from: -1, to: -1, text, who, color });
  if (s.messages.length > 30) s.messages.shift();
}

/** Post a chat/announcement line (kept short; UI shows recent ones). */
export function say(s: GameState, from: number, to: number, text: string): void {
  s.messages.push({ tick: s.tick, from, to, text });
  if (s.messages.length > 30) s.messages.shift();
}

export function factionIdOf(s: GameState, id: EntityId): string {
  return s.players[s.c.owner[id]]?.faction ?? '';
}

/** Stats of an entity, including its owner's faction patches. */
export function defOf(s: GameState, id: EntityId) {
  return kindDef(s.c.kind[id], factionIdOf(s, id));
}

export const SIM_HZ = 20;
export const SIM_DT_MS = 1000 / SIM_HZ;
export const SIM_DT = 1 / SIM_HZ;

export function alive(s: GameState, id: EntityId): boolean {
  return s.c.kind[id] !== undefined;
}

export function spawn(s: GameState, kind: EntityKind, owner: number, x: number, y: number): EntityId {
  const id = s.nextId++;
  s.entities.push(id);
  s.c.kind[id] = kind;
  s.c.owner[id] = owner;
  s.c.position[id] = { x, y };
  const def = KINDS[kind];
  if (!def.isBuilding && earnsXp(kind)) s.c.vet[id] = { xp: 0, rank: 0, cd: 0, active: 0, used: -999, morale: 100, rout: 0, hitAt: -999 };
  s.c.health[id] = maxHpFor(s, id);
  if (def.isBuilding) setOccupancy(s, id, id);
  if (def.dives) s.c.sub[id] = { up: false, seen: s.players.map(() => 0) };
  if (def.trains) s.c.production[id] = { queue: [], progress: 0, ready: 0, rallyX: -1, rallyY: -1 };
  if (def.attack) s.c.combat[id] = { target: 0, cooldown: 0, amX: -1, amY: -1, passive: false, forced: false, lastShot: -999, shotX: 0, shotY: 0, repath: 0 };
  if (kind === 'worker' || kind === 'fisher') s.c.worker[id] = { task: 'idle', phase: 'toRes', resX: -1, resY: -1, resKind: 0, carryKind: null, carry: 0, work: 0, buildId: 0, stuck: 0 };
  return id;
}

/** Mark (or clear with value 0) a building's footprint in the occupancy grid. */
export function setOccupancy(s: GameState, id: EntityId, value: number): void {
  const p = s.c.position[id];
  const size = KINDS[s.c.kind[id]].size;
  const gate = s.c.kind[id] === 'gate' && value !== 0 ? s.c.owner[id] + 1 : 0;
  for (let y = p.y; y < p.y + size; y++) {
    for (let x = p.x; x < p.x + size; x++) {
      if (!inBounds(s.map, x, y) || (!value && s.map.occupant[idx(s.map, x, y)] !== id)) continue;
      s.map.occupant[idx(s.map, x, y)] = value;
      s.map.gate[idx(s.map, x, y)] = gate;
    }
  }
}

/** Is this unit sheltering inside a building? */
export function isInside(s: GameState, id: EntityId): boolean {
  return s.c.inside[id] !== undefined;
}

/** Units sheltering in a building. */
export function garrisonOf(s: GameState, building: EntityId): EntityId[] {
  const out: EntityId[] = [];
  for (const id of s.entities) if (s.c.inside[id] === building) out.push(id);
  return out;
}

/**
 * Let everyone (or just `units`) out of a building onto free tiles around it. A transport lands
 * its passengers only on the shore right beside it: out at sea they stay aboard.
 */
export function ejectAll(s: GameState, building: EntityId, units: EntityId[] = garrisonOf(s, building)): void {
  if (!units.length) return;
  const p = s.c.position[building];
  const def = KINDS[s.c.kind[building]];
  const size = def.size;
  const owner = s.c.owner[building];
  const cx = def.isBuilding ? p.x + size / 2 : p.x;
  const cy = def.isBuilding ? p.y + size / 2 : p.y;
  const spots = nearestFreeTiles(s.map, cx, cy, units.length, (x, y) => isPassable(s.map, x, y, owner), def.isBuilding ? size + 6 : 2);
  if (!spots.length && !def.isBuilding) return;
  units.forEach((u, k) => {
    delete s.c.inside[u];
    const spot = spots[k % Math.max(1, spots.length)];
    if (spot) s.c.position[u] = { x: spot[0] + 0.5 + ((k / spots.length) | 0) * 0.1, y: spot[1] + 0.5 };
  });
}

export function removeEntity(s: GameState, id: EntityId): void {
  if (!alive(s, id)) return;
  const def = KINDS[s.c.kind[id]];
  if (def.isBuilding) {
    setOccupancy(s, id, 0);
    ejectAll(s, id);
  } else if (def.garrison) {
    // A sunk transport: whoever can reach the shore swims for it, the rest go down with her.
    ejectAll(s, id);
    for (const u of garrisonOf(s, id)) removeEntity(s, u);
  }
  for (const u of s.entities) if (s.c.enter[u] === id) delete s.c.enter[u];
  const comps = s.c as unknown as Record<string, Record<number, unknown>>;
  for (const k of Object.keys(comps)) delete comps[k][id];
  const i = s.entities.indexOf(id);
  if (i >= 0) s.entities.splice(i, 1);
}

/** Population including units still queued in production (so queues respect the cap). */
export function populationWithQueued(s: GameState, player: number): number {
  let n = populationOf(s, player).current;
  for (const id of s.entities) {
    if (s.c.owner[id] !== player) continue;
    const pr = s.c.production[id];
    if (pr) for (const q of pr.queue) if (isUnitItem(q)) n += KINDS[q].pop;
  }
  return n;
}

export function populationOf(s: GameState, player: number): { current: number; max: number } {
  let current = 0;
  let max = 0;
  for (const id of s.entities) {
    if (s.c.owner[id] !== player) continue;
    const def = KINDS[s.c.kind[id]];
    current += def.pop;
    // People keep their homes while the house is being moved.
    if (s.c.construction[id] === undefined || s.c.moving[id]) max += def.popCap + (s.c.kind[id] === 'house' ? studyAdd(s.players[player], 'homes') : 0);
  }
  return { current, max: Math.min(max, 200) };
}

export interface GameOptions {
  /** Which players the computer controls (default: player 1). */
  ai?: boolean[];
  /** Faction ids per player (default: picked from the seed). */
  factions?: string[];
  /** AI difficulty, index into DIFFICULTIES (default Normal). */
  difficulty?: number;
  /** 'training': the guided first mission. Player 1 is a passive raider camp (an outpost and a small band), player 0 starts richer. */
  scenario?: 'training';
  /** MapTypeDef id (default: greenvale). */
  mapType?: string;
  /** Waystones, caches, decrees and a stronger start (skirmishes). */
  frontier?: boolean;
  /** Which part of the game is played: sets the era it starts in and the last one it reaches (default: all eras). */
  part?: PartId;
  /** Climates painted round the starts (story maps). */
  homelands?: Homeland[];
}

export function createGame(seed: number, size = 64, opts: GameOptions = {}): GameState {
  const ai = opts.ai ?? [false, true];
  // A game that names no factions (tests, tools) draws from the first four, or from the powers in Part Two.
  const pool = opts.part === 2 ? POWERS : ORIGINALS;
  const i0 = seed % pool.length;
  const i1 = (seed + 1 + (seed >> 3)) % pool.length;
  const factions = opts.factions ?? [pool[i0].id, pool[i1 === i0 ? (i0 + 1) % pool.length : i1].id];
  const starts = startSpots(size);
  const s: GameState = {
    tick: 0,
    seed,
    rng: createRng(seed),
    map: generateMap(size, size, seed, starts, opts.mapType, opts.homelands),
    players: [
      { id: 0, name: 'Azure Banner', color: '#2f6fd6', resources: { wood: 200, food: 200, gold: 100, stone: 200 }, era: 0, ai: ai[0], defeated: false, faction: factions[0], tech: {}, decrees: [], prices: { wood: 1, food: 1, gold: 1, stone: 1 } },
      { id: 1, name: 'Crimson Banner', color: '#c8312b', resources: { wood: 200, food: 200, gold: 100, stone: 200 }, era: 0, ai: ai[1], defeated: false, faction: factions[1], tech: {}, decrees: [], prices: { wood: 1, food: 1, gold: 1, stone: 1 } },
    ],
    nextId: 1,
    entities: [],
    c: { kind: {}, owner: {}, position: {}, health: {}, mover: {}, worker: {}, production: {}, construction: {}, moving: {}, combat: {}, vet: {}, level: {}, inside: {}, enter: {}, dug: {}, recall: {}, flight: {}, survey: {}, guard: {}, fell: {}, mend: {}, sub: {}, base: {}, berth: {}, runway: {} },
    fog: [new Uint8Array(size * size), new Uint8Array(size * size)],
    ai: {},
    winner: -1,
    strikes: [],
    blasts: [],
    scans: [],
    shots: [],
    missiles: [],
    messages: [],
  };
  if (opts.part) {
    s.part = opts.part;
    for (const p of s.players) p.era = firstEra(s);
  }
  s.players.forEach((p) => {
    const level = Math.max(0, Math.min(DIFFICULTIES.length - 1, opts.difficulty ?? DEFAULT_DIFFICULTY));
    if (p.ai) s.ai[p.id] = { waves: 0, nextAttack: difficulty(level).firstAttack, thinkCount: 0, lastGrumble: -1e9, greeted: false, level, waveX: -1, waveY: -1, walled: false, bell: false, bellAt: -1e9,
      intel: {}, foePower: 0, scout: 0, nextScout: difficulty(level).scoutEvery ? 90 * SIM_HZ : -1, wave: [], wavePower: 0, musterAt: -1, raiders: [], nextRaid: difficulty(level).raidEvery ? difficulty(level).firstAttack : -1, homeThreat: 0,
      nextFleet: difficulty(level).firstAttack, party: [], nextParty: difficulty(level).firstParty,
      airRaid: [], airTarget: 0, nextAirRaid: 0 };
  });
  if (opts.scenario === 'training') {
    s.players[0].resources = { wood: 500, food: 700, gold: 150, stone: 200 };
    s.players[1].ai = false;
    s.players[1].name = 'Raider Camp';
    delete s.ai[1];
  }
  starts.forEach((st, p) => {
    if (opts.scenario === 'training' && p === 1) {
      // The raiders: an outpost and a small band camped beside it.
      spawn(s, 'house', p, st.x, st.y);
      spawn(s, 'melee', p, st.x - 1.5, st.y + 0.5);
      spawn(s, 'melee', p, st.x + 0.5, st.y - 1.5);
      spawn(s, 'ranged', p, st.x - 1.5, st.y - 1.5);
      return;
    }
    spawn(s, 'capital', p, st.x - 1, st.y - 1);
    spawn(s, 'worker', p, st.x + 2.5, st.y + 0.5);
    spawn(s, 'worker', p, st.x + 0.5, st.y + 2.5);
    spawn(s, 'worker', p, st.x + 2.5, st.y + 2.5);
    if (opts.frontier) {
      // A quicker start: two more pairs of hands, a soldier to go exploring with, and a house for them.
      const lot = [[-3, 0], [0, -3], [-3, -3], [3, -2], [-2, 3]].find(([dx, dy]) => canPlace(s, 'house', st.x + dx, st.y + dy));
      if (lot) spawn(s, 'house', p, st.x + lot[0], st.y + lot[1]);
      spawn(s, 'worker', p, st.x + 1.5, st.y + 2.5);
      spawn(s, 'worker', p, st.x + 2.5, st.y + 1.5);
      spawn(s, 'melee', p, st.x + 3.5, st.y + 3.5);
    }
    if (firstEra(s) > 0) layTown(s, p, st);
  });
  if (opts.frontier) layFrontier(s, starts);
  revealAll(s);
  return s;
}

const TYPED: Record<string, { from(a: number[]): ArrayBufferView }> = {
  Uint8Array,
  Uint16Array,
  Int32Array,
  Float32Array,
};

/** A map layer as runs of equal values, "value*length" or just "value": mostly long runs, so a fraction of the size. */
function runs(a: ArrayLike<number>): string {
  const out: string[] = [`${a.length}`];
  for (let i = 0; i < a.length; ) {
    let j = i + 1;
    while (j < a.length && a[j] === a[i]) j++;
    out.push(j - i > 1 ? `${a[i]}*${j - i}` : `${a[i]}`);
    i = j;
  }
  return out.join(' ');
}

function unruns(layer: (typeof TYPED)[string], text: string): ArrayBufferView {
  const parts = text.split(' ');
  const out = new Array<number>(Number(parts[0]));
  let at = 0;
  for (let k = 1; k < parts.length; k++) {
    const [v, n] = parts[k].split('*');
    if (n) out.fill(Number(v), at, at + Number(n));
    else out[at] = Number(v);
    at += n ? Number(n) : 1;
  }
  return layer.from(out);
}

/** Round-trip safe serialization (typed arrays as runs; `deserialize` also reads the plain lists of older saves). */
export function serialize(s: GameState): string {
  return JSON.stringify(s, (_k, v) => (ArrayBuffer.isView(v) ? { __ta: v.constructor.name, r: runs(v as Uint8Array) } : v));
}

export function deserialize(json: string): GameState {
  return JSON.parse(json, (_k, v) => {
    if (v && typeof v === 'object' && '__ta' in v) return 'r' in v ? unruns(TYPED[v.__ta], v.r) : TYPED[v.__ta].from(v.d);
    return v;
  });
}

/** How far an entity sees, in tiles from its edge: better optics help drones and their station. */
/** How much further (tiles) a submarine sees on the surface than through its periscope. */
export const SURFACE_SIGHT = 3;

export function sightOf(s: GameState, id: EntityId): number {
  const kind = s.c.kind[id];
  return defOf(s, id).sight + (s.c.sub[id]?.up ? SURFACE_SIGHT : 0) + (kind === 'drone' || kind === 'satstation' ? studyAdd(s.players[s.c.owner[id]], 'optics') : 0);
}

/** Radius a player's satellite scans uncover, in tiles. */
export function scanRadius(s: GameState, player: number): number {
  return SCAN.radius + studyAdd(s.players[player], 'widebeam');
}

/** Mark what each player can currently see (used at start; fogSystem keeps it updated). */
export function revealAll(s: GameState): void {
  const m = s.map;
  const light = (f: Uint8Array, cx: number, cy: number, r: number) => {
    const r2 = r * r;
    for (let y = Math.max(0, Math.floor(cy - r)); y <= Math.min(m.height - 1, Math.ceil(cy + r)); y++) {
      for (let x = Math.max(0, Math.floor(cx - r)); x <= Math.min(m.width - 1, Math.ceil(cx + r)); x++) {
        const dx = x + 0.5 - cx;
        const dy = y + 0.5 - cy;
        if (dx * dx + dy * dy <= r2) f[y * m.width + x] = 2;
      }
    }
  };
  for (const f of s.fog) for (let i = 0; i < f.length; i++) if (f[i] === 2) f[i] = 1;
  for (const id of s.entities) {
    const f = s.fog[s.c.owner[id]];
    if (!f) continue;
    const def = defOf(s, id);
    const p = s.c.position[id];
    const cx = p.x + (def.isBuilding ? def.size / 2 : 0);
    const cy = p.y + (def.isBuilding ? def.size / 2 : 0);
    light(f, cx, cy, sightOf(s, id) + (def.isBuilding ? def.size / 2 : 0));
  }
  // A held waystone keeps watch over its surroundings.
  for (const w of s.frontier?.stones ?? []) if (s.fog[w.owner]) light(s.fog[w.owner], w.x, w.y, WAYSTONE_SIGHT);
  for (const k of s.scans) if (s.fog[k.player]) light(s.fog[k.player], k.x, k.y, scanRadius(s, k.player));
}
