import { contextTool, cursorCss } from './ui/cursors';
import './style.css';
import { CommandQueue } from './engine/commands';
import { startLoop } from './engine/loop';
import { createGame, type EntityId, type GameState } from './engine/state';
import { step } from './systems';
import { Camera } from './render/camera';
import { Renderer } from './render/renderer';
import { Renderer3D } from './render3d/world3d';
import { Hud } from './ui/hud';
import { CameraInput } from './ui/input';
import { Minimap } from './ui/minimap';
import { SelectionController } from './ui/selection';
import { Placement } from './ui/placement';
import { installOrders } from './ui/orders';
import { Visibility } from './ui/visibility';
import { installTextures } from './ui/textures';

import { FACTIONS } from './entities/factions';
import { DIFFICULTIES, DEFAULT_DIFFICULTY } from './entities/difficulty';
import { TRAINED_KEY, opponentFaction, showSetupMenu, type GameSetup } from './ui/menu';
import { modalOpen } from './ui/modal';
import { toggleManual } from './ui/manual';
import { toggleGameMenu } from './ui/pause';
import { ControlGroups } from './ui/groups';
import { Tutorial } from './ui/tutorial';
import { isKey, settings } from './ui/settings';
import { isTyping } from './ui/input';

const LOCAL_PLAYER = 0;
const params = new URLSearchParams(location.search);
const seed = Number(params.get('seed')) || 1337;
// ?spectate: watch two computer players with the map revealed. ?speed=N: fast-forward.
// ?faction=ashen|tide|sun|iron skips the start menu (with ?opponent=..., ?difficulty=easy|normal|hard);
// ?training starts the training mission.
const spectate = params.has('spectate');
const preset = params.get('faction');
installTextures(); // the menu uses the HUD textures too
const diffParam = DIFFICULTIES.findIndex((d) => d.id === params.get('difficulty'));
const setup: GameSetup | null = spectate
  ? null
  : FACTIONS.some((f) => f.id === preset) || params.has('training')
    ? { mode: params.has('training') ? 'training' : 'skirmish', faction: FACTIONS.some((f) => f.id === preset) ? preset! : FACTIONS[0].id, opponent: params.get('opponent') ?? 'random', difficulty: diffParam >= 0 ? diffParam : DEFAULT_DIFFICULTY }
    : await showSetupMenu(document.body);
try {
  localStorage.setItem(TRAINED_KEY, '1'); // Training is offered up front only on the first launch
} catch {
  /* ignore */
}
const training = setup?.mode === 'training';
const factions: [string, string] | undefined = setup ? [setup.faction, opponentFaction(setup, seed)] : undefined;
const state: GameState = createGame(seed, 64, { ai: [spectate, !training], factions, difficulty: setup?.difficulty, scenario: training ? 'training' : undefined });
const commands = new CommandQueue();
let tutorial: Tutorial | null = null;
{
  // The training mission watches the player's orders.
  const push = commands.push.bind(commands);
  commands.push = (cmd) => {
    tutorial?.saw(cmd);
    push(cmd);
  };
}

const canvas = document.getElementById('world') as HTMLCanvasElement;
const hudRoot = document.getElementById('hud')!;
const cam = new Camera(state.map.width, state.map.height);
// Real-time 3D by default; ?renderer=2d keeps the pixel-art renderer.
let renderer: Pick<Renderer, 'render' | 'resize'>;
if (params.get('renderer') === '2d') renderer = new Renderer(canvas);
else {
  const gl = document.createElement('canvas');
  gl.id = 'world3d';
  document.body.insertBefore(gl, canvas);
  canvas.classList.add('overlay');
  renderer = new Renderer3D(gl, canvas, { fx: params.get('fx') === 'low' ? 'low' : 'high' });
}
const minimap = new Minimap(state, cam);
const input = new CameraInput(cam, canvas);
const selection = new SelectionController(state, cam, commands, LOCAL_PLAYER, canvas);
const placement = new Placement(state, cam, selection, commands, LOCAL_PLAYER);
installOrders(state, selection, commands, LOCAL_PLAYER);
minimap.onOrder = (wx, wy) => selection.orderAt(wx, wy, null);
const hud = new Hud(hudRoot, LOCAL_PLAYER, minimap, commands, placement);
const vis = new Visibility(state, LOCAL_PLAYER);
if (params.has('reveal') || spectate) vis.revealAll = true;
minimap.vis = vis;
selection.isVisible = vis.canSee;
hud.onAttackMove = () => {
  selection.override = {
    click: (wx, wy) => {
      const army = selection.ownSelected().filter((id) => state.c.combat[id] && !state.c.worker[id]);
      if (army.length) commands.push({ type: 'attackMove', player: LOCAL_PLAYER, ids: army, x: wx, y: wy, formation: settings().formation });
      selection.marker = { x: wx, y: wy, age: 0 };
      selection.override = null;
      canvas.style.cursor = '';
    },
    cancel: () => {
      selection.override = null;
      canvas.style.cursor = '';
    },
  };
  canvas.style.cursor = 'cell';
};
hud.onStrike = () => {
  selection.override = {
    click: (wx, wy) => {
      const silos = selection.ownSelected().filter((id) => state.c.kind[id] === 'silo');
      commands.push({ type: 'strike', player: LOCAL_PLAYER, ids: silos, x: wx, y: wy });
      selection.marker = { x: wx, y: wy, age: 0 };
      selection.override = null;
      canvas.style.cursor = '';
    },
    cancel: () => {
      selection.override = null;
      canvas.style.cursor = '';
    },
  };
  canvas.style.cursor = 'crosshair';
};
let announced = false;

