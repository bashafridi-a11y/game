import { MODERN_WEAPONS } from './nations3d';
import type { Group, Object3D } from 'three';
import { Craft, repaint, type Paint, type V } from './craftKit';
import type { Livery } from './nations3d';

/**
 * What upgrades and promotions add to each machine of air3d.ts, arms3d.ts and
 * vehicles3d.ts, fitted to that machine in its own metres:
 * research (`gear` 1 to 3) brings armour, then heavier fittings, then stores and sandbags;
 * promotion (`rank` 1 to 3) brings a pennant or nose band, victory rings, and a gilded finial.
 */

/** [x, y, z, width, height, depth, pitch, yaw, roll], repeated on the other side unless x is 0. */
type Plate = [number, number, number, number, number, number, number?, number?, number?];
interface Trim {
  paint: Paint;
  /** Foot of the pennant staff. */
  mast?: V;
  /** Victory rings round the barrel: [x, y, z, radius] in the frame of its `recoil` part. */
  rings?: Array<[number, number, number, number]>;
  /** Plates that ride on the turret, added with the second level. */
  turret?: Plate[];
  /** Aircraft: a band in the owner's colour round the nose or tail, [z, half width, half height, y]. */
  band?: [number, number, number, number];
  /** Aircraft: where the row of victory marks starts, on the port side. */
  tally?: V;
  first: Plate[];
  second: Plate[];
  /** Sandbags (ground) or extra bombs and rockets (air), placed at level three. */
  stores: V[];
}

