import { SIM_DT_MS } from './state';

/**
 * Fixed-timestep driver. The simulation advances in exact SIM_DT_MS steps
 * regardless of display refresh rate; rendering runs on requestAnimationFrame
 * and receives an interpolation alpha in [0,1) between the last two ticks.
 */
export interface LoopHooks {
  tick(): void;
  render(alpha: number, frameDtMs: number): void;
}

const MAX_STEPS_PER_FRAME = 5; // avoid spiral of death after a stall

/** `speed` > 1 runs the simulation faster (testing, spectating). */
export function startLoop(h: LoopHooks, speed = 1): () => void {
  let acc = 0;
  let last = performance.now();
  let raf = 0;
  const frame = (now: number) => {
    // rAF timestamps can precede the performance.now() taken at start: clamp to >= 0.
    const dt = Math.max(0, Math.min(now - last, 250));
    last = now;
    acc += dt * speed;
    let steps = 0;
    while (acc >= SIM_DT_MS && steps < MAX_STEPS_PER_FRAME * speed) {
      h.tick();
      acc -= SIM_DT_MS;
      steps++;
    }
    if (steps >= MAX_STEPS_PER_FRAME * speed) acc = 0;
    h.render(acc / SIM_DT_MS, dt);
    raf = requestAnimationFrame(frame);
  };
  raf = requestAnimationFrame(frame);
  return () => cancelAnimationFrame(raf);
}
