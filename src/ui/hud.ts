import type { CommandQueue } from '../engine/commands';
import { bayCount } from '../entities/airport';
import { airportOf, basedAt } from '../systems/airport';
import { ResourceKind, Terrain, idx, inBounds } from '../engine/map';
import { SURFACE_SIGHT, garrisonOf, populationOf, scanRadius, sightOf, type EntityId, type GameState, type ResourceName, type Resources } from '../engine/state';
import { hiddenFrom, sonarOf } from '../engine/depth';
import { canAfford, limitReached } from '../engine/world';
import { MARKET, TRADE_GOODS, mintRate } from '../entities/trade';
import { isMarket, marketFee, mintIncome, tradeYield } from '../systems/trade';
import { alarmWorkers, calledIn, shelterRoom } from '../systems/alarm';
import { canShelter } from '../systems/commands';
import { spreadGarrison } from './garrison';
import { canDigIn } from '../systems/digin';
import { COVER, coverOf, gunsWhenDug } from '../entities/digin';
import { digIcon } from '../render/digin';
import { DEFENCE_LEVELS, MAX_DEFENCE_LEVEL, describeLevel, isStronghold } from '../entities/defences';
import { garrisonBoost } from '../systems/combat';
import { ERAS } from '../entities/eras';
import { KINDS, SCAN, isUnitItem, kindDef, unlocked, type EntityKind, type ProductionItem } from '../entities/types';
import { STUDY_LEVELS, isStudy, studiesAt, studyAdd, studyLevel, studyMul, studyOf, type StudyItem } from '../entities/studies';
import { YARD_BONUS } from '../engine/resources';
import { ABILITIES, ABILITY_BY_ROLE, ABILITY_RANK, MORALE, fearless, moraleState, MAX_RANK, RANKS, type RankDef, STATS, TECH_LEVELS, isResearch, linesAt, parseTech, type ResearchItem } from '../entities/upgrades';
import { abilityOf, armourFor, cooldownTicks, damageFor, dugGun, dugIn, levelOf, maxHpFor, rangeFor, speedFor, techLevel, unitEra } from '../engine/stats';
import { diveIcon, formationIcon, goodsIcon, moveIcon, studyIcon } from '../render/studyIcons';
import { bellIcon, techIcon } from '../render/rank';
import { displayName, factionOf } from '../entities/factions';
import { lastEra } from '../entities/parts';
import { itemLock, kindLock, lockText } from '../systems/unlocks';
import type { ChapterDef } from '../entities/campaign';
import { lockBadge } from './lockBadge';
import { blockReason, costOf, frontTime, itemCost, itemTime, researchLevel } from '../systems/production';
import { portrait, showUnit } from './portrait';
import { ICONS } from './icons';
import { idleWorkers, workerJob } from './workers';
import { guardLine } from './guard';
import { canPutDown } from '../systems/putDown';
import { KillConfirm } from './killConfirm';
import { moveBlock } from '../systems/relocate';
import { canGuard } from '../systems/guard';
import { storyName, storyPlaces } from '../systems/mission';
import { MEND, canMend, isRepairShop, mendState, mendingAt } from '../systems/mend';
import { modalOpen } from './modal';
import { isTyping } from './input';
import { keyLabel, isKey, keyOf, saveSettings, settings, slotKey, type Settings } from './settings';
import { formable, reform } from './drill';
import { ARMS, SHAPES, toFront } from '../entities/formations';
import { armOfUnit } from '../systems/march';
import type { Minimap } from './minimap';
import type { Placement } from './placement';

const TERRAIN_NAME: Record<number, string> = {
  [Terrain.Grass]: 'Grassland',
  [Terrain.Water]: 'Water (impassable)',
  [Terrain.Shore]: 'Shoreline',
  [Terrain.Ford]: 'Ford (slow crossing)',
  [Terrain.Bridge]: 'Bridge',
  [Terrain.Cliff]: 'Cliff (impassable)',
};
/** Train/queue hotkeys by button position (avoids the WASD camera keys and F/H/X/L). */
// Bindings live in settings.ts (Controls screen); slotKey(i) is the i-th button's key.
const BUILDS: [EntityKind, number, string][] = [
  ['house', 0, '+5 population'],
  ['storehouse', 1, 'drop-off for every resource; researches farming and baskets'],
  ['farm', 3, 'becomes crop tiles to harvest for food'],
  ['lumberyard', 4, 'drop-off for wood, worth 10% more here; researches axes and timber carts'],
  ['quarry', 5, 'drop-off for stone and gold, worth 10% more here; researches picks, mining and ore carts'],
  ['barracks', 2, 'trains and upgrades foot and missile soldiers'],
  ['dock', 10, 'on the shore: fishing boats, warships and transports, later submarines, destroyers, aircraft carriers and missile ships; hears submarines nearby; drop-off for food'],
];
/** The Trade page: what turns goods, coins and books into an advantage. */
const TRADE: [EntityKind, number, string][] = [
  ['market', 0, 'swaps any resource for any other, at prices that move as you trade; researches bargaining'],
  ['mint', 1, `strikes gold all by itself, ${mintRate(1)} a minute, ${mintRate(2)} and ${mintRate(3)} once raised to level II and III; at most ${KINDS.mint.limit}`],
  ['academy', 6, 'researches sciences: masonry, engineering, ballistics, medicine, logistics, scholarship'],
];
const TRADE_SLOT = 6;
/** The Military page: one building for each arm. */
const MILITARY: [EntityKind, number, string][] = [
  ['barracks', 2, 'trains and upgrades foot and missile soldiers'],
  ['stable', 0, 'trains and upgrades cavalry'],
  ['workshop', 1, 'builds and upgrades siege weapons'],
  ['repairshop', 7, `repairs damaged siege engines and vehicles, ${MEND.bays} at a time, for part of their price; send them with a right-click`],
  ['factory', 3, 'builds and upgrades armoured vehicles, flak vehicles that shoot down aircraft, rocket launchers and long-range missile trucks'],
  ['airfield', 4, 'fighters to rule the sky, bombers to wreck towns, gunships for the front. A bay for each: 4 aircraft, 6 in the Modern Era, 8 in the Nuclear Era. They come back to land after an attack and are mended'],
  ['silo', 5, 'charges and launches area strikes'],
  ['satstation', 6, 'flies recon drones and scans any spot on the map from orbit'],
];
/** What the ships of the modern fleet are for. */
const SHIP_BLURB: Partial<Record<EntityKind, string>> = {
  submarine: 'Travels unseen under water and torpedoes ships and docks. Destroyers, warships, docks and drones can find it; firing gives it away',
  destroyer: 'Fast escort: hears submarines from afar and sinks them with depth charges; also shoots at aircraft',
  carrier: 'A floating airport: builds fighters and bombers that circle it, follow it and mend beside it. Unarmed: give it an escort',
  missileship: 'Homing missiles with the longest reach of all, but needs others to see the target. Helpless up close',
};
const MILITARY_SLOT = 11;
/** The Defences page of the worker's build menu. Walls and gates keep their keys on the main page too. */
const DEFENCES: [EntityKind, number, string][] = [
  ['tower', 7, 'arrows, and bullets in later eras: steady fire at anyone in reach, sees far, hits aircraft; shelters 5'],
  ['bombard', 1, 'throws stones, and shells in later eras: one heavy blast with a long reach, smashes groups, siege, vehicles and ships; cannot hit aircraft or anything right beside it'],
  ['flak', 4, 'shoots only at aircraft: long reach, bursts that hurt whole formations; research radar here for more reach'],
  ['rockettower', 1, 'takes over from the stone and shell towers: turns by itself to follow aircraft and ground troops, each salvo spread over several of them; shelters 5'],
  ['rocketpost', 5, 'a launcher on the ground: the same self-guided salvos as the rocket tower, cheaper but lower and weaker'],
  ['missilesite', 10, 'one heavy missile with the longest reach of all, at anything on the ground your side can see; useless up close and against aircraft'],
  ['castle', 3, 'the strongest building: a volley at several enemies at once, shelters 15, houses 10, trains elite troops'],
  ['wall', 8, 'click the start, then the end of a line; blocks enemies'],
  ['gate', 9, 'a door in your wall: lets your own units through'],
];
const DEFENCES_SLOT = 7;
const RES_NAME: Record<number, [string, string]> = {
  [ResourceKind.Tree]: ['Forest', 'Wood'],
  [ResourceKind.Berries]: ['Berry Bush', 'Food'],
  [ResourceKind.Gold]: ['Gold Mine', 'Gold'],
  [ResourceKind.Stone]: ['Stone Quarry', 'Stone'],
  [ResourceKind.Crop]: ['Farm Field', 'Food'],
  [ResourceKind.Fish]: ['Fish Shoal', 'Food'],
};
const resName = (r: number): [string, string] => RES_NAME[r] ?? ['Resource', 'Resources'];

