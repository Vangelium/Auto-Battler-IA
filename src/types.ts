// Types maintained for now to avoid breaking changes, 
// but starting to formalize the split.

export type GameState = 'setup' | 'playing' | 'gameover' | 'workshop' | 'tutorial' | 'vivero';

// --- NEW STRUCTURE ---

export interface SpeciesBlueprint {
  id: string; // Unique identifier for the species (e.g., 'tank')
  name: string;
  classId: string;
  baseStats: {
    health: number;
    speed: number;
    damage: number;
    cooldown: number;
  };
  description: string;
  color: string;
}

export interface OrganismInstance {
  id: string; // Unique ID (Instance ID E.g., 'tank-17')
  speciesId: string; // Reference to SpeciesBlueprint
  
  // Instance mutable stats (derived from base + modifiers)
  health: number;
  speed: number;
  damage: number;
  aggressiveness: number;
  evasion: number;
  
  // Persisted living metrics
  trauma: number;
  morale: number;
  organs: SyntheticOrgan[];
  history: string[]; // Biographic events
}
// --- END ---


export interface ArenaSnapshot {
  tick: number;
  timestamp: number;
  robots: RobotState[];
  projectiles: Projectile[];
  obstacles: Obstacle[];
  particles: Particle[];
  floatingTexts: any[];
  debris: Debris[];
  globalRedFlash: number;
}


export type LogicTrigger = 'on_projectile_incoming' | 'on_low_health' | 'on_enemy_close';
export type LogicAction = 'dodge' | 'defend' | 'flank' | 'dash' | 'retreat';
export type LogicModifier = 'teleport' | 'rock_shield' | 'energy_shield' | 'emp' | 'none';

export interface LogicChain {
  trigger: LogicTrigger;
  action: LogicAction;
  modifier: LogicModifier;
}

export interface ChipDefinition {
  id: string;
  name: string;
  description: string;
  cost: number;
  color: string;
  statBonus?: {
    health?: number;
    speed?: number;
    damage?: number;
    cooldown?: number;
  };
  unlocksModifier?: LogicModifier;
  unlocksAction?: LogicAction;
}

export interface RobotConfig {
  id: string;
  classId: string;
  name: string;
  health: number;
  speed: number;
  damage: number;
  cooldown: number;
  color: string;
  aggressiveness: number;
  evasion: number;
  radius: number;
  cost?: number; // Used for refunds when dismantling
  chassisType?: 'light' | 'standard' | 'heavy';
  weaponType?: 'blaster' | 'plasma' | 'gauss';
  locomotionType?: 'tracks' | 'thrusters' | 'bipedal';
  team?: string;
  logicChains?: LogicChain[];
  equippedChips?: string[]; // Array of chip IDs
  configVersion?: number;
  
  // Persisted Living Metrics
  trauma?: number;
  morale?: number;
  cognitiveSignature?: CognitiveSignature;
  behaviors?: BehaviorProtocol[];
}

export type ComboTag = 'anti-swarm' | 'burst' | 'survival' | 'flank' | 'stealth' | 'utility' | 'mobility' | 'control';

export interface ComboStep {
  action: string;
  ovrCost: number;
}

export interface ComboDefinition {
  id: string;
  name: string;
  steps: ComboStep[];
  totalOvrCost: number;
  tags: ComboTag[];
  isActive: boolean;
  isFavorite: boolean;
  learnedWeight: number;
  synergyScore: number;
}

export interface ComboExecutionState {
  comboId: string;
  comboName: string;
  currentStepIndex: number;
  stepTimer: number;
  isFinished: boolean;
  isFailed: boolean;
}

export type ActionStep = {
  abilityId: string;
  timestamp: number;
  moodAtTime: number;
  entropyAtTime: number;
  enemyCountAtTime: number;
};

export type TacticalPattern = 'engage' | 'disrupt' | 'execute' | 'escape' | 'protect' | 'sacrifice' | 'scatter' | 'reform' | 'harass';

export type CognitiveSignature = 'HUNT' | 'PATROL' | 'SWARM' | 'ORBITAL' | 'PARASITE' | 'BERSERK' | 'COLLECTIVE' | 'GLITCHED';

