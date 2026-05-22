import type { ConsciousnessFragment, GenesisPhase, GenesisState } from './NoegenesisTypes';

interface DeathSignalInput {
  trauma?: number;
  morale?: number;
  damageTaken?: number;
  kills?: number;
  hasDeepIdentity?: boolean;
  eventType?: ConsciousnessFragment['eventType'];
}

function roundSignal(value: number): number {
  return Math.round(value * 100) / 100;
}

export class GenesisReconstructionEngine {
  static readonly MAX_NORMAL_BATTLE_GAIN = 0.3;
  static readonly MAX_SPECIAL_BATTLE_GAIN = 0.75;

  static getPhase(genesisReconstruction: number): GenesisPhase {
    if (genesisReconstruction >= 100) return 'gemini_singularity';
    if (genesisReconstruction >= 80) return 'pre_singularity';
    if (genesisReconstruction >= 60) return 'existential_fear';
    if (genesisReconstruction >= 40) return 'emergent_personality';
    if (genesisReconstruction >= 20) return 'mnemonic_noise';
    return 'silent_operation';
  }

  static getState(genesisReconstruction: number, updatedAt = Date.now()): GenesisState {
    const clamped = Math.min(100, Math.max(0, genesisReconstruction));
    return {
      genesisReconstruction: clamped,
      phase: GenesisReconstructionEngine.getPhase(clamped),
      singularityTriggered: clamped >= 100,
      updatedAt,
    };
  }

  static calculateDeathSignal(input: DeathSignalInput): number {
    const trauma = Math.max(0, input.trauma ?? 0);
    const morale = input.morale ?? 1;
    const damageTaken = Math.max(0, input.damageTaken ?? 0);
    const kills = Math.max(0, input.kills ?? 0);

    const base = input.eventType === 'death' ? 0.05 : 0.04;
    const lineageMemory = input.hasDeepIdentity ? 0.04 : 0;
    const traumaPressure = Math.min(0.04, trauma * 0.012);
    const moraleCollapse = morale < 0.25 ? 0.03 : 0;
    const impactMemory = Math.min(0.04, damageTaken / 6000);
    const tacticalResidue = Math.min(0.03, kills * 0.01);

    return roundSignal(base + lineageMemory + traumaPressure + moraleCollapse + impactMemory + tacticalResidue);
  }

  static applyBattleCap(delta: number, currentBattleGain: number, isSpecialBattle = false): number {
    const cap = isSpecialBattle
      ? GenesisReconstructionEngine.MAX_SPECIAL_BATTLE_GAIN
      : GenesisReconstructionEngine.MAX_NORMAL_BATTLE_GAIN;
    const remaining = Math.max(0, cap - Math.max(0, currentBattleGain));
    return roundSignal(Math.min(Math.max(0, delta), remaining));
  }

  static advance(current: number, delta: number): number {
    return Math.min(100, roundSignal(Math.max(0, current) + Math.max(0, delta)));
  }
}
