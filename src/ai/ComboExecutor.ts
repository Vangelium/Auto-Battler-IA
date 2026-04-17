import { ComboDefinition, RobotState, Projectile, Particle } from '../types';
import { AIBrain } from '../utils/AIBrain';

export class ComboExecutor {
  static stepDurationFrames = 15; // 0.25 seconds at 60fps

  static process(
    robot: RobotState, 
    combo: ComboDefinition,
    onLog: (msg: string, type: 'info' | 'combat' | 'learning') => void,
    projectiles: Projectile[],
    particles: Particle[],
    targetAngle: number,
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
    this.executeAction(robot, currentStep.action, projectiles, targetAngle);
    
    robot.comboState.currentStepIndex++;
    if (robot.comboState.currentStepIndex >= combo.steps.length) {
      robot.comboState.isFinished = true;
    } else {
      robot.comboState.stepTimer = this.stepDurationFrames;
    }
  }

  private static executeAction(robot: RobotState, action: string, projectiles: Projectile[], targetAngle: number) {
    if (action === 'dodge') {
      robot.isDashing = true;
      robot.dashTimer = 15;
      robot.angle = targetAngle + (Math.PI / 2) * (robot.flankDirection || 1);
    } else if (action === 'rock_shield') {
      robot.isInvulnerable = true;
      robot.rockShieldTimer = 60;
    } else if (action === 'phase_shift' || action === 'teleport') {
      robot.x += Math.cos(targetAngle) * 100 * (robot.flankDirection || 1);
      robot.y += Math.sin(targetAngle) * 100 * (robot.flankDirection || 1);
    } else if (action === 'shoot') {
      let projSpeed = 10;
      if (robot.weaponType === 'plasma') projSpeed = 6;
      else if (robot.weaponType === 'gauss') projSpeed = 16;
      
      const inaccuracy = (1 - robot.aggressiveness) * 0.15 * (Math.random() - 0.5);
      const shootAngle = targetAngle + inaccuracy;

      projectiles.push({
        id: `proj_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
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
    } else if (action === 'emp') {
        robot.isInvulnerable = true;
        robot.rockShieldTimer = 30;
    }
  }
}
