import { KINDS, type EntityKind, type Fires } from '../entities/types';
import type { ShotStyle } from './effects';

/** A nation's own weapon, as drawn; in the Nuclear Era some turn to light. */
function ownStyle(fires: Fires, era: number): ShotStyle {
  switch (fires) {
    case 'bolt': return era >= 7 ? 'beam' : 'bolt';
    case 'flame': return era >= 7 ? 'plasma' : 'flame';
    case 'bullet':
    case 'organ': return era >= 7 ? 'beam' : 'bullet';
    default: return fires;
  }
}

/** What a shot looks like, from the shooter's kind and era (`fires`: its nation's own weapon). Shared by the 3D and pixel renderers. */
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

/** Ticks a shot is in the air. */
export function shotTicks(kind: EntityKind, era: number, fires?: Fires): number {
  if (fires) return { bolt: era >= 7 ? 3 : 7, flame: 7, sunbeam: 16, greatshot: 13, firepot: 13, bullet: 3, organ: 4, rocket: 14 }[fires];
  if (kind === 'siege' || kind === 'bombard') return 12;
  if (kind === 'firetower' || kind === 'capital') return 6;
  if (kind === 'bomber') return 10;
  if (shotStyle(kind, era) === 'rocket' && (KINDS[kind].salvo || KINDS[kind].missile)) return 14;
  if (kind === 'flak' || kind === 'flaktrack') return era === 6 ? 7 : era >= 7 ? 3 : 4;
  if (kind === 'castle') return era >= 7 ? 3 : 8;
  return era >= 4 ? 3 : 6;
}