export type BehaviorType = 'MELEE' | 'SUPPORT' | 'SUMMONER' | 'PARASITE' | 'SURVIVALIST' | 'STALKER' | 'GUARDIAN' | 'SPLITTER';

export interface BehaviorProtocol {
  type: BehaviorType;
  intensity: number; // 0 to 1
  cooldown?: number;
  timer?: number;
}

export interface EmergentCombo {
  id: string;
  name: string;
  sequence: string[];
  structure: TacticalPattern[];
  
  // Weights for cultural propagation
  learnedWeight: number; 
  spectacleScore: number; 
  rarity: number;
  affinity: Record<string, number>; // Personality affinity scores (e.g., berserker: 0.9)
  
  // Performance metrics
  usageCount: number;
  avgKills: number;
  avgSurvivalTimeAfter: number;
  
  // Outcome & History
  outcome: 'LEGEND' | 'CATASTROPHE' | 'ANOMALY';
  catastropheCount?: number;
  
  // Intent & Functional Taxonomy
  intentScores: {
    aggression: number;   // Damage + Proximity
    protection: number;   // Allies nearby + low damage taken
    disruption: number;   // Knockback/CC applied
    evasion: number;      // Distance covered while targeted
    sacrifice: number;    // High damage taken + high impact
  };
  
  // Social/Identity context
  emotionalSignature: {
    minMood?: number;
    maxMood?: number;
    minEntropy?: number;
  };
  
  discoveredBy: string; 
  discoveryWave: number;
  discoveredAt: number; // Timestamp for Archeology
  tags: string[];
  isCanonized: boolean; 
}

export type RobotStateEnum = 'ACTIVE' | 'DESTROYED' | 'RESPAWNING';

export interface SocialBond {
  targetId: string;
  trust: number; // 0 to 1
  proximityTicks: number;
  sharedCombatEvents: number;
}

export interface SyntheticOrgan {
  id: string;
  name: string;
  type: 'CORE' | 'ACTUATOR' | 'SENSORY' | 'METABOLIC';
  description: string;
  bonusStats?: Partial<RobotState>;
  grantedAbilities?: string[];
}

export interface SummonState extends Partial<RobotState> {
  parentId: string;
  lifespan: number; // in frames
}

export interface RobotState extends RobotConfig {
  x: number;
  y: number;
  angle: number;
  currentHealth: number;
  currentCooldown: number;
  // Respawn Mechanics
  state: RobotStateEnum;
  respawnTimer?: number;
  isBoss?: boolean;
  
  // Prestige Data
  prestigeLevel?: number;
  bonusSlots?: number;
  
  frustration?: number;
  currentMood?: number;
  currentEntropy?: number;
  resonanceScore?: number;
  
  // New Living Metrics
  morale?: number; // 0 to 1
  trauma?: number; // Accumulated trauma
  tacticalEntropy?: number;
  resonantCohesion?: number;
  dominantDoctrine?: string;
  hiveCompatibility?: number;
  socialMemory?: Record<string, SocialBond>;

  // Cognitive Identity
  cognitiveSignature?: CognitiveSignature;
  signatureIntensity?: number; // 0 to 1
  behaviors: BehaviorProtocol[]; // Active behavioral modules

  // Synthetic Biology
  organs: SyntheticOrgan[];
  isSummon?: boolean;
  parentId?: string;
  energy: number;
  maxEnergy: number;

  // Fusion & Lineage
  fusionId?: string;
  mergedFrom?: string[]; // IDs of original units
  resonanceLevel: number;

  lastAIEvalTimer?: number;
  flankDirection?: number;
  overload?: number;
  isDashing?: boolean;
  dashTimer?: number;
  learningPenaltyTimer?: number;
  damageFlashTimer?: number;
  currentTargetId?: string;
  isInvulnerable?: boolean;
  rockShieldTimer?: number;
  defense?: number;
  lifespan?: number;
  viewRange?: number;
  comboState?: ComboExecutionState;
  combos?: ComboDefinition[];
  activeAbilityId?: string | null;
  abilityCooldowns?: Record<string, number>;
  
