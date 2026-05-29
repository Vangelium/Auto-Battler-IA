import type { Particle, RobotState } from '../types';
import {
  getWeaponTarjet,
  resolveWeaponFrame,
  resolveWeaponTarjetIds,
} from './WeaponTarjetEngine';

export type MeleeStrikeReason =
  | 'no_melee'
  | 'same_team'
  | 'dead_target'
  | 'out_of_range'
  | 'cooldown'
  | 'active_burst';

export interface MeleeStrikeProfile {
  range: number;
  damageMultiplier: number;
  cooldownFrames: number;
  slashCount: number;
  color: string;
  accent: string;
}

export interface MeleeStrikeInput {
  attacker: RobotState;
  target: RobotState | null;
  particles: Particle[];
  baseDamage: number;
  now?: number;
}

export interface MeleeStrikeResult {
  struck: boolean;
  damage: number;
  cutCount?: number;
  reason?: MeleeStrikeReason;
}

export interface MeleeBurstTickInput {
  attacker: RobotState;
  target: RobotState | null;
  particles: Particle[];
  now?: number;
}

interface ActiveMeleeBurst {
  targetId: string;
  cutsRemaining: number;
  cutsTotal: number;
  cutIndex: number;
  damagePerCut: number;
  plannedDamage: number;
  appliedDamage: number;
  nextCutIn: number;
  cutDelayFrames: number;
  profile: MeleeStrikeProfile;
}

function isMeleeTarjet(id: string): boolean {
  return getWeaponTarjet(id)?.kind === 'melee';
}

function hasMeleeBehavior(unit: RobotState): boolean {
  return unit.behaviors?.some(behavior => behavior.type === 'MELEE' && behavior.intensity > 0) ?? false;
}

export function hasMeleeStrikeCapability(unit: RobotState): boolean {
  const frame = resolveWeaponFrame(unit);
  const frameIsMelee = frame?.tags?.includes('melee') ?? false;
  const tarjetIds = resolveWeaponTarjetIds(unit, frame);
  return (
    frameIsMelee ||
    unit.parts?.weapon === 'part_assassin_blade' ||
    tarjetIds.some(isMeleeTarjet) ||
    hasMeleeBehavior(unit)
  );
}

export function usesMeleeAsPrimaryWeapon(unit: RobotState): boolean {
  const frame = resolveWeaponFrame(unit);
  const frameIsMelee = frame?.tags?.includes('melee') ?? false;
  const tarjetIds = resolveWeaponTarjetIds(unit, frame);
  return (
    frameIsMelee ||
    unit.parts?.weapon === 'part_assassin_blade' ||
    tarjetIds.some(isMeleeTarjet)
  );
}

function resolveMeleeIntensity(unit: RobotState): number {
  const behaviorIntensity = unit.behaviors
    ?.filter(behavior => behavior.type === 'MELEE')
    .reduce((max, behavior) => Math.max(max, behavior.intensity), 0) ?? 0;
  return Math.max(0.75, Math.min(1.4, behaviorIntensity || (unit.parts?.weapon === 'part_assassin_blade' ? 1.05 : 0.85)));
}

export function resolveMeleeStrikeProfile(unit: RobotState): MeleeStrikeProfile | null {
  if (!hasMeleeStrikeCapability(unit)) return null;

  const frame = resolveWeaponFrame(unit);
  const tarjetIds = resolveWeaponTarjetIds(unit, frame);
  const meleeTarjetCount = Math.max(1, tarjetIds.filter(isMeleeTarjet).length);
  const intensity = resolveMeleeIntensity(unit);
  const radius = Math.max(4, unit.radius || 7);

  return {
    range: radius * 2.2 + 46 + meleeTarjetCount * 8 + intensity * 8,
    damageMultiplier: 0.58 + intensity * 0.22 + (meleeTarjetCount - 1) * 0.08,
    cooldownFrames: Math.max(12, Math.round((unit.cooldown || 60) * 0.28)),
    slashCount: Math.max(3, Math.min(5, 1 + meleeTarjetCount + Math.round(intensity))),
    color: '#ef4444',
    accent: '#fee2e2',
  };
}

