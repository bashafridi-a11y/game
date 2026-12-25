import type { BufferGeometry } from 'three';
import type { EntityKind } from '../entities/types';
import { ball, block, box, cone, cyl, gable, merge, part, shade, sphere } from './kit';

/**
 * Low-poly building models per era style (0 primitive, 1 classic, 2 modern).
 * Local origin = footprint centre on the ground; footprint spans +-size/2.
 * Every design here is original to Nations Through Fire.
 */
type G = BufferGeometry;

function flag(team: string, x: number, z: number, h: number, w = 0.32): G[] {
  return [
    part(cyl(0.02, 0.025, h, 5), '#3a2a1a', { p: [x, h / 2, z] }),
    part(box(w, 0.2, 0.02), team, { p: [x + w / 2, h - 0.12, z] }),
    part(box(0.02, 0.2, w * 0.7), shade(team, 0.8), { p: [x, h - 0.12, z + w * 0.35] }),
  ];
}

function hut(x: number, z: number, r: number, h: number, hide = '#b98a52'): G[] {
  return [
    part(sphere(r, 10, 6), hide, { p: [x, 0, z], s: [1, h / r, 1] }, 0.12),
    part(box(r * 0.45, h * 0.45, 0.06), '#3a2414', { p: [x + r * 0.15, h * 0.22, z + r * 0.92] }),
    part(cyl(0.015, 0.015, 0.3, 4), '#5a3a1e', { p: [x - 0.04, h + 0.08, z], r: [0, 0, 0.3] }),
    part(cyl(0.015, 0.015, 0.3, 4), '#5a3a1e', { p: [x + 0.04, h + 0.08, z], r: [0, 0, -0.3] }),
  ];
}

function logs(x: number, z: number, n: number): G[] {
  const out: G[] = [];
  for (let i = 0; i < n; i++) {
    const row = i < 3 ? 0 : i < 5 ? 1 : 2;
    const k = i < 3 ? i : i < 5 ? i - 3 : 0;
    out.push(part(cyl(0.07, 0.07, 0.6, 7), '#7a5232', { p: [x, 0.07 + row * 0.12, z + (k - (row === 0 ? 1 : row === 1 ? 0.5 : 0)) * 0.15], r: [0, 0, Math.PI / 2] }, 0.1));
  }
  return out;
}

function crenels(w: number, d: number, y: number, col: string): G[] {
  const out: G[] = [];
  const step = 0.22;
  for (let x = -w / 2 + 0.06; x <= w / 2 - 0.05; x += step) {
    out.push(part(box(0.1, 0.12, 0.1), col, { p: [x, y + 0.06, -d / 2 + 0.05] }, 0.1));
    out.push(part(box(0.1, 0.12, 0.1), col, { p: [x, y + 0.06, d / 2 - 0.05] }, 0.1));
  }
  for (let z = -d / 2 + 0.06; z <= d / 2 - 0.05; z += step) {
    out.push(part(box(0.1, 0.12, 0.1), col, { p: [-w / 2 + 0.05, y + 0.06, z] }, 0.1));
    out.push(part(box(0.1, 0.12, 0.1), col, { p: [w / 2 - 0.05, y + 0.06, z] }, 0.1));
  }
  return out;
}

function windows(w: number, d: number, h: number, floors: number, x0 = 0, z0 = 0, lit = '#f0d890', dark = '#2a3a4e'): G[] {
  const out: G[] = [];
  for (let f = 0; f < floors; f++) {
    const y = 0.25 + f * ((h - 0.3) / floors);
    for (let i = 0; i < Math.floor(w / 0.28); i++) {
      const x = x0 - w / 2 + 0.2 + i * 0.28;
      out.push(part(box(0.12, 0.14, 0.02), (i + f) % 3 === 0 ? lit : dark, { p: [x, y, z0 + d / 2 + 0.005] }));
    }
    for (let i = 0; i < Math.floor(d / 0.28); i++) {
      const z = z0 - d / 2 + 0.2 + i * 0.28;
      out.push(part(box(0.02, 0.14, 0.12), (i + f) % 4 === 1 ? lit : dark, { p: [x0 + w / 2 + 0.005, y, z] }));
    }
  }
  return out;
}

