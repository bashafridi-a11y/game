import { ResourceKind, Terrain, idx, inBounds } from '../engine/map';
import { populationOf, type EntityId, type GameState } from '../engine/state';
import { ERAS, eraName } from '../entities/eras';
import { KINDS } from '../entities/types';
import { ICONS } from './icons';
import type { Minimap } from './minimap';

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
  label: string;
  hint: string;
}

function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls?: string, text?: string): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text !== undefined) e.textContent = text;
  return e;
}

/**
 * Retro HUD overlay (DOM). Reads game state for display; never mutates it.
 * Player actions will be emitted as Commands once those systems exist.
 */
export class Hud {
  private res: Record<'wood' | 'food' | 'gold' | 'stone' | 'pop', HTMLSpanElement> = {} as never;
  private era = el('div', 'era-label');
  private clock = el('div', 'clock');
  private actions = el('div', 'actions');
  private status = el('div', 'status');
  private lastStatusKey = '';

  constructor(root: HTMLElement, private player: number, minimap: Minimap) {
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

    root.append(top, bottom);
  }

  update(s: GameState, selected: EntityId[], hover: { x: number; y: number } | null): void {
    const p = s.players[this.player];
    this.res.wood.textContent = String(p.resources.wood);
    this.res.food.textContent = String(p.resources.food);
    this.res.gold.textContent = String(p.resources.gold);
    this.res.stone.textContent = String(p.resources.stone);
    const pop = populationOf(s, this.player);
    this.res.pop.textContent = `${pop.current} / ${pop.max}`;
    this.res.pop.parentElement!.classList.toggle('capped', pop.current >= pop.max);
    this.era.textContent = ERAS[p.era].name;
    const secs = Math.floor(s.tick / 20);
    this.clock.textContent = `${String(Math.floor(secs / 60)).padStart(2, '0')}:${String(secs % 60).padStart(2, '0')}`;

    const key = selected.length ? `sel:${selected.join(',')}:${selected.map((id) => s.c.health[id]).join(',')}` : `hover:${hover?.x},${hover?.y}`;
    if (key !== this.lastStatusKey) {
      this.lastStatusKey = key;
      this.renderStatus(s, selected, hover);
      this.renderActions(s, selected);
    }
  }

  private renderStatus(s: GameState, selected: EntityId[], hover: { x: number; y: number } | null): void {
    this.status.replaceChildren();
    if (selected.length === 1) {
      const id = selected[0];
      const kind = s.c.kind[id];
      const def = KINDS[kind];
      const owner = s.players[s.c.owner[id]];
      const hp = s.c.health[id];
      const name = eraName(kind, owner.era, def.name);
      const head = el('div', 'status-name', name);
      const sub = el('div', 'status-sub', owner.name);
      sub.style.color = owner.color;
      const bar = el('div', 'hp-bar');
      const fill = el('div', 'hp-fill');
      fill.style.width = `${(hp / def.maxHp) * 100}%`;
      bar.append(fill);
      const stats = el('div', 'status-stats', `HP ${hp} / ${def.maxHp}   ·   Sight ${def.sight}${def.popCap ? `   ·   Housing +${def.popCap}` : ''}`);
      this.status.append(head, sub, bar, stats);
      return;
    }
    if (selected.length > 1) {
      this.status.append(el('div', 'status-name', `${selected.length} units selected`));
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

  private renderActions(s: GameState, selected: EntityId[]): void {
    this.actions.replaceChildren();
    let list: Action[] = [];
    if (selected.length) {
      const kind = s.c.kind[selected[0]];
      const owner = s.players[s.c.owner[selected[0]]];
      const next = ERAS[owner.era + 1];
      if (kind === 'capital') {
        list = [
          { label: `Train ${eraName('worker', owner.era, 'Worker')}`, hint: 'Arrives in Step 4 (economy)' },
          ...(next ? [{ label: `Advance: ${next.name}`, hint: `Costs ${next.advanceCost.food} food, ${next.advanceCost.wood} wood. Arrives with the era system` }] : []),
        ];
      } else {
        list = [
          { label: 'Build', hint: 'Arrives in Step 4 (construction)' },
          { label: 'Stop', hint: 'Arrives in Step 3 (orders)' },
        ];
      }
    }
    for (let i = 0; i < 12; i++) {
      const a = list[i];
      const b = el('button', 'cmd', a ? a.label : '');
      b.disabled = true;
      if (a) b.title = a.hint;
      else b.classList.add('empty');
      this.actions.append(b);
    }
  }
}
