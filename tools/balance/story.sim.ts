import { it } from 'vitest';
import { CHAPTERS } from '../../src/entities/campaign';
import { KINDS, type EntityKind } from '../../src/entities/types';
import type { Command } from '../../src/engine/commands';
import { createGame, type EntityId, type GameState } from '../../src/engine/state';
import { findSpot } from '../../src/systems/ai';
import { blockReason } from '../../src/systems/production';
import { step } from '../../src/systems';
import { GOAL, armyOf, openChoice, startMission, storyPlaces, storyUnits } from '../../src/systems/mission';

/**
 * Plays story chapters for real: a computer player runs the economy and the
 * town, and a simple commander on top sends the whole army to the nearest open
 * goal, builds what goals ask for and brings along whoever has to be brought.
 * It plays worse than a person who thinks, so what it wins can be won.
 * Env: ONLY=flood,hunt (default all), LEVEL=1, OPTION=1, MINUTES=45, PLAYER=2 (skill of the computer player), LOG=1.
 */
const ONLY = process.env.ONLY?.split(',');
const LEVEL = Number(process.env.LEVEL ?? 1);
const OPTION = Number(process.env.OPTION ?? 1);
const MINUTES = Number(process.env.MINUTES ?? 45);

const WANT: Record<string, Array<[EntityKind, number]>> = {
  'flood.huts': [['house', 2]], 'salt.towers': [['tower', 2]], 'kingsroad.riders': [['cavalry', 5]], 'beacons.carts': [['signature', 3]], 'guns.guns': [['siege', 4]], 'greatgun.gunners': [['unique', 6]],
  'smoke.works': [['factory', 1]], 'smoke.landships': [['tank', 4]], 'armistice.flak': [['flak', 1]], 'lamps.escorts': [['destroyer', 3]], 'skyfall.strip': [['airfield', 1]], 'skyfall.wing': [['aircraft', 4]],
  'quake.homes': [['house', 18]], 'longnight.works': [['flak', 1]], 'watchers.station': [['satstation', 1]], 'hunt.claim': [], 'ford.wall': [], 'eagle.miles': [], 'beacons.beacons': [],
};
const BRING: Record<string, [string, string]> = {
  'caravan.deliver': ['carts', 'm'], 'sands.village': ['village', 'home'], 'lanterns.books': ['scholars', 'h'], 'armistice.guns': ['guns', 'home'], 'lamps.lamps': ['freed', 'dark'],
  'convoy.bread': ['engineers', 'town'], 'vault.enter': ['contessa', 'vault'], 'vault.escape': ['contessa', 'home'],
};

/** When the army last gave up waiting for more soldiers and rested (tick). */
let rest = 0;