function capital(style: number, team: string): G[] {
  if (style === 0) {
    return [
      ...hut(0, -0.2, 0.75, 0.85, '#a87a48'),
      ...hut(-0.85, 0.65, 0.42, 0.5),
      ...hut(0.8, 0.7, 0.4, 0.46, '#c09a62'),
      ...[0, 1, 2, 3, 4, 5].map((k) => part(ball(0.06), '#7a7a72', { p: [0.0 + Math.cos(k) * 0.16, 0.04, 0.85 + Math.sin(k) * 0.16] })),
      part(cone(0.08, 0.22, 5), '#ff8a2a', { p: [0, 0.12, 0.85] }),
      part(cyl(0.05, 0.06, 1.3, 6), '#6a3a1e', { p: [0.95, 0.65, -0.9] }),
      part(box(0.14, 0.14, 0.14), '#c8a040', { p: [0.95, 1.1, -0.9] }),
      ...flag(team, 0.95, -0.9, 1.6, 0.45),
    ];
  }
  if (style === 1) {
    const stone = '#a8a296';
    return [
      block(2.5, 0.7, 2.5, stone),
      ...crenels(2.5, 2.5, 0.7, stone),
      block(1.3, 1.6, 1.3, '#b8b2a4', 0, 0, 0),
      ...crenels(1.3, 1.3, 1.6, '#b8b2a4'),
      ...[[-1.15, -1.15], [1.15, -1.15], [-1.15, 1.15], [1.15, 1.15]].flatMap(([x, z]) => [
        part(cyl(0.28, 0.3, 1.05, 10), '#9a9488', { p: [x, 0.52, z] }, 0.08),
        part(cone(0.34, 0.45, 10), team, { p: [x, 1.27, z] }),
      ]),
      part(box(0.36, 0.5, 0.05), '#4a2e18', { p: [0.3, 0.25, 1.26] }),
      part(box(0.4, 0.9, 0.03), team, { p: [-0.3, 1.05, 0.66] }),
      ...windows(1.3, 1.3, 1.5, 2, 0, 0, '#f0c860', '#2a2a2a'),
      ...flag(team, 0, 0, 2.4, 0.5),
    ];
  }
  return [
    block(2.6, 0.08, 2.6, '#8a8a84'),
    block(2.2, 1.1, 1.8, '#c8ccd0', 0, 0.2, 0.08),
    block(1.4, 0.9, 1.2, '#a8b8c8', 0.2, -0.1, 1.18),
    ...windows(2.2, 1.8, 1.1, 3, 0, 0.2, '#e8f0ff', '#3a5a7a').map((g) => g.translate(0, 0.08, 0)),
    part(box(2.22, 0.08, 1.82), team, { p: [0, 0.55, 0.2] }),
    part(cyl(0.4, 0.4, 0.04, 16), '#5a5a5a', { p: [0.2, 2.1, -0.1] }),
    part(box(0.3, 0.012, 0.06), '#f0f0f0', { p: [0.2, 2.13, -0.1] }),
    part(cyl(0.015, 0.015, 0.9, 4), '#3a3a3a', { p: [-0.8, 1.6, 0.6] }),
    part(sphere(0.12, 8, 6), '#e0e0e0', { p: [-0.5, 1.28, 0.7], s: [1, 0.5, 1] }),
    ...flag(team, 1.0, 1.0, 1.4, 0.4),
  ];
}

function house(style: number, team: string): G[] {
  if (style === 0) return [...hut(0, 0, 0.62, 0.72), ...flag(team, 0.55, -0.55, 0.9, 0.2)];
  if (style === 1) {
    return [
      block(1.2, 0.7, 1.0, '#e4d8bc'),
      ...[-0.6, 0, 0.6].map((x) => part(box(0.06, 0.7, 0.02), '#4a2e18', { p: [x, 0.35, 0.51] })),
      part(box(1.2, 0.05, 0.02), '#4a2e18', { p: [0, 0.4, 0.51] }),
      gable(1.35, 1.15, 0.55, '#9a4a32', 0.7),
      block(0.14, 0.5, 0.14, '#7a6a5a', 0.35, -0.3, 0.8),
      part(box(0.2, 0.32, 0.03), '#5a3420', { p: [-0.25, 0.16, 0.51] }),
      part(box(0.18, 0.16, 0.03), '#f0c860', { p: [0.3, 0.42, 0.51] }),
      part(box(1.36, 0.05, 0.04), team, { p: [0, 0.71, 0.58] }),
    ];
  }
  return [
    block(1.3, 1.4, 1.1, '#b85a40'),
    ...windows(1.3, 1.1, 1.4, 4, 0, 0, '#f0e0a0', '#2a3a4a'),
    block(1.34, 0.06, 1.14, '#6a6a6a', 0, 0, 1.4),
    block(0.3, 0.2, 0.25, '#9a9a9a', 0.3, -0.2, 1.46),
    part(box(1.32, 0.06, 0.03), team, { p: [0, 0.12, 0.57] }),
  ];
}

