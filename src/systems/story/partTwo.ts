import type { EntityKind } from '../../entities/types';
import { idx } from '../../engine/map';
import { nearestFreeTiles } from '../../engine/pathfinding';
import { removeEntity, spawn, type EntityId, type GameState, type MissionState } from '../../engine/state';
import { maxHpFor } from '../../engine/stats';
import { SEA, regionLabels } from '../../engine/world';
import { kill } from '../combat';
import {
  E, GOAL, P, aliveIn, allDead, along, armyOf, ask, assaults, at, atLeast, broken, brought, built, camps, captives, centre, clearStart, closeBy, column, counted, defect, freed, gain, greyTent, have, hearth, home, housing,
  isBuilding, isDone, joins, leafFound, leafMark, letGo, line, mark, n, near, once, openAt, opening, own, penMark, pick, place, razed, reveal, roadTo, site, soldiers, spot, squad, standing, strays, taken, targets, town, was,
  type Force, type Point, type Script,
} from './kit';

/** The scripts of Part Two (texts in entities/story/partTwo.ts). */

const BASE: EntityKind[] = ['barracks', 'factory', 'house', 'house', 'house', 'storehouse'];

/** Some tiles of the open sea near a point: the same water that this dock launches into. */
function atSea(s: GameState, dock: EntityId, p: Point, count: number): Point[] {
  const lab = regionLabels(s, SEA);
  const c = centre(s, dock);
  const [w] = nearestFreeTiles(s.map, c.x, c.y, 1, (x, y) => lab[idx(s.map, x, y)] >= 0, 12);
  if (!w) return [];
  const sea = lab[idx(s.map, w[0], w[1])];
  return nearestFreeTiles(s.map, p.x, p.y, count, (x, y) => lab[idx(s.map, x, y)] === sea, 90).map(([x, y]) => ({ x: x + 0.5, y: y + 0.5 }));
}
/** The Combine's soldiers and machines; people who hold a script's site stay where they are. */
const lostAll = (group: string) => (s: GameState, m: MissionState) => (m.groups[group]?.length && aliveIn(s, m.groups[group]).length === 0 ? GOAL.failed : undefined);
const guns = (s: GameState, m: MissionState, key: string) => aliveIn(s, m.groups[key]).filter((id) => ['tower', 'flak', 'bombard'].includes(s.c.kind[id]));

