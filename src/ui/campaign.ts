import { CAMPAIGN, CHAPTERS, chapterById, type ChapterDef } from '../entities/campaign';
import { DEFAULT_DIFFICULTY, DIFFICULTIES } from '../entities/difficulty';
import { chapterIndex, unlocksOf } from '../entities/campaignTech';
import { PARTS, partOf, partOfEra, type PartId } from '../entities/parts';
import { ERAS } from '../entities/eras';
import { displayName, factionOf } from '../entities/factions';
import { KINDS } from '../entities/types';
import { mapTypeOf } from '../entities/maptypes';
import type { GameState } from '../engine/state';
import { GOAL, timeLeft } from '../systems/mission';
import { h } from './modal';

/**
 * Story campaign screens: the chapter list with Maro's briefing, the
 * objectives panel during a mission, and the end-of-chapter debrief.
 * Progress (finished chapters, chosen difficulty) is kept in localStorage.
 */

const STORE = 'epochs.campaign.v1';

export interface CampaignProgress {
  /** Ids of finished chapters. */
  done: string[];
  /** Chapters open regardless of what is finished (see `carriedOver`). */
  open?: string[];
  difficulty: number;
  /** The part of the story last played. */
  part?: PartId;
}

function store(): Storage | null {
  try {
    return typeof localStorage !== 'undefined' ? localStorage : null;
  } catch {
    return null;
  }
}

/** The chapters the first campaign had; the nations' chapters were added between them later. */
const FIRST_CHAPTERS = ['flood', 'hunt', 'salt', 'caravan', 'ford', 'sands', 'banner', 'crown', 'guns', 'engine', 'smoke', 'locks', 'skyfall', 'longnight', 'lastfire'];

/** Progress saved before the nations' chapters: the chapter that was open next stays open. */
export function carriedOver(done: string[]): string[] {
  const next = FIRST_CHAPTERS[Math.max(-1, ...done.map((id) => FIRST_CHAPTERS.indexOf(id))) + 1];
  return next ? [next] : [];
}

export function loadProgress(): CampaignProgress {
  try {
    const raw = JSON.parse(store()?.getItem(STORE) ?? 'null') as Partial<CampaignProgress> | null;
    const known = (ids: unknown): string[] => (Array.isArray(ids) ? ids.filter((id) => typeof id === 'string' && chapterById(id)) : []);
    const done = known(raw?.done);
    return {
      done,
      open: Array.isArray(raw?.open) ? known(raw!.open) : carriedOver(done),
      difficulty: typeof raw?.difficulty === 'number' && DIFFICULTIES[raw.difficulty] ? raw.difficulty : DEFAULT_DIFFICULTY,
      part: partOf(raw?.part)?.id,
    };
  } catch {
    return { done: [], open: [], difficulty: DEFAULT_DIFFICULTY };
  }
}

function saveProgress(p: CampaignProgress): void {
  try {
    store()?.setItem(STORE, JSON.stringify(p));
  } catch {
    /* ignore */
  }
}

export function markDone(id: string): void {
  const p = loadProgress();
  if (!p.done.includes(id)) p.done.push(id);
  saveProgress(p);
}

/**
 * Each part of the story opens with its first chapter, whatever was done in the
 * other one. After that a chapter is open once the one before it is finished, or
 * once any later chapter of its part is (so progress from before new chapters
 * were added still counts).
 */
export function unlockedChapter(p: CampaignProgress, i: number): boolean {
  const part = partOfEra(CHAPTERS[i].era);
  if (i === 0 || partOfEra(CHAPTERS[i - 1].era) !== part) return true;
  return !!p.open?.includes(CHAPTERS[i].id) || CHAPTERS.slice(i - 1).some((c) => partOfEra(c.era) === part && p.done.includes(c.id));
}

/** The chapter to offer first in a part: the next one to play, or its opening once all are finished. */
export function nextChapter(p: CampaignProgress, part: PartId): number {
  const inPart = (c: ChapterDef) => partOfEra(c.era).id === part;
  const next = CHAPTERS.findIndex((c, i) => inPart(c) && unlockedChapter(p, i) && !p.done.includes(c.id));
  return next >= 0 ? next : CHAPTERS.findIndex(inPart);
}

