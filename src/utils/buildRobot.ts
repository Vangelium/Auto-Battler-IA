/**
 * buildRobot.ts
 *
 * Fuente de verdad para traducir piezas equipadas → stats finales + habilidades.
 * Se llama en SetupScreen antes de hacer deploy y al guardar un blueprint.
 *
 * Reglas de aplicación:
 *  - MOVIMIENTO: sobreescribe speed y radius
 *  - ARMA:       sobreescribe damage y cooldown; determina weaponType y locomotionType
 *  - SISTEMA:    suma hp bonus; puede modificar evasion/aggressiveness
 *  - Habilidades ACTIVE de cada pieza se añaden a robotAbilities (sin duplicados)
 *  - Habilidades PASSIVE se registran en passiveAbilities para que Arena las aplique
 */

import type { RobotConfig } from '../types';
import { PARTS_DB } from '../data/partsData';
import {
  createWeaponFrameConfig,
  resolveWeaponFirePattern,
  resolveWeaponTarjetIds,
} from '../game/WeaponTarjetEngine';

const PART_ID_ALIASES: Record<string, string> = {
  prot_light: 'part_radar',
  prot_med: 'part_stasis',
  prot_heavy: 'part_stasis',
  wpn_fast: 'part_blaster',
  wpn_balanced: 'part_blaster',
  wpn_heavy: 'part_gauss',
  mov_treads: 'part_orugas',
  mov_thrusters: 'part_propulsores',
  mov_legs: 'part_spider_legs',
};

export function normalizePartId(partId?: string | null): string | undefined {
  if (!partId) return undefined;
  return PART_ID_ALIASES[partId] ?? partId;
}

// Mapa de ID de pieza → tipo de arma para Arena
const WEAPON_TYPE_MAP: Record<string, 'blaster' | 'plasma' | 'gauss'> = {
  part_blaster:        'blaster',
  part_assassin_blade: 'blaster',
  part_plasma:         'plasma',
  part_kinetic_cannon: 'gauss',
  part_gauss:          'gauss',
};

// Mapa de ID de pieza → tipo de locomoción para Arena
const LOCO_TYPE_MAP: Record<string, 'tracks' | 'thrusters' | 'bipedal'> = {
  part_orugas:          'tracks',
  part_propulsores:     'thrusters',
  part_spider_legs:     'bipedal',
  part_quantum_thruster:'thrusters',
};

// Mapa de ID de pieza → tipo de chasis para Arena
const CHASSIS_TYPE_MAP: Record<string, 'light' | 'standard' | 'heavy'> = {
  part_orugas:          'heavy',
  part_propulsores:     'light',
  part_spider_legs:     'light',
  part_quantum_thruster:'light',
};

// Radio base por tipo de chasis — nunca se acumula
const BASE_RADIUS_MAP: Record<string, number> = {
  heavy:    9,
  standard: 7,
  light:    5,
};

const DEFAULT_PARTS_BY_ARCHETYPE: Record<string, NonNullable<RobotConfig['parts']>> = {
  tank: {
    system: 'part_stasis',
    weapon: 'part_gauss',
    movement: 'part_orugas',
  },
  agile: {
    system: 'part_phase_shield',
    weapon: 'part_blaster',
    movement: 'part_propulsores',
  },
  stalker: {
    system: 'part_cloak_module',
    weapon: 'part_assassin_blade',
    movement: 'part_spider_legs',
  },
  medic: {
    system: 'part_nanobot_hive',
    weapon: 'part_blaster',
    movement: 'part_spider_legs',
  },
  balanced: {
    system: 'part_radar',
    weapon: 'part_plasma',
    movement: 'part_spider_legs',
  },
};

