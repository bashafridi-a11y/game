import {
  BoxGeometry,
  BufferGeometry,
  CylinderGeometry,
  DoubleSide,
  ExtrudeGeometry,
  Group,
  Mesh,
  MeshStandardMaterial,
  Object3D,
  PlaneGeometry,
  Shape,
  SphereGeometry,
  TorusGeometry,
  Vector3,
  type Material,
} from 'three';
import type { Assets } from './assets';
import { eraStyle } from '../entities/eras';
import { hash2 } from '../engine/rng';
import type { Team } from './catalog';
import { pbrTex } from './pbr';
import { TownKit, barrel, crate } from './townKit';

/**
 * Procedural boats and ships for the hulls no CC0 pack covers (log raft,
 * fishing skiff, trawler, oared war galley, modern destroyer and missile
 * cruiser), and the piers of docks. Ships are built like the civ-clone
 * models they sail beside: metres, bow toward +Z, waterline at y = 0, hull
 * below it. Team-coloured parts use a material named `proc-owner`, which the
 * unit builder repaints in the owner's colour (as it does `baked-owner`).
 */

const wood = () => new MeshStandardMaterial({ name: 'proc-wood', color: '#7a5a3a', roughness: 0.85, normalMap: pbrTex('wood_planks_n', false) });
const darkWood = () => new MeshStandardMaterial({ name: 'proc-wood-dark', color: '#4a3424', roughness: 0.9, normalMap: pbrTex('wood_dark_n', false) });
const owner = (c = '#b0402f') => new MeshStandardMaterial({ name: 'proc-owner', color: c, roughness: 0.8, side: DoubleSide });
const steel = (c: string) => new MeshStandardMaterial({ name: 'proc-steel', color: c, roughness: 0.55, metalness: 0.5, normalMap: pbrTex('metal_painted_n', false) });
const dark = () => new MeshStandardMaterial({ name: 'proc-dark', color: '#1c1d20', roughness: 0.7, metalness: 0.3 });

function add(g: Object3D, geo: BufferGeometry, mat: Material, x = 0, y = 0, z = 0): Mesh {
  const m = new Mesh(geo, mat);
  m.position.set(x, y, z);
  m.castShadow = true;
  m.receiveShadow = true;
  g.add(m);
  return m;
}

/** A rounded open hull: the lower half of a stretched sphere, with a rim. */
function bowlHull(g: Group, len: number, beam: number, depth: number, mat: Material, freeboard: number): void {
  const hull = new SphereGeometry(1, 20, 8, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2);
  hull.scale(beam / 2, depth + freeboard, len / 2);
  const m = add(g, hull, mat, 0, freeboard, 0);
  (m.material as MeshStandardMaterial).side = DoubleSide;
  // Gunwale: a thin rim round the top.
  const rim = new CylinderGeometry(1, 1, 0.08, 24, 1, true);
  rim.scale(beam / 2, 1, len / 2);
  add(g, rim, darkWood(), 0, freeboard, 0);
}

/** A square or fore-and-aft sail on a mast. */
function mastAndSail(g: Group, z: number, h: number, w: number, sail: Material, yard = true): void {
  add(g, new CylinderGeometry(0.07, 0.1, h, 8), darkWood(), 0, h / 2, z);
  if (yard) add(g, new CylinderGeometry(0.05, 0.05, w * 1.1, 6).rotateZ(Math.PI / 2), darkWood(), 0, h * 0.92, z);
  const s = new PlaneGeometry(w, h * 0.6, 4, 4);
  // A gentle belly in the wind.
  const pos = s.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i) / (w / 2);
    const y = pos.getY(i) / (h * 0.3);
    pos.setZ(i, (1 - x * x) * (1 - y * y * 0.5) * w * 0.12);
  }
  s.computeVertexNormals();
  add(g, s, sail, 0, h * 0.6, z + 0.05);
}

