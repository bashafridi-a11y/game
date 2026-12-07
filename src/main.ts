import './style.css';
import { CommandQueue } from './engine/commands';
import { startLoop } from './engine/loop';
import { createGame, type EntityId, type GameState } from './engine/state';
import { step } from './systems';
import { Camera } from './render/camera';
import { Renderer } from './render/renderer';
import { Hud } from './ui/hud';
import { CameraInput } from './ui/input';
import { Minimap } from './ui/minimap';
import { SelectionController } from './ui/selection';
import { Placement } from './ui/placement';
import { installOrders } from './ui/orders';
import { installTextures } from './ui/textures';

const LOCAL_PLAYER = 0;
const seed = Number(new URLSearchParams(location.search).get('seed')) || 1337;

const state: GameState = createGame(seed);
const commands = new CommandQueue();

installTextures();
const canvas = document.getElementById('world') as HTMLCanvasElement;
const hudRoot = document.getElementById('hud')!;
const cam = new Camera(state.map.width, state.map.height);
const renderer = new Renderer(canvas);
const minimap = new Minimap(state, cam);
const input = new CameraInput(cam, canvas);
const selection = new SelectionController(state, cam, commands, LOCAL_PLAYER, canvas);
const placement = new Placement(state, cam, selection, commands, LOCAL_PLAYER);
installOrders(state, selection, commands, LOCAL_PLAYER);
const hud = new Hud(hudRoot, LOCAL_PLAYER, minimap, commands, placement);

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

window.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') {
    if (selection.override) selection.override.cancel();
    else selected.clear();
  }
});

let minimapTimer = 0;
let bakeTimer = 0;
startLoop({
  tick() {
    prev.clear();
    for (const id of state.entities) {
      const p = state.c.position[id];
      prev.set(id, { x: p.x, y: p.y });
    }
    step(state, commands.drain());
    selection.prune();
  },
  render(alpha, dt) {
    lastAlpha = alpha;
    if (selection.marker) selection.marker.age += dt;
    input.update(dt);
    cam.update(dt);
    if (input.mouse.inside) {
      const w = cam.viewToWorld(input.mouse.x, input.mouse.y);
      hover = { x: Math.floor(w.x), y: Math.floor(w.y) };
    }
    renderer.render(state, cam, dt, hover, selected, { prev, alpha: lastAlpha }, { box: selection.box, marker: selection.marker, ghost: input.mouse.inside ? placement.ghost(input.mouse.x, input.mouse.y) : null });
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
    }
  },
});

// Debug handle for the console and headless tests.
(window as unknown as { __game: unknown }).__game = { state, cam, selected, commands, placement };