function storehouse(style: number, team: string): G[] {
  if (style === 0) {
    return [
      ...[[-0.5, -0.4], [0.5, -0.4], [-0.5, 0.3], [0.5, 0.3]].map(([x, z]) => part(cyl(0.04, 0.05, 0.75, 5), '#5a3a1e', { p: [x, 0.37, z] })),
      part(box(1.3, 0.05, 0.95), '#9a7448', { p: [0, 0.72, -0.05], r: [0.25, 0, 0] }, 0.15),
      ...logs(-0.15, -0.05, 6),
      part(cyl(0.13, 0.1, 0.18, 8), '#b88a4a', { p: [0.45, 0.09, 0.55] }),
      part(cyl(0.12, 0.09, 0.16, 8), '#a87a3a', { p: [0.15, 0.08, 0.62] }),
      ...flag(team, -0.6, 0.55, 0.9, 0.2),
    ];
  }
  if (style === 1) {
    return [
      block(1.3, 0.75, 1.0, '#8a6a44', 0, -0.1),
      gable(1.42, 1.12, 0.5, '#6a5a4a', 0.75, 0, -0.1),
      part(box(0.5, 0.55, 0.03), '#4a3420', { p: [0, 0.28, 0.41] }),
      ...[[-0.5, 0.6], [-0.25, 0.65], [0.5, 0.6]].map(([x, z]) => block(0.2, 0.2, 0.2, '#b08a54', x, z)),
      part(cyl(0.1, 0.1, 0.24, 8), '#7a5030', { p: [0.25, 0.12, 0.65] }),
      part(box(1.32, 0.05, 0.03), team, { p: [0, 0.7, 0.41] }),
    ];
  }
  return [
    block(1.5, 0.8, 1.2, '#9aa2a8', 0, -0.1),
    part(cyl(0.6, 0.6, 1.5, 12, ), '#8a9298', { p: [0, 0.8, -0.1], r: [0, 0, Math.PI / 2], s: [1, 1, 1] }),
    block(0.6, 0.26, 0.24, '#c85030', -0.35, 0.65),
    block(0.6, 0.26, 0.24, '#3a70a8', 0.35, 0.65),
    block(0.6, 0.26, 0.24, team, 0.0, 0.65, 0.26),
    part(box(0.5, 0.5, 0.03), '#5a6268', { p: [0, 0.25, 0.51] }),
  ].map((g, i) => (i === 1 ? g.scale(1, 0.55, 1).translate(0, 0.36, 0) : g));
}

