import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type { RobotState } from '../types';
import {
  activateNanoShieldFromShot,
  absorbWithNanoShieldTarjet,
  hasNanoShieldTarjet,
  tickNanoShieldTarjet,
} from './NanoShieldTarjetEngine';

function makeRobot(overrides: Partial<RobotState> = {}): RobotState {
  return {
    id: 'unit-a',
    classId: 'test',
    name: 'Unidad de prueba',
    soulId: 'S-test',
    lineageId: 'L-test',
    bodyId: 'CHS-test',
    health: 120,
    currentHealth: 120,
    speed: 1,
    damage: 30,
    cooldown: 40,
    currentCooldown: 0,
    color: '#22d3ee',
    aggressiveness: 0.5,
    evasion: 0.2,
    radius: 12,
    weaponType: 'blaster',
    parts: { weapon: 'part_blaster' },
    weaponFrame: {
      frameId: 'frame_blaster_rapid',
      tarjetSlots: 2,
      installedTarjets: ['tarjet_nanoshield_pulse', 'tarjet_kinetic_payload'],
    },
    weaponTarjets: ['tarjet_nanoshield_pulse', 'tarjet_kinetic_payload'],
    x: 100,
    y: 100,
    angle: 0,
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

describe('NanoShieldTarjetEngine', () => {
  it('detects the nano shield tarjet only when it is installed', () => {
    assert.equal(hasNanoShieldTarjet(makeRobot()), true);
    assert.equal(hasNanoShieldTarjet(makeRobot({ weaponTarjets: ['tarjet_kinetic_payload'] })), false);
  });

  it('activates a short nano shield when the equipped unit fires', () => {
    const robot = makeRobot();

    const activated = activateNanoShieldFromShot(robot);

    assert.equal(activated, true);
    assert.equal((robot as any).nanoShieldActive, true);
    assert.equal((robot as any).nanoShieldHp > 0, true);
    assert.equal((robot as any).nanoShieldTimer > 0, true);
    assert.equal((robot as any).nanoShieldCooldown > 0, true);
  });

  it('absorbs incoming damage and breaks when its charge is depleted', () => {
    const robot = makeRobot();
    (robot as any).nanoShieldActive = true;
    (robot as any).nanoShieldHp = 10;
    (robot as any).nanoShieldMaxHp = 10;
    (robot as any).nanoShieldTimer = 60;

    const result = absorbWithNanoShieldTarjet(robot, 16);

    assert.equal(result.absorbedDamage, 10);
    assert.equal(result.remainingDamage, 6);
    assert.equal(result.broken, true);
    assert.equal((robot as any).nanoShieldActive, false);
  });

  it('expires naturally when its timer reaches zero', () => {
    const robot = makeRobot();
    (robot as any).nanoShieldActive = true;
    (robot as any).nanoShieldHp = 12;
    (robot as any).nanoShieldMaxHp = 12;
    (robot as any).nanoShieldTimer = 1;

    tickNanoShieldTarjet(robot);

    assert.equal((robot as any).nanoShieldActive, false);
    assert.equal((robot as any).nanoShieldHp, 0);
  });
});
