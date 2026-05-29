import { GlobalRNG } from '../shared/deterministicRNG';
import { Particle, Projectile, RobotState } from '../types';
import { getAbilityVisualTheme } from './AbilityVisualTheme';
import { spawnAreaControlVisual } from './AreaControlVisualFeedback';
import { CombatFeedback } from './CombatFeedback';
import { CLIMB_JUMP_DISTANCE } from './CombatMotionTuning';
import { spawnMobilityBurstVisual } from './MobilityVisualFeedback';
import { spawnMuzzleFlashVisual } from './OffensiveVisualFeedback';
import { spawnRepairPulseVisual } from './RepairVisualFeedback';
import type { CombatEventInput } from './CombatEventBus';

export interface AbilityEffectResult {
  handled: boolean;
  events: CombatEventInput[];
}

export interface AbilityEffectContext {
  caster: RobotState;
  abilityId: string;
  allUnits: RobotState[];
  target: RobotState | null;
  targetAngle: number;
  canvas: HTMLCanvasElement;
  projectiles: Projectile[];
  particles: Particle[];
  addFloatingText: (x: number, y: number, text: string, color: string) => void;
  getEffectiveHealthMax: (unit: RobotState) => number;
}

export class AbilityEffectExecutor {
  static execute(ctx: AbilityEffectContext): AbilityEffectResult {
    switch (ctx.abilityId) {
      case 'temporal_shift':
        this.temporalShift(ctx);
        return this.handled(ctx);

      case 'phase_barrier':
        this.phaseBarrier(ctx);
        return this.handled(ctx);

      case 'emergency_repair':
        this.emergencyRepair(ctx);
        return this.handled(ctx);

      case 'adaptive_fury':
        this.adaptiveFury(ctx);
        return this.handled(ctx);

      case 'life_drain':
        this.lifeDrain(ctx);
        return this.handled(ctx);

      case 'stasis_shield':
        this.stasisShield(ctx);
        return this.handled(ctx);

      case 'thermal_camo':
        this.thermalCamo(ctx);
        return this.handled(ctx);

      case 'stealth_field':
        this.stealthField(ctx);
        return this.handled(ctx);

      case 'dash_burst':
        this.dashBurst(ctx);
        return this.handled(ctx);

      case 'emp_pulse':
        this.empPulse(ctx);
        return this.handled(ctx);

      case 'gravity_well':
        this.gravityWell(ctx);
        return this.handled(ctx);

      case 'slow_field':
        this.slowField(ctx);
        return this.handled(ctx);

      case 'kinetic_burst':
        this.kineticBurst(ctx);
        return this.handled(ctx);

      case 'plasma_nova':
        this.plasmaNova(ctx);
        return this.handled(ctx);

      case 'kinetic_overload':
        this.kineticOverload(ctx);
        return this.handled(ctx);

      case 'quantum_leap':
        this.quantumLeap(ctx);
        return this.handled(ctx);

      case 'climb_jump':
        this.climbJump(ctx);
        return this.handled(ctx);

      case 'spawn_progeny':
        this.spawnProgeny(ctx);
        return this.handled(ctx);

      case 'bio_resonance':
        this.bioResonance(ctx);
        return this.handled(ctx);

      case 'nano_repair':
        this.nanoRepair(ctx);
        return this.handled(ctx);

      case 'overclock':
        this.overclock(ctx);
        return this.handled(ctx);

      default:
        return { handled: false, events: [] };
    }
  }

  private static handled({ caster, abilityId }: AbilityEffectContext): AbilityEffectResult {
    return {
      handled: true,
      events: [{
        type: 'ability_effect_applied',
        sourceId: caster.id,
        sourceName: caster.name,
        abilityId,
        tags: ['ability'],
      }],
    };
  }

  private static safeAngle(angle: number, fallback: number): number {
    if (Number.isFinite(angle)) return angle;
    if (Number.isFinite(fallback)) return fallback;
    return 0;
  }

  private static clampToCanvas(canvas: HTMLCanvasElement, radius: number, x: number, y: number) {
    return {
      x: Math.max(radius, Math.min(canvas.width - radius, x)),
      y: Math.max(radius, Math.min(canvas.height - radius, y)),
    };
  }

