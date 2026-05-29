import type {
  FireLaneCount,
  FirePatternConfig,
  RobotConfig,
  WeaponFrameConfig,
  WeaponTarjetDefinition,
  WeaponTarjetId,
  WeaponTarjetModifier,
} from '../types';

export interface WeaponFrameDefinition {
  id: string;
  weaponPartId: string;
  name: string;
  tarjetSlots: number;
  basePattern: FirePatternConfig;
  defaultTarjets: WeaponTarjetId[];
  tags?: string[];
}

export interface WeaponReadoutTarjet {
  id: WeaponTarjetId;
  name: string;
  kind: string;
  description: string;
  level: number;
  nextUpgradeCost: number | null;
  currentUpgradeEffects: string[];
  nextUpgradeEffects: string[];
}

export interface WeaponReadout {
  frameId: string;
  frameName: string;
  tarjetSlots: number;
  usedSlots: number;
  tarjets: WeaponReadoutTarjet[];
  doctrineLabels: string[];
}

const PART_ID_ALIASES: Record<string, string> = {
  wpn_fast: 'part_blaster',
  wpn_balanced: 'part_blaster',
  wpn_heavy: 'part_gauss',
};

export const MAX_WEAPON_TARJET_UPGRADE_LEVEL = 5;

export function clampWeaponTarjetUpgradeLevel(level: number | undefined): number {
  if (!Number.isFinite(level)) return 0;
  return Math.max(0, Math.min(MAX_WEAPON_TARJET_UPGRADE_LEVEL, Math.floor(level ?? 0)));
}

export function getWeaponTarjetUpgradeCost(currentLevel: number): number {
  const level = clampWeaponTarjetUpgradeLevel(currentLevel);
  if (level >= MAX_WEAPON_TARJET_UPGRADE_LEVEL) return Infinity;
  return 850 + level * 650 + level * level * 150;
}

export function getWeaponTarjetUpgradeEffectLabels(
  tarjetId: WeaponTarjetId,
  currentLevel: number,
): { current: string[]; next: string[] } {
  const tarjet = WEAPON_TARJETS[tarjetId];
  const modifier = tarjet?.firePatternModifier;
  const level = clampWeaponTarjetUpgradeLevel(currentLevel);
  if (!modifier) {
    return {
      current: ['Sin mejora cuantica activa'],
      next: level >= MAX_WEAPON_TARJET_UPGRADE_LEVEL ? ['Limite alcanzado'] : ['Estabilidad +1 nivel'],
    };
  }

  const current: string[] = [];
  const next: string[] = level >= MAX_WEAPON_TARJET_UPGRADE_LEVEL ? ['Limite alcanzado'] : ['+3.5% potencia del Tarjet'];

  if (level > 0) {
    current.push(`+${(level * 3.5).toFixed(1)}% potencia del Tarjet`);
  } else {
    current.push('Base sin mejora');
  }

  if (modifier.cadenceFrames !== undefined) {
    const currentReduction = Math.floor((level + 1) / 2);
    const nextReduction = Math.floor((level + 2) / 2);
    if (currentReduction > 0) current.push(`Cadencia -${currentReduction}f`);
    if (nextReduction > currentReduction && level < MAX_WEAPON_TARJET_UPGRADE_LEVEL) next.push('Cadencia -1f');
  }

  const behavior = modifier.projectileBehavior;
  if (behavior?.seekRange !== undefined) {
    if (level > 0) current.push(`Alcance +${level * 14}`);
    if (level < MAX_WEAPON_TARJET_UPGRADE_LEVEL) next.push('Alcance +14');
  }
  if (behavior?.turnRate !== undefined) {
    if (level > 0) current.push(`Giro +${(level * 0.008).toFixed(3)}`);
    if (level < MAX_WEAPON_TARJET_UPGRADE_LEVEL) next.push('Giro +0.008');
  }
  if (behavior?.explosionRadius !== undefined) {
    if (level > 0) current.push(`Radio +${level * 5}`);
    if (level < MAX_WEAPON_TARJET_UPGRADE_LEVEL) next.push('Radio +5');
  }
  if (behavior?.explosionDamageScale !== undefined) {
    if (level > 0) current.push(`Fragmentos +${(level * 1.4).toFixed(1)}%`);
    if (level < MAX_WEAPON_TARJET_UPGRADE_LEVEL) next.push('Fragmentos +1.4%');
  }
  if (behavior?.beamDuration !== undefined) {
    if (level > 0) current.push(`Duracion +${level}`);
    if (level < MAX_WEAPON_TARJET_UPGRADE_LEVEL) next.push('Duracion +1');
  }
  if (behavior?.beamTickDamageScale !== undefined) {
    if (level > 0) current.push(`Pulso +${(level * 0.8).toFixed(1)}%`);
    if (level < MAX_WEAPON_TARJET_UPGRADE_LEVEL) next.push('Pulso +0.8%');
  }
  if (behavior?.beamRange !== undefined) {
    if (level > 0) current.push(`Rango +${level * 14}`);
    if (level < MAX_WEAPON_TARJET_UPGRADE_LEVEL) next.push('Rango +14');
  }

  return { current, next };
}

