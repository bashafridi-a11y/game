import type { GameState, Player, Resources } from '../engine/state';
import type { ChapterDef } from '../entities/campaign';
import { chapterIndex } from '../entities/campaignTech';
import { firstEra, lastEra } from '../entities/parts';
import { eraLock, kindLock, lockText, researchLock } from '../systems/unlocks';
import { lockBadge } from './lockBadge';
import { ERAS } from '../entities/eras';
import { FACTIONS, displayName, factionOf, partOfFaction, peoplesOf } from '../entities/factions';
import { ADVANCE_TIME, KINDS, damageOf, kindDef, maxHpOf, reachOf, type EntityKind } from '../entities/types';
import { techIcon } from '../render/rank';
import { studyIcon } from '../render/studyIcons';
import { ICONS } from './icons';
import { ROLE_NAME, costText } from './manualData';
import { closeModal, h, isOpen, openModal } from './modal';
import { portrait } from './portrait';
import { GROUP_NAME, madeAt, matchups, techTree, type KindItem, type ResearchStep, type TreeGroup, type TreeItem, type TreeRow } from './techTreeData';

/**
 * The tech tree: a window with a row for every building and a column for
 * every era, showing what each building unlocks when. During a game it opens
 * on the player's own people and era, and marks what is already theirs.
 */
type Taker = (kind: EntityKind, era: number, faction: string, color: string, w: number, h: number) => HTMLCanvasElement | null;
interface Source {
  state: GameState;
  player: number;
  /** Takes a still of the real 3D model; null while models load. */
  picture: Taker | null;
  /** The building to scroll to, e.g. the selected one. */
  focus: () => EntityKind | undefined;
}
let source: Source | null = null;

/** Tell the window about the running game (main.ts). Without it, it shows the plain tree. */
export function setTechTreeSource(s: Source): void {
  source = s;
}

export function toggleTechTree(): void {
  if (isOpen('techtree')) closeModal('techtree');
  else openTechTree();
}

const PIC_W = 168;
const PIC_H = 116;
const DEFAULT_COLOR = '#3f6fb0';
/** Finished pictures, by kind, era, people and colour. */
const taken = new Map<string, string>();
/** What the player last chose to see. */
const show = { versions: true, research: true };

/** Fills picture frames a couple at a time, as they scroll into view, so the window opens at once. */
class PictureQueue {
  private waiting: Array<{ img: HTMLImageElement; key: string; make: () => HTMLCanvasElement }> = [];
  private seen: IntersectionObserver;
  private jobs = new Map<Element, () => void>();
  private frame = 0;
  private closed = false;

  constructor(root: HTMLElement, private color: string) {
    this.seen = new IntersectionObserver((list) => {
      for (const e of list) {
        if (!e.isIntersecting) continue;
        this.seen.unobserve(e.target);
        this.jobs.get(e.target)?.();
        this.jobs.delete(e.target);
      }
    }, { root, rootMargin: '200px' });
  }

  /** A framed picture. `now` skips waiting for it to scroll into view. */
  frameOf(kind: EntityKind, era: number, faction: string, now = false): HTMLElement {
    const box = h('div', 'tt-pic');
    const img = h('img');
    img.alt = '';
    box.append(img);
    const key = `${kind}|${era}|${faction}|${this.color}`;
    const done = taken.get(key);
    if (done) {
      img.src = done;
      return box;
    }
    const ask = () => {
      this.waiting[now ? 'unshift' : 'push']({ img, key, make: () => source?.picture?.(kind, era, faction, this.color, PIC_W, PIC_H) ?? this.drawn(key, kind, era, faction) });
      this.run();
    };
    if (now) ask();
    else {
      this.jobs.set(box, ask);
      this.seen.observe(box);
    }
    return box;
  }

  /** The flat drawing used where there are no 3D models (pixel renderer, models still loading). */
  private drawn(key: string, kind: EntityKind, era: number, faction: string): HTMLCanvasElement {
    this.sketches.add(key);
    return portrait(kind, era, faction, this.color, PIC_H);
  }
  private sketches = new Set<string>();

  private run(): void {
    if (this.frame || this.closed) return;
    this.frame = requestAnimationFrame(() => {
      this.frame = 0;
      const until = performance.now() + 12;
      do {
        const w = this.waiting.shift();
        if (!w) return;
        let url = taken.get(w.key);
        if (!url) {
          url = w.make().toDataURL();
          if (!this.sketches.has(w.key)) taken.set(w.key, url); // sketches are tried again as models next time
        }
        w.img.src = url;
      } while (performance.now() < until);
      this.run();
    });
  }

  close(): void {
    this.closed = true;
    this.waiting = [];
    this.seen.disconnect();
    cancelAnimationFrame(this.frame);
  }
}

