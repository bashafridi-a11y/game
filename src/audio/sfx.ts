import { ResourceKind } from '../engine/map';
import { becameField } from '../engine/world';
import type { EntityId, GameState, Missile } from '../engine/state';
import { isSalvo, missileKey } from '../systems/missiles';
import { defOf } from '../engine/state';
import { dugGun, unitEra } from '../engine/stats';
import { hiddenFrom } from '../engine/depth';
import { KINDS, isSiege, isVehicle, type EntityKind, type Fires } from '../entities/types';

/**
 * Battle and world sound effects, derived from sim state each frame (like the
 * 3D effects): shots, impacts, deaths, gathering, building, engines, strikes.
 * Pure logic; `SfxOut.emit` is wired to the mixer by audio/index.ts.
 */

export type SfxId =
  | 'sword_clash' | 'melee_hit' | 'club_hit'
  | 'chop' | 'mine' | 'harvest' | 'hammer'
  | 'bow' | 'arrow_hit' | 'sling' | 'musket' | 'rifle' | 'mg' | 'railgun'
  | 'catapult' | 'boulder' | 'cannon' | 'rocket'
  | 'expl_small' | 'expl_large' | 'nuke' | 'siren' | 'bell'
  | 'tank_move' | 'tank_fire' | 'jet' | 'heli'
  | 'torpedo' | 'waterblast' | 'sonar'
  | 'horse_whinny' | 'gallop' | 'collapse' | 'cry' | 'fire';

export interface SfxDef {
  /** Base loudness 0..1. */
  gain: number;
  /** Most copies playing at once. */
  max: number;
  /** Shortest gap between two starts, seconds. */
  gap: number;
  /** Random playback-rate spread (0.1 = ±10%) so repeats do not sound identical. */
  vary: number;
}

export const SFX: Record<SfxId, SfxDef> = {
  sword_clash: { gain: 0.45, max: 4, gap: 0.08, vary: 0.12 },
  melee_hit: { gain: 0.45, max: 4, gap: 0.08, vary: 0.12 },
  club_hit: { gain: 0.5, max: 4, gap: 0.08, vary: 0.12 },
  chop: { gain: 0.3, max: 3, gap: 0.25, vary: 0.1 },
  mine: { gain: 0.3, max: 3, gap: 0.25, vary: 0.1 },
  harvest: { gain: 0.25, max: 2, gap: 0.4, vary: 0.1 },
  hammer: { gain: 0.3, max: 3, gap: 0.3, vary: 0.08 },
  bow: { gain: 0.4, max: 4, gap: 0.06, vary: 0.1 },
  arrow_hit: { gain: 0.3, max: 3, gap: 0.08, vary: 0.12 },
  sling: { gain: 0.4, max: 3, gap: 0.08, vary: 0.1 },
  musket: { gain: 0.55, max: 4, gap: 0.06, vary: 0.08 },
  rifle: { gain: 0.5, max: 4, gap: 0.05, vary: 0.08 },
  mg: { gain: 0.45, max: 3, gap: 0.2, vary: 0.05 },
  railgun: { gain: 0.5, max: 3, gap: 0.1, vary: 0.06 },
  catapult: { gain: 0.6, max: 2, gap: 0.2, vary: 0.08 },
  boulder: { gain: 0.65, max: 3, gap: 0.15, vary: 0.1 },
  cannon: { gain: 0.75, max: 3, gap: 0.15, vary: 0.06 },
  rocket: { gain: 0.6, max: 3, gap: 0.12, vary: 0.06 },
  expl_small: { gain: 0.6, max: 4, gap: 0.08, vary: 0.12 },
  expl_large: { gain: 0.8, max: 3, gap: 0.15, vary: 0.08 },
  nuke: { gain: 1, max: 1, gap: 2, vary: 0 },
  siren: { gain: 0.6, max: 1, gap: 4, vary: 0 },
  bell: { gain: 0.6, max: 1, gap: 1, vary: 0 },
  tank_move: { gain: 0.35, max: 2, gap: 1.2, vary: 0.06 },
  tank_fire: { gain: 0.8, max: 2, gap: 0.15, vary: 0.05 },
  jet: { gain: 0.5, max: 1, gap: 3, vary: 0.05 },
  heli: { gain: 0.45, max: 1, gap: 3, vary: 0.05 },
  torpedo: { gain: 0.5, max: 3, gap: 0.15, vary: 0.08 },
  waterblast: { gain: 0.75, max: 3, gap: 0.15, vary: 0.08 },
  sonar: { gain: 0.45, max: 1, gap: 4, vary: 0.02 },
  horse_whinny: { gain: 0.45, max: 1, gap: 2.5, vary: 0.08 },
  gallop: { gain: 0.35, max: 2, gap: 1, vary: 0.06 },
  collapse: { gain: 0.8, max: 2, gap: 0.3, vary: 0.05 },
  cry: { gain: 0.3, max: 2, gap: 0.3, vary: 0.15 },
  fire: { gain: 0.5, max: 3, gap: 0.15, vary: 0.1 },
};

