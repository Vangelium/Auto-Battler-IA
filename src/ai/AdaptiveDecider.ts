import { AIContext, LogicChain, AdaptiveWeights, DecisionLog, ConfidenceMetrics, BaseAbility, AbilityContextSnapshot, RobotState } from '../types';
import { getAbilityPoolForLoadout } from './AbilityPool';
import { planAbilityDoctrineAction, type PendingDoctrineSignal } from './AbilityDoctrinePlanner';

interface ActionCandidate {
  chain?: LogicChain;
  ability?: BaseAbility;
  score: number;
  confidence: number;
  isAutonomous: boolean;
  /** Señal doctrinal pendiente — solo presente cuando la habilidad viene del planner. */
  pendingDoctrineSignal?: PendingDoctrineSignal;
}

export class AdaptiveDecider {
  public weights: AdaptiveWeights = {};
  public usageCount: Record<string, number> = {};
  public memory: DecisionLog[] = [];
  
  private readonly LEARNING_RATE = 0.1;
  private readonly CONFIDENCE_THRESHOLD = 0.65;
  private readonly ABILITY_CONFIDENCE_THRESHOLD = 0.34;
  private readonly AUTONOMOUS_THRESHOLD = 0.85;

  private pendingActions: Map<string, { actionKey: string, context: AIContext, timestamp: number }> = new Map();

  constructor(public classId: string) {
    this.loadWeights();
  }

  private getStorageKey() {
    return `brain_${this.classId}_weights`;
  }

  private loadWeights() {
    try {
      const saved = localStorage.getItem(this.getStorageKey());
      if (saved) {
        const data = JSON.parse(saved);
        this.weights = data.weights || {};
        this.usageCount = data.usageCount || {};
      }
    } catch (e) {
      console.warn('Failed to load AI weights', e);
    }
  }

  public saveWeights() {
    try {
      localStorage.setItem(this.getStorageKey(), JSON.stringify({
        weights: this.weights,
        usageCount: this.usageCount
      }));
    } catch (e) {
      console.warn('Failed to save AI weights', e);
    }
  }

  private getActionKey(chain: LogicChain): string {
    return `${chain.trigger}->${chain.action}->${chain.modifier}`;
  }

  private calculateContextRelevance(chain: LogicChain, context: AIContext): number {
    let relevance = 0;
    
    // Evaluate Trigger
    if (chain.trigger === 'on_projectile_incoming' && context.incomingProjectiles > 0) relevance += 0.5;
    if (chain.trigger === 'on_low_health' && context.hpPercent < 0.3) relevance += 0.5;

    // Evaluate Action synergy
    if (chain.action === 'dodge' && context.incomingProjectiles > 0) relevance += 0.3;
    if (chain.action === 'defend' && context.hpPercent < 0.5) relevance += 0.3;

    // Evaluate Modifier synergy
    if (chain.modifier === 'teleport' && context.nearestEnemyDist < 150) relevance += 0.2;
    if (chain.modifier === 'rock_shield' && context.incomingProjectiles > 1) relevance += 0.4;

    return Math.min(1, relevance);
  }

  private getOvrCost(chain: LogicChain): number {
    let cost = 0;
    if (chain.action === 'dodge') cost += 10;
    if (chain.modifier === 'teleport') cost += 30;
    if (chain.modifier === 'rock_shield') cost += 40;
    return cost;
  }
  
  private matchAbilityContext(tags: string[], context: AbilityContextSnapshot, isEnemyVisible: boolean): number {
      let match = 0;
      
      if (tags.includes('survival') && context.hpPercent < 0.7) match += 0.2;
      if (tags.includes('survival') && context.hpPercent < 0.4) match += 0.35;
      if (tags.includes('burst') && isEnemyVisible && context.avgEnemyDist < 450) match += 0.25;
      if (tags.includes('burst') && isEnemyVisible && context.avgEnemyDist < 260) match += 0.25;
      if (tags.includes('flank') && context.targetBehindWall) match += 0.5;
      if (tags.includes('anti-swarm') && context.enemyCount > 1) match += 0.35;
      if (tags.includes('stealth') && context.enemyCount >= 1 && (context.hpPercent < 0.55 || context.avgEnemyDist < 220)) match += 0.35;
      if (tags.includes('utility') && context.hpPercent < 0.85) match += 0.22;
      if (tags.includes('control') && context.avgEnemyDist < 360 && context.enemyCount >= 1) match += 0.28;
      if (tags.includes('control') && context.avgEnemyDist < 200 && context.enemyCount >= 1) match += 0.22;
      if (tags.includes('mobility') && isEnemyVisible && context.avgEnemyDist > 220) match += 0.28;
      if (tags.includes('mobility') && context.isPinned) match += 0.25;

      return Math.min(1.0, match);
  }

