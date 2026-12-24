import { KINDS } from '../entities/types';
import { alive, garrisonOf, type EntityId, type GameState } from '../engine/state';
import { kill } from './combat';
import { storyNeeds } from './mission';

/** Whether a player can kill this one: any unit of their own out on the map, except those the chapter is lost without. */
export function canPutDown(s: GameState, id: EntityId, player: number): boolean {
  if (!alive(s, id) || s.c.owner[id] !== player || KINDS[s.c.kind[id]].isBuilding || s.c.inside[id] !== undefined) return false;
  // Nor a ship with one of them aboard.
  return ![id, ...garrisonOf(s, id)].some((u) => storyNeeds(s, u));
}

/** The player gives up some of their own units: they die at once, for no refund, and nobody loses heart or learns from it. */
export function putDown(s: GameState, ids: EntityId[], player: number): void {
  for (const id of ids) if (canPutDown(s, id, player)) kill(s, id);
}
