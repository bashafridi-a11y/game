import type { Command } from '../engine/commands';
import type { EntityId, GameState } from '../engine/state';
import { defOf } from '../engine/state';
import { isSiege } from '../entities/types';
import { unitEra } from '../engine/stats';
import { eraStyle } from '../entities/eras';
import { LINES, bandDir, type VoiceEvent, type VoiceGroup } from './lines';

/**
 * Unit voice confirmations: which unit speaks, which line, and when to stay
 * quiet. Pure logic (no DOM); the mixer plays the clips it picks.
 */

export interface Speaker {
  id: EntityId;
  group: VoiceGroup;
  band: number;
}

/** Voice group and era band of a unit, or null for buildings and the voiceless. */
export function speakerOf(s: GameState, id: EntityId): Speaker | null {
  const kind = s.c.kind[id];
  if (kind === undefined) return null;
  const def = defOf(s, id);
  if (def.isBuilding) return null;
  const owner = s.players[s.c.owner[id]];
  if (!owner) return null;
  if (kind === 'hero') {
    const group = `hero-${owner.faction}` as VoiceGroup;
    if (LINES[group]) return { id, group, band: 0 };
    // Leaders without lines of their own answer in the voice of their arm.
    const arm: VoiceGroup = def.role === 'cavalry' ? 'cavalry' : def.role === 'archer' ? 'archer' : 'infantry';
    return { id, group: arm, band: eraStyle(unitEra(owner, kind)) };
  }
  const band = eraStyle(unitEra(owner, kind));
  if (s.c.worker[id] || kind === 'worker' || kind === 'saltcart') return { id, group: 'worker', band };
  if (kind === 'healer' || def.heal) return { id, group: 'healer', band };
  if (isSiege(kind) || kind === 'tank' || def.role === 'air') return { id, group: 'crew', band };
  switch (def.role) {
    case 'cavalry': return { id, group: 'cavalry', band };
    case 'archer': return { id, group: 'archer', band };
    case 'siege':
    case 'vehicle':
    case 'naval': return { id, group: 'crew', band };
    default: return { id, group: 'infantry', band };
  }
}

/** Who answers for a group of units: a hero if there is one, else the most common voice. */
export function pickSpeaker(s: GameState, ids: EntityId[]): Speaker | null {
  const counts = new Map<string, { n: number; sp: Speaker }>();
  for (const id of ids) {
    const sp = speakerOf(s, id);
    if (!sp) continue;
    if (sp.group.startsWith('hero-')) return sp;
    const key = `${sp.group}/${sp.band}`;
    const c = counts.get(key);
    if (c) c.n++;
    else counts.set(key, { n: 1, sp });
  }
  let best: { n: number; sp: Speaker } | null = null;
  for (const c of counts.values()) if (!best || c.n > best.n) best = c;
  return best?.sp ?? null;
}

/** The kind of confirmation a command deserves (null: say nothing). */
export function eventForCommand(cmd: Command): VoiceEvent | null {
  switch (cmd.type) {
    case 'move':
    case 'mend':
    case 'guard': return 'move';
    case 'fell':
    case 'attack':
    case 'attackMove': return 'attack';
    case 'gather': return 'gather';
    case 'build':
    case 'help': return 'build';
    default: return null;
  }
}

/** The lines a speaker has for an event, falling back to move, then select. */
export function linesFor(sp: Pick<Speaker, 'group' | 'band'>, event: VoiceEvent): { event: VoiceEvent; lines: string[] } | null {
  const sets = LINES[sp.group];
  const set = sets[Math.min(sp.band, sets.length - 1)];
  for (const e of [event, 'move', 'select'] as VoiceEvent[]) {
    const lines = set[e];
    if (lines && lines.length) return { event: e, lines };
  }
  return null;
}

export function clipPath(sp: Pick<Speaker, 'group' | 'band'>, event: VoiceEvent, n: number): string {
  return `audio/voice/${sp.group}/${bandDir(sp.group, sp.band)}/${event}-${n}.mp3`;
}

export interface VoiceOutput {
  /** Start a clip (stopping any voice still talking); returns its length in seconds, or null if not loaded yet. */
  play(path: string, speaker: EntityId): number | null;
}

/** Seconds of quiet after a voice ends before a select voice may play again. */
export const SELECT_GAP = 0.35;

/**
 * One voice at a time. A new order interrupts a select line, but never
 * another order's line (no spam when clicking fast); a select line waits for
 * any voice to finish.
 */
export class VoiceDirector {
  private busyUntil = -Infinity;
  private busyKind: 'select' | 'order' = 'select';
  private last = new Map<string, number>();

  constructor(private out: VoiceOutput, private rand: () => number = Math.random) {}

  /** A unit was selected (or reselected) by the player. */
  select(s: GameState, ids: EntityId[], now: number): string | null {
    if (now < this.busyUntil + SELECT_GAP) return null;
    return this.say(s, ids, 'select', now, 'select');
  }

  /** The player issued a command; units confirm it. */
  order(s: GameState, cmd: Command, now: number): string | null {
    const event = eventForCommand(cmd);
    if (!event) return null;
    if (now < this.busyUntil && this.busyKind === 'order') return null;
    return this.say(s, cmd.ids, event, now, 'order');
  }

  private say(s: GameState, ids: EntityId[], event: VoiceEvent, now: number, kind: 'select' | 'order'): string | null {
    const sp = pickSpeaker(s, ids);
    if (!sp) return null;
    const found = linesFor(sp, event);
    if (!found) return null;
    const key = `${sp.group}/${sp.band}/${found.event}`;
    const n = pickIndex(found.lines.length, this.last.get(key) ?? -1, this.rand);
    const path = clipPath(sp, found.event, n);
    const dur = this.out.play(path, sp.id);
    if (dur === null) return null;
    this.last.set(key, n);
    this.busyUntil = now + dur;
    this.busyKind = kind;
    return path;
  }
}

/** A random index in [0, count), never the previous one when there is a choice. */
export function pickIndex(count: number, previous: number, rand: () => number): number {
  if (count <= 1) return 0;
  const n = Math.floor(rand() * (count - 1));
  return n >= previous && previous >= 0 ? n + 1 : n;
}
