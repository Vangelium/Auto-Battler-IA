import { TacticalScribe } from '../ai/TacticalScribe';
import { GlobalRNG } from '../shared/deterministicRNG';
import type { AIBrain } from '../utils/AIBrain';
import { AudioEcology } from '../utils/AudioEcology';
import type { Debris, Obstacle, Particle, Projectile, RobotState } from '../types';
import { BattleStatsRecorder } from './BattleStatsRecorder';
import {
  spawnShieldAbsorbVisual,
  spawnShieldBreakVisual,
} from './ShieldVisualFeedback';
import {
  spawnProjectileImpactVisual,
  spawnProjectileTrailVisual,
} from './OffensiveVisualFeedback';
import { absorbWithNanoShieldTarjet } from './NanoShieldTarjetEngine';
import {
  applyHomingGuidance,
  attachBeamLink,
  resolveBeamTick,
  resolveExplosionHits,
} from './ProjectileBehaviorSystem';
import { projectileIntersectsTarget } from './ProjectileAimTuning';

interface ProjectileCombatContext {
  canvasWidth: number;
  canvasHeight: number;
  projectiles: Projectile[];
  activeUnits: RobotState[];
  obstacles: Obstacle[];
  debris: Debris[];
  particles: Particle[];
  brains: Map<string, AIBrain>;
  wave: number;
  addFloatingText: (x: number, y: number, text: string, color: string) => void;
  onLog: (msg: string, type: 'info' | 'combat' | 'learning') => void;
  removeObstacle: (id: string) => void;
}

interface ProjectileCombatResult {
  screenShake: number | null;
  globalRedFlash: number | null;
}

interface PlayerDamageFeedbackInput {
  targetTeam?: string;
  damage: number;
  targetHealth: number;
}

export function getPlayerDamageFeedback(input: PlayerDamageFeedbackInput): ProjectileCombatResult {
  if (input.targetTeam !== 'player') {
    return { screenShake: null, globalRedFlash: null };
  }

  const damagePercent = input.damage / Math.max(1, input.targetHealth);
  if (damagePercent > 0.3) {
    return { screenShake: 18, globalRedFlash: 15 };
  }

  return { screenShake: 5, globalRedFlash: null };
}

function pointInsideObstacle(x: number, y: number, obs: Obstacle): boolean {
  if (obs.shape === 'triangle' && obs.vertices) {
    let isInside = false;
    const vertices = obs.vertices;
    for (let i = 0, j = vertices.length - 1; i < vertices.length; j = i++) {
      const xi = vertices[i].x;
      const yi = vertices[i].y;
      const xj = vertices[j].x;
      const yj = vertices[j].y;
      const intersect = ((yi > y) !== (yj > y)) && (x < ((xj - xi) * (y - yi)) / (yj - yi) + xi);
      if (intersect) isInside = !isInside;
    }
    return isInside;
  }

  return x > obs.x && x < obs.x + obs.width && y > obs.y && y < obs.y + obs.height;
}

function spawnDebris(debris: Debris[], obstacle: Obstacle) {
  for (let i = 0; i < 5; i++) {
    debris.push({
      id: GlobalRNG.random().toString(),
      x: obstacle.x + obstacle.width / 2,
      y: obstacle.y + obstacle.height / 2,
      vx: (GlobalRNG.random() - 0.5) * 10,
      vy: (GlobalRNG.random() - 0.5) * 10,
      size: GlobalRNG.random() * 10 + 5,
      life: 300,
      maxLife: 300,
      angle: GlobalRNG.random() * Math.PI * 2,
      vAngle: (GlobalRNG.random() - 0.5) * 0.2,
      color: '#9CA3AF',
    });
  }
}

function spawnDeflectParticles(particles: Particle[], projectile: Projectile) {
  for (let i = 0; i < 4; i++) {
    particles.push({
      x: projectile.x,
      y: projectile.y,
      vx: (GlobalRNG.random() - 0.5) * 5,
      vy: (GlobalRNG.random() - 0.5) * 5,
      life: 1,
      decay: GlobalRNG.random() * 0.05 + 0.05,
      color: '#a8a29e',
      size: GlobalRNG.random() * 3 + 2,
    });
  }
}