function barracks(style: number, team: string): G[] {
  if (style === 0) {
    const out: G[] = [...hut(-0.2, -0.2, 0.7, 0.8, '#9a7448')];
    for (let a = 0; a < 26; a++) {
      const t = (a / 26) * Math.PI * 2;
      if (Math.abs(t - Math.PI / 4) < 0.35) continue; // gate facing the viewer
      const x = Math.cos(t) * 1.3;
      const z = Math.sin(t) * 1.3;
      out.push(part(cyl(0.06, 0.06, 0.6, 5), '#6e4a28', { p: [x, 0.3, z] }, 0.15));
      out.push(part(cone(0.06, 0.12, 5), '#8a6234', { p: [x, 0.66, z] }));
    }
    out.push(...flag(team, 0.6, -0.6, 1.3, 0.4));
    out.push(part(box(0.5, 0.04, 0.04), '#5a3a1e', { p: [0.55, 0.45, 0.25] }));
    out.push(part(cyl(0.015, 0.015, 0.6, 4), '#a08050', { p: [0.4, 0.3, 0.25], r: [0, 0, 0.2] }));
    out.push(part(cyl(0.015, 0.015, 0.6, 4), '#a08050', { p: [0.65, 0.3, 0.25], r: [0, 0, -0.2] }));
    return out;
  }
  if (style === 1) {
    return [
      block(2.2, 0.9, 1.4, '#9c9284', 0, -0.3),
      gable(2.35, 1.55, 0.6, '#5a5a66', 0.9, 0, -0.3),
      part(box(0.4, 0.6, 0.03), '#4a2e18', { p: [0, 0.3, 0.41] }),
      ...[-0.75, 0.75].map((x) => part(box(0.25, 0.55, 0.02), team, { p: [x, 0.6, 0.42] })),
      ...windows(2.2, 1.4, 0.9, 1, 0, -0.3, '#f0c860', '#2a2a2a'),
      part(cyl(0.03, 0.03, 0.6, 5), '#6a4a2a', { p: [-0.8, 0.3, 0.9] }),
      part(box(0.4, 0.05, 0.05), '#6a4a2a', { p: [-0.8, 0.45, 0.9] }),
      part(ball(0.09), '#c8a060', { p: [-0.8, 0.66, 0.9] }),
      ...flag(team, 0.95, 0.85, 1.3, 0.35),
    ];
  }
  return [
    block(2.2, 0.85, 1.5, '#6e7350', 0, -0.25),
    block(2.24, 0.08, 1.54, '#4e5238', 0, -0.25, 0.85),
    ...windows(2.2, 1.5, 0.85, 2, 0, -0.25, '#d8e0a0', '#1e2418'),
    ...[-0.9, -0.6, -0.3, 0.3, 0.6, 0.9].map((x) => part(box(0.28, 0.14, 0.16), '#b8a878', { p: [x, 0.07, 0.85] }, 0.15)),
    part(cyl(0.012, 0.012, 1.0, 4), '#3a3a3a', { p: [0.8, 1.35, -0.6] }),
    part(box(0.6, 0.05, 1.52), team, { p: [-0.5, 0.87, -0.25] }),
    ...flag(team, -0.95, 0.85, 1.3, 0.35),
  ];
}

function farm(team: string): G[] {
  const out: G[] = [block(1.9, 0.03, 1.9, '#6e5232', 0, 0, 0, 0, 0.1)];
  for (let i = 0; i < 7; i++) out.push(part(box(1.8, 0.03, 0.08), '#5a4026', { p: [0, 0.04, -0.8 + i * 0.27] }));
  for (const [x, z] of [[-0.95, -0.95], [0.95, -0.95], [-0.95, 0.95], [0.95, 0.95]]) out.push(part(cyl(0.025, 0.025, 0.3, 4), '#8a6234', { p: [x, 0.15, z] }));
  out.push(...flag(team, 0.95, 0.95, 0.55, 0.16));
  return out;
}

function factory(team: string): G[] {
  return [
    block(2.4, 0.9, 1.6, '#8a5a44', 0, 0.2),
    ...[-0.8, 0, 0.8].map((x) => gable(0.8, 1.62, 0.35, '#5a5a5a', 0.9, x, 0.2)),
    ...windows(2.4, 1.6, 0.9, 1, 0, 0.2, '#f0b050', '#2a2a2a'),
    ...[[-0.8, -0.85, 1.9], [0, -0.85, 2.3], [0.8, -0.85, 1.7]].flatMap(([x, z, h]) => [
      part(cyl(0.13, 0.16, h, 10), '#6a4a3a', { p: [x, h / 2, z] }, 0.08),
      part(cyl(0.135, 0.135, 0.12, 10), '#d8d8d8', { p: [x, h - 0.25, z] }),
      part(cyl(0.135, 0.135, 0.12, 10), '#c83a2a', { p: [x, h - 0.1, z] }),
    ]),
    part(box(0.7, 0.55, 0.03), '#4a4a4a', { p: [0.4, 0.28, 1.01] }),
    part(box(2.42, 0.07, 0.03), team, { p: [0, 0.75, 1.01] }),
  ];
}

