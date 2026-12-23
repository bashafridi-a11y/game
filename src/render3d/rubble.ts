import { BoxGeometry, Euler, Vector3, type Object3D } from 'three';
import { hash2 } from '../engine/rng';
import { CONCRETE, Kit, STONE, STONE_DARK } from './fortKit';

/**
 * What a stone or concrete building leaves behind: a low heap of broken blocks, or cracked slabs
 * with bent reinforcing bars. Timber buildings keep the wrecked frame from the model pack.
 */
export function masonryRubble(size: number, concrete: boolean, seed: number): Object3D {
  const k = new Kit();
  let n = 0;
  const r = () => hash2(seed, n++, 17);
  const turn = (tilt: number) => new Euler((r() - 0.5) * tilt, r() * Math.PI, (r() - 0.5) * tilt);
  const count = Math.round(10 + 9 * size);
  for (let i = 0; i < count; i++) {
    const a = r() * Math.PI * 2;
    const d = Math.sqrt(r()) * size * 0.46;
    // Highest in the middle, thinning out toward the edge.
    const y = 0.02 + (1 - d / (size * 0.46)) * size * 0.13 * r();
    const w = (concrete ? 0.22 : 0.15) + r() * (concrete ? 0.32 : 0.14);
    const shape = concrete ? new BoxGeometry(w, 0.07 + r() * 0.05, w * (0.5 + r() * 0.5)) : new BoxGeometry(w, w * 0.6, w * 0.7);
    const color = concrete ? (r() < 0.75 ? CONCRETE : STONE_DARK) : r() < 0.65 ? STONE : STONE_DARK;
    k.add(shape, color, new Vector3(Math.cos(a) * d, y + w * 0.15, Math.sin(a) * d), turn(concrete ? 0.9 : 1.6));
    if (concrete && r() < 0.3) k.tube('iron', Math.cos(a) * d, y, Math.sin(a) * d, 0.25 + r() * 0.2, 0.012, 0.012, 0.5 + r() * 0.8, r() * 6.28);
  }
  return k.build(concrete ? 5 : 3, 'blue', '#6a5a4a');
}
