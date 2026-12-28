import { KEY_LABELS, SCHEMES, defaultSettings, keyConflicts, keyLabel, saveSettings, settings, type KeyAction, type Settings } from './settings';
import { closeModal, h, openModal, setKeyTrap } from './modal';

/**
 * Controls window: mouse style presets, camera feel and key bindings.
 * Every change is saved at once (settings.ts, localStorage).
 */
export function openControls(): void {
  const win = h('div', 'window controls');
  const head = h('div', 'window-head');
  head.append(h('div', 'window-title', 'Controls'));
  const close = h('button', 'window-close', '✕');
  close.title = 'Close (Esc)';
  close.addEventListener('click', () => closeModal('controls'));
  head.append(close);
  const body = h('div', 'controls-body');
  win.append(head, body);

  let waiting: KeyAction | null = null;
  const set = (patch: Partial<Settings>) => {
    saveSettings({ ...settings(), ...patch });
    render();
  };

  const render = () => {
    const st = settings();
    body.replaceChildren();

    body.append(h('h3', 'controls-h', 'Mouse style'));
    const schemes = h('div', 'scheme-cards');
    for (const sc of SCHEMES) {
      const b = h('button', 'scheme-card' + (st.scheme === sc.id ? ' active' : ''));
      b.dataset.scheme = sc.id;
      b.append(h('div', 'scheme-name', sc.name), h('div', 'scheme-text', sc.text));
      b.addEventListener('click', () => set({ scheme: sc.id }));
      schemes.append(b);
    }
    body.append(schemes);

    body.append(h('h3', 'controls-h', 'Camera and mouse'));
    const grid = h('div', 'controls-grid');
    grid.append(
      toggle('Edge scrolling', 'Move the view when the mouse touches a screen edge', st.edgeScroll, (v) => set({ edgeScroll: v })),
      slider('Edge scroll speed', st.edgeSpeed, 0.25, 3, 0.05, (v) => `${v.toFixed(2)}×`, (v) => set({ edgeSpeed: v })),
      slider('Keyboard pan speed', st.panSpeed, 0.25, 3, 0.05, (v) => `${v.toFixed(2)}×`, (v) => set({ panSpeed: v })),
      slider('Zoom speed', st.zoomSpeed, 0.25, 3, 0.05, (v) => `${v.toFixed(2)}×`, (v) => set({ zoomSpeed: v })),
      toggle('Invert zoom', 'Scroll up to zoom out instead of in', st.invertZoom, (v) => set({ invertZoom: v })),
      slider('Double-click speed', st.dblClickMs, 150, 900, 10, (v) => `${Math.round(v)} ms`, (v) => set({ dblClickMs: v })),
      toggle('Formation march', 'Groups keep a formation and the pace of their slowest unit (pick its shape from the command buttons)', st.formation, (v) => set({ formation: v })),
    );
    body.append(grid);

    body.append(h('h3', 'controls-h', 'Keys'));
    body.append(h('p', 'controls-note', 'Click a key, then press the new one (Esc to cancel). Groups always use 1 to 9 with Cmd/Ctrl (make), Shift (add) or alone (select).'));
    const clash = keyConflicts(st.keys);
    const table = h('div', 'keys-grid');
    for (const [a, label] of KEY_LABELS) {
      const row = h('div', 'key-row' + (clash.has(a) ? ' clash' : ''));
      const b = h('button', 'key-btn' + (waiting === a ? ' waiting' : ''), waiting === a ? 'Press a key…' : keyLabel(st.keys[a]));
      b.dataset.action = a;
      b.addEventListener('click', () => {
        waiting = a;
        render();
      });
      row.append(h('span', 'key-name', label), b);
      if (clash.has(a)) row.title = 'This key is also used by another action';
      table.append(row);
    }
    body.append(table);

    const foot = h('div', 'controls-foot');
    const reset = h('button', 'menu-btn', 'Reset to defaults');
    reset.addEventListener('click', () => {
      waiting = null;
      saveSettings(defaultSettings());
      render();
    });
    const done = h('button', 'menu-btn primary', 'Done');
    done.addEventListener('click', () => closeModal('controls'));
    foot.append(reset, done);
    body.append(foot);
  };

  setKeyTrap((e) => {
    if (!waiting) return false;
    if (e.key === 'Escape') {
      waiting = null;
    } else if (/^(Shift|Control|Alt|Meta|CapsLock|Tab)$/.test(e.key) || /^[1-9]$/.test(e.key)) {
      return true; // modifiers and group digits can't be bound
    } else {
      const st = settings();
      saveSettings({ ...st, keys: { ...st.keys, [waiting]: e.key.toLowerCase() } });
      waiting = null;
    }
    render();
    return true;
  });
  render();
  openModal('controls', win, () => setKeyTrap(null));
}

function toggle(label: string, hint: string, on: boolean, change: (v: boolean) => void): HTMLElement {
  const row = h('label', 'ctl-row');
  row.title = hint;
  const box = h('input');
  box.type = 'checkbox';
  box.checked = on;
  box.addEventListener('change', () => change(box.checked));
  row.append(h('span', 'ctl-label', label), box);
  return row;
}

function slider(label: string, v: number, min: number, max: number, step: number, fmt: (v: number) => string, change: (v: number) => void): HTMLElement {
  const row = h('label', 'ctl-row');
  const r = h('input');
  r.type = 'range';
  r.min = String(min);
  r.max = String(max);
  r.step = String(step);
  r.value = String(v);
  const out = h('span', 'ctl-val', fmt(v));
  r.addEventListener('input', () => (out.textContent = fmt(Number(r.value))));
  r.addEventListener('change', () => change(Number(r.value)));
  row.append(h('span', 'ctl-label', label), r, out);
  return row;
}