const icons = new Map<string, string>();
function iconOf(r: ResearchStep): string {
  const key = JSON.stringify(r.icon) + r.level;
  let url = icons.get(key);
  if (!url) {
    const c = 'study' in r.icon ? studyIcon(r.icon.study, r.level, 60) : techIcon('stat' in r.icon ? r.icon.stat : 'upgrades', 'stat' in r.icon ? r.level : 0, 60);
    icons.set(key, (url = c.toDataURL()));
  }
  return url;
}
/** Special jobs (strikes and the like) are aimed at a spot on the map: a target mark. */
let target = '';
const powerIcon = (): string => (target ||= techIcon('range', 0, 72).toDataURL());

function costLine(c: Partial<Resources>): HTMLElement {
  const out = h('span', 'tt-cost');
  for (const k of ['food', 'wood', 'gold', 'stone'] as const) {
    if (!c[k]) continue;
    const img = h('img');
    img.src = ICONS[k];
    img.alt = k;
    const pair = h('span');
    pair.append(img, document.createTextNode(String(c[k])));
    out.append(pair);
  }
  return out;
}

export function openTechTree(): void {
  const me: Player | undefined = source?.state.players[source.player];
  const color = me?.color ?? DEFAULT_COLOR;
  let faction = me?.faction ?? FACTIONS[0].id;

  const win = h('div', 'window techtree');
  const head = h('div', 'window-head');
  const people = h('div', 'tt-people');
  const switches = h('div', 'tt-switches');
  const close = h('button', 'window-close', '✕');
  close.title = 'Close (Esc)';
  close.addEventListener('click', () => closeModal('techtree'));
  head.append(h('div', 'window-title', 'Tech tree'), people, switches, close);
  const scroll = h('div', 'tt-scroll');
  const foot = h('div', 'tt-foot');
  win.append(head, scroll, foot);
  const pics = new PictureQueue(scroll, color);

  /** Progress counts only while looking at your own people. */
  const mine = (): Player | null => (me && me.faction === faction ? me : null);
  const learned = (r: ResearchStep) => !!r.tech && (mine()?.tech[r.tech] ?? 0) >= r.level;
  const owned = (kind: EntityKind) => (mine() && source ? source.state.entities.filter((id) => source!.state.c.owner[id] === source!.player && source!.state.c.kind[id] === kind && source!.state.c.construction[id] === undefined).length : 0);

  // ---- The strip at the bottom: everything about the card under the pointer.
  let current: HTMLElement | null = null;
  const describe = (item: TreeItem, row: TreeRow, card: HTMLElement | null) => {
    current?.classList.remove('on');
    current = card;
    card?.classList.add('on');
    for (const e of scroll.querySelectorAll('.kin')) e.classList.remove('kin');
    const text = h('div', 'tt-info');
    const title = h('div', 'tt-info-title');
    title.append(h('b', undefined, item.name), costLine(item.cost));
    text.append(title);
    const line = (label: string, value: string) => {
      const p = h('p');
      p.append(h('span', 'tt-label', label), document.createTextNode(value));
      text.append(p);
    };
    const at = (b: EntityKind) => displayName(b, Math.max(item.era, KINDS[b].minEra ?? 0), faction);
    const pl = mine();
    let art: HTMLElement;
    if (item.type === 'kind') {
      const d = kindDef(item.kind, faction);
      for (const e of scroll.querySelectorAll(`[data-kind="${item.kind}"]`)) e.classList.add('kin');
      art = pics.frameOf(item.kind, item.era, faction, true);
      if (d.isBuilding) line('Get it', item.kind === 'capital' ? 'you start with it; it grows with every era' : `workers build it from the ${ERAS[row.opens].name}${item.from ? '; it takes this form when the era comes' : ''}`);
      else {
        const how = !item.from ? `reach the ${ERAS[item.era].name}` : `it changes by itself in the ${ERAS[item.era].name} (was ${item.from})`;
        line('Get it', `${madeAt(item.kind, faction).map(at).join(' or ')}: ${how}${d.needs ? `; needs the ${at(d.needs)}` : ''}`);
      }
      const stats = [`${maxHpOf(item.kind, item.era, faction)} health`];
      if (d.role) stats.unshift(ROLE_NAME[d.role]);
      if (d.attack?.damage) stats.push(`${Math.round(damageOf(item.kind, item.era, faction))} damage`, `range ${reachOf(d, item.era)}`);
      if (d.heal) stats.push(`heals ${d.heal} a second`);
      const next = d.becomes;
      if (next) line('Later', `in the ${ERAS[next.era].name} those you have become the ${displayName(next.kind, next.era, faction)}`);
      if (d.garrison) stats.push(`holds ${d.garrison}`);
      if (d.popCap) stats.push(`houses ${d.popCap}`);
      if (d.maxOne) stats.push('one at a time');
      line('Stats', stats.join(' · '));
      const { strong, weak } = matchups(item.kind, faction);
      if (strong.length) line('Beats', strong.map((r) => ROLE_NAME[r]).join(', '));
      if (weak.length) line('Beware', weak.map((r) => ROLE_NAME[r]).join(', '));
    } else {
      art = h('div', 'tt-pic glyph');
      const img = h('img');
      img.alt = '';
      img.src = item.type === 'research' ? iconOf(item) : powerIcon();
      art.append(img);
      line('Get it', `${at(row.building)}, from the ${ERAS[item.era].name}${item.type === 'research' && item.tech && item.level > 1 ? ', after the level before it' : ''}`);
      if (item.text) line('Effect', item.text);
    }
    if (pl) line('You', status(item, row, pl));
    foot.replaceChildren(art, text);
  };
  /** In the campaign: the later chapter that brings this, if the story still holds it back. */
  const sealed = (item: TreeItem, row: TreeRow): ChapterDef | null => {
    if (!mine() || !source) return null;
    const s = source.state;
    if (item.type === 'kind') {
      // A later version needs its era as well as the unit itself: whichever comes last.
      const [a, b] = [kindLock(s, item.kind), eraLock(s, item.era)];
      return a && b ? (chapterIndex(a.id) > chapterIndex(b.id) ? a : b) : a ?? b;
    }
    return kindLock(s, row.building) ?? (item.type === 'research' ? researchLock(s, item.era) : null);
  };
  const status = (item: TreeItem, row: TreeRow, pl: Player): string => {
    if (item.type === 'research' && learned(item)) return 'already learned';
    const c = sealed(item, row);
    if (c) return lockText(c);
    if (pl.era < item.era) return `opens in the ${ERAS[item.era].name}`;
    if (item.type === 'kind' && displayName(item.kind, pl.era, faction) !== item.name) return `now the ${displayName(item.kind, pl.era, faction)}`;
    if (item.type === 'kind' && KINDS[item.kind].isBuilding) return owned(item.kind) ? `you have ${owned(item.kind)}` : 'ready to build';
    const b = item.type === 'kind' ? madeAt(item.kind, faction) : [row.building];
    return b.some((k) => owned(k)) ? 'ready' : `first build: ${displayName(b[0], pl.era, faction)}`;
  };
  const hook = (e: HTMLElement, item: TreeItem, row: TreeRow) => {
    const c = sealed(item, row);
    if (c) e.append(lockBadge(c));
    e.addEventListener('mouseenter', () => describe(item, row, e));
    e.addEventListener('focus', () => describe(item, row, e));
  };
  const later = (item: TreeItem, row: TreeRow) => !!mine() && (mine()!.era < item.era || !!sealed(item, row));

  // ---- Cards.
  const kindCard = (item: KindItem, row: TreeRow): HTMLElement => {
    const building = KINDS[item.kind].isBuilding;
    const b = h('button', `tt-card${building ? ' building' : ''}${item.from ? '' : ' new'}${later(item, row) ? ' later' : ''}`);
    b.dataset.kind = item.kind;
    b.append(pics.frameOf(item.kind, item.era, faction), h('span', 'tt-name', item.name));
    hook(b, item, row);
    return b;
  };
  const cellOf = (row: TreeRow, era: number): HTMLElement => {
    const cell = h('div', `tt-cell${mine()?.era === era ? ' now' : ''}`);
    const c = row.cells[era];
    if (c.building && (show.versions || !c.building.from)) cell.append(kindCard(c.building, row));
    const makes = c.makes.filter((m) => m.type === 'power' || show.versions || !m.from);
    if (makes.length) {
      const wrap = h('div', 'tt-makes');
      for (const m of makes) {
        if (m.type === 'kind') wrap.append(kindCard(m, row));
        else {
          const b = h('button', `tt-card new${later(m, row) ? ' later' : ''}`);
          const pic = h('div', 'tt-pic glyph');
          const img = h('img');
          img.alt = '';
          img.src = powerIcon();
          pic.append(img);
          b.append(pic, h('span', 'tt-name', m.name));
          hook(b, m, row);
          wrap.append(b);
        }
      }
      cell.append(wrap);
    }
    if (show.research && c.research.length) {
      const several = new Set(row.cells.flatMap((x) => x.research.map((r) => r.line)).filter(Boolean)).size > 1;
      let wrap = h('div', 'tt-research');
      let line: string | undefined;
      for (const r of c.research) {
        if (several && r.line !== line) {
          // A building with two unit lines: a row of icons for each, by name.
          if (wrap.childElementCount) cell.append(wrap);
          wrap = h('div', 'tt-research');
          wrap.append(h('span', 'tt-line', r.line));
          line = r.line;
        }
        const b = h('button', `tt-chip${learned(r) ? ' done' : ''}${later(r, row) ? ' later' : ''}`);
        b.setAttribute('aria-label', `${r.name}: ${r.text}`);
        const img = h('img');
        img.alt = '';
        img.src = iconOf(r);
        b.append(img);
        hook(b, r, row);
        wrap.append(b);
      }
      cell.append(wrap);
    }
    return cell;
  };

  // ---- The grid.
  const draw = () => {
    current = null;
    // A game of Part One ends before the later eras: they and what they bring stay out of the picture.
    const first = source ? firstEra(source.state) : 0;
    const last = source ? lastEra(source.state) : ERAS.length - 1;
    const at = { x: scroll.scrollLeft, y: scroll.scrollTop };
    const tree = techTree(faction).filter((r) => r.opens <= last);
    const grid = h('div', 'tt-grid');
    grid.style.setProperty('--tt-eras', String(last + 1));
    const top = h('div', 'tt-row tt-eras');
    top.append(h('div', 'tt-side tt-corner', 'Building'));
    ERAS.slice(0, last + 1).forEach((e, i) => {
      const cell = h('div', `tt-era${mine()?.era === i ? ' now' : ''}`);
      cell.append(h('div', 'tt-era-name', e.name));
      if (i > first) {
        const cost = costLine(e.advanceCost);
        cost.title = `Advance from your capital: ${costText(e.advanceCost)}, about ${Math.round(ADVANCE_TIME * factionOf(faction).advanceTime)} seconds`;
        cell.append(cost);
      } else cell.append(h('span', 'tt-cost', i === first ? 'where you begin' : 'already behind you'));
      const shut = mine() && source ? eraLock(source.state, i) : null;
      if (shut) {
        cell.append(lockBadge(shut));
        cell.title = lockText(shut);
      }
      if (mine()?.era === i) cell.append(h('div', 'tt-here', 'Now'));
      top.append(cell);
    });
    grid.append(top);
    let group: TreeGroup | null = null;
    for (const row of tree) {
      if (row.group !== group) {
        group = row.group;
        const g = h('div', 'tt-group');
        g.append(h('span', undefined, GROUP_NAME[group]));
        grid.append(g);
      }
      const line = h('div', 'tt-row');
      line.dataset.row = row.building;
      const era = Math.max(row.opens, mine()?.era ?? 0);
      const name = displayName(row.building, era, faction);
      const side = h('div', 'tt-side');
      side.append(h('div', 'tt-side-name', name), costLine(row.cells[row.opens].building!.cost));
      const n = owned(row.building);
      if (n) side.append(h('div', 'tt-have', `You have ${n}`));
      line.append(side);
      if (row.opens) {
        const wait = h('div', 'tt-wait');
        wait.style.gridColumn = `2 / ${row.opens + 2}`;
        wait.append(h('span', undefined, `Opens in the ${ERAS[row.opens].name}`));
        line.append(wait);
      }
      for (let e = row.opens; e <= last; e++) line.append(cellOf(row, e));
      grid.append(line);
    }
    scroll.replaceChildren(grid);
    scroll.scrollLeft = at.x;
    scroll.scrollTop = at.y;
    const top1 = tree[0];
    describe(top1.cells[mine()?.era ?? 0].building ?? top1.cells[0].building!, top1, null);
  };

  // Only the peoples one can meet in this game: the dynasties, or the powers of Part Two.
  const shown = peoplesOf(partOfFaction(faction));
  const tabs = shown.map((f) => {
    const b = h('button', 'tt-tab', f.name);
    b.addEventListener('click', () => {
      faction = f.id;
      refresh();
    });
    people.append(b);
    return b;
  });
  const refresh = () => {
    tabs.forEach((b, i) => b.classList.toggle('active', shown[i].id === faction));
    draw();
  };
  const toggle = (label: string, key: keyof typeof show) => {
    const l = h('label');
    const box = h('input');
    box.type = 'checkbox';
    box.checked = show[key];
    box.addEventListener('change', () => {
      show[key] = box.checked;
      box.blur();
      draw();
    });
    l.append(box, document.createTextNode(label));
    switches.append(l);
  };
  toggle('Later versions', 'versions');
  toggle('Research', 'research');

  openModal('techtree', win, () => pics.close());
  refresh();
  // Open where it matters: the era being played and the building selected.
  const era = scroll.querySelector<HTMLElement>('.tt-era.now');
  const side = scroll.querySelector<HTMLElement>('.tt-corner')!;
  if (era) scroll.scrollLeft = era.offsetLeft - side.offsetWidth - era.offsetWidth;
  const focus = source?.focus();
  const row = focus && scroll.querySelector<HTMLElement>(`[data-row="${focus}"]`);
  if (row) {
    scroll.scrollTop = row.offsetTop - scroll.querySelector<HTMLElement>('.tt-eras')!.offsetHeight - 8;
    row.classList.add('focus');
  }
}
