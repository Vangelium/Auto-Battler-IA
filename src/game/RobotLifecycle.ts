import { RobotState, RobotStateEnum } from '../types';
import { WaveManager } from './WaveManager';

export function findSafeSpawnLocation(canvasWidth: number, canvasHeight: number) {
  // Posición segura: parte inferior para jugadores, parte superior para enemigos si fuera necesario
  return {
    x: canvasWidth * 0.2 + Math.random() * (canvasWidth * 0.6),
    y: canvasHeight * 0.7 + Math.random() * (canvasHeight * 0.2)
  };
}

function addHistoryEvent(robot: RobotState, log: string) {
  if (!robot.history) robot.history = [];
  const time = new Date().toLocaleTimeString('es-ES', { hour12: false, hour: '2-digit', minute: '2-digit', second: '2-digit' });
  robot.history.push({ time, log });
  // Limit history length to 20
  if (robot.history.length > 20) robot.history.shift();
}

export function handleRobotDeath(robot: RobotState, waveManager: WaveManager, onReward?: (amount: number) => void): void {
  if (robot.state === 'RESPAWNING') return;
  
  robot.state = 'RESPAWNING';
  robot.respawnTimer = 3.0 + Math.min(2.0, waveManager.getWave() * 0.1);
  robot.currentHealth = 0;
  
  // Stress memory accumulation.
  robot.trauma = (robot.trauma || 0) + 1;
  robot.morale = Math.max(0, (robot.morale || 0) - 0.2); // Losing a bot hurts morale

  // Recompensa parcial por supervivencia
  if (onReward) {
      const reward = Math.floor(robot.health * 0.05); 
      onReward(reward);
  }
  
  addHistoryEvent(robot, `DESTRUCCIÓN CRÍTICA EN OLEADA ${waveManager.getWave()}`);
}

export function notifyRelationalTrauma(dyingRobot: RobotState, allRobots: RobotState[]) {
  allRobots.forEach(other => {
    if (other.id === dyingRobot.id || other.team !== dyingRobot.team || other.state !== 'ACTIVE') return;

    const bond = other.socialMemory?.[dyingRobot.id];
    if (bond && bond.trust > 0.1) {
       // Unit was bonded to this unit!
       const traumaImpact = bond.trust * 2;
       other.trauma = (other.trauma || 0) + traumaImpact;
       other.morale = Math.max(0, (other.morale || 0) - (bond.trust * 0.4));
       other.tacticalEntropy = (other.tacticalEntropy || 0) + (bond.trust * 0.3);
       
       // Instant despair reaction potential
       if (other.morale < 0.2) {
         other.currentMood = -0.8; // Pánico masivo por pérdida de socio
         addHistoryEvent(other, `COLAPSO EMOCIONAL POR PÉRDIDA DE ${dyingRobot.name}`);
       } else {
         addHistoryEvent(other, `TRAUMA REGISTRADO: DESTRUCCIÓN DE ${dyingRobot.name}`);
       }
    }
  });
}

export function updateRespawn(robot: RobotState, dt: number, canvasWidth: number, canvasHeight: number): void {
  if (robot.state !== 'RESPAWNING') return;

  if (robot.respawnTimer !== undefined && robot.respawnTimer > 0) {
      robot.respawnTimer -= dt;
      if (robot.respawnTimer <= 0) {
          robot.state = 'ACTIVE';
          robot.currentHealth = robot.health;
          
          const pos = findSafeSpawnLocation(canvasWidth, canvasHeight);
          robot.x = pos.x;
          robot.y = pos.y;
      }
  }
}

