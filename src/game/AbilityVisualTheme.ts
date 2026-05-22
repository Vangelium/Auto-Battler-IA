import { ABILITY_MAP } from '../ai/AbilityPool';

export type AbilityVisualRole =
  | 'heal'
  | 'defense'
  | 'mobility'
  | 'offense'
  | 'control'
  | 'stealth'
  | 'utility';

export interface AbilityVisualTheme {
  role: AbilityVisualRole;
  color: string;
  accent: string;
  rune: string;
  sides: number;
}

const ROLE_THEMES: Record<AbilityVisualRole, AbilityVisualTheme> = {
  heal: {
    role: 'heal',
    color: '#10b981',
    accent: '#6ee7b7',
    rune: '+',
    sides: 8,
  },
  defense: {
    role: 'defense',
    color: '#9ca3af',
    accent: '#f3f4f6',
    rune: '[]',
    sides: 6,
  },
  mobility: {
    role: 'mobility',
    color: '#3b82f6',
    accent: '#22d3ee',
    rune: '>>',
    sides: 4,
  },
  offense: {
    role: 'offense',
    color: '#ef4444',
    accent: '#fca5a5',
    rune: '!',
    sides: 3,
  },
  control: {
    role: 'control',
    color: '#8b5cf6',
    accent: '#c4b5fd',
    rune: '@',
    sides: 7,
  },
  stealth: {
    role: 'stealth',
    color: '#64748b',
    accent: '#e2e8f0',
    rune: '..',
    sides: 5,
  },
  utility: {
    role: 'utility',
    color: '#14b8a6',
    accent: '#99f6e4',
    rune: '*',
    sides: 6,
  },
};

const ABILITY_ROLE_OVERRIDES: Record<string, AbilityVisualRole> = {
  emergency_repair: 'heal',
  nano_repair: 'heal',
  bio_resonance: 'heal',

  phase_barrier: 'defense',
  stasis_shield: 'defense',

  temporal_shift: 'mobility',
  quantum_leap: 'mobility',
  dash_burst: 'mobility',
  climb_jump: 'mobility',
  overclock: 'mobility',

  kinetic_burst: 'offense',
  kinetic_overload: 'offense',
  plasma_nova: 'offense',
  adaptive_fury: 'offense',
  life_drain: 'heal',

  emp_pulse: 'control',
  gravity_well: 'control',
  slow_field: 'control',

  thermal_camo: 'stealth',
  stealth_field: 'stealth',

  spawn_progeny: 'utility',
};

function deriveRoleFromTags(abilityId: string): AbilityVisualRole {
  const ability = ABILITY_MAP[abilityId];
  const tags = new Set<string>(ability?.tags ?? []);

  if (abilityId.includes('repair') || abilityId.includes('heal') || tags.has('regenerative')) {
    return 'heal';
  }
  if (tags.has('stealth')) return 'stealth';
  if (tags.has('mobility') || abilityId.includes('dash') || abilityId.includes('leap')) {
    return 'mobility';
  }
  if (tags.has('burst') || abilityId.includes('nova') || abilityId.includes('burst')) {
    return 'offense';
  }
  if (tags.has('control') || abilityId.includes('gravity') || abilityId.includes('emp')) {
    return 'control';
  }
  if (tags.has('survival') || abilityId.includes('shield') || abilityId.includes('barrier')) {
    return 'defense';
  }
  return 'utility';
}

export function getAbilityVisualTheme(abilityId: string): AbilityVisualTheme {
  const role = ABILITY_ROLE_OVERRIDES[abilityId] ?? deriveRoleFromTags(abilityId);
  return ROLE_THEMES[role];
}
