import assert from 'node:assert/strict';
import { describe, it, beforeEach } from 'node:test';
import type { AbilityContextSnapshot, RobotState } from '../types';
import { getAbilityPoolForLoadout } from '../ai/AbilityPool';
import { planAbilityDoctrineAction, confirmDoctrineSignal } from '../ai/AbilityDoctrinePlanner';
import { DoctrineEventBus } from './DoctrineEventBus';

function makeRobot(overrides: Partial<RobotState> = {}): RobotState {
  return {
    id: 'unit-telem',
    name: 'Unidad Telemetría',
    classId: 'test',
    x: 100,
    y: 100,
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
    overload: 100,
    abilityCooldowns: {},
    recentActions: [],
    currentActionWindow: 0,
    lastKillsInWindow: 0,
    lastDamageDealtInWindow: 0,
    lastDamageTakenInWindow: 0,
    lastKnockbackDealtInWindow: 0,
    behaviors: [],
    organs: [],
    energy: 100,
    maxEnergy: 100,
    resonanceLevel: 0,
    ...overrides,
  } as unknown as RobotState;
}

function makeContext(overrides: Partial<AbilityContextSnapshot> = {}): AbilityContextSnapshot {
  return {
    hpPercent: 1,
    ovrPercent: 1,
    enemyCount: 3,
    avgEnemyDist: 240,
    isPinned: false,
    targetBehindWall: false,
    ...overrides,
  };
}

