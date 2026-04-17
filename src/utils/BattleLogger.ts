/**
 * BattleLogger - Sistema de registro de eventos de batalla para diagnóstico de IA
 * 
 * Características:
 * - Throttling por categoría para mantener 60 FPS
 * - Cálculo de métricas solo al finalizar la batalla
 * - Exportación de logs en formato JSON compacto
 */

import {
  BattleEvent,
  BattleSummary,
  AbilityMetrics,
  DecisionDistribution,
  ConfidenceDistribution,
  WallInteractionStats,
  AbilityUsedEvent,
  AIDecisionEvent,
  ActionResultEvent,
  RobotStateEvent,
  CombatEventData,
  AbilityContextSnapshot,
  RobotState
} from '../types';

// Intervalo mínimo entre eventos del mismo tipo (ms)
const THROTTLE_INTERVALS: Record<string, number> = {
  'ability_used': 100,
  'ai_decision': 100,
  'action_result': 50,
  'robot_state': 5000, // Muestreo cada 5s para gráficos
  'combat_event': 16   // Permitir eventos de combate más frecuentes
};

export class BattleLogger {
  private events: BattleEvent[] = [];
  private lastLogTime: Record<string, number> = {};
  private startTime: number = 0;
  private battleId: string = '';
  private isActive: boolean = false;
  
  // Estadísticas en tiempo real (acumuladas sin calcular)
  private damageByRobot: Record<string, { dealt: number; received: number }> = {};
  private killsByRobot: Record<string, number> = {};
  private ovrSpentByRobot: Record<string, number> = {};
  private wallBreaches: number = 0;
  private wallAvoidances: number = 0;
  private stuckEvents: number = 0;

  /**
   * Inicia una nueva sesión de logging
   */
  start(): void {
    this.events = [];
    this.lastLogTime = {};
    this.startTime = Date.now();
    this.battleId = `battle_${this.startTime}`;
    this.isActive = true;
    this.damageByRobot = {};
    this.killsByRobot = {};
    this.ovrSpentByRobot = {};
    this.wallBreaches = 0;
    this.wallAvoidances = 0;
    this.stuckEvents = 0;
  }

  /**
   * Detiene el logging
   */
  stop(): void {
    this.isActive = false;
  }

  /**
   * Verifica si el evento puede ser registrado (throttling)
   */
  private canLog(eventType: string): boolean {
    if (!this.isActive) return false;
    
    const now = Date.now();
    const interval = THROTTLE_INTERVALS[eventType] || 100;
    const lastTime = this.lastLogTime[eventType] || 0;
    
    if (now - lastTime < interval) return false;
    
    this.lastLogTime[eventType] = now;
    return true;
  }

  /**
   * Obtiene timestamp relativo al inicio de la batalla
   */
  private getRelativeTime(): number {
    return Date.now() - this.startTime;
  }

  // ==================== Métodos de Registro ====================

  /**
   * Registra el uso de una habilidad
   */
  logAbilityUsed(
    robotId: string,
    abilityId: string,
    abilityName: string,
    context: AbilityContextSnapshot,
    score: number,
    executed: boolean,
    ovrCost: number
  ): void {
    if (!this.canLog('ability_used')) return;

    const event: AbilityUsedEvent = {
      type: 'ability_used',
      timestamp: this.getRelativeTime(),
      robotId,
      abilityId,
      abilityName,
      contextSnapshot: { ...context },
      score,
      executed
    };
    this.events.push(event);

    // Acumular OVR gastado
    if (executed) {
      this.ovrSpentByRobot[robotId] = (this.ovrSpentByRobot[robotId] || 0) + ovrCost;
    }
  }

  /**
   * Registra una decisión de la IA
   */
  logAIDecision(
    robotId: string,
    bestCandidate: string,
    score: number,
    reason: string,
    thresholdMet: boolean
  ): void {
    if (!this.canLog('ai_decision')) return;

    const event: AIDecisionEvent = {
      type: 'ai_decision',
      timestamp: this.getRelativeTime(),
      robotId,
      bestCandidate,
      score,
      reason,
      thresholdMet
    };
    this.events.push(event);
  }

  /**
   * Registra el resultado de una acción
   */
  logActionResult(
    robotId: string,
    abilityId: string,
    outcome: 'success' | 'failed' | 'interrupted',
    reward: number
  ): void {
    if (!this.canLog('action_result')) return;

    const event: ActionResultEvent = {
      type: 'action_result',
      timestamp: this.getRelativeTime(),
      robotId,
      abilityId,
      outcome,
      reward
    };
    this.events.push(event);
  }

  /**
   * Registra el estado del robot (muestreado cada 5s)
   */
  logRobotState(robot: RobotState): void {
    if (!this.canLog('robot_state')) return;

    const event: RobotStateEvent = {
      type: 'robot_state',
      timestamp: this.getRelativeTime(),
      robotId: robot.id,
      hpPercent: robot.currentHealth / robot.health,
      ovrPercent: (robot.overload || 0) / 100,
      x: Math.round(robot.x),
      y: Math.round(robot.y),
      targetId: robot.currentTargetId || null
    };
    this.events.push(event);
  }

