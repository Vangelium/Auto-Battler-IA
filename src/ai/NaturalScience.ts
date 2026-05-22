import { RobotState, SyntheticOrgan, SummonState } from '../types';
import { SYNTHETIC_ORGANS } from '../constants';

// ── NaturalScience — Organ → Behavior Translator ───────────────────────────
// This module is the bridge between what a unit *has installed* and what
// it *actually does*. Each organ modifies AI decision parameters directly,
// not just raw stats. The AI loop reads these at runtime every frame.

export const ORGAN_LIBRARY: SyntheticOrgan[] = SYNTHETIC_ORGANS;

// The full set of AI behavior keys injected into RobotState by organs.
// These are read by AIBrain and AdaptiveDecider during the game loop.
export interface OrganBehaviorState {
  // Core behavioral dispositions (0–2 range, 1 = neutral)
  aggressionOverride?: number;
  evasionOverride?: number;
  selfPreservationThreshold?: number; // Below this HP%, unit will flee
  allyAttachmentRate?: number;        // 0–1: how strongly it seeks allies

  // Targeting directive (overrides default targeting logic)
  targetPriorityOverride?: 'low_health' | 'high_threat' | 'nearest' | 'isolated' | 'allied_support';
  combatRole?: NonNullable<SyntheticOrgan['aiDirective']['combatRole']>;

  // Behavioral silhouette flags (read by Arena rendering for visual cues)
  isBerserking?: boolean;     // Unit is in berserker cascade
  isVampirePredator?: boolean;// Unit is hunting specifically low-HP targets
  isPhantomMode?: boolean;    // Unit is using unpredictable repositioning
  isEntropic?: boolean;       // Unit's behavior is deliberately chaotic
  isCollective?: boolean;     // Unit is anchoring to hive formation
  isDefensiveOrganism?: boolean;
  isSupportOrganism?: boolean;
  isParasiticOrganism?: boolean;
}

/**
 * applyOrganBehavior — The core translator.
 *
 * Called once when a unit is deployed (in Arena.tsx initialization)
 * and again at key combat thresholds (damage taken, ally destroyed, etc.)
 *
 * It reads each installed organ's aiDirective and behaviorProfile,
 * then writes the accumulated result into the robot's live state.
 */
