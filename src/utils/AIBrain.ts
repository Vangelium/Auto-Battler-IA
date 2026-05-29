import { NaturalScience, triggerVampireHeal, triggerBerserkerCascade, tickEntropicDrift } from '../ai/NaturalScience';
import {
  getComboContextBias,
  recordComboContextOutcome,
  resolveComboContextFromLiveState,
  resolveComboContextFromSnapshot,
} from '../ai/ComboContextMemory';
import { getComboDoctrineBias } from '../ai/DoctrineDirectiveEngine';
import { LogicChain, AIReactionWeights, ThreatAnalysis, ActionMemory, Projectile, RobotState, ComboDefinition, ComboLearningOutcome } from '../types';

export class AIBrain {
  public weights: AIReactionWeights;
  public memory: ActionMemory[] = [];
  private pendingActions: Map<string, ActionMemory> = new Map();
  private evolutionThreshold: number = 3; // Every 3 legendary outcomes or similar
  private evolutionPoints: number = 0;

  private readonly DEFAULT_WEIGHTS: AIReactionWeights = {
    bestDodgeDistance: 120, // pixels
    bestShieldDuration: 60, // frames
    panicLevel: 0, // 0 to 1
    reactionThreshold: 30, // frames (0.5s at 60fps)
    abilityLearnedWeights: {}, // Initialize
    comboContextWeights: {},
    comboDoctrineDirectives: {},
    aggressiveness: 0.5,
    evasion: 0.5
  };

  public currentMood: number = 0; // -1 (Panicked/Desperate) to +1 (Confident/Disciplined)

  constructor(public classId: string) {
    this.weights = this.loadWeights();
    if (this.weights.currentMood !== undefined) {
      this.currentMood = this.weights.currentMood;
    }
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
    this.weights.currentMood = this.currentMood;
    try {
      localStorage.setItem(this.getStorageKey(), JSON.stringify(this.weights));
    } catch (e) {
      console.warn('Failed to save AI matrix', e);
    }
  }

  public clearMemory() {
    this.weights = { ...this.DEFAULT_WEIGHTS };
    this.currentMood = 0;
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
    const tacticalContext = resolveComboContextFromLiveState(robot, threats);

    // Set global mood for visualization
    robot.currentMood = this.currentMood;

    // Evaluamos todos los combos y calculamos su "peso táctico" (score)
    const evaluatedCombos: { combo: ComboDefinition, score: number }[] = [];
    let maxEntropySoFar = 0;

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

      // ComboScore formula: Context + Learning - Risk
      const normalizedLearning = (combo.learnedWeight || 0) / 100;
      const contextualLearning = getComboContextBias(this.weights, combo.id, tacticalContext);
      const directiveLearning = getComboDoctrineBias(this.weights, combo.id, tacticalContext);
      
      let rawScore = (contextMatch * (1 + (combo.synergyScore || 0))) + (normalizedLearning * 2.0) + contextualLearning + directiveLearning - (combo.totalOvrCost * riskPenalty);
      
      // === CONTEXTUAL ENTROPY (Adaptive Exploration & Pseudo-emotion) ===
      
      const hpPercent = robot.currentHealth / robot.health;
      
      // 1. Stress Factor: When desperate or panicked, explore wildly
      const stressFactor = ((1 - hpPercent) * 0.3) + (ovrPercent * 0.2) + (this.weights.panicLevel * 0.4);
      
      // 2. Confidence Factor: (Obsession / Doctrine) 
      // Si el robot tiene vida y el combo tiene muy alto win-rate, se "obsesiona" y reduce su exploración.
      let confidenceFactor = 0;
      if (combo.learnedWeight > 10 && hpPercent > 0.4) {
         // Convierte un Win-Rate alto en una disciplina rígida
         confidenceFactor = Math.min(0.4, combo.learnedWeight / 100); 
      }
      
      // 3. Base Entropy & Mental Inertia (Hysteresis)
      const baseEntropy = 0.15;
      
      // Frustration from robot state (if stuck or failing recently)
      // Normalizamos la frustración (usualmente entre 0 y 100+) a un porcentaje
      const normalizedFrustration = Math.min(1.0, (robot.frustration || 0) / 50) * 0.3; 
      
      // La "inercia mental" (currentMood) afecta la entropía. 
      // Si está deprimido/paniqueado (-1), suma entropía. Si está muy confiado (+1), la resta.
      const moodImpact = -this.currentMood * 0.15;
      
      let calculatedEntropy = baseEntropy + stressFactor + normalizedFrustration + moodImpact - confidenceFactor;
      calculatedEntropy = Math.max(0.01, Math.min(0.85, calculatedEntropy)); // Cap it so it's never 100% random, nor 0%
      maxEntropySoFar = Math.max(maxEntropySoFar, calculatedEntropy);

      // Bonus actual de entropía tirando la "ruleta" de mutación táctica
      const entropyBonus = Math.random() * calculatedEntropy;

      // 4. Novelty Drive: Si un combo tiene WL negativo pero no se usa hace tiempo (implícito porque WL es muy bajo),
      // le damos un pequeño empujón proporcional a la entropía actual para que la IA pruebe reinventarse en momentos de crisis.
      const noveltyReward = (combo.learnedWeight < 0) ? (Math.random() * (0.05 + calculatedEntropy * 0.2)) : 0;

      let finalScore = rawScore + entropyBonus + noveltyReward;
      
      // Filtro mínimo de viabilidad
      if (finalScore > 0.1) {
        evaluatedCombos.push({ combo, score: finalScore });
      }
    }

