import { TOWER_KINDS } from '../../entities/defences';
import type { EntityKind } from '../../entities/types';
import { nearestResource } from '../../engine/world';
import { ResourceKind } from '../../engine/map';
import type { EntityId, GameState, MissionState } from '../../engine/state';
import { maxHpFor } from '../../engine/stats';
import { kill } from '../combat';
import {
  E, GOAL, P, aliveIn, allDead, along, armyOf, ask, assaults, at, atLeast, attackMove, broken, brought, built, camps, captives, centre, clearStart, closeBy, column, defect, freed, greyTent,
  have, hearth, home, housing, isDone, joins, leafFound, leafMark, letGo, line, mark, n, near, once, openAt, opening, own, penMark, pick, place, razed, reveal, roadTo, secs, site, skip, soldiers,
  spot, squad, standing, store, strays, taken, targets, towerSpot, town, wallAcross, was, type Check, type Script,
} from './kit';

/** The scripts of Part One (texts in entities/story/partOne.ts). */

/** Tiles from the market at Saltmouth, or from a relay station, within which carts and couriers have arrived. */
const ARRIVE = 6;
const RELAY = 5;
const TOWN2: EntityKind[] = ['barracks', 'house', 'house'];

/** The finished tower standing at a marked spot of a chapter, if there is one. */
function towerAt(s: GameState, m: MissionState, key: string): EntityId | undefined {
  const w = at(m, key);
  return TOWER_KINDS.flatMap((k) => built(s, P, k)).find((id) => Math.hypot(centre(s, id).x - w.x, centre(s, id).y - w.y) < 7);
}
/** Towers at all three of these spots. */
const towersAt = (...keys: string[]): Check =>
  Object.assign((s: GameState, m: MissionState) => (keys.every((k) => towerAt(s, m, k) !== undefined) ? GOAL.done : undefined), {
    count: (s: GameState, m: MissionState): [number, number] => [keys.filter((k) => towerAt(s, m, k) !== undefined).length, keys.length],
  });
const lost = (group: string) => (s: GameState, m: MissionState) => (m.groups[group]?.length && aliveIn(s, m.groups[group]).length === 0 ? GOAL.failed : undefined);
const gold = (s: GameState, amount: number) => (s.players[P].resources.gold = Math.max(0, s.players[P].resources.gold + amount));