interface Action {
  key: string;
  /** What the button does (item or kind), for the training mission's highlights. */
  tag?: string;
  label: string;
  cost?: Partial<Resources>;
  hint: string;
  enabled: boolean;
  /** Works from its key only: no button (walls and gates on the main build page). */
  hidden?: boolean;
  /** The campaign chapter that opens it, while the story holds it back. */
  lock?: ChapterDef | null;
  icon?: HTMLCanvasElement;
  /** A unit whose still replaces the drawn icon once it is taken. */
  unit?: { kind: EntityKind; era: number; faction: string; color: string };
  /** Something is switched on: draw the button highlighted. */
  lit?: boolean;
  run: () => void;
}

function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls?: string, text?: string): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text !== undefined) e.textContent = text;
  return e;
}

const ROMAN = ['', 'I', 'II', 'III', 'IV'];

const portraitCache = new Map<string, string>();
function portraitUrl(kind: EntityKind, era: number, faction: string, color: string): string {
  const key = `${kind}|${era}|${faction}|${color}`;
  let url = portraitCache.get(key);
  if (!url) {
    url = portrait(kind, era, faction, color, 30).toDataURL();
    portraitCache.set(key, url);
  }
  return url;
}

function costText(c: Partial<Resources>): string {
  return (['food', 'wood', 'gold', 'stone'] as const)
    .filter((k) => c[k])
    .map((k) => `${c[k]} ${k}`)
    .join(', ');
}

/** Compact cost for buttons, e.g. "250w 150g". */
function shortCost(c: Partial<Resources>): string {
  return (['food', 'wood', 'gold', 'stone'] as const)
    .filter((k) => c[k])
    .map((k) => `${c[k]}${k[0]}`)
    .join(' ');
}

/**
 * Retro HUD overlay (DOM). Reads game state for display; player actions
 * become Commands. Hotkeys: the letter in [brackets] on each button.
 */
export class Hud {
  private res: Record<'wood' | 'food' | 'gold' | 'stone' | 'pop', HTMLSpanElement> = {} as never;
  private idle = el('button', 'idle-btn');
  private lastIdle = -1;
  private era = el('div', 'era-label');
  private clock = el('div', 'clock');
  private actions = el('div', 'actions');
  private actionsTitle = el('div', 'panel-title', 'Commands');
  private status = el('div', 'status');
  private banner = el('div', 'banner');
  private feed = el('div', 'feed');
  private lastFeedKey = '';
  private lastStatusKey = '';
  private lastActionKey = '';
  private current: Action[] = [];
  /** The alarm button of the player's capital, null without one. */
  private alarm: Action | null = null;
  /** Kill button in the corner of the command panel: always there, never in the way of the twelve command buttons. */
  private killBtn = el('button', 'kill-btn');
  private kill: Action | null = null;
  private killConfirm = new KillConfirm();
  private lastPl = { era: 0, faction: '' };
  /** Armory page for the selected military building: index into its lines, -1 = training page. */
  private armory = -1;
  private armoryFor = 0;
  private readonly bells = [bellIcon(false), bellIcon(true)];
  /** Page of the worker's build menu. */
  private page: 'main' | 'trade' | 'military' | 'defences' | 'formation' = 'main';
  /** Market: what the player is selling, and how much at a time. */
  private give: ResourceName = 'wood';
  private amount = MARKET.lot;
  /** Starts attack-move targeting (wired by main). */
  onAttackMove: (() => void) | null = null;
  /** Starts guard targeting (wired by main). */
  onGuard: (() => void) | null = null;
  /** Unit panel filter: keep only (or with remove, drop) one kind from the selection. */
  onFilter: ((kind: string, remove: boolean) => void) | null = null;
  /** Selects the next idle worker and jumps to it. */
  onIdle: (() => void) | null = null;
  onHelp: (() => void) | null = null;
  onTechTree: (() => void) | null = null;
  onMenu: (() => void) | null = null;
  /** Starts strike targeting for the selected silo (wired by main). */
  onStrike: (() => void) | null = null;
  /** Starts aiming a satellite scan (wired by main). */
  onScan: (() => void) | null = null;

  constructor(
    root: HTMLElement,
    private player: number,
    minimap: Minimap,
    private cmds: CommandQueue,
    private placement: Placement,
  ) {
    const top = el('div', 'hud-top');
    const resWrap = el('div', 'res-wrap');
    (['wood', 'food', 'gold', 'stone', 'pop'] as const).forEach((k) => {
      const item = el('div', 'res');
      item.title = k === 'pop' ? 'Population (current / max)' : k[0].toUpperCase() + k.slice(1);
      const img = el('img');
      img.src = ICONS[k];
      img.alt = '';
      const v = el('span');
      item.append(img, v);
      resWrap.append(item);
      this.res[k] = v;
    });
    this.idle.dataset.tag = 'idle';
    this.idle.addEventListener('click', () => {
      this.idle.blur(); // keys belong to the game, not to this button
      this.onIdle?.();
    });
    resWrap.append(this.idle);
    const title = el('div', 'game-title', 'NATIONS THROUGH FIRE');
    const help = el('button', 'top-btn', 'Help');
    help.title = `User manual (${keyLabel(keyOf('help'))})`;
    help.dataset.tag = 'help';
    help.addEventListener('click', () => this.onHelp?.());
    const tree = el('button', 'top-btn', 'Tech tree');
    tree.title = `What every building unlocks in every era (${keyLabel(keyOf('techTree'))})`;
    tree.dataset.tag = 'techTree';
    tree.addEventListener('click', () => {
      tree.blur();
      this.onTechTree?.();
    });
    const menu = el('button', 'top-btn', 'Menu');
    menu.title = `Pause, controls and options (${keyLabel(keyOf('menu'))})`;
    menu.dataset.tag = 'menu';
    menu.addEventListener('click', () => this.onMenu?.());
    top.append(resWrap, this.era, title, this.clock, tree, help, menu);

    const bottom = el('div', 'hud-bottom');
    const left = el('div', 'panel panel-actions');
    this.killBtn.dataset.tag = 'killUnits';
    this.killBtn.addEventListener('click', () => this.kill?.enabled && this.kill.run());
    left.append(this.actionsTitle, this.killBtn, this.actions);
    const center = el('div', 'panel panel-status');
    center.append(this.status);
    const right = el('div', 'panel panel-minimap');
    const frame = el('div', 'minimap-frame');
    frame.append(minimap.canvas);
    right.append(frame);
    bottom.append(left, center, right);

    root.append(top, bottom, this.banner, this.feed);

    window.addEventListener('keydown', (e) => {
      if (e.metaKey || e.ctrlKey || e.altKey || e.repeat || modalOpen() || isTyping(e)) return;
      // The alarm can be rung from anywhere, not only with the capital selected.
      const a = this.current.find((x) => x.key === e.key.toLowerCase()) ?? (isKey(e, 'alarm') ? this.alarm : isKey(e, 'killUnits') ? this.kill : null);
      if (a && a.enabled) {
        e.preventDefault();
        a.run();
      }
    });
  }

  showBanner(text: string): void {
    this.banner.textContent = text;
    this.banner.classList.add('show');
  }

