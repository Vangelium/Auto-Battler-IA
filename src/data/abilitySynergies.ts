export const DEFAULT_SYNERGY_WINDOW_MS = 6500;

export type SynergyCenter = 'caster' | 'targetOrCaster';

export interface SynergyFeedback {
  particleColor: string;
  particleCount: number;
  particleSpeed: number;
  glyphLabel: string;
  glyphColor: string;
  floatingText: string;
  floatingColor: string;
  logTemplate: string;
}

export type AbilitySynergyEffect =
  | {
      type: 'area_damage';
      center: SynergyCenter;
      radius: number;
      damage: number;
      damageByAbility?: Record<string, number>;
      entropyGain: number;
      damageFlashFrames: number;
      requiresHits: true;
    }
  | {
      type: 'self_buff';
      overloadGain: number;
      resetWeaponCooldown: boolean;
      timers: Record<string, number>;
    }
  | {
      type: 'radial_disrupt';
      radius: number;
      pushDistance: number;
      cooldownPenalty: number;
      requiresHits: true;
    }
  | {
      type: 'ally_pulse';
      radius: number;
      heal: number;
      moraleGain: number;
      requiresHits: true;
    }
  | {
      type: 'projectile';
      idPrefix: string;
      speed: number;
      damageMultiplier: number;
      life: number;
      color: string;
      radius: number;
    };

export interface AbilitySynergyDefinition {
  id: string;
  name: string;
  triggerAbilityIds: string[];
  requiredRecentAbilityIds: string[];
  windowMs?: number;
  feedback: SynergyFeedback;
  effect: AbilitySynergyEffect;
}

export const ABILITY_SYNERGIES: AbilitySynergyDefinition[] = [
  {
    id: 'implosion_controlada',
    name: 'Implosion Controlada',
    triggerAbilityIds: ['kinetic_burst', 'plasma_nova'],
    requiredRecentAbilityIds: ['gravity_well', 'slow_field'],
    feedback: {
      particleColor: '#f59e0b',
      particleCount: 22,
      particleSpeed: 5,
      glyphLabel: 'SINERGIA: CONTROL + BURST',
      glyphColor: '#fcd34d',
      floatingText: 'IMPLOSION',
      floatingColor: '#f59e0b',
      logTemplate: '[SINERGIA] {robot} comprime el campo y detona una Implosion Controlada ({count} impactos).',
    },
    effect: {
      type: 'area_damage',
      center: 'targetOrCaster',
      radius: 230,
      damage: 14,
      damageByAbility: {
        kinetic_burst: 18,
        plasma_nova: 14,
      },
      entropyGain: 0.08,
      damageFlashFrames: 18,
      requiresHits: true,
    },
  },
  {
    id: 'protocolo_emboscada',
    name: 'Protocolo de Emboscada',
    triggerAbilityIds: ['quantum_leap', 'dash_burst', 'climb_jump'],
    requiredRecentAbilityIds: ['thermal_camo', 'stealth_field'],
    feedback: {
      particleColor: '#22d3ee',
      particleCount: 16,
      particleSpeed: 3,
      glyphLabel: 'SINERGIA: SIGILO + MOVILIDAD',
      glyphColor: '#67e8f9',
      floatingText: 'EMBOSCADA',
      floatingColor: '#22d3ee',
      logTemplate: '[SINERGIA] {robot} sale del sigilo con Protocolo de Emboscada.',
    },
    effect: {
      type: 'self_buff',
      overloadGain: 18,
      resetWeaponCooldown: true,
      timers: {
        ambushProtocolTimer: 180,
      },
    },
  },
  {
    id: 'contra_pulso',
    name: 'Contra-Pulso',
    triggerAbilityIds: ['emp_pulse'],
    requiredRecentAbilityIds: ['phase_barrier', 'stasis_shield'],
    feedback: {
      particleColor: '#818cf8',
      particleCount: 24,
      particleSpeed: 4,
      glyphLabel: 'SINERGIA: DEFENSA + EMP',
      glyphColor: '#c4b5fd',
      floatingText: 'CONTRA-PULSO',
      floatingColor: '#818cf8',
      logTemplate: '[SINERGIA] {robot} convierte defensa en Contra-Pulso ({count} objetivos).',
    },
    effect: {
      type: 'radial_disrupt',
      radius: 180,
      pushDistance: 35,
      cooldownPenalty: 35,
      requiresHits: true,
    },
  },
  {
    id: 'pulso_colmena',
    name: 'Pulso de Colmena',
    triggerAbilityIds: ['bio_resonance'],
    requiredRecentAbilityIds: ['nano_repair', 'emergency_repair'],
    feedback: {
      particleColor: '#10b981',
      particleCount: 20,
      particleSpeed: 3,
      glyphLabel: 'SINERGIA: REPARACION + COLMENA',
      glyphColor: '#6ee7b7',
      floatingText: 'PULSO COLMENA',
      floatingColor: '#10b981',
      logTemplate: '[SINERGIA] {robot} estabiliza la red con Pulso de Colmena.',
    },
    effect: {
      type: 'ally_pulse',
      radius: 180,
      heal: 16,
      moraleGain: 0.12,
      requiresHits: true,
    },
  },
  {
    id: 'lanza_roja',
    name: 'Lanza Roja',
    triggerAbilityIds: ['kinetic_overload'],
    requiredRecentAbilityIds: ['adaptive_fury', 'overclock'],
    feedback: {
      particleColor: '#f43f5e',
      particleCount: 14,
      particleSpeed: 4,
      glyphLabel: 'SINERGIA: FURIA + SOBRECARGA',
      glyphColor: '#fda4af',
      floatingText: 'LANZA ROJA',
      floatingColor: '#f43f5e',
      logTemplate: '[SINERGIA] {robot} canaliza una Lanza Roja de sobrecarga.',
    },
    effect: {
      type: 'projectile',
      idPrefix: 'proj_combo_lance',
      speed: 22,
      damageMultiplier: 1.8,
      life: 140,
      color: '#f43f5e',
      radius: 6,
    },
  },
];