const selected = selection.selected;
let hover: { x: number; y: number } | null = null;
// Positions at the previous tick, for render interpolation.
const prev = new Map<EntityId, { x: number; y: number }>();
let lastAlpha = 0;

const home = state.entities.find((id) => state.c.owner[id] === LOCAL_PLAYER && state.c.kind[id] === 'capital')!;
const homePos = state.c.position[home];
cam.centerOnTile(homePos.x + 2.5, homePos.y + 2.5);

const resize = () => renderer.resize(cam);
window.addEventListener('resize', resize);
resize();

const groups = new ControlGroups(state, selection, cam, LOCAL_PLAYER);
groups.blocked = modalOpen;
input.blocked = modalOpen;
hud.onFilter = (kind, remove) => selection.filterKind(kind, remove);
const gameMenu = () => toggleGameMenu(tutorial ? [['Skip training', () => tutorial?.end()]] : []);
hud.onHelp = () => toggleManual();
hud.onMenu = gameMenu;
if (renderer instanceof Renderer3D) renderer.groupBadge = (id) => groups.groupOf(id);
if (training) tutorial = new Tutorial(state, LOCAL_PLAYER, cam, selected, groups.groups, () => (tutorial = null));

window.addEventListener('keydown', (e) => {
  if (isTyping(e)) return;
  if (isKey(e, 'help')) {
    e.preventDefault();
    toggleManual();
    return;
  }
  if (isKey(e, 'menu')) {
    e.preventDefault();
    gameMenu();
    return;
  }
  if (modalOpen()) return;
  if (e.key === 'Escape') {
    if (selection.override) selection.override.cancel();
    else if (selected.size) selected.clear();
    else gameMenu();
  }
});

let lastCursor = '';
let minimapTimer = 0;
let bakeTimer = 0;
startLoop({
  tick() {
    if (modalOpen()) return; // paused while a window is open
    prev.clear();
    for (const id of state.entities) {
      const p = state.c.position[id];
      prev.set(id, { x: p.x, y: p.y });
    }
    step(state, commands.drain());
    selection.prune();
    groups.prune();
  },
  render(alpha, dt) {
    lastAlpha = alpha;
    if (selection.marker) selection.marker.age += dt;
    input.update(dt);
    cam.update(dt);
    if (input.mouse.inside) {
      const w = cam.viewToWorld(input.mouse.x, input.mouse.y);
      hover = { x: Math.floor(w.x), y: Math.floor(w.y) };
      if (hover.x < 0 || hover.y < 0 || hover.x >= state.map.width || hover.y >= state.map.height || vis.tile(hover.x, hover.y) === 0) hover = null;
    }
    // Tool cursor for what a right-click would do here (only outside placement/targeting).
    if (!selection.override) {
      let cur = '';
      if (input.mouse.inside) {
        const w = cam.viewToWorld(input.mouse.x, input.mouse.y);
        const tool = contextTool(state, selection.ownSelected(), LOCAL_PLAYER, selection.pick(w.x, w.y), w.x, w.y, hover !== null);
        if (tool) cur = cursorCss(tool);
      }
      if (cur !== lastCursor) {
        lastCursor = cur;
        canvas.style.cursor = cur;
      }
    } else lastCursor = '?';
    tutorial?.update(performance.now());
    renderer.render(state, cam, dt, hover, selected, { prev, alpha: lastAlpha }, { box: selection.box, marker: selection.marker, ghost: input.mouse.inside ? placement.ghost(input.mouse.x, input.mouse.y) : null }, vis);
    minimapTimer += dt;
    if (minimapTimer > 100) {
      minimapTimer = 0;
      bakeTimer += 100;
      if (bakeTimer >= 2000) {
        bakeTimer = 0;
        minimap.bake(); // resources get used up
      }
      minimap.draw();
      hud.update(state, [...selected], hover);
      if (state.winner >= 0 && !announced) {
        announced = true;
        hud.showBanner(spectate ? `${state.players[state.winner].name.toUpperCase()} WINS` : state.winner === LOCAL_PLAYER ? 'VICTORY' : 'DEFEAT');
      }
    }
  },
}, Math.max(1, Math.min(16, Number(params.get('speed')) || 1)));

// Debug handle for the console and headless tests.
(window as unknown as { __game: unknown }).__game = { state, cam, selected, commands, placement, vis, renderer, groups, selection, get tutorial() { return tutorial; } };
