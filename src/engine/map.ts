import { hash2 } from './rng';
import { BASE_TILES, Biome, mapTypeOf } from '../entities/maptypes';

export const enum Terrain {
  Grass = 0,
  Water = 1,
  Shore = 2,
  /** Shallow river crossing: walkable but slow. */
  Ford = 3,
  /** Bridge deck over a river. */
  Bridge = 4,
  /** Rock face at the rim of a plateau: impassable. */
  Cliff = 5,
}

export const enum ResourceKind {
  None = 0,
  Tree = 1,
  Berries = 2,
  Gold = 3,
  Stone = 4,
  /** Planted field from a farm: renewable-ish food. */
  Crop = 5,
  /** A shoal of fish in open water: food for fishing boats. */
  Fish = 6,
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
  /** Ground elevation in half levels: even = flat ground of level h/2, odd = ramp. */
  elev: Uint8Array;
  /** Climate per tile (Biome). */
  biome: Uint8Array;
  /** Owner + 1 of a gate on the tile (its owner may walk through), 0 if none. */
  gate: Uint8Array;
  /** MapTypeDef id. */
  type: string;
}

export const RESOURCE_AMOUNT: Record<ResourceKind, number> = {
  [ResourceKind.None]: 0,
  [ResourceKind.Tree]: 100,
  [ResourceKind.Berries]: 125,
  [ResourceKind.Gold]: 1400,
  [ResourceKind.Stone]: 350,
  [ResourceKind.Crop]: 175,
  [ResourceKind.Fish]: 250,
};

export function idx(m: TileMap, x: number, y: number): number {
  return y * m.width + x;
}

export function inBounds(m: TileMap, x: number, y: number): boolean {
  return x >= 0 && y >= 0 && x < m.width && y < m.height;
}

/**
 * Can a ground unit stand on tile (x, y)? Water and cliffs block, as do trees,
 * rocks and buildings. Gates let their owner (`player`) through.
 */
export function isPassable(m: TileMap, x: number, y: number, player = -1): boolean {
  if (!inBounds(m, x, y)) return false;
  const i = idx(m, x, y);
  const t = m.terrain[i];
  if (t === Terrain.Water || t === Terrain.Cliff) return false;
  const r = m.resource[i];
  // Fields (crops) can be walked over; trees, bushes and rocks block.
  if (r !== ResourceKind.None && r !== ResourceKind.Crop) return false;
  return m.occupant[i] === 0 || (player >= 0 && m.gate[i] === player + 1);
}

/**
 * Can a ship float on tile (x, y)? Open water, river fords (shallow but
 * navigable) and the water under bridges. Fish shoals don't block.
 */
export function isSailable(m: TileMap, x: number, y: number): boolean {
  if (!inBounds(m, x, y)) return false;
  const t = m.terrain[idx(m, x, y)];
  return t === Terrain.Water || t === Terrain.Ford || t === Terrain.Bridge;
}

/** Can buildings stand on this tile's terrain (not water, cliffs, fords or bridges)? */
export function buildableTerrain(t: number): boolean {
  return t === Terrain.Grass || t === Terrain.Shore;
}

/** Elevation level of a tile (ramps count as the lower level). */
export function levelAt(m: TileMap, x: number, y: number): number {
  if (!inBounds(m, x, y)) return 0;
  return m.elev[idx(m, Math.floor(x), Math.floor(y))] >> 1;
}

/** Height of a tile-grid vertex in half levels: the lowest of the tiles around it, so rims drop as cliffs. */
export function vertexHeight(m: TileMap, vx: number, vy: number): number {
  let h = 255;
  for (let y = vy - 1; y <= vy; y++)
    for (let x = vx - 1; x <= vx; x++) {
      const cx = Math.min(m.width - 1, Math.max(0, x));
      const cy = Math.min(m.height - 1, Math.max(0, y));
      h = Math.min(h, m.elev[cy * m.width + cx]);
    }
  return h;
}