export const PART_ONE_SCRIPTS: Record<string, Script> = {
  flood: {
    setup(s, m) {
      s.players[P].resources = { wood: 200, food: 150, gold: 50, stone: 100 };
      const h = home(s, P);
      const e = clearStart(s, E);
      site(s, m, 'camp', e, ['barracks', 'house', 'house'], [['melee', 2], ['ranged', 1]], 8);
      const road = roadTo(s, h, e);
      // The herders are held short of the camp; the counting man's fire is off the road.
      captives(s, m, along(road, 0.72, 12), [['melee', 2]]);
      greyTent(s, m, along(road, 0.5, -16), [['melee', 1]]);
    },
    marks: (s, m) => [...camps(s, m, 'camp', 'Raiders’ Camp', m.groups.camp), ...penMark(m, 'herders', 'The Herders'), ...leafMark(s, m, 'A Cold Campfire')],
    checks: {
      huts: have('house', 2), people: have('worker', 7), food: store('food', 250),
      raid: allDead('raiders'), herders: freed('guards'), camp: razed('camp'), leaf: razed('leaf'), hearth,
    },
    events(s, m) {
      opening(s, m, [
        [2, 'ama', 'Here. We build here. Huts first, then food. Winter does not wait for anybody.'],
        [25, 'maro', 'Select your gatherers and right-click trees and berry bushes. Your Hearth Camp trains more hands.'],
      ]);
      once(s, m, 'stranger', isDone(m, 'huts'), () => {
        line(s, 'ama', 'That man has walked round the food store three times. He is moving his lips.');
        ask(m);
      });
      once(s, m, 'fed', pick(m) === 1, () => {
        s.players[P].resources.food = Math.max(0, s.players[P].resources.food - 120);
        line(s, 'stranger', 'Two nights from now, over the eastern ridge, and they will come for the food store. You see? A fair exchange.');
        line(s, 'ama', 'He could have told us that for nothing. Clubs, everybody. Build a War Camp.');
        joins(s, [['melee', 2]]);
      });
      once(s, m, 'turned', pick(m) === 2, () => {
        line(s, 'stranger', 'As you like. I only ever offer once.');
        line(s, 'ama', 'He is walking east. There is nothing east but the Ashen. Build a War Camp.');
      });
      once(s, m, 'warn', pick(m) > 0 && isDone(m, 'people') && isDone(m, 'food'), () => {
        line(s, 'scout', 'Raiders! Coming over the eastern ridge, and they are not here to trade!');
        m.vars.raidAt = s.tick + 20 * 30;
      });
      once(s, m, 'raid', m.vars.raidAt !== undefined && s.tick >= m.vars.raidAt, () => {
        m.groups.raiders = column(s, [['melee', n(m, pick(m) === 1 ? 3 : 5)], ['ranged', n(m, 1)]], home(s, P), 80, at(m, 'camp'));
        line(s, 'raider', 'Forty-one baskets! The grey man said forty-one! Start counting!');
        reveal(m, 'raid');
      });
      once(s, m, 'after', isDone(m, 'raid'), () => {
        line(s, 'ama', 'Forty-one. He told them the number. And the herders did not come home tonight.');
        line(s, 'scout', 'I followed the tracks. The herders are alive, in a pen this side of the camp. And there is a cold fire off the road, with only one man’s footprints round it.');
        reveal(m, 'herders', 'camp', 'leaf');
      });
      once(s, m, 'herded', isDone(m, 'herders'), () => {
        letGo(s, m, [['worker', 4]]);
        line(s, 'ama', 'All four of them. Good. Now burn that camp, and let us see how they like the winter.');
      });
      leafFound(s, m, 'ama', 'A cord with forty-one knots. And another with nineteen. That is not a thief’s string. A thief would only need one.');
    },
  },

  hunt: {
    setup(s, m) {
      s.players[P].resources = { wood: 150, food: 150, gold: 0, stone: 0 };
      const h = home(s, P);
      const e = clearStart(s, E);
      site(s, m, 'camp', e, ['barracks', 'house', 'house'], [['melee', 3], ['ranged', 2]], 8);
      const road = roadTo(s, h, e);
      const mid = along(road, Math.min(0.55, 170 / road.length), 6);
      const q = nearestResource(s, ResourceKind.Stone, mid.x, mid.y, 50) ?? [Math.floor(mid.x), Math.floor(mid.y)];
      mark(m, 'q', { x: q[0] + 0.5, y: q[1] + 0.5 });
      m.groups.qguards = squad(s, E, m.vars.qx, m.vars.qy, [['melee', n(m, 3)], ['ranged', 1]]);
      site(s, m, 'trader', along(road, 0.72, -18), ['storehouse', 'house'], [['melee', 4], ['ranged', 2]]);
      greyTent(s, m, along(road, 0.85, 18), [['melee', 1], ['ranged', 1]]);
      squad(s, P, h.x + 4, h.y + 4, [['melee', 3], ['worker', 2]]);
    },
    marks: (s, m) => [
      ...spot(m, m.goals.find === GOAL.open ? 'find' : 'claim', 'Flint Quarry', m.vars.qx, m.vars.qy, 7),
      ...camps(s, m, 'trader', 'Bead Trader', m.groups.trader), ...camps(s, m, 'camp', 'Ashen Hunting Camp', m.groups.camp), ...leafMark(s, m),
    ],
    checks: {
      find: (s, m) => (aliveIn(s, m.groups.qguards).length === 0 && near(s, own(s, P), m.vars.qx, m.vars.qy, 7) > 0 ? GOAL.done : undefined),
      claim: (s, m) => ([...built(s, P, 'storehouse'), ...built(s, P, 'quarry')].some((id) => Math.hypot(centre(s, id).x - m.vars.qx, centre(s, id).y - m.vars.qy) < 10) ? GOAL.done : undefined),
      stone: store('stone', 200), band: allDead('band'), trader: razed('trader'), camp: razed('camp'), leaf: razed('leaf'), hearth,
    },
    events(s, m) {
      opening(s, m, [
        [2, 'kell', 'Flint, in the eastern hills. Grandmother said it was there. Grandmother was right about everything, so: east.'],
        [25, 'maro', 'The quarry lies out past the woods, towards the Ashen camp. Send your Clubmen first, and keep the gatherers working at home.'],
      ]);
      once(s, m, 'found', isDone(m, 'find'), () => line(s, 'kell', 'There! Grey stone, sharp as a bad joke. And look at these hunters. Good spears. No food in their bags. Only beads.'));
      once(s, m, 'claimed', isDone(m, 'claim'), () => {
        line(s, 'scout', 'Hunters coming out of the frost woods! They look half starved, and they are coming anyway!');
        m.vars.bandAt = s.tick + 20 * 35;
      });
      once(s, m, 'band', m.vars.bandAt !== undefined && s.tick >= m.vars.bandAt, () => {
        m.groups.band = column(s, [['melee', n(m, 4)], ['ranged', n(m, 2)]], at(m, 'q'), 80, at(m, 'camp'));
        line(s, 'raider', 'The trader wants that hill! If he has the hill we owe him nothing! Move!');
        reveal(m, 'band');
      });
      once(s, m, 'elder', isDone(m, 'band'), () => ask(m));
      once(s, m, 'shared', pick(m) === 1, () => {
        skip(m, 'camp');
        reveal(m, 'trader', 'leaf');
        m.groups.allies = joins(s, [['melee', 3], ['ranged', 3]], at(m, 'q'));
        // The Ashen at the camp lay down their borrowed spears.
        m.groups.allies.push(...defect(s, m.groups.campG));
        line(s, 'elder', 'My grandsons. They are cold and they are cross, and they know where he sleeps.');
        line(s, 'kell', 'Then let us go and wake him up.');
      });
      once(s, m, 'driven', pick(m) === 2, () => {
        skip(m, 'trader');
        reveal(m, 'camp', 'leaf');
        s.players[P].resources.food += 100;
        line(s, 'elder', 'Then I have wasted a bead.');
        line(s, 'kell', 'She left it on the stone. I do not feel as clever as I thought I would. Well. Their camp is east. Let us finish it.');
      });
      leafFound(s, m, 'kell', 'One string for them, and one for us, with a reed from our own meadow tied on the end. We were going to be next.');
      once(s, m, 'won', isDone(m, 'trader') || isDone(m, 'camp'), () => line(s, 'kell', 'Beads everywhere. Nobody touch them. I mean it. Not even the pretty ones.'));
    },
  },

  salt: {
    ai: true,
    aiOffset: -1,
    setup(s, m) {
      const h = town(s, m, P, { era: 1, res: [400, 400, 250, 300], workers: 4, build: TOWN2 });
      const e = town(s, m, E, { era: 1, build: TOWN2, army: [['melee', 3], ['ranged', 2]] });
      const store = place(s, 'storehouse', P, h.x + 5, h.y + 5, 2, 9);
      m.groups.store = store !== null ? [store] : [];
      m.groups.longhouse = own(s, E, 'capital');
      const road = roadTo(s, h, e);
      site(s, m, 'pan1', along(road, 0.5, 9), ['tower', 'house'], [['melee', 2], ['ranged', 1]]);
      site(s, m, 'pan2', along(road, 0.7, -9), ['tower', 'house'], [['melee', 3], ['ranged', 2]]);
      greyTent(s, m, along(road, 0.6, 24), [['melee', 2], ['ranged', 1]]);
    },
    marks: (s, m) => [
      ...spot(m, 'pan1', 'Near Salt Pan', m.vars.pan1x, m.vars.pan1y, 8), ...spot(m, 'pan2', 'Far Salt Pan', m.vars.pan2x, m.vars.pan2y, 8),
      ...targets(s, m, 'longhouse', 'Brannagh’s Longhouse', m.groups.longhouse), ...targets(s, m, 'store', 'Salt Store', m.groups.store, { wait: true }), ...leafMark(s, m, 'Grey Wagons'),
    ],
    checks: {
      towers: have('tower', 2), army: soldiers(10), pan1: taken('pan1'), pan2: taken('pan2'), longhouse: allDead('longhouse'), leaf: razed('leaf'), store: lost('store'), hearth,
    },
    events(s, m) {
      opening(s, m, [
        [2, 'tamsin', 'Brannagh wants half our salt and a statue. He got the statue. Now let’s guard the road before he comes for the salt.'],
        [20, 'maro', 'Watchtowers shoot anything that comes near. A worker can raise one from the build menu.'],
      ]);
      once(s, m, 'offer', isDone(m, 'towers') || armyOf(s, P).length >= 5, () => ask(m));
      once(s, m, 'bought', pick(m) === 1, () => {
        if (s.players[P].resources.gold >= 250) {
          gold(s, -250);
          joins(s, [['melee', 5], ['ranged', 3]]);
          line(s, 'tally', 'A pleasure. I do like a customer who is frightened. No, no. Prepared. I meant prepared.');
        } else line(s, 'tally', 'Ah. Not quite two hundred and fifty, is it? Another time, then. Brannagh pays promptly.');
      });
      once(s, m, 'refused', pick(m) === 2, () => {
        line(s, 'tamsin', 'He bowed to me. I have never been so insulted by a bow. Man the towers.');
        column(s, [['melee', n(m, 5)], ['ranged', n(m, 2)]], home(s, P));
      });
      once(s, m, 'march', isDone(m, 'army') && isDone(m, 'towers'), () => {
        line(s, 'tamsin', 'Ten spears and a lot of opinions. That will do. Brannagh’s people are boiling OUR salt on two of OUR pans. Take them back.');
        line(s, 'scout', 'There are wagons beside the far bank too, all grey, all covered up. They will not say who they belong to.');
        reveal(m, 'pan1', 'pan2', 'leaf');
      });
      once(s, m, 'swords', isDone(m, 'pan1') || isDone(m, 'pan2'), () => line(s, 'tamsin', 'Look at this sword. Now look at mine. Same guard, same grip. Same little scales. How long has he been selling to them?'));
      once(s, m, 'house', isDone(m, 'pan1') && isDone(m, 'pan2'), () => {
        line(s, 'brannagh', 'My salt! My statue! Somebody get me more bronze, the grey man said there was always more bronze!');
        line(s, 'tamsin', 'Now the Longhouse. Break his door down, and then I would like a word with him about his shopping.');
        reveal(m, 'longhouse');
      });
      leafFound(s, m, 'tamsin', '"Do not let either side win before harvest." We are the harvest. We are the HARVEST.');
      once(s, m, 'storeLost', m.goals.store === GOAL.failed, () => line(s, 'tamsin', 'The salt store! Do you know how long it takes to boil that much marsh?'));
    },
  },

  caravan: {
    setup(s, m) {
      const h = town(s, m, P, { era: 1, res: [200, 200, 150, 100] });
      const e = clearStart(s, E);
      s.players[E].era = 1;
      // Saltmouth: a market, its dock on the sea and a few homes, the road side left open.
      const market = place(s, 'storehouse', P, e.x, e.y, 0, 8);
      const mc = market !== null ? centre(s, market) : e;
      mark(m, 'm', mc);
      if (market !== null) m.places = [{ name: 'Saltmouth', x: mc.x, y: mc.y, r: ARRIVE, goal: 'deliver', building: market, title: 'Saltmouth Market' }];
      // Three pairs of carts on the open grass below the Longhouse, the escort ahead of them on the road.
      m.groups.carts = [];
      for (let i = 0; i < 6; i++) m.groups.carts.push(...squad(s, P, h.x + 1 + (i % 3) * 2, h.y + 7 + Math.floor(i / 3) * 2, [['saltcart', 1]]));
      squad(s, P, h.x + 8, h.y + 10, [['melee', 5], ['ranged', 3], ['cavalry', 2]]);
      // Hollowmere's own houses first, or the homes at Saltmouth would stand in for them.
      housing(s, P);
      place(s, 'dock', P, mc.x - 9, mc.y + 5, 0, 6);
      for (const [dx, dy] of [[6, -3], [6, 1], [1, 6]]) place(s, 'house', P, mc.x + dx, mc.y + dy, 0, 3);
      const road = roadTo(s, h, mc);
      for (const [i, t, side, force] of [[1, 0.36, -4, [['melee', 3], ['ranged', 1]]], [2, 0.7, 4, [['melee', 3], ['cavalry', 1]]]] as Array<[number, number, number, Array<[EntityKind, number]>]>) {
        const a = openAt(s, along(road, t, side));
        mark(m, `a${i}`, a);
        m.groups[`ambush${i}`] = squad(s, E, a.x, a.y, force.map(([k, c]) => [k, n(m, c)]));
      }
      site(s, m, 'toll', along(road, 0.2, 4), ['tower', 'house'], [['melee', 2], ['ranged', 1]], 10);
      site(s, m, 'camp', along(road, 0.5, 45), ['barracks', 'house'], [['melee', 2]], 10);
      greyTent(s, m, along(road, 0.82, -22), [['melee', 2], ['ranged', 1]]);
      mark(m, 'half', along(road, 0.52));
    },
    marks: (s, m) => [...spot(m, 'toll', 'Grey Toll Gate', m.vars.tollx, m.vars.tolly, 7), ...strays(s, m, 'market'), ...camps(s, m, 'camp', 'Clanless Camp', m.groups.camp), ...leafMark(s, m, 'The Paymaster')],
    checks: {
      toll: taken('toll'), deliver: brought('carts', 'm', 4, ARRIVE), market: broken(2), carts: atLeast('carts', 4), camp: (s, m) => (pick(m) === 1 ? GOAL.done : razed('camp')(s, m)), leaf: razed('leaf'), hearth,
    },
    events(s, m) {
      opening(s, m, [
        [2, 'bryn', 'Six carts, four hats, one road, and two swords under the salt in the second cart. How hard can it be? Don’t answer that.'],
        [15, 'maro', 'The six salt carts stand loaded below the Longhouse. Send the escort ahead and the carts close behind it, down the road to Saltmouth: the gold mark on your minimap. There is no hurry. Be ready to turn back if riders come for the carts.'],
      ]);
      const carts = aliveIn(s, m.groups.carts);
      for (const k of ['1', '2']) {
        const a = at(m, `a${k}`);
        once(s, m, `ambush${k}`, near(s, own(s, P), a.x, a.y, 8) > 0, () => {
          if (k === '2' && pick(m) === 1) return;
          attackMove(s, E, aliveIn(s, m.groups[`ambush${k}`]), carts.length ? centre(s, carts[0]) : a);
          line(s, 'clanless', k === '1' ? 'The second cart! He pays double for the second cart!' : 'Never mind the salt! Burn it! He said burn it!');
        });
      }
      once(s, m, 'captain', m.fired.ambush1 !== undefined && aliveIn(s, m.groups.ambush1).length === 0, () => {
        reveal(m, 'leaf');
        line(s, 'bryn', 'He pays double for the second cart. So somebody told them what is IN the second cart.');
        ask(m);
      });
      once(s, m, 'hired', pick(m) === 1, () => {
        gold(s, -100);
        defect(s, [...(m.groups.campG ?? []), ...(m.groups.ambush2 ?? [])]);
        for (const id of aliveIn(s, m.groups.camp)) kill(s, id);
        joins(s, [['melee', 2], ['cavalry', 2]], carts.length ? { x: centre(s, carts[0]).x + 4, y: centre(s, carts[0]).y + 4 } : home(s, P));
        line(s, 'clanless', 'By the day, then. We’ll bring the children along. They like hats.');
      });
      once(s, m, 'spurned', pick(m) === 2, () => line(s, 'clanless', 'Fair enough. We did try to burn you. No hard feelings, and mind the bend.'));
      const half = at(m, 'half');
      once(s, m, 'raid', pick(m) !== 1 && near(s, carts, half.x, half.y, 14) > 0, () => {
        column(s, [['melee', n(m, 3)], ['cavalry', n(m, 1)]], centre(s, carts[0]), 60, at(m, 'camp'));
        line(s, 'scout', 'Riders from the Clanless camp, coming for the carts!');
      });
      once(s, m, 'gate', isDone(m, 'toll'), () => line(s, 'bryn', 'Two coins a wheel, it says, and a coin for the hat. EACH hat. Knock it over.'));
      once(s, m, 'arrived', isDone(m, 'deliver'), () => {
        line(s, 'bryn', 'Everybody look! Two swords! Two sides, one smith! And look who is getting up to leave, at the back there, in the grey!');
        line(s, 'scout', 'He has called his riders in from the hills! They want those swords back before the whole market has seen them!');
        reveal(m, 'market');
        joins(s, [['melee', 5], ['ranged', 4]], at(m, 'm')); // the market’s own watch
      });
      if (m.goals.market === GOAL.open)
        assaults(s, m, {
          total: 2,
          pause: 30,
          from: at(m, 'camp'),
          force: (w) => [['cavalry', 1 + w], ['melee', 2 + w], ['ranged', w]],
          to: () => at(m, 'm'),
          beaten: (w) => { if (w === 1) line(s, 'bryn', 'The fishwives have joined in. I would not be a horse out there just now.'); },
        });
      once(s, m, 'camp', isDone(m, 'camp') && pick(m) !== 1, () => line(s, 'bryn', 'Their camp is ash. I am counting that as a discount.'));
      leafFound(s, m, 'bryn', 'He ran, but he dropped his stick. One notch is rubbed with salt. He wanted the swords. He KNEW about the swords.');
    },
  },

  ford: {
    setup(s, m) {
      const h = town(s, m, P, { era: 2, res: [500, 600, 300, 600], workers: 5, build: TOWN2, army: [['melee', 5], ['ranged', 4]] });
      const e = town(s, m, E, { era: 2, build: ['barracks', 'tower', 'tower', 'house'] });
      const road = roadTo(s, h, e);
      const watch = along(road, closeBy(road, 0.25));
      place(s, 'tower', P, watch.x, watch.y, 0, 8);
      site(s, m, 'siege', along(road, 0.62, 8), ['barracks', 'storehouse', 'house'], [['melee', 4], ['ranged', 3]]);
      greyTent(s, m, along(road, 0.74, -16), [['melee', 2], ['ranged', 1]]);
    },
    marks: (s, m) => [
      ...strays(s, m, 'waves'), ...camps(s, m, 'siege', 'Siege Camp', m.groups.siege), ...leafMark(s, m, 'Paymaster’s Tent'),
      ...aliveIn(s, m.groups.general).flatMap((id) => spot(m, 'general', 'The General', centre(s, id).x, centre(s, id).y, 3)),
    ],
    checks: {
      wall: Object.assign((s: GameState) => (built(s, P, 'wall').length + built(s, P, 'gate').length >= 8 ? GOAL.done : undefined), { count: (s: GameState): [number, number] => [built(s, P, 'wall').length + built(s, P, 'gate').length, 8] }),
      waves: broken(5), siege: razed('siege'), general: allDead('general'), leaf: razed('leaf'), hearth,
    },
    events(s, m) {
      opening(s, m, [
        [2, 'oren', 'The relief column has gone home. Somebody paid it to. So: Greyford is us. Get stone on that crossing, lads.'],
        [20, 'maro', 'Pick a worker, choose Wall, then click two points to lay a line. A gate lets your own people through. The first assault waits until your wall is up.'],
        [50, 'saffira', 'Little river fort, my adviser tells me you are hiding a great army. Kindly bring it out and fall over.'],
      ]);
      if (m.goals.waves === GOAL.open && (isDone(m, 'wall') || secs(s) > 420))
        assaults(s, m, {
          total: 5,
          force: (w) => [['melee', 3 + w], ['ranged', 1 + w / 2], ...(w >= 2 ? [['cavalry', w / 2] as [EntityKind, number]] : []), ...(w >= 4 ? [['siege', 1] as [EntityKind, number]] : [])],
          to: () => home(s, P),
          sent: (w) => {
            if (w === 1) line(s, 'scout', 'Dominion banners on the far bank! First assault crossing!');
            if (w === 4) line(s, 'saffira', 'Where is their great army? Why are we fighting farmers? Bring me my adviser.');
          },
          beaten: (w) => {
            if (w === 1) line(s, 'oren', 'That is one. Mend the wall. They will not try again until they have buried their pride.');
            if (w === 2) ask(m);
          },
        });
      once(s, m, 'in', pick(m) === 1, () => {
        m.groups.turned = joins(s, [['melee', 4], ['ranged', 2]]);
        line(s, 'oren', 'Six more mouths. Give them soup. And stand behind them.');
      });
      once(s, m, 'out', pick(m) === 2, () => {
        joins(s, [['ranged', 3]]);
        line(s, 'oren', 'Gate stays shut. If I was wrong, I will say so to their faces some day.');
      });
      once(s, m, 'sally', isDone(m, 'waves'), () => {
        line(s, 'oren', 'Five times they came, and it is still our river. Now. They think we are the kind of people who sit behind walls. Open the gate.');
        reveal(m, 'siege', 'leaf');
        if (pick(m) === 1) {
          // The deserters were honest: they know the camp, and bring its ram crew over.
          defect(s, aliveIn(s, m.groups.siegeG).slice(0, 3));
          line(s, 'scout', 'Captain, your six have been over the river in the night. They came back with three more, and the password.');
        }
      });
      once(s, m, 'general', isDone(m, 'siege'), () => {
        m.groups.general = column(s, [['hero', 1], ['melee', n(m, 4)], ['cavalry', n(m, 3)]], at(m, 'siege'), 60).slice(0, 1);
        line(s, 'scout', 'Their general is riding for the camp with the whole household guard! She looks furious!');
        reveal(m, 'general');
      });
      leafFound(s, m, 'oren', '"A month is best. Long sieges eat well." Well. I hope he likes turnips.');
    },
  },

  sands: {
    ai: true,
    aiOffset: -1,
    setup(s, m) {
      const h = town(s, m, P, { era: 2, res: [500, 500, 300, 300], workers: 5, build: TOWN2, army: [['melee', 7], ['ranged', 4], ['cavalry', 3], ['siege', 1]] });
      const e = town(s, m, E, { era: 2, build: TOWN2 });
      const road = roadTo(s, h, e);
      for (const [i, t, side] of [[1, 0.42, 12], [2, 0.58, -12], [3, 0.83, 3]] as Array<[number, number, number]>) site(s, m, `depot${i}`, along(road, t, side), ['storehouse', 'tower'], [['melee', 1 + i], ['ranged', i]]);
      site(s, m, 'hidden', along(road, 0.66, 34), ['barracks', 'storehouse', 'storehouse', 'tower'], [['melee', 5], ['ranged', 3], ['cavalry', 2]]);
      greyTent(s, m, along(road, 0.5, 30), [['melee', 2], ['cavalry', 1]]);
      mark(m, 'home', h);
    },
    marks: (s, m) => [
      ...[1, 2, 3].flatMap((i) => spot(m, `depot${i}`, `Supply Camp ${i}`, m.vars[`depot${i}x`], m.vars[`depot${i}y`], 8, { short: `${i}` })),
      ...camps(s, m, 'hidden', 'Hidden Arsenal', m.groups.hidden), ...leafMark(s, m, 'Quartermaster'), ...spot(m, 'village', 'Oasis Camp', m.vars.homex, m.vars.homey, 9, { wait: true }),
    ],
    checks: {
      depot1: taken('depot1'), depot2: taken('depot2'), depot3: taken('depot3'), hidden: razed('hidden'), village: brought('village', 'home', 4, 12), leaf: razed('leaf'), hearth,
    },
    events(s, m) {
      opening(s, m, [
        [2, 'varro', 'Three supply camps. Food for ten thousand. The Empress has six thousand. I dislike it when sums do not close.'],
        [20, 'maro', 'Two camps lie on either side of the road, the third beside the Dominion stronghold. Siege engines make short work of storehouses. Clear each camp and stand on the ground to take it.'],
        [70, 'saffira', 'Someone is touching my supply road. I can feel it. Find them, and do something dramatic.'],
      ]);
      const got = [1, 2, 3].filter((i) => isDone(m, `depot${i}`)).length;
      once(s, m, 'grain', got >= 1, () => ask(m));
      once(s, m, 'bread', pick(m) === 1, () => {
        const i = [1, 2, 3].find((k) => isDone(m, `depot${k}`))!;
        m.groups.village = squad(s, P, m.vars[`depot${i}x`], m.vars[`depot${i}y`], [['worker', 6]]);
        reveal(m, 'hidden', 'village', 'leaf');
        line(s, 'villager', 'You are giving it back? ALL of it? There is another camp, soldier. A quiet one, deep in the sand. The wagons go in heavy at night and come out empty.');
        line(s, 'varro', 'Somebody write that down. And find these people an escort home.');
      });
      once(s, m, 'loot', pick(m) === 2, () => {
        s.players[P].resources.food += 500;
        gold(s, 200);
        skip(m, 'village');
        line(s, 'varro', 'Load it. We are a long way from Rome, and I have mouths to feed. Do not look at them. No. I will look at them.');
      });
      once(s, m, 'found', pick(m) === 2 && got >= 3, () => {
        squad(s, E, m.vars.hiddenx, m.vars.hiddeny, [['melee', n(m, 3)], ['ranged', n(m, 2)]]);
        line(s, 'scout', 'Legate! Wagon tracks into the deep desert, and torches. A whole camp nobody told us about. They have seen us, too.');
        reveal(m, 'hidden', 'leaf');
      });
      once(s, m, 'arms', isDone(m, 'hidden'), () => line(s, 'varro', 'Roman swords, in Roman crates. We have been marching for a month to be stabbed with our own cutlery.'));
      leafFound(s, m, 'varro', 'A letter in my own hand, asking for a war. I did not write this. For a moment I almost remembered writing it.');
    },
  },

  kingsroad: {
    setup(s, m) {
      const h = town(s, m, P, { era: 2, res: [400, 600, 450, 200], workers: 4, build: TOWN2, army: [['melee', 4], ['ranged', 3]] });
      m.groups.courier = squad(s, P, h.x + 5, h.y + 5, [['cavalry', 1]]);
      const e = clearStart(s, E);
      s.players[E].era = 2;
      m.groups.stations = [];
      m.places = [];
      const road = roadTo(s, h, e);
      for (const [i, t, side] of [[1, 0.25, 6], [2, 0.48, -6], [3, 0.72, 6], [4, 0.95, 0]] as Array<[number, number, number]>) {
        const w = along(road, t, side);
        const id = place(s, 'storehouse', P, w.x, w.y, 1, 10);
        const c = id !== null ? centre(s, id) : w;
        if (id !== null) {
          m.groups.stations.push(id);
          m.places.push({ name: `Station ${i}`, short: `${i}`, x: c.x, y: c.y, r: RELAY, goal: 'ride', building: id, title: `Relay Station ${i}`, plain: true, wait: i > 1 });
        }
        mark(m, `s${i}`, c);
      }
      m.vars.stop = 0;
      m.groups.camps = [];
      for (const [i, t, side] of [[1, 0.42, 14], [2, 0.66, -14]] as Array<[number, number, number]>) {
        site(s, m, `c${i}`, along(road, t, side), ['barracks', 'tower'], [['melee', 3], ['ranged', 1]], 10);
        m.groups.camps.push(...m.groups[`c${i}`]);
      }
      site(s, m, 'forger', along(road, 0.84, -24), ['house', 'tower', 'tower'], [['melee', 4], ['ranged', 3], ['cavalry', 2]]);
      greyTent(s, m, along(road, 0.58, 26), [['melee', 2], ['cavalry', 1]]);
    },
    marks: (s, m) => [...camps(s, m, 'camps', 'Robber Camp', m.groups.camps), ...spot(m, 'forger', 'The Forger’s House', m.vars.forgerx, m.vars.forgery, 8), ...leafMark(s, m, 'Stolen Mail')],
    checks: {
      riders: Object.assign((s: GameState, m: MissionState) => (own(s, P, 'cavalry').filter((id) => !m.groups.courier.includes(id)).length >= 4 ? GOAL.done : undefined), { count: (s: GameState, m: MissionState): [number, number] => [own(s, P, 'cavalry').filter((id) => !m.groups.courier.includes(id)).length, 4] }),
      ride: Object.assign((_s: GameState, m: MissionState) => (m.vars.stop >= 4 ? GOAL.done : undefined), { count: (_s: GameState, m: MissionState): [number, number] => [m.vars.stop, 4] }),
      camps: razed('camps'), forger: taken('forger'), leaf: razed('leaf'), courier: lost('courier'), hearth,
    },
    events(s, m) {
      opening(s, m, [
        [2, 'parvaneh', 'My breakfast is here and my letters are not. Riders, please. Four will do. Good ones.'],
        [20, 'maro', 'Riders are trained at the Stables. Dara is the rider with the name overhead, waiting near the palace. Keep Dara at home until the escort is ready.'],
        [90, 'saffira', 'I am not robbing the road. I was TOLD that it was mine. There was a document.'],
      ]);
      once(s, m, 'go', isDone(m, 'riders'), () => {
        line(s, 'dara', 'Letter packed, horse fed. Four relay stations, in order, and I do not stop for tea.');
        line(s, 'maro', 'The relay stations are the storehouses along the road, numbered one to four on your map. Send the escort ahead of Dara, and stop close to each one.');
        reveal(m, 'ride');
      });
      const [courier] = aliveIn(s, m.groups.courier);
      const next = m.vars.stop + 1;
      const waiting = next === 3 && pick(m) === 0;
      if (courier !== undefined && !waiting && m.goals.ride === GOAL.open && next <= 4 && near(s, [courier], m.vars[`s${next}x`], m.vars[`s${next}y`], RELAY) > 0) {
        m.vars.stop = next;
        for (const w of m.places ?? []) w.wait = w.short !== `${next + 1}`;
        s.c.health[courier] = maxHpFor(s, courier); // a fresh horse
        if (next === 1) line(s, 'dara', 'First station! Fresh horse, thank you, goodbye!');
        if (next === 2) {
          line(s, 'dara', 'Second station. Wait. Hold that lamp closer. This seal is warm.');
          ask(m);
        }
        if (next === 3) line(s, 'dara', 'Third station! I can see the end of the road. I can also see dust.');
        // The robbers ride for the courier after the first and third stations; a broken seal gives the second ambush away.
        if (next === 1 || (next === 3 && pick(m) !== 1)) {
          const c = next === 1 ? 1 : 2;
          column(s, [['cavalry', n(m, 1 + c)], ['melee', n(m, 2)]], centre(s, courier), 25, at(m, `c${c}`));
          line(s, 'scout', 'Robbers, riding for the courier!');
        }
      }
      once(s, m, 'opened', pick(m) === 1, () => {
        line(s, 'dara', 'It says "we declare war". She never wrote that! She does not even use that ink! And here, in the fold: a place and an hour. They are waiting for me past the third station.');
        line(s, 'dara', 'Not any more they are not. I shall tell it to Rome myself, word for word. I have a very good memory and an excellent horse.');
        reveal(m, 'leaf');
      });
      once(s, m, 'sealed', pick(m) === 2, () => {
        squad(s, P, m.vars.s2x, m.vars.s2y, [['cavalry', 3]]);
        line(s, 'dara', 'A royal seal is a royal seal. Three of the station riders are coming along, bless them. They got bored of waiting.');
        reveal(m, 'leaf');
      });
      once(s, m, 'arrived', isDone(m, 'ride'), () => {
        line(s, 'dara', pick(m) === 1 ? 'Delivered! By mouth! Twice! Somebody hold this horse, and somebody else hold me.' : 'Delivered! And the seal WAS false, and I told them so before they read it. Somebody hold this horse, and somebody else hold me.');
        line(s, 'parvaneh', 'Good. Now nobody robs the next one. Burn both camps. And there is a house beyond the third station that buys a great deal of ink. I want everybody in it.');
        reveal(m, 'camps', 'forger');
      });
      leafFound(s, m, 'parvaneh', 'Forty letters, opened and corrected. He let a child’s letter through. I find that I hate him more for it, not less.');
    },
  },

  eagle: {
    setup(s, m) {
      const h = town(s, m, P, { era: 2, res: [600, 600, 350, 600], workers: 7, build: [...TOWN2, 'storehouse'], army: [['melee', 6], ['ranged', 4], ['cavalry', 2], ['siege', 1]] });
      const e = town(s, m, E, { era: 2, build: ['barracks', 'house', 'house', 'tower', 'tower'], army: [['melee', 4], ['ranged', 3]] });
      const road = roadTo(s, h, e);
      for (const [i, t, side] of [[1, 0.14, 6], [2, 0.24, -6], [3, 0.34, 6]] as Array<[number, number, number]>) towerSpot(s, m, `b${i}`, openAt(s, along(road, closeBy(road, t), side)));
      site(s, m, 'shrine', along(road, 0.5, 16), ['barracks', 'house'], [['melee', 4], ['ranged', 2]]);
      greyTent(s, m, along(road, 0.62, -18), [['melee', 2], ['ranged', 1]]);
      m.groups.fort = own(s, E, 'capital');
    },
    marks: (s, m) => [
      ...[1, 2, 3].flatMap((i) => (towerAt(s, m, `b${i}`) === undefined ? spot(m, 'miles', `Milestone ${i}`, m.vars[`b${i}x`], m.vars[`b${i}y`], 7, { short: `${i}` }) : [])),
      ...strays(s, m, 'waves'), ...spot(m, 'shrine', 'The Old Oaks', m.vars.shrinex, m.vars.shriney, 8), ...targets(s, m, 'fort', 'Ashen Hillfort', m.groups.fort), ...leafMark(s, m, 'Surveyor’s Tent'),
    ],
    checks: { miles: towersAt('b1', 'b2', 'b3'), waves: broken(4), shrine: taken('shrine'), fort: allDead('fort'), leaf: razed('leaf'), hearth },
    events(s, m) {
      opening(s, m, [
        [2, 'varro', 'A road from the desert to the river, so that people will talk to each other. I have invaded countries with less opposition.'],
        [20, 'maro', 'Three milestones are marked along the road. Build any kind of tower at each one. The clans will come to knock them down, one band at a time.'],
      ]);
      once(s, m, 'first', [1, 2, 3].some((i) => towerAt(s, m, `b${i}`) !== undefined), () => line(s, 'brannagh', 'They are building it for ELEPHANTS! The grey man showed me a drawing! Do you know what an elephant EATS?'));
      const up = [1, 2, 3].filter((i) => towerAt(s, m, `b${i}`) !== undefined);
      if (m.goals.waves === GOAL.open && up.length)
        assaults(s, m, {
          total: 4,
          pause: 60,
          force: (w) => [['melee', 3 + w], ['ranged', 1 + w / 2], ['cavalry', w / 2]],
          to: (w) => at(m, `b${up[w % up.length]}`),
          sent: (w) => { if (w === 1) line(s, 'scout', 'Clansmen on the ridge! They have brought hammers!'); },
          beaten: (w) => { if (w === 2) line(s, 'varro', 'I spoke to a prisoner. He asked to see the elephant. I had to tell him there was no elephant. He wept.'); },
        });
      once(s, m, 'oaks', isDone(m, 'miles'), () => {
        line(s, 'surveyor', 'Legate, the line on this map goes straight through that grove. There is a woman standing in it. With a shovel.');
        ask(m);
      });
      once(s, m, 'bend', pick(m) === 1, () => {
        joins(s, [['melee', 3], ['ranged', 3]]);
        line(s, 'mirren', 'Thank you, Legate. I had a whole speech ready. You had better have these six instead. They are related to me, so they argue, but they can shoot.');
      });
      once(s, m, 'straight', pick(m) === 2, () => {
        s.players[P].resources.stone += 300;
        line(s, 'mirren', 'Then I will move them myself, one at a time, and you can wait. I will tell you their names as we go.');
      });
      once(s, m, 'wreckers', pick(m) > 0, () => {
        line(s, 'scout', 'Wreckers in the old oaks, Legate! They are digging up the graves and dropping Roman coins in the holes!');
        line(s, 'varro', 'Of course they are. Get them out of there. Gently, near the trees.');
        reveal(m, 'shrine', 'leaf');
      });
      once(s, m, 'last', isDone(m, 'shrine') && isDone(m, 'waves'), () => {
        line(s, 'mirren', 'New axes, all alike, all marked with little scales. They are being handed out up at the hillfort. My grandmother told me about those scales.');
        line(s, 'varro', 'Then that is where the road goes. One last mile.');
        reveal(m, 'fort');
      });
      leafFound(s, m, 'varro', 'Two lines in two inks. He did not even bother to hate them. He just moved the line.');
    },
  },

  banner: {
    setup(s, m) {
      const h = town(s, m, P, { era: 3, res: [600, 600, 400, 400], workers: 8, build: ['barracks'], army: [['melee', 6], ['ranged', 5], ['cavalry', 4]] });
      const e = town(s, m, E, { era: 3, build: ['barracks', 'house', 'house', 'tower'], army: [['melee', 3], ['ranged', 2]] });
      m.groups.farms = [];
      const road = roadTo(s, h, e);
      for (const [t, side] of [[0.12, 10], [0.12, -10], [0.25, 4], [0.22, -5], [0.3, 12]] as Array<[number, number]>) {
        const w = along(road, closeBy(road, t), side);
        const id = place(s, 'house', P, w.x, w.y, 0, 6);
        if (id !== null) m.groups.farms.push(id);
      }
      for (const side of [8, -7]) {
        const w = along(road, closeBy(road, 0.19), side);
        place(s, 'tower', P, w.x, w.y, 0, 8);
      }
      m.groups.camp = standing(s, E);
      m.groups.campG = armyOf(s, E);
      site(s, m, 'collectors', along(road, 0.7, 24), ['storehouse', 'barracks', 'tower', 'tower'], [['melee', 4], ['ranged', 4], ['cavalry', 2]]);
      greyTent(s, m, along(road, 0.56, -20), [['melee', 2], ['ranged', 1]]);
    },
    marks: (s, m) => [
      ...targets(s, m, 'farms', 'Farmstead', m.groups.farms, { wait: true }), ...strays(s, m, 'waves'), ...camps(s, m, 'collectors', 'Bankers’ Stronghold', m.groups.collectors),
      ...camps(s, m, 'camp', 'Ashen War Camp', m.groups.camp), ...leafMark(s, m, 'The Loan Clerk'),
    ],
    checks: { farms: atLeast('farms', 3), waves: broken(4), warlord: allDead('warlord'), collectors: razed('collectors'), camp: razed('camp'), leaf: razed('leaf'), hearth },
    events(s, m) {
      opening(s, m, [
        [2, 'rowan', 'Five farmsteads, one castle, and a letter from some bankers that I have used to light the stove. Guard the farms, all of them.'],
        [20, 'maro', 'The farmsteads are the houses spread out towards the moor. Keep riders close to them: raiders strike fast and run.'],
      ]);
      const farms = aliveIn(s, m.groups.farms);
      const target = farms.length ? farms : own(s, P, 'capital');
      if (m.goals.waves === GOAL.open && secs(s) > 60 && target.length)
        assaults(s, m, {
          total: 4,
          force: (w) => [['melee', 1 + w], ['cavalry', 1 + w / 2]],
          to: (w) => centre(s, target[w % target.length]),
          sent: (w) => {
            if (w === 1) line(s, 'scout', 'Riders off the moor! Black banner! They’re going for the farms!');
            if (w === 3) line(s, 'brannagh', 'I do not want your land! I want your BARNS! Is that so hard to understand?');
          },
          beaten: (w) => { if (w === 2) line(s, 'rowan', 'They are not taking gold. They stepped over gold. They are taking seed corn. Who raids for seed corn?'); },
        });
      once(s, m, 'warlord', isDone(m, 'waves'), () => {
        m.groups.warlord = column(s, [['hero', 1], ['melee', n(m, 4)], ['cavalry', n(m, 2)]], target.length ? centre(s, target[0]) : home(s, P)).slice(0, 1);
        line(s, 'brannagh', 'Enough sending boys! I will carry off your harvest MYSELF!');
        line(s, 'rowan', 'There he is. Bring him down. Alive, if he gives you the chance.');
        reveal(m, 'warlord');
      });
      once(s, m, 'beaten', isDone(m, 'warlord'), () => {
        line(s, 'rowan', 'He is down, and he is breathing. Bring him some water.');
        reveal(m, 'leaf');
        ask(m);
      });
      once(s, m, 'turn', pick(m) === 1, () => {
        skip(m, 'camp');
        reveal(m, 'collectors');
        defect(s, armyOf(s, E).filter((id) => !m.groups.collectorsG?.includes(id) && !m.groups.leafG?.includes(id)));
        joins(s, [['melee', 4], ['cavalry', 4]]);
        line(s, 'brannagh', 'You would give me THEM? Warden, I have been wanting to hit those people since the spring. Clans! New plan!');
      });
      once(s, m, 'burn', pick(m) === 2, () => {
        skip(m, 'collectors');
        reveal(m, 'camp');
        line(s, 'rowan', 'No more banners. Up to the moor, and burn that war camp. I do not have to enjoy it.');
      });
      leafFound(s, m, 'rowan', '"A hungry clan costs less than a hired one." I shall be keeping this page. I may have it framed. I may have it nailed to somebody.');
    },
  },

  crown: {
    ai: true,
    setup(s, m) {
      const h = town(s, m, P, { era: 3, res: [600, 600, 400, 300], workers: 2, build: ['house'], army: [['cavalry', 5], ['melee', 7], ['ranged', 5]] });
      const e = town(s, m, E, { era: 3, build: ['barracks', 'house', 'house', 'tower'] });
      m.groups.admiral = squad(s, P, h.x + 5, h.y + 5, [['hero', 1]]);
      m.groups.keep = own(s, E, 'capital');
      const road = roadTo(s, h, e);
      // The stockade: off to one side of the road between the camps. The forge is on the other side, further up.
      captives(s, m, along(road, 0.45, -13), [['melee', 4], ['ranged', 2]], true);
      site(s, m, 'forge', along(road, 0.62, 16), ['workshop', 'tower'], [['melee', 4], ['ranged', 3]]);
      greyTent(s, m, along(road, 0.7, 28), [['melee', 2], ['ranged', 1]]);
    },
    marks: (s, m) => [
      ...penMark(m, 'rescue', 'Ashen Stockade'), ...spot(m, 'forge', 'The Hidden Forge', m.vars.forgex, m.vars.forgey, 8), ...targets(s, m, 'keep', 'Ashen Keep', m.groups.keep), ...leafMark(s, m, 'The Smith’s Tent'),
      ...(aliveIn(s, m.groups.hired).length ? spot(m, 'guard', 'The Hired Guard', centre(s, aliveIn(s, m.groups.hired)[0]).x, centre(s, aliveIn(s, m.groups.hired)[0]).y, 5) : []),
    ],
    checks: { rescue: freed('guards'), forge: taken('forge'), keep: allDead('keep'), guard: razed('hired'), leaf: razed('leaf'), admiral: lost('admiral'), hearth },
    events(s, m) {
      opening(s, m, [
        [2, 'vane', 'On land. On LAND. Very well. Knights, mount up. The stockade first; our farmers are in there.'],
        [20, 'maro', 'The stockade is the gold ring on your map, off the road between the camps. Beat its guards and ride up to the pen to let the farmers out. Keep the Admiral close to the fight: soldiers near their hero hold their nerve.'],
      ]);
      once(s, m, 'freed', isDone(m, 'rescue'), () => {
        letGo(s, m, [['worker', 8]]);
        line(s, 'vane', 'Out you come, all of you. Yes, pull the tower down, you have earned it. What do you mean, "digging iron for crowns"? Crowns? Plural?');
        line(s, 'brannagh', 'You took my farmers! A king’s farmers! I am the king! There was a story!');
        reveal(m, 'forge', 'leaf');
      });
      once(s, m, 'mould', isDone(m, 'forge'), () => ask(m));
      once(s, m, 'mule', pick(m) === 1, () => {
        skip(m, 'keep');
        reveal(m, 'guard');
        s.players[E].defeated = false;
        // The clans go home; only the men the House hired still stand by the crown.
        for (const id of armyOf(s, E)) if (!m.groups.leafG?.includes(id) && !m.groups.guards?.includes(id)) kill(s, id);
        const k = home(s, E);
        const where = along(roadTo(s, k, home(s, P)), 0.12);
        m.groups.hired = squad(s, E, where.x, where.y, [['cavalry', n(m, 5)], ['melee', n(m, 7)], ['ranged', n(m, 5)], ['unique', n(m, 3)]]);
        line(s, 'vane', 'I sent the mule. I put a little ribbon on it. The chiefs have read the price, and they are going home, and they are NOT happy.');
        line(s, 'scout', 'The clans are leaving the keep, Admiral! Only the hired men are left. A great many hired men.');
      });
      once(s, m, 'smash', pick(m) === 2, () => {
        skip(m, 'guard');
        reveal(m, 'keep');
        line(s, 'vane', 'Hammers, please. All of them. There. I feel a good deal better. Now, about the gentleman wearing the twelfth.');
      });
      leafFound(s, m, 'vane', 'The smith made one out of lead. Good man. Somebody in this wretched business had a conscience, and he hid it in a hat.');
    },
  },

  beacons: {
    setup(s, m) {
      const h = town(s, m, P, { era: 3, res: [700, 600, 500, 600], workers: 7, build: ['barracks', 'workshop', 'house', 'house'], army: [['melee', 5], ['ranged', 5], ['unique', 2]] });
      const e = town(s, m, E, { era: 3, build: ['barracks', 'house', 'house', 'tower'] });
      // Three broken stretches of the old wall, each with room for a tower behind it.
      const road = roadTo(s, h, e);
      for (const [i, side] of [[1, -15], [2, 0], [3, 15]] as Array<[number, number]>) {
        towerSpot(s, m, `b${i}`, openAt(s, along(road, closeBy(road, 0.34), side)));
        m.groups[`ruin${i}`] = [...wallAcross(s, P, road, closeBy(road, 0.4), side - 4, side - 2), ...wallAcross(s, P, road, closeBy(road, 0.4), side + 2, side + 4)];
      }
      site(s, m, 'train', along(road, 0.7, 8), ['workshop', 'barracks', 'storehouse'], [['melee', 4], ['ranged', 3], ['cavalry', 2]]);
      greyTent(s, m, along(road, 0.52, -24), [['melee', 2], ['ranged', 1]]);
    },
    marks: (s, m) => [
      ...[1, 2, 3].flatMap((i) => (towerAt(s, m, `b${i}`) === undefined ? spot(m, 'beacons', `Ruined Wall ${i}`, m.vars[`b${i}x`], m.vars[`b${i}y`], 7, { short: `${i}` }) : [])),
      ...strays(s, m, 'waves'), ...camps(s, m, 'train', 'Siege Train', m.groups.train), ...leafMark(s, m, 'The Clerk’s House'),
      ...aliveIn(s, m.groups.khan).flatMap((id) => spot(m, 'khan', 'The Crowned Khan', centre(s, id).x, centre(s, id).y, 4)),
    ],
    checks: { beacons: towersAt('b1', 'b2', 'b3'), carts: have('signature', 3), waves: broken(5), train: razed('train'), khan: allDead('khan'), leaf: razed('leaf'), hearth },
    events(s, m) {
      opening(s, m, [
        [2, 'yulan', 'Three gaps, three towers. Bring the bricks. The riders on that ridge are counting us, so please try to look like more people.'],
        [20, 'maro', 'Look for the three broken stretches of wall out towards the steppe. Build any kind of tower close behind each one.'],
      ]);
      const lit = [1, 2, 3].filter((i) => towerAt(s, m, `b${i}`) !== undefined).length;
      for (const i of [1, 2, 3])
        once(s, m, `lit${i}`, m.goals.beacons === GOAL.open && lit >= i, () => line(s, 'linbao', ['The first beacon is ready. I have dusted it. It was very dusty.', 'Two beacons! I can nearly remember the signals.', 'All three! One fire for riders, two for many riders, three for "come at once".'][i - 1]));
      once(s, m, 'villages', lit >= 1, () => ask(m));
      once(s, m, 'inside', pick(m) === 1, () => {
        s.players[P].resources.food = Math.max(0, s.players[P].resources.food - 200);
        joins(s, [['worker', 8]]);
        line(s, 'yulan', 'All of them, and the chickens. Lin Bao, count the chickens. People will ask about the chickens.');
      });
      once(s, m, 'armed', pick(m) === 2, () => {
        gold(s, -150);
        const g = at(m, 'b2');
        squad(s, P, g.x, g.y, [['melee', 8]]);
        line(s, 'linbao', 'They have sharpened everything, General. EVERYTHING. One of them has sharpened a rake.');
      });
      once(s, m, 'hold', isDone(m, 'beacons') && isDone(m, 'carts'), () => {
        line(s, 'linbao', 'Beacons lit! The next tower has answered, and the next! The army of the south is eleven weeks away. That is good time, for them.');
        line(s, 'yulan', 'Then it is us. Rocket carts behind the wall, lances in the gaps. Let them come and look at how awake we are.');
        reveal(m, 'waves');
      });
      if (m.goals.waves === GOAL.open)
        assaults(s, m, {
          total: 5,
          force: (w) => [['cavalry', 2 + w / 2], ['melee', 2 + w], ['ranged', 2], ...(w >= 4 ? [['siege', 1] as [EntityKind, number]] : [])],
          to: (w) => { const t = towerAt(s, m, `b${(w % 3) + 1}`); return t !== undefined ? centre(s, t) : home(s, P); },
          sent: (w) => {
            if (w === 1) line(s, 'brannagh', 'The crown says there is an empire asleep behind that wall! WHY IS IT ON FIRE?');
            if (w === 3) line(s, 'scout', 'They are building something behind the ridge, General. Something with wheels, as tall as a house.');
          },
        });
      once(s, m, 'ride', isDone(m, 'waves'), () => {
        line(s, 'yulan', 'They are tired, and so are we. But we have a wall to be tired behind, and they have a siege train in an open field. Gates open.');
        reveal(m, 'train');
      });
      once(s, m, 'khan', isDone(m, 'train'), () => {
        m.groups.khan = column(s, [['hero', 1], ['cavalry', n(m, 5)], ['ranged', n(m, 3)]], at(m, 'train'), 60).slice(0, 1);
        line(s, 'scout', 'The khan himself, with his whole guard! He is wearing it! I can see the crown from here!');
        reveal(m, 'khan');
      });
      leafFound(s, m, 'yulan', '"Always begin with the poorest man who guards it." Lin Bao. From today the men on this wall are paid first. Before the generals. Write it down.');
    },
  },

  lanterns: {
    setup(s, m) {
      const h = town(s, m, P, { era: 3, res: [600, 600, 500, 300], workers: 3, build: ['barracks', 'stable', 'workshop', 'house', 'house'], army: [['melee', 5], ['ranged', 3], ['unique', 3], ['signature', 1]] });
      const e = clearStart(s, E);
      s.players[E].era = 3;
      const house = place(s, 'academy', P, e.x, e.y, 1, 8);
      mark(m, 'h', house !== null ? centre(s, house) : e);
      m.groups.scholars = squad(s, P, h.x - 4, h.y - 4, [['worker', 6]]);
      const road = roadTo(s, h, e);
      for (const [i, t, side] of [[1, 0.45, 9], [2, 0.58, -9], [3, 0.76, 7]] as Array<[number, number, number]>) site(s, m, `well${i}`, along(road, t, side), ['tower'], [['melee', 1 + i], ['ranged', 2]], 12);
      site(s, m, 'raiders', along(road, 0.64, 24), ['barracks', 'stable', 'house'], [['melee', 3], ['cavalry', 3], ['ranged', 1]]);
      greyTent(s, m, along(road, 0.86, -20), [['melee', 2], ['ranged', 1]]);
      mark(m, 'mid', along(road, 0.5));
    },
    marks: (s, m) => [
      ...['Near Well', 'Middle Well', 'Far Well'].flatMap((name, i) => spot(m, `well${i + 1}`, name, m.vars[`well${i + 1}x`], m.vars[`well${i + 1}y`], 7)), ...spot(m, 'books', 'House of Lanterns', m.vars.hx, m.vars.hy, 6),
      ...camps(s, m, 'raiders', 'Lancers’ Camp', m.groups.raiders), ...leafMark(s, m, 'The Spy’s Cache'),
    ],
    checks: { well1: taken('well1'), well2: taken('well2'), well3: taken('well3'), books: brought('scholars', 'h', 4), raiders: razed('raiders'), leaf: razed('leaf'), scholars: atLeast('scholars', 4), hearth },
    events(s, m) {
      opening(s, m, [
        [2, 'zahir', 'A library is only a building until somebody carries it. Falcons first, then the foot. We take the wells, and then we take our time.'],
        [20, 'maro', 'Each well has a Dominion tower over it. Destroy the tower, beat its guards and stand on the ground. The six scholars wait behind the Keep: leave them there for now.'],
        [45, 'idris', 'The burning mirror is out of its box, Emir. Point it at towers. Do not point it at me. We have discussed this.'],
        [80, 'saffira', 'I only want the blue ones! And perhaps the red ones! The nice man said they would look divine in the east wing!'],
      ]);
      for (const i of [1, 2, 3])
        once(s, m, `open${i}w`, isDone(m, `well${i}`), () => {
          line(s, 'scout', 'The well is ours! Filling every skin we have!');
          if (i < 3 && aliveIn(s, m.groups.raiders).length) column(s, [['cavalry', n(m, 2)], ['melee', n(m, 2)]], at(m, `well${i}`), 45, at(m, 'raiders'));
        });
      const wells = [1, 2, 3].every((i) => isDone(m, `well${i}`));
      once(s, m, 'spy', wells, () => ask(m));
      once(s, m, 'trust', pick(m) === 1, () => {
        reveal(m, 'raiders', 'leaf');
        line(s, 'idris', 'I asked him. Nobody ever had. It took him some time to find the words.');
        line(s, 'yusuf', 'The lancers’ camp is north of the middle well, Emir. They wait for my signal to cut the road. I have decided not to give it.');
        line(s, 'zahir', 'Then we shall call on them first. Leave the scholars at home until the road is ours.');
      });
      once(s, m, 'cell', pick(m) === 2, () => {
        skip(m, 'raiders');
        reveal(m, 'leaf');
        joins(s, [['melee', 4], ['unique', 2]]);
        for (const id of aliveIn(s, m.groups.raidersG).slice(0, 3)) kill(s, id);
        line(s, 'idris', 'He did not argue. He asked if he might keep the cloak. My own guards will walk with us, Emir. I find that I am tired.');
      });
      once(s, m, 'books', pick(m) === 2 || isDone(m, 'raiders'), () => {
        line(s, 'zahir', 'Water all the way across. Master Idris, wake your scholars. Riders on both sides of them, and nobody walks alone.');
        line(s, 'maro', 'Lead the six scholars to the House of Lanterns, the academy at the far end of the desert.');
        reveal(m, 'books');
      });
      const scholars = aliveIn(s, m.groups.scholars);
      once(s, m, 'ambush', m.goals.books === GOAL.open && near(s, scholars, m.vars.midx, m.vars.midy, 12) > 0, () => {
        if (pick(m) === 2) return;
        // Far enough off that there is time to close up round the scholars.
        column(s, [['cavalry', n(m, 1)], ['melee', n(m, 2)]], centre(s, scholars[0]), 75, at(m, 'h'));
        line(s, 'scout', 'Stragglers from the lancers’ camp, coming down the road for the scholars! Stop them walking, Emir, and put soldiers in front!');
      });
      leafFound(s, m, 'idris', '"I would like to know, please, what the other half costs." Oh, Yusuf.');
      once(s, m, 'won', isDone(m, 'books'), () => line(s, 'idris', 'Every book. Nobody sleeps until they are on the shelves in the right order. Maro, a word with you. About the last page.'));
    },
  },

  guns: {
    ai: true,
    setup(s, m) {
      const h = town(s, m, P, { era: 4, res: [800, 800, 700, 400], workers: 6, build: [...TOWN2, 'storehouse'], army: [['melee', 6], ['ranged', 6], ['cavalry', 3]] });
      const e = town(s, m, E, { era: 4, build: TOWN2, army: [['melee', 5], ['ranged', 4], ['cavalry', 2]] });
      m.groups.bastions = [];
      const road = roadTo(s, h, e);
      site(s, m, 'mill', along(road, 0.45, 14), ['workshop', 'storehouse', 'tower'], [['melee', 3], ['ranged', 3]]);
      for (const [t, side] of [[0.64, 7], [0.64, -7], [0.85, 9], [0.85, -9]] as Array<[number, number]>) {
        const w = along(road, t, side);
        const id = place(s, 'tower', E, w.x, w.y, 0, 8);
        if (id !== null) m.groups.bastions.push(id);
      }
      m.groups.citadel = own(s, E, 'capital');
      greyTent(s, m, along(road, 0.54, -24), [['melee', 2], ['ranged', 2]]);
    },
    marks: (s, m) => [...spot(m, 'mill', 'The Powder Mill', m.vars.millx, m.vars.milly, 8), ...targets(s, m, 'bastions', 'Bastion', m.groups.bastions), ...targets(s, m, 'citadel', 'Greyford Citadel', m.groups.citadel), ...leafMark(s, m, 'The Credit Agent')],
    checks: { guns: have('siege', 4), mill: taken('mill'), bastions: razed('bastions'), citadel: allDead('citadel'), leaf: razed('leaf'), hearth },
    events(s, m) {
      opening(s, m, [
        [2, 'wren', 'Oren held this ford with a wall. I’m taking it back with guns. And I am not buying them from anybody who smiles like that.'],
        [20, 'maro', 'Bombards are trained at the Cannon Foundry. They hit buildings hard, but keep soldiers in front of them.'],
        [55, 'saffira', 'An Ashby? Again? I would withdraw, Captain, I truly would. I am told I cannot afford to.'],
      ]);
      once(s, m, 'offer', secs(s) >= 35, () => ask(m));
      once(s, m, 'credit', pick(m) === 1, () => {
        m.groups.credit = joins(s, [['siege', 4]]);
        line(s, 'tally', 'Sign here. And here. The small writing is only about the end of the world.');
      });
      once(s, m, 'own', pick(m) === 2, () => {
        gold(s, 300);
        s.players[P].resources.wood += 300;
        line(s, 'wren', 'The bell-founders have voted. They are melting the ugly bell. The one made from that crown. It seems right.');
      });
      once(s, m, 'mill', isDone(m, 'guns'), () => {
        line(s, 'wren', 'Four guns, and powder for a week. The Dominion’s powder comes from a mill by the road. So does ours, it turns out. One mill. Take it.');
        reveal(m, 'mill', 'leaf');
      });
      once(s, m, 'bastions', isDone(m, 'mill'), () => {
        line(s, 'wren', 'Two gates, two queues of wagons, one mill. Shut it. Now the bastions: four of them, round the crossing.');
        reveal(m, 'bastions');
        const left = aliveIn(s, m.groups.credit);
        if (left.length) {
          for (const id of left.slice(0, 2)) kill(s, id);
          line(s, 'scout', 'Captain! Two of the credit guns have burst! The barrels were cracked and filled with wax!');
          line(s, 'wren', '"Precisely as good as the Dominion’s." Well. He did say. Saffira’s must be bursting as well.');
        }
      });
      once(s, m, 'citadel', isDone(m, 'bastions'), () => {
        line(s, 'wren', 'Bastions silent! Now the citadel. Greyford comes home today.');
        reveal(m, 'citadel');
      });
      leafFound(s, m, 'wren', '"In the event of peace, the full sum falls due at once." They have mortgaged the END of the war. That is almost clever.');
    },
  },

  greatgun: {
    ai: true,
    setup(s, m) {
      const h = town(s, m, P, { era: 4, res: [800, 900, 800, 400], workers: 7, build: ['barracks', 'workshop', 'house', 'house', 'storehouse'], army: [['melee', 6], ['ranged', 4], ['cavalry', 3]] });
      const e = town(s, m, E, { era: 4, build: TOWN2, army: [['melee', 5], ['ranged', 4], ['cavalry', 2]] });
      m.groups.gun = squad(s, P, h.x + 5, h.y + 5, [['signature', 1]]);
      // The gate towers, with stretches of wall between them.
      m.groups.towers = [];
      const road = roadTo(s, h, e);
      for (const side of [-9, 0, 9]) {
        const w = along(road, 0.66, side);
        const id = place(s, 'tower', E, w.x, w.y, 1, 8);
        if (id !== null) m.groups.towers.push(id);
      }
      wallAcross(s, E, road, 0.62, -7, -3);
      wallAcross(s, E, road, 0.62, 3, 7);
      site(s, m, 'vault', along(road, 0.8, 20), ['mint', 'barracks', 'tower', 'tower'], [['melee', 4], ['ranged', 4], ['cavalry', 2]]);
      site(s, m, 'empress', along(road, 0.76, -18), ['tower'], [['melee', 4], ['ranged', 3]]);
      m.groups.citadel = own(s, E, 'capital');
      greyTent(s, m, along(road, 0.5, -26), [['melee', 2], ['ranged', 2]]);
    },
    marks: (s, m) => [
      ...targets(s, m, 'towers', 'Gate Tower', m.groups.towers), ...spot(m, 'empress', 'The Garden Tower', m.vars.empressx, m.vars.empressy, 8), ...camps(s, m, 'vault', 'Toll Fortress', m.groups.vault),
      ...targets(s, m, 'gate', 'Dominion Citadel', m.groups.citadel), ...leafMark(s, m, 'Toll Collector'),
    ],
    checks: { gunners: have('unique', 6), towers: razed('towers'), empress: taken('empress'), vault: razed('vault'), gate: allDead('citadel'), gun: lost('gun'), leaf: razed('leaf'), hearth },
    events(s, m) {
      opening(s, m, [
        [2, 'orhan', 'I asked politely. I asked twice. Now Nesrin will ask, and Nesrin’s question weighs eighteen tonnes.'],
        [20, 'maro', 'The Great Gun outranges any tower, but it is slow and cannot defend itself. Train Kapikulu Gunners at the Barracks and keep them in front of it.'],
        [55, 'saffira', 'The gate is closed for polishing. I have been told to say that. I have been told to say it twice.'],
      ]);
      once(s, m, 'gunners', isDone(m, 'gunners'), () => {
        line(s, 'orhan', 'Six Kapikulu, six good handguns, and not one of them blinks. Forward, at the speed of the gun.');
        reveal(m, 'leaf');
      });
      once(s, m, 'first', aliveIn(s, m.groups.towers).length < m.groups.towers.length, () => line(s, 'nesrin', 'Ha! Did you SEE that? Swab, load, and somebody find my hat.'));
      once(s, m, 'lostGun', m.goals.gun === GOAL.failed, () => line(s, 'nesrin', 'My gun! Eight months of casting! Fine. Build the small ones, and I will be over here, grieving.'));
      once(s, m, 'breach', isDone(m, 'towers'), () => {
        line(s, 'orhan', 'The gate towers are down. And somebody has shot a letter at my feet. It is very well written.');
        ask(m);
      });
      once(s, m, 'trust', pick(m) === 1, () => {
        skip(m, 'gate');
        reveal(m, 'empress');
        line(s, 'nesrin', 'You are going to trust a letter on an ARROW? Pasha. That is the bravest or the stupidest thing I ever heard. I will bring the gun either way.');
      });
      once(s, m, 'empress', isDone(m, 'empress'), () => {
        // Her soldiers turn on the House: those round the citadel come over, the citadel opens.
        defect(s, armyOf(s, E).filter((id) => !m.groups.vaultG?.includes(id) && !m.groups.leafG?.includes(id)));
        const w = at(m, 'empress');
        squad(s, P, w.x, w.y, [['hero', own(s, P, 'hero').length ? 0 : 1], ['ranged', 4]].filter(([, c]) => Number(c) > 0) as Array<[EntityKind, number]>);
        line(s, 'saffira', 'You came. I had a speech for if you did not. Soldiers of the Dominion! Those people in the counting rooms have been spending your pay! Do as you like with that information!');
        reveal(m, 'vault');
      });
      once(s, m, 'storm', pick(m) === 2, () => {
        skip(m, 'empress', 'vault');
        reveal(m, 'gate');
        line(s, 'orhan', 'It may be true. It may be a trap. The gun does not care, and today neither can I. The citadel.');
      });
      leafFound(s, m, 'nesrin', 'A machine with a wheel and a chimney. It drinks coal? Oh, that is beautiful. Oh, that is a TERRIBLE idea.');
    },
  },

  engine: {
    ai: true,
    aiOffset: -1,
    setup(s, m) {
      const h = town(s, m, P, { era: 4, res: [500, 600, 300, 300], workers: 6, build: ['barracks', 'storehouse', 'house', 'house'], army: [['melee', 5], ['ranged', 4], ['cavalry', 2]] });
      const e = town(s, m, E, { era: 4, workers: 4, build: ['barracks', 'storehouse', 'house', 'house'] });
      const road = roadTo(s, h, e);
      site(s, m, 'yard', along(road, 0.4, 10), ['workshop', 'tower', 'house'], [['melee', 3], ['ranged', 2]]);
      captives(s, m, along(road, 0.62, -14), [['melee', 3], ['ranged', 3]], true);
      greyTent(s, m, along(road, 0.56, 24), [['melee', 2], ['ranged', 2]]);
    },
    marks: (s, m) => [...spot(m, 'yard', 'Pit Village', m.vars.yardx, m.vars.yardy, 8), ...penMark(m, 'workers', 'The Locked Yard'), ...strays(s, m, 'answer'), ...leafMark(s, m, 'The Lenders’ Office')],
    checks: { yard: taken('yard'), workers: freed('guards'), advance: (s) => (s.players[P].era >= 5 ? GOAL.done : undefined), answer: broken(3), leaf: razed('leaf'), hearth },
    events(s, m) {
      opening(s, m, [
        [2, 'linmei', 'They took the drawings and left the teapot. So they are not even good thieves. The pit village first, please. Page four is the important one.'],
        [20, 'maro', 'Two things can be done side by side here: win back the drawings, and fill your stores until your Citadel can lead you into the Industrial Era.'],
        [60, 'odo', 'Neighbour! Our engine runs on coal, our coal runs on hard work, and my lenders say yours is nearly finished. So I must hurry, you see.'],
      ]);
      once(s, m, 'plans', isDone(m, 'yard'), () => {
        line(s, 'linmei', 'All nine pages! He has drawn a gun on page four. In INK.');
        ask(m);
      });
      once(s, m, 'pump', pick(m) === 1, () => {
        joins(s, [['worker', 10]]);
        s.players[P].resources.wood += 400;
        line(s, 'linmei', 'A pump, then. I am glad. I had already sharpened the pencil. And look at the road, look how many people are coming.');
      });
      once(s, m, 'carriage', pick(m) === 2, () => {
        joins(s, [['siege', 4]]);
        line(s, 'linmei', 'It works. It works very well. I should like to go and sit down for a while.');
      });
      once(s, m, 'locked', pick(m) > 0, () => {
        line(s, 'scout', 'There is a yard behind the furnaces with a lock on the outside. People are asleep in there. In shifts.');
        reveal(m, 'workers', 'leaf', 'answer');
      });
      once(s, m, 'out', isDone(m, 'workers'), () => {
        letGo(s, m, [['worker', 6]]);
        line(s, 'linmei', 'Come out. Mind the step. You are not anybody’s input any more.');
        line(s, 'odo', 'Those are my workers! I have a schedule! They will call in the LOAN!');
      });
      if (m.goals.answer === GOAL.open)
        assaults(s, m, {
          total: 3,
          pause: 70,
          force: (w) => [['melee', 3 + w], ['ranged', 2 + w], ['cavalry', 1 + w], ...(w >= 2 ? [['siege', w - 1] as [EntityKind, number]] : [])],
          to: () => home(s, P),
          sent: (w) => { if (w === 1) line(s, 'scout', 'Ironmarch columns on the coal road! They want the engine!'); },
        });
      leafFound(s, m, 'linmei', '"When the railways meet." There is a DATE. They have put the war in the calendar, like a harvest festival.');
      once(s, m, 'won', isDone(m, 'advance'), () => line(s, 'linmei', 'There. The engine works. Mostly. Stand back from the roof.'));
    },
  },

  smoke: {
    ai: true,
    setup(s, m) {
      const h = town(s, m, P, { era: 5, res: [1000, 800, 800, 500], workers: 7, build: ['barracks', 'house', 'house', 'house', 'storehouse'], army: [['melee', 7], ['ranged', 4], ['siege', 2]] });
      const e = town(s, m, E, { era: 5, army: [['melee', 4], ['ranged', 2]] });
      m.groups.smelters = [];
      for (let i = 0; i < 3; i++) {
        const id = place(s, 'factory', E, e.x, e.y, 4 + i * 2, 14);
        if (id !== null) m.groups.smelters.push(id);
      }
      for (const k of ['barracks', 'house', 'house'] as EntityKind[]) place(s, k, E, e.x, e.y, 3, 12);
      m.groups.gunTowers = (['tower', 'tower', 'tower'] as EntityKind[]).map((k) => place(s, k, E, e.x, e.y, 5, 14)).filter((id): id is EntityId => id !== null);
      const road = roadTo(s, h, e);
      captives(s, m, along(road, 0.52, 13), [['melee', 4], ['ranged', 3]], true);
      greyTent(s, m, along(road, 0.64, -20), [['melee', 3], ['ranged', 2]]);
    },
    marks: (s, m) => [...penMark(m, 'prisoners', 'The Shell Works'), ...targets(s, m, 'smelters', 'Smelter', m.groups.smelters), ...leafMark(s, m, 'Shipping Office')],
    checks: { works: have('factory', 1), landships: have('tank', 4), prisoners: freed('guards'), smelters: razed('smelters'), leaf: razed('leaf'), hearth },
    events(s, m) {
      opening(s, m, [
        [2, 'pell', 'Right. A Motor Works, then Landships. Big, slow, angry ones. Odo likes machines; let’s show him some.'],
        [45, 'odo', 'I would stop, neighbour, if I could. The furnaces are not to go out. It is in the contract.'],
      ]);
      once(s, m, 'camp', isDone(m, 'landships'), () => {
        line(s, 'scout', 'There is a shell works half-way up the river, with a fence round it. Those are not workers, Pell. They are prisoners. Some of them are ours.');
        reveal(m, 'prisoners', 'leaf');
      });
      once(s, m, 'out', isDone(m, 'prisoners'), () => {
        letGo(s, m, [['worker', 6]]);
        line(s, 'pell', 'Every one of them has yellow hands from the powder. Get them soup. Not MY soup. Good soup.');
        ask(m);
      });
      once(s, m, 'foreman', pick(m) === 1, () => {
        for (const id of aliveIn(s, m.groups.gunTowers)) kill(s, id);
        joins(s, [['worker', 6]], { x: m.vars.penX, y: m.vars.penY });
        line(s, 'foreman', 'Boiler is out! Night shift is out! I took the whistle with me, too. I have wanted to do that for four years.');
      });
      once(s, m, 'shell', pick(m) === 2, () => {
        joins(s, [['siege', 2]]);
        gold(s, 300);
        s.players[P].resources.wood += 300;
        line(s, 'pell', 'From the hill, then. Fewer of us get hurt. I will not say that it is fewer people.');
      });
      once(s, m, 'smelters', pick(m) > 0, () => {
        line(s, 'pell', 'The three smelters are round Odo’s Town Hall, upriver. Knock out all three and the river runs clean.');
        reveal(m, 'smelters');
      });
      const left = aliveIn(s, m.groups.smelters).length;
      once(s, m, 'firstDown', m.groups.smelters.length > 0 && left < m.groups.smelters.length, () => line(s, 'odo', 'That smelter was ahead of schedule! They will want the money back! You do not KNOW these people!'));
      once(s, m, 'lastOne', left === 1, () => line(s, 'pell', 'One left. Listen: you can hear the river again.'));
      leafFound(s, m, 'pell', '"Four years at this rate. Perhaps five." There is a little smile drawn next to it. Somebody drew a little smile.');
    },
  },

  locks: {
    ai: true,
    aiOffset: -1,
    setup(s, m) {
      const h = town(s, m, P, { era: 5, res: [1000, 800, 800, 500], workers: 7, build: ['barracks', 'factory', 'house', 'house', 'storehouse'], army: [['melee', 6], ['ranged', 4], ['siege', 2], ['tank', 2]] });
      const e = town(s, m, E, { era: 5, build: TOWN2 });
      const road = roadTo(s, h, e);
      for (const [i, t, side] of [[1, 0.35, 8], [2, 0.5, -8], [3, 0.66, 6]] as Array<[number, number, number]>) site(s, m, `lock${i}`, along(road, t, side), ['tower'], [['melee', 1 + i], ['ranged', 1 + i]], 12);
      site(s, m, 'archive', along(road, 0.82, -12), ['academy', 'mint', 'tower', 'tower'], [['melee', 4], ['ranged', 4], ['tank', 1]]);
      greyTent(s, m, along(road, 0.42, 26), [['melee', 2], ['ranged', 2]]);
    },
    marks: (s, m) => [
      ...['Lower Lock', 'Middle Lock', 'Upper Lock'].flatMap((name, i) => spot(m, `lock${i + 1}`, name, m.vars[`lock${i + 1}x`], m.vars[`lock${i + 1}y`], 7)),
      ...strays(s, m, 'house'), ...spot(m, 'archive', 'The Counting House', m.vars.archivex, m.vars.archivey, 9), ...leafMark(s, m, 'The Dead Letter Office'),
    ],
    checks: { lock1: taken('lock1'), lock2: taken('lock2'), lock3: taken('lock3'), house: broken(3), archive: taken('archive', 9), leaf: razed('leaf'), hearth },
    events(s, m) {
      opening(s, m, [
        [2, 'pell', 'Three locks, three doors, and a turret sitting on every one. Let’s go and knock.'],
        [20, 'maro', 'Destroy a lock’s gun turret and beat its guards, and stand on the ground. The keepers will open the gates.'],
      ]);
      const open = [1, 2, 3].filter((i) => isDone(m, `lock${i}`)).length;
      const friends: Array<[number, Array<[EntityKind, number]>, string, string]> = [
        [1, [['ranged', 4], ['melee', 2]], 'dara2', 'Captain Dara of the Persian couriers. My family has carried letters for two thousand years. Not one of ours is lying in that building. All the others are.'],
        [2, [['siege', 1], ['melee', 4]], 'nesrin2', 'Nesrin Demir, Ottoman engineers, and a Roman road crew with very strong opinions about canals. We brought a gun. It is a small one. Smaller than great-grandmother’s.'],
        [3, [['ranged', 4], ['tank', 1]], 'shen', 'Shen Bao, from the beacon towers, and a scholar from the House of Lanterns who would like to see how those books end.'],
      ];
      for (const [k, force, who, text] of friends)
        once(s, m, `friend${k}`, open >= k, () => {
          line(s, 'scout', k === 3 ? 'All three locks open! Truce boats on the water! LISTEN to the horns!' : 'Lock open! Water’s moving! There are letters on the boats!');
          joins(s, force);
          line(s, who, text);
        });
      once(s, m, 'odo', open >= 3, () => ask(m));
      once(s, m, 'beside', pick(m) === 1, () => {
        joins(s, [['tank', 4], ['ranged', 6]]);
        line(s, 'odo', 'Ironmarch! About turn! The other way! No, I am quite serious!');
      });
      once(s, m, 'sent', pick(m) === 2, () => {
        for (const id of armyOf(s, E)) if (!m.groups.archiveG?.includes(id) && !m.groups.leafG?.includes(id)) kill(s, id);
        line(s, 'odo', 'Home. Yes. There is a garden. I had forgotten there was a garden.');
      });
      once(s, m, 'house', pick(m) > 0, () => {
        line(s, 'tally', 'So. All of you at once. Do you know, in all these years nobody has ever done that? It is quite irregular. I am afraid I shall have to use the reserve.');
        reveal(m, 'house');
      });
      if (m.goals.house === GOAL.open)
        assaults(s, m, {
          total: 3,
          force: (w) => [['melee', 4 + w], ['ranged', 3 + w], ['tank', w]],
          to: () => (armyOf(s, P).length ? centre(s, armyOf(s, P)[0]) : home(s, P)),
          from: at(m, 'archive'),
          sent: (w) => { if (w === 1) line(s, 'scout', 'Grey uniforms! No flag, no badge, brand new rifles! They are coming out of the Counting House!'); },
        });
      once(s, m, 'archive', isDone(m, 'house'), () => {
        line(s, 'maro', 'That was all he had. He never kept more soldiers than he could account for. Take the house, chieftain. I am coming with you. I have waited a very long time.');
        reveal(m, 'archive');
      });
      leafFound(s, m, 'pell', 'Three hundred and eleven letters asking for peace. One of them is in my brother’s writing. Second week of the war. Second WEEK.');
      once(s, m, 'recall', was(m, 'smoke') === 1 && open >= 2, () => line(s, 'foreman', 'Pell! I still have the whistle! The lads on the upper lock know it. Tell me when to blow it.'));
    },
  },
};
