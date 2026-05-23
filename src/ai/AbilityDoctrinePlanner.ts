import { ABILITY_SYNERGIES, DEFAULT_SYNERGY_WINDOW_MS } from '../data/abilitySynergies';
import type { AbilitySynergyDefinition } from '../data/abilitySynergies';
import type { AbilityContextSnapshot, BaseAbility, RobotState } from '../types';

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

  return Math.min(1, score);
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

  // ── Expirar ventana vencida ──────────────────────────────────────────────
  if (robot.abilityDoctrineIntent && robot.abilityDoctrineIntent.expiresAt <= now) {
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

    // Bug 1 fix — Finisher bloqueado: evaluar si replanificar con otra ruta.
    // Solo se replantea si existe una sinergia diferente completamente viable
    // (setup + finisher disponibles, score suficiente).
    // Esto evita que el planner quede muerto esperando un finisher en cooldown.
    const replanCandidate = ABILITY_SYNERGIES
      .filter(s => s.id !== intent.synergyId)
      .map(synergy => {
        const setup = findAbility(abilityPool, synergy.requiredRecentAbilityIds, abilityContext, cooldowns);
        const fin   = findAbility(abilityPool, synergy.triggerAbilityIds, abilityContext, cooldowns);
        if (!setup || !fin) return null;
        return { synergy, setup, score: scoreSynergy(synergy, abilityContext) };
      })
      .filter((c): c is { synergy: AbilitySynergyDefinition; setup: BaseAbility; score: number } =>
        Boolean(c) && c!.score >= 0.32,
      )
      .sort((a, b) => b.score - a.score)[0] ?? null;

    if (replanCandidate) {
      // Reemplazar intent con la nueva ruta viable.
      const windowMs = replanCandidate.synergy.windowMs ?? DEFAULT_SYNERGY_WINDOW_MS;
      robot.abilityDoctrineIntent = {
        synergyId: replanCandidate.synergy.id,
        synergyName: replanCandidate.synergy.name,
        setupAbilityId: replanCandidate.setup.id,
        triggerAbilityIds: replanCandidate.synergy.triggerAbilityIds,
        startedAt: now,
        expiresAt: now + windowMs,
      };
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

    // Finisher bloqueado y sin ruta alternativa: mantener la ventana activa,
    // no devolver plan (evitar spam de setup en cada tick).
    return null;
  }

  // ── Sin intent activo: buscar el mejor setup disponible ─────────────────
  const candidates = ABILITY_SYNERGIES
    .map(synergy => {
      const setup    = findAbility(abilityPool, synergy.requiredRecentAbilityIds, abilityContext, cooldowns);
      const finisher = findAbility(abilityPool, synergy.triggerAbilityIds, abilityContext, cooldowns);
      if (!setup || !finisher) return null;
      return { synergy, setup, score: scoreSynergy(synergy, abilityContext) };
    })
    .filter((c): c is { synergy: AbilitySynergyDefinition; setup: BaseAbility; score: number } =>
      Boolean(c),
    )
    .sort((a, b) => b.score - a.score);

  const best = candidates[0];
  if (!best || best.score < 0.32) return null;

  const windowMs = best.synergy.windowMs ?? DEFAULT_SYNERGY_WINDOW_MS;
  robot.abilityDoctrineIntent = {
    synergyId: best.synergy.id,
    synergyName: best.synergy.name,
    setupAbilityId: best.setup.id,
    triggerAbilityIds: best.synergy.triggerAbilityIds,
    startedAt: now,
    expiresAt: now + windowMs,
  };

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