export const WEAPON_TARJETS: Record<string, WeaponTarjetDefinition> = {
  tarjet_kinetic_payload: {
    id: 'tarjet_kinetic_payload',
    name: 'Carga Cinética',
    kind: 'payload',
    description: 'Munición base: un impacto limpio y estable.',
    firePatternModifier: {
      damageMultiplier: 1.05,
    },
    tags: ['projectile', 'payload'],
  },
  tarjet_stream_driver: {
    id: 'tarjet_stream_driver',
    name: 'Impulsor de Cadencia',
    kind: 'pattern',
    description: 'Convierte el disparo en una secuencia corta tipo metralleta.',
    firePatternModifier: {
      mode: 'stream',
      burstCount: 6,
      cadenceFrames: 2,
      spread: 0.035,
      projectileRadiusScale: 0.78,
      damageMultiplier: 0.95,
    },
    tags: ['stream', 'suppression'],
  },
  tarjet_parallel_dual: {
    id: 'tarjet_parallel_dual',
    name: 'Doble Línea',
    kind: 'pattern',
    description: 'Divide la salida en dos líneas paralelas.',
    firePatternModifier: {
      lanes: 2,
      laneSpacing: 7,
      projectileRadiusScale: 1.02,
    },
    tags: ['parallel'],
  },
  tarjet_parallel_triple: {
    id: 'tarjet_parallel_triple',
    name: 'Triple Línea',
    kind: 'pattern',
    description: 'Abre tres líneas paralelas para saturar grupos.',
    firePatternModifier: {
      lanes: 3,
      laneSpacing: 7,
      projectileRadiusScale: 0.82,
      damageMultiplier: 1.05,
    },
    tags: ['parallel', 'swarm'],
  },
  tarjet_burst_triplet: {
    id: 'tarjet_burst_triplet',
    name: 'Ráfaga de Tres',
    kind: 'pattern',
    description: 'Secuencia tres descargas separadas por una cadencia corta.',
    firePatternModifier: {
      mode: 'burst',
      burstCount: 3,
      cadenceFrames: 3,
      spread: 0.018,
    },
    tags: ['burst'],
  },
  tarjet_gauss_focus: {
    id: 'tarjet_gauss_focus',
    name: 'Foco Perforante',
    kind: 'trajectory',
    description: 'Mantiene el disparo como una línea única de alta lectura.',
    firePatternModifier: {
      mode: 'single',
      lanes: 1,
      burstCount: 1,
      damageMultiplier: 1.12,
      projectileRadiusScale: 0.95,
    },
    tags: ['precision'],
  },
  tarjet_guidance_shard: {
    id: 'tarjet_guidance_shard',
    name: 'Esquirla Rastreadora',
    kind: 'trajectory',
    description: 'Corrige levemente la trayectoria hacia el enemigo cercano sin convertir el disparo en misil perfecto.',
    firePatternModifier: {
      damageMultiplier: 0.95,
      spread: -0.006,
      projectileBehavior: {
        kind: 'homing',
        seekRange: 290,
        turnRate: 0.075,
      },
    },
    tags: ['homing', 'tracking', 'trajectory'],
  },
  tarjet_fragmentation_core: {
    id: 'tarjet_fragmentation_core',
    name: 'Nucleo de Fragmentacion',
    kind: 'payload',
    description: 'El impacto libera fragmentos fractales que hieren enemigos cercanos al blanco principal.',
    firePatternModifier: {
      damageMultiplier: 0.9,
      projectileRadiusScale: 1.12,
      projectileBehavior: {
        kind: 'explosive',
        explosionRadius: 64,
        explosionDamageScale: 0.42,
      },
    },
    tags: ['explosive', 'splash', 'payload'],
  },
  tarjet_prism_link: {
    id: 'tarjet_prism_link',
    name: 'Lente de Enlace Prismático',
    kind: 'payload',
    description: 'Convierte el impacto en un rayo breve que permanece ligado al blanco y erosiona su armadura por pulsos.',
    firePatternModifier: {
      mode: 'single',
      burstCount: 1,
      lanes: 1,
      damageMultiplier: 0.74,
      projectileRadiusScale: 0.78,
      projectileBehavior: {
        kind: 'beam',
        beamDuration: 8,
        beamTickDamageScale: 0.1,
        beamRange: 360,
      },
    },
    tags: ['beam', 'link', 'payload'],
  },
  tarjet_edge_protocol: {
    id: 'tarjet_edge_protocol',
    name: 'Protocolo de Filo',
    kind: 'melee',
    description: 'Tarjet de combate cercano. Reservado para la siguiente fase melee.',
    tags: ['melee', 'reserved'],
  },
  tarjet_nanoshield_pulse: {
    id: 'tarjet_nanoshield_pulse',
    name: 'Pulso de Nanoescudo',
    kind: 'shield',
    description: 'Genera un micro-escudo deflectivo al disparar (reduce la dispersión y mitiga recargas a cambio de daño base).',
    firePatternModifier: {
      spread: -0.005,
      damageMultiplier: 0.98,
    },
    tags: ['shield', 'defense'],
  },
};

