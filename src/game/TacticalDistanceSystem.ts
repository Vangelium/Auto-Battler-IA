import type { RobotConfig, RobotState } from '../types';
import {
  getWeaponTarjet,
  resolveWeaponFrame,
  resolveWeaponTarjetIds,
} from './WeaponTarjetEngine';

export type TacticalCombatRole =
  | 'melee'
  | 'ranger'
  | 'sniper'
  | 'support'
  | 'controller'
  | 'summoner'
  | 'tank'
  | 'flanker';

export type TacticalDistancePosture = 'advance' | 'retreat' | 'orbit' | 'hold';

export interface TacticalDistanceProfile {
  role: TacticalCombatRole;
  idealDistance: number;
  minDistance: number;
  maxDistance: number;
  advanceSpeed: number;
  retreatSpeed: number;
  orbitSpeed: number;
}

export interface TacticalDistanceDirective extends TacticalDistanceProfile {
  posture: TacticalDistancePosture;
  angleOffset: number;
  speedMultiplier: number;
}

export interface TacticalDistanceInput {
  unit: RobotState;
  distance: number;
  hasLineOfSight: boolean;
  weaponRange?: number;
}

type RoleUnit = Pick<
  RobotConfig,
  | 'classId'
  | 'weaponType'
  | 'chassisType'
  | 'parts'
  | 'weaponFrame'
  | 'weaponTarjets'
  | 'robotAbilities'
  | 'behaviors'
>;

function includesAny(value: string, terms: string[]): boolean {
  return terms.some(term => value.includes(term));
}

function hasAbility(unit: RoleUnit, terms: string[]): boolean {
  return (unit.robotAbilities || []).some(ability => includesAny(ability.toLowerCase(), terms));
}

