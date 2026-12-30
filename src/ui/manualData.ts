import { MARKET, mintRate } from '../entities/trade';
import { SHAPES } from '../entities/formations';
import { LEAD } from '../entities/ballistics';
import { STUDIES, STUDY_LEVELS, studiesAt, studyCost } from '../entities/studies';
import { CARRY_CAP, YARD_BONUS, GATHER_RATE } from '../engine/resources';
import { SIM_HZ, type Resources } from '../engine/state';
import { ERAS, eraName } from '../entities/eras';
import { PARTS } from '../entities/parts';
import { FACTIONS, displayName } from '../entities/factions';
import { POWERS } from '../entities/powers';
import { DECREES } from '../entities/decrees';
import { CLAIM_TIME, WAYSTONES } from '../entities/frontier';
import { DIFFICULTIES, type Difficulty } from '../entities/difficulty';
import { bayCount } from '../entities/airport';
import { MEND_RANGE } from '../systems/flight';
import { COVER, COVER_BY_ERA, DIG } from '../entities/digin';
import { DEFENCE_LEVELS, TOWER_KINDS, levelBonus } from '../entities/defences';
import { ADVANCE_TIME, COUNTERS, KINDS, unlocked, SCAN, STRIKE, eraScale, isUnitItem, kindDef, type EntityKind, type UnitRole } from '../entities/types';
import { ABILITIES, ABILITY_BY_ROLE, ABILITY_RANK, LINES, linesAt, MORALE, RANKS, STATS, TECH_LEVELS, techCost, techEra, techTime } from '../entities/upgrades';
import { REPAIR } from '../systems/economy';
import { MEND } from '../systems/mend';
import { MAX_QUEUE } from '../systems/production';
import { MOVE, MOVE_FOES } from '../systems/relocate';
import { SCHEMES, keyLabel, keyOf, type KeyAction } from './settings';

const IS_MAC = typeof navigator !== 'undefined' && /Mac/.test(navigator.platform || navigator.userAgent);
const CMD = IS_MAC ? 'Cmd' : 'Ctrl';
const k = (a: KeyAction) => keyLabel(keyOf(a));

/**
 * The in-game user manual as plain data (no DOM, so it is testable). Tables
 * are generated from the game data so they never go stale.
 */
export type Block =
  | { h: string }
  | { p: string }
  | { list: string[] }
  | { keys: Array<[string, string]> }
  | { table: { head: string[]; rows: string[][] } }
  | { cursors: Array<[string, string]> };

export interface Page {
  id: string;
  title: string;
  blocks: Block[];
}

const UNITS: EntityKind[] = ['worker', 'melee', 'ranged', 'cavalry', 'healer', 'siege', 'signature', 'tank', 'flaktrack', 'salvotruck', 'missiletruck', 'aircraft', 'fighter', 'bomber', 'drone', 'fisher', 'warship', 'siegeship', 'transport', 'submarine', 'destroyer', 'carrier', 'missileship'];
const BUILDINGS: EntityKind[] = ['capital', 'house', 'storehouse', 'lumberyard', 'quarry', 'farm', 'barracks', 'stable', 'workshop', 'repairshop', 'academy', 'market', 'mint', 'dock', 'factory', 'airfield', 'satstation', 'silo', 'wall', 'gate', ...TOWER_KINDS, 'castle'];
const ROLE_NAME: Record<UnitRole, string> = {
  infantry: 'Infantry', archer: 'Missile', cavalry: 'Mounted', siege: 'Siege', vehicle: 'Vehicle', air: 'Air', support: 'Support', civilian: 'Civilian', naval: 'Naval',
};

export function costText(c: Partial<Resources>): string {
  const parts = (['food', 'wood', 'gold', 'stone'] as const).filter((k) => c[k]).map((k) => `${c[k]} ${k}`);
  return parts.length ? parts.join(', ') : 'free';
}

const pct = (x: number) => `${Math.round(x * 100)}%`;
const num = (x: number) => (Math.round(x * 10) / 10).toString();

/** Every name a kind takes across the eras, in order, e.g. "Clubman → Spearman → …". */
export function eraNames(kind: EntityKind): string {
  const names: string[] = [];
  for (let e = KINDS[kind].minEra ?? 0; e < ERAS.length && unlocked(kind, e); e++) {
    const n = eraName(kind, e, KINDS[kind].name);
    if (names[names.length - 1] !== n) names.push(n);
  }
  return names.join(' → ');
}

/** What a difficulty level does in a fight, in a few words. */
function tactics(d: Difficulty): string {
  const t: string[] = [];
  if (d.scoutEvery) t.push('scouts');
  if (d.counter >= 0.5) t.push('counters your army');
  else if (d.counter) t.push('some counters');
  if (d.raidEvery) t.push('raids gatherers');
  if (d.edge) t.push('attacks when stronger');
  if (d.retreatAt) t.push('retreats');
  if (d.micro) t.push('focus fire, pulls back the wounded');
  return t.length ? t.join(', ') : 'basic';
}

function trainedAt(kind: EntityKind): string {
  const b = BUILDINGS.find((k) => KINDS[k].trains?.includes(kind));
  return b ? eraName(b, Math.max(KINDS[kind].minEra ?? 0, KINDS[b].minEra ?? 0), KINDS[b].name) : '';
}

