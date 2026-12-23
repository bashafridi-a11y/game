import { CanvasTexture, Mesh, MeshBasicMaterial, PlaneGeometry } from 'three';

/** The dim shape of a submarine below the surface (bow toward +X, one unit long and wide), so its owner can find it. */
let mat: MeshBasicMaterial | null = null;
const GEO = new PlaneGeometry(1, 1).rotateX(-Math.PI / 2);

export function diveShade(): Mesh {
  if (!mat) {
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 64;
    const g = c.getContext('2d')!;
    const hull = (grow: number) => {
      g.beginPath();
      g.moveTo(22 - grow, 32);
      g.bezierCurveTo(60, 24 - grow, 90, 19 - grow, 150, 19 - grow);
      g.bezierCurveTo(205, 19 - grow, 236 + grow, 23 - grow, 236 + grow, 32);
      g.bezierCurveTo(236 + grow, 41 + grow, 205, 45 + grow, 150, 45 + grow);
      g.bezierCurveTo(90, 45 + grow, 60, 40 + grow, 22 - grow, 32);
      // Tail planes.
      g.moveTo(34, 18 - grow);
      g.lineTo(46, 18 - grow);
      g.lineTo(52, 46 + grow);
      g.lineTo(34, 46 + grow);
      g.fill();
    };
    // Lit water round the hull, then the hull itself, both blurred by stacking soft layers.
    g.fillStyle = 'rgba(110, 190, 200, 0.022)';
    for (let i = 14; i >= 3; i -= 1.5) hull(i);
    g.fillStyle = 'rgba(2, 10, 18, 0.26)';
    for (let i = 3; i >= -5; i -= 1) hull(i);
    mat = new MeshBasicMaterial({ map: new CanvasTexture(c), transparent: true, depthWrite: false });
  }
  const m = new Mesh(GEO, mat);
  // Over the water (render order 1), under rings and hulls.
  m.renderOrder = 1.5;
  return m;
}
