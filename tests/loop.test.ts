import { afterEach, describe, expect, it, vi } from 'vitest';
import { startLoop } from '../src/engine/loop';

describe('startLoop', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('keeps running after tick or render throws', () => {
    const queue: FrameRequestCallback[] = [];
    vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) => queue.push(cb));
    vi.stubGlobal('cancelAnimationFrame', () => {});
    let ticks = 0;
    let renders = 0;
    const errors: string[] = [];
    const stop = startLoop({
      tick() {
        ticks++;
        if (ticks === 2) throw new Error('tick boom');
      },
      render() {
        renders++;
        if (renders === 1) throw new Error('render boom');
      },
      onError(_err, where) {
        errors.push(where);
      },
    });
    let t = performance.now();
    for (let i = 0; i < 20; i++) {
      const cb = queue.shift();
      expect(cb).toBeDefined();
      t += 50;
      cb!(t);
    }
    stop();
    expect(errors).toEqual(['render', 'tick']);
    expect(renders).toBe(20);
    expect(ticks).toBeGreaterThan(15);
  });
});
