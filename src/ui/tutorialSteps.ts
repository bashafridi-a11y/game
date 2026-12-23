import { ResourceKind } from '../engine/map';
import type { Command } from '../engine/commands';
import type { EntityId, GameState, Resources } from '../engine/state';
import { ERAS, eraName } from '../entities/eras';
import { KINDS, type EntityKind } from '../entities/types';
import { isResearch } from '../entities/upgrades';
import { keyLabel, keyOf } from './settings';

/**
 * The training mission's script as data (no DOM, so it is testable). Each
 * step says what to do, what to highlight, and how to tell it is done; the
 * checks only read game and UI state.
 */
export const MENTOR = { name: 'Maro Thistlewood', title: 'Wayfinder of the Long Road' };

export interface TutorialCtx {
  s: GameState;
  player: number;
  selected: ReadonlySet<EntityId>;
  /** Commands the player gave since this step began. */
  commands: readonly Command[];
  /** Snapshot taken when this step began. */
  start: { resources: Resources; zoom: number; camX: number; camY: number; counts: Record<string, number> };
  cam: { zoom: number; x: number; y: number };
  /** Control groups the player has made. */
  groups: ReadonlyMap<number, ReadonlySet<EntityId>>;
}

export interface Step {
  id: string;
  text: string;
  /** Done when this returns true; steps without a check wait for Next. */
  done?: (c: TutorialCtx) => boolean;
  /** CSS selectors of HUD elements to make glow. */
  glow?: string[];
  /** A world point to ring on the map. */
  point?: (c: TutorialCtx) => { x: number; y: number } | null;
  /** Manual page that explains more. */
  manual?: string;
}

const own = (c: TutorialCtx, kind?: EntityKind) => c.s.entities.filter((id) => c.s.c.owner[id] === c.player && (!kind || c.s.c.kind[id] === kind));
const built = (c: TutorialCtx, kind: EntityKind) => own(c, kind).filter((id) => c.s.c.construction[id] === undefined);
const gathering = (c: TutorialCtx, kinds: ResourceKind[]) => own(c, 'worker').some((id) => c.s.c.worker[id].task === 'gather' && kinds.includes(c.s.c.worker[id].resKind as ResourceKind));
const army = (c: TutorialCtx) => own(c).filter((id) => !KINDS[c.s.c.kind[id]].isBuilding && !c.s.c.worker[id] && c.s.c.combat[id]);
const enemyUnits = (c: TutorialCtx) => c.s.entities.filter((id) => c.s.c.owner[id] !== c.player && !KINDS[c.s.c.kind[id]].isBuilding);
const enemyBuildings = (c: TutorialCtx) => c.s.entities.filter((id) => c.s.c.owner[id] !== c.player && KINDS[c.s.c.kind[id]].isBuilding);

/** Nearest tile of a resource to the player's capital. */
function nearestRes(c: TutorialCtx, kinds: ResourceKind[]): { x: number; y: number } | null {
  const cap = own(c, 'capital')[0];
  if (cap === undefined) return null;
  const p = c.s.c.position[cap];
  const m = c.s.map;
  let best: { x: number; y: number } | null = null;
  let bd = Infinity;
  for (let y = 0; y < m.height; y++)
    for (let x = 0; x < m.width; x++) {
      if (!kinds.includes(m.resource[y * m.width + x] as ResourceKind)) continue;
      const d = Math.hypot(x - p.x, y - p.y);
      if (d < bd) {
        bd = d;
        best = { x: x + 0.5, y: y + 0.5 };
      }
    }
  return best;
}

function centre(c: TutorialCtx, id: EntityId | undefined): { x: number; y: number } | null {
  if (id === undefined) return null;
  const p = c.s.c.position[id];
  const d = KINDS[c.s.c.kind[id]];
  return d.isBuilding ? { x: p.x + d.size / 2, y: p.y + d.size / 2 } : { x: p.x, y: p.y };
}