  update(s: GameState, selected: EntityId[], hover: { x: number; y: number } | null): void {
    const p = s.players[this.player];
    for (const k of ['wood', 'food', 'gold', 'stone'] as const) this.res[k].textContent = String(Math.floor(p.resources[k]));
    const pop = populationOf(s, this.player);
    const coins = mintIncome(s, this.player);
    this.res.gold.parentElement!.title = coins ? `Gold (+${coins} a minute from your mints)` : 'Gold';
    this.res.pop.textContent = `${pop.current} / ${pop.max}`;
    this.res.pop.parentElement!.classList.toggle('capped', pop.current >= pop.max);
    const idle = idleWorkers(s, this.player).length;
    if (idle !== this.lastIdle) {
      this.lastIdle = idle;
      this.idle.textContent = `${idle} idle`;
      this.idle.classList.toggle('show', idle > 0);
    }
    this.idle.title = `Workers with nothing to do: click to jump to the next one (${keyLabel(keyOf('idleWorker'))})`;
    this.era.textContent = ERAS[p.era].name;
    const secs = Math.floor(s.tick / 20);
    this.clock.textContent = `${String(Math.floor(secs / 60)).padStart(2, '0')}:${String(secs % 60).padStart(2, '0')}`;

    this.updateFeed(s);
    const sel = selected.filter((id) => s.c.kind[id] !== undefined);
    this.alarm = this.alarmAction(s);
    this.kill = this.killAction(s, sel);
    this.showKill();
    const actions = this.buildActions(s, sel);
    const shown = actions.filter((a) => !a.hidden);
    const actionKey = shown.map((a) => `${a.label}:${a.key}:${a.enabled}`).join('|') + `|${this.placement.kind}|${this.placement.moving}`;
    this.current = actions;
    if (actionKey !== this.lastActionKey) {
      this.lastActionKey = actionKey;
      this.renderActions(shown);
    }
    const statusKey = sel.length
      ? `sel:${this.placement.note}:${sel.join(',')}:${sel.map((id) => `${s.c.health[id]}|${s.c.construction[id]}|${KINDS[s.c.kind[id]].garrison ? garrisonOf(s, id).length : ''}|${workerJob(s, id)}|${sel.length === 1 ? guardLine(s, id) : ''}|${s.c.survey[id] ? 1 : 0}|${s.c.fell[id] ? 1 : 0}|${mendState(s, id)}|${s.c.kind[id] === 'repairshop' ? this.mendLine(s, id) : ''}|${s.c.sub[id] ? `${s.c.sub[id].up}${s.players.map((q) => hiddenFrom(s, id, q.id))}` : ''}|${KINDS[s.c.kind[id]].deck ? s.entities.filter((o) => s.c.base[o] === id).length : s.c.kind[id] === 'airfield' ? basedAt(s, id).map((o) => s.c.berth[o]?.phase) : `${s.c.base[id]}${s.c.berth[id]?.phase}`}|${s.c.production[id]?.queue.join()}|${s.c.production[id]?.ready}|${s.c.vet[id]?.rank}|${Math.ceil((s.c.vet[id]?.cd ?? 0) / 20)}|${s.c.vet[id]?.active}|${Math.round((s.c.vet[id]?.morale ?? 0) / 5)}|${s.c.vet[id]?.rout ? 1 : 0}|${s.c.dug[id] === undefined ? 0 : dugIn(s, id) ? 2 : 1}|${Math.floor((s.c.production[id]?.progress ?? 0) * 4)}`).join(',')}:${p.era}:${JSON.stringify(p.tech)}`
      : `hover:${hover?.x},${hover?.y}`;
    if (statusKey !== this.lastStatusKey) {
      this.lastStatusKey = statusKey;
      this.renderStatus(s, sel, hover);
      // Nothing selected: no big empty box over the map, just the line of text.
      this.status.parentElement!.classList.toggle('bare', !sel.length);
    }
  }

  /** Alarm at the capital: workers run to the nearest shelter; pressed again, they go back to work. */
  private alarmAction(s: GameState): Action | null {
    const capital = s.entities.find((id) => s.c.owner[id] === this.player && s.c.kind[id] === 'capital' && s.c.construction[id] === undefined);
    if (capital === undefined) return null;
    const called = calledIn(s, this.player).length;
    const ring = (on: boolean) => () => this.cmds.push({ type: 'alarm', player: this.player, ids: [capital], on });
    if (called)
      return { key: keyOf('alarm'), tag: 'alarm', label: `All clear (${called})`, hint: 'The danger has passed: sheltering workers come out and go back to the jobs they left', enabled: true, lit: true, icon: this.bells[1], run: ring(false) };
    const room = [...shelterRoom(s, this.player).values()].reduce((n, r) => n + Math.max(0, r), 0);
    const out = alarmWorkers(s, this.player).length;
    const why = !out ? ' (no workers outside)' : !room ? ' (no room left: build towers)' : '';
    return { key: keyOf('alarm'), tag: 'alarm', label: 'Alarm', hint: `Sound the alarm: workers run to the nearest capital, castle or tower with room. ${room >= out ? 'There is room for everyone' : `Room for ${room} of ${out}`}${why}`, enabled: !why, icon: this.bells[0], run: ring(true) };
  }

  /** Kill the selected units: the first press asks, the second does it. */
  private killAction(s: GameState, sel: EntityId[]): Action | null {
    const units = sel.filter((id) => s.c.owner[id] === this.player && !KINDS[s.c.kind[id]].isBuilding);
    if (!units.length) return null;
    const ids = units.filter((id) => canPutDown(s, id, this.player));
    const sure = this.killConfirm.asked(ids, performance.now());
    const n = ids.length > 1 ? ` ${ids.length}` : '';
    const spared = units.length - ids.length;
    return {
      key: keyOf('killUnits'),
      tag: 'killUnits',
      label: sure ? `Sure? Kill${n}` : `Kill${n}`,
      hint: !ids.length ? 'The story needs this one alive'
        : `Kill the selected unit${n ? 's' : ''} to make room for others (nothing is refunded). Press twice: the first press only asks${spared ? `. ${spared} the story needs will be spared` : ''}`,
      enabled: ids.length > 0,
      lit: sure,
      run: () => {
        if (this.killConfirm.press(ids, performance.now())) this.cmds.push({ type: 'putDown', player: this.player, ids });
      },
    };
  }

  private showKill(): void {
    const a = this.kill;
    const text = a ? `${a.label} · ${keyLabel(a.key)}` : '';
    const b = this.killBtn;
    b.classList.toggle('show', !!a);
    if (!a) return;
    if (b.textContent !== text) b.textContent = text;
    if (b.title !== a.hint) b.title = a.hint;
    b.disabled = !a.enabled;
    b.classList.toggle('sure', !!a.lit);
  }