function spawnShieldBreakParticles(particles: Particle[], target: RobotState, color: string, count: number, speed: number) {
  for (let i = 0; i < count; i++) {
    particles.push({
      x: target.x + (GlobalRNG.random() - 0.5) * 20,
      y: target.y + (GlobalRNG.random() - 0.5) * 20,
      vx: (GlobalRNG.random() - 0.5) * speed,
      vy: (GlobalRNG.random() - 0.5) * speed,
      life: 1,
      decay: 0.05,
      color,
      size: 3,
    });
  }
}

function spawnDamageParticles(particles: Particle[], projectile: Projectile) {
  for (let i = 0; i < 6; i++) {
    particles.push({
      x: projectile.x,
      y: projectile.y,
      vx: (GlobalRNG.random() - 0.5) * 8,
      vy: (GlobalRNG.random() - 0.5) * 8,
      life: 1,
      decay: GlobalRNG.random() * 0.05 + 0.05,
      color: '#ef4444',
      size: GlobalRNG.random() * 3 + 2,
    });
  }
}

function spawnExplosionFractureVisual(particles: Particle[], projectile: Projectile) {
  const radius = Math.max(34, projectile.projectileBehavior?.explosionRadius ?? 58);
  particles.push({
    x: projectile.x,
    y: projectile.y,
    vx: 0,
    vy: 0,
    life: 0.82,
    decay: 0.052,
    color: projectile.color || '#f97316',
    size: Math.max(12, radius * 0.18),
    maxSize: radius * 1.15,
    lineWidth: 1.8,
    kind: 'hex',
    sides: 3,
    rotation: GlobalRNG.random() * Math.PI,
  });

  for (let i = 0; i < 9; i += 1) {
    const angle = (i / 9) * Math.PI * 2 + GlobalRNG.random() * 0.22;
    particles.push({
      x: projectile.x,
      y: projectile.y,
      vx: Math.cos(angle) * (2.2 + GlobalRNG.random() * 3.4),
      vy: Math.sin(angle) * (2.2 + GlobalRNG.random() * 3.4),
      life: 0.72,
      decay: 0.06,
      color: i % 2 === 0 ? '#fed7aa' : (projectile.color || '#fb923c'),
      size: 2.4 + GlobalRNG.random() * 2.2,
      kind: 'shard',
      rotation: angle,
    });
  }
}

function spawnBeamLinkVisual(particles: Particle[], owner: RobotState, target: RobotState, projectile: Projectile, damage: number) {
  const intensity = Math.max(0.35, Math.min(1.45, damage / Math.max(1, target.health) * 5));
  particles.push({
    x: owner.x,
    y: owner.y,
    endX: target.x,
    endY: target.y,
    vx: 0,
    vy: 0,
    life: 0.58,
    decay: 0.085,
    color: projectile.color || '#a78bfa',
    size: 2 + intensity,
    lineWidth: 1.8 + intensity,
    kind: 'beam',
  });

  particles.push({
    x: target.x,
    y: target.y,
    vx: 0,
    vy: 0,
    life: 0.5,
    decay: 0.07,
    color: '#f0abfc',
    size: Math.max(5, target.radius * 0.26),
    maxSize: Math.max(18, target.radius * (0.95 + intensity)),
    lineWidth: 1.4,
    kind: 'hex',
    sides: 3,
    rotation: Math.atan2(target.y - owner.y, target.x - owner.x),
  });
}

function getStressLevel(robot: RobotState): number {
  if (robot.team !== 'player') return 0;

  const traumaPressure = Math.max(0, robot.trauma || 0) / 4;
  const moralePressure = Math.max(0, 1 - (robot.morale ?? 1)) * 0.25;
  const entropyPressure = Math.max(0, robot.currentEntropy || 0) * 0.15;

  return Math.max(0, Math.min(1, traumaPressure + moralePressure + entropyPressure));
}

function hasOrgan(robot: RobotState, organId: string): boolean {
  return robot.organs?.some(organ => organ.id === organId) ?? false;
}

