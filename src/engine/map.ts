import { hash2 } from './rng';

export const enum Terrain {
  Grass = 0,
  Water = 1,
  Shore = 2,
}

export const enum ResourceKind {
  None = 0,
  Tree = 1,
  Berries = 2,
  Gold = 3,
  Stone = 4,
  /** Planted field from a farm: renewable-ish food. */
  Crop = 5,
}

/** Serializable tile map. Flat typed arrays indexed by y * width + x. */
export interface TileMap {
  width: number;
  height: number;
  terrain: Uint8Array;
  resource: Uint8Array;
  /** Remaining amount of the resource on the tile. */
  amount: Uint16Array;
  /** Building entity id occupying the tile, 0 if none. */
  occupant: Int32Array;
}

export const RESOURCE_AMOUNT: Record<ResourceKind, number> = {
  [ResourceKind.None]: 0,
  [ResourceKind.Tree]: 100,
  [ResourceKind.Berries]: 125,
  [ResourceKind.Gold]: 800,
  [ResourceKind.Stone]: 350,
  [ResourceKind.Crop]: 175,
};

export function idx(m: TileMap, x: number, y: number): number {
  return y * m.width + x;
}

export function inBounds(m: TileMap, x: number, y: number): boolean {
  return x >= 0 && y >= 0 && x < m.width && y < m.height;
}

export function isPassable(m: TileMap, x: number, y: number): boolean {
  if (!inBounds(m, x, y)) return false;
  const i = idx(m, x, y);
  const r = m.resource[i];
  // Fields (crops) can be walked over; trees, bushes and rocks block.
  return m.terrain[i] !== Terrain.Water && (r === ResourceKind.None || r === ResourceKind.Crop) && m.occupant[i] === 0;
}

/** Smooth value noise in [0,1) from integer-lattice hashes. */
function valueNoise(x: number, y: number, seed: number): number {
  const x0 = Math.floor(x);
  const y0 = Math.floor(y);
  const fx = x - x0;
  const fy = y - y0;
  const sx = fx * fx * (3 - 2 * fx);
  const sy = fy * fy * (3 - 2 * fy);
  const a = hash2(x0, y0, seed);
  const b = hash2(x0 + 1, y0, seed);
  const c = hash2(x0, y0 + 1, seed);
  const d = hash2(x0 + 1, y0 + 1, seed);
  return a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy;
}

function fbm(x: number, y: number, seed: number): number {
  return (
    valueNoise(x / 12, y / 12, seed) * 0.6 +
    valueNoise(x / 6, y / 6, seed + 1) * 0.3 +
    valueNoise(x / 3, y / 3, seed + 2) * 0.1
  );
}

export interface StartSpot {
  x: number;
  y: number;
}

/**
 * Procedurally generate a map. Pure and deterministic for a given seed.
 * Start spots are kept clear, with berries, gold and stone placed near each.
 */
export function generateMap(width: number, height: number, seed: number, starts: StartSpot[]): TileMap {
  const n = width * height;
  const m: TileMap = {
    width,
    height,
    terrain: new Uint8Array(n),
    resource: new Uint8Array(n),
    amount: new Uint16Array(n),
    occupant: new Int32Array(n),
  };

  const distToStart = (x: number, y: number) =>
    Math.min(...starts.map((s) => Math.hypot(s.x - x, s.y - y)));

  // Lakes.
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const v = fbm(x, y, seed);
      if (v > 0.68 && distToStart(x, y) > 9) m.terrain[idx(m, x, y)] = Terrain.Water;
    }
  }
  // Shoreline: grass next to water becomes sand.
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = idx(m, x, y);
      if (m.terrain[i] !== Terrain.Grass) continue;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = x + dx;
        const ny = y + dy;
        if (inBounds(m, nx, ny) && m.terrain[idx(m, nx, ny)] === Terrain.Water) {
          m.terrain[i] = Terrain.Shore;
          break;
        }
      }
    }
  }

  const place = (x: number, y: number, kind: ResourceKind) => {
    if (!inBounds(m, x, y)) return;
    const i = idx(m, x, y);
    if (m.terrain[i] === Terrain.Water || m.resource[i] !== ResourceKind.None) return;
    m.resource[i] = kind;
    m.amount[i] = RESOURCE_AMOUNT[kind];
  };

  // Forests: a second noise field, kept away from start clearings.
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const v = fbm(x, y, seed + 100);
      const edge = Math.min(x, y, width - 1 - x, height - 1 - y);
      const forest = v > 0.6 || (edge < 2 && hash2(x, y, seed + 7) < 0.7);
      if (forest && distToStart(x, y) > 7 && m.terrain[idx(m, x, y)] === Terrain.Grass) {
        place(x, y, ResourceKind.Tree);
      }
    }
  }

  // Per-start resource clusters (fair, mirrored offsets).
  const cluster = (cx: number, cy: number, kind: ResourceKind, count: number, salt: number) => {
    let placed = 0;
    for (let r = 0; r < 3 && placed < count; r++) {
      for (let dy = -r; dy <= r && placed < count; dy++) {
        for (let dx = -r; dx <= r && placed < count; dx++) {
          if (hash2(cx + dx, cy + dy, seed + salt) < 0.85) {
            const before = m.resource[idx(m, cx + dx, cy + dy)];
            place(cx + dx, cy + dy, kind);
            if (before === ResourceKind.None && m.resource[idx(m, cx + dx, cy + dy)] === kind) placed++;
          }
        }
      }
    }
  };
  starts.forEach((s, i) => {
    const flip = i % 2 === 0 ? 1 : -1;
    cluster(s.x + 5 * flip, s.y - 2 * flip, ResourceKind.Berries, 6, 11);
    cluster(s.x - 3 * flip, s.y + 6 * flip, ResourceKind.Gold, 7, 12);
    cluster(s.x + 6 * flip, s.y + 5 * flip, ResourceKind.Stone, 5, 13);
  });

  // A few contested mines and berry patches scattered mid-map.
  for (let k = 0; k < 6; k++) {
    const x = 8 + Math.floor(hash2(k, 1, seed + 50) * (width - 16));
    const y = 8 + Math.floor(hash2(k, 2, seed + 50) * (height - 16));
    if (distToStart(x, y) < 14) continue;
    const kind = [ResourceKind.Gold, ResourceKind.Stone, ResourceKind.Berries][k % 3];
    cluster(x, y, kind, 5, 20 + k);
  }

  return m;
}
