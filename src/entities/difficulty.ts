/**
 * Computer opponent difficulty. No level gets free resources or faster
 * gathering: the levels differ in how well the AI plays (how fast it thinks,
 * how hard it builds its economy, when and how big it attacks, whether it
 * scouts, counters what it sees, raids, retreats and micro-manages fights).
 */
export interface Difficulty {
  id: 'easy' | 'normal' | 'hard' | 'brutal';
  name: string;
  blurb: string;
  /** Ticks between AI decisions (20 = once a second). */
  think: number;
  /** Worker target: base + 4 per era, capped at max. */
  workers: { base: number; max: number };
  /** Thinks between moving a worker to the resource the AI is shortest of (0 = never). */
  rebalance: number;
  /** Tick of the first attack wave, and ticks between waves. */
  firstAttack: number;
  waveGap: number;
  /** Multiplier on the army size the AI waits for before attacking. */
  waveSize: number;
  /** Most fighting units the AI keeps. */
  armyCap: number;
  /** Research: refits only, normal, or eager (also while saving for an era, smaller reserve). */
  research: 'refits' | 'normal' | 'eager';
  /** Extra workers the AI waits for before advancing an era. */
  advanceSlack: number;
  /** Fight micro: focus fire with missile units, pull back badly hurt units, keep waves pushing. */
  micro: boolean;
  /** Sends a scout to look at the enemy base, and again every few minutes (0 = never). Ticks between scouts. */
  scoutEvery: number;
  /** Share of new soldiers picked to counter the enemy army it has seen (0 = fixed mix). */
  counter: number;
  /** Waits for an army at least this strong compared with the enemy army it has seen (0 = attacks on the clock). */
  edge: number;
  /** Musters the wave at a rally point first, so it arrives together. */
  muster: boolean;
  /** A wave falls back home once it is down to this share of its strength and outmatched (0 = fights to the end). */
  retreatAt: number;
  /** Ticks between rider raids on the enemy's gatherers (0 = never). */
  raidEvery: number;
  /** Tick of the first party sent to claim a waystone, ticks between parties, and the most soldiers in one. */
  firstParty: number;
  partyGap: number;
  partySize: number;
}

const MIN = 20 * 60;

export const DIFFICULTIES: Difficulty[] = [
  {
    id: 'easy', name: 'Easy', blurb: 'A relaxed opponent: slow economy, small and late attacks, no upgrades beyond refits.',
    think: 20, workers: { base: 10, max: 22 }, rebalance: 8, firstAttack: 11 * MIN, waveGap: 150 * 20, waveSize: 0.6, armyCap: 12,
    research: 'refits', advanceSlack: 4, micro: false, scoutEvery: 0, counter: 0, edge: 0, muster: false, retreatAt: 0, raidEvery: 0, firstParty: 5 * MIN, partyGap: 2.5 * MIN, partySize: 2,
  },
  {
    id: 'normal', name: 'Normal', blurb: 'A fair fight: steady economy, regular attack waves, upgrades, and a scout to see what you build.',
    think: 10, workers: { base: 16, max: 36 }, rebalance: 4, firstAttack: 6 * MIN, waveGap: 75 * 20, waveSize: 1, armyCap: 45,
    research: 'normal', advanceSlack: 0, micro: false, scoutEvery: 6 * MIN, counter: 0.35, edge: 0, muster: true, retreatAt: 0.3, raidEvery: 0, firstParty: 1.75 * MIN, partyGap: MIN, partySize: 4,
  },
  {
    id: 'hard', name: 'Hard', blurb: 'A sharp commander: big economy, counters your army, raids your gatherers, attacks when it is stronger and retreats when it is not.',
    think: 6, workers: { base: 20, max: 46 }, rebalance: 2, firstAttack: 4.5 * MIN, waveGap: 55 * 20, waveSize: 1.25, armyCap: 60,
    research: 'eager', advanceSlack: -2, micro: true, scoutEvery: 4 * MIN, counter: 0.6, edge: 1.1, muster: true, retreatAt: 0.45, raidEvery: 3 * MIN, firstParty: 1.5 * MIN, partyGap: 50 * 20, partySize: 6,
  },
  {
    id: 'brutal', name: 'Brutal', blurb: 'No mercy and no cheats: a booming economy, constant scouting and raids, hard counters, early pressure and disciplined retreats.',
    think: 4, workers: { base: 24, max: 56 }, rebalance: 1, firstAttack: 3.5 * MIN, waveGap: 45 * 20, waveSize: 1.4, armyCap: 80,
    research: 'eager', advanceSlack: -3, micro: true, scoutEvery: 3 * MIN, counter: 0.8, edge: 1.2, muster: true, retreatAt: 0.5, raidEvery: 2 * MIN, firstParty: MIN, partyGap: 35 * 20, partySize: 8,
  },
];

export const DEFAULT_DIFFICULTY = 1;

export function difficulty(level: number | undefined): Difficulty {
  return DIFFICULTIES[level ?? DEFAULT_DIFFICULTY] ?? DIFFICULTIES[DEFAULT_DIFFICULTY];
}