export const WEAPON_FRAMES: Record<string, WeaponFrameDefinition> = {
  part_blaster: {
    id: 'frame_blaster_rapid',
    weaponPartId: 'part_blaster',
    name: 'Blaster Rápido',
    tarjetSlots: 2,
    basePattern: { mode: 'single', burstCount: 1, lanes: 1 },
    defaultTarjets: ['tarjet_stream_driver', 'tarjet_kinetic_payload'],
    tags: ['ranged', 'cadence'],
  },
  part_assassin_blade: {
    id: 'frame_plasma_edge',
    weaponPartId: 'part_assassin_blade',
    name: 'Filo de Plasma',
    tarjetSlots: 2,
    basePattern: { mode: 'single', burstCount: 1, lanes: 1 },
    defaultTarjets: ['tarjet_edge_protocol', 'tarjet_kinetic_payload'],
    tags: ['melee', 'reserved'],
  },
  part_plasma: {
    id: 'frame_plasma_cannon',
    weaponPartId: 'part_plasma',
    name: 'Cañón de Plasma',
    tarjetSlots: 2,
    basePattern: { mode: 'single', burstCount: 1, lanes: 1 },
    defaultTarjets: ['tarjet_parallel_dual', 'tarjet_kinetic_payload'],
    tags: ['ranged', 'parallel'],
  },
  part_kinetic_cannon: {
    id: 'frame_kinetic_absolute',
    weaponPartId: 'part_kinetic_cannon',
    name: 'Cañón Cinético Absoluto',
    tarjetSlots: 3,
    basePattern: { mode: 'single', burstCount: 1, lanes: 1 },
    defaultTarjets: ['tarjet_parallel_triple', 'tarjet_burst_triplet', 'tarjet_kinetic_payload'],
    tags: ['ranged', 'burst', 'parallel'],
  },
  part_gauss: {
    id: 'frame_gauss_rifle',
    weaponPartId: 'part_gauss',
    name: 'Rifle Gauss',
    tarjetSlots: 1,
    basePattern: { mode: 'single', burstCount: 1, lanes: 1 },
    defaultTarjets: ['tarjet_gauss_focus'],
    tags: ['ranged', 'precision'],
  },
};

