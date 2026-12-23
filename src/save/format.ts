import { createGame, deserialize, serialize, type GameState } from '../engine/state';
import { buildableTerrain, inBounds } from '../engine/map';
import { ERAS } from '../entities/eras';
import { FACTIONS } from '../entities/factions';
import { KINDS } from '../entities/types';

/**
 * Save file format. Pure data and functions (no DOM, no storage) so it can be
 * unit tested in node. A save holds the whole serialized GameState plus a little
 * metadata for the Save/Load screen, and optional UI extras (camera, control
 * groups) that other modules register in `extras.ts`.
 */

/** Bump when the save layout changes; add a step to `MIGRATIONS` for the old one. */
export const SAVE_VERSION = 1;
export const SAVE_MAGIC = 'epochs-save';

export type SaveKind = 'manual' | 'quick' | 'auto';

export interface SaveMeta {
  /** Storage key (file name without extension). */
  slot: string;
  /** Name shown in the list. */
  name: string;
  kind: SaveKind;
  /** ISO time the save was written (wall clock, UI only). */
  savedAt: string;
  version: number;
  tick: number;
  seed: number;
  era: number;
  eraName: string;
  faction: string;
  factionName: string;
  /** Small JPEG data URL of the view when saved ('' if none). */
  thumb: string;
}

export interface SaveFile {
  magic: typeof SAVE_MAGIC;
  version: number;
  meta: SaveMeta;
  /** `serialize(state)`. */
  state: string;
  /** UI state from registered providers (camera, control groups, ...). */
  extras: Record<string, unknown>;
}

export interface SaveInfo {
  name: string;
  kind: SaveKind;
  player: number;
  thumb?: string;
  now?: Date;
}

/** Storage keys: letters, digits, dash and underscore only (they become file names). */
export function slotKey(name: string): string {
  const k = name.trim().toLowerCase().replace(/[^a-z0-9_-]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 48);
  return k || 'save';
}

export function makeSave(s: GameState, info: SaveInfo, extras: Record<string, unknown> = {}, slot = slotKey(info.name)): SaveFile {
  const pl = s.players[info.player] ?? s.players[0];
  const meta: SaveMeta = {
    slot,
    name: info.name,
    kind: info.kind,
    savedAt: (info.now ?? new Date()).toISOString(),
    version: SAVE_VERSION,
    tick: s.tick,
    seed: s.seed,
    era: pl.era,
    eraName: ERAS[pl.era]?.name ?? `Era ${pl.era + 1}`,
    faction: pl.faction,
    factionName: FACTIONS.find((f) => f.id === pl.faction)?.name ?? pl.faction,
    thumb: info.thumb ?? '',
  };
  return { magic: SAVE_MAGIC, version: SAVE_VERSION, meta, state: serialize(s), extras };
}

export class SaveError extends Error {}

type Raw = Record<string, unknown>;
/** Upgrade steps: MIGRATIONS[v] turns a version-v save file into version v+1. */
const MIGRATIONS: Record<number, (f: Raw) => Raw> = {
  // 1: (f) => ({ ...f, version: 2, ... }),
};

/**
 * Parse a save, upgrading old versions. Throws SaveError with a readable
 * message for files that are not saves, are corrupt, or come from a newer build.
 */
export function parseSave(text: string): { file: SaveFile; state: GameState } {
  let raw: Raw;
  try {
    raw = JSON.parse(text) as Raw;
  } catch {
    throw new SaveError('This save file is damaged and cannot be read.');
  }
  if (!raw || raw.magic !== SAVE_MAGIC || typeof raw.state !== 'string') throw new SaveError('This is not an Epochs save.');
  let v = typeof raw.version === 'number' ? raw.version : 0;
  if (v > SAVE_VERSION) throw new SaveError('This save was made by a newer version of Epochs. Update the game to load it.');
  while (v < SAVE_VERSION) {
    const step = MIGRATIONS[v];
    raw = step ? step(raw) : { ...raw, version: v + 1 };
    v++;
  }
  const file = raw as unknown as SaveFile;
  file.extras ??= {};
  let state: GameState;
  try {
    state = deserialize(file.state);
  } catch {
    throw new SaveError('This save file is damaged and cannot be read.');
  }
  return { file, state: normalizeState(state) };
}

/**
 * Fill fields an older build did not save, using a fresh game of the same seed
 * and map size as the template. New sim state added by later features (any
 * top-level key, component table, player or AI field) gets its default, so old
 * saves keep loading as the game grows.
 */
