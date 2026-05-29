import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type { ProceduralBodyState, RobotConfig } from '../types';
import { createFractalRenderRobot } from './FractalUnitRenderer';

function makeConfig(overrides: Partial<RobotConfig> = {}): RobotConfig {
  return {
    id: 'unit-a',
    classId: 'sniper',
    name: 'Francotirador de prueba',
    health: 120,
    speed: 1.2,
    damage: 24,
    cooldown: 38,
    color: '#38bdf8',
    aggressiveness: 0.62,
    evasion: 0.36,
    radius: 13,
    chassisType: 'light',
    weaponType: 'gauss',
    locomotionType: 'thrusters',
    proceduralProfile: 'sniper_stabilizer',
    weaponTarjets: ['tarjet_gauss_focus', 'tarjet_parallel_dual'],
    parts: {
      system: 'part_chronos_core',
      weapon: 'part_gauss',
      movement: 'part_thrusters',
    },
    robotAbilities: ['phase_barrier'],
    organs: [],
    behaviors: [],
    ...overrides,
  };
}

describe('FractalUnitRenderer', () => {
  it('builds a render robot from the same config used by Arena and Vivero', () => {
    const proceduralBody = {
      profile: 'sniper_stabilizer',
      segments: [],
      hoverOffset: 0,
      age: 12,
    } satisfies ProceduralBodyState;

    const renderRobot = createFractalRenderRobot(makeConfig(), {
      x: 140,
      y: 220,
      angle: Math.PI / 4,
      speed: 0.8,
      isDashing: true,
      proceduralBody,
      activeEvent: 'impact',
      eventTimer: 8,
    });

    assert.equal(renderRobot.id, 'unit-a');
    assert.equal(renderRobot.team, 'player');
    assert.equal(renderRobot.state, 'ACTIVE');
    assert.equal(renderRobot.x, 140);
    assert.equal(renderRobot.y, 220);
    assert.equal(renderRobot.angle, Math.PI / 4);
    assert.equal(renderRobot.proceduralProfile, 'sniper_stabilizer');
    assert.equal(renderRobot.weaponTarjets?.includes('tarjet_parallel_dual'), true);
    assert.deepEqual(renderRobot.parts, {
      system: 'part_chronos_core',
      weapon: 'part_gauss',
      movement: 'part_thrusters',
    });
    assert.equal(renderRobot.proceduralBody, proceduralBody);
    assert.equal(renderRobot.damageFlashTimer, 8);
  });

  it('keeps a safe render fallback without inventing a different body', () => {
    const renderRobot = createFractalRenderRobot(makeConfig({ color: '#a855f7', radius: 10 }), {
      x: Number.NaN,
      y: Number.POSITIVE_INFINITY,
      angle: Number.NaN,
    });

    assert.equal(Number.isFinite(renderRobot.x), true);
    assert.equal(Number.isFinite(renderRobot.y), true);
    assert.equal(Number.isFinite(renderRobot.angle), true);
    assert.equal(renderRobot.color, '#a855f7');
    assert.equal(renderRobot.radius, 10);
  });
});
