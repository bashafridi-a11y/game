import { ResourceKind } from './map';
import type { ResourceName } from './state';

export const RESOURCE_NAME: Partial<Record<ResourceKind, ResourceName>> = {
  [ResourceKind.Tree]: 'wood',
  [ResourceKind.Berries]: 'food',
  [ResourceKind.Gold]: 'gold',
  [ResourceKind.Stone]: 'stone',
};

/** Units of resource gathered per second by one worker. */
export const GATHER_RATE: Record<ResourceName, number> = { wood: 0.6, food: 0.75, gold: 0.45, stone: 0.45 };
export const CARRY_CAP = 10;