describe('DoctrineEventBus telemetry', () => {
  beforeEach(() => {
    DoctrineEventBus.reset();
  });

  // ─── intent_created ────────────────────────────────────────────────────────

  it('emits intent_created when a new doctrine window is opened', () => {
    const robot = makeRobot();
    const pool = getAbilityPoolForLoadout(['gravity_well', 'kinetic_burst']);

    planAbilityDoctrineAction({
      robot,
      abilityPool: pool,
      abilityContext: makeContext({ enemyCount: 4 }),
      cooldowns: {},
      now: 1000,
    });

    const events = DoctrineEventBus.recent();
    const created = events.find(e => e.kind === 'intent_created');
    assert.ok(created, 'should emit intent_created');
    assert.equal(created!.robotId, 'unit-telem');
    assert.equal(created!.synergyId, 'implosion_controlada');
    assert.equal(created!.abilityId, 'gravity_well');
    assert.equal(created!.phase, 'prepare');
    assert.equal(created!.now, 1000);
  });

  // ─── intent_replaced ──────────────────────────────────────────────────────

  it('emits intent_replaced when replanning to a different synergy', () => {
    const robot = makeRobot({
      abilityDoctrineIntent: {
        synergyId: 'implosion_controlada',
        synergyName: 'Implosion Controlada',
        setupAbilityId: 'gravity_well',
        triggerAbilityIds: ['kinetic_burst', 'plasma_nova'],
        startedAt: 1000,
        expiresAt: 9000,
      },
    });
    const pool = getAbilityPoolForLoadout([
      'gravity_well',
      'kinetic_burst',
      'thermal_camo',
      'quantum_leap',
    ]);

    // Finisher bloqueado → debe replanificar a protocolo_emboscada.
    planAbilityDoctrineAction({
      robot,
      abilityPool: pool,
      abilityContext: makeContext({ targetBehindWall: true, avgEnemyDist: 280 }),
      cooldowns: { kinetic_burst: 500, plasma_nova: 300 },
      now: 2000,
    });

    const events = DoctrineEventBus.recent();
    const replaced = events.find(e => e.kind === 'intent_replaced');
    assert.ok(replaced, 'should emit intent_replaced');
    assert.equal(replaced!.robotId, 'unit-telem');
    assert.equal(replaced!.now, 2000);
    assert.ok(replaced!.reason.includes('bloqueado'), 'reason should mention blocked');
  });

  // ─── finisher_blocked ─────────────────────────────────────────────────────

  it('emits finisher_blocked when finisher is on cooldown and no replan is possible', () => {
    const robot = makeRobot({
      abilityDoctrineIntent: {
        synergyId: 'implosion_controlada',
        synergyName: 'Implosion Controlada',
        setupAbilityId: 'gravity_well',
        triggerAbilityIds: ['kinetic_burst', 'plasma_nova'],
        startedAt: 1000,
        expiresAt: 9000,
      },
    });
    // Solo gravity_well disponible — sin finisher ni alternativas.
    const pool = getAbilityPoolForLoadout(['gravity_well']);

    planAbilityDoctrineAction({
      robot,
      abilityPool: pool,
      abilityContext: makeContext({ enemyCount: 2 }),
      cooldowns: { kinetic_burst: 500, plasma_nova: 300 },
      now: 2000,
    });

    const events = DoctrineEventBus.recent();
    const blocked = events.find(e => e.kind === 'finisher_blocked');
    assert.ok(blocked, 'should emit finisher_blocked');
    assert.equal(blocked!.synergyId, 'implosion_controlada');
    assert.equal(blocked!.phase, 'blocked');
    assert.equal(blocked!.now, 2000);
  });

  // ─── setup_executed / finisher_executed ───────────────────────────────────

  it('emits setup_executed when confirmDoctrineSignal is called for a prepare plan', () => {
    const robot = makeRobot();
    const pool = getAbilityPoolForLoadout(['gravity_well', 'kinetic_burst']);

    const plan = planAbilityDoctrineAction({
      robot,
      abilityPool: pool,
      abilityContext: makeContext({ enemyCount: 4 }),
      cooldowns: {},
      now: 5000,
    });

    assert.ok(plan, 'plan should exist');
    DoctrineEventBus.reset(); // limpiar intent_created para aislar el assert
    confirmDoctrineSignal(robot, plan!.pendingSignal);

    const events = DoctrineEventBus.recent();
    const executed = events.find(e => e.kind === 'setup_executed');
    assert.ok(executed, 'should emit setup_executed');
    assert.equal(executed!.abilityId, 'gravity_well');
    assert.equal(executed!.phase, 'prepare');
    assert.equal(executed!.now, 5000);
  });

  it('emits finisher_executed when confirmDoctrineSignal is called for a finish plan', () => {
    const now = 3000;
    const robot = makeRobot({
      abilityDoctrineIntent: {
        synergyId: 'implosion_controlada',
        synergyName: 'Implosion Controlada',
        setupAbilityId: 'gravity_well',
        triggerAbilityIds: ['kinetic_burst', 'plasma_nova'],
        startedAt: 1000,
        expiresAt: now + 5000,
      },
    });
    const pool = getAbilityPoolForLoadout(['gravity_well', 'kinetic_burst']);

    const plan = planAbilityDoctrineAction({
      robot,
      abilityPool: pool,
      abilityContext: makeContext({ enemyCount: 2 }),
      cooldowns: {},
      now,
    });

    assert.equal(plan?.phase, 'finish');
    DoctrineEventBus.reset();
    confirmDoctrineSignal(robot, plan!.pendingSignal);

    const events = DoctrineEventBus.recent();
    const executed = events.find(e => e.kind === 'finisher_executed');
    assert.ok(executed, 'should emit finisher_executed');
    assert.equal(executed!.abilityId, 'kinetic_burst');
    assert.equal(executed!.phase, 'finish');
    assert.equal(executed!.now, now);
  });

  // ─── intent_expired ───────────────────────────────────────────────────────

  it('emits intent_expired when a stale window is cleared', () => {
    const robot = makeRobot({
      abilityDoctrineIntent: {
        synergyId: 'implosion_controlada',
        synergyName: 'Implosion Controlada',
        setupAbilityId: 'gravity_well',
        triggerAbilityIds: ['kinetic_burst'],
        startedAt: 1000,
        expiresAt: 1500,
      },
    });
    const pool = getAbilityPoolForLoadout(['gravity_well', 'kinetic_burst']);

    planAbilityDoctrineAction({
      robot,
      abilityPool: pool,
      abilityContext: makeContext({ enemyCount: 3 }),
      cooldowns: {},
      now: 3000, // después de expiresAt
    });

    const events = DoctrineEventBus.recent();
    const expired = events.find(e => e.kind === 'intent_expired');
    assert.ok(expired, 'should emit intent_expired');
    assert.equal(expired!.synergyId, 'implosion_controlada');
    assert.equal(expired!.phase, 'expired');
    assert.equal(expired!.now, 3000);
  });

  // ─── Reloj del motor ──────────────────────────────────────────────────────

  it('all emitted events use motor time (input.now), not wall-clock', () => {
    const robot = makeRobot();
    const pool = getAbilityPoolForLoadout(['gravity_well', 'kinetic_burst']);
    const motorNow = 77777;

    planAbilityDoctrineAction({
      robot,
      abilityPool: pool,
      abilityContext: makeContext({ enemyCount: 4 }),
      cooldowns: {},
      now: motorNow,
    });

    const events = DoctrineEventBus.recent();
    assert.ok(events.length > 0, 'should have at least one event');
    events.forEach(event => {
      assert.equal(event.now, motorNow, `event ${event.kind} should use motor time`);
    });
  });

  // ─── debug flag ───────────────────────────────────────────────────────────

  it('listeners only receive events emitted with debug=true', () => {
    const received: string[] = [];
    const unsub = DoctrineEventBus.subscribe(e => received.push(e.kind));

    const robot = makeRobot();
    const pool = getAbilityPoolForLoadout(['gravity_well', 'kinetic_burst']);

    // debug=false (default) — listeners no deben recibir nada.
    planAbilityDoctrineAction({
      robot,
      abilityPool: pool,
      abilityContext: makeContext({ enemyCount: 4 }),
      cooldowns: {},
      now: 1000,
      debug: false,
    });
    assert.equal(received.length, 0, 'no events should reach listeners when debug=false');

    // debug=true — listeners sí deben recibir.
    robot.abilityDoctrineIntent = undefined;
    planAbilityDoctrineAction({
      robot,
      abilityPool: pool,
      abilityContext: makeContext({ enemyCount: 4 }),
      cooldowns: {},
      now: 2000,
      debug: true,
    });
    assert.ok(received.length > 0, 'events should reach listeners when debug=true');

    unsub();
  });
});