  private buildActions(s: GameState, sel: EntityId[]): Action[] {
    this.actionsTitle.textContent = 'Commands';
    const own = sel.filter((id) => s.c.owner[id] === this.player);
    if (!own.length) return [];
    const pl = s.players[this.player];
    this.lastPl = pl;
    const first = own[0];
    const kind = s.c.kind[first];
    const out: Action[] = [];
    const train = (b: EntityId, item: ProductionItem, key: string): Action => {
      if (isResearch(item)) return this.research(s, b, item, key);
      if (item === 'fortify') return this.fortify(s, own.filter((id) => KINDS[s.c.kind[id]].trains?.includes('fortify')));
      const next = pl.era < lastEra(s) ? ERAS[pl.era + 1] : undefined;
      const cost = item === 'advance' && !next ? {} : itemCost(s, b, item) ?? {};
      const reason = blockReason(s, b, item);
      const label =
        item === 'advance' ? (next ? next.name : 'Final era')
        : item === 'strike' ? 'Charge strike'
        : item === 'scan' ? 'Line up satellite'
        : displayName(item, unitEra(pl, item), pl.faction);
      let blurb = '';
      if (item === 'unique') blurb = ` · ${factionOf(pl.faction).uniqueBlurb}`;
      else if (item === 'signature') blurb = ` · ${factionOf(pl.faction).engineBlurb}`;
      else if (item === 'hero') blurb = ` · ${factionOf(pl.faction).heroBlurb} One at a time.`;
      else if (item === 'strike') blurb = ' · Charges one strike; launch it at any spot on the map';
      else if (item === 'scan') blurb = ` · Readies one scan: see everything within ${scanRadius(s, this.player)} tiles of any spot for ${SCAN.seconds}s`;
      else if (item === 'drone') blurb = ' · Unarmed, fast, sees far. Patrols on its own; only anti-air weapons can hit it';
      else if (SHIP_BLURB[item as EntityKind]) blurb = ` · ${SHIP_BLURB[item as EntityKind]}`;
      else if (item === 'healer') blurb = ' · Heals nearby wounded units';
      else if (item === 'advance' && next) blurb = ` · Every unit and building you own moves into the new era at no extra cost${KINDS.cavalry.becomes!.era === pl.era + 1 ? '; your riders become tanks and your stables a Motor Pool' : ''}`;
      return {
        key,
        tag: item,
        label,
        cost,
        hint: `${item === 'advance' ? `Advance to the ${label}` : item === 'strike' || item === 'scan' ? label : `${KINDS[item].flying || KINDS[item].naval ? 'Build' : 'Train'} ${label}`}: ${costText(cost) || 'free'} · ${Math.round(itemTime(item, pl.faction))}s${blurb}${reason ? ` (${reason})` : ''}`,
        enabled: !reason,
        lock: itemLock(s, b, item),
        icon: item === 'advance' ? (next ? portrait('capital', pl.era + 1, pl.faction, pl.color, 30) : undefined) : item === 'strike' ? portrait('silo', pl.era, pl.faction, pl.color, 30) : item === 'scan' ? portrait('satstation', pl.era, pl.faction, pl.color, 30) : portrait(item, unitEra(pl, item), pl.faction, pl.color, 30),
        unit: item === 'advance' || item === 'strike' || item === 'scan' ? undefined : { kind: item, era: unitEra(pl, item), faction: pl.faction, color: pl.color },
        run: () => this.cmds.push({ type: 'train', player: this.player, ids: [b], item }),
      };
    };
    if (s.c.construction[first] !== undefined) return [];
    const def = kindDef(kind, pl.faction);
    const lines = linesAt(kind).filter((l) => pl.era >= l.minEra);
    if (first !== this.armoryFor) {
      this.armoryFor = first;
      this.armory = -1;
      this.page = 'main';
    }
    if (this.armory >= lines.length) this.armory = -1;
    if (this.armory >= 0 && own.length === 1) {
      // Armory page: stat upgrades for one unit line.
      const line = lines[this.armory];
      this.actionsTitle.textContent = `Upgrades · ${line.name} line`;
      const items: ResearchItem[] = line.stats.map((st): ResearchItem => `${line.id}.${st}`);
      items.forEach((it, i) => out.push(train(first, it, slotKey(i))));
      const nextLine = lines[this.armory + 1];
      out.push({
        key: keyOf('upgrades'),
        tag: 'upgrades',
        label: nextLine ? `${nextLine.name} ▸` : 'Training',
        hint: nextLine ? `Show ${nextLine.name} line upgrades` : 'Back to training',
        enabled: true,
        run: () => {
          this.armory = nextLine ? this.armory + 1 : -1;
          this.lastActionKey = '';
        },
      });
      return out;
    }
    if (kind === 'market' && own.every((id) => isMarket(s, id, this.player))) out.push(...this.tradeActions(s, first));
    if (def.trains) {
      def.trains
        .filter((item) => !isUnitItem(item) || unlocked(item, Math.min(lastEra(s), pl.era + 1)))
        .forEach((item, i) => out.push(train(first, item, slotKey(i))));
      // Studies of this building's trade follow what it trains.
      const base = out.length;
      if (own.every((id) => s.c.kind[id] === kind))
        studiesAt(kind).forEach((d, i) => out.push(train(own.find((id) => !s.c.production[id]?.queue.length) ?? first, `study.${d.id}` as StudyItem, slotKey(base + i))));
      if (kind === 'silo') {
        const ready = s.c.production[first]?.ready ?? 0;
        out.push({
          key: keyOf('strike'), tag: 'strike', label: `Launch strike (${ready})`, hint: 'Pick a target anywhere on the map. Impact after a 3 second warning.', enabled: ready > 0,
          run: () => this.onStrike?.(),
        });
      }
      if (kind === 'satstation') {
        const ready = own.reduce((n, id) => n + (s.c.production[id]?.ready ?? 0), 0);
        out.push({
          key: keyOf('strike'), tag: 'scanNow', label: `Scan (${ready})`, enabled: ready > 0, icon: studyIcon('constellation', 0),
          hint: ready ? `Click any spot on the map, explored or not, to see everything within ${scanRadius(s, this.player)} tiles for ${SCAN.seconds}s` : 'No scan ready: line up a satellite first',
          run: () => this.onScan?.(),
        });
      }
      if (lines.length && own.length === 1) {
        out.push({
          key: keyOf('upgrades'),
          tag: 'upgrades',
          label: 'Upgrades',
          hint: `Research attack, armour, vitality and range for ${lines.map((l) => l.name).join(', ')} units`,
          enabled: true,
          icon: techIcon('upgrades', 0),
          run: () => {
            this.armory = 0;
            this.lastActionKey = '';
          },
        });
      }
      if (s.c.production[first]?.queue.length)
        out.push({ key: keyOf('cancel'), tag: 'cancel', label: 'Cancel last', hint: 'Cancel the last queued item (full refund)', enabled: true, run: () => this.cmds.push({ type: 'cancel', player: this.player, ids: [first] }) });
    }
    if (kind === 'capital' && this.alarm) out.push(this.alarm);
    if (this.page === 'formation') {
      if (formable(s, own).length > 1) return this.formationActions(s, own);
      this.page = 'main';
    }
    if (own.some((id) => s.c.kind[id] === 'worker')) {
      const add = ([k, slot, what]: [EntityKind, number, string], hidden = false) => {
        if (!unlocked(k, pl.era)) return;
        const name = displayName(k, pl.era, pl.faction);
        const cost = costOf(k, pl.faction);
        const lock = kindLock(s, k);
        const full = limitReached(s, this.player, k);
        out.push({
          key: slotKey(slot),
          tag: k,
          label: name,
          cost,
          hint: `Build ${name}: ${costText(cost)} · ${what}${lock ? ` (${lockText(lock)})` : full ? ` (you have ${KINDS[k].limit}, the most allowed)` : ''}`,
          enabled: !lock && !full && canAfford(pl.resources, cost),
          lock,
          icon: portrait(k, pl.era, pl.faction, pl.color, 30),
          run: () => this.placement.start(k),
          hidden,
        });
      };
      if (this.page !== 'main') {
        this.actionsTitle.textContent = { trade: 'Trade and learning', military: 'Military', defences: 'Defences' }[this.page];
        for (const d of { trade: TRADE, military: MILITARY, defences: DEFENCES }[this.page]) add(d);
        out.push({ key: keyOf('upgrades'), tag: 'back', label: '◂ Back', hint: 'Back to the other buildings', enabled: true, run: () => this.openPage('main') });
        return out;
      }
      for (const d of BUILDS) add(d);
      if (unlocked('market', pl.era))
        out.push({
          key: slotKey(TRADE_SLOT),
          tag: 'trade',
          label: 'Trade ▸',
          hint: `Trade and learning: ${TRADE.filter(([k]) => unlocked(k, pl.era)).map(([k]) => displayName(k, pl.era, pl.faction)).join(', ')}`,
          enabled: true,
          icon: portrait('market', pl.era, pl.faction, pl.color, 30),
          run: () => this.openPage('trade'),
        });
      if (unlocked('stable', pl.era))
        out.push({
          key: slotKey(MILITARY_SLOT),
          tag: 'military',
          label: 'Military ▸',
          hint: `One building for each arm: ${MILITARY.filter(([k]) => unlocked(k, pl.era)).map(([k]) => displayName(k, pl.era, pl.faction)).join(', ')}`,
          enabled: true,
          icon: portrait('stable', pl.era, pl.faction, pl.color, 30),
          run: () => this.openPage('military'),
        });
      const lead = DEFENCES.find(([k]) => unlocked(k, pl.era))![0];
      out.push({
        key: slotKey(DEFENCES_SLOT),
        tag: 'defences',
        label: 'Defences ▸',
        hint: `Towers, walls${unlocked('castle', pl.era) ? ', gates and castles' : ' and gates'}`,
        enabled: true,
        icon: portrait(lead, pl.era, pl.faction, pl.color, 30),
        run: () => this.openPage('defences'),
      });
      for (const d of DEFENCES) if (d[0] === 'wall' || d[0] === 'gate') add(d, true);
    }
    // Shelter: let everyone out of a building, or send units into the nearest one with room.
    const holding = own.filter((id) => KINDS[s.c.kind[id]].garrison && garrisonOf(s, id).length);
    if (holding.length)
      out.push({ key: keyOf('shelter'), tag: 'ungarrison', label: `${holding.some((id) => !KINDS[s.c.kind[id]].isBuilding) ? 'Unload' : 'Let out'} (${holding.reduce((n, id) => n + garrisonOf(s, id).length, 0)})`, hint: 'Everyone inside comes out (a transport lands its passengers on the shore beside it)', enabled: true, run: () => this.cmds.push({ type: 'ungarrison', player: this.player, ids: holding }) });
    if (own.length === 1 && KINDS[kind].isBuilding) {
      const why = moveBlock(s, first);
      const on = this.placement.moving === first;
      out.push({
        key: keyOf('moveBuilding'), tag: 'moveBuilding', label: on ? 'Pick a place' : 'Move', enabled: on || !why, lit: on, icon: moveIcon(),
        hint: `Then click where it should stand. Free: it packs up and sets itself up there, out of action until it is done (workers sent to help make it quicker). Level, damage and queue come along; anyone inside comes out${why && !on ? ` (${why})` : ''}`,
        run: () => (on ? this.placement.stop() : this.placement.startMove(first)),
      });
    }
    const shelterers = own.filter((id) => canShelter(s, id));
    if (shelterers.length && !KINDS[kind].isBuilding) {
      const spots = s.entities.filter((b) => s.c.owner[b] === this.player && KINDS[s.c.kind[b]].isBuilding && (KINDS[s.c.kind[b]].garrison ?? 0) > 0 && s.c.construction[b] === undefined);
      out.push({
        key: keyOf('shelter'),
        tag: 'shelter',
        label: 'Garrison',
        hint: 'Go inside the nearest towers, castles or capital with room (or right-click one to pick it). Units inside mend and add firepower.',
        enabled: spots.length > 0,
        run: () => {
          for (const [b, ids] of spreadGarrison(s, this.player, shelterers, spots)) this.cmds.push({ type: 'garrison', player: this.player, ids, target: b });
        },
      });
    }
    const diggers = own.filter((id) => canDigIn(s, id));
    if (diggers.length) {
      const up = diggers.every((id) => s.c.dug[id] !== undefined);
      const cover = coverOf(unitEra(pl, s.c.kind[diggers[0]])).name;
      const gun = diggers.some((id) => gunsWhenDug(s.c.kind[id], unitEra(pl, s.c.kind[id])));
      out.push({
        key: keyOf('dig'), tag: 'dig', label: up ? 'Pack up' : 'Dig in', enabled: true, lit: up, icon: digIcon(),
        hint: up ? 'Leave the cover (any move order does the same)'
          : `Take cover behind ${cover} and hold the spot: arrows and bullets do ${Math.round((1 - COVER.shot) * 100)}% less, blows ${Math.round((1 - COVER.hand) * 100)}% less, and they hit harder and reach further${gun ? '; foot soldiers set up a machine gun' : ''}. Siege, bombs and fire still get through`,
        run: () => this.cmds.push({ type: 'dig', player: this.player, ids: diggers, on: !up }),
      });
    }
    if (own.some((id) => s.c.combat[id] && kindDef(s.c.kind[id], pl.faction).speed > 0 && !s.c.worker[id]))
      out.push({ key: keyOf('attackMove'), tag: 'attackMove', label: 'Attack-move', hint: 'Then click the ground: move there, fighting anything on the way', enabled: true, run: () => this.onAttackMove?.() });
    const worn = own.filter((id) => canMend(s, id));
    if (worn.length) {
      const shop = s.entities.some((b) => isRepairShop(s, b, this.player));
      const on = worn.every((id) => s.c.mend[id]);
      const name = displayName('repairshop', pl.era, pl.faction);
      out.push({
        key: keyOf('repair'), tag: 'repair', label: on ? 'In for repairs' : `Repair (${worn.length})`, enabled: shop && !on, lit: on, icon: studyIcon('overhaul', 0),
        hint: on ? 'On the way to the workshop or being worked on. Any other order calls them back'
          : shop ? `Send the damaged machines to the nearest ${name} (or right-click one to pick it). A full repair costs ${Math.round(MEND.cost * 100)}% of the price of a new one`
          : `You need a ${name} first: workers build it from the Military page`,
        run: () => this.cmds.push({ type: 'mend', player: this.player, ids: worn, target: 0 }),
      });
    }
    const guards = own.filter((id) => canGuard(s, id));
    if (guards.length) {
      const on = guards.every((id) => s.c.guard[id]);
      out.push({
        key: keyOf('guard'), tag: 'guard', label: on ? 'Guarding ✓' : 'Guard', enabled: true,
        hint: 'Then click what to protect: the ground, one of your buildings, or one of your units (a cannon, a tank, a ship, a hero). Guards fight off attackers, go back to their posts, and follow a unit that moves.',
        run: () => this.onGuard?.(),
      });
    }
    if (own.filter((id) => KINDS[s.c.kind[id]].speed > 0 && !s.c.worker[id]).length > 1) {
      const st = settings();
      const shape = SHAPES.find((x) => x.id === st.shape)!;
      out.push({
        key: keyOf('formation'), tag: 'formation', label: st.formation ? `${shape.name} ▸` : 'Formation ▸', enabled: true, icon: formationIcon(st.formation ? st.shape : 'loose'),
        hint: `Pick a formation: ${SHAPES.map((x) => x.name.toLowerCase()).join(', ')}; and for a mixed army, who marches in front. ${st.formation ? `Now: ${shape.name.toLowerCase()}, at the pace of the slowest` : 'Now: none, everyone at their own pace'}`,
        run: () => this.openPage('formation'),
      });
    }
    const drones = own.filter((id) => s.c.kind[id] === 'drone');
    if (drones.length)
      out.push({
        key: keyOf('survey'), tag: 'survey', label: drones.every((id) => s.c.survey[id]) ? 'Patrol ✓' : 'Patrol', enabled: true, icon: studyIcon('optics', 0),
        hint: 'Fly over the map on their own: new ground first, then whatever nobody has seen lately, keeping clear of the anti-air guns you know about. Any other order ends it.',
        run: () => this.cmds.push({ type: 'survey', player: this.player, ids: drones }),
      });
    const subs = own.filter((id) => s.c.sub[id]);
    if (subs.length) {
      const down = subs.some((id) => s.c.sub[id].up);
      out.push({
        key: keyOf('dive'), tag: 'dive', label: down ? 'Dive' : 'Surface', enabled: true, icon: diveIcon(down),
        hint: down ? 'Go under water: slower, but out of sight until something with sonar comes near' : `Come up: a third faster and sees ${SURFACE_SIGHT} tiles further, but everyone can see and shoot at it`,
        run: () => this.cmds.push({ type: 'dive', player: this.player, ids: subs, down }),
      });
    }
    if (own.some((id) => KINDS[s.c.kind[id]].speed > 0))
      out.push({ key: keyOf('stop'), tag: 'stop', label: 'Stop', hint: 'Stop current orders', enabled: true, run: () => this.cmds.push({ type: 'stop', player: this.player, ids: own }) });
    return out;
  }

