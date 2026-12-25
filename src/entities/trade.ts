import type { ResourceName } from '../engine/state';

/**
 * The market and the mint. At a market any resource can be swapped for any
 * other: the more of one a player sells the less it brings, the more they buy
 * the dearer it gets, and both drift back with time. A mint strikes coins at an
 * even pace, faster with every level it is raised to. Data only; the rules are
 * in systems/trade.ts.
 */
export const TRADE_GOODS: ResourceName[] = ['food', 'wood', 'gold', 'stone'];

/** What each resource is worth before anyone trades: gold and stone take longer to dig than wood to cut. */
export const WORTH: Record<ResourceName, number> = { food: 1, wood: 1, gold: 1.3, stone: 1.3 };

export const MARKET = {
  /** The usual swap, and the amount `slip` is measured by. */
  lot: 100,
  /** A swap is worked out in steps this small, the price moving a little with each. */
  step: 10,
  /** What the player may trade at once (in goods given). */
  amounts: [100, 500],
  /** The traders' share of every swap. The `bargaining` study lowers it. */
  fee: 0.3,
  /** Every 100 sold lowers the price of what was given, and every 100 bought raises that of what comes back, by this share. */
  slip: 0.04,
  /** Prices never leave this band (share of the usual price). */
  min: 0.3,
  max: 3,
  /** Seconds in which a moved price comes back about two thirds of the way. */
  settle: 120,
};

export const MINT = {
  /** Gold a minute at level I, II and III. */
  perMinute: [30, 60, 100],
};

/** Gold a minute from a mint of this level. */
export function mintRate(level: number): number {
  return MINT.perMinute[Math.min(level, MINT.perMinute.length) - 1];
}
