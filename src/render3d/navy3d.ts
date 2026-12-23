import { escortIndustrial, escortModern, escortNuclear, missileshipModern, missileshipNuclear, subIndustrial, subModern, subNuclear } from './shipsFleet';
import { carrierModern, carrierNuclear } from './shipsCarrier';
import { Group, TorusGeometry, Vector3 } from 'three';
import type { Assets } from './assets';
import { eraStyle } from '../entities/eras';
import { hash2 } from '../engine/rng';
import type { Team } from './catalog';
import { Craft } from './craftKit';
import { boat } from './shipKit';
import { bombKetch, cargoBarge, catapultBarge, frigate, mangonelHulk, raft, skiff, smack, trireme, troopCog, troopShip, warCog, warGalley } from './shipsSail';
import { cruiser, destroyer, harvester, hoverLander, ironclad, landingCraft, railDreadnought, riverMonitor, steamTransport, steamTrawler, sternTrawler, stormCutter } from './shipsSteam';
import { TownKit, barrel, crate } from './townKit';

/**
 * The navy's models by name, and the piers of docks. Ships are built with shipKit.ts
 * in shipsSail.ts and shipsSteam.ts: metres, bow toward +Z, waterline at y = 0.
 */

/** Every ship, by model name. */
const SHIPS: Record<string, () => Group> = {
  raft, skiff, smack, 'steam-trawler': steamTrawler, 'stern-trawler': sternTrawler, harvester,
  'war-galley': warGalley, trireme, 'war-cog': warCog, frigate, ironclad, destroyer, 'storm-cutter': stormCutter,
  'catapult-barge': catapultBarge, 'mangonel-hulk': mangonelHulk, 'bomb-ketch': bombKetch, 'river-monitor': riverMonitor, cruiser, 'rail-dreadnought': railDreadnought,
  'cargo-barge': cargoBarge, 'troop-cog': troopCog, 'troop-ship': troopShip, 'steam-transport': steamTransport, 'landing-craft': landingCraft, 'hover-lander': hoverLander,
  'sub-industrial': subIndustrial, 'sub-modern': subModern, 'sub-nuclear': subNuclear,
  'escort-industrial': escortIndustrial, 'escort-modern': escortModern, 'escort-nuclear': escortNuclear,
  'missileship-modern': missileshipModern, 'missileship-nuclear': missileshipNuclear,
  'carrier-modern': carrierModern, 'carrier-nuclear': carrierNuclear,
};

/** Register the ships as named models (`proc/raft`, `proc/war-galley`, ...). */
export function registerNavy(assets: Assets): void {
  for (const [name, make] of Object.entries(SHIPS)) assets.register(`proc/${name}`, make());
}

/**
 * A dock's pier, laid out from the footprint's edge over the water on side
 * `side` (0 +X, 1 +Z, 2 -X, 3 -Z), for a `size`-tile footprint centred on the
 * origin. Plank jetty on posts early on, a concrete quay with a crane later.
 */
