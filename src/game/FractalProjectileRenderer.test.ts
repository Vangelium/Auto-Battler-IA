import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type { Projectile } from '../types';
import { createFractalProjectileRenderModel } from './FractalProjectileRenderer';

function makeProjectile(overrides: Partial<Projectile> = {}): Projectile {
  return {
    id: 'projectile-a',
    x: 10,
    y: 20,
    vx: 8,
    vy: 0,
    damage: 12,
    ownerId: 'unit-a',
    active: true,
    color: '#22d3ee',
    weaponType: 'blaster',
    radius: 4,
    ...overrides,
  };
}

describe('FractalProjectileRenderer', () => {
  it('resolves a shared fractal projectile model for Arena and Vivero shots', () => {
    const model = createFractalProjectileRenderModel(makeProjectile({
      weaponType: 'gauss',
      vx: 0,
      vy: -12,
    }));

    assert.equal(model.profile.family, 'gauss');
    assert.equal(model.profile.geometry, 'tri_spear');
    assert.equal(Number.isFinite(model.angle), true);
    assert.equal(model.angle < 0, true);
  });

  it('keeps invalid projectile velocity from poisoning canvas rotation', () => {
    const model = createFractalProjectileRenderModel(makeProjectile({
      vx: Number.NaN,
      vy: Number.POSITIVE_INFINITY,
      weaponType: 'plasma',
    }));

    assert.equal(model.profile.family, 'plasma');
    assert.equal(model.profile.geometry, 'tri_merkaba');
    assert.equal(model.angle, 0);
  });
});
