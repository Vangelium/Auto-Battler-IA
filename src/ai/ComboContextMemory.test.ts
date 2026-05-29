import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type { AIReactionWeights, ComboLearningSnapshot } from '../types';
import {
  getComboContextBias,
  recordComboContextOutcome,
  resolveComboContextFromSnapshot,
} from './ComboContextMemory';

function makeWeights(): AIReactionWeights {
  return {
    bestDodgeDistance: 120,
    bestShieldDuration: 60,
    panicLevel: 0,
    reactionThreshold: 30,
    abilityLearnedWeights: {},
    comboContextWeights: {},
    aggressiveness: 0.5,
    evasion: 0.5,
  };
}

function makeSnapshot(overrides: Partial<ComboLearningSnapshot> = {}): ComboLearningSnapshot {
  return {
    kills: 0,
    damageDealt: 0,
    damageTaken: 0,
    healthRatio: 1,
    enemyCount: 1,
    threatCount: 0,
    ...overrides,
  };
}

describe('ComboContextMemory', () => {
  it('classifies low health or incoming threats as pressure context', () => {
    assert.equal(resolveComboContextFromSnapshot(makeSnapshot({ healthRatio: 0.25 })), 'pressure');
    assert.equal(resolveComboContextFromSnapshot(makeSnapshot({ threatCount: 1 })), 'pressure');
  });

  it('classifies crowded battles as swarm context when not under pressure', () => {
    assert.equal(resolveComboContextFromSnapshot(makeSnapshot({ enemyCount: 4 })), 'swarm');
  });

  it('records bounded contextual bias for a successful combo outcome', () => {
    const weights = makeWeights();

    recordComboContextOutcome(weights, 'combo-burst', 'stable', 'kill');
    recordComboContextOutcome(weights, 'combo-burst', 'stable', 'kill');

    const bias = getComboContextBias(weights, 'combo-burst', 'stable');
    assert.ok(bias > 0);
    assert.ok(bias <= 0.25);
  });

  it('penalizes a combo only in the context where it failed', () => {
    const weights = makeWeights();

    recordComboContextOutcome(weights, 'combo-dash', 'pressure', 'interrupted');

    assert.ok(getComboContextBias(weights, 'combo-dash', 'pressure') < 0);
    assert.equal(getComboContextBias(weights, 'combo-dash', 'stable'), 0);
  });
});
