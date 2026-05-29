import { ABILITY_SYNERGIES, DEFAULT_SYNERGY_WINDOW_MS } from '../data/abilitySynergies';
import type { AbilitySynergyDefinition } from '../data/abilitySynergies';
import type { AbilityContextSnapshot, BaseAbility, RobotState } from '../types';
import { DoctrineEventBus } from '../game/DoctrineEventBus';
import { getDoctrineLearningBias, recordDoctrineOutcome } from './DoctrineLearningEngine';

export type AbilityDoctrinePhase = 'prepare' | 'finish';

// ─── Señal doctrinal pendiente ────────────────────────────────────────────────
// El planner la devuelve como parte del plan.
// Arena la confirma en el robot SOLO después de que activateAbility tenga éxito.
// Esto evita señales sucias cuando la habilidad no llega a ejecutarse.
export interface PendingDoctrineSignal {
  abilityId: string;
  synergyId: string;
  synergyName: string;
  phase: AbilityDoctrinePhase;
  doctrineLabel: string;
  /** Tiempo simulado del motor en el que se generó el plan (input.now). */
  at: number;
}

export interface AbilityDoctrinePlanInput {
  robot: RobotState;
  abilityPool: BaseAbility[];
  abilityContext: AbilityContextSnapshot;
  cooldowns: Record<string, number>;
  now?: number;
  /** Si true, los eventos doctrinales se reenvían al battle log técnico. */
  debug?: boolean;
}

export interface AbilityDoctrinePlan {
  ability: BaseAbility;
  phase: AbilityDoctrinePhase;
  synergyId: string;
  synergyName: string;
  doctrineLabel: string;
  confidence: number;
  /** Señal pendiente — confirmar en el robot solo tras éxito de activación. */
  pendingSignal: PendingDoctrineSignal;
}

// ─── Confirmación de señal ────────────────────────────────────────────────────
// Llamar desde Arena DESPUÉS de que activateAbility haya tenido éxito.
// Usa el tiempo simulado del motor (signal.at), no Date.now().
export function confirmDoctrineSignal(
  robot: RobotState,
  signal: PendingDoctrineSignal,
): void {
  (robot as RobotState & { __lastAbilityDoctrineSignal?: PendingDoctrineSignal })
    .__lastAbilityDoctrineSignal = signal;

  // Telemetría: setup o remate confirmado por Arena.
  DoctrineEventBus.emit({
    kind: signal.phase === 'finish' ? 'finisher_executed' : 'setup_executed',
    robotId: robot.id,
    robotName: robot.name,
    now: signal.at,
    abilityId: signal.abilityId,
    synergyId: signal.synergyId,
    phase: signal.phase === 'finish' ? 'finish' : 'prepare',
    reason: signal.doctrineLabel,
  });

  recordDoctrineOutcome(
    robot,
    signal.synergyId,
    signal.phase === 'finish' ? 'finisher_confirmed' : 'setup_confirmed',
    signal.at,
  );
}

// ─── Helpers internos ─────────────────────────────────────────────────────────

function canUseAbility(
  ability: BaseAbility,
  context: AbilityContextSnapshot,
  cooldowns: Record<string, number>,
): boolean {
  if ((cooldowns[ability.id] || 0) > 0) return false;
  return context.ovrPercent * 100 >= ability.ovrCost;
}

function scoreSynergy(
  synergy: AbilitySynergyDefinition,
  context: AbilityContextSnapshot,
  robot?: RobotState,
): number {
  let score = 0.1;

  if (synergy.id === 'implosion_controlada') {
    if (context.enemyCount >= 2) score += 0.5;
    if (context.avgEnemyDist <= 320) score += 0.2;
  } else if (synergy.id === 'protocolo_emboscada') {
    if (context.targetBehindWall) score += 0.45;
    if (context.avgEnemyDist >= 220) score += 0.22;
    if (context.isPinned) score += 0.18;
  } else if (synergy.id === 'contra_pulso') {
    if (context.isPinned) score += 0.5;
    if (context.hpPercent <= 0.55) score += 0.24;
  } else if (synergy.id === 'pulso_colmena') {
    if (context.hpPercent <= 0.75) score += 0.36;
    if (context.enemyCount >= 2) score += 0.14;
  } else if (synergy.id === 'lanza_roja') {
    if (context.enemyCount <= 2) score += 0.24;
    if (context.ovrPercent >= 0.55) score += 0.26;
  }

  const learnedBias = robot ? getDoctrineLearningBias(robot, synergy.id) : 0;
  return Math.max(0, Math.min(1, score + learnedBias));
}

