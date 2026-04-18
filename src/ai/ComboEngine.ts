import { RobotState, Projectile } from '../types';

export interface ComboDecision {
  comboId: string;
  steps: string[];
  powerWindow: number;
  priorityBoost: number;
}

export function evaluateCombos(
  robot: RobotState,
  enemies: RobotState[],
  projectiles: Projectile[],
  dt: number
): ComboDecision | null {
  // Solo la IA puede evaluar combos si tiene habilidades equipadas
  if (!robot.robotAbilities || robot.robotAbilities.length === 0) {
    return null;
  }

  const hasAbility = (id: string) => robot.robotAbilities!.includes(id);
  const now = Date.now();
  const hpPercent = robot.currentHealth / robot.health;
  const ovrPercent = (robot.overload || 0) / 100;
  
  // Distancias a enemigos
  const enemyDistances = enemies.map(e => ({
    id: e.id,
    dist: Math.hypot(robot.x - e.x, robot.y - e.y)
  }));
  const closeEnemies = enemyDistances.filter(d => d.dist < 200);

  // 1. Vórtice Devastador (Gravity Well -> Kinetic Burst)
  if (hasAbility('gravity_well') && hasAbility('kinetic_burst')) {
    if (robot.lastSkillUsed === 'gravity_well') {
      const timeSince = now - (robot.skillTimestamp || 0);
      // Ventana de 1.5s para seguir con Kinetic Burst si hay enemigos cerca
      if (timeSince < 1500 && closeEnemies.length >= 2) {
        return {
          comboId: 'Vórtice Devastador',
          steps: ['gravity_well', 'kinetic_burst'], // step 1 será kinetic burst porque el lock lo avanza
          powerWindow: 60, // 1s
          priorityBoost: 1000
        };
      }
    }
  }

  // 2. Salto Depredador (Quantum Leap -> Ventana de poder pasiva)
  // Como step usamos la habilidad que queremos forzar o dejamos vacío si solo es powerWindow
  if (hasAbility('quantum_leap')) {
    if (robot.lastSkillUsed === 'quantum_leap') {
      const timeSince = now - (robot.skillTimestamp || 0);
      if (timeSince < 500) {
        return {
          comboId: 'Salto Depredador',
          steps: ['quantum_leap'], // Habilidad ya usada, solo para el feedback visual
          powerWindow: 120, // 2s de daño aumentado
          priorityBoost: 0 
        };
      }
    }
  }

  // 3. Barrera de Contraataque (Phase Barrier rota -> Contraataque fuerte)
  // Simularemos el trigger detectando si se usó la phase_barrier y ahora ya no está
  if (hasAbility('phase_barrier')) {
    if (robot.lastSkillUsed === 'phase_barrier' && !robot.isPhaseShielded) {
      const timeSince = now - (robot.skillTimestamp || 0);
      if (timeSince < 5000) { // Si se rompe o acaba en los últimos 5s
        // Encontramos la mejor habilidad ofensiva para contraatacar
        const offensiveSkill = hasAbility('kinetic_burst') ? 'kinetic_burst' : 
                               (hasAbility('vulcan_salvo') ? 'vulcan_salvo' : 'blaster'); 
        return {
          comboId: 'Barrera de Contraataque',
          steps: ['phase_barrier', offensiveSkill],
          powerWindow: 90, // 1.5s
          priorityBoost: 800
        };
      }
    }
  }

  // 4. Trampa Temporal (Temporal Shift para escapar + Ataque)
  if (hasAbility('temporal_shift')) {
    if (robot.lastSkillUsed === 'temporal_shift') {
      const timeSince = now - (robot.skillTimestamp || 0);
      if (timeSince < 1000 && closeEnemies.length > 0) {
        return {
          comboId: 'Trampa Temporal',
          steps: ['temporal_shift'],
          powerWindow: 90,
          priorityBoost: 500
        };
      }
    }
  }

  // 5. Clutch (Bajo de HP -> Sinergia con sobrecarga)
  if (hpPercent < 0.2 && ovrPercent > 0.3) {
    // Escapar rápido o defenderse si se tiene la habilidad
    const survivalSkill = hasAbility('quantum_leap') ? 'quantum_leap' : 
                         (hasAbility('stasis_shield') ? 'stasis_shield' : null);
    if (survivalSkill && robot.lastSkillUsed !== survivalSkill) {
      return {
        comboId: 'Clutch',
        steps: [survivalSkill],
        powerWindow: 120, // 2s de pulse rojo
        priorityBoost: 1000
      };
    } else {
        // También puede activar Clutch genérico sin forzar habilidad si no tiene
        return {
            comboId: 'Clutch',
            steps: [],
            powerWindow: 120,
            priorityBoost: 200
        };
    }
  }

  return null;
}
