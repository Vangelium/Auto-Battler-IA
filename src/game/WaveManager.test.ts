import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { WaveManager } from './WaveManager';
import type { WaveConfig } from '../types';

function primeActiveWave(manager: WaveManager, config: WaveConfig, enemiesAlive: number) {
  const internals = manager as any;
  internals.currentWave = config.waveNumber;
  internals.currentConfig = config;
  internals.totalSpawned = config.enemyCount;
  internals.enemiesAlive = enemiesAlive;
  manager.isWaveActive = true;
}

describe('WaveManager', () => {
  it('generates compact late waves with small batches and stronger threats', () => {
    const manager = new WaveManager();
    const config = (manager as any).generateWaveConfig(20, 0) as WaveConfig;

    assert.equal(config.enemyCount, 1);
    assert.equal(config.spawnBatchSize, 1);
    assert.ok((config.threatMultiplier || 0) > 2);
    assert.ok((config.damageMultiplier || 0) > 1);
  });

  it('keeps non-boss late waves below the old swarm cap', () => {
    const manager = new WaveManager();
    const config = (manager as any).generateWaveConfig(19, 0) as WaveConfig;

    assert.equal(config.enemyCount <= 26, true);
    assert.equal((config.spawnBatchSize || 99) <= 3, true);
    assert.equal(config.spawnInterval >= 0.55, true);
  });

  it('does not complete a wave while the arena still reports living enemies', () => {
    const manager = new WaveManager();
    let completions = 0;

    manager.getEnemyCount = () => 2;
    manager.onWaveComplete = () => {
      completions++;
    };

    primeActiveWave(manager, {
      waveNumber: 3,
      enemyCount: 6,
      spawnInterval: 1,
      bossChance: 0,
      biomeId: 'test',
    }, 1);

    try {
      manager.onEnemyDefeated();

      assert.equal(completions, 0);
      assert.equal(manager.isWaveActive, true);
    } finally {
      manager.destroy();
    }
  });

  it('completes a wave after all configured enemies spawned and the arena is empty', () => {
    const manager = new WaveManager();
    let completions = 0;

    manager.getEnemyCount = () => 0;
    manager.onWaveComplete = () => {
      completions++;
    };

    primeActiveWave(manager, {
      waveNumber: 3,
      enemyCount: 6,
      spawnInterval: 1,
      bossChance: 0,
      biomeId: 'test',
    }, 1);

    try {
      manager.onEnemyDefeated();

      assert.equal(completions, 1);
      assert.equal(manager.isWaveActive, false);
    } finally {
      manager.destroy();
    }
  });
});