export function countKinds(s: GameState, player: number): Record<string, number> {
  const out: Record<string, number> = {};
  for (const id of s.entities) if (s.c.owner[id] === player) out[s.c.kind[id]] = (out[s.c.kind[id]] ?? 0) + 1;
  return out;
}

export function trainingSteps(): Step[] {
  const k = (a: Parameters<typeof keyOf>[0]) => keyLabel(keyOf(a));
  const bronze = ERAS[1];
  const n = (kind: string) => eraName(kind, 0, kind);
  return [
    {
      id: 'welcome',
      text: `Well met, chieftain! I am ${MENTOR.name}. I have walked every road from the first fire to the last machine, and I will walk this one with you. Across the land, a band of raiders has made camp. Before we deal with them, let us build you a village worth defending. Press Next when you are ready.`,
      manual: 'start',
    },
    {
      id: 'camera',
      text: `First, look around. Move the view with ${k('panUp')} ${k('panLeft')} ${k('panDown')} ${k('panRight')}, the arrow keys, or by pushing the mouse to a screen edge. Roll the mouse wheel (or pinch on a trackpad) to zoom in and out.`,
      done: (c) => Math.abs(c.cam.zoom - c.start.zoom) > 0.1 || Math.hypot(c.cam.x - c.start.camX, c.cam.y - c.start.camY) > 120,
      manual: 'controls',
    },
    {
      id: 'select',
      text: 'These are your workers. Left-click one to select it, or drag a box around all three. A ring shows who is selected.',
      done: (c) => [...c.selected].some((id) => c.s.c.owner[id] === c.player && c.s.c.worker[id]),
      point: (c) => centre(c, own(c, 'worker')[0]),
      manual: 'controls',
    },
    {
      id: 'move',
      text: 'Good. Now right-click on open ground to send them there. Right-click is how you give every order: move, gather, build, attack.',
      done: (c) => c.commands.some((m) => m.type === 'move' || m.type === 'gather'),
      manual: 'controls',
    },
    {
      id: 'wood',
      text: 'Wood builds houses and barracks. With a worker selected, point at a tree: the cursor turns into an axe. Right-click to start chopping.',
      done: (c) => gathering(c, [ResourceKind.Tree]),
      point: (c) => nearestRes(c, [ResourceKind.Tree]),
      manual: 'economy',
    },
    {
      id: 'food',
      text: 'Food feeds new workers and soldiers. Select another worker and right-click the berry bushes (the basket cursor).',
      done: (c) => gathering(c, [ResourceKind.Berries, ResourceKind.Crop]),
      point: (c) => nearestRes(c, [ResourceKind.Berries]),
      manual: 'economy',
    },
    {
      id: 'gold',
      text: 'Gold pays for soldiers and upgrades. Send a worker to the gold mine: the cursor becomes a pick. Stone is mined the same way.',
      done: (c) => gathering(c, [ResourceKind.Gold, ResourceKind.Stone]),
      point: (c) => nearestRes(c, [ResourceKind.Gold]),
      manual: 'economy',
    },
    {
      id: 'dropoff',
      text: 'Watch them work. When their arms are full they carry it home to your capital (or a lumber yard or storehouse nearby) and your stock at the top goes up. Wait for a load of wood to arrive.',
      done: (c) => c.s.players[c.player].resources.wood > c.start.resources.wood,
      manual: 'economy',
    },
    {
      id: 'worker',
      text: `More hands, more harvest. Click your ${n('capital')}, then press the worker button (${k('slot1')}) to train a new worker.`,
      done: (c) => own(c, 'worker').length > (c.start.counts.worker ?? 0) || own(c, 'capital').some((id) => c.s.c.production[id]?.queue.includes('worker')),
      glow: ['.cmd[data-tag="worker"]'],
      point: (c) => centre(c, own(c, 'capital')[0]),
      manual: 'start',
    },
    {
      id: 'house',
      text: `Every person needs a roof. Select a worker, press the ${n('house')} button (${k('slot1')}), and left-click a clear spot near your capital. Each house adds room for 5 more.`,
      done: (c) => built(c, 'house').length > (c.start.counts.house ?? 0),
      glow: ['.cmd[data-tag="house"]'],
      manual: 'building',
    },
    {
      id: 'barracks',
      text: `Now a ${n('barracks')} to train soldiers (button ${k('slot3')} with a worker selected). Several workers build faster: right-click the building site with the hammer cursor to send more.`,
      done: (c) => built(c, 'barracks').length > 0,
      glow: ['.cmd[data-tag="barracks"]'],
      manual: 'building',
    },
    {
      id: 'soldiers',
      text: `Click the ${n('barracks')} and train three soldiers. ${n('melee')}s are cheap and sturdy; ${n('ranged')}s hit from a distance. Mixing them is wise.`,
      done: (c) => army(c).length >= 3,
      glow: ['.cmd[data-tag="melee"]', '.cmd[data-tag="ranged"]'],
      point: (c) => centre(c, built(c, 'barracks')[0]),
      manual: 'units',
    },
    {
      id: 'group',
      text: `Select your soldiers (drag a box, or press ${k('allArmy')} for all of them) and press Cmd/Ctrl + 1 to make them group 1. Now pressing 1 picks them again from anywhere; press it twice to jump to them.`,
      done: (c) => [...c.groups.values()].some((g) => [...g].some((id) => c.s.c.combat[id] && !c.s.c.worker[id])),
      manual: 'controls',
    },
    {
      id: 'upgrade',
      text: `A sharper blade wins more fights. Click the ${n('barracks')}, press ${k('upgrades')} (Upgrades) and research one upgrade, such as Attack I for the Foot line.`,
      done: (c) => Object.keys(c.s.players[c.player].tech).length > 0 || own(c, 'barracks').some((id) => c.s.c.production[id]?.queue.some((q) => isResearch(q))),
      glow: ['.cmd[data-tag="upgrades"]'],
      point: (c) => centre(c, built(c, 'barracks')[0]),
      manual: 'upgrades',
    },
    {
      id: 'raiders',
      text: `Now, the raiders! Their camp lies in the far corner. Select group 1, press ${k('attackMove')} for attack-move and click near the ring: your soldiers fight anything on the way. Soldiers who fight earn chevrons and grow stronger; frightened ones may flee, but they come back.`,
      done: (c) => enemyUnits(c).length === 0,
      glow: ['.cmd[data-tag="attackMove"]'],
      point: (c) => centre(c, enemyBuildings(c)[0]),
      manual: 'veterans',
    },
    {
      id: 'advance',
      text: `Well fought! A people that stands still is left behind. Click your capital and advance to the ${bronze.name} (it costs ${bronze.advanceCost.food} food and ${bronze.advanceCost.wood} wood). New eras bring new units and buildings.`,
      done: (c) => c.s.players[c.player].era >= 1 || own(c, 'capital').some((id) => c.s.c.production[id]?.queue.includes('advance')),
      glow: ['.cmd[data-tag="advance"]'],
      point: (c) => centre(c, own(c, 'capital')[0]),
      manual: 'eras',
    },
    {
      id: 'outpost',
      text: 'While the village grows, finish the job: destroy the raiders’ outpost. Right-click it with your soldiers selected (the sword cursor). A side with no buildings left has lost.',
      done: (c) => c.s.winner === c.player || enemyBuildings(c).length === 0,
      point: (c) => centre(c, enemyBuildings(c)[0]),
      manual: 'tips',
    },
    {
      id: 'done',
      text: `The road is yours now, chieftain. Remember: keep training workers, build houses ahead of need, refit your soldiers after each advance, and keep your hero near the front. The manual (${k('help')}) holds the rest. Start a real game whenever you are ready!`,
    },
  ];
}