function normalizePartId(partId?: string | null): string | undefined {
  if (!partId) return undefined;
  return PART_ID_ALIASES[partId] ?? partId;
}

function clampLaneCount(value: number | undefined): FireLaneCount | undefined {
  if (value === undefined) return undefined;
  if (value >= 9) return 9;
  if (value >= 6) return 6;
  if (value >= 3) return 3;
  if (value >= 2) return 2;
  return 1;
}

export function getWeaponFrameForPart(partId?: string | null): WeaponFrameDefinition | undefined {
  const normalized = normalizePartId(partId);
  if (!normalized) return undefined;
  return WEAPON_FRAMES[normalized];
}

export function getWeaponTarjet(id: WeaponTarjetId): WeaponTarjetDefinition | undefined {
  return WEAPON_TARJETS[id];
}

export function resolveWeaponFrame(config: Pick<RobotConfig, 'parts' | 'weaponFrame'>): WeaponFrameDefinition | undefined {
  if (config.weaponFrame?.frameId) {
    const frame = Object.values(WEAPON_FRAMES).find(item => item.id === config.weaponFrame?.frameId);
    if (frame) return frame;
  }

  return getWeaponFrameForPart(config.parts?.weapon);
}

export function resolveWeaponTarjetIds(
  config: Pick<RobotConfig, 'parts' | 'weaponFrame' | 'weaponTarjets'>,
  frameOverride?: WeaponFrameDefinition,
): WeaponTarjetId[] {
  const frame = frameOverride ?? resolveWeaponFrame(config);
  if (!frame) return [];

  const explicitTarjets = config.weaponTarjets ?? config.weaponFrame?.installedTarjets;
  const installed = explicitTarjets ?? frame.defaultTarjets;
  return installed.filter(id => !!WEAPON_TARJETS[id]).slice(0, frame.tarjetSlots);
}

export function createWeaponFrameConfig(partId?: string | null, installedTarjets?: WeaponTarjetId[]): WeaponFrameConfig | undefined {
  const frame = getWeaponFrameForPart(partId);
  if (!frame) return undefined;
  const tarjetIds = resolveWeaponTarjetIds({
    parts: { weapon: partId ?? undefined },
    weaponTarjets: installedTarjets,
  }, frame);

  return {
    frameId: frame.id,
    tarjetSlots: frame.tarjetSlots,
    installedTarjets: tarjetIds,
  };
}

export function getCompatibleTarjetsForFrame(frame: WeaponFrameDefinition): WeaponTarjetDefinition[] {
  const isMeleeFrame = frame.tags?.includes('melee') ?? false;
  const allowedKinds = isMeleeFrame
    ? new Set(['payload', 'melee', 'shield'])
    : new Set(['payload', 'pattern', 'trajectory', 'shield']);

  return Object.values(WEAPON_TARJETS).filter(tarjet => allowedKinds.has(tarjet.kind));
}

function fillTarjetSlots(frame: WeaponFrameDefinition, tarjetIds: WeaponTarjetId[]): WeaponTarjetId[] {
  const filled = [...tarjetIds];
  const compatible = getCompatibleTarjetsForFrame(frame);

  for (const defaultTarjet of frame.defaultTarjets) {
    if (filled.length >= frame.tarjetSlots) break;
    if (WEAPON_TARJETS[defaultTarjet]) filled.push(defaultTarjet);
  }

  for (const tarjet of compatible) {
    if (filled.length >= frame.tarjetSlots) break;
    if (!filled.includes(tarjet.id)) filled.push(tarjet.id);
  }

  return filled.slice(0, frame.tarjetSlots);
}