function unitsTable(): Block {
  return {
    table: {
      head: ['Unit (names by era)', 'Class', 'From', 'Cost', 'HP', 'Attack', 'Range', 'Speed', 'Trained at'],
      rows: UNITS.map((k) => {
        const d = KINDS[k];
        return [
          eraNames(k),
          ROLE_NAME[d.role ?? 'civilian'],
          ERAS[d.minEra ?? 0].name,
          costText(d.cost),
          String(d.maxHp),
          d.heal ? `heals ${d.heal}/s` : d.attack ? num(d.attack.damage) : '-',
          d.attack ? num(d.attack.range) : '-',
          num(d.speed),
          trainedAt(k),
        ];
      }),
    },
  };
}

function countersTable(): Block {
  const rows: string[][] = [];
  for (const [a, targets] of Object.entries(COUNTERS)) {
    for (const [t, m] of Object.entries(targets ?? {})) rows.push([ROLE_NAME[a as UnitRole], ROLE_NAME[t as UnitRole], `×${m}`]);
  }
  return { table: { head: ['Attacker', 'Against', 'Damage (above 1 strong, below 1 weak)'], rows } };
}

function buildingsTable(): Block {
  return {
    table: {
      head: ['Building', 'From', 'Cost', 'Size', 'What it does'],
      rows: BUILDINGS.map((k) => {
        const d = KINDS[k];
        const does: string[] = [];
        if (d.popCap) does.push(`houses ${d.popCap}`);
        if (d.dropSite) does.push(d.accepts ? `drop-off for ${d.accepts.join(' and ')}, worth ${pct(YARD_BONUS - 1)} more here` : 'drop-off for every resource');
        if (d.trains) {
          const items = d.trains.map((t) => (t === 'advance' ? 'era advance' : t === 'strike' ? 'strikes' : t === 'scan' ? 'satellite scans' : !isUnitItem(t) ? '' : eraName(t, KINDS[t as EntityKind].minEra ?? 0, KINDS[t as EntityKind].name)));
          if (items.some(Boolean)) does.push(`makes ${items.filter(Boolean).join(', ')}`);
        }
        const lines = linesAt(k);
        if (lines.length) does.push(`upgrades ${lines.map((l) => l.name.toLowerCase()).join(' and ')} units`);
        const studies = studiesAt(k);
        if (studies.length) does.push(`researches ${studies.map((d) => d.label.toLowerCase()).join(', ')}`);
        if (k === 'farm') does.push('becomes crop tiles to harvest');
        if (d.attack) does.push('shoots nearby enemies');
        return [eraNames(k), ERAS[d.minEra ?? 0].name, costText(d.cost), `${d.size}×${d.size}`, does.join('; ')];
      }),
    },
  };
}

/** The tower types and the castle side by side. */
function defencesTable(): Block {
  const best: Record<string, string> = {
    tower: 'arrows, later bullets: soldiers and aircraft',
    bombard: 'stones, later shells: groups, siege, vehicles, ships; no aircraft, nothing right beside it',
    flak: 'aircraft only: long reach, bursts hurt whole formations',
    rockettower: 'takes over from the stone and shell towers. Aircraft, vehicles and crowds: follows its targets by itself, spreads its rockets over several',
    rocketpost: 'the same salvos from the ground, for less',
    missilesite: 'buildings, siege and vehicles far away; no aircraft, nothing close',
    castle: 'everything: fires at several enemies at once',
  };
  return {
    table: {
      head: ['Defence', 'From', 'Damage', 'Shots a second', 'Range', 'Blast', 'Best against'],
      rows: [...TOWER_KINDS, 'castle' as EntityKind].map((k) => {
        const d = KINDS[k];
        const a = d.attack!;
        const shots = d.salvo?.rockets[0] ?? d.shots?.[0] ?? 1;
        return [eraName(k, d.minEra ?? 0, d.name), ERAS[d.minEra ?? 0].name, `${a.damage}${shots > 1 ? ` ×${shots}` : ''}`, num(1 / a.cooldown), `${a.range}${d.minRange ? ` (not under ${d.minRange})` : ''}`, d.splash ? `${d.splash[0]}` : '-', best[k]];
      }),
    },
  };
}

function erasTable(): Block {
  return {
    table: {
      head: ['Era', 'Advance cost', 'Unlocks'],
      rows: ERAS.map((e, i) => {
        const opens = (Object.keys(KINDS) as EntityKind[]).filter((k) => (KINDS[k].minEra ?? 0) === i && i > 0 && k !== 'unique' && k !== 'hero');
        const extra = [...(i === 2 ? ['heroes'] : []), ...(i === 3 ? ['unique units'] : [])];
        const names = [...opens.map((k) => eraName(k, i, KINDS[k].name)), ...extra];
        return [e.name, i === 0 ? 'start' : costText(e.advanceCost), names.join(', ') || '-'];
      }),
    },
  };
}

