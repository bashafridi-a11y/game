/**
 * The Mac app's web view treats the Delete (Backspace) key as "go back a page",
 * which threw the player out of the running game. Swallow that everywhere
 * except in boxes where the key deletes text.
 */

/** Input types without text in them: Backspace has nothing to delete there. */
const NO_TEXT = ['range', 'checkbox', 'radio', 'button', 'submit', 'reset', 'color', 'file', 'image'];

/** Whether Backspace deletes text in this element. */
export function deletesText(t: { tagName?: string; type?: string; isContentEditable?: boolean } | null): boolean {
  if (!t) return false;
  if (t.isContentEditable || t.tagName === 'TEXTAREA') return true;
  return t.tagName === 'INPUT' && !NO_TEXT.includes(t.type ?? 'text');
}

export function installBackKeyGuard(target: Pick<Window, 'addEventListener'> = window): void {
  // Capture phase, so nothing that stops the event can let the page go back. Game hotkeys still see the key.
  target.addEventListener(
    'keydown',
    (e) => {
      if (e.key === 'Backspace' && !deletesText(e.target as HTMLElement | null)) e.preventDefault();
    },
    true,
  );
}
