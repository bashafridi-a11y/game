import { BASE_TILES, mapSizeOf } from './entities/maptypes';
import { contextTool, cursorCss, type CursorTool } from './ui/cursors';
import './style.css';
import { CommandQueue } from './engine/commands';
import { startLoop } from './engine/loop';
import { createGame, type EntityId, type GameState } from './engine/state';
import { step } from './systems';
import { Camera } from './render/camera';
import { Renderer } from './render/renderer';
import { scanMarks } from './render/scans';
import { Renderer3D } from './render3d/world3d';
import { groundY } from './render3d/height';
import { HEIGHT_PX } from './render3d/camera3d';
import { Hud } from './ui/hud';
import { CameraInput } from './ui/input';
import { Minimap } from './ui/minimap';
import { SelectionController } from './ui/selection';
import { Placement } from './ui/placement';
import { attackLines } from './ui/attackLines';
import { rallyFlags } from './ui/rally';
import { guardMarks } from './ui/guard';
import { canGuard } from './systems/guard';
import { installOrders } from './ui/orders';
import { GarrisonTip } from './ui/garrison';
import { FrontierPanel } from './ui/frontier';
import { Visibility } from './ui/visibility';
import { installTextures } from './ui/textures';
import { installAudio } from './audio';

import { FACTIONS, partOfFaction } from './entities/factions';
import { partOf } from './entities/parts';
import { KINDS } from './entities/types';
import { DIFFICULTIES, DEFAULT_DIFFICULTY } from './entities/difficulty';
import { TRAINED_KEY, opponentFaction, showSetupMenu, type GameSetup } from './ui/menu';
import { modalOpen } from './ui/modal';
import { openManual, toggleManual } from './ui/manual';
import { setPictureSource } from './ui/portrait';
import { openTechTree, setTechTreeSource, toggleTechTree } from './ui/techTree';
import { openControls } from './ui/controls';
import { confirmQuit } from './ui/quit';
import { ControlGroups } from './ui/groups';
import { Tutorial } from './ui/tutorial';
import { MissionPanel, loadProgress, navigate, showCampaignMenu, showDebrief } from './ui/campaign';
import { StoryIntro } from './ui/storyIntro';
import { hasScript, startMission } from './systems/mission';
import { forgetMarches, marchPlaces, sendMarch } from './ui/drill';
import { isKey } from './ui/settings';
import { isTyping } from './ui/input';
import { installBackKeyGuard } from './ui/backKey';
import { SaveManager, pickSaveFromMenu, applyMenuExtras, type Loaded } from './save/manager';
import { registerSaveExtra } from './save/extras';

const LOCAL_PLAYER = 0;
installBackKeyGuard(); // first: the start menu and campaign screen need it too
const params = new URLSearchParams(location.search);
const seed = Number(params.get('seed')) || 1337;
// ?spectate: watch two computer players with the map revealed. ?speed=N: fast-forward.
// ?faction=ashen|tide|sun|iron skips the start menu (with ?opponent=..., ?difficulty=easy|normal|hard);
// ?part=1|2 plays one part of the game (entities/parts.ts); without it these shortcuts climb through every era.
// ?training starts the training mission.
const spectate = params.has('spectate');
const preset = params.get('faction');
installTextures(); // the menu uses the HUD textures too
// ?map=<id> picks the land (see entities/maptypes.ts); otherwise the menu does.
// The start menu can also load a saved game instead of starting a new one.
let mapType = params.get('map') ?? undefined;
let loaded = null as Loaded | null;
const diffParam = DIFFICULTIES.findIndex((d) => d.id === params.get('difficulty'));
// ?mission=<chapter id> starts a story chapter; ?campaign opens the campaign screen first.
const missionParam = params.get('mission');
const fromCampaign = !spectate && !missionParam && params.has('campaign') ? await showCampaignMenu(document.body) : null;
const setup: GameSetup | null = spectate
  ? null
  : (missionParam && hasScript(missionParam)) || fromCampaign
    ? { mode: 'campaign', mission: fromCampaign?.id ?? missionParam!, faction: FACTIONS[0].id, opponent: 'random', difficulty: fromCampaign?.difficulty ?? (diffParam >= 0 ? diffParam : DEFAULT_DIFFICULTY), map: 'greenvale' }
  : FACTIONS.some((f) => f.id === preset) || params.has('training')
    ? { mode: params.has('training') ? 'training' : 'skirmish', faction: FACTIONS.some((f) => f.id === preset) ? preset! : FACTIONS[0].id, opponent: params.get('opponent') ?? 'random', difficulty: diffParam >= 0 ? diffParam : DEFAULT_DIFFICULTY, map: mapType ?? 'greenvale', part: partOf(Number(params.get('part')))?.id ?? (partOfFaction(preset ?? '') === 2 ? 2 : undefined) }
    : await showSetupMenu(document.body, { initialMap: mapType, onLoad: async () => (loaded = await pickSaveFromMenu()) !== null });
