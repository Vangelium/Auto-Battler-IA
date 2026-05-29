import type { PendingDoctrineSignal } from '../ai/AbilityDoctrinePlanner';
import type { DoctrineLearningOutcome } from '../ai/DoctrineLearningEngine';
import type { BaseAbility, RobotState } from '../types';
import type { CombatEventInput } from './CombatEventBus';

type LogType = 'info' | 'combat' | 'learning';

export interface AbilitySynergyActivation {
  id: string;
  events: CombatEventInput[];
}

export interface AbilityActivationRequest {
  robot: RobotState;
  ability: BaseAbility;
  allUnits: RobotState[];
  target: RobotState | null;
  targetAngle: number;
  enemyCount: number;
  pendingDoctrineSignal?: PendingDoctrineSignal;
  activateAbilityEffect: (
    robot: RobotState,
    abilityId: string,
    allUnits: RobotState[],
    target: RobotState | null,
    targetAngle: number,
  ) => void;
  tryTriggerSynergy?: () => AbilitySynergyActivation | null;
  recordAbilityUse: (robot: RobotState, abilityId: string) => void;
  emitCombatEvent: (event: CombatEventInput) => void;
  recordTacticalAction: (robot: RobotState, action: string, enemyCount: number) => void;
  addFloatingText: (x: number, y: number, text: string, color: string) => void;
  log: (message: string, type: LogType) => void;
  confirmDoctrineSignal: (robot: RobotState, signal: PendingDoctrineSignal) => void;
  recordDoctrineOutcome: (
    robot: RobotState,
    synergyId: string,
    outcome: DoctrineLearningOutcome,
    now?: number,
  ) => void;
}

export interface AbilityActivationResult {
  activated: boolean;
  reason?: 'insufficient_ovr';
  synergyId?: string;
  doctrineConfirmed: boolean;
}

export function activatePlannedAbility(request: AbilityActivationRequest): AbilityActivationResult {
  const {
    robot,
    ability,
    allUnits,
    target,
    targetAngle,
    enemyCount,
    pendingDoctrineSignal,
    activateAbilityEffect,
    tryTriggerSynergy,
    recordAbilityUse,
    emitCombatEvent,
    recordTacticalAction,
    addFloatingText,
    log,
    confirmDoctrineSignal,
    recordDoctrineOutcome,
  } = request;

  if ((robot.overload || 0) < ability.ovrCost) {
    return { activated: false, reason: 'insufficient_ovr', doctrineConfirmed: false };
  }

  if (!robot.abilityCooldowns) robot.abilityCooldowns = {};

  robot.overload = (robot.overload || 0) - ability.ovrCost;
  robot.abilityCooldowns[ability.id] = ability.cooldown;
  robot.activeAbilityId = ability.id;

  recordAbilityUse(robot, ability.id);
  emitCombatEvent({
    type: 'ability_used',
    sourceId: robot.id,
    sourceName: robot.name,
    targetId: target?.id,
    targetName: target?.name,
    abilityId: ability.id,
    abilityName: ability.name,
    message: `${robot.name} activa ${ability.name}`,
    tags: ['ai'],
  });

  activateAbilityEffect(robot, ability.id, allUnits, target, targetAngle);

  const synergy = tryTriggerSynergy?.() ?? null;
  if (synergy) {
    recordDoctrineOutcome(robot, synergy.id, 'synergy_triggered', pendingDoctrineSignal?.at);
    synergy.events.forEach(event => emitCombatEvent(event));
    recordAbilityUse(robot, `combo:${synergy.id}`);
    recordTacticalAction(robot, `combo:${synergy.id}`, enemyCount);
  }

  let doctrineConfirmed = false;
  if (pendingDoctrineSignal?.abilityId === ability.id) {
    confirmDoctrineSignal(robot, pendingDoctrineSignal);
    doctrineConfirmed = true;

    const doctrineText = pendingDoctrineSignal.phase === 'finish'
      ? 'REMATE DOCTRINAL'
      : 'VENTANA TACTICA';
    addFloatingText(
      robot.x,
      robot.y - 62,
      doctrineText,
      pendingDoctrineSignal.phase === 'finish' ? '#fbbf24' : '#67e8f9',
    );
    log(`[DOCTRINA] ${robot.name}: ${pendingDoctrineSignal.doctrineLabel}.`, 'learning');
  }

  addFloatingText(robot.x, robot.y - 45, `* ${ability.name}`, '#60a5fa');
  log(`[HABILIDAD] ${robot.name} activa: ${ability.name}`, 'combat');
  recordTacticalAction(robot, ability.id, enemyCount);

  return {
    activated: true,
    synergyId: synergy?.id,
    doctrineConfirmed,
  };
}