export function tickMeleeStrikeCooldown(unit: RobotState, frames = 1): void {
  const view = unit as any;
  const cooldown = view.__meleeStrikeCooldown || 0;
  if (cooldown > 0) {
    view.__meleeStrikeCooldown = Math.max(0, cooldown - Math.max(1, frames));
  }
}

function getActiveMeleeBurst(unit: RobotState): ActiveMeleeBurst | null {
  return ((unit as any).__meleeBurst || null) as ActiveMeleeBurst | null;
}

function clearActiveMeleeBurst(unit: RobotState): void {
  delete (unit as any).__meleeBurst;
}

export function hasActiveMeleeBurst(unit: RobotState): boolean {
  return Boolean(getActiveMeleeBurst(unit));
}

export function getActiveMeleeBurstTargetId(unit: RobotState): string | null {
  return getActiveMeleeBurst(unit)?.targetId ?? null;
}

function spawnSlashParticle(
  attacker: RobotState,
  target: RobotState,
  particles: Particle[],
  burst: ActiveMeleeBurst,
  now: number,
): void {
  const profile = burst.profile;
  const angleToTarget = Math.atan2(target.y - attacker.y, target.x - attacker.x);
  const targetRadius = Math.max(8, target.radius || 8);
  const slashLength = targetRadius * 3.1;
  const phase = Number.isFinite(now) ? now * 0.002 : 0;
  const normalized = burst.cutsTotal <= 1 ? 0 : burst.cutIndex / (burst.cutsTotal - 1);
  const slashAngle = angleToTarget + Math.PI / 2 + (burst.cutIndex % 2 === 0 ? 0.82 : -0.82) + normalized * 0.42;
  const offset = (normalized - 0.5) * targetRadius * 0.86;
  const ox = Math.cos(angleToTarget) * offset + Math.cos(phase + burst.cutIndex) * targetRadius * 0.08;
  const oy = Math.sin(angleToTarget) * offset + Math.sin(phase + burst.cutIndex) * targetRadius * 0.08;
  const cx = target.x + ox;
  const cy = target.y + oy;
  const half = slashLength * (0.38 + normalized * 0.08);

  particles.push({
    x: cx - Math.cos(slashAngle) * half,
    y: cy - Math.sin(slashAngle) * half,
    endX: cx + Math.cos(slashAngle) * half,
    endY: cy + Math.sin(slashAngle) * half,
    vx: 0,
    vy: 0,
    life: 0.92 - normalized * 0.06,
    decay: 0.064,
    color: burst.cutIndex % 2 === 0 ? profile.accent : profile.color,
    size: 2.4,
    lineWidth: 2.2 + normalized * 0.7,
    kind: 'beam',
  });

  particles.push({
    x: target.x,
    y: target.y,
    vx: 0,
    vy: 0,
    life: 0.42,
    decay: 0.07,
    color: profile.color,
    size: targetRadius * 0.62,
    maxSize: targetRadius * 1.8,
    lineWidth: 1.5,
    kind: 'hex',
    sides: 3,
    rotation: slashAngle,
  });
}

