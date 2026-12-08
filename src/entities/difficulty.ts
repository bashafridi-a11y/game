/**
 * Computer opponent difficulty. No level gets free resources or faster
 * gathering: the levels differ in how well the AI plays (how fast it thinks,
 * how hard it builds its economy, when and how big it attacks, whether it
 * researches upgrades, and whether it micro-manages fights).
 */
export interface Difficulty {
  id: 'easy' | 'normal' | 'hard';
  name: string;
  blurb: string;
  /** Ticks between AI decisions (20 = once a second). */
  think: number;
  /** Worker target: base + 2 per era, capped at max. */
  workers: { base: number; max: number };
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
}

const MIN = 20 * 60;

export const DIFFICULTIES: Difficulty[] = [
  {
    id: 'easy', name: 'Easy', blurb: 'A relaxed opponent: slow economy, small and late attacks, no upgrades beyond refits.',
    think: 20, workers: { base: 10, max: 18 }, firstAttack: 11 * MIN, waveGap: 150 * 20, waveSize: 0.6, armyCap: 12,
    research: 'refits', advanceSlack: 4, micro: false,
  },
  {
    id: 'normal', name: 'Normal', blurb: 'A fair fight: steady economy, regular attack waves and upgrades.',
    think: 10, workers: { base: 16, max: 30 }, firstAttack: 6 * MIN, waveGap: 75 * 20, waveSize: 1, armyCap: 45,
    research: 'normal', advanceSlack: 0, micro: false,
  },
  {
    id: 'hard', name: 'Hard', blurb: 'A sharp commander: big economy, early and larger attacks, eager upgrades, focus fire and retreats.',
    think: 6, workers: { base: 20, max: 40 }, firstAttack: 4.5 * MIN, waveGap: 55 * 20, waveSize: 1.25, armyCap: 60,
    research: 'eager', advanceSlack: -2, micro: true,
  },
];

export const DEFAULT_DIFFICULTY = 1;

export function difficulty(level: number | undefined): Difficulty {
  return DIFFICULTIES[level ?? DEFAULT_DIFFICULTY] ?? DIFFICULTIES[DEFAULT_DIFFICULTY];
}