/** Reload the page into a mission or back to the campaign screen, keeping display options. */
export function navigate(to: { mission: string; difficulty: number } | 'campaign' | 'menu'): void {
  const keep = new URLSearchParams();
  const cur = new URLSearchParams(location.search);
  for (const k of ['renderer', 'fx', 'speed', 'reveal']) if (cur.has(k)) keep.set(k, cur.get(k)!);
  if (to === 'campaign') keep.set('campaign', '');
  else if (to !== 'menu') {
    keep.set('mission', to.mission);
    keep.set('difficulty', DIFFICULTIES[to.difficulty]?.id ?? 'normal');
  }
  const q = keep.toString().replace(/=(&|$)/g, '$1');
  // Replace, not add: a history entry would let a stray "back" drop the player into an earlier chapter.
  location.replace(location.pathname + (q ? `?${q}` : ''));
}

/**
 * The campaign screen: the two parts of the story, and the chapters of the one
 * picked on the left (locked until the one before is won), the selected chapter's briefing on the right. Resolves with the
 * chapter to play, or null for Back.
 */
export function showCampaignMenu(root: HTMLElement, startPart?: PartId): Promise<{ id: string; difficulty: number } | null> {
  const prog = loadProgress();
  let part: PartId = startPart ?? prog.part ?? 1;
  let pick = nextChapter(prog, part);
  let level = prog.difficulty;
  return new Promise((resolve) => {
    const wrap = h('div', 'menu campaign');
    const head = h('div', 'camp-head');
    head.append(h('div', 'camp-title', CAMPAIGN.title), h('div', 'menu-sub', CAMPAIGN.subtitle));
    const tabs = h('div', 'camp-parts');
    const tabEls = PARTS.map((p) => {
      const own = CHAPTERS.filter((c) => partOfEra(c.era) === p);
      const b = h('button', 'chip', `${p.name} · ${own.length} chapters`);
      b.title = `${own[0].number} to ${own[own.length - 1].number}: ${ERAS[own[0].era].name} to ${ERAS[own[own.length - 1].era].name}`;
      b.dataset.part = String(p.id);
      b.addEventListener('click', () => {
        if (part === p.id) return;
        part = p.id;
        pick = nextChapter(prog, part);
        refresh();
        list.scrollTop = 0;
      });
      tabs.append(b);
      return b;
    });
    head.append(tabs);
    const body = h('div', 'camp-body');
    const list = h('div', 'camp-list');
    const brief = h('div', 'camp-brief');
    body.append(list, brief);

    const diff = h('div', 'chips');
    const diffEls = DIFFICULTIES.map((d, i) => {
      const b = h('button', 'chip', d.name);
      b.title = d.blurb;
      b.addEventListener('click', () => {
        level = i;
        refresh();
      });
      diff.append(b);
      return b;
    });
    const foot = h('div', 'camp-foot');
    const back = h('button', 'menu-btn', '◂ Back');
    const begin = h('button', 'menu-btn primary', 'Begin chapter ▸');
    begin.dataset.tag = 'begin';
    const dl = h('div', 'setup-label', 'Difficulty');
    foot.append(back, dl, diff, h('div', 'camp-spacer'), begin);

    const items = CHAPTERS.map((c, i) => {
      const b = h('button', 'camp-item');
      b.dataset.chapter = c.id;
      b.append(h('div', 'camp-num', c.number), h('div', 'camp-name', c.title), h('div', 'camp-era', ERAS[c.era].name));
      b.addEventListener('click', () => {
        if (!unlockedChapter(prog, i)) return;
        pick = i;
        refresh();
      });
      list.append(b);
      return b;
    });

    const refresh = () => {
      tabEls.forEach((b, i) => b.classList.toggle('active', PARTS[i].id === part));
      items.forEach((b, i) => {
        b.style.display = partOfEra(CHAPTERS[i].era).id === part ? '' : 'none';
        b.classList.toggle('active', i === pick);
        b.classList.toggle('locked', !unlockedChapter(prog, i));
        b.classList.toggle('done', prog.done.includes(CHAPTERS[i].id));
      });
      diffEls.forEach((b, i) => b.classList.toggle('active', i === level));
      fillBriefing(brief, CHAPTERS[pick]);
    };
    const close = (v: { id: string; difficulty: number } | null) => {
      window.removeEventListener('keydown', onKey);
      saveProgress({ ...loadProgress(), difficulty: level, part });
      wrap.remove();
      resolve(v);
    };
    back.addEventListener('click', () => close(null));
    begin.addEventListener('click', () => close({ id: CHAPTERS[pick].id, difficulty: level }));
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') close(null);
      else if (e.key === 'Enter') close({ id: CHAPTERS[pick].id, difficulty: level });
      else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        const j = pick + (e.key === 'ArrowDown' ? 1 : -1);
        if (j >= 0 && j < CHAPTERS.length && partOfEra(CHAPTERS[j].era).id === part && unlockedChapter(prog, j)) {
          pick = j;
          refresh();
        }
      }
    };
    window.addEventListener('keydown', onKey);
    wrap.append(head, body, foot);
    root.append(wrap);
    refresh();
  });
}