export function applyOrganBehavior(robot: RobotState): void {
  if (!robot.organs || robot.organs.length === 0) return;

  // Start from the robot's base config values
  let aggressionMod = 0;
  let evasionMod = 0;
  let selfPreservationMod = 1.0;
  let allyAttachmentRate = 0;

  // Track behavioral silhouette flags
  const flags: Partial<OrganBehaviorState> = {};
  if (!robot.behaviors) robot.behaviors = [];
  const addBehaviorProtocol = (type: RobotState['behaviors'][number]['type'], intensity: number) => {
    const existing = robot.behaviors.find(behavior => behavior.type === type);
    if (existing) {
      existing.intensity = Math.max(existing.intensity, intensity);
      return;
    }
    robot.behaviors.push({ type, intensity, cooldown: 0 });
  };

  for (const organ of robot.organs) {
    const { aiDirective, behaviorProfile } = organ;

    // Accumulate numeric deltas from each organ's directive
    aggressionMod += aiDirective.aggressionDelta ?? 0;
    evasionMod += aiDirective.evasionDelta ?? 0;
    selfPreservationMod *= aiDirective.selfPreservationMod ?? 1.0;
    allyAttachmentRate = Math.max(allyAttachmentRate, aiDirective.allyAttachmentRate ?? 0);

    // Apply behavioral silhouette flags based on profile
    if (behaviorProfile === 'berserker') flags.isBerserking = true;
    if (behaviorProfile === 'predatory') flags.isVampirePredator = true;
    if (behaviorProfile === 'phantom') flags.isPhantomMode = true;
    if (behaviorProfile === 'entropic') flags.isEntropic = true;
    if (behaviorProfile === 'collective') flags.isCollective = true;
    if (behaviorProfile === 'defensive') flags.isDefensiveOrganism = true;
    if (behaviorProfile === 'supportive') flags.isSupportOrganism = true;
    if (behaviorProfile === 'parasitic') flags.isParasiticOrganism = true;

    if (behaviorProfile === 'predatory' || behaviorProfile === 'phantom') {
      addBehaviorProtocol('STALKER', behaviorProfile === 'predatory' ? 0.85 : 0.7);
    }
    if (behaviorProfile === 'defensive') {
      addBehaviorProtocol('GUARDIAN', 0.75);
    }
    if (behaviorProfile === 'supportive') {
      addBehaviorProtocol('SUPPORT', 0.9);
      addBehaviorProtocol('GUARDIAN', 0.55);
    }
    if (behaviorProfile === 'collective') {
      addBehaviorProtocol('GUARDIAN', 0.45);
      addBehaviorProtocol('SUMMONER', 0.45);
    }
    if (behaviorProfile === 'entropic') {
      addBehaviorProtocol('SPLITTER', 0.65);
      addBehaviorProtocol('PARASITE', 0.35);
    }
    if (behaviorProfile === 'parasitic') {
      addBehaviorProtocol('PARASITE', 0.85);
      addBehaviorProtocol('SPLITTER', 0.45);
    }
  }

  // Write the accumulated behavioral state into the robot
  // These values are read by AIBrain.decide() each frame
  const baseAgg = robot.aggressiveness ?? 0.5;
  const baseEva = robot.evasion ?? 0.5;

  robot.aggressiveness = Math.max(0, Math.min(2, baseAgg + aggressionMod));
  robot.evasion = Math.max(0, Math.min(1, baseEva + evasionMod));

  // Target priority: last installed organ with a directive wins
  const lastDirectiveOrgan = [...robot.organs]
    .reverse()
    .find(o => o.aiDirective.targetPriority);
  if (lastDirectiveOrgan) {
    (robot as any).organTargetPriority = lastDirectiveOrgan.aiDirective.targetPriority;
  }

  const lastRoleOrgan = [...robot.organs]
    .reverse()
    .find(o => o.aiDirective.combatRole);
  if (lastRoleOrgan) {
    (robot as any).organCombatRole = lastRoleOrgan.aiDirective.combatRole;
  }

  // Self-preservation: translates to the HP% at which the unit attempts retreat
  // Base is 0.25 (retreat below 25% HP). Organ multiplier shifts this.
  (robot as any).organSelfPreservationThreshold = 0.25 * selfPreservationMod;

  // Ally attachment rate for collective/support organs
  if (allyAttachmentRate > 0) {
    (robot as any).organAllyAttachment = allyAttachmentRate;
  }

  // Write silhouette flags
  Object.assign(robot as any, flags);

  // Save the organ-modified baseline so AIBrain.updateTactics() can
  // nudge relative to this rather than overwriting it.
  (robot as any)._organBaseAgg = robot.aggressiveness;
  (robot as any)._organBaseEva = robot.evasion;
}

/**
 * triggerBerserkerCascade — Called when a berserker-profile unit takes damage.
 * 
 * The Nodo Berserk doesn't just boost damage at install time — it continues
 * to modify behavior at runtime as the unit degrades.
 */
export function triggerBerserkerCascade(robot: RobotState, damageRatio: number): void {
  const hasBerserk = robot.organs.some(o => o.behaviorProfile === 'berserker');
  if (!hasBerserk) return;

  // The more damage taken, the more the cascade amplifies aggression
  const cascadeIntensity = damageRatio * 0.8; // 0 → 0.8 additional aggression
  robot.aggressiveness = Math.min(2.0, (robot.aggressiveness ?? 0.5) + cascadeIntensity);
  (robot as any).isBerserking = true;
}

/**
 * triggerVampireHeal — Called when a predatory-profile unit destroys an enemy.
 *
 * The Reactor Vampírico heals the unit at kill time, not just at install time.
 */
export function triggerVampireHeal(robot: RobotState): void {
  const hasVampire = robot.organs.some(o => o.behaviorProfile === 'predatory');
  if (!hasVampire) return;

  const healAmount = robot.health * 0.15;
  robot.currentHealth = Math.min(robot.health, robot.currentHealth + healAmount);
}

