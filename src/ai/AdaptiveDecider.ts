import { AIContext, LogicChain, AdaptiveWeights, DecisionLog, ConfidenceMetrics, BaseAbility, AbilityContextSnapshot } from '../types';
import { AVAILABLE_ABILITIES } from './AbilityPool';

interface ActionCandidate {
  chain?: LogicChain;
  ability?: BaseAbility;
  score: number;
  confidence: number;
  isAutonomous: boolean;
  reason?: string;
}

export interface DecisionDebugInfo {
  bestCandidateName: string;
  bestScore: number;
  reason: string;
  allCandidates: { name: string; score: number; reason: string }[];
  timestamp: number;
}

export class AdaptiveDecider {
  public weights: AdaptiveWeights = {};
  public usageCount: Record<string, number> = {};
  public memory: DecisionLog[] = [];
  public lastDecision: DecisionDebugInfo | null = null;
  
  private readonly LEARNING_RATE = 0.1;
  private readonly CONFIDENCE_THRESHOLD = 0.65;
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
  
  private matchAbilityContext(tags: string[], context: AbilityContextSnapshot, isEnemyVisible: boolean): { match: number; reason: string } {
      let match = 0;
      const reasons: string[] = [];
      
      if (tags.includes('survival') && context.hpPercent < 0.4) {
        match += 0.4;
        reasons.push(`LowHP(${(context.hpPercent * 100).toFixed(0)}%)`);
      }
      if (tags.includes('burst') && isEnemyVisible && context.avgEnemyDist < 300) {
        match += 0.4;
        reasons.push(`EnemyClose(${context.avgEnemyDist.toFixed(0)}px)`);
      }
      // IMPROVED: Higher bonus for flank abilities when target is behind wall
      if (tags.includes('flank') && context.targetBehindWall) {
        match += 0.7; // Increased from 0.5 to make Grapple/Ricochet more relevant
        reasons.push('TargetBehindWall');
      }
      // IMPROVED: Mobility bonus when blocked
      if (tags.includes('mobility') && context.targetBehindWall) {
        match += 0.6; // New: mobility abilities also useful when blocked
        reasons.push('NeedsMobility');
      }
      if (tags.includes('anti-swarm') && context.enemyCount > 1) {
        match += 0.5;
        reasons.push(`MultiEnemy(${context.enemyCount})`);
      }
      if (tags.includes('stealth') && context.hpPercent < 0.3 && context.enemyCount >= 1) {
        match += 0.5;
        reasons.push('CriticalHP+Enemies');
      }
      if (tags.includes('utility') && context.hpPercent < 0.6) {
        match += 0.3;
        reasons.push('NeedsUtility');
      }
      if (tags.includes('control') && context.avgEnemyDist < 200 && context.enemyCount >= 1) {
        match += 0.4;
        reasons.push('CloseRangeControl');
      }
      if (tags.includes('mobility') && context.avgEnemyDist > 400 && isEnemyVisible) {
        match += 0.4;
        reasons.push('FarEnemy');
      }

      return { 
        match: Math.min(1.0, match), 
        reason: reasons.length > 0 ? reasons.join(', ') : 'NoContextMatch' 
      };
  }

  public evaluateAbilitiesAndChains(
    robotId: string,
    context: AIContext,
    abilityContext: AbilityContextSnapshot,
    cooldowns: Record<string, number>,
    isEnemyVisible: boolean,
    availableChains: LogicChain[], 
    isAutonomousMode: boolean
  ): { chain?: LogicChain, ability?: BaseAbility } | null {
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
    for (const ability of AVAILABLE_ABILITIES) {
      if (cooldowns[ability.id] && cooldowns[ability.id] > 0) continue; // On cooldown
      if (abilityContext.ovrPercent * 100 < ability.ovrCost) continue; // Not enough OVR

      const { match: contextMatch, reason } = this.matchAbilityContext(ability.tags, abilityContext, isEnemyVisible);
      const equipmentSynergy = 1.0; // Base multiplier, could be extended later
      const experienceWeight = this.weights[ability.id] || 0;
      
      const riskPenalty = (1 - abilityContext.ovrPercent) * 0.02; // Steeper penalty for abilities
      
      let abilityScore = (contextMatch * equipmentSynergy) + experienceWeight - (ability.ovrCost * riskPenalty);
      
      // Always add to candidates for debug visibility (even if below threshold)
      candidates.push({ 
        ability, 
        score: abilityScore, 
        confidence: 1, 
        isAutonomous: true,
        reason: reason
      });
    }

    // Build debug info for all candidates
    const allCandidatesDebug = candidates.map(c => ({
      name: c.ability ? c.ability.name : (c.chain ? this.getActionKey(c.chain) : 'Unknown'),
      score: c.score,
      reason: c.reason || 'LegacyChain'
    })).sort((a, b) => b.score - a.score);

    // Filter to only viable candidates
    const viableCandidates = candidates.filter(c => c.score > this.CONFIDENCE_THRESHOLD);

    if (viableCandidates.length === 0) {
      // Record decision as "Auto-Attack" when no ability meets threshold
      this.lastDecision = {
        bestCandidateName: 'Auto-Attack',
        bestScore: allCandidatesDebug.length > 0 ? allCandidatesDebug[0].score : 0,
        reason: `Score < ${this.CONFIDENCE_THRESHOLD} threshold`,
        allCandidates: allCandidatesDebug.slice(0, 5),
        timestamp: Date.now()
      };
      return null;
    }

    viableCandidates.sort((a, b) => b.score - a.score);
    const bestCandidate = viableCandidates[0];

    // Record debug info
    this.lastDecision = {
      bestCandidateName: bestCandidate.ability ? bestCandidate.ability.name : (bestCandidate.chain ? this.getActionKey(bestCandidate.chain) : 'Unknown'),
      bestScore: bestCandidate.score,
      reason: bestCandidate.reason || 'ContextMatch',
      allCandidates: allCandidatesDebug.slice(0, 5),
      timestamp: Date.now()
    };

    // Record pending action for reward evaluation
    const actionKey = bestCandidate.ability ? bestCandidate.ability.id : this.getActionKey(bestCandidate.chain!);
    this.pendingActions.set(robotId, {
      actionKey: actionKey,
      context: { ...context }, // Snapshot legacy context for reward system
      timestamp: Date.now()
    });

    if (bestCandidate.ability) {
       return { ability: bestCandidate.ability };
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

  public getTopWeightedAbilities(count: number = 3): { name: string; weight: number }[] {
    const abilityWeights: { name: string; weight: number }[] = [];
    
    for (const ability of AVAILABLE_ABILITIES) {
      const weight = this.weights[ability.id] || 0;
      abilityWeights.push({ name: ability.name, weight });
    }
    
    // Sort by weight descending and take top N
    return abilityWeights
      .sort((a, b) => b.weight - a.weight)
      .slice(0, count);
  }
}
