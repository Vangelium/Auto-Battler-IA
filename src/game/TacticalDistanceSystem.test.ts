import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type { RobotState } from '../types';
import {
  resolveTacticalCombatRole,
  resolveTacticalDistanceDirective,
  resolveTacticalDistanceProfile,
} from './TacticalDistanceSystem';

function makeUnit(overrides: Partial<RobotState> = {}): RobotState {
  return {
    id: 'unit-distance',
    name: 'Unidad de Distancia',
    classId: 'balanced',
    x: 100,
    y: 100,
    angle: 0,
    radius: 8,
    team: 'player',
    state: 'ACTIVE',
    health: 100,
    currentHealth: 100,
    speed: 1,
    damage: 20,
    cooldown: 60,
    currentCooldown: 0,
    color: '#22d3ee',
    aggressiveness: 0.55,
    evasion: 0.35,
    weaponType: 'blaster',
    parts: { weapon: 'part_blaster' },
    behaviors: [],
    organs: [],
    energy: 100,
    maxEnergy: 100,
    resonanceLevel: 0,
    recentActions: [],
    currentActionWindow: 0,
    lastKillsInWindow: 0,
    lastDamageDealtInWindow: 0,
    lastDamageTakenInWindow: 0,
    lastKnockbackDealtInWindow: 0,
    ...overrides,
  } as unknown as RobotState;
}

describe('TacticalDistanceSystem', () => {
  it('keeps melee units in a close hunting band', () => {
    const unit = makeUnit({
      classId: 'stalker',
      parts: { weapon: 'part_assassin_blade' },
      weaponFrame: {
        frameId: 'frame_plasma_edge',
        tarjetSlots: 2,
        installedTarjets: ['tarjet_edge_protocol', 'tarjet_kinetic_payload'],
      },
    });

    assert.equal(resolveTacticalCombatRole(unit), 'melee');

    const profile = resolveTacticalDistanceProfile(unit, 420);
    assert.ok(profile.idealDistance < 130);

    const directive = resolveTacticalDistanceDirective({
      unit,
      distance: 260,
      hasLineOfSight: true,
      weaponRange: 420,
    });
    assert.equal(directive.posture, 'advance');
  });

  it('makes regular rangers retreat from point blank instead of fighting at contact range', () => {
    const unit = makeUnit({
      classId: 'balanced',
      weaponType: 'blaster',
      parts: { weapon: 'part_blaster' },
      aggressiveness: 0.85,
      evasion: 0.2,
    });

    assert.equal(resolveTacticalCombatRole(unit), 'ranger');

    const profile = resolveTacticalDistanceProfile(unit, 620);
    assert.ok(profile.idealDistance >= 260);

    const directive = resolveTacticalDistanceDirective({
      unit,
      distance: 90,
      hasLineOfSight: true,
      weaponRange: 620,
    });
    assert.equal(directive.posture, 'retreat');
    assert.ok(directive.speedMultiplier >= 0.9);
  });

  it('makes snipers prefer long range and retreat earlier than normal rangers', () => {
    const unit = makeUnit({
      classId: 'sniper',
      weaponType: 'gauss',
      parts: { weapon: 'part_gauss' },
    });

    assert.equal(resolveTacticalCombatRole(unit), 'sniper');

    const profile = resolveTacticalDistanceProfile(unit, 860);
    assert.ok(profile.idealDistance >= 520);
    assert.ok(profile.minDistance >= 360);

    const directive = resolveTacticalDistanceDirective({
      unit,
      distance: 240,
      hasLineOfSight: true,
      weaponRange: 860,
    });
    assert.equal(directive.posture, 'retreat');
  });

  it('keeps support units behind the front when enemies are too close', () => {
    const unit = makeUnit({
      classId: 'rescue',
      robotAbilities: ['nano_repair'],
      parts: { weapon: 'part_blaster' },
    });

    assert.equal(resolveTacticalCombatRole(unit), 'support');

    const directive = resolveTacticalDistanceDirective({
      unit,
      distance: 150,
      hasLineOfSight: true,
      weaponRange: 560,
    });

    assert.equal(directive.posture, 'retreat');
    assert.ok(directive.idealDistance >= 300);
  });

  it('keeps controllers in a medium control band instead of point blank range', () => {
    const unit = makeUnit({
      classId: 'controller',
      robotAbilities: ['gravity_well'],
      parts: { weapon: 'part_plasma' },
    });

    assert.equal(resolveTacticalCombatRole(unit), 'controller');

    const tooFar = resolveTacticalDistanceDirective({
      unit,
      distance: 610,
      hasLineOfSight: true,
      weaponRange: 640,
    });
    const inBand = resolveTacticalDistanceDirective({
      unit,
      distance: 360,
      hasLineOfSight: true,
      weaponRange: 640,
    });

    assert.equal(tooFar.posture, 'advance');
    assert.equal(inBand.posture, 'orbit');
  });
});
