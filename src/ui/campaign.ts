import { CAMPAIGN, CHAPTERS, SPEAKERS, chapterById, partOfChapter, type ChapterDef } from '../entities/campaign';
import { DEFAULT_DIFFICULTY, DIFFICULTIES } from '../entities/difficulty';
import { chapterIndex, unlocksOf } from '../entities/campaignTech';
import { PARTS, partOf, type PartId } from '../entities/parts';
import { ERAS } from '../entities/eras';
import { displayName, factionOf } from '../entities/factions';
import { KINDS } from '../entities/types';
import { mapTypeOf } from '../entities/maptypes';
import type { GameState } from '../engine/state';
import type { CommandQueue } from '../engine/commands';
import { GOAL, goalCount, openChoice } from '../systems/mission';
import { h, isOpen, closeModal, openModal } from './modal';

/**
 * Story campaign screens: the chapter list with Maro's briefing, the
 * objectives panel and the decision window during a mission, and the
 * end-of-chapter debrief. Progress (finished chapters, what the player decided,
 * pages of the Ledger found, chosen difficulty) is kept in localStorage.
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
  /** What the player decided in finished chapters: 1 or 2, by chapter. Later chapters remember it. */
  picks?: Record<string, number>;
  /** Chapters whose page of the Ledger was found. */
  leaves?: string[];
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
      picks: Object.fromEntries(Object.entries(raw?.picks ?? {}).filter(([id, v]) => chapterById(id) && (v === 1 || v === 2))),
      leaves: known(raw?.leaves),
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

/** Note a finished chapter, with what was decided and whether its page of the Ledger was found. */
export function markDone(id: string, pick = 0, leaf = false): void {
  const p = loadProgress();
  if (!p.done.includes(id)) p.done.push(id);
  if (pick) p.picks = { ...p.picks, [id]: pick };
  if (leaf && !p.leaves?.includes(id)) p.leaves = [...(p.leaves ?? []), id];
  saveProgress(p);
}

/**
 * Each part of the story opens with its first chapter, whatever was done in the
 * other one. After that a chapter is open once the one before it is finished, or
 * once any later chapter of its part is (so progress from before new chapters
 * were added still counts).
 */
export function unlockedChapter(p: CampaignProgress, i: number): boolean {
  const part = partOfChapter(CHAPTERS[i]);
  if (i === 0 || partOfChapter(CHAPTERS[i - 1]) !== part) return true;
  return !!p.open?.includes(CHAPTERS[i].id) || CHAPTERS.slice(i - 1).some((c) => partOfChapter(c) === part && p.done.includes(c.id));
}

