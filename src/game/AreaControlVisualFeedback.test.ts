import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type { Particle, RobotState } from '../types';
import {
  getAreaControlVisualIntensity,
  spawnAreaControlVisual,
} from './AreaControlVisualFeedback';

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
    ...overrides,
  } as RobotState;
}

describe('AreaControlVisualFeedback', () => {
  it('marks a control caster and emits zone, warning, and directional particles', () => {
    const caster = makeUnit();
    const affected = [makeUnit({ id: 'e1', team: 'enemy', x: 150 })];
    const particles: Particle[] = [];

    spawnAreaControlVisual({
      caster,
      particles,
      controlKind: 'emp',
      radius: 150,
      affectedUnits: affected,
    });

    assert.equal((caster as any).__areaControlKind, 'emp');
    assert.ok((caster as any).__areaControlPulseTimer > 0);
    assert.ok(particles.some(p => p.kind === 'ring'));
    assert.ok(particles.some(p => p.kind === 'hex'));
    assert.ok(particles.some(p => p.kind === 'beam'));
    assert.ok(particles.some(p => p.kind === 'scanline'));
    assert.equal((affected[0] as any).__controlAffectedKind, 'emp');
  });

  it('renders gravity and implosion as inward pressure instead of a generic burst', () => {
    const caster = makeUnit();
    const particles: Particle[] = [];

    spawnAreaControlVisual({
      caster,
      particles,
      controlKind: 'implosion',
      radius: 230,
      centerX: 210,
      centerY: 190,
    });

    assert.equal((caster as any).__areaControlKind, 'implosion');
    assert.ok(particles.filter(p => p.kind === 'beam').length >= 6);
    assert.ok(particles.some(p => p.kind === 'sigil'));
    assert.ok(particles.some(p => p.vx !== 0 || p.vy !== 0));
  });

  it('does not place readable debug labels inside control-zone particles', () => {
    const caster = makeUnit();
    const particles: Particle[] = [];

    spawnAreaControlVisual({
      caster,
      particles,
      controlKind: 'slow',
      radius: 200,
    });
    spawnAreaControlVisual({
      caster,
      particles,
      controlKind: 'implosion',
      radius: 230,
    });

    assert.equal(particles.some(p => p.label), false);
  });

  it('keeps control intensity bounded by radius and affected count', () => {
    assert.equal(getAreaControlVisualIntensity(0, 0), 0.35);
    assert.equal(getAreaControlVisualIntensity(160, 1), 0.85);
    assert.equal(getAreaControlVisualIntensity(600, 12), 1.5);
  });
});
