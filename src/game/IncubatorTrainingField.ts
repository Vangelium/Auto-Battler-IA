export interface IncubatorTrainingShooter {
  id: string;
  x: number;
  y: number;
  angle?: number;
  radius: number;
  color: string;
  weaponId?: string;
  weaponType?: string;
}

export interface IncubatorTrainingTarget {
  id: string;
  x: number;
  y: number;
  radius: number;
}

export interface IncubatorTrainingShot {
  ownerId: string;
  targetId?: string;
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  color: string;
  weaponType?: string;
  radius: number;
  damage: number;
}

export interface IncubatorProjectileHitInput {
  x: number;
  y: number;
  radius: number;
  damage: number;
}

export interface IncubatorProjectileTargetInput {
  x: number;
  y: number;
  radius: number;
  hp: number;
}

export type IncubatorTrainingSignalType = 'hit_confirmed' | 'simulacrum_neutralized';

export interface IncubatorTrainingSignal {
  type: IncubatorTrainingSignalType;
  shooterId: string;
  targetId: string;
  label: string;
  weight: number;
}

export function getIncubatorTrainingShotSpeed(weaponId?: string): number {
  if (weaponId === 'part_railgun') return 12.5;
  if (weaponId === 'part_plasma_cannon' || weaponId === 'part_plasma') return 8.5;
  if (weaponId === 'part_blaster') return 10.5;
  return 9.2;
}

export function getIncubatorProjectileTrainingDamage(weaponId?: string): number {
  if (weaponId === 'part_railgun') return 9;
  if (weaponId === 'part_plasma_cannon' || weaponId === 'part_plasma') return 7;
  if (weaponId === 'part_blaster') return 5;
  return 4;
}

export function getIncubatorContactTrainingDamage(weaponId?: string): number {
  return weaponId === 'part_assassin_blade' ? 4.5 : 0;
}

export function createIncubatorTrainingShot({
  shooter,
  target,
}: {
  shooter: IncubatorTrainingShooter;
  target?: IncubatorTrainingTarget;
}): IncubatorTrainingShot {
  const angle = target ? Math.atan2(target.y - shooter.y, target.x - shooter.x) : shooter.angle ?? 0;
  const speed = getIncubatorTrainingShotSpeed(shooter.weaponId);

  return {
    ownerId: shooter.id,
    targetId: target?.id,
    x: shooter.x + Math.cos(angle) * shooter.radius,
    y: shooter.y + Math.sin(angle) * shooter.radius,
    vx: Math.cos(angle) * speed,
    vy: Math.sin(angle) * speed,
    life: 1,
    color: shooter.color,
    weaponType: shooter.weaponType,
    radius: shooter.weaponId === 'part_railgun' ? 3 : 4,
    damage: getIncubatorProjectileTrainingDamage(shooter.weaponId),
  };
}

export function resolveIncubatorProjectileHit(
  projectile: IncubatorProjectileHitInput,
  target: IncubatorProjectileTargetInput,
): { hit: boolean; nextHp: number } {
  const distance = Math.hypot(projectile.x - target.x, projectile.y - target.y);
  const hit = distance <= projectile.radius + target.radius;
  return {
    hit,
    nextHp: hit ? Math.max(0, target.hp - projectile.damage) : target.hp,
  };
}

export function createIncubatorTrainingSignal({
  shooterId,
  targetId,
  previousHp,
  nextHp,
}: {
  shooterId: string;
  targetId: string;
  previousHp: number;
  nextHp: number;
}): IncubatorTrainingSignal {
  const neutralized = previousHp > 0 && nextHp <= 0;
  return {
    type: neutralized ? 'simulacrum_neutralized' : 'hit_confirmed',
    shooterId,
    targetId,
    label: neutralized ? 'Simulacro neutralizado' : 'Impacto de ensayo confirmado',
    weight: neutralized ? 0.03 : 0.01,
  };
}