export const PART_TWO_SCRIPTS: Record<string, Script> = {
  armistice: {
    setup(s, m) {
      const h = town(s, m, P, { era: 5, res: [900, 800, 700, 500], workers: 7, build: BASE, army: [['melee', 7], ['ranged', 5], ['tank', 2]] });
      const e = clearStart(s, E);
      s.players[E].era = 5;
      site(s, m, 'depot', e, ['factory', 'workshop', 'storehouse', 'storehouse', 'tower', 'tower'], [['melee', 5], ['ranged', 5], ['tank', 2]]);
      const road = roadTo(s, h, e);
      for (const [i, t, side] of [[1, 0.3, 9], [2, 0.48, -9], [3, 0.66, 8]] as Array<[number, number, number]>) site(s, m, `yard${i}`, along(road, t, side), ['workshop', 'storehouse', ...(i > 1 ? ['tower' as EntityKind] : [])], [['melee', 1 + i], ['ranged', 1 + i]]);
      greyTent(s, m, along(road, 0.57, 22), [['melee', 2], ['ranged', 2]]);
      mark(m, 'home', h);
      m.groups.guns = [];
    },
    marks: (s, m) => [
      ...['First Scrap Yard', 'Second Scrap Yard', 'Third Scrap Yard'].flatMap((name, i) => spot(m, `yard${i + 1}`, name, m.vars[`yard${i + 1}x`], m.vars[`yard${i + 1}y`], 8, { short: `${i + 1}` })),
      ...spot(m, 'guns', 'The Village Square', m.vars.homex, m.vars.homey, 14, { wait: true }), ...strays(s, m, 'answer'), ...camps(s, m, 'depot', 'The Great Depot', m.groups.depot), ...leafMark(s, m, 'Shipping Office'),
    ],
    checks: {
      yard1: taken('yard1'), yard2: taken('yard2'), yard3: taken('yard3'), flak: have('flak', 1), guns: brought('guns', 'home', 4, 14), answer: broken(4), depot: razed('depot'), leaf: razed('leaf'), hearth,
    },
    events(s, m) {
      opening(s, m, [
        [2, 'odette', 'Three yards on the road east. If they are melting those guns, I will go home and grow roses. If they are not, somebody has some explaining to do.'],
        [20, 'maro', 'Clear each yard and stand on the ground to take it. The guns inside are yours to bring home. Do not wait too long with that flak battery.'],
      ]);
      for (const i of [1, 2, 3])
        once(s, m, `took${i}`, isDone(m, `yard${i}`), () => {
          if (pick(m) !== 1) m.groups.guns.push(...squad(s, P, m.vars[`yard${i}x`], m.vars[`yard${i}y`], [['siege', 2]]));
          line(s, 'odette', ['Greased. Every one of them. Bring these two home, gently, and let us show them to people.', 'Look at the addresses on these crates. Those two countries share a river. They used to share a bakery.', 'That is the last yard. The road is ours as far as the depot.'][i - 1]);
          reveal(m, 'guns');
        });
      once(s, m, 'square', isDone(m, 'guns'), () => ask(m));
      once(s, m, 'melt', pick(m) === 1, () => {
        for (const id of aliveIn(s, m.groups.guns)) removeEntity(s, id);
        gain(s, { gold: 500, stone: 400 });
        joins(s, [['worker', 8]]);
        line(s, 'odette', 'It takes a long time to melt a gun. Nobody went home until it was done. I believe somebody sang.');
      });
      once(s, m, 'keep', pick(m) === 2, () => {
        joins(s, [['ranged', 4]]);
        line(s, 'odette', 'We keep them. For now. I would like everybody to notice that this is exactly what the other people always say.');
      });
      once(s, m, 'angry', pick(m) > 0, () => {
        line(s, 'scout', 'Lorries on the east road, Colonel, a great many. And something in the air over them.');
        reveal(m, 'answer', 'depot');
      });
      if (m.goals.answer === GOAL.open)
        assaults(s, m, {
          total: 4,
          from: at(m, 'depot'),
          force: (w) => [['melee', 3 + w], ['ranged', 2 + w], ...(w >= 2 ? [['tank', w - 1] as [EntityKind, number]] : []), ...(w === 2 || w === 4 ? [['bomber', 1] as [EntityKind, number]] : [])],
          to: () => home(s, P),
          sent: (w) => { if (w === 1) line(s, 'auditor', 'Colonel Marchais. You have some property of ours. My crews will collect it. Please do not make them fill in a form.'); },
          beaten: (w) => { if (w === 3) line(s, 'odette', 'Their drivers are local boys. They thought it was farm machinery. I have given them soup.'); },
        });
      leafFound(s, m, 'odette', '"Before the children who remember the last one have the vote." I have read orders to burn cities that were less cold than this.');
    },
  },

  lamps: {
    setup(s, m) {
      const h = town(s, m, P, { era: 5, res: [1200, 900, 900, 600], workers: 7, build: BASE, army: [['melee', 6], ['ranged', 5], ['tank', 2]] });
      const e = clearStart(s, E);
      s.players[E].era = 5;
      const dock = place(s, 'dock', P, h.x, h.y, 3, 70);
      const road = roadTo(s, h, e);
      m.groups.subs = [];
      if (dock !== null) {
        const c = centre(s, dock);
        // Three hunting grounds, further out each time.
        for (const [i, t] of [[1, 0.25], [2, 0.42], [3, 0.6]]) {
          const p = atSea(s, dock, { x: c.x + (e.x - c.x) * t, y: c.y + (e.y - c.y) * t }, 1)[0];
          if (!p) continue;
          mark(m, `sub${i}`, p);
          for (let k = 0; k < (i === 3 ? n(m, 1) : 1); k++) m.groups.subs.push(spawn(s, 'submarine', E, p.x, p.y));
        }
        m.groups.fleet = atSea(s, dock, c, 1).map((p) => spawn(s, 'destroyer', P, p.x, p.y));
      }
      captives(s, m, along(road, 0.42, 12), [['melee', 4], ['ranged', 3]], true);
      mark(m, 'dark', along(road, 0.58, -5));
      m.groups.ambush = squad(s, E, m.vars.darkx, m.vars.darky, [['melee', n(m, 3)], ['ranged', n(m, 2)]]);
      site(s, m, 'harbour', e, ['barracks', 'factory', 'storehouse', 'tower', 'tower'], [['melee', 5], ['ranged', 4], ['tank', 2]]);
      const pier = place(s, 'dock', E, e.x, e.y, 3, 60);
      if (pier !== null && Math.hypot(centre(s, pier).x - m.vars.harbourx, centre(s, pier).y - m.vars.harboury) < 40) m.groups.harbour.push(pier);
      else if (pier !== null) removeEntity(s, pier);
      greyTent(s, m, along(road, 0.7, 18), [['melee', 2], ['ranged', 2]]);
    },
    marks: (s, m) => [
      ...[1, 2, 3].flatMap((i) => (aliveIn(s, m.groups.subs).some((id) => Math.hypot(centre(s, id).x - m.vars[`sub${i}x`], centre(s, id).y - m.vars[`sub${i}y`]) < 22) ? spot(m, 'wolves', `Hunting Ground ${i}`, m.vars[`sub${i}x`], m.vars[`sub${i}y`], 9, { short: `${i}` }) : [])),
      ...penMark(m, 'keepers', 'The Keepers’ Prison'), ...spot(m, 'lamps', 'The Dark Lighthouse', m.vars.darkx, m.vars.darky, 6), ...camps(s, m, 'harbour', 'Wreckers’ Harbour', m.groups.harbour), ...leafMark(s, m, 'Insurance Office'),
    ],
    checks: { escorts: have('destroyer', 3), wolves: razed('subs'), keepers: freed('guards'), lamps: brought('freed', 'dark', 3, 6), harbour: razed('harbour'), leaf: razed('leaf'), hearth },
    events(s, m) {
      opening(s, m, [
        [2, 'teodoro', 'My lamps are out, and there is something under my sea. Destroyers, please. Three. With good ears.'],
        [20, 'maro', 'Your Naval Yard builds Destroyers. Only they hear a submarine under the water. The gold marks out at sea are the places where ships were lost.'],
        [60, 'auditor', 'Almirante. Your coast is uninsurable. It is nothing personal. It is only that I have looked at what will happen.'],
      ]);
      once(s, m, 'first', aliveIn(s, m.groups.subs).length < m.groups.subs.length, () => line(s, 'teodoro', 'One down. They built these boats with grain money. My grain. I find that I am taking it personally.'));
      once(s, m, 'captain', isDone(m, 'wolves'), () => ask(m));
      once(s, m, 'pilot', pick(m) === 1, () => {
        const [d] = built(s, P, 'dock');
        if (d !== undefined) for (const p of atSea(s, d, centre(s, d), 2)) spawn(s, 'submarine', P, p.x, p.y);
        // The harbour is shown for good: what she draws on the chart stays on the map.
        for (const id of aliveIn(s, m.groups.harbour)) light(s, centre(s, id), 9);
        line(s, 'teodoro', 'She drew the harbour from memory, every gun. Then she asked if there had been children on the ship with the violin. I told her that we were still looking.');
      });
      once(s, m, 'court', pick(m) === 2, () => {
        gain(s, { gold: 600 });
        joins(s, [['ranged', 6]]);
        line(s, 'teodoro', 'The court will be fair. I shall see to that. She asked for a window that looks at the sea. I shall see to that, too.');
      });
      once(s, m, 'land', pick(m) > 0, () => {
        line(s, 'scout', 'We have found the keepers, Almirante! They are in a yard down the coast road, all of them, locked in!');
        reveal(m, 'keepers', 'harbour');
      });
      once(s, m, 'out', isDone(m, 'keepers'), () => {
        letGo(s, m, [['worker', 6]]);
        line(s, 'keeper', 'Rosa Quental, Cape lamp, twenty-two years, never dark a night until they came with the chain. Take us to the lighthouse. We do not need tools. We need a match.');
        reveal(m, 'lamps');
      });
      once(s, m, 'lit', isDone(m, 'lamps'), () => {
        const d = at(m, 'dark');
        place(s, 'tower', P, d.x, d.y, 0, 5);
        light(s, d, 22);
        line(s, 'keeper', 'There. Look at that. You can see it from the grocer’s in the next town. You could read a letter by it.');
        line(s, 'teodoro', 'Now they can see us coming. Good. I want them to.');
      });
      leafFound(s, m, 'teodoro', 'Typed on the Monday. Sunk on the Friday. They wrote down the names of the crew, and they spelled every one of them correctly.');
    },
  },

  falseflag: {
    setup(s, m) {
      const h = town(s, m, P, { era: 5, res: [1000, 900, 900, 500], workers: 7, build: BASE, army: [['melee', 7], ['ranged', 5], ['tank', 3]] });
      const e = town(s, m, E, { era: 5, build: ['barracks', 'factory', 'house', 'house', 'tower'], army: [['melee', 5], ['ranged', 5], ['tank', 2]] });
      m.groups.hq = own(s, E, 'capital');
      m.groups.german = [...standing(s, E), ...armyOf(s, E)];
      const road = roadTo(s, h, e);
      for (const [i, t, side] of [[1, 0.32, 7], [2, 0.5, -7], [3, 0.68, 7]] as Array<[number, number, number]>) {
        site(s, m, `post${i}`, along(road, t, side), ['tower'], [['melee', 1 + i], ['ranged', 1 + i]], 10);
        m.groups.german.push(...m.groups[`post${i}`], ...m.groups[`post${i}G`]);
      }
      site(s, m, 'nest', along(road, 0.6, 38), ['academy', 'barracks', 'tower', 'tower'], [['melee', 5], ['ranged', 5], ['tank', 1]], 20);
      greyTent(s, m, along(road, 0.42, -26), [['melee', 2], ['ranged', 2]]);
    },
    marks: (s, m) => [
      ...['Near Signal Post', 'Island Signal Post', 'Far Signal Post'].flatMap((name, i) => spot(m, `post${i + 1}`, name, m.vars[`post${i + 1}x`], m.vars[`post${i + 1}y`], 7, { short: `${i + 1}` })),
      ...camps(s, m, 'nest', 'The Letter Office', m.groups.nest), ...strays(s, m, 'grey'), ...leafMark(s, m, 'Waste Paper Store'),
    ],
    checks: { post1: taken('post1'), post2: taken('post2'), post3: taken('post3'), nest: razed('nest'), grey: broken(3), leaf: razed('leaf'), peace: lostAll('hq'), hearth },
    events(s, m) {
      const german = pick(m) === 0;
      opening(s, m, [
        [2, 'augusta', 'Three posts, and I want what is in the wastepaper baskets. And nobody, NOBODY, is to touch Klara’s headquarters. I have been to dinner there.'],
        [20, 'maro', 'Destroy each signal post’s tower, beat its guards and stand on the ground. Keep your soldiers away from the German headquarters beyond the third post.'],
      ]);
      once(s, m, 'reply', german && isDone(m, 'post1'), () => {
        m.groups.german.push(...column(s, [['melee', n(m, 4)], ['ranged', n(m, 3)], ['tank', n(m, 1)]], home(s, P)));
        line(s, 'klara', 'You have taken my signal post. I was about to telephone you about the dog. Now I must send tanks. This is extremely inefficient.');
      });
      once(s, m, 'ink', german && isDone(m, 'post2'), () => line(s, 'augusta', 'Same typewriter. The letter E is chipped on their insults, and on OURS. One more post, and I shall have him.'));
      once(s, m, 'proof', [1, 2, 3].every((i) => isDone(m, `post${i}`)), () => ask(m));
      once(s, m, 'truce', !german, () => {
        // The Germans are done with this war: their town is lent to the friends, and what is left opposite is the Combine.
        const soldiers = aliveIn(s, m.groups.german).filter((id) => !isBuilding(s, id));
        if (pick(m) === 1) defect(s, soldiers);
        else for (const id of soldiers) removeEntity(s, id);
        for (const id of aliveIn(s, m.groups.german)) if (isBuilding(s, id)) cede(s, id);
        m.goals.peace = GOAL.done;
        s.players[E].name = 'The Combine';
        s.players[E].faction = 'iron';
        for (const id of own(s, E)) s.c.health[id] = Math.min(s.c.health[id], maxHpFor(s, id));
        reveal(m, 'nest', 'grey');
        if (pick(m) === 1) line(s, 'klara', 'I have read it. Twice, as you would. I never insulted that dog. I LIKE that dog. My soldiers are at your disposal, Dame Augusta. All of them. Now. Please.');
        else {
          gain(s, { gold: 500 });
          for (const id of aliveIn(s, m.groups.nestG).filter((_, i) => i % 2 === 0)) kill(s, id);
          line(s, 'klara', 'I read it in the newspaper, over breakfast. The whole front has gone home. I would have preferred a telephone call. But it was well written.');
        }
        line(s, 'scout', 'There is an office block in the woods off the ferry road, Dame Augusta, with forty typewriters in it. And lorries are coming out. Full of men in grey.');
      });
      if (m.goals.grey === GOAL.open)
        assaults(s, m, {
          total: 3,
          from: at(m, 'nest'),
          force: (w) => [['melee', 4 + w], ['ranged', 3 + w], ['tank', w], ...(w === 3 ? [['bomber', 1] as [EntityKind, number]] : [])],
          to: () => home(s, P),
          sent: (w) => { if (w === 1) line(s, 'auditor', 'It was a good quarrel, Dame Augusta. It was budgeted for five years. I am obliged to finish it myself.'); },
        });
      leafFound(s, m, 'augusta', '"Never send this. This is how wars are avoided." Well, I am going to send it. I am going to send it to everybody.');
    },
  },

  convoy: {
    setup(s, m) {
      const h = town(s, m, P, { era: 6, res: [1200, 1200, 1000, 600], workers: 6, build: BASE, army: [['melee', 6], ['ranged', 4], ['tank', 2]] });
      const e = clearStart(s, E);
      s.players[E].era = 6;
      m.groups.engineers = squad(s, P, h.x - 4, h.y + 6, [['worker', 8]]);
      const road = roadTo(s, h, e);
      // Zimny Klyuch: a few houses and a bakery at the end of the road.
      const t = along(road, 0.97);
      housing(s, P);
      const bakery = place(s, 'storehouse', P, t.x, t.y, 0, 10);
      const c = bakery !== null ? centre(s, bakery) : t;
      mark(m, 'town', c);
      if (bakery !== null) m.places = [{ name: 'Zimny Klyuch', x: c.x, y: c.y, r: 8, goal: 'bread', building: bakery, title: 'The Bakery of Zimny Klyuch', plain: true }];
      for (let i = 0; i < 4; i++) place(s, 'house', P, c.x, c.y, 2, 10);
      site(s, m, 'block1', along(road, 0.34, 3), ['tower', 'barracks'], [['melee', 4], ['ranged', 3]], 10);
      site(s, m, 'block2', along(road, 0.62, -3), ['tower', 'tower', 'barracks'], [['melee', 5], ['ranged', 4], ['tank', 1]], 10);
      mark(m, 'train', along(road, 0.46, 6));
      m.groups.ring = [];
      for (const [i, at2, side] of [[1, 0.8, 26], [2, 0.8, -26], [3, 0.93, 27]] as Array<[number, number, number]>) {
        site(s, m, `gun${i}`, along(road, at2, side), ['tower', 'workshop'], [['siege', 2], ['melee', 3], ['ranged', 2]], 14);
        m.groups.ring.push(...m.groups[`gun${i}`]);
      }
      greyTent(s, m, along(road, 0.52, -26), [['melee', 2], ['ranged', 2]]);
    },
    marks: (s, m) => [
      ...spot(m, 'block1', 'First Roadblock', m.vars.block1x, m.vars.block1y, 8), ...spot(m, 'block2', 'Second Roadblock', m.vars.block2x, m.vars.block2y, 8), ...camps(s, m, 'ring', 'Hill Battery', m.groups.ring), ...leafMark(s, m, 'Ticket Office'),
    ],
    checks: { army: soldiers(14), block1: taken('block1'), block2: taken('block2'), bread: brought('engineers', 'town', 5, 8), ring: razed('ring'), leaf: razed('leaf'), engineers: atLeast('engineers', 5), hearth },
    events(s, m) {
      opening(s, m, [
        [2, 'yefim', 'Eight engineers, forty sacks of flour, one road. In my grandmother’s time this was called shopping.'],
        [20, 'maro', 'The engineers have their names overhead. Keep them at home until the road is open, then bring them to Zimny Klyuch, with soldiers on both sides.'],
      ]);
      once(s, m, 'train', isDone(m, 'block1'), () => {
        line(s, 'yefim', 'First barrier. They charged by the axle. Take the sign down, somebody, I want it for my kitchen.');
        ask(m);
      });
      once(s, m, 'fed', pick(m) === 1, () => {
        s.players[P].resources.food = Math.max(0, s.players[P].resources.food - 300);
        const t = at(m, 'train');
        squad(s, P, t.x, t.y, [['ranged', 6], ['siege', 2]]);
        for (const id of guns(s, m, 'block2').slice(0, 1)) kill(s, id);
        line(s, 'tamara', 'They ate standing up, with their gloves on. Then their sergeant asked which way we were going. He says the second barrier has a tower that nobody is in.');
      });
      once(s, m, 'coal', pick(m) === 2, () => {
        gain(s, { wood: 500, gold: 300 });
        line(s, 'tamara', 'We took the coal. They watched us do it. One of them saluted. I would have liked it better if he had not.');
      });
      once(s, m, 'open', isDone(m, 'block2'), () => line(s, 'yefim', 'The road is open. Bring the engineers. And tell them to walk behind the tank, it is warm there.'));
      once(s, m, 'arrive', isDone(m, 'bread'), () => {
        gain(s, { food: 200 });
        line(s, 'tamara', 'We have the oven lit. One of the children asked me what the smell was. She is five. I had to go outside.');
        line(s, 'yefim', 'Then nobody shells this bakery again. There are three batteries in the hills. Leave me one to deal with personally.');
        reveal(m, 'ring');
        const g = [1, 2, 3].map((i) => at(m, `gun${i}`));
        column(s, [['melee', n(m, 5)], ['ranged', n(m, 3)], ['tank', n(m, 2)]], at(m, 'town'), 30, g[2]);
      });
      leafFound(s, m, 'yefim', 'He put bread over the wall. At night. With that stamp on his desk. Find out his name. Somebody must know his name.');
    },
  },

  skyfall: {
    ai: true,
    aiOffset: -1,
    setup(s, m) {
      const h = town(s, m, P, { era: 6, res: [1600, 1100, 1700, 800], workers: 8, build: BASE, army: [['melee', 5], ['ranged', 5], ['tank', 3]] });
      const e = town(s, m, E, { era: 6, build: ['barracks', 'factory', 'house', 'house', 'tower', 'tower'], army: [['melee', 4], ['ranged', 3], ['tank', 2]] });
      m.groups.post = own(s, E, 'capital');
      const road = roadTo(s, h, e);
      captives(s, m, along(road, 0.5, 12), [['melee', 4], ['ranged', 4]], true);
      m.groups.ring = [];
      for (const [i, t, side] of [[1, 0.66, 9], [2, 0.7, -9], [3, 0.82, 12], [4, 0.82, -12]] as Array<[number, number, number]>) {
        const w = along(road, t, side);
        const id = place(s, 'flak', E, w.x, w.y, 0, 12);
        if (id !== null) m.groups.ring.push(id);
        squad(s, E, w.x, w.y, [['ranged', n(m, 1)], ['melee', n(m, i > 2 ? 2 : 1)]]);
      }
      greyTent(s, m, along(road, 0.6, -24), [['melee', 2], ['ranged', 2]]);
    },
    marks: (s, m) => [...penMark(m, 'pilots', 'The Fence'), ...targets(s, m, 'ring', 'Flak Battery', m.groups.ring), ...targets(s, m, 'post', 'The Hollow Mountain', m.groups.post), ...leafMark(s, m, 'The Ski School')],
    checks: { strip: have('airfield', 1), wing: counted((s) => [built(s, P, 'aircraft').length + built(s, P, 'fighter').length + built(s, P, 'bomber').length, 4]), pilots: freed('guards'), ring: razed('ring'), post: allDead('post'), leaf: razed('leaf'), hearth },
    events(s, m) {
      opening(s, m, [
        [2, 'hattie', 'That is the only ski resort I ever saw with a perimeter. Get me an Airport, folks. We’re going to need to be taller than that.'],
        [20, 'maro', 'Engineers can build an Airport; it trains Gunships. Anti-air guns and Rocket Teams will shoot them down, so send ground troops against those first.'],
        [70, 'auditor', 'General Colborne. The mountain is private property. I have the receipt. I would be sorry to have to use it.'],
      ]);
      once(s, m, 'napkin', isDone(m, 'wing'), () => {
        line(s, 'hattie', 'Four birds, fuelled up. All right, Fenwick. You had a napkin.');
        ask(m);
      });
      once(s, m, 'low', pick(m) === 1, () => {
        for (const id of aliveIn(s, m.groups.ring).slice(0, 2)) kill(s, id);
        joins(s, [['aircraft', 2]]);
        line(s, 'jory', 'Two batteries, still in their slippers! I touched the river with one wheel! On purpose!');
      });
      once(s, m, 'band', pick(m) === 2, () => {
        joins(s, [['tank', 4], ['flaktrack', 2]]);
        line(s, 'jory', 'You did actually bring the band. General, I take back everything I put on that napkin.');
      });
      once(s, m, 'up', pick(m) > 0, () => {
        line(s, 'hattie', 'My six are behind that fence, half-way up. We get them first. Then the guns. Then the mountain.');
        reveal(m, 'pilots', 'ring', 'leaf');
      });
      once(s, m, 'home', isDone(m, 'pilots'), () => {
        letGo(s, m, [['ranged', 4]]);
        joins(s, [['fighter', built(s, P, 'airfield').length ? 2 : 0]].filter(([, c]) => Number(c) > 0) as Force);
        line(s, 'hattie', 'Six out of six. One of them has taught the guards poker. He is up four hundred dollars.');
      });
      once(s, m, 'mountain', isDone(m, 'ring'), () => {
        line(s, 'hattie', 'Sky’s clear. Everybody up the hill, and wipe your feet.');
        reveal(m, 'post');
      });
      leafFound(s, m, 'hattie', 'That is my home town. That is my STREET. They have put a price on Mrs. Abernathy’s house, and they have undervalued it.');
    },
  },

  quake: {
    setup(s, m) {
      const h = town(s, m, P, { era: 6, res: [900, 800, 600, 600], workers: 12, build: ['barracks', 'storehouse', 'factory'], army: [['melee', 6], ['ranged', 5], ['unique', 2]] });
      const e = clearStart(s, E);
      s.players[E].era = 6;
      const road = roadTo(s, h, e);
      for (const [key, t, side] of [['east', 0.12, 12], ['west', 0.2, -14], ['north', 0.33, 5]] as Array<[string, number, number]>) mark(m, key, openAt(s, along(road, closeBy(road, t), side)));
      site(s, m, 'camp', e, ['barracks', 'factory', 'satstation', 'tower', 'tower', 'flak'], [['melee', 5], ['ranged', 5], ['tank', 3]]);
      greyTent(s, m, along(road, 0.6, 18), [['melee', 3], ['ranged', 2]]);
    },
    marks: (s, m) => [
      ...([['east', 'Lantern District'], ['west', 'Temple District'], ['north', 'Railway District']] as const).flatMap(([k, name]) => spot(m, k, name, m.vars[`${k}x`], m.vars[`${k}y`], 6)),
      ...strays(s, m, 'waves'), ...camps(s, m, 'camp', 'Contractors’ Camp', m.groups.camp), ...leafMark(s, m, 'Surveyor’s Tent'),
    ],
    checks: { east: crews('east'), west: crews('west'), north: crews('north'), homes: have('house', 18), waves: broken(5), camp: razed('camp'), leaf: razed('leaf'), hearth },
    events(s, m) {
      opening(s, m, [
        [2, 'sayo', 'Rifles down. Shovels up. Three districts. When you hear somebody, stop, and everybody be quiet, and listen.'],
        [20, 'maro', 'Send four workers to each of the gold marks. When enough hands are there, the people come out. Then build houses for everyone.'],
      ]);
      const dug = ['east', 'west', 'north'].filter((k) => isDone(m, k)).length;
      for (const k of ['east', 'west', 'north'])
        once(s, m, `dug-${k}`, isDone(m, k), () => {
          const p = at(m, k);
          squad(s, P, p.x, p.y, [['worker', 3]]);
          for (let i = 0; i < 2; i++) place(s, 'house', P, p.x, p.y, 2, 9);
          line(s, 'sayo', ['Thirty-one people out of the lantern shop cellar. The shopkeeper kept a lamp lit the whole time. Of course he did.', 'The temple bell fell down, and nine children were inside it, safe as eggs. They want to do it again.', 'The nine o’clock train stopped a metre short of the gap. The driver is still holding the brake. Somebody tell him he can let go.'][['east', 'west', 'north'].indexOf(k)]);
        });
      once(s, m, 'offer', dug >= 1, () => ask(m));
      once(s, m, 'signed', pick(m) === 1, () => {
        gain(s, { wood: 800, food: 800, gold: 800, stone: 800 });
        line(s, 'auditor', 'Thank you. The blankets are good ones, by the way. I chose them.');
        line(s, 'sayo', 'I signed it with my left hand. It is not my signature. Let us see whether anybody over there reads things twice.');
      });
      once(s, m, 'asked', pick(m) === 2, () => {
        joins(s, [['worker', 10]]);
        line(s, 'yefim', 'Captain! We have brought bakers. Also some Chinese engineers, whom we met on the way, and who are much better at bridges than we are. Where do you want the soup?');
      });
      once(s, m, 'contractors', pick(m) > 0 && dug === 3, () => {
        line(s, 'scout', 'Captain, the engineers from the grey ship have taken their grey coats off. There are uniforms underneath.');
        line(s, 'sayo', 'I thought there might be. All right. Shovels down.');
        reveal(m, 'waves');
      });
      if (m.goals.waves === GOAL.open)
        assaults(s, m, {
          total: 5,
          force: (w) => {
            const more = pick(m) === 1 ? 1.4 : 1;
            return [['melee', (1 + w) * more], ['ranged', (1 + w / 2) * more], ...(w >= 3 ? [['tank', (w / 3) * more] as [EntityKind, number]] : []), ...(w >= 4 ? [['aircraft', 1] as [EntityKind, number]] : [])];
          },
          to: (w) => (w % 2 ? home(s, P) : at(m, 'north')),
          sent: (w) => { if (w === 1) line(s, 'auditor', 'Captain, I did say that I would not enjoy it. The harbour, please. I have people to answer to as well.'); },
          beaten: (w) => { if (w === 3) line(s, 'sayo', 'The shopkeeper has come up to the line with his lamp. He says we looked as though we could not see. Leave him be. He is right.'); },
        });
      once(s, m, 'march', isDone(m, 'waves'), () => {
        line(s, 'sayo', 'They have stopped coming. Good. Now we will visit them, and we will take back the plans to our own city.');
        reveal(m, 'camp');
      });
      leafFound(s, m, 'sayo', '"Buy after, not before." They knew. They had a map of who would be hurt, and they put prices on it, and they waited.');
    },
  },

  longnight: {
    setup(s, m) {
      const h = town(s, m, P, { era: 6, res: [1500, 1200, 1300, 900], workers: 8, build: [...BASE, 'airfield'], army: [['melee', 8], ['ranged', 6], ['tank', 4]] });
      const e = town(s, m, E, { era: 6, build: ['barracks', 'factory', 'airfield', 'tower', 'house', 'house'] });
      const road = roadTo(s, h, e);
      for (const side of [5, -5]) {
        const w = along(road, closeBy(road, 0.18), side);
        place(s, 'tower', P, w.x, w.y, 0, 6);
      }
      site(s, m, 'march', along(road, 0.62, 6), ['barracks', 'factory', 'workshop', 'tower', 'tower'], [['melee', 5], ['ranged', 5], ['tank', 2]]);
      greyTent(s, m, along(road, 0.5, -24), [['melee', 3], ['ranged', 2]]);
    },
    marks: (s, m) => [
      ...strays(s, m, 'waves'), ...camps(s, m, 'march', 'Forward Base', m.groups.march), ...leafMark(s, m, 'Staff Car Park'),
      ...aliveIn(s, m.groups.colossus).flatMap((id) => spot(m, 'colossus', 'The Colossus', centre(s, id).x, centre(s, id).y, 4)),
    ],
    checks: {
      works: (s) => (built(s, P, 'rocketpost').length + built(s, P, 'flak').length > 0 ? GOAL.done : undefined),
      waves: broken(7), march: razed('march'), colossus: allDead('colossus'), leaf: razed('leaf'), hearth,
    },
    events(s, m) {
      opening(s, m, [
        [2, 'klara', 'They are early. I am earlier. Everybody dig, please, and leave the coffee machine where it is. It is load-bearing.'],
        [20, 'maro', 'They will come one assault after another, and the next one only sets out when the last is broken. So mend and rebuild between them. For every one you break, a friend gets through.'],
      ]);
      const friends: Array<[Force, string, string]> = [
        [[['melee', 4], ['ranged', 2]], 'odette', 'France, from the west road! I have brought two of those guns. You were right not to ask why we kept them.'],
        [[['melee', 4], ['unique', 2]], 'augusta', 'Britain, by the ferry. We have biscuits and commandos. Klara, dear, you have mud on your drawings.'],
        [[['tank', 3]], 'yefim', 'Russia! The tanks have bread in them, so nobody lean on the hatches!'],
        [[['ranged', 5], ['worker', 3]], 'teodoro', 'Portugal, on foot, because somebody has mined the river. The lighthouse keepers asked to come. I could not think of a reason to say no.'],
        [[['aircraft', 2], ['fighter', 1]], 'hattie', 'United States, overhead! Fenwick is flying number two, so you may want to move that duck pond.'],
        [[['unique', 4], ['salvotruck', 1]], 'sayo', 'Japan and Italy, together. The Contessa found us a short cut. It went through a bank.'],
        [[['salvotruck', 2], ['tank', 2]], 'qiaoyun', 'China. We saw your lamp from very far off, Ingenieur, and lit ours. That is all nine. Shall we go out?'],
      ];
      const loud = pick(m) === 2 ? 1.5 : 1;
      if (m.goals.waves === GOAL.open)
        assaults(s, m, {
          total: 7,
          pause: 55,
          force: (w) => {
            const k = pick(m) === 1 && w <= (m.vars.stall ?? 0) ? 0.5 : 1;
            return [['melee', (3 + w) * k], ['ranged', (2 + w / 2) * k], ...(w >= 2 ? [['tank', (w / 2) * k] as [EntityKind, number]] : []), ...(w >= 4 ? [['aircraft', w / 4] as [EntityKind, number]] : []), ...(w >= 6 ? [['bomber', 1] as [EntityKind, number]] : [])];
          },
          to: () => home(s, P),
          sent: (w) => {
            if (w === 1) line(s, 'scout', 'Contact north! They have painted out all the flags! There is just a pair of scales!');
            if (w === 5) line(s, 'auditor', 'This is the part I could not make come out, Ingenieur. By now you should have stopped.');
          },
          beaten: (w) => {
            const [force, who, text] = friends[w - 1];
            joins(s, force.map(([k, c]) => [k, Math.round(c * loud)]));
            line(s, who, text);
            if (w === 2) ask(m);
          },
        });
      once(s, m, 'stall', pick(m) === 1, () => {
        m.vars.stall = (m.vars.wave ?? 0) + 2;
        line(s, 'klara', 'One in eleven. And how did you treat the bridges? Really. Would you go through that again from the start? I have a pencil somewhere.');
      });
      once(s, m, 'loud', pick(m) === 2, () => line(s, 'klara', 'You have left something out of your model. You have left out everybody who is coming. I will send you the correct figure in the morning.'));
      once(s, m, 'out', isDone(m, 'waves'), () => {
        line(s, 'klara', 'Seven assaults, and it is getting light. I should now like to go and look at where they came from.');
        reveal(m, 'march');
      });
      once(s, m, 'colossus', isDone(m, 'march'), () => {
        const c = column(s, [['signature', 2], ['tank', n(m, 3)], ['melee', n(m, 4)], ['ranged', n(m, 4)]], at(m, 'march'), 70);
        m.groups.colossus = c.slice(0, 2);
        line(s, 'scout', 'Something is coming down the north road that is wider than the north road!');
        line(s, 'klara', 'Ah. I designed the axles for that, when I was young. I know exactly what is wrong with them.');
        reveal(m, 'colossus');
      });
      leafFound(s, m, 'klara', '"They keep turning up." It is the only true sentence in the whole plan. I shall have it put over the door.');
    },
  },

  watchers: {
    ai: true,
    aiOffset: -1,
    setup(s, m) {
      m.vars.aiHoldStrikes = 1;
      const h = town(s, m, P, { era: 7, res: [1700, 1300, 1700, 1000], workers: 9, build: BASE, army: [['melee', 6], ['ranged', 6], ['tank', 3], ['aircraft', 2]] });
      const e = town(s, m, E, { era: 7, build: ['barracks', 'factory', 'house', 'house', 'tower'], army: [['melee', 3], ['ranged', 3]] });
      const road = roadTo(s, h, e);
      m.groups.launchers = [];
      let k = 0;
      for (const [real, t, side] of [[1, 0.44, 30], [0, 0.52, -30], [1, 0.66, -34], [0, 0.7, 26], [1, 0.84, 28]] as Array<[number, number, number]>) {
        k++;
        site(s, m, `warm${k}`, openAt(s, along(road, t, side)), real ? ['missilesite', 'tower', 'tower'] : ['storehouse'], real ? [['melee', 3], ['ranged', 3]] : [['melee', 2]], 14);
        m.vars[`real${k}`] = real;
        if (real) m.groups.launchers.push(...m.groups[`warm${k}`].filter((id) => s.c.kind[id] === 'missilesite'));
      }
      site(s, m, 'control', along(road, 0.88, -10), ['academy', 'barracks', 'tower', 'tower'], [['melee', 4], ['ranged', 5], ['tank', 2]]);
      greyTent(s, m, along(road, 0.58, 14), [['melee', 2], ['ranged', 2]]);
    },
    marks: (s, m) => [
      ...[1, 2, 3, 4, 5].filter((k) => m.vars[`real${k}`] && m.vars[`seen${k}`]).flatMap((k) => camps(s, m, 'launchers', 'Launcher', aliveIn(s, m.groups[`warm${k}`]).filter((id) => m.groups.launchers.includes(id)))),
      ...spot(m, 'control', 'Control Bunker', m.vars.controlx, m.vars.controly, 8), ...leafMark(s, m, 'The Price Office'),
    ],
    checks: { station: have('satstation', 1), found: counted((_s, m) => [[1, 2, 3, 4, 5].filter((k) => m.vars[`real${k}`] && m.vars[`seen${k}`]).length, 3]), launchers: razed('launchers'), control: taken('control'), leaf: razed('leaf'), hearth },
    events(s, m) {
      opening(s, m, [
        [2, 'qiaoyun', 'Five warm places in the desert. My grandmother could tell a real fire from a painted one by whether it flickered. Build me something that can see a flicker.'],
        [20, 'maro', 'Engineers can build a Satellite Station. Its Recon Drones patrol by themselves, and its scans light up a place you choose. The launchers lie well off the road, on both sides of it.'],
        [80, 'auditor', 'Nobody will be hurt, General. That is the whole point. Everybody pays a little, for ever, and nothing happens. I thought you would be pleased.'],
      ]);
      for (const k of [1, 2, 3, 4, 5])
        once(s, m, `see${k}`, seen(s, at(m, `warm${k}`)), () => {
          m.vars[`seen${k}`] = 1;
          line(s, 'qiaoyun', m.vars[`real${k}`] ? 'That one flickers. Launcher. Mark it.' : 'Plywood. With a stove inside to keep it warm. I am almost impressed. Next.');
          if (m.vars[`real${k}`]) ask(m);
        });
      once(s, m, 'switch', pick(m) === 1, () => {
        for (const k of [1, 2, 3, 4, 5]) if (m.vars[`real${k}`]) for (const id of guns(s, m, `warm${k}`)) kill(s, id);
        column(s, [['melee', n(m, 6)], ['ranged', n(m, 5)], ['tank', n(m, 3)]], home(s, P));
        line(s, 'technician', 'They are off. All of them. I can hear boots. Forty of us are leaning on the door. Please hurry.');
      });
      once(s, m, 'quiet', pick(m) === 2, () => {
        joins(s, [['worker', 6]]);
        line(s, 'technician', 'We went out through the laundry, one at a time, over three nights. Six of us would like to work for you. The others would like to sleep.');
      });
      once(s, m, 'bunker', isDone(m, 'launchers'), () => {
        line(s, 'qiaoyun', 'Three lamps out. The orders came from a bunker by the road. I want to see the chair that somebody sat in to do this.');
        reveal(m, 'control');
      });
      leafFound(s, m, 'qiaoyun', '"Not for sale. I have tried. I do not know why I keep trying." Maro, who is this woman, and what did your village do to her?');
    },
  },

  vault: {
    ai: true,
    aiOffset: -1,
    setup(s, m) {
      m.vars.aiHoldStrikes = 1;
      const h = town(s, m, P, { era: 7, res: [2000, 1600, 2000, 1000], workers: 12, build: [...BASE, 'tower', 'flak'], army: [['melee', 7], ['ranged', 7], ['tank', 4], ['unique', 4]] });
      m.groups.contessa = squad(s, P, h.x + 5, h.y + 5, [['hero', 1]]);
      const e = town(s, m, E, { era: 7, build: ['barracks', 'factory', 'house', 'house'], army: [['melee', 3], ['ranged', 3]] });
      const road = roadTo(s, h, e);
      m.groups.power = [];
      for (const [i, t, side] of [[1, 0.42, 14], [2, 0.56, -16]] as Array<[number, number, number]>) {
        site(s, m, `power${i}`, along(road, t, side), ['workshop', 'tower'], [['melee', 2], ['ranged', 2]]);
        m.groups.power.push(m.groups[`power${i}`][0]);
      }
      site(s, m, 'vault', along(road, 0.76, 8), ['mint', 'tower', 'tower', 'bombard', 'tower'], [['melee', 4], ['ranged', 4], ['tank', 1]]);
      greyTent(s, m, along(road, 0.66, 30), [['melee', 2], ['ranged', 2]]);
      mark(m, 'home', h);
    },
    marks: (s, m) => [
      ...targets(s, m, 'power', 'Power House', m.groups.power), ...spot(m, 'enter', 'The Vault', m.vars.vaultx, m.vars.vaulty, 6), ...spot(m, 'escape', 'Home', m.vars.homex, m.vars.homey, 10), ...strays(s, m, 'hunters'), ...leafMark(s, m, 'The Auditor’s House'),
    ],
    checks: { power: razed('power'), enter: brought('contessa', 'vault', 1, 6), escape: brought('contessa', 'home', 1, 12), hunters: broken(3), leaf: razed('leaf'), contessa: lostAll('contessa'), hearth },
    events(s, m) {
      opening(s, m, [
        [2, 'ginevra', 'Two power houses. When both are dark, every gun round that bank is an expensive statue. I will wait here with my coat on.'],
        [20, 'maro', 'Send your soldiers against the two power houses and keep the Contessa at home. She has her name overhead. If she is lost, so is the Ledger.'],
      ]);
      once(s, m, 'half', aliveIn(s, m.groups.power).length === 1, () => line(s, 'ginevra', 'One dark. The bank’s lights just flickered, and the manager has gone to look at the fuse box. I do love a man with a routine.'));
      once(s, m, 'dark', isDone(m, 'power'), () => {
        for (const id of [...guns(s, m, 'vault')]) kill(s, id);
        line(s, 'ginevra', 'And good night. The guns are asleep. Beat the guards, somebody, and then walk me to the door. Slowly. I am admiring the view.');
        reveal(m, 'enter');
      });
      once(s, m, 'open', isDone(m, 'enter'), () => ask(m));
      once(s, m, 'all', pick(m) === 1, () => line(s, 'ginevra', 'Every page, then. Mine is on eleven. My great-grandfather, and a great many boots made of cardboard. Print it large.'));
      once(s, m, 'some', pick(m) === 2, () => line(s, 'ginevra', 'How clumsy of me. A few of them seem to have gone down the back of the seat. You will notice that I did not say which.'));
      once(s, m, 'run', pick(m) > 0, () => {
        line(s, 'auditor', 'That book is sixty generations of my family, Contessa. You may have the bank. Please. Not the book.');
        line(s, 'ginevra', 'She said please. How very odd. Everybody home, quickly, and try to look as though we paid.');
        reveal(m, 'escape', 'hunters');
      });
      const [c] = aliveIn(s, m.groups.contessa);
      if (m.goals.hunters === GOAL.open && c !== undefined)
        assaults(s, m, {
          total: 3,
          pause: 25,
          force: (w) => [['cavalry', 2 + w], ['ranged', 1 + w], ...(w >= 2 ? [['tank', w - 1] as [EntityKind, number]] : [])],
          to: () => centre(s, c),
          sent: (w) => { if (w === 1) line(s, 'scout', 'Fast cars on the white road, Contessa! They are not here about the parking!'); },
        });
      leafFound(s, m, 'ginevra', 'I have opened some safes in my time. There was never before a child’s drawing in one. Maro, you had better sit down before you look at the name.');
      once(s, m, 'back', isDone(m, 'escape'), () => line(s, 'maro', 'Give it here, Contessa. Carefully. I have been looking for this for longer than there have been roads. It is so much smaller than I thought.'));
    },
  },

  lastfire: {
    ai: true,
    setup(s, m) {
      m.vars.aiHoldStrikes = 1; // she will not start it while they are still talking
      const thin = was(m, 'vault') === 1 ? 0.6 : 1;
      const h = town(s, m, P, { era: 7, res: [1900, 1400, 1900, 1100], workers: 9, build: [...BASE, 'airfield'], army: [['melee', 7], ['ranged', 6], ['tank', 4], ['siege', 2]] });
      const e = town(s, m, E, { era: 7, build: ['barracks', 'factory', 'house', 'house', 'tower', 'tower'], army: [['melee', 5 * thin], ['ranged', 4 * thin], ['tank', 2 * thin]] });
      const road = roadTo(s, h, e);
      for (const [i, t, side] of [[1, 0.45, 10], [2, 0.62, -12], [3, 0.78, 12]] as Array<[number, number, number]>) site(s, m, `silo${i}`, along(road, t, side), ['silo', 'tower', 'tower', ...(i > 1 ? ['rocketpost' as EntityKind] : [])], [['melee', (2 + i) * thin], ['ranged', (2 + i) * thin], ['tank', i * thin]]);
      site(s, m, 'house', along(road, 0.92, -9), ['academy', 'mint', 'tower'], [['melee', 5 * thin], ['ranged', 5 * thin], ['tank', 2 * thin]]);
      greyTent(s, m, along(road, 0.54, 30), [['melee', 2], ['ranged', 2]]);
    },
    marks: (s, m) => [
      ...[1, 2, 3].flatMap((i) => targets(s, m, `silo${i}`, ['First Silo', 'Second Silo', 'Third Silo'][i - 1], aliveIn(s, m.groups[`silo${i}`]).filter((id) => s.c.kind[id] === 'silo'), { short: `${i}` })),
      ...spot(m, 'house', 'The Last Counting House', m.vars.housex, m.vars.housey, 8), ...leafMark(s, m, 'A Small Grey House'),
    ],
    checks: { silo1: silent('silo1'), silo2: silent('silo2'), silo3: silent('silo3'), house: taken('house'), end: (_s, m) => (pick(m) > 0 ? GOAL.done : undefined), leaf: razed('leaf'), hearth },
    events(s, m) {
      const printed = was(m, 'vault') === 1;
      opening(s, m, [
        [2, 'ilse', 'Three silos, and nobody’s finger on anything. She has given us all the time in the world. I think she is hoping that we will use it.'],
        [20, 'maro', 'Take the silos one at a time, chieftain. There is no hurry in it. Every one you silence brings friends down the road.'],
        [60, 'auditor', 'Good evening, Hollowmere. The account is ten thousand years overdue. I have checked it. I always check it. You may send somebody to discuss it.'],
      ]);
      if (printed) once(s, m, 'printed', m.fired.open2 !== undefined, () => line(s, 'scout', 'Director, there are Combine soldiers walking out over the sand with their hands up. They have all got newspapers.'));
      const share = printed ? 0.6 : 1;
      const f = (k: Force): Force => k.map(([kind, c]) => [kind, Math.max(1, Math.round(c * share))]);
      const down = [1, 2, 3].filter((i) => isDone(m, `silo${i}`)).length;
      once(s, m, 'friends1', down >= 1, () => {
        joins(s, f([['melee', 6], ['ranged', 5], ['tank', 2]]));
        line(s, 'odette', 'France is here. My grandmother kept two guns, just in case. This is the case.');
        line(s, 'yefim', printed ? 'Russia. We read page four. We are ashamed, and we came anyway. Also, there is bread.' : 'Russia! And bread! In that order, today!');
        line(s, 'teodoro', 'Portugal. The keepers have put a lamp on a lorry. You will be able to see it from space.');
      });
      once(s, m, 'friends2', down >= 2, () => {
        joins(s, f([['tank', 4], ['unique', 4], ['salvotruck', 2]]));
        line(s, 'klara', 'Germany and Britain, in one vehicle. It was the efficient solution. She has talked the whole way.');
        line(s, 'augusta', 'I have. Good evening, Director. I brought the dog.');
        line(s, 'qiaoyun', 'China. We could see your fires from the wall. There were three yesterday, and there is one today. Good.');
      });
      once(s, m, 'friends3', down >= 3, () => {
        joins(s, f([['ranged', 6], ['unique', 4]]));
        if (built(s, P, 'airfield').length) joins(s, f([['aircraft', 3]]));
        line(s, 'hattie', 'United States, and Fenwick, who has asked me to say that there are no duck ponds in a desert.');
        line(s, 'sayo', 'Japan. The shopkeeper sent his lamp. He said to give it to whoever looks as though they cannot see.');
        line(s, 'ginevra', 'Italy. I walked in and nobody stopped me. I think they want this to be over.');
        if (was(m, 'locks') === 1) line(s, 'odo', 'Odo Gearwright the Ninth, Ironmarch. Your great-grandparents let mine fight beside them once. We still have the canal boat. Where do you want us?');
        line(s, 'ilse', 'That is everybody. That is actually everybody. Now. There is a long grey house at the end of this road.');
        reveal(m, 'house');
        const t = own(s, E, 'silo');
        for (const id of t) kill(s, id);
      });
      once(s, m, 'inside', isDone(m, 'house'), () => {
        if (!printed && was(m, 'vault') === 2) line(s, 'auditor', 'I read your edition. You left out eleven pages. I was not angry. I only thought: so they do it, too.');
        line(s, 'maro', 'Put the rifles down now, please, all of you. The rest of this is a family matter.');
        reveal(m, 'end');
        ask(m);
      });
      leafFound(s, m, 'maro', '"You never say that we were cold." No. I never did. I did not know, Perpetua. That is not true. I knew, and I left it out, because it was a better story.');
    },
  },
};

