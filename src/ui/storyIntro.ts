import { CAMPAIGN, CHAPTERS, PROLOGUE, chapterById, type StoryLine } from '../entities/campaign';
import { ERAS } from '../entities/eras';
import { KINDS } from '../entities/types';
import type { GameState } from '../engine/state';
import { worldToScreen } from '../engine/iso';
import type { Camera } from '../render/camera';
import { h } from './modal';

/**
 * The narrated story intro that opens a campaign chapter (and, before
 * Chapter I, the whole campaign): letterboxed, the camera drifting over the
 * real map, a caption card for time and place, and the narrator's voice with
 * subtitles. Voice clips come from `public/audio/story/`; where a clip is
 * missing the system's speech voice reads the line, and with voice off (or in
 * a chapter marked `unvoiced`) each line waits long enough to read. UI only: the sim is paused while it plays.
 */

const VOICE_KEY = 'epochs.storyVoice';

function voiceOn(): boolean {
  try {
    return localStorage.getItem(VOICE_KEY) !== 'off';
  } catch {
    return true;
  }
}

function setVoice(on: boolean): void {
  try {
    localStorage.setItem(VOICE_KEY, on ? 'on' : 'off');
  } catch {
    /* ignore */
  }
}

interface Beat {
  /** A title card instead of a narrated line. */
  card?: { kicker: string; title: string; sub?: string };
  line?: StoryLine;
  /** Recorded narration; a line without one is shown as text only. */
  clip?: string;
}

/** The beats of a chapter's intro: the campaign prologue first for Chapter I. */
export function introBeats(chapterId: string): Beat[] {
  const ch = chapterById(chapterId);
  if (!ch) return [];
  const beats: Beat[] = [];
  if (CHAPTERS[0].id === ch.id) {
    beats.push({ card: { kicker: 'Nations Through Fire', title: CAMPAIGN.title, sub: CAMPAIGN.subtitle } });
    PROLOGUE.forEach((line, i) => beats.push({ line, clip: `prologue-${i}` }));
  }
  beats.push({ card: { kicker: `${ch.number} · ${ERAS[ch.era].name}`, title: ch.title, sub: ch.place } });
  ch.intro.forEach((line, i) => beats.push({ line, clip: ch.unvoiced ? undefined : `${ch.id}-${i}` }));
  return beats;
}

/** Seconds a line stays up without a voice. */
export function readTime(text: string): number {
  return Math.max(3.2, text.length * 0.065 + 1.2);
}

export class StoryIntro {
  active = true;
  private el = h('div', 'story');
  private caption = h('div', 'story-caption');
  private card = h('div', 'story-card');
  private sub = h('div', 'story-sub');
  private voiceBtn = h('button', 'story-btn', '');
  private beats: Beat[];
  private i = -1;
  private audio: HTMLAudioElement | null = null;
  private timer = 0;
  private token = 0;
  private from = { x: 0, y: 0 };
  private to = { x: 0, y: 0 };
  private panStart = 0;
  private panDur = 1;
  private done!: () => void;
  readonly finished: Promise<void>;

  constructor(
    private s: GameState,
    private cam: Camera,
    chapterId: string,
  ) {
    this.beats = introBeats(chapterId);
    this.finished = new Promise((r) => (this.done = r));
    const top = h('div', 'story-bar top');
    const bottom = h('div', 'story-bar bottom');
    const skip = h('button', 'story-btn', 'Skip ▸▸');
    skip.title = 'Skip the story (Esc)';
    skip.dataset.tag = 'skip';
    skip.addEventListener('click', () => this.end());
    const next = h('button', 'story-btn', 'Next ▸');
    next.title = 'Next line (Space)';
    next.addEventListener('click', () => this.advance());
    this.voiceBtn.addEventListener('click', () => {
      setVoice(!voiceOn());
      this.showVoice();
      this.play(); // restart this line with or without the voice
    });
    this.showVoice();
    const btns = h('div', 'story-btns');
    btns.append(this.voiceBtn, next, skip);
    bottom.append(this.sub, btns);
    this.el.append(top, this.caption, this.card, bottom);
    this.el.addEventListener('mousedown', (e) => {
      if (e.target === this.el || e.target === this.card || e.target === this.caption) this.advance();
    });
    document.body.append(this.el);
    document.body.classList.add('story-on');
    window.addEventListener('keydown', this.onKey, true);
    const c = this.point('home');
    this.cam.centerOnTile(c.x, c.y);
    this.cam.zoom = this.cam.targetZoom = 1.1;
    this.from = this.to = { x: this.cam.x, y: this.cam.y };
    this.advance();
  }

  private showVoice(): void {
    this.voiceBtn.textContent = voiceOn() ? '🔊 Voice' : '🔇 Voice';
    this.voiceBtn.title = voiceOn() ? 'Turn the narrator’s voice off' : 'Turn the narrator’s voice on';
  }

  private onKey = (e: KeyboardEvent) => {
    if (!this.active) return;
    if (e.key === 'Escape') this.end();
    else if (e.key === ' ' || e.key === 'Enter' || e.key === 'ArrowRight') this.advance();
    else return;
    e.preventDefault();
    e.stopPropagation();
  };

