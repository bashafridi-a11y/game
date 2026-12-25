import { describe, expect, it } from 'vitest';
import { GOAL, armyOf, startMission } from '../src/systems/mission';
import { step } from '../src/systems';
import { deserialize, removeEntity, serialize, spawn, type GameState } from '../src/engine/state';
import { ResourceKind, idx } from '../src/engine/map';
import { canReach } from '../src/engine/world';
import { CHAPTERS } from '../src/entities/campaign';
import { unlocksOf } from '../src/entities/campaignTech';
import { KINDS, type EntityKind } from '../src/entities/types';
import { moveBlock } from '../src/systems/relocate';
import { canShelter } from '../src/systems/commands';

const run = (s: GameState, sec: number, until?: () => boolean) => {
  for (let i = 0; i < sec * 20 && !(until && until()); i++) step(s, []);
};
const kill = (s: GameState, ids: number[] = []) => ids.forEach((id) => s.c.kind[id] !== undefined && removeEntity(s, id));
const enemyAll = (s: GameState, bld?: boolean) => s.entities.filter((id) => s.c.owner[id] === 1 && (bld === undefined || KINDS[s.c.kind[id]].isBuilding === bld));
const capOf = (s: GameState, p: number) => s.entities.find((id) => s.c.owner[id] === p && s.c.kind[id] === 'capital')!;
const moveTo = (s: GameState, ids: number[], x: number, y: number) =>
  ids.forEach((id, i) => {
    s.c.position[id].x = x + (i % 3) * 0.4;
    s.c.position[id].y = y + Math.floor(i / 3) * 0.4;
    delete s.c.mover[id];
  });

