import type { FirePatternConfig, Projectile, RobotState } from '../types';
import { resolveWeaponFirePattern } from './WeaponTarjetEngine';
import {
  resolveWeaponFirePatternForContext,
  type WeaponDoctrineContext,
} from './WeaponDoctrineEngine';

type WeaponType = NonNullable<Projectile['weaponType']>;

export interface FirePatternShotInput {
  shooter: RobotState;
  pattern: FirePatternConfig;
  angle: number;
  speed: number;
  damage: number;
  color: string;
  radius: number;
  life: number;
  pierces: number;
}

export interface FirePatternShot {
  x: number;
  y: number;
  vx: number;
  vy: number;
  damage: number;
  color: string;
  radius: number;
  life: number;
  weaponType?: WeaponType;
  pierces?: number;
  projectileBehavior?: Projectile['projectileBehavior'];
  delayFrames: number;
  laneIndex: number;
  burstIndex: number;
}

const DEFAULT_PATTERN: FirePatternConfig = {
  mode: 'single',
  burstCount: 1,
  lanes: 1,
  laneSpacing: 0,
  cadenceFrames: 0,
  spread: 0,
};

function clampLaneCount(value: number | undefined): 1 | 2 | 3 | 6 | 9 {
  if (value === 9) return 9;
  if (value === 6) return 6;
  if (value === 3) return 3;
  if (value === 2) return 2;
  return 1;
}

function resolveBurstCount(pattern: FirePatternConfig): number {
  if (pattern.mode === 'stream') {
    return Math.max(4, Math.min(9, Math.round(pattern.burstCount ?? 6)));
  }

  if (pattern.mode === 'burst') {
    return Math.max(2, Math.min(9, Math.round(pattern.burstCount ?? 3)));
  }

  return Math.max(1, Math.min(9, Math.round(pattern.burstCount ?? 1)));
}

interface CadenceProfile {
  cadenceFrames: number;
  packetSize: number;
  packetPauseFrames: number;
  muzzleDrift: number;
}

function resolveCadenceProfile(pattern: FirePatternConfig): CadenceProfile {
  const cadenceFrames = Math.max(0, Math.round(pattern.cadenceFrames ?? (pattern.mode === 'stream' ? 2 : 0)));

  if (pattern.mode !== 'stream') {
    return {
      cadenceFrames,
      packetSize: 1,
      packetPauseFrames: 0,
      muzzleDrift: 0,
    };
  }

  const streamCadence = Math.max(1, cadenceFrames);
  const packetSize = streamCadence <= 2 ? 3 : streamCadence <= 4 ? 2 : 1;
  const packetPauseFrames = streamCadence <= 2 ? 5 : streamCadence <= 4 ? 3 : 0;

  return {
    cadenceFrames: streamCadence,
    packetSize,
    packetPauseFrames,
    muzzleDrift: 1.35,
  };
}

function resolveDelayFrames(burstIndex: number, cadence: CadenceProfile): number {
  const packetBreaks = Math.floor(burstIndex / cadence.packetSize);
  return burstIndex * cadence.cadenceFrames + packetBreaks * cadence.packetPauseFrames;
}

function resolveStreamRecoil(pattern: FirePatternConfig, burstIndex: number): number {
  if (pattern.mode !== 'stream') return 0;
  const recoilWave = Math.sin((burstIndex + 1) * 1.618);
  const recoilStrength = Math.max(0.009, (pattern.spread ?? 0.012) * 0.62);
  return recoilWave * recoilStrength;
}

export function resolveFirePattern(shooter: RobotState, context?: WeaponDoctrineContext): FirePatternConfig {
  const weaponPattern = context
    ? resolveWeaponFirePatternForContext(shooter, context)
    : resolveWeaponFirePattern(shooter);
  if (weaponPattern) {
    return { ...DEFAULT_PATTERN, ...weaponPattern };
  }

  if (shooter.firePattern) {
    return { ...DEFAULT_PATTERN, ...shooter.firePattern };
  }

  return { ...DEFAULT_PATTERN };
}

export function isExpandedFirePattern(pattern: FirePatternConfig): boolean {
  const lanes = clampLaneCount(pattern.lanes);
  const burstCount = resolveBurstCount(pattern);
  return lanes > 1 || burstCount > 1 || pattern.mode === 'stream';
}

export function buildFirePatternShots(input: FirePatternShotInput): FirePatternShot[] {
  const { shooter, pattern, angle, speed, damage, color, radius, life, pierces } = input;
  const lanes = clampLaneCount(pattern.lanes);
  const burstCount = resolveBurstCount(pattern);
  const cadence = resolveCadenceProfile(pattern);
  const laneSpacing = Math.max(0, pattern.laneSpacing ?? (lanes > 1 ? 7 : 0));
  const spread = pattern.spread ?? 0;
  const totalProjectiles = Math.max(1, lanes * burstCount);
  const totalDamage = damage * (pattern.damageMultiplier ?? 1);
  const damageScale = pattern.damageScale ?? 1 / totalProjectiles;
  const radiusScale = pattern.projectileRadiusScale ?? Math.max(0.55, 1 - (totalProjectiles - 1) * 0.045);
  const perpendicularAngle = angle + Math.PI / 2;
  const shots: FirePatternShot[] = [];

  for (let burstIndex = 0; burstIndex < burstCount; burstIndex++) {
    for (let laneIndex = 0; laneIndex < lanes; laneIndex++) {
      const laneOffset = (laneIndex - (lanes - 1) / 2) * laneSpacing;
      const burstSpread = pattern.mode === 'stream'
        ? resolveStreamRecoil(pattern, burstIndex)
        : burstCount > 1 ? (burstIndex - (burstCount - 1) / 2) * spread : 0;
      const laneSpread = lanes > 1 ? (laneIndex - (lanes - 1) / 2) * spread * 0.55 : 0;
      const shotAngle = angle + burstSpread + laneSpread;
      const streamDrift = pattern.mode === 'stream'
        ? Math.sin((burstIndex + 1) * 2.399963) * cadence.muzzleDrift
        : 0;
      const totalLaneOffset = laneOffset + streamDrift;
      const originX = shooter.x + Math.cos(angle) * shooter.radius + Math.cos(perpendicularAngle) * totalLaneOffset;
      const originY = shooter.y + Math.sin(angle) * shooter.radius + Math.sin(perpendicularAngle) * totalLaneOffset;

      shots.push({
        x: Number(originX.toFixed(4)),
        y: Number(originY.toFixed(4)),
        vx: Math.cos(shotAngle) * speed,
        vy: Math.sin(shotAngle) * speed,
        damage: Number((totalDamage * damageScale).toFixed(4)),
        color,
        radius: Math.max(2, radius * radiusScale),
        life,
        weaponType: shooter.weaponType,
        pierces: pierces || undefined,
        projectileBehavior: pattern.projectileBehavior ? { ...pattern.projectileBehavior } : undefined,
        delayFrames: resolveDelayFrames(burstIndex, cadence),
        laneIndex,
        burstIndex,
      });
    }
  }

  return shots;
}
