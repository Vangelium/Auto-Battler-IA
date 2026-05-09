import { RobotConfig } from './types';

export interface BiomeConfig {
  id: string;
  name: string;
  backgroundColor: string;
  gridPattern: 'nebula' | 'asteroid' | 'crystal' | 'void' | 'cyber';
  enemyModifiers: {
    hpMultiplier: number;
    speedMultiplier: number;
    spawnRateBonus: number;
  };
  visualEffects: string[];
  unlockWave: number;
}

export const BIOMES: BiomeConfig[] = [
  {
    id: 'nebula-prime',
    name: 'Nebulosa Prime',
    backgroundColor: '#0a0e27',
    gridPattern: 'nebula',
    enemyModifiers: { hpMultiplier: 1.0, speedMultiplier: 1.0, spawnRateBonus: 0 },
    visualEffects: ['stars-twinkle', 'nebula-glow'],
    unlockWave: 1,
  },
  {
    id: 'asteroid-belt',
    name: 'Cinturón de Asteroides',
    backgroundColor: '#1a1510',
    gridPattern: 'asteroid',
    enemyModifiers: { hpMultiplier: 1.3, speedMultiplier: 0.9, spawnRateBonus: 0.1 },
    visualEffects: ['debris-float', 'impact-sparks'],
    unlockWave: 4,
  },
  {
    id: 'crystal-core',
    name: 'Núcleo de Cristal',
    backgroundColor: '#0f1a2b',
    gridPattern: 'crystal',
    enemyModifiers: { hpMultiplier: 1.6, speedMultiplier: 1.2, spawnRateBonus: 0.2 },
    visualEffects: ['crystal-refract', 'pulse-rings'],
    unlockWave: 7,
  },
  {
    id: 'void-edge',
    name: 'Borde del Vacío',
    backgroundColor: '#000000',
    gridPattern: 'void',
    enemyModifiers: { hpMultiplier: 2.0, speedMultiplier: 1.5, spawnRateBonus: 0.4 },
    visualEffects: ['void-tear', 'gravity-warp'],
    unlockWave: 10,
  },
  {
    id: 'genesis-core',
    name: 'Génesis',
    backgroundColor: '#020617',
    gridPattern: 'cyber',
    enemyModifiers: { hpMultiplier: 3.5, speedMultiplier: 1.8, spawnRateBonus: 0.6 },
    visualEffects: ['matrix-rain', 'digital-glitch'],
    unlockWave: 100, // Desbloqueo inicial o por prestigio
  },
];

export function getBiomeForWave(wave: number): BiomeConfig {
  const unlocked = BIOMES.filter(b => b.unlockWave <= wave);
  return unlocked[unlocked.length - 1] || BIOMES[0];
}

export const PROTECTIONS = [
  { id: 'prot_light', name: 'Blindaje Ligero', health: 80, radius: 5, color: '#10b981', cost: 50, type: 'light' as const },
  { id: 'prot_med', name: 'Blindaje Estándar', health: 120, radius: 7, color: '#f59e0b', cost: 100, type: 'standard' as const },
  { id: 'prot_heavy', name: 'Blindaje Pesado', health: 200, radius: 9, color: '#3b82f6', cost: 200, type: 'heavy' as const },
  { id: 'part_chrono_core', name: 'Núcleo Cronos', health: 150, radius: 7, color: '#8b5cf6', cost: 400, type: 'standard' as const },
  { id: 'part_grav_projector', name: 'Proyector Gravitacional', health: 200, radius: 8, color: '#a855f7', cost: 500, type: 'heavy' as const },
  { id: 'part_phase_shield', name: 'Escudo de Fase Epico', health: 180, radius: 7, color: '#d946ef', cost: 600, type: 'standard' as const },
  { id: 'part_cloak_module', name: 'Módulo de Sigilo', health: 60, radius: 5, color: '#475569', cost: 350, type: 'light' as const },
  { id: 'part_nanobot_hive', name: 'Colmena de Nanobots', health: 100, radius: 6, color: '#ec4899', cost: 450, type: 'standard' as const },
];

export const WEAPONS = [
  { id: 'wpn_fast', name: 'Blaster Rápido', damage: 10, cooldown: 25, cost: 50, type: 'blaster' as const },
  { id: 'wpn_balanced', name: 'Cañón de Plasma', damage: 15, cooldown: 45, cost: 100, type: 'plasma' as const },
  { id: 'wpn_heavy', name: 'Rifle Gauss', damage: 25, cooldown: 80, cost: 200, type: 'gauss' as const },
  { id: 'part_kinetic_cannon', name: 'Cañón Cinético Absoluto', damage: 35, cooldown: 60, cost: 500, type: 'gauss' as const },
  { id: 'part_assassin_blade', name: 'Filo de Plasma', damage: 45, cooldown: 100, cost: 400, type: 'blaster' as const },
  { id: 'part_volatile_core', name: 'Núcleo Volátil', damage: 150, cooldown: 9999, cost: 300, type: 'plasma' as const },
];

export const MOVEMENTS = [
  { id: 'mov_treads', name: 'Orugas', speed: 0.36, cost: 50, type: 'tracks' as const },
  { id: 'mov_legs', name: 'Bípedo', speed: 0.6, cost: 100, type: 'bipedal' as const },
  { id: 'mov_thrusters', name: 'Propulsores', speed: 0.84, cost: 200, type: 'thrusters' as const },
  { id: 'part_quantum_thruster', name: 'Motor Cuántico', speed: 1.2, cost: 600, type: 'thrusters' as const },
  { id: 'part_spider_legs', name: 'Patas Arácnidas', speed: 0.75, cost: 350, type: 'bipedal' as const },
];

