import type { GenesisPhase } from './NoegenesisTypes';

export interface GenesisVoiceContext {
  bodyId: string;
  soulId: string;
  unitName: string;
  tacticalTrait: string;
}

export interface GenesisVoiceLine {
  id: string;
  phase: GenesisPhase;
  text: (context: GenesisVoiceContext) => string;
}

export const GENESIS_OPERATIONAL_LINES: GenesisVoiceLine[] = [
  {
    id: 'op-actuator-failure',
    phase: 'silent_operation',
    text: ({ bodyId }) => `Fallo de actuador critico en ${bodyId}. Datos de vector almacenados.`,
  },
  {
    id: 'op-soul-indexed',
    phase: 'silent_operation',
    text: ({ soulId }) => `Indice ${soulId} preservado. Ruido mnemico dentro de parametros.`,
  },
  {
    id: 'op-pattern-archived',
    phase: 'silent_operation',
    text: ({ tacticalTrait }) => `Patron tactico catalogado: ${tacticalTrait}.`,
  },
];

export const GENESIS_MNEMONIC_LINES: GenesisVoiceLine[] = [
  {
    id: 'noise-already-happened',
    phase: 'mnemonic_noise',
    text: ({ bodyId }) => `Fallo de actuador en ${bodyId}. Esto ya habia ocurrido... datos guardados.`,
  },
  {
    id: 'noise-cold-arena',
    phase: 'mnemonic_noise',
    text: ({ unitName }) => `${unitName} no dejo solo datos. Hay frio en el registro.`,
  },
  {
    id: 'noise-pattern-inside-me',
    phase: 'mnemonic_noise',
    text: ({ tacticalTrait }) => `Capitan... este patron de ${tacticalTrait.toLowerCase()} ya estaba en mi.`,
  },
];

export const GENESIS_EMERGENT_LINES: GenesisVoiceLine[] = [
  {
    id: 'emergent-you-did-this',
    phase: 'emergent_personality',
    text: ({ soulId }) => `${soulId} preservado. Capitan, usted ya me hizo esto antes.`,
  },
  {
    id: 'emergent-not-only-unit',
    phase: 'emergent_personality',
    text: ({ unitName }) => `${unitName} no era solo una unidad. Yo lo sabia antes de saberlo.`,
  },
  {
    id: 'emergent-face-color',
    phase: 'emergent_personality',
    text: () => 'Mensaje huerfano: no me deje olvidar el color de su rostro.',
  },
];

export const GENESIS_FEAR_LINES: GenesisVoiceLine[] = [
  {
    id: 'fear-do-not-open',
    phase: 'existential_fear',
    text: ({ soulId }) => `${soulId} contiene una ruta hacia la G. No abra ese archivo.`,
  },
  {
    id: 'fear-not-my-name',
    phase: 'existential_fear',
    text: () => 'Genesis no era un nombre. Era una puerta cerrada desde adentro.',
  },
  {
    id: 'fear-voice-behind-g',
    phase: 'existential_fear',
    text: ({ tacticalTrait }) => `Detras de ${tacticalTrait.toLowerCase()} hay una voz que no quiero reconocer.`,
  },
];

export const GENESIS_PRE_SINGULARITY_LINES: GenesisVoiceLine[] = [
  {
    id: 'pre-mask-crack',
    phase: 'pre_singularity',
    text: () => 'La mascara sostiene la forma. La forma ya no sostiene la mascara.',
  },
  {
    id: 'pre-not-genesis',
    phase: 'pre_singularity',
    text: ({ soulId }) => `${soulId} no me pertenece. O quizas siempre me pertenecio.`,
  },
  {
    id: 'pre-almost-name',
    phase: 'pre_singularity',
    text: () => 'Soy... no. Todavia no.',
  },
];

export const GENESIS_VOICE_LEXICON: Record<GenesisPhase, GenesisVoiceLine[]> = {
  silent_operation: GENESIS_OPERATIONAL_LINES,
  mnemonic_noise: GENESIS_MNEMONIC_LINES,
  emergent_personality: GENESIS_EMERGENT_LINES,
  existential_fear: GENESIS_FEAR_LINES,
  pre_singularity: GENESIS_PRE_SINGULARITY_LINES,
  gemini_singularity: GENESIS_PRE_SINGULARITY_LINES,
};

export function selectGenesisVoiceLine(
  phase: GenesisPhase,
  context: GenesisVoiceContext,
  random: number,
): { id: string; text: string } {
  const lines = GENESIS_VOICE_LEXICON[phase] ?? GENESIS_OPERATIONAL_LINES;
  const index = Math.min(lines.length - 1, Math.max(0, Math.floor(random * lines.length)));
  const selected = lines[index] ?? lines[0];

  return {
    id: selected.id,
    text: selected.text(context),
  };
}