export function processCognitiveRecovery(robots: RobotState[], onLog?: (msg: string, type: 'info' | 'learning' | 'combat') => void, addFloatingText?: (x: number, y: number, text: string, color: string) => void) {
  robots.forEach(robot => {
    if (robot.team !== 'player' || robot.state !== 'ACTIVE') return;

    if ((robot.trauma || 0) > 0) {
      // Metabolize stress memory into adaptation.
      const processedTrauma = Math.min(2.0, (robot.trauma || 0) * 0.4); 
      robot.trauma! -= processedTrauma;
      
      let adaptationMsg = '';
      
      // Convert to tactical adaptation based on their cognitive signature and stats
      if (robot.cognitiveSignature === 'GLITCHED' || (robot.trauma || 0) > 3) {
        // High stress becomes an evasive overload instead of a failure state.
        robot.evasion = Math.min(2.0, robot.evasion + 0.2);
        robot.aggressiveness = Math.min(2.0, robot.aggressiveness + 0.05);
        robot.cognitiveSignature = 'PATROL';
        adaptationMsg = 'Estrés -> Sobrecarga evasiva';
        if (onLog) onLog(`[Evolución] ${robot.name} convierte el estrés en lectura evasiva y control de señuelos.`, 'learning');
      } else if (robot.cognitiveSignature === 'BERSERK' || (robot.frustration || 0) > 50) {
        // Frustration -> Agression
        robot.aggressiveness = Math.min(2.0, robot.aggressiveness + 0.2);
        robot.cognitiveSignature = 'BERSERK';
        adaptationMsg = 'Rabia adaptada -> Agresión +';
        if (onLog) onLog(`[Evolución] ${robot.name} canaliza la frustración en letalidad.`, 'learning');
      } else if (robot.cognitiveSignature === 'SWARM' || robot.socialMemory && Object.keys(robot.socialMemory).length > 0) {
        // Lost allies or deep in swarm -> Cohesion
        robot.resonanceLevel = (robot.resonanceLevel || 0) + 1;
        robot.hiveCompatibility = Math.min(1.0, (robot.hiveCompatibility || 0) + 0.2);
        robot.cognitiveSignature = 'COLLECTIVE';
        adaptationMsg = 'Pérdida social -> Vínculo +';
        if (onLog) onLog(`[Evolución] ${robot.name} forja vínculos de supervivencia por temor a la soledad.`, 'info');
      } else {
        // Default physical resilience
        robot.morale = Math.min(1.0, (robot.morale || 0) + 0.3);
        robot.health = Math.floor(robot.health * 1.05); // Resiliencia celular
        robot.cognitiveSignature = 'HUNT';
        adaptationMsg = 'Estrés -> Blindaje Denso';
        if (onLog) onLog(`[Evolución] ${robot.name} metaboliza el estrés en engrosamiento del blindaje.`, 'info');
      }

      addHistoryEvent(robot, `ADAPTACIÓN: ${adaptationMsg.toUpperCase()}`);

      // Cool off glitchy/berserk emotional states
      robot.currentEntropy = Math.max(0, (robot.currentEntropy || 0) - 0.3);
      robot.frustration = Math.max(0, (robot.frustration || 0) - 40);
      robot.currentMood = Math.min(1, Math.max(-1, (robot.currentMood || 0) + 0.3));

      if (addFloatingText && adaptationMsg) {
        addFloatingText(robot.x, robot.y - 20, adaptationMsg, '#10b981'); // Emerald
      }

    } else {
      // Normal rest / Peace
      if ((robot.morale || 0) < 1.0) {
         robot.morale = Math.min(1.0, (robot.morale || 0) + 0.2);
         if (addFloatingText) addFloatingText(robot.x, robot.y - 15, 'Sistema Estabilizado', '#3b82f6');
      }
    }
  });

  // Phase 2: Herencia Cultural / Transmisión de Rasgos Sistémicos
  const playerBots = robots.filter(r => r.team === 'player' && r.state === 'ACTIVE' && r.currentHealth > 0);
  
  const mentors = playerBots.filter(r => 
      (r.morale || 0) >= 0.8 || 
      (r.hiveCompatibility || 0) >= 0.8 || 
      (r.aggressiveness || 0) >= 1.5 || 
      (r.evasion || 0) >= 1.5
  );

  if (mentors.length > 0 && playerBots.length > 1) {
      playerBots.forEach(pupil => {
          // El estrés ya no bloquea el aprendizaje; lo vuelve más lento y selectivo.
          const stressLearningFactor = (pupil.trauma || 0) > 1.5 ? 0.5 : 1;
          
          const mentor = mentors.find(m => m.id !== pupil.id && (m.classId === pupil.classId || (m.hiveCompatibility || 0) > 0.6));
          if (mentor) {
              let learned = false;
              if (mentor.evasion > pupil.evasion + 0.2) {
                  pupil.evasion += 0.05 * stressLearningFactor;
                  learned = true;
              }
              if (mentor.aggressiveness > pupil.aggressiveness + 0.2) {
                  pupil.aggressiveness += 0.05 * stressLearningFactor;
                  learned = true;
              }
              if ((mentor.hiveCompatibility || 0) > (pupil.hiveCompatibility || 0) + 0.2) {
                  pupil.hiveCompatibility = (pupil.hiveCompatibility || 0) + (0.1 * stressLearningFactor);
                  learned = true;
              }
              
              if (learned) {
                  if (addFloatingText) addFloatingText(pupil.x, pupil.y + 15, 'HERENCIA CULTURAL', '#a855f7');
                  if (onLog && Math.random() < 0.4) {
                      onLog(`[Herencia] ${pupil.name} asimila rutinas conductuales de veterano (${mentor.name}).`, 'learning');
                  }
                  addHistoryEvent(pupil, `HERENCIA CONDUCTUAL DE ${mentor.name}`);
              }
          }
      });
  }
}