  /** A tile point for a camera focus. */
  private point(focus: StoryLine['focus']): { x: number; y: number } {
    const base = (p: number) => {
      const id = this.s.entities.find((e) => this.s.c.owner[e] === p && this.s.c.kind[e] === 'capital') ?? this.s.entities.find((e) => this.s.c.owner[e] === p && KINDS[this.s.c.kind[e]].isBuilding);
      if (id === undefined) return { x: this.s.map.width / 2, y: this.s.map.height / 2 };
      const q = this.s.c.position[id];
      const size = KINDS[this.s.c.kind[id]].size;
      return { x: q.x + size / 2, y: q.y + size / 2 };
    };
    const a = base(0);
    const b = base(1);
    const spot = this.s.mission?.places?.[0];
    if (focus === 'place' && spot) return spot;
    if (focus === 'enemy') return b;
    if (focus === 'between') return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
    return a;
  }

  private advance(): void {
    if (!this.active) return;
    this.stopVoice();
    this.i++;
    if (this.i >= this.beats.length) return this.end();
    this.play();
  }

  private play(): void {
    const beat = this.beats[this.i];
    if (!beat) return;
    this.stopVoice();
    const token = ++this.token;
    const after = (sec: number) => {
      this.timer = window.setTimeout(() => token === this.token && this.advance(), sec * 1000);
    };
    if (beat.card) {
      this.card.replaceChildren(h('div', 'story-card-kicker', beat.card.kicker), h('div', 'story-card-title', beat.card.title), h('div', 'story-card-sub', beat.card.sub ?? ''));
      this.card.classList.add('show');
      this.caption.classList.remove('show');
      this.sub.classList.remove('show');
      after(3.4);
      return;
    }
    const line = beat.line!;
    this.card.classList.remove('show');
    if (line.caption) {
      this.caption.textContent = line.caption;
      this.caption.classList.add('show');
    } else this.caption.classList.remove('show');
    this.sub.textContent = line.text;
    this.sub.classList.remove('show');
    void this.sub.offsetWidth; // restart the fade
    this.sub.classList.add('show');
    // Drift the camera toward this line's subject.
    const p = this.point(line.focus ?? 'home');
    this.from = { x: this.cam.x, y: this.cam.y };
    this.to = worldToScreen(p.x, p.y);
    this.panStart = performance.now();
    this.panDur = readTime(line.text) * 1000;
    if (!voiceOn() || !beat.clip) return after(readTime(line.text));
    // The recorded clip, else the system voice, else a reading pause.
    const audio = new Audio(`${import.meta.env.BASE_URL}audio/story/${beat.clip}.mp3`);
    this.audio = audio;
    audio.addEventListener('ended', () => token === this.token && after(0.7));
    audio.addEventListener('error', () => token === this.token && this.speak(line.text, token, after));
    audio.play().catch(() => token === this.token && this.speak(line.text, token, after));
  }

  private speak(text: string, token: number, after: (sec: number) => void): void {
    this.audio = null;
    const synth = typeof speechSynthesis !== 'undefined' ? speechSynthesis : null;
    if (!synth) return after(readTime(text));
    synth.cancel();
    const u = new SpeechSynthesisUtterance(text);
    const voices = synth.getVoices().filter((v) => v.lang.startsWith('en'));
    u.voice = voices.find((v) => /Daniel|Arthur|George|Oliver/i.test(v.name)) ?? voices.find((v) => v.lang === 'en-GB') ?? voices[0] ?? null;
    u.rate = 0.92;
    u.pitch = 0.9;
    let settled = false;
    const finish = (sec: number) => {
      if (settled || token !== this.token) return;
      settled = true;
      after(sec);
    };
    u.onend = () => finish(0.6);
    u.onerror = () => finish(readTime(text));
    synth.speak(u);
    // Some systems never report the end: move on after a generous reading time.
    window.setTimeout(() => finish(0), (readTime(text) + 4) * 1000);
  }

  private stopVoice(): void {
    this.token++;
    clearTimeout(this.timer);
    if (this.audio) {
      this.audio.pause();
      this.audio = null;
    }
    if (typeof speechSynthesis !== 'undefined') speechSynthesis.cancel();
  }

  /** Call every frame: moves the camera. */
  update(): void {
    if (!this.active) return;
    const t = Math.min(1, (performance.now() - this.panStart) / this.panDur);
    const e = t * t * (3 - 2 * t);
    this.cam.x = this.from.x + (this.to.x - this.from.x) * e;
    this.cam.y = this.from.y + (this.to.y - this.from.y) * e;
  }

  end(): void {
    if (!this.active) return;
    this.active = false;
    this.stopVoice();
    window.removeEventListener('keydown', this.onKey, true);
    this.el.classList.add('out');
    document.body.classList.remove('story-on');
    window.setTimeout(() => this.el.remove(), 600);
    const c = this.point('home');
    this.cam.centerOnTile(c.x, c.y);
    this.done();
  }
}
