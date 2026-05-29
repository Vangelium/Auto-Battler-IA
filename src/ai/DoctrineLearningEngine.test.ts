import assert from 'node:assert/strict';
import { beforeEach, describe, it } from 'node:test';
import type { RobotState } from '../types';
import {
  getDoctrineLearningBias,
  recordDoctrineOutcome,
  resetDoctrineLearningMemory,
} from './DoctrineLearningEngine';

function makeRobot(overrides: Partial<RobotState> = {}): RobotState {
  return {
    id: 'unit-learning',
    name: 'Unidad Aprendiz',
    classId: 'agile',
    soulId: 'S-LEARN',
    lineageId: 'L-NOX',
    x: 0,
    y: 0,
    angle: 0,
    radius: 10,
    team: 'player',
    state: 'ACTIVE',
    health: 100,
    currentHealth: 100,
    speed: 1,
    damage: 10,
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

describe('DoctrineLearningEngine', () => {
  beforeEach(() => {
    resetDoctrineLearningMemory();
  });

  it('starts neutral and rewards confirmed synergy success', () => {
    const robot = makeRobot();

    assert.equal(getDoctrineLearningBias(robot, 'protocolo_emboscada'), 0);

    recordDoctrineOutcome(robot, 'protocolo_emboscada', 'setup_confirmed', 1000);
    const setupBias = getDoctrineLearningBias(robot, 'protocolo_emboscada');
    assert.ok(setupBias > 0, 'confirmed setup should create a small positive bias');

    recordDoctrineOutcome(robot, 'protocolo_emboscada', 'synergy_triggered', 1500);
    const successBias = getDoctrineLearningBias(robot, 'protocolo_emboscada');
    assert.ok(successBias > setupBias, 'real combo success should be more valuable than setup');
  });

  it('penalizes expired or blocked doctrine windows without overcorrecting', () => {
    const robot = makeRobot();

    recordDoctrineOutcome(robot, 'implosion_controlada', 'blocked', 2000);
    recordDoctrineOutcome(robot, 'implosion_controlada', 'expired', 2600);

    const bias = getDoctrineLearningBias(robot, 'implosion_controlada');
    assert.ok(bias < 0, 'blocked and expired windows should reduce trust');
    assert.ok(bias >= -0.25, 'negative learning should stay clamped');
  });

  it('keeps learning nudges bounded so rules still matter', () => {
    const robot = makeRobot();

    for (let i = 0; i < 20; i++) {
      recordDoctrineOutcome(robot, 'pulso_colmena', 'synergy_triggered', 3000 + i);
    }

    const bias = getDoctrineLearningBias(robot, 'pulso_colmena');
    assert.ok(bias <= 0.35, 'positive learning must stay bounded');
  });
});
