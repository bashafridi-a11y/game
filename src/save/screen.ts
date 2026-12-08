import { SIM_HZ } from '../engine/state';
import type { SaveMeta } from './format';
import type { SaveStore } from './storage';

export interface ScreenActions {
  save(name: string, slot?: string): Promise<boolean>;
  load(slot: string): Promise<boolean>;
  onClose(): void;
}

const KIND_LABEL: Record<string, string> = { manual: 'Saved', quick: 'Quick', auto: 'Auto' };

function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls = '', text = ''): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text) e.textContent = text;
  return e;
}

export function gameTime(tick: number): string {
  const secs = Math.floor(tick / SIM_HZ);
  const h = Math.floor(secs / 3600);
  const m = Math.floor((secs % 3600) / 60);
  const ss = String(secs % 60).padStart(2, '0');
  return h ? `${h}:${String(m).padStart(2, '0')}:${ss}` : `${m}:${ss}`;
}

function when(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const today = new Date();
  const time = d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  if (d.toDateString() === today.toDateString()) return `Today ${time}`;
  return `${d.toLocaleDateString([], { month: 'short', day: 'numeric', year: d.getFullYear() === today.getFullYear() ? undefined : 'numeric' })} ${time}`;
}

/**
 * The Save/Load dialog (DOM). In-game it has Save and Load tabs and pauses the
 * game; from the main menu (`menuMode`) it only loads.
 */
export class SaveScreen {
  isOpen = false;
  private wrap = el('div', 'save-screen');
  private panel = el('div', 'save-panel');
  private tabs = el('div', 'save-tabs');
  private body = el('div', 'save-body');
  private msg = el('div', 'save-msg');
  private tab: 'save' | 'load' = 'load';
  private suggested = '';
  private head!: HTMLDivElement;
  private resumeBtn!: HTMLButtonElement;
  private onKey = (e: KeyboardEvent) => {
    if (!this.isOpen) return;
    // The dialog owns the keyboard: game hotkeys must not fire while typing a name.
    e.stopPropagation();
    if (e.key === 'Escape' || e.key === 'F10') {
      e.preventDefault();
      this.close();
    }
  };

  constructor(
    private root: HTMLElement,
    private store: SaveStore,
    private act: ScreenActions,
    private menuMode = false,
  ) {
    const head = (this.head = el('div', 'save-head'));
    const title = el('div', 'save-title', menuMode ? 'Load Game' : 'Game Menu');
    const resume = (this.resumeBtn = el('button', 'save-btn save-close', menuMode ? 'Back' : 'Resume'));
    resume.addEventListener('click', () => this.close());
    head.append(title, resume);
    if (!menuMode) {
      for (const t of ['save', 'load'] as const) {
        const b = el('button', 'save-tab', t === 'save' ? 'Save Game' : 'Load Game');
        b.dataset.tab = t;
        b.addEventListener('click', () => this.show(t));
        this.tabs.append(b);
      }
    }
    const foot = el('div', 'save-foot', menuMode ? '' : 'F5 quick save · F9 quick load · F10 or Esc this menu · F1 help · autosaves every 3 game minutes');
    this.panel.append(head, this.tabs, this.msg, this.body, foot);
    this.wrap.append(this.panel);
    this.wrap.addEventListener('mousedown', (e) => {
      if (e.target === this.wrap) this.close();
    });
  }

  private extras: Array<{ b: HTMLButtonElement; show: () => boolean }> = [];
  /** A button in the header, left of Resume (only for the in-game menu). */
  addAction(label: string, run: () => void, show: () => boolean): void {
    const b = el('button', 'save-btn save-extra', label);
    b.addEventListener('click', run);
    this.head.insertBefore(b, this.resumeBtn);
    this.extras.push({ b, show });
  }

  open(tab: 'save' | 'load', suggested: string): void {
    for (const x of this.extras) x.b.style.display = x.show() ? '' : 'none';
    this.suggested = suggested;
    if (!this.isOpen) {
      this.isOpen = true;
      this.root.append(this.wrap);
      window.addEventListener('keydown', this.onKey, true);
    }
    this.show(this.menuMode ? 'load' : tab);
  }

  close(): void {
    if (!this.isOpen) return;
    this.isOpen = false;
    this.wrap.remove();
    window.removeEventListener('keydown', this.onKey, true);
    this.act.onClose();
  }

  destroy(): void {
    this.wrap.remove();
    window.removeEventListener('keydown', this.onKey, true);
  }

  error(text: string): void {
    this.msg.textContent = text;
    this.msg.classList.add('show');
  }

