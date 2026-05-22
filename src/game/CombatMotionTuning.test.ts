import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import * as motion from './CombatMotionTuning';

describe('CombatMotionTuning', () => {
  it('keeps tactical movement readable without changing the source speed value', () => {
    assert.equal(motion.COMBAT_MOVEMENT_SPEED_SCALE, 0.58);
    assert.equal(motion.getReadableCombatSpeed(1), 0.58);
    assert.equal(motion.getReadableCombatSpeed(2.5), 1.45);
  });

  it('keeps mobility spikes below the old frantic arena pace', () => {
    assert.equal((motion as any).COMBAT_DASH_SPEED_MULTIPLIER, 1.75);
    assert.equal((motion as any).CLIMB_JUMP_DISTANCE, 60);
    assert.equal((motion as any).HUSK_SPEED_FLOOR, 0.46);
    assert.equal((motion as any).HUSK_SPEED_SCALE, 0.75);
    assert.equal((motion as any).DRONE_SPEED_SCALE, 1.05);
    assert.equal((motion as any).SPLIT_FRAGMENT_SPEED_SCALE, 1.05);
  });

  it('keeps invalid or negative movement from becoming visible drift', () => {
    assert.equal(motion.getReadableCombatSpeed(0), 0);
    assert.equal(motion.getReadableCombatSpeed(-1), 0);
    assert.equal(motion.getReadableCombatSpeed(Number.NaN), 0);
  });
});
