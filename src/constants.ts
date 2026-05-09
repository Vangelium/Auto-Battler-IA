import { RobotConfig } from './types';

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

export const SHOP_CATALOG = {
  protections: PROTECTIONS,
  weapons: WEAPONS,
  movements: MOVEMENTS,
};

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
    locomotionType: 'tracks',
    parts: { system: 'part_stasis', weapon: 'part_gauss', movement: 'part_orugas' },
    robotAbilities: ['stasis_shield', 'gauss_pierce', 'stab_mode']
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
    parts: { system: 'part_overclocker', weapon: 'part_blaster', movement: 'part_bipedo' },
    robotAbilities: ['overclock', 'overheat', 'evasive_step']
  }
];

import { VisualBiome } from './types';

export const VISUAL_BIOMES: Record<string, VisualBiome> = {
  industrial: {
    id: 'industrial',
    name: 'Industrial',
    floor: '#111827', // gray-950
    grid: '#1f2937',  // gray-800
    wallTop: '#4b5563', // gray-600
    wallSide: '#1f2937', // gray-800
    glow: '#3b82f6', // blue-500
    particles: '#fbbf24', // amber-400 (sparks)
    decorations: ['pipe', 'bolt', 'oil_stain'],
    wallType: 'plated',
    floorPattern: 'grid',
    ambientEffect: 'steam'
  },
  neon: {
    id: 'neon',
    name: 'Neón City',
    floor: '#020617', // slate-950
    grid: '#1e1b4b',  // indigo-950
    wallTop: '#818cf8', // indigo-400
    wallSide: '#312e81', // indigo-900
    glow: '#f472b6', // pink-400
    particles: '#f472b6', // pink-400
    decorations: ['cable', 'hologram', 'trash'],
    wallType: 'cyber',
    floorPattern: 'tiles',
    ambientEffect: 'rain'
  },
  desert: {
    id: 'desert',
    name: 'Zona Árida',
    floor: '#451a03', // orange-950
    grid: '#78350f',  // orange-900
    wallTop: '#d97706', // amber-600
    wallSide: '#78350f', // orange-900
    glow: '#f59e0b', // amber-500
    particles: '#f59e0b', // amber-500
    decorations: ['rock', 'crack', 'bone'],
    wallType: 'organic',
    floorPattern: 'cracks',
    ambientEffect: 'sandstorm'
  }
};

