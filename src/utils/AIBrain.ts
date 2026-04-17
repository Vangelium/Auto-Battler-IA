import { LogicChain, AIReactionWeights, ThreatAnalysis, ActionMemory, Projectile, RobotState, ComboDefinition } from '../types';

export class AIBrain {
  public weights: AIReactionWeights;
  public memory: ActionMemory[] = [];
  private pendingActions: Map<string, ActionMemory> = new Map();

  private readonly DEFAULT_WEIGHTS: AIReactionWeights = {
    bestDodgeDistance: 120, // pixels
    bestShieldDuration: 60, // frames
    panicLevel: 0, // 0 to 1
    reactionThreshold: 30, // frames (0.5s at 60fps)
    abilityLearnedWeights: {} // Initialize
  };

  constructor(public classId: string) {
    this.weights = this.loadWeights();
  }

  private getStorageKey() {
    return `brain_${this.classId}_matrix`;
  }

  private loadWeights(): AIReactionWeights {
    try {
      const saved = localStorage.getItem(this.getStorageKey());
      if (saved) {
        return { ...this.DEFAULT_WEIGHTS, ...JSON.parse(saved) };
      }
    } catch (e) {
      console.warn('Failed to load AI matrix', e);
    }
    return { ...this.DEFAULT_WEIGHTS };
  }

  public saveWeights() {
    try {
      localStorage.setItem(this.getStorageKey(), JSON.stringify(this.weights));
    } catch (e) {
      console.warn('Failed to save AI matrix', e);
    }
  }

  public clearMemory() {
    this.weights = { ...this.DEFAULT_WEIGHTS };
    this.memory = [];
    this.pendingActions.clear();
    this.saveWeights();
  }

  public analyzeThreats(robot: RobotState, projectiles: Projectile[]): ThreatAnalysis[] {
    const threats: ThreatAnalysis[] = [];

    for (const p of projectiles) {
      if (!p.active || p.ownerId === robot.id) continue;

      const dx = robot.x - p.x;
      const dy = robot.y - p.y;
      const distance = Math.sqrt(dx * dx + dy * dy);

      // Check if projectile is moving towards robot
      const dotProduct = dx * p.vx + dy * p.vy;
      if (dotProduct > 0) {
        const speed = Math.sqrt(p.vx * p.vx + p.vy * p.vy);
        const ttc = speed > 0.01 ? distance / speed : 9999;

        threats.push({
          projectileId: p.id,
          ttc,
          distance,
          damage: p.damage
        });
      }
    }

    // Sort by most imminent threat (lowest TTC)
    return threats.sort((a, b) => a.ttc - b.ttc);
  }

  private getActionKey(chain: LogicChain): string {
    return `${chain.trigger}->${chain.action}->${chain.modifier}`;
  }

  public decideCombo(
    robot: RobotState,
    threats: ThreatAnalysis[],
    availableCombos: ComboDefinition[],
    isAutonomousMode: boolean
  ): ComboDefinition | null {
    if (availableCombos.length === 0) return null;

    const activeCombos = availableCombos.filter(c => c.isActive);
    if (activeCombos.length === 0) return null;

    const mostImminentThreat = threats.length > 0 ? threats[0] : null;
    const isUnderThreat = mostImminentThreat && mostImminentThreat.ttc <= this.weights.reactionThreshold;
    const isLowHealth = (robot.currentHealth / robot.health) < 0.3;

    let bestCombo: ComboDefinition | null = null;
    let bestScore = -Infinity;

    for (const combo of activeCombos) {
      let contextMatch = 0;
      
      if (combo.tags.includes('survival') && isLowHealth) contextMatch += 0.4;
      if (combo.tags.includes('anti-swarm') && threats.length > 3) contextMatch += 0.4;
      if (combo.tags.includes('flank') && isUnderThreat) contextMatch += 0.3;
      if (combo.tags.includes('burst') && !isUnderThreat) contextMatch += 0.3;

      // Base weight from learning and UI
      let learnedWeight = combo.learnedWeight || 0;
      if (combo.isFavorite) learnedWeight += 0.2;

      // Risk penalty
      const ovrPercent = (robot.overload || 0) / 100;
      const riskPenalty = (1 - ovrPercent) * 0.01; 

      // ComboScore formula
      // comboScore = (contextMatch * equipmentSynergy) + learnedWeight - (totalOVRCost * riskPenalty) - cooldownPenalty.
      let score = (contextMatch * (1 + (combo.synergyScore || 0))) + learnedWeight - (combo.totalOvrCost * riskPenalty);

      if (score > 0.65 && score > bestScore) {
        bestScore = score;
        bestCombo = combo;
      }
    }

    if (bestCombo) {
      const isBusy = robot.currentCooldown > 0 || robot.isDashing || robot.isInvulnerable;
      
      this.pendingActions.set(robot.id, {
        action: bestCombo.id,
        timestamp: Date.now(),
        ttcAtExecution: mostImminentThreat ? mostImminentThreat.ttc : -1,
        distanceAtExecution: mostImminentThreat ? mostImminentThreat.distance : -1,
        wasIncapacitated: isBusy,
        threatId: mostImminentThreat ? mostImminentThreat.projectileId : 'none',
        initialHp: robot.currentHealth
      });

      return bestCombo;
    }

    return null;
  }

