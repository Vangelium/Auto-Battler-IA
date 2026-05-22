import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type { Particle, RobotState } from '../types';
import {
  getMobilityVisualIntensity,
  spawnMobilityBurstVisual,
} from './MobilityVisualFeedback';

function makeUnit(): RobotState {
  return {
    id: 'unit-move',
    name: 'Sombra Acechante',
    classId: 'custom_stalker',
    x: 100,
    y: 100,
    angle: 0,
    radius: 16,
    team: 'player',
    state: 'ACTIVE',
    health: 90,
    currentHealth: 90,
    speed: 1,
    damage: 9,
    cooldown: 50,
    currentCooldown: 0,
    color: '#22d3ee',
    aggressiveness: 0.6,
    evasion: 0.7,
    weaponType: 'plasma',
    locomotionType: 'thrusters',
    organs: [],
    energy: 100,
    maxEnergy: 100,
    resonanceLevel: 1,
    behaviors: [],
    recentActions: [],
    currentActionWindow: 0,
    lastKillsInWindow: 0,
    lastDamageDealtInWindow: 0,
    lastDamageTakenInWindow: 0,
    lastKnockbackDealtInWindow: 0,
  };
}

describe('MobilityVisualFeedback', () => {
  it('marks a moving unit and emits departure, trail, and arrival particles', () => {
    const unit = makeUnit();
    const particles: Particle[] = [];

    spawnMobilityBurstVisual({
      unit,
      particles,
      mobilityKind: 'quantum',
      fromX: 100,
      fromY: 100,
      toX: 190,
      toY: 140,
    });

    assert.equal((unit as any).__mobilityPulseTimer > 0, true);
    assert.equal((unit as any).__mobilityKind, 'quantum');
    assert.equal(Number.isFinite((unit as any).__mobilityAngle), true);
    assert.equal(particles.some(p => p.kind === 'ring'), true);
    assert.equal(particles.some(p => p.kind === 'trail'), true);
    assert.equal(particles.some(p => p.kind === 'ghost'), true);
    assert.equal(particles.some(p => p.kind === 'beam'), true);
  });

  it('uses a stronger geometric landing for temporal and quantum movement', () => {
    const unit = makeUnit();
    const particles: Particle[] = [];

    spawnMobilityBurstVisual({
      unit,
      particles,
      mobilityKind: 'temporal',
      fromX: 80,
      fromY: 100,
      toX: 200,
      toY: 100,
    });

    assert.equal(particles.some(p => p.kind === 'hex'), true);
    assert.equal(particles.filter(p => p.kind === 'beam').length >= 2, true);
  });

  it('keeps mobility intensity bounded by distance and unit size', () => {
    assert.equal(getMobilityVisualIntensity(0, 20), 0.3);
    assert.equal(getMobilityVisualIntensity(80, 20), 0.8);
    assert.equal(getMobilityVisualIntensity(600, 20), 1.45);
    assert.equal(getMobilityVisualIntensity(80, 0), 0.3);
  });
});