function findAbility(
  pool: BaseAbility[],
  ids: string[],
  context: AbilityContextSnapshot,
  cooldowns: Record<string, number>,
): BaseAbility | null {
  return (
    ids
      .map(id => pool.find(ability => ability.id === id) ?? null)
      .find((ability): ability is BaseAbility =>
        Boolean(ability && canUseAbility(ability, context, cooldowns)),
      ) ?? null
  );
}

function buildPendingSignal(
  plan: Omit<AbilityDoctrinePlan, 'pendingSignal'>,
  now: number,
): PendingDoctrineSignal {
  return {
    abilityId: plan.ability.id,
    synergyId: plan.synergyId,
    synergyName: plan.synergyName,
    phase: plan.phase,
    doctrineLabel: plan.doctrineLabel,
    at: now,
  };
}

// ─── Planner principal ────────────────────────────────────────────────────────

export function planAbilityDoctrineAction(
  input: AbilityDoctrinePlanInput,
): AbilityDoctrinePlan | null {
  const { robot, abilityPool, abilityContext, cooldowns } = input;
  const now = input.now ?? Date.now();
  const debug = input.debug ?? false;

  // ── Expirar ventana vencida ──────────────────────────────────────────────
  if (robot.abilityDoctrineIntent && robot.abilityDoctrineIntent.expiresAt <= now) {
    recordDoctrineOutcome(robot, robot.abilityDoctrineIntent.synergyId, 'expired', now);
    DoctrineEventBus.emit({
      kind: 'intent_expired',
      robotId: robot.id,
      robotName: robot.name,
      now,
      synergyId: robot.abilityDoctrineIntent.synergyId,
      phase: 'expired',
      reason: `Ventana de ${robot.abilityDoctrineIntent.synergyName} venció sin remate`,
    }, debug);
    robot.abilityDoctrineIntent = undefined;
  }

  // ── Intent activo: intentar remate ──────────────────────────────────────
  if (robot.abilityDoctrineIntent) {
    const intent = robot.abilityDoctrineIntent;
    const finisher = findAbility(abilityPool, intent.triggerAbilityIds, abilityContext, cooldowns);

    if (finisher) {
      // Remate disponible: consumir el intent y devolver el plan de cierre.
      robot.abilityDoctrineIntent = undefined;
      const base = {
        ability: finisher,
        phase: 'finish' as AbilityDoctrinePhase,
        synergyId: intent.synergyId,
        synergyName: intent.synergyName,
        doctrineLabel: `${intent.synergyName}: remate`,
        confidence: 0.9,
      };
      return { ...base, pendingSignal: buildPendingSignal(base, now) };
    }

    // Finisher bloqueado — emitir telemetría.
    DoctrineEventBus.emit({
      kind: 'finisher_blocked',
      robotId: robot.id,
      robotName: robot.name,
      now,
      synergyId: intent.synergyId,
      phase: 'blocked',
      reason: `Finisher de ${intent.synergyName} en cooldown o sin OVR`,
    }, debug);
    recordDoctrineOutcome(robot, intent.synergyId, 'blocked', now);

    // Bug 1 fix — evaluar si replanificar con otra ruta viable.
    const replanCandidate = ABILITY_SYNERGIES
      .filter(s => s.id !== intent.synergyId)
      .map(synergy => {
        const setup = findAbility(abilityPool, synergy.requiredRecentAbilityIds, abilityContext, cooldowns);
        const fin   = findAbility(abilityPool, synergy.triggerAbilityIds, abilityContext, cooldowns);
        if (!setup || !fin) return null;
        return { synergy, setup, score: scoreSynergy(synergy, abilityContext, robot) };
      })
      .filter((c): c is { synergy: AbilitySynergyDefinition; setup: BaseAbility; score: number } =>
        Boolean(c) && c!.score >= 0.32,
      )
      .sort((a, b) => b.score - a.score)[0] ?? null;

    if (replanCandidate) {
      const windowMs = replanCandidate.synergy.windowMs ?? DEFAULT_SYNERGY_WINDOW_MS;
      robot.abilityDoctrineIntent = {
        synergyId: replanCandidate.synergy.id,
        synergyName: replanCandidate.synergy.name,
        setupAbilityId: replanCandidate.setup.id,
        triggerAbilityIds: replanCandidate.synergy.triggerAbilityIds,
        startedAt: now,
        expiresAt: now + windowMs,
      };

      DoctrineEventBus.emit({
        kind: 'intent_replaced',
        robotId: robot.id,
        robotName: robot.name,
        now,
        abilityId: replanCandidate.setup.id,
        synergyId: replanCandidate.synergy.id,
        phase: 'prepare',
        reason: `Replanificado a ${replanCandidate.synergy.name} (finisher anterior bloqueado)`,
      }, debug);

      const base = {
        ability: replanCandidate.setup,
        phase: 'prepare' as AbilityDoctrinePhase,
        synergyId: replanCandidate.synergy.id,
        synergyName: replanCandidate.synergy.name,
        doctrineLabel: `${replanCandidate.synergy.name}: ventana`,
        confidence: Math.max(0.45, replanCandidate.score),
      };
      return { ...base, pendingSignal: buildPendingSignal(base, now) };
    }

    // Sin alternativa: mantener ventana activa, no spamear setup.
    return null;
  }

  // ── Sin intent activo: buscar el mejor setup disponible ─────────────────
  const candidates = ABILITY_SYNERGIES
    .map(synergy => {
      const setup    = findAbility(abilityPool, synergy.requiredRecentAbilityIds, abilityContext, cooldowns);
      const finisher = findAbility(abilityPool, synergy.triggerAbilityIds, abilityContext, cooldowns);
      if (!setup || !finisher) return null;
      return { synergy, setup, score: scoreSynergy(synergy, abilityContext, robot) };
    })
    .filter((c): c is { synergy: AbilitySynergyDefinition; setup: BaseAbility; score: number } =>
      Boolean(c),
    )
    .sort((a, b) => b.score - a.score);

  const best = candidates[0];

  if (!best || best.score < 0.32) {
    DoctrineEventBus.emit({
      kind: 'no_viable_synergy',
      robotId: robot.id,
      robotName: robot.name,
      now,
      reason: best
        ? `Score insuficiente (${best.score.toFixed(2)} < 0.32) para ${best.synergy.name}`
        : 'Sin sinergias disponibles en el pool actual',
    }, debug);
    return null;
  }

  const windowMs = best.synergy.windowMs ?? DEFAULT_SYNERGY_WINDOW_MS;
  robot.abilityDoctrineIntent = {
    synergyId: best.synergy.id,
    synergyName: best.synergy.name,
    setupAbilityId: best.setup.id,
    triggerAbilityIds: best.synergy.triggerAbilityIds,
    startedAt: now,
    expiresAt: now + windowMs,
  };

  DoctrineEventBus.emit({
    kind: 'intent_created',
    robotId: robot.id,
    robotName: robot.name,
    now,
    abilityId: best.setup.id,
    synergyId: best.synergy.id,
    phase: 'prepare',
    reason: `Ventana abierta para ${best.synergy.name} (score ${best.score.toFixed(2)})`,
  }, debug);

  const base = {
    ability: best.setup,
    phase: 'prepare' as AbilityDoctrinePhase,
    synergyId: best.synergy.id,
    synergyName: best.synergy.name,
    doctrineLabel: `${best.synergy.name}: ventana`,
    confidence: Math.max(0.45, best.score),
  };
  return { ...base, pendingSignal: buildPendingSignal(base, now) };
}