function factionBlocks(): Block[] {
  const out: Block[] = [];
  for (const f of [...FACTIONS].sort((a, b) => (a.part ?? 1) - (b.part ?? 1))) {
    if (f === POWERS[0]) out.push({ h: 'The powers of Part Two' }, { p: 'These nine play only in Part Two, from the end of the First World War to today. The peoples above are those of Part One.' });
    out.push({ h: f.name }, { p: `“${f.motto}” ${f.style}` }, { list: [...f.bonusText.filter((b) => !/^(Unique|War engine)/.test(b)), `Unique unit: ${kindDef('unique', f.id).name}. ${f.uniqueBlurb}`, `War engine: ${displayName('signature', f.part === 2 ? PARTS[1].first : KINDS.signature.minEra!, f.id)}. ${f.engineBlurb}`, `Hero: ${f.heroBlurb}`] });
  }
  return out;
}

function ranksTable(): Block {
  return {
    table: {
      head: ['Rank', 'Experience', 'Attack', 'HP', 'Defence', 'Speed', 'Attack rate', 'Aim', 'Other'],
      rows: RANKS.map((r, i) => [
        r.name,
        i ? `${r.xp} kills` : '-',
        `+${pct(r.damage)}`,
        `+${pct(r.hp)}`,
        `+${pct(r.armour)}`,
        `+${pct(r.speed)}`,
        `+${pct(r.rate)}`,
        pct(LEAD[i]),
        [i >= ABILITY_RANK ? 'battle move' : '', r.regen ? `regenerates ${pct(r.regen)} HP/s` : ''].filter(Boolean).join(', ') || '-',
      ]),
    },
  };
}

function movesTable(): Block {
  return {
    table: {
      head: ['Class', 'Battle move', 'What it does', 'Recharge'],
      rows: (Object.entries(ABILITY_BY_ROLE) as Array<[UnitRole, keyof typeof ABILITIES]>).map(([role, id]) => [ROLE_NAME[role], ABILITIES[id].name, ABILITIES[id].blurb, `${ABILITIES[id].cooldown}s`]),
    },
  };
}

function linesTable(): Block {
  return {
    table: {
      head: ['Line', 'Units', 'Researched at', 'Upgrades'],
      rows: LINES.map((l) => [l.name, l.kinds.map((k) => eraName(k, Math.max(KINDS[k].minEra ?? 0, l.minEra), KINDS[k].name)).join(', '), eraName(l.building, KINDS[l.building].minEra ?? 0, KINDS[l.building].name), l.stats.map((s) => STATS[s].label).join(', ')]),
    },
  };
}

function statsTable(): Block {
  const foot = LINES[0];
  const missile = LINES[1];
  const rows: string[][] = [];
  for (const [id, st] of Object.entries(STATS)) {
    const line = id === 'range' ? missile : foot;
    for (let lvl = 1; lvl <= TECH_LEVELS; lvl++) {
      rows.push([`${st.label} ${'I'.repeat(lvl)}`, st.names[lvl - 1], st.describe(lvl * st.perLevel), ERAS[techEra(line, lvl)].name, costText(techCost(line, id as never, lvl)), `${techTime(lvl)}s`]);
    }
  }
  return { table: { head: ['Upgrade', 'Name', 'Total effect', 'Needs', `Cost (${foot.name}${'/'}${missile.name})`, 'Time'], rows } };
}

function studiesTable(): Block {
  return {
    table: {
      head: ['Study', 'At', 'Levels', 'Top level gives', 'Needs', 'First level costs'],
      rows: STUDIES.map((d) => [d.label, eraName(d.building, d.eras[0], KINDS[d.building].name), d.names.join(', '), d.describe(STUDY_LEVELS * d.perLevel), d.eras.map((e) => ERAS[e].name).join(', '), costText(studyCost(d, 1))]),
    },
  };
}

