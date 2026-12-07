import { alive, removeEntity, type EntityId, type GameState } from '../engine/state';
import { distToEntity, distToRect } from '../engine/world';
import { KINDS, damageOf } from '../entities/types';
import { orderPath } from './movement';

/** Units are discs of this radius when measuring melee reach. */
const BODY = 0.3;
const SCAN_EVERY = 5;
const CHASE_REPATH = 12;

export function setPassive(s: GameState, id: EntityId): void {
  const cb = s.c.combat[id];
  if (cb && s.c.mover[id]) cb.passive = true;
}

export function orderAttack(s: GameState, id: EntityId, target: EntityId): void {
  const cb = s.c.combat[id];
  if (!cb) return;
  cb.target = target;
  cb.forced = true;
  cb.passive = false;
  cb.repath = 0;
}

export function orderAttackMove(s: GameState, id: EntityId, x: number, y: number): void {
  const cb = s.c.combat[id];
  if (!cb) return;
  cb.amX = x;
  cb.amY = y;
  cb.passive = false;
  cb.forced = false;
}

/** Edge-to-edge distance between two entities. */
export function gap(s: GameState, a: EntityId, b: EntityId): number {
  const pa = s.c.position[a];
  const da = KINDS[s.c.kind[a]];
  if (da.isBuilding) {
    const pb = s.c.position[b];
    const db = KINDS[s.c.kind[b]];
    const bx = db.isBuilding ? pb.x + db.size / 2 : pb.x;
    const by = db.isBuilding ? pb.y + db.size / 2 : pb.y;
    return Math.max(0, distToRect(bx, by, pa.x, pa.y, da.size, da.size) - (db.isBuilding ? db.size / 2 : BODY));
  }
  const raw = distToEntity(s, pa.x, pa.y, b);
  return Math.max(0, raw - BODY - (KINDS[s.c.kind[b]].isBuilding ? 0 : BODY));
}

function isEnemy(s: GameState, a: EntityId, b: EntityId): boolean {
  return s.c.owner[a] !== s.c.owner[b];
}

/** Closest enemy within `radius` (edge distance). Units are preferred over buildings. */
function scan(s: GameState, id: EntityId, radius: number): EntityId {
  let best = 0;
  let bestScore = Infinity;
  for (const other of s.entities) {
    if (!isEnemy(s, id, other)) continue;
    const d = gap(s, id, other);
    if (d > radius) continue;
    const def = KINDS[s.c.kind[other]];
    // Prefer fighters, then workers, then buildings.
    const score = d + (def.isBuilding ? 30 : def.attack && s.c.kind[other] !== 'worker' ? 0 : 6);
    if (score < bestScore) {
      bestScore = score;
      best = other;
    }
  }
  return best;
}

function chase(s: GameState, id: EntityId, target: EntityId): void {
  const tp = s.c.position[target];
  const td = KINDS[s.c.kind[target]];
  if (td.isBuilding) orderPath(s, id, { x0: tp.x, y0: tp.y, x1: tp.x + td.size, y1: tp.y + td.size, adjacent: true });
  else {
    const tx = Math.floor(tp.x);
    const ty = Math.floor(tp.y);
    orderPath(s, id, { x0: tx, y0: ty, x1: tx + 1, y1: ty + 1, adjacent: false }, tp.x, tp.y);
  }
}

function damage(s: GameState, attacker: EntityId, target: EntityId, amount: number): void {
  s.c.health[target] -= amount;
  if (s.c.health[target] <= 0) {
    removeEntity(s, target);
    return;
  }
  // Retaliate if idle (and not a worker busy with a job).
  const cb = s.c.combat[target];
  const w = s.c.worker[target];
  if (cb && !cb.target && !cb.passive && (!w || w.task === 'idle') && KINDS[s.c.kind[target]].speed > 0) {
    cb.target = attacker;
    cb.forced = false;
  }
  // Workers under attack drop their job and fight back only if idle; soldiers nearby help.
  if (s.tick % 2 === 0) {
    const tp = s.c.position[target];
    for (const ally of s.entities) {
      const ac = s.c.combat[ally];
      if (!ac || ac.target || ac.passive || s.c.owner[ally] !== s.c.owner[target] || s.c.worker[ally] || KINDS[s.c.kind[ally]].speed <= 0) continue;
      const ap = s.c.position[ally];
      if (Math.hypot(ap.x - tp.x, ap.y - tp.y) <= KINDS[s.c.kind[ally]].sight) ac.target = attacker;
    }
  }
}

/** Target acquisition, chasing, attacking and deaths. */
export function combatSystem(s: GameState): void {
  for (const id of [...s.entities]) {
    if (!alive(s, id)) continue;
    const cb = s.c.combat[id];
    if (!cb) continue;
    const def = KINDS[s.c.kind[id]];
    const atk = def.attack!;
    const mobile = def.speed > 0;
    if (cb.cooldown > 0) cb.cooldown--;
    if (s.c.construction[id] !== undefined) continue;
    if (cb.passive && !s.c.mover[id]) cb.passive = false;

    if (cb.target && !alive(s, cb.target)) {
      cb.target = 0;
      cb.forced = false;
    }
    const w = s.c.worker[id];
    const busyWorker = w && w.task !== 'idle';
    // Look for trouble.
    if (!cb.target && !cb.passive && !busyWorker && (s.tick + id) % SCAN_EVERY === 0) {
      const idleOrAm = !s.c.mover[id] || cb.amX >= 0;
      if (!mobile) cb.target = scan(s, id, atk.range);
      else if (idleOrAm && !w) cb.target = scan(s, id, def.sight);
      else if (w && !s.c.mover[id]) cb.target = scan(s, id, 1.2); // workers only defend themselves up close
    }
    if (!cb.target) {
      // Resume attack-move.
      if (cb.amX >= 0 && mobile && !s.c.mover[id]) {
        const p = s.c.position[id];
        if (Math.hypot(p.x - cb.amX, p.y - cb.amY) > 2) {
          const tx = Math.floor(cb.amX);
          const ty = Math.floor(cb.amY);
          if (!orderPath(s, id, { x0: tx, y0: ty, x1: tx + 1, y1: ty + 1, adjacent: false })) cb.amX = -1;
        } else cb.amX = -1;
      }
      continue;
    }
    const target = cb.target;
    const d = gap(s, id, target);
    if (d <= atk.range) {
      if (mobile) delete s.c.mover[id];
      if (cb.cooldown <= 0) {
        cb.cooldown = Math.round(atk.cooldown * 20);
        const tp = s.c.position[target];
        const td = KINDS[s.c.kind[target]];
        cb.lastShot = s.tick;
        cb.shotX = tp.x + (td.isBuilding ? td.size / 2 : 0);
        cb.shotY = tp.y + (td.isBuilding ? td.size / 2 : 0);
        const dmg = damageOf(s.c.kind[id], s.players[s.c.owner[id]].era);
        damage(s, id, target, dmg);
        if (!alive(s, target)) cb.target = 0;
      }
      continue;
    }
    // Out of reach.
    if (!mobile) {
      cb.target = 0;
      continue;
    }
    const leash = cb.forced ? 1e9 : def.sight * 2;
    if (d > leash) {
      cb.target = 0;
      delete s.c.mover[id];
      continue;
    }
    if (--cb.repath <= 0 || !s.c.mover[id]) {
      cb.repath = CHASE_REPATH;
      chase(s, id, target);
    }
  }
}