function hasOrganProfile(robot: RobotState, profile: string): boolean {
  return robot.organs?.some(organ => organ.behaviorProfile === profile) ?? false;
}

function applyOrganDamageReduction(
  target: RobotState,
  incomingDamage: number,
  particles: Particle[],
  addFloatingText: ProjectileCombatContext['addFloatingText']
): number {
  if (!hasOrgan(target, 'org_placas_quitinosas')) return incomingDamage;

  const reduction = 0.18;
  const reducedDamage = incomingDamage * (1 - reduction);

  if (GlobalRNG.random() < 0.35) {
    addFloatingText(target.x, target.y - 26, 'PLACA -18%', '#cbd5e1');
  }

  for (let i = 0; i < 5; i++) {
    particles.push({
      x: target.x + (GlobalRNG.random() - 0.5) * target.radius * 2,
      y: target.y + (GlobalRNG.random() - 0.5) * target.radius * 2,
      vx: (GlobalRNG.random() - 0.5) * 2.4,
      vy: (GlobalRNG.random() - 0.5) * 2.4,
      life: 0.7,
      decay: 0.045,
      color: '#94a3b8',
      size: GlobalRNG.random() * 2 + 2,
    });
  }

  return reducedDamage;
}

function triggerSporeCloud(
  target: RobotState,
  activeUnits: RobotState[],
  particles: Particle[],
  addFloatingText: ProjectileCombatContext['addFloatingText'],
  onLog: ProjectileCombatContext['onLog']
) {
  if (!hasOrgan(target, 'org_generador_esporas') && !hasOrganProfile(target, 'parasitic')) return;
  if (((target as any).sporeCloudCooldown || 0) > 0) return;

  (target as any).sporeCloudCooldown = 180;
  const radius = 165;
  const affected = activeUnits.filter(unit =>
    unit.id !== target.id &&
    unit.currentHealth > 0 &&
    !(unit.team && target.team && unit.team === target.team) &&
    Math.hypot(unit.x - target.x, unit.y - target.y) <= radius
  );

  affected.forEach(unit => {
    (unit as any).slowTimer = Math.max((unit as any).slowTimer || 0, 120);
    if (GlobalRNG.random() < 0.25) {
      addFloatingText(unit.x, unit.y - 18, 'ESPORAS', '#84cc16');
    }
  });

  if (affected.length > 0) {
    addFloatingText(target.x, target.y - 30, 'NUBE DE ESPORAS', '#a3e635');
    if (GlobalRNG.random() < 0.25) {
      onLog(`[BIO] ${target.name} libera una nube de esporas y ralentiza enemigos cercanos.`, 'combat');
    }
  }

  for (let i = 0; i < 22; i++) {
    const angle = (i / 22) * Math.PI * 2;
    const distance = 35 + GlobalRNG.random() * radius * 0.45;
    particles.push({
      x: target.x + Math.cos(angle) * distance,
      y: target.y + Math.sin(angle) * distance,
      vx: Math.cos(angle) * (0.5 + GlobalRNG.random() * 1.4),
      vy: Math.sin(angle) * (0.5 + GlobalRNG.random() * 1.4),
      life: 0.95,
      decay: 0.018,
      color: GlobalRNG.random() > 0.4 ? '#84cc16' : '#bef264',
      size: 2 + GlobalRNG.random() * 4,
    });
  }
}

