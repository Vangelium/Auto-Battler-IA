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
  logicChains?: LogicChain[];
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

// ==================== Battle Logger Types ====================

export type BattleEventType = 
  | 'ability_used'
  | 'ai_decision'
  | 'action_result'
  | 'robot_state'
  | 'combat_event';

export interface AbilityUsedEvent {
  type: 'ability_used';
  timestamp: number;
  robotId: string;
  abilityId: string;
  abilityName: string;
  contextSnapshot: AbilityContextSnapshot;
  score: number;
  executed: boolean;
}

export interface AIDecisionEvent {
  type: 'ai_decision';
  timestamp: number;
  robotId: string;
  bestCandidate: string;
  score: number;
  reason: string;
  thresholdMet: boolean;
}

export interface ActionResultEvent {
  type: 'action_result';
  timestamp: number;
  robotId: string;
  abilityId: string;
  outcome: 'success' | 'failed' | 'interrupted';
  reward: number;
}

export interface RobotStateEvent {
  type: 'robot_state';
  timestamp: number;
  robotId: string;
  hpPercent: number;
  ovrPercent: number;
  x: number;
  y: number;
  targetId: string | null;
}

export interface CombatEventData {
  type: 'combat_event';
  timestamp: number;
  combatType: 'hit' | 'evade' | 'kill' | 'death';
  sourceId: string;
  targetId: string;
  damage: number;
}

export type BattleEvent = 
  | AbilityUsedEvent 
  | AIDecisionEvent 
  | ActionResultEvent 
  | RobotStateEvent 
  | CombatEventData;

export interface AbilityMetrics {
  abilityId: string;
  abilityName: string;
  usageCount: number;
  successCount: number;
  totalReward: number;
  ovrSpent: number;
}

export interface DecisionDistribution {
  autoAttack: number;
  abilities: number;
  combos: number;
}

export interface ConfidenceDistribution {
  high: number;   // score >= 0.85
  medium: number; // score >= 0.65 && < 0.85
  low: number;    // score < 0.65
}

export interface WallInteractionStats {
  destructibleBreached: number;
  indestructibleAvoided: number;
  stuckCount: number;
}

export interface BattleSummary {
  // Metadatos
  battleId: string;
  startTime: number;
  endTime: number;
  durationMs: number;
  winner: string | null;
  
  // Estadísticas por robot
  robotStats: {
    [robotId: string]: {
      name: string;
      team: string;
      damageDealt: number;
      damageReceived: number;
      killCount: number;
      finalHp: number;
      ovrSpent: number;
    };
  };
  
  // Métricas de habilidades
  abilityMetrics: AbilityMetrics[];
  abilitySuccessRate: { [abilityId: string]: number };
  
  // Métricas de decisión
  decisionDistribution: DecisionDistribution;
  confidenceDistribution: ConfidenceDistribution;
  
  // Eficiencia
  ovrEfficiency: number; // daño_total / ovr_gastado
  
  // Interacción con paredes
  wallInteraction: WallInteractionStats;
  
  // Muestras de estado para gráficos (cada 5s)
  stateTimeline: {
    timestamp: number;
    robots: { [robotId: string]: { hp: number; ovr: number } };
  }[];
  
  // Log completo para exportar
  rawEvents: BattleEvent[];
}
