import type { CommandQueue } from '../engine/commands';
import type { GameState } from '../engine/state';
import { ERAS } from '../entities/eras';
import { WAYSTONES } from '../entities/frontier';
import type { Camera } from '../render/camera';
import { firstEra } from '../entities/parts';
import { decreeOffer } from '../systems/decrees';

/** How long (ticks) the decree cards stay open by themselves: 25 seconds. */
const CARDS_FOR = 500;

function el(tag: string, cls: string, text = ''): HTMLElement {
  const e = document.createElement(tag);
  e.className = cls;
  if (text) e.textContent = text;
  return e;
}

/**
 * Skirmish extras on the HUD: who holds each waystone (click to look), and the
 * decree cards that appear when the player reaches a new era.
 */
export class FrontierPanel {
  private stones = el('div', 'waystones');
  private decrees = el('div', 'decrees');
  private stoneKey = '';
  private decreeKey = '';
  /** Offer (by its first decree) the player has put off for now. */
  private putOff = '';
  /** The offer on screen, and the tick it came up. */
  private shown = '';
  private since = 0;

  constructor(root: HTMLElement, private cam: Camera, private cmds: CommandQueue, private player: number) {
    root.append(this.stones, this.decrees);
  }

  update(s: GameState): void {
    const list = s.frontier?.stones ?? [];
    const key = list.map((w) => `${w.id}${w.owner}${w.contested}${w.hold > 0 && w.hold < 1 && w.side}`).join();
    if (key !== this.stoneKey) {
      this.stoneKey = key;
      this.stones.replaceChildren();
      for (const w of list) {
        const def = WAYSTONES.find((d) => d.id === w.id)!;
        const holder = s.players[w.owner];
        const claiming = w.hold < 1 && w.hold > 0 && w.side !== w.owner ? s.players[w.side] : undefined;
        const mood = w.contested ? 'Contested!' : holder ? (w.owner === this.player ? (w.hold < 1 ? 'Under threat!' : 'Yours') : 'Enemy') : claiming ? 'Being claimed' : 'Free';
        const b = el('button', `waystone${w.contested || (w.owner === this.player && w.hold < 1) ? ' alert' : ''}`);
        b.title = `${def.name}: ${def.text}. Soldiers standing in the circle claim it. Click to look.`;
        const flag = el('span', 'ws-flag');
        flag.style.background = holder?.color ?? 'transparent';
        const name = el('span', 'ws-name', def.name.replace('Waystone of ', ''));
        name.style.color = def.color;
        b.append(flag, name, el('span', 'ws-mood', mood));
        b.addEventListener('click', () => this.cam.centerOnTile(w.x, w.y));
        this.stones.append(b);
      }
    }

    const offer = s.winner < 0 ? decreeOffer(s, this.player) : null;
    const id = offer?.[0].id ?? '';
    if (id !== this.shown) {
      this.shown = id;
      this.since = s.tick;
    }
    if (s.tick < this.since) this.since = s.tick; // an earlier save was loaded
    // Cards left alone fold away, so they never sit on the battle.
    if (id && this.putOff !== id && s.tick - this.since > CARDS_FOR) this.putOff = id;
    const waiting = s.players[this.player].era - firstEra(s) - s.players[this.player].decrees.length;
    const dKey = `${id}|${this.putOff === id}|${waiting}`;
    if (dKey === this.decreeKey) return;
    this.decreeKey = dKey;
    this.decrees.replaceChildren();
    if (!offer) return;
    if (this.putOff === id) {
      const open = el('button', 'decree-later', waiting > 1 ? `Choose a decree (${waiting} waiting)` : 'Choose a decree (1 waiting)');
      open.addEventListener('click', () => {
        this.putOff = '';
        this.since = s.tick;
        this.update(s);
      });
      this.decrees.append(open);
      return;
    }
    const head = el('div', 'decree-head');
    const later = el('button', 'decree-later', 'Later');
    later.addEventListener('click', () => {
      this.putOff = id;
      this.update(s);
    });
    head.append(el('span', '', `${ERAS[firstEra(s) + s.players[this.player].decrees.length + 1].name}: choose one decree${waiting > 1 ? ` (${waiting} waiting)` : ''}`), later);
    const row = el('div', 'decree-row');
    for (const d of offer) {
      const card = el('button', `decree decree-${d.path.toLowerCase()}`);
      card.append(el('span', 'decree-path', d.path), el('span', 'decree-name', d.name), el('span', 'decree-text', d.text));
      card.addEventListener('click', () => {
        this.cmds.push({ type: 'decree', player: this.player, ids: [], decree: d.id });
        row.classList.add('done'); // no second click before the next tick settles it
      });
      row.append(card);
    }
    this.decrees.append(head, row);
  }
}
