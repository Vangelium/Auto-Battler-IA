import { NaturalScience } from '../ai/NaturalScience';
import { GlobalRNG } from '../shared/deterministicRNG';
import { Particle, Projectile, RobotState } from '../types';
import { getAbilityVisualTheme } from './AbilityVisualTheme';
import { spawnRepairPulseVisual } from './RepairVisualFeedback';

export interface AbilityChannelContext {
  robot: RobotState;
  abilityId: string;
  allUnits: RobotState[];
  projectiles: Projectile[];
  particles: Particle[];
  birthQueue: RobotState[];
  getEffectiveHealthMax: (unit: RobotState) => number;
}

export class AbilityChannelSystem {
  static tick(ctx: AbilityChannelContext): void {
    switch (ctx.abilityId) {
      case 'phase_barrier':
        this.phaseBarrier(ctx);
        break;

      case 'emergency_repair':
        this.emergencyRepair(ctx);
        break;

      case 'adaptive_fury':
        this.adaptiveFury(ctx);
        break;

      case 'gravity_well':
        this.gravityWell(ctx);
        break;

      case 'slow_field':
        this.slowField(ctx);
        break;

      case 'kinetic_overload':
        this.kineticOverload(ctx);
        break;

      case 'thermal_camo':
        this.thermalCamo(ctx);
        break;

      case 'spawn_progeny':
        this.spawnProgeny(ctx);
        break;

      case 'bio_resonance':
        this.bioResonance(ctx);
        break;

      case 'stasis_shield':
        this.stasisShield(ctx);
        break;

      case 'stealth_field':
        this.stealthField(ctx);
        break;

      case 'nano_repair':
        this.nanoRepair(ctx);
        break;

      case 'overclock':
        this.overclock(ctx);
        break;

      default:
        ctx.robot.activeAbilityId = null;
        break;
    }
  }

  private static phaseBarrier({ robot }: AbilityChannelContext) {
    const timer = (robot as any).phaseShieldTimer || 0;
    if (timer <= 0 || (robot as any).phaseShieldHp <= 0) {
      (robot as any).phaseShieldActive = false;
      robot.activeAbilityId = null;
    } else {
      (robot as any).phaseShieldTimer = timer - 1;
    }
  }

  private static emergencyRepair({ robot, particles, getEffectiveHealthMax }: AbilityChannelContext) {
    const timer = (robot as any).repairChannelTimer || 0;
    if (timer <= 0) {
      robot.activeAbilityId = null;
      return;
    }

    (robot as any).repairChannelTimer = timer - 1;
    const maxHealth = getEffectiveHealthMax(robot);
    const beforeHealth = robot.currentHealth;
    robot.currentHealth = Math.min(maxHealth, robot.currentHealth + 2);
    const healed = robot.currentHealth - beforeHealth;

    if (healed > 0 && (timer % 10 === 0 || beforeHealth / maxHealth <= 0.28)) {
      spawnRepairPulseVisual({
        target: robot,
        particles,
        repairKind: 'emergency',
        healAmount: healed,
        maxHealth,
        beforeHealth,
      });
    }
  }

  private static adaptiveFury({ robot }: AbilityChannelContext) {
    const timer = (robot as any).furyTimer || 0;
    if (timer <= 0) {
      robot.activeAbilityId = null;
      (robot as any).furyTimer = 0;
      return;
    }

    (robot as any).furyTimer = timer - 1;
    if (robot.currentCooldown > 0) {
      robot.currentCooldown = Math.max(0, robot.currentCooldown - 1);
    }
  }

  private static gravityWell({ robot, allUnits, projectiles }: AbilityChannelContext) {
    const timer = (robot as any).gravityWellTimer || 0;
    if (timer <= 0) {
      (robot as any).gravityWellActive = false;
      robot.activeAbilityId = null;
      return;
    }

    (robot as any).gravityWellTimer = timer - 1;

    allUnits.forEach(unit => {
      if (unit.id === robot.id || unit.currentHealth <= 0) return;
      const dx = robot.x - unit.x;
      const dy = robot.y - unit.y;
      const distance = Math.hypot(dx, dy);
      if (distance < 200 && distance > 1) {
        unit.x += (dx / distance) * 4;
        unit.y += (dy / distance) * 4;
      }
    });

    projectiles.forEach(projectile => {
      if (!projectile.active || projectile.ownerId === robot.id) return;
      const dx = robot.x - projectile.x;
      const dy = robot.y - projectile.y;
      const distance = Math.hypot(dx, dy);
      if (distance < 200 && distance > 1) {
        projectile.vx += (dx / distance) * 1.5;
        projectile.vy += (dy / distance) * 1.5;
      }
    });
  }