  /**
   * Registra un evento de combate
   */
  logCombatEvent(
    combatType: 'hit' | 'evade' | 'kill' | 'death',
    sourceId: string,
    targetId: string,
    damage: number
  ): void {
    if (!this.canLog('combat_event')) return;

    const event: CombatEventData = {
      type: 'combat_event',
      timestamp: this.getRelativeTime(),
      combatType,
      sourceId,
      targetId,
      damage
    };
    this.events.push(event);

    // Acumular estadísticas
    if (combatType === 'hit') {
      if (!this.damageByRobot[sourceId]) {
        this.damageByRobot[sourceId] = { dealt: 0, received: 0 };
      }
      if (!this.damageByRobot[targetId]) {
        this.damageByRobot[targetId] = { dealt: 0, received: 0 };
      }
      this.damageByRobot[sourceId].dealt += damage;
      this.damageByRobot[targetId].received += damage;
    }

    if (combatType === 'kill') {
      this.killsByRobot[sourceId] = (this.killsByRobot[sourceId] || 0) + 1;
    }
  }

  /**
   * Registra interacción con paredes
   */
  logWallInteraction(type: 'breach' | 'avoid' | 'stuck'): void {
    if (type === 'breach') this.wallBreaches++;
    else if (type === 'avoid') this.wallAvoidances++;
    else if (type === 'stuck') this.stuckEvents++;
  }

  // ==================== Generación de Resumen ====================

  /**
   * Genera el resumen de batalla con todas las métricas
   */
  generateSummary(robots: RobotState[], winner: string | null): BattleSummary {
    const endTime = Date.now();
    
    // Calcular estadísticas por robot
    const robotStats: BattleSummary['robotStats'] = {};
    for (const robot of robots) {
      robotStats[robot.id] = {
        name: robot.name,
        team: robot.team || 'unknown',
        damageDealt: this.damageByRobot[robot.id]?.dealt || 0,
        damageReceived: this.damageByRobot[robot.id]?.received || 0,
        killCount: this.killsByRobot[robot.id] || 0,
        finalHp: robot.currentHealth,
        ovrSpent: this.ovrSpentByRobot[robot.id] || 0
      };
    }

    // Calcular métricas de habilidades
    const abilityMetrics = this.calculateAbilityMetrics();
    const abilitySuccessRate = this.calculateAbilitySuccessRate();

    // Calcular distribución de decisiones
    const decisionDistribution = this.calculateDecisionDistribution();

    // Calcular distribución de confianza
    const confidenceDistribution = this.calculateConfidenceDistribution();

    // Calcular eficiencia de OVR
    const totalDamage = Object.values(robotStats).reduce((sum, r) => sum + r.damageDealt, 0);
    const totalOvr = Object.values(robotStats).reduce((sum, r) => sum + r.ovrSpent, 0);
    const ovrEfficiency = totalOvr > 0 ? totalDamage / totalOvr : 0;

    // Interacción con paredes
    const wallInteraction: WallInteractionStats = {
      destructibleBreached: this.wallBreaches,
      indestructibleAvoided: this.wallAvoidances,
      stuckCount: this.stuckEvents
    };

    // Generar timeline de estados
    const stateTimeline = this.generateStateTimeline(robots);

    return {
      battleId: this.battleId,
      startTime: this.startTime,
      endTime,
      durationMs: endTime - this.startTime,
      winner,
      robotStats,
      abilityMetrics,
      abilitySuccessRate,
      decisionDistribution,
      confidenceDistribution,
      ovrEfficiency,
      wallInteraction,
      stateTimeline,
      rawEvents: this.events
    };
  }

  /**
   * Calcula métricas agregadas por habilidad
   */
  private calculateAbilityMetrics(): AbilityMetrics[] {
    const metricsMap: Record<string, AbilityMetrics> = {};

    // Procesar eventos de habilidades usadas
    const abilityEvents = this.events.filter(e => e.type === 'ability_used') as AbilityUsedEvent[];
    for (const event of abilityEvents) {
      if (!metricsMap[event.abilityId]) {
        metricsMap[event.abilityId] = {
          abilityId: event.abilityId,
          abilityName: event.abilityName,
          usageCount: 0,
          successCount: 0,
          totalReward: 0,
          ovrSpent: 0
        };
      }
      if (event.executed) {
        metricsMap[event.abilityId].usageCount++;
      }
    }

    // Procesar resultados de acciones
    const resultEvents = this.events.filter(e => e.type === 'action_result') as ActionResultEvent[];
    for (const event of resultEvents) {
      if (metricsMap[event.abilityId]) {
        if (event.outcome === 'success') {
          metricsMap[event.abilityId].successCount++;
        }
        metricsMap[event.abilityId].totalReward += event.reward;
      }
    }

    return Object.values(metricsMap);
  }

