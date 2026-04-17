import { RobotConfig } from './types';

export const PROTECTIONS = [
  { id: 'prot_light', name: 'Blindaje Ligero', health: 80, radius: 5, color: '#10b981', cost: 50, type: 'light' as const },
  { id: 'prot_med', name: 'Blindaje Estándar', health: 120, radius: 7, color: '#f59e0b', cost: 100, type: 'standard' as const },
  { id: 'prot_heavy', name: 'Blindaje Pesado', health: 200, radius: 9, color: '#3b82f6', cost: 200, type: 'heavy' as const },
];

export const WEAPONS = [
  { id: 'wpn_fast', name: 'Blaster Rápido', damage: 10, cooldown: 25, cost: 50, type: 'blaster' as const },
  { id: 'wpn_balanced', name: 'Cañón de Plasma', damage: 15, cooldown: 45, cost: 100, type: 'plasma' as const },
  { id: 'wpn_heavy', name: 'Rifle Gauss', damage: 25, cooldown: 80, cost: 200, type: 'gauss' as const },
];

export const MOVEMENTS = [
  { id: 'mov_treads', name: 'Orugas', speed: 0.36, cost: 50, type: 'tracks' as const },
  { id: 'mov_legs', name: 'Bípedo', speed: 0.6, cost: 100, type: 'bipedal' as const },
  { id: 'mov_thrusters', name: 'Propulsores', speed: 0.84, cost: 200, type: 'thrusters' as const },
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
    evasion: 0.8,
    radius: 5,
    chassisType: 'light',
    weaponType: 'plasma',
    locomotionType: 'thrusters'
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
    locomotionType: 'bipedal'
  }
];
