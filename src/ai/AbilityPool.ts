import { BaseAbility } from '../types';

export const AVAILABLE_ABILITIES: BaseAbility[] = [
  {
    id: 'emp_pulse',
    name: 'Pulso EMP',
    type: 'Action',
    ovrCost: 30,
    cooldown: 600, // 10 seconds at 60fps
    duration: 30,
    tags: ['anti-swarm', 'control'],
    effectParams: { radius: 150, stunDuration: 90 },
    isChannelled: false,
    breaksOnHit: false
  },
  {
    id: 'grapple_hook',
    name: 'Gancho de Agarre',
    type: 'Action',
    ovrCost: 20,
    cooldown: 420, // 7 seconds
    duration: 45,
    tags: ['mobility', 'flank'],
    effectParams: { range: 300, pullSpeed: 15 },
    isChannelled: false,
    breaksOnHit: true
  },
  {
    id: 'diffraction_shield',
    name: 'Escudo de Difracción',
    type: 'Modifier',
    ovrCost: 40,
    cooldown: 900,
    duration: 180, // 3 seconds
    tags: ['survival'],
    effectParams: { damageReduction: 0.8, reflectChance: 0.5 },
    isChannelled: false,
    breaksOnHit: false
  },
  {
    id: 'holographic_decoy',
    name: 'Señuelo Holográfico',
    type: 'Action',
    ovrCost: 25,
    cooldown: 720,
    duration: 300, // 5 seconds
    tags: ['survival', 'stealth'],
    effectParams: { decoyHp: 50 },
    isChannelled: false,
    breaksOnHit: false
  },
  {
    id: 'kinetic_overload',
    name: 'Sobrecarga Cinética',
    type: 'Modifier',
    ovrCost: 50,
    cooldown: 1200,
    duration: 120, // 2 seconds
    tags: ['burst'],
    effectParams: { damageMultiplier: 2.5, speedMultiplier: 1.5 },
    isChannelled: false,
    breaksOnHit: false
  },
  {
    id: 'thermal_camo',
    name: 'Camuflaje Térmico',
    type: 'Modifier',
    ovrCost: 35,
    cooldown: 800,
    duration: 240, // 4 seconds
    tags: ['stealth', 'flank'],
    effectParams: { invisLevel: 0.9, aggroReduction: 1.0 },
    isChannelled: false,
    breaksOnHit: true
  },
  {
    id: 'slow_field',
    name: 'Campo de Ralentización',
    type: 'Action',
    ovrCost: 30,
    cooldown: 600,
    duration: 180,
    tags: ['control', 'anti-swarm'],
    effectParams: { radius: 200, slowFactor: 0.4 },
    isChannelled: false,
    breaksOnHit: false
  },
  {
    id: 'ricochet_shot',
    name: 'Disparo Ricochet',
    type: 'Action',
    ovrCost: 15,
    cooldown: 180, // 3 seconds
    duration: 1,
    tags: ['burst', 'flank'],
    effectParams: { bounces: 3, rangeMult: 1.5 },
    isChannelled: false,
    breaksOnHit: false
  },
  {
    id: 'emergency_repair',
    name: 'Reparación de Emergencia',
    type: 'Action',
    ovrCost: 60,
    cooldown: 1500, // 25 seconds
    duration: 180, // 3 seconds channel
    tags: ['survival', 'utility'],
    effectParams: { healPerTick: 2, totalTicks: 60 },
    isChannelled: true,
    breaksOnHit: true
  },
  {
    id: 'adaptive_fury',
    name: 'Furia Adaptativa',
    type: 'Modifier',
    ovrCost: 10,
    cooldown: 300,
    duration: 300, // 5 seconds
    tags: ['burst', 'survival'],
    effectParams: { attackSpeedMult: 1.8, hpThreshold: 0.3 },
    isChannelled: false,
    breaksOnHit: false
  },
  // === HABILIDADES ÉPICAS ===
  {
    id: 'temporal_shift',
    name: 'Salto Temporal',
    type: 'Action',
    ovrCost: 60,
    cooldown: 600,
    duration: 24, // 0.4s a 60fps
    tags: ['survival', 'mobility'],
    effectParams: {},
    isChannelled: false,
    breaksOnHit: false
  },
  {
    id: 'gravity_well',
    name: 'Pozo de Gravedad',
    type: 'Action',
    ovrCost: 70,
    cooldown: 800,
    duration: 90,
    tags: ['control', 'anti-swarm'],
    effectParams: {},
    isChannelled: false,
    breaksOnHit: false
  },
  {
    id: 'phase_barrier',
    name: 'Barrera de Fase',
    type: 'Action',
    ovrCost: 50,
    cooldown: 500,
    duration: 150,
    tags: ['survival'],
    effectParams: {},
    isChannelled: false,
    breaksOnHit: false
  },
  {
    id: 'kinetic_burst',
    name: 'Ráfaga Cinética',
    type: 'Action',
    ovrCost: 80,
    cooldown: 700,
    duration: 1,
    tags: ['burst', 'anti-swarm'],
    effectParams: {},
    isChannelled: false,
    breaksOnHit: false
  },
  {
    id: 'quantum_leap',
    name: 'Salto Cuántico',
    type: 'Action',
    ovrCost: 60,
    cooldown: 450,
    duration: 20,
    tags: ['mobility', 'control'],
    effectParams: {},
    isChannelled: false,
    breaksOnHit: false
  }
];
