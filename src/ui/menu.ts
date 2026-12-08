import { FACTIONS } from '../entities/factions';
import { kindDef } from '../entities/types';
import { MAP_TYPES } from '../entities/maptypes';

/**
 * Start screen: pick the land, then a faction. Resolves with both choices.
 * Pure DOM; the game is created only after a choice is made.
 */
export function showFactionMenu(root: HTMLElement, initialMap = MAP_TYPES[0].id): Promise<{ faction: string; map: string }> {
  return new Promise((resolve) => {
    const wrap = document.createElement('div');
    wrap.className = 'menu';
    const title = document.createElement('div');
    title.className = 'menu-title';
    title.textContent = 'EPOCHS';
    const sub = document.createElement('div');
    sub.className = 'menu-sub';
    sub.textContent = 'From the Stone Age to the Nuclear Era. Choose your land and your people.';
    // Land: one chip per map type, with its description underneath.
    let map = MAP_TYPES.some((m) => m.id === initialMap) ? initialMap : MAP_TYPES[0].id;
    const lands = document.createElement('div');
    lands.className = 'menu-lands';
    const blurb = document.createElement('div');
    blurb.className = 'menu-land-blurb';
    const chips = MAP_TYPES.map((m) => {
      const chip = document.createElement('button');
      chip.className = 'menu-land';
      chip.textContent = m.name;
      chip.addEventListener('click', () => choose(m.id));
      lands.append(chip);
      return chip;
    });
    const choose = (id: string) => {
      map = id;
      MAP_TYPES.forEach((m, i) => chips[i].classList.toggle('on', m.id === id));
      blurb.textContent = MAP_TYPES.find((m) => m.id === id)!.blurb;
    };
    choose(map);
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
    const pick = (id: string) => {
      window.removeEventListener('keydown', onKey);
      wrap.remove();
      resolve({ faction: id, map });
    };
    window.addEventListener('keydown', onKey);
    wrap.append(title, sub, lands, blurb, cards);
    root.append(wrap);
  });
}