function command(s: GameState, say: (t: string) => void): Command[] {
  const m = s.mission!;
  const out: Command[] = [];
  // While people are being dug out, half of the time belongs to that.
  s.players[0].ai = !(m.id === 'quake' && ['east', 'west', 'north'].some((g) => m.goals[g] === GOAL.open) && s.tick % 2400 > 0 && s.tick % 2400 < 1800);
  const alive = (g: string) => (m.groups[g] ?? []).filter((id) => s.c.kind[id] !== undefined);
  const mine = (k: EntityKind) => s.entities.filter((id) => s.c.owner[id] === 0 && s.c.kind[id] === k);
  const pos = (id: EntityId) => s.c.position[id];
  if (openChoice(s)) out.push({ type: 'choose', player: 0, ids: [], option: OPTION });
  const special = new Set([...storyUnits(s), ...Object.values(BRING).flatMap(([g]) => alive(g))]);
  const army = armyOf(s, 0).filter((id) => !special.has(id) && !KINDS[s.c.kind[id]].naval && !KINDS[s.c.kind[id]].flying);
  const capital = mine('capital')[0];
  if (capital === undefined) return out;
  const home = pos(capital);
  const open = Object.entries(m.goals).filter(([g, v]) => v === GOAL.open && !['hearth', 'peace'].includes(g)).map(([g]) => g);
  const workers = mine('worker').filter((id) => !special.has(id));
  for (const g of open) {
    const key = `${m.id}.${g}`;
    for (const [k, count] of WANT[key] ?? []) {
      const have = mine(k).length;
      if (have >= count) continue;
      const now = s.tick % 600 <= 20;
      if (KINDS[k].isBuilding) out.push(...(now ? near(s, k, workers, home.x + 8, home.y + 8) : []));
      else {
        const by = s.entities.find((id) => s.c.owner[id] === 0 && KINDS[s.c.kind[id]].trains?.includes(k) && s.c.construction[id] === undefined);
        // Saving up: the computer player spends nothing else while a goal waits for something dear.
        const why = by === undefined ? 'nowhere to train' : blockReason(s, by, k);
        if (now && why && process.env.LOG) say(`${k}: ${why}`);
        if (by !== undefined && /not enough|need/i.test(why ?? '') && s.tick % 2400 < 1200) s.players[0].ai = false;
        if (now && by !== undefined) out.push({ type: 'train', player: 0, ids: [by], item: k } as Command);
      }
    }
    if (s.tick % 600 <= 20 || (m.id === 'quake' && s.tick % 2400 === 40)) {
      if (key === 'ford.wall') out.push({ type: 'buildLine', player: 0, ids: workers.slice(0, 3), kind: 'wall', x0: home.x + 8, y0: home.y - 4, x1: home.x + 8, y1: home.y + 6 });
      if (key === 'hunt.claim') out.push(...near(s, 'storehouse', workers, m.vars.qx + 3, m.vars.qy + 3));
      if (key === 'eagle.miles' || key === 'beacons.beacons') for (const p of storyPlaces(s).filter((q) => q.goal === g).slice(0, 1)) out.push(...near(s, 'tower', workers, p.x, p.y));
      if (m.id === 'quake' && ['east', 'west', 'north'].includes(g) && g === open[0]) out.push({ type: 'move', player: 0, ids: workers.slice(0, 5), x: m.vars[`${g}x`], y: m.vars[`${g}y`] });
    }
  }
  // Where the army goes: a fight at home first, then an assault on its way, then the nearest mark of an open goal.
  const foes = s.entities.filter((id) => s.c.owner[id] === 1 && !KINDS[s.c.kind[id]].isBuilding);
  const raid = foes.filter((id) => Math.hypot(pos(id).x - home.x, pos(id).y - home.y) < 28);
  const wave = alive('wave').concat(...['raiders', 'band', 'warlord', 'khan', 'general', 'colossus', 'hired'].map(alive));
  const defends = wave.length > 0 && !storyPlaces(s).some((p) => p.goal === 'escape');
  const marks = storyPlaces(s).filter((p) => m.goals[p.goal] === GOAL.open && !p.wait && !BRING[`${m.id}.${p.goal}`] && !['miles', 'beacons', 'ride', 'wolves', 'east', 'west', 'north', 'find!'].includes(p.goal));
  const lead = army[0];
  // The computer player would send the courier or the Contessa into the fight with the other riders.
  if (raid.length && (m.groups.courier || m.groups.contessa)) s.players[0].ai = false;
  let to: { x: number; y: number; why: string } | null = null;
  const bring = open.map((g) => ({ g, b: BRING[`${m.id}.${g}`] })).find((b) => b.b && alive(b.b[0]).length);
  if (raid.length) to = { ...pos(raid[0]), why: 'home' };
  else if (defends) to = { ...pos(wave[0]), why: 'wave' };
  else if (lead !== undefined && marks.length && (army.length >= Math.min(45, need(s, marks)) || (army.length >= 8 && s.tick - rest > 4 * 1200))) {
    if (army.length < need(s, marks) && s.tick - rest > 7 * 1200) rest = s.tick;
    marks.sort((a, b) => need(s, [a]) - need(s, [b]) ||  Number(a.goal === 'leaf') - Number(b.goal === 'leaf') || Math.hypot(a.x - home.x, a.y - home.y) - Math.hypot(b.x - home.x, b.y - home.y));
    to = { x: marks[0].x, y: marks[0].y, why: marks[0].name };
  } else if (bring) to = { x: m.vars[`${bring.b[1]}x`], y: m.vars[`${bring.b[1]}y`], why: `escort ${bring.g}` };
  else if (open.includes('ride')) to = { x: m.vars[`s${m.vars.stop + 1}x`], y: m.vars[`s${m.vars.stop + 1}y`], why: 'station' };
  // A person would keep the barracks busy; the computer player holds its army small in a story chapter.
  if (s.tick % 400 <= 20 && army.length < 45 && s.players[0].ai)
    for (const id of s.entities) {
      if (s.c.owner[id] !== 0 || !['barracks', 'stable'].includes(s.c.kind[id]) || (s.c.production[id]?.queue.length ?? 9) > 1) continue;
      const item: EntityKind = s.c.kind[id] === 'stable' ? 'cavalry' : s.tick % 800 <= 20 ? 'ranged' : 'melee';
      if (!blockReason(s, id, item)) out.push({ type: 'train', player: 0, ids: [id], item } as Command);
    }
  if (to && army.length) {
    say(`${to.why} (${army.length})`);
    const far = army.filter((id) => Math.hypot(pos(id).x - to!.x, pos(id).y - to!.y) > 3 && !(s.c.combat[id]?.target && s.tick - (s.c.combat[id]?.lastShot ?? -1e9) < 60));
    if (far.length) out.push({ type: 'attackMove', player: 0, ids: far, x: to.x, y: to.y });
  }
  // (`need`: an army that has a fair chance against what stands there.)
  // Those who must be brought follow once the army has arrived and the way is quiet.
  const quiet = (x: number, y: number) => army.some((id) => Math.hypot(pos(id).x - x, pos(id).y - y) < 14) && !foes.some((id) => Math.hypot(pos(id).x - x, pos(id).y - y) < 18);
  if (bring && !marks.some((p) => p.goal !== 'leaf' && ['block1', 'block2', 'raiders', 'toll'].includes(p.goal))) {
    const [x, y] = [m.vars[`${bring.b[1]}x`], m.vars[`${bring.b[1]}y`]];
    if (bring.b[1] === 'home' || quiet(x, y)) s.players[0].ai = false; // or it would put them to work
    if (!s.players[0].ai) {
      const them = alive(bring.b[0]);
      // Half of the army fetches them and walks with them; they stand still while nobody is near.
      const mid = pos(them[0]);
      const safe = army.filter((id) => Math.hypot(pos(id).x - mid.x, pos(id).y - mid.y) < 9).length >= Math.min(5, army.length / 3) && !foes.some((id) => Math.hypot(pos(id).x - mid.x, pos(id).y - mid.y) < 28);
      out.push(safe ? { type: 'move', player: 0, ids: them, x, y } : { type: 'stop', player: 0, ids: them });
      out.push({ type: 'attackMove', player: 0, ids: army.filter((id, i) => i % 2 && s.tick - (s.c.combat[id]?.lastShot ?? -1e9) > 60), ...((q) => ({ x: q.x, y: q.y }))(foes.map(pos).filter((q) => Math.hypot(q.x - mid.x, q.y - mid.y) < 28)[0] ?? mid) });
    }
  }
  if (open.includes('ride') && m.groups.courier) {
    const [x, y] = [m.vars[`s${m.vars.stop + 1}x`], m.vars[`s${m.vars.stop + 1}y`]];
    if (quiet(x, y)) out.push({ type: 'move', player: 0, ids: alive('courier'), x, y });
  }
  const hunters = [...mine('destroyer'), ...mine('submarine')];
  const sub = storyPlaces(s).find((p) => p.goal === 'wolves');
  if (sub && hunters.length >= 3) out.push({ type: 'attackMove', player: 0, ids: hunters, x: sub.x, y: sub.y });
  const flyers = [...mine('aircraft'), ...mine('fighter')];
  if (flyers.length && raid.length) out.push({ type: 'attackMove', player: 0, ids: flyers, x: pos(raid[0]).x, y: pos(raid[0]).y });
  return out;
}
function near(s: GameState, kind: EntityKind, workers: EntityId[], x: number, y: number): Command[] {
  const p = findSpot(s, kind, x, y, 0, 16);
  return p && workers.length ? [{ type: 'build', player: 0, ids: workers.slice(0, 3), kind, x: p[0], y: p[1] }] : [];
}

