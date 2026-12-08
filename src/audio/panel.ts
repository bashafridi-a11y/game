import { isKey } from '../ui/settings';
import type { Mixer } from './mixer';

/**
 * Speaker button with a small popover: master, voices and effects volume,
 * plus mute (also on the rebindable Mute key, J by default). Settings persist in localStorage.
 */
export function installAudioPanel(mixer: Mixer): HTMLElement {
  const root = document.createElement('div');
  root.id = 'audio-panel';
  root.innerHTML = `
    <button class="audio-toggle" title="Sound (M to mute)" aria-label="Sound settings"></button>
    <div class="audio-pop" hidden>
      <label>Master <input type="range" min="0" max="100" data-k="master"></label>
      <label>Voices <input type="range" min="0" max="100" data-k="voice"></label>
      <label>Effects <input type="range" min="0" max="100" data-k="sfx"></label>
      <label class="audio-mute"><input type="checkbox" data-k="muted"> Mute (M)</label>
    </div>`;
  const style = document.createElement('style');
  style.textContent = `
    #audio-panel { position: fixed; top: 8px; right: 8px; z-index: 30; font: 12px var(--ui-font, sans-serif); color: #f3ead2; }
    #audio-panel .audio-toggle { width: 30px; height: 30px; border-radius: 8px; border: 1px solid rgba(255,255,255,0.25);
      background: rgba(20,16,10,0.55) center/18px no-repeat; backdrop-filter: blur(6px); cursor: pointer; }
    #audio-panel .audio-pop { position: absolute; right: 0; top: 36px; padding: 10px 12px; border-radius: 10px; width: 180px;
      background: rgba(20,16,10,0.78); border: 1px solid rgba(255,255,255,0.18); backdrop-filter: blur(8px);
      display: grid; gap: 6px; text-shadow: 0 1px 2px #000; }
    #audio-panel .audio-pop[hidden] { display: none; }
    #audio-panel label { display: grid; grid-template-columns: 52px 1fr; align-items: center; gap: 6px; }
    #audio-panel .audio-mute { grid-template-columns: auto 1fr; }
    #audio-panel input[type=range] { width: 100%; accent-color: #e0b04a; }`;
  document.head.appendChild(style);
  document.body.appendChild(root);

  const btn = root.querySelector<HTMLButtonElement>('.audio-toggle')!;
  const pop = root.querySelector<HTMLElement>('.audio-pop')!;
  const inputs = [...root.querySelectorAll<HTMLInputElement>('input')];
  const icon = (on: boolean) =>
    `url("data:image/svg+xml,${encodeURIComponent(
      `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='%23f3ead2' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'><path d='M4 9h4l5-4v14l-5-4H4z' fill='%23f3ead2'/>${
        on ? "<path d='M16.5 8.5a5 5 0 0 1 0 7'/><path d='M19 6a8.5 8.5 0 0 1 0 12'/>" : "<path d='M17 9l5 6M22 9l-5 6'/>"
      }</svg>`,
    ).replace(/%2523/g, '%23')}")`;
  const sync = () => {
    const st = mixer.settings;
    for (const i of inputs) {
      const k = i.dataset.k as keyof typeof st;
      if (i.type === 'checkbox') i.checked = !!st[k];
      else i.value = String(Math.round((st[k] as number) * 100));
    }
    btn.style.backgroundImage = icon(!st.muted && st.master > 0);
  };
  for (const i of inputs) {
    i.addEventListener('input', () => {
      const k = i.dataset.k!;
      mixer.set({ [k]: i.type === 'checkbox' ? i.checked : Number(i.value) / 100 });
      sync();
    });
  }
  btn.addEventListener('click', () => {
    pop.hidden = !pop.hidden;
  });
  window.addEventListener('keydown', (e) => {
    if (isKey(e, 'mute') && !(e.target instanceof HTMLInputElement) && !e.metaKey && !e.ctrlKey) {
      mixer.set({ muted: !mixer.settings.muted });
      sync();
    }
  });
  sync();
  return root;
}
