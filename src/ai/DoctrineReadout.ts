import type { AIReactionWeights, ComboDefinition } from '../types';
import type { ComboTacticalContext } from './ComboContextMemory';
import {
  COMBO_DOCTRINE_DIRECTIVE_LABELS,
  getComboDoctrineDirective,
  getComboDoctrineDirectiveKey,
  type ComboDoctrineDirectiveMode,
} from './DoctrineDirectiveEngine';

const CONTEXT_MAX_ABS_BIAS = 0.25;
const CONTEXT_ORDER: ComboTacticalContext[] = ['pressure', 'swarm', 'stable'];

const CONTEXT_LABELS: Record<ComboTacticalContext, string> = {
  pressure: 'Presion',
  swarm: 'Enjambre',
  stable: 'Estable',
};

const POLARITY_LABELS: Record<DoctrinePolarity, string> = {
  trusted: 'Confianza',
  neutral: 'Silencio',
  penalized: 'Tension',
};

export type DoctrinePolarity = 'trusted' | 'neutral' | 'penalized';

export interface DoctrineContextReadout {
  context: ComboTacticalContext;
  label: string;
  score: number;
  confidencePercent: number;
  polarity: DoctrinePolarity;
  polarityLabel: string;
}

export interface DoctrineSignalReadout extends DoctrineContextReadout {
  comboId: string;
  comboName: string;
  directiveKey: string;
  directiveMode: ComboDoctrineDirectiveMode;
  directiveLabel: string;
  source: 'learned' | 'directive' | 'available';
}

export interface DoctrineReadout {
  hasSignals: boolean;
  hasEditableSignals: boolean;
  editableComboCount: number;
  summary: string;
  contexts: DoctrineContextReadout[];
  signals: DoctrineSignalReadout[];
}

interface BrowserLikeStorage {
  getItem(key: string): string | null;
}

export interface DoctrineReadoutOptions {
  comboNames?: Record<string, string>;
  availableCombos?: Pick<ComboDefinition, 'id' | 'name' | 'isActive'>[];
  maxSignals?: number;
}

function confidencePercent(score: number): number {
  return Math.round(Math.min(1, Math.abs(score) / CONTEXT_MAX_ABS_BIAS) * 100);
}

function polarity(score: number): DoctrinePolarity {
  if (score > 0.001) return 'trusted';
  if (score < -0.001) return 'penalized';
  return 'neutral';
}

function titleCase(value: string): string {
  return value
    .split(/\s+/)
    .filter(Boolean)
    .map(word => `${word.charAt(0).toUpperCase()}${word.slice(1).toLowerCase()}`)
    .join(' ');
}

function resolveComboName(comboId: string, comboNames: Record<string, string> = {}): string {
  const explicitName = comboNames[comboId]?.trim();
  if (explicitName) return explicitName;

  const generatedMatch = comboId.match(/^combo_\d+_([a-z0-9]+)$/i);
  if (generatedMatch) return `Patron doctrinal ${generatedMatch[1].toUpperCase()}`;

  const cleaned = comboId
    .replace(/^combo[_-]?/i, '')
    .replace(/[_-]+/g, ' ')
    .trim();

  return cleaned ? titleCase(cleaned) : 'Patron doctrinal';
}

function getPolarityLabel(score: number): string {
  return POLARITY_LABELS[polarity(score)];
}

function parseContextKey(key: string): { comboId: string; context: ComboTacticalContext } | null {
  const separatorIndex = key.lastIndexOf(':');
  if (separatorIndex <= 0) return null;

  const comboId = key.slice(0, separatorIndex);
  const context = key.slice(separatorIndex + 1) as ComboTacticalContext;
  if (!CONTEXT_ORDER.includes(context)) return null;

  return { comboId, context };
}

function createSignal(
  weights: Pick<AIReactionWeights, 'comboDoctrineDirectives'> | null | undefined,
  comboId: string,
  context: ComboTacticalContext,
  score: number,
  comboNames: Record<string, string> | undefined,
  source: DoctrineSignalReadout['source'],
): DoctrineSignalReadout {
  const directiveMode = getComboDoctrineDirective(weights ?? {}, comboId, context);
  return {
    comboId,
    comboName: resolveComboName(comboId, comboNames),
    directiveKey: getComboDoctrineDirectiveKey(comboId, context),
    directiveMode,
    directiveLabel: COMBO_DOCTRINE_DIRECTIVE_LABELS[directiveMode],
    context,
    label: CONTEXT_LABELS[context],
    score,
    confidencePercent: confidencePercent(score),
    polarity: polarity(score),
    polarityLabel: getPolarityLabel(score),
    source,
  };
}

