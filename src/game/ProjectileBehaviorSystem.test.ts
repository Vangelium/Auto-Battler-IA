import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type { Projectile, RobotState } from '../types';
import {
  applyHomingGuidance,
  attachBeamLink,
  resolveBeamTick,
  resolveExplosionHits,
} from './ProjectileBehaviorSystem';

function makeUnit(overrides: Partial<RobotState> = {}): RobotState {
  return {
    id: 'unit-a',
    name: 'Unidad',
    classId: 'test',
    x: 100,
    y: 100,
    angle: 0,
    radius: 10,
    team: 'player',
    state: 'ACTIVE',
    health: 100,
    currentHealth: 100,
    speed: 1,
    damage: 20,
    cooldown: 60,
    currentCooldown: 0,
    color: '#22d3ee',
    aggressiveness: 0.5,
    evasion: 0.4,
    behaviors: [],
    organs: [],
    energy: 100,
    maxEnergy: 100,
    resonanceLevel: 0,
    recentActions: [],
    currentActionWindow: 0,
    lastKillsInWindow: 0,
    lastDamageDealtInWindow: 0,
    lastDamageTakenInWindow: 0,
    lastKnockbackDealtInWindow: 0,
    ...overrides,
  } as unknown as RobotState;
}

function makeProjectile(overrides: Partial<Projectile> = {}): Projectile {
  return {
    id: 'projectile-a',
    x: 100,
    y: 100,
    vx: 10,
    vy: 0,
    damage: 30,
    ownerId: 'owner',
    active: true,
    color: '#facc15',
    weaponType: 'blaster',
    radius: 4,
    life: 100,
    ...overrides,
  };
}

describe('ProjectileBehaviorSystem', () => {
  it('guides a projectile toward the nearest enemy while preserving speed', () => {
    const projectile = makeProjectile({
      projectileBehavior: { kind: 'homing', seekRange: 280, turnRate: 0.25 },
    });
    const owner = makeUnit({ id: 'owner', team: 'player', x: 80, y: 100 });
    const enemy = makeUnit({ id: 'enemy', team: 'enemy', x: 160, y: 180 });

    const beforeSpeed = Math.hypot(projectile.vx, projectile.vy);
    const guided = applyHomingGuidance(projectile, owner, [owner, enemy]);
    const afterSpeed = Math.hypot(projectile.vx, projectile.vy);

    assert.equal(guided, true);
    assert.ok(projectile.vy > 0);
    assert.ok(projectile.vx > 0);
    assert.ok(Math.abs(afterSpeed - beforeSpeed) < 0.0001);
  });

  it('ignores allies and enemies outside homing range', () => {
    const projectile = makeProjectile({
      projectileBehavior: { kind: 'homing', seekRange: 80, turnRate: 0.5 },
    });
    const owner = makeUnit({ id: 'owner', team: 'player', x: 80, y: 100 });
    const ally = makeUnit({ id: 'ally', team: 'player', x: 130, y: 180 });
    const farEnemy = makeUnit({ id: 'far-enemy', team: 'enemy', x: 500, y: 500 });

    const guided = applyHomingGuidance(projectile, owner, [owner, ally, farEnemy]);

    assert.equal(guided, false);
    assert.equal(projectile.vx, 10);
    assert.equal(projectile.vy, 0);
  });

  it('resolves explosion splash only against nearby enemies, excluding the direct target', () => {
    const projectile = makeProjectile({
      projectileBehavior: { kind: 'explosive', explosionRadius: 90, explosionDamageScale: 0.5 },
      damage: 40,
    });
    const owner = makeUnit({ id: 'owner', team: 'player' });
    const directTarget = makeUnit({ id: 'direct', team: 'enemy', x: 120, y: 100 });
    const nearbyEnemy = makeUnit({ id: 'nearby', team: 'enemy', x: 160, y: 100 });
    const farEnemy = makeUnit({ id: 'far', team: 'enemy', x: 300, y: 100 });
    const ally = makeUnit({ id: 'ally', team: 'player', x: 140, y: 100 });

    const hits = resolveExplosionHits(projectile, owner, directTarget, [
      owner,
      directTarget,
      nearbyEnemy,
      farEnemy,
      ally,
    ]);

    assert.equal(hits.length, 1);
    assert.equal(hits[0].target.id, 'nearby');
    assert.ok(hits[0].damage > 0);
    assert.ok(hits[0].damage < projectile.damage);
  });

  it('locks a beam projectile to one target and resolves finite damage ticks', () => {
    const projectile = makeProjectile({
      projectileBehavior: { kind: 'beam', beamDuration: 4, beamTickDamageScale: 0.12, beamRange: 260 },
      damage: 50,
    });
    const owner = makeUnit({ id: 'owner', team: 'player', x: 100, y: 100 });
    const target = makeUnit({ id: 'target', team: 'enemy', x: 150, y: 100 });

    const attached = attachBeamLink(projectile, target);
    const tick = resolveBeamTick(projectile, owner, [owner, target]);

    assert.equal(attached, true);
    assert.equal(projectile.beamTargetId, 'target');
    assert.equal(tick?.target.id, 'target');
    assert.equal(tick?.damage, 6);
    assert.equal(projectile.beamTicksRemaining, 3);
    assert.equal(projectile.x, target.x);
    assert.equal(projectile.y, target.y);
  });
});
