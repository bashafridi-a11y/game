import type { CommandQueue } from '../engine/commands';
import { ResourceKind, Terrain, idx, inBounds } from '../engine/map';
import { populationOf, type EntityId, type GameState, type Resources } from '../engine/state';
import { canAfford } from '../engine/world';
import { ERAS } from '../entities/eras';
import { KINDS, damageOf, kindDef, maxHpOf, unlocked, type EntityKind, type ProductionItem } from '../entities/types';
import { displayName, factionOf } from '../entities/factions';
import { blockReason, costOf, itemCost, itemTime } from '../systems/production';
import { portrait } from './portrait';
import { ICONS } from './icons';
import type { Minimap } from './minimap';
import type { Placement } from './placement';

const TERRAIN_NAME: Record<number, string> = {
  [Terrain.Grass]: 'Grassland',
  [Terrain.Water]: 'Water (impassable)',
  [Terrain.Shore]: 'Shoreline',
};
/** Train/queue hotkeys by button position (avoids the WASD camera keys and F/H/X/L). */
const TRAIN_KEYS = ['q', 'e', 'r', 't', 'g', 'z', 'c', 'v'];
const BUILDS: [EntityKind, string, string][] = [
  ['house', 'q', '+5 population'],
  ['storehouse', 'e', 'resource drop-off'],
  ['barracks', 'r', 'trains soldiers, cavalry and siege'],
  ['farm', 't', 'becomes crop tiles to harvest for food'],
  ['factory', 'g', 'builds armoured vehicles'],
  ['airfield', 'z', 'builds aircraft'],
  ['silo', 'c', 'charges and launches area strikes'],
];
const RES_NAME: Record<number, [string, string]> = {
  [ResourceKind.Tree]: ['Forest', 'Wood'],
  [ResourceKind.Berries]: ['Berry Bush', 'Food'],
  [ResourceKind.Gold]: ['Gold Mine', 'Gold'],
  [ResourceKind.Stone]: ['Stone Quarry', 'Stone'],
};

interface Action {
  key: string;
  label: string;
  cost?: Partial<Resources>;
  hint: string;
  enabled: boolean;
  icon?: HTMLCanvasElement;
  run: () => void;
}

function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls?: string, text?: string): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text !== undefined) e.textContent = text;
  return e;
}

function costText(c: Partial<Resources>): string {
  return (['food', 'wood', 'gold', 'stone'] as const)
    .filter((k) => c[k])
    .map((k) => `${c[k]} ${k}`)
    .join(', ');
}

/** Compact cost for buttons, e.g. "250w 150g". */
function shortCost(c: Partial<Resources>): string {
  return (['food', 'wood', 'gold', 'stone'] as const)
    .filter((k) => c[k])
    .map((k) => `${c[k]}${k[0]}`)
    .join(' ');
}

/**
 * Retro HUD overlay (DOM). Reads game state for display; player actions
 * become Commands. Hotkeys: the letter in [brackets] on each button.
 */
export class Hud {
  private res: Record<'wood' | 'food' | 'gold' | 'stone' | 'pop', HTMLSpanElement> = {} as never;
  private era = el('div', 'era-label');
  private clock = el('div', 'clock');
  private actions = el('div', 'actions');
  private status = el('div', 'status');
  private banner = el('div', 'banner');
  private feed = el('div', 'feed');
  private lastFeedKey = '';
  private lastStatusKey = '';
  private lastActionKey = '';
  private current: Action[] = [];
  private lastPl = { era: 0, faction: '' };
  /** Starts attack-move targeting (wired by main). */
  onAttackMove: (() => void) | null = null;
  /** Starts strike targeting for the selected silo (wired by main). */
  onStrike: (() => void) | null = null;