/** Ground height at a world point in half levels, bilinear between tile vertices. */
export function surfaceHeight(m: TileMap, x: number, y: number): number {
  const fx = Math.min(m.width - 1e-3, Math.max(0, x));
  const fy = Math.min(m.height - 1e-3, Math.max(0, y));
  const x0 = Math.floor(fx);
  const y0 = Math.floor(fy);
  const u = fx - x0;
  const v = fy - y0;
  const a = vertexHeight(m, x0, y0);
  const b = vertexHeight(m, x0 + 1, y0);
  const c = vertexHeight(m, x0, y0 + 1);
  const d = vertexHeight(m, x0 + 1, y0 + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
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

/** How far from its town a side can expect the sea, in tiles: 24 on the smallest maps, more on larger ones. */
export function coastRange(size: number): number {
  return 24 + Math.round(Math.max(0, size - BASE_TILES) * 0.2);
}

/** The two homes, in opposite corners. Larger maps leave more country behind each. */
export function startSpots(size: number): StartSpot[] {
  const inset = Math.min(40, 14 + Math.round(Math.max(0, size - BASE_TILES) * 0.1));
  return [
    { x: inset, y: inset },
    { x: size - 1 - inset, y: size - 1 - inset },
  ];
}

const N4: Array<[number, number]> = [[1, 0], [-1, 0], [0, 1], [0, -1]];

/**
 * Procedurally generate a map of the given type. Pure and deterministic for a
 * given seed. Start spots are kept flat and clear, with berries, gold and
 * stone placed near each; every walkable region is linked to the first start
 * (ramps are cut into cliffs where needed).
 */
/** A climate painted around one start, for story maps (each people on its own kind of land). */
export interface Homeland {
  /** Index into the start spots. */
  start: number;
  biome: Biome;
  /** How far it reaches: 1 = up to the midline, 0.6 = a smaller region, 1.6 = most of the map. */
  reach: number;
}

export function generateMap(width: number, height: number, seed: number, starts: StartSpot[], type = 'greenvale', homelands: Homeland[] = []): TileMap {
  const T = mapTypeOf(type);
  const n = width * height;
  /** How many times the land of the smallest map this one has. */
  const area = Math.max(1, n / (BASE_TILES * BASE_TILES));
  const m: TileMap = {
    width,
    height,
    terrain: new Uint8Array(n),
    resource: new Uint8Array(n),
    amount: new Uint16Array(n),
    occupant: new Int32Array(n),
    elev: new Uint8Array(n),
    biome: new Uint8Array(n),
    gate: new Uint8Array(n),
    type: T.id,
  };

  const distToStart = (x: number, y: number) => Math.min(...starts.map((s) => Math.hypot(s.x - x, s.y - y)));

  // --- Climate. Mixed maps run cold to hot across the map (perpendicular to
  // the line between the players, so both starts get mild land) with wet and
  // dry patches.
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      let b: Biome;
      if (T.climate === 'mixed') {
        const temp = 0.5 + (x - y) / (width * 1.3) + (fbm(x, y, seed + 500) - 0.5) * 0.5;
        const wet = fbm(x * 1.3, y * 1.3, seed + 600);
        b = temp < 0.3 ? Biome.Snow : temp > 0.68 && wet < 0.5 ? Biome.Desert : temp > 0.5 && wet > 0.52 ? Biome.Jungle : Biome.Temperate;
        if (distToStart(x, y) < 10) b = Biome.Temperate;
      } else b = T.climate;
      // Homelands: a ragged region round a start, out to `reach` times the distance to the other starts.
      for (const h of homelands) {
        const own = starts[h.start];
        if (!own) continue;
        const dOwn = Math.hypot(own.x - x, own.y - y);
        const dOther = Math.min(...starts.filter((_, k) => k !== h.start).map((o) => Math.hypot(o.x - x, o.y - y)));
        if (dOwn < dOther * h.reach * (0.8 + fbm(x * 1.6, y * 1.6, seed + 700) * 0.4)) b = h.biome;
      }
      m.biome[idx(m, x, y)] = b;
    }
  }

  // --- River: a meandering band between the players, along the anti-diagonal.
  const riverOff = (u: number) => (valueNoise(u / 9, 0.5, seed + 400) - 0.5) * 9 + (valueNoise(u / 4, 3.5, seed + 401) - 0.5) * 2.5;
  const riverDist = (x: number, y: number) => {
    const u = (x - y) / Math.SQRT2;
    const d = (x + y - (width - 1)) / Math.SQRT2;
    return Math.abs(d - riverOff(u));
  };
  const riverHalf = (x: number, y: number) => 1.25 + valueNoise((x - y) / 6, 7.5, seed + 402) * 0.9;
  if (T.river) {
    for (let y = 0; y < height; y++)
      for (let x = 0; x < width; x++) if (riverDist(x + 0.5, y + 0.5) < riverHalf(x, y)) m.terrain[idx(m, x, y)] = Terrain.Water;
  }

  // --- Sea: a wide band of open water between the players, tapering off before
  // the map's far corners so land bridges still join the two shores.
  if (T.sea) {
    const umax = (width - 1) / Math.SQRT2;
    // On larger maps the sea widens rather than the shores: harbours stay within reach of the towns.
    const reach = Math.max(width * 0.11, Math.hypot(width / 2 - starts[0].x, height / 2 - starts[0].y) - (32 + Math.max(0, width - BASE_TILES) * 0.1));
    for (let y = 0; y < height; y++)
      for (let x = 0; x < width; x++) {
        const u = (x + 0.5 - (y + 0.5)) / Math.SQRT2;
        const d = (x + y + 1 - (width - 1)) / Math.SQRT2;
        const t = Math.abs(u) / umax;
        const taper = t < 0.48 ? 1 : t > 0.7 ? 0 : 1 - (t - 0.48) / 0.22;
        if (taper <= 0 || distToStart(x, y) < 13) continue;
        // On the largest maps a strip of shore is kept along the edges, or the sea would cut off the land bridges.
        const half = Math.min((reach + valueNoise(u / 7, 9.5, seed + 451) * 3) * Math.sqrt(taper), umax - Math.abs(u) - width * 0.07);
        const off = (valueNoise(u / 10, 1.5, seed + 450) - 0.5) * 6;
        if (Math.abs(d - off) < half) m.terrain[idx(m, x, y)] = Terrain.Water;
      }
  }

  // --- Elevation: plateaus (and second tiers) away from starts and the river.
  if (T.highlands > 0) {
    const t1 = T.highlands === 2 ? 0.55 : 0.62;
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const i = idx(m, x, y);
        if (m.terrain[i] === Terrain.Water || distToStart(x, y) < 11) continue;
        if (T.river && riverDist(x + 0.5, y + 0.5) < 5) continue;
        const v = fbm(x * 1.15, y * 1.15, seed + 300);
        let lv = v > t1 ? 1 : 0;
        if (T.highlands === 2 && v > t1 + 0.12) lv = 2;
        m.elev[i] = lv * 2;
      }
    }
    // Drop specks: a plateau tile needs a few same-level neighbours.
    for (let pass = 0; pass < 2; pass++)
      for (let y = 0; y < height; y++)
        for (let x = 0; x < width; x++) {
          const i = idx(m, x, y);
          if (!m.elev[i]) continue;
          let same = 0;
          for (const [dx, dy] of N4) if (inBounds(m, x + dx, y + dy) && m.elev[idx(m, x + dx, y + dy)] >= m.elev[i]) same++;
          if (same < 2) m.elev[i] -= 2;
        }
  }

  // --- Lakes on low ground.
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = idx(m, x, y);
      const v = fbm(x, y, seed);
      if (v > T.lakes && m.elev[i] === 0 && distToStart(x, y) > 9) m.terrain[i] = Terrain.Water;
    }
  }

  // --- River crossings: bridges and fords, laid along the x axis.
  if (T.river) {
    const span = width * Math.SQRT2;
    const kinds = T.climate === 'mixed' ? [Terrain.Ford, Terrain.Bridge, Terrain.Ford] : [Terrain.Bridge, Terrain.Ford, Terrain.Bridge];
    // Three crossings, and two more for every further 64 tiles or so of river.
    const count = 3 + 2 * Math.round(Math.max(0, width - BASE_TILES) / BASE_TILES);
    Array.from({ length: count }, (_, k) => 0.24 + (0.52 * k) / (count - 1)).forEach((f, k) => {
      const u = (f - 0.5) * span * 0.9;
      const d = riverOff(u);
      // x - y = u*sqrt2, x + y = (W-1) + d*sqrt2
      const cx = Math.round((u * Math.SQRT2 + width - 1 + d * Math.SQRT2) / 2);
      const cy = Math.round((width - 1 + d * Math.SQRT2 - u * Math.SQRT2) / 2);
      const kind = kinds[k % 2];
      const rows = kind === Terrain.Bridge ? 2 : 3;
      for (let r = 0; r < rows; r++) {
        const y = cy - (rows >> 1) + r;
        if (y < 1 || y >= height - 1) continue;
        // Walk out from the centre both ways over the contiguous water.
        for (const dir of [1, -1]) {
          for (let x = dir === 1 ? cx : cx - 1; x >= 0 && x < width; x += dir) {
            const i = idx(m, x, y);
            if (m.terrain[i] !== Terrain.Water) break;
            m.terrain[i] = kind;
          }
        }
      }
    });
  }

  // --- Cliffs: plateau rims above lower ground.
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = idx(m, x, y);
      if (!m.elev[i] || m.terrain[i] !== Terrain.Grass) continue;
      let rim = false;
      for (let dy = -1; dy <= 1 && !rim; dy++)
        for (let dx = -1; dx <= 1; dx++) {
          const nx = x + dx;
          const ny = y + dy;
          if (inBounds(m, nx, ny) && m.elev[idx(m, nx, ny)] < m.elev[i]) {
            rim = true;
            break;
          }
        }
      if (rim) m.terrain[i] = Terrain.Cliff;
    }
  }

  // --- Shoreline: dry land next to water becomes sand.
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = idx(m, x, y);
      if (m.terrain[i] !== Terrain.Grass) continue;
      for (const [dx, dy] of N4) {
        const nx = x + dx;
        const ny = y + dy;
        const t = inBounds(m, nx, ny) ? m.terrain[idx(m, nx, ny)] : Terrain.Grass;
        if (t === Terrain.Water || t === Terrain.Ford) {
          m.terrain[i] = Terrain.Shore;
          break;
        }
      }
    }
  }

  connectRegions(m, starts[0], seed);

  // --- Oases: green, wooded rings around desert water.
  const oasis = new Uint8Array(n);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = idx(m, x, y);
      if (m.biome[i] !== Biome.Desert || m.terrain[i] === Terrain.Water) continue;
      let near = 99;
      for (let dy = -3; dy <= 3; dy++)
        for (let dx = -3; dx <= 3; dx++)
          if (inBounds(m, x + dx, y + dy) && m.terrain[idx(m, x + dx, y + dy)] === Terrain.Water) near = Math.min(near, Math.hypot(dx, dy));
      if (near <= 3.2 - hash2(x, y, seed + 9) * 0.8) {
        m.biome[i] = Biome.Jungle;
        oasis[i] = 1;
      }
    }
  }

  const place = (x: number, y: number, kind: ResourceKind) => {
    if (!inBounds(m, x, y)) return;
    const i = idx(m, x, y);
    if (!buildableTerrain(m.terrain[i]) || m.resource[i] !== ResourceKind.None) return;
    m.resource[i] = kind;
    m.amount[i] = RESOURCE_AMOUNT[kind];
  };

  // --- Forests: a second noise field, kept away from start clearings.
  // Jungle grows thicker, desert only near oases.
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = idx(m, x, y);
      const b = m.biome[i] as Biome;
      const v = fbm(x, y, seed + 100);
      const edge = Math.min(x, y, width - 1 - x, height - 1 - y);
      const thr = T.forest + (b === Biome.Jungle ? -0.06 : b === Biome.Desert ? 0.12 : 0);
      let forest = v > thr || (edge < 2 && hash2(x, y, seed + 7) < 0.7);
      if (oasis[i]) forest = hash2(x, y, seed + 8) < 0.33;
      if (forest && distToStart(x, y) > 7 && m.terrain[i] === Terrain.Grass) place(x, y, ResourceKind.Tree);
    }
  }

  // --- Per-start resource clusters (fair, mirrored offsets).
  const cluster = (cx: number, cy: number, kind: ResourceKind, count: number, salt: number) => {
    let placed = 0;
    for (let r = 0; r < 3 && placed < count; r++) {
      for (let dy = -r; dy <= r && placed < count; dy++) {
        for (let dx = -r; dx <= r && placed < count; dx++) {
          if (!inBounds(m, cx + dx, cy + dy)) continue;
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
    // A second, farther gold seam: worth a storehouse once the first runs low.
    cluster(s.x + 11 * flip, s.y - 7 * flip, ResourceKind.Gold, 5, 14);
  });

  // --- Contested mines and berry patches mid-map (plateaus favoured: worth holding).
  const wild = Math.round(8 * (1 + (area - 1) * 0.8));
  for (let k = 0; k < wild; k++) {
    const x = 8 + Math.floor(hash2(k, 1, seed + 50) * (width - 16));
    const y = 8 + Math.floor(hash2(k, 2, seed + 50) * (height - 16));
    if (distToStart(x, y) < 14) continue;
    const kind = [ResourceKind.Gold, ResourceKind.Stone, ResourceKind.Berries][k % 3];
    cluster(x, y, kind, 5, 20 + k);
  }

  placeFish(m, starts, seed);
  if (T.sea && width > 200) {
    // Far round the widest seas, both land bridges are kept open through the woods, not just one of them.
    const e = Math.round(width * 0.06);
    for (const at of [{ x: width - 1 - e, y: e }, { x: e, y: height - 1 - e }]) {
      m.resource[idx(m, at.x, at.y)] = ResourceKind.None;
      m.amount[idx(m, at.x, at.y)] = 0;
      for (const st of starts) forestRoad(m, st, at);
    }
  }
  for (let i = 1; i < starts.length; i++) forestRoad(m, starts[0], starts[i]);
  return m;
}

/** Open water big enough to sail (tiles); smaller ponds get no fish and no docks. */
export const SEA_MIN = 40;

/** Sailable regions (4-way) and their sizes. */
export function seaRegions(m: TileMap): { label: Int32Array; size: number[] } {
  const n = m.width * m.height;
  const label = new Int32Array(n).fill(-1);
  const size: number[] = [];
  for (let i = 0; i < n; i++) {
    if (label[i] >= 0 || !isSailable(m, i % m.width, (i / m.width) | 0)) continue;
    const c = size.length;
    let count = 0;
    const q = [i];
    label[i] = c;
    while (q.length) {
      const cur = q.pop()!;
      count++;
      const x = cur % m.width;
      const y = (cur / m.width) | 0;
      for (const [dx, dy] of N4) {
        const nx = x + dx;
        const ny = y + dy;
        if (!isSailable(m, nx, ny)) continue;
        const j = idx(m, nx, ny);
        if (label[j] < 0) {
          label[j] = c;
          q.push(j);
        }
      }
    }
    size.push(count);
  }
  return { label, size };
}

/**
 * Shoals of fish: scattered over open water big enough to sail, plus a
 * fishing ground off each start's nearest coast. Only on plain water tiles
 * with water all round (boats can reach them from every side).
 */
function placeFish(m: TileMap, starts: StartSpot[], seed: number): void {
  const { label, size } = seaRegions(m);
  const open = (x: number, y: number) => {
    if (!inBounds(m, x, y)) return false;
    const i = idx(m, x, y);
    if (m.terrain[i] !== Terrain.Water || label[i] < 0 || size[label[i]] < SEA_MIN || m.resource[i] !== ResourceKind.None) return false;
    for (const [dx, dy] of N4) if (!isSailable(m, x + dx, y + dy)) return false;
    return true;
  };
  const put = (x: number, y: number) => {
    const i = idx(m, x, y);
    m.resource[i] = ResourceKind.Fish;
    m.amount[i] = RESOURCE_AMOUNT[ResourceKind.Fish];
  };
  for (let y = 0; y < m.height; y++) for (let x = 0; x < m.width; x++) if (open(x, y) && hash2(x, y, seed + 60) < 0.04) put(x, y);
  for (const st of starts) {
    // Nearest open water within reach of the town: a fishing ground of up to five shoals.
    let best: [number, number] | null = null;
    const range = coastRange(m.width);
    let bestD = range;
    for (let y = Math.max(0, st.y - range); y <= Math.min(m.height - 1, st.y + range); y++)
      for (let x = Math.max(0, st.x - range); x <= Math.min(m.width - 1, st.x + range); x++) {
        const d = Math.hypot(x - st.x, y - st.y);
        if (d < bestD && open(x, y)) {
          bestD = d;
          best = [x, y];
        }
      }
    if (!best) continue;
    let placed = 0;
    for (let r = 0; r <= 3 && placed < 5; r++)
      for (let dy = -r; dy <= r && placed < 5; dy++)
        for (let dx = -r; dx <= r && placed < 5; dx++) {
          if (Math.max(Math.abs(dx), Math.abs(dy)) !== r || (dx + dy) % 2 !== 0) continue;
          if (open(best[0] + dx, best[1] + dy)) {
            put(best[0] + dx, best[1] + dy);
            placed++;
          }
        }
  }
}

/**
 * Forests must never seal a start off from the others. If no open path joins
 * two starts, cut the cheapest one through the woods (two tiles wide, so an
 * army can march it): trees cost a little more to cross than open ground,
 * water and cliffs a great deal more, and mines can't be crossed.
 */
function forestRoad(m: TileMap, a: StartSpot, b: StartSpot): void {
  const n = m.width * m.height;
  const ground = (i: number) => m.terrain[i] !== Terrain.Water && m.terrain[i] !== Terrain.Cliff;
  // Last resort, where water or rock parts them: a ford, or a way cut up the cliff.
  const cost = (i: number) => (!ground(i) ? 30 : m.resource[i] === ResourceKind.Tree ? 6 : m.resource[i] === ResourceKind.None || m.resource[i] === ResourceKind.Crop ? 1 : -1);
  const from = idx(m, a.x, a.y);
  const to = idx(m, b.x, b.y);
  if (reachable(m, from, to)) return;
  // Dijkstra with a bucket queue (small integer costs, so it stays deterministic and fast).
  const dist = new Int32Array(n).fill(-1);
  const prev = new Int32Array(n).fill(-1);
  const buckets: number[][] = [[from]];
  dist[from] = 0;
  for (let d = 0; d < buckets.length && dist[to] < 0; d++) {
    for (const cur of buckets[d] ?? []) {
      if (dist[cur] !== d) continue;
      const x = cur % m.width;
      const y = (cur / m.width) | 0;
      for (const [dx, dy] of N4) {
        if (!inBounds(m, x + dx, y + dy)) continue;
        const j = idx(m, x + dx, y + dy);
        const c = cost(j);
        if (c < 0 || (dist[j] >= 0 && dist[j] <= d + c)) continue;
        dist[j] = d + c;
        prev[j] = cur;
        (buckets[d + c] ??= []).push(j);
      }
    }
  }
  if (dist[to] < 0) return;
  for (let i = to; i !== from && i >= 0; i = prev[i]) {
    const x = i % m.width;
    const y = (i / m.width) | 0;
    for (const [dx, dy] of [[0, 0], [1, 0], [0, 1]] as const) {
      if (!inBounds(m, x + dx, y + dy)) continue;
      const j = idx(m, x + dx, y + dy);
      if (m.resource[j] === ResourceKind.Tree || m.resource[j] === ResourceKind.Fish) {
        m.resource[j] = ResourceKind.None;
        m.amount[j] = 0;
      }
      if (m.terrain[j] === Terrain.Water) m.terrain[j] = Terrain.Ford;
      else if (m.terrain[j] === Terrain.Cliff && dx === 0 && dy === 0) makeRamp(m, j);
    }
  }
}

/** Can you walk from tile i to tile j past every resource (trees, mines) and water? */
function reachable(m: TileMap, i: number, j: number): boolean {
  const seen = new Uint8Array(m.width * m.height);
  const q = [i];
  seen[i] = 1;
  while (q.length) {
    const cur = q.pop()!;
    if (cur === j) return true;
    const x = cur % m.width;
    const y = (cur / m.width) | 0;
    for (const [dx, dy] of N4) {
      if (!inBounds(m, x + dx, y + dy)) continue;
      const k = idx(m, x + dx, y + dy);
      if (seen[k] || !isPassable(m, x + dx, y + dy)) continue;
      seen[k] = 1;
      q.push(k);
    }
  }
  return false;
}

/**
 * Make every sizeable walkable region reachable from `home`: where a region is
 * cut off by cliffs, turn a stretch of rim into a ramp (half-level height).
 */
function connectRegions(m: TileMap, home: StartSpot, seed: number): void {
  const n = m.width * m.height;
  const walk = (i: number) => m.terrain[i] !== Terrain.Water && m.terrain[i] !== Terrain.Cliff;
  const w = m.width;
  // One flood fill, then the regions are merged as ramps open: a fill per ramp would take a large map many seconds.
  const comp = new Int32Array(n).fill(-1);
  const boss: number[] = [];
  const sizes: number[] = [];
  /** Lowest tile of each region: ties go to the first one met on the map. */
  const firsts: number[] = [];
  const root = (k: number): number => {
    while (boss[k] !== k) k = boss[k] = boss[boss[k]];
    return k;
  };
  const q = new Int32Array(n);
  const startI = idx(m, home.x, home.y);
  for (let k = -1; k < n; k++) {
    const s0 = k < 0 ? startI : k;
    if (comp[s0] >= 0 || !walk(s0)) continue;
    const c = boss.length;
    let head = 0;
    let size = 1;
    q[0] = s0;
    comp[s0] = c;
    while (head < size) {
      const cur = q[head++];
      const x = cur % w;
      if (x > 0 && comp[cur - 1] < 0 && walk(cur - 1)) comp[(q[size++] = cur - 1)] = c;
      if (x < w - 1 && comp[cur + 1] < 0 && walk(cur + 1)) comp[(q[size++] = cur + 1)] = c;
      if (cur >= w && comp[cur - w] < 0 && walk(cur - w)) comp[(q[size++] = cur - w)] = c;
      if (cur < n - w && comp[cur + w] < 0 && walk(cur + w)) comp[(q[size++] = cur + w)] = c;
    }
    boss.push(c);
    sizes.push(size);
    firsts.push(s0);
  }
  const around = (i: number): number[] => {
    const x = i % w;
    const out: number[] = [];
    if (x < w - 1) out.push(i + 1);
    if (x > 0) out.push(i - 1);
    if (i < n - w) out.push(i + w);
    if (i >= w) out.push(i - w);
    return out;
  };
  /** The cliff tiles beside each region (some may have been opened since). */
  const rims: number[][] = boss.map(() => []);
  for (let i = 0; i < n; i++) {
    if (m.terrain[i] !== Terrain.Cliff) continue;
    const by = around(i);
    by.forEach((j, k) => comp[j] >= 0 && !by.some((o, q) => q < k && comp[o] === comp[j]) && rims[comp[j]].push(i));
  }
  /** The regions still on their own. */
  let apart = boss.map((_, k) => k).filter((k) => k > 0 && sizes[k] >= 6);
  /** Take in a tile that has just become a ramp. The home region (0) keeps its number. */
  const opened = (i: number) => {
    const c = boss.length;
    comp[i] = c;
    boss.push(c);
    sizes.push(1);
    firsts.push(i);
    rims.push(around(i).filter((j) => m.terrain[j] === Terrain.Cliff));
    for (const j of around(i)) {
      if (comp[j] < 0) continue;
      const a = root(comp[i]);
      const b = root(comp[j]);
      if (a === b) continue;
      const [keep, gone] = a < b ? [a, b] : [b, a];
      boss[gone] = keep;
      sizes[keep] += sizes[gone];
      if (keep !== 0) firsts[keep] = Math.min(firsts[keep], firsts[gone]);
      const [long, short] = rims[keep].length < rims[gone].length ? [rims[gone], rims[keep]] : [rims[keep], rims[gone]];
      for (const e of short) long.push(e);
      rims[keep] = long;
      rims[gone] = [];
    }
    // A pocket that has just grown large enough counts from now on.
    const now = root(c);
    if (now > 0 && sizes[now] >= 6 && !apart.includes(now)) apart.push(now);
  };
  /** Regions nothing can be done for (islands), by their first tile. */
  const cutOff = new Set<number>();
  const rounds = Math.ceil(60 * Math.max(1, n / (BASE_TILES * BASE_TILES)));
  for (let guard = 0; guard < rounds; guard++) {
    // Region 0 holds the home start. Link the largest unlinked one.
    let target = -1;
    apart = apart.filter((k) => boss[k] === k);
    for (const k of apart) {
      if (cutOff.has(firsts[k])) continue;
      if (target < 0 || sizes[k] > sizes[target] || (sizes[k] === sizes[target] && firsts[k] < firsts[target])) target = k;
    }
    if (target < 0) {
      // Leftover pockets too small to matter become rock.
      for (let i = 0; i < n; i++) {
        const k = comp[i] < 0 ? 0 : root(comp[i]);
        if (k > 0 && sizes[k] < 6 && m.terrain[i] !== Terrain.Ford && m.terrain[i] !== Terrain.Bridge) m.terrain[i] = Terrain.Cliff;
      }
      return;
    }
    // Rim tiles touching both the home region and the target region.
    const cands: number[] = [];
    const touching = [...new Set(rims[target])].filter((i) => m.terrain[i] === Terrain.Cliff).sort((a, b) => a - b);
    for (const i of touching) if (around(i).some((j) => comp[j] >= 0 && root(comp[j]) === 0)) cands.push(i);
    if (!cands.length) {
      // No single rim tile joins them (e.g. a two-tier step or an island): drop
      // the whole region's rim one level so the next pass can try again.
      const drop = touching.filter((i) => hash2(i % w, (i / w) | 0, seed + 77) < 0.25);
      for (const i of drop) makeRamp(m, i);
      for (const i of drop) opened(i);
      if (!drop.length) cutOff.add(firsts[target]);
      continue;
    }
    const pick = (list: number[]) => list.reduce((b, i) => (hash2(i, 3, seed + 31) < hash2(b, 3, seed + 31) ? i : b), list[0]);
    const first = pick(cands);
    const ramps = rampAround(m, first);
    if (sizes[target] > 90) {
      // Big plateaus get a second way up, far from the first.
      const fx = first % w;
      const fy = (first / w) | 0;
      const far = cands.filter((i) => Math.hypot((i % w) - fx, ((i / w) | 0) - fy) > 10);
      if (far.length) ramps.push(...rampAround(m, pick(far)));
    }
    for (const i of ramps) opened(i);
  }
}

function makeRamp(m: TileMap, i: number): void {
  m.terrain[i] = Terrain.Grass;
  m.elev[i] = Math.max(0, m.elev[i] - 1) | 1;
}

/** Turn a rim tile and its rim neighbours (up to 3 wide) into a ramp; gives the tiles that changed. */
function rampAround(m: TileMap, i: number): number[] {
  const out = [i];
  const x = i % m.width;
  const y = (i / m.width) | 0;
  makeRamp(m, i);
  for (const [dx, dy] of N4) {
    const nx = x + dx;
    const ny = y + dy;
    if (inBounds(m, nx, ny) && m.terrain[idx(m, nx, ny)] === Terrain.Cliff) makeRamp(m, idx(m, nx, ny)), out.push(idx(m, nx, ny));
  }
  return out;
}
