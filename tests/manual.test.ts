import { describe, expect, it } from 'vitest';
import { manualPages, pageText } from '../src/ui/manualData';
import { KINDS } from '../src/entities/types';
import { ABILITIES, RANKS } from '../src/entities/upgrades';
import { DIFFICULTIES } from '../src/entities/difficulty';
import { FACTIONS } from '../src/entities/factions';
import { DEFAULT_KEYS, defaultSettings, keyConflicts, keyLabel, sanitize } from '../src/ui/settings';
import { wheelZoom } from '../src/ui/input';
import { digit } from '../src/ui/groups';

describe('manual', () => {
  const pages = manualPages();
  const all = pages.map(pageText).join('\n');
  it('has every section', () => {
    expect(pages.map((p) => p.id)).toEqual(['start', 'controls', 'economy', 'building', 'eras', 'frontier', 'factions', 'units', 'veterans', 'upgrades', 'tips']);
  });
  it('tables come from the game data', () => {
    for (const r of RANKS) expect(all).toContain(r.name);
    for (const a of Object.values(ABILITIES)) expect(all).toContain(a.name);
    for (const f of FACTIONS) expect(all).toContain(f.name);
    for (const d of DIFFICULTIES) expect(all).toContain(d.name);
    expect(all).toContain(KINDS.barracks.name === 'Barracks' ? 'War Camp' : KINDS.barracks.name);
  });
  it('documents groups, zoom and the control styles', () => {
    for (const t of ['control group', 'Mouse wheel', 'Formation', 'Alternate', 'Trackpad', 'idle worker']) expect(all.toLowerCase()).toContain(t.toLowerCase());
  });
});

describe('settings', () => {
  it('defaults have no key clashes', () => {
    expect(keyConflicts(DEFAULT_KEYS).size).toBe(0);
  });
  it('sanitize clamps bad values and fills missing keys', () => {
    const bad = sanitize({ ...defaultSettings(), edgeSpeed: 99, dblClickMs: -5, scheme: 'nope' as never, keys: { slot1: 'Y' } as never });
    expect(bad.edgeSpeed).toBe(3);
    expect(bad.dblClickMs).toBe(150);
    expect(bad.scheme).toBe('classic');
    expect(bad.keys.slot1).toBe('y');
    expect(bad.keys.stop).toBe('h');
  });
  it('spots clashes', () => {
    expect([...keyConflicts({ ...DEFAULT_KEYS, stop: 'q' })].sort()).toEqual(['slot1', 'stop']);
  });
  it('labels keys', () => {
    expect(keyLabel('f1')).toBe('F1');
    expect(keyLabel('arrowleft')).toBe('←');
    expect(keyLabel('q')).toBe('Q');
  });
});

describe('camera input', () => {
  it('wheel up zooms in, down zooms out, invert flips it', () => {
    expect(wheelZoom(-100)).toBeGreaterThan(1.15);
    expect(wheelZoom(100)).toBeLessThan(1);
    expect(wheelZoom(-100, 1, true)).toBeLessThan(1);
    expect(wheelZoom(-1000)).toBeCloseTo(wheelZoom(-120));
  });
  it('reads group digits from the key code so Shift+1 still counts', () => {
    expect(digit({ code: 'Digit3', key: '#' })).toBe(3);
    expect(digit({ code: 'Numpad7', key: '7' })).toBe(7);
    expect(digit({ code: 'KeyQ', key: 'q' })).toBeNull();
    expect(digit({ code: 'Digit0', key: '0' })).toBeNull();
  });
});
