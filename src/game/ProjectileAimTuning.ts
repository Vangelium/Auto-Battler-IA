import type { Projectile, RobotState } from '../types';

function finiteOr(value: number | undefined, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

function pointToSegmentDistance(
  pointX: number,
  pointY: number,
  startX: number,
  startY: number,
  endX: number,
  endY: number,
): number {
  const dx = endX - startX;
  const dy = endY - startY;
  const lengthSq = dx * dx + dy * dy;

  if (lengthSq <= 0.0001) {
    return Math.hypot(pointX - endX, pointY - endY);
  }

  const t = Math.max(0, Math.min(1, ((pointX - startX) * dx + (pointY - startY) * dy) / lengthSq));
  const closestX = startX + dx * t;
  const closestY = startY + dy * t;
  return Math.hypot(pointX - closestX, pointY - closestY);
}

export function getProjectileHitRadius(projectile: Projectile, target: RobotState): number {
  const targetRadius = Math.max(1, finiteOr(target.radius, 10));
  const projectileRadius = Math.max(0, finiteOr(projectile.radius, 0));
  const projectileGrace = Math.max(3.5, projectileRadius * 0.7 + 1.5);
  return targetRadius + Math.min(8, projectileGrace);
}

export function projectileIntersectsTarget(
  projectile: Projectile,
  target: RobotState,
  previousX = projectile.x,
  previousY = projectile.y,
): boolean {
  const hitRadius = getProjectileHitRadius(projectile, target);
  const distance = pointToSegmentDistance(target.x, target.y, previousX, previousY, projectile.x, projectile.y);
  return distance < hitRadius;
}

export function getBaseProjectileSpeed(weaponType?: Projectile['weaponType']): number {
  if (weaponType === 'plasma') return 8;
  if (weaponType === 'gauss') return 18;
  return 12;
}
