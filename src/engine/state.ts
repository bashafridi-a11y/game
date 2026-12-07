import type { EntityKind } from '../entities/types';
import { createRng, type RngState } from './rng';
import { generateMap, type StartSpot, type TileMap } from './map';
import { KINDS } from '../entities/types';

/**
 * Centralised, serializable game state. Plain data only: no classes, no
 * functions, no DOM or render objects. Entities use a struct-of-maps ECS:
 * an entity is an integer id; each component lives in its own record.
 */
export type EntityId = number;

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
}

export interface Components {
  kind: Record<EntityId, EntityKind>;
  owner: Record<EntityId, number>;
  position: Record<EntityId, Position>;
  health: Record<EntityId, number>;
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
}

export const SIM_HZ = 20;
export const SIM_DT_MS = 1000 / SIM_HZ;

export function spawn(s: GameState, kind: EntityKind, owner: number, x: number, y: number): EntityId {
  const id = s.nextId++;
  s.entities.push(id);
  s.c.kind[id] = kind;
  s.c.owner[id] = owner;
  s.c.position[id] = { x, y };
  s.c.health[id] = KINDS[kind].maxHp;
  return id;
}

export function populationOf(s: GameState, player: number): { current: number; max: number } {
  let current = 0;
  let max = 0;
  for (const id of s.entities) {
    if (s.c.owner[id] !== player) continue;
    const def = KINDS[s.c.kind[id]];
    current += def.pop;
    max += def.popCap;
  }
  return { current, max: Math.min(max, 200) };
}

export function createGame(seed: number, size = 64): GameState {
  const starts: StartSpot[] = [
    { x: 14, y: 14 },
    { x: size - 15, y: size - 15 },
  ];
  const s: GameState = {
    tick: 0,
    seed,
    rng: createRng(seed),
    map: generateMap(size, size, seed, starts),
    players: [
      { id: 0, name: 'Azure Banner', color: '#2f6fd6', resources: { wood: 200, food: 200, gold: 100, stone: 200 }, era: 0 },
      { id: 1, name: 'Crimson Banner', color: '#c8312b', resources: { wood: 200, food: 200, gold: 100, stone: 200 }, era: 0 },
    ],
    nextId: 1,
    entities: [],
    c: { kind: {}, owner: {}, position: {}, health: {} },
  };
  starts.forEach((st, p) => {
    spawn(s, 'capital', p, st.x - 1, st.y - 1);
    spawn(s, 'worker', p, st.x + 2.5, st.y + 0.5);
    spawn(s, 'worker', p, st.x + 0.5, st.y + 2.5);
    spawn(s, 'worker', p, st.x + 2.5, st.y + 2.5);
  });
  return s;
}

/** Round-trip safe serialization (typed arrays encoded as plain arrays). */
export function serialize(s: GameState): string {
  return JSON.stringify(s, (_k, v) => (ArrayBuffer.isView(v) ? { __ta: v.constructor.name, d: Array.from(v as Uint8Array) } : v));
}

export function deserialize(json: string): GameState {
  return JSON.parse(json, (_k, v) => {
    if (v && typeof v === 'object' && '__ta' in v) {
      return v.__ta === 'Uint16Array' ? Uint16Array.from(v.d) : Uint8Array.from(v.d);
    }
    return v;
  });
}
