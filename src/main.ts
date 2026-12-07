import './style.css';
import { CommandQueue } from './engine/commands';
import { startLoop } from './engine/loop';
import { createGame, type EntityId, type GameState } from './engine/state';
import { KINDS } from './entities/types';
import { step } from './systems';
import { Camera } from './render/camera';
import { Renderer } from './render/renderer';
import { Hud } from './ui/hud';
import { CameraInput } from './ui/input';
import { Minimap } from './ui/minimap';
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
const hud = new Hud(hudRoot, LOCAL_PLAYER, minimap);
const input = new CameraInput(cam, canvas);

// Selection is UI state, not simulation state.
const selected = new Set<EntityId>();
let hover: { x: number; y: number } | null = null;

const home = state.entities.find((id) => state.c.owner[id] === LOCAL_PLAYER && state.c.kind[id] === 'capital')!;
const homePos = state.c.position[home];
cam.centerOnTile(homePos.x + 2.5, homePos.y + 2.5);

const resize = () => renderer.resize(cam);
window.addEventListener('resize', resize);
resize();

/** Single-click pick: units by distance, buildings by footprint. Front-most wins. */
function pick(wx: number, wy: number): EntityId | null {
  let best: EntityId | null = null;
  let bestDepth = -Infinity;
  for (const id of state.entities) {
    const p = state.c.position[id];
    const def = KINDS[state.c.kind[id]];
    const hit = def.isBuilding
      ? wx >= p.x && wy >= p.y && wx < p.x + def.size && wy < p.y + def.size
      : Math.hypot(wx - p.x + 0.35, wy - p.y + 0.35) < 0.7; // sprite stands above its foot point
    const depth = p.x + p.y + (def.isBuilding ? def.size : 0);
    if (hit && depth > bestDepth) {
      best = id;
      bestDepth = depth;
    }
  }
  return best;
}

canvas.addEventListener('mousedown', (e) => {
  if (e.button !== 0) return;
  const w = cam.viewToWorld(e.clientX, e.clientY);
  const id = pick(w.x, w.y);
  if (!e.shiftKey) selected.clear();
  if (id !== null) selected.add(id);
});
canvas.addEventListener('contextmenu', (e) => e.preventDefault());

let minimapTimer = 0;
startLoop({
  tick() {
    step(state, commands.drain());
  },
  render(_alpha, dt) {
    input.update(dt);
    cam.update(dt);
    if (input.mouse.inside) {
      const w = cam.viewToWorld(input.mouse.x, input.mouse.y);
      hover = { x: Math.floor(w.x), y: Math.floor(w.y) };
    }
    renderer.render(state, cam, dt, hover, selected);
    minimapTimer += dt;
    if (minimapTimer > 100) {
      minimapTimer = 0;
      minimap.draw();
      hud.update(state, [...selected], hover);
    }
  },
});

// Debug handle for the console and headless tests.
(window as unknown as { __game: unknown }).__game = { state, cam, selected };
