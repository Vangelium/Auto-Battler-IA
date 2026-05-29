// Types maintained for now to avoid breaking changes, 
// but starting to formalize the split.

import type {
  BodyId,
  InheritedNoegenesisMemory,
  LineageId,
  NoegenesisMemoryEvent,
  SoulId,
} from './systems/noegenesis/NoegenesisTypes';
import type { ComboDoctrineDirectiveMode } from './ai/DoctrineDirectiveEngine';

export type GameState = 'setup' | 'playing' | 'gameover' | 'workshop' | 'tutorial' | 'history';

export interface BattleUnitStats {
  kills: number;
  deaths: number;
  damageDealt: number;
  damageTaken: number;
  abilitiesUsed?: Record<string, number>;
}

export type CombatEventType =
  | 'ability_used'
  | 'ability_effect_applied'
  | 'synergy_triggered'
  | 'combo_started';

export interface CombatEvent {
  id: string;
  type: CombatEventType;
  timestamp: number;
  sourceId?: string;
  sourceName?: string;
  targetId?: string;
  targetName?: string;
  abilityId?: string;
  abilityName?: string;
  comboId?: string;
  comboName?: string;
  value?: number;
  message?: string;
  tags?: string[];
  meta?: Record<string, string | number | boolean | null>;
}

export interface BattleSummary {
  id: string;
  timestamp: number;
  durationSeconds: number;
  winner: string;
  winningTeam: string;
  robotStats: Record<string, BattleUnitStats>;
  combatEvents?: CombatEvent[];
  noegenesisEvents?: NoegenesisMemoryEvent[];
  genesisReconstruction?: number;
}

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

export type FirePatternMode = 'single' | 'burst' | 'stream';
export type FireLaneCount = 1 | 2 | 3 | 6 | 9;
export type ProjectileBehaviorKind = 'standard' | 'homing' | 'explosive' | 'homing_explosive' | 'beam';

export interface ProjectileBehaviorConfig {
  kind: ProjectileBehaviorKind;
  seekRange?: number;
  turnRate?: number;
  explosionRadius?: number;
  explosionDamageScale?: number;
  beamDuration?: number;
  beamTickDamageScale?: number;
  beamRange?: number;
}

export interface FirePatternConfig {
  mode: FirePatternMode;
  burstCount?: number;
  lanes?: FireLaneCount;
  laneSpacing?: number;
  cadenceFrames?: number;
  damageScale?: number;
  damageMultiplier?: number;
  projectileRadiusScale?: number;
  spread?: number;
  projectileBehavior?: ProjectileBehaviorConfig;
}

export type WeaponTarjetId = string;
export type WeaponTarjetKind = 'payload' | 'pattern' | 'trajectory' | 'melee' | 'shield';

export interface WeaponTarjetModifier {
  mode?: FirePatternMode;
  burstCount?: number;
  lanes?: FireLaneCount;
  laneSpacing?: number;
  cadenceFrames?: number;
  damageMultiplier?: number;
  projectileRadiusScale?: number;
  spread?: number;
  projectileBehavior?: ProjectileBehaviorConfig;
}

export interface WeaponTarjetDefinition {
  id: WeaponTarjetId;
  name: string;
  kind: WeaponTarjetKind;
  description: string;
  firePatternModifier?: WeaponTarjetModifier;
  tags?: string[];
}

export interface WeaponFrameConfig {
  frameId: string;
  tarjetSlots: number;
  installedTarjets: WeaponTarjetId[];
}