  // Tactical Emergence
  recentActions: ActionStep[];
  currentActionWindow: number; // Ticks for recording
  lastKillsInWindow: number;
  lastDamageDealtInWindow: number;
  lastDamageTakenInWindow: number;
  lastKnockbackDealtInWindow: number;
}

export interface StatFactor {
  name: string;
  value: number;
  type: 'bonus' | 'penalty' | 'base';
}

export interface StatBreakdown {
  base: number;
  total: number;
  factors: StatFactor[];
}

export interface Projectile {
  id: string;
  x: number;
  y: number;
  vx: number;
  vy: number;
  damage: number;
  ownerId: string;
  active: boolean;
  color: string;
  weaponType?: 'blaster' | 'plasma' | 'gauss';
  radius?: number;
  life?: number;
}

export interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  decay: number;
  color: string;
  size: number;
}

export interface Obstacle {
  id: string;
  x: number;
  y: number;
  width: number;
  height: number;
  type: 'titanium' | 'silicon';
  shape?: 'rect' | 'triangle';
  vertices?: {x: number, y: number}[];
  isDestructible?: boolean;
  hp?: number;
  maxHp?: number;
}

export interface Debris {
  id: string;
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  life: number;
  maxLife: number;
  angle: number;
  vAngle: number;
  color: string;
}

export interface TrapZone {
  id: string;
  x: number;
  y: number;
  radius: number;
}

export interface LogMessage {
  id: number;
  time: string;
  message: string;
  type: 'info' | 'combat' | 'learning';
}

export interface AIContext {
  hpPercent: number;
  ovrPercent: number;
  enemyCount: number;
  nearestEnemyDist: number;
  incomingProjectiles: number;
  recentDamageTaken: number;
  lastAbilityUsed: string | null;
  timeSinceLastAbility: number;
}

export interface AdaptiveWeights {
  [actionKey: string]: number;
}

export interface DecisionLog {
  timestamp: number;
  contextSnapshot: AIContext;
  action: string;
  reward: number;
  confidence: number;
}

export interface ConfidenceMetrics {
  action: string;
  confidence: number;
  uses: number;
}

export interface AbilityContextSnapshot {
  hpPercent: number;
  ovrPercent: number;
  enemyCount: number;
  avgEnemyDist: number;
  isPinned: boolean;
  targetBehindWall: boolean;
}

export interface BaseAbility {
  id: string;
  name: string;
  type: 'Action' | 'Modifier';
  ovrCost: number;
  cooldown: number;
  duration: number; // In frames (e.g. 60fps)
  tags: ComboTag[];
  effectParams: Record<string, number | boolean>;
  isChannelled: boolean;
  breaksOnHit: boolean;
}

export interface AIReactionWeights {
  bestDodgeDistance: number;
  bestShieldDuration: number;
  panicLevel: number;
  reactionThreshold: number; // TTC in frames
  abilityLearnedWeights: Record<string, number>; // Ability weights
  aggressiveness: number;
  evasion: number;
  currentMood?: number;
}

export interface ThreatAnalysis {
  projectileId: string;
  ttc: number;
  distance: number;
  damage: number;
}

export interface ActionMemory {
  action: string;
  timestamp: number;
  ttcAtExecution: number;
  distanceAtExecution: number;
  wasIncapacitated: boolean;
  threatId: string;
  initialHp: number;
}

export interface GameSave {
  robotConfigs: RobotConfig[];
  unlockedChips: string[];
  dataShards: number;
  wave: number;
  prestige?: {
    count: number;
    bonusSlots: number;
    fragmentMultiplier: number;
  };
}

export interface EnemyInstance {
  id: string;
  type: string;
  hp: number;
  maxHp: number;
  position: { x: number, y: number };
  speed: number;
  isBoss: boolean;
}

export interface WaveConfig {
  waveNumber: number;
  enemyCount: number;
  spawnInterval: number;
  bossChance: number;
  biomeId: string;
  hpMultiplier?: number;
}