  /**
   * Calcula tasa de éxito por habilidad
   */
  private calculateAbilitySuccessRate(): { [abilityId: string]: number } {
    const rates: { [abilityId: string]: number } = {};
    const metrics = this.calculateAbilityMetrics();

    for (const metric of metrics) {
      if (metric.usageCount > 0) {
        rates[metric.abilityId] = (metric.successCount / metric.usageCount) * 100;
      } else {
        rates[metric.abilityId] = 0;
      }
    }

    return rates;
  }

  /**
   * Calcula distribución de tipos de decisiones
   */
  private calculateDecisionDistribution(): DecisionDistribution {
    const decisions = this.events.filter(e => e.type === 'ai_decision') as AIDecisionEvent[];
    
    let autoAttack = 0;
    let abilities = 0;
    let combos = 0;

    for (const decision of decisions) {
      if (decision.bestCandidate === 'Auto-Attack') {
        autoAttack++;
      } else if (decision.bestCandidate.includes('Combo')) {
        combos++;
      } else {
        abilities++;
      }
    }

    return { autoAttack, abilities, combos };
  }

  /**
   * Calcula distribución de confianza en las decisiones
   */
  private calculateConfidenceDistribution(): ConfidenceDistribution {
    const decisions = this.events.filter(e => e.type === 'ai_decision') as AIDecisionEvent[];
    
    let high = 0;
    let medium = 0;
    let low = 0;

    for (const decision of decisions) {
      if (decision.score >= 0.85) high++;
      else if (decision.score >= 0.65) medium++;
      else low++;
    }

    return { high, medium, low };
  }

  /**
   * Genera timeline de estados para gráficos
   */
  private generateStateTimeline(robots: RobotState[]): BattleSummary['stateTimeline'] {
    const stateEvents = this.events.filter(e => e.type === 'robot_state') as RobotStateEvent[];
    const timeline: BattleSummary['stateTimeline'] = [];

    // Agrupar por timestamp (permitiendo 500ms de margen)
    const grouped: Record<number, RobotStateEvent[]> = {};
    for (const event of stateEvents) {
      const bucket = Math.floor(event.timestamp / 5000) * 5000; // Agrupar por 5s
      if (!grouped[bucket]) grouped[bucket] = [];
      grouped[bucket].push(event);
    }

    // Convertir a timeline
    for (const [timestamp, events] of Object.entries(grouped)) {
      const robotData: { [robotId: string]: { hp: number; ovr: number } } = {};
      for (const event of events) {
        robotData[event.robotId] = {
          hp: event.hpPercent * 100,
          ovr: event.ovrPercent * 100
        };
      }
      timeline.push({
        timestamp: parseInt(timestamp),
        robots: robotData
      });
    }

    return timeline.sort((a, b) => a.timestamp - b.timestamp);
  }

  /**
   * Exporta el log compacto en formato JSON
   */
  exportCompactLog(): string {
    // Agrupar eventos similares consecutivos
    const compactEvents: Array<{ event: BattleEvent; count: number }> = [];
    
    for (const event of this.events) {
      const last = compactEvents[compactEvents.length - 1];
      if (last && this.areEventsSimilar(last.event, event)) {
        last.count++;
      } else {
        compactEvents.push({ event, count: 1 });
      }
    }

    // Simplificar formato
    const simplified = compactEvents.map(({ event, count }) => {
      const base = {
        t: event.timestamp,
        type: event.type.charAt(0), // Primera letra
        ...this.simplifyEvent(event)
      };
      return count > 1 ? { ...base, x: count } : base;
    });

    return JSON.stringify({
      id: this.battleId,
      duration: Date.now() - this.startTime,
      events: simplified
    }, null, 0);
  }

  /**
   * Compara si dos eventos son similares (para agrupar)
   */
  private areEventsSimilar(a: BattleEvent, b: BattleEvent): boolean {
    if (a.type !== b.type) return false;
    
    if (a.type === 'ai_decision' && b.type === 'ai_decision') {
      return a.bestCandidate === b.bestCandidate && a.robotId === b.robotId;
    }
    
    return false;
  }

  /**
   * Simplifica un evento para exportación compacta
   */
  private simplifyEvent(event: BattleEvent): Record<string, unknown> {
    switch (event.type) {
      case 'ability_used':
        return { r: event.robotId, a: event.abilityId, s: +event.score.toFixed(2), e: event.executed };
      case 'ai_decision':
        return { r: event.robotId, c: event.bestCandidate, s: +event.score.toFixed(2), ok: event.thresholdMet };
      case 'action_result':
        return { r: event.robotId, a: event.abilityId, o: event.outcome.charAt(0), rw: event.reward };
      case 'robot_state':
        return { r: event.robotId, hp: +event.hpPercent.toFixed(2), ovr: +event.ovrPercent.toFixed(2) };
      case 'combat_event':
        return { ct: event.combatType, src: event.sourceId, tgt: event.targetId, dmg: event.damage };
      default:
        return {};
    }
  }

  /**
   * Obtiene el número de eventos registrados
   */
  getEventCount(): number {
    return this.events.length;
  }

  /**
   * Verifica si el logger está activo
   */
  isLogging(): boolean {
    return this.isActive;
  }
}

// Instancia singleton para uso global
export const battleLogger = new BattleLogger();