try {
  localStorage.setItem(TRAINED_KEY, '1'); // Training is offered up front only on the first launch
} catch {
  /* ignore */
}
if (setup && setup.mode !== 'load' && setup.mode !== 'campaign') mapType = setup.map;
const training = setup?.mode === 'training';
const factions: [string, string] | undefined = setup && setup.mode !== 'load' && setup.mode !== 'campaign' ? [setup.faction, opponentFaction(setup, seed)] : undefined;
const campaign = setup?.mode === 'campaign' && setup.mission ? setup.mission : null;
if (campaign && !params.has('mission')) history.replaceState(null, '', `?mission=${campaign}&difficulty=${DIFFICULTIES[setup!.difficulty]?.id ?? 'normal'}`);
const state: GameState = loaded ? (loaded as Loaded).state : campaign ? startMission(campaign, setup!.difficulty, loadProgress().picks) : createGame(seed, training ? BASE_TILES : mapSizeOf(params.get('size') ?? setup?.size).tiles, { ai: [spectate, !training], factions, difficulty: setup?.difficulty, scenario: training ? 'training' : undefined, mapType, frontier: !training, part: training ? undefined : partOf(Number(params.get('part')))?.id ?? setup?.part });
const commands = new CommandQueue();
let tutorial: Tutorial | null = null;
let missionPanel: MissionPanel | null = null;
let story: StoryIntro | null = null;
/** Time since the player's last attack order, ms: its lines start bright. */
let attackAge = Infinity;
{
  // The training mission watches the player's orders.
  const push = commands.push.bind(commands);
  commands.push = (cmd) => {
    tutorial?.saw(cmd);
    if (cmd.player === LOCAL_PLAYER && cmd.type === 'attack') attackAge = 0;
    if (cmd.player === LOCAL_PLAYER && renderer instanceof Renderer3D) renderer.heed(state, cmd);
    push(cmd);
  };
}

