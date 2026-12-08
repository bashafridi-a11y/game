import { openControls } from './controls';
import { openManual } from './manual';
import { closeModal, h, isOpen, openModal } from './modal';

/** In-game menu (pauses the game): resume, help, controls, restart or quit to the start screen. */
export function toggleGameMenu(extra: Array<[string, () => void]> = []): void {
  if (isOpen('menu')) {
    closeModal('menu');
    return;
  }
  const win = h('div', 'window game-menu');
  win.append(h('div', 'game-menu-title', 'Paused'));
  const add = (label: string, run: () => void, cls = '') => {
    const b = h('button', 'menu-btn wide ' + cls, label);
    b.addEventListener('click', run);
    win.append(b);
  };
  add('Resume', () => closeModal('menu'), 'primary');
  add('Help manual', () => openManual());
  add('Controls', () => openControls());
  for (const [label, run] of extra) add(label, run);
  add('Quit to start screen', () => {
    location.href = location.pathname;
  });
  openModal('menu', win);
}
