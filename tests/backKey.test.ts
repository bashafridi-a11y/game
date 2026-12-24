import { afterEach, describe, expect, it, vi } from 'vitest';
import { installBackKeyGuard } from '../src/ui/backKey';
import { navigate } from '../src/ui/campaign';

/** Press a key on an element and report whether the web view may still act on it. */
function blocked(key: string, target: object | null): boolean {
  let handler: (e: unknown) => void = () => {};
  installBackKeyGuard({ addEventListener: (_: string, f: unknown) => (handler = f as typeof handler) } as never);
  const preventDefault = vi.fn();
  handler({ key, target, preventDefault });
  return preventDefault.mock.calls.length > 0;
}

describe('Delete (Backspace) key', () => {
  it('never takes the page back while playing', () => {
    expect(blocked('Backspace', { tagName: 'BODY' })).toBe(true);
    expect(blocked('Backspace', { tagName: 'BUTTON' })).toBe(true);
    expect(blocked('Backspace', { tagName: 'INPUT', type: 'range' })).toBe(true); // a volume slider keeps focus after use
  });
  it('still deletes text, and leaves other keys alone', () => {
    expect(blocked('Backspace', { tagName: 'INPUT', type: 'text' })).toBe(false); // naming a save
    expect(blocked('Backspace', { tagName: 'TEXTAREA' })).toBe(false);
    expect(blocked('a', { tagName: 'BODY' })).toBe(false);
  });
});

describe('moving between chapters', () => {
  afterEach(() => vi.unstubAllGlobals());
  it('leaves no earlier chapter behind to go back to', () => {
    const replace = vi.fn();
    vi.stubGlobal('location', { pathname: '/index.html', search: '?mission=flood&difficulty=hard&fx=low', replace });
    navigate({ mission: 'hunt', difficulty: 1 });
    navigate('campaign');
    vi.stubGlobal('location', { pathname: '/index.html', search: '?mission=flood', replace });
    navigate('menu');
    expect(replace.mock.calls.map((c) => c[0])).toEqual(['/index.html?fx=low&mission=hunt&difficulty=normal', '/index.html?fx=low&campaign', '/index.html']);
  });
});