const TRIMS: Record<string, Trim> = {
  'proc/catapult': {
    paint: 'woodDark', mast: [-0.72, 2.45, 0.6],
    first: [[0.86, 1.25, 1.0, 0.05, 0.75, 1.0]], second: [[0.9, 1.5, 1.0, 0.04, 0.06, 1.04], [0.9, 1.0, 1.0, 0.04, 0.06, 1.04]], stores: [],
  },
  'proc/trebuchet': {
    paint: 'woodDark', mast: [-0.72, 3.4, 0],
    first: [[0.86, 1.05, 1.25, 0.05, 0.85, 1.2], [0.86, 1.05, -1.2, 0.05, 0.85, 1.0]], second: [[0.9, 1.35, 1.25, 0.04, 0.07, 1.24], [0.9, 0.78, 1.25, 0.04, 0.07, 1.24], [0.9, 1.35, -1.2, 0.04, 0.07, 1.04]], stores: [],
  },
  'proc/fieldcannon': {
    paint: 'woodDark', mast: [0.29, 0.75, -1.3], rings: [[0, 0, 0.83, 0.2]],
    first: [[0.48, 1.35, 0.62, 0.62, 0.75, 0.05, 0.15]], second: [[0.48, 1.62, 0.63, 0.64, 0.06, 0.07, 0.15], [0.48, 1.08, 0.69, 0.64, 0.06, 0.07, 0.15]], stores: [],
  },
  'proc/howitzer': {
    paint: 'oliveDark', mast: [-0.7, 0.45, -1.9], rings: [[0, 0, 2.32, 0.115]],
    first: [[0.66, 1.82, 0.47, 0.8, 0.28, 0.05, 0.35, 0.22]], second: [[0.62, 0.24, 0.72, 0.62, 0.3, 0.05, -0.3, 0.1]],
    stores: [[-0.75, 0.12, 0.95], [-0.25, 0.12, 1.05], [0.25, 0.12, 1.05], [0.75, 0.12, 0.95], [-0.5, 0.32, 1.0], [0.0, 0.32, 1.05], [0.5, 0.32, 1.0]],
  },
  'proc/rockettruck': {
    paint: 'oliveDark', mast: [-0.95, 1.55, 0.45],
    first: [[1.12, 1.5, 2.3, 0.05, 0.75, 0.95], [0.49, 2.0, 3.32, 0.86, 0.22, 0.05, -0.58]], second: [[1.14, 1.1, -1.7, 0.05, 0.42, 3.2], [0.6, 1.25, 3.62, 0.5, 0.5, 0.06]],
    stores: [[-0.7, 2.86, 1.6], [-0.2, 2.86, 1.55], [0.3, 2.86, 1.55]],
  },
  'proc/railcrawler': {
    paint: 'ceramic', mast: [-0.95, 1.9, -2.7],
    first: [[1.14, 1.42, 0.2, 0.06, 0.4, 3.4, 0, 0, 0.1]], second: [[0.45, 1.92, 1.6, 0.8, 0.06, 0.8, 0.12], [1.18, 1.42, 1.3, 0.05, 0.3, 0.9, 0, 0, 0.1], [1.18, 1.42, -0.9, 0.05, 0.3, 0.9, 0, 0, 0.1]],
    stores: [[0.45, 2.02, -2.0], [-0.45, 2.02, -2.0]],
  },
  'proc/flaktruck': {
    paint: 'oliveDark', mast: [-1.15, 1.6, 0.1], rings: [[0.27, 0.17, 2.0, 0.085], [-0.27, 0.17, 2.0, 0.085], [0.27, -0.17, 2.0, 0.085], [-0.27, -0.17, 2.0, 0.085]],
    first: [[1.0, 1.42, 1.0, 0.05, 0.78, 0.95], [0.3, 1.35, 3.3, 0.5, 0.7, 0.05]], second: [[1.3, 1.62, -1.65, 0.05, 0.62, 3.4], [0.45, 2.02, 1.68, 0.78, 0.2, 0.05, -0.28]],
    stores: [[-0.8, 1.34, -0.3], [-0.3, 1.34, -0.25], [0.25, 1.34, -0.25], [-0.55, 1.54, -0.28], [0.0, 1.54, -0.26]],
  },
  'proc/rocketcarrier': {
    paint: 'oliveDark', mast: [-0.95, 1.55, -2.6],
    first: [[1.08, 1.34, 0.6, 0.05, 0.36, 3.4], [0.45, 1.75, 2.62, 0.7, 0.1, 0.4, -0.4]], second: [[0.3, 1.18, 3.28, 0.5, 0.34, 0.06, 0.3], [1.36, 1.22, 1.6, 0.4, 0.32, 0.9]],
    stores: [[0.35, 1.62, 0.5], [0.8, 1.62, 0.45], [-0.8, 1.62, 0.45], [-0.35, 1.62, 0.5]],
  },
  'proc/salvotruck': {
    paint: 'oliveDark', mast: [-0.95, 1.55, 0.45],
    first: [[1.12, 1.5, 2.3, 0.05, 0.75, 0.95], [0.49, 2.0, 3.32, 0.86, 0.22, 0.05, -0.58]], second: [[1.14, 1.1, -1.7, 0.05, 0.42, 3.2], [0.6, 1.25, 3.62, 0.5, 0.5, 0.06]],
    stores: [[-0.7, 1.5, 0.75], [-0.2, 1.5, 0.75], [0.3, 1.5, 0.75]],
  },
  'proc/swarmcrawler': {
    paint: 'ceramic', mast: [-0.8, 1.7, -2.7],
    first: [[1.1, 1.36, 0.6, 0.05, 0.3, 3.4, 0, 0, 0.1]], second: [[0.45, 2.0, 1.75, 0.7, 0.07, 0.7, -0.2], [1.36, 1.2, -2.2, 0.4, 0.34, 0.9]],
    stores: [[0.55, 1.6, -2.4], [-0.55, 1.6, -2.4]],
  },
  'proc/missiletruck': {
    paint: 'oliveDark', mast: [-1.1, 1.6, 2.0],
    first: [[1.12, 1.5, 3.6, 0.05, 0.75, 0.95]], second: [[1.2, 1.1, -1.7, 0.05, 0.42, 4.2]],
    stores: [[-0.7, 1.5, 1.9], [-0.2, 1.5, 1.9], [0.3, 1.5, 1.9]],
  },
  'proc/starfallcarrier': {
    paint: 'ceramic', mast: [-1.0, 1.7, 1.4],
    first: [[1.2, 1.36, 0.6, 0.05, 0.3, 4.4, 0, 0, 0.1]], second: [[0.45, 2.0, 2.75, 0.7, 0.07, 0.7, -0.2]],
    stores: [[0.75, 1.6, 1.4], [-0.75, 1.6, 1.4]],
  },
  'proc/pulsecrawler': {
    paint: 'ceramic', mast: [-0.8, 2.1, -2.7],
    first: [[1.1, 1.36, 0.6, 0.05, 0.3, 3.4, 0, 0, 0.1]], second: [[0.45, 2.0, 1.75, 0.7, 0.07, 0.7, -0.2], [1.36, 1.2, -2.2, 0.4, 0.34, 0.9]],
    stores: [[0.55, 2.2, -2.2], [-0.55, 2.2, -2.2]],
  },
  'proc/mediumtank': {
    paint: 'oliveDark', mast: [-0.8, 1.7, -2.5], rings: [[0, 0, 1.55, 0.092]],
    first: [[1.32, 0.86, -0.2, 0.05, 0.42, 3.9]], second: [[0.45, 1.44, 2.12, 0.6, 0.09, 0.5, -1.0]],
    turret: [[1.02, 2.0, -0.35, 0.05, 0.42, 1.5]], stores: [[-0.7, 1.78, -2.05], [-0.2, 1.78, -2.1], [0.3, 1.78, -2.1], [0.8, 1.78, -2.05]],
  },
  'proc/battletank': {
    paint: 'oliveDark', mast: [-1.2, 1.55, -3.3], rings: [[0, 0, 3.0, 0.112]],
    first: [[1.7, 0.92, 1.2, 0.06, 0.46, 2.6]], second: [[1.7, 0.92, -1.5, 0.06, 0.46, 0.85], [0.42, 1.36, 2.72, 0.7, 0.1, 0.4, -0.32]],
    turret: [[0.78, 2.18, 1.0, 0.66, 0.07, 0.75, -0.32], [1.36, 2.05, -0.95, 0.07, 0.4, 0.6]], stores: [[-1.0, 1.7, -2.95], [-0.45, 1.7, -3.0], [0.1, 1.7, -3.0], [0.65, 1.7, -3.0]],
  },
  'proc/coiltank': {
    paint: 'greyDark', mast: [-1.2, 1.7, -3.2], rings: [[0.27, 0, 0.55, 0.14], [-0.27, 0, 0.55, 0.14]],
    first: [[1.7, 0.92, 0.6, 0.06, 0.3, 4.4]], second: [[0.45, 1.68, 1.55, 0.7, 0.08, 0.7, -0.2]],
    turret: [[0.78, 2.28, 0.4, 0.34, 0.06, 0.8, -0.4], [0.28, 2.42, -1.0, 0.36, 0.08, 0.6]], stores: [[-0.35, 1.72, -2.6], [0.35, 1.72, -2.6]],
  },
  'proc/armouredcar': {
    paint: 'oliveDark', mast: [-0.62, 1.9, -1.45],
    first: [[0.82, 0.95, -1.35, 0.05, 0.55, 0.7], [0.0, 1.38, 1.7, 0.8, 0.05, 1.1, -0.12]], second: [[0.32, 0.95, 2.58, 0.5, 0.6, 0.05]],
    turret: [[0.7, 2.18, -0.25, 0.05, 0.36, 0.62]], stores: [[-0.35, 2.0, 0.55], [0.25, 2.0, 0.55]],
  },
  'proc/scoutcar': {
    paint: 'oliveDark', mast: [-0.72, 1.5, -1.9],
    first: [[0.99, 0.98, -0.55, 0.04, 0.5, 0.3], [0.55, 1.3, 1.75, 0.5, 0.05, 0.8, -0.14]], second: [[0.45, 1.0, 2.56, 0.7, 0.42, 0.05]],
    turret: [[0.58, 2.24, -0.35, 0.05, 0.42, 0.55]], stores: [[-0.4, 1.46, 1.6], [0.15, 1.46, 1.6]],
  },
  'proc/skimmer': {
    paint: 'greyDark', mast: [-0.3, 1.2, -1.75],
    first: [[0.74, 0.92, 0.35, 0.05, 0.3, 0.8]], second: [[0.3, 0.88, 1.75, 0.4, 0.06, 0.6, -0.25], [0.5, 1.16, -0.9, 0.2, 0.14, 0.6]], stores: [[-0.12, 1.32, -1.55], [0.2, 1.32, -1.0]],
  },
  'proc/pursuit': {
    paint: 'greyDark', band: [-1.75, 0.46, 0.61, 1.88], tally: [0.72, 2.2, 0.55],
    first: [[0.76, 1.75, 0.4, 0.04, 0.5, 1.5]], second: [[1.6, 1.56, 0.7, 0.9, 0.06, 1.1]], stores: [[2.9, 1.12, 0.7], [3.5, 1.2, 0.6]],
  },
  'proc/twinbomber': {
    paint: 'oliveDark', band: [-6.0, 0.51, 0.63, 2.83], tally: [1.02, 2.95, 4.6],
    first: [[1.0, 2.3, 3.6, 0.05, 0.9, 2.2]], second: [[3.0, 3.42, 1.6, 1.0, 0.06, 1.6]], stores: [[1.75, 2.0, 1.4], [4.6, 2.2, 1.2]],
  },
  'proc/interceptor': {
    paint: 'greyDark', band: [6.7, 0.37, 0.38, 1.81], tally: [0.62, 2.12, 4.35],
    first: [[1.56, 1.7, 0.4, 0.05, 0.6, 2.4]], second: [[1.05, 2.22, -2.6, 0.5, 0.06, 2.2]], stores: [[2.95, 1.45, -1.0], [4.1, 1.45, -1.9]],
  },
  'proc/arrowhead': {
    paint: 'nightDark', band: [5.2, 0.5, 0.31, 1.525], tally: [0.72, 1.86, 3.3],
    first: [[1.75, 1.98, 0.2, 0.7, 0.05, 1.6, 0, 0, -0.28]], second: [[2.6, 1.72, -2.2, 0.8, 0.05, 1.2]], stores: [[2.4, 1.25, -0.8], [3.1, 1.2, -1.6]],
  },
  'proc/helicopter': {
    paint: 'oliveDark', band: [-5.6, 0.225, 0.275, 2.79], tally: [0.72, 2.0, 2.6],
    first: [[0.78, 1.75, 2.75, 0.05, 0.6, 1.0]], second: [[1.14, 3.05, -0.1, 0.05, 0.5, 1.5], [0.8, 1.7, 0.2, 0.05, 0.5, 1.6]], stores: [[2.85, 1.72, 0.2]],
  },
  'proc/tiltfan': {
    paint: 'greyLight', band: [-3.2, 0.87, 0.62, 2.05], tally: [1.02, 2.2, 2.4],
    first: [[1.2, 1.95, -1.1, 0.06, 0.6, 0.6]], second: [[0.7, 2.74, 0.35, 0.4, 0.06, 0.9, 0, 0, -0.5]], stores: [[1.5, 1.35, -0.3]],
  },
  'proc/heavybomber': {
    paint: 'greyDark', band: [-8.4, 0.56, 0.64, 3.06], tally: [1.02, 3.0, 7.2],
    first: [[1.03, 2.55, 5.4, 0.05, 0.9, 2.6]], second: [[4.6, 3.5, 0.0, 1.1, 0.06, 1.3]], stores: [[1.8, 2.3, 1.8], [4.9, 2.55, 0.0]],
  },
  'proc/nightwing': {
    paint: 'nightDark', tally: [1.0, 2.52, 2.3],
    first: [[3.6, 2.12, 0.6, 1.3, 0.05, 1.6, 0, 0, -0.1]], second: [[5.6, 1.98, -0.9, 1.2, 0.05, 1.2]], stores: [[0.5, 1.15, 1.0], [0.5, 1.15, -0.4], [0.5, 1.15, -1.8]],
  },
};

