import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type { RobotConfig } from '../types';
import { resolveFractalBodyRenderBudget, resolveFractalBodyVisualPlan } from './FractalBodyModules';

function makeConfig(overrides: Partial<RobotConfig> = {}): RobotConfig {
  return {
    id: 'unit-a',
    classId: 'agile',
    name: 'Unidad de prueba',
    health: 100,
    speed: 1.2,
    damage: 20,
    cooldown: 40,
    color: '#22d3ee',
    aggressiveness: 0.5,
    evasion: 0.2,
    radius: 12,
    weaponType: 'blaster',
    chassisType: 'light',
    locomotionType: 'thrusters',
    parts: { weapon: 'part_blaster' },
    weaponTarjets: ['tarjet_stream_driver', 'tarjet_kinetic_payload'],
    organs: [],
    behaviors: [],
    ...overrides,
  };
}

function hasModule(config: Partial<RobotConfig>, kind: string): boolean {
  return resolveFractalBodyVisualPlan(makeConfig(config)).modules.some(module => module.kind === kind);
}

describe('FractalBodyModules', () => {
  it('promotes the procedural fractal body as the primary silhouette', () => {
    const plan = resolveFractalBodyVisualPlan(makeConfig());

    assert.equal(plan.hideLegacyChassis, true);
    assert.equal(plan.modules.some(module => module.kind === 'faceted_core'), true);
    assert.equal(plan.modules.some(module => module.kind === 'hitbox_shell'), true);
    assert.equal(Number.isFinite(plan.visualHitboxRadius), true);
    assert.equal(plan.visualHitboxRadius >= 12, true);
  });

  it('adds visual modules from installed weapon tarjets without changing combat stats', () => {
    assert.equal(hasModule({ weaponTarjets: ['tarjet_nanoshield_pulse'] }, 'shield_orbit'), true);
    assert.equal(hasModule({ weaponTarjets: ['tarjet_edge_protocol'] }, 'melee_blades'), true);
    assert.equal(hasModule({ weaponTarjets: ['tarjet_parallel_triple'] }, 'parallel_lanes'), true);
    assert.equal(hasModule({ weaponTarjets: ['tarjet_stream_driver'] }, 'stream_spine'), true);
  });

  it('uses role and equipment to add readable tactical silhouette modules', () => {
    assert.equal(hasModule({ weaponType: 'gauss', classId: 'sniper', parts: { weapon: 'part_gauss' } }, 'weapon_rail'), true);
    assert.equal(hasModule({ classId: 'rescue', robotAbilities: ['nano_repair'] }, 'support_merkaba'), true);
    assert.equal(hasModule({ classId: 'summoner', robotAbilities: ['spawn_progeny'] }, 'swarm_nodes'), true);
    assert.equal(hasModule({ classId: 'controller', robotAbilities: ['gravity_well'] }, 'control_antenna'), true);
  });

  it('replaces legacy wheels and propulsors with fractal locomotion modules', () => {
    assert.equal(hasModule({ locomotionType: 'tracks' }, 'tri_treads'), true);
    assert.equal(hasModule({ locomotionType: 'thrusters' }, 'vector_thrusters'), true);
    assert.equal(hasModule({ locomotionType: 'bipedal' }, 'facet_legs'), true);
  });

  it('keeps module intensities bounded and deterministic', () => {
    const plan = resolveFractalBodyVisualPlan(makeConfig({
      classId: 'controller',
      weaponType: 'gauss',
      parts: { weapon: 'part_gauss' },
      robotAbilities: ['gravity_well', 'nano_repair'],
      weaponTarjets: ['tarjet_gauss_focus', 'tarjet_nanoshield_pulse'],
    }));

    plan.modules.forEach(module => {
      assert.equal(Number.isFinite(module.intensity), true);
      assert.equal(module.intensity >= 0, true);
      assert.equal(module.intensity <= 1, true);
    });
  });

  it('reduces decorative fractal work when the arena is crowded', () => {
    const calm = resolveFractalBodyRenderBudget({
      activeUnitCount: 8,
      projectileCount: 24,
      particleCount: 60,
      isPlayerUnit: true,
      isSelected: false,
    });
    const crowded = resolveFractalBodyRenderBudget({
      activeUnitCount: 38,
      projectileCount: 170,
      particleCount: 260,
      isPlayerUnit: false,
      isSelected: false,
    });

    assert.equal(calm.detail, 'full');
    assert.equal(crowded.detail, 'minimal');
    assert.equal(crowded.showHitboxShell, false);
    assert.ok(crowded.segmentStride > calm.segmentStride);
  });
});
