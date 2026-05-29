import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type { BaseAbility, RobotState } from '../types';
import type { PendingDoctrineSignal } from '../ai/AbilityDoctrinePlanner';
import { activatePlannedAbility } from './AbilityActivationSystem';
import type { CombatEventInput } from './CombatEventBus';

function makeAbility(overrides: Partial<BaseAbility> = {}): BaseAbility {
  return {
    id: 'gravity_well',
    name: 'Pozo de Gravedad',
    type: 'Action',
    ovrCost: 25,
    cooldown: 90,
    duration: 30,
    tags: ['control'],
    effectParams: {},
    isChannelled: false,
    breaksOnHit: false,
    ...overrides,
  };
}

function makeRobot(overrides: Partial<RobotState> = {}): RobotState {
  return {
    id: 'unit-activation',
    name: 'Unidad Activadora',
    classId: 'test',
    x: 50,
    y: 80,
    angle: 0,
    radius: 12,
    team: 'player',
    state: 'ACTIVE',
    health: 100,
    currentHealth: 100,
    speed: 1,
    damage: 20,
    cooldown: 40,
    currentCooldown: 0,
    color: '#22d3ee',
    aggressiveness: 0.5,
    evasion: 0.2,
    overload: 60,
    abilityCooldowns: {},
    behaviors: [],
    organs: [],
    energy: 100,
    maxEnergy: 100,
    resonanceLevel: 0,
    recentActions: [],
    currentActionWindow: 0,
    lastKillsInWindow: 0,
    lastDamageDealtInWindow: 0,
    lastDamageTakenInWindow: 0,
    lastKnockbackDealtInWindow: 0,
    ...overrides,
  } as unknown as RobotState;
}

function makeDeps() {
  const abilityUses: string[] = [];
  const combatEvents: CombatEventInput[] = [];
  const activatedEffects: string[] = [];
  const tacticalActions: string[] = [];
  const floatingTexts: string[] = [];
  const logs: string[] = [];
  const doctrineConfirmations: PendingDoctrineSignal[] = [];
  const doctrineOutcomes: string[] = [];

  return {
    calls: {
      abilityUses,
      combatEvents,
      activatedEffects,
      tacticalActions,
      floatingTexts,
      logs,
      doctrineConfirmations,
      doctrineOutcomes,
    },
    deps: {
      recordAbilityUse: (_robot: RobotState, abilityId: string) => abilityUses.push(abilityId),
      emitCombatEvent: (event: CombatEventInput) => combatEvents.push(event),
      activateAbilityEffect: (_robot: RobotState, abilityId: string) => activatedEffects.push(abilityId),
      recordTacticalAction: (_robot: RobotState, action: string) => tacticalActions.push(action),
      addFloatingText: (_x: number, _y: number, text: string) => floatingTexts.push(text),
      log: (message: string) => logs.push(message),
      confirmDoctrineSignal: (_robot: RobotState, signal: PendingDoctrineSignal) => doctrineConfirmations.push(signal),
      recordDoctrineOutcome: (_robot: RobotState, synergyId: string, outcome: string) =>
        doctrineOutcomes.push(`${synergyId}:${outcome}`),
    },
  };
}

describe('AbilityActivationSystem', () => {
  it('activates a planned ability and owns the basic Arena bookkeeping', () => {
    const robot = makeRobot({ overload: 60 });
    const ability = makeAbility();
    const { calls, deps } = makeDeps();

    const result = activatePlannedAbility({
      robot,
      ability,
      allUnits: [robot],
      target: null,
      targetAngle: 0,
      enemyCount: 3,
      ...deps,
    });

    assert.equal(result.activated, true);
    assert.equal(robot.overload, 35);
    assert.equal(robot.abilityCooldowns?.gravity_well, 90);
    assert.equal(robot.activeAbilityId, 'gravity_well');
    assert.deepEqual(calls.abilityUses, ['gravity_well']);
    assert.deepEqual(calls.activatedEffects, ['gravity_well']);
    assert.equal(calls.combatEvents[0].type, 'ability_used');
    assert.deepEqual(calls.tacticalActions, ['gravity_well']);
    assert.ok(calls.logs.some(message => message.includes('[HABILIDAD]')));
  });

  it('does not mutate combat state when the unit lacks enough OVR', () => {
    const robot = makeRobot({ overload: 10 });
    const ability = makeAbility({ ovrCost: 25 });
    const { calls, deps } = makeDeps();

    const result = activatePlannedAbility({
      robot,
      ability,
      allUnits: [robot],
      target: null,
      targetAngle: 0,
      enemyCount: 1,
      ...deps,
    });

    assert.equal(result.activated, false);
    assert.equal(result.reason, 'insufficient_ovr');
    assert.equal(robot.overload, 10);
    assert.equal(robot.activeAbilityId, undefined);
    assert.deepEqual(calls.abilityUses, []);
    assert.deepEqual(calls.activatedEffects, []);
    assert.deepEqual(calls.combatEvents, []);
  });

  it('records synergy learning and confirms matching doctrine signals after activation', () => {
    const robot = makeRobot({ overload: 100 });
    const ability = makeAbility({ id: 'kinetic_burst', name: 'Rafaga Cinetica' });
    const signal: PendingDoctrineSignal = {
      abilityId: 'kinetic_burst',
      synergyId: 'implosion_controlada',
      synergyName: 'Implosion Controlada',
      phase: 'finish',
      doctrineLabel: 'Implosion Controlada: remate',
      at: 4200,
    };
    const { calls, deps } = makeDeps();

    const result = activatePlannedAbility({
      robot,
      ability,
      allUnits: [robot],
      target: null,
      targetAngle: 0,
      enemyCount: 4,
      pendingDoctrineSignal: signal,
      tryTriggerSynergy: () => ({
        id: 'implosion_controlada',
        events: [{ type: 'synergy_triggered', sourceId: robot.id }],
      }),
      ...deps,
    });

    assert.equal(result.activated, true);
    assert.equal(result.synergyId, 'implosion_controlada');
    assert.equal(result.doctrineConfirmed, true);
    assert.deepEqual(calls.abilityUses, ['kinetic_burst', 'combo:implosion_controlada']);
    assert.deepEqual(calls.doctrineConfirmations, [signal]);
    assert.deepEqual(calls.doctrineOutcomes, ['implosion_controlada:synergy_triggered']);
    assert.deepEqual(calls.tacticalActions, ['combo:implosion_controlada', 'kinetic_burst']);
    assert.equal(calls.combatEvents.length, 2);
  });
});
