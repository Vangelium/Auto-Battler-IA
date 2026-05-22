import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type { RobotConfig } from '../types';
import { buildFirePatternShots } from './FirePatternEngine';
import {
  resolveWeaponFirePatternForContext,
  selectWeaponDoctrine,
} from './WeaponDoctrineEngine';

function makeConfig(overrides: Partial<RobotConfig> = {}): RobotConfig {
  return {
    id: 'unit-a',
    classId: 'test',
    name: 'Unidad de prueba',
    health: 100,
    speed: 1,
    damage: 30,
    cooldown: 40,
    color: '#22d3ee',
    aggressiveness: 0.5,
    evasion: 0.2,
    radius: 10,
    weaponType: 'blaster',
    parts: { weapon: 'part_blaster' },
    ...overrides,
  };
}

describe('WeaponDoctrineEngine', () => {
  it('uses a clean single shot when the target is far away', () => {
    const config = makeConfig();
    const decision = selectWeaponDoctrine(config, {
      distanceToTarget: 620,
      enemyCount: 1,
      incomingProjectiles: 0,
      hpPercent: 1,
    });
    const pattern = resolveWeaponFirePatternForContext(config, {
      distanceToTarget: 620,
      enemyCount: 1,
      incomingProjectiles: 0,
      hpPercent: 1,
    });

    assert.equal(decision.doctrine, 'precision');
    assert.deepEqual(decision.selectedTarjets, ['tarjet_kinetic_payload']);
    assert.equal(pattern?.mode, 'single');
    assert.equal(pattern?.lanes, 1);
    assert.equal(pattern?.burstCount, 1);
  });

  it('uses cadence under pressure instead of a generic shot', () => {
    const config = makeConfig();
    const decision = selectWeaponDoctrine(config, {
      distanceToTarget: 140,
      enemyCount: 1,
      incomingProjectiles: 3,
      hpPercent: 0.42,
    });

    assert.equal(decision.doctrine, 'suppression');
    assert.deepEqual(decision.selectedTarjets, ['tarjet_stream_driver', 'tarjet_kinetic_payload']);
  });

  it('chooses a contained burst for kinetic weapons before full swarm saturation', () => {
    const config = makeConfig({
      parts: { weapon: 'part_kinetic_cannon' },
      weaponType: 'gauss',
    });
    const decision = selectWeaponDoctrine(config, {
      distanceToTarget: 260,
      enemyCount: 2,
      incomingProjectiles: 0,
      hpPercent: 0.9,
    });
    const pattern = resolveWeaponFirePatternForContext(config, {
      distanceToTarget: 260,
      enemyCount: 2,
      incomingProjectiles: 0,
      hpPercent: 0.9,
    });

    assert.equal(decision.doctrine, 'burst');
    assert.deepEqual(decision.selectedTarjets, ['tarjet_burst_triplet', 'tarjet_kinetic_payload']);
    assert.equal(pattern?.burstCount, 3);
    assert.equal(pattern?.lanes, 1);
  });

  it('combines parallel and burst tarjets only when a swarm justifies the full salvo', () => {
    const config = makeConfig({
      parts: { weapon: 'part_kinetic_cannon' },
      weaponType: 'gauss',
    });
    const pattern = resolveWeaponFirePatternForContext(config, {
      distanceToTarget: 230,
      enemyCount: 7,
      incomingProjectiles: 1,
      hpPercent: 0.8,
    });
    assert.ok(pattern);

    const shots = buildFirePatternShots({
      shooter: {
        ...config,
        x: 100,
        y: 100,
        angle: 0,
        currentHealth: 100,
        currentCooldown: 0,
        state: 'ACTIVE',
      } as any,
      pattern,
      angle: 0,
      speed: 10,
      damage: 45,
      color: '#f59e0b',
      radius: 4,
      life: 100,
      pierces: 0,
    });

    assert.equal(shots.length, 9);
  });
});
