import type { AIReactionWeights } from '../types';
import type { ComboTacticalContext } from './ComboContextMemory';

export type ComboDoctrineDirectiveMode = 'auto' | 'prefer' | 'avoid';

export const COMBO_DOCTRINE_DIRECTIVE_LABELS: Record<ComboDoctrineDirectiveMode, string> = {
  auto: 'Auto',
  prefer: 'Preferir',
  avoid: 'Evitar',
};

const DIRECTIVE_BIAS: Record<ComboDoctrineDirectiveMode, number> = {
  auto: 0,
  prefer: 0.16,
  avoid: -0.16,
};

export function getComboDoctrineDirectiveKey(comboId: string, context: ComboTacticalContext): string {
  return `${comboId}:${context}`;
}

export function getComboDoctrineDirective(
  weights: Pick<AIReactionWeights, 'comboDoctrineDirectives'>,
  comboId: string,
  context: ComboTacticalContext,
): ComboDoctrineDirectiveMode {
  return weights.comboDoctrineDirectives?.[getComboDoctrineDirectiveKey(comboId, context)] ?? 'auto';
}

export function getComboDoctrineBias(
  weights: Pick<AIReactionWeights, 'comboDoctrineDirectives'>,
  comboId: string,
  context: ComboTacticalContext,
): number {
  return DIRECTIVE_BIAS[getComboDoctrineDirective(weights, comboId, context)];
}

export function setComboDoctrineDirective(
  weights: AIReactionWeights,
  comboId: string,
  context: ComboTacticalContext,
  mode: ComboDoctrineDirectiveMode,
): AIReactionWeights {
  if (!weights.comboDoctrineDirectives) {
    weights.comboDoctrineDirectives = {};
  }

  const key = getComboDoctrineDirectiveKey(comboId, context);
  if (mode === 'auto') {
    delete weights.comboDoctrineDirectives[key];
  } else {
    weights.comboDoctrineDirectives[key] = mode;
  }

  return weights;
}