  private openPage(page: Hud['page']): void {
    this.page = page;
    this.lastActionKey = '';
  }

  /** Formations: the shapes, and each arm in the selection to send to the front. */
  private formationActions(s: GameState, own: EntityId[]): Action[] {
    this.actionsTitle.textContent = 'Formation';
    const pl = s.players[this.player];
    const st = settings();
    const pick = (next: Partial<Settings>) => () => {
      saveSettings({ ...settings(), ...next });
      reform(s, this.cmds, this.player, own);
      this.lastActionKey = '';
    };
    const out: Action[] = SHAPES.map((x) => ({
      key: '', tag: `shape-${x.id}`, label: x.name, enabled: true, lit: st.formation && st.shape === x.id, icon: formationIcon(x.id),
      hint: `${x.name}: ${x.text}. The group keeps it on the way, at the pace of its slowest unit`,
      run: pick({ formation: true, shape: x.id }),
    }));
    out.push({
      key: '', tag: 'shape-loose', label: 'None', enabled: true, lit: !st.formation, icon: formationIcon('loose'),
      hint: 'No formation: everyone hurries there at their own pace', run: pick({ formation: false }),
    });
    out.push({ key: keyOf('formation'), tag: 'back', label: '◂ Back', hint: 'Back to the other orders', enabled: true, run: () => this.openPage('main') });
    // Who goes first only matters with more than one arm.
    const arms = st.order.filter((a) => own.some((id) => armOfUnit(s, id) === a));
    if (arms.length > 1) {
      const now = arms.map((a) => ARMS[a].name.toLowerCase()).join(', then ');
      if (arms.length < 5) out.push({ key: '', label: '', hint: '', enabled: false, run: () => {} }); // the arms get a row of their own
      arms.forEach((a, i) => {
        const kind = s.c.kind[own.find((id) => armOfUnit(s, id) === a)!];
        out.push({
          key: '', tag: `arm-${a}`, label: `${i + 1}. ${ARMS[a].name}`, enabled: true, icon: portrait(kind, unitEra(pl, kind), pl.faction, pl.color, 30),
          hint: i ? `Send the ${ARMS[a].name.toLowerCase()} to the front. Marching order now: ${now}` : `In front. Marching order now: ${now}. Click another to send it ahead`,
          run: pick({ formation: true, order: toFront(st.order, a) }),
        });
      });
    }
    // Keys go by position, like everywhere else; Back keeps its own.
    out.forEach((a, i) => (a.key ||= a.label && slotKey(i)));
    return out;
  }