for (const ch of CHAPTERS.filter((c) => !ONLY || ONLY.includes(c.id)))
  it(ch.id, async () => {
    const s = startMission(ch.id, LEVEL);
    const m = s.mission!;
    s.players[0].ai = true;
    s.ai[0] = { ...createGame(1, 64, { ai: [true, true], difficulty: Number(process.env.PLAYER ?? 2) }).ai[0], nextAttack: 1e9, nextRaid: -1, nextFleet: 1e9, nextParty: 1e9, ...(ch.id === 'kingsroad' ? { nextScout: -1 } : {}) };
    const log: string[] = [];
    rest = 0;
    let last = '';
    const was: Record<string, number> = { ...m.goals };
    const at = () => `${(s.tick / 1200).toFixed(1)}m`;
    for (let t = 0; t < MINUTES * 1200 && !m.result; t++) {
      const cmds = t % 40 === 0 ? command(s, (w) => { if (w.replace(/ \(.*/, '') !== last) { last = w.replace(/ \(.*/, ''); if (process.env.LOG) log.push(`${at()} -> ${w}`); } }) : [];
      step(s, cmds);
      if (process.env.CHECK) for (const id of s.entities) if (!(s.c.position[id].x >= 0) || !(s.c.position[id].y >= 0)) throw new Error(`${s.c.kind[id]} of ${s.c.owner[id]} is nowhere at ${s.tick}: ${JSON.stringify(s.c.position[id])} ${JSON.stringify(s.c.mover[id])} ${JSON.stringify(cmds)}`);
      if (process.env.LOG && t % 3600 === 0) log.push(`${at()} ${armyOf(s, 0).length}v${armyOf(s, 1).length} (${armyOf(s, 1).filter((id) => s.c.kind[id] === 'cavalry').length} riders)`);
      if (t % 20 === 0) for (const [g, v] of Object.entries(m.goals)) if (v !== was[g]) { was[g] = v; if (v >= 2) log.push(`${at()} ${g} ${['', '', 'DONE', 'FAILED', 'skipped'][v]}`); }
    }
    if (process.env.LOG) log.push(`enemy ${JSON.stringify(s.entities.filter((id) => s.c.owner[id] === 1).reduce<Record<string, number>>((a, id) => ({ ...a, [s.c.kind[id]]: (a[s.c.kind[id]] ?? 0) + 1 }), {}))}`);
    const left = Object.entries(m.goals).filter(([, v]) => v < 2).map(([g, v]) => `${g}${v ? '' : '(hidden)'}`);
    console.log(`${ch.id}: ${m.result || 'NOT FINISHED'} at ${at()}, army ${armyOf(s, 0).length} vs ${armyOf(s, 1).length}, waves ${m.vars.broke ?? 0}/${m.vars.wave ?? 0}; left: ${left.join(' ')}\n   ${log.join('; ')}`);
  });

/** How many soldiers it takes to go for the weakest of these places: a third more than its defenders, towers counting for three. */
function need(s: GameState, marks: Array<{ x: number; y: number }>): number {
  const at = (p: { x: number; y: number }) => s.entities.reduce((a, id) => {
    const k = s.c.kind[id];
    if (s.c.owner[id] !== 1 || !s.c.combat[id] || Math.hypot(s.c.position[id].x - p.x, s.c.position[id].y - p.y) > 16) return a;
    return a + (KINDS[k].isBuilding ? 3 : 1.33);
  }, 0);
  return Math.max(6, Math.min(...marks.map(at)));
}
