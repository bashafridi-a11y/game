import { escortIndustrial, escortModern, escortNuclear, missileshipModern, missileshipNuclear, subIndustrial, subModern, subNuclear } from './shipsFleet';
import { carrierModern, carrierNuclear } from './shipsCarrier';
import type { Group } from 'three';
import type { Assets } from './assets';
import { bombKetch, cargoBarge, catapultBarge, frigate, mangonelHulk, raft, skiff, smack, trireme, troopCog, troopShip, warCog, warGalley } from './shipsSail';
import { cruiser, destroyer, harvester, hoverLander, ironclad, landingCraft, railDreadnought, riverMonitor, steamTransport, steamTrawler, sternTrawler, stormCutter } from './shipsSteam';

/**
 * The navy's models by name. Ships are built with shipKit.ts in shipsSail.ts, shipsSteam.ts,
 * shipsFleet.ts and shipsCarrier.ts: metres, bow toward +Z, waterline at y = 0. Docks and
 * their piers are in yard3d.ts.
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
