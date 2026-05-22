export const COMBAT_MOVEMENT_SPEED_SCALE = 0.58;
export const COMBAT_DASH_SPEED_MULTIPLIER = 1.75;
export const CLIMB_JUMP_DISTANCE = 60;
export const HUSK_SPEED_FLOOR = 0.46;
export const HUSK_SPEED_SCALE = 0.75;
export const DRONE_SPEED_SCALE = 1.05;
export const SPLIT_FRAGMENT_SPEED_SCALE = 1.05;

export function getReadableCombatSpeed(speed: number): number {
  if (!Number.isFinite(speed) || speed <= 0) return 0;
  return speed * COMBAT_MOVEMENT_SPEED_SCALE;
}
