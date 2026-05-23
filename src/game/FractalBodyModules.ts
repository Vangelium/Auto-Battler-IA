import type { ProceduralProfileId, RobotConfig, WeaponTarjetId } from '../types';
import { resolveProceduralProfile } from './ProceduralBody';
import { getWeaponTarjet, resolveWeaponTarjetIds } from './WeaponTarjetEngine';

export type FractalBodyModuleKind =
  | 'faceted_core'
  | 'hitbox_shell'
  | 'weapon_rail'
  | 'parallel_lanes'
  | 'stream_spine'
  | 'shield_orbit'
  | 'melee_blades'
  | 'support_merkaba'
  | 'swarm_nodes'
  | 'control_antenna'
  | 'stabilizer_spine'
  | 'tri_treads'
  | 'vector_thrusters'
  | 'facet_legs';

export interface FractalBodyModule {
  kind: FractalBodyModuleKind;
  intensity: number;
}

export interface FractalBodyVisualPlan {
  profile: ProceduralProfileId;
  hideLegacyChassis: boolean;
  visualHitboxRadius: number;
  coreRadiusScale: number;
  modules: FractalBodyModule[];
}

export type FractalBodyRenderDetail = 'full' | 'reduced' | 'minimal';

export interface FractalBodyRenderBudgetInput {
  activeUnitCount: number;
  projectileCount: number;
  particleCount: number;
  isPlayerUnit: boolean;
  isSelected: boolean;
}

export interface FractalBodyRenderBudget {
  detail: FractalBodyRenderDetail;
  segmentStride: number;
  showHitboxShell: boolean;
  showDecorativeModules: boolean;
  showLocomotionModules: boolean;
  maxOrbitingNodes: number;
}

type FractalBodyConfig = Pick<
  RobotConfig,
  | 'classId'
  | 'chassisType'
  | 'proceduralProfile'
  | 'robotAbilities'
  | 'weaponType'
  | 'parts'
  | 'weaponFrame'
  | 'weaponTarjets'
  | 'behaviors'
  | 'locomotionType'
  | 'radius'
>;

function clamp01(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.min(1, value));
}

function addModule(modules: FractalBodyModule[], kind: FractalBodyModuleKind, intensity: number): void {
  const safeIntensity = clamp01(intensity);
  const existing = modules.find(module => module.kind === kind);
  if (existing) {
    existing.intensity = Math.max(existing.intensity, safeIntensity);
    return;
  }
  modules.push({ kind, intensity: safeIntensity });
}

function tarjetHasTag(tarjetIds: WeaponTarjetId[], tag: string): boolean {
  return tarjetIds.some(id => getWeaponTarjet(id)?.tags?.includes(tag));
}

function tarjetHasKind(tarjetIds: WeaponTarjetId[], kind: string): boolean {
  return tarjetIds.some(id => getWeaponTarjet(id)?.kind === kind);
}

function hasAbility(config: FractalBodyConfig, match: string): boolean {
  return config.robotAbilities?.some(id => id.toLowerCase().includes(match)) ?? false;
}

export function resolveFractalBodyRenderBudget(input: FractalBodyRenderBudgetInput): FractalBodyRenderBudget {
  const unitPressure = Math.max(0, input.activeUnitCount);
  const projectilePressure = Math.max(0, input.projectileCount) / 5;
  const particlePressure = Math.max(0, input.particleCount) / 12;
  const visualPressure = unitPressure + projectilePressure + particlePressure;

  if (!input.isSelected && !input.isPlayerUnit && visualPressure >= 82) {
    return {
      detail: 'minimal',
      segmentStride: 2,
      showHitboxShell: false,
      showDecorativeModules: false,
      showLocomotionModules: false,
      maxOrbitingNodes: 1,
    };
  }

  if (!input.isSelected && visualPressure >= 48) {
    return {
      detail: 'reduced',
      segmentStride: input.isPlayerUnit ? 1 : 2,
      showHitboxShell: input.isPlayerUnit,
      showDecorativeModules: input.isPlayerUnit,
      showLocomotionModules: true,
      maxOrbitingNodes: input.isPlayerUnit ? 3 : 1,
    };
  }

  return {
    detail: 'full',
    segmentStride: 1,
    showHitboxShell: true,
    showDecorativeModules: true,
    showLocomotionModules: true,
    maxOrbitingNodes: 4,
  };
}