/** Stone Age: a raft of lashed logs with a hide sail. */
function raft(): Group {
  const g = new Group();
  const logs = darkWood();
  for (let i = -2; i <= 2; i++) add(g, new CylinderGeometry(0.22, 0.22, 4.4 - Math.abs(i) * 0.3, 8).rotateX(Math.PI / 2), logs, i * 0.42, 0.05, 0);
  add(g, new BoxGeometry(2.2, 0.08, 0.2), wood(), 0, 0.28, 1.4);
  add(g, new BoxGeometry(2.2, 0.08, 0.2), wood(), 0, 0.28, -1.4);
  mastAndSail(g, 0.3, 2.6, 1.6, owner());
  // A coil of net and a basket of catch.
  add(g, new SphereGeometry(0.35, 8, 6).scale(1, 0.4, 1), new MeshStandardMaterial({ color: '#5d5644', roughness: 1 }), -0.5, 0.32, -1.1);
  return g;
}

/** Bronze to Gunpowder: a planked fishing skiff with a lug sail and nets. */
function skiff(): Group {
  const g = new Group();
  bowlHull(g, 6, 2.1, 0.5, wood(), 0.45);
  for (const z of [-1.2, 0, 1.2]) add(g, new BoxGeometry(1.9, 0.07, 0.3), darkWood(), 0, 0.3, z);
  mastAndSail(g, 0.6, 3.6, 2.0, owner());
  add(g, new SphereGeometry(0.45, 8, 6).scale(1.2, 0.35, 1), new MeshStandardMaterial({ color: '#5d5644', roughness: 1 }), 0.2, 0.35, -1.9);
  return g;
}

/** Industrial onwards: a steel trawler with a wheelhouse and a gantry. */
function trawler(): Group {
  const g = new Group();
  const hull = steel('#3b4651');
  const top = steel('#d8d6cf');
  add(g, hullBlock(9, 3, 1.2, 1.4), hull, 0, 0, 0);
  add(g, new BoxGeometry(2.6, 0.12, 8.6), darkWood(), 0, 1.4, -0.2);
  add(g, new BoxGeometry(2.0, 1.4, 2.0), top, 0, 2.1, 1.8);
  add(g, new BoxGeometry(2.1, 0.25, 2.1), owner(), 0, 2.9, 1.8);
  add(g, new CylinderGeometry(0.12, 0.12, 3.2, 8), dark(), 0, 3.0, 0.4);
  // Stern gantry and net drum.
  add(g, new BoxGeometry(2.6, 0.15, 0.15), dark(), 0, 3.4, -3.6);
  add(g, new CylinderGeometry(0.1, 0.1, 2, 6), dark(), 1.2, 2.4, -3.6);
  add(g, new CylinderGeometry(0.1, 0.1, 2, 6), dark(), -1.2, 2.4, -3.6);
  add(g, new CylinderGeometry(0.4, 0.4, 1.6, 12).rotateZ(Math.PI / 2), new MeshStandardMaterial({ color: '#5d5644', roughness: 1 }), 0, 1.9, -2.4);
  return g;
}

/**
 * A ship's hull seen from above (pointed bow toward +Z), extruded up from
 * the keel: `len` long, `beam` wide, `draught` below and `free` above water.
 */
