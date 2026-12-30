import { CAMPAIGN, CHAPTERS, chapterById, type ChapterDef } from '../entities/campaign';
import { DEFAULT_DIFFICULTY, DIFFICULTIES } from '../entities/difficulty';
import { factionOf } from '../entities/factions';
import { STORY_TILES } from '../entities/maptypes';
import { KINDS } from '../entities/types';
import { ResourceKind, idx, inBounds } from '../engine/map';
import { nearestFreeTiles } from '../engine/pathfinding';
import { createGame, revealAll, type EntityId, type GameState, type MissionState, type StoryPlace } from '../engine/state';
import { maxHpFor } from '../engine/stats';
import { passableFn } from './movement';
import { E, GOAL, P, aliveIn, armsYards, housing, inPlainView, isBuilding, line, standing, walkFrom, type Script } from './story/kit';
import { PART_ONE_SCRIPTS } from './story/partOne';
import { PART_TWO_SCRIPTS } from './story/partTwo';

export { GOAL, armyOf, inPlainView } from './story/kit';

/**
 * Story missions. `startMission` builds a chapter's opening position; then
 * `missionSystem` runs its script once a second: it checks goals, fires
 * scripted events (dialogue, assaults, choices, friends arriving) and decides
 * victory or defeat. All progress lives in `GameState.mission`, so a mission
 * saves and loads like any game. The scripts are in `systems/story/`, the text
 * in `entities/campaign.ts` and `entities/story/`.
 */

/** Goes up when the chapters are rewritten: a save of an older telling starts its chapter again (`retold`). */
export const STORY_REV = 2;

const SCRIPTS: Record<string, Script> = { ...PART_ONE_SCRIPTS, ...PART_TWO_SCRIPTS };

/** A save from before the chapters were rewritten can't go on: its goals no longer exist. The chapter begins again instead. */
export function retold(s: GameState): GameState {
  const m = s.mission;
  if (!m || m.vars.rev === STORY_REV || !hasScript(m.id)) return s;
  const fresh = startMission(m.id, m.vars.level);
  line(fresh, 'maro', 'This chapter has been written anew since you saved it, so it begins again. You will find more in it.');
  return fresh;
}

// --- Public API --------------------------------------------------------------------

export function hasScript(id: string): boolean {
  return id in SCRIPTS;
}

/** A chapter's goal ids that its script checks (for tests). */
export function scriptGoals(id: string): string[] {
  return Object.keys(SCRIPTS[id]?.checks ?? {});
}

/** Create a story mission's game: map, sides, opening position and mission state. `past` holds what the player chose in earlier chapters (1 or 2, by chapter id). */
export function startMission(id: string, difficultyLevel = DEFAULT_DIFFICULTY, past: Record<string, number> = {}): GameState {
  const ch = chapterById(id);
  const script = SCRIPTS[id];
  if (!ch || !script) throw new Error(`Unknown mission ${id}`);
  const lvl = Math.max(0, Math.min(DIFFICULTIES.length - 1, difficultyLevel));
  const aiLevel = Math.max(0, Math.min(DIFFICULTIES.length - 1, lvl + (script.aiOffset ?? 0)));
  const enemyAi = !!script.ai;
  const homelands = ch.lands.map((l) => ({ start: l.side === 'home' ? P : E, biome: l.biome, reach: l.reach }));
  const s = createGame(ch.seed, STORY_TILES, { ai: [false, enemyAi], factions: [ch.people ?? CAMPAIGN.faction, ch.enemy], difficulty: aiLevel, mapType: ch.map, homelands });
  s.players[P].name = ch.people ? factionOf(ch.people).name : CAMPAIGN.home;
  s.players[E].name = ch.foe ?? factionOf(ch.enemy).name;
  const m: MissionState = { id, goals: {}, fired: {}, vars: { level: lvl, rev: STORY_REV }, groups: {}, result: '' };
  for (const g of ch.goals) m.goals[g.id] = g.hidden ? GOAL.hidden : GOAL.open;
  for (const [k, v] of Object.entries(past)) if (v === 1 || v === 2) m.vars[`was:${k}`] = v;
  s.mission = m;
  script.setup(s, m);
  armsYards(s, P);
  if (enemyAi) armsYards(s, E);
  housing(s, P);
  if (enemyAi) housing(s, E);
  clearView(s);
  const walk = walkFrom(s);
  letOut(s, walk.seen);
  stepIntoView(s, walk.seen);
  for (const id of s.entities) s.c.health[id] = maxHpFor(s, id);
  revealAll(s);
  return s;
}

/** What the story calls a unit it turns on ("Dara"), if it is one. */
export function storyName(s: GameState, id: EntityId): { name: string; title: string } | undefined {
  const f = s.mission && chapterById(s.mission.id)?.follow;
  return f && s.mission!.groups[f.group]?.includes(id) ? f : undefined;
}

/** Whether the chapter still counts on this unit: it is one of those a goal of the same name keeps watch over (the courier, the salt carts). */
export function storyNeeds(s: GameState, id: EntityId): boolean {
  const m = s.mission;
  return !!m && Object.keys(m.groups).some((g) => (m.goals[g] === GOAL.open || m.goals[g] === GOAL.hidden) && m.groups[g].includes(id));
}

