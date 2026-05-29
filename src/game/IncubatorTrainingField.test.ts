import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  createIncubatorTrainingSignal,
  createIncubatorTrainingShot,
  getIncubatorContactTrainingDamage,
  resolveIncubatorProjectileHit,
} from './IncubatorTrainingField';

describe('IncubatorTrainingField', () => {
  it('aims training shots at the selected simulacrum instead of firing randomly', () => {
    const shot = createIncubatorTrainingShot({
      shooter: { id: 'unit-a', x: 10, y: 10, radius: 8, color: '#22d3ee', weaponId: 'part_blaster', weaponType: 'blaster' },
      target: { id: 'sim-a', x: 110, y: 10, radius: 10 },
    });

    assert.equal(shot.ownerId, 'unit-a');
    assert.equal(shot.targetId, 'sim-a');
    assert.ok(shot.vx > 0);
    assert.ok(Math.abs(shot.vy) < 0.0001);
    assert.ok(shot.damage > 0);
  });

  it('applies projectile damage when a training shot reaches a simulacrum', () => {
    const result = resolveIncubatorProjectileHit(
      { x: 48, y: 50, radius: 4, damage: 8 },
      { x: 55, y: 50, radius: 7, hp: 20 },
    );

    assert.equal(result.hit, true);
    assert.equal(result.nextHp, 12);
  });

  it('does not let ranged weapons kill by body overlap in the Vivero', () => {
    assert.equal(getIncubatorContactTrainingDamage('part_blaster'), 0);
    assert.equal(getIncubatorContactTrainingDamage('part_plasma_cannon'), 0);
    assert.equal(getIncubatorContactTrainingDamage('part_railgun'), 0);
  });

  it('keeps contact damage reserved for real melee frames', () => {
    assert.ok(getIncubatorContactTrainingDamage('part_assassin_blade') > 0);
  });

  it('creates a soft training signal for a confirmed projectile hit', () => {
    const signal = createIncubatorTrainingSignal({
      shooterId: 'unit-a',
      targetId: 'sim-a',
      previousHp: 20,
      nextHp: 12,
    });

    assert.equal(signal.type, 'hit_confirmed');
    assert.equal(signal.weight, 0.01);
    assert.match(signal.label, /impacto/i);
  });

  it('creates a stronger but still soft signal when a simulacrum is neutralized', () => {
    const signal = createIncubatorTrainingSignal({
      shooterId: 'unit-a',
      targetId: 'sim-a',
      previousHp: 4,
      nextHp: 0,
    });

    assert.equal(signal.type, 'simulacrum_neutralized');
    assert.equal(signal.weight, 0.03);
    assert.match(signal.label, /simulacro/i);
  });
});