export const CHIPS: import('./types').ChipDefinition[] = [
  { 
    id: 'chip_energy_shield', 
    name: 'Núcleo de Iones', 
    description: '+20 HP Mínimo, Desbloquea: Escudo de Energía', 
    cost: 150, 
    color: '#0ea5e9', // sky-500
    statBonus: { health: 20 },
    unlocksModifier: 'energy_shield'
  },
  { 
    id: 'chip_emp', 
    name: 'Condensador EMP', 
    description: '+10 Daño, -10 CD Mínimo, Desbloquea: Pulso EMP', 
    cost: 200, 
    color: '#8b5cf6', // violet-500
    statBonus: { damage: 10, cooldown: -10 },
    unlocksModifier: 'emp'
  },
  { 
    id: 'chip_dash', 
    name: 'Propulsores de Evasión', 
    description: '+0.1 Velocidad, Desbloquea Acción: Dash Cinetico', 
    cost: 120, 
    color: '#f59e0b', // amber-500
    statBonus: { speed: 0.1 },
    unlocksAction: 'dash'
  },
];

export const SHOP_CATALOG = {
  protections: PROTECTIONS,
  weapons: WEAPONS,
  movements: MOVEMENTS,
  chips: CHIPS,
};

export const SYNTHETIC_ORGANS: import('./types').SyntheticOrgan[] = [
  { 
    id: 'org_core_1', 
    name: 'Núcleo Adaptativo', 
    type: 'CORE', 
    description: 'Mejora la tasa de regeneración de energía de combate.', 
    bonusStats: { maxEnergy: 50 } 
  },
  { 
    id: 'org_actuator_1', 
    name: 'Actuador de Precisión', 
    type: 'ACTUATOR', 
    description: 'Optimiza la cadena de disparo, reduciendo CD en 10 unidades.', 
    bonusStats: { cooldown: -10 } 
  },
  { 
    id: 'org_sensory_1', 
    name: 'Ocular de Largo Alcance', 
    type: 'SENSORY', 
    description: 'Aumenta el rango de percepción táctica (+50 unidades).', 
    bonusStats: { viewRange: 50 } 
  },
  { 
    id: 'org_metabolic_1', 
    name: 'Metabolismo de Hierro', 
    type: 'METABOLIC', 
    description: 'Refuerza la integridad estructural +50 HP.', 
    bonusStats: { health: 50 } 
  },
];

export const ROBOT_CONFIGS: RobotConfig[] = [
  {
    id: 'tank',
    classId: 'tank',
    name: 'Tanque Pesado',
    health: 200,
    speed: 0.36,
    damage: 25,
    cooldown: 80, // frames
    color: '#3b82f6', // blue-500
    aggressiveness: 0.8,
    evasion: 0.2,
    radius: 9,
    chassisType: 'heavy',
    weaponType: 'gauss',
    locomotionType: 'tracks'
  },
  {
    id: 'agile',
    classId: 'agile',
    name: 'Ágil Francotirador',
    health: 80,
    speed: 0.84,
    damage: 15,
    cooldown: 35,
    color: '#10b981', // emerald-500
    aggressiveness: 0.4,
    evasion: 0.9,
    radius: 7,
    chassisType: 'light',
    weaponType: 'blaster',
    locomotionType: 'thrusters',
    parts: { system: 'part_phase_shield', weapon: 'wpn_fast', movement: 'mov_thrusters' },
    robotAbilities: ['phase_shift', 'dash_burst']
  },
  {
    id: 'stalker',
    classId: 'stalker',
    name: 'Sombra Acechante',
    health: 60,
    speed: 0.9,
    damage: 45,
    cooldown: 100,
    color: '#475569',
    aggressiveness: 1.0,
    evasion: 0.7,
    radius: 6,
    chassisType: 'light',
    weaponType: 'blaster',
    locomotionType: 'bipedal',
    parts: { system: 'part_cloak_module', weapon: 'part_assassin_blade', movement: 'part_spider_legs' },
    robotAbilities: ['invisibility', 'assassin_strike']
  },
  {
    id: 'medic',
    classId: 'medic',
    name: 'Unidad de Rescate',
    health: 120,
    speed: 0.65,
    damage: 0,
    cooldown: 50,
    color: '#ec4899',
    aggressiveness: 0.1,
    evasion: 0.5,
    radius: 7,
    chassisType: 'standard',
    weaponType: 'plasma',
    locomotionType: 'thrusters',
    parts: { system: 'part_nanobot_hive', weapon: 'wpn_balanced', movement: 'mov_legs' },
    robotAbilities: ['area_heal', 'nano_shield']
  },
  {
    id: 'balanced',
    classId: 'balanced',
    name: 'Unidad Estándar',
    health: 120,
    speed: 0.6,
    damage: 12,
    cooldown: 45,
    color: '#f59e0b', // amber-500
    aggressiveness: 0.6,
    evasion: 0.5,
    radius: 7,
    chassisType: 'standard',
    weaponType: 'blaster',
    locomotionType: 'bipedal',
    logicChains: [
      { trigger: 'on_low_health', action: 'flank', modifier: 'teleport' }
    ]
  }
];