  private clearMsg(): void {
    this.msg.textContent = '';
    this.msg.classList.remove('show');
  }

  private async show(tab: 'save' | 'load'): Promise<void> {
    this.tab = tab;
    this.clearMsg();
    for (const b of this.tabs.querySelectorAll<HTMLButtonElement>('.save-tab')) b.classList.toggle('active', b.dataset.tab === tab);
    this.body.replaceChildren(el('div', 'save-empty', 'Reading saves…'));
    let saves: SaveMeta[] = [];
    try {
      saves = await this.store.list();
    } catch (err) {
      this.error(`Could not read saves: ${err instanceof Error ? err.message : String(err)}`);
    }
    if (this.tab !== tab || !this.isOpen) return;
    this.body.replaceChildren();
    if (tab === 'save') this.renderSave(saves.filter((m) => m.kind === 'manual'));
    else this.renderLoad(saves);
  }

  private renderSave(saves: SaveMeta[]): void {
    const row = el('div', 'save-new');
    const input = el('input', 'save-name');
    input.type = 'text';
    input.maxLength = 40;
    input.value = this.suggested;
    input.placeholder = 'Name this save';
    let slot: string | undefined;
    input.addEventListener('input', () => (slot = undefined));
    const go = el('button', 'save-btn save-primary', 'Save');
    const doSave = async () => {
      const name = input.value.trim();
      if (!name) return input.focus();
      go.disabled = true;
      const ok = await this.act.save(name, slot);
      go.disabled = false;
      if (ok) this.close();
    };
    go.addEventListener('click', doSave);
    input.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') void doSave();
    });
    row.append(input, go);
    this.body.append(row);
    if (saves.length) {
      this.body.append(el('div', 'save-sub', 'Or overwrite a save:'));
      const list = el('div', 'save-list');
      for (const m of saves) {
        const item = this.item(m);
        item.addEventListener('click', () => {
          input.value = m.name;
          slot = m.slot;
          list.querySelectorAll('.save-item').forEach((x) => x.classList.remove('picked'));
          item.classList.add('picked');
          go.textContent = 'Overwrite';
        });
        list.append(item);
      }
      this.body.append(list);
    }
    requestAnimationFrame(() => {
      input.focus();
      input.select();
    });
  }

  private renderLoad(saves: SaveMeta[]): void {
    if (!saves.length) {
      this.body.append(el('div', 'save-empty', this.menuMode ? 'No saved games yet.' : 'No saved games yet. Press F5 to quick save.'));
      return;
    }
    const list = el('div', 'save-list');
    for (const m of saves) {
      const item = this.item(m);
      const actions = el('div', 'save-actions');
      const load = el('button', 'save-btn save-primary', 'Load');
      load.addEventListener('click', async (e) => {
        e.stopPropagation();
        load.disabled = true;
        await this.act.load(m.slot);
        load.disabled = false;
      });
      const del = el('button', 'save-btn save-del', 'Delete');
      del.addEventListener('click', async (e) => {
        e.stopPropagation();
        // Two clicks: deleting cannot be undone.
        if (!del.classList.contains('confirm')) {
          del.classList.add('confirm');
          del.textContent = 'Sure?';
          setTimeout(() => {
            del.classList.remove('confirm');
            del.textContent = 'Delete';
          }, 3000);
          return;
        }
        try {
          await this.store.remove(m.slot);
          item.remove();
          if (!list.children.length) void this.show('load');
        } catch (err) {
          this.error(`Could not delete: ${err instanceof Error ? err.message : String(err)}`);
        }
      });
      actions.append(load, del);
      item.append(actions);
      item.addEventListener('dblclick', () => load.click());
      list.append(item);
    }
    this.body.append(list);
  }

  private item(m: SaveMeta): HTMLDivElement {
    const item = el('div', 'save-item');
    const pic = el('div', 'save-thumb');
    if (m.thumb) pic.style.backgroundImage = `url(${m.thumb})`;
    const info = el('div', 'save-info');
    const name = el('div', 'save-item-name');
    name.append(el('span', `save-kind kind-${m.kind}`, KIND_LABEL[m.kind] ?? m.kind), document.createTextNode(m.name));
    const line1 = el('div', 'save-item-line', `${m.factionName} · ${m.eraName}`);
    const line2 = el('div', 'save-item-line dim', `${when(m.savedAt)} · game time ${gameTime(m.tick)}`);
    info.append(name, line1, line2);
    item.append(pic, info);
    return item;
  }
}