export function cycleWeaponTarjet(
  config: Pick<RobotConfig, 'parts' | 'weaponFrame' | 'weaponTarjets'>,
  slotIndex: number,
  direction = 1,
): { weaponFrame: WeaponFrameConfig; weaponTarjets: WeaponTarjetId[] } {
  const frame = resolveWeaponFrame(config) ?? getWeaponFrameForPart(config.parts?.weapon) ?? WEAPON_FRAMES.part_blaster;
  const compatible = getCompatibleTarjetsForFrame(frame);
  const compatibleIds = compatible.map(tarjet => tarjet.id);
  const currentTarjets = fillTarjetSlots(frame, resolveWeaponTarjetIds(config, frame));
  const safeSlotIndex = Math.max(0, Math.min(frame.tarjetSlots - 1, slotIndex));

  if (compatibleIds.length > 0) {
    const currentId = currentTarjets[safeSlotIndex];
    const currentIndex = Math.max(0, compatibleIds.indexOf(currentId));
    const step = direction >= 0 ? 1 : -1;

    for (let offset = 1; offset <= compatibleIds.length; offset += 1) {
      const candidateIndex = (currentIndex + offset * step + compatibleIds.length) % compatibleIds.length;
      const candidateId = compatibleIds[candidateIndex];
      const alreadyInstalledElsewhere = currentTarjets.some((id, index) => index !== safeSlotIndex && id === candidateId);

      if (!alreadyInstalledElsewhere || compatibleIds.length <= frame.tarjetSlots) {
        currentTarjets[safeSlotIndex] = candidateId;
        break;
      }
    }
  }

  return {
    weaponFrame: {
      frameId: frame.id,
      tarjetSlots: frame.tarjetSlots,
      installedTarjets: currentTarjets,
    },
    weaponTarjets: currentTarjets,
  };
}

export function installWeaponTarjet(
  config: Pick<RobotConfig, 'parts' | 'weaponFrame' | 'weaponTarjets'>,
  slotIndex: number,
  tarjetId: WeaponTarjetId,
): { weaponFrame: WeaponFrameConfig; weaponTarjets: WeaponTarjetId[] } {
  const frame = resolveWeaponFrame(config) ?? getWeaponFrameForPart(config.parts?.weapon) ?? WEAPON_FRAMES.part_blaster;
  const compatible = getCompatibleTarjetsForFrame(frame);
  
  if (!compatible.some(tarjet => tarjet.id === tarjetId)) {
    const currentTarjets = fillTarjetSlots(frame, resolveWeaponTarjetIds(config, frame));
    return {
      weaponFrame: {
        frameId: frame.id,
        tarjetSlots: frame.tarjetSlots,
        installedTarjets: currentTarjets,
      },
      weaponTarjets: currentTarjets,
    };
  }

  const currentTarjets = fillTarjetSlots(frame, resolveWeaponTarjetIds(config, frame));
  const safeSlotIndex = Math.max(0, Math.min(frame.tarjetSlots - 1, slotIndex));

  const existingSlotIndex = currentTarjets.indexOf(tarjetId);
  if (existingSlotIndex >= 0 && existingSlotIndex !== safeSlotIndex) {
    const temp = currentTarjets[safeSlotIndex];
    currentTarjets[safeSlotIndex] = tarjetId;
    currentTarjets[existingSlotIndex] = temp;
  } else {
    currentTarjets[safeSlotIndex] = tarjetId;
  }

  return {
    weaponFrame: {
      frameId: frame.id,
      tarjetSlots: frame.tarjetSlots,
      installedTarjets: currentTarjets,
    },
    weaponTarjets: currentTarjets,
  };
}

export function getWeaponTarjetUpgradeLevel(
  config: Pick<RobotConfig, 'weaponTarjetUpgrades'>,
  tarjetId: WeaponTarjetId,
): number {
  return clampWeaponTarjetUpgradeLevel(config.weaponTarjetUpgrades?.[tarjetId]);
}

export function upgradeWeaponTarjetLevel(
  config: RobotConfig,
  tarjetId: WeaponTarjetId,
  availableDataShards: number,
): { ok: boolean; cost: number; config: RobotConfig; reason?: 'not_installed' | 'max_level' | 'insufficient_data' } {
  const installed = resolveWeaponTarjetIds(config);
  if (!installed.includes(tarjetId)) {
    return { ok: false, cost: 0, config, reason: 'not_installed' };
  }

  const currentLevel = getWeaponTarjetUpgradeLevel(config, tarjetId);
  if (currentLevel >= MAX_WEAPON_TARJET_UPGRADE_LEVEL) {
    return { ok: false, cost: 0, config, reason: 'max_level' };
  }

  const cost = getWeaponTarjetUpgradeCost(currentLevel);
  if (availableDataShards < cost) {
    return { ok: false, cost, config, reason: 'insufficient_data' };
  }

  return {
    ok: true,
    cost,
    config: {
      ...config,
      weaponTarjetUpgrades: {
        ...(config.weaponTarjetUpgrades ?? {}),
        [tarjetId]: currentLevel + 1,
      },
    },
  };
}

