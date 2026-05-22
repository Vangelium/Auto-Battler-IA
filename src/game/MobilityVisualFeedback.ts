import { GlobalRNG } from '../shared/deterministicRNG';
import type { Particle, RobotState } from '../types';

export type MobilityVisualKind = 'dash' | 'temporal' | 'quantum' | 'climb' | 'charge' | 'retreat';

interface MobilityBurstArgs {
  unit: RobotState;
  particles: Particle[];
  mobilityKind: MobilityVisualKind;
  fromX: number;
  fromY: number;
  toX: number;
  toY: number;
}

function getMobilityPalette(kind: MobilityVisualKind) {
  switch (kind) {
    case 'temporal':
      return { color: '#60a5fa', accent: '#bfdbfe' };
    case 'quantum':
      return { color: '#22d3ee', accent: '#a5f3fc' };
    case 'climb':
      return { color: '#a78bfa', accent: '#ddd6fe' };
    case 'charge':
      return { color: '#f97316', accent: '#fed7aa' };
    case 'retreat':
      return { color: '#38bdf8', accent: '#e0f2fe' };
    default:
      return { color: '#3b82f6', accent: '#22d3ee' };
  }
}

function isDimensional(kind: MobilityVisualKind): boolean {
  return kind === 'temporal' || kind === 'quantum';
}

export function getMobilityVisualIntensity(distance: number, unitRadius: number): number {
  if (!Number.isFinite(distance) || !Number.isFinite(unitRadius) || unitRadius <= 0) return 0.3;
  return Math.max(0.3, Math.min(1.45, distance / Math.max(1, unitRadius * 5)));
}

function markMobilityPulse(unit: RobotState, kind: MobilityVisualKind, angle: number, intensity: number) {
  const view = unit as any;
  view.__mobilityPulseTimer = Math.max(view.__mobilityPulseTimer || 0, 18);
  view.__mobilityKind = kind;
  view.__mobilityAngle = angle;
  view.__mobilityIntensity = Math.max(view.__mobilityIntensity || 0, intensity);
}

export function spawnMobilityBurstVisual({
  unit,
  particles,
  mobilityKind,
  fromX,
  fromY,
  toX,
  toY,
}: MobilityBurstArgs): void {
  const dx = toX - fromX;
  const dy = toY - fromY;
  const distance = Math.hypot(dx, dy);
  const angle = distance > 0.001 ? Math.atan2(dy, dx) : unit.angle;
  const intensity = getMobilityVisualIntensity(distance, unit.radius);
  const palette = getMobilityPalette(mobilityKind);
  const centerX = (fromX + toX) / 2;
  const centerY = (fromY + toY) / 2;
  const trailLength = Math.max(unit.radius * 3, distance + unit.radius * 2);

  markMobilityPulse(unit, mobilityKind, angle, intensity);

  particles.push({
    x: centerX,
    y: centerY,
    vx: 0,
    vy: 0,
    life: 1,
    decay: 0.045,
    color: palette.color,
    size: Math.max(8, unit.radius * 0.75),
    kind: 'trail',
    width: trailLength,
    height: Math.max(10, unit.radius * (0.9 + intensity * 0.35)),
    rotation: angle,
  });

  particles.push({
    x: fromX,
    y: fromY,
    vx: 0,
    vy: 0,
    life: 0.85,
    decay: 0.04,
    color: palette.color,
    size: unit.radius * 0.8,
    maxSize: unit.radius * (2.3 + intensity),
    lineWidth: 2,
    kind: 'ring',
  });

  particles.push({
    x: toX,
    y: toY,
    vx: 0,
    vy: 0,
    life: 1,
    decay: 0.035,
    color: palette.accent,
    size: unit.radius * 0.95,
    maxSize: unit.radius * (2.6 + intensity * 0.9),
    lineWidth: 2.5 + intensity,
    kind: 'ring',
  });

  if (isDimensional(mobilityKind)) {
    particles.push({
      x: toX,
      y: toY,
      vx: 0,
      vy: 0,
      life: 1,
      decay: 0.03,
      color: palette.accent,
      size: unit.radius * 1.1,
      maxSize: unit.radius * (2.8 + intensity),
      lineWidth: 2,
      kind: 'hex',
      sides: mobilityKind === 'quantum' ? 4 : 6,
      rotation: angle,
    });
  }

  const ghostCount = Math.max(2, Math.min(5, Math.round(2 + intensity * 2)));
  for (let i = 0; i < ghostCount; i++) {
    const t = (i + 1) / (ghostCount + 1);
    particles.push({
      x: fromX + dx * t,
      y: fromY + dy * t,
      vx: 0,
      vy: 0,
      life: 0.72 - i * 0.07,
      decay: 0.035,
      color: i % 2 === 0 ? palette.accent : palette.color,
      size: unit.radius,
      kind: 'ghost',
      width: unit.radius * (2.3 - i * 0.18),
      height: unit.radius * (1.25 - i * 0.08),
      rotation: angle,
      lineWidth: 1.5,
    });
  }

  for (let i = -1; i <= 1; i++) {
    const lateral = i * unit.radius * 0.38;
    const ox = Math.cos(angle + Math.PI / 2) * lateral;
    const oy = Math.sin(angle + Math.PI / 2) * lateral;
    particles.push({
      x: fromX + ox,
      y: fromY + oy,
      endX: toX + ox,
      endY: toY + oy,
      vx: 0,
      vy: 0,
      life: 0.78,
      decay: 0.048,
      color: i === 0 ? palette.accent : palette.color,
      size: 1.5 + intensity,
      lineWidth: i === 0 ? 2 + intensity : 1.2 + intensity * 0.5,
      kind: 'beam',
    });
  }

  const shardCount = 6 + Math.round(intensity * 5);
  for (let i = 0; i < shardCount; i++) {
    const t = GlobalRNG.random();
    const spread = (GlobalRNG.random() - 0.5) * Math.PI * 0.7;
    const shardAngle = angle + Math.PI + spread;
    particles.push({
      x: fromX + dx * t,
      y: fromY + dy * t,
      vx: Math.cos(shardAngle) * (1.5 + GlobalRNG.random() * 3),
      vy: Math.sin(shardAngle) * (1.5 + GlobalRNG.random() * 3),
      life: 0.8,
      decay: 0.052,
      color: i % 2 === 0 ? palette.accent : palette.color,
      size: 2 + intensity * 1.6,
      kind: 'shard',
      rotation: shardAngle,
    });
  }
}