export interface RobotConfig {
  id: string;
  classId: string;
  name: string;
  soulId?: SoulId;
  lineageId?: LineageId;
  bodyId?: BodyId;
  inheritedMemory?: InheritedNoegenesisMemory;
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
  firePattern?: FirePatternConfig;
  weaponFrame?: WeaponFrameConfig;
  weaponTarjets?: WeaponTarjetId[];
  weaponTarjetUpgrades?: Record<WeaponTarjetId, number>;
  proceduralProfile?: ProceduralProfileId;
  locomotionType?: 'tracks' | 'thrusters' | 'bipedal';
  team?: string;
  logicChains?: LogicChain[];
  equippedChips?: string[]; // Array of chip IDs
  configVersion?: number;
  robotAbilities?: string[]; // IDs de habilidades desbloqueadas por piezas equipadas
  passiveAbilities?: string[]; // IDs de habilidades pasivas derivadas de piezas u organos

  // Piezas equipadas (IDs de PARTS_DB)
  parts?: {
    system?:   string; // SISTEMA
    weapon?:   string; // ARMA
    movement?: string; // MOVIMIENTO
  };
  
  // Persisted Living Metrics
  trauma?: number;
  morale?: number;
  organs?: SyntheticOrgan[];
  cognitiveSignature?: CognitiveSignature;
  behaviors?: BehaviorProtocol[];
  history?: { time: string, log: string }[];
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
  learningSnapshot?: ComboLearningSnapshot;
}

export interface ComboLearningSnapshot {
  kills: number;
  damageDealt: number;
  damageTaken: number;
  healthRatio: number;
  enemyCount: number;
  threatCount: number;
}

export type ComboLearningOutcome = 'kill' | 'evade' | 'interrupted' | 'waste' | 'lethal' | 'completed';