  private static displacementDistance(fromX: number, fromY: number, toX: number, toY: number): number {
    return Math.hypot(toX - fromX, toY - fromY);
  }

  private static resolveMobilityDestination(
    caster: RobotState,
    canvas: HTMLCanvasElement,
    angle: number,
    distance: number
  ) {
    const safeAngle = this.safeAngle(angle, caster.angle);
    const minDisplacement = Math.max(8, caster.radius * 0.5);
    const candidates = [
      safeAngle,
      safeAngle + Math.PI,
      safeAngle + Math.PI / 2,
      safeAngle - Math.PI / 2,
    ];

    for (const candidateAngle of candidates) {
      const destination = this.clampToCanvas(
        canvas,
        caster.radius,
        caster.x + Math.cos(candidateAngle) * distance,
        caster.y + Math.sin(candidateAngle) * distance
      );
      if (this.displacementDistance(caster.x, caster.y, destination.x, destination.y) >= minDisplacement) {
        return destination;
      }
    }

    return { x: caster.x, y: caster.y };
  }

  private static phaseBarrier({ caster, particles }: AbilityEffectContext) {
    const theme = getAbilityVisualTheme('phase_barrier');

    (caster as any).phaseShieldActive = true;
    (caster as any).phaseShieldHp = 100;
    (caster as any).phaseShieldTimer = 150;

    CombatFeedback.hex(particles, caster, theme.color, 155, 3, 0.012, Math.PI / 6);
    CombatFeedback.hex(particles, caster, theme.accent, 95, 1, 0.018);
    CombatFeedback.glyph(particles, caster, 'BARRERA DE FASE', theme.accent);

    for (let i = 0; i < 14; i++) {
      const angle = (i / 14) * Math.PI * 2;
      CombatFeedback.beam(
        particles,
        caster.x + Math.cos(angle) * 34,
        caster.y + Math.sin(angle) * 34,
        caster.x + Math.cos(angle + 0.28) * 118,
        caster.y + Math.sin(angle + 0.28) * 118,
        theme.accent,
        1.5,
        0.045
      );
    }

    for (let i = 0; i < 36; i++) {
      const angle = (i / 36) * Math.PI * 2;
      particles.push({
        x: caster.x + Math.cos(angle) * caster.radius * 1.5,
        y: caster.y + Math.sin(angle) * caster.radius * 1.5,
        vx: Math.cos(angle) * (1.5 + GlobalRNG.random() * 1.8),
        vy: Math.sin(angle) * (1.5 + GlobalRNG.random() * 1.8),
        life: 1,
        decay: 0.025,
        color: GlobalRNG.random() > 0.35 ? theme.color : theme.accent,
        size: 3 + GlobalRNG.random() * 3,
      });
    }
  }

  private static stasisShield({ caster, particles }: AbilityEffectContext) {
    const theme = getAbilityVisualTheme('stasis_shield');

    (caster as any).stasisShieldActive = true;
    (caster as any).stasisShieldTimer = 120;
    (caster as any).stasisShieldHp = 60;

    CombatFeedback.glyph(particles, caster, 'ESCUDO DE ESTASIS', theme.accent);

    for (let i = 0; i < 24; i++) {
      const angle = (i / 24) * Math.PI * 2;
      particles.push({
        x: caster.x + Math.cos(angle) * (22 + GlobalRNG.random() * 10),
        y: caster.y + Math.sin(angle) * (22 + GlobalRNG.random() * 10),
        vx: Math.cos(angle) * (0.5 + GlobalRNG.random() * 1.2),
        vy: Math.sin(angle) * (0.5 + GlobalRNG.random() * 1.2),
        life: 1,
        decay: 0.022,
        color: GlobalRNG.random() > 0.45 ? theme.color : theme.accent,
        size: 5 + GlobalRNG.random() * 8,
        kind: 'shard',
        rotation: angle + GlobalRNG.random() * 0.8,
      });
    }
  }