  /** The market's counter: a row of goods to give, a row of what they bring, and how much changes hands. */
  private tradeActions(s: GameState, market: EntityId): Action[] {
    const res = s.players[this.player].resources;
    const { give, amount } = this;
    const again = (fn: () => void) => () => {
      fn();
      this.lastActionKey = '';
    };
    const out: Action[] = TRADE_GOODS.map((k, i) => ({
      key: slotKey(i), tag: `give-${k}`, label: `Give ${k}`, enabled: true, lit: k === give, icon: goodsIcon(k, false),
      hint: `Pay with ${k}. Then pick below what you want for it`,
      run: again(() => (this.give = k)),
    }));
    TRADE_GOODS.forEach((k, i) => {
      const n = tradeYield(s, this.player, give, k, amount);
      const short = res[give] < amount;
      out.push({
        key: slotKey(4 + i), tag: `get-${k}`, label: k === give ? '–' : `${n} ${k}`, enabled: k !== give && !short, icon: goodsIcon(k, true),
        cost: k === give ? undefined : { [give]: amount },
        hint: k === give ? `You are paying with ${k}` : `Swap ${amount} ${give} for ${n} ${k}${short ? ` (not enough ${give})` : ''}. Every swap makes ${give} cheaper and ${k} dearer for a while`,
        run: () => this.cmds.push({ type: 'trade', player: this.player, ids: [market], give, get: k, amount }),
      });
    });
    const other = MARKET.amounts[(MARKET.amounts.indexOf(amount) + 1) % MARKET.amounts.length];
    out.push({ key: slotKey(8), tag: 'amount', label: `By ${amount}`, enabled: true, hint: `Each swap gives away ${amount}. Click for ${other} at a time`, run: again(() => (this.amount = other)) });
    return out;
  }

  /** Raise the selected towers and castles a level (each pays its own way). */
  private fortify(s: GameState, ids: EntityId[]): Action {
    const pl = s.players[this.player];
    const ready = ids.filter((id) => !blockReason(s, id, 'fortify'));
    const id = ready[0] ?? ids.find((b) => levelOf(s, b) < MAX_DEFENCE_LEVEL) ?? ids[0];
    const kind = s.c.kind[id];
    const next = levelOf(s, id) + 1;
    const key = keyOf('upgrades');
    const icon = techIcon('upgrades', 0);
    if (next > MAX_DEFENCE_LEVEL) return { key, tag: 'fortify', label: 'Top level', hint: `${displayName(kind, pl.era, pl.faction)}: fully upgraded (${describeLevel(kind, MAX_DEFENCE_LEVEL)})`, enabled: false, icon, run: () => {} };
    const cost = itemCost(s, id, 'fortify')!;
    const reason = blockReason(s, id, 'fortify');
    const name = DEFENCE_LEVELS[next - 1].name;
    return {
      key,
      tag: 'fortify',
      label: ids.length > 1 ? `Upgrade all (${ready.length})` : `Upgrade to ${name}`,
      cost,
      hint: `Raise ${displayName(kind, pl.era, pl.faction)} to level ${name}: ${describeLevel(kind, next)} · ${costText(cost)}${ids.length > 1 ? ' for this one' : ''} · ${Math.round(itemTime('fortify', pl.faction, next, kind))}s. It keeps ${kind === 'mint' ? 'working' : 'shooting'} meanwhile.${reason ? ` (${reason})` : ''}`,
      enabled: !reason,
      lock: itemLock(s, id, 'fortify'),
      icon,
      run: () => this.cmds.push({ type: 'train', player: this.player, ids: ready, item: 'fortify' }),
    };
  }

  /** A research button: a stat upgrade level. */
  private research(s: GameState, b: EntityId, item: ResearchItem, key: string): Action {
    const pl = s.players[this.player];
    if (isStudy(item)) return this.study(s, b, item, key);
    const r = parseTech(item);
    const cost = itemCost(s, b, item) ?? {};
    const reason = blockReason(s, b, item);
    const run = () => this.cmds.push({ type: 'train', player: this.player, ids: [b], item });
    const time = Math.round(itemTime(item, pl.faction, researchLevel(pl, item)));
    const st = STATS[r.stat];
    const have = techLevel(pl, r.line.id, r.stat);
    const lvl = Math.min(TECH_LEVELS, have + 1);
    const done = have >= TECH_LEVELS;
    return {
      key,
      label: done ? `${st.label} max` : `${st.label} ${ROMAN[lvl]}`,
      cost: done ? undefined : cost,
      enabled: !reason,
      lock: itemLock(s, b, item),
      icon: techIcon(r.stat, have),
      run,
      hint: done
        ? `${r.line.name} ${st.label.toLowerCase()} fully upgraded (${st.describe(have * st.perLevel)})`
        : `${st.names[lvl - 1]} (${r.line.name} ${st.label} ${ROMAN[lvl]}): ${st.describe(lvl * st.perLevel)} in total for ${r.line.kinds.filter((k) => unlocked(k, pl.era)).map((k) => displayName(k, unitEra(pl, k), pl.faction)).join(' and ')} · ${costText(cost)} · ${time}s${reason ? ` (${reason})` : ''}`,
    };
  }

  /** A study button: the next level of a trade's or the academy's technology. */
  private study(s: GameState, b: EntityId, item: StudyItem, key: string): Action {
    const pl = s.players[this.player];
    const d = studyOf(item);
    const have = studyLevel(pl, d.id);
    const icon = studyIcon(d.id, have);
    if (have >= STUDY_LEVELS) return { key, tag: item, label: `${d.label} max`, enabled: false, icon, run: () => {}, hint: `${d.label} fully researched: ${d.describe(have * d.perLevel)}` };
    const cost = itemCost(s, b, item) ?? {};
    const reason = blockReason(s, b, item);
    const time = Math.round(itemTime(item, pl.faction, have + 1) / studyMul(pl, 'scholarship'));
    return {
      key,
      tag: item,
      label: `${d.label} ${ROMAN[have + 1]}`,
      cost,
      enabled: !reason,
      lock: itemLock(s, b, item),
      icon,
      run: () => this.cmds.push({ type: 'train', player: this.player, ids: [b], item }),
      hint: `Research ${d.names[have]}: ${d.describe((have + 1) * d.perLevel)}${have ? ' in total' : ''} · ${costText(cost)} · ${time}s${reason ? ` (${reason})` : ''}`,
    };
  }

