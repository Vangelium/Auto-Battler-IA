import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { BattleSummary } from '../types';
import { generateBattleMoments } from './NarrativeEngine';
import { getPlayerBattleUnitIds, isLikelyPlayerUnitId } from './battleSummaryFilters';

function makeSummary(): BattleSummary {
  return {
    id: 'battle-noise',
    timestamp: 1,
    durationSeconds: 216,
    winner: 'enemy',
    winningTeam: 'enemy',
    combatEvents: [],
    robotStats: {
      custom_tank: {
        kills: 2,
        deaths: 1,
        damageDealt: 600,
        damageTaken: 700,
        abilitiesUsed: { phase_barrier: 1 },
      },
      custom_balanced_123: {
        kills: 1,
        deaths: 1,
        damageDealt: 450,
        damageTaken: 900,
        abilitiesUsed: { gravity_well: 2 },
      },
      '3gc414q56': {
        kills: 0,
        deaths: 0,
        damageDealt: 0,
        damageTaken: 3800,
        abilitiesUsed: {},
      },
      husk_3gc414q56_1: {
        kills: 9,
        deaths: 0,
        damageDealt: 2000,
        damageTaken: 0,
        abilitiesUsed: {},
      },
      role_lab_enemy_necrosis_1: {
        kills: 8,
        deaths: 0,
        damageDealt: 1800,
        damageTaken: 0,
        abilitiesUsed: {},
      },
    },
  };
}

test('battle summary filters keep player units and reject transient combat noise', () => {
  assert.equal(isLikelyPlayerUnitId('custom_tank'), true);
  assert.equal(isLikelyPlayerUnitId('balanced'), true);
  assert.equal(isLikelyPlayerUnitId('husk_3gc414q56_1'), false);
  assert.equal(isLikelyPlayerUnitId('role_lab_enemy_necrosis_1'), false);
  assert.deepEqual(getPlayerBattleUnitIds(makeSummary()), ['custom_tank', 'custom_balanced_123']);
});

test('battle moments use player units as protagonists, not random enemies or summons', () => {
  const moments = generateBattleMoments(makeSummary());
  const text = moments.map(moment => moment.text).join('\n');

  assert.match(text, /custom_tank|custom_balanced_123|Alta actividad/);
  assert.doesNotMatch(text, /3gc414q56/);
  assert.doesNotMatch(text, /role_lab_enemy/);
  assert.doesNotMatch(text, /husk_/);
});
