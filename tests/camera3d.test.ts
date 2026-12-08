import { describe, expect, it } from 'vitest';
import { Vector3 } from 'three';
import { aimCamera, makeCamera, project } from '../src/render3d/camera3d';

describe('3D camera matches the 2D isometric projection', () => {
  it('projects ground and raised points to the same screen pixels', () => {
    const c = makeCamera();
    const viewW = 1440;
    const viewH = 900;
    const zoom = 1.5;
    const cx = 100;
    const cy = 700;
    aimCamera(c, cx, cy, zoom, viewW, viewH);
    for (const [x, h, z] of [[10, 0, 20], [33.5, 0, 12.25], [5, 2, 40], [60, 0.7, 60]]) {
      const ndc = new Vector3(x, h, z).project(c);
      const vx = ((ndc.x + 1) / 2) * viewW;
      const vy = ((1 - ndc.y) / 2) * viewH;
      const s = project(x, h, z);
      expect(vx).toBeCloseTo((s.x - cx) * zoom + viewW / 2, 3);
      expect(vy).toBeCloseTo((s.y - cy) * zoom + viewH / 2, 3);
    }
  });
});
