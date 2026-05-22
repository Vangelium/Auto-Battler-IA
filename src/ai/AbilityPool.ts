import { BaseAbility } from '../types';

// ─────────────────────────────────────────────────────────────────────────────
// ABILITY POOL — Habilidades individuales con cooldown propio
//
// REGLA DE ORO: Cada habilidad aquí DEBE tener implementación real en Arena.tsx
// dentro de executeAbilityEffect(). Si no está implementada, no va aquí.
//
// Separación de capas:
//   - HABILIDADES (este archivo): acciones únicas con cooldown propio, ejecutadas
//     por AdaptiveDecider. Efectos complejos, de alto impacto.
//   - COMBOS (ComboSynthesizer): secuencias de ACCIONES BÁSICAS (shoot, dash,
//     shield, emp, retreat). Sin cooldown propio, consumen OVR por paso.
// ─────────────────────────────────────────────────────────────────────────────

export const AVAILABLE_ABILITIES: BaseAbility[] = [
  // ── SUPERVIVENCIA ──────────────────────────────────────────────────────────
  {
    id: 'temporal_shift',
    name: 'Salto Temporal',
    type: 'Action',
    ovrCost: 60,
    cooldown: 600,   // 10s a 60fps
    duration: 12,
    tags: ['survival', 'mobility'],
    effectParams: { teleportDist: 120, invulnFrames: 12 },
    isChannelled: false,
    breaksOnHit: false,
  },
  {
    id: 'phase_barrier',
    name: 'Barrera de Fase',
    type: 'Modifier',
    ovrCost: 50,
    cooldown: 500,
    duration: 150,
    tags: ['survival'],
    effectParams: { shieldHp: 100, ovrOnBreak: 30 },
    isChannelled: false,
    breaksOnHit: false,
  },
  {
    id: 'emergency_repair',
    name: 'Reparación de Emergencia',
    type: 'Action',
    ovrCost: 60,
    cooldown: 1500,  // 25s
    duration: 180,   // 3s canal
    tags: ['survival', 'utility'],
    effectParams: { healPerTick: 2, totalTicks: 60 },
    isChannelled: true,
    breaksOnHit: true,
  },
  {
    id: 'adaptive_fury',
    name: 'Furia Adaptativa',
    type: 'Modifier',
    ovrCost: 10,
    cooldown: 300,
    duration: 300,   // 5s
    tags: ['burst', 'survival'],
    effectParams: { attackSpeedMult: 1.8, hpThreshold: 0.3 },
    isChannelled: false,
    breaksOnHit: false,
  },

  // ── CONTROL / ÁREA ─────────────────────────────────────────────────────────
  {
    id: 'life_drain',
    name: 'Drenaje Vampirico',
    type: 'Action',
    ovrCost: 35,
    cooldown: 650,
    duration: 1,
    tags: ['burst', 'survival'],
    effectParams: { range: 220, damage: 22, healRatio: 0.75 },
    isChannelled: false,
    breaksOnHit: false,
  },
  {
    id: 'emp_pulse',
    name: 'Pulso EMP',
    type: 'Action',
    ovrCost: 30,
    cooldown: 600,
    duration: 30,
    tags: ['anti-swarm', 'control'],
    effectParams: { radius: 150, stunFrames: 90 },
    isChannelled: false,
    breaksOnHit: false,
  },
  {
    id: 'gravity_well',
    name: 'Pozo de Gravedad',
    type: 'Action',
    ovrCost: 70,
    cooldown: 800,
    duration: 90,
    tags: ['control', 'anti-swarm'],
    effectParams: { radius: 200, pullStrength: 4, durationFrames: 90 },
    isChannelled: false,
    breaksOnHit: false,
  },
  {
    id: 'slow_field',
    name: 'Campo de Ralentización',
    type: 'Action',
    ovrCost: 30,
    cooldown: 600,
    duration: 180,
    tags: ['control', 'anti-swarm'],
    effectParams: { radius: 200, slowFactor: 0.4, durationFrames: 180 },
    isChannelled: false,
    breaksOnHit: false,
  },

  // ── DAÑO / BURST ───────────────────────────────────────────────────────────
  {
    id: 'kinetic_burst',
    name: 'Ráfaga Cinética',
    type: 'Action',
    ovrCost: 80,
    cooldown: 700,
    duration: 1,
    tags: ['burst', 'anti-swarm'],
    effectParams: { projSpeed: 25, damage: 35, pierces: 1, slowOnHit: 0.5 },
    isChannelled: false,
    breaksOnHit: false,
  },
  {
    id: 'kinetic_overload',
    name: 'Sobrecarga Cinética',
    type: 'Modifier',
    ovrCost: 50,
    cooldown: 1200,
    duration: 120,   // 2s
    tags: ['burst'],
    effectParams: { damageMultiplier: 2.5, speedMultiplier: 1.5 },
    isChannelled: false,
    breaksOnHit: false,
  },

  // ── MOVILIDAD ──────────────────────────────────────────────────────────────
  {
    id: 'quantum_leap',
    name: 'Salto Cuántico',
    type: 'Action',
    ovrCost: 60,
    cooldown: 450,
    duration: 20,
    tags: ['mobility', 'control'],
    effectParams: { teleportToTarget: 1, shockwaveRadius: 120, shockwaveForce: 10 },
    isChannelled: false,
    breaksOnHit: false,
  },

  // ── SIGILO ─────────────────────────────────────────────────────────────────
  {
    id: 'thermal_camo',
    name: 'Camuflaje Térmico',
    type: 'Modifier',
    ovrCost: 35,
    cooldown: 800,
    duration: 240,   // 4s
    tags: ['stealth', 'flank'],
    effectParams: { invisLevel: 0.9, aggroReduction: 1.0 },
    isChannelled: false,
    breaksOnHit: true,
  },

  // ── BIOLOGÍA SINTÉTICA ─────────────────────────────────────────────────────
  {
    id: 'spawn_progeny',
    name: 'Parto de Drones',
    type: 'Action',
    ovrCost: 50,
    cooldown: 1800,
    duration: 60,
    tags: ['utility', 'control'],
    effectParams: { droneCount: 3, droneLifespan: 600 },
    isChannelled: true,
    breaksOnHit: true,
  },
  {
    id: 'bio_resonance',
    name: 'Resonancia Colmena',
    type: 'Modifier',
    ovrCost: 20,
    cooldown: 600,
    duration: 300,
    tags: ['utility', 'survival'],
    effectParams: { resistancePerAlly: 0.1, maxNearby: 5, durationFrames: 300 },
    isChannelled: false,
    breaksOnHit: false,
  },

  // ── HABILIDADES DE PIEZAS (PARTS_DB) ──────────────────────────────────────
  // Estas habilidades se desbloquean equipando la pieza correspondiente.
  // Solo están disponibles para robots que tengan esa pieza equipada.
  {
    id: 'dash_burst',
    name: 'Sobrecarga de Propulsores',
    type: 'Action',
    ovrCost: 40,
    cooldown: 400,
    duration: 15,
    tags: ['mobility', 'survival'],
    effectParams: { dashFrames: 18, invulFrames: 8 },
    isChannelled: false,
    breaksOnHit: false,
  },
  {
    id: 'climb_jump',
    name: 'Salto Arácnido',
    type: 'Action',
    ovrCost: 30,
    cooldown: 250,
    duration: 12,
    tags: ['mobility', 'flank'],
    effectParams: { jumpDist: 90, ignoreCollision: 1 },
    isChannelled: false,
    breaksOnHit: false,
  },
  {
    id: 'plasma_nova',
    name: 'Nova de Plasma',
    type: 'Action',
    ovrCost: 40,
    cooldown: 500,
    duration: 1,
    tags: ['burst', 'anti-swarm'],
    effectParams: { projRadius: 10, damage: 30, projSpeed: 5 },
    isChannelled: false,
    breaksOnHit: false,
  },
  {
    id: 'stasis_shield',
    name: 'Escudo Estático',
    type: 'Modifier',
    ovrCost: 35,
    cooldown: 700,
    duration: 120,
    tags: ['survival'],
    effectParams: { shieldHp: 60, durationFrames: 120 },
    isChannelled: false,
    breaksOnHit: false,
  },
  {
    id: 'stealth_field',
    name: 'Campo de Sigilo',
    type: 'Modifier',
    ovrCost: 50,
    cooldown: 600,
    duration: 300,
    tags: ['stealth', 'flank'],
    effectParams: { invisDuration: 300 },
    isChannelled: false,
    breaksOnHit: true,
  },
  {
    id: 'nano_repair',
    name: 'Nanorreparación',
    type: 'Action',
    ovrCost: 40,
    cooldown: 450,
    duration: 180,
    tags: ['utility', 'survival'],
    effectParams: { healPerTick: 1.5, radius: 150, durationFrames: 180 },
    isChannelled: false,
    breaksOnHit: false,
  },
  {
    id: 'overclock',
    name: 'Sobrecarga de Red',
    type: 'Modifier',
    ovrCost: 50,
    cooldown: 900,
    duration: 240,
    tags: ['utility', 'burst'],
    effectParams: { cooldownReduction: 0.3, durationFrames: 240 },
    isChannelled: false,
    breaksOnHit: false,
  },
];

