import { ResourceKind } from './map';
import type { ResourceName } from './state';

export const RESOURCE_NAME: Partial<Record<ResourceKind, ResourceName>> = {
  [ResourceKind.Tree]: 'wood',
  [ResourceKind.Berries]: 'food',
  [ResourceKind.Gold]: 'gold',
  [ResourceKind.Stone]: 'stone',
  [ResourceKind.Crop]: 'food',
  [ResourceKind.Fish]: 'food',
};

/** Units of resource gathered per second by one worker. */
export const GATHER_RATE: Record<ResourceName, number> = { wood: 0.85, food: 0.95, gold: 0.65, stone: 0.65 };
export const CARRY_CAP = 10;
/** Loads unloaded at the yard of their own trade (lumber yard, quarry) count for this much more. */
export const YARD_BONUS = 1.1;
/** Fishing boats carry a bigger catch per trip (the dock is often far). */
export const FISH_CARRY = 15;
