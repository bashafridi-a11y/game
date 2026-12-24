import type { ShotStyle } from '../entities/ballistics';
import type { EntityKind } from '../entities/types';

/**
 * How each shot is drawn in flight. Pure data and helpers (no three.js), so it
 * is unit tested. The streak behind a shot follows its path exactly, whatever
 * the frame rate.
 */
export interface Trail {
  /** Length in tiles, and width at the head in tiles. */
  len: number;
  width: number;
  color: string;
  /** 1 = light, 0 = dust and air. */
  glow: number;
  /** Strength at the head. */
  alpha: number;
  /** Pieces it is drawn in: more for shots that curve. */
  parts: number;
}

export interface ShotLook {
  trail?: Trail;
  /** Pitch and flame on it: it burns as it flies and where it lands. */
  burning: boolean;
  /** Thrown or fired by an engine or big gun. */
  big: boolean;
}

const AIR = '#fff6dc';
const TRAILS: Partial<Record<ShotStyle, Trail>> = {
  arrow: { len: 1.7, width: 0.075, color: AIR, glow: 0.15, alpha: 0.75, parts: 4 },
  bolt: { len: 2.4, width: 0.13, color: AIR, glow: 0.2, alpha: 0.8, parts: 3 },
  stone: { len: 1, width: 0.09, color: '#e6dcc4', glow: 0, alpha: 0.5, parts: 3 },
  bullet: { len: 2.1, width: 0.11, color: '#ffb52e', glow: 1, alpha: 1, parts: 1 },
  flak: { len: 1.8, width: 0.13, color: '#ff8a2a', glow: 1, alpha: 1, parts: 1 },
  shell: { len: 2.2, width: 0.17, color: '#ff8b2c', glow: 0.9, alpha: 0.95, parts: 4 },
  greatshot: { len: 2.6, width: 0.3, color: '#ff7a26', glow: 0.75, alpha: 0.85, parts: 6 },
  rocket: { len: 1.5, width: 0.22, color: '#ff7a1e', glow: 1, alpha: 1, parts: 4 },
  firepot: { len: 1.6, width: 0.26, color: '#ff6a18', glow: 0.9, alpha: 0.9, parts: 6 },
  bomb: { len: 0.9, width: 0.12, color: AIR, glow: 0.1, alpha: 0.45, parts: 3 },
};
const BOULDER: Trail = { len: 2.4, width: 0.3, color: '#d9cdb0', glow: 0, alpha: 0.5, parts: 6 };
const BURNING_BOULDER: Trail = { len: 2.6, width: 0.36, color: '#ff6f1a', glow: 0.9, alpha: 0.95, parts: 6 };
const BURNING_ARROW: Trail = { len: 1.9, width: 0.12, color: '#ff7a1e', glow: 0.95, alpha: 0.95, parts: 4 };

const ENGINES: ReadonlySet<EntityKind> = new Set<EntityKind>(['siege', 'signature', 'siegeship', 'bombard']);

/** The Medieval Era: engines throw burning pitch, and castles shoot fire arrows. */
const PITCH_ERA = 3;

export function shotLook(style: ShotStyle, kind: EntityKind, era: number): ShotLook {
  const big = ENGINES.has(kind);
  const burning = style === 'firepot' || (era === PITCH_ERA && ((style === 'stone' && big) || (style === 'arrow' && kind === 'castle')));
  let trail = TRAILS[style];
  if (style === 'stone' && big) trail = burning ? BURNING_BOULDER : BOULDER;
  else if (style === 'arrow' && burning) trail = BURNING_ARROW;
  return { trail, burning, big };
}

/**
 * How many puffs to leave between two moments of a flight (0..1) of `dist` tiles,
 * one every `gap` tiles: the same trail at any frame rate, and none while paused.
 */
export function puffsBetween(t0: number, t1: number, dist: number, gap: number): number {
  return Math.max(0, Math.floor((t1 * dist) / gap) - Math.floor((t0 * dist) / gap));
}