// ─────────────────────────────────────────────────────────────────────────────
// ACCIONES BÁSICAS DE COMBO — Solo estas pueden aparecer en ComboSynthesizer.
// Son acciones simples, sin cooldown propio, que consumen OVR por paso.
// ─────────────────────────────────────────────────────────────────────────────
export const BASIC_COMBO_ACTIONS = [
  'shoot',      // Disparo estándar
  'dash',       // Dash evasivo corto
  'retreat',    // Retroceso rápido
  'shield',     // Escudo de roca breve (invulnerabilidad 1s)
  'emp',        // Pulso EMP de área pequeña (radio 100px)
  'flank',      // Movimiento lateral agresivo
] as const;

export type BasicComboAction = typeof BASIC_COMBO_ACTIONS[number];

// Coste OVR de cada acción básica
export const BASIC_ACTION_OVR_COST: Record<BasicComboAction, number> = {
  shoot:   5,
  dash:    15,
  retreat: 10,
  shield:  25,
  emp:     30,
  flank:   10,
};

// Mapa de lookup rápido por ID
export const ABILITY_MAP: Record<string, BaseAbility> = Object.fromEntries(
  AVAILABLE_ABILITIES.map(a => [a.id, a])
);

export const ABILITY_ID_ALIASES: Record<string, string> = {
  phase_shift: 'phase_barrier',
  invisibility: 'stealth_field',
  assassin_strike: 'kinetic_burst',
  area_heal: 'nano_repair',
  nano_shield: 'stasis_shield',
  emp_blast: 'emp_pulse',
  repair_drone: 'nano_repair',
  stealth_dash: 'dash_burst',
};

export function normalizeAbilityId(abilityId: string): string {
  return ABILITY_ID_ALIASES[abilityId] ?? abilityId;
}

export function normalizeAbilityIds(abilityIds?: string[]): string[] {
  if (!abilityIds || abilityIds.length === 0) return [];

  const valid = abilityIds
    .map(normalizeAbilityId)
    .filter(id => Boolean(ABILITY_MAP[id]));

  return [...new Set(valid)];
}

export function getAbilityPoolForLoadout(abilityIds?: string[]): BaseAbility[] {
  if (!abilityIds) return [];

  const validIds = normalizeAbilityIds(abilityIds);
  return validIds.map(id => ABILITY_MAP[id]);
}
