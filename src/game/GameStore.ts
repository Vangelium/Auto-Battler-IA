import { create } from 'zustand';
import { RobotState, EnemyInstance, RobotConfig, SpeciesBlueprint, OrganismInstance } from '../types';


interface GameStore {
  robots: RobotState[]; // In-Arena / Current Batch
  enemies: RobotState[];
  
  // -- INSTANCE SYSTEM --
  speciesBlueprints: SpeciesBlueprint[];
  organismInstances: OrganismInstance[];
  activeSquadIds: string[]; // IDs of OrganismInstance
  
  dataShards: number;
  wave: number;
  
  setRobots: (robots: RobotState[]) => void;
  updateRobot: (id: string, updates: Partial<RobotState>) => void;
  
  // -- INSTANCE ACTIONS --
  addInstance: (instance: OrganismInstance) => void;
  updateInstance: (id: string, updates: Partial<OrganismInstance>) => void;
  setSquad: (ids: string[]) => void;
  
  setEnemies: (enemies: RobotState[]) => void;
  addEnemy: (enemy: EnemyInstance) => void;
  removeEnemy: (id: string) => void;
  setEnemiesState: (state: 'PATROL' | 'HUNT') => void;
  
  grantFragments: (amount: number, reason: string) => void;
  setWave: (wave: number) => void;
  setShards: (shards: number) => void;
}

export const useGameStore = create<GameStore>((set) => ({
  robots: [],
  enemies: [],
  speciesBlueprints: [],
  organismInstances: [],
  activeSquadIds: [],
  dataShards: 0,
  wave: 1,

  setRobots: (robots) => set({ robots }),
  updateRobot: (id, updates) => set((state) => ({
    robots: state.robots.map((r) => (r.id === id ? { ...r, ...updates } : r))
  })),

  addInstance: (instance) => set((state) => ({ organismInstances: [...state.organismInstances, instance] })),
  updateInstance: (id, updates) => set((state) => ({
    organismInstances: state.organismInstances.map((i) => (i.id === id ? { ...i, ...updates } : i))
  })),
  setSquad: (ids) => set({ activeSquadIds: ids }),

  setEnemies: (enemies) => set({ enemies }),
  addEnemy: (enemy) => set((state) => {
    const newEnemy: RobotState = {
      ...enemy,
      classId: enemy.type,
      name: `Drone ${enemy.type}`,
      angle: Math.PI,
      currentHealth: enemy.hp,
      currentCooldown: 0,
      state: 'ACTIVE',
      color: '#ef4444',
      aggressiveness: 0.8,
      evasion: 0.2,
      radius: 6 + (enemy.isBoss ? 10 : 0),
      team: 'enemy',
      damage: 5 * (enemy.isBoss ? 4 : 1),
      cooldown: 60,
      health: enemy.hp,
      speed: enemy.speed,
      x: enemy.position.x,
      y: enemy.position.y,
      organs: [], energy: 100, maxEnergy: 100, resonanceLevel: 1, recentActions: [], currentActionWindow: 0,
      lastKillsInWindow: 0, lastDamageDealtInWindow: 0, lastDamageTakenInWindow: 0, lastKnockbackDealtInWindow: 0,
      morale: 1.0, trauma: 0, resonantCohesion: 1.0, socialMemory: {}, hiveCompatibility: 1.0,
      behaviors: []
    } as any; // Need to fix type compatibility later, but focusing on structure first
    return { enemies: [...state.enemies, newEnemy] };
  }),
  removeEnemy: (id) => set((state) => ({
    enemies: state.enemies.filter((e) => e.id !== id)
  })),
  setEnemiesState: (targetState) => set((state) => ({
    enemies: state.enemies.map(e => ({ ...e, currentTargetId: targetState === 'PATROL' ? undefined : e.currentTargetId }))
  })),

  grantFragments: (amount, reason) => {
    set((state) => ({ dataShards: state.dataShards + amount }));
    window.dispatchEvent(new CustomEvent('reward-gained', { detail: { amount, reason } }));
  },
  setWave: (wave) => set({ wave }),
  setShards: (shards) => set({ dataShards: shards })
}));
