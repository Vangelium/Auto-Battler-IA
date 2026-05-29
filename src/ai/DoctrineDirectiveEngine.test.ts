import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type { AIReactionWeights } from '../types';
import {
  getComboDoctrineBias,
  getComboDoctrineDirective,
  getComboDoctrineDirectiveKey,
  setComboDoctrineDirective,
} from './DoctrineDirectiveEngine';

function makeWeights(): AIReactionWeights {
  return {
    bestDodgeDistance: 120,
    bestShieldDuration: 60,
    panicLevel: 0,
    reactionThreshold: 30,
    abilityLearnedWeights: {},
    comboContextWeights: {},
    comboDoctrineDirectives: {},
    aggressiveness: 0.5,
    evasion: 0.5,
  };
}

describe('DoctrineDirectiveEngine', () => {
  it('stores player doctrine directives by combo and tactical context', () => {
    const weights = makeWeights();

    setComboDoctrineDirective(weights, 'combo-guard', 'pressure', 'prefer');

    assert.equal(weights.comboDoctrineDirectives?.['combo-guard:pressure'], 'prefer');
    assert.equal(getComboDoctrineDirective(weights, 'combo-guard', 'pressure'), 'prefer');
    assert.equal(getComboDoctrineDirectiveKey('combo-guard', 'pressure'), 'combo-guard:pressure');
  });

  it('turns prefer and avoid into bounded soft biases', () => {
    const weights = makeWeights();

    setComboDoctrineDirective(weights, 'combo-guard', 'stable', 'prefer');
    setComboDoctrineDirective(weights, 'combo-risk', 'stable', 'avoid');

    assert.ok(getComboDoctrineBias(weights, 'combo-guard', 'stable') > 0);
    assert.ok(getComboDoctrineBias(weights, 'combo-risk', 'stable') < 0);
    assert.equal(getComboDoctrineBias(weights, 'combo-free', 'stable'), 0);
  });

  it('removes a directive when the player returns it to auto', () => {
    const weights = makeWeights();

    setComboDoctrineDirective(weights, 'combo-guard', 'swarm', 'prefer');
    setComboDoctrineDirective(weights, 'combo-guard', 'swarm', 'auto');

    assert.equal(getComboDoctrineDirective(weights, 'combo-guard', 'swarm'), 'auto');
    assert.equal(weights.comboDoctrineDirectives?.['combo-guard:swarm'], undefined);
  });
});