export function normalizeState(s: GameState): GameState {
  if (!s || !s.map || !Array.isArray(s.players) || !Array.isArray(s.entities) || !s.c) throw new SaveError('This save file is damaged and cannot be read.');
  const tpl = createGame(s.seed ?? 1, s.map.width, { ai: s.players.map((p) => !!p.ai), factions: s.players.map((p) => p.faction) });
  const sr = s as unknown as Raw;
  for (const [k, v] of Object.entries(tpl)) {
    if (sr[k] === undefined) sr[k] = k === 'c' || k === 'ai' ? {} : structuredClone(v);
  }
  // Map layers added later (elevation, biome, gates): older maps were flat temperate land.
  const mr = s.map as unknown as Raw;
  const n = s.map.width * s.map.height;
  for (const [k, v] of Object.entries(tpl.map as unknown as Raw)) {
    if (mr[k] !== undefined) continue;
    mr[k] = ArrayBuffer.isView(v) ? new (v.constructor as new (n: number) => ArrayBufferView)(n) : k === 'type' ? 'greenvale' : structuredClone(v);
  }
  const comps = s.c as unknown as Raw;
  if (comps.berth === undefined) growAirports(s);
  for (const k of Object.keys(tpl.c)) comps[k] ??= {};
  s.players.forEach((p, i) => fillMissing(p as unknown as Raw, (tpl.players[i] ?? tpl.players[0]) as unknown as Raw));
  const aiTpl = Object.values(tpl.ai)[0] as unknown as Raw | undefined;
  if (aiTpl) for (const a of Object.values(s.ai)) fillMissing(a as unknown as Raw, aiTpl);
  // Per-entity records gain fields too: fill them from a template entity of the same kind.
  for (const comp of Object.keys(tpl.c)) {
    const proto = Object.values((tpl.c as unknown as Record<string, Raw>)[comp])[0];
    if (!proto || typeof proto !== 'object') continue;
    for (const rec of Object.values(comps[comp] as Raw)) if (rec && typeof rec === 'object' && !Array.isArray(rec)) fillMissing(rec as Raw, proto as Raw);
  }
  // Buildings that gained a queue since (towers, now that they can be upgraded).
  for (const id of s.entities) {
    if (KINDS[s.c.kind[id]]?.trains && !s.c.production[id]) s.c.production[id] = { queue: [], progress: 0, ready: 0, rallyX: -1, rallyY: -1 };
  }
  return s;
}

/** Airfields used to be 3 tiles wide: put the larger airport where it fits round the old one. */
function growAirports(s: GameState): void {
  const { width, occupant, resource, elev, terrain } = s.map;
  for (const id of s.entities) {
    if (s.c.kind[id] !== 'airfield') continue;
    const p = s.c.position[id];
    const tiles = (x: number, y: number) => Array.from({ length: 25 }, (_, k) => [x + (k % 5), y + Math.floor(k / 5)]).filter(([tx, ty]) => inBounds(s.map, tx, ty)).map(([tx, ty]) => ty * width + tx);
    const level = elev[p.y * width + p.x];
    const good = (x: number, y: number) => tiles(x, y).filter((i) => (occupant[i] === 0 || occupant[i] === id) && resource[i] === 0 && elev[i] === level && buildableTerrain(terrain[i])).length;
    let best = [p.x, p.y];
    for (const y of [p.y - 1, p.y - 2, p.y]) for (const x of [p.x - 1, p.x - 2, p.x]) if (good(x, y) > good(best[0], best[1])) best = [x, y];
    p.x = best[0];
    p.y = best[1];
    // Where neighbours stand too close they keep their ground.
    for (const i of tiles(p.x, p.y)) if (occupant[i] === 0) occupant[i] = id;
  }
}

function fillMissing(target: Raw, tpl: Raw): void {
  for (const [k, v] of Object.entries(tpl)) if (target[k] === undefined) target[k] = structuredClone(v);
}

/**
 * Make `target` become `src` in place, so every module holding the GameState
 * reference (HUD, selection, minimap, renderer) sees the loaded game.
 */
export function replaceState(target: GameState, src: GameState): void {
  const t = target as unknown as Raw;
  for (const k of Object.keys(t)) if (!(k in src)) delete t[k];
  Object.assign(target, src);
}
