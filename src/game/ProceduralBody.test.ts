import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type { RobotState } from '../types';
import {
  getProceduralBodySpec,
  initProceduralBody,
  resolveProceduralProfile,
  updateProceduralBody,
} from './ProceduralBody';

function makeRobot(overrides: Partial<RobotState> = {}): RobotState {
  return {
    id: 'unit-a',
    classId: 'agile',
    name: 'Unidad de prueba',
    health: 100,
    currentHealth: 100,
    speed: 1.2,
    damage: 20,
    cooldown: 40,
    currentCooldown: 0,
    color: '#22d3ee',
    aggressiveness: 0.5,
    evasion: 0.2,
    radius: 12,
    weaponType: 'blaster',
    chassisType: 'light',
    x: 120,
    y: 140,
    angle: 0,
    team: 'player',
    state: 'ACTIVE',
    organs: [],
    behaviors: [],
    energy: 100,
    maxEnergy: 100,
    resonanceLevel: 1,
    recentActions: [],
    currentActionWindow: 0,
    lastKillsInWindow: 0,
    lastDamageDealtInWindow: 0,
    lastDamageTakenInWindow: 0,
    lastKnockbackDealtInWindow: 0,
    ...overrides,
  };
}

function assertFiniteBody(robot: RobotState) {
  const body = robot.proceduralBody;
  assert.ok(body);
  body.segments.forEach(segment => {
    assert.equal(Number.isFinite(segment.x), true);
    assert.equal(Number.isFinite(segment.y), true);
    assert.equal(Number.isFinite(segment.prevX), true);
    assert.equal(Number.isFinite(segment.prevY), true);
    assert.equal(Number.isFinite(segment.radius), true);
  });
}

describe('ProceduralBody', () => {
  it('resolves visual profiles from unit role without affecting combat stats', () => {
    assert.equal(resolveProceduralProfile(makeRobot({ classId: 'tank', chassisType: 'heavy' })), 'rigid_tank');
    assert.equal(resolveProceduralProfile(makeRobot({ classId: 'medic', chassisType: 'standard' })), 'hover_medic');
    assert.equal(resolveProceduralProfile(makeRobot({ classId: 'summoner', robotAbilities: ['spawn_progeny'] })), 'swarm_overlord');
    assert.equal(resolveProceduralProfile(makeRobot({ classId: 'sniper', weaponType: 'gauss' })), 'sniper_stabilizer');
    assert.equal(resolveProceduralProfile(makeRobot({ classId: 'controller', robotAbilities: ['gravity_well'] })), 'control_antenna');
    assert.equal(resolveProceduralProfile(makeRobot({ classId: 'stalker', chassisType: 'light' })), 'agile_serpent');
    assert.equal(resolveProceduralProfile(makeRobot({ proceduralProfile: 'rigid_tank' })), 'rigid_tank');
  });

  it('initializes the expected segment count for each procedural profile', () => {
    const tank = initProceduralBody(makeRobot({ classId: 'tank', chassisType: 'heavy' }));
    const serpent = initProceduralBody(makeRobot({ classId: 'agile', chassisType: 'light' }));
    const medic = initProceduralBody(makeRobot({ classId: 'medic' }));
    const summoner = initProceduralBody(makeRobot({ classId: 'summoner' }));
    const sniper = initProceduralBody(makeRobot({ classId: 'sniper', weaponType: 'gauss' }));
    const controller = initProceduralBody(makeRobot({ classId: 'controller', robotAbilities: ['gravity_well'] }));

    assert.equal(tank.segments.length, getProceduralBodySpec('rigid_tank').segmentCount);
    assert.equal(serpent.segments.length, getProceduralBodySpec('agile_serpent').segmentCount);
    assert.equal(medic.segments.length, getProceduralBodySpec('hover_medic').segmentCount);
    assert.equal(summoner.orbitingNodes?.length, getProceduralBodySpec('swarm_overlord').orbitCount);
    assert.equal(sniper.segments.length, getProceduralBodySpec('sniper_stabilizer').segmentCount);
    assert.equal(controller.orbitingNodes?.length, getProceduralBodySpec('control_antenna').orbitCount);
  });

  it('gives sniper and controller distinct visual silhouette tags', () => {
    const sniper = getProceduralBodySpec('sniper_stabilizer');
    const controller = getProceduralBodySpec('control_antenna');

    assert.equal(sniper.visualTags.includes('stabilizer'), true);
    assert.equal(sniper.jitter <= 0.03, true);
    assert.equal(controller.visualTags.includes('radar'), true);
    assert.equal(controller.orbitCount >= 2, true);
  });

  it('keeps segment distances stable after the root moves', () => {
    const robot = makeRobot();
    updateProceduralBody(robot);
    robot.x += 58;
    robot.y += 16;
    updateProceduralBody(robot);

    assertFiniteBody(robot);
    const body = robot.proceduralBody!;
    const spec = getProceduralBodySpec(body.profile);
    for (let i = 1; i < body.segments.length; i += 1) {
      const a = body.segments[i - 1];
      const b = body.segments[i];
      const distance = Math.hypot(a.x - b.x, a.y - b.y);
      assert.equal(distance <= spec.spacing * 1.35, true);
      assert.equal(distance >= spec.spacing * 0.45, true);
    }
  });

  it('stays finite during a sudden teleport or dash', () => {
    const robot = makeRobot({ classId: 'stalker', x: 30, y: 30 });
    updateProceduralBody(robot);
    robot.x = 880;
    robot.y = 520;
    robot.damageFlashTimer = 14;
    updateProceduralBody(robot);

    assertFiniteBody(robot);
    assert.equal(robot.currentHealth, 100);
    assert.equal(robot.damage, 20);
  });
});