  private static thermalCamo({ caster, particles }: AbilityEffectContext) {
    const theme = getAbilityVisualTheme('thermal_camo');

    (caster as any).thermalCamoTimer = 240;
    (caster as any).isHidden = true;

    CombatFeedback.glyph(particles, caster, 'CAMUFLAJE TERMICO', theme.accent);

    for (let i = 0; i < 18; i++) {
      const offset = (i - 5) * 8;
      particles.push({
        x: caster.x,
        y: caster.y + offset,
        vx: (GlobalRNG.random() - 0.5) * 0.5,
        vy: -0.15,
        life: 1,
        decay: 0.04,
        color: i % 2 === 0 ? theme.accent : theme.color,
        size: 1,
        kind: 'scanline',
        width: 120 + GlobalRNG.random() * 40,
        height: 1 + GlobalRNG.random() * 3,
        rotation: (GlobalRNG.random() - 0.5) * 0.1,
      });
    }

    for (let i = 0; i < 28; i++) {
      particles.push({
        x: caster.x + (GlobalRNG.random() - 0.5) * 42,
        y: caster.y + (GlobalRNG.random() - 0.5) * 42,
        vx: (GlobalRNG.random() - 0.5) * 0.8,
        vy: -0.4 - GlobalRNG.random() * 1.4,
        life: 1,
        decay: 0.025,
        color: GlobalRNG.random() > 0.5 ? theme.color : theme.accent,
        size: 1.5 + GlobalRNG.random() * 2.5,
      });
    }
  }

  private static stealthField({ caster, particles }: AbilityEffectContext) {
    const theme = getAbilityVisualTheme('stealth_field');

    (caster as any).thermalCamoTimer = 300;
    (caster as any).isHidden = true;

    CombatFeedback.glyph(particles, caster, 'CAMPO DE SIGILO', theme.accent);

    for (let i = 0; i < 7; i++) {
      const angle = caster.angle + (i - 3) * 0.25;
      particles.push({
        x: caster.x - Math.cos(angle) * (12 + i * 4),
        y: caster.y - Math.sin(angle) * (12 + i * 4),
        vx: -Math.cos(angle) * 0.25,
        vy: -Math.sin(angle) * 0.25,
        life: 1,
        decay: 0.018,
        color: i % 2 === 0 ? theme.accent : theme.color,
        size: 1,
        kind: 'ghost',
        width: caster.radius * (2.4 + i * 0.1),
        height: caster.radius * (1.3 + i * 0.05),
        rotation: caster.angle,
        lineWidth: 1.5,
      });
    }

    for (let i = 0; i < 18; i++) {
      const angle = GlobalRNG.random() * Math.PI * 2;
      particles.push({
        x: caster.x + Math.cos(angle) * (20 + GlobalRNG.random() * 45),
        y: caster.y + Math.sin(angle) * (20 + GlobalRNG.random() * 45),
        vx: Math.cos(angle) * -0.5,
        vy: Math.sin(angle) * -0.5,
        life: 1,
        decay: 0.026,
        color: theme.color,
        size: 2,
      });
    }
  }

  private static dashBurst({ caster, particles, targetAngle }: AbilityEffectContext) {
    const theme = getAbilityVisualTheme('dash_burst');

    caster.isDashing = true;
    caster.dashTimer = 18;
    caster.isInvulnerable = true;
    caster.rockShieldTimer = 8;

    CombatFeedback.glyph(particles, caster, 'DASH BURST', theme.accent);
    spawnMobilityBurstVisual({
      unit: caster,
      particles,
      mobilityKind: 'dash',
      fromX: caster.x,
      fromY: caster.y,
      toX: caster.x + Math.cos(targetAngle) * 100,
      toY: caster.y + Math.sin(targetAngle) * 100,
    });

    const rearX = caster.x - Math.cos(caster.angle) * 18;
    const rearY = caster.y - Math.sin(caster.angle) * 18;
    for (let i = 0; i < 9; i++) {
      const spread = (i - 4) * 0.12;
      const angle = caster.angle + Math.PI + spread;
      CombatFeedback.beam(
        particles,
        rearX,
        rearY,
        rearX + Math.cos(angle) * (95 + GlobalRNG.random() * 45),
        rearY + Math.sin(angle) * (95 + GlobalRNG.random() * 45),
        i % 2 === 0 ? theme.accent : theme.color,
        4,
        0.05
      );
    }

    particles.push({
      x: caster.x - Math.cos(caster.angle) * 44,
      y: caster.y - Math.sin(caster.angle) * 44,
      vx: 0,
      vy: 0,
      life: 1,
      decay: 0.035,
      color: theme.accent,
      size: 8,
      kind: 'trail',
      width: 180,
      height: 18,
      rotation: caster.angle,
    });

    for (let i = 0; i < 46; i++) {
      particles.push({
        x: caster.x - Math.cos(caster.angle) * (i * 3),
        y: caster.y - Math.sin(caster.angle) * (i * 3),
        vx: -Math.cos(caster.angle) * (GlobalRNG.random() * 5 + 2) + (GlobalRNG.random() - 0.5) * 2,
        vy: -Math.sin(caster.angle) * (GlobalRNG.random() * 5 + 2) + (GlobalRNG.random() - 0.5) * 2,
        life: Math.max(0.25, 1 - i * 0.025),
        decay: 0.04,
        color: GlobalRNG.random() > 0.35 ? theme.color : theme.accent,
        size: Math.max(1.5, 6 - i * 0.12),
      });
    }

    caster.activeAbilityId = null;
  }

