import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type { Particle, Projectile, RobotState } from '../types';
import { getPlayerDamageFeedback, ProjectileCombatSystem } from './ProjectileCombatSystem';

function makeUnit(overrides: Partial<RobotState> = {}): RobotState {
  return {
    id: 'unit',
    name: 'Unidad',
    classId: 'test',
    x: 0,
    y: 0,
    vx: 0,
    vy: 0,
    angle: 0,
    radius: 14,
    health: 100,
    currentHealth: 100,
    speed: 1,
    damage: 10,
    cooldown: 30,
    currentCooldown: 0,
    color: '#22d3ee',
    aggressiveness: 0.5,
    evasion: 0.1,
    state: 'ACTIVE',
    team: 'player',
    ...overrides,
  } as unknown as RobotState;
}

function makeProjectile(overrides: Partial<Projectile> = {}): Projectile {
  return {
    id: 'projectile',
    x: 0,
    y: 0,
    vx: 10,
    vy: 0,
    damage: 20,
    ownerId: 'owner',
    active: true,
    life: 80,
    color: '#22d3ee',
    radius: 4,
    weaponType: 'blaster',
    ...overrides,
  };
}

function runProjectileUpdate(projectiles: Projectile[], units: RobotState[], particles: Particle[] = []) {
  return ProjectileCombatSystem.update({
    canvasWidth: 800,
    canvasHeight: 600,
    projectiles,
    activeUnits: units,
    obstacles: [],
    debris: [],
    particles,
    brains: new Map(),
    wave: 1,
    addFloatingText: () => undefined,
    onLog: () => undefined,
    removeObstacle: () => undefined,
  });
}

describe('ProjectileCombatSystem', () => {
  it('does not shake the screen or flash red when enemies are damaged', () => {
    const feedback = getPlayerDamageFeedback({
      targetTeam: 'enemy',
      damage: 80,
      targetHealth: 100,
    });

    assert.equal(feedback.screenShake, null);
    assert.equal(feedback.globalRedFlash, null);
  });

  it('shakes the screen without red flash when player damage is not critical', () => {
    const feedback = getPlayerDamageFeedback({
      targetTeam: 'player',
      damage: 12,
      targetHealth: 100,
    });

    assert.equal(feedback.screenShake, 5);
    assert.equal(feedback.globalRedFlash, null);
  });

  it('shakes harder and flashes red when player damage is critical', () => {
    const feedback = getPlayerDamageFeedback({
      targetTeam: 'player',
      damage: 36,
      targetHealth: 100,
    });

    assert.equal(feedback.screenShake, 18);
    assert.equal(feedback.globalRedFlash, 15);
  });

  it('applies homing guidance before moving a guided projectile', () => {
    const owner = makeUnit({ id: 'owner', team: 'player' });
    const enemy = makeUnit({ id: 'enemy', team: 'enemy', x: 160, y: 80 });
    const projectile = makeProjectile({
      projectileBehavior: { kind: 'homing', seekRange: 260, turnRate: 0.15 },
    });

    runProjectileUpdate([projectile], [owner, enemy]);

    assert.ok(projectile.vy > 0);
    assert.equal(Number.isFinite(projectile.vx), true);
    assert.equal(Number.isFinite(projectile.vy), true);
  });

  it('damages nearby enemies when an explosive projectile hits', () => {
    const owner = makeUnit({ id: 'owner', team: 'player', x: 0, y: 0 });
    const directTarget = makeUnit({ id: 'direct', team: 'enemy', x: 20, y: 0, currentHealth: 100 });
    const splashTarget = makeUnit({ id: 'splash', team: 'enemy', x: 42, y: 16, currentHealth: 100 });
    const farTarget = makeUnit({ id: 'far', team: 'enemy', x: 180, y: 0, currentHealth: 100 });
    const projectile = makeProjectile({
      x: 10,
      y: 0,
      vx: 10,
      vy: 0,
      damage: 30,
      projectileBehavior: { kind: 'explosive', explosionRadius: 52, explosionDamageScale: 0.5 },
    });

    runProjectileUpdate([projectile], [owner, directTarget, splashTarget, farTarget]);

    assert.ok(directTarget.currentHealth < 100);
    assert.ok(splashTarget.currentHealth < 100);
    assert.equal(farTarget.currentHealth, 100);
  });

  it('keeps a beam projectile linked and applies damage over time after contact', () => {
    const owner = makeUnit({ id: 'owner', team: 'player', x: 0, y: 0 });
    const target = makeUnit({ id: 'target', team: 'enemy', x: 20, y: 0, currentHealth: 100 });
    const projectile = makeProjectile({
      x: 10,
      y: 0,
      vx: 10,
      vy: 0,
      damage: 24,
      projectileBehavior: { kind: 'beam', beamDuration: 3, beamTickDamageScale: 0.25, beamRange: 220 },
    });
    const particles: Particle[] = [];

    runProjectileUpdate([projectile], [owner, target], particles);
    const healthAfterContact = target.currentHealth;
    runProjectileUpdate([projectile], [owner, target], particles);

    assert.equal(projectile.active, true);
    assert.equal(projectile.beamTargetId, 'target');
    assert.ok(target.currentHealth < healthAfterContact);
    assert.ok(particles.some(particle => particle.kind === 'beam'));
  });
});
