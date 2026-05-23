import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { buildCompactWaveTuning, scaleEnemyForCompactWave } from './EnemyWaveTuning';

describe('EnemyWaveTuning', () => {
  it('keeps late normal waves compact instead of flooding the arena', () => {
    const wave9 = buildCompactWaveTuning(9);
    const wave20 = buildCompactWaveTuning(20);
    const delayedWave20 = buildCompactWaveTuning(20, 180);

    assert.equal(wave9.enemyCount <= 14, true);
    assert.equal(wave20.enemyCount <= 26, true);
    assert.equal(delayedWave20.enemyCount <= 30, true);
    assert.equal(wave20.spawnBatchSize <= 3, true);
    assert.equal(wave20.spawnInterval >= 0.55, true);
  });

  it('turns removed bodies into stronger individual threats', () => {
    const early = buildCompactWaveTuning(3);
    const late = buildCompactWaveTuning(18);

    assert.equal(early.threatMultiplier > 1, true);
    assert.equal(late.threatMultiplier > early.threatMultiplier, true);
    assert.equal(late.damageMultiplier > early.damageMultiplier, true);
  });

  it('scales individual enemies without creating absurd speed spikes', () => {
    const tuning = buildCompactWaveTuning(16);
    const scaled = scaleEnemyForCompactWave({
      baseHp: 50,
      baseSpeed: 1.5,
      baseDamage: 5,
      baseCooldown: 60,
      tuning,
    });

    assert.equal(scaled.hp > 50, true);
    assert.equal(scaled.damage > 5, true);
    assert.equal(scaled.speed <= 1.5 * 1.1, true);
    assert.equal(scaled.cooldown <= 60, true);
    assert.equal(scaled.cooldown >= 42, true);
  });
});