  private static empPulse({ caster, allUnits, particles, addFloatingText }: AbilityEffectContext) {
    const theme = getAbilityVisualTheme('emp_pulse');
    const affectedUnits: RobotState[] = [];

    (caster as any).applyRadialForce = true;
    (caster as any).radialForceRange = 150;
    (caster as any).radialForceStrength = 8;

    allUnits.forEach(unit => {
      if (unit.team === caster.team || unit.currentHealth <= 0) return;
      const distance = Math.hypot(unit.x - caster.x, unit.y - caster.y);
      if (distance < 150) {
        (unit as any).stunTimer = 90;
        affectedUnits.push(unit);
        addFloatingText(unit.x, unit.y - 20, 'STUN', theme.accent);
      }
    });

    spawnAreaControlVisual({
      caster,
      particles,
      controlKind: 'emp',
      radius: 150,
      affectedUnits,
    });
    CombatFeedback.glyph(particles, caster, 'PULSO EMP', theme.accent);

    for (let i = 0; i < 20; i++) {
      const angle = (i / 20) * Math.PI * 2;
      particles.push({
        x: caster.x + Math.cos(angle) * 30,
        y: caster.y + Math.sin(angle) * 30,
        vx: Math.cos(angle) * (3 + GlobalRNG.random() * 2),
        vy: Math.sin(angle) * (3 + GlobalRNG.random() * 2),
        life: 1,
        decay: 0.03,
        color: i % 2 === 0 ? theme.color : theme.accent,
        size: 2 + GlobalRNG.random() * 2,
      });
    }

    caster.activeAbilityId = null;
  }

  private static gravityWell({ caster, allUnits, particles }: AbilityEffectContext) {
    const theme = getAbilityVisualTheme('gravity_well');

    (caster as any).gravityWellActive = true;
    (caster as any).gravityWellTimer = 90;

    const affectedUnits = allUnits.filter(unit =>
      unit.id !== caster.id &&
      unit.currentHealth > 0 &&
      Math.hypot(unit.x - caster.x, unit.y - caster.y) < 200
    );

    spawnAreaControlVisual({
      caster,
      particles,
      controlKind: 'gravity',
      radius: 200,
      affectedUnits,
    });
    CombatFeedback.glyph(particles, caster, 'POZO GRAVITACIONAL', theme.accent);

    for (let i = 0; i < 18; i++) {
      const angle = (i / 18) * Math.PI * 2;
      const distance = 72 + GlobalRNG.random() * 42;
      particles.push({
        x: caster.x + Math.cos(angle) * distance,
        y: caster.y + Math.sin(angle) * distance,
        vx: -Math.cos(angle) * (1.5 + GlobalRNG.random() * 1.5),
        vy: -Math.sin(angle) * (1.5 + GlobalRNG.random() * 1.5),
        life: 1,
        decay: 0.024,
        color: i % 2 === 0 ? theme.color : theme.accent,
        size: 2 + GlobalRNG.random() * 3,
      });
    }
  }

