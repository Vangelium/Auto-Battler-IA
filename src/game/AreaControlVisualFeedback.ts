import { GlobalRNG } from '../shared/deterministicRNG';
import type { Particle, RobotState } from '../types';

export type AreaControlVisualKind = 'emp' | 'gravity' | 'slow' | 'implosion' | 'counterPulse';

interface AreaControlVisualArgs {
  caster: RobotState;
  particles: Particle[];
  controlKind: AreaControlVisualKind;
  radius: number;
  affectedUnits?: RobotState[];
  centerX?: number;
  centerY?: number;
}

function getAreaControlPalette(kind: AreaControlVisualKind) {
  switch (kind) {
    case 'emp':
      return { color: '#818cf8', accent: '#c4b5fd', sides: 8 };
    case 'gravity':
      return { color: '#a855f7', accent: '#f0abfc', sides: 7 };
    case 'slow':
      return { color: '#22d3ee', accent: '#a5f3fc', sides: 6 };
    case 'implosion':
      return { color: '#f59e0b', accent: '#fde68a', sides: 9 };
    case 'counterPulse':
      return { color: '#60a5fa', accent: '#ddd6fe', sides: 8 };
    default:
      return { color: '#8b5cf6', accent: '#c4b5fd', sides: 7 };
  }
}

function isInwardPressure(kind: AreaControlVisualKind): boolean {
  return kind === 'gravity' || kind === 'implosion';
}

function markControlSurface(
  unit: RobotState,
  kind: AreaControlVisualKind,
  radius: number,
  intensity: number,
  centerX: number,
  centerY: number,
): void {
  const view = unit as any;
  view.__areaControlPulseTimer = Math.max(view.__areaControlPulseTimer || 0, 28);
  view.__areaControlKind = kind;
  view.__areaControlRadius = radius;
  view.__areaControlIntensity = Math.max(view.__areaControlIntensity || 0, intensity);
  view.__areaControlCenterX = centerX;
  view.__areaControlCenterY = centerY;
}

function markAffectedUnit(unit: RobotState, kind: AreaControlVisualKind): void {
  const view = unit as any;
  view.__controlAffectedTimer = Math.max(view.__controlAffectedTimer || 0, 22);
  view.__controlAffectedKind = kind;
}

export function getAreaControlVisualIntensity(radius: number, affectedCount: number): number {
  if (!Number.isFinite(radius) || !Number.isFinite(affectedCount)) return 0.35;
  const raw = Math.max(0.35, Math.min(1.5, 0.3 + Math.max(0, radius) / 320 + Math.max(0, affectedCount) * 0.05));
  return Math.round(raw * 100) / 100;
}

export function spawnAreaControlVisual({
  caster,
  particles,
  controlKind,
  radius,
  affectedUnits = [],
  centerX = caster.x,
  centerY = caster.y,
}: AreaControlVisualArgs): void {
  const safeRadius = Math.max(caster.radius * 2, radius);
  const intensity = getAreaControlVisualIntensity(safeRadius, affectedUnits.length);
  const palette = getAreaControlPalette(controlKind);
  const inward = isInwardPressure(controlKind);
  const coreSize = Math.max(18, caster.radius * 1.25);

  markControlSurface(caster, controlKind, safeRadius, intensity, centerX, centerY);
  affectedUnits.forEach(unit => markAffectedUnit(unit, controlKind));

  particles.push({
    x: centerX,
    y: centerY,
    vx: 0,
    vy: 0,
    life: 1,
    decay: inward ? 0.018 : 0.024,
    color: palette.color,
    size: coreSize,
    maxSize: safeRadius,
    lineWidth: 2 + intensity,
    kind: 'ring',
  });

  particles.push({
    x: centerX,
    y: centerY,
    vx: 0,
    vy: 0,
    life: 1,
    decay: 0.02,
    color: palette.accent,
    size: coreSize * 0.85,
    maxSize: Math.min(safeRadius * 0.68, coreSize * 7),
    lineWidth: 1.5 + intensity,
    kind: controlKind === 'slow' ? 'sigil' : 'hex',
    sides: palette.sides,
    rotation: caster.angle + GlobalRNG.random() * 0.5,
  });

  const beamCount = controlKind === 'slow' ? 6 : 8 + Math.round(intensity * 4);
  for (let i = 0; i < beamCount; i++) {
    const angle = (i / beamCount) * Math.PI * 2 + GlobalRNG.random() * 0.08;
    const outerX = centerX + Math.cos(angle) * safeRadius;
    const outerY = centerY + Math.sin(angle) * safeRadius;
    const innerX = centerX + Math.cos(angle) * (caster.radius * 1.2);
    const innerY = centerY + Math.sin(angle) * (caster.radius * 1.2);

    particles.push({
      x: inward ? outerX : innerX,
      y: inward ? outerY : innerY,
      endX: inward ? innerX : outerX,
      endY: inward ? innerY : outerY,
      vx: 0,
      vy: 0,
      life: 0.85,
      decay: inward ? 0.035 : 0.046,
      color: i % 2 === 0 ? palette.accent : palette.color,
      size: 1.4 + intensity,
      lineWidth: 1.3 + intensity * 0.9,
      kind: 'beam',
    });
  }

  if (controlKind === 'slow' || controlKind === 'emp') {
    const scanCount = controlKind === 'emp' ? 8 : 12;
    for (let i = 0; i < scanCount; i++) {
      const angle = (i / scanCount) * Math.PI * 2;
      particles.push({
        x: centerX + Math.cos(angle) * safeRadius * 0.58,
        y: centerY + Math.sin(angle) * safeRadius * 0.58,
        vx: Math.cos(angle + Math.PI / 2) * 0.24,
        vy: Math.sin(angle + Math.PI / 2) * 0.24,
        life: 0.9,
        decay: 0.026,
        color: i % 2 === 0 ? palette.accent : palette.color,
        size: 2,
        kind: 'scanline',
        width: Math.max(42, safeRadius * 0.28),
        height: 2,
        rotation: angle,
      });
    }
  }

  const moteCount = 12 + Math.round(intensity * 8);
  for (let i = 0; i < moteCount; i++) {
    const angle = GlobalRNG.random() * Math.PI * 2;
    const distance = safeRadius * (0.24 + GlobalRNG.random() * 0.68);
    const direction = inward ? angle + Math.PI : angle;
    particles.push({
      x: centerX + Math.cos(angle) * distance,
      y: centerY + Math.sin(angle) * distance,
      vx: Math.cos(direction) * (0.9 + GlobalRNG.random() * 2.4),
      vy: Math.sin(direction) * (0.9 + GlobalRNG.random() * 2.4),
      life: 0.85,
      decay: 0.035 + GlobalRNG.random() * 0.018,
      color: i % 2 === 0 ? palette.color : palette.accent,
      size: 2 + intensity,
      kind: inward ? 'shard' : undefined,
      rotation: direction,
    });
  }

  if (controlKind === 'implosion' || controlKind === 'counterPulse') {
    particles.push({
      x: centerX,
      y: centerY,
      vx: 0,
      vy: 0,
      life: 1,
      decay: 0.018,
      color: palette.accent,
      size: Math.max(20, caster.radius * 1.6),
      maxSize: safeRadius * 0.52,
      lineWidth: 2.4,
      kind: 'sigil',
      sides: palette.sides,
      rotation: -caster.angle,
    });
  }
}