export function tickMeleeBurstDamage({
  attacker,
  target,
  particles,
  now = 0,
}: MeleeBurstTickInput): MeleeStrikeResult {
  const burst = getActiveMeleeBurst(attacker);
  if (!burst) return { struck: false, damage: 0, reason: 'active_burst' };
  if (!target || target.currentHealth <= 0) {
    clearActiveMeleeBurst(attacker);
    return { struck: false, damage: 0, reason: 'dead_target' };
  }
  if (attacker.team && target.team && attacker.team === target.team) {
    clearActiveMeleeBurst(attacker);
    return { struck: false, damage: 0, reason: 'same_team' };
  }

  if (burst.nextCutIn > 0) {
    burst.nextCutIn -= 1;
    return { struck: false, damage: 0, reason: 'cooldown' };
  }

  const distance = Math.hypot(target.x - attacker.x, target.y - attacker.y);
  const reach = burst.profile.range + Math.max(0, target.radius || 0) + 14;
  if (distance > reach) {
    clearActiveMeleeBurst(attacker);
    return { struck: false, damage: 0, reason: 'out_of_range' };
  }

  const remainingDamage = Math.max(0, burst.plannedDamage - burst.appliedDamage);
  const cutDamage = burst.cutsRemaining <= 1
    ? remainingDamage
    : Math.min(remainingDamage, burst.damagePerCut);
  const healthBeforeCut = target.currentHealth;
  target.currentHealth = Number(Math.max(0, target.currentHealth - cutDamage).toFixed(2));
  const damage = Number((healthBeforeCut - target.currentHealth).toFixed(2));

  if (damage <= 0) {
    clearActiveMeleeBurst(attacker);
    return { struck: false, damage: 0, reason: 'dead_target' };
  }

  burst.appliedDamage = Number((burst.appliedDamage + damage).toFixed(2));
  burst.cutsRemaining -= 1;
  burst.cutIndex += 1;
  burst.nextCutIn = burst.cutDelayFrames;

  target.damageFlashTimer = Math.max(target.damageFlashTimer || 0, 18);
  target.lastDamageTakenInWindow = Number(((target.lastDamageTakenInWindow || 0) + damage).toFixed(2));
  attacker.lastDamageDealtInWindow = Number(((attacker.lastDamageDealtInWindow || 0) + damage).toFixed(2));
  (attacker as any).__meleeStrikeTimer = 9;
  (attacker as any).__meleeStrikeAngle = Math.atan2(target.y - attacker.y, target.x - attacker.x);

  spawnSlashParticle(attacker, target, particles, burst, now);

  if (burst.cutsRemaining <= 0 || target.currentHealth <= 0) {
    clearActiveMeleeBurst(attacker);
  }

  return { struck: true, damage, cutCount: 1 };
}

export function tryApplyMeleeStrike({
  attacker,
  target,
  baseDamage,
}: MeleeStrikeInput): MeleeStrikeResult {
  const profile = resolveMeleeStrikeProfile(attacker);
  if (!profile) return { struck: false, damage: 0, reason: 'no_melee' };
  if (!target || target.currentHealth <= 0) return { struck: false, damage: 0, reason: 'dead_target' };
  if (attacker.team && target.team && attacker.team === target.team) {
    return { struck: false, damage: 0, reason: 'same_team' };
  }

  const view = attacker as any;
  if ((view.__meleeStrikeCooldown || 0) > 0) {
    return { struck: false, damage: 0, reason: 'cooldown' };
  }
  if (hasActiveMeleeBurst(attacker)) {
    return { struck: false, damage: 0, reason: 'active_burst' };
  }

  const distance = Math.hypot(target.x - attacker.x, target.y - attacker.y);
  const reach = profile.range + Math.max(0, target.radius || 0);
  if (distance > reach) return { struck: false, damage: 0, reason: 'out_of_range' };

  const plannedDamage = Number(Math.max(3, baseDamage * profile.damageMultiplier).toFixed(2));
  const cutCount = profile.slashCount;
  const damagePerCut = Number((plannedDamage / cutCount).toFixed(2));

  view.__meleeBurst = {
    targetId: target.id,
    cutsRemaining: cutCount,
    cutsTotal: cutCount,
    cutIndex: 0,
    damagePerCut,
    plannedDamage,
    appliedDamage: 0,
    nextCutIn: 0,
    cutDelayFrames: 4,
    profile,
  } satisfies ActiveMeleeBurst;
  view.__meleeStrikeCooldown = profile.cooldownFrames;
  view.__meleeStrikeTimer = 8;
  view.__meleeStrikeAngle = Math.atan2(target.y - attacker.y, target.x - attacker.x);

  return { struck: true, damage: 0, cutCount };
}
