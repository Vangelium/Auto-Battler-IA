import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type { Particle, RobotState } from '../types';
import {
  getShieldVisualIntegrity,
  spawnShieldAbsorbVisual,
  spawnShieldBreakVisual,
} from './ShieldVisualFeedback';

function makeTarget(): RobotState {
  return {
    id: 'unit-a',
    name: 'Tanque Pesado',
    classId: 'custom_tank',
    x: 100,
    y: 100,
    angle: 0,
    radius: 20,
    team: 'player',
    state: 'ACTIVE',
    health: 120,
    currentHealth: 120,
    speed: 1,
    damage: 10,
    cooldown: 60,
    currentCooldown: 0,
    color: '#22d3ee',
    aggressiveness: 0.4,
    evasion: 0.1,
    weaponType: 'blaster',
    locomotionType: 'tracks',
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

describe('ShieldVisualFeedback', () => {
  it('marks a shield impact on the target and emits surface particles', () => {
    const target = makeTarget();
    const particles: Particle[] = [];

    spawnShieldAbsorbVisual({
      target,
      particles,
      shieldKind: 'phase',
      absorbedDamage: 24,
      impactX: 140,
      impactY: 100,
    });

    assert.equal((target as any).__shieldPulseTimer > 0, true);
    assert.equal((target as any).__shieldBlockKind, 'phase');
    assert.equal(Number.isFinite((target as any).__shieldImpactAngle), true);
    assert.equal(particles.some(p => p.kind === 'ring'), true);
    assert.equal(particles.some(p => p.kind === 'beam'), true);
    assert.equal(particles.some(p => p.kind === 'shard'), true);
    assert.equal(particles.every(p => Math.hypot(p.x - target.x, p.y - target.y) > 0), true);
  });

  it('emits a stronger geometric burst when a shield breaks', () => {
    const target = makeTarget();
    const particles: Particle[] = [];

    spawnShieldBreakVisual({
      target,
      particles,
      shieldKind: 'stasis',
      impactX: 100,
      impactY: 70,
    });

    assert.equal((target as any).__shieldBreakTimer > 0, true);
    assert.equal((target as any).__shieldBlockKind, 'stasis');
    assert.equal(particles.filter(p => p.kind === 'shard').length >= 12, true);
    assert.equal(particles.some(p => p.kind === 'hex'), true);
  });

  it('keeps shield integrity bounded between empty and full', () => {
    assert.equal(getShieldVisualIntegrity(150, 100), 1);
    assert.equal(getShieldVisualIntegrity(50, 100), 0.5);
    assert.equal(getShieldVisualIntegrity(-20, 100), 0);
    assert.equal(getShieldVisualIntegrity(20, 0), 0);
  });
});