function tryGhostDodge(
  owner: RobotState,
  target: RobotState,
  projectile: Projectile,
  particles: Particle[],
  addFloatingText: ProjectileCombatContext['addFloatingText'],
  onLog: ProjectileCombatContext['onLog']
): boolean {
  const stressLevel = getStressLevel(target);
  const isGlitched = target.cognitiveSignature === 'GLITCHED';
  const hasPhantomOrgan = hasOrganProfile(target, 'phantom');

  if (!isGlitched && !hasPhantomOrgan && stressLevel < 0.12) return false;

  const evasion = Math.max(0, target.evasion || 0);
  const dodgeChance = Math.min(
    0.42,
    (isGlitched ? 0.14 : 0) +
    (hasPhantomOrgan ? 0.12 : 0) +
    stressLevel * 0.16 +
    Math.min(evasion, 1.5) * 0.05
  );

  if (GlobalRNG.random() >= dodgeChance) return false;

  projectile.active = false;
  owner.currentTargetId = undefined;
  owner.currentCooldown = Math.max(owner.currentCooldown, Math.min(owner.cooldown, 12));
  (target as any).ghostDodgeTimer = 18;

  for (let i = 0; i < 7; i++) {
    particles.push({
      x: target.x + (GlobalRNG.random() - 0.5) * target.radius * 2,
      y: target.y + (GlobalRNG.random() - 0.5) * target.radius * 2,
      vx: (GlobalRNG.random() - 0.5) * 4,
      vy: (GlobalRNG.random() - 0.5) * 4,
      life: 0.8,
      decay: 0.05,
      color: isGlitched ? '#c084fc' : hasPhantomOrgan ? '#67e8f9' : '#22d3ee',
      size: GlobalRNG.random() * 3 + 2,
    });
  }

  addFloatingText(target.x, target.y - 22, hasPhantomOrgan ? 'PREVISION' : 'ECO FALSO', isGlitched ? '#c084fc' : '#22d3ee');
  if (GlobalRNG.random() < 0.25) {
    onLog(`[IA] ${target.name} proyecta un eco falso y desvía el disparo.`, 'combat');
  }

  return true;
}

function shareHiveDamage(
  owner: RobotState,
  target: RobotState,
  activeUnits: RobotState[],
  particles: Particle[],
  addFloatingText: ProjectileCombatContext['addFloatingText'],
  incomingDamage: number
): number {
  if ((target.hiveCompatibility || 0) <= 0.5) return incomingDamage;

  const linkedAllies = activeUnits.filter(unit =>
    unit.team === target.team &&
    unit.id !== target.id &&
    (unit.hiveCompatibility || 0) > 0.5 &&
    Math.hypot(unit.x - target.x, unit.y - target.y) < 250 &&
    unit.currentHealth > 0
  );

  if (linkedAllies.length === 0) return incomingDamage;

  const bestAlly = linkedAllies.sort((a, b) =>
    Math.hypot(a.x - target.x, a.y - target.y) -
    Math.hypot(b.x - target.x, b.y - target.y)
  )[0];

  const splitDamage = incomingDamage * 0.5;
  bestAlly.currentHealth -= splitDamage;
  bestAlly.damageFlashTimer = 10;
  BattleStatsRecorder.recordDamage(owner, bestAlly, splitDamage);

  particles.push({
    x: (target.x + bestAlly.x) / 2,
    y: (target.y + bestAlly.y) / 2,
    vx: GlobalRNG.random() - 0.5,
    vy: GlobalRNG.random() - 0.5,
    life: 0.8,
    decay: 0.04,
    color: '#fbbf24',
    size: 5,
  });

  if (GlobalRNG.random() < 0.2) {
    addFloatingText(target.x, target.y - 15, 'HIVE-LINK', '#fbbf24');
  }

  return incomingDamage - splitDamage;
}

function absorbWithPhaseBarrier(
  target: RobotState,
  finalDamage: number,
  projectile: Projectile,
  particles: Particle[],
  addFloatingText: ProjectileCombatContext['addFloatingText']
): number {
  if (!(target as any).phaseShieldActive || (target as any).phaseShieldHp <= 0) return finalDamage;

  const absorbed = Math.min(finalDamage, (target as any).phaseShieldHp);
  (target as any).phaseShieldHp -= absorbed;
  const remainingDamage = finalDamage - absorbed;

  if ((target as any).phaseShieldHp <= 0) {
    target.overload = Math.min(100, (target.overload || 0) + 30);
    (target as any).phaseShieldActive = false;
    addFloatingText(target.x, target.y - 25, 'BARRERA ROTA +OVR', '#818cf8');
    spawnShieldBreakVisual({
      target,
      particles,
      shieldKind: 'phase',
      impactX: projectile.x,
      impactY: projectile.y,
    });
    spawnShieldBreakParticles(particles, target, '#818cf8', 10, 6);
  } else {
    spawnShieldAbsorbVisual({
      target,
      particles,
      shieldKind: 'phase',
      absorbedDamage: absorbed,
      impactX: projectile.x,
      impactY: projectile.y,
    });
    addFloatingText(target.x, target.y - 20, `BARRERA -${absorbed.toFixed(0)}`, '#818cf8');
  }

  return remainingDamage;
}

