/**
 * Player settings: control scheme, camera feel and key bindings. UI state
 * only (never read by the sim), saved in localStorage, which also persists
 * inside the Tauri app's web view.
 */
import { DEFAULT_DRILL, SHAPES, fullOrder, type Arm, type Shape } from '../entities/formations';

export type Scheme = 'classic' | 'alternate' | 'trackpad';

export type KeyAction =
  | 'slot1' | 'slot2' | 'slot3' | 'slot4' | 'slot5' | 'slot6' | 'slot7' | 'slot8' | 'slot9' | 'slot10' | 'slot11' | 'slot12'
  | 'attackMove' | 'guard' | 'repair' | 'stop' | 'cancel' | 'strike' | 'survey' | 'dive' | 'upgrades' | 'shelter' | 'moveBuilding' | 'dig' | 'alarm' | 'killUnits'
  | 'panUp' | 'panDown' | 'panLeft' | 'panRight' | 'zoomIn' | 'zoomOut'
  | 'idleWorker' | 'allArmy' | 'formation'
  | 'help' | 'techTree' | 'menu' | 'mute';

export interface Settings {
  scheme: Scheme;
  edgeScroll: boolean;
  /** Edge-scroll speed multiplier. */
  edgeSpeed: number;
  /** Keyboard pan speed multiplier. */
  panSpeed: number;
  /** Zoom step multiplier (wheel, pinch, keys). */
  zoomSpeed: number;
  invertZoom: boolean;
  /** Max gap between the clicks of a double-click, ms. */
  dblClickMs: number;
  /** Groups move in formation at the slowest unit's speed. */
  formation: boolean;
  /** The shape they march in, and which arm goes ahead of which. */
  shape: Shape;
  order: Arm[];
  keys: Record<KeyAction, string>;
}

export const KEY_LABELS: Array<[KeyAction, string]> = [
  ['slot1', 'Command button 1'],
  ['slot2', 'Command button 2'],
  ['slot3', 'Command button 3'],
  ['slot4', 'Command button 4'],
  ['slot5', 'Command button 5'],
  ['slot6', 'Command button 6'],
  ['slot7', 'Command button 7'],
  ['slot8', 'Command button 8'],
  ['slot9', 'Command button 9'],
  ['slot10', 'Command button 10'],
  ['slot11', 'Command button 11'],
  ['slot12', 'Command button 12'],
  ['attackMove', 'Attack-move'],
  ['guard', 'Guard a place, building or unit'],
  ['repair', 'Send damaged machines for repairs'],
  ['stop', 'Stop'],
  ['cancel', 'Cancel last queued'],
  ['strike', 'Launch strike / satellite scan'],
  ['survey', 'Drones: patrol on their own'],
  ['dive', 'Submarines: dive / surface'],
  ['upgrades', 'Upgrades page'],
  ['shelter', 'Garrison / let out'],
  ['moveBuilding', 'Move a building to another place'],
  ['dig', 'Dig in / pack up'],
  ['alarm', 'Alarm: workers take shelter / all clear'],
  ['killUnits', 'Kill the selected units (press twice)'],
  ['panUp', 'Pan up'],
  ['panDown', 'Pan down'],
  ['panLeft', 'Pan left'],
  ['panRight', 'Pan right'],
  ['zoomIn', 'Zoom in'],
  ['zoomOut', 'Zoom out'],
  ['idleWorker', 'Select idle worker (repeat to cycle)'],
  ['allArmy', 'Select all military'],
  ['formation', 'Formations: shape and marching order'],
  ['help', 'Help manual'],
  ['techTree', 'Tech tree'],
  ['menu', 'Game menu (pause)'],
  ['mute', 'Mute sound'],
];

export const DEFAULT_KEYS: Record<KeyAction, string> = {
  slot1: 'q', slot2: 'e', slot3: 'r', slot4: 't', slot5: 'g', slot6: 'z', slot7: 'c', slot8: 'v', slot9: 'n', slot10: 'm', slot11: 'y', slot12: 'i',
  attackMove: 'f', guard: '/', repair: ']', stop: 'h', cancel: 'x', strike: 'l', survey: 'p', dive: '[', upgrades: 'b', shelter: 'u', moveBuilding: '\\', dig: ';', alarm: 'o', killUnits: 'backspace',
  panUp: 'w', panDown: 's', panLeft: 'a', panRight: 'd', zoomIn: '=', zoomOut: '-',
  idleWorker: '.', allArmy: ',', formation: 'k',
  help: 'f1', techTree: "'", menu: 'f10', mute: 'j',
};

export const SCHEMES: Array<{ id: Scheme; name: string; text: string }> = [
  { id: 'classic', name: 'Classic', text: 'Left-click selects, right-click gives orders. Mouse wheel zooms toward the cursor.' },
  { id: 'alternate', name: 'Alternate', text: 'Left-click selects and gives orders: with your units selected, left-click the ground, a resource or an enemy to act. Right-click clears the selection.' },
  { id: 'trackpad', name: 'Trackpad', text: 'For laptops: two-finger swipes pan the map, pinch zooms, and a two-finger click (or Control-click) gives orders.' },
];

