import { SIM_DT, type EntityId, type GameState, type ResourceName } from '../engine/state';
import { levelOf } from '../engine/stats';
import { studyAdd } from '../entities/studies';
import { MARKET, TRADE_GOODS, WORTH, mintRate } from '../entities/trade';

type Prices = Record<ResourceName, number>;

/** Is this a finished market of this player? */
export function isMarket(s: GameState, id: EntityId, player: number): boolean {
  return s.c.kind[id] === 'market' && s.c.owner[id] === player && s.c.construction[id] === undefined;
}

/** The share of every swap the traders keep. */
export function marketFee(s: GameState, player: number): number {
  return Math.max(0, MARKET.fee - studyAdd(s.players[player], 'bargaining'));
}

/**
 * Sell `amount` against these prices and return what comes back. Both prices move
 * with the amounts that change hands, so buying something back undoes what selling
 * it did, and going there and back again only ever costs the fee.
 */
function swap(prices: Prices, fee: number, give: ResourceName, get: ResourceName, amount: number): number {
  let out = 0;
  for (let left = amount; left > 0; left -= MARKET.step) {
    const n = (MARKET.step * WORTH[give] * prices[give] * (1 - fee)) / (WORTH[get] * prices[get]);
    out += n;
    prices[give] = Math.max(MARKET.min, prices[give] / (1 + (MARKET.slip * MARKET.step) / MARKET.lot));
    prices[get] = Math.min(MARKET.max, prices[get] * (1 + (MARKET.slip * n) / MARKET.lot));
  }
  return Math.floor(out);
}

/** What `amount` of one resource would bring in another right now. */
export function tradeYield(s: GameState, player: number, give: ResourceName, get: ResourceName, amount: number): number {
  return give === get ? 0 : swap({ ...s.players[player].prices }, marketFee(s, player), give, get, amount);
}

/** Swap resources at a market. False when it can't be done. */
export function trade(s: GameState, player: number, market: EntityId, give: ResourceName, get: ResourceName, amount: number): boolean {
  const pl = s.players[player];
  if (!isMarket(s, market, player) || give === get || !TRADE_GOODS.includes(give) || !TRADE_GOODS.includes(get)) return false;
  if (!MARKET.amounts.includes(amount) || pl.resources[give] < amount) return false;
  pl.resources[give] -= amount;
  pl.resources[get] += swap(pl.prices, marketFee(s, player), give, get, amount);
  return true;
}

/** Gold a minute from all of a player's mints. */
export function mintIncome(s: GameState, player: number): number {
  let sum = 0;
  for (const id of s.entities) if (s.c.kind[id] === 'mint' && s.c.owner[id] === player && s.c.construction[id] === undefined) sum += mintRate(levelOf(s, id));
  return sum;
}

/** Mints pay out evenly, tick by tick; prices drift back to normal. */
export function tradeSystem(s: GameState): void {
  for (const pl of s.players) {
    if (pl.defeated) continue;
    pl.resources.gold += (mintIncome(s, pl.id) / 60) * SIM_DT;
    for (const k of TRADE_GOODS) {
      const off = pl.prices[k] - 1;
      if (off) pl.prices[k] = Math.abs(off) < 0.001 ? 1 : 1 + off * (1 - SIM_DT / MARKET.settle);
    }
  }
}
