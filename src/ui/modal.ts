/**
 * Modal windows (help, controls, game menu) stacked over the game. While any
 * is open the game is paused and game hotkeys are ignored (main.ts, hud.ts,
 * input.ts and groups.ts check modalOpen()). Esc closes the top window.
 */
interface Entry {
  id: string;
  el: HTMLElement;
  onClose?: () => void;
}

const stack: Entry[] = [];
/** A key handler that sees key presses first (e.g. the Controls screen while waiting for a new key). Return true to consume. */
let trap: ((e: KeyboardEvent) => boolean) | null = null;

export function modalOpen(): boolean {
  return stack.length > 0;
}

export function isOpen(id: string): boolean {
  return stack.some((m) => m.id === id);
}

export function setKeyTrap(f: typeof trap): void {
  trap = f;
}

/** Show a window. Returns a function that closes it. Opening an id that is already open brings that one back instead. */
export function openModal(id: string, content: HTMLElement, onClose?: () => void): () => void {
  closeModal(id);
  const back = document.createElement('div');
  back.className = 'modal-back';
  back.dataset.modal = id;
  back.append(content);
  back.addEventListener('mousedown', (e) => {
    if (e.target === back) closeModal(id);
  });
  document.body.append(back);
  stack.push({ id, el: back, onClose });
  return () => closeModal(id);
}

export function closeModal(id: string): void {
  const i = stack.findIndex((m) => m.id === id);
  if (i < 0) return;
  const [m] = stack.splice(i, 1);
  m.el.remove();
  m.onClose?.();
}

export function closeTop(): void {
  const m = stack[stack.length - 1];
  if (m) closeModal(m.id);
}

if (typeof window !== 'undefined') {
  window.addEventListener(
    'keydown',
    (e) => {
      if (trap && trap(e)) {
        e.preventDefault();
        e.stopImmediatePropagation();
        return;
      }
      if (stack.length && e.key === 'Escape') {
        e.preventDefault();
        e.stopImmediatePropagation();
        closeTop();
      }
    },
    true,
  );
}

/** Small DOM helper shared by the windows. */
export function h<K extends keyof HTMLElementTagNameMap>(tag: K, cls?: string, text?: string): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text !== undefined) e.textContent = text;
  return e;
}
