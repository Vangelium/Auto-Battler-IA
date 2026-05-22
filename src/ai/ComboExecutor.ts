import { GlobalRNG } from "../shared/deterministicRNG";
import { ComboDefinition, RobotState, Projectile, Particle } from '../types';
import { AIBrain } from '../utils/AIBrain';
import { TacticalScribe } from './TacticalScribe';
import { BasicComboAction } from './AbilityPool';
import { spawnAreaControlVisual } from '../game/AreaControlVisualFeedback';
import { spawnMobilityBurstVisual } from '../game/MobilityVisualFeedback';
import { spawnMuzzleFlashVisual } from '../game/OffensiveVisualFeedback';

// ─────────────────────────────────────────────────────────────────────────────
// COMBO EXECUTOR
//
// Ejecuta paso a paso los combos generados por ComboSynthesizer.
// Solo maneja ACCIONES BÁSICAS (BasicComboAction). Cada acción tiene
// implementación real y verificada aquí.
// ─────────────────────────────────────────────────────────────────────────────

export class ComboExecutor {
  // Frames entre pasos del combo (0.2s a 60fps)
  static readonly STEP_DURATION = 12;

  static process(
    robot: RobotState,
    combo: ComboDefinition,
    onLog: (msg: string, type: 'info' | 'combat' | 'learning') => void,
    projectiles: Projectile[],
    particles: Particle[],
    targetAngle: number,
    enemiesCount: number,
    brain?: AIBrain
  ): void {
    if (!robot.comboState) return;

    // ── Interrupción ──────────────────────────────────────────────────────────
    if (robot.currentHealth <= 0) {
      robot.comboState.isFailed = true;
      robot.comboState.isFinished = true;
      brain?.evaluateComboResult(robot, combo.id, 'interrupted');
      return;
    }

    // ── Esperar timer entre pasos ─────────────────────────────────────────────
    if (robot.comboState.stepTimer > 0) {
      robot.comboState.stepTimer--;
      return;
    }

    const currentStep = combo.steps[robot.comboState.currentStepIndex];
    if (!currentStep) {
      robot.comboState.isFinished = true;
      return;
    }

    // ── Verificar OVR ─────────────────────────────────────────────────────────
    if ((robot.overload || 0) < currentStep.ovrCost) {
      robot.comboState.isFailed = true;
      robot.comboState.isFinished = true;
      brain?.evaluateComboResult(robot, combo.id, 'waste');
      return;
    }

    // ── Consumir OVR y ejecutar ───────────────────────────────────────────────
    robot.overload = (robot.overload || 0) - currentStep.ovrCost;

    // Registrar para TacticalScribe
    TacticalScribe.recordAction(robot, currentStep.action, enemiesCount);

    this.executeAction(robot, currentStep.action as BasicComboAction, projectiles, particles, targetAngle);

    // ── Avanzar al siguiente paso ─────────────────────────────────────────────
    robot.comboState.currentStepIndex++;
    if (robot.comboState.currentStepIndex >= combo.steps.length) {
      robot.comboState.isFinished = true;
    } else {
      robot.comboState.stepTimer = this.STEP_DURATION;
    }
  }