export const SFX_IDS = Object.keys(SFX) as SfxId[];

export function sfxPath(id: SfxId): string {
  return `audio/sfx/${id}.mp3`;
}

/** The weapon sound of a unit or building firing, from its kind and era (same buckets as the 3D shots). */
export function shotSound(kind: EntityKind, era: number, range: number, heal: boolean, gun = false, fires?: Fires): SfxId | null {
  if (heal || KINDS[kind].missile || KINDS[kind].salvo) return null; // missiles are heard on their own
  if (gun) return era >= 7 ? 'railgun' : 'mg';
  // A nation's own weapon.
  switch (fires) {
    case 'rocket': return null;
    case 'bolt': return era >= 7 ? 'railgun' : era >= 6 ? 'rocket' : 'bow';
    case 'flame': return era >= 7 ? 'railgun' : 'fire';
    case 'sunbeam': return 'fire';
    case 'greatshot': return 'cannon';
    case 'firepot': return era <= 3 ? 'catapult' : era >= 6 ? 'rocket' : 'cannon';
    case 'bullet': return era >= 7 ? 'railgun' : era >= 5 ? 'rifle' : 'musket';
    case 'organ': return era >= 7 ? 'railgun' : era >= 5 ? 'mg' : 'musket';
  }
  if (kind === 'siege' || kind === 'siegeship' || kind === 'bombard') return era <= 3 ? 'catapult' : era >= 6 ? 'rocket' : 'cannon';
  if (kind === 'castle') return era <= 3 ? 'bow' : era >= 7 ? 'railgun' : era === 6 ? 'rocket' : 'cannon';
  if (kind === 'repeater' && era >= 4 && era < 7) return 'mg';
  if (kind === 'firetower') return era >= 7 ? 'railgun' : 'fire';
  if (kind === 'warship' || kind === 'destroyer') return era <= 3 ? 'bow' : era >= 6 ? 'rocket' : 'cannon';
  if (kind === 'tank') return era >= 7 ? 'railgun' : 'tank_fire';
  if (kind === 'bomber') return null; // bombs are heard where they land
  if (kind === 'flak' || kind === 'flaktrack') return era >= 7 ? 'railgun' : era === 6 ? 'rocket' : kind === 'flak' ? 'cannon' : 'mg';
  if (kind === 'aircraft' || kind === 'fighter') return era >= 7 ? 'railgun' : 'mg';
  if (range < 2) return era <= 1 ? 'club_hit' : 'sword_clash';
  if (kind === 'ranged' && era === 0) return 'sling';
  if (kind === 'ranged' && era === 6) return 'rocket';
  if (era >= 7) return 'railgun';
  if (era >= 5) return 'rifle';
  if (era === 4) return 'musket';
  return 'bow';
}

/** What a shot sounds like where it lands, and after how many ticks. */
export function impactSound(shot: SfxId, kind: EntityKind): { id: SfxId; delay: number } | null {
  switch (shot) {
    case 'catapult': return { id: 'boulder', delay: 12 };
    case 'cannon': return { id: isSiege(kind) || kind === 'bombard' ? 'expl_large' : 'expl_small', delay: kind === 'castle' ? 8 : 12 };
    case 'rocket': return { id: isSiege(kind) || kind === 'bombard' ? 'expl_large' : 'expl_small', delay: isSiege(kind) || kind === 'bombard' ? 12 : kind === 'castle' ? 8 : 4 };
    case 'tank_fire': return { id: 'expl_small', delay: 3 };
    case 'bow': return { id: 'arrow_hit', delay: 6 };
    case 'sword_clash': return { id: 'melee_hit', delay: 2 };
    default: return null;
  }
}

