import { DEFAULT_DIFFICULTY, DIFFICULTIES } from '../entities/difficulty';
import { FACTIONS, ORIGINALS, displayName, factionOf, partOfFaction, peoplesOf, type FactionDef } from '../entities/factions';
import { PARTS, partOf, type PartId } from '../entities/parts';
import { NATIONS } from '../entities/nations';
import { POWERS } from '../entities/powers';
import { KINDS, kindDef } from '../entities/types';
import { openControls } from './controls';
import { openManual } from './manual';
import { modalOpen } from './modal';
import { confirmQuit } from './quit';
import { MAP_SIZES, MAP_TYPES, mapSizeOf } from '../entities/maptypes';
import { showCampaignMenu } from './campaign';

export interface GameSetup {
  /** 'load': a saved game was picked; the caller already holds it. */
  mode: 'skirmish' | 'training' | 'load' | 'campaign';
  /** Story chapter id (mode 'campaign'). */
  mission?: string;
  faction: string;
  /** Opponent faction id, or 'random'. */
  opponent: string;
  difficulty: number;
  /** Land type id (entities/maptypes.ts). */
  map: string;
  /** Map size id (entities/maptypes.ts). */
  size?: string;
  /** Which part of the game a skirmish plays (entities/parts.ts); absent = every era. */
  part?: PartId;
}

const STORE = 'epochs.setup.v1';
export const TRAINED_KEY = 'epochs.trainingSeen';

function store(): Storage | null {
  try {
    return typeof localStorage !== 'undefined' ? localStorage : null;
  } catch {
    return null;
  }
}

/**
 * New-game setup screen: the part of the game, your people, the opponent's people (or random), the
 * difficulty, plus Training, Help and Controls. Resolves when a game starts.
 * Pure DOM; the game is created only after a choice is made.
 */
