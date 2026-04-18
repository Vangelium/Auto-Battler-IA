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