  public evaluateComboResult(robot: RobotState, comboId: string, result: 'kill' | 'evade' | 'interrupted' | 'waste' | 'lethal') {
    if (!robot.combos) return;
    const combo = robot.combos.find(c => c.id === comboId);
    if (!combo) return;

    let reward = 0;
    if (result === 'kill') reward = 15;
    else if (result === 'evade') reward = 15;
    else if (result === 'interrupted' || result === 'waste' || result === 'lethal') reward = -8;

    combo.learnedWeight = Math.max(-50, Math.min(50, (combo.learnedWeight || 0) + reward));
    
    // Also save registry
    const key = `brain_${this.classId}_combos`;
    try {
        localStorage.setItem(key, JSON.stringify(robot.combos));
    } catch(e) {}
  }

  public evaluateAbilityOutcome(abilityId: string, result: 'kill' | 'evade' | 'interrupted' | 'waste' | 'lethal' | 'utility_success') {
    let reward = 0;
    if (result === 'kill') reward = 10;
    else if (result === 'evade') reward = 10;
    else if (result === 'utility_success') reward = 5;
    else if (result === 'interrupted' || result === 'waste' || result === 'lethal') reward = -5;

    const lr = 0.1;
    const baseline = 0;
    
    if (!this.weights.abilityLearnedWeights) {
        this.weights.abilityLearnedWeights = {};
    }
    const cw = this.weights.abilityLearnedWeights[abilityId] || 0;
    this.weights.abilityLearnedWeights[abilityId] = cw + lr * (reward - baseline);
    
    this.saveWeights();
  }

  public evaluateHit(robotId: string, damage: number) {
    const pending = this.pendingActions.get(robotId);
    if (!pending) return;

    if (pending.wasIncapacitated) {
      this.pendingActions.delete(robotId);
      return;
    }

    const isDodge = pending.action.includes('dodge');
    const isShield = pending.action.includes('rock_shield');

    if (isDodge || isShield) {
      // Penalize: We took damage despite trying to defend
      this.weights.bestDodgeDistance += 20; // Try dodging earlier
      this.weights.reactionThreshold += 10;
      this.weights.panicLevel = Math.min(1, this.weights.panicLevel + 0.3);
      
      this.memory.unshift({ ...pending });
      if (this.memory.length > 5) this.memory.pop();
      this.saveWeights();
    }
    this.pendingActions.delete(robotId);
  }

  public evaluateEvadedThreat(threatId: string, activeUnits: RobotState[]) {
    // Check all pending actions to see if anyone was reacting to this threat
    for (const [robotId, pending] of this.pendingActions.entries()) {
      if (pending.threatId === threatId) {
        if (pending.wasIncapacitated) {
          this.pendingActions.delete(robotId);
          continue;
        }

        const robot = activeUnits.find(u => u.id === robotId);
        if (robot) {
          const combo = robot.combos?.find(c => c.id === pending.action);
          if (combo) {
            const hasDefense = combo.steps.some(s => s.action === 'dodge' || s.action === 'rock_shield');
            if (hasDefense) {
              if (pending.distanceAtExecution > 250) {
                this.weights.bestDodgeDistance -= 10;
              } else {
                this.weights.panicLevel = Math.max(0, this.weights.panicLevel - 0.1);
                this.evaluateComboResult(robot, combo.id, 'evade');
              }
              this.memory.unshift({ ...pending });
              if (this.memory.length > 5) this.memory.pop();
              this.saveWeights();
            }
          }
        }
        this.pendingActions.delete(robotId);
      }
    }
  }
}