function fillBriefing(el: HTMLElement, c: ChapterDef): void {
  el.replaceChildren();
  el.append(
    h('div', 'camp-b-num', `${c.number} · ${ERAS[c.era].name}`),
    h('div', 'camp-b-title', c.title),
    h('div', 'camp-b-place', c.place),
  );
  const land = h('div', 'camp-b-land');
  land.append(h('span', 'camp-b-land-name', mapTypeOf(c.map).name), document.createTextNode(c.landNote));
  const sides = h('div', 'camp-b-land camp-b-sides');
  const people = factionOf(c.people ?? CAMPAIGN.faction).name;
  sides.append(h('span', 'camp-b-land-name', 'You lead'), document.createTextNode(`${c.people ? people : `${CAMPAIGN.home} (${people})`}, against ${factionOf(c.enemy).name}`));
  const story = h('div', 'camp-b-story');
  for (const p of c.briefing) story.append(h('p', undefined, p));
  const by = h('div', 'camp-b-by', `told by ${CAMPAIGN.narrator}, Wayfinder of the Long Road`);
  const goals = h('div', 'camp-b-goals');
  goals.append(h('div', 'camp-b-h', 'Objectives'));
  for (const g of c.goals) if (!g.hidden) goals.append(h('div', g.secondary ? 'camp-goal secondary' : 'camp-goal', `${g.secondary ? '◇' : '◆'} ${g.text}${g.secondary ? ' (optional)' : ''}`));
  goals.append(h('div', 'camp-goal more', '… and more, as the story unfolds.'));
  el.append(sides, land, story, by, goals, unlockList(c, 'New in this chapter'));
}

/** What a chapter adds to the player's technology, as a row of name tags. */
function unlockList(c: ChapterDef, title: string): HTMLElement {
  const faction = c.people ?? CAMPAIGN.faction;
  const news = unlocksOf(chapterIndex(c.id));
  const box = h('div', 'camp-unlocks');
  const tags = h('div', 'camp-tags');
  if (news.era !== null) tags.append(h('span', 'camp-tag era', news.era > c.era ? `The way to the ${ERAS[news.era].name}` : ERAS[news.era].name));
  for (const k of news.kinds) if (k !== 'capital' && k !== 'worker') tags.append(h('span', KINDS[k].isBuilding ? 'camp-tag building' : 'camp-tag', displayName(k, Math.max(c.era, KINDS[k].minEra ?? 0), faction)));
  if (news.research !== null) tags.append(h('span', 'camp-tag research', `${ERAS[news.research].name} research`));
  box.append(h('div', 'camp-b-h', title), tags);
  return box;
}

function clock(ticks: number): string {
  const sec = Math.ceil(ticks / 20);
  return `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`;
}

/** The objectives panel shown during a story mission (top left). */
export class MissionPanel {
  private el = h('div', 'mission-panel');
  private list = h('div', 'mp-list');
  private toggle = h('button', 'mp-toggle', '−');
  private key = '';
  private flash = new Map<string, number>();