const canvas = document.getElementById('world') as HTMLCanvasElement;
const hudRoot = document.getElementById('hud')!;
const cam = new Camera(state.map.width, state.map.height);
// Real-time 3D by default; ?renderer=2d keeps the pixel-art renderer.
let renderer: Pick<Renderer, 'render' | 'resize'> & { reset?(): void };
const views: HTMLCanvasElement[] = [];
if (params.get('renderer') === '2d') renderer = new Renderer(canvas);
else {
  const gl = document.createElement('canvas');
  gl.id = 'world3d';
  document.body.insertBefore(gl, canvas);
  canvas.classList.add('overlay');
  renderer = new Renderer3D(gl, canvas, { fx: params.get('fx') === 'low' ? 'low' : 'high' });
  views.push(gl);
}
views.push(canvas);
if (!(renderer instanceof Renderer)) cam.liftAt = (x, y) => groundY(state.map, x, y) * HEIGHT_PX;
const minimap = new Minimap(state, cam);
const input = new CameraInput(cam, canvas);
const selection = new SelectionController(state, cam, commands, LOCAL_PLAYER, canvas);
const placement = new Placement(state, cam, selection, commands, LOCAL_PLAYER);
installOrders(state, selection, commands, LOCAL_PLAYER);
minimap.onOrder = (wx, wy) => selection.orderAt(wx, wy, null);
const hud = new Hud(hudRoot, LOCAL_PLAYER, minimap, commands, placement);
const frontierPanel = new FrontierPanel(hudRoot, cam, commands, spectate ? -1 : LOCAL_PLAYER);
const vis = new Visibility(state, LOCAL_PLAYER);
if (params.has('reveal') || spectate) vis.revealAll = true;
minimap.vis = vis;
selection.isVisible = vis.canSee;
if (renderer instanceof Renderer3D) selection.heightOf = renderer.heightOf;
const garrisonTip = new GarrisonTip(hudRoot, LOCAL_PLAYER);
const audio = installAudio({ state, cam, commands, selected: selection.selected, player: LOCAL_PLAYER, canvas, canSee: vis.canSee, tileVisible: (x, y) => vis.tile(x, y) === 2 });
hud.onAttackMove = () => {
  selection.override = {
    click: (wx, wy) => {
      const army = selection.ownSelected().filter((id) => state.c.combat[id] && !state.c.worker[id]);
      if (army.length) sendMarch(state, commands, 'attackMove', LOCAL_PLAYER, army, wx, wy);
      selection.marker = { x: wx, y: wy, age: 0 };
      selection.override = null;
      canvas.style.cursor = '';
    },
    cancel: () => {
      selection.override = null;
      canvas.style.cursor = '';
    },
  };
  canvas.style.cursor = cursorCss('sword');
};
/** Set while choosing what to guard: own units and buildings under the mouse light up, since they can be chosen. */
let guardPick: SelectionController['override'] = null;
hud.onGuard = () => {
  const done = () => {
    selection.override = guardPick = null;
    canvas.style.cursor = '';
  };
  selection.override = guardPick = {
    click: (wx, wy) => {
      const guards = selection.ownSelected().filter((id) => canGuard(state, id));
      const under = selection.pick(wx, wy);
      // An own building or unit is guarded itself; anything else means the spot. A lone unit cannot guard itself.
      const ward = under !== null && state.c.owner[under] === LOCAL_PLAYER && guards.some((id) => id !== under) ? under : 0;
      if (guards.length) commands.push({ type: 'guard', player: LOCAL_PLAYER, ids: guards, target: ward, x: wx, y: wy });
      selection.marker = { x: wx, y: wy, age: 0 };
      done();
    },
    cancel: done,
  };
  canvas.style.cursor = cursorCss('guard');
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
let scanAim = false;
hud.onScan = () => {
  const done = () => {
    selection.override = null;
    scanAim = false;
  };
  selection.override = {
    click: (wx, wy) => {
      commands.push({ type: 'scan', player: LOCAL_PLAYER, ids: selection.ownSelected().filter((id) => state.c.kind[id] === 'satstation'), x: wx, y: wy });
      done();
    },
    cancel: done,
  };
  // The plain arrow: the ring on the ground shows what the satellite will see.
  scanAim = true;
  canvas.style.cursor = '';
};
let announced = false;

const selected = selection.selected;
let hover: { x: number; y: number } | null = null;
// Positions at the previous tick, for render interpolation.
const prev = new Map<EntityId, { x: number; y: number }>();
let lastAlpha = 0;

const centerOnHome = () => {
  const home = state.entities.find((id) => state.c.owner[id] === LOCAL_PLAYER && state.c.kind[id] === 'capital') ?? state.entities.find((id) => state.c.owner[id] === LOCAL_PLAYER);
  const p = home !== undefined ? state.c.position[home] : { x: state.map.width / 2, y: state.map.height / 2 };
  cam.centerOnTile(p.x + 2.5, p.y + 2.5);
};
centerOnHome();

// Save / load (F5 quick save, F9 quick load, F10 menu, autosave).
const saves = new SaveManager(state, LOCAL_PLAYER);
saves.views = views;
registerSaveExtra('camera', {
  save: () => ({ x: cam.x, y: cam.y, zoom: cam.targetZoom }),
  load: (v) => {
    const c = v as { x: number; y: number; zoom: number } | undefined;
    if (!c || !Number.isFinite(c.x) || !Number.isFinite(c.y)) return centerOnHome();
    cam.x = c.x;
    cam.y = c.y;
    if (Number.isFinite(c.zoom)) cam.zoom = cam.targetZoom = c.zoom;
  },
});
saves.onLoaded = () => {
  // Saves keep the map they were made on, which may be larger or smaller than this one.
  cam.setMap(state.map.width, state.map.height);
  prev.clear();
  selected.clear();
  forgetMarches();
  selection.override?.cancel();
  vis.reset();
  renderer.reset?.();
  minimap.bake();
  announced = false; // a won or lost save shows its banner again on the next frame
  missionPanel?.destroy();
  missionPanel = state.mission ? new MissionPanel(state, commands) : null;
  document.querySelector('.debrief-back')?.remove();
  document.querySelector('#hud .banner')?.classList.remove('show');
};

const resize = () => renderer.resize(cam);
window.addEventListener('resize', resize);
resize();

const groups = new ControlGroups(state, selection, cam, LOCAL_PLAYER);
groups.blocked = modalOpen;
input.blocked = modalOpen;
hud.onFilter = (kind, remove) => selection.filterKind(kind, remove);
// The game menu is the save/load screen, with Help, Controls and (in training) Skip training added.
const gameMenu = () => saves.toggle();
saves.addMenuAction('Help', () => openManual());
saves.addMenuAction('Tech tree', () => openTechTree());
saves.addMenuAction('Controls', () => openControls());
saves.addMenuAction('Skip training', () => {
  tutorial?.end();
  saves.toggle();
}, () => tutorial !== null);
saves.addMenuAction('Restart chapter', () => navigate({ mission: state.mission!.id, difficulty: state.mission!.vars.level ?? DEFAULT_DIFFICULTY }), () => !!state.mission);
saves.addMenuAction('Campaign', () => navigate('campaign'), () => !!state.mission);
saves.addMenuAction('Quit', () =>
  confirmQuit({
    save: () => saves.save(saves.suggestedName(), 'manual'),
    toMenu: () => navigate('menu'),
  }),
);
registerSaveExtra('controlGroups', {
  save: () => [...groups.groups].map(([n, g]) => [n, [...g]]),
  load: (v) => {
    groups.groups.clear();
    if (!Array.isArray(v)) return;
    for (const [n, ids] of v as Array<[number, number[]]>) if (Number.isInteger(n) && Array.isArray(ids)) groups.groups.set(n, new Set(ids.filter((id) => Number.isInteger(id))));
    groups.prune();
  },
});
if (loaded) applyMenuExtras(loaded); // after every UI extra (camera, control groups) is registered
hud.onHelp = () => toggleManual();
hud.onTechTree = toggleTechTree;
setPictureSource(renderer instanceof Renderer3D ? renderer.picture : null);
setTechTreeSource({
  state,
  player: LOCAL_PLAYER,
  picture: renderer instanceof Renderer3D ? renderer.picture : null,
  focus: () => [...selected].map((id) => state.c.kind[id]).find((k) => k && KINDS[k].isBuilding),
});
hud.onMenu = gameMenu;
hud.onIdle = () => groups.nextIdle();
if (renderer instanceof Renderer3D) renderer.groupBadge = (id) => groups.groupOf(id);
missionPanel = state.mission ? new MissionPanel(state, commands) : null;
// A fresh story chapter opens with its narrated intro (the sim waits).
const playStory = () => {
  if (!state.mission) return;
  story?.end();
  // The intro shows the whole land (and the foe's home); the fog returns after.
  const fog = vis.revealAll;
  vis.revealAll = true;
  story = new StoryIntro(state, cam, state.mission.id);
  void story.finished.then(() => {
    story = null;
    vis.revealAll = fog;
  });
};
if (state.mission && !loaded && state.tick === 0 && !params.has('nostory')) playStory();
saves.addMenuAction('Replay story', () => {
  saves.toggle();
  playStory();
}, () => !!state.mission);
if (training) tutorial = new Tutorial(state, LOCAL_PLAYER, cam, selected, groups.groups, () => (tutorial = null));

window.addEventListener('keydown', (e) => {
  if (isTyping(e)) return;
  if (isKey(e, 'help')) {
    e.preventDefault();
    toggleManual();
    return;
  }
  if (isKey(e, 'techTree') && !e.metaKey && !e.ctrlKey && !e.altKey) {
    e.preventDefault();
    toggleTechTree();
    return;
  }
  if (isKey(e, 'menu')) {
    e.preventDefault();
    gameMenu();
    return;
  }
  if (modalOpen() || saves.isOpen || story) return;
  if (e.key === 'Escape') {
    if (selection.override) selection.override.cancel();
    else if (selected.size) selected.clear();
    else gameMenu();
  }
});

let lastCursor = '';
// Dev builds only: a handle for headless screenshots and debugging (camera, state, fast-forward).
if (import.meta.env.DEV) {
  (window as unknown as { __epochs: unknown }).__epochs = {
    selection,
    state,
    cam,
    commands,
    renderer,
    forward: (ticks: number) => {
      for (let i = 0; i < ticks; i++) step(state, commands.drain());
    },
  };
}

let minimapTimer = 0;
let bakeTimer = 0;
const loopErrors = new Set<string>();
startLoop({
  onError(err, where) {
    const key = `${where}:${err instanceof Error ? err.message : String(err)}`;
    if (loopErrors.has(key)) return;
    loopErrors.add(key);
    console.error(`Nations Through Fire ${where} error`, err);
  },
  tick() {
    if (modalOpen() || story) return; // paused while a window or the story intro is open
    prev.clear();
    for (const id of state.entities) {
      const p = state.c.position[id];
      prev.set(id, { x: p.x, y: p.y });
    }
    if (saves.paused) {
      commands.drain(); // the game menu is open: time stands still
      return;
    }
    step(state, commands.drain());
    saves.afterTick();
    selection.prune();
    groups.prune();
  },
  render(alpha, dt) {
    lastAlpha = alpha;
    if (selection.marker) selection.marker.age += dt;
    attackAge += dt;
    if (!story) input.update(dt);
    cam.update(dt);
    story?.update();
    if (input.mouse.inside) {
      const w = cam.viewToWorld(input.mouse.x, input.mouse.y);
      hover = { x: Math.floor(w.x), y: Math.floor(w.y) };
      if (hover.x < 0 || hover.y < 0 || hover.x >= state.map.width || hover.y >= state.map.height || vis.tile(hover.x, hover.y) === 0) hover = null;
    }
    audio.update();
    // Tool cursor for what a right-click would do here (only outside placement/targeting).
    if (!selection.override) {
      let cur = '';
      let under: EntityId | null = null;
      let tool: CursorTool | null = null;
      if (input.mouse.inside) {
        const w = cam.viewToWorld(input.mouse.x, input.mouse.y);
        under = selection.pick(w.x, w.y);
        tool = contextTool(state, selection.ownSelected(), LOCAL_PLAYER, under, w.x, w.y, hover !== null, selection.ctrl);
        if (tool) cur = cursorCss(tool);
      }
      if (cur !== lastCursor) {
        lastCursor = cur;
        canvas.style.cursor = cur;
      }
      if (renderer instanceof Renderer3D) renderer.hoverId = under;
      garrisonTip.update(state, selection.box || !canvas.matches(':hover') || modalOpen() || saves.isOpen || story ? null : under, selection.ownSelected(), tool, input.mouse);
    } else {
      lastCursor = '?';
      garrisonTip.hide();
      if (guardPick && selection.override === guardPick && renderer instanceof Renderer3D) {
        const w = cam.viewToWorld(input.mouse.x, input.mouse.y);
        const under = input.mouse.inside ? selection.pick(w.x, w.y) : null;
        renderer.hoverId = under !== null && state.c.owner[under] === LOCAL_PLAYER ? under : null;
      }
    }
    tutorial?.update(performance.now());
    renderer.render(state, cam, dt, hover, selected, { prev, alpha: lastAlpha }, { box: selection.box, marker: selection.marker, rally: rallyFlags(state, selected, LOCAL_PLAYER), scans: scanMarks(state, spectate ? -1 : LOCAL_PLAYER, scanAim && input.mouse.inside ? cam.viewToWorld(input.mouse.x, input.mouse.y) : null), places: marchPlaces(state, selection.ownSelected(), performance.now()), guards: guardMarks(state, selected, LOCAL_PLAYER, { prev, alpha: lastAlpha }), attacks: { lines: attackLines(state, selected, LOCAL_PLAYER, vis.canSee, { prev, alpha: lastAlpha }), age: attackAge }, ghost: input.mouse.inside ? placement.ghost(input.mouse.x, input.mouse.y) : null }, vis);
    saves.afterRender();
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
      frontierPanel.update(state);
      if (state.winner >= 0 && !announced) {
        announced = true;
        hud.showBanner(spectate ? `${state.players[state.winner].name.toUpperCase()} WINS` : state.winner === LOCAL_PLAYER ? 'VICTORY' : 'DEFEAT');
        if (state.mission?.result) {
          const at = state.tick;
          setTimeout(() => {
            if (state.tick !== at || !state.mission?.result) return; // a save was loaded meanwhile
            document.querySelector('#hud .banner')?.classList.remove('show');
            showDebrief(state);
          }, 2600);
        }
      }
      missionPanel?.update();
    }
  },
}, Math.max(1, Math.min(16, Number(params.get('speed')) || 1)));

// Debug handle for the console and headless tests.
(window as unknown as { __game: unknown }).__game = { state, cam, selected, commands, placement, vis, renderer, audio, saves, groups, selection, get tutorial() { return tutorial; }, navigate };
