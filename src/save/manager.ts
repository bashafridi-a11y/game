import { SIM_HZ, type GameState } from '../engine/state';
import { applyExtras, collectExtras } from './extras';
import { makeSave, parseSave, replaceState, SaveError, slotKey, type SaveFile, type SaveKind, type SaveMeta } from './format';
import { openStore, type SaveStore } from './storage';
import { SaveScreen } from './screen';
import './save.css';

/** Game minutes between autosaves (sim time, so pauses and fast-forward count right). */
export const AUTOSAVE_MINUTES = 3;
export const AUTOSAVE_TICKS = AUTOSAVE_MINUTES * 60 * SIM_HZ;
/** Autosaves rotate through this many slots. */
export const AUTOSAVE_SLOTS = 3;
export const QUICK_SLOT = 'quicksave';

export interface Loaded {
  file: SaveFile;
  state: GameState;
}

const THUMB_W = 256;
const THUMB_H = 144;

/**
 * Save/load for a running game: F5 quick save, F9 quick load, F10 (or the
 * menu button) opens the Save/Load screen, autosave every few minutes. A load
 * swaps the loaded state into the existing GameState object in place, so the
 * HUD, selection, minimap and renderer keep working; `onLoaded` lets main reset
 * its UI memory. UI layer only: the sim never sees any of this.
 */
export class SaveManager {
  readonly store: SaveStore;
  /** True while the Save/Load screen is open: main skips sim ticks. */
  paused = false;
  /** Called after a load replaced the game state. */
  onLoaded: (file: SaveFile) => void = () => {};
  /** Canvases to grab the thumbnail from (WebGL world, then 2D overlay). */
  views: HTMLCanvasElement[] = [];

  private screen: SaveScreen;
  private thumbWaiters: ((url: string) => void)[] = [];
  private toastEl: HTMLDivElement;
  private toastTimer = 0;
  private busy = false;