export interface AbilityDoctrineIntent {
  synergyId: string;
  synergyName: string;
  setupAbilityId: string;
  triggerAbilityIds: string[];
  startedAt: number;
  expiresAt: number;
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

// ── Organ Behavioral Profile ───────────────────────────────────────────────
export type OrganBehaviorProfile =
  | 'predatory'      // hunts weakened targets, ignores morale loss
  | 'defensive'      // prioritizes survival, retreats when below 30% HP
  | 'supportive'     // gravitates toward allies, reduces aggression
  | 'berserker'      // aggression surges when damaged, ignores retreat signals
  | 'parasitic'      // absorbs energy from nearby defeated units
  | 'phantom'        // erratic repositioning, unpredictable movement
  | 'collective'     // amplified by ally proximity (hive logic)
  | 'entropic';      // becomes more chaotic as combat extends

export type OrganPsychTrait =
  | 'aggression' | 'obsession' | 'paranoia' | 'empathy'
  | 'dissociation' | 'resilience' | 'submission' | 'frenzy';

export type OrganRarity = 'STANDARD' | 'ADVANCED' | 'EXPERIMENTAL' | 'FORBIDDEN';

// ── Sistema de Resonancias Emergentes (SRE) ────────────────────────────────
// Traits organizados en 6 capas semánticas.
// Un "organismo" acumula traits de sus partes físicas + órganos instalados.
// La ResonanceEngine detecta combinaciones y evalúa catalizadores contextuales.

export type TraitLayer = 'physical' | 'cognitive' | 'social' | 'metabolic' | 'spatial' | 'entropic';

export type ComponentTrait =
  // ── FÍSICO: propiedades de masa, energía y balística ──────────────────
  | 'kinetic'               // Proyectil físico de masa elevada
  | 'high_frequency'        // Cadencia de disparo muy alta
  | 'thermal'               // Plasma / calor / energía calorífica
  | 'unstable'              // Inestabilidad estructural — riesgo/recompensa
  // ── COGNITIVO: disposición mental e identidad táctica ─────────────────
  | 'predatory'             // Orientación cazador-presa activa
  | 'phantom'               // Impredecible, movimiento erático
  | 'overclock'             // Supera los límites nominales del sistema
  | 'entropic'              // Introduce caos deliberado y creciente
  // ── SOCIAL: lógica colectiva y comunicación entre unidades ───────────
  | 'collective'            // Lógica de colmena, amplificado por aliados
  | 'swarm_link'            // Conectado a red de enjambre
  | 'beacon'                // Emite señal de posición a aliados cercanos
  // ── METABÓLICO: consumo, absorción y ciclo de recursos ────────────────
  | 'regenerative'          // Capacidad de autorreparación activa
  | 'metabolic'             // Procesa y absorbe recursos del entorno
  | 'bioelectric'           // Señal eléctrica biológica — puede encadenar
  // ── ESPACIAL: locomoción, masa y posicionamiento táctico ──────────────
  | 'rapid_repositioning'   // Alta movilidad táctica
  | 'heavy_frame'           // Inercia alta — lento pero denso y estable
  | 'light_frame'           // Maniobrabilidad extrema, baja masa
  | 'phase';                // Travesía de materia / reposicionamiento cuántico

// Condiciones de combate que deben cumplirse para que una resonancia se active.
// Si no se cumplen los catalizadores, los traits existen pero el fenómeno no emerge.
export interface ResonanceCatalyst {
  aggressionMin?: number;       // robot.aggressiveness > X
  hpMaxPercent?: number;        // currentHealth/health < X (0-1)
  enemyDistanceMax?: number;    // pixels, distancia al enemigo más cercano
  allyCountMin?: number;        // aliados activos dentro de radio (200px)
  traumaMin?: number;           // robot.trauma > X
  moraleMax?: number;           // robot.morale < X (bajo moral / pánico)
  entropyMin?: number;          // robot.tacticalEntropy > X
}

// Efecto que una resonancia activa produce sobre el estado vivo del robot.
export interface ResonanceEffect {
  aggressionMod?: number;        // Modificador aditivo de agresividad
  evasionMod?: number;           // Modificador aditivo de evasión
  fireRateMultiplier?: number;   // Multiplicador de cadencia (cooldown / multiplier)
  damageMultiplier?: number;     // Multiplicador de daño base
  healOnKillBonus?: number;      // HP extra recuperada al destruir objetivo
  behaviorFlag?: string;         // Flag de silhouette para rendering ('liquid_fire', etc.)
  cognitiveShift?: CognitiveSignature; // Fuerza una firma cognitiva
  visualDistortion?: 'vibrate' | 'pulse_red' | 'chain_lines' | 'glitch' | 'corrupt_name';
}

// Definición estática de una resonancia (tabla en ResonanceEngine.ts)
export interface ResonanceDefinition {
  id: string;
  name: string;                    // Nombre narrativo del fenómeno
  requiredTraits: ComponentTrait[]; // Todos deben estar presentes
  catalyst: ResonanceCatalyst;     // Condiciones contextuales adicionales
  effect: ResonanceEffect;
  baseStability: number;           // 0–1: reproducibilidad base
  isSecret: boolean;               // Si comienza oculto en el Codex
  loreHint: string;                // Pista especulativa visible antes de descubrimiento completo
}

// Resultado de una evaluación en runtime (puede fallar por inestabilidad)
export interface ResonanceEvent {
  definitionId: string;
  triggered: boolean;              // ¿Se activó esta vez? (probabilístico por stability)
  stabilityRoll: number;           // El roll que se usó (0-1)
  activeEffect: ResonanceEffect | null;
}

// Estado vivo de una resonancia activa en el robot durante combate
export interface ActiveResonance {
  definitionId: string;
  name: string;
  effect: ResonanceEffect;
  activatedAtFrame: number;
  isUnstable: boolean;             // Si el stabilityRoll fue bajo (<0.3)
}

// Entrada del Codex Arqueológico — especulativa, incompleta, escrita por observadores
export interface ObservedPhenomenon {
  reactionId: string;
  name: string;                    // Nombre completo (solo si isFullyNamed)
  isFullyNamed: boolean;           // False = aparece como "??? PATRÓN NO IDENTIFICADO"
  firstObservedBy: string;         // Nombre del robot
  firstObservedWave: number;
  observationCount: number;
  confirmedTraits: ComponentTrait[];  // Traits que el sistema pudo correlacionar
  unknownTraitCount: number;          // Cuántos traits siguen sin identificar
  avgStability: number;            // Promedio de stabilityRoll observados
  isFullyMapped: boolean;          // Si se conoce la causa completa
  speculativeNote: string;         // Texto lore generativo — confuso, incompleto
  isCognitiveDrift: boolean;       // Si es rsn_deriva_cognitiva (renderizado especial)
}

export interface OrganAIDirective {
  targetPriority?: 'low_health' | 'high_threat' | 'nearest' | 'isolated' | 'allied_support';
  combatRole?: 'flanker' | 'brawler' | 'sniper' | 'support' | 'disruptor';
  aggressionDelta?: number;
  evasionDelta?: number;
  selfPreservationMod?: number;
  allyAttachmentRate?: number;
}

export interface SyntheticOrgan {
  id: string;
  name: string;
  codename: string;
  type: 'CORE' | 'ACTUATOR' | 'SENSORY' | 'METABOLIC' | 'NEURAL' | 'CHIMERIC';
  rarity: OrganRarity;
  lore: string;
  description: string;
  warningText: string;
  behaviorProfile: OrganBehaviorProfile;
  psychologicalDrift: OrganPsychTrait[];
  aiDirective: OrganAIDirective;
  visualSignature: string;
  traits?: ComponentTrait[];       // SRE: etiquetas funcionales para resonancias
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
  proceduralBody?: ProceduralBodyState;
  // Respawn Mechanics
  state: RobotStateEnum;
  respawnTimer?: number;
  isBoss?: boolean;
  isHordeUnit?: boolean;
  hordeRole?: string;
  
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

