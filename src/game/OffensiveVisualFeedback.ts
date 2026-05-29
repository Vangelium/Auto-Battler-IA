import { GlobalRNG } from '../shared/deterministicRNG';
import type { Particle, Projectile, RobotState } from '../types';

export type OffensiveVisualFamily = 'blaster' | 'plasma' | 'gauss' | 'kinetic' | 'nova';

export interface ProjectileVisualProfile {
  family: OffensiveVisualFamily;
  geometry: 'tri_shard' | 'tri_beam' | 'tri_cluster' | 'tri_merkaba' | 'tri_spear';
  color: string;
  accent: string;
  coreRadius: number;
  length: number;
  width: number;
  glow: number;
  trailDecay: number;
}

interface MuzzleFlashArgs {
  shooter: RobotState;
  particles: Particle[];
  weaponType?: Projectile['weaponType'];
  angle: number;
  power?: number;
}

interface ProjectileTrailArgs {
  projectile: Projectile;
  particles: Particle[];
}

interface ProjectileImpactArgs {
  projectile: Projectile;
  target: RobotState;
  particles: Particle[];
  damage: number;
  isCritical?: boolean;
}

function offensiveFamilyFor(projectile: Projectile): OffensiveVisualFamily {
  if (projectile.id.startsWith('nova_')) return 'nova';
  if (projectile.id.startsWith('kinetic_') || projectile.color === '#f59e0b') return 'kinetic';
  if (projectile.weaponType === 'plasma') return 'plasma';
  if (projectile.weaponType === 'gauss') return 'gauss';
  return 'blaster';
}

function familyPalette(family: OffensiveVisualFamily, baseColor: string) {
  switch (family) {
    case 'plasma':
      return { color: baseColor || '#38bdf8', accent: '#a5f3fc' };
    case 'gauss':
      return { color: baseColor || '#e5e7eb', accent: '#ffffff' };
    case 'kinetic':
      return { color: '#f59e0b', accent: '#fde68a' };
    case 'nova':
      return { color: '#ef4444', accent: '#fca5a5' };
    default:
      return { color: baseColor || '#60a5fa', accent: '#bfdbfe' };
  }
}

export function getProjectileVisualProfile(projectile: Projectile): ProjectileVisualProfile {
  const family = offensiveFamilyFor(projectile);
  const palette = familyPalette(family, projectile.color);
  const radius = Math.max(1, projectile.radius || 3);
  const behavior = projectile.projectileBehavior?.kind;

  if (behavior === 'homing_explosive') {
    return {
      family,
      geometry: 'tri_cluster',
      color: '#f97316',
      accent: '#a7f3d0',
      coreRadius: Math.max(8, radius * 1.25),
      length: Math.max(32, radius * 5.1),
      width: Math.max(13, radius * 1.42),
      glow: 26,
      trailDecay: 0.046,
    };
  }

  if (behavior === 'beam') {
    return {
      family,
      geometry: 'tri_beam',
      color: '#a78bfa',
      accent: '#f0abfc',
      coreRadius: Math.max(3, radius * 0.75),
      length: Math.max(48, radius * 10),
      width: Math.max(4, radius * 0.82),
      glow: 22,
      trailDecay: 0.052,
    };
  }

  if (behavior === 'homing') {
    return {
      family,
      geometry: 'tri_spear',
      color: '#22d3ee',
      accent: '#a7f3d0',
      coreRadius: Math.max(3, radius * 0.82),
      length: Math.max(30, radius * 7.2),
      width: Math.max(3, radius * 0.72),
      glow: 16,
      trailDecay: 0.06,
    };
  }

  if (behavior === 'explosive') {
    return {
      family,
      geometry: 'tri_cluster',
      color: '#fb923c',
      accent: '#fed7aa',
      coreRadius: Math.max(8, radius * 1.35),
      length: Math.max(26, radius * 4.4),
      width: Math.max(14, radius * 1.55),
      glow: 24,
      trailDecay: 0.048,
    };
  }

  switch (family) {
    case 'plasma':
      return {
        family,
        geometry: 'tri_merkaba',
        ...palette,
        coreRadius: Math.max(5, radius * 1.35),
        length: Math.max(18, radius * 3.2),
        width: Math.max(9, radius * 1.4),
        glow: 22,
        trailDecay: 0.055,
      };
    case 'gauss':
      return {
        family,
        geometry: 'tri_spear',
        ...palette,
        coreRadius: Math.max(2, radius * 0.7),
        length: Math.max(34, radius * 8.5),
        width: Math.max(2, radius * 0.55),
        glow: 10,
        trailDecay: 0.075,
      };
    case 'kinetic':
      return {
        family,
        geometry: 'tri_beam',
        ...palette,
        coreRadius: Math.max(5, radius),
        length: Math.max(42, radius * 8),
        width: Math.max(5, radius * 0.95),
        glow: 18,
        trailDecay: 0.065,
      };
    case 'nova':
      return {
        family,
        geometry: 'tri_cluster',
        ...palette,
        coreRadius: Math.max(11, radius * 1.2),
        length: Math.max(28, radius * 4.5),
        width: Math.max(16, radius * 1.6),
        glow: 30,
        trailDecay: 0.042,
      };
    default:
      return {
        family,
        geometry: 'tri_shard',
        ...palette,
        coreRadius: Math.max(3, radius),
        length: Math.max(20, radius * 5),
        width: Math.max(4, radius),
        glow: 8,
        trailDecay: 0.09,
      };
  }
}

