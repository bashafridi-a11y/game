import { FACTIONS } from '../entities/factions';
import { kindDef } from '../entities/types';

/**
 * Start screen: pick a faction. Resolves with the chosen faction id.
 * Pure DOM; the game is created only after a choice is made. With `onLoad`, a
 * Load Game button opens the save list; if a save is picked the menu closes and
 * resolves with null (the caller already has the loaded game).
 */
export function showFactionMenu(root: HTMLElement, opts: { onLoad?: () => Promise<boolean> } = {}): Promise<string | null> {
  return new Promise((resolve) => {
    const wrap = document.createElement('div');
    wrap.className = 'menu';
    const title = document.createElement('div');
    title.className = 'menu-title';
    title.textContent = 'EPOCHS';
    const sub = document.createElement('div');
    sub.className = 'menu-sub';
    sub.textContent = 'From the Stone Age to the Nuclear Era. Choose your people.';
    const cards = document.createElement('div');
    cards.className = 'menu-cards';
    FACTIONS.forEach((f, i) => {
      const card = document.createElement('button');
      card.className = 'menu-card';
      const h = document.createElement('div');
      h.className = 'menu-card-name';
      h.textContent = f.name;
      const motto = document.createElement('div');
      motto.className = 'menu-card-motto';
      motto.textContent = `“${f.motto}”`;
      const ul = document.createElement('ul');
      for (const b of f.bonusText) {
        const li = document.createElement('li');
        li.textContent = b;
        ul.append(li);
      }
      const hero = document.createElement('div');
      hero.className = 'menu-card-hero';
      hero.textContent = `Hero: ${kindDef('hero', f.id).name}`;
      const key = document.createElement('div');
      key.className = 'menu-card-key';
      key.textContent = String(i + 1);
      card.append(key, h, motto, ul, hero);
      card.addEventListener('click', () => pick(f.id));
      cards.append(card);
    });
    const onKey = (e: KeyboardEvent) => {
      const n = Number(e.key);
      if (n >= 1 && n <= FACTIONS.length) pick(FACTIONS[n - 1].id);
    };
    const pick = (id: string | null) => {
      window.removeEventListener('keydown', onKey);
      wrap.remove();
      resolve(id);
    };
    window.addEventListener('keydown', onKey);
    wrap.append(title, sub, cards);
    if (opts.onLoad) {
      const load = document.createElement('button');
      load.className = 'menu-load';
      load.textContent = 'Load Game';
      let open = false;
      load.addEventListener('click', async () => {
        if (open) return;
        open = true;
        window.removeEventListener('keydown', onKey);
        const ok = await opts.onLoad!();
        open = false;
        if (ok) pick(null);
        else window.addEventListener('keydown', onKey);
      });
      wrap.append(load);
    }
    root.append(wrap);
  });
}
