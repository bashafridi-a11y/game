import { type EntityKind, type Fires } from './types';

/**
 * Ballistics: what each weapon shoots, how fast it flies and whether it can be
 * dodged. The sim (systems/shots.ts) uses it to decide when and where a shot
 * lands; both renderers draw the same shots from it.
 */
export type ShotStyle = 'arrow' | 'stone' | 'bullet' | 'shell' | 'rocket' | 'heal' | 'beam' | 'flame' | 'plasma' | 'bomb' | 'flak' | 'bolt' | 'sunbeam' | 'greatshot' | 'firepot';

/** A nation's own weapon; in the Nuclear Era some turn to light. */
function ownStyle(fires: Fires, era: number): ShotStyle {
  switch (fires) {
    case 'bolt': return era >= 7 ? 'beam' : 'bolt';
    case 'flame': return era >= 7 ? 'plasma' : 'flame';
    case 'bullet':
    case 'organ': return era >= 7 ? 'beam' : 'bullet';
    default: return fires;
  }
}

/** What a shot is, from the shooter's kind and era (`fires`: its nation's own weapon). */
export function shotStyle(kind: EntityKind, era: number, fires?: Fires): ShotStyle {
  if (fires) return ownStyle(fires, era);
  switch (kind) {
    case 'healer': return 'heal';
    case 'siege':
    case 'siegeship':
    case 'bombard': return era <= 3 ? 'stone' : era >= 6 ? 'rocket' : 'shell';
    case 'castle': return era <= 3 ? 'arrow' : era >= 7 ? 'beam' : era === 6 ? 'rocket' : 'shell';
    case 'firetower': return era >= 7 ? 'plasma' : 'flame';
    case 'destroyer':
    case 'warship': return era <= 3 ? 'arrow' : 'shell';
    case 'tank': return era >= 7 ? 'beam' : 'shell';
    case 'bomber': return 'bomb';
    case 'salvotruck':
    case 'missiletruck':
    case 'rocketpost':
    case 'rockettower':
    case 'missilesite': return 'rocket';
    case 'flak':
    case 'flaktrack': return era <= 5 ? 'flak' : era === 6 ? 'rocket' : 'beam';
    case 'aircraft':
    case 'fighter': return era >= 7 ? 'beam' : 'bullet';
    case 'capital': return 'arrow';
    case 'ranged':
      if (era === 0) return 'stone';
      if (era === 6) return 'rocket';
  }
  return era >= 4 ? (era >= 7 ? 'beam' : 'bullet') : 'arrow';
}

interface Flight {
  /** Tiles per second. */
  speed?: number;
  /** Fixed time in the air, whatever the distance. */
  ticks?: number;
  /** How high it climbs per tile flown. */
  arc: number;
}

/** Slow, heavy things climb high and take their time; bullets fly flat and fast. */
const FLIGHT: Record<ShotStyle, Flight> = {
  arrow: { speed: 18, arc: 0.13 },
  bolt: { speed: 22, arc: 0.03 },
  stone: { speed: 13, arc: 0.12 },
  bullet: { speed: 42, arc: 0 },
  flak: { speed: 36, arc: 0 },
  shell: { speed: 26, arc: 0.06 },
  greatshot: { speed: 14, arc: 0.14 },
  firepot: { speed: 9.5, arc: 0.26 },
  rocket: { speed: 17, arc: 0.06 },
  flame: { speed: 10, arc: 0 },
  plasma: { speed: 14, arc: 0 },
  bomb: { ticks: 10, arc: 0 },
  // Light arrives at once; these are the ticks it is seen for.
  beam: { ticks: 4, arc: 0 },
  sunbeam: { ticks: 16, arc: 0 },
  heal: { ticks: 6, arc: 0 },
};
/** Stones and shells thrown by siege engines, and by the ships and towers that carry them. */
const HEAVY: Partial<Record<ShotStyle, Flight>> = {
  stone: { speed: 9.5, arc: 0.25 },
  shell: { speed: 14, arc: 0.18 },
};

/** Is this a big gun or engine that throws its shot over a high arc? */
function heavy(kind: EntityKind): boolean {
  return kind === 'siege' || kind === 'signature' || kind === 'siegeship' || kind === 'bombard';
}

function flightOf(style: ShotStyle, kind: EntityKind): Flight {
  return (heavy(kind) && HEAVY[style]) || FLIGHT[style];
}

/** Ticks a shot is in the air (for light: ticks it is seen) over a distance in tiles. */
export function flightTicks(style: ShotStyle, kind: EntityKind, dist: number): number {
  const f = flightOf(style, kind);
  return f.ticks ?? Math.max(2, Math.round((dist / f.speed!) * 20));
}

/** Top of the arc above the straight line, in tiles. */
export function arcHeight(style: ShotStyle, kind: EntityKind, dist: number): number {
  return flightOf(style, kind).arc * dist;
}

/** Light: it strikes the moment it is fired. */
export function instant(style: ShotStyle): boolean {
  return style === 'beam' || style === 'sunbeam';
}

/**
 * Thrown at a spot, not at a man: heavy stones, shells, fire pots and bombs come
 * down where they were aimed, and a target that has moved on is missed. All other
 * shots follow their target.
 */
export function lobbed(style: ShotStyle, kind: EntityKind): boolean {
  return style === 'bomb' || style === 'firepot' || style === 'greatshot' || (heavy(kind) && (style === 'stone' || style === 'shell'));
}

/** A lobbed shot hits its target, or else whoever stands nearest, within this many tiles of where it lands. */
export const HIT_RADIUS = 0.75;
/** An aimed shot whose target has just fallen flies on into the nearest enemy this close. */
export const STRAY_RADIUS = 1.4;

/**
 * How well a gunner leads a moving target, by rank (towers: by Ballistics level):
 * the share of the way it will have walked by the time the shot comes down.
 */
export const LEAD = [0.3, 0.6, 0.85, 1];