  private renderActions(list: Action[]): void {
    this.actions.replaceChildren();
    for (let i = 0; i < 12; i++) {
      const a = list[i];
      const b = el('button', 'cmd');
      if (a?.label) {
        if (a.icon) {
          const img = el('img', 'cmd-icon');
          if (a.unit) showUnit(img, a.unit.kind, a.unit.era, a.unit.faction, a.unit.color, 30);
          else img.src = a.icon.toDataURL();
          img.alt = '';
          b.append(img);
          b.classList.add('has-icon');
        }
        b.append(el('span', 'cmd-label', a.label), el('span', 'cmd-key', keyLabel(a.key)));
        if (a.cost) b.append(el('span', 'cmd-cost', shortCost(a.cost)));
        if (a.lock) {
          b.append(lockBadge(a.lock));
          b.classList.add('locked');
        }
        b.title = a.hint;
        if (a.tag) b.dataset.tag = a.tag;
        b.disabled = !a.enabled;
        b.classList.toggle('lit', !!a.lit);
        b.addEventListener('click', () => a.enabled && a.run());
        if (this.placement.kind && a.label === displayName(this.placement.kind, this.lastPl.era, this.lastPl.faction)) b.classList.add('active');
      } else {
        b.disabled = true;
        b.classList.add('empty');
      }
      this.actions.append(b);
    }
  }

  private renderStatus(s: GameState, selected: EntityId[], hover: { x: number; y: number } | null): void {
    this.status.replaceChildren();
    if (selected.length === 1) {
      const id = selected[0];
      const kind = s.c.kind[id];
      const owner = s.players[s.c.owner[id]];
      const def = kindDef(kind, owner.faction);
      const hp = Math.ceil(s.c.health[id]);
      const max = maxHpFor(s, id);
      const uEra = unitEra(owner, kind);
      const name = storyPlaces(s).find((p) => p.building === id)?.title ?? storyName(s, id)?.title ?? displayName(kind, uEra, owner.faction);
      const frame = el('div', 'portrait');
      const img = el('img');
      showUnit(img, kind, uEra, owner.faction, owner.color, 72);
      frame.append(img);
      this.status.append(frame);
      const vet = s.c.vet[id];
      const head = el('div', 'status-name', vet?.rank ? `${name} · ${RANKS[vet.rank].name}` : isStronghold(kind) || kind === 'mint' ? `${name} · Level ${DEFENCE_LEVELS[levelOf(s, id) - 1].name}` : name);
      const sub = el('div', 'status-sub', `${owner.name} · ${factionOf(owner.faction).name}`);
      sub.style.color = owner.color;
      const bar = el('div', 'hp-bar');
      const fill = el('div', 'hp-fill');
      fill.style.width = `${(hp / max) * 100}%`;
      bar.append(fill);
      const rb = vet ? RANKS[vet.rank] : undefined;
      const bits = [`HP ${hp} / ${max}`];
      if (def.heal) bits.push(`Heals ${def.heal}/s`);
      else if (def.attack) bits.push(`Attack ${damageFor(s, id).toFixed(1).replace(/\.0$/, '')}${rb?.damage ? ` (+${Math.round(rb.damage * 100)}% rank)` : ''}`, `Range ${rangeFor(s, id)}`);
      const lvl = levelOf(s, id);
      if ((def.shots?.[lvl - 1] ?? 1) > 1) bits.push(`${def.shots![lvl - 1]} shots at once`);
      if (def.splash) bits.push(`Blast ${def.splash[lvl - 1]}`);
      if (def.minRange) bits.push(`Not closer than ${def.minRange}`);
      const arm = armourFor(s, id);
      if (arm > 0) bits.push(`Defence ${Math.round(arm * 100)}%`);
      if (def.speed > 0) bits.push(`Speed ${speedFor(s, id).toFixed(2).replace(/0$/, '')}`);
      if (def.flying) bits.push('Flying');
      if (def.sonar) bits.push(`Sonar ${sonarOf(s, id)}`);
      bits.push(`Sight ${sightOf(s, id)}`);
      if (def.popCap) bits.push(`Housing +${def.popCap + (s.c.kind[id] === 'house' ? studyAdd(s.players[s.c.owner[id]], 'homes') : 0)}`);
      if (def.accepts) bits.push(`Takes ${def.accepts.join(' and ')}, +${Math.round((YARD_BONUS - 1) * 100)}% a load`);
      this.status.append(head, sub, bar, el('div', 'status-stats', bits.join('   ·   ')));
      if (vet && s.c.owner[id] === this.player) {
        const next = RANKS[vet.rank + 1];
        const now = RANKS[vet.rank];
        const shoots = rangeFor(s, id) >= 2;
        const gains = (r: RankDef) => `+${Math.round(r.damage * 100)}% attack, +${Math.round(r.armour * 100)}% defence, +${Math.round(r.hp * 100)}% HP`;
        const perks = vet.rank ? `${gains(now)}, +${Math.round(now.speed * 100)}% speed${shoots ? ', better aim' : ''}${now.regen ? ', regenerates' : ''}` : 'no rank bonus yet';
        this.status.append(next
          ? this.progress(`${RANKS[vet.rank].name} → ${next.name} (${perks})`, (vet.xp - now.xp) / (next.xp - now.xp))
          : el('div', 'status-stats', `${RANKS[MAX_RANK].name}: ${perks}`));
        if (next) this.status.append(el('div', 'status-coords', `${next.name} brings ${gains(next)}`));
        const st = moraleState(vet.morale, vet.rout > 0);
        const mWrap = this.progress(`Morale: ${st}${fearless(kind) ? ' (never routs)' : ''}${st === 'Wavering' ? ` · ${Math.round((1 - MORALE.waverDamage) * 100)}% less attack` : st === 'Routing' ? ' · fleeing, ignores orders' : ''}`, vet.morale / MORALE.max);
        mWrap.classList.add(`morale-${st.toLowerCase()}`);
        this.status.append(mWrap);
        const ab = abilityOf(s, id);
        const role = def.role ? ABILITY_BY_ROLE[def.role] : undefined;
        if (ab) {
          const a = ABILITIES[ab];
          const state = vet.active > 0 ? 'ACTIVE' : vet.cd > 0 ? `ready in ${Math.ceil(vet.cd / 20)}s` : 'ready';
          this.status.append(el('div', 'status-stats', `Move: ${a.name} (${state}) · ${a.blurb}`));
        } else if (role) this.status.append(el('div', 'status-coords', `Learns ${ABILITIES[role].name} at ${RANKS[ABILITY_RANK].name} rank`));
      }
      if (s.c.dug[id] !== undefined) {
        const cover = coverOf(uEra).name;
        const gun = dugGun(s, id) ? ` · machine gun, ${(20 / cooldownTicks(s, id)).toFixed(1).replace(/\.0$/, '')} shots a second` : '';
        this.status.append(el('div', 'status-stats', dugIn(s, id) ? `Dug in behind ${cover}: ${Math.round((1 - COVER.shot) * 100)}% less damage from shots${gun}` : 'Digging in...'));
      }
      if (this.placement.moving === id) this.status.append(el('div', 'status-stats', this.placement.note));
      const cons = s.c.construction[id];
      if (cons !== undefined) this.status.append(this.progress(s.c.moving[id] ? 'Setting up at its new place' : 'Under construction', cons));
      const job = workerJob(s, id);
      if (job) this.status.append(el('div', 'status-stats', job));
      const mend = mendState(s, id);
      if (mend) this.status.append(el('div', 'status-stats', { coming: 'On the way to be repaired', waiting: 'Waiting for a free place at the workshop', broke: 'Repairs stopped: not enough resources', mending: 'Being repaired' }[mend]));
      if (kind === 'mint') this.status.append(el('div', 'status-stats', cons === undefined ? `Strikes ${mintRate(lvl)} gold a minute` : `Will strike ${mintRate(lvl)} gold a minute`));
      if (isMarket(s, id, this.player)) this.status.append(el('div', 'status-stats', `Traders keep ${Math.round(marketFee(s, this.player) * 100)}% of every swap`), el('div', 'status-coords', 'Prices move against you as you trade and settle again within a few minutes'));
      if (kind === 'repairshop' && cons === undefined) this.status.append(el('div', 'status-stats', this.mendLine(s, id)));
      const watch = guardLine(s, id);
      if (watch) this.status.append(el('div', 'status-stats', watch));
      const cap = def.garrison ?? 0;
      if (cap && s.c.construction[id] === undefined) {
        const n = garrisonOf(s, id).length;
        this.status.append(el('div', 'status-stats', `${def.isBuilding ? 'Garrison' : 'Aboard'} ${n} / ${cap}${n && def.isBuilding ? ` · firepower ×${garrisonBoost(s, id).toFixed(1)}` : ''}`));
      }
      const pr = s.c.production[id];
      if (s.c.fell[id]) this.status.append(el('div', 'status-stats', 'Clearing trees'));
      if (s.c.survey[id]) this.status.append(el('div', 'status-stats', 'On patrol'));
      const dive = s.c.sub[id];
      if (dive) this.status.append(el('div', 'status-stats', dive.up ? 'On the surface' : owner.id !== this.player ? 'Under water, spotted' : s.players.some((q) => q.id !== owner.id && !hiddenFrom(s, id, q.id)) ? 'Under water, but the enemy knows where' : 'Under water, unseen'));
      if (def.deck) {
        const wing = s.entities.filter((o) => s.c.base[o] === id).length;
        this.status.append(el('div', 'status-stats', `Aircraft based here: ${wing}`));
      }
      if (kind === 'airfield' && s.c.construction[id] === undefined) {
        const wing = basedAt(s, id);
        this.status.append(el('div', 'status-stats', `Bays taken ${wing.length} / ${bayCount(owner.era)} · in their bays: ${wing.filter((o) => s.c.berth[o]?.phase === 'parked').length}`));
      }
      const berth = airportOf(s, id) ? s.c.berth[id] : undefined;
      if (berth) this.status.append(el('div', 'status-stats', { air: 'In the air', home: 'Returning to the airport', land: 'Landing', taxi: 'Landing', parked: 'Ready in its bay', roll: 'Taking off' }[berth.phase]));
      else if (s.c.base[id]) this.status.append(el('div', 'status-stats', 'Based on a carrier'));
      if (kind === 'satstation' && pr) this.status.append(el('div', 'status-stats', `Scans ready: ${pr.ready}`));
      if (kind === 'silo' && pr) this.status.append(el('div', 'status-stats', `Strikes ready: ${pr.ready}`));
      if (pr && pr.queue.length) {
        const item = pr.queue[0];
        const total = frontTime(s, id);
        const label = item === 'advance' ? `Advancing to ${ERAS[owner.era + 1]?.name}` : item === 'strike' ? 'Charging strike' : item === 'scan' ? 'Lining up satellite' : item === 'fortify' ? `Raising to level ${DEFENCE_LEVELS[levelOf(s, id)].name}` : `${isResearch(item) ? 'Researching' : 'Training'} ${this.itemName(owner, item)}`;
        const pop = populationOf(s, owner.id);
        const housed = isUnitItem(item) && pop.current >= pop.max;
        this.status.append(this.progress(housed ? `${label} (need more houses)` : label, pr.progress / total));
        if (pr.queue.length > 1) this.status.append(el('div', 'status-coords', `Queued: ${pr.queue.slice(1).map((q) => (q === 'advance' ? 'Advance' : q === 'strike' ? 'Strike' : q === 'scan' ? 'Scan' : q === 'fortify' ? 'Upgrade' : this.itemName(owner, q))).join(', ')}`));
      }
      return;
    }
    if (selected.length > 1) {
      // One button per kind: click keeps only that kind, Shift-click removes it.
      const counts = new Map<string, { n: number; id: EntityId }>();
      for (const id of selected) {
        const k = s.c.kind[id];
        const c = counts.get(k);
        if (c) c.n++;
        else counts.set(k, { n: 1, id });
      }
      this.status.append(el('div', 'status-name', `${selected.length} selected`));
      const row = el('div', 'sel-kinds');
      for (const [k, { n, id }] of counts) {
        const o = s.players[s.c.owner[id]];
        const era = KINDS[k as EntityKind].isBuilding ? o.era : unitEra(o, k as EntityKind);
        const name = displayName(k as EntityKind, era, o.faction);
        const btn = el('button', 'sel-kind');
        btn.dataset.kind = k;
        btn.title = `${name}: click to keep only these, Shift-click to drop them`;
        const img = el('img');
        img.src = portraitUrl(k as EntityKind, era, o.faction, o.color);
        img.alt = '';
        btn.append(img, el('span', 'sel-kind-n', String(n)), el('span', 'sel-kind-name', name));
        btn.addEventListener('mousedown', (e) => {
          e.preventDefault();
          this.onFilter?.(k, e.shiftKey);
        });
        row.append(btn);
      }
      this.status.append(row);
      return;
    }
    if (hover && inBounds(s.map, hover.x, hover.y)) {
      const i = idx(s.map, hover.x, hover.y);
      const r = s.map.resource[i];
      if (r !== ResourceKind.None) {
        const [n, kind] = resName(r);
        this.status.append(el('div', 'status-name', n), el('div', 'status-stats', `${kind}: ${s.map.amount[i]} remaining`));
      } else {
        this.status.append(el('div', 'status-name', TERRAIN_NAME[s.map.terrain[i]]));
      }
      this.status.append(el('div', 'status-coords', `Tile ${hover.x}, ${hover.y}`));
      return;
    }
    this.status.append(el('div', 'status-empty', 'Nothing selected'));
  }

