import type { SynergyFeedback } from '../data/abilitySynergies';
import { GlobalRNG } from '../shared/deterministicRNG';
import type { Particle, RobotState } from '../types';
import { getAbilityVisualTheme } from './AbilityVisualTheme';

export type AddFloatingText = (x: number, y: number, text: string, color: string) => void;

interface SynergyFeedbackArgs {
  particles: Particle[];
  addFloatingText: AddFloatingText;
  feedback: SynergyFeedback;
  x: number;
  y: number;
}

export class CombatFeedback {
  static abilitySigil(particles: Particle[], caster: RobotState, abilityId: string) {
    if (particles.length > 240) return;

    const theme = getAbilityVisualTheme(abilityId);
    const baseSize = Math.max(24, caster.radius * 1.9);
    const floorY = caster.y + caster.radius * 0.28;

    particles.push({
      x: caster.x,
      y: floorY,
      vx: 0,
      vy: 0,
      life: 1,
      decay: 0.026,
      color: theme.color,
      size: baseSize,
      maxSize: baseSize * 2.65,
      lineWidth: 2.5,
      kind: 'sigil',
      rotation: caster.angle + GlobalRNG.random() * 0.35,
      sides: theme.sides,
    });

    particles.push({
      x: caster.x,
      y: floorY,
      vx: 0,
      vy: 0,
      life: 1,
      decay: 0.038,
      color: theme.accent,
      size: baseSize * 0.55,
      maxSize: baseSize * 3.2,
      lineWidth: 1.4,
      kind: 'ring',
    });

    const sparkCount = Math.min(5, theme.sides);
    for (let i = 0; i < sparkCount; i++) {
      const angle = caster.angle + (i / sparkCount) * Math.PI * 2;
      particles.push({
        x: caster.x + Math.cos(angle) * baseSize * 0.75,
        y: floorY + Math.sin(angle) * baseSize * 0.36,
        vx: Math.cos(angle) * 0.55,
        vy: Math.sin(angle) * 0.22,
        life: 0.75,
        decay: 0.03,
        color: i % 2 === 0 ? theme.accent : theme.color,
        size: 2.5,
      });
    }
  }

  static glyph(particles: Particle[], caster: RobotState, _label: string, color: string, lift = 34) {
    const y = caster.y - caster.radius - lift * 0.45;
    particles.push({
      x: caster.x,
      y,
      vx: 0,
      vy: -0.08,
      life: 1,
      decay: 0.032,
      color,
      size: Math.max(12, caster.radius * 0.95),
      maxSize: Math.max(42, caster.radius * 2.8),
      lineWidth: 1.6,
      kind: 'ring',
    });
    particles.push({
      x: caster.x,
      y,
      vx: 0,
      vy: -0.05,
      life: 0.9,
      decay: 0.036,
      color,
      size: Math.max(9, caster.radius * 0.7),
      maxSize: Math.max(30, caster.radius * 2.1),
      lineWidth: 1.1,
      kind: 'hex',
      sides: 5,
      rotation: caster.angle + GlobalRNG.random() * 0.6,
    });
  }

  static ring(
    particles: Particle[],
    caster: RobotState,
    color: string,
    maxSize: number,
    lineWidth = 3,
    decay = 0.012
  ) {
    particles.push({
      x: caster.x,
      y: caster.y,
      vx: 0,
      vy: 0,
      life: 1,
      decay,
      color,
      size: caster.radius * 1.8,
      maxSize,
      lineWidth,
      kind: 'ring',
    });
  }

  static hex(
    particles: Particle[],
    caster: RobotState,
    color: string,
    maxSize: number,
    lineWidth = 2,
    decay = 0.014,
    rotation = 0
  ) {
    particles.push({
      x: caster.x,
      y: caster.y,
      vx: 0,
      vy: 0,
      life: 1,
      decay,
      color,
      size: caster.radius * 1.4,
      maxSize,
      lineWidth,
      kind: 'hex',
      rotation,
      sides: 6,
    });
  }

  static beam(
    particles: Particle[],
    x: number,
    y: number,
    endX: number,
    endY: number,
    color: string,
    lineWidth = 3,
    decay = 0.035
  ) {
    particles.push({
      x,
      y,
      endX,
      endY,
      vx: 0,
      vy: 0,
      life: 1,
      decay,
      color,
      size: lineWidth,
      lineWidth,
      kind: 'beam',
    });
  }

  static burstParticles(particles: Particle[], x: number, y: number, color: string, count: number, speed = 4) {
    particles.push({
      x,
      y,
      vx: 0,
      vy: 0,
      life: 1,
      decay: 0.012,
      color,
      size: 30,
      maxSize: 210,
      lineWidth: 4,
      kind: 'ring',
    });
    particles.push({
      x,
      y,
      vx: 0,
      vy: 0,
      life: 1,
      decay: 0.02,
      color,
      size: 18,
      maxSize: 120,
      lineWidth: 2,
      kind: 'hex',
      sides: 6,
      rotation: GlobalRNG.random() * Math.PI,
    });

    for (let i = 0; i < count; i++) {
      const angle = (i / count) * Math.PI * 2;
      particles.push({
        x,
        y,
        vx: Math.cos(angle) * (speed + GlobalRNG.random() * 2),
        vy: Math.sin(angle) * (speed + GlobalRNG.random() * 2),
        life: 1,
        decay: 0.035 + GlobalRNG.random() * 0.02,
        color,
        size: 2 + GlobalRNG.random() * 3,
      });
    }

    for (let i = 0; i < 10; i++) {
      const angle = (i / 10) * Math.PI * 2;
      particles.push({
        x,
        y,
        endX: x + Math.cos(angle) * (110 + GlobalRNG.random() * 80),
        endY: y + Math.sin(angle) * (110 + GlobalRNG.random() * 80),
        vx: 0,
        vy: 0,
        life: 1,
        decay: 0.045,
        color,
        size: 3,
        lineWidth: 3,
        kind: 'beam',
      });
    }
  }

  static showSynergy(args: SynergyFeedbackArgs) {
    const { particles, feedback, x, y } = args;
    CombatFeedback.burstParticles(
      particles,
      x,
      y,
      feedback.particleColor,
      feedback.particleCount,
      feedback.particleSpeed
    );
    particles.push({
      x,
      y,
      vx: 0,
      vy: 0,
      life: 1,
      decay: 0.02,
      color: feedback.glyphColor,
      size: 28,
      maxSize: 165,
      lineWidth: 2.8,
      kind: 'sigil',
      sides: 8,
      rotation: GlobalRNG.random() * Math.PI,
    });
  }

  static formatLog(template: string, robotName: string, count: number): string {
    return template
      .replaceAll('{robot}', robotName)
      .replaceAll('{count}', String(count));
  }
}
