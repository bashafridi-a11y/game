import { invoke, isTauri } from '@tauri-apps/api/core';
import { closeModal, h, openModal } from './modal';

/** Close the game: the Mac app exits; in a browser we close the tab if allowed, else say so. */
export async function quitApp(): Promise<void> {
  if (isTauri()) {
    await invoke('quit_app');
    return;
  }
  window.close();
  // Browsers only let scripts close tabs they opened: show a plain goodbye instead.
  setTimeout(() => {
    document.body.replaceChildren();
    const bye = h('div', 'quit-bye', 'Thanks for playing Nations Through Fire. You can close this tab now.');
    document.body.append(bye);
  }, 150);
}

export interface QuitOptions {
  /** Save the game; resolves true when saved. Omit when there is no game to save (start screen). */
  save?: () => Promise<boolean>;
  /** Leave for the start screen (in-game only). */
  toMenu?: () => void;
}

/**
 * Confirm window for quitting. In a game it offers Save and quit, Quit to the
 * start screen, and Quit to desktop; on the start screen just Quit or Cancel.
 */
export function confirmQuit(opts: QuitOptions = {}): void {
  const win = h('div', 'window quit-window');
  win.append(h('div', 'quit-title', 'Quit Nations Through Fire?'));
  win.append(h('p', 'quit-text', opts.save ? 'Anything since your last save will be lost unless you save now.' : 'Close the game?'));
  const btns = h('div', 'quit-btns');
  const add = (label: string, cls: string, tag: string, run: () => void | Promise<void>) => {
    const b = h('button', `menu-btn ${cls}`, label);
    b.dataset.quit = tag;
    b.addEventListener('click', async () => {
      if (b.disabled) return;
      for (const x of btns.querySelectorAll('button')) (x as HTMLButtonElement).disabled = true;
      try {
        await run();
      } finally {
        for (const x of btns.querySelectorAll('button')) (x as HTMLButtonElement).disabled = false;
      }
    });
    btns.append(b);
  };
  if (opts.save) {
    const save = opts.save;
    add('Save and quit', 'primary', 'save', async () => {
      if (await save()) await quitApp();
    });
  }
  if (opts.toMenu) {
    const toMenu = opts.toMenu;
    add('Quit to start screen', '', 'menu', () => toMenu());
  }
  add(opts.save ? 'Quit to desktop' : 'Quit', opts.save ? 'danger' : 'primary', 'desktop', () => quitApp());
  add('Cancel', '', 'cancel', () => closeModal('quit'));
  win.append(btns);
  openModal('quit', win);
}