/** The nations' war engines share a chassis in each age (engines3d.ts), so they share its fittings too. */
const ENGINE_TRIMS: Record<string, Trim> = {
  cart: {
    paint: 'woodDark', mast: [-0.62, 0.9, -1.5],
    first: [[0.7, 1.05, 0.55, 0.05, 0.5, 1.5]], second: [[0.73, 1.24, 0.55, 0.05, 0.07, 1.54], [0.73, 0.88, 0.55, 0.05, 0.07, 1.54]], stores: [],
  },
  carriage: {
    paint: 'woodDark', mast: [-0.5, 0.8, -1.7],
    first: [[0.62, 1.12, 0.75, 0.05, 0.55, 1.0]], second: [[0.65, 1.32, 0.75, 0.05, 0.07, 1.04], [0.65, 0.94, 0.75, 0.05, 0.07, 1.04]], stores: [],
  },
  crawler: {
    paint: 'oliveDark', mast: [-0.9, 1.6, -2.3],
    first: [[1.12, 1.36, 0.2, 0.06, 0.34, 3.0]], second: [[0.45, 1.82, 1.7, 0.75, 0.07, 0.7, -0.1], [1.4, 1.2, -1.8, 0.4, 0.34, 0.9]],
    stores: [[0.5, 1.72, 2.2], [-0.5, 1.72, 2.2], [0, 1.72, 2.25]],
  },
  nova: {
    paint: 'ceramic', mast: [-0.9, 1.6, -2.3],
    first: [[1.12, 1.36, 0.2, 0.06, 0.34, 3.0]], second: [[0.45, 1.82, 1.7, 0.75, 0.07, 0.7, -0.1], [1.4, 1.2, -1.8, 0.4, 0.34, 0.9]],
    stores: [[0.5, 1.72, 2.2], [-0.5, 1.72, 2.2]],
  },
};
for (const w of ['bolt', 'harpoon', 'rockets', 'siphon', 'mirror', 'sundisc', 'bombard', 'firepot', 'organ', ...MODERN_WEAPONS]) {
  for (const age of Object.keys(ENGINE_TRIMS)) TRIMS[`proc/${w}-${age}`] = ENGINE_TRIMS[age];
}