    robot.currentEntropy = maxEntropySoFar;
    robot.tacticalEntropy = maxEntropySoFar;
    
    // Living State Mapping
    robot.morale = (this.currentMood + 1) / 2;
    robot.dominantDoctrine = robot.aggressiveness > 0.8 ? 'Anti-Swarm Ofensivo' : 
                            robot.evasion > 0.6 ? 'Evasión Táctica' : 
                            'Doctrina Equilibrada';
    robot.hiveCompatibility = 0.7 + (robot.resonanceScore || 0) * 0.05;
    robot.resonantCohesion = 0.5 + (robot.resonanceScore || 0) * 0.1;

    // --- COGNITIVE SIGNATURE EMERGENCE ---
    const hpPercent = robot.currentHealth / robot.health;
    const ovrPercent = (robot.overload || 0) / 100;
    
    if (robot.resonanceLevel > 3 && robot.resonanceScore > 5) {
      robot.cognitiveSignature = 'COLLECTIVE';
    } else if (robot.frustration > 80 || (hpPercent < 0.2 && this.currentMood > 0.5)) {
      robot.cognitiveSignature = 'BERSERK';
    } else if (robot.evasion > 0.8 && robot.speed > 4) {
      robot.cognitiveSignature = 'ORBITAL';
    } else if (robot.socialMemory && Object.keys(robot.socialMemory).length > 2) {
      robot.cognitiveSignature = 'SWARM';
    } else if (robot.currentEntropy > 0.7) {
      robot.cognitiveSignature = 'GLITCHED';
    } else if (robot.currentTargetId) {
      robot.cognitiveSignature = 'HUNT';
    } else {
      robot.cognitiveSignature = 'PATROL';
    }
    robot.signatureIntensity = Math.min(1.0, (robot.signatureIntensity || 0.1) + 0.01);

    // --- BEHAVIOR MODULE EMERGENCE ---
    // Instead of fixed classes, we assign behaviors based on stats/evolution
    if (!robot.behaviors) robot.behaviors = [];
    
    const hasBehavior = (type: string) => robot.behaviors.some(b => b.type === type);
    const addBehavior = (type: any, intensity: number) => {
      if (!hasBehavior(type)) robot.behaviors.push({ type, intensity, cooldown: 0 });
    };

    // Organic behavior distribution
    if (robot.aggressiveness > 0.9 && robot.speed > 0.75) addBehavior('MELEE', 0.8);
    if (robot.resonanceScore > 4) addBehavior('SUPPORT', 0.6);
    if (robot.resonanceLevel > 2) addBehavior('SUMMONER', 0.5);
    if (robot.currentEntropy > 0.6) addBehavior('PARASITE', 0.4);
    if (robot.evasion > 0.7) addBehavior('SURVIVALIST', 0.9);
    if (robot.evasion > 0.65 && robot.aggressiveness > 0.55) addBehavior('STALKER', 0.65);
    if ((robot.defense || 0) > 0 || robot.chassisType === 'heavy' || (robot.hiveCompatibility || 0) > 0.75) {
      addBehavior('GUARDIAN', 0.55);
    }
    if ((robot.currentEntropy || 0) > 0.75 || robot.resonanceLevel > 3) addBehavior('SPLITTER', 0.45);
    if (robot.isBoss) {
      addBehavior('SUMMONER', 1.0);
      addBehavior('GUARDIAN', 0.8);
    }