  // ── Implementaciones de acciones básicas ─────────────────────────────────
  private static executeAction(
    robot: RobotState,
    action: BasicComboAction,
    projectiles: Projectile[],
    particles: Particle[],
    targetAngle: number
  ): void {
    switch (action) {

      // SHOOT — Disparo estándar con la cadencia del arma
      case 'shoot': {
        if (robot.currentCooldown > 0) break; // Respetar cooldown del arma

        let projSpeed = 10;
        if (robot.weaponType === 'plasma') projSpeed = 6;
        else if (robot.weaponType === 'gauss') projSpeed = 16;

        const inaccuracy = (1 - robot.aggressiveness) * 0.1 * (GlobalRNG.random() - 0.5);
        const shootAngle = targetAngle + inaccuracy;

        projectiles.push({
          id: `proj_combo_${Date.now()}_${GlobalRNG.random().toString(36).substr(2, 6)}`,
          x: robot.x + Math.cos(shootAngle) * (robot.radius + 2),
          y: robot.y + Math.sin(shootAngle) * (robot.radius + 2),
          vx: Math.cos(shootAngle) * projSpeed,
          vy: Math.sin(shootAngle) * projSpeed,
          damage: robot.damage,
          ownerId: robot.id,
          active: true,
          life: 120,
          color: robot.color,
          radius: 4,
          weaponType: robot.weaponType,
        });
        spawnMuzzleFlashVisual({
          shooter: robot,
          particles,
          weaponType: robot.weaponType,
          angle: shootAngle,
          power: 0.9,
        });
        robot.currentCooldown = robot.cooldown;
        break;
      }

      // DASH — Impulso evasivo lateral corto con invulnerabilidad breve
      case 'dash': {
        robot.isDashing = true;
        robot.dashTimer = 18;
        // Dirección perpendicular al enemigo (evasión lateral)
        robot.angle = targetAngle + (Math.PI / 2) * (robot.flankDirection || 1);
        spawnMobilityBurstVisual({
          unit: robot,
          particles,
          mobilityKind: 'dash',
          fromX: robot.x,
          fromY: robot.y,
          toX: robot.x + Math.cos(robot.angle) * 82,
          toY: robot.y + Math.sin(robot.angle) * 82,
        });
        // Partículas de propulsión
        for (let i = 0; i < 5; i++) {
          particles.push({
            x: robot.x + (GlobalRNG.random() - 0.5) * 8,
            y: robot.y + (GlobalRNG.random() - 0.5) * 8,
            vx: -Math.cos(robot.angle) * (GlobalRNG.random() * 3 + 1),
            vy: -Math.sin(robot.angle) * (GlobalRNG.random() * 3 + 1),
            life: 1,
            decay: 0.06,
            color: robot.color,
            size: GlobalRNG.random() * 3 + 1,
          });
        }
        break;
      }

      // RETREAT — Retroceso rápido alejándose del objetivo
      case 'retreat': {
        robot.isDashing = true;
        robot.dashTimer = 14;
        robot.angle = targetAngle + Math.PI; // Dirección opuesta al enemigo
        spawnMobilityBurstVisual({
          unit: robot,
          particles,
          mobilityKind: 'retreat',
          fromX: robot.x,
          fromY: robot.y,
          toX: robot.x + Math.cos(robot.angle) * 76,
          toY: robot.y + Math.sin(robot.angle) * 76,
        });
        for (let i = 0; i < 4; i++) {
          particles.push({
            x: robot.x + (GlobalRNG.random() - 0.5) * 6,
            y: robot.y + (GlobalRNG.random() - 0.5) * 6,
            vx: Math.cos(targetAngle) * (GlobalRNG.random() * 2 + 1),
            vy: Math.sin(targetAngle) * (GlobalRNG.random() * 2 + 1),
            life: 0.8,
            decay: 0.07,
            color: '#94a3b8',
            size: 2,
          });
        }
        break;
      }

      // SHIELD — Escudo de roca: invulnerabilidad breve (1s), refleja proyectiles
      case 'shield': {
        robot.isInvulnerable = true;
        robot.rockShieldTimer = 60; // 1s a 60fps
        // Partículas de activación del escudo
        for (let i = 0; i < 8; i++) {
          const angle = (i / 8) * Math.PI * 2;
          particles.push({
            x: robot.x + Math.cos(angle) * robot.radius,
            y: robot.y + Math.sin(angle) * robot.radius,
            vx: Math.cos(angle) * 1.5,
            vy: Math.sin(angle) * 1.5,
            life: 1,
            decay: 0.04,
            color: '#a8a29e',
            size: 3,
          });
        }
        break;
      }

      // EMP — Pulso electromagnético de área pequeña: empuja y aturde brevemente
      case 'emp': {
        // Señal para que Arena aplique la fuerza radial en el siguiente tick
        (robot as any).applyRadialForce = true;
        (robot as any).radialForceRange = 120;
        (robot as any).radialForceStrength = 6;
        // Invulnerabilidad muy breve durante el pulso
        robot.isInvulnerable = true;
        robot.rockShieldTimer = 10;
        spawnAreaControlVisual({
          caster: robot,
          particles,
          controlKind: 'emp',
          radius: 120,
        });
        // Partículas de onda EMP
        for (let i = 0; i < 12; i++) {
          const angle = (i / 12) * Math.PI * 2;
          particles.push({
            x: robot.x + Math.cos(angle) * 20,
            y: robot.y + Math.sin(angle) * 20,
            vx: Math.cos(angle) * 3,
            vy: Math.sin(angle) * 3,
            life: 0.9,
            decay: 0.03,
            color: '#8b5cf6',
            size: 2,
          });
        }
        break;
      }

      // FLANK — Movimiento lateral agresivo hacia el objetivo
      case 'flank': {
        robot.isDashing = true;
        robot.dashTimer = 20;
        // Ángulo lateral hacia el objetivo (flanqueo)
        robot.angle = targetAngle + (Math.PI / 2) * (robot.flankDirection || 1);
        spawnMobilityBurstVisual({
          unit: robot,
          particles,
          mobilityKind: 'dash',
          fromX: robot.x,
          fromY: robot.y,
          toX: robot.x + Math.cos(robot.angle) * 92,
          toY: robot.y + Math.sin(robot.angle) * 92,
        });
        // Alternar dirección de flanqueo para el próximo uso
        robot.flankDirection = ((robot.flankDirection || 1) * -1) as 1 | -1;
        for (let i = 0; i < 4; i++) {
          particles.push({
            x: robot.x + (GlobalRNG.random() - 0.5) * 10,
            y: robot.y + (GlobalRNG.random() - 0.5) * 10,
            vx: Math.cos(robot.angle) * (GlobalRNG.random() * 2 + 1),
            vy: Math.sin(robot.angle) * (GlobalRNG.random() * 2 + 1),
            life: 0.7,
            decay: 0.05,
            color: '#f59e0b',
            size: 2,
          });
        }
        break;
      }
    }
  }
}
