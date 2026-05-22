import {
  ABILITY_SYNERGIES,
  DEFAULT_SYNERGY_WINDOW_MS,
} from '../data/abilitySynergies';
import type { AbilitySynergyDefinition } from '../data/abilitySynergies';
import { spawnAreaControlVisual, type AreaControlVisualKind } from '../game/AreaControlVisualFeedback';
import { CombatFeedback } from '../game/CombatFeedback';
import type { CombatEventInput } from '../game/CombatEventBus';
import { spawnMuzzleFlashVisual } from '../game/OffensiveVisualFeedback';
import { GlobalRNG } from '../shared/deterministicRNG';
import { Particle, Projectile, RobotState } from '../types';

interface AbilityComboArgs {
  robot: RobotState;
  abilityId: string;
  allUnits: RobotState[];
  target: RobotState | null;
  targetAngle: number;
  particles: Particle[];
  projectiles: Projectile[];
  addFloatingText: (x: number, y: number, text: string, color: string) => void;
  onLog: (msg: string, type: 'info' | 'combat' | 'learning') => void;
  recordDamage: (attacker: RobotState, defender: RobotState, amount: number) => void;
}

interface AbilityComboResult {
  id: string;
  name: string;
  events: CombatEventInput[];
}

interface SynergyEffectResult {
  triggered: boolean;
  count: number;
  x: number;
  y: number;
}

function wasUsedRecently(
  robot: RobotState,
  abilityIds: string[],
  windowMs: number,
  now: number
): boolean {
  return (robot.recentActions || []).some(action =>
    abilityIds.includes(action.abilityId) &&
    now - action.timestamp <= windowMs
  );
}

function activeEnemiesFor(robot: RobotState, allUnits: RobotState[]): RobotState[] {
  return allUnits.filter(unit =>
    unit.team !== robot.team &&
    unit.currentHealth > 0 &&
    unit.state === 'ACTIVE'
  );
}

function controlVisualKindForSynergy(id: string): AreaControlVisualKind | null {
  if (id === 'implosion_controlada') return 'implosion';
  if (id === 'contra_pulso') return 'counterPulse';
  return null;
}

function centerFor(
  center: 'caster' | 'targetOrCaster',
  robot: RobotState,
  target: RobotState | null
): RobotState {
  return center === 'targetOrCaster' ? target || robot : robot;
}