function absorbWithStasisShield(
  target: RobotState,
  finalDamage: number,
  projectile: Projectile,
  particles: Particle[],
  addFloatingText: ProjectileCombatContext['addFloatingText']
): number {
  if (!(target as any).stasisShieldActive || (target as any).stasisShieldHp <= 0) return finalDamage;

  const absorbed = Math.min(finalDamage, (target as any).stasisShieldHp);
  (target as any).stasisShieldHp -= absorbed;
  const remainingDamage = finalDamage - absorbed;

  if ((target as any).stasisShieldHp <= 0) {
    (target as any).stasisShieldActive = false;
    addFloatingText(target.x, target.y - 25, 'ESTASIS ROTO', '#0ea5e9');
    spawnShieldBreakVisual({
      target,
      particles,
      shieldKind: 'stasis',
      impactX: projectile.x,
      impactY: projectile.y,
    });
    spawnShieldBreakParticles(particles, target, '#0ea5e9', 8, 5);
  } else {
    spawnShieldAbsorbVisual({
      target,
      particles,
      shieldKind: 'stasis',
      absorbedDamage: absorbed,
      impactX: projectile.x,
      impactY: projectile.y,
    });
    addFloatingText(target.x, target.y - 20, `ESTASIS -${absorbed.toFixed(0)}`, '#0ea5e9');
  }

  return remainingDamage;
}

function applyLearningAfterHit(
  owner: RobotState,
  target: RobotState,
  onLog: ProjectileCombatContext['onLog']
) {
  if ((owner.learningPenaltyTimer || 0) <= 0) {
    const oldAgg = owner.aggressiveness;
    const oldEva = owner.evasion;
    owner.aggressiveness = Math.min(1, owner.aggressiveness + 0.05);
    owner.evasion = Math.max(0, owner.evasion - 0.02);
    if (owner.aggressiveness !== oldAgg || owner.evasion !== oldEva) {
      onLog(`[IA] ${owner.name}: Impacto confirmado. Agresividad +${(owner.aggressiveness - oldAgg).toFixed(2)}, Evasion ${(owner.evasion - oldEva).toFixed(2)}`, 'learning');
    }
  }

  if ((target.learningPenaltyTimer || 0) <= 0) {
    const oldEva = target.evasion;
    const oldAgg = target.aggressiveness;
    target.evasion = Math.min(1, target.evasion + 0.05);
    target.aggressiveness = Math.max(0, target.aggressiveness - 0.02);
    if (target.evasion !== oldEva || target.aggressiveness !== oldAgg) {
      onLog(`[IA] ${target.name}: Dano recibido. Evasion +${(target.evasion - oldEva).toFixed(2)}, Agresividad ${(target.aggressiveness - oldAgg).toFixed(2)}`, 'learning');
    }
  }
}

