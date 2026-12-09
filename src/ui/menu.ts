import { DEFAULT_DIFFICULTY, DIFFICULTIES } from '../entities/difficulty';
import { FACTIONS } from '../entities/factions';
import { kindDef } from '../entities/types';
import { openControls } from './controls';
import { openManual } from './manual';
import { modalOpen } from './modal';
import { confirmQuit } from './quit';
import { MAP_TYPES } from '../entities/maptypes';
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
 * New-game setup screen: your people, the opponent's people (or random), the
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
    faction: FACTIONS.some((f) => f.id === saved?.faction) ? saved!.faction! : FACTIONS[0].id,
    opponent: saved?.opponent && (saved.opponent === 'random' || FACTIONS.some((f) => f.id === saved.opponent)) ? saved.opponent : 'random',
    difficulty: typeof saved?.difficulty === 'number' && DIFFICULTIES[saved.difficulty] ? saved.difficulty : DEFAULT_DIFFICULTY,
    map: [options.initialMap, saved?.map].find((m) => MAP_TYPES.some((t) => t.id === m)) ?? MAP_TYPES[0].id,
  };

  return new Promise((resolve) => {
    const wrap = div('menu setup');
    const title = div('menu-title', 'EPOCHS');
    const sub = div('menu-sub', 'From the Stone Age to the Nuclear Era.');

    // --- Your people.
    const cards = div('menu-cards');
    const cardEls = new Map<string, HTMLElement>();
    FACTIONS.forEach((f, i) => {
      const card = document.createElement('button');
      card.className = 'menu-card';
      card.dataset.faction = f.id;
      const ul = document.createElement('ul');
      for (const b of f.bonusText) {
        const li = document.createElement('li');
        li.textContent = b;
        ul.append(li);
      }
      card.append(div('menu-card-key', String(i + 1)), div('menu-card-name', f.name), div('menu-card-motto', `“${f.motto}”`), ul, div('menu-card-hero', `Hero: ${kindDef('hero', f.id).name}`), div('menu-card-unique', f.uniqueBlurb));
      card.addEventListener('click', () => {
        pick.faction = f.id;
        refresh();
      });
      cardEls.set(f.id, card);
      cards.append(card);
    });

    // --- Opponent and difficulty.
    const opts = div('setup-opts');
    const oppRow = div('setup-row');
    oppRow.append(div('setup-label', 'Opponent'));
    const oppChips = div('chips');
    const oppEls = new Map<string, HTMLButtonElement>();
    for (const id of ['random', ...FACTIONS.map((f) => f.id)]) {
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
    const landBlurb = div('setup-blurb');
    opts.append(landRow, landBlurb, oppRow, diffRow, diffBlurb);

    // --- Buttons.
    const actions = div('setup-actions');
    const campaign = button('Campaign', 'menu-btn campaign');
    campaign.dataset.tag = 'campaign';
    campaign.title = 'The Long Road: the story of Hollowmere in fifteen chapters, from the Stone Age to the Nuclear Era';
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
    quit.title = 'Close Epochs';
    quit.dataset.tag = 'quit';
    quit.addEventListener('click', () => confirmQuit());
    actions.append(quit);
    const hint = div('setup-hint', firstTime ? 'New to Epochs? Start with Training: a short guided mission that teaches the basics.' : 'Keys 1 to 4 pick your people · Enter starts');
    if (firstTime) training.classList.add('glow');

    const refresh = () => {
      for (const [id, el] of cardEls) el.classList.toggle('active', id === pick.faction);
      if (pick.opponent === pick.faction) pick.opponent = 'random';
      for (const [id, el] of oppEls) {
        el.classList.toggle('active', id === pick.opponent);
        el.disabled = id === pick.faction;
      }
      diffEls.forEach((el, i) => el.classList.toggle('active', i === pick.difficulty));
      diffBlurb.textContent = DIFFICULTIES[pick.difficulty].blurb;
      for (const [id, el] of landEls) el.classList.toggle('active', id === pick.map);
      landBlurb.textContent = MAP_TYPES.find((m) => m.id === pick.map)!.blurb;
    };
    const go = (mode: GameSetup['mode']) => {
      window.removeEventListener('keydown', onKey);
      store()?.setItem(STORE, JSON.stringify({ faction: pick.faction, opponent: pick.opponent, difficulty: pick.difficulty, map: pick.map }));
      wrap.remove();
      resolve({ ...pick, mode });
    };
    training.addEventListener('click', () => go('training'));
    campaign.addEventListener('click', async () => {
      wrap.style.display = 'none';
      const got = await showCampaignMenu(root);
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
      if (n >= 1 && n <= FACTIONS.length) {
        pick.faction = FACTIONS[n - 1].id;
        refresh();
      } else if (e.key === 'Enter') go('skirmish');
      else if (e.key === 'F1') {
        e.preventDefault();
        openManual();
      }
    };
    window.addEventListener('keydown', onKey);
    refresh();
    wrap.append(title, sub, div('setup-label big', 'Choose your people'), cards, opts, actions, hint);
    root.append(wrap);
  });
}

/** The opponent's faction for a setup: the chosen one, or a seeded pick among the others. */
export function opponentFaction(setup: Pick<GameSetup, 'faction' | 'opponent'>, seed: number): string {
  if (setup.opponent !== 'random' && setup.opponent !== setup.faction) return setup.opponent;
  const others = FACTIONS.filter((f) => f.id !== setup.faction);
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