function applySynergyEffect(
  synergy: AbilitySynergyDefinition,
  args: AbilityComboArgs,
  enemies: RobotState[]
): SynergyEffectResult {
  const { robot, abilityId, allUnits, target, targetAngle, projectiles, particles, recordDamage } = args;
  const effect = synergy.effect;

  switch (effect.type) {
    case 'area_damage': {
      const epicenter = centerFor(effect.center, robot, target);
      const damage = effect.damageByAbility?.[abilityId] ?? effect.damage;
      let hits = 0;

      enemies.forEach(enemy => {
        const distance = Math.hypot(enemy.x - epicenter.x, enemy.y - epicenter.y);
        if (distance <= effect.radius) {
          enemy.currentHealth -= damage;
          enemy.damageFlashTimer = effect.damageFlashFrames;
          enemy.currentEntropy = Math.min(1, (enemy.currentEntropy || 0) + effect.entropyGain);
          recordDamage(robot, enemy, damage);
          hits++;
        }
      });

      return {
        triggered: !effect.requiresHits || hits > 0,
        count: hits,
        x: epicenter.x,
        y: epicenter.y,
      };
    }

    case 'self_buff': {
      robot.overload = Math.min(100, (robot.overload || 0) + effect.overloadGain);
      if (effect.resetWeaponCooldown) {
        robot.currentCooldown = 0;
      }

      const mutableRobot = robot as RobotState & Record<string, number>;
      Object.entries(effect.timers).forEach(([timerId, frames]) => {
        mutableRobot[timerId] = frames;
      });

      return {
        triggered: true,
        count: 1,
        x: robot.x,
        y: robot.y,
      };
    }

    case 'radial_disrupt': {
      let disrupted = 0;
      enemies.forEach(enemy => {
        const dx = enemy.x - robot.x;
        const dy = enemy.y - robot.y;
        const distance = Math.max(1, Math.hypot(dx, dy));
        if (distance <= effect.radius) {
          enemy.x += (dx / distance) * effect.pushDistance;
          enemy.y += (dy / distance) * effect.pushDistance;
          enemy.currentCooldown += effect.cooldownPenalty;
          disrupted++;
        }
      });

      return {
        triggered: !effect.requiresHits || disrupted > 0,
        count: disrupted,
        x: robot.x,
        y: robot.y,
      };
    }

    case 'ally_pulse': {
      const allies = allUnits.filter(unit =>
        unit.team === robot.team &&
        unit.currentHealth > 0 &&
        Math.hypot(unit.x - robot.x, unit.y - robot.y) <= effect.radius
      );

      allies.forEach(ally => {
        const maxHp = ally.health || 100;
        ally.currentHealth = Math.min(maxHp, ally.currentHealth + effect.heal);
        ally.morale = Math.min(1, (ally.morale || 0.5) + effect.moraleGain);
      });

      return {
        triggered: !effect.requiresHits || allies.length > 0,
        count: allies.length,
        x: robot.x,
        y: robot.y,
      };
    }

    case 'projectile': {
      projectiles.push({
        id: `${effect.idPrefix}_${Date.now()}_${GlobalRNG.random().toString(36).slice(2, 7)}`,
        x: robot.x + Math.cos(targetAngle) * (robot.radius + 4),
        y: robot.y + Math.sin(targetAngle) * (robot.radius + 4),
        vx: Math.cos(targetAngle) * effect.speed,
        vy: Math.sin(targetAngle) * effect.speed,
        damage: robot.damage * effect.damageMultiplier,
        ownerId: robot.id,
        active: true,
        life: effect.life,
        color: effect.color,
        radius: effect.radius,
        weaponType: robot.weaponType,
      });
      spawnMuzzleFlashVisual({
        shooter: robot,
        particles,
        weaponType: robot.weaponType,
        angle: targetAngle,
        power: 1.45,
      });

      return {
        triggered: true,
        count: 1,
        x: robot.x,
        y: robot.y,
      };
    }
  }
}

export class AbilityComboEngine {
  static tryTrigger(args: AbilityComboArgs): AbilityComboResult | null {
    const { robot, abilityId, allUnits, particles, addFloatingText, onLog } = args;
    const now = Date.now();
    const enemies = activeEnemiesFor(robot, allUnits);

    for (const synergy of ABILITY_SYNERGIES) {
      if (!synergy.triggerAbilityIds.includes(abilityId)) continue;

      const windowMs = synergy.windowMs ?? DEFAULT_SYNERGY_WINDOW_MS;
      if (!wasUsedRecently(robot, synergy.requiredRecentAbilityIds, windowMs, now)) continue;

      const result = applySynergyEffect(synergy, args, enemies);
      if (!result.triggered) continue;

      CombatFeedback.showSynergy({
        particles,
        addFloatingText,
        feedback: synergy.feedback,
        x: result.x,
        y: result.y,
      });
      const controlVisualKind = controlVisualKindForSynergy(synergy.id);
      if (controlVisualKind) {
        const radius = (synergy.effect as { radius?: number }).radius ?? 180;
        spawnAreaControlVisual({
          caster: robot,
          particles,
          controlKind: controlVisualKind,
          radius,
          centerX: result.x,
          centerY: result.y,
          affectedUnits: enemies.filter(enemy =>
            Math.hypot(enemy.x - result.x, enemy.y - result.y) <= radius
          ),
        });
      }
      const message = CombatFeedback.formatLog(synergy.feedback.logTemplate, robot.name, result.count);
      onLog(message, 'combat');

      return {
        id: synergy.id,
        name: synergy.name,
        events: [{
          type: 'synergy_triggered',
          sourceId: robot.id,
          sourceName: robot.name,
          abilityId,
          comboId: synergy.id,
          comboName: synergy.name,
          value: result.count,
          message,
          tags: ['ability_synergy'],
        }],
      };
    }

    return null;
  }
}
