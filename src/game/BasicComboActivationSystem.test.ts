import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type { ComboDefinition, Particle, Projectile, RobotState } from '../types';
import type { CombatEventInput } from './CombatEventBus';
import { continueBasicCombo, startBasicCombo } from './BasicComboActivationSystem';

function makeRobot(overrides: Partial<RobotState> = {}): RobotState {
  return {
    id: 'unit-combo',
    name: 'Unidad Combo',
    classId: 'test',
    x: 100,
    y: 120,
    angle: 0,
    radius: 12,
    team: 'player',
    state: 'ACTIVE',
    health: 100,
    currentHealth: 100,
    speed: 1,
    damage: 15,
    cooldown: 40,
    currentCooldown: 0,
    color: '#22d3ee',
    aggressiveness: 0.5,
    evasion: 0.2,
    overload: 100,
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

function makeCombo(overrides: Partial<ComboDefinition> = {}): ComboDefinition {
  return {
    id: 'combo-test',
    name: 'Cadena de Prueba',
    steps: [{ action: 'shoot', ovrCost: 5 }],
    totalOvrCost: 5,
    tags: ['burst'],
    isActive: true,
    isFavorite: false,
    learnedWeight: 0,
    synergyScore: 0.5,
    ...overrides,
  };
}

function makeRuntime() {
  const events: CombatEventInput[] = [];
  const logs: string[] = [];
  const floatingTexts: string[] = [];
  const processed: string[] = [];
  const learnedOutcomes: string[] = [];
  const projectiles: Projectile[] = [];
  const particles: Particle[] = [];

  return {
    calls: { events, logs, floatingTexts, processed, learnedOutcomes, projectiles, particles },
    deps: {
      emitCombatEvent: (event: CombatEventInput) => events.push(event),
      log: (message: string) => logs.push(message),
      addFloatingText: (_x: number, _y: number, text: string) => floatingTexts.push(text),
      processCombo: (_robot: RobotState, combo: ComboDefinition) => processed.push(combo.id),
      evaluateComboResult: (_robot: RobotState, comboId: string, result: string) =>
        learnedOutcomes.push(`${comboId}:${result}`),
      projectiles,
      particles,
      targetAngle: 0,
      enemyCount: 3,
      threatCount: 0,
    },
  };
}

describe('BasicComboActivationSystem', () => {
  it('starts a basic combo and delegates first step processing', () => {
    const robot = makeRobot();
    const combo = makeCombo();
    const { calls, deps } = makeRuntime();

    const result = startBasicCombo({
      robot,
      combo,
      ...deps,
    });

    assert.equal(result.started, true);
    assert.equal(robot.comboState?.comboId, 'combo-test');
    assert.equal(robot.comboState?.currentStepIndex, 0);
    assert.equal(robot.comboState?.isFinished, false);
    assert.deepEqual(calls.processed, ['combo-test']);
    assert.equal(calls.events[0].type, 'combo_started');
    assert.ok(calls.logs.some(message => message.includes('[COMBO]')));
    assert.ok(calls.floatingTexts.some(text => text.includes(combo.name)));
  });

  it('continues an active combo without recreating its state', () => {
    const combo = makeCombo();
    const robot = makeRobot({
      comboState: {
        comboId: combo.id,
        comboName: combo.name,
        currentStepIndex: 1,
        stepTimer: 0,
        isFinished: false,
        isFailed: false,
      },
    });
    const { calls, deps } = makeRuntime();

    const result = continueBasicCombo({
      robot,
      combo,
      ...deps,
    });

    assert.equal(result.continued, true);
    assert.equal(robot.comboState?.currentStepIndex, 1);
    assert.deepEqual(calls.events, []);
    assert.deepEqual(calls.processed, ['combo-test']);
  });

  it('records a completed learning outcome when a combo finishes without failing', () => {
    const combo = makeCombo();
    const robot = makeRobot({
      comboState: {
        comboId: combo.id,
        comboName: combo.name,
        currentStepIndex: 1,
        stepTimer: 0,
        isFinished: false,
        isFailed: false,
      },
    });
    const { calls, deps } = makeRuntime();

    const result = continueBasicCombo({
      robot,
      combo,
      ...deps,
      processCombo: (unit, processedCombo) => {
        calls.processed.push(processedCombo.id);
        unit.comboState!.isFinished = true;
        unit.comboState!.isFailed = false;
      },
    });

    assert.equal(result.continued, true);
    assert.deepEqual(calls.learnedOutcomes, ['combo-test:completed']);
  });

  it('records a kill outcome when a finished combo gains a neutralization', () => {
    const combo = makeCombo({ tags: ['burst'] });
    const robot = makeRobot();
    const { calls, deps } = makeRuntime();

    const result = startBasicCombo({
      robot,
      combo,
      ...deps,
      processCombo: (unit, processedCombo) => {
        calls.processed.push(processedCombo.id);
        unit.lastKillsInWindow = (unit.lastKillsInWindow || 0) + 1;
        unit.comboState!.isFinished = true;
        unit.comboState!.isFailed = false;
      },
    });

    assert.equal(result.started, true);
    assert.deepEqual(calls.learnedOutcomes, ['combo-test:kill']);
  });

  it('records an evade outcome when a defensive combo finishes under pressure', () => {
    const combo = makeCombo({ tags: ['survival'] });
    const robot = makeRobot({ currentHealth: 30, health: 100 });
    const { calls, deps } = makeRuntime();

    const result = startBasicCombo({
      robot,
      combo,
      ...deps,
      threatCount: 2,
      processCombo: (unit, processedCombo) => {
        calls.processed.push(processedCombo.id);
        unit.comboState!.isFinished = true;
        unit.comboState!.isFailed = false;
      },
    });

    assert.equal(result.started, true);
    assert.deepEqual(calls.learnedOutcomes, ['combo-test:evade']);
  });

  it('marks an orphan combo state as finished when its definition is missing', () => {
    const robot = makeRobot({
      comboState: {
        comboId: 'missing-combo',
        comboName: 'Combo Perdido',
        currentStepIndex: 0,
        stepTimer: 0,
        isFinished: false,
        isFailed: false,
      },
    });
    const { calls, deps } = makeRuntime();

    const result = continueBasicCombo({
      robot,
      combo: undefined,
      ...deps,
    });

    assert.equal(result.continued, false);
    assert.equal(result.reason, 'missing_combo');
    assert.equal(robot.comboState?.isFinished, true);
    assert.deepEqual(calls.processed, []);
  });
});
