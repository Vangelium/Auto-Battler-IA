import { GlobalRNG } from '../shared/deterministicRNG';
import type { Particle, RobotState } from '../types';

export type ShieldVisualKind = 'phase' | 'stasis' | 'nano';

interface ShieldVisualArgs {
  target: RobotState;
  particles: Particle[];
  shieldKind: ShieldVisualKind;
  impactX: number;
  impactY: number;
}

interface ShieldAbsorbVisualArgs extends ShieldVisualArgs {
  absorbedDamage: number;
}

function getShieldColor(kind: ShieldVisualKind): string {
  if (kind === 'nano') return '#2dd4bf';
  return kind === 'phase' ? '#818cf8' : '#22d3ee';
}

function getShieldAccent(kind: ShieldVisualKind): string {
  if (kind === 'nano') return '#ccfbf1';
  return kind === 'phase' ? '#c4b5fd' : '#a5f3fc';
}

function getShieldSurfaceRadius(target: RobotState, kind: ShieldVisualKind): number {
  if (kind === 'nano') return target.radius * 1.48;
  return target.radius * (kind === 'phase' ? 1.88 : 1.72);
}

function getImpactPoint(target: RobotState, kind: ShieldVisualKind, impactX: number, impactY: number) {
  const angle = Math.atan2(impactY - target.y, impactX - target.x);
  const radius = getShieldSurfaceRadius(target, kind);

  return {
    angle,
    x: target.x + Math.cos(angle) * radius,
    y: target.y + Math.sin(angle) * radius,
    radius,
  };
}

function markShieldImpact(target: RobotState, kind: ShieldVisualKind, angle: number, pulse: number, absorbedDamage = 0) {
  const view = target as any;
  view.__shieldPulseTimer = Math.max(view.__shieldPulseTimer || 0, pulse);
  view.__shieldImpactAngle = angle;
  view.__shieldBlockKind = kind;
  view.__shieldLastAbsorb = Math.max(view.__shieldLastAbsorb || 0, absorbedDamage);
}

export function getShieldVisualIntegrity(currentHp: number, maxHp: number): number {
  if (!Number.isFinite(currentHp) || !Number.isFinite(maxHp) || maxHp <= 0) return 0;
  return Math.max(0, Math.min(1, currentHp / maxHp));
}

export function spawnShieldAbsorbVisual({
  target,
  particles,
  shieldKind,
  absorbedDamage,
  impactX,
  impactY,
}: ShieldAbsorbVisualArgs): void {
  const color = getShieldColor(shieldKind);
  const accent = getShieldAccent(shieldKind);
  const impact = getImpactPoint(target, shieldKind, impactX, impactY);
  const strength = Math.max(0.35, Math.min(1.4, absorbedDamage / 32));

  markShieldImpact(target, shieldKind, impact.angle, 18, absorbedDamage);

  particles.push({
    x: impact.x,
    y: impact.y,
    vx: 0,
    vy: 0,
    life: 1,
    decay: 0.045,
    color: accent,
    size: 8 + strength * 4,
    maxSize: 38 + strength * 34,
    lineWidth: 2.5 + strength,
    kind: 'ring',
  });

  const tangent = impact.angle + Math.PI / 2;
  for (let i = -1; i <= 1; i += 2) {
    particles.push({
      x: impact.x,
      y: impact.y,
      endX: impact.x + Math.cos(tangent) * i * (30 + strength * 18),
      endY: impact.y + Math.sin(tangent) * i * (30 + strength * 18),
      vx: 0,
      vy: 0,
      life: 0.85,
      decay: 0.06,
      color,
      size: 2,
      lineWidth: 2 + strength,
      kind: 'beam',
    });
  }

  const shardCount = 5 + Math.round(strength * 4);
  for (let i = 0; i < shardCount; i++) {
    const spread = (GlobalRNG.random() - 0.5) * 1.2;
    const angle = impact.angle + spread;
    particles.push({
      x: impact.x + Math.cos(angle) * 2,
      y: impact.y + Math.sin(angle) * 2,
      vx: Math.cos(angle) * (1.5 + strength * 2.5 + GlobalRNG.random() * 1.8),
      vy: Math.sin(angle) * (1.5 + strength * 2.5 + GlobalRNG.random() * 1.8),
      life: 0.9,
      decay: 0.05,
      color: i % 2 === 0 ? accent : color,
      size: 2.2 + strength * 2.2,
      kind: 'shard',
      rotation: angle,
    });
  }
}

export function spawnShieldBreakVisual({
  target,
  particles,
  shieldKind,
  impactX,
  impactY,
}: ShieldVisualArgs): void {
  const color = getShieldColor(shieldKind);
  const accent = getShieldAccent(shieldKind);
  const impact = getImpactPoint(target, shieldKind, impactX, impactY);
  const view = target as any;

  markShieldImpact(target, shieldKind, impact.angle, 24, 0);
  view.__shieldBreakTimer = Math.max(view.__shieldBreakTimer || 0, 30);

  particles.push({
    x: target.x,
    y: target.y,
    vx: 0,
    vy: 0,
    life: 1,
    decay: 0.025,
    color,
    size: impact.radius * 0.75,
    maxSize: impact.radius * 2.45,
    lineWidth: 3,
    kind: 'hex',
    sides: 6,
    rotation: impact.angle,
  });

  particles.push({
    x: impact.x,
    y: impact.y,
    vx: 0,
    vy: 0,
    life: 1,
    decay: 0.035,
    color: accent,
    size: 16,
    maxSize: 90,
    lineWidth: 4,
    kind: 'ring',
  });

  for (let i = 0; i < 18; i++) {
    const angle = impact.angle + (i / 18) * Math.PI * 2 + (GlobalRNG.random() - 0.5) * 0.35;
    const originRadius = impact.radius * (0.82 + GlobalRNG.random() * 0.28);
    particles.push({
      x: target.x + Math.cos(angle) * originRadius,
      y: target.y + Math.sin(angle) * originRadius,
      vx: Math.cos(angle) * (2.5 + GlobalRNG.random() * 4.5),
      vy: Math.sin(angle) * (2.5 + GlobalRNG.random() * 4.5),
      life: 1,
      decay: 0.045 + GlobalRNG.random() * 0.02,
      color: i % 3 === 0 ? accent : color,
      size: 3 + GlobalRNG.random() * 3.5,
      kind: 'shard',
      rotation: angle,
    });
  }
}
