import type { CommandQueue } from '../engine/commands';
import type { EntityId, GameState } from '../engine/state';
import { allClips } from './lines';
import { Mixer } from './mixer';
import { installAudioPanel } from './panel';
import { SFX, SFX_IDS, SfxDirector, sfxPath } from './sfx';
import type { Listener } from './spatial';
import { VoiceDirector } from './voices';

export interface AudioDeps {
  state: GameState;
  cam: Listener;
  commands: CommandQueue;
  /** The live selection set (UI state). */
  selected: Set<EntityId>;
  player: number;
  /** The world canvas, for click-to-select voices. */
  canvas: HTMLElement;
  canSee: (id: EntityId) => boolean;
  tileVisible: (x: number, y: number) => boolean;
}

export interface GameAudio {
  /** Call every rendered frame. */
  update(): void;
  readonly mixer: Mixer;
}

/**
 * Sound for the game: unit voices on selection and orders, battle and world
 * effects from sim state, with camera falloff and a volume panel. Hooks the
 * command queue by wrapping `push` (UI side; the sim is untouched).
 */
export function installAudio(d: AudioDeps): GameAudio {
  const mixer = new Mixer(import.meta.env.BASE_URL ?? '/');
  mixer.listener = d.cam;

  const voices = new VoiceDirector({
    play: (path, speaker) => {
      const p = d.state.c.position[speaker];
      return mixer.play(path, { bus: 'voice', at: p ? { x: p.x, y: p.y } : undefined, floor: 0.55 });
    },
  });
  const sfx = new SfxDirector({
    emit: (id, x, y) => {
      const def = SFX[id];
      const rate = def.vary ? 1 + (Math.random() * 2 - 1) * def.vary : 1;
      mixer.play(sfxPath(id), { bus: 'sfx', gain: def.gain, at: { x, y }, rate, group: id, max: def.max });
    },
  }, Math.random, d.player);

  // Orders: confirm commands the local player issues.
  const push = d.commands.push.bind(d.commands);
  d.commands.push = (cmd) => {
    push(cmd);
    if (cmd.player === d.player) voices.order(d.state, cmd, mixer.now);
    // The town bell carries across the whole map.
    if (cmd.player === d.player && cmd.type === 'alarm' && cmd.on) mixer.play(sfxPath('bell'), { bus: 'sfx', gain: SFX.bell.gain, group: 'bell', max: SFX.bell.max });
  };

  // Unlock audio on the first gesture, then warm the cache.
  let warmed = false;
  const unlock = () => {
    mixer.unlock();
    if (!warmed && mixer.ready) {
      warmed = true;
      for (const id of SFX_IDS) void mixer.load(sfxPath(id));
      for (const c of allClips()) void mixer.load(c.path);
    }
  };
  window.addEventListener('pointerdown', unlock, true);
  window.addEventListener('keydown', unlock, true);

  // Selection: a left click (or box) that leaves own units selected.
  let checkSelect = false;
  let lastSel = '';
  d.canvas.addEventListener('pointerup', (e) => {
    if (e.button === 0) checkSelect = true;
  });
  const ownSelected = () => [...d.selected].filter((id) => d.state.c.owner[id] === d.player);

  installAudioPanel(mixer);

  return {
    mixer,
    update() {
      const own = ownSelected();
      const key = own.join(',');
      // Speak on a click, or when the selection changes some other way (hotkeys).
      if (own.length && (checkSelect || (key !== lastSel && !lastSel.split(',').some((x) => x && own.includes(Number(x)))))) {
        const said = voices.select(d.state, own, mixer.now);
        // Riders in the horse eras: the mount answers too.
        const p = d.state.c.position[own[0]];
        if (said && p && /\/cavalry\/[01]\//.test(said)) {
          mixer.play(sfxPath('horse_whinny'), { bus: 'sfx', gain: SFX.horse_whinny.gain, at: { x: p.x, y: p.y }, group: 'horse_whinny', max: 1 });
        }
      }
      checkSelect = false;
      lastSel = key;
      if (mixer.ready) sfx.update(d.state, d.canSee, d.tileVisible);
    },
  };
}
