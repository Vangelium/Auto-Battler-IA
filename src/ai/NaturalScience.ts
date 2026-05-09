import { RobotState, SyntheticOrgan, SummonState } from '../types';

export const ORGAN_LIBRARY: SyntheticOrgan[] = [
  {
    id: 'neural_hive_node',
    name: 'Nodo de Colmena Neural',
    type: 'CORE',
    description: 'Permite sincronización táctica y coordinación de enjambre.',
    grantedAbilities: ['bio_resonance']
  },
  {
    id: 'plasma_injector',
    name: 'Inyector de Plasma',
    type: 'METABOLIC',
    description: 'Aumenta el daño basal al costo de mayor generación de entropía.',
    bonusStats: { damage: 10, currentEntropy: 0.1 } as any
  },
  {
    id: 'chitin_plating',
    name: 'Placas Quitinosas',
    type: 'ACTUATOR',
    description: 'Estructura defensiva biológica que absorbe impactos físicos.',
    bonusStats: { defense: 15 } as any
  },
  {
    id: 'sensory_stalks',
    name: 'Tallos Sensoriales',
    type: 'SENSORY',
    description: 'Mejora drásticamente el rango visual y la detección de enemigos.',
    bonusStats: { viewRange: 100 } as any
  },
  {
    id: 'spore_generator',
    name: 'Generador de Esporas',
    type: 'METABOLIC',
    description: 'Crea una nube defensiva cada vez que la unidad es golpeada.',
    grantedAbilities: ['spawn_progeny']
  }
];

export class NaturalScience {
  static evolve(robot: RobotState, organ: SyntheticOrgan) {
    if (robot.organs.length >= 4) return; // Limit to 4 organs
    robot.organs.push(organ);
    if (organ.bonusStats) {
      Object.keys(organ.bonusStats).forEach(key => {
        const val = (organ.bonusStats as any)[key];
        if (typeof val === 'number') {
          (robot as any)[key] = ((robot as any)[key] || 0) + val;
        }
      });
    }
  }

  static createProgeny(parent: RobotState): SummonState {
    return {
      parentId: parent.id,
      lifespan: 600, // 10 seconds
      x: parent.x + (Math.random() - 0.5) * 40,
      y: parent.y + (Math.random() - 0.5) * 40,
      currentHealth: 30,
      health: 30,
      damage: parent.damage * 0.4,
      speed: parent.speed * 1.2,
      color: parent.color,
      isSummon: true,
      organs: [],
      energy: 0,
      maxEnergy: 0,
      resonanceLevel: 0,
      recentActions: [],
      currentActionWindow: 0,
      lastKillsInWindow: 0,
      lastDamageDealtInWindow: 0,
      lastDamageTakenInWindow: 0,
      lastKnockbackDealtInWindow: 0,
      state: 'ACTIVE'
    } as any;
  }

  static performFusion(robotA: RobotState, robotB: RobotState): RobotState {
    const fusionId = `fusion_${Date.now()}`;
    const name = `Singularidad ${robotA.name.split(' ')[0]}-${robotB.name.split(' ')[0]}`;
    
    return {
      ...robotA,
      id: fusionId,
      name,
      mergedFrom: [robotA.id, robotB.id],
      health: robotA.health + robotB.health,
      currentHealth: robotA.currentHealth + robotB.currentHealth,
      damage: (robotA.damage + robotB.damage) * 0.8,
      speed: (robotA.speed + robotB.speed) * 0.6,
      viewRange: Math.max(robotA.viewRange || 0, robotB.viewRange || 0) * 1.2,
      organs: [...robotA.organs, ...robotB.organs].slice(0, 6), // Fusions can have more organs
      resonanceLevel: 1.0,
      energy: (robotA.energy || 0) + (robotB.energy || 0),
      color: "#ffffff", // Pure light
    } as any;
  }

  static getRandomOrgan(): SyntheticOrgan {
    return ORGAN_LIBRARY[Math.floor(Math.random() * ORGAN_LIBRARY.length)];
  }
}
