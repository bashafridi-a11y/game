import { placeSound, type Listener } from './spatial';

/**
 * Web Audio mixer: master, voice and effects buses with saved volumes, a
 * decoded-clip cache, positional gain/pan from the camera, and per-sound
 * voice limiting. UI-side only; the sim never touches it.
 */

export interface AudioSettings {
  master: number;
  voice: number;
  sfx: number;
  muted: boolean;
}

const KEY = 'epochs.audio';
export const DEFAULT_SETTINGS: AudioSettings = { master: 0.8, voice: 0.9, sfx: 0.7, muted: false };

export function loadSettings(): AudioSettings {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) return { ...DEFAULT_SETTINGS, ...JSON.parse(raw) };
  } catch {
    /* private mode or bad JSON: defaults */
  }
  return { ...DEFAULT_SETTINGS };
}

export type Bus = 'voice' | 'sfx';

export interface PlayOpts {
  bus: Bus;
  gain?: number;
  /** World point for camera falloff; omit for UI-level sounds. */
  at?: { x: number; y: number };
  rate?: number;
  /** Group key for limiting simultaneous copies. */
  group?: string;
  max?: number;
  /** Never quieter than this share of full volume from distance (voices stay audible). */
  floor?: number;
}

export class Mixer {
  readonly settings: AudioSettings = loadSettings();
  private ctx: AudioContext | null = null;
  private master!: GainNode;
  private buses!: Record<Bus, GainNode>;
  private buffers = new Map<string, AudioBuffer | null>();
  private loading = new Map<string, Promise<AudioBuffer | null>>();
  private voice: AudioBufferSourceNode | null = null;
  private playing = new Map<string, number>();
  listener: Listener | null = null;

  constructor(private base: string) {}

  /** Create/resume the context. Must run from a user gesture the first time. */
  unlock(): void {
    if (!this.ctx) {
      const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!Ctor) return;
      this.ctx = new Ctor();
      this.master = this.ctx.createGain();
      this.master.connect(this.ctx.destination);
      this.buses = { voice: this.ctx.createGain(), sfx: this.ctx.createGain() };
      this.buses.voice.connect(this.master);
      this.buses.sfx.connect(this.master);
      this.apply();
    }
    if (this.ctx.state === 'suspended') void this.ctx.resume();
  }

  get ready(): boolean {
    return !!this.ctx && this.ctx.state === 'running';
  }

  get now(): number {
    return this.ctx ? this.ctx.currentTime : 0;
  }

  set(patch: Partial<AudioSettings>): void {
    Object.assign(this.settings, patch);
    try {
      localStorage.setItem(KEY, JSON.stringify(this.settings));
    } catch {
      /* ignore */
    }
    this.apply();
  }

  private apply(): void {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.master.gain.setTargetAtTime(this.settings.muted ? 0 : this.settings.master, t, 0.02);
    this.buses.voice.gain.setTargetAtTime(this.settings.voice, t, 0.02);
    this.buses.sfx.gain.setTargetAtTime(this.settings.sfx, t, 0.02);
  }

  /** Fetch and decode a clip (cached). Resolves null if it is missing or undecodable. */
  load(path: string): Promise<AudioBuffer | null> {
    const have = this.buffers.get(path);
    if (have !== undefined) return Promise.resolve(have);
    const pending = this.loading.get(path);
    if (pending) return pending;
    if (!this.ctx) return Promise.resolve(null);
    const ctx = this.ctx;
    const p = fetch(this.base + path)
      .then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(String(r.status)))))
      .then((data) => ctx.decodeAudioData(data))
      .catch(() => null)
      .then((buf) => {
        this.buffers.set(path, buf);
        this.loading.delete(path);
        return buf;
      });
    this.loading.set(path, p);
    return p;
  }

  /** Decoded length in seconds, or null if not loaded (starts loading). */
  duration(path: string): number | null {
    const b = this.buffers.get(path);
    if (b) return b.duration;
    if (b === undefined) void this.load(path);
    return null;
  }

  /**
   * Play a loaded clip now. Returns its duration, or null when it was not
   * played (not loaded yet, muted out of range, or over the copy limit).
   * On the voice bus a new clip cuts off the previous one: one voice at a time.
   */
  play(path: string, o: PlayOpts): number | null {
    if (!this.ctx || this.ctx.state !== 'running') return null;
    const buf = this.buffers.get(path);
    if (!buf) {
      if (buf === undefined) void this.load(path);
      return null;
    }
    let gain = o.gain ?? 1;
    let pan = 0;
    if (o.at && this.listener) {
      const pl = placeSound(o.at.x, o.at.y, this.listener);
      gain *= Math.max(o.floor ?? 0, pl.gain);
      pan = pl.pan * (o.floor ? 0.5 : 1);
    }
    if (gain < 0.02) return null;
    const group = o.group ?? path;
    const count = this.playing.get(group) ?? 0;
    if (o.max !== undefined && count >= o.max) return null;

    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    if (o.rate) src.playbackRate.value = o.rate;
    const g = this.ctx.createGain();
    g.gain.value = gain;
    let node: AudioNode = src;
    node.connect(g);
    node = g;
    if (pan !== 0 && this.ctx.createStereoPanner) {
      const p = this.ctx.createStereoPanner();
      p.pan.value = pan;
      node.connect(p);
      node = p;
    }
    node.connect(this.buses[o.bus]);
    this.playing.set(group, count + 1);
    src.onended = () => {
      this.playing.set(group, Math.max(0, (this.playing.get(group) ?? 1) - 1));
      if (this.voice === src) this.voice = null;
    };
    if (o.bus === 'voice') {
      if (this.voice) {
        try {
          this.voice.stop();
        } catch {
          /* already stopped */
        }
      }
      this.voice = src;
    }
    src.start();
    return buf.duration / (o.rate ?? 1);
  }
}