  private static slowField({ caster, allUnits, particles }: AbilityEffectContext) {
    const theme = getAbilityVisualTheme('slow_field');
    const affectedUnits: RobotState[] = [];

    (caster as any).slowFieldActive = true;
    (caster as any).slowFieldTimer = 180;

    allUnits.forEach(unit => {
      if (unit.team === caster.team || unit.currentHealth <= 0) return;
      const distance = Math.hypot(unit.x - caster.x, unit.y - caster.y);
      if (distance < 200) {
        (unit as any).slowTimer = 180;
        affectedUnits.push(unit);
      }
    });

    spawnAreaControlVisual({
      caster,
      particles,
      controlKind: 'slow',
      radius: 200,
      affectedUnits,
    });
    CombatFeedback.glyph(particles, caster, 'CAMPO DE RALENTIZACION', theme.accent);
  }

  private static kineticBurst({ caster, targetAngle, projectiles, particles }: AbilityEffectContext) {
    const theme = getAbilityVisualTheme('kinetic_burst');
    const speed = 25;
    const muzzleX = caster.x + Math.cos(targetAngle) * (caster.radius + 6);
    const muzzleY = caster.y + Math.sin(targetAngle) * (caster.radius + 6);

    projectiles.push({
      id: `kinetic_${Date.now()}_${GlobalRNG.random().toString(36).slice(2, 7)}`,
      x: caster.x + Math.cos(targetAngle) * (caster.radius + 4),
      y: caster.y + Math.sin(targetAngle) * (caster.radius + 4),
      vx: Math.cos(targetAngle) * speed,
      vy: Math.sin(targetAngle) * speed,
      damage: 35,
      ownerId: caster.id,
      active: true,
      life: 80,
      color: theme.color,
      radius: 6,
      weaponType: 'gauss',
      pierces: 1,
    });
    spawnMuzzleFlashVisual({
      shooter: caster,
      particles,
      weaponType: 'gauss',
      angle: targetAngle,
      power: 1.45,
    });

    CombatFeedback.glyph(particles, caster, 'RAFAGA CINETICA', theme.accent);

    particles.push({
      x: muzzleX,
      y: muzzleY,
      vx: 0,
      vy: 0,
      life: 0.55,
      decay: 0.08,
      color: theme.accent,
      size: caster.radius * 0.42,
      maxSize: caster.radius * 1.35,
      lineWidth: 1.8,
      kind: 'hex',
      sides: 3,
      rotation: targetAngle,
    });

    for (let i = 0; i < 10; i++) {
      const spread = (GlobalRNG.random() - 0.5) * 0.65;
      const shardAngle = targetAngle + Math.PI + spread;
      particles.push({
        x: muzzleX + (GlobalRNG.random() - 0.5) * 8,
        y: muzzleY + (GlobalRNG.random() - 0.5) * 8,
        vx: Math.cos(shardAngle) * (GlobalRNG.random() * 2.8 + 1.2),
        vy: Math.sin(shardAngle) * (GlobalRNG.random() * 2.8 + 1.2),
        life: 1,
        decay: 0.06,
        color: i % 2 === 0 ? theme.color : theme.accent,
        size: 3,
        kind: 'shard',
        rotation: shardAngle,
      });
    }

    caster.activeAbilityId = null;
  }

  private static plasmaNova({ caster, targetAngle, projectiles, particles }: AbilityEffectContext) {
    const theme = getAbilityVisualTheme('plasma_nova');

    projectiles.push({
      id: `nova_${Date.now()}_${GlobalRNG.random().toString(36).slice(2, 7)}`,
      x: caster.x + Math.cos(targetAngle) * (caster.radius + 4),
      y: caster.y + Math.sin(targetAngle) * (caster.radius + 4),
      vx: Math.cos(targetAngle) * 5,
      vy: Math.sin(targetAngle) * 5,
      damage: 30,
      ownerId: caster.id,
      active: true,
      life: 120,
      color: theme.color,
      radius: 10,
      weaponType: 'plasma',
    });
    spawnMuzzleFlashVisual({
      shooter: caster,
      particles,
      weaponType: 'plasma',
      angle: targetAngle,
      power: 1.65,
    });

    CombatFeedback.ring(particles, caster, theme.color, 120, 3, 0.03);
    CombatFeedback.glyph(particles, caster, 'NOVA DE PLASMA', theme.accent);

    for (let i = 0; i < 14; i++) {
      const spread = (GlobalRNG.random() - 0.5) * 0.55;
      const angle = targetAngle + spread;
      particles.push({
        x: caster.x + (GlobalRNG.random() - 0.5) * 12,
        y: caster.y + (GlobalRNG.random() - 0.5) * 12,
        vx: Math.cos(angle) * (GlobalRNG.random() * 2.2 + 1),
        vy: Math.sin(angle) * (GlobalRNG.random() * 2.2 + 1),
        life: 1,
        decay: 0.05,
        color: i % 2 === 0 ? theme.color : theme.accent,
        size: 4 + GlobalRNG.random() * 2,
      });
    }

    caster.activeAbilityId = null;
  }