/**
 * tickEntropicDrift — Called every N frames for entropic-profile units.
 *
 * The Inyector de Entropía makes behavior increasingly unpredictable over time.
 * This is called from the Arena game loop.
 */
export function tickEntropicDrift(robot: RobotState, frameCount: number): void {
  const hasEntropy = robot.organs.some(o => o.behaviorProfile === 'entropic');
  if (!hasEntropy) return;

  // Every 300 frames (~5 seconds), randomly spike aggression and evasion
  if (frameCount % 300 === 0) {
    robot.aggressiveness = Math.max(0, Math.min(2.0,
      (robot.aggressiveness ?? 0.5) + (Math.random() - 0.3) * 0.4
    ));
    robot.evasion = Math.max(0, Math.min(1.0,
      (robot.evasion ?? 0.5) + (Math.random() - 0.5) * 0.3
    ));
  }
}

export class NaturalScience {
  /**
   * evolve — Installs an organ and immediately applies its behavioral consequences.
   * This is the key change: it no longer just pushes stat deltas.
   */
  static evolve(robot: RobotState, organ: SyntheticOrgan) {
    if (robot.organs.length >= 4) return;
    robot.organs.push(organ);

    // Apply stat bonuses (legacy path)
    if (organ.bonusStats) {
      Object.keys(organ.bonusStats).forEach(key => {
        const val = (organ.bonusStats as any)[key];
        if (typeof val === 'number') {
          (robot as any)[key] = ((robot as any)[key] || 0) + val;
        }
      });
    }

    // NEW: Apply behavioral consequences immediately
    applyOrganBehavior(robot);
  }

  static createProgeny(parent: RobotState): SummonState {
    return {
      ...parent,
      parentId: parent.id,
      id: `progeny_${parent.id}_${Date.now()}_${Math.floor(Math.random() * 10000)}`,
      name: `Progenie ${parent.name}`,
      lifespan: 600,
      x: parent.x + (Math.random() - 0.5) * 40,
      y: parent.y + (Math.random() - 0.5) * 40,
      angle: parent.angle,
      currentHealth: 30,
      health: 30,
      radius: Math.max(3, parent.radius * 0.55),
      damage: parent.damage * 0.4,
      speed: parent.speed * 1.2,
      color: parent.color,
      team: parent.team,
      isSummon: true,
      organs: [],
      behaviors: [{ type: 'MELEE', intensity: 1.0, cooldown: 0 }],
      robotAbilities: undefined,
      passiveAbilities: [],
      activeAbilityId: null,
      abilityCooldowns: {},
      currentCooldown: 0,
      energy: 0,
      maxEnergy: 0,
      resonanceLevel: 0,
      recentActions: [],
      currentActionWindow: 0,
      lastKillsInWindow: 0,
      lastDamageDealtInWindow: 0,
      lastDamageTakenInWindow: 0,
      lastKnockbackDealtInWindow: 0,
      state: 'ACTIVE'
    } as any;
  }

  static performFusion(robotA: RobotState, robotB: RobotState): RobotState {
    const fusionId = `fusion_${Date.now()}`;
    const name = `Singularidad ${robotA.name.split(' ')[0]}-${robotB.name.split(' ')[0]}`;

    const fused = {
      ...robotA,
      id: fusionId,
      name,
      mergedFrom: [robotA.id, robotB.id],
      health: robotA.health + robotB.health,
      currentHealth: robotA.currentHealth + robotB.currentHealth,
      damage: (robotA.damage + robotB.damage) * 0.8,
      speed: (robotA.speed + robotB.speed) * 0.6,
      viewRange: Math.max(robotA.viewRange || 0, robotB.viewRange || 0) * 1.2,
      organs: [...robotA.organs, ...robotB.organs].slice(0, 6),
      resonanceLevel: 1.0,
      energy: (robotA.energy || 0) + (robotB.energy || 0),
      color: "#ffffff",
    } as any;

    // Recompute behavioral state for the fusion
    applyOrganBehavior(fused);
    return fused;
  }

  static getRandomOrgan(): SyntheticOrgan {
    return ORGAN_LIBRARY[Math.floor(Math.random() * ORGAN_LIBRARY.length)];
  }
}