  public evaluateAbilitiesAndChains(
    robotId: string,
    context: AIContext,
    abilityContext: AbilityContextSnapshot,
    cooldowns: Record<string, number>,
    isEnemyVisible: boolean,
    availableChains: LogicChain[], 
    isAutonomousMode: boolean,
    robotAbilities?: string[],   // IDs de habilidades desbloqueadas por piezas
    robot?: RobotState,
  ): { chain?: LogicChain; ability?: BaseAbility; pendingDoctrineSignal?: PendingDoctrineSignal } | null {
    const candidates: ActionCandidate[] = [];

    // Evaluate Legacy Chains
    for (const chain of availableChains) {
      const actionKey = this.getActionKey(chain);
      const contextRelevance = this.calculateContextRelevance(chain, context);
      
      if (contextRelevance <= 0 && !isAutonomousMode) continue;

      const userBias = 0.8;
      const experienceWeight = this.weights[actionKey] || 0;
      const ovrCost = this.getOvrCost(chain);
      const costPenalty = (1 - context.ovrPercent) * 0.01; 

      let score = (contextRelevance * userBias) + experienceWeight - (ovrCost * costPenalty);
      const uses = this.usageCount[actionKey] || 0;
      const confidence = Math.min(1, (uses / 10) + (experienceWeight > 0 ? 0.2 : 0));

      let isAutonomous = false;
      if (isAutonomousMode && contextRelevance <= 0 && confidence > this.AUTONOMOUS_THRESHOLD && score > this.CONFIDENCE_THRESHOLD) {
        isAutonomous = true;
        score += 0.2;
      }

      if (score > this.CONFIDENCE_THRESHOLD || isAutonomous) {
        candidates.push({ chain, score, confidence, isAutonomous });
      }
    }

    // Evaluate New Individual Abilities (OVR pool)
    // Solo evaluar habilidades que el robot tiene desbloqueadas por sus piezas.
    // Si robotAbilities no está definido (robot sin piezas), usar todas las habilidades base.
    const abilityPool = getAbilityPoolForLoadout(robotAbilities);

    if (robot) {
      const doctrinePlan = planAbilityDoctrineAction({
        robot,
        abilityPool,
        abilityContext,
        cooldowns,
      });

      if (doctrinePlan) {
        candidates.push({
          ability: doctrinePlan.ability,
          score: 1.1 + doctrinePlan.confidence * 0.3,
          confidence: doctrinePlan.confidence,
          isAutonomous: true,
          pendingDoctrineSignal: doctrinePlan.pendingSignal,
        });
      }
    }

    for (const ability of abilityPool) {
      if (cooldowns[ability.id] && cooldowns[ability.id] > 0) continue; // On cooldown
      if (abilityContext.ovrPercent * 100 < ability.ovrCost) continue; // Not enough OVR

      const contextMatch = this.matchAbilityContext(ability.tags, abilityContext, isEnemyVisible);
      const equipmentSynergy = 1.0; // Base multiplier, could be extended later
      const experienceWeight = this.weights[ability.id] || 0;
      
      const readinessBonus = abilityContext.ovrPercent >= 0.85 ? 0.14 : abilityContext.ovrPercent >= 0.5 ? 0.07 : 0;
      const pressureBonus = abilityContext.isPinned ? 0.12 : 0;
      const costPenalty = ability.ovrCost / 1000;
      
      const abilityScore = (contextMatch * equipmentSynergy) + readinessBonus + pressureBonus + experienceWeight - costPenalty;
      
      if (contextMatch > 0.12 && abilityScore > this.ABILITY_CONFIDENCE_THRESHOLD) {
         candidates.push({ ability, score: abilityScore, confidence: 1, isAutonomous: true });
      }
    }

    if (candidates.length === 0) return null;

    candidates.sort((a, b) => b.score - a.score);
    const bestCandidate = candidates[0];

    // Record pending action for reward evaluation
    const actionKey = bestCandidate.ability ? bestCandidate.ability.id : this.getActionKey(bestCandidate.chain!);
    this.pendingActions.set(robotId, {
      actionKey: actionKey,
      context: { ...context }, // Snapshot legacy context for reward system
      timestamp: Date.now()
    });

    if (bestCandidate.ability) {
       return { ability: bestCandidate.ability, pendingDoctrineSignal: bestCandidate.pendingDoctrineSignal };
    }
    return { chain: bestCandidate.chain };
  }

  public evaluateOutcome(robotId: string, currentContext: AIContext, didEliminateEnemy: boolean) {
    const pending = this.pendingActions.get(robotId);
    if (!pending) return;

    const { actionKey, context: prevContext, timestamp } = pending;
    const timeElapsed = Date.now() - timestamp;
    
    // Only evaluate if enough time has passed to see results (e.g., 500ms)
    if (timeElapsed < 500) return;

    let reward = 0;

    // Positive Rewards
    if (didEliminateEnemy) reward += 10;
    
    // If we were about to take damage but didn't
    if (prevContext.incomingProjectiles > 0 && currentContext.recentDamageTaken === 0) {
      reward += 10;
    }

    // Negative Rewards
    // Took damage shortly after using ability
    if (currentContext.recentDamageTaken > 0) {
      reward -= 5;
    }
    
    // Wasted OVR without effect (e.g., dodged but no projectiles and no damage avoided)
    if (prevContext.incomingProjectiles === 0 && currentContext.recentDamageTaken === 0 && !didEliminateEnemy) {
       reward -= 2; // Slight penalty for spamming
    }

    // Update weights
    const currentWeight = this.weights[actionKey] || 0;
    const baseline = 0; // Expected reward baseline
    this.weights[actionKey] = currentWeight + this.LEARNING_RATE * (reward - baseline);
    
    // Update usage count
    this.usageCount[actionKey] = (this.usageCount[actionKey] || 0) + 1;

    // Log memory
    const confidence = Math.min(1, (this.usageCount[actionKey] / 10) + (this.weights[actionKey] > 0 ? 0.2 : 0));
    this.memory.unshift({
      timestamp: Date.now(),
      contextSnapshot: prevContext,
      action: actionKey,
      reward,
      confidence
    });

    // Keep memory bounded
    if (this.memory.length > 5) {
      this.memory.pop();
    }

    this.saveWeights();
    this.pendingActions.delete(robotId);
  }

  public getConfidenceMetrics(): ConfidenceMetrics[] {
    return Object.keys(this.weights).map(action => {
      const uses = this.usageCount[action] || 0;
      const weight = this.weights[action] || 0;
      const confidence = Math.min(1, (uses / 10) + (weight > 0 ? 0.2 : 0));
      return { action, confidence, uses };
    }).sort((a, b) => b.confidence - a.confidence);
  }
}