  private static temporalShift({ caster, targetAngle, canvas, particles }: AbilityEffectContext) {
    const theme = getAbilityVisualTheme('temporal_shift');

    caster.isInvulnerable = true;
    caster.rockShieldTimer = 12;

    const fromX = caster.x;
    const fromY = caster.y;
    const distance = 120;
    const destination = this.resolveMobilityDestination(caster, canvas, targetAngle, distance);
    caster.x = destination.x;
    caster.y = destination.y;

    if (this.displacementDistance(fromX, fromY, caster.x, caster.y) > 0.001) {
      spawnMobilityBurstVisual({
        unit: caster,
        particles,
        mobilityKind: 'temporal',
        fromX,
        fromY,
        toX: caster.x,
        toY: caster.y,
      });
    }

    for (let i = 0; i < 5; i++) {
      particles.push({
        x: caster.x - Math.cos(targetAngle) * i * 20,
        y: caster.y - Math.sin(targetAngle) * i * 20,
        vx: 0,
        vy: 0,
        life: 0.6 - i * 0.1,
        decay: 0.04,
        color: theme.accent,
        size: caster.radius * (1 - i * 0.15),
      });
    }

    caster.activeAbilityId = null;
  }

  private static emergencyRepair({ caster, particles }: AbilityEffectContext) {
    const theme = getAbilityVisualTheme('emergency_repair');

    (caster as any).repairChannelTimer = 180;
    (caster as any).repairTickCounter = 0;

    for (let i = 0; i < 6; i++) {
      particles.push({
        x: caster.x + (GlobalRNG.random() - 0.5) * 20,
        y: caster.y + (GlobalRNG.random() - 0.5) * 20,
        vx: 0,
        vy: -1.5,
        life: 1,
        decay: 0.03,
        color: theme.color,
        size: 3,
      });
    }
  }

  private static adaptiveFury({ caster, particles, getEffectiveHealthMax }: AbilityEffectContext) {
    const theme = getAbilityVisualTheme('adaptive_fury');
    const hpPercent = caster.currentHealth / getEffectiveHealthMax(caster);

    if (hpPercent >= 0.3) {
      caster.overload = Math.min(Math.max(100, caster.maxEnergy || 100), (caster.overload || 0) + 10);
      caster.activeAbilityId = null;
      return;
    }

    (caster as any).furyTimer = 300;
    for (let i = 0; i < 8; i++) {
      particles.push({
        x: caster.x + (GlobalRNG.random() - 0.5) * 15,
        y: caster.y + (GlobalRNG.random() - 0.5) * 15,
        vx: (GlobalRNG.random() - 0.5) * 4,
        vy: -2,
        life: 1,
        decay: 0.04,
        color: theme.color,
        size: 3,
      });
    }
  }

