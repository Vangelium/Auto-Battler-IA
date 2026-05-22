import { GlobalRNG } from '../shared/deterministicRNG';
import type { Obstacle, Particle, Projectile, RobotState } from '../types';
import { getReadableCombatSpeed } from './CombatMotionTuning';

interface HordeUpdateContext {
  robot: RobotState;
  allUnits: RobotState[];
  projectiles: Projectile[];
  particles: Particle[];
  obstacles: Obstacle[];
  canvasWidth: number;
  canvasHeight: number;
  onUnitDamage?: (target: RobotState, damage: number) => void;
}

function findPrey(robot: RobotState, allUnits: RobotState[]): RobotState | null {
  const locked = robot.currentTargetId
    ? allUnits.find(unit =>
        unit.id === robot.currentTargetId &&
        unit.currentHealth > 0 &&
        unit.state === 'ACTIVE' &&
        unit.team !== robot.team
      )
    : null;

  if (locked && Math.hypot(locked.x - robot.x, locked.y - robot.y) < 920) {
    return locked;
  }

  let best: RobotState | null = null;
  let bestScore = Infinity;

  for (const unit of allUnits) {
    if (unit.id === robot.id || unit.currentHealth <= 0 || unit.state !== 'ACTIVE') continue;
    if (unit.team === robot.team) continue;

    const distance = Math.hypot(unit.x - robot.x, unit.y - robot.y);
    const playerBias = unit.team === 'player' ? -80 : 35;
    const score = distance + playerBias;

    if (score < bestScore) {
      bestScore = score;
      best = unit;
    }
  }

  if (best) robot.currentTargetId = best.id;
  return best;
}

function getRoleSpeedMult(robot: RobotState): number {
  switch (robot.hordeRole || robot.classId) {
    case 'scavenger':
      return 1.25;
    case 'colossus':
      return 0.62;
    case 'replicator':
      return 0.92;
    default:
      return 1;
  }
}

function getContactCooldown(robot: RobotState): number {
  switch (robot.hordeRole || robot.classId) {
    case 'scavenger':
      return 34;
    case 'colossus':
      return 82;
    default:
      return 52;
  }
}

function pushSwarmProjectile(robot: RobotState, target: RobotState, projectiles: Projectile[]) {
  if ((robot.hordeRole || robot.classId) === 'scavenger') return;
  if (projectiles.length > 130) return;

  const dx = target.x - robot.x;
  const dy = target.y - robot.y;
  const distance = Math.max(1, Math.hypot(dx, dy));
  const speed = robot.hordeRole === 'colossus' ? 8 : 6.5;
  const damage = Math.max(2, robot.damage * (robot.hordeRole === 'colossus' ? 0.85 : 0.55));

  projectiles.push({
    id: `horde_${robot.id}_${Date.now()}_${GlobalRNG.random().toString(36).slice(2, 7)}`,
    x: robot.x + (dx / distance) * robot.radius,
    y: robot.y + (dy / distance) * robot.radius,
    vx: (dx / distance) * speed,
    vy: (dy / distance) * speed,
    damage,
    ownerId: robot.id,
    active: true,
    life: robot.hordeRole === 'colossus' ? 95 : 70,
    color: robot.color,
    radius: robot.hordeRole === 'colossus' ? 5 : 3,
    weaponType: robot.hordeRole === 'colossus' ? 'gauss' : 'blaster',
  });
}

function addContactPressure(
  robot: RobotState,
  target: RobotState,
  particles: Particle[],
  onUnitDamage?: HordeUpdateContext['onUnitDamage'],
) {
  const touchDistance = robot.radius + target.radius + 5;
  const distance = Math.hypot(target.x - robot.x, target.y - robot.y);
  if (distance > touchDistance || robot.currentCooldown > 0) return;

  const damage = Math.max(1.5, robot.damage * (robot.hordeRole === 'colossus' ? 0.75 : 0.38));
  target.currentHealth -= damage;
  target.damageFlashTimer = 14;
  target.lastDamageTakenInWindow = (target.lastDamageTakenInWindow || 0) + damage;
  robot.lastDamageDealtInWindow = (robot.lastDamageDealtInWindow || 0) + damage;
  robot.currentCooldown = getContactCooldown(robot);
  onUnitDamage?.(target, damage);

  for (let i = 0; i < 3; i++) {
    particles.push({
      x: target.x + (GlobalRNG.random() - 0.5) * target.radius,
      y: target.y + (GlobalRNG.random() - 0.5) * target.radius,
      vx: (GlobalRNG.random() - 0.5) * 2.5,
      vy: (GlobalRNG.random() - 0.5) * 2.5,
      life: 0.65,
      decay: 0.07,
      color: robot.color,
      size: 2 + GlobalRNG.random() * 2,
    });
  }
}

function pointInTriangle(x: number, y: number, vertices: { x: number; y: number }[]): boolean {
  let inside = false;
  for (let i = 0, j = vertices.length - 1; i < vertices.length; j = i++) {
    const xi = vertices[i].x;
    const yi = vertices[i].y;
    const xj = vertices[j].x;
    const yj = vertices[j].y;
    const intersects = ((yi > y) !== (yj > y)) && (x < ((xj - xi) * (y - yi)) / ((yj - yi) || 1) + xi);
    if (intersects) inside = !inside;
  }
  return inside;
}