  // SRE — Resonancias Emergentes (runtime, recalculadas cada vez que cambian los órganos)
  activeResonances?: ActiveResonance[];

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
  visibleEnemyCount?: number;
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
  abilityDoctrineIntent?: AbilityDoctrineIntent;
  
  // Tactical Emergence
  battleStats?: BattleUnitStats;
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
  pierces?: number;
  piercedIds?: string[];
  projectileBehavior?: ProjectileBehaviorConfig;
  beamTargetId?: string;
  beamTicksRemaining?: number;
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
  kind?: 'spark' | 'ring' | 'beam' | 'glyph' | 'hex' | 'ray' | 'scanline' | 'ghost' | 'shard' | 'trail' | 'sigil';
  maxSize?: number;
  lineWidth?: number;
  label?: string;
  rotation?: number;
  endX?: number;
  endY?: number;
  sides?: number;
  width?: number;
  height?: number;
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
  comboContextWeights?: Record<string, number>;
  comboDoctrineDirectives?: Record<string, ComboDoctrineDirectiveMode>;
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
  damageMultiplier?: number;
  cooldownMultiplier?: number;
  threatMultiplier?: number;
}

export interface WaveConfig {
  waveNumber: number;
  enemyCount: number;
  spawnInterval: number;
  bossChance: number;
  biomeId: string;
  hpMultiplier?: number;
  spawnBatchSize?: number;
  threatMultiplier?: number;
  damageMultiplier?: number;
  cooldownMultiplier?: number;
  speedMultiplier?: number;
}

export type ProceduralProfileId =
  | 'rigid_tank'
  | 'agile_serpent'
  | 'hover_medic'
  | 'swarm_overlord'
  | 'sniper_stabilizer'
  | 'control_antenna';

export interface ProceduralNode {
  x: number;
  y: number;
  prevX: number;
  prevY: number;
  radius: number;
  angle: number;
}

export interface OrbitingNodeConfig {
  angle: number;
  radius: number;
  speed: number;
  size: number;
}

export interface ProceduralBodyState {
  profile: ProceduralProfileId;
  segments: ProceduralNode[];
  orbitingNodes?: OrbitingNodeConfig[];
  hoverOffset: number;
  age: number;
  lastDamageFlash?: number;
}
