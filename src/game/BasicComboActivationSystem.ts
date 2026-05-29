import type { AIBrain } from '../utils/AIBrain';
import type { ComboDefinition, ComboLearningOutcome, ComboLearningSnapshot, Particle, Projectile, RobotState } from '../types';
import type { CombatEventInput } from './CombatEventBus';

type LogType = 'info' | 'combat' | 'learning';

type ComboProcessor = (
  robot: RobotState,
  combo: ComboDefinition,
  log: (message: string, type: LogType) => void,
  projectiles: Projectile[],
  particles: Particle[],
  targetAngle: number,
  enemyCount: number,
  brain?: AIBrain,
) => void;

interface BasicComboRuntime {
  robot: RobotState;
  projectiles: Projectile[];
  particles: Particle[];
  targetAngle: number;
  enemyCount: number;
  threatCount?: number;
  brain?: AIBrain;
  log: (message: string, type: LogType) => void;
  addFloatingText: (x: number, y: number, text: string, color: string) => void;
  emitCombatEvent: (event: CombatEventInput) => void;
  processCombo: ComboProcessor;
  evaluateComboResult?: (robot: RobotState, comboId: string, result: ComboLearningOutcome) => void;
}

export interface StartBasicComboRequest extends BasicComboRuntime {
  combo: ComboDefinition;
}

export interface ContinueBasicComboRequest extends BasicComboRuntime {
  combo?: ComboDefinition;
}

export interface StartBasicComboResult {
  started: boolean;
}

export interface ContinueBasicComboResult {
  continued: boolean;
  reason?: 'missing_state' | 'already_finished' | 'missing_combo';
}

function processComboAndRecordCompletion(
  request: BasicComboRuntime,
  combo: ComboDefinition,
): void {
  const {
    robot,
    projectiles,
    particles,
    targetAngle,
    enemyCount,
    brain,
    log,
    processCombo,
    evaluateComboResult,
    threatCount = 0,
  } = request;
  const snapshot = robot.comboState?.learningSnapshot ?? captureComboLearningSnapshot(robot, enemyCount, threatCount);
  if (robot.comboState && !robot.comboState.learningSnapshot) {
    robot.comboState.learningSnapshot = snapshot;
  }
  const wasFinished = robot.comboState?.isFinished ?? true;

  processCombo(robot, combo, log, projectiles, particles, targetAngle, enemyCount, brain);

  const finishedCleanly = !wasFinished && robot.comboState?.isFinished === true && robot.comboState.isFailed !== true;
  if (finishedCleanly) {
    evaluateComboResult?.(robot, combo.id, resolveCompletedComboOutcome(robot, combo, snapshot, threatCount));
  }
}

function getHealthRatio(robot: RobotState): number {
  const maxHealth = Math.max(1, robot.health || robot.currentHealth || 1);
  return Math.max(0, Math.min(1, robot.currentHealth / maxHealth));
}

function captureComboLearningSnapshot(
  robot: RobotState,
  enemyCount: number,
  threatCount: number,
): ComboLearningSnapshot {
  return {
    kills: robot.lastKillsInWindow || 0,
    damageDealt: robot.lastDamageDealtInWindow || 0,
    damageTaken: robot.lastDamageTakenInWindow || 0,
    healthRatio: getHealthRatio(robot),
    enemyCount,
    threatCount,
  };
}

function resolveCompletedComboOutcome(
  robot: RobotState,
  combo: ComboDefinition,
  snapshot: ComboLearningSnapshot,
  currentThreatCount: number,
): ComboLearningOutcome {
  const killsGained = (robot.lastKillsInWindow || 0) - snapshot.kills;
  if (killsGained > 0) {
    return 'kill';
  }

  const defensiveCombo = combo.tags.some(tag =>
    tag === 'survival' || tag === 'flank' || tag === 'stealth' || tag === 'mobility',
  );
  const wasUnderPressure =
    snapshot.threatCount > 0 ||
    currentThreatCount > 0 ||
    snapshot.healthRatio <= 0.4 ||
    snapshot.enemyCount >= 3;

  if (defensiveCombo && wasUnderPressure) {
    return 'evade';
  }

  return 'completed';
}

export function startBasicCombo(request: StartBasicComboRequest): StartBasicComboResult {
  const {
    robot,
    combo,
    log,
    addFloatingText,
    emitCombatEvent,
  } = request;

  addFloatingText(robot.x, robot.y - 40, `* ${combo.name}`, '#c084fc');
  log(`[COMBO] ${robot.name} inicia: ${combo.name}`, 'combat');

  robot.comboState = {
    comboId: combo.id,
    comboName: combo.name,
    currentStepIndex: 0,
    stepTimer: 0,
    isFinished: false,
    isFailed: false,
    learningSnapshot: captureComboLearningSnapshot(robot, request.enemyCount, request.threatCount ?? 0),
  };

  emitCombatEvent({
    type: 'combo_started',
    sourceId: robot.id,
    sourceName: robot.name,
    comboId: combo.id,
    comboName: combo.name,
    message: `${robot.name} inicia ${combo.name}`,
    tags: ['basic_combo'],
  });

  processComboAndRecordCompletion(request, combo);

  return { started: true };
}

export function continueBasicCombo(request: ContinueBasicComboRequest): ContinueBasicComboResult {
  const {
    robot,
    combo,
  } = request;

  if (!robot.comboState) {
    return { continued: false, reason: 'missing_state' };
  }

  if (robot.comboState.isFinished) {
    return { continued: false, reason: 'already_finished' };
  }

  if (!combo) {
    robot.comboState.isFinished = true;
    return { continued: false, reason: 'missing_combo' };
  }

  processComboAndRecordCompletion(request, combo);
  return { continued: true };
}