function segmentDistanceSq(px: number, py: number, ax: number, ay: number, bx: number, by: number): number {
  const dx = bx - ax;
  const dy = by - ay;
  const lengthSq = dx * dx + dy * dy || 1;
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / lengthSq));
  const cx = ax + t * dx;
  const cy = ay + t * dy;
  return (px - cx) ** 2 + (py - cy) ** 2;
}

function isBlockedByObstacle(x: number, y: number, radius: number, obstacles: Obstacle[]): boolean {
  for (const obstacle of obstacles) {
    if (obstacle.shape === 'triangle' && obstacle.vertices) {
      if (pointInTriangle(x, y, obstacle.vertices)) return true;
      for (let i = 0; i < obstacle.vertices.length; i++) {
        const next = (i + 1) % obstacle.vertices.length;
        const a = obstacle.vertices[i];
        const b = obstacle.vertices[next];
        if (segmentDistanceSq(x, y, a.x, a.y, b.x, b.y) < radius * radius) return true;
      }
      continue;
    }

    const closestX = Math.max(obstacle.x, Math.min(x, obstacle.x + obstacle.width));
    const closestY = Math.max(obstacle.y, Math.min(y, obstacle.y + obstacle.height));
    if ((x - closestX) ** 2 + (y - closestY) ** 2 < radius * radius) return true;
  }

  return false;
}

export function isHordeEnemy(robot: RobotState): boolean {
  return robot.team === 'enemy' && !robot.isBoss && robot.isHordeUnit !== false;
}

export function updateHordeEnemy(ctx: HordeUpdateContext): void {
  const { robot, allUnits, projectiles, particles, obstacles, canvasWidth, canvasHeight, onUnitDamage } = ctx;

  if (robot.currentCooldown > 0) robot.currentCooldown--;
  if ((robot as any)._isStunned) return;

  const target = findPrey(robot, allUnits);
  if (!target) return;

  const dx = target.x - robot.x;
  const dy = target.y - robot.y;
  const distance = Math.max(1, Math.hypot(dx, dy));
  const nx = dx / distance;
  const ny = dy / distance;
  const flank = robot.flankDirection || 1;
  const role = robot.hordeRole || robot.classId;
  const slowMult = (robot as any)._isSlowed ? 0.45 : 1;
  const baseSpeed = getReadableCombatSpeed(robot.speed * getRoleSpeedMult(robot)) * slowMult;
  const desiredDistance = role === 'colossus' ? 110 : role === 'scavenger' ? 36 : 66;
  const orbit = distance < desiredDistance + 85 ? (role === 'scavenger' ? 0.18 : 0.38) : 0.06;

  let vx = nx * baseSpeed;
  let vy = ny * baseSpeed;
  if (distance < desiredDistance) {
    vx *= 0.25;
    vy *= 0.25;
  }
  vx += -ny * baseSpeed * orbit * flank;
  vy += nx * baseSpeed * orbit * flank;

  let checked = 0;
  for (const other of allUnits) {
    if (checked >= 7) break;
    if (other.id === robot.id || other.team !== robot.team || other.currentHealth <= 0) continue;

    const ox = robot.x - other.x;
    const oy = robot.y - other.y;
    const od = Math.hypot(ox, oy);
    const personal = robot.radius + other.radius + 8;
    if (od > 0 && od < personal) {
      const force = (personal - od) / personal;
      vx += (ox / od) * force * 0.55;
      vy += (oy / od) * force * 0.55;
      checked++;
    }
  }

  let nextX = robot.x + vx;
  let nextY = robot.y + vy;
  if (isBlockedByObstacle(nextX, nextY, robot.radius, obstacles)) {
    const sideVx = -ny * baseSpeed * 1.25 * flank;
    const sideVy = nx * baseSpeed * 1.25 * flank;
    if (!isBlockedByObstacle(robot.x + sideVx, robot.y + sideVy, robot.radius, obstacles)) {
      nextX = robot.x + sideVx;
      nextY = robot.y + sideVy;
    } else if (!isBlockedByObstacle(robot.x + vx, robot.y, robot.radius, obstacles)) {
      nextX = robot.x + vx;
      nextY = robot.y;
    } else if (!isBlockedByObstacle(robot.x, robot.y + vy, robot.radius, obstacles)) {
      nextX = robot.x;
      nextY = robot.y + vy;
    } else {
      robot.flankDirection = -flank;
      nextX = robot.x;
      nextY = robot.y;
    }
  }

  const moveAngle = Math.atan2(nextY - robot.y, nextX - robot.x);
  if (Number.isFinite(moveAngle)) {
    robot.angle += Math.atan2(Math.sin(moveAngle - robot.angle), Math.cos(moveAngle - robot.angle)) * 0.16;
  }
  robot.x = Math.max(robot.radius, Math.min(canvasWidth - robot.radius, nextX));
  robot.y = Math.max(robot.radius, Math.min(canvasHeight - robot.radius, nextY));

  addContactPressure(robot, target, particles, onUnitDamage);

  const shootRange = role === 'colossus' ? 360 : 260;
  if (distance < shootRange && robot.currentCooldown <= 0 && GlobalRNG.random() < 0.38) {
    pushSwarmProjectile(robot, target, projectiles);
    robot.currentCooldown = role === 'colossus' ? 95 : 74;
  }
}