export class ProjectileCombatSystem {
  static update(ctx: ProjectileCombatContext): ProjectileCombatResult {
    const {
      canvasWidth,
      canvasHeight,
      projectiles,
      activeUnits,
      obstacles,
      debris,
      particles,
      brains,
      wave,
      addFloatingText,
      onLog,
      removeObstacle,
    } = ctx;
    const expiredProjectiles: string[] = [];
    let screenShake: number | null = null;
    let globalRedFlash: number | null = null;

    projectiles.forEach(projectile => {
      if (!projectile.active) return;

      const projectileOwner = activeUnits.find(unit => unit.id === projectile.ownerId);
      if (projectile.beamTargetId && projectileOwner) {
        const beamTick = resolveBeamTick(projectile, projectileOwner, activeUnits);
        if (beamTick) {
          let beamDamage = applyOrganDamageReduction(beamTick.target, beamTick.damage, particles, addFloatingText);
          const beamNanoShieldResult = absorbWithNanoShieldTarjet(beamTick.target, beamDamage);
          if (beamNanoShieldResult.absorbedDamage > 0) {
            spawnShieldAbsorbVisual({
              target: beamTick.target,
              particles,
              shieldKind: 'nano',
              absorbedDamage: beamNanoShieldResult.absorbedDamage,
              impactX: projectile.x,
              impactY: projectile.y,
            });
            if (beamNanoShieldResult.broken) {
              spawnShieldBreakVisual({
                target: beamTick.target,
                particles,
                shieldKind: 'nano',
                impactX: projectile.x,
                impactY: projectile.y,
              });
            }
          }
          beamDamage = beamNanoShieldResult.remainingDamage;
          if (beamDamage > 0) {
            beamDamage = absorbWithPhaseBarrier(beamTick.target, beamDamage, projectile, particles, addFloatingText);
          }
          if (beamDamage > 0) {
            beamDamage = absorbWithStasisShield(beamTick.target, beamDamage, projectile, particles, addFloatingText);
          }
          if (beamDamage > 0) {
            beamTick.target.currentHealth = Math.max(0, beamTick.target.currentHealth - beamDamage);
            beamTick.target.damageFlashTimer = Math.max(beamTick.target.damageFlashTimer || 0, 12);
            BattleStatsRecorder.recordDamage(projectileOwner, beamTick.target, beamDamage);
            brains.get(beamTick.target.classId)?.evaluateHit(beamTick.target.id, beamDamage, beamTick.target);
            const beamOwnerBrain = brains.get(projectileOwner.classId);
            beamOwnerBrain?.evaluateSuccess(projectileOwner.id, beamTick.target.currentHealth <= 0 ? 'kill' : 'damage', projectileOwner);
            if (beamTick.target.currentHealth <= 0) {
              BattleStatsRecorder.recordKill(projectileOwner);
            }

            const beamFeedback = getPlayerDamageFeedback({
              targetTeam: beamTick.target.team,
              damage: beamDamage,
              targetHealth: beamTick.target.health,
            });
            if (beamFeedback.screenShake !== null) {
              screenShake = Math.max(screenShake ?? 0, beamFeedback.screenShake);
            }
            if (beamFeedback.globalRedFlash !== null) {
              globalRedFlash = Math.max(globalRedFlash ?? 0, beamFeedback.globalRedFlash);
            }

            spawnBeamLinkVisual(particles, projectileOwner, beamTick.target, projectile, beamDamage);
            spawnProjectileImpactVisual({
              projectile,
              target: beamTick.target,
              particles,
              damage: beamDamage,
              isCritical: beamFeedback.globalRedFlash !== null || beamDamage / Math.max(1, beamTick.target.health) > 0.28,
            });
          }
        }
        return;
      }

      const previousX = projectile.x;
      const previousY = projectile.y;
      applyHomingGuidance(projectile, projectileOwner, activeUnits);
      projectile.x += projectile.vx;
      projectile.y += projectile.vy;

      spawnProjectileTrailVisual({ projectile, particles });

      let hitRobot = false;

      if (
        projectile.x < 0 ||
        projectile.x > canvasWidth ||
        projectile.y < 0 ||
        projectile.y > canvasHeight
      ) {
        projectile.active = false;
      }

      if (projectile.active) {
        const hitObstacle = obstacles.find(obstacle => pointInsideObstacle(projectile.x, projectile.y, obstacle));
        if (hitObstacle) {
          projectile.active = false;
          if (hitObstacle.type === 'silicon' && hitObstacle.hp !== undefined) {
            hitObstacle.hp -= projectile.damage;
            if (hitObstacle.hp <= 0) {
              removeObstacle(hitObstacle.id);
              spawnDebris(debris, hitObstacle);
              onLog('Obstaculo destruido.', 'info');
              screenShake = 5;
            }
          }
        }
      }

      const owner = projectileOwner;
      if (projectile.active && owner) {
        for (const target of activeUnits) {
          if (target.id === projectile.ownerId) continue;
          if (target.currentHealth <= 0) continue;
          if (owner.team && target.team && owner.team === target.team) continue;
          if (projectile.piercedIds?.includes(target.id)) continue;

          if (!projectileIntersectsTarget(projectile, target, previousX, previousY)) continue;

          if (target.isInvulnerable) {
            projectile.vx *= -1;
            projectile.vy *= -1;
            projectile.ownerId = target.id;
            spawnDeflectParticles(particles, projectile);
            onLog(`[IA] ${target.name} repele el ataque con Piel de Roca!`, 'combat');
            break;
          }

          if (tryGhostDodge(owner, target, projectile, particles, addFloatingText, onLog)) {
            break;
          }

          hitRobot = true;
          if (attachBeamLink(projectile, target)) {
            spawnBeamLinkVisual(particles, owner, target, projectile, projectile.damage);
          } else if ((projectile.pierces || 0) > 0) {
            projectile.pierces = Math.max(0, (projectile.pierces || 0) - 1);
            projectile.piercedIds = [...(projectile.piercedIds || []), target.id];
            projectile.damage *= 0.72;
          } else {
            projectile.active = false;
          }

          let finalDamage = shareHiveDamage(owner, target, activeUnits, particles, addFloatingText, projectile.damage);
          finalDamage = applyOrganDamageReduction(target, finalDamage, particles, addFloatingText);
          const nanoShieldResult = absorbWithNanoShieldTarjet(target, finalDamage);
          if (nanoShieldResult.absorbedDamage > 0) {
            spawnShieldAbsorbVisual({
              target,
              particles,
              shieldKind: 'nano',
              absorbedDamage: nanoShieldResult.absorbedDamage,
              impactX: projectile.x,
              impactY: projectile.y,
            });
            if (nanoShieldResult.broken) {
              spawnShieldBreakVisual({
                target,
                particles,
                shieldKind: 'nano',
                impactX: projectile.x,
                impactY: projectile.y,
              });
            }
          }
          finalDamage = nanoShieldResult.remainingDamage;
          if (finalDamage <= 0) break;

          finalDamage = absorbWithPhaseBarrier(target, finalDamage, projectile, particles, addFloatingText);
          if (finalDamage <= 0) break;

          finalDamage = absorbWithStasisShield(target, finalDamage, projectile, particles, addFloatingText);
          if (finalDamage <= 0) break;

          target.currentHealth -= finalDamage;
          target.damageFlashTimer = 20;
          triggerSporeCloud(target, activeUnits, particles, addFloatingText, onLog);
          BattleStatsRecorder.recordDamage(owner, target, finalDamage);

          AudioEcology.playImpact((target.hiveCompatibility || 0) > 0.5, target.trauma || 0);

          if (target.currentHealth <= 0) {
            const catastrophe = TacticalScribe.evaluateRecentSequence(
              target,
              0,
              target.lastDamageDealtInWindow || 0,
              target.lastDamageTakenInWindow || 0,
              target.lastKnockbackDealtInWindow || 0,
              wave
            );
            if (catastrophe) {
              onLog(`[DESASTRE] ${target.name} ha perecido tras un fallo critico: ${catastrophe.name}.`, 'learning');
            }
          }

          const targetBrain = brains.get(target.classId);
          targetBrain?.evaluateHit(target.id, finalDamage, target);

          const ownerBrain = brains.get(owner.classId);
          if (ownerBrain) {
            const isKill = target.currentHealth <= 0;
            ownerBrain.evaluateSuccess(owner.id, isKill ? 'kill' : 'damage', owner);
            if (isKill) {
              BattleStatsRecorder.recordKill(owner);
            }
          }

          const damageFeedback = getPlayerDamageFeedback({
            targetTeam: target.team,
            damage: finalDamage,
            targetHealth: target.health,
          });
          if (damageFeedback.screenShake !== null) {
            screenShake = damageFeedback.screenShake;
          }
          if (damageFeedback.globalRedFlash !== null) {
            globalRedFlash = damageFeedback.globalRedFlash;
          }

          onLog(`${target.name} recibe ${projectile.damage} de dano.`, 'combat');
          spawnProjectileImpactVisual({
            projectile,
            target,
            particles,
            damage: finalDamage,
            isCritical: damageFeedback.globalRedFlash !== null || finalDamage / Math.max(1, target.health) > 0.28,
          });

          const explosionHits = resolveExplosionHits(projectile, owner, target, activeUnits);
          if (explosionHits.length > 0) {
            spawnExplosionFractureVisual(particles, projectile);
            explosionHits.forEach(hit => {
              let splashDamage = applyOrganDamageReduction(hit.target, hit.damage, particles, addFloatingText);
              const splashNanoShieldResult = absorbWithNanoShieldTarjet(hit.target, splashDamage);
              if (splashNanoShieldResult.absorbedDamage > 0) {
                spawnShieldAbsorbVisual({
                  target: hit.target,
                  particles,
                  shieldKind: 'nano',
                  absorbedDamage: splashNanoShieldResult.absorbedDamage,
                  impactX: projectile.x,
                  impactY: projectile.y,
                });
                if (splashNanoShieldResult.broken) {
                  spawnShieldBreakVisual({
                    target: hit.target,
                    particles,
                    shieldKind: 'nano',
                    impactX: projectile.x,
                    impactY: projectile.y,
                  });
                }
              }
              splashDamage = splashNanoShieldResult.remainingDamage;
              if (splashDamage <= 0) return;

              splashDamage = absorbWithPhaseBarrier(hit.target, splashDamage, projectile, particles, addFloatingText);
              if (splashDamage <= 0) return;

              splashDamage = absorbWithStasisShield(hit.target, splashDamage, projectile, particles, addFloatingText);
              if (splashDamage <= 0) return;

              hit.target.currentHealth = Math.max(0, hit.target.currentHealth - splashDamage);
              hit.target.damageFlashTimer = Math.max(hit.target.damageFlashTimer || 0, 14);
              triggerSporeCloud(hit.target, activeUnits, particles, addFloatingText, onLog);
              BattleStatsRecorder.recordDamage(owner, hit.target, splashDamage);
              brains.get(hit.target.classId)?.evaluateHit(hit.target.id, splashDamage, hit.target);
              ownerBrain?.evaluateSuccess(owner.id, hit.target.currentHealth <= 0 ? 'kill' : 'damage', owner);
              if (hit.target.currentHealth <= 0) {
                BattleStatsRecorder.recordKill(owner);
              }

              const splashFeedback = getPlayerDamageFeedback({
                targetTeam: hit.target.team,
                damage: splashDamage,
                targetHealth: hit.target.health,
              });
              if (splashFeedback.screenShake !== null) {
                screenShake = Math.max(screenShake ?? 0, splashFeedback.screenShake);
              }
              if (splashFeedback.globalRedFlash !== null) {
                globalRedFlash = Math.max(globalRedFlash ?? 0, splashFeedback.globalRedFlash);
              }

              spawnProjectileImpactVisual({
                projectile,
                target: hit.target,
                particles,
                damage: splashDamage,
                isCritical: splashFeedback.globalRedFlash !== null || splashDamage / Math.max(1, hit.target.health) > 0.28,
              });
            });
          }

          if (target.currentHealth <= 0 && owner.comboState && !owner.comboState.isFinished) {
            const comboOwnerBrain = brains.get(owner.classId);
            comboOwnerBrain?.evaluateComboResult(owner, owner.comboState.comboId, 'kill');
          }

          if (target.currentHealth / target.health < 0.3 && target.comboState && !target.comboState.isFinished) {
            const comboTargetBrain = brains.get(target.classId);
            comboTargetBrain?.evaluateComboResult(target, target.comboState.comboId, 'lethal');
          }

          applyLearningAfterHit(owner, target, onLog);
          break;
        }
      }

      if (!projectile.active && !hitRobot) {
        expiredProjectiles.push(projectile.id);
      }
    });

    expiredProjectiles.forEach(projectileId => {
      brains.forEach(brain => brain.evaluateEvadedThreat(projectileId, activeUnits));
    });

    return { screenShake, globalRedFlash };
  }
}