  constructor(
    root: HTMLElement,
    private player: number,
    minimap: Minimap,
    private cmds: CommandQueue,
    private placement: Placement,
  ) {
    const top = el('div', 'hud-top');
    const resWrap = el('div', 'res-wrap');
    (['wood', 'food', 'gold', 'stone', 'pop'] as const).forEach((k) => {
      const item = el('div', 'res');
      item.title = k === 'pop' ? 'Population (current / max)' : k[0].toUpperCase() + k.slice(1);
      const img = el('img');
      img.src = ICONS[k];
      img.alt = '';
      const v = el('span');
      item.append(img, v);
      resWrap.append(item);
      this.res[k] = v;
    });
    const title = el('div', 'game-title', 'EPOCHS');
    top.append(resWrap, this.era, title, this.clock);

    const bottom = el('div', 'hud-bottom');
    const left = el('div', 'panel panel-actions');
    left.append(el('div', 'panel-title', 'Commands'), this.actions);
    const center = el('div', 'panel panel-status');
    center.append(this.status);
    const right = el('div', 'panel panel-minimap');
    const frame = el('div', 'minimap-frame');
    frame.append(minimap.canvas);
    right.append(frame);
    bottom.append(left, center, right);

    root.append(top, bottom, this.banner, this.feed);

    window.addEventListener('keydown', (e) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const a = this.current.find((x) => x.key === e.key.toLowerCase());
      if (a && a.enabled) {
        e.preventDefault();
        a.run();
      }
    });
  }

  showBanner(text: string): void {
    this.banner.textContent = text;
    this.banner.classList.add('show');
  }

  update(s: GameState, selected: EntityId[], hover: { x: number; y: number } | null): void {
    const p = s.players[this.player];
    for (const k of ['wood', 'food', 'gold', 'stone'] as const) this.res[k].textContent = String(Math.floor(p.resources[k]));
    const pop = populationOf(s, this.player);
    this.res.pop.textContent = `${pop.current} / ${pop.max}`;
    this.res.pop.parentElement!.classList.toggle('capped', pop.current >= pop.max);
    this.era.textContent = ERAS[p.era].name;
    const secs = Math.floor(s.tick / 20);
    this.clock.textContent = `${String(Math.floor(secs / 60)).padStart(2, '0')}:${String(secs % 60).padStart(2, '0')}`;

    this.updateFeed(s);
    const sel = selected.filter((id) => s.c.kind[id] !== undefined);
    const actions = this.buildActions(s, sel);
    const actionKey = actions.map((a) => `${a.label}:${a.enabled}`).join('|') + `|${this.placement.kind}`;
    this.current = actions;
    if (actionKey !== this.lastActionKey) {
      this.lastActionKey = actionKey;
      this.renderActions(actions);
    }
    const statusKey = sel.length
      ? `sel:${sel.join(',')}:${sel.map((id) => `${s.c.health[id]}|${s.c.construction[id]}|${s.c.worker[id]?.carry}|${s.c.production[id]?.queue.join()}|${s.c.production[id]?.ready}|${Math.floor((s.c.production[id]?.progress ?? 0) * 4)}`).join(',')}:${p.era}`
      : `hover:${hover?.x},${hover?.y}`;
    if (statusKey !== this.lastStatusKey) {
      this.lastStatusKey = statusKey;
      this.renderStatus(s, sel, hover);
    }
  }

  private buildActions(s: GameState, sel: EntityId[]): Action[] {
    const own = sel.filter((id) => s.c.owner[id] === this.player);
    if (!own.length) return [];
    const pl = s.players[this.player];
    this.lastPl = pl;
    const first = own[0];
    const kind = s.c.kind[first];
    const out: Action[] = [];
    const train = (b: EntityId, item: ProductionItem, key: string): Action => {
      const next = ERAS[pl.era + 1];
      const cost = itemCost(s, b, item) ?? {};
      const reason = blockReason(s, b, item);
      const label =
        item === 'advance' ? (next ? next.name : 'Final era')
        : item === 'strike' ? 'Charge strike'
        : displayName(item, pl.era, pl.faction);
      let blurb = '';
      if (item === 'unique') blurb = ` · ${factionOf(pl.faction).uniqueBlurb}`;
      else if (item === 'hero') blurb = ` · ${factionOf(pl.faction).heroBlurb} One at a time.`;
      else if (item === 'strike') blurb = ' · Charges one strike; launch it at any spot on the map';
      else if (item === 'healer') blurb = ' · Heals nearby wounded units';
      return {
        key,
        label,
        cost,
        hint: `${item === 'advance' ? `Advance to the ${label}` : item === 'strike' ? label : `Train ${label}`}: ${costText(cost) || 'free'} · ${Math.round(itemTime(item, pl.faction))}s${blurb}${reason ? ` (${reason})` : ''}`,
        enabled: !reason,
        icon: item === 'advance' ? (next ? portrait('capital', pl.era + 1, pl.faction, pl.color, 30) : undefined) : item === 'strike' ? portrait('silo', pl.era, pl.faction, pl.color, 30) : portrait(item, pl.era, pl.faction, pl.color, 30),
        run: () => this.cmds.push({ type: 'train', player: this.player, ids: [b], item }),
      };
    };
    if (s.c.construction[first] !== undefined) return [];
    const def = kindDef(kind, pl.faction);
    if (def.trains) {
      def.trains
        .filter((item) => item === 'advance' || item === 'strike' || unlocked(item, pl.era + 1))
        .forEach((item, i) => out.push(train(first, item, TRAIN_KEYS[i])));
      if (kind === 'silo') {
        const ready = s.c.production[first]?.ready ?? 0;
        out.push({
          key: 'l', label: `Launch strike (${ready})`, hint: 'Pick a target anywhere on the map. Impact after a 3 second warning.', enabled: ready > 0,
          run: () => this.onStrike?.(),
        });
      }
      if (s.c.production[first]?.queue.length)
        out.push({ key: 'x', label: 'Cancel last', hint: 'Cancel the last queued item (full refund)', enabled: true, run: () => this.cmds.push({ type: 'cancel', player: this.player, ids: [first] }) });
    }
    if (own.some((id) => s.c.worker[id])) {
      for (const [k, key, what] of BUILDS) {
        if (!unlocked(k, pl.era)) continue;
        const name = displayName(k, pl.era, pl.faction);
        const cost = costOf(k, pl.faction);
        out.push({
          key,
          label: name,
          cost,
          hint: `Build ${name}: ${costText(cost)} · ${what}`,
          enabled: canAfford(pl.resources, cost),
          icon: portrait(k, pl.era, pl.faction, pl.color, 30),
          run: () => this.placement.start(k),
        });
      }
    }
    if (own.some((id) => s.c.combat[id] && kindDef(s.c.kind[id], pl.faction).speed > 0 && !s.c.worker[id]))
      out.push({ key: 'f', label: 'Attack-move', hint: 'Then click the ground: move there, fighting anything on the way', enabled: true, run: () => this.onAttackMove?.() });
    if (own.some((id) => KINDS[s.c.kind[id]].speed > 0))
      out.push({ key: 'h', label: 'Stop', hint: 'Stop current orders', enabled: true, run: () => this.cmds.push({ type: 'stop', player: this.player, ids: own }) });
    return out;
  }

  private renderActions(list: Action[]): void {
    this.actions.replaceChildren();
    for (let i = 0; i < 12; i++) {
      const a = list[i];
      const b = el('button', 'cmd');
      if (a) {
        if (a.icon) {
          const img = el('img', 'cmd-icon');
          img.src = a.icon.toDataURL();
          img.alt = '';
          b.append(img);
          b.classList.add('has-icon');
        }
        b.append(el('span', 'cmd-label', a.label), el('span', 'cmd-key', a.key.toUpperCase()));
        if (a.cost) b.append(el('span', 'cmd-cost', shortCost(a.cost)));
        b.title = a.hint;
        b.disabled = !a.enabled;
        b.addEventListener('click', () => a.enabled && a.run());
        if (this.placement.kind && a.label === displayName(this.placement.kind, this.lastPl.era, this.lastPl.faction)) b.classList.add('active');
      } else {
        b.disabled = true;
        b.classList.add('empty');
      }
      this.actions.append(b);
    }
  }

  private renderStatus(s: GameState, selected: EntityId[], hover: { x: number; y: number } | null): void {
    this.status.replaceChildren();
    if (selected.length === 1) {
      const id = selected[0];
      const kind = s.c.kind[id];
      const owner = s.players[s.c.owner[id]];
      const def = kindDef(kind, owner.faction);
      const hp = Math.ceil(s.c.health[id]);
      const max = maxHpOf(kind, owner.era, owner.faction);
      const name = displayName(kind, owner.era, owner.faction);
      const pic = portrait(kind, owner.era, owner.faction, owner.color, 72);
      const frame = el('div', 'portrait');
      const img = el('img');
      img.src = pic.toDataURL();
      frame.append(img);
      this.status.append(frame);
      const head = el('div', 'status-name', name);
      const sub = el('div', 'status-sub', `${owner.name} · ${factionOf(owner.faction).name}`);
      sub.style.color = owner.color;
      const bar = el('div', 'hp-bar');
      const fill = el('div', 'hp-fill');
      fill.style.width = `${(hp / max) * 100}%`;
      bar.append(fill);
      const bits = [`HP ${hp} / ${max}`];
      if (def.heal) bits.push(`Heals ${def.heal}/s`);
      else if (def.attack) bits.push(`Attack ${damageOf(kind, owner.era, owner.faction).toFixed(1).replace(/\.0$/, '')}`, `Range ${def.attack.range}`);
      if (def.flying) bits.push('Flying');
      bits.push(`Sight ${def.sight}`);
      if (def.popCap) bits.push(`Housing +${def.popCap}`);
      this.status.append(head, sub, bar, el('div', 'status-stats', bits.join('   ·   ')));
      const cons = s.c.construction[id];
      if (cons !== undefined) this.status.append(this.progress(`Under construction`, cons));
      const w = s.c.worker[id];
      if (w) {
        const what = w.task === 'idle' ? 'Idle' : w.task === 'build' ? 'Building' : `Gathering ${s.map.resource[idx(s.map, w.resX, w.resY)] ? RES_NAME[s.map.resource[idx(s.map, w.resX, w.resY)]][1].toLowerCase() : w.carryKind ?? ''}`;
        this.status.append(el('div', 'status-stats', `${what}${w.carry ? `   ·   Carrying ${w.carry} ${w.carryKind}` : ''}`));
      }
      const pr = s.c.production[id];
      if (kind === 'silo' && pr) this.status.append(el('div', 'status-stats', `Strikes ready: ${pr.ready}`));
      if (pr && pr.queue.length) {
        const item = pr.queue[0];
        const total = itemTime(item, owner.faction);
        const label = item === 'advance' ? `Advancing to ${ERAS[owner.era + 1]?.name}` : item === 'strike' ? 'Charging strike' : `Training ${displayName(item, owner.era, owner.faction)}`;
        const pop = populationOf(s, owner.id);
        const housed = item !== 'advance' && item !== 'strike' && pop.current >= pop.max;
        this.status.append(this.progress(housed ? `${label} (need more houses)` : label, pr.progress / total));
        if (pr.queue.length > 1) this.status.append(el('div', 'status-coords', `Queued: ${pr.queue.slice(1).map((q) => (q === 'advance' ? 'Advance' : q === 'strike' ? 'Strike' : displayName(q, owner.era, owner.faction))).join(', ')}`));
      }
      return;
    }
    if (selected.length > 1) {
      const counts = new Map<string, number>();
      for (const id of selected) {
        const o = s.players[s.c.owner[id]];
        const n = displayName(s.c.kind[id], o.era, o.faction);
        counts.set(n, (counts.get(n) ?? 0) + 1);
      }
      this.status.append(el('div', 'status-name', `${selected.length} selected`));
      this.status.append(el('div', 'status-stats', [...counts].map(([n, c]) => `${c} × ${n}`).join('   ·   ')));
      return;
    }
    if (hover && inBounds(s.map, hover.x, hover.y)) {
      const i = idx(s.map, hover.x, hover.y);
      const r = s.map.resource[i];
      if (r !== ResourceKind.None) {
        const [n, kind] = RES_NAME[r];
        this.status.append(el('div', 'status-name', n), el('div', 'status-stats', `${kind}: ${s.map.amount[i]} remaining`));
      } else {
        this.status.append(el('div', 'status-name', TERRAIN_NAME[s.map.terrain[i]]));
      }
      this.status.append(el('div', 'status-coords', `Tile ${hover.x}, ${hover.y}`));
      return;
    }
    this.status.append(el('div', 'status-empty', 'Nothing selected'));
  }

  /** Commander chatter and warnings addressed to this player; each line fades after ~14s. */
  private updateFeed(s: GameState): void {
    const live = s.messages.filter((m) => (m.to === this.player || m.to === -1) && m.from !== this.player && s.tick - m.tick < 20 * 14).slice(-5);
    const key = live.map((m) => `${m.tick}:${m.text}`).join('|');
    if (key === this.lastFeedKey) return;
    this.lastFeedKey = key;
    this.feed.replaceChildren();
    for (const m of live) {
      const line = el('div', m.from < 0 ? 'feed-line feed-warn' : 'feed-line');
      if (m.from >= 0) {
        const pl = s.players[m.from];
        const who = el('span', 'feed-who', `${kindDef('hero', pl.faction).name}: `);
        who.style.color = pl.color;
        line.append(who);
      }
      line.append(document.createTextNode(m.text));
      this.feed.append(line);
    }
  }

  private progress(label: string, frac: number): HTMLElement {
    const wrap = el('div', 'progress');
    wrap.append(el('div', 'progress-label', `${label} · ${Math.floor(frac * 100)}%`));
    const bar = el('div', 'progress-bar');
    const fill = el('div', 'progress-fill');
    fill.style.width = `${Math.min(100, frac * 100)}%`;
    bar.append(fill);
    wrap.append(bar);
    return wrap;
  }
}
