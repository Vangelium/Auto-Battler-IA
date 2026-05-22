export type SoulId = string;
export type LineageId = string;
export type BodyId = string;

export type NoegenesisEventType =
  | 'death'
  | 'victory'
  | 'fusion'
  | 'corruption'
  | 'sacrifice'
  | 'awakening'
  | 'extreme_survival';

export type GenesisPhase =
  | 'silent_operation'
  | 'mnemonic_noise'
  | 'emergent_personality'
  | 'existential_fear'
  | 'pre_singularity'
  | 'gemini_singularity';

export type GenesisEchoLevel = 1 | 2 | 3;

export type MemoryAnchorStatus = 'active' | 'dormant' | 'severed';

export interface MemoryAnchor {
  id: string;
  fragmentId: string;
  targetSoulId: SoulId;
  targetLineageId?: LineageId;
  targetBodyId?: BodyId;
  status: MemoryAnchorStatus;
  stabilityCost: number;
  instabilityScore: number;
  anchoredAt: number;
  anchoredBy: 'player' | 'genesis';
}

export interface FractalStabilityReport {
  fractalStability: number;
  totalStabilityCost: number;
  activeAnchorCount: number;
  fractureWarning: boolean;
}

export type NoegenesisMemoryEventType =
  | 'fragment_preserved'
  | 'memory_absorbed'
  | 'genesis_echo'
  | 'gemini_singularity';

export interface ConsciousnessFragment {
  id: string;
  sourceSoulId: SoulId;
  sourceLineageId: LineageId;
  sourceBodyId?: BodyId;
  sourceUnitId: string;
  sourceUnitName: string;
  sourceClassId?: string;
  eventType: NoegenesisEventType;
  memoryText?: string;
  tacticalTrait?: string;
  traumaTag?: string;
  genesisSignal?: number;
  genesisEchoLevel?: GenesisEchoLevel;
  genesisInterference?: string;
  genesisVoicePhase?: GenesisPhase;
  battleId?: string;
  createdAt: number;
  metadata?: Record<string, string | number | boolean | null>;
}

export interface NoegenesisMemoryEvent {
  id: string;
  type: NoegenesisMemoryEventType;
  message: string;
  detail?: string;
  fragmentId?: string;
  sourceSoulId?: SoulId;
  sourceLineageId?: LineageId;
  sourceBodyId?: BodyId;
  tacticalTrait?: string;
  genesisDelta?: number;
  genesisEchoLevel?: GenesisEchoLevel;
  genesisInterference?: string;
  genesisVoicePhase?: GenesisPhase;
  genesisReconstruction?: number;
  narrativeWeight?: number;
  battleId?: string;
  createdAt: number;
}

export interface GenesisState {
  genesisReconstruction: number;
  phase: GenesisPhase;
  singularityTriggered?: boolean;
  updatedAt: number;
}

export interface NoegenesisLineageState {
  lineageId: LineageId;
  fragmentCount: number;
  lastFragmentAt: number;
  traits: string[];
}

export interface NoegenesisMemoryState {
  consciousnessPool: ConsciousnessFragment[];
  genesisReconstruction: number;
  recentNoegenesisEvents: NoegenesisMemoryEvent[];
  registeredDeathEvents: string[];
  memoryAnchors: MemoryAnchor[];
  lineages: Record<LineageId, NoegenesisLineageState>;
  updatedAt: number;
}

export interface NoegenesisStorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem?(key: string): void;
}

export interface InheritedNoegenesisMemory {
  fragmentId: string;
  sourceSoulId?: SoulId;
  memoryText: string;
  traumaTag?: string;
  inheritedAt: number;
}
