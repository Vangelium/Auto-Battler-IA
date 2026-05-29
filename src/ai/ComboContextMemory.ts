import type { AIReactionWeights, ComboLearningOutcome, ComboLearningSnapshot, RobotState, ThreatAnalysis } from '../types';

export type ComboTacticalContext = 'pressure' | 'swarm' | 'stable';

const MIN_CONTEXT_BIAS = -0.18;
const MAX_CONTEXT_BIAS = 0.25;

function clampContextBias(value: number): number {
  return Math.max(MIN_CONTEXT_BIAS, Math.min(MAX_CONTEXT_BIAS, value));
}

function getContextKey(comboId: string, context: ComboTacticalContext): string {
  return `${comboId}:${context}`;
}

function outcomeDelta(outcome: ComboLearningOutcome): number {
  if (outcome === 'kill') return 0.06;
  if (outcome === 'evade') return 0.045;
  if (outcome === 'completed') return 0.018;
  if (outcome === 'waste') return -0.018;
  if (outcome === 'interrupted') return -0.035;
  if (outcome === 'lethal') return -0.05;
  return 0;
}

export function resolveComboContextFromSnapshot(snapshot: ComboLearningSnapshot): ComboTacticalContext {
  if (snapshot.threatCount > 0 || snapshot.healthRatio <= 0.4) {
    return 'pressure';
  }

  if (snapshot.enemyCount >= 4) {
    return 'swarm';
  }

  return 'stable';
}

export function resolveComboContextFromLiveState(
  robot: RobotState,
  threats: ThreatAnalysis[],
): ComboTacticalContext {
  const hpRatio = robot.health > 0 ? robot.currentHealth / robot.health : 1;
  const visibleEnemyCount = robot.visibleEnemyCount ?? 0;

  if (threats.length > 0 || hpRatio <= 0.4) {
    return 'pressure';
  }

  if (visibleEnemyCount >= 4) {
    return 'swarm';
  }

  return 'stable';
}

export function recordComboContextOutcome(
  weights: AIReactionWeights,
  comboId: string,
  context: ComboTacticalContext,
  outcome: ComboLearningOutcome,
): number {
  if (!weights.comboContextWeights) {
    weights.comboContextWeights = {};
  }

  const key = getContextKey(comboId, context);
  const nextValue = clampContextBias((weights.comboContextWeights[key] || 0) + outcomeDelta(outcome));
  weights.comboContextWeights[key] = nextValue;
  return nextValue;
}

export function getComboContextBias(
  weights: AIReactionWeights,
  comboId: string,
  context: ComboTacticalContext,
): number {
  return weights.comboContextWeights?.[getContextKey(comboId, context)] || 0;
}