export function buildDoctrineReadout(
  weights?: Pick<AIReactionWeights, 'comboContextWeights' | 'comboDoctrineDirectives'> | null,
  options: DoctrineReadoutOptions = {},
): DoctrineReadout {
  const comboContextWeights = weights?.comboContextWeights ?? {};
  const maxSignals = options.maxSignals ?? 4;
  const contextScores: Record<ComboTacticalContext, number> = {
    pressure: 0,
    swarm: 0,
    stable: 0,
  };

  const learnedSignals = Object.entries(comboContextWeights)
    .map(([key, score]) => {
      const parsed = parseContextKey(key);
      if (!parsed) return null;
      contextScores[parsed.context] += score;
      return createSignal(weights, parsed.comboId, parsed.context, score, options.comboNames, 'learned');
    })
    .filter((signal): signal is DoctrineSignalReadout => Boolean(signal))
    .sort((left, right) => Math.abs(right.score) - Math.abs(left.score));

  const seenSignalKeys = new Set(learnedSignals.map(signal => signal.directiveKey));

  const directiveSignals = Object.keys(weights?.comboDoctrineDirectives ?? {})
    .map(key => {
      const parsed = parseContextKey(key);
      if (!parsed || seenSignalKeys.has(key)) return null;
      seenSignalKeys.add(key);
      return createSignal(weights, parsed.comboId, parsed.context, 0, options.comboNames, 'directive');
    })
    .filter((signal): signal is DoctrineSignalReadout => Boolean(signal));

  const activeAvailableCombos = (options.availableCombos ?? []).filter(combo => combo.isActive !== false);
  const availableSignals = activeAvailableCombos
    .flatMap(combo => {
      return CONTEXT_ORDER.map(context => {
        const key = getComboDoctrineDirectiveKey(combo.id, context);
        if (seenSignalKeys.has(key)) return null;
        seenSignalKeys.add(key);
        return createSignal(
          weights,
          combo.id,
          context,
          0,
          { ...options.comboNames, [combo.id]: combo.name },
          'available',
        );
      });
    })
    .filter((signal): signal is DoctrineSignalReadout => Boolean(signal));

  const signals = [...learnedSignals, ...directiveSignals, ...availableSignals].slice(0, maxSignals);

  const contexts = CONTEXT_ORDER.map(context => {
    const score = Math.max(-CONTEXT_MAX_ABS_BIAS, Math.min(CONTEXT_MAX_ABS_BIAS, contextScores[context]));
    return {
      context,
      label: CONTEXT_LABELS[context],
      score,
      confidencePercent: confidencePercent(score),
      polarity: polarity(score),
      polarityLabel: getPolarityLabel(score),
    };
  });

  const hasLearnedSignals = learnedSignals.length > 0;
  const hasEditableSignals = signals.length > 0;
  const editableComboCount = new Set(signals.map(signal => signal.comboId)).size;

  return {
    hasSignals: hasLearnedSignals,
    hasEditableSignals,
    editableComboCount,
    summary: hasLearnedSignals
      ? `${learnedSignals.length} patron${learnedSignals.length === 1 ? '' : 'es'} doctrinal${learnedSignals.length === 1 ? '' : 'es'} detectado${learnedSignals.length === 1 ? '' : 's'}`
      : hasEditableSignals
        ? `${editableComboCount} combo${editableComboCount === 1 ? '' : 's'} disponible${editableComboCount === 1 ? '' : 's'} / ${signals.length} contexto${signals.length === 1 ? '' : 's'} de entrenamiento`
        : 'Sin doctrina consolidada',
    contexts,
    signals,
  };
}

export function readDoctrineReadoutForClass(
  classId: string,
  storage: BrowserLikeStorage | undefined = typeof localStorage !== 'undefined' ? localStorage : undefined,
  options: DoctrineReadoutOptions = {},
): DoctrineReadout {
  if (!storage) return buildDoctrineReadout(null, options);

  try {
    const raw = storage.getItem(`brain_${classId}_matrix`);
    if (!raw) return buildDoctrineReadout(null, options);
    return buildDoctrineReadout(JSON.parse(raw) as AIReactionWeights, options);
  } catch {
    return buildDoctrineReadout(null, options);
  }
}
