import type { Projectile, ProjectileBehaviorKind, RobotState } from '../types';

export interface ExplosionHit {
  target: RobotState;
  damage: number;
}

export interface BeamTickHit {
  target: RobotState;
  damage: number;
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

function isEnemy(owner: RobotState, target: RobotState): boolean {
  return !(owner.team && target.team && owner.team === target.team);
}

function hasHoming(behaviorKind: ProjectileBehaviorKind | undefined): boolean {
  return behaviorKind === 'homing' || behaviorKind === 'homing_explosive';
}

function hasExplosion(behaviorKind: ProjectileBehaviorKind | undefined): boolean {
  return behaviorKind === 'explosive' || behaviorKind === 'homing_explosive';
}

function hasBeam(behaviorKind: ProjectileBehaviorKind | undefined): boolean {
  return behaviorKind === 'beam';
}

export function applyHomingGuidance(
  projectile: Projectile,
  owner: RobotState | undefined,
  activeUnits: RobotState[],
): boolean {
  const behavior = projectile.projectileBehavior;
  if (!owner || !hasHoming(behavior?.kind)) return false;

  const seekRange = Math.max(80, behavior.seekRange ?? 260);
  const turnRate = clamp(behavior.turnRate ?? 0.08, 0.01, 0.45);
  const currentSpeed = Math.hypot(projectile.vx, projectile.vy);
  if (!Number.isFinite(currentSpeed) || currentSpeed <= 0) return false;

  let closest: RobotState | null = null;
  let closestDistance = Infinity;
  for (const unit of activeUnits) {
    if (unit.id === projectile.ownerId || unit.currentHealth <= 0) continue;
    if (!isEnemy(owner, unit)) continue;
    const distance = Math.hypot(unit.x - projectile.x, unit.y - projectile.y);
    if (distance <= seekRange && distance < closestDistance) {
      closest = unit;
      closestDistance = distance;
    }
  }
  if (!closest) return false;

  const desiredAngle = Math.atan2(closest.y - projectile.y, closest.x - projectile.x);
  const desiredVx = Math.cos(desiredAngle) * currentSpeed;
  const desiredVy = Math.sin(desiredAngle) * currentSpeed;
  const nextVx = projectile.vx + (desiredVx - projectile.vx) * turnRate;
  const nextVy = projectile.vy + (desiredVy - projectile.vy) * turnRate;
  const nextSpeed = Math.hypot(nextVx, nextVy);
  if (!Number.isFinite(nextSpeed) || nextSpeed <= 0) return false;

  projectile.vx = (nextVx / nextSpeed) * currentSpeed;
  projectile.vy = (nextVy / nextSpeed) * currentSpeed;
  return true;
}

export function resolveExplosionHits(
  projectile: Projectile,
  owner: RobotState | undefined,
  directTarget: RobotState | null,
  activeUnits: RobotState[],
): ExplosionHit[] {
  const behavior = projectile.projectileBehavior;
  if (!owner || !hasExplosion(behavior?.kind)) return [];

  const radius = Math.max(28, behavior.explosionRadius ?? 58);
  const damageScale = clamp(behavior.explosionDamageScale ?? 0.42, 0.08, 0.85);
  const hits: ExplosionHit[] = [];

  for (const unit of activeUnits) {
    if (unit.id === projectile.ownerId || unit.id === directTarget?.id || unit.currentHealth <= 0) continue;
    if (!isEnemy(owner, unit)) continue;
    const distance = Math.hypot(unit.x - projectile.x, unit.y - projectile.y);
    if (distance > radius) continue;
    const falloff = 1 - (distance / radius) * 0.55;
    const damage = Number(Math.max(1, projectile.damage * damageScale * falloff).toFixed(2));
    hits.push({ target: unit, damage });
  }

  return hits;
}

export function attachBeamLink(projectile: Projectile, target: RobotState): boolean {
  const behavior = projectile.projectileBehavior;
  if (!hasBeam(behavior?.kind) || target.currentHealth <= 0) return false;

  projectile.beamTargetId = target.id;
  projectile.beamTicksRemaining = Math.max(2, Math.round(behavior?.beamDuration ?? 10));
  projectile.vx = 0;
  projectile.vy = 0;
  projectile.x = target.x;
  projectile.y = target.y;
  projectile.active = true;
  return true;
}

export function resolveBeamTick(
  projectile: Projectile,
  owner: RobotState | undefined,
  activeUnits: RobotState[],
): BeamTickHit | null {
  const behavior = projectile.projectileBehavior;
  if (!owner || !hasBeam(behavior?.kind) || !projectile.beamTargetId) return null;

  const target = activeUnits.find(unit => unit.id === projectile.beamTargetId);
  if (!target || target.currentHealth <= 0 || !isEnemy(owner, target)) {
    projectile.active = false;
    return null;
  }

  const beamRange = Math.max(80, behavior?.beamRange ?? 280);
  if (Math.hypot(target.x - owner.x, target.y - owner.y) > beamRange) {
    projectile.active = false;
    return null;
  }

  const ticksRemaining = Math.max(0, projectile.beamTicksRemaining ?? Math.round(behavior?.beamDuration ?? 10));
  if (ticksRemaining <= 0) {
    projectile.active = false;
    return null;
  }

  projectile.x = target.x;
  projectile.y = target.y;
  projectile.beamTicksRemaining = ticksRemaining - 1;
  if (projectile.beamTicksRemaining <= 0) {
    projectile.active = false;
  }

  const damageScale = clamp(behavior?.beamTickDamageScale ?? 0.11, 0.03, 0.35);
  const damage = Number(Math.max(0.5, projectile.damage * damageScale).toFixed(2));
  return { target, damage };
}
