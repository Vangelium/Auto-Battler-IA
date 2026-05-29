import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type { Particle, Projectile, RobotState } from '../types';
import {
  getProjectileVisualProfile,
  spawnMuzzleFlashVisual,
  spawnProjectileImpactVisual,
  spawnProjectileTrailVisual,
} from './OffensiveVisualFeedback';

function makeUnit(overrides: Partial<RobotState> = {}): RobotState {
  return {
    id: 'u1',
    name: 'Unidad',
    classId: 'test',
    x: 100,
    y: 120,
    vx: 0,
    vy: 0,
    angle: 0,
    radius: 18,
    health: 100,
    currentHealth: 100,
    speed: 1,
    damage: 10,
    cooldown: 30,
    currentCooldown: 0,
    color: '#22d3ee',
    aggressiveness: 0.5,
    evasion: 0.5,
    state: 'ACTIVE',
    team: 'player',
  } as unknown as RobotState;
}

function makeProjectile(overrides: Partial<Projectile> = {}): Projectile {
  return {
    id: 'p1',
    x: 130,
    y: 120,
    vx: 12,
    vy: 0,
    damage: 20,
    ownerId: 'u1',
    active: true,
    life: 80,
    color: '#22d3ee',
    radius: 4,
    weaponType: 'blaster',
    ...overrides,
  };
}

describe('OffensiveVisualFeedback', () => {
  it('gives plasma and gauss different readable projectile profiles', () => {
    const plasma = getProjectileVisualProfile(makeProjectile({ weaponType: 'plasma', radius: 10 }));
    const gauss = getProjectileVisualProfile(makeProjectile({ weaponType: 'gauss', radius: 4 }));

    assert.equal(plasma.family, 'plasma');
    assert.equal(gauss.family, 'gauss');
    assert.ok(plasma.glow > gauss.glow);
    assert.ok(gauss.length > plasma.length);
  });

  it('uses fractal projectile geometry instead of circular bullets', () => {
    const blaster = getProjectileVisualProfile(makeProjectile({ weaponType: 'blaster' }));
    const plasma = getProjectileVisualProfile(makeProjectile({ weaponType: 'plasma' }));
    const gauss = getProjectileVisualProfile(makeProjectile({ weaponType: 'gauss' }));

    assert.equal(blaster.geometry.includes('tri'), true);
    assert.equal(plasma.geometry.includes('tri'), true);
    assert.equal(gauss.geometry.includes('tri'), true);
    assert.notEqual(plasma.geometry, 'circle');
  });

  it('gives homing and explosive projectile behaviors distinct silhouettes', () => {
    const homing = getProjectileVisualProfile(makeProjectile({
      projectileBehavior: { kind: 'homing', seekRange: 260, turnRate: 0.08 },
    }));
    const explosive = getProjectileVisualProfile(makeProjectile({
      projectileBehavior: { kind: 'explosive', explosionRadius: 64, explosionDamageScale: 0.45 },
    }));

    assert.equal(homing.geometry, 'tri_spear');
    assert.equal(explosive.geometry, 'tri_cluster');
    assert.notEqual(homing.color, explosive.color);
  });

  it('gives sustained beam projectiles a readable prism silhouette', () => {
    const beam = getProjectileVisualProfile(makeProjectile({
      projectileBehavior: { kind: 'beam', beamDuration: 12, beamTickDamageScale: 0.1 },
    }));

    assert.equal(beam.geometry, 'tri_beam');
    assert.ok(beam.length > beam.width);
    assert.ok(beam.glow >= 18);
  });

  it('spawns muzzle flash without readable debug labels', () => {
    const particles: Particle[] = [];

    spawnMuzzleFlashVisual({
      shooter: makeUnit({ weaponType: 'gauss' }),
      particles,
      weaponType: 'gauss',
      angle: 0,
      power: 1.2,
    });

    assert.ok(particles.some(p => p.kind === 'beam'));
    assert.ok(particles.some(p => p.kind === 'ring'));
    assert.equal(particles.some(p => p.label), false);
  });

  it('spawns weapon-specific trail particles without changing projectile state', () => {
    const projectile = makeProjectile({ weaponType: 'plasma', radius: 9 });
    const before = { ...projectile };
    const particles: Particle[] = [];

    spawnProjectileTrailVisual({ projectile, particles });

    assert.deepEqual(projectile, before);
    assert.ok(particles.some(p => p.kind === 'trail' || p.kind === 'ring'));
  });

  it('marks critical impacts on the target and emits physical impact particles', () => {
    const target = makeUnit({ id: 'enemy', team: 'enemy' });
    const particles: Particle[] = [];

    spawnProjectileImpactVisual({
      projectile: makeProjectile({ weaponType: 'gauss', damage: 42 }),
      target,
      particles,
      damage: 42,
      isCritical: true,
    });

    assert.equal((target as any).__offenseImpactKind, 'gauss');
    assert.ok((target as any).__criticalImpactTimer > 0);
    assert.ok(particles.some(p => p.kind === 'ring'));
    assert.ok(particles.some(p => p.kind === 'shard'));
    assert.equal(particles.some(p => p.label), false);
  });
});