export function makePier(size: number, side: number, era: number, team: Team, teamColor: string): Group {
  const k = new TownKit();
  const reach = 1.5;
  const style = eraStyle(era);
  const w = style === 2 ? size * 0.8 : 1.1;
  const x0 = size / 2 - 0.2;
  const len = reach + 0.4;
  const end = x0 + len;
  // Built along +X, then turned to the water side.
  if (style < 2) {
    const planks = Math.round(len / 0.105);
    for (let i = 0; i < planks; i++) k.box(hash2(i, 3, 8) > 0.7 ? 'plankGrey' : 'plank', x0 + ((i + 0.5) / planks) * len, 0.1 + hash2(i, 5, 8) * 0.012, 0, (len / planks) * 0.9, 0.05, w * (0.97 + hash2(i, 7, 8) * 0.06));
    for (const z of [-w / 2 + 0.1, 0, w / 2 - 0.1]) k.box('beam', x0 + len / 2, 0.04, z, len, 0.06, 0.07);
    for (let i = 0; i <= 3; i++) for (const z of [-1, 1]) {
      const x = size / 2 + (i / 3) * reach;
      k.cyl('log', x, -0.55, (z * w) / 2, 0.055, 0.065, 0.85 + hash2(i, z + 2, 9) * 0.08, 9);
      k.cyl('rope', x, 0.2, (z * w) / 2, 0.063, 0.063, 0.035, 9);
    }
    for (let i = 0; i < 3; i++) k.add(new TorusGeometry(0.075 - i * 0.012, 0.014, 5, 16).rotateX(Math.PI / 2), 'rope', new Vector3(end - 0.32, 0.17 + i * 0.022, -w / 2 + 0.22));
    crate(k, end - 0.75, -w / 2 + 0.2, 0.15, 0.3, 0.15);
    barrel(k, end - 0.5, w / 2 - 0.18, 0.9, 0.15);
  } else {
    const deck = era >= 7 ? 'ceramic' : 'concrete';
    k.box(deck, x0 + len / 2, 0.03, 0, len, 0.12, w);
    k.box(era >= 7 ? 'glow' : 'yellow', end - 0.03, 0.145, 0, 0.03, 0.012, w - 0.06);
    for (const z of [-1, 1]) k.box(era >= 7 ? 'glow' : 'yellow', x0 + len / 2, 0.145, z * (w / 2 - 0.04), len - 0.1, 0.012, 0.025);
    for (let i = 0; i <= 4; i++) for (const z of [-1, 1]) {
      const x = size / 2 + 0.05 + (i / 4) * (reach - 0.1);
      k.cyl('concreteDark', x, -0.55, z * (w / 2 - 0.12), 0.09, 0.09, 0.6, 12);
      k.add(new TorusGeometry(0.07, 0.028, 7, 16), 'black', new Vector3(x, 0.05, z * (w / 2 + 0.02)));
      k.cyl('steelwork', x, 0.15, z * (w / 2 - 0.1), 0.028, 0.034, 0.07, 10);
    }
    // Rail-mounted portal crane: legs, machine house in the owner's colour, lattice jib and a load.
    const [cx, cz] = [size / 2 + 0.45, -w / 2 + 0.55];
    for (const z of [-0.3, 0.3]) k.box('steelwork', x0 + len / 2, 0.15, cz + z, len - 0.2, 0.018, 0.025);
    for (const a of [-0.18, 0.18]) for (const z of [-0.3, 0.3]) {
      k.box('yellow', cx + a, 0.17, cz + z, 0.05, 0.62, 0.05);
      k.box('black', cx + a, 0.16, cz + z, 0.09, 0.05, 0.06);
    }
    k.box('yellow', cx, 0.77, cz, 0.46, 0.06, 0.68);
    k.cyl('steelwork', cx, 0.83, cz, 0.13, 0.15, 0.07, 16);
    k.box('cloth', cx - 0.08, 0.9, cz, 0.42, 0.22, 0.28);
    k.box('curtain', cx + 0.16, 0.92, cz + 0.08, 0.1, 0.15, 0.13);
    k.box('steelwork', cx - 0.08, 1.12, cz, 0.44, 0.02, 0.3);
    const pitch = 0.72;
    const jib = 1.35;
    for (const z of [-0.05, 0.05]) for (const y of [0, 0.07]) k.tube('yellow', cx + 0.06, 1.0 + y, cz + z, jib, 0.012, 0.009, pitch);
    for (let i = 0; i < 10; i++) {
      const t = 0.06 + (i / 10) * jib;
      k.tube('yellow', cx + 0.06 + Math.cos(pitch) * t, 1.0 + Math.sin(pitch) * t, cz + (i % 2 ? 0.05 : -0.05), 0.16, 0.006, 0.006, pitch + 0.45);
    }
    const tip = cx + 0.06 + Math.cos(pitch) * jib;
    const top = 1.0 + Math.sin(pitch) * jib;
    k.tube('black', cx - 0.2, 1.12, cz, Math.hypot(tip - cx + 0.2, top - 1.12), 0.005, 0.005, Math.atan2(top - 1.12, tip - cx + 0.2));
    k.box('black', tip, 0.62, cz, 0.008, top - 0.62, 0.008);
    k.box('boxRed', tip, 0.42, cz, 0.24, 0.2, 0.44);
    crate(k, size / 2 + 0.7, 0.7, 0.2, 0.2, 0.15);
  }
  const g = k.build(era, team, teamColor);
  if (style < 2) {
    const c = new Craft(0, { afloat: true });
    boat(c, 0, -0.25, 0, 5.4);
    const moored = c.build(teamColor);
    moored.scale.setScalar(0.12);
    moored.rotation.y = Math.PI / 2;
    moored.position.set(size / 2 + reach * 0.6, 0.03, w / 2 + 0.25);
    g.add(moored);
  }
  g.rotation.y = -side * (Math.PI / 2);
  return g;
}