function mergeProjectileBehavior(
  current: FirePatternConfig['projectileBehavior'],
  incoming: FirePatternConfig['projectileBehavior'],
): FirePatternConfig['projectileBehavior'] {
  if (!incoming) return current ? { ...current } : undefined;
  if (!current) return { ...incoming };

  if (incoming.kind === 'beam' || current.kind === 'beam') {
    return {
      ...current,
      ...incoming,
      kind: 'beam',
      beamDuration: Math.max(current.beamDuration ?? 0, incoming.beamDuration ?? 0) || undefined,
      beamTickDamageScale: Math.max(current.beamTickDamageScale ?? 0, incoming.beamTickDamageScale ?? 0) || undefined,
      beamRange: Math.max(current.beamRange ?? 0, incoming.beamRange ?? 0) || undefined,
    };
  }

  const hasHoming = current.kind === 'homing' || current.kind === 'homing_explosive' || incoming.kind === 'homing' || incoming.kind === 'homing_explosive';
  const hasExplosion = current.kind === 'explosive' || current.kind === 'homing_explosive' || incoming.kind === 'explosive' || incoming.kind === 'homing_explosive';

  return {
    ...current,
    ...incoming,
    kind: hasHoming && hasExplosion ? 'homing_explosive' : hasHoming ? 'homing' : hasExplosion ? 'explosive' : incoming.kind,
    seekRange: Math.max(current.seekRange ?? 0, incoming.seekRange ?? 0) || undefined,
    turnRate: Math.max(current.turnRate ?? 0, incoming.turnRate ?? 0) || undefined,
    explosionRadius: Math.max(current.explosionRadius ?? 0, incoming.explosionRadius ?? 0) || undefined,
    explosionDamageScale: Math.max(current.explosionDamageScale ?? 0, incoming.explosionDamageScale ?? 0) || undefined,
  };
}

function applyModifier(pattern: FirePatternConfig, modifier: WeaponTarjetModifier): FirePatternConfig {
  const next: FirePatternConfig = { ...pattern };

  if (modifier.mode) next.mode = modifier.mode;
  if (modifier.burstCount !== undefined) next.burstCount = Math.max(next.burstCount ?? 1, modifier.burstCount);

  const currentLanes = next.lanes ?? 1;
  const modifierLanes = clampLaneCount(modifier.lanes);
  if (modifierLanes !== undefined) next.lanes = clampLaneCount(Math.max(currentLanes, modifierLanes));

  if (modifier.laneSpacing !== undefined) next.laneSpacing = Math.max(next.laneSpacing ?? 0, modifier.laneSpacing);
  if (modifier.cadenceFrames !== undefined) next.cadenceFrames = modifier.cadenceFrames;
  if (modifier.projectileRadiusScale !== undefined) {
    next.projectileRadiusScale = (next.projectileRadiusScale ?? 1) * modifier.projectileRadiusScale;
  }
  if (modifier.spread !== undefined) next.spread = Math.max(next.spread ?? 0, modifier.spread);
  if (modifier.damageMultiplier !== undefined) {
    next.damageMultiplier = (next.damageMultiplier ?? 1) * modifier.damageMultiplier;
  }
  if (modifier.projectileBehavior) {
    next.projectileBehavior = mergeProjectileBehavior(next.projectileBehavior, modifier.projectileBehavior);
  }

  return next;
}