    // ROULETTE WHEEL SELECTION (Softmax aproximado)
    // En lugar de tomar siempre el score más alto (lo cual causa convergencia absoluta),
    // le damos probabilidad a los combos basada en su peso táctico relativo.
    // Esto crea un metajuego vivo y doctrinas tácticas emergentes!
    
    // Convertir puntajes negativos o muy bajos a una base positiva pequeña
    let bestCombo: ComboDefinition | null = null;
    if (evaluatedCombos.length > 0) {
      bestCombo = evaluatedCombos[0].combo; // fallback
      
      const minScore = Math.min(...evaluatedCombos.map(c => c.score));
      const shift = minScore < 0 ? Math.abs(minScore) + 0.1 : 0;
      
      let totalWeight = 0;
      evaluatedCombos.forEach(c => {
         c.score = c.score + shift; // Desplazamos para que todo sea positivo
         totalWeight += c.score;
      });

      let randomValue = Math.random() * totalWeight;

      for (const ec of evaluatedCombos) {
        randomValue -= ec.score;
        if (randomValue <= 0) {
          bestCombo = ec.combo;
          break;
        }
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

  public updateMood(shift: number) {
    // Hysteresis: We don't instantly jump to extremes
    // We limit the shift, and then clamp
    const limitedShift = Math.max(-0.4, Math.min(0.4, shift));
    this.currentMood = Math.max(-1, Math.min(1, this.currentMood + limitedShift));
  }

  public evaluateComboResult(robot: RobotState, comboId: string, result: ComboLearningOutcome) {
    if (!robot.combos) return;
    const combo = robot.combos.find(c => c.id === comboId);
    if (!combo) return;

    let reward = 0;
    if (result === 'kill') reward = 20;
    else if (result === 'evade') reward = 15;
    else if (result === 'completed') reward = 6;
    else if (result === 'interrupted') reward = -10;
    else if (result === 'waste') reward = -5;
    else if (result === 'lethal') reward = -15;

    // Shift mood based on the outcome
    this.updateMood(reward * 0.01);

    if (robot.comboState?.learningSnapshot) {
      const context = resolveComboContextFromSnapshot(robot.comboState.learningSnapshot);
      recordComboContextOutcome(this.weights, comboId, context, result);
    }

    // Apply learning rate
    const lr = 0.5;
    combo.learnedWeight = Math.max(-100, Math.min(100, (combo.learnedWeight || 0) + (reward * lr)));
    
    // --- GENETIC EVOLUTION TRIGGER ---
    if (result === 'kill' || result === 'lethal' || result === 'evade') {
      this.evolutionPoints += result === 'kill' ? 1 : 0.5;
      if (this.evolutionPoints >= this.evolutionThreshold) {
        const organ = NaturalScience.getRandomOrgan();
        NaturalScience.evolve(robot, organ);
        this.evolutionPoints = 0;
        this.evolutionThreshold *= 1.4;
      }
    }

    // Pruning logic: if a combo is consistently failing, mark it for replacement
    if (combo.learnedWeight < -50 && !combo.isFavorite) {
       combo.isActive = false;
    }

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

    this.updateMood(reward * 0.005);

    const lr = 0.1;
    const baseline = 0;
    
    if (!this.weights.abilityLearnedWeights) {
        this.weights.abilityLearnedWeights = {};
    }
    const cw = this.weights.abilityLearnedWeights[abilityId] || 0;
    this.weights.abilityLearnedWeights[abilityId] = cw + lr * (reward - baseline);
    
    this.saveWeights();
  }

  public evaluateHit(robotId: string, damage: number, robot?: RobotState) {
    const pending = this.pendingActions.get(robotId);
    
    // Got hit! Drop mood significantly (panic / trauma)
    this.updateMood(-0.05);

    // Penalize aggression even if no pending action (we got hit!)
    this.weights.aggressiveness = Math.max(0.1, this.weights.aggressiveness - 0.05);
    this.weights.evasion = Math.min(1, this.weights.evasion + 0.05);
    this.weights.panicLevel = Math.min(1, this.weights.panicLevel + 0.1);

    // Organ hook: Nodo Berserk cascades aggression when damaged
    if (robot) {
      const damageRatio = damage / (robot.health || 100);
      triggerBerserkerCascade(robot, damageRatio);
    }

    if (!pending) {
        this.saveWeights();
        return;
    }

    if (pending.wasIncapacitated) {
      this.pendingActions.delete(robotId);
      return;
    }

    const isDodge = pending.action.includes('dodge');
    const isShield = pending.action.includes('rock_shield');

    if (isDodge || isShield) {
      // Penalize: We took damage despite trying to defend
      this.weights.bestDodgeDistance += 20; // Try dodging earlier
      this.weights.reactionThreshold += 5;
      
      this.memory.unshift({ ...pending });
      if (this.memory.length > 5) this.memory.pop();
    }
    
    this.saveWeights();
    this.pendingActions.delete(robotId);
  }

  public evaluateSuccess(robotId: string, type: 'kill' | 'damage', robot?: RobotState) {
    // Boost aggression and confidence
    if (type === 'kill') {
      this.updateMood(0.15);
      this.weights.aggressiveness = Math.min(1.2, this.weights.aggressiveness + 0.1);
      this.weights.evasion = Math.max(0.1, this.weights.evasion - 0.02);
      this.weights.panicLevel = Math.max(0, this.weights.panicLevel - 0.2);
      // Organ hook: Reactor Vampírico heals on kill
      if (robot) triggerVampireHeal(robot);
    } else {
      this.updateMood(0.02);
      this.weights.aggressiveness = Math.min(1.2, this.weights.aggressiveness + 0.02);
    }
    this.saveWeights();
  }

  public updateTactics(robot: RobotState, threats: ThreatAnalysis[]) {
    // Dynamically adjust weights based on density and proximity
    if (threats.length > 3) {
      // Swarmed: prioritize evasion
      this.weights.evasion = Math.min(1, this.weights.evasion + 0.01);
      this.weights.aggressiveness = Math.max(0.1, this.weights.aggressiveness - 0.005);
      this.weights.reactionThreshold = Math.min(60, this.weights.reactionThreshold + 1);
    } else if (threats.length === 0 && robot.currentTargetId) {
      // Safe and hunting: boost aggression
      this.weights.aggressiveness = Math.min(1.2, this.weights.aggressiveness + 0.01);
    }

    // Sync with robot instance — but RESPECT organ-modified baselines.
    // Organs write their directives into robot.aggressiveness/evasion at deploy time.
    // The brain only nudges from that organ-modified base, never overwriting it blindly.
    const organAgg = (robot as any)._organBaseAgg;
    const organEva = (robot as any)._organBaseEva;
    if (organAgg !== undefined) {
      // Brain learning nudges are additive on top of the organ baseline
      robot.aggressiveness = Math.max(0, Math.min(2.0, organAgg + (this.weights.aggressiveness - 0.5)));
    } else {
      robot.aggressiveness = this.weights.aggressiveness;
    }
    if (organEva !== undefined) {
      robot.evasion = Math.max(0, Math.min(1.0, organEva + (this.weights.evasion - 0.5)));
    } else {
      robot.evasion = this.weights.evasion;
    }
    // Organ hook: Inyector de Entropía drifts behavior over time
    const frameCount = (robot as any)._frameCount || 0;
    tickEntropicDrift(robot, frameCount);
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
                
                // If we avoided a hit, maybe we can be slightly more aggressive
                this.weights.aggressiveness = Math.min(1.2, this.weights.aggressiveness + 0.01);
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

  public analyzePlayerTactics(activeUnits: RobotState[]) {
    const players = activeUnits.filter(u => u.team === 'player' && u.currentHealth > 0);
    if (players.length === 0) return;

    // Calculate average player health and aggression
    const avgPlayerHp = players.reduce((sum, p) => sum + (p.currentHealth / p.health), 0) / players.length;
    
    if (avgPlayerHp < 0.4) {
      // Players are weak: increase killer instinct
      this.weights.aggressiveness = Math.min(1.2, this.weights.aggressiveness + 0.05);
      this.weights.evasion = Math.max(0.1, this.weights.evasion - 0.01);
    } else if (avgPlayerHp > 0.8) {
      // Players are strong: play more cautiously
      this.weights.evasion = Math.min(1, this.weights.evasion + 0.02);
      this.weights.aggressiveness = Math.max(0.2, this.weights.aggressiveness - 0.01);
    }
  }
}