  private static lifeDrain({
    caster,
    allUnits,
    target,
    particles,
    addFloatingText,
    getEffectiveHealthMax,
  }: AbilityEffectContext) {
    const theme = getAbilityVisualTheme('life_drain');
    const maxRange = 220;
    const preyPool = allUnits
      .filter(unit => unit.team !== caster.team && unit.currentHealth > 0)
      .map(unit => ({ unit, distance: Math.hypot(unit.x - caster.x, unit.y - caster.y) }))
      .filter(entry => entry.distance <= maxRange)
      .sort((a, b) => a.distance - b.distance);
    const prey = target && target.currentHealth > 0 && Math.hypot(target.x - caster.x, target.y - caster.y) <= maxRange
      ? target
      : preyPool[0]?.unit;

    if (!prey) {
      addFloatingText(caster.x, caster.y - 24, 'SIN PRESA', theme.accent);
      CombatFeedback.glyph(particles, caster, 'DRENAJE FALLIDO', theme.accent);
      caster.activeAbilityId = null;
      return;
    }

    const drainDamage = Math.max(14, Math.min(45, 16 + caster.damage * 0.35));
    const actualDamage = Math.min(prey.currentHealth, drainDamage);
    const healAmount = actualDamage * 0.75;

    prey.currentHealth -= actualDamage;
    prey.damageFlashTimer = 16;
    prey.lastDamageTakenInWindow = (prey.lastDamageTakenInWindow || 0) + actualDamage;
    caster.lastDamageDealtInWindow = (caster.lastDamageDealtInWindow || 0) + actualDamage;
    const maxCasterHealth = getEffectiveHealthMax(caster);
    const beforeCasterHealth = caster.currentHealth;
    caster.currentHealth = Math.min(maxCasterHealth, caster.currentHealth + healAmount);
    const healed = caster.currentHealth - beforeCasterHealth;
    caster.morale = Math.min(1.25, (caster.morale ?? 1) + 0.04);

    addFloatingText(prey.x, prey.y - 22, `-${Math.round(actualDamage)} DRENADO`, theme.color);
    addFloatingText(caster.x, caster.y - 28, `+${Math.round(healAmount)} BIO`, theme.accent);
    CombatFeedback.glyph(particles, caster, 'DRENAJE VAMPIRICO', theme.accent);
    CombatFeedback.beam(particles, prey.x, prey.y, caster.x, caster.y, theme.color, 4, 0.055);
    if (healed > 0) {
      spawnRepairPulseVisual({
        target: caster,
        particles,
        repairKind: 'drain',
        healAmount: healed,
        maxHealth: maxCasterHealth,
        sourceX: prey.x,
        sourceY: prey.y,
        beforeHealth: beforeCasterHealth,
      });
    }

    const angleToCaster = Math.atan2(caster.y - prey.y, caster.x - prey.x);
    for (let i = 0; i < 18; i++) {
      const spread = (GlobalRNG.random() - 0.5) * 0.7;
      const angle = angleToCaster + spread;
      particles.push({
        x: prey.x + (GlobalRNG.random() - 0.5) * prey.radius * 2,
        y: prey.y + (GlobalRNG.random() - 0.5) * prey.radius * 2,
        vx: Math.cos(angle) * (1.5 + GlobalRNG.random() * 2.5),
        vy: Math.sin(angle) * (1.5 + GlobalRNG.random() * 2.5),
        life: 1,
        decay: 0.04,
        color: GlobalRNG.random() > 0.4 ? theme.color : theme.accent,
        size: 2 + GlobalRNG.random() * 3,
      });
    }

    caster.activeAbilityId = null;
  }

  private static kineticOverload({ caster, particles }: AbilityEffectContext) {
    const theme = getAbilityVisualTheme('kinetic_overload');

    (caster as any).kineticOverloadTimer = 120;
    for (let i = 0; i < 10; i++) {
      particles.push({
        x: caster.x + (GlobalRNG.random() - 0.5) * 20,
        y: caster.y + (GlobalRNG.random() - 0.5) * 20,
        vx: (GlobalRNG.random() - 0.5) * 5,
        vy: -3,
        life: 1,
        decay: 0.04,
        color: i % 2 === 0 ? theme.color : theme.accent,
        size: 3,
      });
    }
  }