/** Runway, hangar and tower on the airport's ground plan. */
function airfield(team: string): G[] {
  return [
    block(4.8, 0.03, 4.8, '#6a6a66', 0, 0, 0, 0, 0.04),
    part(box(4.8, 0.035, 0.9), '#3a3a3a', { p: [0, 0.03, 0.2] }),
    ...[-2, -1.2, -0.4, 0.4, 1.2, 2].map((x) => part(box(0.4, 0.04, 0.05), '#e8e8e0', { p: [x, 0.035, 0.2] })),
    part(cyl(0.55, 0.55, 2.2, 14), '#9aa0a4', { p: [-1.1, 0, -1.9], r: [Math.PI / 2, 0, Math.PI / 2] }),
    part(cyl(0.16, 0.2, 1.3, 8), '#c8c8c0', { p: [1.6, 0.65, -1.95] }),
    part(cyl(0.34, 0.3, 0.28, 8), '#6ab0d8', { p: [1.6, 1.4, -1.95] }),
    part(cone(0.36, 0.18, 8), '#5a5a5a', { p: [1.6, 1.62, -1.95] }),
    ...flag(team, 2.2, 2.0, 0.9, 0.25),
  ];
}

function silo(team: string): G[] {
  const out: G[] = [part(cyl(0.95, 0.98, 0.08, 20), '#9a9a94', { p: [0, 0.04, 0] })];
  for (let k = 0; k < 16; k++) {
    const a = (k / 16) * Math.PI * 2;
    out.push(part(box(0.3, 0.03, 0.1), k % 2 ? '#e0c030' : '#2a2a2a', { p: [Math.cos(a) * 0.82, 0.09, Math.sin(a) * 0.82], r: [0, -a, 0] }));
  }
  out.push(part(cyl(0.45, 0.45, 0.06, 16), '#5a5a5a', { p: [0, 0.1, 0] }));
  out.push(part(cyl(0.1, 0.12, 0.9, 10), '#e8e8e8', { p: [0, 0.55, 0] }));
  out.push(part(cone(0.1, 0.28, 10), '#c83a2a', { p: [0, 1.14, 0] }));
  out.push(part(box(0.5, 0.1, 0.5), '#7a7a74', { p: [0.55, 0.15, 0], r: [0, 0, -0.5] }));
  out.push(...flag(team, -0.7, 0.6, 0.9, 0.25));
  return out;
}

/** A dish on its pedestal beside a control hut. */
function satstation(team: string): G[] {
  return [
    part(box(2.8, 0.05, 2.8), '#9a9a94', { p: [0, 0.025, 0] }),
    part(cyl(0.16, 0.36, 0.7, 10), '#7c838a', { p: [-0.35, 0.4, -0.35] }),
    part(cone(0.95, 0.4, 20), '#e8e8e2', { p: [-0.2, 1.05, -0.2], r: [Math.PI + 0.6, 0, -0.6] }),
    part(box(1.0, 0.5, 0.7), '#d8d4c8', { p: [0.75, 0.3, 0.75] }),
    part(box(1.02, 0.08, 0.72), team, { p: [0.75, 0.5, 0.75] }),
    ...flag(team, 1.25, -1.1, 0.9, 0.25),
  ];
}

const cache = new Map<string, G>();

export function buildingGeometry(kind: EntityKind, style: number, team: string): G {
  const key = `${kind}|${style}|${team}`;
  let g = cache.get(key);
  if (g) return g;
  let parts: G[];
  switch (kind) {
    case 'capital': parts = capital(style, team); break;
    case 'house': parts = house(style, team); break;
    case 'storehouse': parts = storehouse(style, team); break;
    case 'barracks': parts = barracks(style, team); break;
    case 'farm': parts = farm(team); break;
    case 'factory': parts = factory(team); break;
    case 'airfield': parts = airfield(team); break;
    case 'satstation': parts = satstation(team); break;
    case 'lumberyard': case 'quarry': parts = storehouse(style, team); break;
    case 'stable': case 'workshop': case 'repairshop': case 'academy': case 'market': case 'mint': parts = barracks(style, team); break;
    default: parts = silo(team);
  }
  g = merge(parts);
  cache.set(key, g);
  return g;
}

/** Hovering smoke/fire anchor heights per kind (for chimneys/effects), in world units. */
export function buildingHeight(kind: EntityKind, style: number): number {
  if (kind === 'capital') return style === 0 ? 1.0 : style === 1 ? 1.8 : 1.9;
  if (kind === 'farm' || kind === 'airfield' || kind === 'silo') return 0.4;
  if (kind === 'factory') return 1.2;
  return style === 2 ? 1.3 : 0.9;
}
