import { GlobalRNG } from "../shared/deterministicRNG";
import { ComboDefinition, RobotState, Projectile, Particle } from '../types';
import { AIBrain } from '../utils/AIBrain';
import { TacticalScribe } from './TacticalScribe';

export class ComboExecutor {
  static stepDurationFrames = 15; // 0.25 seconds at 60fps

  static process(
    robot: RobotState, 
    combo: ComboDefinition,
    onLog: (msg: string, type: 'info' | 'combat' | 'learning') => void,
    projectiles: Projectile[],
    particles: Particle[],
    targetAngle: number,
    enemiesCount: number,
    brain?: AIBrain
  ) {
    if (!robot.comboState) return;

    // Check interruption
    if (robot.currentHealth <= 0 || robot.frustration > 100) {
      robot.comboState.isFailed = true;
      robot.comboState.isFinished = true;
      if (brain) brain.evaluateComboResult(robot, combo.id, 'interrupted');
      return;
    }

    if (robot.comboState.stepTimer > 0) {
      robot.comboState.stepTimer--;
      return;
    }

    const currentStep = combo.steps[robot.comboState.currentStepIndex];
    if (!currentStep) {
      robot.comboState.isFinished = true;
      return;
    }

    // Attempt to execute step
    if ((robot.overload || 0) < currentStep.ovrCost) {
      // not enough energy, fail combo
      robot.comboState.isFailed = true;
      robot.comboState.isFinished = true;
      if (brain) brain.evaluateComboResult(robot, combo.id, 'waste');
      return;
    }

    robot.overload = (robot.overload || 0) - currentStep.ovrCost;
    
    // Record for Emergent Synthesis
    TacticalScribe.recordAction(robot, currentStep.action, enemiesCount);
    
    this.executeAction(robot, currentStep.action, projectiles, targetAngle);
    
    robot.comboState.currentStepIndex++;
    if (robot.comboState.currentStepIndex >= combo.steps.length) {
      robot.comboState.isFinished = true;
    } else {
      robot.comboState.stepTimer = this.stepDurationFrames;
    }
  }

  private static executeAction(robot: RobotState, action: string, projectiles: Projectile[], targetAngle: number) {
    if (action === 'dodge' || action === 'dash') {
      robot.isDashing = true;
      robot.dashTimer = 15;
      robot.angle = targetAngle + (Math.PI / 2) * (robot.flankDirection || 1);
    } else if (action === 'retreat') {
      robot.isDashing = true;
      robot.dashTimer = 15;
      robot.angle = targetAngle + Math.PI; // Move away from target
    } else if (action === 'flank') {
      robot.isDashing = true;
      robot.dashTimer = 15;
      robot.angle = targetAngle + (Math.PI / 2) * (robot.flankDirection || 1);
      robot.flankDirection = (robot.flankDirection || 1) * -1; // Change flank direction
    } else if (action === 'rock_shield' || action === 'energy_shield') {
      robot.isInvulnerable = true;
      robot.rockShieldTimer = 60;
    } else if (action === 'phase_shift' || action === 'teleport') {
      robot.x += Math.cos(targetAngle) * 100 * (robot.flankDirection || 1);
      robot.y += Math.sin(targetAngle) * 100 * (robot.flankDirection || 1);
    } else if (action === 'shoot') {
      let projSpeed = 10;
      if (robot.weaponType === 'plasma') projSpeed = 6;
      else if (robot.weaponType === 'gauss') projSpeed = 16;
      
      const inaccuracy = (1 - robot.aggressiveness) * 0.15 * (GlobalRNG.random() - 0.5);
      const shootAngle = targetAngle + inaccuracy;

      projectiles.push({
        id: `proj_${Date.now()}_${GlobalRNG.random().toString(36).substr(2, 9)}`,
        x: robot.x + Math.cos(shootAngle) * robot.radius,
        y: robot.y + Math.sin(shootAngle) * robot.radius,
        vx: Math.cos(shootAngle) * projSpeed,
        vy: Math.sin(shootAngle) * projSpeed,
        damage: robot.damage,
        ownerId: robot.id,
        active: true,
        life: 100,
        color: robot.color,
        radius: 4,
        weaponType: robot.weaponType
      });
      robot.currentCooldown = robot.cooldown;
    } else if (action === 'shockwave' || action === 'emp') {
      (robot as any).applyRadialForce = true;
      (robot as any).radialForceRange = 200;
      (robot as any).radialForceStrength = 8;
      robot.isInvulnerable = true;
      robot.rockShieldTimer = 15;
    } else if (action === 'overload') {
      (robot as any).applyRadialForce = true;
      (robot as any).radialForceRange = 300;
      (robot as any).radialForceStrength = 25;
      robot.currentHealth -= 25; // Sacrifice HP for massive knockback
    } else if (action === 'spawn_progeny') {
      (robot as any).shouldSpawnProgeny = true;
    } else if (action === 'bio_resonance') {
      (robot as any).isResonating = true;
      (robot as any).resonanceTimer = 300; // 5 seconds
    } else if (action === 'collapse_fusion') {
      (robot as any).requestFusion = true;
    }
  }
}