function markImpactSurface(target: RobotState, family: OffensiveVisualFamily, damage: number, isCritical: boolean): void {
  const view = target as any;
  view.__offenseImpactTimer = Math.max(view.__offenseImpactTimer || 0, isCritical ? 24 : 14);
  view.__offenseImpactKind = family;
  view.__offenseImpactIntensity = Math.max(
    view.__offenseImpactIntensity || 0,
    Math.max(0.35, Math.min(1.7, damage / Math.max(1, target.health) * 3.5))
  );
  if (isCritical) {
    view.__criticalImpactTimer = Math.max(view.__criticalImpactTimer || 0, 28);
  }
}

export function spawnMuzzleFlashVisual({
  shooter,
  particles,
  weaponType = shooter.weaponType,
  angle,
  power = 1,
}: MuzzleFlashArgs): void {
  const projectile = {
    id: weaponType === 'gauss' ? 'kinetic_preview' : 'proj_preview',
    color: shooter.color,
    radius: weaponType === 'plasma' ? 7 : weaponType === 'gauss' ? 4 : 3,
    weaponType,
  } as Projectile;
  const profile = getProjectileVisualProfile(projectile);
  const muzzleX = shooter.x + Math.cos(angle) * (shooter.radius + 5);
  const muzzleY = shooter.y + Math.sin(angle) * (shooter.radius + 5);
  const flashLength = profile.length * (0.75 + power * 0.25);

  particles.push({
    x: muzzleX,
    y: muzzleY,
    endX: muzzleX + Math.cos(angle) * flashLength,
    endY: muzzleY + Math.sin(angle) * flashLength,
    vx: 0,
    vy: 0,
    life: 0.72,
    decay: 0.08,
    color: profile.accent,
    size: profile.width,
    lineWidth: Math.max(1.5, profile.width * 0.5),
    kind: 'beam',
  });

  particles.push({
    x: muzzleX,
    y: muzzleY,
    vx: 0,
    vy: 0,
    life: 0.8,
    decay: 0.07,
    color: profile.color,
    size: shooter.radius * 0.36,
    maxSize: shooter.radius * (1.35 + power * 0.45),
    lineWidth: 1.5,
    kind: 'ring',
  });

  const shardCount = weaponType === 'gauss' ? 3 : weaponType === 'plasma' ? 7 : 4;
  for (let i = 0; i < shardCount; i++) {
    const spread = (GlobalRNG.random() - 0.5) * Math.PI * 0.5;
    const shardAngle = angle + spread;
    particles.push({
      x: muzzleX,
      y: muzzleY,
      vx: Math.cos(shardAngle) * (1.5 + GlobalRNG.random() * 3.5),
      vy: Math.sin(shardAngle) * (1.5 + GlobalRNG.random() * 3.5),
      life: 0.55 + GlobalRNG.random() * 0.2,
      decay: 0.075,
      color: i % 2 === 0 ? profile.accent : profile.color,
      size: 2 + power,
      kind: 'shard',
      rotation: shardAngle,
    });
  }
}