function scaleModifierForUpgrade(modifier: WeaponTarjetModifier, level: number): WeaponTarjetModifier {
  const upgradeLevel = clampWeaponTarjetUpgradeLevel(level);
  if (upgradeLevel <= 0) return modifier;

  const next: WeaponTarjetModifier = {
    ...modifier,
    projectileBehavior: modifier.projectileBehavior ? { ...modifier.projectileBehavior } : undefined,
  };

  next.damageMultiplier = (next.damageMultiplier ?? 1) * (1 + upgradeLevel * 0.035);

  if (next.cadenceFrames !== undefined) {
    next.cadenceFrames = Math.max(1, next.cadenceFrames - Math.floor((upgradeLevel + 1) / 2));
  }

  if (next.projectileBehavior?.seekRange !== undefined) {
    next.projectileBehavior.seekRange += upgradeLevel * 14;
  }
  if (next.projectileBehavior?.turnRate !== undefined) {
    next.projectileBehavior.turnRate += upgradeLevel * 0.008;
  }
  if (next.projectileBehavior?.explosionRadius !== undefined) {
    next.projectileBehavior.explosionRadius += upgradeLevel * 5;
  }
  if (next.projectileBehavior?.explosionDamageScale !== undefined) {
    next.projectileBehavior.explosionDamageScale += upgradeLevel * 0.014;
  }
  if (next.projectileBehavior?.beamDuration !== undefined) {
    next.projectileBehavior.beamDuration += upgradeLevel;
  }
  if (next.projectileBehavior?.beamTickDamageScale !== undefined) {
    next.projectileBehavior.beamTickDamageScale += upgradeLevel * 0.008;
  }
  if (next.projectileBehavior?.beamRange !== undefined) {
    next.projectileBehavior.beamRange += upgradeLevel * 14;
  }

  return next;
}

export function composeFirePatternWithTarjets(
  basePattern: FirePatternConfig,
  tarjetIds: WeaponTarjetId[],
  tarjetUpgrades: Record<WeaponTarjetId, number> = {},
): FirePatternConfig {
  return tarjetIds.reduce<FirePatternConfig>((pattern, tarjetId) => {
    const tarjet = getWeaponTarjet(tarjetId);
    if (!tarjet?.firePatternModifier) return pattern;
    return applyModifier(pattern, scaleModifierForUpgrade(tarjet.firePatternModifier, tarjetUpgrades[tarjetId]));
  }, { ...basePattern, damageMultiplier: basePattern.damageMultiplier ?? 1 });
}

export function resolveWeaponFirePattern(config: Pick<RobotConfig, 'parts' | 'weaponFrame' | 'weaponTarjets' | 'weaponTarjetUpgrades'>): FirePatternConfig | undefined {
  const frame = resolveWeaponFrame(config);
  if (!frame) return undefined;

  const tarjetIds = resolveWeaponTarjetIds(config, frame);
  return composeFirePatternWithTarjets(frame.basePattern, tarjetIds, config.weaponTarjetUpgrades);
}

export function getWeaponReadout(config: Pick<RobotConfig, 'parts' | 'weaponFrame' | 'weaponTarjets' | 'weaponTarjetUpgrades'>): WeaponReadout | null {
  const frame = resolveWeaponFrame(config);
  if (!frame) return null;

  const tarjetIds = resolveWeaponTarjetIds(config, frame);
  const tarjets = tarjetIds
    .map(id => getWeaponTarjet(id))
    .filter((tarjet): tarjet is WeaponTarjetDefinition => Boolean(tarjet))
    .map(tarjet => {
      const level = getWeaponTarjetUpgradeLevel(config, tarjet.id);
      const effectLabels = getWeaponTarjetUpgradeEffectLabels(tarjet.id, level);
      return {
        id: tarjet.id,
        name: tarjet.name,
        kind: tarjet.kind,
        description: tarjet.description,
        level,
        nextUpgradeCost: level >= MAX_WEAPON_TARJET_UPGRADE_LEVEL ? null : getWeaponTarjetUpgradeCost(level),
        currentUpgradeEffects: effectLabels.current,
        nextUpgradeEffects: effectLabels.next,
      };
    });

  return {
    frameId: frame.id,
    frameName: frame.name,
    tarjetSlots: frame.tarjetSlots,
    usedSlots: tarjets.length,
    tarjets,
    doctrineLabels: [
      'Lejos: precisión',
      'Presión: cadencia',
      'Enjambre: saturación',
    ],
  };
}