describe('story campaign, new chapters', () => {
  it('hunt: find, claim, stone, then the band', () => {
    const s = startMission('hunt', 1);
    const m = s.mission!;
    kill(s, m.groups.qguards);
    const mine = s.entities.filter((id) => s.c.owner[id] === 0 && s.c.kind[id] === 'melee');
    moveTo(s, mine, m.vars.qx + 1, m.vars.qy + 1);
    run(s, 2);
    expect(m.goals.find).toBe(GOAL.done);
    spawn(s, 'storehouse', 0, Math.floor(m.vars.qx) + 3, Math.floor(m.vars.qy) + 3);
    s.players[0].resources.stone = 250;
    run(s, 2);
    expect(m.goals.claim).toBe(GOAL.done);
    expect(m.goals.stone).toBe(GOAL.done);
    run(s, 45, () => m.goals.band !== GOAL.hidden);
    expect(m.goals.band).toBe(GOAL.open);
    kill(s, m.groups.band);
    run(s, 3, () => s.winner >= 0);
    expect(m.result).toBe('won');
  });

  it('caravan: four carts at the market win; losing three carts loses', () => {
    const s = startMission('caravan', 1);
    const m = s.mission!;
    moveTo(s, m.groups.carts.slice(0, 4), m.vars.mx + 2, m.vars.my + 2);
    run(s, 3, () => s.winner >= 0);
    expect(m.result).toBe('won');
    const t = startMission('caravan', 1);
    kill(t, t.mission!.groups.carts.slice(0, 3));
    run(t, 3, () => t.winner >= 0);
    expect(t.mission!.result).toBe('lost');
  });

  it('caravan: six real carts in the open, and Saltmouth a named town they can reach', () => {
    for (const lvl of [0, 1, 2, 3]) {
      const s = startMission('caravan', lvl);
      const m = s.mission!;
      const mine = (kind: EntityKind) => s.entities.filter((id) => s.c.owner[id] === 0 && s.c.kind[id] === kind);
      expect(m.groups.carts).toEqual(mine('saltcart'));
      expect(m.groups.carts.length).toBe(6);
      const [town] = m.places!;
      expect([town.name, s.c.kind[town.building!]]).toEqual(['Saltmouth', 'storehouse']);
      const by = (ids: number[]) => ids.filter((id) => Math.hypot(s.c.position[id].x - town.x, s.c.position[id].y - town.y) < 14).length;
      expect(by(mine('house'))).toBe(3);
      expect(mine('house').length).toBeGreaterThan(4);
      expect(by(mine('dock'))).toBe(1);
      expect(moveBlock(s, town.building!)).not.toBeNull();
      for (const id of m.groups.carts) {
        const p = s.c.position[id];
        expect(canReach(s, 0, p.x, p.y, Math.floor(town.x) - 2, Math.floor(town.y) - 2, Math.floor(town.x) + 2, Math.floor(town.y) + 2)).toBe(true);
        // No tree hides them from the camera.
        for (let d = 1; d <= 2; d++) expect(s.map.resource[idx(s.map, Math.floor(p.x) + d, Math.floor(p.y) + d)]).not.toBe(ResourceKind.Tree);
      }
      // Nobody is drawn into a fight before the caravan sets out.
      const hp = () => s.entities.filter((id) => s.c.owner[id] === 0).reduce((a, id) => a + s.c.health[id], 0);
      const before = hp();
      run(s, 75);
      expect(hp()).toBe(before);
      expect(deserialize(serialize(s)).mission!.places).toEqual(m.places);
    }
  });

  it('caravan: driving the carts to the market behind the escort wins', () => {
    const s = startMission('caravan', 1);
    const m = s.mission!;
    const town = m.places![0];
    const escort = (x: number, y: number) => step(s, [{ type: 'attackMove', player: 0, ids: armyOf(s, 0), x, y, formation: true }]);
    escort(town.x - 3, town.y - 3);
    run(s, 40, () => s.winner >= 0);
    step(s, [{ type: 'move', player: 0, ids: [...m.groups.carts], x: town.x - 3, y: town.y - 3 }]);
    // On the long road riders come from behind: the escort turns back to the carts, then goes on.
    run(s, 900, () => s.winner >= 0 || m.fired.raid !== undefined);
    for (let i = 0; i < 7 && s.winner < 0; i++) {
      const cart = s.c.position[m.groups.carts.find((id) => s.c.kind[id])!];
      escort(cart.x, cart.y);
      run(s, 10, () => s.winner >= 0);
    }
    if (s.winner < 0) escort(town.x - 3, town.y - 3);
    run(s, 600, () => s.winner >= 0);
    expect(m.result).toBe('won');
  });

  it('salt carts belong to the story: not trained, not listed, no shelter', () => {
    expect(CHAPTERS.some((_, i) => unlocksOf(i).kinds.includes('saltcart'))).toBe(false);
    expect((Object.keys(KINDS) as EntityKind[]).some((k) => KINDS[k].trains?.includes('saltcart'))).toBe(false);
    const s = startMission('caravan', 1);
    expect(canShelter(s, s.mission!.groups.carts[0])).toBe(false);
  });

  it('sands: burning the three camps wins', () => {
    const s = startMission('sands', 1);
    expect(s.mission!.groups.depots.length).toBe(3);
    kill(s, s.mission!.groups.depots);
    run(s, 3, () => s.winner >= 0);
    expect(s.mission!.result).toBe('won');
  });

  it('banner: raids come, Brannagh comes, then the camp', () => {
    const s = startMission('banner', 1);
    const m = s.mission!;
    expect(m.groups.farms.length).toBe(5);
    m.vars.wave = 4;
    run(s, 3);
    expect(m.goals.warlord).toBe(GOAL.open);
    expect(s.c.kind[m.groups.warlord[0]]).toBe('hero');
    kill(s, m.groups.warlord);
    run(s, 3);
    expect(m.goals.camp).toBe(GOAL.open);
    kill(s, enemyAll(s, true));
    run(s, 3, () => s.winner >= 0);
    expect(m.result).toBe('won');
    const t = startMission('banner', 1);
    kill(t, t.mission!.groups.farms.slice(0, 3));
    run(t, 3, () => t.winner >= 0);
    expect(t.mission!.result).toBe('lost');
  });

  it('guns: bombards, bastions, citadel', () => {
    const s = startMission('guns', 1);
    const m = s.mission!;
    expect(m.groups.bastions.length).toBe(4);
    const c = s.c.position[capOf(s, 0)];
    for (let i = 0; i < 4; i++) spawn(s, 'siege', 0, c.x + 5 + i * 0.4, c.y + 5);
    run(s, 3);
    expect(m.goals.guns).toBe(GOAL.done);
    expect(m.goals.bastions).toBe(GOAL.open);
    kill(s, m.groups.bastions);
    run(s, 3);
    kill(s, m.groups.citadel);
    run(s, 3, () => s.winner >= 0);
    expect(m.result).toBe('won');
  });

  it('engine: reaching the Industrial Era wins; Ironmarch first fails the bonus only', () => {
    const s = startMission('engine', 1);
    s.players[1].era = 5;
    run(s, 2);
    expect(s.mission!.goals.first).toBe(GOAL.failed);
    expect(s.mission!.result).toBe('');
    s.players[0].era = 5;
    run(s, 2, () => s.winner >= 0);
    expect(s.mission!.result).toBe('won');
  });

  it('locks: each lock needs its turret down and the ground held', () => {
    const s = startMission('locks', 1);
    const m = s.mission!;
    const army = armyOf(s, 0);
    for (const i of [1, 2, 3]) {
      kill(s, m.groups[`lock${i}`]);
      const x = m.vars[`lock${i}x`];
      const y = m.vars[`lock${i}y`];
      kill(s, armyOf(s, 1).filter((id) => Math.hypot(s.c.position[id].x - x, s.c.position[id].y - y) < 12));
    }
    for (const i of [1, 2, 3]) {
      const x = m.vars[`lock${i}x`];
      const y = m.vars[`lock${i}y`];
      moveTo(s, army.slice((i - 1) * 3, i * 3), x + 1, y + 1);
    }
    for (let k = 0; k < 40 && s.winner < 0; k++) {
      for (const i of [1, 2, 3]) {
        const x = m.vars[`lock${i}x`];
        const y = m.vars[`lock${i}y`];
        kill(s, armyOf(s, 1).filter((id) => Math.hypot(s.c.position[id].x - x, s.c.position[id].y - y) < 12));
        moveTo(s, army.slice((i - 1) * 3, i * 3).filter((id) => s.c.kind[id] !== undefined), x + 1, y + 1);
      }
      run(s, 1);
    }
    expect(m.goals.lock1).toBe(GOAL.done);
    expect(m.result).toBe('won');
  });

  it('skyfall: airstrip, gunships, command post', () => {
    const s = startMission('skyfall', 1);
    const m = s.mission!;
    const c = s.c.position[capOf(s, 0)];
    spawn(s, 'airfield', 0, Math.floor(c.x) - 8, Math.floor(c.y) + 2);
    for (let i = 0; i < 5; i++) spawn(s, 'aircraft', 0, c.x + 4, c.y + 4 + i * 0.3);
    run(s, 3);
    expect(m.goals.strip).toBe(GOAL.done);
    expect(m.goals.wing).toBe(GOAL.done);
    kill(s, m.groups.post);
    run(s, 3, () => s.winner >= 0);
    expect(m.result).toBe('won');
  });

  it('longnight: waves come, dawn wins', () => {
    const s = startMission('longnight', 1);
    const m = s.mission!;
    run(s, 100);
    expect(m.vars.wave).toBeGreaterThanOrEqual(1);
    m.vars['timer:dawn'] = s.tick + 40;
    run(s, 4, () => s.winner >= 0);
    expect(m.result).toBe('won');
  });
});