function inferDefaultParts(base: RobotConfig): RobotConfig['parts'] | undefined {
  const identity = `${base.id} ${base.classId} ${base.name}`.toLowerCase();
  const archetype = Object.keys(DEFAULT_PARTS_BY_ARCHETYPE).find(key => identity.includes(key));
  return archetype ? DEFAULT_PARTS_BY_ARCHETYPE[archetype] : undefined;
}

/**
 * Aplica las piezas equipadas al RobotConfig base y devuelve un nuevo config
 * con stats y habilidades correctamente derivados.
 *
 * IMPORTANTE: siempre parte de los valores BASE del chasis, nunca del config
 * ya modificado, para evitar acumulación al guardar varias veces.
 */
export function applyPartsToConfig(base: RobotConfig): RobotConfig {
  const rawParts = base.parts ?? inferDefaultParts(base);
  const parts = rawParts
    ? {
        system: normalizePartId(rawParts.system),
        weapon: normalizePartId(rawParts.weapon),
        movement: normalizePartId(rawParts.movement),
      }
    : undefined;
  if (!parts) return base;

  const result: RobotConfig = { ...base, parts };
  const abilities: string[] = [];
  const passives: string[] = [];

  // ── SISTEMA ────────────────────────────────────────────────────────────────
  const systemPart = parts.system ? PARTS_DB[parts.system] : null;
  if (systemPart) {
    const s = systemPart.stats;
    // HP: suma sobre el health BASE del config (no el ya modificado)
    if (s.hp)  result.health = (base.health || 100) + s.hp;
    if (s.eva) result.evasion = Math.min(1, (base.evasion || 0.5) + s.eva);
    if (s.agr) result.aggressiveness = Math.min(1, (base.aggressiveness || 0.5) + s.agr);

    if (systemPart.activeAbility.type === 'ACTIVE') {
      abilities.push(systemPart.activeAbility.id);
    } else {
      passives.push(systemPart.activeAbility.id);
    }
  }

  // ── ARMA ───────────────────────────────────────────────────────────────────
  const weaponPart = parts.weapon ? PARTS_DB[parts.weapon] : null;
  if (weaponPart) {
    const s = weaponPart.stats;
    if (s.dmg !== undefined) result.damage   = s.dmg;
    if (s.cd  !== undefined) result.cooldown = s.cd;

    const wt = WEAPON_TYPE_MAP[weaponPart.id];
    if (wt) result.weaponType = wt;

    const weaponFrame = createWeaponFrameConfig(weaponPart.id, base.weaponTarjets ?? base.weaponFrame?.installedTarjets);
    if (weaponFrame) {
      result.weaponFrame = weaponFrame;
      result.weaponTarjets = resolveWeaponTarjetIds(result);
    }

    const firePattern = resolveWeaponFirePattern(result);
    if (firePattern) result.firePattern = { ...firePattern };

    if (weaponPart.activeAbility.type === 'ACTIVE') {
      abilities.push(weaponPart.activeAbility.id);
    } else {
      passives.push(weaponPart.activeAbility.id);
    }
  }

  // ── MOVIMIENTO ─────────────────────────────────────────────────────────────
  const movePart = parts.movement ? PARTS_DB[parts.movement] : null;
  if (movePart) {
    const s = movePart.stats;
    if (s.spd !== undefined) result.speed = s.spd;

    const lt = LOCO_TYPE_MAP[movePart.id];
    if (lt) result.locomotionType = lt;

    const ct = CHASSIS_TYPE_MAP[movePart.id];
    if (ct) {
      result.chassisType = ct;
      // Radius siempre desde el mapa base, nunca acumulado
      result.radius = BASE_RADIUS_MAP[ct] ?? 7;
    }

    if (movePart.activeAbility.type === 'ACTIVE') {
      abilities.push(movePart.activeAbility.id);
    } else {
      passives.push(movePart.activeAbility.id);
    }
  }

  // Guardar habilidades sin duplicados
  result.robotAbilities = [...new Set(abilities)];
  result.passiveAbilities = [...new Set(passives)];

  return result;
}
