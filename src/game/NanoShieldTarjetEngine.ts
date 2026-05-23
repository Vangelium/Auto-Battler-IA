import type { RobotConfig, RobotState } from '../types';
import { resolveWeaponFrame, resolveWeaponTarjetIds } from './WeaponTarjetEngine';

export const NANO_SHIELD_TARJET_ID = 'tarjet_nanoshield_pulse';

export interface NanoShieldAbsorbResult {
  absorbedDamage: number;
  remainingDamage: number;
  broken: boolean;
}

export function hasNanoShieldTarjet(config: Pick<RobotConfig, 'parts' | 'weaponFrame' | 'weaponTarjets'>): boolean {
  const frame = resolveWeaponFrame(config);
  return resolveWeaponTarjetIds(config, frame).includes(NANO_SHIELD_TARJET_ID);
}

export function activateNanoShieldFromShot(robot: RobotState): boolean {
  if (!hasNanoShieldTarjet(robot)) return false;
  if (((robot as any).nanoShieldCooldown || 0) > 0) return false;

  const shieldHp = Math.max(10, Math.min(34, robot.radius * 0.9 + robot.damage * 0.26));
  (robot as any).nanoShieldActive = true;
  (robot as any).nanoShieldHp = Math.max((robot as any).nanoShieldHp || 0, shieldHp);
  (robot as any).nanoShieldMaxHp = Math.max((robot as any).nanoShieldMaxHp || 0, shieldHp);
  (robot as any).nanoShieldTimer = Math.max((robot as any).nanoShieldTimer || 0, 92);
  (robot as any).nanoShieldCooldown = 76;
  return true;
}

export function tickNanoShieldTarjet(robot: RobotState): void {
  if (((robot as any).nanoShieldCooldown || 0) > 0) {
    (robot as any).nanoShieldCooldown -= 1;
  }

  if (!((robot as any).nanoShieldActive)) return;

  (robot as any).nanoShieldTimer = Math.max(0, ((robot as any).nanoShieldTimer || 0) - 1);
  if (((robot as any).nanoShieldTimer || 0) <= 0 || ((robot as any).nanoShieldHp || 0) <= 0) {
    (robot as any).nanoShieldActive = false;
    (robot as any).nanoShieldHp = 0;
  }
}

export function absorbWithNanoShieldTarjet(target: RobotState, incomingDamage: number): NanoShieldAbsorbResult {
  if (!((target as any).nanoShieldActive) || ((target as any).nanoShieldHp || 0) <= 0) {
    return {
      absorbedDamage: 0,
      remainingDamage: incomingDamage,
      broken: false,
    };
  }

  const shieldHp = (target as any).nanoShieldHp || 0;
  const absorbedDamage = Math.min(incomingDamage, shieldHp);
  (target as any).nanoShieldHp = Math.max(0, shieldHp - absorbedDamage);

  const broken = ((target as any).nanoShieldHp || 0) <= 0;
  if (broken) {
    (target as any).nanoShieldActive = false;
  }

  return {
    absorbedDamage,
    remainingDamage: Math.max(0, incomingDamage - absorbedDamage),
    broken,
  };
}
