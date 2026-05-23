import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type { Projectile, RobotState } from '../types';
import {
  getBaseProjectileSpeed,
  getProjectileHitRadius,
  projectileIntersectsTarget,
} from './ProjectileAimTuning';

function makeTarget(overrides: Partial<RobotState> = {}): RobotState {
  return {
    id: 'enemy-a',
    name: 'Objetivo',
    classId: 'test',
    x: 100,
    y: 100,
    angle: 0,
    radius: 10,
    team: 'enemy',
    state: 'ACTIVE',
    health: 100,
    currentHealth: 100,
    speed: 1,
    damage: 10,
    cooldown: 30,
    currentCooldown: 0,
    color: '#f97316',
    aggressiveness: 0.5,
    evasion: 0.2,
    ...overrides,
  } as unknown as RobotState;
}

function makeProjectile(overrides: Partial<Projectile> = {}): Projectile {
  return {
    id: 'p1',
    x: 112.5,
    y: 100,
    vx: 12,
    vy: 0,
    damage: 10,
    ownerId: 'unit-a',
    active: true,
    color: '#22d3ee',
    radius: 4,
    life: 80,
    weaponType: 'blaster',
    ...overrides,
  };
}

describe('ProjectileAimTuning', () => {
  it('adds a small projectile grace to the target hit radius', () => {
    const target = makeTarget({ radius: 10 });
    const projectile = makeProjectile({ radius: 4 });

    assert.ok(getProjectileHitRadius(projectile, target) > target.radius);
    assert.ok(getProjectileHitRadius(projectile, target) <= target.radius + 8);
  });

  it('hits when a fast projectile crosses the target between frames', () => {
    const target = makeTarget({ x: 100, y: 100, radius: 10 });
    const projectile = makeProjectile({ x: 122, y: 100, radius: 3 });

    assert.equal(projectileIntersectsTarget(projectile, target, 78, 100), true);
  });

  it('still misses when the projectile trajectory stays clearly outside the body', () => {
    const target = makeTarget({ x: 100, y: 100, radius: 10 });
    const projectile = makeProjectile({ x: 122, y: 123, radius: 3 });

    assert.equal(projectileIntersectsTarget(projectile, target, 78, 123), false);
  });

  it('uses faster readable baseline speeds without making plasma the fastest weapon', () => {
    assert.equal(getBaseProjectileSpeed('blaster'), 12);
    assert.equal(getBaseProjectileSpeed('plasma'), 8);
    assert.equal(getBaseProjectileSpeed('gauss'), 18);
    assert.ok(getBaseProjectileSpeed('gauss') > getBaseProjectileSpeed('blaster'));
    assert.ok(getBaseProjectileSpeed('blaster') > getBaseProjectileSpeed('plasma'));
  });
});
