import assert from 'node:assert/strict';
import { test } from 'node:test';
import { getPlayerDamageFeedback } from './ProjectileCombatSystem';

test('enemy damage does not shake the screen or trigger red flash', () => {
  const feedback = getPlayerDamageFeedback({
    targetTeam: 'enemy',
    damage: 80,
    targetHealth: 100,
  });

  assert.equal(feedback.screenShake, null);
  assert.equal(feedback.globalRedFlash, null);
});

test('player damage shakes the screen without red flash when it is not critical', () => {
  const feedback = getPlayerDamageFeedback({
    targetTeam: 'player',
    damage: 12,
    targetHealth: 100,
  });

  assert.equal(feedback.screenShake, 5);
  assert.equal(feedback.globalRedFlash, null);
});

test('critical player damage shakes harder and triggers red flash', () => {
  const feedback = getPlayerDamageFeedback({
    targetTeam: 'player',
    damage: 36,
    targetHealth: 100,
  });

  assert.equal(feedback.screenShake, 18);
  assert.equal(feedback.globalRedFlash, 15);
});
