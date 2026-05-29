import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type { Particle, Projectile, RobotState } from '../types';
import { AbilityEffectExecutor, type AbilityEffectContext } from './AbilityEffectExecutor';

function makeRobot(overrides: Partial<RobotState> = {}): RobotState {
  return {
    id: 'unit-effect',
    name: 'Unidad de Prueba',
    classId: 'test',
    x: 120,
    y: 180,
    angle: 0,
    radius: 14,
    team: 'player',
    state: 'ACTIVE',
    health: 120,
    currentHealth: 120,
    speed: 1,
    damage: 24,
    cooldown: 40,
    currentCooldown: 0,
    color: '#22d3ee',
    aggressiveness: 0.5,
    evasion: 0.2,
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

function makeContext(overrides: Partial<AbilityEffectContext> = {}): AbilityEffectContext {
  const caster = overrides.caster ?? makeRobot();
  const target = overrides.target ?? null;
  const allUnits = overrides.allUnits ?? [caster, ...(target ? [target] : [])];

  return {
    caster,
    abilityId: 'temporal_shift',
    allUnits,
    target,
    targetAngle: 0,
    canvas: { width: 800, height: 600 } as HTMLCanvasElement,
    projectiles: [],
    particles: [],
    addFloatingText: () => {},
    getEffectiveHealthMax: unit => unit.health,
    ...overrides,
  };
}

function beamLength(particle: Particle): number {
  if (particle.endX === undefined || particle.endY === undefined) return 0;
  return Math.hypot(particle.endX - particle.x, particle.endY - particle.y);
}

describe('AbilityEffectExecutor visual contracts', () => {
  it('quantum leap still moves the caster when no target is available', () => {
    const caster = makeRobot({ x: 160, y: 200, angle: 0 });
    const particles: Particle[] = [];

    const result = AbilityEffectExecutor.execute(makeContext({
      caster,
      abilityId: 'quantum_leap',
      allUnits: [caster],
      target: null,
      targetAngle: 0,
      particles,
    }));

    assert.equal(result.handled, true);
    assert.equal(Number.isFinite(caster.x), true);
    assert.equal(Number.isFinite(caster.y), true);
    assert.ok(caster.x > 240, 'the dimensional visual must correspond to a real displacement');
    assert.ok(particles.some(particle => particle.kind === 'trail'), 'the leap keeps a visible trail');
  });

  it('temporal shift pairs its dimensional trail with real displacement', () => {
    const caster = makeRobot({ x: 160, y: 200 });
    const particles: Particle[] = [];

    AbilityEffectExecutor.execute(makeContext({
      caster,
      abilityId: 'temporal_shift',
      targetAngle: Math.PI / 2,
      particles,
    }));

    assert.equal(Number.isFinite(caster.x), true);
    assert.equal(Number.isFinite(caster.y), true);
    assert.ok(caster.y > 280);
    assert.ok(particles.some(particle => particle.kind === 'trail' && beamLength(particle) === 0));
  });

  it('kinetic burst creates damaging projectiles without a fake long hitscan beam', () => {
    const caster = makeRobot({ x: 160, y: 200, damage: 30 });
    const particles: Particle[] = [];
    const projectiles: Projectile[] = [];

    AbilityEffectExecutor.execute(makeContext({
      caster,
      abilityId: 'kinetic_burst',
      targetAngle: 0,
      particles,
      projectiles,
    }));

    assert.equal(projectiles.length, 1);
    assert.ok(projectiles[0].damage > 0);
    assert.ok(projectiles[0].vx > 0);

    const fakeLongAttackBeams = particles.filter(particle =>
      particle.kind === 'beam' && beamLength(particle) > 85
    );
    assert.equal(fakeLongAttackBeams.length, 0);
  });

  it('life drain only draws its tether after real damage is applied', () => {
    const caster = makeRobot({ x: 160, y: 200, currentHealth: 80, health: 120 });
    const target = makeRobot({
      id: 'enemy-effect',
      name: 'Enemigo de Prueba',
      team: 'enemy',
      x: 260,
      y: 200,
      currentHealth: 100,
      health: 100,
    });
    const particles: Particle[] = [];

    AbilityEffectExecutor.execute(makeContext({
      caster,
      abilityId: 'life_drain',
      allUnits: [caster, target],
      target,
      particles,
    }));

    assert.ok(target.currentHealth < 100);
    assert.ok(caster.currentHealth > 80);
    assert.ok(particles.some(particle => particle.kind === 'beam' && beamLength(particle) > 80));
  });
});
