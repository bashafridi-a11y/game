import { describe, expect, it } from 'vitest';
import { DEFAULT_KEYS } from '../src/ui/settings';

describe('default keys', () => {
  it('gives no key two jobs', () => {
    const keys = Object.values(DEFAULT_KEYS);
    expect(keys.filter((k, i) => keys.indexOf(k) !== i)).toEqual([]);
  });
});
