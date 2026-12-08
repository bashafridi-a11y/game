import type { Command } from '../engine/commands';
import { worldToScreen } from '../engine/iso';
import type { EntityId, GameState } from '../engine/state';
import type { Camera } from '../render/camera';
import { openManual } from './manual';
import { h } from './modal';
import { MENTOR, countKinds, trainingSteps, type Step, type TutorialCtx } from './tutorialSteps';

/**
 * The training mission's on-screen guide: the mentor's panel with the
 * current instruction, glowing HUD buttons, a ring on the map, and a check
 * each frame that moves on once the player has done the step.
 */
export class Tutorial {
  private steps: Step[] = trainingSteps();
  private i = 0;
  private panel = h('div', 'tutorial');
  private text = h('div', 'tut-text');
  private count = h('div', 'tut-count');
  private next = h('button', 'menu-btn primary small', 'Next ▸');
  private more = h('button', 'menu-btn small', 'Show in manual');
  private ring = h('div', 'tut-ring');
  private cmds: Command[] = [];
  private start!: TutorialCtx['start'];
  private doneAt = -1;
  private ended = false;

  constructor(
    private s: GameState,
    private player: number,
    private cam: Camera,
    private selected: ReadonlySet<EntityId>,
    private groups: ReadonlyMap<number, ReadonlySet<EntityId>>,
    private onFinish: () => void,
  ) {
    const face = h('div', 'tut-face');
    face.append(h('span', undefined, 'M'));
    const who = h('div', 'tut-who');
    who.append(h('span', 'tut-name', MENTOR.name), h('span', 'tut-title', MENTOR.title));
    const skip = h('button', 'tut-skip', 'Skip training');
    skip.title = 'End the guide and keep playing freely';
    skip.addEventListener('click', () => this.end());
    const top = h('div', 'tut-top');
    top.append(face, who, skip);
    const btns = h('div', 'tut-btns');
    btns.append(this.count, this.more, this.next);
    this.panel.append(top, this.text, btns);
    this.next.addEventListener('click', () => this.advance());
    this.more.addEventListener('click', () => openManual(this.steps[this.i].manual));
    document.body.append(this.panel, this.ring);
    this.begin();
  }

  /** Feed every command the player gives (main.ts wraps the queue). */
  saw(cmd: Command): void {
    if (cmd.player === this.player) this.cmds.push(cmd);
  }

  get step(): Step {
    return this.steps[this.i];
  }

  private ctx(): TutorialCtx {
    return { s: this.s, player: this.player, selected: this.selected, commands: this.cmds, start: this.start, cam: { zoom: this.cam.zoom, x: this.cam.x, y: this.cam.y }, groups: this.groups };
  }

  private begin(): void {
    const st = this.steps[this.i];
    this.cmds = [];
    this.doneAt = -1;
    this.start = { resources: { ...this.s.players[this.player].resources }, zoom: this.cam.zoom, camX: this.cam.x, camY: this.cam.y, counts: countKinds(this.s, this.player) };
    this.text.textContent = st.text;
    this.panel.classList.remove('well-done');
    this.count.textContent = `Step ${this.i + 1} of ${this.steps.length}`;
    this.next.style.display = st.done ? 'none' : '';
    this.next.textContent = this.i === this.steps.length - 1 ? 'Finish' : 'Next ▸';
    this.more.style.display = st.manual ? '' : 'none';
    this.panel.dataset.step = st.id;
  }

  private advance(): void {
    if (this.i >= this.steps.length - 1) return this.end();
    this.i++;
    this.begin();
  }

  end(): void {
    if (this.ended) return;
    this.ended = true;
    this.panel.remove();
    this.ring.remove();
    for (const el of document.querySelectorAll('.tut-glow')) el.classList.remove('tut-glow');
    this.onFinish();
  }

  /** Call every frame. */
  update(nowMs: number): void {
    if (this.ended) return;
    const st = this.step;
    const c = this.ctx();
    if (st.done && this.doneAt < 0 && st.done(c)) {
      this.doneAt = nowMs;
      this.panel.classList.add('well-done');
      this.text.textContent = 'Well done!';
    }
    if (this.doneAt >= 0 && nowMs - this.doneAt > 1200) this.advance();
    // HUD glows: re-applied each frame because the HUD rebuilds its buttons.
    const want = new Set<Element>();
    for (const sel of this.doneAt < 0 ? st.glow ?? [] : []) for (const el of document.querySelectorAll(sel)) want.add(el);
    for (const el of document.querySelectorAll('.tut-glow')) if (!want.has(el)) el.classList.remove('tut-glow');
    for (const el of want) el.classList.add('tut-glow');
    // Ring on the map.
    const p = this.doneAt < 0 ? st.point?.(c) : null;
    if (p) {
      const sp = worldToScreen(p.x, p.y);
      const vx = (sp.x - this.cam.x) * this.cam.zoom + this.cam.viewW / 2;
      const vy = (sp.y - this.cam.y) * this.cam.zoom + this.cam.viewH / 2;
      const inside = vx > -40 && vy > -40 && vx < this.cam.viewW + 40 && vy < this.cam.viewH + 40;
      this.ring.style.display = '';
      if (inside) {
        this.ring.classList.remove('edge');
        this.ring.style.transform = `translate(${vx}px, ${vy}px)`;
      } else {
        // Off screen: an arrow at the screen edge pointing the way.
        const cx = this.cam.viewW / 2;
        const cy = this.cam.viewH / 2;
        const a = Math.atan2(vy - cy, vx - cx);
        const r = Math.min(cx - 50, cy - 80);
        this.ring.classList.add('edge');
        this.ring.style.transform = `translate(${cx + Math.cos(a) * r}px, ${cy + Math.sin(a) * r}px) rotate(${a}rad)`;
      }
    } else this.ring.style.display = 'none';
  }
}