function hullBlock(len: number, beam: number, draught: number, free: number): BufferGeometry {
  const s = new Shape();
  const h = len / 2;
  const b = beam / 2;
  s.moveTo(-b * 0.85, -h);
  s.lineTo(b * 0.85, -h);
  s.quadraticCurveTo(b, -h * 0.6, b, -h * 0.1);
  s.quadraticCurveTo(b, h * 0.55, 0, h);
  s.quadraticCurveTo(-b, h * 0.55, -b, -h * 0.1);
  s.quadraticCurveTo(-b, -h * 0.6, -b * 0.85, -h);
  const geo = new ExtrudeGeometry(s, { depth: draught + free, bevelEnabled: true, bevelThickness: 0.15, bevelSize: 0.12, bevelSegments: 2, curveSegments: 10 });
  // Shape XY -> world XZ (Y of the shape is the ship's length), extrusion -> up.
  geo.rotateX(-Math.PI / 2);
  geo.scale(1, 1, -1);
  geo.translate(0, -draught, 0);
  // Taper the bottom so the hull reads as a ship's, not a barge's.
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i);
    const t = Math.max(0, Math.min(1, (y + draught) / (draught * 1.2)));
    pos.setX(i, pos.getX(i) * (0.45 + 0.55 * t));
  }
  geo.computeVertexNormals();
  return geo;
}

/** Bronze and Iron Ages: a long oared war galley with a ram and a square sail. */
function galley(): Group {
  const g = new Group();
  const hull = wood();
  add(g, hullBlock(16, 3.2, 0.9, 1.3), hull, 0, 0, 0);
  add(g, new BoxGeometry(2.7, 0.1, 13.5), darkWood(), 0, 1.3, -0.5);
  // Bronze ram at the bow, painted eyes along the strakes in team colour.
  add(g, new CylinderGeometry(0.05, 0.35, 1.6, 8).rotateX(Math.PI / 2), steel('#8a6a3a'), 0, -0.1, 8.4);
  add(g, new BoxGeometry(3.3, 0.22, 10), owner(), 0, 0.9, 0);
  // Curved stern post.
  add(g, new CylinderGeometry(0.12, 0.2, 2.6, 8).rotateX(-0.5), darkWood(), 0, 2.2, -7.4);
  // Oars, a bank on each side.
  const oar = new CylinderGeometry(0.05, 0.05, 3.4, 5).rotateZ(Math.PI / 2 - 0.45);
  for (let k = 0; k < 9; k++) {
    const z = -5 + k * 1.15;
    add(g, oar, darkWood(), 2.6, 0.45, z);
    add(g, oar.clone().rotateY(Math.PI), darkWood(), -2.6, 0.45, z);
  }
  mastAndSail(g, 0.5, 7.5, 5.2, owner());
  return g;
}

/** Modern Era: a grey destroyer with a gun turret, bridge, funnel and radar mast. */
function destroyer(cruiser = false): Group {
  const g = new Group();
  const grey = steel(cruiser ? '#7c848b' : '#8a9299');
  const deck = steel('#5a6066');
  const len = cruiser ? 34 : 30;
  add(g, hullBlock(len, 4.2, 1.6, 2.2), grey, 0, 0, 0);
  add(g, new BoxGeometry(3.6, 0.1, len * 0.86), deck, 0, 2.25, -0.6);
  // Boot topping: a dark band at the waterline, and the owner's stripe on the bow.
  add(g, new BoxGeometry(4.0, 0.3, len * 0.82), dark(), 0, 0.05, -0.6);
  add(g, new BoxGeometry(4.25, 0.5, 2.4), owner(), 0, 1.4, len * 0.3);
  // Bridge and superstructure.
  add(g, new BoxGeometry(3.0, 2.2, 6.5), grey, 0, 3.4, 2.0);
  add(g, new BoxGeometry(2.6, 1.2, 3.0), grey, 0, 5.1, 3.2);
  add(g, new BoxGeometry(2.7, 0.35, 0.2), dark(), 0, 5.3, 4.72);
  // Funnel and mast with radar.
  add(g, new BoxGeometry(1.6, 2.4, 2.2), grey, 0, 4.4, -1.8);
  add(g, new BoxGeometry(1.7, 0.3, 2.3), dark(), 0, 5.7, -1.8);
  add(g, new CylinderGeometry(0.12, 0.18, 6, 8), dark(), 0, 7.6, 1.6);
  add(g, new BoxGeometry(2.2, 0.5, 0.25), dark(), 0, 9.2, 1.6);
  if (cruiser) {
    // Missile cells fore and aft.
    for (const z of [len * 0.25, -len * 0.3]) {
      add(g, new BoxGeometry(2.4, 0.4, 3.2), deck, 0, 2.5, z);
      for (let r = 0; r < 2; r++) for (let c = 0; c < 4; c++) add(g, new BoxGeometry(0.4, 0.06, 0.4), dark(), (r - 0.5) * 0.9, 2.73, z + (c - 1.5) * 0.7);
    }
  } else {
    // Forward gun turret.
    add(g, new CylinderGeometry(0.9, 1.1, 0.9, 12), grey, 0, 2.75, len * 0.22);
    add(g, new CylinderGeometry(0.12, 0.14, 3.6, 8).rotateX(Math.PI / 2), dark(), 0, 2.9, len * 0.22 + 2.2);
    // Helicopter pad aft.
    add(g, new BoxGeometry(3.4, 0.05, 4.5), new MeshStandardMaterial({ color: '#3a3f44', roughness: 0.9 }), 0, 2.33, -len * 0.38);
  }
  return g;
}