export function showSetupMenu(root: HTMLElement, options: { onLoad?: () => Promise<boolean>; initialMap?: string } = {}): Promise<GameSetup> {
  const saved = (() => {
    try {
      return JSON.parse(store()?.getItem(STORE) ?? 'null') as Partial<GameSetup> | null;
    } catch {
      return null;
    }
  })();
  const firstTime = !store()?.getItem(TRAINED_KEY);
  const pick: GameSetup = {
    mode: 'skirmish',
    faction: FACTIONS.some((f) => f.id === saved?.faction) ? saved!.faction! : NATIONS[0].id,
    opponent: saved?.opponent && (saved.opponent === 'random' || FACTIONS.some((f) => f.id === saved.opponent)) ? saved.opponent : 'random',
    difficulty: typeof saved?.difficulty === 'number' && DIFFICULTIES[saved.difficulty] ? saved.difficulty : DEFAULT_DIFFICULTY,
    map: [options.initialMap, saved?.map].find((m) => MAP_TYPES.some((t) => t.id === m)) ?? MAP_TYPES[0].id,
    size: mapSizeOf(saved?.size).id,
    part: partOf(saved?.part)?.id ?? 1,
  };

  return new Promise((resolve) => {
    const wrap = div('menu setup');
    const title = div('menu-title', 'NATIONS THROUGH FIRE');
    const sub = div('menu-sub', 'From the first fire to today, in two parts.');

    // --- The part of the game.
    const parts = div('parts');
    const partEls = PARTS.map((p) => {
      const b = button('', 'menu-card part-card');
      b.dataset.part = String(p.id);
      b.append(div('part-kicker', p.name), div('part-title', p.title), div('menu-card-style', p.blurb));
      b.addEventListener('click', () => {
        pick.part = p.id;
        refresh();
      });
      parts.append(b);
      return b;
    });

    // --- Your people: a tile each, and a panel that tells about the one picked.
    const people = div('people');
    const list = div('people-list');
    const cardEls = new Map<string, HTMLElement>();
    for (const [heading, group] of [['The dynasties', NATIONS], ['Original peoples', ORIGINALS], ['The powers', POWERS]] as const) {
      const block = div('people-block');
      block.dataset.part = group === POWERS ? '2' : '1';
      const tiles = div(group.length === 4 ? 'people-tiles four' : 'people-tiles');
      for (const f of group) {
        const card = button('', 'menu-card');
        card.dataset.faction = f.id;
        card.append(div('menu-card-key', String(peoplesOf(f.part).indexOf(f) + 1)), div('menu-card-name', f.name), div('menu-card-style', f.style));
        card.addEventListener('click', () => {
          pick.faction = f.id;
          refresh();
        });
        cardEls.set(f.id, card);
        tiles.append(card);
      }
      block.append(div('people-group', heading), tiles);
      list.append(block);
    }
    const about = div('people-about');
    const tell = (f: FactionDef) => {
      const ul = document.createElement('ul');
      for (const b of f.bonusText) {
        const li = document.createElement('li');
        li.textContent = b;
        ul.append(li);
      }
      const fact = (label: string, text: string) => {
        const p = div('people-fact');
        const b = document.createElement('b');
        b.textContent = label;
        p.append(b, ` ${text}`);
        return p;
      };
      const engine = displayName('signature', f.part === 2 ? PARTS[1].first : KINDS.signature.minEra ?? 0, f.id);
      about.replaceChildren(
        div('menu-card-name', f.name), div('menu-card-motto', `“${f.motto}”`), ul,
        fact('Leader:', f.heroBlurb), fact(`${kindDef('unique', f.id).name}:`, f.uniqueBlurb), fact(`${engine}:`, f.engineBlurb),
      );
    };
    people.append(list, about);

    // --- Opponent and difficulty.
    const opts = div('setup-opts');
    const oppRow = div('setup-row');
    oppRow.append(div('setup-label', 'Opponent'));
    const oppChips = div('chips');
    const oppEls = new Map<string, HTMLButtonElement>();
    for (const id of ['random', ...peoplesOf(1).map((f) => f.id), ...peoplesOf(2).map((f) => f.id)]) {
      const b = chip(id === 'random' ? 'Random' : FACTIONS.find((f) => f.id === id)!.name);
      b.dataset.opponent = id;
      b.addEventListener('click', () => {
        pick.opponent = id;
        refresh();
      });
      oppEls.set(id, b);
      oppChips.append(b);
    }
    oppRow.append(oppChips);
    const diffRow = div('setup-row');
    diffRow.append(div('setup-label', 'Difficulty'));
    const diffChips = div('chips');
    const diffEls: HTMLButtonElement[] = [];
    DIFFICULTIES.forEach((d, i) => {
      const b = chip(d.name);
      b.dataset.difficulty = d.id;
      b.title = d.blurb;
      b.addEventListener('click', () => {
        pick.difficulty = i;
        refresh();
      });
      diffEls.push(b);
      diffChips.append(b);
    });
    const diffBlurb = div('setup-blurb');
    diffRow.append(diffChips);
    // Land: one chip per map type, with its description underneath.
    const landRow = div('setup-row');
    landRow.append(div('setup-label', 'Land'));
    const landChips = div('chips');
    const landEls = new Map<string, HTMLButtonElement>();
    for (const m of MAP_TYPES) {
      const b = chip(m.name);
      b.dataset.map = m.id;
      b.title = m.blurb;
      b.addEventListener('click', () => {
        pick.map = m.id;
        refresh();
      });
      landEls.set(m.id, b);
      landChips.append(b);
    }
    landRow.append(landChips);
    // Size: how far apart the homes lie.
    const sizeRow = div('setup-row');
    sizeRow.append(div('setup-label', 'Map size'));
    const sizeChips = div('chips');
    const sizeEls = new Map<string, HTMLButtonElement>();
    for (const m of MAP_SIZES) {
      const b = chip(m.name);
      b.dataset.size = m.id;
      b.title = m.blurb;
      b.addEventListener('click', () => {
        pick.size = m.id;
        refresh();
      });
      sizeEls.set(m.id, b);
      sizeChips.append(b);
    }
    sizeRow.append(sizeChips);
    const landBlurb = div('setup-blurb');
    opts.append(landRow, sizeRow, landBlurb, oppRow, diffRow, diffBlurb);

    // --- Buttons.
    const actions = div('setup-actions');
    const campaign = button('Campaign', 'menu-btn campaign');
    campaign.dataset.tag = 'campaign';
    campaign.title = 'The Long Road: the story of Hollowmere in twenty chapters and two parts';
    const training = button('Training', 'menu-btn training');
    training.title = 'A guided first mission that teaches you to play';
    const help = button('How to play', 'menu-btn');
    const controls = button('Controls', 'menu-btn');
    const start = button('Start game ▸', 'menu-btn primary');
    start.title = 'Enter';
    actions.append(campaign, training, help, controls);
    if (options.onLoad) {
      const load = button('Load game', 'menu-btn');
      load.dataset.tag = 'load';
      load.addEventListener('click', async () => {
        if (await options.onLoad!()) go('load');
      });
      actions.append(load);
    }
    actions.append(start);
    const quit = button('Quit', 'menu-btn quit');
    quit.title = 'Close Nations Through Fire';
    quit.dataset.tag = 'quit';
    quit.addEventListener('click', () => confirmQuit());
    actions.append(quit);
    const hint = div('setup-hint', firstTime ? 'New to Nations Through Fire? Start with Training: a short guided mission that teaches the basics.' : 'Keys 1 to 9 pick your people · Enter starts');
    if (firstTime) training.classList.add('glow');

    // Each part has its own peoples: coming back to one finds the choice made there before.
    const chosen = new Map<PartId | undefined, { faction: string; opponent: string }>();
    const refresh = () => {
      if (partOfFaction(pick.faction) !== pick.part) Object.assign(pick, chosen.get(pick.part) ?? { faction: peoplesOf(pick.part)[0].id, opponent: 'random' });
      if (pick.opponent === pick.faction || (pick.opponent !== 'random' && partOfFaction(pick.opponent) !== pick.part)) pick.opponent = 'random';
      chosen.set(pick.part, { faction: pick.faction, opponent: pick.opponent });
      partEls.forEach((el, i) => el.classList.toggle('active', PARTS[i].id === pick.part));
      for (const [id, el] of cardEls) el.classList.toggle('active', id === pick.faction);
      tell(factionOf(pick.faction));
      for (const block of list.children as HTMLCollectionOf<HTMLElement>) block.hidden = block.dataset.part !== String(pick.part);
      for (const [id, el] of oppEls) {
        el.classList.toggle('active', id === pick.opponent);
        el.disabled = id === pick.faction;
        el.hidden = id !== 'random' && partOfFaction(id) !== pick.part;
      }
      diffEls.forEach((el, i) => el.classList.toggle('active', i === pick.difficulty));
      diffBlurb.textContent = DIFFICULTIES[pick.difficulty].blurb;
      for (const [id, el] of landEls) el.classList.toggle('active', id === pick.map);
      for (const [id, el] of sizeEls) el.classList.toggle('active', id === pick.size);
      landBlurb.textContent = `${MAP_TYPES.find((m) => m.id === pick.map)!.blurb} ${mapSizeOf(pick.size).blurb}`;
    };
    const go = (mode: GameSetup['mode']) => {
      window.removeEventListener('keydown', onKey);
      store()?.setItem(STORE, JSON.stringify({ faction: pick.faction, opponent: pick.opponent, difficulty: pick.difficulty, map: pick.map, size: pick.size, part: pick.part }));
      wrap.remove();
      resolve({ ...pick, mode });
    };
    training.addEventListener('click', () => go('training'));
    campaign.addEventListener('click', async () => {
      wrap.style.display = 'none';
      const got = await showCampaignMenu(root, pick.part);
      if (!got) {
        wrap.style.display = '';
        return;
      }
      window.removeEventListener('keydown', onKey);
      wrap.remove();
      resolve({ ...pick, mode: 'campaign', mission: got.id, difficulty: got.difficulty });
    });
    help.addEventListener('click', () => openManual());
    controls.addEventListener('click', () => openControls());
    start.addEventListener('click', () => go('skirmish'));
    const onKey = (e: KeyboardEvent) => {
      if (modalOpen() || document.querySelector('.save-screen') || document.querySelector('.menu.campaign')) return;
      const n = Number(e.key);
      const order = peoplesOf(pick.part);
      if (n >= 1 && n <= order.length) {
        pick.faction = order[n - 1].id;
        refresh();
      } else if (e.key === 'Enter') go('skirmish');
      else if (e.key === 'F1') {
        e.preventDefault();
        openManual();
      }
    };
    window.addEventListener('keydown', onKey);
    refresh();
    wrap.append(title, sub, parts, div('setup-label big', 'Choose your people'), people, opts, actions, hint);
    root.append(wrap);
  });
}

/** The opponent's faction for a setup: the chosen one, or a seeded pick among the others of the same part. */
export function opponentFaction(setup: Pick<GameSetup, 'faction' | 'opponent'>, seed: number): string {
  if (setup.opponent !== 'random' && setup.opponent !== setup.faction) return setup.opponent;
  const others = peoplesOf(partOfFaction(setup.faction)).filter((f) => f.id !== setup.faction);
  return others[seed % others.length].id;
}

function div(cls: string, text?: string): HTMLDivElement {
  const d = document.createElement('div');
  d.className = cls;
  if (text !== undefined) d.textContent = text;
  return d;
}

function button(text: string, cls: string): HTMLButtonElement {
  const b = document.createElement('button');
  b.className = cls;
  b.textContent = text;
  return b;
}

function chip(text: string): HTMLButtonElement {
  return button(text, 'chip');
}