  constructor(private s: GameState) {
    const ch = chapterById(s.mission!.id)!;
    const head = h('div', 'mp-head');
    head.append(h('div', 'mp-title', `${ch.number}: ${ch.title}`), this.toggle);
    this.toggle.title = 'Hide or show the objectives';
    this.toggle.addEventListener('click', () => {
      const min = this.el.classList.toggle('min');
      this.toggle.textContent = min ? '+' : '−';
    });
    this.el.append(head, this.list);
    document.body.append(this.el);
  }

  destroy(): void {
    this.el.remove();
  }

  update(): void {
    const m = this.s.mission;
    if (!m) return;
    const ch = chapterById(m.id);
    if (!ch) return;
    const rows = ch.goals.filter((g) => m.goals[g.id] !== GOAL.hidden);
    const key = rows.map((g) => `${g.id}${m.goals[g.id]}${timeLeft(this.s, g.id) !== null ? clock(timeLeft(this.s, g.id)!) : ''}`).join('|');
    if (key === this.key) return;
    // Newly revealed or settled goals flash for a moment.
    const before = this.key;
    this.key = key;
    this.list.replaceChildren();
    for (const g of rows) {
      const st = m.goals[g.id];
      const row = h('div', `mp-goal${g.secondary ? ' secondary' : ''}${st === GOAL.done ? ' done' : st === GOAL.failed ? ' failed' : ''}`);
      row.dataset.goal = g.id;
      const mark = st === GOAL.done ? '✓' : st === GOAL.failed ? '✗' : g.secondary ? '◇' : '◆';
      row.append(h('span', 'mp-mark', mark), h('span', 'mp-text', g.text));
      const left = timeLeft(this.s, g.id);
      if (left !== null && st === GOAL.open) row.append(h('span', `mp-clock${left < 20 * 60 ? ' urgent' : ''}`, clock(left)));
      const sig = `${g.id}${st}`;
      if (before && !before.includes(sig)) this.flash.set(g.id, performance.now());
      if (performance.now() - (this.flash.get(g.id) ?? -1e9) < 2500) row.classList.add('flash');
      this.list.append(row);
    }
  }
}

/** The end-of-chapter window. */
export function showDebrief(s: GameState): void {
  const m = s.mission!;
  const ch = chapterById(m.id)!;
  const won = m.result === 'won';
  if (won) markDone(ch.id);
  const i = CHAPTERS.indexOf(ch);
  const next = CHAPTERS[i + 1];
  const last = won && !next;
  const back = h('div', 'modal-back debrief-back');
  const win = h('div', `window debrief ${won ? 'won' : 'lost'}`);
  win.append(
    h('div', 'debrief-kicker', `${ch.number} · ${ch.title}`),
    h('div', 'debrief-title', won ? 'Chapter complete' : 'The chronicle falters'),
    h('p', 'debrief-text', won ? ch.debrief : ch.defeat),
  );
  if (won && next && partOfEra(next.era) !== partOfEra(ch.era)) win.append(h('p', 'debrief-text debrief-part', `${partOfEra(ch.era).name} of ${CAMPAIGN.title} is complete. ${partOfEra(next.era).name} begins with ${next.number}.`));
  if (won && next) win.append(unlockList(next, `Unlocked for ${next.number}`));
  if (last) win.append(h('p', 'debrief-text epilogue', CAMPAIGN.epilogue));
  win.append(h('div', 'camp-b-by', `${CAMPAIGN.narrator}`));
  const btns = h('div', 'debrief-btns');
  const level = m.vars.level ?? DEFAULT_DIFFICULTY;
  const stay = h('button', 'menu-btn', 'Look around');
  stay.addEventListener('click', () => back.remove());
  const camp = h('button', 'menu-btn', 'Campaign');
  camp.addEventListener('click', () => navigate('campaign'));
  btns.append(stay, camp);
  if (!won) {
    const retry = h('button', 'menu-btn primary', 'Try again ▸');
    retry.dataset.tag = 'retry';
    retry.addEventListener('click', () => navigate({ mission: ch.id, difficulty: level }));
    btns.append(retry);
  } else if (next) {
    const go = h('button', 'menu-btn primary', `${next.number}: ${next.title} ▸`);
    go.dataset.tag = 'next';
    go.addEventListener('click', () => navigate({ mission: next.id, difficulty: level }));
    btns.append(go);
  }
  win.append(btns);
  back.append(win);
  document.body.append(back);
}
