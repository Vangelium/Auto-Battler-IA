import { GenesisReconstructionEngine } from './GenesisReconstructionEngine';
import { selectGenesisVoiceLine } from './GenesisVoiceLexicon';
import type { GenesisEchoLevel, GenesisPhase } from './NoegenesisTypes';

interface GenesisEchoInput {
  bodyId: string;
  soulId: string;
  unitName: string;
  tacticalTrait: string;
  genesisReconstruction: number;
  genesisSignal: number;
  narrativeWeight: number;
  trauma?: number;
  morale?: number;
  kills?: number;
  random: () => number;
}

export interface GenesisEchoResult {
  shouldContaminate: boolean;
  echoLevel?: GenesisEchoLevel;
  voicePhase: GenesisPhase;
  lineId?: string;
  interference?: string;
}

function clampChance(value: number): number {
  return Math.min(0.55, Math.max(0.015, value));
}

function getEchoChance(input: GenesisEchoInput, phase: GenesisPhase): number {
  const phasePressure = {
    silent_operation: 0.015,
    mnemonic_noise: 0.055,
    emergent_personality: 0.11,
    existential_fear: 0.18,
    pre_singularity: 0.28,
    gemini_singularity: 0.45,
  } satisfies Record<GenesisPhase, number>;

  const signalPressure = input.genesisSignal >= 0.18 ? 0.08 : input.genesisSignal >= 0.12 ? 0.035 : 0;
  const traumaPressure = (input.trauma ?? 0) >= 3 ? 0.045 : 0;
  const moralePressure = (input.morale ?? 1) < 0.25 ? 0.035 : 0;
  const veteranPressure = input.narrativeWeight >= 10 ? 0.04 : 0;
  const combatPressure = (input.kills ?? 0) >= 3 ? 0.03 : 0;

  return clampChance(
    phasePressure[phase] +
      signalPressure +
      traumaPressure +
      moralePressure +
      veteranPressure +
      combatPressure,
  );
}

export class GenesisEchoEngine {
  static evaluate(input: GenesisEchoInput): GenesisEchoResult {
    const voicePhase = GenesisReconstructionEngine.getPhase(input.genesisReconstruction);
    const chance = getEchoChance(input, voicePhase);
    const roll = input.random();

    if (roll > chance) {
      return {
        shouldContaminate: false,
        voicePhase,
      };
    }

    const line = selectGenesisVoiceLine(voicePhase, {
      bodyId: input.bodyId,
      soulId: input.soulId,
      unitName: input.unitName,
      tacticalTrait: input.tacticalTrait,
    }, input.random());

    return {
      shouldContaminate: true,
      echoLevel: 1,
      voicePhase,
      lineId: line.id,
      interference: line.text,
    };
  }
}
