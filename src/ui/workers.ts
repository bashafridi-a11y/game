import { ResourceKind, idx } from '../engine/map';
import type { EntityId, GameState } from '../engine/state';

const RES_LABEL: Partial<Record<ResourceKind, string>> = {
  [ResourceKind.Tree]: 'wood', [ResourceKind.Gold]: 'gold', [ResourceKind.Stone]: 'stone',
  [ResourceKind.Berries]: 'food', [ResourceKind.Crop]: 'food', [ResourceKind.Fish]: 'food',
};

/** What a worker is doing right now, in words for the unit panel ('' for anyone else). */
export function workerJob(s: GameState, id: EntityId): string {
  const w = s.c.worker[id];
  if (!w) return '';
  const load = w.carry ? `   ·   Carrying ${w.carry} ${w.carryKind}` : '';
  if (s.c.inside[id] !== undefined) return `Sheltering${load}`;
  if (w.task === 'idle') return `${s.c.mover[id]?.path.length ? 'Walking' : 'Idle'}${load}`;
  if (w.task === 'build') return `${w.phase === 'work' ? 'Building' : 'Going to build'}${load}`;
  const res = RES_LABEL[s.map.resource[idx(s.map, w.resX, w.resY)] as ResourceKind] ?? RES_LABEL[w.resKind as ResourceKind] ?? w.carryKind ?? '';
  const what = w.phase === 'work' ? `Gathering ${res}` : w.phase === 'toDrop' ? `Bringing ${w.carryKind ?? res} home` : `Going to gather ${res}`;
  return `${what}${load}`;
}

/** The player's workers standing around with nothing to do. */
export function idleWorkers(s: GameState, player: number): EntityId[] {
  return s.entities.filter((id) =>
    s.c.owner[id] === player && s.c.worker[id]?.task === 'idle' && !s.c.mover[id]?.path.length && s.c.inside[id] === undefined && s.c.enter[id] === undefined);
}