export function defaultSettings(): Settings {
  return { scheme: 'classic', edgeScroll: true, edgeSpeed: 1, panSpeed: 1, zoomSpeed: 1, invertZoom: false, dblClickMs: 400, formation: true, shape: DEFAULT_DRILL.shape, order: [...DEFAULT_DRILL.order], keys: { ...DEFAULT_KEYS } };
}

const STORE = 'epochs.settings.v1';
let current: Settings = load();
const listeners = new Set<(s: Settings) => void>();

function load(): Settings {
  const d = defaultSettings();
  try {
    const raw = typeof localStorage !== 'undefined' ? localStorage.getItem(STORE) : null;
    if (!raw) return d;
    const saved = JSON.parse(raw) as Partial<Settings>;
    return sanitize({ ...d, ...saved, keys: { ...d.keys, ...(saved.keys ?? {}) } });
  } catch {
    return d;
  }
}

function clamp(v: unknown, lo: number, hi: number, dflt: number): number {
  return typeof v === 'number' && Number.isFinite(v) ? Math.max(lo, Math.min(hi, v)) : dflt;
}

/** Keep loaded or edited settings inside sane ranges. */
export function sanitize(s: Settings): Settings {
  const d = defaultSettings();
  return {
    scheme: SCHEMES.some((x) => x.id === s.scheme) ? s.scheme : d.scheme,
    edgeScroll: typeof s.edgeScroll === 'boolean' ? s.edgeScroll : d.edgeScroll,
    edgeSpeed: clamp(s.edgeSpeed, 0.25, 3, d.edgeSpeed),
    panSpeed: clamp(s.panSpeed, 0.25, 3, d.panSpeed),
    zoomSpeed: clamp(s.zoomSpeed, 0.25, 3, d.zoomSpeed),
    invertZoom: !!s.invertZoom,
    dblClickMs: clamp(s.dblClickMs, 150, 900, d.dblClickMs),
    formation: typeof s.formation === 'boolean' ? s.formation : d.formation,
    shape: SHAPES.some((x) => x.id === s.shape) ? s.shape : d.shape,
    order: fullOrder(s.order),
    keys: Object.fromEntries(Object.keys(d.keys).map((k) => [k, typeof s.keys?.[k as KeyAction] === 'string' && s.keys[k as KeyAction] ? s.keys[k as KeyAction].toLowerCase() : d.keys[k as KeyAction]])) as Record<KeyAction, string>,
  };
}

export function settings(): Settings {
  return current;
}

export function saveSettings(next: Settings): void {
  current = sanitize(next);
  try {
    localStorage.setItem(STORE, JSON.stringify(current));
  } catch {
    /* private mode: keep in memory */
  }
  for (const f of listeners) f(current);
}

export function onSettings(f: (s: Settings) => void): void {
  listeners.add(f);
}

/** The key bound to an action (lower-case KeyboardEvent.key). */
export function keyOf(a: KeyAction): string {
  return current.keys[a];
}

/** Key for the i-th command button (0-based). */
export function slotKey(i: number): string {
  return current.keys[`slot${i + 1}` as KeyAction] ?? '';
}

/** Does this key event match the action's binding? Both Delete keys count as one while the other is free. */
export function isKey(e: { key: string }, a: KeyAction): boolean {
  const k = e.key.toLowerCase();
  if (k === 'delete' && current.keys[a] === 'backspace' && !Object.values(current.keys).includes('delete')) return true;
  return k === current.keys[a] || (a === 'zoomIn' && current.keys.zoomIn === '=' && e.key === '+');
}

/** Pretty name for a key binding. */
export function keyLabel(k: string): string {
  if (k === ' ') return 'Space';
  if (k === 'backspace') return 'Delete'; // what a Mac prints on that key
  if (k.length === 1) return k.toUpperCase();
  if (/^f\d+$/.test(k)) return k.toUpperCase();
  const arrows: Record<string, string> = { arrowup: '↑', arrowdown: '↓', arrowleft: '←', arrowright: '→' };
  if (arrows[k]) return arrows[k];
  return k[0].toUpperCase() + k.slice(1);
}

/** Actions bound to the same key, for the Controls screen warning. */
export function keyConflicts(keys: Record<KeyAction, string>): Set<KeyAction> {
  const seen = new Map<string, KeyAction[]>();
  for (const [a, k] of Object.entries(keys) as Array<[KeyAction, string]>) seen.set(k, [...(seen.get(k) ?? []), a]);
  const out = new Set<KeyAction>();
  for (const list of seen.values()) if (list.length > 1) list.forEach((a) => out.add(a));
  return out;
}