  private static quantumLeap({ caster, target, targetAngle, canvas, particles }: AbilityEffectContext) {
    const theme = getAbilityVisualTheme('quantum_leap');
    const fromX = caster.x;
    const fromY = caster.y;
    const safeAngle = this.safeAngle(targetAngle, caster.angle);
    let destination = target && target.currentHealth > 0 ? (() => {
      const offset = caster.radius + target.radius + 10;
      const ax = Math.cos(safeAngle + Math.PI);
      const ay = Math.sin(safeAngle + Math.PI);
      return this.clampToCanvas(canvas, caster.radius, target.x + ax * offset, target.y + ay * offset);
    })() : this.resolveMobilityDestination(caster, canvas, safeAngle, 120);

    if (this.displacementDistance(fromX, fromY, destination.x, destination.y) < Math.max(8, caster.radius * 0.5)) {
      destination = this.resolveMobilityDestination(caster, canvas, safeAngle, 120);
    }

    caster.x = destination.x;
    caster.y = destination.y;

    if (this.displacementDistance(fromX, fromY, caster.x, caster.y) > 0.001) {
      spawnMobilityBurstVisual({
        unit: caster,
        particles,
        mobilityKind: 'quantum',
        fromX,
        fromY,
        toX: caster.x,
        toY: caster.y,
      });
    }

    (caster as any).applyRadialForce = true;
    (caster as any).radialForceRange = 120;
    (caster as any).radialForceStrength = 10;

    for (let i = 0; i < 16; i++) {
      const angle = (i / 16) * Math.PI * 2;
      particles.push({
        x: caster.x + Math.cos(angle) * 20,
        y: caster.y + Math.sin(angle) * 20,
        vx: Math.cos(angle) * 5,
        vy: Math.sin(angle) * 5,
        life: 1,
        decay: 0.04,
        color: i % 2 === 0 ? theme.color : theme.accent,
        size: 3,
      });
    }

    caster.activeAbilityId = null;
  }

  private static climbJump({ caster, targetAngle, particles }: AbilityEffectContext) {
    const theme = getAbilityVisualTheme('climb_jump');
    const jumpDistance = CLIMB_JUMP_DISTANCE;
    const fromX = caster.x;
    const fromY = caster.y;

    caster.x += Math.cos(targetAngle) * jumpDistance;
    caster.y += Math.sin(targetAngle) * jumpDistance;
    caster.isDashing = true;
    caster.dashTimer = 12;
    spawnMobilityBurstVisual({
      unit: caster,
      particles,
      mobilityKind: 'climb',
      fromX,
      fromY,
      toX: caster.x,
      toY: caster.y,
    });

    for (let i = 0; i < 6; i++) {
      const angle = (i / 6) * Math.PI * 2;
      particles.push({
        x: caster.x + Math.cos(angle) * 15,
        y: caster.y + Math.sin(angle) * 15,
        vx: Math.cos(angle) * 2,
        vy: Math.sin(angle) * 2,
        life: 0.8,
        decay: 0.05,
        color: i % 2 === 0 ? theme.color : theme.accent,
        size: 2,
      });
    }

    caster.activeAbilityId = null;
  }

  private static spawnProgeny({ caster }: AbilityEffectContext) {
    (caster as any).spawnChannelTimer = 60;
  }

  private static bioResonance({ caster }: AbilityEffectContext) {
    (caster as any).isResonating = true;
    (caster as any).resonanceTimer = 300;
  }

  private static nanoRepair({ caster, particles }: AbilityEffectContext) {
    const theme = getAbilityVisualTheme('nano_repair');

    (caster as any).nanoRepairTimer = 180;
    for (let i = 0; i < 8; i++) {
      particles.push({
        x: caster.x + (GlobalRNG.random() - 0.5) * 30,
        y: caster.y + (GlobalRNG.random() - 0.5) * 30,
        vx: (GlobalRNG.random() - 0.5) * 2,
        vy: -1.5,
        life: 1,
        decay: 0.03,
        color: i % 2 === 0 ? theme.color : theme.accent,
        size: 2,
      });
    }
  }

  private static overclock({ caster, particles }: AbilityEffectContext) {
    const theme = getAbilityVisualTheme('overclock');

    (caster as any).overclockTimer = 240;
    for (let i = 0; i < 10; i++) {
      particles.push({
        x: caster.x + (GlobalRNG.random() - 0.5) * 20,
        y: caster.y + (GlobalRNG.random() - 0.5) * 20,
        vx: (GlobalRNG.random() - 0.5) * 4,
        vy: -2,
        life: 1,
        decay: 0.04,
        color: i % 2 === 0 ? theme.color : theme.accent,
        size: 3,
      });
    }
  }
}