function hasMeleeLoadout(unit: RoleUnit): boolean {
  const frame = resolveWeaponFrame(unit);
  const tarjetIds = resolveWeaponTarjetIds(unit, frame);
  return (
    unit.parts?.weapon === 'part_assassin_blade' ||
    (frame?.tags?.includes('melee') ?? false) ||
    tarjetIds.some(id => getWeaponTarjet(id)?.kind === 'melee') ||
    (unit.behaviors || []).some(behavior => behavior.type === 'MELEE' && behavior.intensity > 0)
  );
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

export function resolveTacticalCombatRole(unit: RoleUnit): TacticalCombatRole {
  const classId = (unit.classId || '').toLowerCase();
  const organRole = ((unit as any).organCombatRole || '').toLowerCase();

  if (hasMeleeLoadout(unit) || organRole === 'brawler') return 'melee';
  if (organRole === 'support' || includesAny(classId, ['rescue', 'medic', 'support']) || hasAbility(unit, ['repair', 'heal', 'nano_repair'])) {
    return 'support';
  }
  if (organRole === 'disruptor' || includesAny(classId, ['controller', 'control']) || hasAbility(unit, ['gravity', 'emp', 'stasis', 'implosion'])) {
    return 'controller';
  }
  if (organRole === 'sniper' || includesAny(classId, ['sniper', 'franco']) || unit.weaponType === 'gauss' || unit.parts?.weapon === 'part_gauss') {
    return 'sniper';
  }
  if (includesAny(classId, ['summoner', 'swarm', 'hive']) || hasAbility(unit, ['spawn', 'drone', 'hive'])) {
    return 'summoner';
  }
  if (includesAny(classId, ['tank', 'heavy']) || unit.chassisType === 'heavy') return 'tank';
  if (organRole === 'flanker' || includesAny(classId, ['agile', 'stalker', 'shadow'])) return 'flanker';

  return 'ranger';
}

export function resolveTacticalDistanceProfile(unit: RoleUnit, weaponRange = 620): TacticalDistanceProfile {
  const role = resolveTacticalCombatRole(unit);
  const safeWeaponRange = clamp(Number.isFinite(weaponRange) ? weaponRange : 620, 220, 900);
  const evasion = clamp((unit as RobotConfig).evasion ?? 0.35, 0, 1);
  const aggression = clamp((unit as RobotConfig).aggressiveness ?? 0.55, 0, 1);

  switch (role) {
    case 'melee':
      return {
        role,
        idealDistance: 82,
        minDistance: 28,
        maxDistance: 130,
        advanceSpeed: 1.24 + aggression * 0.12,
        retreatSpeed: 0.45,
        orbitSpeed: 0.62,
      };
    case 'sniper': {
      const idealDistance = clamp(safeWeaponRange * 0.68 + evasion * 35, 520, 680);
      return {
        role,
        idealDistance,
        minDistance: idealDistance - 170,
        maxDistance: Math.min(safeWeaponRange - 40, idealDistance + 120),
        advanceSpeed: 0.72,
        retreatSpeed: 1.08 + evasion * 0.12,
        orbitSpeed: 0.42,
      };
    }
    case 'support': {
      const idealDistance = clamp(safeWeaponRange * 0.58 + evasion * 40, 320, 430);
      return {
        role,
        idealDistance,
        minDistance: idealDistance - 95,
        maxDistance: idealDistance + 130,
        advanceSpeed: 0.72,
        retreatSpeed: 1.0 + evasion * 0.16,
        orbitSpeed: 0.5,
      };
    }
    case 'controller': {
      const idealDistance = clamp(safeWeaponRange * 0.58, 340, 430);
      return {
        role,
        idealDistance,
        minDistance: idealDistance - 115,
        maxDistance: idealDistance + 145,
        advanceSpeed: 0.82,
        retreatSpeed: 0.94,
        orbitSpeed: 0.54,
      };
    }
    case 'summoner':
      return {
        role,
        idealDistance: 350,
        minDistance: 250,
        maxDistance: 500,
        advanceSpeed: 0.78,
        retreatSpeed: 0.9 + evasion * 0.12,
        orbitSpeed: 0.52,
      };
    case 'tank':
      return {
        role,
        idealDistance: 190,
        minDistance: 105,
        maxDistance: 310,
        advanceSpeed: 0.92 + aggression * 0.12,
        retreatSpeed: 0.62,
        orbitSpeed: 0.42,
      };
    case 'flanker':
      return {
        role,
        idealDistance: 230,
        minDistance: 145,
        maxDistance: 345,
        advanceSpeed: 1.02 + aggression * 0.08,
        retreatSpeed: 0.82 + evasion * 0.16,
        orbitSpeed: 0.74,
      };
    default: {
      const idealDistance = clamp(safeWeaponRange * 0.55 + evasion * 25 - aggression * 18, 280, 390);
      return {
        role,
        idealDistance,
        minDistance: idealDistance - 115,
        maxDistance: idealDistance + 130,
        advanceSpeed: 0.86 + aggression * 0.12,
        retreatSpeed: 0.9 + evasion * 0.18,
        orbitSpeed: 0.56 + evasion * 0.16,
      };
    }
  }
}

export function resolveTacticalDistanceDirective({
  unit,
  distance,
  hasLineOfSight,
  weaponRange,
}: TacticalDistanceInput): TacticalDistanceDirective {
  const profile = resolveTacticalDistanceProfile(unit, weaponRange);
  const safeDistance = Number.isFinite(distance) ? distance : profile.idealDistance;

  if (safeDistance < profile.minDistance) {
    return {
      ...profile,
      posture: 'retreat',
      angleOffset: Math.PI,
      speedMultiplier: profile.retreatSpeed,
    };
  }

  if (!hasLineOfSight || safeDistance > profile.maxDistance) {
    return {
      ...profile,
      posture: 'advance',
      angleOffset: !hasLineOfSight ? 0.28 : 0,
      speedMultiplier: profile.advanceSpeed,
    };
  }

  return {
    ...profile,
    posture: 'orbit',
    angleOffset: Math.PI / 2,
    speedMultiplier: profile.orbitSpeed,
  };
}