export function manualPages(): Page[] {
  return [
    {
      id: 'start',
      title: 'Getting started',
      blocks: [
        { p: 'Nations Through Fire is a real-time strategy game. Lead your people through the ages: gather resources, build a town, advance through the eras and raise an army. You win when the enemy has no buildings left.' },
        { p: `The game comes in two parts, picked at the top of the start menu. ${PARTS.map((p) => `${p.name} (${p.title}) runs from the ${ERAS[p.first].name} to the ${ERAS[p.last].name}.`).join(' ')} Part Two starts you with a small town, a few soldiers and fuller stores. Games saved before there were parts still climb through every era.` },
        { p: 'New to the game? Play Training from the start menu first. For a story, pick Campaign: The Long Road runs through 27 chapters in the same two parts; you can begin with either. Hollowmere and the old dynasties lead Part One, the nine powers lead Part Two. No chapter has a clock: take the time you need. Each one puts a decision before you, and later chapters remember some of them. Each chapter has its own objectives (top left during play); finish one to open the next. Your progress is kept between sessions.' },
        { p: 'In the campaign, technology follows the story. Each chapter lets you go only so far: a padlock with a chapter number on a button or in the tech tree shows what is still ahead and which chapter brings it. Finish a chapter to unlock the next buildings, units, research and eras; the enemy lives under the same limit. Skirmishes stop only at the last era of their part.' },
        { h: 'Your first minutes' },
        {
          list: [
            'Select your workers (drag a box around them) and right-click trees, berry bushes, gold or stone to gather.',
            `Workers carry up to ${CARRY_CAP} and walk back to your capital, a storehouse or the yard of their trade to drop it off.`,
            'Select your capital and train more workers (Q). More workers means a faster economy.',
            'Build houses before you run out of room: the population counter at the top turns red when you are capped.',
            `Build a lumber yard beside the trees and a quarry beside gold and stone: workers walk less and each load counts ${pct(YARD_BONUS - 1)} more.`,
            'Build a barracks and train soldiers before the enemy comes calling.',
            'When you can afford it, select your capital and advance to the next era.',
          ],
        },
        { h: 'Starting options' },
        { p: 'Pick one of four peoples on the start screen. Each plays differently: see Factions and heroes.' },
        { p: `Choose your opponent's people (or a random one) and the difficulty: ${DIFFICULTIES.map((d) => d.name).join(', ').replace(/, ([^,]*)$/, ' or $1')}. See Difficulty below.` },
        { p: `New to Nations Through Fire? Play Training from the start screen: a short guided mission that walks you through every step.` },
        { h: 'Difficulty' },
        { p: 'No level cheats: the computer gathers at the same rates as you. Higher levels simply play better: they scout your base, train units that counter your army, raid your gatherers, wait until they are stronger before attacking and pull a losing attack back home.' },
        {
          table: {
            head: ['Level', 'Workers', 'First attack', 'Between waves', 'Upgrades', 'Fight tactics'],
            rows: DIFFICULTIES.map((d) => [
              d.name,
              `up to ${d.workers.max}`,
              `about ${Math.round(d.firstAttack / SIM_HZ / 60 * 2) / 2} min`,
              `${Math.round(d.waveGap / SIM_HZ)} s`,
              d.research === 'none' ? 'none' : d.research === 'eager' ? 'eager' : 'when rich',
              tactics(d),
            ]),
          },
        },
        { p: `The Help screen pauses the game. Open it any time with ${k('help')} or the Help button at the top.` },
      ],
    },
    {
      id: 'controls',
      title: 'Controls',
      blocks: [
        { p: `Change any of this in Menu → Controls: pick a mouse style (${SCHEMES.map((x) => x.name).join(', ')}), turn edge scrolling on or off, set camera speeds and rebind keys. Your choice is saved on this computer.` },
        { h: 'Mouse (Classic style)' },
        {
          keys: [
            ['Left-click', 'Select a unit or building. Shift-click adds or removes it from the selection.'],
            ['Left-drag', 'Draw a box to select your units. Hold Shift to add to the selection.'],
            ['Double-click', 'Select every unit of that kind on screen.'],
            [`${CMD}+double-click`, 'Select every unit of that kind on the whole map.'],
            ['Right-click', 'Do the obvious thing: move, attack an enemy, gather a resource, build or repair your building, drop off resources. Red lines join your selected troops to the enemy they were told to attack.'],
            ['Right-click (building selected)', 'Set the rally point for new units, marked with a flag while the building is selected. Rally workers onto a resource and they start gathering it.'],
            ['Control + click trees', 'With catapults, trebuchets, cannon or your nation\'s war engine selected: they throw at the trees there until a gap is open. The wood is lost, so send workers when you want it.'],
            ['Right-click the minimap', 'Send the selection there. Left-click or drag the minimap to move the view.'],
            ['Mouse wheel', 'Zoom in and out toward the cursor. Shift + wheel pans sideways.'],
            ['Middle-drag', 'Grab and drag the map.'],
            ['Mac trackpad', 'Pinch to zoom; swipe sideways to pan; a two-finger click (or Control-click) is a right-click. The Trackpad style makes two-finger swipes pan in every direction.'],
          ],
        },
        { h: 'Other mouse styles' },
        { list: SCHEMES.map((x) => `${x.name}: ${x.text}`) },
        { h: 'Cursors' },
        { p: 'With units selected, the cursor shows what a right-click will do:' },
        {
          cursors: [
            ['axe', 'Chop wood from trees (with Control held and siege engines selected: knock the trees down)'],
            ['pick', 'Mine gold or stone'],
            ['basket', 'Pick berries'],
            ['sickle', 'Harvest crops on a farm'],
            ['hammer', 'Build or repair your building'],
            ['wrench', 'Send damaged machines in for repairs'],
            ['sack', 'Drop off what your workers carry'],
            ['sword', 'Attack the enemy under the cursor'],
            ['garrison', 'Garrison the building (or board the ship); a tag says how many fit and what firepower they add'],
          ],
        },
        { h: 'Groups' },
        {
          keys: [
            [`${CMD} + 1 to 9`, 'Make the selection control group 1 to 9. Its number shows over each unit.'],
            ['Shift + 1 to 9', 'Add the selection to that group.'],
            ['1 to 9', 'Select the group. Press twice quickly to centre the camera on it.'],
            [k('idleWorker'), 'Select the next idle worker and jump to it (press again for the next one). The gold button in the top bar counts them and does the same.'],
            [k('allArmy'), 'Select all your military units.'],
            ['Unit panel', 'With several kinds selected, click a kind in the panel to keep only those; Shift-click drops them.'],
            [k('formation'), `Formations, for two or more units: ${SHAPES.map((x) => x.name.toLowerCase()).join(', ')}, or none. With several arms selected you also choose the marching order: click an arm to send it to the front (one click on the cavalry gives cavalry, infantry, archers, artillery, healers). The group keeps its shape and order on the way, at the speed of its slowest unit.`],
          ],
        },
        { h: 'Keyboard' },
        {
          keys: [
            [`${k('panUp')} ${k('panLeft')} ${k('panDown')} ${k('panRight')} / arrows`, 'Pan the camera (also: push the mouse to a screen edge)'],
            [`${k('zoomIn')} / ${k('zoomOut')}`, 'Zoom in / out'],
            [[1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].map((i) => k(`slot${i}` as KeyAction)).join(' '), 'The command buttons, in order'],
            [k('shelter'), 'Garrison: send units into the nearest towers, castles or capital with room, or let everyone out'],
            [k('dig'), 'Dig in: selected foot soldiers and bowmen raise cover where they stand; press again to pack up'],
            [k('alarm'), 'Alarm (also a button on the capital): all workers run to the nearest capital, castle or tower with room. Press again for the all clear and they go back to work'],
            [k('upgrades'), 'Upgrades page at a barracks, stables, siege workshop, factory, airport or dock (press again for the next line); raises a tower or castle a level'],
            [k('attackMove'), 'Attack-move: then click the ground; units fight anything on the way'],
            [k('repair'), 'Repair: the selected damaged siege engines and vehicles drive to the nearest repair workshop'],
            [k('guard'), 'Guard: then click the ground, one of your buildings, or one of your units. Any troops can guard; they fight off attackers, return to their posts, and follow a unit that moves'],
            [k('moveBuilding'), 'Move: with one of your buildings selected, then click where it should stand'],
            [k('stop'), 'Stop'],
            [k('killUnits'), 'Kill the selected units of your own, to make room for others (also the Kill button above the commands). Press twice: the first press only asks. Nothing is refunded, and units the story needs are spared'],
            [k('cancel'), 'Cancel the last queued item (full refund)'],
            [k('strike'), 'Launch a strike from a charged silo, or aim a satellite scan from a satellite station'],
            [k('dive'), 'Submarines: dive or come to the surface'],
            [k('survey'), 'Recon drones: patrol the map on their own'],
            ['Shift + place', 'Keep placing the same building'],
            ['Esc', 'Cancel placement or targeting, or clear the selection; closes windows'],
            [k('help'), 'Open or close this manual'],
            [k('techTree'), 'Open or close the tech tree: what every building unlocks in every era'],
            [k('menu'), 'Game menu (also Esc with nothing selected): pause, save, load, help, controls'],
            ['F5 / F9', 'Quick save / quick load (the game also autosaves every few minutes)'],
          ],
        },
      ],
    },
    {
      id: 'economy',
      title: 'Economy',
      blocks: [
        { p: 'Four resources pay for everything: food, wood, gold and stone. Workers gather them and carry them to a drop-off building.' },
        {
          table: {
            head: ['Resource', 'Comes from', 'Gather rate (per worker)'],
            rows: [
              ['Food', 'Berry bushes, farms (crop tiles)', `${GATHER_RATE.food}/s`],
              ['Wood', 'Trees', `${GATHER_RATE.wood}/s`],
              ['Gold', 'Gold mines', `${GATHER_RATE.gold}/s`],
              ['Stone', 'Stone quarries', `${GATHER_RATE.stone}/s`],
            ],
          },
        },
        {
          list: [
            `A worker carries ${CARRY_CAP} at a time. Short walks to a drop-off are the key to a strong economy.`,
            'When a patch runs out, workers look for more of the same nearby. If there is none, they switch by themselves to whatever you are shortest of, within a walk and on ground you have explored.',
            'Farms turn into crop tiles once built: workers harvest them like berries. Some peoples grow more per farm.',
            `Repairing a damaged building costs wood (about ${pct(REPAIR.woodCost)} of its wood cost for a full repair) and is slower than building.`,
            `Damaged siege engines and vehicles are put right at a repair workshop (Military page, from the ${ERAS[KINDS.repairshop.minEra!].name}): right-click it with them selected, or press ${k('repair')} to use the nearest. It works on ${MEND.bays} at a time, and a full repair costs ${pct(MEND.cost)} of the price of a new one. Give the workshop a flag (select it, right-click the ground) and repaired machines drive there.`,
            'Switching a worker to a different resource drops what it was carrying.',
          ],
        },
      ],
    },
    {
      id: 'building',
      title: 'Buildings',
      blocks: [
        { p: 'Select workers and pick a building from the command panel, then left-click to place it (right-click or Esc cancels). Several workers build faster. Names change as your eras advance.' },
        { p: 'Each trade and each arm has its own building, and that building researches better ways to do its job. The market, the mint and the academy are on the Trade page of the worker\'s menu, military buildings on the Military page, towers and walls on the Defences page.' },
        buildingsTable(),
        { h: 'Market and mint' },
        { p: `The market (from the ${ERAS[KINDS.market.minEra!].name}) swaps any resource for any other. Select it, pick what you give in the top row and click what you want in the second: the button shows how much you get. The traders keep ${pct(MARKET.fee)}, less with each level of Bargaining researched there. Every swap makes what you sell cheaper and what you buy dearer; prices settle again within a few minutes. One market is enough.` },
        { p: `The mint (from the ${ERAS[KINDS.mint.minEra!].name}) strikes gold at an even pace without any workers: ${mintRate(1)} a minute at level I, ${mintRate(2)} at level II and ${mintRate(3)} at level III. Select it and press ${k('upgrades')} to raise it. You may own ${KINDS.mint.limit} at a time, so guard them: a lost mint pays nothing.` },
        { h: 'Towers and castles' },
        { p: 'With workers selected, open Defences. Guard towers come in two types: one shoots arrows and later bullets, the other throws stones, later shells, and turns into a rocket tower in the Modern Era by itself. Flak batteries are for aircraft only. Stats grow with your era. To garrison one, or your capital, select soldiers on foot and right-click it. Every two soldiers inside add a shot, and each raises its firepower: 40% in a tower or the capital, 15% in a castle. A flag with crossed swords flies over any building that holds soldiers, yours or the enemy\'s, and a badge at the foot of your own counts them.' },
        defencesTable(),
        { p: `Select a tower or castle and press ${k('upgrades')} to raise it a level; select several to raise them together. Each building pays its own way and keeps shooting while the work goes on.` },
        {
          list: [
            ...DEFENCE_LEVELS.slice(1).map((l, i) => `Level ${l.name}: ${levelBonus(i + 2)}. Opens ${i ? 'two eras' : 'one era'} after the building itself.`),
            'Higher levels of the stone and shell towers also blast a wider area. At level III the arrow tower fires two shots at once, and a castle fires six.',
          ],
        },
        { h: 'Moving a building' },
        { p: `Any finished building, tower, wall or gate can be moved for free: select it, press ${k('moveBuilding')} (Move) and click the new place (right-click or Esc cancels). It packs up and sets itself up again there, and workers sent to help make it quicker. Its level, damage, queue and rally point come along.` },
        {
          list: [
            `It takes ${MOVE.min} to ${MOVE.max} seconds by its size, and longer the further it goes. Until it stands again it cannot shoot, train or shelter anyone; soldiers inside step out.`,
            `Nothing moves while enemies are within ${MOVE_FOES} tiles of it or of the new place.`,
            'The new place must be explored, level, free and reachable by land; docks need a shore.',
            'Aircraft take off and circle until their airport is ready.',
          ],
        },
        { p: `Each building can queue up to ${MAX_QUEUE} items. Units wait if you are out of housing.` },
      ],
    },
    {
      id: 'eras',
      title: 'Eras',
      blocks: [
        { p: `Advance from your capital. It takes about ${ADVANCE_TIME} seconds and unlocks new units and buildings; everything you own gets tougher (units scale by ×${num(eraScale(1))} per era step).` },
        { p: `Your troops change with the era, on the field and at no cost: swordsmen become men-at-arms, then pikemen, then riflemen who shoot from ${num(KINDS.melee.firearm!.range)} tiles away. When the ${ERAS[KINDS.cavalry.becomes!.era].name} comes every rider becomes a tank. They keep their rank, their orders and their control group. A tank fills two places in your population, so build houses before you advance.` },
        { p: `Buildings are converted too, each to its trade in the new era: the stables turn into a Motor Pool that builds tanks and armoured cars, the siege workshop into a foundry and later a rocket works.` },
        { p: `The tech tree (${k('techTree')}, or the button at the top) shows all of this in pictures: every building, and what it unlocks in each era.` },
        erasTable(),
        { h: 'Satellites and drones' },
        { p: `From the Modern Era a ${KINDS.satstation.name} (Military page) watches a wide circle round itself and builds recon drones: unarmed, fast and far-sighted. A new drone starts to patrol on its own, new ground first, and keeps clear of the anti-air guns you have found; right-click to send it somewhere yourself, ${k('survey')} to set it patrolling again. Only anti-air weapons can hit it.` },
        { p: `The station also lines up satellite scans (${costText(SCAN.cost)}, ${SCAN.time}s each). Press ${k('strike')} and click any spot, explored or not, to see everything within ${SCAN.radius} tiles for ${SCAN.seconds} seconds. The enemy does not notice. Its own studies make drones see further, scans wider and satellites quicker.` },
        { h: 'Strikes' },
        { p: `In the final era a Strike Silo charges a strike (${costText(STRIKE.cost)}, ${STRIKE.time}s). Launch it anywhere (L): after a 3 second warning it hits everything within ${STRIKE.radius} tiles, friend and foe.` },
      ],
    },
    {
      id: 'frontier',
      title: 'Waystones and decrees',
      blocks: [
        { p: 'Skirmishes give you reasons to leave home early. Your first soldier is there to go and look.' },
        { h: 'Waystones' },
        { p: `Up to three stone circles stand between the two homes (fewer where the land would favour one side), marked as diamonds on the minimap. Keep soldiers inside a circle for about ${CLAIM_TIME} seconds, with no enemy soldiers in it, to claim it; an enemy's hold has to be broken first, which takes as long again. It stays yours after you leave, until the enemy claims it. The list at the top right shows who holds each one.` },
        { table: { head: ['Waystone', 'For its holder'], rows: WAYSTONES.map((w) => [w.name, w.text]) } },
        { h: 'Caches' },
        { p: 'Stores, strongboxes and wanderers\' camps lie hidden around the land. The first unit to reach one gets it: resources, or two soldiers who join you.' },
        { h: 'Decrees' },
        { p: 'Each time you reach a new era, proclaim one of three decrees. It lasts for the rest of the game. Cards you leave alone fold into a small button above the bottom bar: click it to choose. The enemy chooses too, and you hear what they pick.' },
        { table: { head: ['Era', 'Economy', 'Army', 'Defence'], rows: DECREES.flatMap((row, e) => (row.length ? [[ERAS[e].name, ...row.map((d) => `${d.name}: ${d.text}`)]] : [])) } },
      ],
    },
    {
      id: 'factions',
      title: 'Factions and heroes',
      blocks: [
        { p: 'Each people has economic bonuses, a unique unit (barracks, or stables for riders, from the Medieval Era), a war engine of its own (siege workshop, from the Medieval Era) and a hero (capital, from the Iron Age, one at a time). Soldiers carry the arms of their people: names, weapons and dress part ways from the Bronze Age on. Heroes are fearless and rally nearby troops.' },
        ...factionBlocks(),
      ],
    },
    {
      id: 'units',
      title: 'Units and counters',
      blocks: [
        { p: 'Base stats in the first era they appear. Each era step adds 30% HP and damage of its owner.' },
        unitsTable(),
        { h: 'Counters' },
        { p: 'Mix your army: every class beats another. Missile units deal half damage to buildings; siege engines wreck them. Only units marked anti-air (missile units, heroes, gunships, fighters, flak vehicles, towers, flak batteries and capitals) can hit aircraft.' },
        countersTable(),
        { h: 'War in the air' },
        {
          list: [
            `The airport is home to your aircraft. Each needs a bay: an airport has ${bayCount(5)} in the Industrial Era, ${bayCount(6)} in the Modern Era and ${bayCount(7)} in the Nuclear Era. Build another for a bigger air force.`,
            'Aircraft wait in their bays, ready to go. Order an attack and they take off, strike, and fly home by themselves when the target is gone. They also take off against enemies that come in sight of the airport. Nobody can shoot at them in their bay, but if the airport falls they are left without a home until another has room.',
            'Send an aircraft to a spot and it stays there on patrol until it has fought. Right-click your airport to call it back at any time.',
            'In the air, fighters and bombers never stop: they circle, and attack in pass after pass. Gunships hover.',
            'Fighters look for enemy aircraft first and hit them hardest. They hardly scratch the ground.',
            'Bombers drop their load on whatever they fly over: devastating against buildings and packed troops, helpless against anything in the sky. Escort them.',
            'Flak vehicles march with your army; flak batteries (Defences page) guard your town. Both hit aircraft far harder than any tower does.',
            'From the Modern Era, salvo trucks, rocket posts and rocket towers fire a burst of small rockets that find their own targets, on the ground or in the air, and spread over a whole group.',
            'Missile trucks and missile sites reach further than they see: send a drone or a scout ahead, or use a satellite scan. They cannot hit anything closer than 4 tiles, nor aircraft.',
            `Damaged aircraft mend by themselves within ${MEND_RANGE} tiles of your own airport once left alone for a few seconds, and twice as fast in their bay.`,
            'The airport studies heavier bombs, the flak battery studies radar.',
          ],
        },
        { h: 'War at sea' },
        {
          list: [
            `Submarines (from the ${ERAS[KINDS.submarine.minEra!].name}) travel under water, where the enemy cannot see them, and torpedo ships and docks. Firing gives one away for a few seconds. ${k('dive')} brings it to the surface: faster, sees further, but in plain sight.`,
            `Sonar finds them: a destroyer hears ${KINDS.destroyer.sonar} tiles around it, a dock ${KINDS.dock.sonar}, drones and other submarines ${KINDS.submarine.sonar}, warships ${KINDS.warship.sonar}. Satellites and lookouts see nothing below the water.`,
            'Once found, only destroyers, warships, submarines, bombers and gunships can hit a submarine under water. Destroyers do it best by far, warships poorly.',
            'An aircraft carrier is an airport at sea. Aeroplanes built on it circle it, follow it and are mended beside it, and come back after an attack. Right-click your carrier with other aeroplanes to base them there; send them anywhere else and they leave it. It has no guns: escort it. The dock can lay one down once you have an airport.',
            `Missile ships reach ${KINDS.missileship.attack!.range} tiles, further than they can see. They fire by themselves at whatever your other units have in sight, but at nothing closer than ${KINDS.missileship.minRange} tiles. They need an academy first.`,
          ],
        },
      ],
    },
    {
      id: 'veterans',
      title: 'Promotions, moves and morale',
      blocks: [
        { h: 'Promotions' },
        { p: 'Fighting units earn experience by dealing damage, killing, surviving hits and (healers) healing. One kill of an equal enemy is worth about 1.5 experience. Ranked units wear gold chevrons; a star marks the top rank.' },
        ranksTable(),
        { p: 'Defence is the share of every hit a unit shrugs off. Aim is how well siege engines, big guns and bombers lead a target on the move.' },
        { h: 'How shots fly' },
        {
          list: [
            'Every shot takes time to arrive and does its damage where it lands, even if the shooter has fallen by then.',
            'Arrows, bullets and tank shells follow their target. If it dies first, they strike an enemy standing right beside it.',
            'Stones, fire pots, great shot and bombs come down where they were aimed. Keep moving to dodge them; promoted crews are much harder to dodge.',
            'Towers aim better with each level of Ballistics from the academy.',
          ],
        },
        { h: 'Battle moves' },
        { p: `At ${RANKS[ABILITY_RANK].name} rank a unit learns a move for its class and uses it on its own. ${RANKS[RANKS.length - 1].name} units recharge it faster. The badge flares when a move fires.` },
        movesTable(),
        { h: 'Morale' },
        {
          list: [
            'Every fighting unit has morale (the blue bar in its panel). Taking hits and comrades falling nearby lower it; kills and quiet moments restore it.',
            `Below ${MORALE.waver}% a unit wavers and deals ${pct(1 - MORALE.waverDamage)} less damage.`,
            `Below ${MORALE.rout}% it routs: it runs for your capital under a white flag and ignores orders for ${MORALE.routTicks / SIM_HZ} seconds, then rallies.`,
            `Veterans lose ${pct(MORALE.rankResist)} less morale per rank. Near your hero (within ${MORALE.heroRadius} tiles) losses halve and recovery doubles.`,
            'Heroes, tanks and aircraft never rout.',
          ],
        },
        { h: 'Digging in' },
        { p: `Select foot soldiers or bowmen and press ${k('dig')} (Dig in). Each takes a tile, spends ${DIG.ticks / SIM_HZ} seconds raising cover and then holds that spot until you move it or press the key again.` },
        {
          list: [
            `Behind cover, arrows and bullets do ${pct(1 - COVER.shot)} less damage and blows ${pct(1 - COVER.hand)} less. Siege engines, bombs and fire get through nearly all of it: use them against dug-in troops.`,
            `Bowmen and gunners shoot ${DIG.missile.range} tile further and hit ${pct(DIG.missile.damage - 1)} harder. Foot soldiers strike out over the cover, and from the ${ERAS[DIG.gunEra].name} they set up a machine gun that reaches ${DIG.gun.range} tiles.`,
            'Dug-in soldiers keep their nerve better, but they chase nobody: guard their sides or have them face a gate, a ford or a Waystone.',
            `The cover changes with the ages: ${[...new Set(COVER_BY_ERA.map((c) => c.name))].join(', ')}.`,
          ],
        },
      ],
    },
    {
      id: 'upgrades',
      title: 'Upgrades',
      blocks: [
        { p: 'Select the building that trains a unit and press B (Upgrades): barracks for foot and missile soldiers, stables for cavalry, siege workshop for engines, then factory, airport and dock. Press B again to switch line. Each line has its own upgrades, three levels each, unlocked by era.' },
        linesTable(),
        statsTable(),
        { p: 'Mounted, siege, vehicle and air upgrades cost more (×1.2 to ×1.8). Range only applies to lines that shoot.' },
        { h: 'Studies' },
        { p: 'Every other building improves its own work: axes at the lumber yard, picks at the quarry, farming at the storehouse, bigger homes at a house. The academy teaches sciences that help everything you own. Select the building and press the study; each has three levels and one building studies one thing at a time.' },
        studiesTable(),
      ],
    },
    {
      id: 'tips',
      title: 'Tips',
      blocks: [
        {
          list: [
            'Never stop training workers early on; idle capitals lose games.',
            'Send your first soldier to a Waystone right away, and pick up caches on the way.',
            'Build houses ahead of time, two at once when your army grows.',
            'Keep your riders alive until the Industrial Era: each one turns into a tank.',
            'Keep your hero near the front line: nearby troops hold their nerve much longer.',
            'Pull badly hurt veterans back to a healer. A Storied unit is worth several recruits.',
            'Use attack-move (F) for armies so they fight on the way instead of walking past enemies.',
            'Spearmen-type infantry stop cavalry; cavalry runs down archers; archers shred infantry.',
            'Bring siege engines to break buildings; they are weak up close, so have infantry guard them (select the infantry, press Guard, click the engine).',
            'Forest in the way? Select a catapult or trebuchet, hold Control and click the trees to break a road through.',
            'Repair damaged buildings with workers (right-click with the hammer cursor).',
            'Strikes hit your own units too. Pull back before launching near the front.',
          ],
        },
      ],
    },
  ];
}

/** Plain text of a page, for search. */
export function pageText(p: Page): string {
  const parts: string[] = [p.title];
  for (const b of p.blocks) {
    if ('h' in b) parts.push(b.h);
    else if ('p' in b) parts.push(b.p);
    else if ('list' in b) parts.push(...b.list);
    else if ('keys' in b) for (const [k, v] of b.keys) parts.push(k, v);
    else if ('cursors' in b) for (const [, v] of b.cursors) parts.push(v);
    else if ('table' in b) parts.push(...b.table.head, ...b.table.rows.flat());
  }
  return parts.join('\n');
}

export { ROLE_NAME };