  constructor(
    private s: GameState,
    private player: number,
    root: HTMLElement = document.body,
    store: SaveStore = openStore(),
  ) {
    this.store = store;
    this.toastEl = document.createElement('div');
    this.toastEl.className = 'save-toast';
    root.append(this.toastEl);
    this.screen = new SaveScreen(root, this.store, {
      save: (name, slot) => this.save(name, 'manual', slot),
      load: (slot) => this.load(slot),
      onClose: () => (this.paused = false),
    });
    // The HUD's Menu button and the menu key (F10 by default, see ui/settings.ts) call toggle().
    window.addEventListener('keydown', (e) => {
      if (e.key === 'F5' || ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 's')) {
        e.preventDefault();
        if (!this.screen.isOpen) void this.save('Quick save', 'quick', QUICK_SLOT);
      } else if (e.key === 'F9') {
        e.preventDefault();
        if (!this.screen.isOpen) void this.load(QUICK_SLOT);
      }
    });
  }

  /** Open or close the game menu. */
  toggle(): void {
    if (this.screen.isOpen) this.screen.close();
    else this.open('save');
  }

  get isOpen(): boolean {
    return this.screen.isOpen;
  }

  /** Extra button in the game menu's header (Help, Controls, Skip training). */
  addMenuAction(label: string, run: () => void, show: () => boolean = () => true): void {
    this.screen.addAction(label, run, show);
  }

  open(tab: 'save' | 'load'): void {
    this.paused = true;
    this.screen.open(tab, this.suggestedName());
  }

  /** Call once per tick after `step` to run the autosave timer. */
  afterTick(): void {
    const s = this.s;
    if (s.tick > 0 && s.tick % AUTOSAVE_TICKS === 0 && s.winner < 0) {
      const n = Math.floor(s.tick / AUTOSAVE_TICKS);
      const mins = Math.round((s.tick / SIM_HZ / 60));
      void this.save(`Autosave (${mins} min)`, 'auto', `autosave-${n % AUTOSAVE_SLOTS}`, true);
    }
  }

  /** Call right after the renderer drew a frame; grabs pending thumbnails. */
  afterRender(): void {
    if (!this.thumbWaiters.length) return;
    let url = '';
    try {
      const c = document.createElement('canvas');
      c.width = THUMB_W;
      c.height = THUMB_H;
      const g = c.getContext('2d')!;
      g.fillStyle = '#0d0b08';
      g.fillRect(0, 0, THUMB_W, THUMB_H);
      for (const v of this.views) {
        if (!v.width || !v.height) continue;
        // Crop the centre to 16:9, away from the HUD bars.
        const sw = Math.min(v.width, (v.height * 16) / 9);
        const sh = (sw * 9) / 16;
        g.drawImage(v, (v.width - sw) / 2, (v.height - sh) / 2, sw, sh, 0, 0, THUMB_W, THUMB_H);
      }
      url = c.toDataURL('image/jpeg', 0.72);
    } catch {
      url = '';
    }
    for (const w of this.thumbWaiters) w(url);
    this.thumbWaiters = [];
  }

  private thumbnail(): Promise<string> {
    if (!this.views.length) return Promise.resolve('');
    return new Promise((resolve) => {
      this.thumbWaiters.push(resolve);
      // If no frame is drawn soon (tab hidden), save without a picture.
      setTimeout(() => {
        const i = this.thumbWaiters.indexOf(resolve);
        if (i >= 0) {
          this.thumbWaiters.splice(i, 1);
          resolve('');
        }
      }, 400);
    });
  }

  suggestedName(): string {
    const secs = Math.floor(this.s.tick / SIM_HZ);
    const pl = this.s.players[this.player];
    return `${pl?.name ?? 'Game'} ${String(Math.floor(secs / 60)).padStart(2, '0')}m${String(secs % 60).padStart(2, '0')}s`;
  }

  /** Save the game as it is right now (the state is captured before any await). */
  async save(name: string, kind: SaveKind, slot?: string, quiet = false): Promise<boolean> {
    if (this.busy && kind === 'auto') return false;
    // Capture first: the sim may keep running while the thumbnail and write finish.
    const file = makeSave(this.s, { name, kind, player: this.player }, collectExtras(), slot ?? slotKey(name));
    this.busy = true;
    try {
      file.meta.thumb = await this.thumbnail(); // the canvases never contain the DOM dialog
      await this.store.write(file.meta.slot, JSON.stringify(file), file.meta);
      if (!quiet) this.toast(kind === 'quick' ? 'Quick saved (F9 to load)' : `Saved “${name}”`);
      else this.toast('Autosaved', true);
      return true;
    } catch (err) {
      this.toast(`Could not save: ${errText(err)}`);
      return false;
    } finally {
      this.busy = false;
    }
  }

  async load(slot: string): Promise<boolean> {
    let loaded: Loaded;
    try {
      const text = await this.store.read(slot);
      if (text === null) {
        this.toast(slot === QUICK_SLOT ? 'No quick save yet (F5 to save)' : 'That save is gone.');
        return false;
      }
      loaded = parseSave(text);
    } catch (err) {
      this.toast(`Could not load: ${errText(err)}`);
      return false;
    }
    replaceState(this.s, loaded.state);
    applyExtras(loaded.file.extras);
    this.screen.close();
    this.paused = false;
    this.onLoaded(loaded.file);
    this.toast(`Loaded “${loaded.file.meta.name}”`);
    return true;
  }

  toast(text: string, soft = false): void {
    this.toastEl.textContent = text;
    this.toastEl.classList.toggle('soft', soft);
    this.toastEl.classList.add('show');
    clearTimeout(this.toastTimer);
    this.toastTimer = window.setTimeout(() => this.toastEl.classList.remove('show'), 2600);
  }
}

/**
 * Main menu: show the load list over the start screen. Resolves with the
 * chosen game, or null if the player backed out.
 */
export function pickSaveFromMenu(root: HTMLElement = document.body, store: SaveStore = openStore()): Promise<Loaded | null> {
  return new Promise((resolve) => {
    let picked: Loaded | null = null;
    const screen: SaveScreen = new SaveScreen(root, store, {
      save: async () => false,
      load: async (slot) => {
        try {
          const text = await store.read(slot);
          if (text === null) throw new SaveError('That save is gone.');
          picked = parseSave(text);
          screen.close();
          return true;
        } catch (err) {
          screen.error(`Could not load: ${errText(err)}`);
          return false;
        }
      },
      onClose: () => {
        screen.destroy();
        resolve(picked);
      },
    }, true);
    screen.open('load', '');
  });
}

/** Apply a save picked from the main menu once the game's UI exists. */
export function applyMenuExtras(l: Loaded): void {
  applyExtras(l.file.extras);
}

function errText(err: unknown): string {
  if (err instanceof SaveError) return err.message;
  if (err instanceof Error) return err.message;
  return String(err);
}

export type { SaveMeta };
