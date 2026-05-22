import { RobotState, StatBreakdown, StatFactor } from '../types';

export const getDamageBreakdown = (robot: RobotState): StatBreakdown => {
  const factors: StatFactor[] = [
    { name: 'Base', value: robot.damage, type: 'base' }
  ];

  const mood = robot.currentMood || 0;
  if (mood !== 0) {
    factors.push({ name: 'Estado Anímico', value: mood * 2, type: mood > 0 ? 'bonus' : 'penalty' });
  }

  const resonance = robot.resonanceScore || 0;
  if (resonance !== 0) {
    factors.push({ name: 'Resonancia Colectiva', value: resonance * 1.5, type: 'bonus' });
  }

  const prestigeBonus = (robot.prestigeLevel || 0) * 1.2;
  if (prestigeBonus > 0) {
    factors.push({ name: 'Prestigio', value: prestigeBonus, type: 'bonus' });
  }

  const trauma = robot.trauma || 0;
  if (trauma > 0) {
    factors.push({ name: 'Sobrecarga de Estrés', value: Math.min(2.5, trauma * 0.25), type: 'bonus' });
  }

  const total = Math.max(1, factors.reduce((acc, f) => acc + f.value, 0));
  return { base: robot.damage, total, factors };
};

export const getSpeedBreakdown = (robot: RobotState): StatBreakdown => {
  const factors: StatFactor[] = [
    { name: 'Base', value: robot.speed, type: 'base' }
  ];

  const mood = robot.currentMood || 0;
  if (mood < -0.5) {
    factors.push({ name: 'Adrenalina pánico', value: robot.speed * 0.3, type: 'bonus' });
  }

  const prestigeBonus = (robot.prestigeLevel || 0) * 0.1;
  if (prestigeBonus > 0) {
    factors.push({ name: 'Prestigio', value: prestigeBonus, type: 'bonus' });
  }

  const entropy = robot.currentEntropy || 0;
  if (entropy > 0.5) {
    factors.push({ name: 'Inestabilidad Entrópica', value: -robot.speed * 0.2, type: 'penalty' });
  }

  const total = Math.max(0.5, factors.reduce((acc, f) => acc + f.value, 0));
  return { base: robot.speed, total, factors };
};

export const getHealthBreakdown = (robot: RobotState): StatBreakdown => {
  const factors: StatFactor[] = [
    { name: 'Chasis', value: robot.health, type: 'base' }
  ];

  const prestigeBonus = (robot.prestigeLevel || 0) * 10;
  if (prestigeBonus > 0) {
    factors.push({ name: 'Refuerzo de Prestigio', value: prestigeBonus, type: 'bonus' });
  }

  const total = factors.reduce((acc, f) => acc + f.value, 0);
  return { base: robot.health, total, factors };
};

export const getEffectiveDamage = (robot: RobotState) => getDamageBreakdown(robot).total;
export const getEffectiveSpeed = (robot: RobotState) => getSpeedBreakdown(robot).total;
export const getEffectiveHealthMax = (robot: RobotState) => getHealthBreakdown(robot).total;
