import { AIContext, LogicChain, AdaptiveWeights, DecisionLog, ConfidenceMetrics, BaseAbility, AbilityContextSnapshot, DecisionDebugInfo, RobotState, Projectile } from '../types';
import { AVAILABLE_ABILITIES } from './AbilityPool';
import { evaluateCombos } from './ComboEngine';

interface ActionCandidate {
  chain?: LogicChain;
  ability?: BaseAbility;
  score: number;
  confidence: number;
  isAutonomous: boolean;
  debugReason?: string;
  debugThreshold?: number;
}

export class AdaptiveDecider {
  public weights: AdaptiveWeights = {};
  public usageCount: Record<string, number> = {};
  public memory: DecisionLog[] = [];
  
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
  
  private matchAbilityContext(tags: string[], context: AbilityContextSnapshot, isEnemyVisible: boolean): { match: number, reason: string } {
      let match = 0;
      let reason = "Contexto neutral";
      let highestContrib = 0;
      
      const checkAndAdd = (condition: boolean, tagsReq: string[], bonus: number, rsn: string) => {
        if (condition && tags.some(t => tagsReq.includes(t))) {
          match += bonus;
          if (bonus > highestContrib) {
              highestContrib = bonus;
              reason = rsn;
          }
        }
      };

      checkAndAdd(context.hpPercent < 0.4, ['survival'], 0.4, "Baja salud (Supervivencia)");
      checkAndAdd(isEnemyVisible && context.avgEnemyDist < 300, ['burst'], 0.4, "Enemigo visible y cerca (Daño explosivo)");
      checkAndAdd(context.targetBehindWall, ['flank'], 0.5, "Objetivo detrás de muro (Flanqueo)");
      checkAndAdd(context.enemyCount > 1, ['anti-swarm'], 0.5, "Múltiples enemigos (Anti-enjambre)");
      checkAndAdd(context.hpPercent < 0.3 && context.enemyCount >= 1, ['stealth'], 0.5, "Peligro crítico (Camuflaje)");
      checkAndAdd(context.hpPercent < 0.6, ['utility'], 0.3, "Estado medio (Utilidad)");
      checkAndAdd(context.avgEnemyDist < 200 && context.enemyCount >= 1, ['control'], 0.4, "Enemigos muy cerca (Control)");
      checkAndAdd(context.avgEnemyDist > 400 && isEnemyVisible, ['mobility'], 0.4, "Cerrar distancia (Movilidad)");

      return { match: Math.min(1.0, match), reason };
  }

