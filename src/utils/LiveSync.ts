import { RobotState } from '../types';

export function applyLiveConfig(robot: RobotState, latestConfig: any) {
  if (!latestConfig) return;

  // 1. Actualizar Stats Pasivos (HP, Velocidad, Daño) - Mantener proporción de vida actual
  if (latestConfig.health !== robot.health) {
    const healthPercent = robot.currentHealth / robot.health;
    robot.health = latestConfig.health;
    robot.currentHealth = robot.health * healthPercent;
  }
  
  robot.speed = latestConfig.speed || robot.speed;
  robot.damage = latestConfig.damage || robot.damage;

  // 2. Detectar cambio de lógica o chips para recargar el cerebro
  // Nota: Esto asume que el cerebro tiene un método load/refresh
  if (JSON.stringify(latestConfig.logicChains) !== JSON.stringify(robot.logicChains)) {
    robot.logicChains = latestConfig.logicChains;
    // La recarga del cerebro ocurrirá en el loop principal
    console.log(`[ROBOT ${robot.id}] ⚡ Reconfiguración aplicada`);
  }
}