export function spawnProjectileTrailVisual({ projectile, particles }: ProjectileTrailArgs): void {
  const profile = getProjectileVisualProfile(projectile);
  const angle = Math.atan2(projectile.vy, projectile.vx);
  const speed = Math.hypot(projectile.vx, projectile.vy);
  const tailX = projectile.x - Math.cos(angle) * profile.length * 0.35;
  const tailY = projectile.y - Math.sin(angle) * profile.length * 0.35;

  if (profile.family === 'gauss' || profile.family === 'kinetic') {
    particles.push({
      x: tailX,
      y: tailY,
      endX: projectile.x,
      endY: projectile.y,
      vx: 0,
      vy: 0,
      life: 0.5,
      decay: profile.trailDecay,
      color: profile.accent,
      size: profile.width,
      lineWidth: profile.family === 'kinetic' ? 2.8 : 1.6,
      kind: 'beam',
    });
    return;
  }

  particles.push({
    x: tailX,
    y: tailY,
    vx: -Math.cos(angle) * Math.min(2.5, speed * 0.08),
    vy: -Math.sin(angle) * Math.min(2.5, speed * 0.08),
    life: 0.72,
    decay: profile.trailDecay,
    color: profile.color,
    size: profile.coreRadius * 0.65,
    kind: profile.family === 'plasma' || profile.family === 'nova' ? 'ring' : undefined,
    maxSize: profile.coreRadius * (profile.family === 'nova' ? 2.4 : 1.7),
    lineWidth: profile.family === 'nova' ? 2 : 1.2,
  });

  if (profile.family === 'plasma' || profile.family === 'nova') {
    particles.push({
      x: projectile.x,
      y: projectile.y,
      vx: (GlobalRNG.random() - 0.5) * 0.7,
      vy: (GlobalRNG.random() - 0.5) * 0.7,
      life: 0.48,
      decay: 0.055,
      color: profile.accent,
      size: Math.max(2, profile.coreRadius * 0.38),
    });
  }
}

export function spawnProjectileImpactVisual({
  projectile,
  target,
  particles,
  damage,
  isCritical = false,
}: ProjectileImpactArgs): void {
  const profile = getProjectileVisualProfile(projectile);
  const angle = Math.atan2(projectile.vy, projectile.vx);
  const intensity = Math.max(0.4, Math.min(1.8, damage / Math.max(1, target.health) * 4 + (isCritical ? 0.45 : 0)));

  markImpactSurface(target, profile.family, damage, isCritical);

  particles.push({
    x: projectile.x,
    y: projectile.y,
    vx: 0,
    vy: 0,
    life: 0.85,
    decay: 0.055,
    color: isCritical ? profile.accent : profile.color,
    size: Math.max(5, profile.coreRadius * 0.7),
    maxSize: Math.max(26, target.radius * (1.5 + intensity)),
    lineWidth: isCritical ? 3 : 1.8,
    kind: 'ring',
  });

  const shardCount = 5 + Math.round(intensity * 7);
  for (let i = 0; i < shardCount; i++) {
    const spread = (GlobalRNG.random() - 0.5) * Math.PI * 1.25;
    const shardAngle = angle + Math.PI + spread;
    particles.push({
      x: projectile.x + (GlobalRNG.random() - 0.5) * target.radius * 0.5,
      y: projectile.y + (GlobalRNG.random() - 0.5) * target.radius * 0.5,
      vx: Math.cos(shardAngle) * (1.5 + GlobalRNG.random() * (3 + intensity * 2)),
      vy: Math.sin(shardAngle) * (1.5 + GlobalRNG.random() * (3 + intensity * 2)),
      life: 0.75,
      decay: 0.06,
      color: i % 2 === 0 ? profile.accent : profile.color,
      size: 2 + intensity,
      kind: 'shard',
      rotation: shardAngle,
    });
  }

  if (isCritical || profile.family === 'gauss' || profile.family === 'kinetic') {
    particles.push({
      x: projectile.x - Math.cos(angle) * target.radius * 0.7,
      y: projectile.y - Math.sin(angle) * target.radius * 0.7,
      endX: projectile.x + Math.cos(angle) * target.radius * (1.4 + intensity),
      endY: projectile.y + Math.sin(angle) * target.radius * (1.4 + intensity),
      vx: 0,
      vy: 0,
      life: 0.62,
      decay: 0.08,
      color: profile.accent,
      size: 2 + intensity,
      lineWidth: 2 + intensity,
      kind: 'beam',
    });
  }

  if (profile.family === 'plasma' || profile.family === 'nova') {
    particles.push({
      x: projectile.x,
      y: projectile.y,
      vx: 0,
      vy: 0,
      life: 0.72,
      decay: 0.045,
      color: profile.color,
      size: target.radius * 0.45,
      maxSize: target.radius * (2.1 + intensity),
      lineWidth: 2,
      kind: 'hex',
      sides: profile.family === 'nova' ? 8 : 6,
      rotation: angle,
    });
  }
}
