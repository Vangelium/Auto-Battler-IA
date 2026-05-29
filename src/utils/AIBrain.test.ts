import assert from 'node:assert/strict';
import { beforeEach, describe, it } from 'node:test';
import type { ComboDefinition, RobotState } from '../types';
import { AIBrain } from './AIBrain';

function makeCombo(overrides: Partial<ComboDefinition> = {}): ComboDefinition {
  return {
    id: 'combo-completed',
    name: 'Secuencia Completada',
    steps: [{ action: 'shoot', ovrCost: 5 }],
    totalOvrCost: 5,
    tags: ['utility'],
    isActive: true,
    isFavorite: false,
    learnedWeight: 0,
    synergyScore: 0.5,
    ...overrides,
  };
}

function makeRobot(combo: ComboDefinition): RobotState {
  return {
    id: 'brain-unit',
    name: 'Unidad Cerebro',
    classId: 'brain-test',
    x: 0,
    y: 0,
    angle: 0,
    radius: 12,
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
    evasion: 0.5,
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
    combos: [combo],
  } as unknown as RobotState;
}

describe('AIBrain combo learning', () => {
  beforeEach(() => {
    const storage = new Map<string, string>();
    Object.defineProperty(globalThis, 'localStorage', {
      configurable: true,
      value: {
        getItem: (key: string) => storage.get(key) ?? null,
        setItem: (key: string, value: string) => storage.set(key, value),
        removeItem: (key: string) => storage.delete(key),
        clear: () => storage.clear(),
      },
    });
  });

  it('rewards a completed combo softly without treating it as a kill', () => {
    const combo = makeCombo();
    const robot = makeRobot(combo);
    const brain = new AIBrain('brain-completed-test');

    brain.evaluateComboResult(robot, combo.id, 'completed');

    assert.equal(combo.learnedWeight, 3);
    assert.equal(combo.isActive, true);
  });

  it('stores combo learning in the tactical context where it happened', () => {
    const combo = makeCombo({ id: 'combo-stable-burst', tags: ['burst'] });
    const robot = makeRobot(combo);
    robot.comboState = {
      comboId: combo.id,
      comboName: combo.name,
      currentStepIndex: 1,
      stepTimer: 0,
      isFinished: true,
      isFailed: false,
      learningSnapshot: {
        kills: 0,
        damageDealt: 0,
        damageTaken: 0,
        healthRatio: 1,
        enemyCount: 1,
        threatCount: 0,
      },
    };
    const brain = new AIBrain('brain-context-test');

    brain.evaluateComboResult(robot, combo.id, 'kill');

    assert.ok((brain.weights.comboContextWeights?.['combo-stable-burst:stable'] || 0) > 0);
  });

  it('uses player doctrine directives as a soft combo preference in the current context', () => {
    const avoid = makeCombo({ id: 'combo-avoid', name: 'Ruta Evitada' });
    const prefer = makeCombo({ id: 'combo-prefer', name: 'Ruta Preferida' });
    const robot = makeRobot(avoid);
    robot.combos = [avoid, prefer];
    robot.visibleEnemyCount = 1;
    const brain = new AIBrain('brain-directive-test');
    brain.weights.comboDoctrineDirectives = {
      'combo-avoid:stable': 'avoid',
      'combo-prefer:stable': 'prefer',
    };
    const originalRandom = Math.random;
    Math.random = () => 0.01;

    try {
      const selected = brain.decideCombo(robot, [], robot.combos, true);

      assert.equal(selected?.id, 'combo-prefer');
    } finally {
      Math.random = originalRandom;
    }
  });
});