  /** Commander chatter and warnings addressed to this player; each line fades after ~14s. */
  private updateFeed(s: GameState): void {
    const live = s.messages.filter((m) => (m.to === this.player || m.to === -1) && m.from !== this.player && s.tick - m.tick < 20 * (m.who ? 20 : 14)).slice(-5);
    const key = live.map((m) => `${m.tick}:${m.text}`).join('|');
    if (key === this.lastFeedKey) return;
    this.lastFeedKey = key;
    this.feed.replaceChildren();
    for (const m of live) {
      const line = el('div', m.from < 0 ? 'feed-line feed-warn' : 'feed-line');
      if (m.who) {
        line.className = 'feed-line feed-story';
        const who = el('span', 'feed-who', `${m.who}: `);
        if (m.color) who.style.color = m.color;
        line.append(who);
      } else if (m.from >= 0) {
        const pl = s.players[m.from];
        const who = el('span', 'feed-who', `${kindDef('hero', pl.faction).name}: `);
        who.style.color = pl.color;
        line.append(who);
      }
      line.append(document.createTextNode(m.text));
      this.feed.append(line);
    }
  }

  /** How busy a repair workshop is. */
  private mendLine(s: GameState, shop: EntityId): string {
    const all = mendingAt(s, shop);
    const n = all.filter((id) => s.c.mend[id].since >= 0).length;
    return `Repairing ${n} / ${MEND.bays}${all.length > n ? `   ·   ${all.length - n} waiting or on the way` : ''}`;
  }
  private itemName(pl: GameState['players'][number], item: ProductionItem): string {
    if (!isResearch(item)) return displayName(item as EntityKind, unitEra(pl, item as EntityKind), pl.faction);
    if (isStudy(item)) return studyOf(item).names[Math.min(STUDY_LEVELS - 1, studyLevel(pl, studyOf(item).id))];
    const r = parseTech(item);
    const lvl = Math.min(TECH_LEVELS, techLevel(pl, r.line.id, r.stat) + 1);
    return `${r.line.name} ${STATS[r.stat].label} ${ROMAN[lvl]}`;
  }

  private progress(label: string, frac: number): HTMLElement {
    const wrap = el('div', 'progress');
    wrap.append(el('div', 'progress-label', `${label} · ${Math.floor(frac * 100)}%`));
    const bar = el('div', 'progress-bar');
    const fill = el('div', 'progress-fill');
    fill.style.width = `${Math.min(100, frac * 100)}%`;
    bar.append(fill);
    wrap.append(bar);
    return wrap;
  }
}