/** Register the procedural hulls as named models (`proc/raft`, `proc/skiff`, ...) so units can ride them. */
export function registerNavy(assets: Assets): void {
  assets.register('proc/raft', raft());
  assets.register('proc/skiff', skiff());
  assets.register('proc/trawler', trawler());
  assets.register('proc/galley', galley());
  assets.register('proc/destroyer', destroyer());
  assets.register('proc/cruiser', destroyer(true));
}

/**
 * A dock's pier, laid out from the footprint's edge over the water on side
 * `side` (0 +X, 1 +Z, 2 -X, 3 -Z), for a `size`-tile footprint centred on the
 * origin. Plank jetty on posts early on, a concrete quay with a crane later.
 */
export function makePier(size: number, side: number, era: number, team: Team, teamColor: string): Group {
  const k = new TownKit();
  const reach = 1.5;
  const style = eraStyle(era);
  const w = style === 2 ? size * 0.8 : 1.1;
  const x0 = size / 2 - 0.2;
  const len = reach + 0.4;
  const end = x0 + len;
  // Built along +X, then turned to the water side.
  if (style < 2) {
    const planks = Math.round(len / 0.105);
    for (let i = 0; i < planks; i++) k.box(hash2(i, 3, 8) > 0.7 ? 'plankGrey' : 'plank', x0 + ((i + 0.5) / planks) * len, 0.1 + hash2(i, 5, 8) * 0.012, 0, (len / planks) * 0.9, 0.05, w * (0.97 + hash2(i, 7, 8) * 0.06));
    for (const z of [-w / 2 + 0.1, 0, w / 2 - 0.1]) k.box('beam', x0 + len / 2, 0.04, z, len, 0.06, 0.07);
    for (let i = 0; i <= 3; i++) for (const z of [-1, 1]) {
      const x = size / 2 + (i / 3) * reach;
      k.cyl('log', x, -0.55, (z * w) / 2, 0.055, 0.065, 0.85 + hash2(i, z + 2, 9) * 0.08, 9);
      k.cyl('rope', x, 0.2, (z * w) / 2, 0.063, 0.063, 0.035, 9);
    }
    for (let i = 0; i < 3; i++) k.add(new TorusGeometry(0.075 - i * 0.012, 0.014, 5, 16).rotateX(Math.PI / 2), 'rope', new Vector3(end - 0.32, 0.17 + i * 0.022, -w / 2 + 0.22));
    crate(k, end - 0.75, -w / 2 + 0.2, 0.15, 0.3, 0.15);
    barrel(k, end - 0.5, w / 2 - 0.18, 0.9, 0.15);
  } else {
    const deck = era >= 7 ? 'ceramic' : 'concrete';
    k.box(deck, x0 + len / 2, 0.03, 0, len, 0.12, w);
    k.box(era >= 7 ? 'glow' : 'yellow', end - 0.03, 0.145, 0, 0.03, 0.012, w - 0.06);
    for (const z of [-1, 1]) k.box(era >= 7 ? 'glow' : 'yellow', x0 + len / 2, 0.145, z * (w / 2 - 0.04), len - 0.1, 0.012, 0.025);
    for (let i = 0; i <= 4; i++) for (const z of [-1, 1]) {
      const x = size / 2 + 0.05 + (i / 4) * (reach - 0.1);
      k.cyl('concreteDark', x, -0.55, z * (w / 2 - 0.12), 0.09, 0.09, 0.6, 12);
      k.add(new TorusGeometry(0.07, 0.028, 7, 16), 'black', new Vector3(x, 0.05, z * (w / 2 + 0.02)));
      k.cyl('steelwork', x, 0.15, z * (w / 2 - 0.1), 0.028, 0.034, 0.07, 10);
    }
    // Rail-mounted portal crane: legs, machine house in the owner's colour, lattice jib and a load.
    const [cx, cz] = [size / 2 + 0.45, -w / 2 + 0.55];
    for (const z of [-0.3, 0.3]) k.box('steelwork', x0 + len / 2, 0.15, cz + z, len - 0.2, 0.018, 0.025);
    for (const a of [-0.18, 0.18]) for (const z of [-0.3, 0.3]) {
      k.box('yellow', cx + a, 0.17, cz + z, 0.05, 0.62, 0.05);
      k.box('black', cx + a, 0.16, cz + z, 0.09, 0.05, 0.06);
    }
    k.box('yellow', cx, 0.77, cz, 0.46, 0.06, 0.68);
    k.cyl('steelwork', cx, 0.83, cz, 0.13, 0.15, 0.07, 16);
    k.box('cloth', cx - 0.08, 0.9, cz, 0.42, 0.22, 0.28);
    k.box('curtain', cx + 0.16, 0.92, cz + 0.08, 0.1, 0.15, 0.13);
    k.box('steelwork', cx - 0.08, 1.12, cz, 0.44, 0.02, 0.3);
    const pitch = 0.72;
    const jib = 1.35;
    for (const z of [-0.05, 0.05]) for (const y of [0, 0.07]) k.tube('yellow', cx + 0.06, 1.0 + y, cz + z, jib, 0.012, 0.009, pitch);
    for (let i = 0; i < 10; i++) {
      const t = 0.06 + (i / 10) * jib;
      k.tube('yellow', cx + 0.06 + Math.cos(pitch) * t, 1.0 + Math.sin(pitch) * t, cz + (i % 2 ? 0.05 : -0.05), 0.16, 0.006, 0.006, pitch + 0.45);
    }
    const tip = cx + 0.06 + Math.cos(pitch) * jib;
    const top = 1.0 + Math.sin(pitch) * jib;
    k.tube('black', cx - 0.2, 1.12, cz, Math.hypot(tip - cx + 0.2, top - 1.12), 0.005, 0.005, Math.atan2(top - 1.12, tip - cx + 0.2));
    k.box('black', tip, 0.62, cz, 0.008, top - 0.62, 0.008);
    k.box('boxRed', tip, 0.42, cz, 0.24, 0.2, 0.44);
    crate(k, size / 2 + 0.7, 0.7, 0.2, 0.2, 0.15);
  }
  const g = k.build(era, team, teamColor);
  if (style < 2) {
    const boat = new Group();
    bowlHull(boat, 6, 2, 0.4, wood(), 0.35);
    boat.scale.setScalar(0.12);
    boat.rotation.y = Math.PI / 2;
    boat.position.set(size / 2 + reach * 0.6, 0.0, w / 2 + 0.25);
    g.add(boat);
  }
  g.rotation.y = -side * (Math.PI / 2);
  return g;
}