/** Gathering sound for the resource a worker is working on. */
export function gatherSound(resKind: number): SfxId {
  if (resKind === ResourceKind.Tree) return 'chop';
  if (resKind === ResourceKind.Gold || resKind === ResourceKind.Stone) return 'mine';
  return 'harvest';
}

export interface SfxOut {
  /** Play a sound at a world point (the mixer applies camera falloff and limits). */
  emit(id: SfxId, x: number, y: number): void;
}

interface Seen {
  kind: EntityKind;
  x: number;
  y: number;
  building: boolean;
  machine: boolean;
  visible: boolean;
}

/**
 * Watches the sim and emits sounds for what changed. Call once per rendered
 * frame with the current tick; `canSee` filters out what the fog hides.
 */
export class SfxDirector {
  private lastShot = new Map<EntityId, number>();
  private pending: { tick: number; id: SfxId; x: number; y: number }[] = [];
  private seen = new Map<EntityId, Seen>();
  private nextWork = new Map<EntityId, number>();
  private nextEngine = new Map<EntityId, number>();
  private strikesHeard = new Set<string>();
  private flying = new Map<string, Missile>();
  private contacts = new Set<EntityId>();
  private lastTick = -1;

  constructor(private out: SfxOut, private rand: () => number = Math.random, private player = 0) {}

  /** Missiles and torpedoes: heard as they leave and as they land. */
  private missiles(s: GameState, first: boolean, tileVisible: (x: number, y: number) => boolean): void {
    const now = new Set<string>();
    for (const m of s.missiles) {
      if (m.start > s.tick) continue;
      const key = missileKey(m);
      now.add(key);
      // Of a salvo every third rocket is heard, or it would be one long roar.
      if (!this.flying.has(key) && !first && !(isSalvo(m) && m.start % 3) && tileVisible(Math.floor(m.x0), Math.floor(m.y0))) this.out.emit(KINDS[m.kind].missile?.under ? 'torpedo' : 'rocket', m.x0, m.y0);
      this.flying.set(key, { ...m });
    }
    for (const [key, m] of this.flying) {
      if (now.has(key)) continue;
      this.flying.delete(key);
      const small = isSalvo(m);
      if (small && m.start % 3) continue;
      if (tileVisible(Math.floor(m.x), Math.floor(m.y))) this.out.emit(KINDS[m.kind].missile?.under ? 'waterblast' : small ? 'expl_small' : 'expl_large', m.x, m.y);
    }
  }