/** The chapter to offer first in a part: the next one to play, or its opening once all are finished. */
export function nextChapter(p: CampaignProgress, part: PartId): number {
  const inPart = (c: ChapterDef) => partOfChapter(c).id === part;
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
      const own = CHAPTERS.filter((c) => partOfChapter(c) === p);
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
        b.style.display = partOfChapter(CHAPTERS[i]).id === part ? '' : 'none';
        b.classList.toggle('active', i === pick);
        b.classList.toggle('locked', !unlockedChapter(prog, i));
        b.classList.toggle('done', prog.done.includes(CHAPTERS[i].id));
      });
      diffEls.forEach((b, i) => b.classList.toggle('active', i === level));
      fillBriefing(brief, CHAPTERS[pick], prog);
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
        if (j >= 0 && j < CHAPTERS.length && partOfChapter(CHAPTERS[j]).id === part && unlockedChapter(prog, j)) {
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

function fillBriefing(el: HTMLElement, c: ChapterDef, prog: CampaignProgress): void {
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
  sides.append(h('span', 'camp-b-land-name', 'You lead'), document.createTextNode(`${c.people ? people : `${CAMPAIGN.home} (${people})`}, against ${c.foe ?? factionOf(c.enemy).name}`));
  const story = h('div', 'camp-b-story');
  for (const p of c.briefing) story.append(h('p', undefined, p));
  const by = h('div', 'camp-b-by', `told by ${CAMPAIGN.narrator}, Wayfinder of the Long Road`);
  const goals = h('div', 'camp-b-goals');
  goals.append(h('div', 'camp-b-h', 'Objectives'));
  for (const g of c.goals) if (!g.hidden) goals.append(h('div', g.secondary ? 'camp-goal secondary' : 'camp-goal', `${g.secondary ? '◇' : '◆'} ${g.text}${g.secondary ? ' (optional)' : ''}`));
  goals.append(h('div', 'camp-goal more', '… and more, as the story unfolds.'));
  el.append(sides, land, story, by, goals, unlockList(c, 'New in this chapter'));
  // Finished before: what was decided, and the page that was found.
  const picked = c.choice?.options[(prog.picks?.[c.id] ?? 0) - 1];
  if (picked) el.append(h('div', 'camp-b-h', 'You decided'), h('div', 'camp-goal', picked.label));
  if (c.leaf && prog.leaves?.includes(c.id)) el.append(leafPage(c));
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

/** The page of the Ledger found in a chapter. */
function leafPage(c: ChapterDef): HTMLElement {
  const box = h('div', 'leaf-page');
  box.append(h('div', 'leaf-title', `From the Ledger: ${c.leaf!.title}`), h('p', undefined, c.leaf!.text));
  return box;
}

const CHOICE = 'choice';

/**
 * The chapter's decision: who speaks, what is asked, and the two answers with
 * what each brings. The game is paused while it is open. Closing it puts the
 * question off; the button in the objectives panel brings it back.
 */
export function showChoice(s: GameState, commands: CommandQueue): void {
  const c = openChoice(s);
  if (!c || isOpen(CHOICE)) return;
  const win = h('div', 'window choice');
  win.append(h('div', 'choice-who', SPEAKERS[c.who]?.name ?? CAMPAIGN.narrator), h('div', 'choice-title', c.title), h('p', 'choice-text', c.text));
  const row = h('div', 'choice-options');
  c.options.forEach((o, i) => {
    const b = h('button', 'choice-option');
    b.dataset.tag = `choice-${i + 1}`;
    b.append(h('span', 'choice-label', o.label), h('span', 'choice-effect', o.text));
    b.addEventListener('click', () => {
      commands.push({ type: 'choose', player: 0, ids: [], option: i + 1 });
      closeModal(CHOICE);
    });
    row.append(b);
  });
  win.append(row, h('div', 'choice-note', 'The game waits while you think. Your decision stands, and later chapters may remember it.'));
  openModal(CHOICE, win);
}

/** The objectives panel shown during a story mission (top left). */
export class MissionPanel {
  private el = h('div', 'mission-panel');
  private list = h('div', 'mp-list');
  private toggle = h('button', 'mp-toggle', '−');
  private key = '';
  private flash = new Map<string, number>();

  private ask = h('button', 'mp-ask', 'A decision is waiting ▸');
  private asked = false;

  constructor(private s: GameState, private commands: CommandQueue) {
    const ch = chapterById(s.mission!.id)!;
    const head = h('div', 'mp-head');
    head.append(h('div', 'mp-title', `${ch.number}: ${ch.title}`), this.toggle);
    this.toggle.title = 'Hide or show the objectives';
    this.toggle.addEventListener('click', () => {
      const min = this.el.classList.toggle('min');
      this.toggle.textContent = min ? '+' : '−';
    });
    this.ask.style.display = 'none';
    this.ask.addEventListener('click', () => showChoice(this.s, this.commands));
    this.el.append(head, this.list, this.ask);
    document.body.append(this.el);
  }

  destroy(): void {
    closeModal(CHOICE);
    this.el.remove();
  }

  update(): void {
    const m = this.s.mission;
    if (!m) return;
    const ch = chapterById(m.id);
    if (!ch) return;
    // A new decision opens by itself, once.
    const waiting = openChoice(this.s) !== null;
    if (waiting !== this.asked) {
      this.asked = waiting;
      this.ask.style.display = waiting ? '' : 'none';
      if (waiting) showChoice(this.s, this.commands);
    }
    const rows = ch.goals.filter((g) => m.goals[g.id] !== GOAL.hidden && m.goals[g.id] !== GOAL.void);
    const counts = new Map(rows.map((g) => [g.id, goalCount(this.s, g.id)]));
    const key = rows.map((g) => `${g.id}${m.goals[g.id]}${counts.get(g.id)?.join('/') ?? ''}`).join('|');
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
      const n = counts.get(g.id);
      if (n) row.append(h('span', 'mp-count', `${n[0]} / ${n[1]}`));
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
  if (won) markDone(ch.id, m.vars.pick ?? 0, m.goals.leaf === GOAL.done);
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
  if (won && ch.leaf && m.goals.leaf === GOAL.done) win.append(leafPage(ch));
  if (won && next && partOfChapter(next) !== partOfChapter(ch)) win.append(h('p', 'debrief-text debrief-part', `${partOfChapter(ch).name} of ${CAMPAIGN.title} is complete. ${partOfChapter(next).name} begins with ${next.number}.`));
  if (won && next) win.append(unlockList(next, `Unlocked for ${next.number}`));
  if (last) win.append(h('p', 'debrief-text epilogue', CAMPAIGN.epilogue[(m.vars.pick ?? 1) - 1]));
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
