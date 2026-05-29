import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type { AbilityContextSnapshot, RobotState } from '../types';
import { getAbilityPoolForLoadout } from './AbilityPool';
import { planAbilityDoctrineAction, confirmDoctrineSignal } from './AbilityDoctrinePlanner';
import { recordDoctrineOutcome, resetDoctrineLearningMemory } from './DoctrineLearningEngine';

function makeRobot(overrides: Partial<RobotState> = {}): RobotState {
  return {
    id: 'unit-a',
    name: 'Unidad de prueba',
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

// ─── Tests originales (comportamiento D1 correcto) ────────────────────────────

describe('AbilityDoctrinePlanner', () => {
  it('prepares a control to burst synergy when both abilities are available', () => {
    const robot = makeRobot();
    const pool = getAbilityPoolForLoadout(['gravity_well', 'kinetic_burst']);

    const plan = planAbilityDoctrineAction({
      robot,
      abilityPool: pool,
      abilityContext: makeContext({ enemyCount: 4 }),
      cooldowns: {},
      now: 1000,
    });

    assert.equal(plan?.phase, 'prepare');
    assert.equal(plan?.ability.id, 'gravity_well');
    assert.equal(plan?.synergyId, 'implosion_controlada');
    assert.equal(robot.abilityDoctrineIntent?.synergyId, 'implosion_controlada');
  });

  it('finishes an active doctrine window with the matching trigger ability', () => {
    const robot = makeRobot({
      abilityDoctrineIntent: {
        synergyId: 'implosion_controlada',
        synergyName: 'Implosion Controlada',
        setupAbilityId: 'gravity_well',
        triggerAbilityIds: ['kinetic_burst', 'plasma_nova'],
        startedAt: 1000,
        expiresAt: 7500,
      },
    });
    const pool = getAbilityPoolForLoadout(['gravity_well', 'kinetic_burst']);

    const plan = planAbilityDoctrineAction({
      robot,
      abilityPool: pool,
      abilityContext: makeContext({ enemyCount: 2 }),
      cooldowns: {},
      now: 2200,
    });

    assert.equal(plan?.phase, 'finish');
    assert.equal(plan?.ability.id, 'kinetic_burst');
    assert.equal(plan?.synergyId, 'implosion_controlada');
    assert.equal(robot.abilityDoctrineIntent, undefined);
  });

  it('does not prepare a doctrine when the unit lacks a finisher', () => {
    const robot = makeRobot();
    const pool = getAbilityPoolForLoadout(['gravity_well']);

    const plan = planAbilityDoctrineAction({
      robot,
      abilityPool: pool,
      abilityContext: makeContext({ enemyCount: 4 }),
      cooldowns: {},
      now: 1000,
    });

    assert.equal(plan, null);
    assert.equal(robot.abilityDoctrineIntent, undefined);
  });

  it('expires stale doctrine windows instead of forcing old finishers', () => {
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

    const plan = planAbilityDoctrineAction({
      robot,
      abilityPool: pool,
      abilityContext: makeContext({ enemyCount: 3 }),
      cooldowns: {},
      now: 3000,
    });

    assert.equal(plan?.phase, 'prepare');
    assert.equal(plan?.ability.id, 'gravity_well');
    assert.equal(robot.abilityDoctrineIntent?.startedAt, 3000);
  });

  // ─── Bug 2: señal sucia ─────────────────────────────────────────────────────

  it('does not write __lastAbilityDoctrineSignal on the robot — signal is pending only', () => {
    const robot = makeRobot();
    const pool = getAbilityPoolForLoadout(['gravity_well', 'kinetic_burst']);

    planAbilityDoctrineAction({
      robot,
      abilityPool: pool,
      abilityContext: makeContext({ enemyCount: 4 }),
      cooldowns: {},
      now: 1000,
    });

    // El planner NO debe escribir la señal directamente en el robot.
    // Solo Arena puede confirmarla tras éxito de activación.
    assert.equal((robot as any).__lastAbilityDoctrineSignal, undefined);
  });

  it('confirmDoctrineSignal writes the signal on the robot using motor time', () => {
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
    // Simular que Arena confirma la señal tras activación exitosa.
    confirmDoctrineSignal(robot, plan!.pendingSignal);

    const signal = (robot as any).__lastAbilityDoctrineSignal;
    assert.ok(signal, 'signal should be set after confirmation');
    assert.equal(signal.abilityId, 'gravity_well');
    assert.equal(signal.phase, 'prepare');
    // La señal debe usar el tiempo del motor (5000), no Date.now().
    assert.equal(signal.at, 5000);
  });

  it('signal is not written if activation is never confirmed (simulated failure)', () => {
    const robot = makeRobot();
    const pool = getAbilityPoolForLoadout(['gravity_well', 'kinetic_burst']);

    const plan = planAbilityDoctrineAction({
      robot,
      abilityPool: pool,
      abilityContext: makeContext({ enemyCount: 4 }),
      cooldowns: {},
      now: 1000,
    });

    assert.ok(plan, 'plan should exist');
    // Arena NO llama confirmDoctrineSignal porque la activación falló (OVR insuficiente, etc.)
    // La señal no debe existir en el robot.
    assert.equal((robot as any).__lastAbilityDoctrineSignal, undefined);
  });

  // ─── Bug 3: tiempo determinista ─────────────────────────────────────────────

  it('pendingSignal.at uses input.now, not wall-clock time', () => {
    const robot = makeRobot();
    const pool = getAbilityPoolForLoadout(['gravity_well', 'kinetic_burst']);
    const simulatedNow = 99999;

    const plan = planAbilityDoctrineAction({
      robot,
      abilityPool: pool,
      abilityContext: makeContext({ enemyCount: 4 }),
      cooldowns: {},
      now: simulatedNow,
    });

    assert.ok(plan, 'plan should exist');
    assert.equal(plan!.pendingSignal.at, simulatedNow);
  });

  it('finish plan pendingSignal.at uses input.now', () => {
    const simulatedNow = 42000;
    const robot = makeRobot({
      abilityDoctrineIntent: {
        synergyId: 'implosion_controlada',
        synergyName: 'Implosion Controlada',
        setupAbilityId: 'gravity_well',
        triggerAbilityIds: ['kinetic_burst', 'plasma_nova'],
        startedAt: simulatedNow - 1000,
        expiresAt: simulatedNow + 5000, // ventana aún activa
      },
    });
    const pool = getAbilityPoolForLoadout(['gravity_well', 'kinetic_burst']);

    const plan = planAbilityDoctrineAction({
      robot,
      abilityPool: pool,
      abilityContext: makeContext({ enemyCount: 2 }),
      cooldowns: {},
      now: simulatedNow,
    });

    assert.equal(plan?.phase, 'finish');
    assert.equal(plan!.pendingSignal.at, simulatedNow);
  });

  // ─── Bug 1: liveness del intent ─────────────────────────────────────────────

  it('replans to a different synergy when the finisher is on cooldown', () => {
    // Intent activo para implosion_controlada, pero kinetic_burst está en cooldown.
    // El robot tiene thermal_camo + quantum_leap disponibles → protocolo_emboscada viable.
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

    // kinetic_burst y plasma_nova en cooldown → finisher bloqueado.
    const cooldowns = { kinetic_burst: 500, plasma_nova: 300 };

    const plan = planAbilityDoctrineAction({
      robot,
      abilityPool: pool,
      abilityContext: makeContext({
        enemyCount: 2,
        targetBehindWall: true,   // favorece protocolo_emboscada
        avgEnemyDist: 280,
      }),
      cooldowns,
      now: 2000,
    });

    // Debe replanificar a protocolo_emboscada en lugar de quedarse bloqueado.
    assert.ok(plan !== null, 'should replan instead of returning null');
    assert.equal(plan!.phase, 'prepare');
    assert.notEqual(robot.abilityDoctrineIntent?.synergyId, 'implosion_controlada');
  });

  it('returns null (not stuck) when finisher is blocked and no alternative exists', () => {
    // Intent activo, finisher en cooldown, y no hay otra sinergia viable.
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
    // Solo tiene gravity_well — sin finisher ni alternativas.
    const pool = getAbilityPoolForLoadout(['gravity_well']);
    const cooldowns = { kinetic_burst: 500, plasma_nova: 300 };

    const plan = planAbilityDoctrineAction({
      robot,
      abilityPool: pool,
      abilityContext: makeContext({ enemyCount: 2 }),
      cooldowns,
      now: 2000,
    });

    // Sin alternativa: retorna null pero mantiene el intent original activo.
    assert.equal(plan, null);
    // El intent original debe seguir activo (no se borró).
    assert.equal(robot.abilityDoctrineIntent?.synergyId, 'implosion_controlada');
  });

  it('valid combos still generate prepare/finish plans correctly after fixes', () => {
    // Verificar que el flujo completo prepare → finish sigue funcionando.
    const robot = makeRobot();
    const pool = getAbilityPoolForLoadout(['gravity_well', 'kinetic_burst']);
    const ctx = makeContext({ enemyCount: 4, avgEnemyDist: 200 });

    // Paso 1: prepare
    const preparePlan = planAbilityDoctrineAction({
      robot,
      abilityPool: pool,
      abilityContext: ctx,
      cooldowns: {},
      now: 1000,
    });
    assert.equal(preparePlan?.phase, 'prepare');
    assert.equal(preparePlan?.ability.id, 'gravity_well');
    assert.ok(preparePlan?.pendingSignal);
    assert.equal(preparePlan!.pendingSignal.phase, 'prepare');
    assert.equal(preparePlan!.pendingSignal.at, 1000);

    // Simular confirmación exitosa en Arena.
    confirmDoctrineSignal(robot, preparePlan!.pendingSignal);
    assert.equal((robot as any).__lastAbilityDoctrineSignal?.phase, 'prepare');

    // Paso 2: finish (gravity_well ahora en cooldown, kinetic_burst disponible)
    const finishPlan = planAbilityDoctrineAction({
      robot,
      abilityPool: pool,
      abilityContext: ctx,
      cooldowns: { gravity_well: 800 },
      now: 2500,
    });
    assert.equal(finishPlan?.phase, 'finish');
    assert.equal(finishPlan?.ability.id, 'kinetic_burst');
    assert.equal(finishPlan!.pendingSignal.phase, 'finish');
    assert.equal(finishPlan!.pendingSignal.at, 2500);

    // Confirmar remate.
    confirmDoctrineSignal(robot, finishPlan!.pendingSignal);
    assert.equal((robot as any).__lastAbilityDoctrineSignal?.phase, 'finish');
    assert.equal(robot.abilityDoctrineIntent, undefined);
  });

  it('uses learned doctrine memory as a bounded tiebreaker between viable synergies', () => {
    resetDoctrineLearningMemory();

    const robot = makeRobot({
      classId: 'stalker',
      soulId: 'S-TACTIC',
      lineageId: 'L-NOX',
    });
    const pool = getAbilityPoolForLoadout([
      'gravity_well',
      'kinetic_burst',
      'thermal_camo',
      'quantum_leap',
    ]);
    const ctx = makeContext({
      enemyCount: 3,
      avgEnemyDist: 280,
      targetBehindWall: true,
      isPinned: false,
    });

    recordDoctrineOutcome(robot, 'protocolo_emboscada', 'synergy_triggered', 1000);
    recordDoctrineOutcome(robot, 'protocolo_emboscada', 'synergy_triggered', 1600);

    const plan = planAbilityDoctrineAction({
      robot,
      abilityPool: pool,
      abilityContext: ctx,
      cooldowns: {},
      now: 2400,
    });

    assert.equal(plan?.synergyId, 'protocolo_emboscada');
    assert.equal(plan?.ability.id, 'thermal_camo');

    resetDoctrineLearningMemory();
  });
});
