export type GameState = 'setup' | 'playing' | 'gameover' | 'workshop';

export type LogicTrigger = 'on_projectile_incoming' | 'on_low_health';
export type LogicAction = 'dodge' | 'defend';
export type LogicModifier = 'teleport' | 'rock_shield' | 'none';

export interface LogicChain {
  trigger: LogicTrigger;
  action: LogicAction;
  modifier: LogicModifier;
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
  enableLegacyLogicChains?: boolean;
  parts?: {
    system?: string;
    weapon?: string;
    movement?: string;
  };
  robotAbilities?: string[]; // IDs of the active abilities from parts
  logicChains?: LogicChain[];
}

export interface DerivedStats {
  hp: number;
  dmg: number;
  eva: number;
  agr: number;
}

export interface RobotBuild {
  id: string;
  name: string;
  parts: {
    sistema: string | null;
    arma: string | null;
    movimiento: string | null;
  };
  derivedStats: DerivedStats;
  abilities: string[];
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

export interface RobotState extends RobotConfig {
  x: number;
  y: number;
  angle: number;
  currentHealth: number;
  currentCooldown: number;
  frustration?: number;
  flankDirection?: number;
  overload?: number;
  isDashing?: boolean;
  dashTimer?: number;
  learningPenaltyTimer?: number;
  damageFlashTimer?: number;
  currentTargetId?: string;
  isInvulnerable?: boolean;
  rockShieldTimer?: number;
  comboState?: ComboExecutionState;
  combos?: ComboDefinition[];
  activeAbilityId?: string | null;
  abilityCooldowns?: Record<string, number>;
  overheatTimer?: number;
  stasisShieldTimer?: number;
  tankRecoilOffset?: { x: number, y: number };
  // --- Campos de navegación táctica ---
  /** Índice del waypoint objetivo actual para la IA */
  currentWaypointIdx?: number;
  /** Cuántos frames lleva el robot sin moverse significativamente */
  stuckTimer?: number;
  /** Posición recordada del frame anterior (para detección de bloqueo) */
  lastX?: number;
  lastY?: number;
  /** Si el robot está dentro de una zona de vapor (invisible a larga distancia) */
  isHidden?: boolean;
  /** Modificador de velocidad aplicado por el terreno (dunas, etc.) */
  speedModifier?: number;
  isPhaseShielded?: boolean;
  phaseShieldTimer?: number;
  phaseShieldHp?: number;
  // --- Estados de Combo e IA ---
  lastSkillUsed?: string;
  skillTimestamp?: number;
  comboLock?: { id: string, timer: number, step: number };
  targetLockId?: string;
  targetLockTimer?: number;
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
  isNova?: boolean;
  pierces?: boolean;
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
  isDestructible?: boolean;
  hp?: number;
  maxHp?: number;
  /** Valor de cobertura táctica (0-1). La IA prioriza posiciones cerca de obstáculos altos. */
  coverValue?: number;
  /** Forma visual del obstáculo (no afecta colisión) */
  visualShape?: 'barrel' | 'rock' | 'panel' | 'column' | 'rubble';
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

export interface DecisionDebugInfo {
  robotId: string;
  bestAbilityName: string;
  score: number;
  threshold: number;
  reason: string;
}

export interface BattleEvent {
  time: number;
  robotId: string;
  type: 'ability_use' | 'damage_dealt' | 'damage_taken' | 'kill' | 'death';
  value?: number;
  detail?: string;
}

export interface BattleSummary {
  id: string;
  timestamp: number;
  durationSeconds: number;
  winner: string;
  winningTeam: string;
  robotStats: Record<string, {
    damageDealt: number;
    damageTaken: number;
    abilitiesUsed: Record<string, number>;
    kills: number;
    deaths: number;
  }>;
  events: BattleEvent[];
}
export interface VisualBiome {
  id: 'industrial' | 'neon' | 'desert';
  name: string;
  floor: string;
  grid: string;
  wallTop: string;
  wallSide: string;
  glow: string;
  particles: string;
  decorations: string[];
  wallType: 'plated' | 'cyber' | 'organic';
  floorPattern: 'grid' | 'tiles' | 'cracks';
  ambientEffect: 'steam' | 'rain' | 'sandstorm';
}

// ============================================================
// SISTEMA DE ARENA TÁCTICA PROCEDURAL
// ============================================================

/** Tipos de celda táctica en la grilla 5x5 del mapa */
export type TacticalCellType = 'OPEN' | 'COVER' | 'CHOKE' | 'LANDMARK';

/** Una celda de la grilla táctica del mapa */
export interface TacticalCell {
  col: number;
  row: number;
  type: TacticalCellType;
  /** Porcentaje de cobertura que ofrece esta celda (0-1) */
  coverDensity: number;
}

/** Elemento único y memorable que identifica el mapa */
export interface Landmark {
  id: string;
  x: number;
  y: number;
  /** Tipo de landmark según el bioma */
  type: 'torre_tuberias' | 'mercado_neon' | 'canon_erosionado';
  /** Rotación del landmark en radianes */
  rotation: number;
  /** Obstáculos físicos que componen el landmark */
  obstacles: Obstacle[];
}

/** Elemento interactivo con efecto en la jugabilidad */
export interface InteractiveElement {
  id: string;
  x: number;
  y: number;
  /** Radio de influencia */
  radius: number;
  /** Tipo de efecto */
  type: 'vapor' | 'duna' | 'gravity_well' | 'quantum_shockwave';
  /** Si el vapor está activo (puede parpadear) */
  isActive: boolean;
  /** Temporizador interno del efecto */
  timer: number;
}

/** Resultado completo de la generación táctica de un mapa */
export interface TacticalMap {
  /** Semilla usada para reproducibilidad */
  seed: number;
  /** Grilla 5x5 de celdas tácticas */
  cells: TacticalCell[];
  /** Lista de obstáculos pequeños de micro-cobertura */
  obstacles: Obstacle[];
  /** Landmarks únicos del mapa (max 1-2) */
  landmarks: Landmark[];
  /** Waypoints de navegación para la IA */
  waypoints: { x: number; y: number }[];
  /** Elementos interactivos del bioma */
  interactiveElements: InteractiveElement[];
}