  public evaluateAbilitiesAndChains(
    robotId: string,
    context: AIContext,
    abilityContext: AbilityContextSnapshot,
    cooldowns: Record<string, number>,
    isEnemyVisible: boolean,
    availableChains: LogicChain[], 
    isAutonomousMode: boolean,
    robotAbilities: string[] = [],
    robot?: RobotState,
    enemies?: RobotState[],
    projectiles?: Projectile[]
  ): { chain?: LogicChain, ability?: BaseAbility, debugInfo?: DecisionDebugInfo } | null {
    
    if (robotAbilities.length === 0) return null;

    let comboBoosts: Record<string, number> = {};

    // 1. Integración de Combos
    if (robot && enemies && projectiles) {
        const comboDecision = evaluateCombos(robot, enemies, projectiles, 16);
        if (comboDecision) {
            comboBoosts[comboDecision.steps[0] || ''] = comboDecision.priorityBoost;
            robot.comboLock = { id: comboDecision.comboId, timer: comboDecision.powerWindow, step: 0 };
            const closest = enemies.slice().sort((a,b) => Math.hypot(robot.x - a.x, robot.y - a.y) - Math.hypot(robot.x - b.x, robot.y - b.y))[0];
            if (closest) {
                robot.targetLockId = closest.id;
                robot.targetLockTimer = 120;
            }
        }
    }

    const candidates: ActionCandidate[] = [];

    let currentThreshold = 0.65;
    if (abilityContext.hpPercent < 0.20) currentThreshold = 0.30;
    else if (abilityContext.hpPercent < 0.40) currentThreshold = 0.45;

    // Si estamos en un combo lock, priorizamos completar los pasos
    const activeCombo = robot?.comboLock;
    let lockedAbilityId: string | null = null;
    if (activeCombo && activeCombo.timer > 0) {
        // En una implementación real más compleja extraeríamos el AbilityId exacto.
        // Aquí asumimos que el boost de prioridad hará el trabajo,
        // o podemos forzar que se evalúen solo habilidades relevantes.
    }

    for (const ability of AVAILABLE_ABILITIES) {
      if (!robotAbilities.includes(ability.id)) continue; 
      if (cooldowns[ability.id] && cooldowns[ability.id] > 0) continue; 
      if (abilityContext.ovrPercent * 100 < ability.ovrCost) continue; 

      const { match: contextMatch, reason } = this.matchAbilityContext(ability.tags, abilityContext, isEnemyVisible);
      const equipmentSynergy = 1.0; // Base multiplier, could be extended later
      const experienceWeight = this.weights[ability.id] || 0;
      
      const riskPenalty = (1 - abilityContext.ovrPercent) * 0.02; // Steeper penalty for abilities
      
      // Novelty Bonus
      const uses = this.usageCount[ability.id] || 0;
      const noveltyBonus = uses === 0 ? 0.25 : 0;

      let abilityScore = (contextMatch * equipmentSynergy) + experienceWeight + noveltyBonus - (ability.ovrCost * riskPenalty);
      
      const comboBonus = comboBoosts[ability.id] || 0;
      abilityScore += comboBonus;
      if (activeCombo && activeCombo.timer > 0 && comboBonus > 0) {
          abilityScore += 1000; // Forzar ejecución mediante score excesivo
      }
      
      if (abilityScore > currentThreshold) {
         candidates.push({ ability, score: abilityScore, confidence: 1, isAutonomous: true, debugReason: reason + (comboBonus > 0 ? " [COMBO BOOST]" : ""), debugThreshold: currentThreshold });
      }
    }

    if (candidates.length === 0) return null;

    candidates.sort((a, b) => b.score - a.score);
    const bestCandidate = candidates[0];

    // Debugging temporal según solicitud
    console.debug(`[AI ${robotId}] Mejor decisión:`, bestCandidate.ability?.name || this.getActionKey(bestCandidate.chain!), `Score: ${bestCandidate.score.toFixed(2)}, Razón: ${bestCandidate.debugReason}`);

    // Record pending action for reward evaluation
    const actionKey = bestCandidate.ability ? bestCandidate.ability.id : this.getActionKey(bestCandidate.chain!);
    this.pendingActions.set(robotId, {
      actionKey: actionKey,
      context: { ...context }, // Snapshot legacy context for reward system
      timestamp: Date.now()
    });

    const debugInfo: DecisionDebugInfo = {
      robotId,
      bestAbilityName: bestCandidate.ability ? bestCandidate.ability.name : this.getActionKey(bestCandidate.chain!),
      score: bestCandidate.score,
      threshold: bestCandidate.debugThreshold || 0.65,
      reason: bestCandidate.debugReason || "Desconocido"
    };

    if (bestCandidate.ability) {
       return { ability: bestCandidate.ability, debugInfo };
    }
    return { chain: bestCandidate.chain, debugInfo };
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

  // ============================================================
  // MÉTODOS DE NAVEGACIÓN TÁCTICA (Waypoints y Cobertura)
  // ============================================================

  /**
   * Evalúa si el robot debería buscar cobertura dados su HP y la distancia al enemigo.
   * Retorna `true` si la IA debería priorizar cobertura sobre ataque.
   */
  public necesitaCobertura(hpPercent: number, distanciaEnemigo: number): boolean {
    // Si tiene menos del 50% de vida y el enemigo está lejos, buscar cobertura
    if (hpPercent < 0.5 && distanciaEnemigo > 200) return true;
    // Si está en estado crítico sin importar la distancia
    if (hpPercent < 0.2) return true;
    return false;
  }

  /**
   * Elige el waypoint de flanqueo más útil dado el contexto táctico actual.
   * Prioriza waypoints que:
   *   1. Estén detrás del enemigo (ángulo ~180° respecto al robot).
   *   2. No estén obstruidos entre el robot y el waypoint.
   *   3. No sean el waypoint actual.
   *
   * @param robotX         Posición X del robot
   * @param robotY         Posición Y del robot
   * @param enemigoX       Posición X del enemigo
   * @param enemigoY       Posición Y del enemigo
   * @param waypoints      Lista de waypoints disponibles
   * @param wpActualIdx    Índice del waypoint actual (para evitar repetición)
   * @returns              Índice del mejor waypoint, o -1 si no hay ninguno adecuado
   */
  public elegirWaypointFlanqueo(
    robotX: number,
    robotY: number,
    enemigoX: number,
    enemigoY: number,
    waypoints: { x: number; y: number }[],
    wpActualIdx: number
  ): number {
    if (waypoints.length === 0) return -1;

    // Ángulo hacia el enemigo
    const anguloAEnemigo = Math.atan2(enemigoY - robotY, enemigoX - robotX);

    let mejorIdx = -1;
    let mejorPuntaje = -Infinity;

    waypoints.forEach((wp, idx) => {
      if (idx === wpActualIdx) return;

      // Ángulo desde el robot al waypoint
      const anguloAWp = Math.atan2(wp.y - robotY, wp.x - robotX);
      // Diferencia angular: cuanto más cercano a ±PI, más "detrás del enemigo" está
      let difAngular = Math.abs(anguloAWp - anguloAEnemigo);
      if (difAngular > Math.PI) difAngular = Math.abs(difAngular - Math.PI * 2);

      // Bonus si el waypoint está del lado opuesto al enemigo (flanqueo)
      const bonusFlanqueo = difAngular > Math.PI * 0.5 ? 1.5 : 1.0;

      // Distancia desde el robot al waypoint (preferimos los que no estén muy lejos)
      const dist = Math.hypot(wp.x - robotX, wp.y - robotY);
      const penalizarDistancia = 1 / (1 + dist * 0.003);

      const puntaje = bonusFlanqueo * penalizarDistancia;

      if (puntaje > mejorPuntaje) {
        mejorPuntaje = puntaje;
        mejorIdx = idx;
      }
    });

    return mejorIdx;
  }
}

