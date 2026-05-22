import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type { Particle, RobotState } from '../types';
import {
  getRepairVisualIntensity,
  spawnRepairPulseVisual,
} from './RepairVisualFeedback';

function makeTarget(currentHealth = 55): RobotState {
  return {
    id: 'unit-repair',
    name: 'Unidad de Rescate',
    classId: 'custom_rescue',
    x: 120,
    y: 90,
    angle: 0,
    radius: 18,
    team: 'player',
    state: 'ACTIVE',
    health: 120,
    currentHealth,
    speed: 1,
    damage: 8,
    cooldown: 60,
    currentCooldown: 0,
    color: '#10b981',
    aggressiveness: 0.2,
    evasion: 0.2,
    weaponType: 'blaster',
    locomotionType: 'bipedal',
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

describe('RepairVisualFeedback', () => {
  it('marks a repaired unit and emits inward micro-particles', () => {
    const target = makeTarget();
    const particles: Particle[] = [];

    spawnRepairPulseVisual({
      target,
      particles,
      repairKind: 'nano',
      healAmount: 14,
      maxHealth: 120,
      sourceX: 40,
      sourceY: 60,
      beforeHealth: 41,
    });

    assert.equal((target as any).__repairPulseTimer > 0, true);
    assert.equal((target as any).__repairKind, 'nano');
    assert.equal((target as any).__repairIntensity > 0, true);
    assert.equal(particles.some(p => p.kind === 'ring'), true);
    assert.equal(particles.some(p => p.kind === 'beam'), true);

    const inward = particles.filter(p => p.kind === 'shard');
    assert.equal(inward.length >= 8, true);
    assert.equal(inward.some(p => ((target.x - p.x) * p.vx + (target.y - p.y) * p.vy) > 0), true);
  });

  it('adds a stronger stabilizing signal when repair catches a critical unit', () => {
    const target = makeTarget(18);
    const particles: Particle[] = [];

    spawnRepairPulseVisual({
      target,
      particles,
      repairKind: 'medical',
      healAmount: 22,
      maxHealth: 120,
      beforeHealth: 18,
    });

    assert.equal((target as any).__repairSavedTimer > 0, true);
    assert.equal(particles.some(p => p.kind === 'hex'), true);
  });

  it('keeps repair intensity bounded for tiny or huge healing', () => {
    assert.equal(getRepairVisualIntensity(0, 100), 0);
    assert.equal(getRepairVisualIntensity(5, 100), 0.35);
    assert.equal(getRepairVisualIntensity(200, 100), 1.35);
    assert.equal(getRepairVisualIntensity(10, 0), 0);
  });
});