  update(s: GameState, canSee: (id: EntityId) => boolean, tileVisible: (x: number, y: number) => boolean): void {
    if (s.tick === this.lastTick) return;
    const first = this.lastTick < 0;
    this.lastTick = s.tick;
    const alive = new Set<EntityId>();

    for (const id of s.entities) {
      const kind = s.c.kind[id];
      const pos = s.c.position[id];
      if (kind === undefined || !pos) continue;
      alive.add(id);
      const def = defOf(s, id);
      const visible = canSee(id);
      const owner = s.players[s.c.owner[id]];
      const era = owner ? (def.isBuilding ? owner.era : unitEra(owner, kind)) : 0;
      const cx = def.isBuilding ? pos.x + def.size / 2 : pos.x;
      const cy = def.isBuilding ? pos.y + def.size / 2 : pos.y;
      this.seen.set(id, { kind, x: cx, y: cy, building: def.isBuilding, machine: isVehicle(kind) || !!def.flying || !!def.naval, visible });

      // Weapons: a new lastShot means the unit just attacked.
      const cb = s.c.combat[id];
      if (cb && def.attack) {
        const prev = this.lastShot.get(id);
        this.lastShot.set(id, cb.lastShot);
        if (!first && prev !== undefined && cb.lastShot !== prev && cb.lastShot >= s.tick - 2 && visible) {
          if (kind === 'bomber' && tileVisible(Math.floor(cb.shotX), Math.floor(cb.shotY))) this.pending.push({ tick: cb.lastShot + 10, id: 'expl_large', x: cb.shotX, y: cb.shotY });
          const shot = shotSound(kind, era, def.attack.range, !!def.heal, dugGun(s, id), def.fires);
          if (shot) {
            this.out.emit(shot, cx, cy);
            const hit = impactSound(shot, kind);
            if (hit && tileVisible(Math.floor(cb.shotX), Math.floor(cb.shotY))) {
              this.pending.push({ tick: cb.lastShot + hit.delay, id: hit.id, x: cb.shotX, y: cb.shotY });
            }
          }
        }
      }

      if (!visible || first) continue;

      // Workers at work: chop, mine, harvest, hammer.
      const job = s.c.worker[id];
      if (job && job.phase === 'work' && (job.task === 'gather' || job.task === 'build')) {
        const due = this.nextWork.get(id) ?? s.tick + Math.floor(this.rand() * 20);
        if (s.tick >= due) {
          this.out.emit(job.task === 'build' ? 'hammer' : gatherSound(job.resKind), cx, cy);
          this.nextWork.set(id, s.tick + 18 + Math.floor(this.rand() * 14));
        } else this.nextWork.set(id, due);
      } else if (s.c.mend[id]?.since >= 0 && !s.c.mend[id].broke) {
        // The workshop's crew hammering at a damaged machine.
        const due = this.nextWork.get(id) ?? s.tick;
        if (s.tick >= due) {
          this.out.emit('hammer', cx, cy);
          this.nextWork.set(id, s.tick + 14 + Math.floor(this.rand() * 16));
        }
      } else this.nextWork.delete(id);

      // Engines and hooves while moving.
      const moving = !!s.c.mover[id] || !!def.winged; // aeroplanes never stop
      if (moving && ((isVehicle(kind) && !isSiege(kind)) || kind === 'cavalry' || def.flying)) {
        const due = this.nextEngine.get(id) ?? s.tick;
        if (s.tick >= due) {
          const id2: SfxId = isVehicle(kind) && !isSiege(kind) ? 'tank_move' : def.flying ? (era >= 7 || (era === 6 && def.winged) ? 'jet' : 'heli') : era >= 6 ? 'tank_move' : 'gallop';
          this.out.emit(id2, cx, cy);
          this.nextEngine.set(id, s.tick + (def.flying ? 80 : 50) + Math.floor(this.rand() * 30));
        }
      } else this.nextEngine.delete(id);
    }

    // Deaths: whatever vanished since the last tick.
    for (const [id, e] of this.seen) {
      if (alive.has(id)) continue;
      this.seen.delete(id);
      this.lastShot.delete(id);
      this.nextWork.delete(id);
      this.nextEngine.delete(id);
      if (!e.visible || becameField(s, e.kind, e.x, e.y)) continue;
      if (e.building) this.out.emit('collapse', e.x, e.y);
      else if (e.machine) this.out.emit(isSiege(e.kind) ? 'collapse' : e.kind === 'drone' ? 'expl_small' : 'expl_large', e.x, e.y);
      else this.out.emit('cry', e.x, e.y);
    }

    this.missiles(s, first, tileVisible);

    // A ping when an enemy submarine shows up on sonar.
    for (const id of s.entities) {
      if (!s.c.sub[id] || s.c.sub[id].up || s.c.owner[id] === this.player) continue;
      if (hiddenFrom(s, id, this.player)) this.contacts.delete(id);
      else if (!this.contacts.has(id)) {
        this.contacts.add(id);
        if (!first && canSee(id)) this.out.emit('sonar', s.c.position[id].x, s.c.position[id].y);
      }
    }

    // Delayed impacts.
    if (this.pending.length) {
      const keep: typeof this.pending = [];
      for (const p of this.pending) {
        if (p.tick <= s.tick) this.out.emit(p.id, p.x, p.y);
        else keep.push(p);
      }
      this.pending = keep;
    }

    // Superweapon strikes: siren when launched, the blast on impact (heard everywhere).
    for (const st of s.strikes) {
      const key = `${st.player}:${st.impact}:${st.x}:${st.y}`;
      if (!this.strikesHeard.has(key)) {
        this.strikesHeard.add(key);
        this.out.emit('siren', st.x, st.y);
        this.out.emit('rocket', st.x, st.y);
      }
    }
    for (const b of s.blasts) {
      const key = `blast:${b.player}:${b.impact}:${b.x}:${b.y}`;
      if (this.strikesHeard.has(key)) continue;
      this.strikesHeard.add(key);
      this.out.emit('nuke', b.x, b.y);
    }
  }
}