  private static slowField({ robot, allUnits, particles }: AbilityChannelContext) {
    const timer = (robot as any).slowFieldTimer || 0;
    if (timer <= 0) {
      (robot as any).slowFieldActive = false;
      robot.activeAbilityId = null;
      return;
    }

    (robot as any).slowFieldTimer = timer - 1;
    const theme = getAbilityVisualTheme('slow_field');

    allUnits.forEach(unit => {
      if (unit.team === robot.team || unit.currentHealth <= 0) return;
      const distance = Math.hypot(unit.x - robot.x, unit.y - robot.y);
      if (distance >= 200) return;
      (unit as any).slowTimer = Math.max((unit as any).slowTimer || 0, 18);

      if (timer % 24 === 0 && GlobalRNG.random() < 0.35) {
        particles.push({
          x: unit.x + (GlobalRNG.random() - 0.5) * unit.radius * 3,
          y: unit.y + (GlobalRNG.random() - 0.5) * unit.radius * 3,
          vx: 0,
          vy: -0.4,
          life: 0.55,
          decay: 0.045,
          color: GlobalRNG.random() > 0.5 ? theme.color : theme.accent,
          size: 2,
          kind: 'scanline',
          width: 30 + GlobalRNG.random() * 35,
          height: 2,
          rotation: GlobalRNG.random() * Math.PI,
        });
      }
    });
  }

  private static kineticOverload({ robot }: AbilityChannelContext) {
    const timer = (robot as any).kineticOverloadTimer || 0;
    if (timer <= 0) {
      robot.activeAbilityId = null;
    } else {
      (robot as any).kineticOverloadTimer = timer - 1;
    }
  }

  private static thermalCamo({ robot }: AbilityChannelContext) {
    const timer = (robot as any).thermalCamoTimer || 0;
    if (timer <= 0) {
      (robot as any).thermalCamoTimer = 0;
      (robot as any).isHidden = false;
      robot.activeAbilityId = null;
    } else {
      (robot as any).thermalCamoTimer = timer - 1;
    }
  }

  private static spawnProgeny({ robot, birthQueue }: AbilityChannelContext) {
    const timer = (robot as any).spawnChannelTimer || 0;
    if (timer <= 0) {
      for (let i = 0; i < 3; i++) {
        birthQueue.push(NaturalScience.createProgeny(robot) as RobotState);
      }
      robot.activeAbilityId = null;
    } else {
      (robot as any).spawnChannelTimer = timer - 1;
    }
  }

  private static bioResonance({ robot }: AbilityChannelContext) {
    const timer = (robot as any).resonanceTimer || 0;
    if (timer <= 0) {
      (robot as any).isResonating = false;
      robot.activeAbilityId = null;
    } else {
      (robot as any).resonanceTimer = timer - 1;
    }
  }

  private static stasisShield({ robot }: AbilityChannelContext) {
    const timer = (robot as any).stasisShieldTimer || 0;
    if (timer <= 0 || (robot as any).stasisShieldHp <= 0) {
      (robot as any).stasisShieldActive = false;
      robot.activeAbilityId = null;
    } else {
      (robot as any).stasisShieldTimer = timer - 1;
    }
  }

  private static stealthField({ robot }: AbilityChannelContext) {
    const timer = (robot as any).thermalCamoTimer || 0;
    if (timer <= 0) {
      (robot as any).isHidden = false;
      robot.activeAbilityId = null;
    } else {
      (robot as any).thermalCamoTimer = timer - 1;
    }
  }

  private static nanoRepair({ robot, allUnits, particles, getEffectiveHealthMax }: AbilityChannelContext) {
    const timer = (robot as any).nanoRepairTimer || 0;
    if (timer <= 0) {
      robot.activeAbilityId = null;
      return;
    }

    (robot as any).nanoRepairTimer = timer - 1;
    if (timer % 3 !== 0) return;

    allUnits.forEach(unit => {
      if (unit.team !== robot.team || unit.id === robot.id || unit.currentHealth <= 0) return;
      const distance = Math.hypot(unit.x - robot.x, unit.y - robot.y);
      if (distance >= 150) return;

      const maxHealth = getEffectiveHealthMax(unit);
      const beforeHealth = unit.currentHealth;
      unit.currentHealth = Math.min(maxHealth, unit.currentHealth + 1.5);
      const healed = unit.currentHealth - beforeHealth;
      if (healed > 0 && (timer % 12 === 0 || beforeHealth / maxHealth <= 0.28)) {
        spawnRepairPulseVisual({
          target: unit,
          particles,
          repairKind: 'nano',
          healAmount: healed,
          maxHealth,
          sourceX: robot.x,
          sourceY: robot.y,
          beforeHealth,
        });
      }
    });
  }

  private static overclock({ robot }: AbilityChannelContext) {
    const timer = (robot as any).overclockTimer || 0;
    if (timer <= 0) {
      robot.activeAbilityId = null;
      return;
    }

    (robot as any).overclockTimer = timer - 1;
    if (robot.currentCooldown > 0) {
      robot.currentCooldown = Math.max(0, robot.currentCooldown - 0.3);
    }
    if (!robot.abilityCooldowns) return;

    for (const id in robot.abilityCooldowns) {
      if (robot.abilityCooldowns[id] > 0) {
        robot.abilityCooldowns[id] = Math.max(0, robot.abilityCooldowns[id] - 0.3);
      }
    }
  }
}