/** Every named spot of the chapter right now: the fixed ones and those the open goals point to. */
export function storyPlaces(s: GameState): StoryPlace[] {
  const m = s.mission;
  if (!m) return [];
  return [...(m.places ?? []), ...(SCRIPTS[m.id]?.marks?.(s, m) ?? [])];
}

/** The player's people start in the open: no tree between them and the camera, which looks from the lower side of the map. */
function clearView(s: GameState): void {
  for (const id of s.entities) {
    const def = KINDS[s.c.kind[id]];
    if (s.c.owner[id] !== P || def.isBuilding || def.flying || def.naval) continue;
    const p = s.c.position[id];
    for (let d = 0; d <= 3; d++)
      for (const [dx, dy] of [[0, 0], [1, 0], [0, 1]]) {
        const x = Math.floor(p.x) + d + dx;
        const y = Math.floor(p.y) + d + dy;
        if (!inBounds(s.map, x, y)) continue;
        const i = idx(s.map, x, y);
        if (s.map.resource[i] !== ResourceKind.Tree) continue;
        s.map.resource[i] = ResourceKind.None;
        s.map.amount[i] = 0;
      }
  }
}

/** Nobody starts walled in by woods or by the houses put up round them: they step out to ground that can be reached. */
function letOut(s: GameState, seen: (x: number, y: number) => boolean): void {
  const free = passableFn(s);
  for (const id of s.entities) {
    const def = KINDS[s.c.kind[id]];
    const p = s.c.position[id];
    if (def.isBuilding || def.flying || def.naval || seen(Math.floor(p.x), Math.floor(p.y))) continue;
    const [t] = nearestFreeTiles(s.map, p.x, p.y, 1, (x, y) => free(x, y) && seen(x, y), 14);
    if (!t) continue;
    p.x = t[0] + 0.5;
    p.y = t[1] + 0.5;
  }
}

/** Whoever the story turns on starts where the player can see them, not behind a wood or a roof. Runs once every building stands. */
function stepIntoView(s: GameState, seen: (x: number, y: number) => boolean): void {
  const free = passableFn(s);
  const at = (id: EntityId) => `${Math.floor(s.c.position[id].x)},${Math.floor(s.c.position[id].y)}`;
  const taken = new Set(s.entities.filter((id) => !isBuilding(s, id)).map(at));
  for (const id of storyUnits(s)) {
    const p = s.c.position[id];
    if (inPlainView(s, Math.floor(p.x), Math.floor(p.y))) continue;
    const [t] = nearestFreeTiles(s.map, p.x, p.y, 1, (x, y) => free(x, y) && seen(x, y) && !taken.has(`${x},${y}`) && inPlainView(s, x, y), 14);
    if (!t) continue;
    p.x = t[0] + 0.5;
    p.y = t[1] + 0.5;
    taken.add(at(id));
  }
}

/** The living units the story turns on. */
export function storyUnits(s: GameState): EntityId[] {
  const f = s.mission && chapterById(s.mission.id)?.follow;
  return f ? aliveIn(s, s.mission!.groups[f.group]) : [];
}

/** Run the mission script (once a second) and settle victory or defeat. */
export function missionSystem(s: GameState): void {
  const m = s.mission;
  if (!m || m.result || s.tick % 20 !== 0) return;
  const ch = chapterById(m.id);
  const script = SCRIPTS[m.id];
  if (!ch || !script) return;
  script.events(s, m);
  for (const g of ch.goals) {
    if (m.goals[g.id] !== GOAL.open) continue;
    const r = script.checks[g.id]?.(s, m);
    if (r === GOAL.done || r === GOAL.failed) m.goals[g.id] = r;
  }
  script.events(s, m); // react to goals settled this second
  const lost = s.players[P].defeated || standing(s, P).length === 0 || ch.goals.some((g) => !g.secondary && m.goals[g.id] === GOAL.failed);
  const won = ch.goals.every((g) => g.secondary || g.keep || m.goals[g.id] === GOAL.done || m.goals[g.id] === GOAL.void);
  if (lost) {
    m.result = 'lost';
    s.winner = E;
  } else if (won && ch.choice && !m.vars.pick) {
    m.vars.asked = 1; // whoever got here without being asked still has to decide
  } else if (won) {
    m.result = 'won';
    s.winner = P;
  }
}

/** How far along an open goal is, as [have, needed], when that can be counted. */
export function goalCount(s: GameState, goal: string): [number, number] | null {
  const m = s.mission;
  if (!m || m.goals[goal] !== GOAL.open) return null;
  const c = SCRIPTS[m.id]?.checks[goal]?.count?.(s, m);
  return c && c[1] > 1 ? [Math.min(c[0], c[1]), c[1]] : null;
}

/** The chapter's decision, once the script has put it to the player and while it is unanswered. */
export function openChoice(s: GameState): NonNullable<ChapterDef['choice']> | null {
  const m = s.mission;
  if (!m || m.result || !m.vars.asked || m.vars.pick) return null;
  return chapterById(m.id)?.choice ?? null;
}

/** The player's answer (the `choose` command): the first option is 1, the second 2. It can't be taken back. */
export function choose(s: GameState, player: number, option: number): void {
  if (player !== P || (option !== 1 && option !== 2) || !openChoice(s)) return;
  s.mission!.vars.pick = option;
}

/** Ids of every chapter with a script, in story order. */
export const MISSIONS = CHAPTERS.filter((c) => c.id in SCRIPTS).map((c) => c.id);
