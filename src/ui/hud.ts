import type { CommandQueue } from '../engine/commands';
import { ResourceKind, Terrain, idx, inBounds } from '../engine/map';
import { populationOf, type EntityId, type GameState, type Resources } from '../engine/state';
import { canAfford } from '../engine/world';
import { ERAS, eraName } from '../entities/eras';
import { ADVANCE_TIME, KINDS, damageOf, maxHpOf, type EntityKind, type ProductionItem } from '../entities/types';
import { ICONS } from './icons';
import type { Minimap } from './minimap';
import type { Placement } from './placement';

const TERRAIN_NAME: Record<number, string> = {
  [Terrain.Grass]: 'Grassland',
  [Terrain.Water]: 'Water (impassable)',
  [Terrain.Shore]: 'Shoreline',
};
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
  private lastStatusKey = '';
  private lastActionKey = '';
  private current: Action[] = [];
  /** Starts attack-move targeting (wired by main). */
  onAttackMove: (() => void) | null = null;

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

    root.append(top, bottom, this.banner);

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

    const sel = selected.filter((id) => s.c.kind[id] !== undefined);
    const actions = this.buildActions(s, sel);
    const actionKey = actions.map((a) => `${a.label}:${a.enabled}`).join('|') + `|${this.placement.kind}`;
    this.current = actions;
    if (actionKey !== this.lastActionKey) {
      this.lastActionKey = actionKey;
      this.renderActions(actions);
    }
    const statusKey = sel.length
      ? `sel:${sel.join(',')}:${sel.map((id) => `${s.c.health[id]}|${s.c.construction[id]}|${s.c.worker[id]?.carry}|${s.c.production[id]?.queue.join()}|${Math.floor((s.c.production[id]?.progress ?? 0) * 4)}`).join(',')}:${p.era}`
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
    const first = own[0];
    const kind = s.c.kind[first];
    const out: Action[] = [];
    const train = (b: EntityId, item: ProductionItem, key: string): Action => {
      const next = ERAS[pl.era + 1];
      const cost = item === 'advance' ? next?.advanceCost ?? {} : KINDS[item].cost;
      const busy = item === 'advance' && s.entities.some((id) => s.c.owner[id] === this.player && s.c.production[id]?.queue.includes('advance'));
      const queueFull = (s.c.production[b]?.queue.length ?? 0) >= 5;
      const label = item === 'advance' ? (next ? `Advance to ${next.name}` : 'Final era') : `Train ${eraName(item, pl.era, KINDS[item].name)}`;
      const time = item === 'advance' ? ADVANCE_TIME : KINDS[item].buildTime;
      return {
        key,
        label,
        cost,
        hint: `${label}: ${costText(cost) || 'free'} · ${time}s${busy ? ' (already advancing)' : ''}`,
        enabled: !!(item !== 'advance' || next) && canAfford(pl.resources, cost) && !busy && !queueFull && s.c.construction[b] === undefined,
        run: () => this.cmds.push({ type: 'train', player: this.player, ids: [b], item }),
      };
    };
    if (s.c.construction[first] !== undefined) return [];
    if (KINDS[kind].trains) {
      const keys = ['q', 'e', 'r'];
      KINDS[kind].trains!.forEach((item, i) => out.push(train(first, item, keys[i])));
      if (s.c.production[first]?.queue.length)
        out.push({ key: 'x', label: 'Cancel last', hint: 'Cancel the last queued item (full refund)', enabled: true, run: () => this.cmds.push({ type: 'cancel', player: this.player, ids: [first] }) });
    }
    if (own.some((id) => s.c.worker[id])) {
      const build: [EntityKind, string][] = [
        ['house', 'q'],
        ['storehouse', 'e'],
        ['barracks', 'r'],
      ];
      for (const [k, key] of build) {
        const name = eraName(k, pl.era, KINDS[k].name);
        out.push({
          key,
          label: `Build ${name}`,
          cost: KINDS[k].cost,
          hint: `Build ${name}: ${costText(KINDS[k].cost)}${k === 'house' ? ' · +5 population' : k === 'storehouse' ? ' · resource drop-off' : ' · trains soldiers'}`,
          enabled: canAfford(pl.resources, KINDS[k].cost),
          run: () => this.placement.start(k),
        });
      }
    }
    if (own.some((id) => s.c.combat[id] && KINDS[s.c.kind[id]].speed > 0 && !s.c.worker[id]))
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
        b.append(el('span', 'cmd-label', a.label), el('span', 'cmd-key', a.key.toUpperCase()));
        if (a.cost) b.append(el('span', 'cmd-cost', costText(a.cost)));
        b.title = a.hint;
        b.disabled = !a.enabled;
        b.addEventListener('click', () => a.enabled && a.run());
        if (this.placement.kind && a.label.toLowerCase().includes(KINDS[this.placement.kind].name.toLowerCase())) b.classList.add('active');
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
      const def = KINDS[kind];
      const owner = s.players[s.c.owner[id]];
      const hp = Math.ceil(s.c.health[id]);
      const max = maxHpOf(kind, owner.era);
      const name = eraName(kind, owner.era, def.name);
      const head = el('div', 'status-name', name);
      const sub = el('div', 'status-sub', owner.name);
      sub.style.color = owner.color;
      const bar = el('div', 'hp-bar');
      const fill = el('div', 'hp-fill');
      fill.style.width = `${(hp / max) * 100}%`;
      bar.append(fill);
      const bits = [`HP ${hp} / ${max}`];
      if (def.attack) bits.push(`Attack ${damageOf(kind, owner.era).toFixed(1).replace(/\.0$/, '')}`, `Range ${def.attack.range}`);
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
      if (pr && pr.queue.length) {
        const item = pr.queue[0];
        const total = item === 'advance' ? ADVANCE_TIME : KINDS[item].buildTime;
        const label = item === 'advance' ? `Advancing to ${ERAS[owner.era + 1]?.name}` : `Training ${eraName(item, owner.era, KINDS[item].name)}`;
        const pop = populationOf(s, owner.id);
        const housed = item !== 'advance' && pop.current >= pop.max;
        this.status.append(this.progress(housed ? `${label} (need more houses)` : label, pr.progress / total));
        if (pr.queue.length > 1) this.status.append(el('div', 'status-coords', `Queued: ${pr.queue.slice(1).map((q) => (q === 'advance' ? 'Advance' : eraName(q, owner.era, KINDS[q].name))).join(', ')}`));
      }
      return;
    }
    if (selected.length > 1) {
      const counts = new Map<string, number>();
      for (const id of selected) {
        const n = eraName(s.c.kind[id], s.players[s.c.owner[id]].era, KINDS[s.c.kind[id]].name);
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