export const hasTrim = (model: string): boolean => model in TRIMS;

function pennant(c: Craft, [x, y, z]: V, rank: number, tall: number): void {
  const top = y + tall;
  c.rod('gunmetal', [x, y, z], [x, top, z], 0.028, 0.018, 6);
  for (let i = 0; i < Math.min(2, rank); i++) {
    const t = top - 0.04 - i * 0.46;
    const l = 0.95 - i * 0.2;
    c.slab('ownerCloth', [[z, t], [z - l, t - 0.05], [z - l * 0.78, t - 0.19], [z - l, t - 0.32], [z, t - 0.38]], 0.02, x);
    if (rank >= 2) c.box('white', x, t - 0.19, z - l * 0.3, 0.028, 0.32, 0.07);
  }
  if (rank >= 3) c.turn('brass', x, y, z, [[0.02, 0.06], [0.14, 0.05], [0.17, 0.02]], 'y', 10);
  c.ball(rank >= 3 ? 'brass' : 'gunmetal', x, top + 0.03, z, rank >= 3 ? 0.075 : 0.035);
}

const made = new Map<string, Group>();
type Part = 'hull' | 'turret' | 'recoil';

/** The extra parts of one section of a machine of this research and rank; null when it has none. */
export function makeTrim(model: string, part: Part, gear: number, rank: number, owner: string): Group | null {
  const t = TRIMS[model];
  const used = !!t && (part === 'hull' ? gear > 0 || rank > 0 : part === 'turret' ? gear >= 2 && !!t.turret : rank >= 2 && !!t.rings);
  if (!used) return null;
  const key = `${model}|${part}|${gear}|${rank}|${owner}`;
  let g = made.get(key);
  if (!g) {
    const c = new Craft(0, { afloat: true });
    const timber = t.paint === 'woodDark';
    const plates = (list: Plate[], p: Paint) => {
      for (const [x, y, z, w, h, d, pitch = 0, yaw = 0, roll = 0] of list) {
        for (const s of x ? [1, -1] : [1]) c.box(p, s * x, y, z, w, h, d, pitch, s * yaw, s * roll);
        // Bolt heads along upright side armour.
        if (w <= 0.07 && h > 0.2) for (const s of [1, -1]) for (let i = 0; i <= 4; i++) c.box('steel', s * (x + w / 2), y + h * 0.36, z + (i / 4 - 0.5) * d * 0.88, 0.03, 0.045, 0.045);
      }
    };
    if (part === 'turret') plates(t.turret!, t.paint);
    else if (part === 'recoil') {
      for (const [x, y, z, r] of t.rings!) for (let i = 0; i < rank; i++) c.turn(timber ? 'brass' : 'white', x, y, z, [[i * 0.13, r * 1.06], [i * 0.13 + 0.06, r * 1.06]], 'z', 18);
    } else {
      const air = t.tally !== undefined;
      if (gear >= 1) plates(t.first, t.paint);
      if (gear >= 2) plates(t.second, timber ? 'iron' : t.paint);
      if (gear >= 3) {
        const bag = model === 'proc/scoutcar' || model === 'proc/skimmer' ? 0.8 : 1;
        for (const [x, y, z] of t.stores) {
          if (!air) c.ball(t.paint === 'ceramic' || t.paint === 'greyDark' ? 'greyDark' : 'sand', x, y, z, 0.27 * bag, 0.11 * bag, 0.17 * bag);
          else for (const s of [1, -1]) {
            c.turn(model === 'proc/pursuit' || model === 'proc/twinbomber' ? 'oliveDark' : 'white', s * x, y, z, [[-0.75, 0], [-0.7, 0.1], [0.45, 0.13], [0.7, 0.07], [0.8, 0]], 'z', 12);
            c.turn('yellow', s * x, y, z, [[0.4, 0.133], [0.46, 0.133]], 'z', 12);
            c.box('greyDark', s * x, y + 0.16, z, 0.06, 0.2, 0.6);
            for (const roll of [0.785, -0.785]) c.box('greyDark', s * x, y, z - 0.62, 0.42, 0.02, 0.2, 0, 0, roll);
          }
        }
        // Engines of timber get a rack of shot instead of sandbags.
        if (timber) for (let i = 0; i < 6; i++) c.ball('iron', -0.24 + (i % 3) * 0.24, 0.12 + Math.floor(i / 3) * 0.2, model === 'proc/fieldcannon' ? 0.85 : 1.3 + (i % 2) * 0.03, 0.11);
      }
      if (rank >= 1 && t.mast) pennant(c, t.mast, rank, 1.35);
      if (air && rank >= 1) {
        if (t.band && rank >= 2) {
          const [z, w, h, y] = t.band;
          for (let i = 0; i < rank - 1; i++) c.body(i ? 'white' : 'owner', [[z - i * 0.3, w + 0.02, h + 0.02, y], [z - i * 0.3 - (i ? 0.1 : 0.24), w + 0.02, h + 0.02, y]], 28);
        }
        const [x, y, z] = t.tally!;
        for (const s of [1, -1]) for (let i = 0; i < rank * 3; i++) c.box(rank >= 3 ? 'yellow' : 'white', s * x, y - Math.floor(i / 5) * 0.2, z - (i % 5) * 0.16, 0.03, 0.14, 0.06);
      }
    }
    made.set(key, (g = c.build(owner)));
  }
  return g.clone();
}

/** Bolt the right extras onto a machine: hull parts on `root`, the rest on its turret and barrel. */
export function fitTrim(root: Object3D, model: string, gear: number, rank: number, owner: string, livery?: Livery): void {
  const hull = makeTrim(model, 'hull', gear, rank, owner);
  const turret = root.getObjectByName('turret');
  const barrel = root.getObjectByName('recoil') ?? root.getObjectByName('recoil-short');
  const top = turret && makeTrim(model, 'turret', gear, rank, owner);
  const rings = barrel && makeTrim(model, 'recoil', gear, rank, owner);
  if (livery) for (const g of [hull, top, rings]) if (g) repaint(g, owner, livery);
  if (hull) {
    // The machine itself may have been widened (`stout`).
    root.traverse((o) => {
      if (o.userData.stout) hull.scale.x = o.userData.stout as number;
    });
    root.add(hull);
  }
  if (top) {
    // Turret plates are given in hull coordinates.
    top.position.copy(turret.position).negate();
    turret.add(top);
  }
  if (rings) barrel.add(rings);
}