/** The silo of this site is down. */
function silent(key: string) {
  return (s: GameState, m: MissionState) => (m.groups[key]?.length && !aliveIn(s, m.groups[key]).some((id) => s.c.kind[id] === 'silo') ? GOAL.done : undefined);
}
/** Four workers stand at this district. */
function crews(key: string) {
  return counted((s, m) => [near(s, own(s, P, 'worker'), m.vars[`${key}x`], m.vars[`${key}y`], 6), 4]);
}
/** The player has seen this spot, now or before. */
function seen(s: GameState, p: Point): boolean {
  return s.fog[P][idx(s.map, Math.floor(p.x), Math.floor(p.y))] > 0;
}
/** Put a stretch of land on the player's map. */
function light(s: GameState, p: Point, r: number): void {
  for (let y = Math.max(0, Math.floor(p.y - r)); y <= Math.min(s.map.height - 1, p.y + r); y++)
    for (let x = Math.max(0, Math.floor(p.x - r)); x <= Math.min(s.map.width - 1, p.x + r); x++) if (Math.hypot(x - p.x, y - p.y) <= r) s.fog[P][idx(s.map, x, y)] = Math.max(1, s.fog[P][idx(s.map, x, y)]);
}
/** A building of the other side is lent to the player. */
function cede(s: GameState, id: EntityId): void {
  s.c.owner[id] = P;
  s.c.health[id] = Math.min(s.c.health[id], maxHpFor(s, id));
}