export function resolveFractalBodyVisualPlan(config: FractalBodyConfig): FractalBodyVisualPlan {
  const profile = resolveProceduralProfile(config);
  const tarjetIds = resolveWeaponTarjetIds(config);
  const modules: FractalBodyModule[] = [];

  addModule(modules, 'faceted_core', 1);
  addModule(modules, 'hitbox_shell', 0.42);

  if (profile === 'sniper_stabilizer') addModule(modules, 'stabilizer_spine', 0.86);
  if (profile === 'control_antenna') addModule(modules, 'control_antenna', 0.82);
  if (profile === 'swarm_overlord') addModule(modules, 'swarm_nodes', 0.78);
  if (profile === 'hover_medic') addModule(modules, 'support_merkaba', 0.74);

  if (config.locomotionType === 'tracks') {
    addModule(modules, 'tri_treads', profile === 'rigid_tank' ? 0.92 : 0.72);
  } else if (config.locomotionType === 'thrusters') {
    addModule(modules, 'vector_thrusters', profile === 'sniper_stabilizer' ? 0.58 : 0.82);
  } else if (config.locomotionType === 'bipedal') {
    addModule(modules, 'facet_legs', profile === 'agile_serpent' ? 0.86 : 0.68);
  }

  if (config.weaponType === 'gauss' || tarjetHasTag(tarjetIds, 'precision')) {
    addModule(modules, 'weapon_rail', 0.88);
  }
  if (tarjetHasTag(tarjetIds, 'parallel')) {
    addModule(modules, 'parallel_lanes', tarjetIds.includes('tarjet_parallel_triple') ? 0.92 : 0.68);
  }
  if (tarjetHasTag(tarjetIds, 'stream')) {
    addModule(modules, 'stream_spine', 0.68);
  }
  if (tarjetHasKind(tarjetIds, 'shield') || hasAbility(config, 'shield') || hasAbility(config, 'barrier')) {
    addModule(modules, 'shield_orbit', 0.84);
  }
  if (
    tarjetHasKind(tarjetIds, 'melee') ||
    config.behaviors?.some(behavior => behavior.type === 'MELEE') ||
    hasAbility(config, 'edge')
  ) {
    addModule(modules, 'melee_blades', 0.82);
  }
  if (hasAbility(config, 'repair') || hasAbility(config, 'nano') || hasAbility(config, 'rescue')) {
    addModule(modules, 'support_merkaba', 0.86);
  }
  if (hasAbility(config, 'spawn') || hasAbility(config, 'hive') || hasAbility(config, 'progeny')) {
    addModule(modules, 'swarm_nodes', 0.86);
  }
  if (hasAbility(config, 'gravity') || hasAbility(config, 'emp') || hasAbility(config, 'slow') || hasAbility(config, 'field')) {
    addModule(modules, 'control_antenna', 0.86);
  }

  const baseRadius = Number.isFinite(config.radius) ? config.radius : 10;
  const hitboxScale = profile === 'rigid_tank'
    ? 1.24
    : profile === 'sniper_stabilizer'
      ? 1.06
      : profile === 'control_antenna'
        ? 1.16
        : 1.12;

  return {
    profile,
    hideLegacyChassis: true,
    visualHitboxRadius: Math.max(baseRadius, baseRadius * hitboxScale),
    coreRadiusScale: profile === 'rigid_tank' ? 1.08 : profile === 'sniper_stabilizer' ? 0.72 : 0.86,
    modules,
  };
}
