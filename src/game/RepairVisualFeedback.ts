import { GlobalRNG } from '../shared/deterministicRNG';
import type { Particle, RobotState } from '../types';

export type RepairVisualKind = 'emergency' | 'nano' | 'medical' | 'support' | 'drain' | 'absorb';

interface RepairVisualArgs {
  target: RobotState;
  particles: Particle[];
  repairKind: RepairVisualKind;
  healAmount: number;
  maxHealth: number;
  sourceX?: number;
  sourceY?: number;
  beforeHealth?: number;
}

function getRepairPalette(kind: RepairVisualKind) {
  switch (kind) {
    case 'medical':
      return { color: '#f9a8d4', accent: '#f0abfc' };
    case 'support':
      return { color: '#34d399', accent: '#bbf7d0' };
    case 'drain':
      return { color: '#84cc16', accent: '#d9f99d' };
    case 'absorb':
      return { color: '#a3e635', accent: '#ecfccb' };
    case 'emergency':
      return { color: '#10b981', accent: '#ccfbf1' };
    default:
      return { color: '#22c55e', accent: '#86efac' };
  }
}

export function getRepairVisualIntensity(healAmount: number, maxHealth: number): number {
  if (!Number.isFinite(healAmount) || !Number.isFinite(maxHealth) || healAmount <= 0 || maxHealth <= 0) {
    return 0;
  }

  return Math.max(0.35, Math.min(1.35, (healAmount / maxHealth) * 3));
}

function markRepairPulse(
  target: RobotState,
  repairKind: RepairVisualKind,
  intensity: number,
  beforeHealth?: number,
  maxHealth?: number,
) {
  const view = target as any;
  view.__repairPulseTimer = Math.max(view.__repairPulseTimer || 0, 22);
  view.__repairKind = repairKind;
  view.__repairIntensity = Math.max(view.__repairIntensity || 0, intensity);

  if (
    typeof beforeHealth === 'number' &&
    typeof maxHealth === 'number' &&
    maxHealth > 0 &&
    beforeHealth / maxHealth <= 0.28
  ) {
    view.__repairSavedTimer = Math.max(view.__repairSavedTimer || 0, 34);
  }
}

export function spawnRepairPulseVisual({
  target,
  particles,
  repairKind,
  healAmount,
  maxHealth,
  sourceX,
  sourceY,
  beforeHealth,
}: RepairVisualArgs): void {
  const intensity = getRepairVisualIntensity(healAmount, maxHealth);
  if (intensity <= 0) return;

  const palette = getRepairPalette(repairKind);
  const wasCritical = typeof beforeHealth === 'number' && maxHealth > 0 && beforeHealth / maxHealth <= 0.28;
  markRepairPulse(target, repairKind, intensity, beforeHealth, maxHealth);

  particles.push({
    x: target.x,
    y: target.y,
    vx: 0,
    vy: 0,
    life: 1,
    decay: 0.032,
    color: palette.color,
    size: target.radius * (1.2 + intensity * 0.25),
    maxSize: target.radius * (2.35 + intensity * 1.15),
    lineWidth: 2 + intensity,
    kind: 'ring',
  });

  if (wasCritical) {
    particles.push({
      x: target.x,
      y: target.y,
      vx: 0,
      vy: 0,
      life: 1,
      decay: 0.024,
      color: palette.accent,
      size: target.radius * 1.3,
      maxSize: target.radius * 3.1,
      lineWidth: 2.4 + intensity,
      kind: 'hex',
      sides: 8,
      rotation: GlobalRNG.random() * Math.PI,
    });
  }

  if (
    typeof sourceX === 'number' &&
    typeof sourceY === 'number' &&
    Math.hypot(target.x - sourceX, target.y - sourceY) > 8
  ) {
    particles.push({
      x: sourceX,
      y: sourceY,
      endX: target.x,
      endY: target.y,
      vx: 0,
      vy: 0,
      life: 0.85,
      decay: 0.045,
      color: palette.color,
      size: 2 + intensity,
      lineWidth: 2 + intensity,
      kind: 'beam',
    });
  }

  const moteCount = 8 + Math.round(intensity * 8);
  for (let i = 0; i < moteCount; i++) {
    const angle = (i / moteCount) * Math.PI * 2 + GlobalRNG.random() * 0.35;
    const radius = target.radius * (1.45 + GlobalRNG.random() * 1.25);
    const x = target.x + Math.cos(angle) * radius;
    const y = target.y + Math.sin(angle) * radius;
    const pull = 0.06 + intensity * 0.08;

    particles.push({
      x,
      y,
      vx: (target.x - x) * pull,
      vy: (target.y - y) * pull,
      life: 0.9,
      decay: 0.045 + GlobalRNG.random() * 0.02,
      color: i % 2 === 0 ? palette.accent : palette.color,
      size: 2 + intensity * 2.2,
      kind: 'shard',
      rotation: angle + Math.PI,
    });
  }
}
