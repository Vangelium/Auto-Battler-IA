import { GlobalRNG } from "../shared/deterministicRNG";
import React, { useState, useEffect, useRef } from 'react';
import { RobotConfig, RobotState, Projectile, Obstacle, Debris, TrapZone, AIContext, LogicChain, Particle, ComboDefinition, ArenaSnapshot, EnemyInstance, SocialBond, ProceduralBodyState } from '../types';
import { AIBrain } from '../utils/AIBrain';
import { AdaptiveDecider } from '../ai/AdaptiveDecider';
import { ComboExecutor } from '../ai/ComboExecutor';
import { AbilityComboEngine } from '../ai/AbilityComboEngine';
import { NaturalScience, applyOrganBehavior } from '../ai/NaturalScience';
import { TacticalScribe } from '../ai/TacticalScribe';
import { connectToRoom, sendOverrideDash, getSocket } from '../lib/socket';
import { ComboSynthesizer } from '../ai/ComboSynthesizer';
import { ABILITY_MAP, normalizeAbilityIds } from '../ai/AbilityPool';
import { confirmDoctrineSignal } from '../ai/AbilityDoctrinePlanner';
import { recordDoctrineOutcome } from '../ai/DoctrineLearningEngine';
import { DoctrineEventBus } from '../game/DoctrineEventBus';
import { getBiomeForWave } from '../constants';
import { WaveManager } from '../game/WaveManager';
import { BattleStatsRecorder } from '../game/BattleStatsRecorder';
import { activatePlannedAbility } from '../game/AbilityActivationSystem';
import { continueBasicCombo, startBasicCombo } from '../game/BasicComboActivationSystem';
import { AbilityEffectExecutor } from '../game/AbilityEffectExecutor';
import { AbilityChannelSystem } from '../game/AbilityChannelSystem';
import { CombatFeedback } from '../game/CombatFeedback';
import { CombatEventBus } from '../game/CombatEventBus';
import { FloatingTextFilter } from '../game/FloatingTextFilter';
import { ProjectileCombatSystem, getPlayerDamageFeedback } from '../game/ProjectileCombatSystem';
import { getBaseProjectileSpeed } from '../game/ProjectileAimTuning';
import type { AreaControlVisualKind } from '../game/AreaControlVisualFeedback';
import { spawnMobilityBurstVisual, type MobilityVisualKind } from '../game/MobilityVisualFeedback';
import {
  spawnMuzzleFlashVisual,
  type OffensiveVisualFamily,
} from '../game/OffensiveVisualFeedback';
import { drawFractalProjectileVisual } from '../game/FractalProjectileRenderer';
import {
  buildFirePatternShots,
  isExpandedFirePattern,
  resolveFirePattern,
  type FirePatternShot,
} from '../game/FirePatternEngine';
import {
  COMBAT_DASH_SPEED_MULTIPLIER,
  DRONE_SPEED_SCALE,
  HUSK_SPEED_FLOOR,
  HUSK_SPEED_SCALE,
  SPLIT_FRAGMENT_SPEED_SCALE,
  getReadableCombatSpeed,
} from '../game/CombatMotionTuning';
import { isHordeEnemy, updateHordeEnemy } from '../game/HordeCombatSystem';
import { spawnRepairPulseVisual, type RepairVisualKind } from '../game/RepairVisualFeedback';
import { getShieldVisualIntegrity, type ShieldVisualKind } from '../game/ShieldVisualFeedback';
import { activateNanoShieldFromShot, tickNanoShieldTarjet } from '../game/NanoShieldTarjetEngine';
import {
  getActiveMeleeBurstTargetId,
  hasMeleeStrikeCapability,
  hasActiveMeleeBurst,
  tickMeleeBurstDamage,
  tickMeleeStrikeCooldown,
  tryApplyMeleeStrike,
  usesMeleeAsPrimaryWeapon,
} from '../game/MeleeCombatSystem';
import {
  resolveTacticalCombatRole,
  resolveTacticalDistanceDirective,
} from '../game/TacticalDistanceSystem';
import {
  createDefaultFocusCamera,
  findFocusableUnitAt,
  resolveNextFocusedUnitId,
  screenToWorldPoint,
  updateFocusCamera,
  type FocusCameraState,
} from '../game/FocusCameraSystem';
import { getProceduralBodySpec, updateProceduralBody } from '../game/ProceduralBody';
import {
  resolveFractalBodyRenderBudget,
  resolveFractalBodyVisualPlan,
  type FractalBodyModuleKind,
  type FractalBodyRenderBudget,
  type FractalBodyVisualPlan,
} from '../game/FractalBodyModules';
import { drawFractalUnitBody } from '../game/FractalUnitRenderer';
import {
  buildFractalHaloSegments,
  buildMerkabaTriangles,
  buildTriPlate,
  getProfileGeometryGrammar,
  type FractalPoint,
} from '../game/FractalSilhouetteGeometry';
import { handleRobotDeath, updateRespawn, findSafeSpawnLocation, notifyRelationalTrauma, processCognitiveRecovery } from '../game/RobotLifecycle';
import { getEffectiveDamage, getEffectiveSpeed, getEffectiveHealthMax } from '../utils/robotStats';
import { AudioEcology } from '../utils/AudioEcology';
import { NoegenesisMemoryEngine } from '../systems/noegenesis/NoegenesisMemoryEngine';

type PendingFirePatternShot = FirePatternShot & {
  angle: number;
  muzzlePower: number;
};

function lineIntersectsLine(
  x1: number, y1: number, x2: number, y2: number,
  x3: number, y3: number, x4: number, y4: number
): boolean {
  const den = ((y4-y3)*(x2-x1) - (x4-x3)*(y2-y1));
  if (den === 0) return false;
  const uA = ((x4-x3)*(y1-y3) - (y4-y3)*(x1-x3)) / den;
  const uB = ((x2-x1)*(y1-y3) - (y2-y1)*(x1-x3)) / den;
  return (uA >= 0 && uA <= 1 && uB >= 0 && uB <= 1);
}

function lineIntersectsRect(
  x1: number, y1: number, x2: number, y2: number,
  rx: number, ry: number, rw: number, rh: number
): boolean {
  if (x1 >= rx && x1 <= rx + rw && y1 >= ry && y1 <= ry + rh) return true;
  if (x2 >= rx && x2 <= rx + rw && y2 >= ry && y2 <= ry + rh) return true;

  const left = lineIntersectsLine(x1, y1, x2, y2, rx, ry, rx, ry + rh);
  const right = lineIntersectsLine(x1, y1, x2, y2, rx + rw, ry, rx + rw, ry + rh);
  const top = lineIntersectsLine(x1, y1, x2, y2, rx, ry, rx + rw, ry);
  const bottom = lineIntersectsLine(x1, y1, x2, y2, rx, ry + rh, rx + rw, ry + rh);

  return left || right || top || bottom;
}

function lineIntersectsPolygon(x1: number, y1: number, x2: number, y2: number, vertices: {x:number, y:number}[]): boolean {
  for (let i = 0; i < vertices.length; i++) {
    const next = (i + 1) % vertices.length;
    if (lineIntersectsLine(x1, y1, x2, y2, vertices[i].x, vertices[i].y, vertices[next].x, vertices[next].y)) {
      return true;
    }
  }
  return false;
}

function checkLineOfSight(
  x1: number, y1: number, x2: number, y2: number,
  obstacles: Obstacle[]
): { isBlocked: boolean, obstacleHit: Obstacle | null } {
  for (const obs of obstacles) {
    if (obs.shape === 'triangle' && obs.vertices) {
      if (lineIntersectsPolygon(x1, y1, x2, y2, obs.vertices)) {
        return { isBlocked: true, obstacleHit: obs };
      }
    } else {
      if (lineIntersectsRect(x1, y1, x2, y2, obs.x, obs.y, obs.width, obs.height)) {
        return { isBlocked: true, obstacleHit: obs };
      }
    }
  }
  return { isBlocked: false, obstacleHit: null };
}

type StressDoctrine = 'focus' | 'damage' | 'shield' | 'evasion';
type OrganCombatRole = 'flanker' | 'brawler' | 'sniper' | 'support' | 'disruptor';

function clamp01(value: number): number {
  return Math.max(0, Math.min(1, value));
}

function finiteOr(value: number | undefined, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

function clampVisualSize(value: number | undefined, fallback: number, max: number): number {
  return Math.min(max, Math.max(1, finiteOr(value, fallback)));
}

function resetCanvasState(ctx: CanvasRenderingContext2D): void {
  for (let i = 0; i < 16; i++) ctx.restore();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.globalAlpha = 1;
  ctx.globalCompositeOperation = 'source-over';
  ctx.shadowBlur = 0;
  ctx.shadowColor = 'transparent';
  ctx.lineDashOffset = 0;
  ctx.setLineDash([]);
}

function getStressLevel(robot: RobotState): number {
  if (robot.team !== 'player') return 0;

  const traumaPressure = Math.max(0, robot.trauma || 0) / 4;
  const moralePressure = Math.max(0, 1 - (robot.morale ?? 1)) * 0.25;
  const entropyPressure = Math.max(0, robot.currentEntropy || 0) * 0.15;

  return clamp01(traumaPressure + moralePressure + entropyPressure);
}

function getStressDoctrine(robot: RobotState): StressDoctrine {
  const signature = robot.cognitiveSignature;

  if (
    signature === 'GLITCHED' ||
    signature === 'PATROL' ||
    robot.locomotionType === 'thrusters' ||
    (robot.evasion || 0) >= Math.max(0.7, (robot.aggressiveness || 0) + 0.2)
  ) {
    return 'evasion';
  }

  if (
    robot.chassisType === 'heavy' ||
    signature === 'COLLECTIVE' ||
    (robot.defense || 0) > 0
  ) {
    return 'shield';
  }

  if (
    signature === 'BERSERK' ||
    robot.weaponType === 'gauss' ||
    (robot.aggressiveness || 0) >= 0.75
  ) {
    return 'damage';
  }

  return 'focus';
}

function getStressColor(doctrine: StressDoctrine): string {
  switch (doctrine) {
    case 'damage':
      return '#f97316';
    case 'shield':
      return '#818cf8';
    case 'evasion':
      return '#22d3ee';
    default:
      return '#67e8f9';
  }
}

function getStressCallout(doctrine: StressDoctrine): string {
  switch (doctrine) {
    case 'damage':
      return 'SOBRECARGA LETAL';
    case 'shield':
      return 'PLACA VIVA';
    case 'evasion':
      return 'ECO EVASIVO';
    default:
      return 'FOCO NEURAL';
  }
}

function getOrganCombatRole(robot: RobotState): OrganCombatRole | undefined {
  return (robot as any).organCombatRole;
}

function drawHexPath(ctx: CanvasRenderingContext2D, radius: number, rotation = 0): void {
  ctx.beginPath();
  for (let i = 0; i < 6; i++) {
    const a = rotation + (Math.PI / 3) * i;
    const x = Math.cos(a) * radius;
    const y = Math.sin(a) * radius;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
}

function drawActiveShieldSurface(
  ctx: CanvasRenderingContext2D,
  robot: RobotState,
  kind: ShieldVisualKind,
  hp: number,
  maxHp: number,
  color: string,
  accent: string,
  baseRadius: number,
  now: number,
): void {
  const view = robot as any;
  const integrity = getShieldVisualIntegrity(hp, maxHp);
  const isRecentBlock = view.__shieldBlockKind === kind;
  const pulse = isRecentBlock ? Math.max(0, (view.__shieldPulseTimer || 0) / 18) : 0;
  const breakPulse = isRecentBlock ? Math.max(0, (view.__shieldBreakTimer || 0) / 30) : 0;
  const radius = robot.radius * baseRadius * (1 + pulse * 0.14 + breakPulse * 0.24);
  const rotation = kind === 'phase' ? now / 900 : -now / 1300;
  const impactAngle = Number.isFinite(view.__shieldImpactAngle) ? view.__shieldImpactAngle : robot.angle;
  const alpha = Math.min(0.92, 0.28 + integrity * 0.45 + pulse * 0.32);

  ctx.save();

  ctx.beginPath();
  ctx.arc(0, 0, radius * 0.96, 0, Math.PI * 2);
  ctx.fillStyle = kind === 'phase'
    ? `rgba(99, 102, 241, ${0.06 + integrity * 0.08 + pulse * 0.08})`
    : kind === 'nano'
      ? `rgba(45, 212, 191, ${0.045 + integrity * 0.06 + pulse * 0.08})`
      : `rgba(34, 211, 238, ${0.05 + integrity * 0.07 + pulse * 0.07})`;
  ctx.fill();

  ctx.setLineDash(integrity < 0.35 ? [5, 7] : integrity < 0.65 ? [13, 6] : []);
  drawHexPath(ctx, radius, rotation);
  ctx.strokeStyle = color;
  ctx.globalAlpha = alpha;
  ctx.lineWidth = 2 + integrity * 2 + pulse * 2;
  ctx.shadowBlur = 10 + pulse * 18;
  ctx.shadowColor = accent;
  ctx.stroke();
  ctx.setLineDash([]);

  ctx.globalAlpha = Math.min(0.72, 0.18 + integrity * 0.32 + pulse * 0.35);
  ctx.beginPath();
  ctx.arc(0, 0, radius * 0.76, 0, Math.PI * 2);
  ctx.strokeStyle = accent;
  ctx.lineWidth = 1.2 + pulse * 1.4;
  ctx.stroke();

  if (isRecentBlock && pulse > 0) {
    const hitRadius = radius * 1.05;
    const hitX = Math.cos(impactAngle) * hitRadius;
    const hitY = Math.sin(impactAngle) * hitRadius;

    ctx.globalAlpha = Math.min(1, 0.35 + pulse * 0.65);
    ctx.beginPath();
    ctx.arc(0, 0, hitRadius, impactAngle - 0.58, impactAngle + 0.58);
    ctx.strokeStyle = accent;
    ctx.lineWidth = 4 + pulse * 5;
    ctx.shadowBlur = 24;
    ctx.shadowColor = accent;
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(hitX, hitY, 5 + pulse * 10, 0, Math.PI * 2);
    ctx.fillStyle = accent;
    ctx.fill();

    ctx.beginPath();
    ctx.moveTo(Math.cos(impactAngle - 0.2) * radius * 0.78, Math.sin(impactAngle - 0.2) * radius * 0.78);
    ctx.lineTo(hitX, hitY);
    ctx.lineTo(Math.cos(impactAngle + 0.2) * radius * 0.78, Math.sin(impactAngle + 0.2) * radius * 0.78);
    ctx.strokeStyle = color;
    ctx.lineWidth = 1.4 + pulse * 2.2;
    ctx.stroke();
  }

  if (breakPulse > 0) {
    ctx.globalAlpha = breakPulse * 0.9;
    ctx.strokeStyle = accent;
    ctx.lineWidth = 1.8;
    ctx.setLineDash([8, 5]);
    for (let i = 0; i < 6; i++) {
      const a = rotation + (i / 6) * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * radius * 0.35, Math.sin(a) * radius * 0.35);
      ctx.lineTo(Math.cos(a + 0.15) * radius * 1.2, Math.sin(a + 0.15) * radius * 1.2);
      ctx.stroke();
    }
    ctx.setLineDash([]);
  }

  ctx.restore();
}

function drawFractalPolygon(
  ctx: CanvasRenderingContext2D,
  points: FractalPoint[],
  fillStyle: string,
  strokeStyle: string,
  lineWidth = 1.1,
): void {
  if (points.length < 3) return;
  ctx.beginPath();
  points.forEach((point, index) => {
    if (index === 0) ctx.moveTo(point.x, point.y);
    else ctx.lineTo(point.x, point.y);
  });
  ctx.closePath();
  ctx.fillStyle = fillStyle;
  ctx.fill();
  ctx.strokeStyle = strokeStyle;
  ctx.lineWidth = lineWidth;
  ctx.stroke();
}

function drawMerkabaShape(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  radius: number,
  angle: number,
  fillStyle: string,
  strokeStyle: string,
): void {
  buildMerkabaTriangles({ x, y, radius, angle }).forEach(triangle => {
    drawFractalPolygon(ctx, triangle, fillStyle, strokeStyle, 1);
  });
}

function getTriPlateAspect(profile: ProceduralBodyState['profile']): number {
  switch (profile) {
    case 'sniper_stabilizer':
      return 1.85;
    case 'agile_serpent':
      return 1.45;
    case 'control_antenna':
      return 1.25;
    case 'rigid_tank':
      return 0.95;
    default:
      return 1.12;
  }
}

function getFractalModuleIntensity(plan: FractalBodyVisualPlan, kind: FractalBodyModuleKind): number {
  return plan.modules.find(module => module.kind === kind)?.intensity ?? 0;
}

function hasFractalModule(plan: FractalBodyVisualPlan, kind: FractalBodyModuleKind): boolean {
  return getFractalModuleIntensity(plan, kind) > 0;
}

function drawFacetedHitboxShell(
  ctx: CanvasRenderingContext2D,
  robot: RobotState,
  plan: FractalBodyVisualPlan,
  now: number,
  color: string,
): void {
  const shellAlpha = robot.state !== 'ACTIVE' ? 0.06 : robot.team === 'enemy' ? 0.12 : 0.2;
  ctx.save();
  ctx.globalAlpha = shellAlpha;
  ctx.strokeStyle = color;
  ctx.lineWidth = 1;
  ctx.setLineDash([8, 10]);
  buildFractalHaloSegments({
    x: robot.x,
    y: robot.y,
    radius: plan.visualHitboxRadius,
    angleStart: now / 3600,
    angleEnd: now / 3600 + Math.PI * 2,
    facets: 12,
  }).forEach(segment => {
    ctx.beginPath();
    ctx.moveTo(segment.from.x, segment.from.y);
    ctx.lineTo(segment.to.x, segment.to.y);
    ctx.stroke();
  });
  ctx.setLineDash([]);
  ctx.restore();
}

function drawFractalLocomotionSurface(
  ctx: CanvasRenderingContext2D,
  robot: RobotState,
  body: ProceduralBodyState,
  plan: FractalBodyVisualPlan,
  now: number,
  color: string,
  accent: string,
  bodyAlpha: number,
  budget: FractalBodyRenderBudget,
): void {
  if (!budget.showLocomotionModules) return;

  const sideAngle = robot.angle + Math.PI / 2;
  const tail = body.segments[body.segments.length - 1] ?? body.segments[0];
  ctx.save();
  ctx.lineJoin = 'miter';
  ctx.lineCap = 'butt';
  ctx.shadowColor = accent;
  ctx.shadowBlur = 6;

  if (hasFractalModule(plan, 'tri_treads')) {
    const intensity = getFractalModuleIntensity(plan, 'tri_treads');
    ctx.globalAlpha = bodyAlpha * (0.46 + intensity * 0.18);
    [-1, 1].forEach(side => {
      for (let i = 0; i < 4; i += 1) {
        const offsetBack = robot.radius * (0.22 + i * 0.42);
        const lateral = side * robot.radius * (0.76 + intensity * 0.18);
        const x = robot.x - Math.cos(robot.angle) * offsetBack + Math.cos(sideAngle) * lateral;
        const y = robot.y - Math.sin(robot.angle) * offsetBack + Math.sin(sideAngle) * lateral;
        drawFractalPolygon(
          ctx,
          buildTriPlate({ x, y, radius: robot.radius * (0.22 + intensity * 0.06), angle: robot.angle + Math.PI, aspect: 1.05 }),
          'rgba(113, 63, 18, 0.38)',
          '#facc15',
          0.95,
        );
      }
    });
  }

  if (hasFractalModule(plan, 'vector_thrusters')) {
    const intensity = getFractalModuleIntensity(plan, 'vector_thrusters');
    const movingPulse = (robot.isDashing ? 1.2 : 0.75) + Math.sin(now / 90) * 0.18;
    ctx.globalAlpha = bodyAlpha * (0.4 + intensity * 0.24);
    [-1, 0, 1].forEach(side => {
      const lateral = side * robot.radius * 0.34;
      const baseX = tail.x + Math.cos(sideAngle) * lateral;
      const baseY = tail.y + Math.sin(sideAngle) * lateral;
      const flameX = baseX - Math.cos(robot.angle) * robot.radius * (0.85 + intensity * movingPulse);
      const flameY = baseY - Math.sin(robot.angle) * robot.radius * (0.85 + intensity * movingPulse);
      drawFractalPolygon(
        ctx,
        buildTriPlate({ x: flameX, y: flameY, radius: robot.radius * (0.18 + intensity * 0.12), angle: robot.angle + Math.PI, aspect: 2.25 }),
        side === 0 ? 'rgba(20, 184, 166, 0.34)' : 'rgba(34, 211, 238, 0.2)',
        '#99f6e4',
        0.8,
      );
    });
  }

  if (hasFractalModule(plan, 'facet_legs')) {
    const intensity = getFractalModuleIntensity(plan, 'facet_legs');
    ctx.globalAlpha = bodyAlpha * (0.48 + intensity * 0.18);
    const anchors = body.segments.slice(0, Math.min(3, body.segments.length));
    anchors.forEach((segment, index) => {
      [-1, 1].forEach(side => {
        const phase = Math.sin(now / 220 + index * 1.3 + side) * robot.radius * 0.18;
        const kneeX = segment.x + Math.cos(sideAngle) * side * robot.radius * (0.78 + index * 0.1);
        const kneeY = segment.y + Math.sin(sideAngle) * side * robot.radius * (0.78 + index * 0.1);
        const footX = kneeX - Math.cos(robot.angle) * (robot.radius * 0.35 + phase);
        const footY = kneeY - Math.sin(robot.angle) * (robot.radius * 0.35 + phase);
        ctx.beginPath();
        ctx.moveTo(segment.x, segment.y);
        ctx.lineTo(kneeX, kneeY);
        ctx.lineTo(footX, footY);
        ctx.strokeStyle = accent;
        ctx.lineWidth = 0.85 + intensity * 0.4;
        ctx.stroke();
        drawFractalPolygon(
          ctx,
          buildTriPlate({ x: footX, y: footY, radius: Math.max(2.1, robot.radius * 0.13), angle: robot.angle + side * 0.85, aspect: 1.35 }),
          'rgba(8, 47, 73, 0.36)',
          color,
          0.75,
        );
      });
    });
  }

  ctx.restore();
}

function drawProceduralBody(
  ctx: CanvasRenderingContext2D,
  robot: RobotState,
  body: ProceduralBodyState,
  now: number,
  plan: FractalBodyVisualPlan,
  budget: FractalBodyRenderBudget,
): void {
  if (body.segments.length < 2) return;

  const spec = getProceduralBodySpec(body.profile);
  const grammar = getProfileGeometryGrammar(body.profile);
  const color = robot.team === 'enemy' ? '#ef4444' : robot.color;
  const accent = body.profile === 'hover_medic'
    ? '#86efac'
    : body.profile === 'swarm_overlord'
      ? '#c084fc'
      : body.profile === 'sniper_stabilizer'
        ? '#e0f2fe'
        : body.profile === 'control_antenna'
          ? '#67e8f9'
          : color;
  const bodyAlpha = robot.state !== 'ACTIVE' ? 0.2 : robot.team === 'enemy' ? 0.34 : 0.58;
  const damagePulse = Math.min(1, (robot.damageFlashTimer || 0) / 20);

  if (budget.showHitboxShell && hasFractalModule(plan, 'hitbox_shell')) {
    drawFacetedHitboxShell(ctx, robot, plan, now, accent);
  }

  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.shadowColor = accent;
  ctx.shadowBlur = budget.detail === 'minimal' ? 3 : 8 + damagePulse * 10;
  ctx.globalAlpha = bodyAlpha;

  ctx.beginPath();
  body.segments.forEach((segment, index) => {
    if (index === 0) ctx.moveTo(segment.x, segment.y);
    else ctx.lineTo(segment.x, segment.y);
  });
  ctx.strokeStyle = color;
  ctx.lineWidth = Math.max(1.4, robot.radius * spec.widthScale * 0.32);
  ctx.stroke();

  drawFractalLocomotionSurface(ctx, robot, body, plan, now, color, accent, bodyAlpha, budget);

  for (let index = body.segments.length - 1; index >= 1; index -= budget.segmentStride) {
    const segment = body.segments[index];
    const tailFade = 1 - index / Math.max(1, body.segments.length);
    const segmentRadius = Math.max(2.2, segment.radius * (0.84 + damagePulse * 0.12));
    const segmentAngle = segment.angle + (body.profile === 'rigid_tank' ? Math.PI / 6 : 0);
    ctx.globalAlpha = Math.max(0.1, bodyAlpha * (0.35 + tailFade * 0.75));

    if (grammar.segmentShape === 'tri_merkaba') {
      drawMerkabaShape(ctx, segment.x, segment.y, segmentRadius, segmentAngle + now / 1800, color, accent);
    } else {
      const plate = buildTriPlate({
        x: segment.x,
        y: segment.y,
        radius: segmentRadius,
        angle: segmentAngle,
        aspect: getTriPlateAspect(body.profile),
      });
      drawFractalPolygon(ctx, plate, color, accent, body.profile === 'rigid_tank' ? 1.6 : 1.1);
    }
  }

  const coreRadius = Math.max(4, robot.radius * plan.coreRadiusScale * (1 + damagePulse * 0.08));
  ctx.globalAlpha = robot.state !== 'ACTIVE' ? 0.28 : robot.team === 'enemy' ? 0.72 : 0.92;
  if (body.profile === 'hover_medic' || hasFractalModule(plan, 'support_merkaba')) {
    drawMerkabaShape(ctx, robot.x, robot.y, coreRadius * 1.05, robot.angle + now / 1700, color, accent);
  } else {
    drawFractalPolygon(
      ctx,
      buildTriPlate({ x: robot.x, y: robot.y, radius: coreRadius, angle: robot.angle, aspect: getTriPlateAspect(body.profile) }),
      color,
      accent,
      robot.team === 'enemy' ? 1.2 : 1.6,
    );
    drawFractalPolygon(
      ctx,
      buildTriPlate({ x: robot.x, y: robot.y, radius: coreRadius * 0.72, angle: robot.angle + Math.PI, aspect: 0.92 }),
      'rgba(8, 47, 73, 0.45)',
      robot.team === 'enemy' ? '#fecaca' : '#cffafe',
      0.9,
    );
  }

  if (budget.showDecorativeModules && hasFractalModule(plan, 'weapon_rail')) {
    const railIntensity = getFractalModuleIntensity(plan, 'weapon_rail');
    const railLength = robot.radius * (2.8 + railIntensity * 1.2);
    ctx.globalAlpha = bodyAlpha * 0.92;
    ctx.strokeStyle = body.profile === 'sniper_stabilizer' ? '#e0f2fe' : '#93c5fd';
    ctx.lineWidth = 1.2 + railIntensity * 0.7;
    ctx.beginPath();
    ctx.moveTo(robot.x - Math.cos(robot.angle) * robot.radius * 0.55, robot.y - Math.sin(robot.angle) * robot.radius * 0.55);
    ctx.lineTo(robot.x + Math.cos(robot.angle) * railLength, robot.y + Math.sin(robot.angle) * railLength);
    ctx.stroke();
    drawFractalPolygon(
      ctx,
      buildTriPlate({
        x: robot.x + Math.cos(robot.angle) * railLength,
        y: robot.y + Math.sin(robot.angle) * railLength,
        radius: Math.max(3, robot.radius * 0.24),
        angle: robot.angle,
        aspect: 1.8,
      }),
      '#082f49',
      '#e0f2fe',
      1,
    );
  }

  if (budget.showDecorativeModules && hasFractalModule(plan, 'parallel_lanes')) {
    const laneIntensity = getFractalModuleIntensity(plan, 'parallel_lanes');
    const lanes = laneIntensity > 0.8 ? [-1, 0, 1] : [-1, 1];
    const sideAngle = robot.angle + Math.PI / 2;
    ctx.globalAlpha = bodyAlpha * 0.68;
    ctx.strokeStyle = '#22d3ee';
    ctx.lineWidth = 0.95;
    lanes.forEach(lane => {
      const lateral = lane * robot.radius * 0.45;
      const startX = robot.x + Math.cos(sideAngle) * lateral + Math.cos(robot.angle) * robot.radius * 0.45;
      const startY = robot.y + Math.sin(sideAngle) * lateral + Math.sin(robot.angle) * robot.radius * 0.45;
      const endX = robot.x + Math.cos(sideAngle) * lateral + Math.cos(robot.angle) * robot.radius * 2.25;
      const endY = robot.y + Math.sin(sideAngle) * lateral + Math.sin(robot.angle) * robot.radius * 2.25;
      ctx.beginPath();
      ctx.moveTo(startX, startY);
      ctx.lineTo(endX, endY);
      ctx.stroke();
    });
  }

  if (budget.showDecorativeModules && hasFractalModule(plan, 'stream_spine')) {
    const pulse = 0.75 + Math.sin(now / 160) * 0.25;
    ctx.globalAlpha = bodyAlpha * 0.65;
    for (let i = 1; i <= 4; i += 1) {
      const offset = robot.radius * (0.45 + i * 0.42);
      drawFractalPolygon(
        ctx,
        buildTriPlate({
          x: robot.x + Math.cos(robot.angle) * offset,
          y: robot.y + Math.sin(robot.angle) * offset,
          radius: Math.max(2.2, robot.radius * 0.13 * pulse),
          angle: robot.angle,
          aspect: 1.4,
        }),
        '#164e63',
        '#67e8f9',
        0.8,
      );
    }
  }

  if (budget.showDecorativeModules && hasFractalModule(plan, 'shield_orbit')) {
    ctx.globalAlpha = bodyAlpha * 0.36;
    ctx.strokeStyle = '#ccfbf1';
    ctx.lineWidth = 1.1;
    buildFractalHaloSegments({
      x: robot.x,
      y: robot.y,
      radius: robot.radius * 1.65,
      angleStart: -Math.PI * 0.15 + now / 1200,
      angleEnd: Math.PI * 1.85 + now / 1200,
      facets: 10,
    }).forEach(segment => {
      ctx.beginPath();
      ctx.moveTo(segment.from.x, segment.from.y);
      ctx.lineTo(segment.to.x, segment.to.y);
      ctx.stroke();
    });
  }

  if (budget.showDecorativeModules && hasFractalModule(plan, 'melee_blades')) {
    ctx.globalAlpha = bodyAlpha * 0.82;
    [-1, 1].forEach(side => {
      const bladeAngle = robot.angle + side * 0.62;
      const bladeX = robot.x + Math.cos(robot.angle) * robot.radius * 1.3 + Math.cos(bladeAngle) * robot.radius * 0.42;
      const bladeY = robot.y + Math.sin(robot.angle) * robot.radius * 1.3 + Math.sin(bladeAngle) * robot.radius * 0.42;
      drawFractalPolygon(
        ctx,
        buildTriPlate({ x: bladeX, y: bladeY, radius: robot.radius * 0.46, angle: bladeAngle, aspect: 2.1 }),
        '#7f1d1d',
        '#fecaca',
        1,
      );
    });
  }

  if (budget.showDecorativeModules && hasFractalModule(plan, 'support_merkaba')) {
    ctx.globalAlpha = bodyAlpha * 0.56;
    for (let i = 0; i < 3; i += 1) {
      const angle = now / 1600 + (i / 3) * Math.PI * 2;
      const x = robot.x + Math.cos(angle) * robot.radius * 1.45;
      const y = robot.y + Math.sin(angle) * robot.radius * 1.45;
      drawMerkabaShape(ctx, x, y, Math.max(3, robot.radius * 0.2), -angle, '#064e3b', '#bbf7d0');
    }
  }

  if (budget.showDecorativeModules && hasFractalModule(plan, 'swarm_nodes')) {
    ctx.globalAlpha = bodyAlpha * 0.62;
    for (let i = 0; i < 5; i += 1) {
      const angle = -now / 1000 + (i / 5) * Math.PI * 2;
      const x = robot.x + Math.cos(angle) * robot.radius * (1.55 + (i % 2) * 0.28);
      const y = robot.y + Math.sin(angle) * robot.radius * (1.55 + (i % 2) * 0.28);
      drawFractalPolygon(
        ctx,
        buildTriPlate({ x, y, radius: Math.max(2.2, robot.radius * 0.17), angle: angle + Math.PI / 2, aspect: 1.15 }),
        '#581c87',
        '#e9d5ff',
        0.8,
      );
    }
  }

  if (budget.showDecorativeModules && body.profile === 'hover_medic') {
    const anchor = body.segments[Math.min(1, body.segments.length - 1)];
    ctx.globalAlpha = bodyAlpha * 0.78;
    for (let i = 0; i < 4; i += 1) {
      const angle = robot.angle + (i / 4) * Math.PI * 2 + Math.sin(now / 700 + i) * 0.24;
      const midX = anchor.x + Math.cos(angle) * robot.radius * 1.15;
      const midY = anchor.y + Math.sin(angle) * robot.radius * 1.15;
      const endX = anchor.x + Math.cos(angle) * robot.radius * 1.95;
      const endY = anchor.y + Math.sin(angle) * robot.radius * 1.95;
      ctx.beginPath();
      ctx.moveTo(anchor.x, anchor.y);
      ctx.lineTo(midX, midY);
      ctx.lineTo(endX, endY);
      ctx.strokeStyle = '#86efac';
      ctx.lineWidth = 1.1;
      ctx.stroke();
      drawMerkabaShape(ctx, endX, endY, Math.max(3, robot.radius * 0.24), angle + now / 1300, '#064e3b', '#bbf7d0');
    }
  }

  if (budget.showDecorativeModules && body.profile === 'sniper_stabilizer') {
    const tail = body.segments[body.segments.length - 1];
    const railLength = robot.radius * 3.3;
    const aimAngle = robot.angle;
    ctx.globalAlpha = bodyAlpha * 0.88;
    ctx.strokeStyle = '#e0f2fe';
    ctx.lineWidth = 1.4;
    ctx.setLineDash([12, 8]);
    ctx.beginPath();
    ctx.moveTo(tail.x - Math.cos(aimAngle) * railLength * 0.45, tail.y - Math.sin(aimAngle) * railLength * 0.45);
    ctx.lineTo(robot.x + Math.cos(aimAngle) * railLength, robot.y + Math.sin(aimAngle) * railLength);
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.globalAlpha = bodyAlpha * 0.42;
    for (let i = -1; i <= 1; i += 2) {
      const side = aimAngle + Math.PI / 2;
      const finX = tail.x + Math.cos(side) * i * robot.radius * 1.2 - Math.cos(aimAngle) * robot.radius * 0.8;
      const finY = tail.y + Math.sin(side) * i * robot.radius * 1.2 - Math.sin(aimAngle) * robot.radius * 0.8;
      ctx.beginPath();
      ctx.moveTo(tail.x, tail.y);
      ctx.lineTo(finX, finY);
      ctx.strokeStyle = '#bae6fd';
      ctx.lineWidth = 1.1;
      ctx.stroke();
      drawFractalPolygon(
        ctx,
        buildTriPlate({ x: finX, y: finY, radius: Math.max(2.5, robot.radius * 0.22), angle: aimAngle, aspect: 1.6 }),
        '#0c4a6e',
        '#e0f2fe',
        0.9,
      );
    }
  }

  if (budget.showDecorativeModules && body.profile === 'control_antenna') {
    ctx.globalAlpha = bodyAlpha * 0.42;
    ctx.strokeStyle = '#67e8f9';
    ctx.lineWidth = 1.1;
    ctx.setLineDash([6, 10]);
    for (let ring = 0; ring < 2; ring += 1) {
      const radius = robot.radius * (2.15 + ring * 0.72) + Math.sin(now / 600 + ring) * 2.5;
      buildFractalHaloSegments({
        x: robot.x,
        y: robot.y,
        radius,
        angleStart: -Math.PI * 0.18 + now / 1600,
        angleEnd: Math.PI * 1.18 + now / 1600,
        facets: 9,
      }).forEach(segment => {
        ctx.beginPath();
        ctx.moveTo(segment.from.x, segment.from.y);
        ctx.lineTo(segment.to.x, segment.to.y);
        ctx.stroke();
      });
    }
    ctx.setLineDash([]);

    ctx.globalAlpha = bodyAlpha * 0.72;
    for (let i = 0; i < 4; i += 1) {
      const angle = robot.angle + (i / 4) * Math.PI * 2 + now / 1800;
      ctx.beginPath();
      ctx.moveTo(robot.x + Math.cos(angle) * robot.radius * 0.9, robot.y + Math.sin(angle) * robot.radius * 0.9);
      ctx.lineTo(robot.x + Math.cos(angle) * robot.radius * 2.65, robot.y + Math.sin(angle) * robot.radius * 2.65);
      ctx.strokeStyle = i % 2 === 0 ? '#67e8f9' : '#22d3ee';
      ctx.lineWidth = 1.2;
      ctx.stroke();
      const tipX = robot.x + Math.cos(angle) * robot.radius * 2.65;
      const tipY = robot.y + Math.sin(angle) * robot.radius * 2.65;
      drawFractalPolygon(
        ctx,
        buildTriPlate({ x: tipX, y: tipY, radius: Math.max(3, robot.radius * 0.26), angle, aspect: 1.3 }),
        '#083344',
        '#67e8f9',
        0.9,
      );
    }
  }

  body.orbitingNodes?.slice(0, budget.maxOrbitingNodes).forEach((node, index) => {
    const pulse = 0.75 + Math.sin(now / 360 + index) * 0.25;
    const x = robot.x + Math.cos(node.angle) * node.radius;
    const y = robot.y + Math.sin(node.angle) * node.radius;
    ctx.globalAlpha = bodyAlpha * 0.95;
    drawFractalPolygon(
      ctx,
      buildTriPlate({ x, y, radius: node.size * pulse, angle: node.angle + now / 900, aspect: 1.15 }),
      body.profile === 'control_antenna' ? '#083344' : '#581c87',
      body.profile === 'control_antenna' ? '#67e8f9' : '#e9d5ff',
      1,
    );
    ctx.globalAlpha = bodyAlpha * 0.65;
    ctx.beginPath();
    ctx.moveTo(robot.x, robot.y);
    ctx.lineTo(x, y);
    ctx.strokeStyle = body.profile === 'control_antenna' ? '#22d3ee' : '#a855f7';
    ctx.lineWidth = 0.9;
    ctx.stroke();
  });

  if (budget.showDecorativeModules && spec.profile === 'rigid_tank') {
    ctx.globalAlpha = bodyAlpha * 0.36;
    ctx.strokeStyle = '#facc15';
    ctx.lineWidth = 1.4;
    body.segments.slice(1).forEach(segment => {
      const armor = buildTriPlate({
        x: segment.x,
        y: segment.y,
        radius: segment.radius * 1.35,
        angle: segment.angle + Math.PI,
        aspect: 0.82,
      });
      drawFractalPolygon(ctx, armor, 'rgba(120, 53, 15, 0.16)', '#facc15', 1.25);
    });
  }

  ctx.restore();
}

function getRepairSurfacePalette(kind: RepairVisualKind) {
  switch (kind) {
    case 'medical':
      return { color: '#f9a8d4', accent: '#f0abfc' };
    case 'support':
      return { color: '#34d399', accent: '#bbf7d0' };
    case 'drain':
    case 'absorb':
      return { color: '#84cc16', accent: '#d9f99d' };
    case 'emergency':
      return { color: '#10b981', accent: '#ccfbf1' };
    default:
      return { color: '#22c55e', accent: '#86efac' };
  }
}

function drawRepairPulseSurface(ctx: CanvasRenderingContext2D, robot: RobotState, now: number): void {
  const view = robot as any;
  const pulse = Math.max(0, (view.__repairPulseTimer || 0) / 22);
  const savedPulse = Math.max(0, (view.__repairSavedTimer || 0) / 34);
  if (pulse <= 0 && savedPulse <= 0) return;

  const kind = (view.__repairKind || 'nano') as RepairVisualKind;
  const palette = getRepairSurfacePalette(kind);
  const intensity = Math.max(0.25, Math.min(1.35, view.__repairIntensity || 0.45));
  const radius = robot.radius * (1.05 + intensity * 0.35 + pulse * 0.35);

  ctx.save();
  ctx.globalAlpha = Math.min(0.9, pulse * 0.7 + savedPulse * 0.5);
  ctx.strokeStyle = palette.color;
  ctx.fillStyle = palette.accent;
  ctx.shadowColor = palette.accent;
  ctx.shadowBlur = 10 + pulse * 15;
  ctx.lineWidth = 1.5 + intensity;

  ctx.beginPath();
  ctx.arc(0, 0, radius, 0, Math.PI * 2);
  ctx.stroke();

  const phase = now / 420;
  for (let i = 0; i < 4; i++) {
    const angle = phase + (i / 4) * Math.PI * 2;
    const outer = radius * (1.05 + Math.sin(phase + i) * 0.08);
    const inner = radius * 0.48;
    ctx.beginPath();
    ctx.moveTo(Math.cos(angle) * outer, Math.sin(angle) * outer);
    ctx.lineTo(Math.cos(angle) * inner, Math.sin(angle) * inner);
    ctx.stroke();
  }

  const cross = Math.max(3, robot.radius * 0.24);
  ctx.globalAlpha = Math.min(1, pulse + savedPulse);
  ctx.fillRect(-cross * 0.22, -cross, cross * 0.44, cross * 2);
  ctx.fillRect(-cross, -cross * 0.22, cross * 2, cross * 0.44);

  if (savedPulse > 0) {
    ctx.globalAlpha = savedPulse * 0.85;
    ctx.setLineDash([6, 6]);
    drawHexPath(ctx, radius * 1.35, -now / 780);
    ctx.strokeStyle = palette.accent;
    ctx.lineWidth = 2.4;
    ctx.stroke();
    ctx.setLineDash([]);
  }

  ctx.restore();
}

function getMobilitySurfacePalette(kind: MobilityVisualKind) {
  switch (kind) {
    case 'temporal':
      return { color: '#60a5fa', accent: '#bfdbfe' };
    case 'quantum':
      return { color: '#22d3ee', accent: '#a5f3fc' };
    case 'climb':
      return { color: '#a78bfa', accent: '#ddd6fe' };
    case 'charge':
      return { color: '#f97316', accent: '#fed7aa' };
    case 'retreat':
      return { color: '#38bdf8', accent: '#e0f2fe' };
    default:
      return { color: '#3b82f6', accent: '#22d3ee' };
  }
}

function drawMobilityPulseSurface(ctx: CanvasRenderingContext2D, robot: RobotState, now: number): void {
  const view = robot as any;
  const pulse = Math.max(0, (view.__mobilityPulseTimer || 0) / 18);
  if (pulse <= 0) return;

  const kind = (view.__mobilityKind || 'dash') as MobilityVisualKind;
  const palette = getMobilitySurfacePalette(kind);
  const angle = Number.isFinite(view.__mobilityAngle) ? view.__mobilityAngle : robot.angle;
  const intensity = Math.max(0.3, Math.min(1.45, view.__mobilityIntensity || 0.55));
  const length = robot.radius * (2.2 + intensity * 2.2);
  const width = robot.radius * (0.45 + pulse * 0.45);

  ctx.save();
  ctx.rotate(angle);
  ctx.globalAlpha = Math.min(0.85, pulse * 0.75);
  ctx.shadowColor = palette.accent;
  ctx.shadowBlur = 12 + pulse * 14;

  const gradient = ctx.createLinearGradient(-length, 0, robot.radius * 0.8, 0);
  gradient.addColorStop(0, 'rgba(34, 211, 238, 0)');
  gradient.addColorStop(0.45, palette.color);
  gradient.addColorStop(1, palette.accent);
  ctx.fillStyle = gradient;
  ctx.beginPath();
  ctx.moveTo(robot.radius * 0.6, 0);
  ctx.lineTo(-length, -width);
  ctx.lineTo(-length * 0.72, 0);
  ctx.lineTo(-length, width);
  ctx.closePath();
  ctx.fill();

  ctx.globalAlpha = Math.min(1, pulse);
  ctx.strokeStyle = palette.accent;
  ctx.lineWidth = 1.2 + intensity;
  ctx.beginPath();
  ctx.moveTo(-length * 0.5, -robot.radius * 0.55);
  ctx.lineTo(robot.radius * 0.85, -robot.radius * 0.15);
  ctx.moveTo(-length * 0.5, robot.radius * 0.55);
  ctx.lineTo(robot.radius * 0.85, robot.radius * 0.15);
  ctx.stroke();

  ctx.restore();
}

function getAreaControlSurfacePalette(kind: AreaControlVisualKind) {
  switch (kind) {
    case 'emp':
      return { color: '#818cf8', accent: '#e9d5ff' };
    case 'gravity':
      return { color: '#a855f7', accent: '#f0abfc' };
    case 'slow':
      return { color: '#22d3ee', accent: '#a5f3fc' };
    case 'implosion':
      return { color: '#f59e0b', accent: '#fde68a' };
    case 'counterPulse':
      return { color: '#60a5fa', accent: '#ddd6fe' };
    default:
      return { color: '#8b5cf6', accent: '#c4b5fd' };
  }
}

function drawAreaControlSurface(ctx: CanvasRenderingContext2D, robot: RobotState, now: number): void {
  const view = robot as any;
  let kind = view.__areaControlKind as AreaControlVisualKind | undefined;
  let radius = Math.max(robot.radius * 3, view.__areaControlRadius || 0);
  let pulse = Math.max(0, (view.__areaControlPulseTimer || 0) / 28);

  if (view.gravityWellActive) {
    kind = 'gravity';
    radius = Math.max(radius, 200 / (robot.isBoss ? 2.5 : 1));
    pulse = Math.max(pulse, 0.45);
  } else if (view.slowFieldActive) {
    kind = 'slow';
    radius = Math.max(radius, 200 / (robot.isBoss ? 2.5 : 1));
    pulse = Math.max(pulse, 0.36);
  }

  if (!kind || pulse <= 0) return;

  const palette = getAreaControlSurfacePalette(kind);
  const intensity = Math.max(0.35, Math.min(1.5, view.__areaControlIntensity || 0.65));
  const rotation = now / (kind === 'slow' ? 680 : kind === 'gravity' ? -520 : 460);
  const inward = kind === 'gravity' || kind === 'implosion';

  ctx.save();
  ctx.globalAlpha = Math.min(0.78, pulse * 0.62);
  ctx.shadowColor = palette.accent;
  ctx.shadowBlur = 16 + pulse * 18;
  ctx.strokeStyle = palette.color;
  ctx.lineWidth = 1.2 + intensity;
  ctx.setLineDash(kind === 'slow' ? [8, 12] : kind === 'emp' ? [3, 7] : []);

  ctx.beginPath();
  ctx.arc(0, 0, radius, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);

  ctx.rotate(rotation);
  const spokeCount = kind === 'slow' ? 10 : 8;
  for (let i = 0; i < spokeCount; i++) {
    const angle = (i / spokeCount) * Math.PI * 2;
    const outer = radius * (kind === 'slow' ? 0.82 : 0.96);
    const inner = inward ? robot.radius * 1.35 : radius * 0.3;
    ctx.beginPath();
    ctx.moveTo(Math.cos(angle) * inner, Math.sin(angle) * inner);
    ctx.lineTo(Math.cos(angle) * outer, Math.sin(angle) * outer);
    ctx.strokeStyle = i % 2 === 0 ? palette.accent : palette.color;
    ctx.lineWidth = inward ? 1.8 + pulse : 1.1 + pulse;
    ctx.stroke();
  }

  if (kind === 'gravity' || kind === 'implosion') {
    ctx.globalAlpha = Math.min(0.9, pulse * 0.72);
    for (let i = 0; i < 3; i++) {
      const angle = rotation * 1.8 + (i / 3) * Math.PI * 2;
      ctx.beginPath();
      ctx.arc(Math.cos(angle) * robot.radius * 2.1, Math.sin(angle) * robot.radius * 2.1, 3.5 + pulse * 2, 0, Math.PI * 2);
      ctx.fillStyle = palette.accent;
      ctx.fill();
    }
  }

  ctx.restore();
}

function drawControlAffectedSurface(ctx: CanvasRenderingContext2D, robot: RobotState, now: number): void {
  const view = robot as any;
  const pulse = Math.max(0, (view.__controlAffectedTimer || 0) / 22);
  if (pulse <= 0) return;

  const kind = (view.__controlAffectedKind || 'emp') as AreaControlVisualKind;
  const palette = getAreaControlSurfacePalette(kind);
  const radius = robot.radius * (1.12 + pulse * 0.22);

  ctx.save();
  ctx.globalAlpha = Math.min(0.78, pulse * 0.75);
  ctx.strokeStyle = palette.accent;
  ctx.shadowColor = palette.accent;
  ctx.shadowBlur = 10 + pulse * 8;
  ctx.lineWidth = 1.4;
  ctx.setLineDash(kind === 'slow' ? [3, 5] : [2, 4]);
  ctx.rotate(now / 340);
  drawHexPath(ctx, radius, 0);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.restore();
}

function getOffenseImpactSurfacePalette(kind: OffensiveVisualFamily) {
  switch (kind) {
    case 'plasma':
      return { color: '#38bdf8', accent: '#a5f3fc' };
    case 'gauss':
      return { color: '#e5e7eb', accent: '#ffffff' };
    case 'kinetic':
      return { color: '#f59e0b', accent: '#fde68a' };
    case 'nova':
      return { color: '#ef4444', accent: '#fca5a5' };
    default:
      return { color: '#60a5fa', accent: '#bfdbfe' };
  }
}

function drawOffenseImpactSurface(ctx: CanvasRenderingContext2D, robot: RobotState, now: number): void {
  const view = robot as any;
  const impactPulse = Math.max(0, (view.__offenseImpactTimer || 0) / 24);
  const criticalPulse = Math.max(0, (view.__criticalImpactTimer || 0) / 28);
  if (impactPulse <= 0 && criticalPulse <= 0) return;

  const kind = (view.__offenseImpactKind || 'blaster') as OffensiveVisualFamily;
  const palette = getOffenseImpactSurfacePalette(kind);
  const intensity = Math.max(0.35, Math.min(1.7, view.__offenseImpactIntensity || 0.55));
  const radius = robot.radius * (1.05 + intensity * 0.32 + criticalPulse * 0.35);

  ctx.save();
  ctx.globalAlpha = Math.min(0.86, impactPulse * 0.52 + criticalPulse * 0.62);
  ctx.shadowColor = criticalPulse > 0 ? palette.accent : palette.color;
  ctx.shadowBlur = 10 + criticalPulse * 20;
  ctx.strokeStyle = criticalPulse > 0 ? palette.accent : palette.color;
  ctx.lineWidth = 1.2 + intensity + criticalPulse;
  ctx.rotate(now / (kind === 'gauss' || kind === 'kinetic' ? 220 : 360));

  if (kind === 'gauss' || kind === 'kinetic') {
    ctx.beginPath();
    ctx.moveTo(-radius * 1.25, 0);
    ctx.lineTo(radius * 1.25, 0);
    ctx.moveTo(0, -radius * 0.55);
    ctx.lineTo(0, radius * 0.55);
    ctx.stroke();
  } else {
    drawHexPath(ctx, radius, 0);
    ctx.stroke();
  }

  if (criticalPulse > 0) {
    ctx.globalAlpha = Math.min(0.95, criticalPulse * 0.75);
    ctx.setLineDash([4, 6]);
    drawHexPath(ctx, radius * 1.45, -now / 520);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  ctx.restore();
}

function hasOrgan(robot: RobotState, organId: string): boolean {
  return robot.organs?.some(organ => organ.id === organId) ?? false;
}

function hasOrganProfile(robot: RobotState, profile: string): boolean {
  return robot.organs?.some(organ => organ.behaviorProfile === profile) ?? false;
}

function hasBehaviorProtocol(robot: RobotState, type: RobotState['behaviors'][number]['type']): boolean {
  return robot.behaviors?.some(behavior => behavior.type === type) ?? false;
}

function upsertBehaviorProtocol(
  robot: RobotState,
  type: RobotState['behaviors'][number]['type'],
  intensity: number,
  cooldown = 0
): void {
  if (!robot.behaviors) robot.behaviors = [];
  const existing = robot.behaviors.find(behavior => behavior.type === type);
  if (existing) {
    existing.intensity = Math.max(existing.intensity, intensity);
    existing.cooldown = Math.min(existing.cooldown || 0, cooldown);
    return;
  }

  robot.behaviors.push({ type, intensity, cooldown });
}

function getEffectiveViewRange(robot: RobotState): number {
  const role = resolveTacticalCombatRole(robot);
  const baseRange = robot.viewRange ?? 500;
  const passives = robot.passiveAbilities || [];
  const roleSensorBonus =
    role === 'sniper' ? 120 :
    role === 'flanker' ? 60 :
    role === 'support' ? 40 :
    role === 'controller' ? 55 :
    0;
  const equipmentSensorBonus = passives.includes('tactical_vision') ? 110 : 0;

  return Math.max(320, baseRange + roleSensorBonus + equipmentSensorBonus);
}

function getEffectiveWeaponRange(robot: RobotState): number {
  const role = resolveTacticalCombatRole(robot);
  const sensorRange = getEffectiveViewRange(robot);

  if (role === 'sniper') return Math.min(860, sensorRange);
  if (role === 'melee') return Math.min(300, sensorRange);
  if (role === 'tank') return Math.min(480, sensorRange);
  if (role === 'support') return Math.min(560, sensorRange);
  if (role === 'controller') return Math.min(640, sensorRange);
  if (role === 'summoner') return Math.min(590, sensorRange);
  if (role === 'flanker') return Math.min(560, sensorRange);

  return Math.min(620, sensorRange);
}

interface ArenaProps {
  activeUnitsConfig: RobotConfig[];
  onLog: (msg: string, type: 'info' | 'combat' | 'learning') => void;
  onStatsUpdate: (units: RobotState[]) => void;
  onReward: (amount: number) => void;
  onWaveChange?: (wave: number) => void;
  onGameOver: (winner: string, winningTeam: string, finalUnits?: RobotState[]) => void;
  roomId?: string | null;
  isMultiplayer?: boolean;
  selectedRobotId: string | null;
  onSelectRobot: (id: string | null) => void;
  isSlowMotion?: boolean;
  onWaveStateChange?: (state: 'downtime' | 'active', wave?: number) => void;
  triggerNextWave?: number;
}

const Arena = React.memo(function Arena({ activeUnitsConfig, onLog, onStatsUpdate, onReward, onWaveChange, onGameOver, roomId, isMultiplayer, selectedRobotId, onSelectRobot, isSlowMotion, onWaveStateChange, triggerNextWave }: ArenaProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const requestRef = useRef<number>();
  const lastUpdateRef = useRef<number>(0);
  const aiEvalTimerRef = useRef<number>(0);

  // Game state refs to avoid re-renders
  const activeUnitsRef = useRef<RobotState[]>([]);
  const brainsRef = useRef<Map<string, AIBrain>>(new Map());
  const decidersRef = useRef<Map<string, AdaptiveDecider>>(new Map());

  const projectilesRef = useRef<Projectile[]>([]);
  const obstaclesRef = useRef<Obstacle[]>([]);
  const debrisRef = useRef<Debris[]>([]);
  const trapsRef = useRef<TrapZone[]>([]);
  const particlesRef = useRef<Particle[]>([]);
  const floatingTextsRef = useRef<{ x: number, y: number, text: string, color: string, life: number, maxLife: number, fontSize?: number }[]>([]);
  const floatingTextFilterRef = useRef(new FloatingTextFilter());
  const snapshotsBufferRef = useRef<ArenaSnapshot[]>([]);
  const labAbilityLocksRef = useRef<Record<string, number>>({});
  const isGameOverRef = useRef(false);
  const noegenesisBattleIdRef = useRef(`arena_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`);
  const focusedUnitIdRef = useRef<string | null>(null);
  const focusCameraRef = useRef<FocusCameraState>({ x: 0, y: 0, zoom: 1 });
  const [focusedUnitId, setFocusedUnitId] = useState<string | null>(null);

  const mapRadiusRef = useRef<number>(0);
  const birthQueueRef = useRef<RobotState[]>([]);
  const removalQueueRef = useRef<string[]>([]);
  const [wave, setWave] = useState(1);
  const [biome, setBiome] = useState(getBiomeForWave(1));
  const [isAudioMuted, setIsAudioMuted] = useState(false);
  const isAutonomousMode = true; // La IA siempre es autónoma
  const waveManagerRef = useRef(new WaveManager());
  
  const onLogRef = useRef(onLog);
  const onStatsUpdateRef = useRef(onStatsUpdate);
  const onRewardRef = useRef(onReward);
  const onWaveChangeRef = useRef(onWaveChange);
  const onGameOverRef = useRef(onGameOver);
  const onWaveStateChangeRef = useRef(onWaveStateChange);
  const triggerNextWaveRef = useRef(triggerNextWave);

  const activeUnitsConfigRef = useRef(activeUnitsConfig);
  const biomeRef = useRef(biome);
  const backgroundObjectsRef = useRef<{ asteroids: {x:number, y:number, r:number}[], particles: {x:number, y:number}[] }>({ asteroids: [], particles: [] });

  const toggleFocusedUnit = (unitId: string | null) => {
    const nextFocusedId = resolveNextFocusedUnitId(focusedUnitIdRef.current, unitId);
    focusedUnitIdRef.current = nextFocusedId;
    setFocusedUnitId(nextFocusedId);
    onSelectRobot(nextFocusedId ?? unitId);
  };

  const enqueueFloatingText = (
    x: number,
    y: number,
    text: string,
    color: string,
    fallbackMaxLife = 60,
  ) => {
    const decision = floatingTextFilterRef.current.accept({ x, y, text });
    if (!decision.show) return;

    floatingTextsRef.current.push({
      x,
      y,
      text,
      color,
      life: 1,
      maxLife: decision.maxLife || fallbackMaxLife,
      fontSize: decision.fontSize,
    });

    if (floatingTextsRef.current.length > 72) {
      floatingTextsRef.current.splice(0, floatingTextsRef.current.length - 72);
    }
  };

  useEffect(() => {
    activeUnitsConfigRef.current = activeUnitsConfig;
  }, [activeUnitsConfig]);

  useEffect(() => {
    biomeRef.current = biome;
  }, [biome]);

  useEffect(() => { onLogRef.current = onLog; }, [onLog]);
  useEffect(() => { onStatsUpdateRef.current = onStatsUpdate; }, [onStatsUpdate]);
  useEffect(() => { onRewardRef.current = onReward; }, [onReward]);
  useEffect(() => { onWaveChangeRef.current = onWaveChange; }, [onWaveChange]);
  useEffect(() => { onGameOverRef.current = onGameOver; }, [onGameOver]);
  useEffect(() => { onWaveStateChangeRef.current = onWaveStateChange; }, [onWaveStateChange]);

  // Suscripción al bus de telemetría doctrinal.
  // Solo reenvía al battle log técnico los eventos emitidos con debug=true.
  // Para activar el debug doctrinal, pasar debug:true en AbilityDoctrinePlanInput.
  useEffect(() => {
    const unsub = DoctrineEventBus.subscribe(event => {
      onLogRef.current(
        `[D1:${event.kind}] ${event.robotName} | ${event.reason}`,
        'learning',
      );
    });
    return unsub;
  }, []);

  useEffect(() => {
    if (triggerNextWave && triggerNextWave !== triggerNextWaveRef.current) {
      triggerNextWaveRef.current = triggerNextWave;
      waveManagerRef.current.startWave(triggerNextWave);
    }
  }, [triggerNextWave]);

  useEffect(() => {
    const wm = waveManagerRef.current;
    
    wm.onEnemySpawn = (enemy) => {
      // Determinar tipos visuales basados en la clase del enemigo
      const isTank = enemy.type === 'tank' || enemy.type === 'colossus' || enemy.type === 'necromancer';
      const isAgile = enemy.type === 'agile' || enemy.type === 'scavenger' || enemy.type === 'parasite';
      const roleBehaviors: RobotState['behaviors'] =
        enemy.type === 'brawler' ? [{ type: 'MELEE', intensity: 1.1, cooldown: 0 }, { type: 'STALKER', intensity: 0.45, cooldown: 0 }] :
        enemy.type === 'summoner' || enemy.type === 'replicator' ? [{ type: 'SUMMONER', intensity: 0.95, cooldown: 90 }, { type: 'GUARDIAN', intensity: 0.35, cooldown: 0 }] :
        enemy.type === 'parasite' ? [{ type: 'PARASITE', intensity: 1.0, cooldown: 0 }, { type: 'SPLITTER', intensity: 0.45, cooldown: 180 }] :
        enemy.type === 'necromancer' ? [{ type: 'PARASITE', intensity: 0.9, cooldown: 0 }, { type: 'SUMMONER', intensity: 1.15, cooldown: 40 }] :
        [];
      const specialBehaviorEnemy = roleBehaviors.length > 0;
      
      const casteNames: Record<string, string> = {
        'tank': 'GRIEVOUS GUARD',
        'agile': 'SWIFT HARVESTER',
        'standard': 'DRONE SCAVENGER',
        'stalker': 'NIGHT HUNTER',
        'queen': 'GENESIS MOTHER',
        'soldier': 'DRONE SOLDIER',
        'scavenger': 'DRONE SCAVENGER',
        'brawler': 'MAW BRAWLER',
        'parasite': 'SPORE PARASITE',
        'summoner': 'GENESIS NODE',
        'replicator': 'REPLICATOR NODE',
        'necromancer': 'NECROSIS NODE',
        'colossus': 'COLOSSUS'
      };
      const enemyColor =
        enemy.isBoss ? '#f43f5e' :
        enemy.type === 'brawler' ? '#ef4444' :
        enemy.type === 'parasite' ? '#84cc16' :
        enemy.type === 'summoner' || enemy.type === 'replicator' ? '#60a5fa' :
        enemy.type === 'necromancer' ? '#a855f7' :
        isTank ? '#3b82f6' :
        isAgile ? '#10b981' :
        '#f59e0b';

      const newEnemy: RobotState = {
          id: enemy.id,
          classId: enemy.type,
          name: enemy.isBoss ? (casteNames[enemy.type] || `APEX ${enemy.type.toUpperCase()}`) : (casteNames[enemy.type]?.toLowerCase() || `Drone ${enemy.type}`),
          health: enemy.hp,
          currentHealth: enemy.hp,
          speed: enemy.speed,
          damage: (enemy.type === 'brawler' ? 10 : enemy.type === 'parasite' ? 7 : 5) * (enemy.isBoss ? 4 : 1) * (enemy.damageMultiplier ?? 1),
          cooldown: Math.max(34, Math.round((enemy.type === 'brawler' ? 42 : isAgile ? 30 : isTank ? 90 : 60) * (enemy.cooldownMultiplier ?? 1))),
          color: enemyColor,
          aggressiveness: enemy.type === 'brawler' ? 1.1 : enemy.type === 'parasite' ? 0.8 : isAgile ? 0.9 : 0.5,
          evasion: enemy.type === 'parasite' ? 0.65 : isAgile ? 0.7 : 0.2,
          radius: 6 + (enemy.isBoss ? 12 : (isTank ? 3 : 0)),
          team: 'enemy',
          isHordeUnit: !enemy.isBoss && !specialBehaviorEnemy && (enemy.threatMultiplier ?? 1) < 1.55,
          hordeRole: enemy.type,
          x: enemy.position.x,
          y: enemy.position.y,
          angle: Math.PI,
          state: 'ACTIVE',
          currentCooldown: 0,
          isBoss: enemy.isBoss,
          chassisType: isTank ? 'heavy' : isAgile ? 'light' : 'standard',
          weaponType: isTank ? 'gauss' : isAgile ? 'plasma' : 'blaster',
          locomotionType: isTank ? 'tracks' : isAgile ? 'thrusters' : 'bipedal',
          organs: [],
          robotAbilities: enemy.type === 'summoner' || enemy.type === 'replicator' || enemy.type === 'necromancer' ? ['spawn_progeny'] : [],
          passiveAbilities: [],
          activeAbilityId: null,
          abilityCooldowns: {},
          energy: 100,
          maxEnergy: 100,
          resonanceLevel: 1,
          resonanceScore: 0,
          morale: 1.0,
          trauma: 0,
          tacticalEntropy: 0,
          resonantCohesion: 1.0,
          dominantDoctrine: (enemy.threatMultiplier ?? 1) >= 1.55 ? 'Amenaza compacta' : 'Standard Hostile',
          hiveCompatibility: 1.0,
          socialMemory: {},
          recentActions: [],
          currentActionWindow: 0,
          lastKillsInWindow: 0,
          lastDamageDealtInWindow: 0,
          lastDamageTakenInWindow: 0,
          lastKnockbackDealtInWindow: 0,
          cognitiveSignature:
            enemy.type === 'parasite' || enemy.type === 'necromancer' ? 'PARASITE' :
            enemy.type === 'summoner' || enemy.type === 'replicator' ? 'SWARM' :
            enemy.type === 'brawler' ? 'BERSERK' :
            undefined,
          behaviors: roleBehaviors
      };
      if (enemy.type === 'necromancer') {
        (newEnemy as any).isNecromancerOrganism = true;
        (newEnemy as any).isParasiticOrganism = true;
      }
      if (enemy.type === 'parasite') {
        (newEnemy as any).isParasiticOrganism = true;
      }
      if (enemy.type === 'summoner' || enemy.type === 'replicator') {
        (newEnemy as any).isCollective = true;
      }
      activeUnitsRef.current.push(newEnemy);
    };

    wm.onWaveStart = (waveNum) => {
      const currentBiome = getBiomeForWave(waveNum);
      setWave(waveNum);
      setBiome(currentBiome);
      startTimeRef.current = Date.now();
      onLogRef.current(`¡Nueva Oleada ${waveNum} iniciada en ${currentBiome.name}!`, 'info');
      DoctrineEventBus.reset();
      
      // Regenerar entorno solo al inicio de la oleada
      const canvas = canvasRef.current;
      if (canvas) {
        generateEnvironment(canvas.width, canvas.height);
      }

      // Limpiar enemigos residuales y resetear jugadores
      activeUnitsRef.current = activeUnitsRef.current.filter(u => u.team === 'player');
      activeUnitsRef.current.forEach(u => {
        u.currentHealth = u.health;
        u.state = 'ACTIVE';
        u.respawnTimer = 0;
      });
    };

    wm.onWaveFail = (waveNum) => {
      onLogRef.current(`[CRÍTICO] Unidades destruidas. Reintentando Oleada ${waveNum}...`, 'combat');
    };

    wm.onWaveStateChange = (state, wave) => {
      if (onWaveStateChangeRef.current) {
        onWaveStateChangeRef.current(state, wave);
      }
    };

    wm.onWaveComplete = (waveNum, reward) => {
      if (onWaveChangeRef.current) onWaveChangeRef.current(waveNum);
      onRewardRef.current(reward);
      onLogRef.current(`[SISTEMA] Secuencia de Recuperación Cognitiva Iniciada.`, 'info');
      
      const textAdder = (x: number, y: number, text: string, color: string) => {
        enqueueFloatingText(x, y, text, color, 100);
      };

      processCognitiveRecovery(activeUnitsRef.current, onLogRef.current, textAdder);
    };

    wm.getRobots = () => activeUnitsRef.current.filter(u => u.team !== 'enemy');
    wm.getEnemyCount = () => activeUnitsRef.current.filter(
      u => u.team === 'enemy' && u.currentHealth > 0 && u.state !== 'RESPAWNING',
    ).length;
    wm.setEnemiesState = (state) => {
        if (state === 'PATROL') {
            activeUnitsRef.current.filter(u => u.team === 'enemy').forEach(e => e.currentTargetId = undefined);
        }
    };
  }, []); // Sin dependencias para que solo se ejecute una vez

  useEffect(() => {
    // Start first wave
    waveManagerRef.current.startWave(1);
  }, []);
  const [selectedUnitForMemory, setSelectedUnitForMemory] = useState<string | null>(null);
  const startTimeRef = useRef<number>(Date.now());

  // Dynamic Environment based on screen size and orientation
  const generateEnvironment = (w: number, h: number) => {
    const isPortrait = h > w;
    const s = Math.min(1, Math.min(w, h) / 600); // Scale factor

    let newObstacles: Obstacle[] = [];
    let newTraps: TrapZone[] = [];

    if (isPortrait) {
      newObstacles = [
        { id: 'obs1', x: w / 2 - 120 * s, y: h / 2 - 160 * s, width: 240 * s, height: 40 * s, type: 'titanium' },
        { id: 'obs2', x: w / 2 - 120 * s, y: h / 2 + 120 * s, width: 240 * s, height: 40 * s, type: 'silicon', hp: 50, maxHp: 50 },
      ];
      newTraps = [
        { id: 'trap1', x: w / 2, y: h / 2, radius: 60 * s }
      ];
    } else {
      const layouts = [
        // Layout A: Central Wall (Flanking)
        (w: number, h: number, s: number) => {
          newObstacles = [
            { id: 'obs1', x: w / 2 - 40 * s, y: h / 2 - 200 * s, width: 80 * s, height: 150 * s, type: 'titanium' },
            { id: 'obs2', x: w / 2 - 40 * s, y: h / 2 + 50 * s, width: 80 * s, height: 150 * s, type: 'silicon', hp: 50, maxHp: 50 }
          ];
          newTraps = [
            { id: 'trap1', x: w / 2 - 150 * s, y: h / 2, radius: 50 * s },
            { id: 'trap2', x: w / 2 + 150 * s, y: h / 2, radius: 50 * s }
          ];
        },
        // Layout B: Four Pillars (CQC & Evasion)
        (w: number, h: number, s: number) => {
          newObstacles = [
            { id: 'obs1', x: w * 0.25, y: h * 0.25, width: 80 * s, height: 80 * s, type: 'titanium' },
            { id: 'obs2', x: w * 0.75 - 80 * s, y: h * 0.25, width: 80 * s, height: 80 * s, type: 'silicon', hp: 50, maxHp: 50 },
            { id: 'obs3', x: w * 0.25, y: h * 0.75 - 80 * s, width: 80 * s, height: 80 * s, type: 'silicon', hp: 50, maxHp: 50 },
            { id: 'obs4', x: w * 0.75 - 80 * s, y: h * 0.75 - 80 * s, width: 80 * s, height: 80 * s, type: 'titanium' },
          ];
          newTraps = [
            { id: 'trap1', x: w / 2, y: h / 2, radius: 70 * s }
          ];
        },
        // Layout C: Sniper gates. Keep the lanes readable without screen-wide plates.
        (w: number, h: number, s: number) => {
          const gateW = Math.min(260 * s, w * 0.16);
          const gateH = Math.min(110 * s, h * 0.14);
          newObstacles = [
            { id: 'obs1', x: w * 0.22 - gateW / 2, y: h / 2 - 130 * s, width: gateW, height: gateH, type: 'titanium' },
            { id: 'obs2', x: w * 0.78 - gateW / 2, y: h / 2 + 30 * s, width: gateW, height: gateH, type: 'titanium' },
            { id: 'obs3', x: w / 2 - 40 * s, y: h / 2 - 40 * s, width: 80 * s, height: 80 * s, type: 'silicon', hp: 80, maxHp: 80 },
          ];
          newTraps = [
            { id: 'trap1', x: w / 2, y: h / 2 - 150 * s, radius: 40 * s },
            { id: 'trap2', x: w / 2, y: h / 2 + 150 * s, radius: 40 * s }
          ];
        },
        // Layout D: Standard Asymmetric
        (w: number, h: number, s: number) => {
          newObstacles = [
            { id: 'obs1', x: w / 2 - 150 * s, y: h / 2 - 200 * s, width: 300 * s, height: 60 * s, type: 'titanium' },
            { id: 'obs2', x: w / 2 - 150 * s, y: h / 2 + 140 * s, width: 300 * s, height: 60 * s, type: 'silicon', hp: 60, maxHp: 60 },
            { id: 'obs3', x: w / 2 - 350 * s, y: h / 2 - 80 * s, width: 60 * s, height: 160 * s, type: 'silicon', hp: 40, maxHp: 40 },
            { id: 'obs4', x: w / 2 + 290 * s, y: h / 2 - 80 * s, width: 60 * s, height: 160 * s, type: 'titanium' },
          ];
          newTraps = [
            { id: 'trap1', x: w / 2 - 200 * s, y: h / 2 + 50 * s, radius: 45 * s },
            { id: 'trap2', x: w / 2 + 200 * s, y: h / 2 - 50 * s, radius: 45 * s }
          ];
        }
      ];

      const randomLayout = layouts[Math.floor(GlobalRNG.random() * layouts.length)];
      randomLayout(w, h, s);
    }
    
    newObstacles = newObstacles.map(obs => {
      const cx = obs.x + obs.width / 2;
      const cy = obs.y + obs.height / 2;
      let vertices;
      if (cx < w / 2 && cy < h / 2) {
        vertices = [{ x: obs.x, y: obs.y }, { x: obs.x + obs.width, y: obs.y }, { x: obs.x, y: obs.y + obs.height }];
      } else if (cx >= w / 2 && cy < h / 2) {
        vertices = [{ x: obs.x, y: obs.y }, { x: obs.x + obs.width, y: obs.y }, { x: obs.x + obs.width, y: obs.y + obs.height }];
      } else if (cx < w / 2 && cy >= h / 2) {
        vertices = [{ x: obs.x, y: obs.y + obs.height }, { x: obs.x + obs.width, y: obs.y + obs.height }, { x: obs.x, y: obs.y }];
      } else {
        vertices = [{ x: obs.x + obs.width, y: obs.y + obs.height }, { x: obs.x, y: obs.y + obs.height }, { x: obs.x + obs.width, y: obs.y }];
      }
      return { ...obs, shape: 'triangle' as const, vertices, isDestructible: obs.type === 'silicon' };
    });
    
    obstaclesRef.current = newObstacles;
    trapsRef.current = newTraps;
    debrisRef.current = [];

    // Pre-generar fondo estático para evitar parpadeos y ahorrar CPU
    const asteroids = [];
    for (let i = 0; i < 20; i++) {
      asteroids.push({
        x: GlobalRNG.random() * w,
        y: GlobalRNG.random() * h,
        r: GlobalRNG.random() * 20 + 10
      });
    }
    const bgParticles = [];
    for (let i = 0; i < 30; i++) {
      bgParticles.push({
        x: GlobalRNG.random() * w,
        y: GlobalRNG.random() * h
      });
    }
    backgroundObjectsRef.current = { asteroids, particles: bgParticles };
  };

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    // Initial map radius
    mapRadiusRef.current = Math.min(canvas.width, canvas.height) / 2;

    // Handle Resize
    const resizeCanvas = () => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const parent = canvas.parentElement;
      if (parent) {
        canvas.width = parent.clientWidth;
        canvas.height = parent.clientHeight;
      } else {
        canvas.width = window.innerWidth;
        canvas.height = window.innerHeight;
      }
      mapRadiusRef.current = Math.min(canvas.width, canvas.height) / 2;
      waveManagerRef.current.setDimensions(canvas.width, canvas.height);
    };

    window.addEventListener('resize', resizeCanvas);
    resizeCanvas();
    
    // Generar entorno inicial
    generateEnvironment(canvas.width, canvas.height);

    const cloneConfiguredOrgans = (config: RobotConfig) =>
      (config.organs || []).map(organ => ({
        ...organ,
        psychologicalDrift: [...organ.psychologicalDrift],
        aiDirective: { ...organ.aiDirective },
        traits: organ.traits ? [...organ.traits] : undefined,
        grantedAbilities: organ.grantedAbilities ? [...organ.grantedAbilities] : undefined,
      }));

    const clearOrganBehaviorFlags = (robot: RobotState) => {
      delete (robot as any).organTargetPriority;
      delete (robot as any).organCombatRole;
      delete (robot as any).organSelfPreservationThreshold;
      delete (robot as any).organAllyAttachment;
      delete (robot as any)._organBaseAgg;
      delete (robot as any)._organBaseEva;
      delete (robot as any).isBerserking;
      delete (robot as any).isVampirePredator;
      delete (robot as any).isPhantomMode;
      delete (robot as any).isEntropic;
      delete (robot as any).isCollective;
      delete (robot as any).isDefensiveOrganism;
      delete (robot as any).isSupportOrganism;
      delete (robot as any).isParasiticOrganism;
    };

    const applyLivingConfig = (robot: RobotState, config: RobotConfig) => {
      const configuredOrgans = cloneConfiguredOrgans(config);
      const organAbilities = configuredOrgans.flatMap(organ => organ.grantedAbilities || []);
      const previousBehaviorByType = new Map((robot.behaviors || []).map(behavior => [behavior.type, behavior]));
      const preserveBehaviorRuntime = (behavior: RobotState['behaviors'][number]) => {
        const previous = previousBehaviorByType.get(behavior.type);
        return {
          ...behavior,
          cooldown: previous?.cooldown ?? behavior.cooldown ?? 0,
          timer: previous?.timer ?? behavior.timer,
        };
      };
      const mergeBehaviors = (behaviors: RobotState['behaviors']) => {
        const merged = new Map<RobotState['behaviors'][number]['type'], RobotState['behaviors'][number]>();
        behaviors.forEach(behavior => {
          const withRuntime = preserveBehaviorRuntime(behavior);
          const existing = merged.get(withRuntime.type);
          if (!existing) {
            merged.set(withRuntime.type, withRuntime);
            return;
          }

          existing.intensity = Math.max(existing.intensity, withRuntime.intensity);
          existing.cooldown = Math.max(existing.cooldown || 0, withRuntime.cooldown || 0);
          existing.timer = existing.timer ?? withRuntime.timer;
        });
        return [...merged.values()];
      };
      const runtimeOrganBonuses = configuredOrgans.reduce<Record<string, number>>((acc, organ) => {
        if (!organ.bonusStats) return acc;
        Object.entries(organ.bonusStats).forEach(([key, value]) => {
          if (typeof value === 'number') acc[key] = (acc[key] || 0) + value;
        });
        return acc;
      }, {});

      clearOrganBehaviorFlags(robot);
      robot.organs = configuredOrgans;
      robot.robotAbilities = normalizeAbilityIds([...(config.robotAbilities || []), ...organAbilities]);
      robot.passiveAbilities = [...(config.passiveAbilities || [])];
      robot.behaviors = mergeBehaviors([...(config.behaviors || [])]);
      robot.morale = config.morale ?? robot.morale ?? 1.0;
      robot.trauma = config.trauma ?? robot.trauma ?? 0;
      robot.cognitiveSignature = config.cognitiveSignature;
      robot.aggressiveness = config.aggressiveness ?? robot.aggressiveness ?? 0.5;
      robot.evasion = config.evasion ?? robot.evasion ?? 0.5;
      robot.viewRange = (((config as Partial<RobotState>).viewRange) ?? 500) + (runtimeOrganBonuses.viewRange || 0);
      robot.maxEnergy = ((config as any).maxEnergy ?? 100) + (runtimeOrganBonuses.maxEnergy || 0);
      robot.energy = Math.min(robot.maxEnergy, robot.energy ?? robot.maxEnergy);

      if (configuredOrgans.length > 0) {
        applyOrganBehavior(robot);
        robot.behaviors = mergeBehaviors(robot.behaviors || []);
      }
    };

    // Sincronizar unidades activas - Prioridad: Cargar Jugadores primero
    const setupInitialRobots = () => {
      const radius = Math.min(canvas.width, canvas.height) / 2 * 0.8;
      const cx = canvas.width / 2;
      const cy = canvas.height / 2;
      const currentConfigs = activeUnitsConfigRef.current;

      const players: RobotState[] = (currentConfigs || []).map((config, index) => {
        if (!brainsRef.current.has(config.classId)) {
          brainsRef.current.set(config.classId, new AIBrain(config.classId));
        }
        if (!decidersRef.current.has(config.classId)) {
          decidersRef.current.set(config.classId, new AdaptiveDecider(config.classId));
        }
        
        // Mantener estado si ya existe para evitar parpadeos o teletransporte
        const existing = activeUnitsRef.current.find(u => u.id === config.id);
        if (existing) {
          if (existing.team === 'player') NoegenesisMemoryEngine.ensureUnitIdentity(existing);
          return existing;
        }

        const angle = (index / (currentConfigs?.length || 1)) * Math.PI * 2;
        const player: RobotState = {
          ...config,
          team: 'player',
          logicChains: config.logicChains || [],
          x: cx + Math.cos(angle) * radius,
          y: cy + Math.sin(angle) * radius,
          angle: angle + Math.PI,
          currentHealth: config.health,
          currentCooldown: 0,
          state: 'ACTIVE',
          respawnTimer: 0,
          frustration: 0,
          configVersion: config.configVersion || 0,
          flankDirection: GlobalRNG.random() > 0.5 ? 1 : -1,
          overload: 0,
          isDashing: false,
          dashTimer: 0,
          learningPenaltyTimer: 0,
          combos: ComboSynthesizer.loadRegistry(config.classId, config),
          organs: [],
          energy: 100,
          maxEnergy: 100,
          resonanceLevel: 1,
          recentActions: [],
          currentActionWindow: 0,
          lastKillsInWindow: 0,
          lastDamageDealtInWindow: 0,
          lastDamageTakenInWindow: 0,
          lastKnockbackDealtInWindow: 0,
          morale: config.morale ?? 1.0,
          trauma: config.trauma ?? 0,
          tacticalEntropy: 0,
          resonantCohesion: 1.0,
          socialMemory: {},
          hiveCompatibility: 1.0,
          behaviors: config.behaviors ?? [],
          cognitiveSignature: config.cognitiveSignature,
          aggressiveness: config.aggressiveness ?? 0.5,
          evasion: config.evasion ?? 0.5,
        };
        applyLivingConfig(player, config);
        NoegenesisMemoryEngine.ensureUnitIdentity(player);
        return player;
      });

      // Conservar enemigos ya existentes
      const currentEnemies = activeUnitsRef.current.filter(u => u.team === 'enemy');
      activeUnitsRef.current = [...players, ...currentEnemies];
    };

    setupInitialRobots();
    projectilesRef.current = [];
    floatingTextFilterRef.current.reset();
    isGameOverRef.current = false;
    lastUpdateRef.current = Date.now();

    const addFloatingText = (x: number, y: number, text: string, color: string) => {
      enqueueFloatingText(x, y, text, color);
    };

    const spawnFirePatternShot = (robot: RobotState, shot: PendingFirePatternShot) => {
      const weaponType = shot.weaponType ?? robot.weaponType;
      projectilesRef.current.push({
        id: `proj_${Date.now()}_${GlobalRNG.random().toString(36).substr(2, 9)}`,
        x: shot.x,
        y: shot.y,
        vx: shot.vx,
        vy: shot.vy,
        damage: shot.damage,
        ownerId: robot.id,
        active: true,
        life: shot.life,
        color: shot.color,
        radius: shot.radius,
        weaponType,
        pierces: shot.pierces,
        projectileBehavior: shot.projectileBehavior ? { ...shot.projectileBehavior } : undefined,
      });
      spawnMuzzleFlashVisual({
        shooter: robot,
        particles: particlesRef.current,
        weaponType,
        angle: shot.angle,
        power: shot.muzzlePower,
      });
    };

    const queueOrSpawnFirePatternShot = (robot: RobotState, shot: FirePatternShot, angle: number, muzzlePower: number) => {
      const pendingShot: PendingFirePatternShot = { ...shot, angle, muzzlePower };
      if (pendingShot.delayFrames <= 0) {
        spawnFirePatternShot(robot, pendingShot);
        return;
      }

      const pending = ((robot as any).__pendingFirePatternShots ?? []) as PendingFirePatternShot[];
      pending.push(pendingShot);
      (robot as any).__pendingFirePatternShots = pending;
    };

    const flushPendingFirePatternShots = (robot: RobotState) => {
      const pending = ((robot as any).__pendingFirePatternShots ?? []) as PendingFirePatternShot[];
      if (pending.length === 0) return;

      const remaining: PendingFirePatternShot[] = [];
      pending.forEach(shot => {
        const nextShot = { ...shot, delayFrames: shot.delayFrames - 1 };
        if (nextShot.delayFrames <= 0) {
          spawnFirePatternShot(robot, nextShot);
        } else {
          remaining.push(nextShot);
        }
      });
      (robot as any).__pendingFirePatternShots = remaining;
    };

    const emitLabResult = (detail: {
      abilityId: string;
      abilityName: string;
      unitName: string;
      targetName?: string;
      synergyName?: string;
      status: 'ok' | 'error' | 'queued';
      message: string;
    }) => {
      window.dispatchEvent(new CustomEvent('lab-ability-result', { detail }));
    };

    const createMinion = (
      parent: RobotState,
      kind: 'drone' | 'husk',
      target?: RobotState | null,
      index = 0
    ): RobotState => {
      const isHusk = kind === 'husk';
      const angle = parent.angle + (index - 0.5) * 0.8 + (GlobalRNG.random() - 0.5) * 0.4;
      const distance = parent.radius + 18 + index * 8;

      return {
        ...parent,
        id: `${kind}_${parent.id}_${Date.now()}_${index}_${Math.floor(GlobalRNG.random() * 1000)}`,
        classId: `${kind}_${parent.classId}`,
        name: isHusk ? 'Zombi Sintetico' : 'Micro-Zangano',
        x: parent.x + Math.cos(angle) * distance,
        y: parent.y + Math.sin(angle) * distance,
        angle,
        health: isHusk ? 34 : Math.max(18, parent.health * 0.16),
        currentHealth: isHusk ? 34 : Math.max(18, parent.health * 0.16),
        radius: isHusk ? Math.max(4, parent.radius * 0.68) : 4,
        speed: isHusk
          ? Math.max(HUSK_SPEED_FLOOR, parent.speed * HUSK_SPEED_SCALE)
          : parent.speed * DRONE_SPEED_SCALE,
        damage: isHusk ? Math.max(7, parent.damage * 0.55) : Math.max(3, parent.damage * 0.38),
        cooldown: isHusk ? 48 : 38,
        currentCooldown: 0,
        color: isHusk ? '#84cc16' : '#60a5fa',
        team: parent.team,
        isBoss: false,
        isHordeUnit: false,
        hordeRole: isHusk ? 'infected' : 'summon',
        isSummon: true,
        parentId: parent.id,
        lifespan: isHusk ? 760 : 520,
        organs: [],
        robotAbilities: [],
        passiveAbilities: [],
        activeAbilityId: null,
        abilityCooldowns: {},
        energy: 0,
        maxEnergy: 0,
        resonanceLevel: 0,
        currentTargetId: target?.id || parent.currentTargetId,
        cognitiveSignature: isHusk ? 'PARASITE' : 'SWARM',
        behaviors: [{ type: 'MELEE', intensity: isHusk ? 1.15 : 1.0, cooldown: 0 }],
        recentActions: [],
        currentActionWindow: 0,
        lastKillsInWindow: 0,
        lastDamageDealtInWindow: 0,
        lastDamageTakenInWindow: 0,
        lastKnockbackDealtInWindow: 0,
        morale: 1,
        trauma: 0,
        tacticalEntropy: isHusk ? 0.8 : 0.1,
        resonantCohesion: 1,
        socialMemory: {},
        hiveCompatibility: isHusk ? 0.2 : 1,
        state: 'ACTIVE',
      } as RobotState;
    };

    const raiseInfectedHusk = (parent: RobotState, fallen: RobotState, index = 0) => {
      const target = activeUnitsRef.current.find(unit =>
        unit.team !== parent.team &&
        unit.currentHealth > 0 &&
        unit.state === 'ACTIVE'
      );
      const husk = createMinion(parent, 'husk', target, index);
      husk.x = fallen.x + (GlobalRNG.random() - 0.5) * 24;
      husk.y = fallen.y + (GlobalRNG.random() - 0.5) * 24;
      (husk as any).isInfectedHusk = true;
      birthQueueRef.current.push(husk);

      addFloatingText(fallen.x, fallen.y - 26, 'CONVERSION', '#84cc16');
      particlesRef.current.push({
        x: fallen.x,
        y: fallen.y,
        vx: 0,
        vy: 0,
        life: 1,
        decay: 0.018,
        color: '#84cc16',
        size: 22,
        maxSize: 96,
        lineWidth: 2,
        kind: 'ring',
      });
    };

    const spawnRoleLabTargets = (caster: RobotState, role: string) => {
      const canvas = canvasRef.current;
      if (!canvas) return;

      const count = role === 'summoner' ? 4 : role === 'necrosis' ? 3 : 2;
      for (let i = 0; i < count; i++) {
        const angle = caster.angle + (i - (count - 1) / 2) * 0.58;
        const distance = role === 'melee' ? 105 + i * 26 : 150 + i * 34;
        const hp = role === 'necrosis' ? 18 : role === 'parasite' ? 28 : 42;
        const target: RobotState = {
          id: `role_lab_enemy_${role}_${Date.now()}_${i}_${Math.floor(GlobalRNG.random() * 1000)}`,
          classId: `role_lab_${role}`,
          name: role === 'necrosis' ? 'Huesped Fragil' : 'Blanco Vivo',
          health: hp,
          currentHealth: hp,
          speed: role === 'melee' ? 0.55 : 0.34,
          damage: 3,
          cooldown: 76,
          color: role === 'necrosis' ? '#a855f7' : '#f97316',
          aggressiveness: 0.45,
          evasion: 0.15,
          radius: 6,
          team: 'enemy',
          isBoss: false,
          isHordeUnit: false,
          hordeRole: 'role_lab',
          x: Math.max(24, Math.min(canvas.width - 24, caster.x + Math.cos(angle) * distance)),
          y: Math.max(24, Math.min(canvas.height - 24, caster.y + Math.sin(angle) * distance)),
          angle: angle + Math.PI,
          state: 'ACTIVE',
          currentCooldown: 20 + i * 8,
          chassisType: 'standard',
          weaponType: 'blaster',
          locomotionType: 'bipedal',
          organs: [],
          robotAbilities: [],
          passiveAbilities: [],
          activeAbilityId: null,
          abilityCooldowns: {},
          energy: 0,
          maxEnergy: 0,
          resonanceLevel: 0,
          resonanceScore: 0,
          morale: 1,
          trauma: 0,
          tacticalEntropy: role === 'necrosis' ? 0.8 : 0,
          currentEntropy: role === 'necrosis' ? 0.85 : 0,
          resonantCohesion: 1,
          dominantDoctrine: 'Role Lab',
          hiveCompatibility: 0,
          socialMemory: {},
          recentActions: [],
          currentActionWindow: 0,
          lastKillsInWindow: 0,
          lastDamageDealtInWindow: 0,
          lastDamageTakenInWindow: 0,
          lastKnockbackDealtInWindow: 0,
          behaviors: [],
        } as RobotState;
        (target as any).isRoleLabUnit = true;
        activeUnitsRef.current.push(target);
      }
    };

    const releaseDeathSwarm = (robot: RobotState) => {
      if (!hasOrgan(robot, 'org_enjambre_neumatico')) return;
      if (robot.isSummon || (robot as any).deathSwarmReleased) return;

      (robot as any).deathSwarmReleased = true;
      const droneCount = 3;
      for (let i = 0; i < droneCount; i++) {
        const drone = NaturalScience.createProgeny(robot);
        drone.id = `swarm_${robot.id}_${Date.now()}_${i}_${Math.floor(GlobalRNG.random() * 1000)}`;
        drone.name = 'Drone Neumatico';
        drone.team = robot.team;
        drone.lifespan = 480;
        drone.currentTargetId = robot.currentTargetId;
        drone.x = robot.x + (GlobalRNG.random() - 0.5) * 34;
        drone.y = robot.y + (GlobalRNG.random() - 0.5) * 34;
        drone.behaviors = [{ type: 'MELEE', intensity: 1.0 }];
        birthQueueRef.current.push(drone);
      }

      addFloatingText(robot.x, robot.y - 34, 'ENJAMBRE LIBERADO', '#facc15');
      for (let i = 0; i < 16; i++) {
        const angle = (i / 16) * Math.PI * 2;
        particlesRef.current.push({
          x: robot.x,
          y: robot.y,
          vx: Math.cos(angle) * (1.5 + GlobalRNG.random() * 2.5),
          vy: Math.sin(angle) * (1.5 + GlobalRNG.random() * 2.5),
          life: 0.9,
          decay: 0.035,
          color: '#facc15',
          size: 2 + GlobalRNG.random() * 2,
        });
      }
    };

    const feedParasiticScavengers = (fallen: RobotState, allUnits: RobotState[]) => {
      allUnits.forEach(unit => {
        if (unit.id === fallen.id || unit.currentHealth <= 0) return;
        const canFeed =
          hasOrganProfile(unit, 'parasitic') ||
          hasBehaviorProtocol(unit, 'PARASITE') ||
          (unit as any).isParasiticOrganism ||
          (unit as any).isNecromancerOrganism;
        if (!canFeed) return;
        if (Math.hypot(unit.x - fallen.x, unit.y - fallen.y) > 220) return;

        const maxHp = getEffectiveHealthMax(unit);
        const overloadCap = Math.max(100, unit.maxEnergy || 100);
        unit.overload = Math.min(overloadCap, (unit.overload || 0) + 18);
        unit.currentHealth = Math.min(maxHp, unit.currentHealth + maxHp * 0.06);
        const husksOnTeam = allUnits.filter(ally =>
          ally.team === unit.team &&
          ally.currentHealth > 0 &&
          (ally as any).isInfectedHusk
        ).length;
        const necrosisReady = ((unit as any).necrosisRaiseCooldown || 0) <= 0;
        if (
          fallen.team !== unit.team &&
          !fallen.isBoss &&
          necrosisReady &&
          husksOnTeam < 6 &&
          (hasBehaviorProtocol(unit, 'PARASITE') || (unit as any).isNecromancerOrganism || hasOrganProfile(unit, 'parasitic'))
        ) {
          raiseInfectedHusk(unit, fallen, husksOnTeam);
          (unit as any).necrosisRaiseCooldown = (unit as any).isNecromancerOrganism ? 120 : 280;
        }
        if (GlobalRNG.random() < 0.45) {
          addFloatingText(unit.x, unit.y - 26, 'ABSORCION', '#84cc16');
        }
      });
    };

    const pulseMedicalMatrix = (robot: RobotState, allUnits: RobotState[]) => {
      if (!hasOrgan(robot, 'org_matriz_medica')) return;

      (robot as any).medicalPulseTimer = ((robot as any).medicalPulseTimer || 0) - 1;
      if ((robot as any).medicalPulseTimer > 0) return;

      const allies = allUnits
        .filter(unit =>
          unit.team === robot.team &&
          unit.id !== robot.id &&
          unit.currentHealth > 0 &&
          unit.currentHealth < getEffectiveHealthMax(unit) * 0.96 &&
          Math.hypot(unit.x - robot.x, unit.y - robot.y) <= 240
        )
        .sort((a, b) =>
          (a.currentHealth / getEffectiveHealthMax(a)) -
          (b.currentHealth / getEffectiveHealthMax(b))
        );

      if (allies.length === 0) {
        (robot as any).medicalPulseTimer = 90;
        return;
      }

      const patient = allies[0];
      const maxHealth = getEffectiveHealthMax(patient);
      const beforeHealth = patient.currentHealth;
      const healAmount = 12 + maxHealth * 0.04;
      patient.currentHealth = Math.min(maxHealth, patient.currentHealth + healAmount);
      const healed = patient.currentHealth - beforeHealth;
      (robot as any).medicalPulseTimer = 240;

      addFloatingText(patient.x, patient.y - 24, 'PULSO MEDICO', '#f9a8d4');
      if (healed > 0) {
        spawnRepairPulseVisual({
          target: patient,
          particles: particlesRef.current,
          repairKind: 'medical',
          healAmount: healed,
          maxHealth,
          sourceX: robot.x,
          sourceY: robot.y,
          beforeHealth,
        });
      }
    };

    const DASH_DURATION = 90; // 1.5 seconds at 60fps

    // Listen for manual dash trigger from Dashboard
    const handleTriggerDash = () => {
      const player = activeUnitsRef.current.find(u => u.id === 'player_1');
      if (player && (player.overload || 0) >= 100 && !player.isDashing) {
        if (isMultiplayer && roomId) {
          sendOverrideDash(roomId, player.overload || 0);
        } else {
          executeDash('player_1');
        }
      }
    };
    
    const executeDash = (playerId: string) => {
      const player = activeUnitsRef.current.find(u => u.id === playerId);
      if (player && !player.isDashing) {
        const dashAngle = player.angle;
        player.overload = 0;
        player.isDashing = true;
        player.dashTimer = DASH_DURATION; // Frames of dash
        player.learningPenaltyTimer = 180; // 3 seconds of no learning (at 60fps)
        spawnMobilityBurstVisual({
          unit: player,
          particles: particlesRef.current,
          mobilityKind: 'dash',
          fromX: player.x,
          fromY: player.y,
          toX: player.x + Math.cos(dashAngle) * 115,
          toY: player.y + Math.sin(dashAngle) * 115,
        });
        onLogRef.current(`[HANDLER] Override activado por ${playerId}: Dash Evasivo.`, 'info');
      }
    };

    window.addEventListener('trigger-dash', handleTriggerDash);

    let socket: ReturnType<typeof getSocket> | null = null;
    if (isMultiplayer && roomId) {
      socket = connectToRoom(roomId);
      
      socket.on('playerDashed', (playerId: string) => {
        executeDash(playerId);
      });

      socket.on('stateUpdate', (snapshot: ArenaSnapshot) => {
        snapshotsBufferRef.current.push(snapshot);
        // Keep buffer size manageable
        if (snapshotsBufferRef.current.length > 20) {
          snapshotsBufferRef.current.shift();
        }
      });
    }

  const resolveCollision = (robot: RobotState, obs: Obstacle) => {
    if (obs.shape === 'triangle' && obs.vertices) {
        // Find closest point on polygon to circle center
        let closestX = 0, closestY = 0;
        let minDistanceSq = Infinity;
        const vertices = obs.vertices;

        for (let i = 0; i < vertices.length; i++) {
          const next = (i + 1) % vertices.length;
          const start = vertices[i];
          const end = vertices[next];
          
          const l2 = (end.x - start.x) ** 2 + (end.y - start.y) ** 2;
          let t = Math.max(0, Math.min(1, ((robot.x - start.x) * (end.x - start.x) + (robot.y - start.y) * (end.y - start.y)) / (l2 === 0 ? 1 : l2)));
          const projX = start.x + t * (end.x - start.x);
          const projY = start.y + t * (end.y - start.y);
          
          const distSq = (robot.x - projX) ** 2 + (robot.y - projY) ** 2;
          if (distSq < minDistanceSq) {
            minDistanceSq = distSq;
            closestX = projX;
            closestY = projY;
          }
        }

        // Ray casting point inside polygon check
        let isInside = false;
        for (let i = 0, j = vertices.length - 1; i < vertices.length; j = i++) {
          const xi = vertices[i].x, yi = vertices[i].y;
          const xj = vertices[j].x, yj = vertices[j].y;
          const intersect = ((yi > robot.y) !== (yj > robot.y)) && (robot.x < (xj - xi) * (robot.y - yi) / (yj - yi) + xi);
          if (intersect) isInside = !isInside;
        }

        const distance = Math.sqrt(minDistanceSq);
        if (isInside || distance < robot.radius) {
          if (isInside) {
             // Push outwards using the normal pointing from the inside to the closest edge
             const overlap = robot.radius + distance;
             const dx = closestX - robot.x;
             const dy = closestY - robot.y;
             const len = Math.sqrt(dx * dx + dy * dy);
             const nx = len === 0 ? 1 : dx / len;
             const ny = len === 0 ? 0 : dy / len;
             robot.x += nx * overlap;
             robot.y += ny * overlap;
          } else {
             const overlap = robot.radius - distance;
             const dx = robot.x - closestX;
             const dy = robot.y - closestY;
             const nx = distance === 0 ? 1 : dx / distance;
             const ny = distance === 0 ? 0 : dy / distance;
             robot.x += nx * overlap;
             robot.y += ny * overlap;
          }
        }
      } else {
        const closestX = Math.max(obs.x, Math.min(robot.x, obs.x + obs.width));
        const closestY = Math.max(obs.y, Math.min(robot.y, obs.y + obs.height));
        
        const dx = robot.x - closestX;
        const dy = robot.y - closestY;
        const distance = Math.sqrt(dx * dx + dy * dy);
        
        if (distance < robot.radius) {
          const overlap = robot.radius - distance;
          // If exactly inside, push right to avoid NaN
          const nx = distance === 0 ? 1 : dx / distance;
          const ny = distance === 0 ? 0 : dy / distance;
          
          robot.x += nx * overlap;
          robot.y += ny * overlap;
        }
      }
    };

    const findTarget = (unit: RobotState, allUnits: RobotState[]): RobotState | null => {
      const enemies = allUnits.filter(u =>
        u.id !== unit.id &&
        u.currentHealth > 0 &&
        !(unit.team && u.team && unit.team === u.team)
      );
      if (enemies.length === 0) return null;

      // Read organ behavioral flags written by applyOrganBehavior()
      const organPriority = (unit as any).organTargetPriority as string | undefined;
      const organRole = getOrganCombatRole(unit);
      const sensorShareBonus = allUnits.some(ally =>
        ally.id !== unit.id &&
        ally.team === unit.team &&
        ally.currentHealth > 0 &&
        hasOrgan(ally, 'org_tallos_sensoriales') &&
        Math.hypot(ally.x - unit.x, ally.y - unit.y) <= 280
      ) ? 80 : 0;
      const viewRange = getEffectiveViewRange(unit) + sensorShareBonus;
      const enemiesInRange = enemies.filter(enemy => Math.hypot(enemy.x - unit.x, enemy.y - unit.y) <= viewRange);
      const candidates = enemiesInRange.length > 0
        ? enemiesInRange
        : enemies
            .map(enemy => ({ enemy, distance: Math.hypot(enemy.x - unit.x, enemy.y - unit.y) }))
            .sort((a, b) => a.distance - b.distance)
            .slice(0, 1)
            .map(entry => entry.enemy);

      // ── SILUETA: DEPREDADOR (Reactor Vampírico) ────────────────────────────
      // Hunts the lowest-HP enemy. Observable: always chases the bleeding one.
      if ((unit as any).isVampirePredator || organPriority === 'low_health') {
        return candidates.reduce((prev, cur) =>
          cur.currentHealth < prev.currentHealth ? cur : prev
        );
      }

      // ── SILUETA: AMENAZA ALTA (Ocular Espectral / Tallos Sensoriales) ───────
      // Targets the enemy with highest damage output (most dangerous).
      // Observable: ignores nearby weak enemies to cross the map to a threat.
      if (organPriority === 'high_threat') {
        return candidates.reduce((prev, cur) =>
          cur.damage > prev.damage ? cur : prev
        );
      }

      // ── SILUETA: AISLADO (Enjambre Neumático) ───────────────────────────────
      // Prefers enemies that are furthest from their own allies. Flanking behavior.
      // Observable: splits from the main fight to target stragglers.
      if (organPriority === 'isolated') {
        const alliesOf = (e: RobotState) =>
          allUnits.filter(u => u.team === e.team && u.id !== e.id && u.currentHealth > 0);
        return candidates.reduce((prev, cur) => {
          const prevAllyProximity = alliesOf(prev).reduce((s, a) =>
            s + Math.hypot(a.x - prev.x, a.y - prev.y), 0);
          const curAllyProximity = alliesOf(cur).reduce((s, a) =>
            s + Math.hypot(a.x - cur.x, a.y - cur.y), 0);
          // Higher sum = more isolated (farther from allies on average)
          return curAllyProximity > prevAllyProximity ? cur : prev;
        });
      }

      // ── SILUETA: SOPORTE (Matriz Médica) ────────────────────────────────────
      // When a support organ is dominant, don't pick targets aggressively.
      // The "target" becomes the nearest enemy threatening an ally.
      if (organPriority === 'allied_support') {
        const allies = allUnits.filter(u =>
          u.team === unit.team && u.id !== unit.id && u.currentHealth > 0
        );
        if (allies.length > 0) {
          // Find which ally is most wounded, then target the closest threat to that ally
          const mostWounded = allies.reduce((p, c) =>
            (c.currentHealth / c.health) < (p.currentHealth / p.health) ? c : p
          );
          return candidates.reduce((prev, cur) =>
            Math.hypot(cur.x - mostWounded.x, cur.y - mostWounded.y) <
            Math.hypot(prev.x - mostWounded.x, prev.y - mostWounded.y) ? cur : prev
          );
        }
      }

      // ── DEFAULT: Nearest enemy ─────────────────────────────────────────────
      if (organRole === 'sniper') {
        return candidates.reduce((prev, cur) =>
          (cur.damage * 2 + Math.hypot(cur.x - unit.x, cur.y - unit.y) * 0.01) >
          (prev.damage * 2 + Math.hypot(prev.x - unit.x, prev.y - unit.y) * 0.01) ? cur : prev
        );
      }

      if (organRole === 'disruptor') {
        const clusterScore = (enemy: RobotState) => allUnits.filter(other =>
          other.team === enemy.team &&
          other.id !== enemy.id &&
          other.currentHealth > 0 &&
          Math.hypot(other.x - enemy.x, other.y - enemy.y) < 160
        ).length;

        return candidates.reduce((prev, cur) =>
          clusterScore(cur) > clusterScore(prev) ? cur : prev
        );
      }

      let bestTarget: RobotState | null = null;
      let minDistance = Infinity;
      for (const other of candidates) {
        const dist = Math.hypot(other.x - unit.x, other.y - unit.y);
        if (dist < minDistance) { minDistance = dist; bestTarget = other; }
      }
      return bestTarget;
    };


    // Check for config change and additions/removals (Live Edit Sync)
    const syncRobotConfigs = () => {
      const radius = Math.min(canvas.width, canvas.height) / 2 * 0.8;
      const cx = canvas.width / 2;
      const cy = canvas.height / 2;
      const currentConfigs = activeUnitsConfigRef.current;

      // 1. Remove orphaned robots (those no longer in config, except enemies)
      activeUnitsRef.current = activeUnitsRef.current.filter(u => {
        if (u.team === 'enemy') return true;
        return currentConfigs.some(config => config.id === u.id);
      });

      // 2. Update existing or Add new
      currentConfigs.forEach((config, index) => {
        const existing = activeUnitsRef.current.find(u => u.id === config.id);
        
        if (existing) {
          // Update hardware if version changed
          if (config.configVersion !== existing.configVersion) {
            onLogRef.current(`[SISTEMA] Mutación Genética detectada en ${existing.name}. Resincronizando Instancia...`, 'info');
            
            const oldMaxHp = getEffectiveHealthMax(existing);
            
            // Override ALL root properties dynamically!
            Object.assign(existing, config);
            
            const newMaxHp = getEffectiveHealthMax(existing);
            
            // Adjust ratio
            if (oldMaxHp > 0) {
                const ratio = existing.currentHealth / oldMaxHp;
                existing.currentHealth = Math.min(newMaxHp, newMaxHp * ratio);
            }
            
            // Regenerate combinations to inherit newly learned traits
            existing.combos = ComboSynthesizer.loadRegistry(config.classId, config);
            applyLivingConfig(existing, config);
          }
        } else {
          // Add NEW robot arriving late
          onLogRef.current(`[SISTEMA] Nueva unidad ${config.name} desplegada en combate.`, 'info');
          if (!brainsRef.current.has(config.classId)) {
            brainsRef.current.set(config.classId, new AIBrain(config.classId));
          }
          if (!decidersRef.current.has(config.classId)) {
            decidersRef.current.set(config.classId, new AdaptiveDecider(config.classId));
          }
          const angle = (index / (currentConfigs?.length || 1)) * Math.PI * 2;
          const newRobot: RobotState = {
            ...config,
            team: 'player',
            logicChains: config.logicChains || [],
            x: cx + Math.cos(angle) * radius,
            y: cy + Math.sin(angle) * radius,
            angle: angle + Math.PI,
            currentHealth: config.health,
            currentCooldown: 0,
            state: 'ACTIVE',
            respawnTimer: 0,
            frustration: 0,
            configVersion: config.configVersion || 0,
            flankDirection: GlobalRNG.random() > 0.5 ? 1 : -1,
            overload: 0,
            isDashing: false,
            dashTimer: 0,
            learningPenaltyTimer: 0,
            combos: ComboSynthesizer.loadRegistry(config.classId, config),
            organs: [],
            energy: 100,
            maxEnergy: 100,
            resonanceLevel: 0,
            recentActions: [],
            currentActionWindow: 0,
            lastKillsInWindow: 0,
            lastDamageDealtInWindow: 0,
            lastDamageTakenInWindow: 0,
            lastKnockbackDealtInWindow: 0,
            behaviors: []
          };
          applyLivingConfig(newRobot, config);
          newRobot.currentHealth = getEffectiveHealthMax(newRobot);
          activeUnitsRef.current.push(newRobot);
        }
      });
    };

    // Biological Sanitizer: Prevents numerical corruption (NaN/Infinity) from infecting the simulation
  const sanitizeUnit = (unit: RobotState, canvasWidth: number, canvasHeight: number) => {
    if (!Number.isFinite(unit.x)) unit.x = canvasWidth / 2;
    if (!Number.isFinite(unit.y)) unit.y = canvasHeight / 2;
    if (!Number.isFinite(unit.angle)) unit.angle = 0;
    if (isNaN(unit.currentHealth) || !Number.isFinite(unit.currentHealth)) {
      unit.currentHealth = unit.health || 100;
    }
    if (!Number.isFinite(unit.resonanceScore)) unit.resonanceScore = 0;
    if (!Number.isFinite(unit.frustration)) unit.frustration = 0;
    if (!Number.isFinite(unit.overload)) unit.overload = 0;
  };

  // ── ABILITY SYSTEM ──────────────────────────────────────────────────────────
  // activateAbility: efecto inmediato al activar una habilidad del AbilityPool.
  // tickAbilityChannel: tick por frame para habilidades canalizadas.
  // Ambas funciones son closures dentro del useEffect para acceder a los refs.

  const activateAbility = (
    robot: RobotState,
    abilityId: string,
    allUnits: RobotState[],
    target: RobotState | null,
    targetAngle: number
  ) => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    CombatFeedback.abilitySigil(particlesRef.current, robot, abilityId);

    const effectResult = AbilityEffectExecutor.execute({
      caster: robot,
      abilityId,
      allUnits,
      target,
      targetAngle,
      canvas,
      projectiles: projectilesRef.current,
      particles: particlesRef.current,
      addFloatingText,
      getEffectiveHealthMax,
    });

    if (!effectResult.handled) {
      robot.activeAbilityId = null;
    }

    effectResult.events.forEach(event => CombatEventBus.emit(event));
  };

  // Tick por frame para habilidades con duracion / canal.
  const tickAbilityChannel = (
    robot: RobotState,
    abilityId: string,
    allUnits: RobotState[]
  ) => {
    AbilityChannelSystem.tick({
      robot,
      abilityId,
      allUnits,
      projectiles: projectilesRef.current,
      particles: particlesRef.current,
      birthQueue: birthQueueRef.current,
      getEffectiveHealthMax,
    });
  };

  const handleTriggerAbility = (event: Event) => {
    const detail = (event as CustomEvent<{ unitId?: string | null; abilityId?: string; force?: boolean }>).detail;
    if (!detail?.abilityId) return;

    const allUnits = activeUnitsRef.current;
    const caster = allUnits.find(unit => unit.id === detail.unitId && unit.currentHealth > 0)
      || allUnits.find(unit => unit.team === 'player' && unit.currentHealth > 0);
    if (!caster) {
      onLogRef.current('[LAB] No hay una unidad activa para probar habilidades.', 'info');
      emitLabResult({
        abilityId: detail.abilityId,
        abilityName: detail.abilityId,
        unitName: 'Sin unidad',
        status: 'error',
        message: 'No hay unidad activa.',
      });
      return;
    }

    const ability = ABILITY_MAP[detail.abilityId];
    if (!ability) {
      onLogRef.current(`[LAB] Habilidad desconocida: ${detail.abilityId}`, 'info');
      emitLabResult({
        abilityId: detail.abilityId,
        abilityName: detail.abilityId,
        unitName: caster.name,
        status: 'error',
        message: 'Habilidad desconocida.',
      });
      return;
    }

    if (detail.force) {
      const now = Date.now();
      const lockKey = `${caster.id}:${ability.id}`;
      const labAbilityLocks = labAbilityLocksRef.current;
      if ((labAbilityLocks[lockKey] || 0) > now) return;
      labAbilityLocks[lockKey] = now + 700;
    }

    const target = findTarget(caster, allUnits);
    const targetAngle = target ? Math.atan2(target.y - caster.y, target.x - caster.x) : caster.angle;
    const ovrCost = ability.ovrCost ?? 0;
    if (!caster.abilityCooldowns) caster.abilityCooldowns = {};

    if (detail.force) {
      caster.overload = Math.max(caster.overload || 0, ovrCost);
      caster.abilityCooldowns[ability.id] = 0;
    }

    if (!detail.force && (caster.abilityCooldowns[ability.id] || 0) > 0) {
      addFloatingText(caster.x, caster.y - 48, 'ENFRIAMIENTO', '#93c5fd');
      onLogRef.current(`[LAB] ${ability.name} sigue en enfriamiento.`, 'info');
      emitLabResult({
        abilityId: ability.id,
        abilityName: ability.name,
        unitName: caster.name,
        targetName: target?.name,
        status: 'error',
        message: 'Habilidad en enfriamiento.',
      });
      return;
    }

    if ((caster.overload || 0) < ovrCost) {
      addFloatingText(caster.x, caster.y - 48, 'OVR INSUFICIENTE', '#facc15');
      onLogRef.current(`[LAB] ${caster.name} no tiene OVR para ${ability.name}.`, 'info');
      emitLabResult({
        abilityId: ability.id,
        abilityName: ability.name,
        unitName: caster.name,
        targetName: target?.name,
        status: 'error',
        message: 'OVR insuficiente.',
      });
      return;
    }

    caster.overload = Math.max(0, (caster.overload || 0) - ovrCost);
    caster.abilityCooldowns[ability.id] = ability.cooldown;
    caster.activeAbilityId = ability.id;
    BattleStatsRecorder.recordAbilityUse(caster, ability.id);
    CombatEventBus.emit({
      type: 'ability_used',
      sourceId: caster.id,
      sourceName: caster.name,
      abilityId: ability.id,
      abilityName: ability.name,
      message: `${caster.name} prueba ${ability.name}`,
      tags: ['manual'],
    });
    activateAbility(caster, ability.id, allUnits, target, targetAngle);

    const synergy = AbilityComboEngine.tryTrigger({
      robot: caster,
      abilityId: ability.id,
      allUnits,
      target,
      targetAngle,
      particles: particlesRef.current,
      projectiles: projectilesRef.current,
      addFloatingText,
      onLog: onLogRef.current,
      recordDamage: BattleStatsRecorder.recordDamage,
    });

    const enemyCount = allUnits.filter(unit => unit.team !== caster.team && unit.currentHealth > 0).length;
    TacticalScribe.recordAction(caster, ability.id, enemyCount);

    if (synergy) {
      synergy.events.forEach(event => CombatEventBus.emit(event));
      BattleStatsRecorder.recordAbilityUse(caster, `combo:${synergy.id}`);
      TacticalScribe.recordAction(caster, `combo:${synergy.id}`, enemyCount);
    }

    addFloatingText(caster.x, caster.y - 48, `LAB: ${ability.name}`, '#facc15');
    onLogRef.current(`[LAB] ${caster.name} prueba: ${ability.name}${synergy ? ` -> ${synergy.name}` : ''}`, 'combat');
    emitLabResult({
      abilityId: ability.id,
      abilityName: ability.name,
      unitName: caster.name,
      targetName: target?.name,
      synergyName: synergy?.name,
      status: 'ok',
      message: target ? `Impacto de prueba contra ${target.name}.` : 'Activada sin objetivo fijado.',
    });
  };

  const handleTriggerRoleTest = (event: Event) => {
    const detail = (event as CustomEvent<{ unitId?: string | null; role?: string }>).detail;
    if (!detail?.role) return;

    const allUnits = activeUnitsRef.current;
    const caster = allUnits.find(unit => unit.id === detail.unitId && unit.currentHealth > 0)
      || allUnits.find(unit => unit.team === 'player' && unit.currentHealth > 0);
    if (!caster) {
      emitLabResult({
        abilityId: `role:${detail.role}`,
        abilityName: `Rol ${detail.role}`,
        unitName: 'Sin unidad',
        status: 'error',
        message: 'No hay unidad activa para probar rol.',
      });
      return;
    }

    caster.overload = Math.max(caster.overload || 0, 140);
    caster.currentCooldown = 0;
    spawnRoleLabTargets(caster, detail.role);

    if (detail.role === 'melee') {
      upsertBehaviorProtocol(caster, 'MELEE', 1.35, 0);
      upsertBehaviorProtocol(caster, 'STALKER', 0.75, 0);
      caster.cognitiveSignature = 'BERSERK';
      caster.aggressiveness = Math.max(caster.aggressiveness || 0, 1.15);
      caster.speed = Math.max(caster.speed, 0.78);
      addFloatingText(caster.x, caster.y - 36, 'ROL: MELEE', '#ef4444');
    } else if (detail.role === 'summoner') {
      upsertBehaviorProtocol(caster, 'SUMMONER', 1.25, 0);
      upsertBehaviorProtocol(caster, 'GUARDIAN', 0.45, 0);
      caster.cognitiveSignature = 'SWARM';
      caster.robotAbilities = normalizeAbilityIds([...(caster.robotAbilities || []), 'spawn_progeny', 'bio_resonance']);
      (caster as any).isCollective = true;
      const target = allUnits.find(unit => unit.team !== caster.team && unit.currentHealth > 0);
      birthQueueRef.current.push(createMinion(caster, 'drone', target, 0));
      birthQueueRef.current.push(createMinion(caster, 'drone', target, 1));
      addFloatingText(caster.x, caster.y - 36, 'ROL: SUMMONER', '#60a5fa');
    } else if (detail.role === 'parasite') {
      upsertBehaviorProtocol(caster, 'PARASITE', 1.25, 0);
      upsertBehaviorProtocol(caster, 'SPLITTER', 0.65, 0);
      caster.cognitiveSignature = 'PARASITE';
      caster.currentEntropy = Math.max(caster.currentEntropy || 0, 0.72);
      (caster as any).isParasiticOrganism = true;
      addFloatingText(caster.x, caster.y - 36, 'ROL: PARASITO', '#84cc16');
    } else if (detail.role === 'necrosis') {
      upsertBehaviorProtocol(caster, 'PARASITE', 1.2, 0);
      upsertBehaviorProtocol(caster, 'SUMMONER', 1.05, 0);
      caster.cognitiveSignature = 'PARASITE';
      caster.currentEntropy = Math.max(caster.currentEntropy || 0, 0.9);
      (caster as any).isParasiticOrganism = true;
      (caster as any).isNecromancerOrganism = true;
      (caster as any).necrosisRaiseCooldown = 0;
      const target = allUnits.find(unit => unit.team !== caster.team && unit.currentHealth > 0);
      birthQueueRef.current.push(createMinion(caster, 'husk', target, 0));
      addFloatingText(caster.x, caster.y - 36, 'ROL: NECROSIS', '#a855f7');
    }

    onLogRef.current(`[LAB] ${caster.name} entra en modo ${detail.role}.`, 'combat');
    emitLabResult({
      abilityId: `role:${detail.role}`,
      abilityName: `Rol ${detail.role}`,
      unitName: caster.name,
      status: 'ok',
      message: 'Rol forzado con blancos reales en arena.',
    });
  };

  window.addEventListener('trigger-ability', handleTriggerAbility);
  window.addEventListener('trigger-role-test', handleTriggerRoleTest);

  const updateUnit = (robot: RobotState, allUnits: RobotState[], obstacles: Obstacle[], shouldEvalAI: boolean, dt: number, isAutonomous: boolean) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    
    // Safety check first
    sanitizeUnit(robot, canvas.width, canvas.height);

    // --- LEVELED SIMULATION (LOD) ---
    const totalUnits = allUnits.length;
    // If there are many units, reduce AI evaluation frequency for units further from camera or less relevant
    // (Simplified here: just skip frame-by-frame updates for non-essential systems if congested)
    const isOvercrowded = totalUnits > 150;
    const skipThisFrame = isOvercrowded && (robot.id.charCodeAt(0) % 2 === 0) && (Date.now() % 2 === 0);
    
    if (skipThisFrame) {
      // Minimal position update for skipped frames
      robot.x += (Math.cos(robot.angle) * getReadableCombatSpeed(getEffectiveSpeed(robot)) * 0.5);
      robot.y += (Math.sin(robot.angle) * getReadableCombatSpeed(getEffectiveSpeed(robot)) * 0.5);
      return;
    }

    // 1. Manejo de respawn/estados
      const prevState = robot.state;
      updateRespawn(robot, dt, canvas.width, canvas.height);
      
      // Si acaba de revivir, ya se reposicionó en updateRespawn
      if (prevState === 'RESPAWNING' && robot.state === 'ACTIVE') {
        NoegenesisMemoryEngine.clearDeathLock(robot);
        onLogRef.current(`[SISTEMA] ${robot.name} reensamblado y listo.`, 'info');
      }
      if (robot.state === 'RESPAWNING') return;

      if (robot.state !== 'ACTIVE') return;

      (robot as any)._frameCount = ((robot as any)._frameCount || 0) + 1;
      if (((robot as any).necrosisRaiseCooldown || 0) > 0) {
        (robot as any).necrosisRaiseCooldown--;
      }

      // --- Bio-Resonance Armor Logic ---
      if ((robot as any).isResonating) {
        const alliesNear = allUnits.filter(u => u.id !== robot.id && u.team === robot.team && Math.hypot(u.x - robot.x, u.y - robot.y) < 150).length;
        const resonanceBonus = Math.min(5, alliesNear) * 5;
        robot.defense = (robot.defense || 0) + resonanceBonus;
        
        // Visual cue: resonance particles
        if (GlobalRNG.random() < 0.1) {
          particlesRef.current.push({
            x: robot.x + (Math.random() - 0.5) * 50, y: robot.y + (Math.random() - 0.5) * 50,
            vx: 0, vy: -1, life: 0.5, decay: 0.05, color: '#3b82f6', size: 2
          });
        }
      }

      // --- Summon Lifecycle Management ---
      if (robot.isSummon) {
         robot.lifespan = (robot.lifespan || 600) - 1;
         if (robot.lifespan <= 0) {
           robot.currentHealth = 0; // Trigger death/removal
           addFloatingText(robot.x, robot.y, 'DESVINCULADO', '#94a3b8');
         }
      }

      // Throttle logs for combat
      const canLogCombat = GlobalRNG.random() < 0.1;

      // 2. Comprobación de muerte
      if (robot.currentHealth <= 0) {
        BattleStatsRecorder.recordDeath(robot);
        if (robot.team === 'player' && !robot.isSummon && !robot.parentId) {
          const identity = NoegenesisMemoryEngine.ensureUnitIdentity(robot);
          const nextDeathSerial = ((robot as any).__noegenesisDeathSerial || 0) + 1;
          (robot as any).__noegenesisDeathSerial = nextDeathSerial;
          NoegenesisMemoryEngine.recordUnitDeath(robot, {
            battleId: noegenesisBattleIdRef.current,
            deathEventId: `death:${noegenesisBattleIdRef.current}:${identity.bodyId}:${nextDeathSerial}`,
          });
        }
        releaseDeathSwarm(robot);
        feedParasiticScavengers(robot, allUnits);
        if (robot.team === 'player') {
          notifyRelationalTrauma(robot, allUnits);
          addFloatingText(robot.x, robot.y, '¡VÍNCULO ROTO!', '#ef4444');
        }
        
        AudioEcology.playDeath(robot.trauma || 0, (robot.hiveCompatibility || 0) > 0.5);
        
        handleRobotDeath(robot, waveManagerRef.current, onRewardRef.current);
        
        if (robot.team === 'enemy') {
          if (!(robot as any).isRoleLabUnit) {
            waveManagerRef.current.onEnemyDefeated();
          }
          // Los enemigos no reviven, se eliminan directamente de la escena
          activeUnitsRef.current = activeUnitsRef.current.filter(u => u.id !== robot.id);
        }
        return;
      }

      if (isHordeEnemy(robot)) {
        updateHordeEnemy({
          robot,
          allUnits,
          projectiles: projectilesRef.current,
          particles: particlesRef.current,
          obstacles,
          canvasWidth: canvas.width,
          canvasHeight: canvas.height,
          onUnitDamage: applyPlayerDamageFeedback,
        });
        return;
      }

      if (robot.currentCooldown > 0) robot.currentCooldown--;
      flushPendingFirePatternShots(robot);

      // Tactical Scribe Window Management
      robot.currentActionWindow = (robot.currentActionWindow || 0) + 1;
      if (robot.currentActionWindow >= 300) { // Every 5 seconds evaluate sequence
        const discovery = TacticalScribe.evaluateRecentSequence(
          robot, 
          robot.lastKillsInWindow || 0,
          robot.lastDamageDealtInWindow || 0,
          robot.lastDamageTakenInWindow || 0,
          robot.lastKnockbackDealtInWindow || 0,
          wave
        );
        if (discovery) {
          addFloatingText(robot.x, robot.y - 60, `¡DOCTRINA EMERGENTE: ${discovery.name}!`, '#fbbf24');
          onLogRef.current(`[DESCUBRIMIENTO] ${robot.name} ha sintetizado una nueva técnica: ${discovery.name}.`, 'learning');
          
          // Visual flare
          for (let i = 0; i < 20; i++) {
            particlesRef.current.push({
              x: robot.x, y: robot.y,
              vx: (Math.random() - 0.5) * 10,
              vy: (Math.random() - 0.5) * 10,
              life: 1, decay: 0.02, color: '#fbbf24', size: 4
            });
          }
        }
        robot.currentActionWindow = 0;
        robot.lastKillsInWindow = 0;
        robot.lastDamageDealtInWindow = 0;
        robot.lastDamageTakenInWindow = 0;
        robot.lastKnockbackDealtInWindow = 0;
      }

      // Initial target find if null
      if (!robot.currentTargetId) {
        const t = findTarget(robot, allUnits);
        if (t) robot.currentTargetId = t.id;
      }

      let target: RobotState | null = robot.currentTargetId 
          ? allUnits.find(u => u.id === robot.currentTargetId && u.currentHealth > 0) || null 
          : null;

      let targetObstacle: Obstacle | null = null;
      let hasClearLOS = false;
      const organRole = getOrganCombatRole(robot);
      const viewRange = getEffectiveViewRange(robot);

      if (target) {
        const targetDistance = Math.hypot(target.x - robot.x, target.y - robot.y);
        const lockRange = viewRange * (organRole === 'sniper' ? 1.35 : 1.15);
        if (targetDistance > lockRange) {
          target = null;
          robot.currentTargetId = undefined;
        }
      }

      // Intelligent Target Switching & Environmental Check
      if (target) {
        const losResult = checkLineOfSight(robot.x, robot.y, target.x, target.y, obstacles);
        if (losResult.isBlocked) {
          if (losResult.obstacleHit?.isDestructible) {
            // Breaching: Attack the destructible wall.
            targetObstacle = losResult.obstacleHit;
          } else {
            // Blocked by indestructible! Check if another enemy is open.
            let newTarget = null;
            let minD = Infinity;
            for (const other of allUnits) {
              if (other.id === robot.id || other.currentHealth <= 0 || other.team === robot.team) continue;
              const d = Math.hypot(other.x - robot.x, other.y - robot.y);
              if (d < minD && !checkLineOfSight(robot.x, robot.y, other.x, other.y, obstacles).isBlocked) {
                minD = d;
                newTarget = other;
              }
            }
            if (newTarget) {
              target = newTarget;
              robot.currentTargetId = target.id;
              hasClearLOS = true;
            }
          }
        } else {
          hasClearLOS = true;
        }
      } else {
        // Fallback target find
        target = findTarget(robot, allUnits);
        if (target) {
           robot.currentTargetId = target.id;
           const losResult = checkLineOfSight(robot.x, robot.y, target.x, target.y, obstacles);
           hasClearLOS = !losResult.isBlocked;
           if (losResult.isBlocked && losResult.obstacleHit?.isDestructible) {
               targetObstacle = losResult.obstacleHit;
           }
        }
      }

      if (!target) {
        robot.frustration = 0;
        return;
      }

      const aimTarget = targetObstacle 
        ? { x: targetObstacle.x + targetObstacle.width / 2, y: targetObstacle.y + targetObstacle.height / 2 } 
        : { x: target.x, y: target.y };

      const dx = aimTarget.x - robot.x;
      const dy = aimTarget.y - robot.y;
      const distance = Math.sqrt(dx * dx + dy * dy);
      const angleToEnemy = Math.atan2(dy, dx);
      
      // We consider having LOS if we can shoot our intended physical aimTarget
      const hasLOS = hasClearLOS || !!targetObstacle;

      // Visual Debug Line Property
      let debugLineColor = 'rgba(16, 185, 129, 0.8)'; // Green (clear LOS)
      if (!hasLOS) debugLineColor = 'rgba(239, 68, 68, 0.8)'; // Red (Blocked LOS)

      (robot as any)._debugLosObj = {
        x2: aimTarget.x,
        y2: aimTarget.y,
        isBlocked: !hasLOS,
        color: debugLineColor
      };

      const healthPercent = robot.currentHealth / getEffectiveHealthMax(robot);
      let targetAngle = robot.angle;
      let moving = false;
      let speedMult = 1;
      const stressLevel = getStressLevel(robot);
      const stressDoctrine = getStressDoctrine(robot);

      // Frustration logic for deadlock resolution
      robot.frustration = robot.frustration || 0;
      robot.flankDirection = robot.flankDirection || 1;

      if (!hasLOS) {
        robot.frustration++;
      } else {
        if (robot.frustration > 0) robot.frustration -= 2;
        if (robot.frustration < 0) robot.frustration = 0;
      }

      const weaponRangeForPosture = getEffectiveWeaponRange(robot);
      const tacticalDistance = resolveTacticalDistanceDirective({
        unit: robot,
        distance,
        hasLineOfSight: hasLOS,
        weaponRange: weaponRangeForPosture,
      });
      const tacticalRole = tacticalDistance.role;
      const optimalDistance = tacticalDistance.idealDistance;

      if (tacticalDistance.posture === 'advance') {
        targetAngle = angleToEnemy + tacticalDistance.angleOffset * robot.flankDirection;
        moving = true;
        speedMult = tacticalDistance.speedMultiplier;
      } else if (tacticalDistance.posture === 'retreat') {
        targetAngle = angleToEnemy + tacticalDistance.angleOffset;
        moving = true;
        speedMult = tacticalDistance.speedMultiplier;
      } else {
        targetAngle = angleToEnemy + tacticalDistance.angleOffset * robot.flankDirection;
        moving = true;
        speedMult = tacticalDistance.speedMultiplier;
      }

      const retreatThreshold = (robot as any).organSelfPreservationThreshold as number | undefined;
      if (
        retreatThreshold !== undefined &&
        healthPercent < retreatThreshold &&
        !(robot as any).isBerserking
      ) {
        targetAngle = angleToEnemy + Math.PI + Math.sin(Date.now() / 260 + robot.id.length) * 0.35;
        moving = true;
        speedMult *= 1.15 + robot.evasion * 0.25;
        if (GlobalRNG.random() < 0.02) {
          addFloatingText(robot.x, robot.y - 24, 'RETIRADA ORGÁNICA', '#67e8f9');
        }
      }

      if ((organRole === 'flanker' || tacticalRole === 'flanker') && healthPercent >= ((retreatThreshold ?? 0) + 0.08)) {
        targetAngle += (Math.PI / 5) * robot.flankDirection;
        speedMult *= 1.08;
      } else if (organRole === 'brawler' && distance < 280) {
        targetAngle = angleToEnemy;
        speedMult *= 1.12;
      } else if ((organRole === 'sniper' || tacticalRole === 'sniper') && distance < optimalDistance) {
        speedMult *= 0.9;
      }

      if (hasOrgan(robot, 'org_placas_quitinosas')) {
        speedMult *= 0.92;
      }

      // Stress overload: useful combat pressure instead of motor error.
      if (stressLevel > 0.15) {
        if (stressDoctrine === 'evasion') {
          speedMult *= 1 + stressLevel * 0.18;
          targetAngle += Math.sin(Date.now() / 180 + robot.id.length) * 0.12;
        } else if (stressDoctrine === 'damage') {
          speedMult *= 1 + stressLevel * 0.1;
        } else if (stressDoctrine === 'focus') {
          speedMult *= 1 + stressLevel * 0.08;
        }

        if (GlobalRNG.random() < 0.0025 + stressLevel * 0.002) {
          addFloatingText(robot.x, robot.y - 30, getStressCallout(stressDoctrine), getStressColor(stressDoctrine));
        }
      }

      // --- COGNITIVE SIGNATURE BEHAVIOR OVERRIDES ---
      const signature = robot.cognitiveSignature;
      const intensity = robot.signatureIntensity || 0.5;

      if (signature === 'ORBITAL') {
          const orbitalPhase = Date.now() / (1000 - robot.speed * 50);
          targetAngle = angleToEnemy + (Math.PI / 2 + Math.sin(orbitalPhase) * 0.8) * robot.flankDirection;
          moving = true;
          speedMult *= 1.2;
      } else if (signature === 'BERSERK') {
          targetAngle = angleToEnemy;
          moving = true;
          speedMult *= 1.4;
          if (distance < 120) speedMult *= 1.8;
      } else if (signature === 'GLITCHED') {
          if (GlobalRNG.random() < 0.015) {
              addFloatingText(robot.x, robot.y - 30, 'SEÑUELO FANTASMA', '#22d3ee');
          }
          targetAngle += Math.sin(Date.now() / 140 + robot.id.length) * 0.22;
          moving = true;
          speedMult *= 1.08 + stressLevel * 0.12;
      } else if (signature === 'COLLECTIVE') {
          speedMult *= 0.9;
      }

      // ── ORGAN BEHAVIORAL SILHOUETTES ──────────────────────────────────────
      // These are read from flags set by applyOrganBehavior() in NaturalScience.
      // Each profile produces a recognizable movement pattern.

      // 🩸 DEPREDADOR (Reactor Vampírico)
      // Stalks at medium range then bursts in to finish weakened targets.
      // Observable: slow deliberate advance punctuated by sudden sprints.
      if ((robot as any).isVampirePredator && target) {
        const targetHpPct = target.currentHealth / target.health;
        if (targetHpPct < 0.35) {
          // Target is bleeding — sprint directly at them
          targetAngle = angleToEnemy;
          speedMult *= 1.5;
          if (GlobalRNG.random() < 0.04) {
            addFloatingText(robot.x, robot.y - 20, 'CAZA', '#ef4444');
          }
        } else {
          // Target is healthy — circle at distance, waiting
          const predatorPhase = Date.now() / 1800;
          targetAngle = angleToEnemy + (Math.PI / 3) * robot.flankDirection * Math.sin(predatorPhase);
          speedMult *= 0.75;
        }
      }

      // ⚡ BERSERK (Nodo Berserk)
      // Vibration effect + suicidal charge when damaged.
      // Observable: trembling movement, no retreat, diagonal charges.
      if ((robot as any).isBerserking) {
        const berserkNoise = (GlobalRNG.random() - 0.5) * 0.6;
        targetAngle = angleToEnemy + berserkNoise;
        speedMult *= 1.3;
        // Micro-vibration: jitter the position slightly each frame
        robot.x += (GlobalRNG.random() - 0.5) * 1.5;
        robot.y += (GlobalRNG.random() - 0.5) * 1.5;
        if (distance < 200) {
          // Suicidal charge — ignores ALL retreat logic
          speedMult *= 1.6;
          targetAngle = angleToEnemy;
        }
        if (GlobalRNG.random() < 0.015) {
          addFloatingText(robot.x, robot.y - 20, 'SOBRECARGA', '#f97316');
        }
      }

      // 💉 SOPORTE (Matriz Médica)
      // Orbits the most wounded ally, avoids engaging directly.
      // Observable: never approaches enemies, always circles allies.
      if ((robot as any).organAllyAttachment && (robot as any).organAllyAttachment > 0.5) {
        const allyAttachment = (robot as any).organAllyAttachment as number;
        const allies = allUnits.filter(u =>
          u.team === robot.team && u.id !== robot.id && u.currentHealth > 0
        );
        if (allies.length > 0) {
          const mostWounded = allies.reduce((p, c) =>
            (c.currentHealth / c.health) < (p.currentHealth / p.health) ? c : p
          );
          const dxAlly = mostWounded.x - robot.x;
          const dyAlly = mostWounded.y - robot.y;
          const distAlly = Math.hypot(dxAlly, dyAlly);
          const angleToAlly = Math.atan2(dyAlly, dxAlly);

          if (distAlly > 120) {
            // Move toward wounded ally
            targetAngle = angleToAlly + Math.sin(Date.now() / 1200) * 0.4;
            speedMult = speedMult * (1 - allyAttachment) + 1.1 * allyAttachment;
          } else {
            // Orbit the ally while providing cover
            const orbitPhase = Date.now() / 1400;
            targetAngle = angleToAlly + Math.PI / 2 + Math.sin(orbitPhase) * 0.3;
            speedMult *= 0.6;
          }
          // Reduce aggression toward enemies when supporting
          if (distance < 200 && allyAttachment > 0.7) {
            // Back away from the front to stay near the ally
            targetAngle = angleToEnemy + Math.PI * 0.7;
            speedMult *= 0.5;
          }
        }
      }

      // 👁 FANTASMA (Ocular Espectral)
      // Erratic repositioning — never stays still, changes angle frequently.
      // Observable: constant lateral movement, hard to predict direction.
      if ((robot as any).isPhantomMode) {
        const phantomPhase = Date.now() / 600;
        const lateralShift = Math.sin(phantomPhase * 2.3) * Math.PI * 0.5;
        targetAngle = angleToEnemy + lateralShift * robot.flankDirection;
        // Randomly flip direction every ~2 seconds
        if (GlobalRNG.random() < 0.008) {
          (robot as any).flankDirection = (robot as any).flankDirection * -1 || 1;
          addFloatingText(robot.x, robot.y - 20, 'REPOSICIÓN', '#67e8f9');
        }
        speedMult *= 0.9 + Math.abs(Math.sin(phantomPhase)) * 0.3;
      }

      // 🧿 COLECTIVO (Enjambre Neumático / Tallos Sensoriales)
      // Anchors to ally formation rather than engaging solo.
      // Observable: always found near teammates, never isolated.
      if ((robot as any).isCollective) {
        const allies = allUnits.filter(u =>
          u.team === robot.team && u.id !== robot.id && u.currentHealth > 0
        );
        if (allies.length > 0) {
          // Find centroid of allied formation
          const cx = allies.reduce((s, a) => s + a.x, 0) / allies.length;
          const cy = allies.reduce((s, a) => s + a.y, 0) / allies.length;
          const distToFormation = Math.hypot(cx - robot.x, cy - robot.y);
          if (distToFormation > 180) {
            // Return to formation — override target angle
            const angleToFormation = Math.atan2(cy - robot.y, cx - robot.x);
            targetAngle = targetAngle * 0.4 + angleToFormation * 0.6;
            speedMult *= 1.1;
          }
        }
      }

      // ☢ ENTRÓPICO (Inyector de Entropía)
      // Increasingly chaotic over time — unpredictable speed and angle spikes.
      // Observable: stuttering, sudden stops, direction reversals.
      if ((robot as any).isEntropic) {
        const chaosPhase = Date.now() / 400;
        const chaosNoise = Math.sin(chaosPhase * 3.7) * Math.cos(chaosPhase * 1.3);
        targetAngle += chaosNoise * 0.8;
        speedMult *= 0.6 + Math.abs(Math.sin(chaosPhase * 2)) * 0.9;
        if (GlobalRNG.random() < 0.02) {
          // Full direction reversal spike
          targetAngle += Math.PI * (GlobalRNG.random() > 0.5 ? 1 : -1);
          addFloatingText(robot.x, robot.y - 20, 'COLAPSO', '#a855f7');
        }
      }

      const meleeBurstTargetId = getActiveMeleeBurstTargetId(robot);
      if (meleeBurstTargetId) {
        const burstTarget = allUnits.find(unit => unit.id === meleeBurstTargetId && unit.currentHealth > 0) ?? null;
        const healthBeforeCut = burstTarget?.currentHealth ?? 0;
        const meleeCut = tickMeleeBurstDamage({
          attacker: robot,
          target: burstTarget,
          particles: particlesRef.current,
          now: Date.now(),
        });

        if (meleeCut.struck && burstTarget && meleeCut.damage > 0) {
          applyPlayerDamageFeedback(burstTarget, meleeCut.damage);
          BattleStatsRecorder.recordDamage(robot, burstTarget, meleeCut.damage);

          if (healthBeforeCut > 0 && burstTarget.currentHealth <= 0) {
            BattleStatsRecorder.recordKill(robot);
          }
        }
      }

      if (target && target.currentHealth > 0 && hasMeleeStrikeCapability(robot)) {
        targetAngle = angleToEnemy;
        const meleeContactBand = robot.radius + target.radius + 28;
        if (distance > meleeContactBand && distance < 260) {
          moving = true;
          speedMult *= 1.06;
        } else if (distance <= meleeContactBand) {
          speedMult *= 0.55;
        }

        if (!hasActiveMeleeBurst(robot) && (hasLOS || distance < robot.radius + target.radius + 12)) {
          const meleeStrike = tryApplyMeleeStrike({
            attacker: robot,
            target,
            particles: particlesRef.current,
            baseDamage: getEffectiveDamage(robot),
            now: Date.now(),
          });

          if (meleeStrike.struck) {
            TacticalScribe.recordAction(
              robot,
              'melee_burst',
              allUnits.filter(unit => unit.team !== robot.team && unit.currentHealth > 0).length
            );
          }
        }
      }

      // --- MODULAR BEHAVIOR EXECUTION ---
      if (robot.behaviors) {
        robot.behaviors.forEach(behavior => {
          if (behavior.cooldown && behavior.cooldown > 0) {
            behavior.cooldown--;
            return;
          }

          if (behavior.type === 'MELEE' && target && distance < 260 && hasLOS) {
             moving = true;
             targetAngle = angleToEnemy;
             speedMult *= 1.18 + behavior.intensity * 0.45;

             if (distance >= robot.radius + target.radius + 14 && GlobalRNG.random() < 0.05 * behavior.intensity) {
               robot.isDashing = true;
               robot.dashTimer = 30; // 0.5s dash
               spawnMobilityBurstVisual({
                 unit: robot,
                 particles: particlesRef.current,
                 mobilityKind: 'charge',
                 fromX: robot.x,
                 fromY: robot.y,
                 toX: robot.x + Math.cos(angleToEnemy) * 95,
                 toY: robot.y + Math.sin(angleToEnemy) * 95,
               });
               addFloatingText(robot.x, robot.y, 'EMBESTIDA', '#ef4444');
               behavior.cooldown = 120;
             }
          } else if (behavior.type === 'SUPPORT') {
             // Heal nearest ally if wounded
             const allies = allUnits.filter(u => u.team === robot.team && u.id !== robot.id && u.currentHealth < getEffectiveHealthMax(u) * 0.9);
             if (allies.length > 0) {
                const nearestAlly = allies.sort((a,b) => Math.hypot(a.x-robot.x, a.y-robot.y) - Math.hypot(b.x-robot.x, b.y-robot.y))[0];
                const allyDist = Math.hypot(nearestAlly.x - robot.x, nearestAlly.y - robot.y);
                if (allyDist < 250) {
                    const maxHealth = getEffectiveHealthMax(nearestAlly);
                    const beforeHealth = nearestAlly.currentHealth;
                    nearestAlly.currentHealth = Math.min(maxHealth, nearestAlly.currentHealth + (10 * behavior.intensity));
                    const healed = nearestAlly.currentHealth - beforeHealth;
                    if (healed > 0) {
                      spawnRepairPulseVisual({
                        target: nearestAlly,
                        particles: particlesRef.current,
                        repairKind: 'support',
                        healAmount: healed,
                        maxHealth,
                        sourceX: robot.x,
                        sourceY: robot.y,
                        beforeHealth,
                      });
                    }
                    if (GlobalRNG.random() < 0.1) addFloatingText(nearestAlly.x, nearestAlly.y, '+BIO_REP', '#10b981');
                    behavior.cooldown = 40;
                }
             }
          } else if (behavior.type === 'SUMMONER' && allUnits.length < 80) {
             // Spawn a micro-drone (Summon)
             const ownSummons = allUnits.filter(unit =>
               unit.parentId === robot.id &&
               unit.currentHealth > 0 &&
               unit.isSummon
             ).length;
             const summonCap = (robot as any).isNecromancerOrganism ? 5 : 4;
             if (ownSummons < summonCap && (target || robot.team === 'enemy') && GlobalRNG.random() < 0.035 * behavior.intensity) {
                const spawnCount = behavior.intensity > 1.1 ? 2 : 1;
                for (let i = 0; i < spawnCount; i++) {
                  birthQueueRef.current.push(createMinion(
                    robot,
                    (robot as any).isNecromancerOrganism ? 'husk' : 'drone',
                    target,
                    i
                  ));
                }
                addFloatingText(robot.x, robot.y, (robot as any).isNecromancerOrganism ? 'NECROSIS' : 'GENESIS', (robot as any).isNecromancerOrganism ? '#a855f7' : '#60a5fa');
                behavior.cooldown = (robot as any).isNecromancerOrganism ? 260 : 220;
             }
          } else if (behavior.type === 'PARASITE' && distance < 100 && target) {
             // Infect enemy
             const drain = 2.6 * behavior.intensity;
             target.currentHealth -= drain;
             robot.currentHealth = Math.min(getEffectiveHealthMax(robot), robot.currentHealth + drain * 0.45);
             target.currentEntropy = Math.min(1.0, (target.currentEntropy || 0) + 0.04);
             target.damageFlashTimer = 10;
             applyPlayerDamageFeedback(target, drain);
             if (GlobalRNG.random() < 0.12) {
                addFloatingText(target.x, target.y, 'INFECTO', '#a855f7');
             }
             if (
               target.currentHealth <= 0 &&
               target.team !== robot.team &&
               !target.isBoss &&
               !(target as any).convertedByParasite
             ) {
               (target as any).convertedByParasite = true;
               raiseInfectedHusk(robot, target);
             }
             behavior.cooldown = 14;
          } else if (behavior.type === 'SURVIVALIST' && healthPercent < 0.4) {
             // Tactical retreat
             targetAngle = angleToEnemy + Math.PI + (GlobalRNG.random() - 0.5) * 0.5;
             moving = true;
             speedMult *= 1.3;
             if (GlobalRNG.random() < 0.05) addFloatingText(robot.x, robot.y, 'EVASIÓN', '#fbbf24');
          } else if (behavior.type === 'STALKER' && target) {
             const stalkPhase = Math.sin(Date.now() / 420 + robot.id.length);
             if (distance > 170 && distance < 520) {
               targetAngle = angleToEnemy + (Math.PI / 2 + stalkPhase * 0.35) * robot.flankDirection;
               moving = true;
               speedMult *= 1.12 + behavior.intensity * 0.28;
             } else if (distance <= 170 && hasLOS) {
               targetAngle = angleToEnemy;
               moving = true;
               speedMult *= 1.18 + behavior.intensity * 0.22;
             }

             if (hasLOS && distance < 260 && GlobalRNG.random() < 0.018 * behavior.intensity) {
               robot.isDashing = true;
               robot.dashTimer = 16;
               spawnMobilityBurstVisual({
                 unit: robot,
                 particles: particlesRef.current,
                 mobilityKind: 'dash',
                 fromX: robot.x,
                 fromY: robot.y,
                 toX: robot.x + Math.cos(targetAngle) * 72,
                 toY: robot.y + Math.sin(targetAngle) * 72,
               });
               (robot as any).thermalCamoTimer = Math.max((robot as any).thermalCamoTimer || 0, 70);
               (robot as any).isHidden = true;
               addFloatingText(robot.x, robot.y - 22, 'ACECHO', '#a5b4fc');
               behavior.cooldown = 160;
             }
          } else if (behavior.type === 'GUARDIAN') {
             const allies = allUnits.filter(u => u.team === robot.team && u.id !== robot.id && u.currentHealth > 0);
             if (allies.length > 0) {
               const guardedAlly = allies.reduce((prev, cur) =>
                 (cur.currentHealth / getEffectiveHealthMax(cur)) < (prev.currentHealth / getEffectiveHealthMax(prev)) ? cur : prev
               );
               const allyDist = Math.hypot(guardedAlly.x - robot.x, guardedAlly.y - robot.y);
               const threatDistToAlly = target ? Math.hypot(target.x - guardedAlly.x, target.y - guardedAlly.y) : Infinity;

               if (allyDist > 75) {
                 targetAngle = Math.atan2(guardedAlly.y - robot.y, guardedAlly.x - robot.x);
                 moving = true;
                 speedMult *= 1.05 + behavior.intensity * 0.2;
               } else if (target && threatDistToAlly < 280) {
                 const threatAngle = Math.atan2(target.y - guardedAlly.y, target.x - guardedAlly.x);
                 const interceptX = guardedAlly.x + Math.cos(threatAngle) * 70;
                 const interceptY = guardedAlly.y + Math.sin(threatAngle) * 70;
                 targetAngle = Math.atan2(interceptY - robot.y, interceptX - robot.x);
                 moving = true;
                 speedMult *= 0.85;
               }

               if (
                 target &&
                 threatDistToAlly < 240 &&
                 !((robot as any).stasisShieldActive) &&
                 !((robot as any).phaseShieldActive)
               ) {
                 (robot as any).stasisShieldActive = true;
                 (robot as any).stasisShieldSource = 'guardian';
                 (robot as any).stasisShieldHp = 20 + Math.round(30 * behavior.intensity);
                 (robot as any).stasisShieldTimer = 95;
                 addFloatingText(robot.x, robot.y - 24, 'GUARDIA', '#818cf8');
                 behavior.cooldown = 190;
               }
             }
          } else if (behavior.type === 'SPLITTER' && !robot.isSummon) {
             const nearbyEnemies = allUnits.filter(u =>
               u.team !== robot.team &&
               u.currentHealth > 0 &&
               Math.hypot(u.x - robot.x, u.y - robot.y) < 260
             ).length;
             const splitCount = (robot as any).splitterSpawnCount || 0;

             if ((healthPercent < 0.65 || nearbyEnemies >= 2) && splitCount < 2) {
               for (let j = 0; j < 2; j++) {
                 const offsetAngle = robot.angle + (j === 0 ? Math.PI / 2 : -Math.PI / 2);
                 const fragment: RobotState = {
                   ...robot,
                   id: `split_${robot.id}_${Date.now()}_${j}_${Math.floor(GlobalRNG.random() * 1000)}`,
                   name: `Fragmento ${robot.name}`,
                   x: robot.x + Math.cos(offsetAngle) * (robot.radius + 12),
                   y: robot.y + Math.sin(offsetAngle) * (robot.radius + 12),
                   health: Math.max(18, robot.health * 0.18),
                   currentHealth: Math.max(18, robot.health * 0.18),
                   radius: Math.max(3, robot.radius * 0.55),
                   speed: robot.speed * SPLIT_FRAGMENT_SPEED_SCALE,
                   damage: Math.max(3, robot.damage * 0.45),
                   currentCooldown: 0,
                   isSummon: true,
                   lifespan: 420,
                   organs: [],
                   behaviors: [{ type: 'STALKER', intensity: Math.max(0.4, behavior.intensity * 0.8), cooldown: 0 }],
                   robotAbilities: undefined,
                   passiveAbilities: [],
                   activeAbilityId: null,
                   abilityCooldowns: {},
                   energy: 35,
                   maxEnergy: 35,
                   currentTargetId: target?.id,
                 };
                 birthQueueRef.current.push(fragment);
               }

               (robot as any).splitterSpawnCount = splitCount + 1;
               addFloatingText(robot.x, robot.y - 28, 'FISION', '#c084fc');
               behavior.cooldown = 650;
             }
          }
        });
      }

      let logicActionTriggered = false;

      // ── CAPA 1: Habilidades individuales (AdaptiveDecider) ─────────────────
      // Cooldown propio, efectos complejos, alta prioridad.
      if (robot.activeAbilityId) {
        // Habilidad canalizada en curso — tick de canal
        logicActionTriggered = true;
        tickAbilityChannel(robot, robot.activeAbilityId, allUnits);
      } else {
        const decider = decidersRef.current.get(robot.classId);
        const brain   = brainsRef.current.get(robot.classId);

        robot.lastAIEvalTimer = robot.lastAIEvalTimer || Date.now() - Math.random() * 200;
        const timeSinceEval = Date.now() - robot.lastAIEvalTimer;
        const evalLatency = 100 + (robot.currentEntropy || 0) * 150 + (1 - (robot.currentMood || 0)) * 50;

        if (decider && brain && timeSinceEval > evalLatency) {
          robot.lastAIEvalTimer = Date.now() + Math.random() * 20;
          const threats = brain.analyzeThreats(robot, projectilesRef.current);
          (robot as any).__recentIncomingProjectiles = threats.length;
          brain.updateTactics(robot, threats);

          const enemyCount = allUnits.filter(u => u.id !== robot.id && u.team !== robot.team && u.currentHealth > 0).length;
          robot.visibleEnemyCount = enemyCount;
          const abilityContext = {
            hpPercent:        robot.currentHealth / getEffectiveHealthMax(robot),
            ovrPercent:       (robot.overload || 0) / 100,
            enemyCount,
            avgEnemyDist:     distance,
            isPinned:         threats.length > 2,
            targetBehindWall: !hasClearLOS,
          };
          const aiContext: AIContext = {
            hpPercent:           abilityContext.hpPercent,
            ovrPercent:          abilityContext.ovrPercent,
            enemyCount,
            nearestEnemyDist:    threats.length > 0 ? threats[0].distance : distance,
            incomingProjectiles: threats.length,
            recentDamageTaken:   robot.damageFlashTimer || 0,
            lastAbilityUsed:     robot.activeAbilityId ?? null,
            timeSinceLastAbility: 0,
          };

          if (!robot.abilityCooldowns) robot.abilityCooldowns = {};

          const result = decider.evaluateAbilitiesAndChains(
            robot.id,
            aiContext,
            abilityContext,
            robot.abilityCooldowns,
            hasClearLOS,
            robot.logicChains || [],
            isAutonomous,
            robot.robotAbilities,   // habilidades desbloqueadas por piezas
            robot,
          );

          if (result?.ability) {
            const ability = result.ability;
            const activation = activatePlannedAbility({
              robot,
              ability,
              allUnits,
              target,
              targetAngle,
              enemyCount,
              pendingDoctrineSignal: result.pendingDoctrineSignal,
              activateAbilityEffect: activateAbility,
              tryTriggerSynergy: () => AbilityComboEngine.tryTrigger({
                robot,
                abilityId: ability.id,
                allUnits,
                target,
                targetAngle,
                particles: particlesRef.current,
                projectiles: projectilesRef.current,
                addFloatingText,
                onLog: onLogRef.current,
                recordDamage: BattleStatsRecorder.recordDamage,
              }),
              recordAbilityUse: (unit, abilityId) => BattleStatsRecorder.recordAbilityUse(unit, abilityId),
              emitCombatEvent: event => CombatEventBus.emit(event),
              recordTacticalAction: (unit, action, count) => TacticalScribe.recordAction(unit, action, count),
              addFloatingText,
              log: onLogRef.current,
              confirmDoctrineSignal,
              recordDoctrineOutcome,
            });
            logicActionTriggered = activation.activated;
          }

          // ── CAPA 2: Combos (AIBrain) ────────────────────────────────────────
          // Solo si no hay habilidad activa ni combo en curso.
          if (!logicActionTriggered && robot.combos && robot.combos.length > 0) {
            const chosenCombo = brain.decideCombo(robot, threats, robot.combos, isAutonomous);
            if (chosenCombo) {
              const enemiesCount = allUnits.filter(u => u.team !== robot.team && u.currentHealth > 0).length;
              const comboStart = startBasicCombo({
                robot,
                combo: chosenCombo,
                projectiles: projectilesRef.current,
                particles: particlesRef.current,
                targetAngle,
                enemyCount: enemiesCount,
                threatCount: threats.length,
                brain,
                log: onLogRef.current,
                addFloatingText,
                emitCombatEvent: event => CombatEventBus.emit(event),
                processCombo: (unit, comboDef, log, projectiles, particles, angle, count, comboBrain) =>
                  ComboExecutor.process(unit, comboDef, log, projectiles, particles, angle, count, comboBrain),
                evaluateComboResult: (unit, comboId, result) => brain.evaluateComboResult(unit, comboId, result),
              });
              logicActionTriggered = comboStart.started;
            }
          }
        } else if (robot.comboState && !robot.comboState.isFinished) {
          // Combo en curso — continuar ejecución
          const combo = robot.combos?.find(c => c.id === robot.comboState?.comboId);
          const brain = brainsRef.current.get(robot.classId);
          const enemiesCount = allUnits.filter(u => u.team !== robot.team && u.currentHealth > 0).length;
          const comboContinuation = continueBasicCombo({
            robot,
            combo,
            projectiles: projectilesRef.current,
            particles: particlesRef.current,
            targetAngle,
            enemyCount: enemiesCount,
            threatCount: Number((robot as any).__recentIncomingProjectiles || 0),
            brain,
            log: onLogRef.current,
            addFloatingText,
            emitCombatEvent: event => CombatEventBus.emit(event),
            processCombo: (unit, comboDef, log, projectiles, particles, angle, count, comboBrain) =>
              ComboExecutor.process(unit, comboDef, log, projectiles, particles, angle, count, comboBrain),
            evaluateComboResult: brain
              ? (unit, comboId, result) => brain.evaluateComboResult(unit, comboId, result)
              : undefined,
          });
          logicActionTriggered = comboContinuation.continued || comboContinuation.reason === 'missing_combo';
        }
      }

      if (robot.isInvulnerable) {
        moving = false;
        if (robot.rockShieldTimer && robot.rockShieldTimer > 0) {
          robot.rockShieldTimer--;
        } else {
          robot.isInvulnerable = false;
        }
      }

      if (robot.isDashing) {
        moving = true;
        speedMult = COMBAT_DASH_SPEED_MULTIPLIER;
        targetAngle = robot.angle;
        for (let i = 0; i < 3; i++) {
          particlesRef.current.push({
            x: robot.x + (GlobalRNG.random() - 0.5) * 10,
            y: robot.y + (GlobalRNG.random() - 0.5) * 10,
            vx: -Math.cos(robot.angle) * (GlobalRNG.random() * 2 + 1),
            vy: -Math.sin(robot.angle) * (GlobalRNG.random() * 2 + 1),
            life: 1, decay: GlobalRNG.random() * 0.05 + 0.02, color: robot.color, size: GlobalRNG.random() * 4 + 2
          });
        }
      }

      const weaponRange = getEffectiveWeaponRange(robot);
      const meleePrimaryWeapon = usesMeleeAsPrimaryWeapon(robot);
      if (!meleePrimaryWeapon && !robot.isDashing && robot.currentCooldown <= 0 && distance < weaponRange && hasLOS) {
          // Stress narrows aim while cohesion keeps the shot stable.
          const baseSpread = (1 - robot.aggressiveness) * 0.15;
          const cohesionBonus = ((robot.resonantCohesion || 1.0) - 1.0) * 0.2; // Bonus de precisión basado en cohesión por encima de 1.0
          const stressFocusBonus =
            stressDoctrine === 'focus' ? stressLevel * 0.18 :
            stressDoctrine === 'evasion' ? stressLevel * 0.12 :
            stressLevel * 0.05;
          
          let totalSpread = baseSpread - cohesionBonus - stressFocusBonus;
          if (totalSpread < 0.01) totalSpread = 0.01;
          
          const inaccuracy = totalSpread * (GlobalRNG.random() - 0.5);
          const shootAngle = angleToEnemy + inaccuracy;
          
          const projSpeed = getBaseProjectileSpeed(robot.weaponType);

          // Aplicar modificadores de habilidades activas
          const kineticActive = (robot as any)._kineticOverloadActive;
          const passives: string[] = (robot as any).passiveAbilities || [];
          // Pasivo shadow_strike: +50% daño desde sigilo
          const shadowBonus = passives.includes('shadow_strike') && (robot as any).isHidden ? 1.5 : 1;
          const ambushBonus = ((robot as any).ambushProtocolTimer || 0) > 0 ? 1.35 : 1;
          const stressDamageBonus =
            stressDoctrine === 'damage' ? 1 + stressLevel * 0.3 :
            stressDoctrine === 'focus' ? 1 + stressLevel * 0.08 :
            1;
          const stressSpeedBonus = stressDoctrine === 'focus' ? 1 + stressLevel * 0.12 : 1;
          const finalDamage = getEffectiveDamage(robot) * (kineticActive ? 2.5 : 1) * shadowBonus * ambushBonus * stressDamageBonus;
          const finalSpeed  = projSpeed * (kineticActive ? 1.3 : 1) * stressSpeedBonus;
          const gaussPierces = passives.includes('gauss_pierce') ? 1 : 0;
          if (
            passives.includes('stab_mode') &&
            ((robot as any).stabShieldCooldown || 0) <= 0 &&
            !(robot as any).phaseShieldActive &&
            !(robot as any).stasisShieldActive
          ) {
            (robot as any).stasisShieldActive = true;
            (robot as any).stasisShieldSource = 'stab_mode';
            (robot as any).stasisShieldHp = 18;
            (robot as any).stasisShieldTimer = 55;
            (robot as any).stabShieldCooldown = 220;
            addFloatingText(robot.x, robot.y - 26, 'MODO TANQUE', '#93c5fd');
          }
          if (ambushBonus > 1) {
            (robot as any).ambushProtocolTimer = 0;
            addFloatingText(robot.x, robot.y - 30, 'GOLPE FANTASMA', '#22d3ee');
          }
          // Thermal camo / stealth_field: romper sigilo al disparar
          if ((robot as any).thermalCamoTimer > 0) {
            (robot as any).thermalCamoTimer = 0;
            (robot as any).isHidden = false;
            robot.activeAbilityId = null;
          }

          const projectileColor = kineticActive ? '#f59e0b' : (shadowBonus > 1 ? '#ffffff' : robot.color);
          const projectileRadius = kineticActive ? 6 : 4;
          const muzzlePower = kineticActive ? 1.35 : shadowBonus > 1 ? 1.15 : 1;
          const enemyCountForWeaponDoctrine = allUnits.filter(u => u.team !== robot.team && u.currentHealth > 0).length;
          const firePattern = resolveFirePattern(robot, {
            distanceToTarget: distance,
            enemyCount: enemyCountForWeaponDoctrine,
            incomingProjectiles: ((robot as any).__recentIncomingProjectiles ?? 0),
            hpPercent: robot.currentHealth / getEffectiveHealthMax(robot),
          });
          const firePatternShots = buildFirePatternShots({
            shooter: robot,
            pattern: firePattern,
            angle: shootAngle,
            speed: finalSpeed,
            damage: finalDamage,
            color: projectileColor,
            radius: projectileRadius,
            life: 100,
            pierces: gaussPierces,
          });

          firePatternShots.forEach(shot => {
            const shotAngle = Math.atan2(shot.vy, shot.vx);
            const cadencePower = shot.burstIndex > 0 ? muzzlePower * 0.82 : muzzlePower;
            queueOrSpawnFirePatternShot(robot, shot, shotAngle, cadencePower);
          });
          if (activateNanoShieldFromShot(robot)) {
            const view = robot as any;
            view.__shieldBlockKind = 'nano';
            view.__shieldPulseTimer = Math.max(view.__shieldPulseTimer || 0, 12);
            view.__shieldImpactAngle = shootAngle;
          }

          // Pasivo rapid_fire: 25% probabilidad de disparo doble
          if (passives.includes('rapid_fire') && !isExpandedFirePattern(firePattern) && GlobalRNG.random() < 0.25) {
            const spread = 0.08;
            buildFirePatternShots({
              shooter: robot,
              pattern: { mode: 'single', lanes: 1 },
              angle: shootAngle + spread,
              speed: finalSpeed,
              damage: finalDamage * 0.7,
              color: robot.color,
              radius: 3,
              life: 80,
              pierces: 0,
            }).forEach(shot => {
              queueOrSpawnFirePatternShot(robot, shot, Math.atan2(shot.vy, shot.vx), 0.72);
            });
          }
          
          // Record core action
          const enemiesCount = enemyCountForWeaponDoctrine;
          TacticalScribe.recordAction(robot, 'shoot', enemiesCount);

          robot.currentCooldown = robot.cooldown;
          
          // Audio Ecology Shoot
          AudioEcology.playShoot(robot.weaponType, robot.aggressiveness, robot.trauma || 0);
          
          if (canLogCombat) onLogRef.current(`${robot.name} dispara!`, 'combat');
      }

      let diff = targetAngle - robot.angle;
      // Normalize angle diff to -PI to PI
      diff = Math.atan2(Math.sin(diff), Math.cos(diff));
      robot.angle += diff * 0.1;
      
      // Keep angle in common bounds
      if (!Number.isFinite(robot.angle)) {
        robot.angle = 0;
      }

      // Smart Movement & Resonance Swarming Phase
      if (moving) {
        // Aplicar stun: bloquear movimiento completamente
        if ((robot as any)._isStunned) {
          return; // No mover este frame
        }
        // Aplicar slow: reducir velocidad al 40%
        const slowMult = (robot as any)._isSlowed ? 0.4 : 1.0;
        let baseVx = Math.cos(robot.angle) * getReadableCombatSpeed(getEffectiveSpeed(robot)) * speedMult * slowMult;
        let baseVy = Math.sin(robot.angle) * getReadableCombatSpeed(getEffectiveSpeed(robot)) * speedMult * slowMult;

        // Neural Swarm Resonance (Flocking + Sincronización emergente)
        let sepX = 0;
        let sepY = 0;
        let resonanceCount = 0;
        const mood = robot.currentMood || 0;
        
        // Personal space varies drastically by mood:
        // Disciplined (+1 mood) = very tight formations (small space)
        // Panicked (-1 mood) = scattered, chaotic (large space)
        const personalSpace = robot.radius * 2 * (1 - (mood * 0.5)); 
        
        for (const other of allUnits) {
          if (other.id === robot.id || other.team !== robot.team || other.currentHealth <= 0) continue;
          
          const ox = other.x - robot.x;
          const oy = other.y - robot.y;
          const dist = Math.max(0.1, Math.hypot(ox, oy));

          // Biomechanical Bonding Logic
          if (dist < 150) {
            if (!robot.socialMemory) robot.socialMemory = {};
            if (!robot.socialMemory[other.id]) {
              robot.socialMemory[other.id] = { targetId: other.id, trust: 0, proximityTicks: 0, sharedCombatEvents: 0 };
            }
            const bond = robot.socialMemory[other.id];
            bond.proximityTicks++;
            if (bond.proximityTicks % 300 === 0) { // Every 5 seconds approx at 60fps
               const oldTrust = bond.trust;
               bond.trust = Math.min(1.0, bond.trust + 0.05);
               if (oldTrust < 0.5 && bond.trust >= 0.5) {
                 addFloatingText(robot.x, robot.y - 20, 'VÍNCULO ESTABLECIDO', '#2dd4bf');
               }
            }
          }
          
          if (dist < personalSpace * 2) {
            // Check resonance (Are we behaving similarly? similar mood, same target)
            const otherMood = other.currentMood || 0;
            const moodMatch = Math.abs(mood - otherMood) < 0.2;
            const targetMatch = robot.currentTargetId === other.currentTargetId;
            
            // 2. Efecto Visible Continúado: Cohesión y Hive Link unen orgánicamente a las unidades
            const hiveBonus = (robot.hiveCompatibility || 0) * 0.3; // Atracción por colmena
            const cohesionReach = (robot.resonantCohesion || 1.0);
            
            if ((moodMatch && targetMatch && dist < personalSpace) || dist < (personalSpace + 30) * cohesionReach) {
               resonanceCount++;
               // Fusión blanda permitida. Atracción hacia el centroide del enjambre.
               sepX += (ox / dist) * (0.2 + hiveBonus); 
               sepY += (oy / dist) * (0.2 + hiveBonus);
            } else if (dist < personalSpace) {
               // Soft Collision / Separation for strangers or different moods
               const force = (personalSpace - dist) / personalSpace;
               sepX -= (ox / dist) * force * 1.5;
               sepY -= (oy / dist) * force * 1.5;
            }
          }
        }
        
        robot.resonanceScore = resonanceCount;

        // Micro-desincronización orgánica (evita el "glitch" 100% perfecto)
        // Aplicamos muy pequeña variación dependiendo de la entropía de la unidad.
        const microDesync = (robot.currentEntropy || 0) * (GlobalRNG.random() - 0.5) * 1.5;
        
        let vx = baseVx + sepX + microDesync;
        let vy = baseVy + sepY + microDesync;

        const checkOverlap = (nx: number, ny: number) => {
          for (const obs of obstacles) {
            if (obs.shape === 'triangle' && obs.vertices) {
              let minDistanceSq = Infinity;
              const vertices = obs.vertices;
              for (let i = 0; i < vertices.length; i++) {
                const next = (i + 1) % vertices.length;
                const start = vertices[i];
                const end = vertices[next];
                const l2 = (end.x - start.x) ** 2 + (end.y - start.y) ** 2;
                let t = Math.max(0, Math.min(1, ((nx - start.x) * (end.x - start.x) + (ny - start.y) * (end.y - start.y)) / (l2 === 0 ? 1 : l2)));
                const projX = start.x + t * (end.x - start.x);
                const projY = start.y + t * (end.y - start.y);
                const distSq = (nx - projX) ** 2 + (ny - projY) ** 2;
                if (distSq < minDistanceSq) minDistanceSq = distSq;
              }
              let isInside = false;
              for (let i = 0, j = vertices.length - 1; i < vertices.length; j = i++) {
                const xi = vertices[i].x, yi = vertices[i].y;
                const xj = vertices[j].x, yj = vertices[j].y;
                const intersect = ((yi > ny) !== (yj > ny)) && (nx < (xj - xi) * (ny - yi) / (yj - yi) + xi);
                if (intersect) isInside = !isInside;
              }
              if (isInside || minDistanceSq < robot.radius * robot.radius) return true;
            } else {
              const closestX = Math.max(obs.x, Math.min(nx, obs.x + obs.width));
              const closestY = Math.max(obs.y, Math.min(ny, obs.y + obs.height));
              const distSq = (nx - closestX)**2 + (ny - closestY)**2;
              if (distSq < robot.radius * robot.radius) return true;
            }
          }
          return false;
        };

        if (checkOverlap(robot.x + vx, robot.y + vy)) {
          if (!checkOverlap(robot.x + vx, robot.y)) {
             vy = 0; // Slide along X
          } else if (!checkOverlap(robot.x, robot.y + vy)) {
             vx = 0; // Slide along Y
          } else {
             vx = 0; vy = 0; // Stuck in corner
          }
        }
        
        if (isFinite(vx) && isFinite(vy)) {
          robot.x += vx;
          robot.y += vy;
        }
      }

      if (!isFinite(robot.x)) robot.x = canvas.width / 2;
      if (!isFinite(robot.y)) robot.y = canvas.height / 2;

      robot.x = Math.max(robot.radius, Math.min(canvas.width - robot.radius, robot.x));
      robot.y = Math.max(robot.radius, Math.min(canvas.height - robot.radius, robot.y));
    };

    let screenShake = 0;
    let globalRedFlash = 0;

    function applyPlayerDamageFeedback(target: RobotState, damage: number) {
      const feedback = getPlayerDamageFeedback({
        targetTeam: target.team,
        damage,
        targetHealth: getEffectiveHealthMax(target),
      });

      if (feedback.screenShake !== null) {
        screenShake = Math.max(screenShake, feedback.screenShake);
      }
      if (feedback.globalRedFlash !== null) {
        globalRedFlash = Math.max(globalRedFlash, feedback.globalRedFlash);
      }
    }

    // Helper interpolator
    const lerp = (start: number, end: number, t: number) => start + (end - start) * t;
    let timeAccumulator = 0;
    let lastArenaLoopErrorAt = 0;

    const recoverArenaLoop = (error: unknown) => {
      const now = Date.now();
      console.error('[ARENA LOOP] Simulacion recuperada tras un fallo de frame:', error);

      activeUnitsRef.current.forEach(unit => sanitizeUnit(unit, canvas.width, canvas.height));
      particlesRef.current = particlesRef.current
        .filter(p =>
          Number.isFinite(p.x) &&
          Number.isFinite(p.y) &&
          Number.isFinite(p.vx) &&
          Number.isFinite(p.vy) &&
          Number.isFinite(p.life) &&
          Number.isFinite(p.decay) &&
          Number.isFinite(p.size)
        )
        .slice(-120);
      floatingTextsRef.current = floatingTextsRef.current
        .filter(ft => Number.isFinite(ft.x) && Number.isFinite(ft.y) && Number.isFinite(ft.life) && Number.isFinite(ft.maxLife))
        .slice(-20);

      if (now - lastArenaLoopErrorAt > 2500) {
        const message = error instanceof Error ? error.message : String(error);
        onLogRef.current(`[ARENA] Motor estabilizado tras fallo de frame: ${message}`, 'info');
        lastArenaLoopErrorAt = now;
      }
    };

    const gameLoop = () => {
      if (isGameOverRef.current) return;
      try {
      resetCanvasState(ctx);

      const activeUnits = activeUnitsRef.current;
      const currentObstacles = obstaclesRef.current;
      const currentBiome = biomeRef.current;
      const currentAutonomous = true; // IA siempre autónoma

      const buffer = snapshotsBufferRef.current;
      // ... we will skip some buffer lines for clarity, actually let's use the exact TargetContent

      if (isMultiplayer && buffer.length > 1) {
        // Interpolation
        const renderTime = Date.now() - 100; // 100ms INTERPOLATION DELAY
        
        let iterations = 0;
        while (buffer.length > 2 && buffer[1].timestamp <= renderTime && iterations < 100) {
          buffer.shift();
          iterations++;
        }

        const s0 = buffer[0];
        const s1 = buffer[1];
        
        if (s0.timestamp <= renderTime && s1.timestamp >= renderTime && s1.timestamp !== s0.timestamp) {
          const t = (renderTime - s0.timestamp) / (s1.timestamp - s0.timestamp);
          
          activeUnits.forEach(robot => {
            const r0 = s0.robots.find(r => r.id === robot.id);
            const r1 = s1.robots.find(r => r.id === robot.id);
            if (r0 && r1) {
              robot.x = lerp(r0.x, r1.x, t);
              robot.y = lerp(r0.y, r1.y, t);
              robot.angle = lerp(r0.angle, r1.angle, t); // Might need angle lerp fix for wrap around, but standard lerp is ok for test
              robot.currentHealth = r1.currentHealth;
              robot.overload = r1.overload;
              robot.isDashing = r1.isDashing;
            }
          });
          
          projectilesRef.current = s1.projectiles.map(p => ({...p}));
          obstaclesRef.current = s1.obstacles.map(o => ({...o}));
          particlesRef.current = s1.particles.map(p => ({...p}));
          floatingTextsRef.current = s1.floatingTexts.map(f => ({...f}));
          debrisRef.current = s1.debris.map(d => ({...d}));
          globalRedFlash = s1.globalRedFlash;
        }
      } else {
        // Local simulation fallback
        timeAccumulator += 1.0;
        // Cap accumulator to prevent massive catch-up freezes
        if (timeAccumulator > 10) timeAccumulator = 10;

        let localIterations = 0;
        while (timeAccumulator >= 1.0 && localIterations < 10) {
          timeAccumulator -= 1.0;
          localIterations++;
        // Shrink map over time (e.g., 60 seconds to shrink)
      const elapsed = (Date.now() - startTimeRef.current) / 1000;
      const shrinkRate = 0.5; // pixels per second
      const minRadius = 100;
      const newRadius = Math.max(minRadius, (Math.min(canvas.width, canvas.height) / 2) - (elapsed * shrinkRate));
      mapRadiusRef.current = newRadius;

      // Apply damage if outside boundary
      activeUnits.forEach(robot => {
        if (robot.currentHealth <= 0) return;
        const dx = robot.x - canvas.width / 2;
        const dy = robot.y - canvas.height / 2;
        const dist = Math.sqrt(dx * dx + dy * dy);
        if (dist > newRadius - robot.radius) {
          const boundaryDamagePerSecond = robot.team === 'enemy' ? 12 : 0.5;
          robot.currentHealth -= boundaryDamagePerSecond / 60;
          robot.damageFlashTimer = 5;
          if (robot.team === 'enemy' && dist > 0) {
            const pull = 1.8;
            robot.x -= (dx / dist) * pull;
            robot.y -= (dy / dist) * pull;
            robot.currentTargetId = undefined;
          }
        }
      });

      // Passive Overload Charge and Timers
      activeUnits.forEach(robot => {
        if (robot.currentHealth <= 0) return;
        const overloadCap = Math.max(100, robot.maxEnergy || 100);
        const adaptiveCoreRegen = hasOrgan(robot, 'org_nucleo_adaptativo') ? 0.06 : 0;
        const energyCapacityRegen = Math.max(0, (robot.maxEnergy || 100) - 100) * 0.001;
        const overloadRegen = 0.1 + adaptiveCoreRegen + energyCapacityRegen;
        if ((robot.overload || 0) < overloadCap) robot.overload = Math.min(overloadCap, (robot.overload || 0) + overloadRegen);
        pulseMedicalMatrix(robot, activeUnits);

        if ((robot as any).sporeCloudCooldown > 0) {
          (robot as any).sporeCloudCooldown--;
        }
        
        if (robot.dashTimer && robot.dashTimer > 0) {
          robot.dashTimer--;
          if (robot.dashTimer <= 0) robot.isDashing = false;
        }

        tickMeleeStrikeCooldown(robot);
        if ((robot as any).__meleeStrikeTimer > 0) {
          (robot as any).__meleeStrikeTimer--;
        }
        
        if (robot.learningPenaltyTimer && robot.learningPenaltyTimer > 0) {
          robot.learningPenaltyTimer--;
        }

        if ((robot as any).ghostDodgeTimer > 0) {
          (robot as any).ghostDodgeTimer--;
        }

        if ((robot as any).__shieldPulseTimer > 0) {
          (robot as any).__shieldPulseTimer--;
        }

        if ((robot as any).__shieldBreakTimer > 0) {
          (robot as any).__shieldBreakTimer--;
        }

        if ((robot as any).__shieldLastAbsorb > 0) {
          (robot as any).__shieldLastAbsorb = Math.max(0, (robot as any).__shieldLastAbsorb - 0.8);
        }
        tickNanoShieldTarjet(robot);

        if ((robot as any).__repairPulseTimer > 0) {
          (robot as any).__repairPulseTimer--;
        }

        if ((robot as any).__repairSavedTimer > 0) {
          (robot as any).__repairSavedTimer--;
        }

        if ((robot as any).__repairIntensity > 0) {
          (robot as any).__repairIntensity = Math.max(0, (robot as any).__repairIntensity - 0.025);
        }

        if ((robot as any).__mobilityPulseTimer > 0) {
          (robot as any).__mobilityPulseTimer--;
        }

        if ((robot as any).__mobilityIntensity > 0) {
          (robot as any).__mobilityIntensity = Math.max(0, (robot as any).__mobilityIntensity - 0.035);
        }

        if ((robot as any).__areaControlPulseTimer > 0) {
          (robot as any).__areaControlPulseTimer--;
        }

        if ((robot as any).__areaControlIntensity > 0) {
          (robot as any).__areaControlIntensity = Math.max(0, (robot as any).__areaControlIntensity - 0.02);
        }

        if ((robot as any).__controlAffectedTimer > 0) {
          (robot as any).__controlAffectedTimer--;
        }

        if ((robot as any).__offenseImpactTimer > 0) {
          (robot as any).__offenseImpactTimer--;
        }

        if ((robot as any).__criticalImpactTimer > 0) {
          (robot as any).__criticalImpactTimer--;
        }

        if ((robot as any).__offenseImpactIntensity > 0) {
          (robot as any).__offenseImpactIntensity = Math.max(0, (robot as any).__offenseImpactIntensity - 0.035);
        }

        if ((robot as any).stressShieldCooldown > 0) {
          (robot as any).stressShieldCooldown--;
        }

        if ((robot as any).stabShieldCooldown > 0) {
          (robot as any).stabShieldCooldown--;
        }

        if (
          (robot as any).stasisShieldSource === 'stress' ||
          (robot as any).stasisShieldSource === 'stab_mode' ||
          (robot as any).stasisShieldSource === 'guardian'
        ) {
          if ((robot as any).stasisShieldTimer > 0 && (robot as any).stasisShieldHp > 0) {
            (robot as any).stasisShieldTimer--;
          } else {
            (robot as any).stasisShieldActive = false;
            (robot as any).stasisShieldSource = undefined;
            (robot as any).stasisShieldHp = 0;
          }
        }

        const stressLevel = getStressLevel(robot);
        const stressDoctrine = getStressDoctrine(robot);
        if (
          stressDoctrine === 'shield' &&
          stressLevel > 0.3 &&
          ((robot as any).stressShieldCooldown || 0) <= 0 &&
          !(robot as any).stasisShieldActive &&
          !(robot as any).phaseShieldActive
        ) {
          (robot as any).stasisShieldActive = true;
          (robot as any).stasisShieldSource = 'stress';
          (robot as any).stasisShieldHp = 24 + Math.round(stressLevel * 46);
          (robot as any).stasisShieldTimer = 80 + Math.round(stressLevel * 50);
          (robot as any).stressShieldCooldown = 360;
          addFloatingText(robot.x, robot.y - 28, 'ESCUDO DE ESTRÉS', getStressColor(stressDoctrine));
        }

        // Decrementar cooldowns de habilidades individuales
        if (robot.abilityCooldowns) {
          for (const id in robot.abilityCooldowns) {
            if (robot.abilityCooldowns[id] > 0) robot.abilityCooldowns[id]--;
          }
        }

        // Aplicar modificadores de habilidades activas a stats de combate
        if ((robot as any).kineticOverloadTimer > 0) {
          // Sobrecarga Cinética: daño x2.5 y velocidad x1.5 (se aplica en disparo)
          (robot as any)._kineticOverloadActive = true;
        } else {
          (robot as any)._kineticOverloadActive = false;
        }

        // Slow field: reducir velocidad de enemigos marcados
        if ((robot as any).slowTimer > 0) {
          (robot as any).slowTimer--;
          (robot as any)._isSlowed = true;
        } else {
          (robot as any)._isSlowed = false;
        }

        // Stun: bloquear movimiento y disparo
        if ((robot as any).stunTimer > 0) {
          (robot as any).stunTimer--;
          (robot as any)._isStunned = true;
        } else {
          (robot as any)._isStunned = false;
        }

        // Limpiar comboState finalizado
        if (robot.comboState?.isFinished) {
          robot.comboState = undefined;
        }
      });

      // Trap Damage
      trapsRef.current.forEach(trap => {
        activeUnits.forEach(robot => {
          if (robot.currentHealth <= 0) return;
          const dx = robot.x - trap.x;
          const dy = robot.y - trap.y;
          const dist = Math.sqrt(dx * dx + dy * dy);
          if (dist < robot.radius + trap.radius) {
            robot.currentHealth -= 2 / 60; // 2 HP per second
            robot.damageFlashTimer = 5;
            
            // Evasion learning from traps
            if ((robot.learningPenaltyTimer || 0) <= 0 && GlobalRNG.random() < 0.05) {
              const oldEva = robot.evasion;
              const oldAgg = robot.aggressiveness;
              robot.evasion = Math.min(1, robot.evasion + 0.02);
              robot.aggressiveness = Math.max(0, robot.aggressiveness - 0.01);
              if (robot.evasion !== oldEva || robot.aggressiveness !== oldAgg) {
                onLog(`[IA] ${robot.name}: Daño por trampa. Evasión +${(robot.evasion - oldEva).toFixed(2)}, Agresividad ${(robot.aggressiveness - oldAgg).toFixed(2)}`, 'learning');
              }
            }
          }
        });
      });

      // Update AI
      const now = Date.now();
      const shouldEvalAI = now - aiEvalTimerRef.current > 100;
      if (shouldEvalAI) {
        aiEvalTimerRef.current = now;
        // Global AI Brain evolution and tactics adjustment
        brainsRef.current.forEach(brain => {
          brain.analyzePlayerTactics(activeUnits);
        });
        
        // Contagio Doctrinal: Durante el sueño de máquina, las unidades cercanas comparten WL/Ajustes
        if (!waveManagerRef.current.isWaveActive) {
           const players = activeUnits.filter(u => u.team === 'player' && u.currentHealth > 0);
           for (let i=0; i<players.length; i++) {
              for (let j=i+1; j<players.length; j++) {
                 const u1 = players[i];
                 const u2 = players[j];
                 const dist = Math.hypot(u1.x - u2.x, u1.y - u2.y);
                 if (dist < 150) { // Radio de contagio
                    const brain1 = brainsRef.current.get(u1.classId);
                    const brain2 = brainsRef.current.get(u2.classId);
                    if (brain1 && brain2) {
                       // Acercan sus valores de agresividad y evasión lentamente
                       const diffAgg = brain1.weights.aggressiveness - brain2.weights.aggressiveness;
                       const diffEva = brain1.weights.evasion - brain2.weights.evasion;
                       brain1.weights.aggressiveness -= diffAgg * 0.05;
                       brain2.weights.aggressiveness += diffAgg * 0.05;
                       brain1.weights.evasion -= diffEva * 0.05;
                       brain2.weights.evasion += diffEva * 0.05;
                       
                       // Comparten "mood" (resonancia emocional)
                       const mood1 = u1.currentMood || 0;
                       const mood2 = u2.currentMood || 0;
                       u1.currentMood = mood1 - (mood1 - mood2) * 0.1;
                       u2.currentMood = mood2 + (mood1 - mood2) * 0.1;
                    }
                 }
              }
           }
        }
      }

      // Live edit sync
      syncRobotConfigs();

      activeUnits.forEach(robot => {
        updateUnit(robot, activeUnits, currentObstacles, shouldEvalAI, 1/60, currentAutonomous);

        // --- Synthetic Biology Handlers (Ref-buffered) ---
        if ((robot as any).shouldSpawnProgeny) {
          const droneCount = 3;
          for(let j=0; j<droneCount; j++){
            const drone = NaturalScience.createProgeny(robot);
            birthQueueRef.current.push(drone);
          }
          (robot as any).shouldSpawnProgeny = false;
        }

        if ((robot as any).requestFusion) {
          const neighbors = activeUnits.filter(u => u.id !== robot.id && Math.hypot(u.x - robot.x, u.y - robot.y) < 120);
          if (neighbors.length > 0) {
            const partner = neighbors[0];
            const fused = NaturalScience.performFusion(robot, partner);
            birthQueueRef.current.push(fused);
            removalQueueRef.current.push(robot.id, partner.id);
          }
          (robot as any).requestFusion = false;
        }

        if ((robot as any).isResonating) {
           (robot as any).resonanceTimer = ((robot as any).resonanceTimer || 0) - 1;
           if ((robot as any).resonanceTimer <= 0) (robot as any).isResonating = false;
        }
      });

      // Process Births/Removals in Ref
      if (birthQueueRef.current.length > 0 || removalQueueRef.current.length > 0) {
        const births = [...birthQueueRef.current];
        const removals = [...removalQueueRef.current];
        birthQueueRef.current = [];
        removalQueueRef.current = [];
        
        activeUnitsRef.current = activeUnitsRef.current
          .filter(u => !removals.includes(u.id))
          .concat(births);
      }

      // Apply Radial Forces (Shockwaves / Overloads)
      activeUnits.forEach(robot => {
        if ((robot as any).applyRadialForce) {
          const range = (robot as any).radialForceRange || 150;
          const strength = (robot as any).radialForceStrength || 5;
          
          activeUnits.forEach(other => {
            if (other.id === robot.id || other.currentHealth <= 0) return;
            const dx = other.x - robot.x;
            const dy = other.y - robot.y;
            const dist = Math.sqrt(dx * dx + dy * dy);
            
            if (dist < range && dist > 0) {
              const force = (1 - dist / range) * strength;
              other.x += (dx / dist) * force;
              other.y += (dy / dist) * force;
              
              robot.lastKnockbackDealtInWindow = (robot.lastKnockbackDealtInWindow || 0) + force;
              
              for (let i = 0; i < 3; i++) {
                particlesRef.current.push({
                   x: other.x, y: other.y,
                   vx: (dx / dist) * force * 0.5 + (Math.random() - 0.5) * 2,
                   vy: (dy / dist) * force * 0.5 + (Math.random() - 0.5) * 2,
                   life: 0.8, decay: 0.05, color: robot.color, size: 3
                });
              }
            }
          });
          (robot as any).applyRadialForce = false;
        }
      });

      // Resolve Obstacle Collisions for Robots
      currentObstacles.forEach(obs => {
        activeUnits.forEach(robot => resolveCollision(robot, obs));
      });

      // Update Projectiles & Collisions
      const projectileCombatResult = ProjectileCombatSystem.update({
        canvasWidth: canvas.width,
        canvasHeight: canvas.height,
        projectiles: projectilesRef.current,
        activeUnits,
        obstacles: currentObstacles,
        debris: debrisRef.current,
        particles: particlesRef.current,
        brains: brainsRef.current,
        wave,
        addFloatingText,
        onLog,
        removeObstacle: (id) => {
          obstaclesRef.current = obstaclesRef.current.filter(o => o.id !== id);
        },
      });

      if (projectileCombatResult.screenShake !== null) {
        screenShake = projectileCombatResult.screenShake;
      }
      if (projectileCombatResult.globalRedFlash !== null) {
        globalRedFlash = projectileCombatResult.globalRedFlash;
      }
      // Update Particles
      if (particlesRef.current.length > 260) particlesRef.current.splice(0, particlesRef.current.length - 260);
      for (let i = particlesRef.current.length - 1; i >= 0; i--) {
        const p = particlesRef.current[i];
        p.x += p.vx;
        p.y += p.vy;
        p.life -= p.decay;
        if (p.life <= 0) {
          particlesRef.current.splice(i, 1);
        }
      }

      // Update Floating Texts
      if (floatingTextsRef.current.length > 24) floatingTextsRef.current.splice(0, floatingTextsRef.current.length - 24);
      for (let i = floatingTextsRef.current.length - 1; i >= 0; i--) {
        const ft = floatingTextsRef.current[i];
        ft.y -= 0.5; // Float upwards
        ft.life -= 1 / ft.maxLife;
        if (ft.life <= 0) {
          floatingTextsRef.current.splice(i, 1);
        }
      }

      // Update Debris
      if (debrisRef.current.length > 40) debrisRef.current.splice(0, debrisRef.current.length - 40);
      for (let i = debrisRef.current.length - 1; i >= 0; i--) {
        const d = debrisRef.current[i];
        d.x += d.vx;
        d.y += d.vy;
        d.vx *= 0.95; // Friction
        d.vy *= 0.95;
        d.angle += d.vAngle;
        d.life--;
        
        // Collision with robots
        activeUnits.forEach(robot => {
          if (robot.currentHealth <= 0) return;
          const dx = d.x - robot.x;
          const dy = d.y - robot.y;
          const dist = Math.sqrt(dx * dx + dy * dy);
          if (dist < robot.radius + d.size) {
            const overlap = robot.radius + d.size - dist;
            const nx = dist === 0 ? 1 : dx / dist;
            const ny = dist === 0 ? 0 : dy / dist;
            d.x += nx * overlap;
            d.y += ny * overlap;
            d.vx += nx * 2;
            d.vy += ny * 2;
          }
        });

        if (d.life <= 0) {
          debrisRef.current.splice(i, 1);
        }
      }

      // Projectile cleanup and limits
      if (projectilesRef.current.length > 180) projectilesRef.current.splice(0, projectilesRef.current.length - 180);
      projectilesRef.current = projectilesRef.current.filter(p => p.active);
    }
    } // End of else

    // Draw Background
    ctx.fillStyle = currentBiome.backgroundColor;
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      // Draw Biome Patterns
      ctx.save();
      if (currentBiome.gridPattern === 'nebula') {
        const time = Date.now() / 5000;
        ctx.globalAlpha = 0.1;
        for (let i = 0; i < 5; i++) {
          const x = (Math.sin(time + i) * 0.5 + 0.5) * canvas.width;
          const y = (Math.cos(time * 0.7 + i) * 0.5 + 0.5) * canvas.height;
          const grad = ctx.createRadialGradient(x, y, 0, x, y, 300);
          grad.addColorStop(0, '#4f46e5');
          grad.addColorStop(1, 'transparent');
          ctx.fillStyle = grad;
          ctx.fillRect(0, 0, canvas.width, canvas.height);
        }
      } else if (currentBiome.gridPattern === 'asteroid') {
        ctx.globalAlpha = 0.05;
        ctx.fillStyle = '#f59e0b';
        // Draw static asteroids from ref
        backgroundObjectsRef.current.asteroids.forEach(ast => {
          ctx.beginPath();
          ctx.arc(ast.x, ast.y, ast.r, 0, Math.PI * 2);
          ctx.fill();
        });
        
        // Floating debris particles
        ctx.globalAlpha = 0.2;
        const timeOffset = Date.now() / 1000;
        backgroundObjectsRef.current.particles.forEach((p, i) => {
          const x = (p.x + timeOffset * 20) % canvas.width;
          const y = (p.y + timeOffset * 10) % canvas.height;
          ctx.fillRect(x, y, 2, 2);
        });
      } else if (currentBiome.gridPattern === 'crystal') {
        const time = Date.now() / 3000;
        ctx.globalAlpha = 0.15;
        ctx.strokeStyle = '#0ea5e9';
        for (let i = 0; i < 8; i++) {
          const x = (Math.sin(time * 0.5 + i) * 0.4 + 0.5) * canvas.width;
          const y = (Math.cos(time * 0.3 + i) * 0.4 + 0.5) * canvas.height;
          ctx.beginPath();
          for (let k = 0; k < 6; k++) {
            const angle = (Math.PI / 3) * k + time;
            const r = 100;
            ctx.lineTo(x + Math.cos(angle) * r, y + Math.sin(angle) * r);
          }
          ctx.closePath();
          ctx.stroke();
        }
      } else if (currentBiome.gridPattern === 'void') {
        const time = Date.now() / 2000;
        ctx.strokeStyle = 'rgba(168, 85, 247, 0.1)';
        ctx.lineWidth = 2;
        for (let i = 0; i < 10; i++) {
          const r = (time * 100 + i * 100) % 1000;
          ctx.beginPath();
          ctx.arc(canvas.width / 2, canvas.height / 2, r, 0, Math.PI * 2);
          ctx.stroke();
        }
      } else if (currentBiome.gridPattern === 'cyber') {
        const time = Date.now() / 50;
        ctx.strokeStyle = 'rgba(16, 185, 129, 0.05)';
        ctx.lineWidth = 1;
        for (let i = 0; i < canvas.width; i += 40) {
          ctx.beginPath();
          ctx.moveTo(i, (time + i) % canvas.height);
          ctx.lineTo(i + 40, (time + i + 40) % canvas.height);
          ctx.stroke();
        }
      }
      ctx.restore();

      ctx.save(); // Save context before screen shake

      // Apply Screen Shake
      if (screenShake > 0) {
        const dx = (GlobalRNG.random() - 0.5) * screenShake;
        const dy = (GlobalRNG.random() - 0.5) * screenShake;
        ctx.translate(dx, dy);
        screenShake *= 0.9; // Decay shake
        if (screenShake < 0.5) screenShake = 0;
      }

      const focusedUnit = focusedUnitIdRef.current
        ? activeUnits.find(unit => unit.id === focusedUnitIdRef.current && unit.currentHealth > 0) ?? null
        : null;
      if (focusedUnitIdRef.current && !focusedUnit) {
        focusedUnitIdRef.current = null;
        setFocusedUnitId(null);
      }
      focusCameraRef.current = updateFocusCamera({
        camera: focusCameraRef.current.x > 0 && focusCameraRef.current.y > 0 && focusCameraRef.current.zoom > 0
          ? focusCameraRef.current
          : createDefaultFocusCamera({ width: canvas.width, height: canvas.height }),
        viewport: { width: canvas.width, height: canvas.height },
        target: focusedUnit ? { x: focusedUnit.x, y: focusedUnit.y } : null,
        focusZoom: canvas.width < 720 ? 1.72 : 1.86,
        smoothing: focusedUnit ? 0.12 : 0.1,
      });
      const focusCamera = focusCameraRef.current;
      ctx.translate(canvas.width / 2, canvas.height / 2);
      ctx.scale(focusCamera.zoom, focusCamera.zoom);
      ctx.translate(-focusCamera.x, -focusCamera.y);

      // Draw Shrinking Boundary
      ctx.beginPath();
      ctx.arc(canvas.width / 2, canvas.height / 2, mapRadiusRef.current, 0, Math.PI * 2);
      ctx.strokeStyle = 'rgba(239, 68, 68, 0.5)';
      ctx.lineWidth = 5;
      ctx.stroke();
      ctx.fillStyle = 'rgba(239, 68, 68, 0.05)';
      ctx.fill();

      // Draw Grid (Subtle)
      ctx.strokeStyle = '#171717'; 
      ctx.lineWidth = 1;
      for (let i = 0; i < canvas.width; i += 50) {
        ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i, canvas.height); ctx.stroke();
      }
      for (let i = 0; i < canvas.height; i += 50) {
        ctx.beginPath(); ctx.moveTo(0, i); ctx.lineTo(canvas.width, i); ctx.stroke();
      }

      // Draw Traps
      trapsRef.current.forEach(trap => {
        ctx.beginPath();
        ctx.arc(trap.x, trap.y, trap.radius, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(239, 68, 68, ${0.1 + Math.sin(Date.now() / 150) * 0.1})`;
        ctx.fill();
        ctx.strokeStyle = 'rgba(239, 68, 68, 0.3)';
        ctx.lineWidth = 2;
        ctx.stroke();
      });

      // Draw Obstacles
      currentObstacles.forEach(obs => {
        ctx.fillStyle = obs.type === 'titanium' ? '#374151' : '#4B5563';
        ctx.strokeStyle = obs.type === 'titanium' ? '#1F2937' : '#374151';
        ctx.lineWidth = 2;

        if (obs.shape === 'triangle' && obs.vertices) {
          ctx.beginPath();
          ctx.moveTo(obs.vertices[0].x, obs.vertices[0].y);
          for (let i = 1; i < obs.vertices.length; i++) {
            ctx.lineTo(obs.vertices[i].x, obs.vertices[i].y);
          }
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
        } else {
          ctx.fillRect(obs.x, obs.y, obs.width, obs.height);
          ctx.strokeRect(obs.x, obs.y, obs.width, obs.height);
        }
        
        if (obs.type === 'silicon' && obs.hp !== undefined && obs.maxHp !== undefined) {
          const hpPercent = Math.max(0, obs.hp / obs.maxHp);
          ctx.fillStyle = 'rgba(0, 0, 0, 0.5)';
          ctx.fillRect(obs.x + 2, obs.y + obs.height / 2 - 2, obs.width - 4, 4);
          ctx.fillStyle = '#10B981';
          ctx.fillRect(obs.x + 2, obs.y + obs.height / 2 - 2, (obs.width - 4) * hpPercent, 4);
        }
      });

      // Draw Debris
      debrisRef.current.forEach(d => {
        ctx.save();
        ctx.translate(d.x, d.y);
        ctx.rotate(d.angle);
        ctx.globalAlpha = d.life / d.maxLife;
        ctx.fillStyle = d.color;
        ctx.beginPath();
        ctx.rect(-d.size/2, -d.size/2, d.size, d.size);
        ctx.fill();
        ctx.restore();
      });

      // Draw Projectiles
      projectilesRef.current.forEach(p => {
        drawFractalProjectileVisual(ctx, p);
        ctx.shadowBlur = 0;
      });

      // Draw Particles
      particlesRef.current.forEach(p => {
        ctx.beginPath();
        ctx.globalAlpha = p.life;
        if (p.kind === 'ring') {
          const progress = 1 - p.life;
          const radius = p.size + ((p.maxSize || p.size * 4) - p.size) * progress;
          ctx.arc(p.x, p.y, radius, 0, Math.PI * 2);
          ctx.strokeStyle = p.color;
          ctx.lineWidth = p.lineWidth || 2;
          ctx.shadowColor = p.color;
          ctx.shadowBlur = 12;
          ctx.stroke();
          ctx.shadowBlur = 0;
        } else if (p.kind === 'sigil') {
          const progress = 1 - p.life;
          const radius = p.size + ((p.maxSize || p.size * 2.2) - p.size) * progress;
          const sides = p.sides || 6;
          const rotation = (p.rotation || 0) + progress * 0.9;
          ctx.save();
          ctx.translate(p.x, p.y);
          ctx.scale(1, 0.55);
          ctx.rotate(rotation);
          ctx.globalAlpha = Math.min(0.85, p.life * 0.95);
          ctx.strokeStyle = p.color;
          ctx.fillStyle = p.color;
          ctx.lineWidth = p.lineWidth || 2;
          ctx.shadowColor = p.color;
          ctx.shadowBlur = 18;

          ctx.beginPath();
          ctx.arc(0, 0, radius, 0, Math.PI * 2);
          ctx.stroke();

          ctx.beginPath();
          for (let i = 0; i < sides; i++) {
            const angle = (i / sides) * Math.PI * 2;
            const x = Math.cos(angle) * radius * 0.68;
            const y = Math.sin(angle) * radius * 0.68;
            if (i === 0) ctx.moveTo(x, y);
            else ctx.lineTo(x, y);
          }
          ctx.closePath();
          ctx.stroke();

          ctx.lineWidth = Math.max(1, (p.lineWidth || 2) * 0.65);
          for (let i = 0; i < sides; i++) {
            const angle = (i / sides) * Math.PI * 2;
            ctx.beginPath();
            ctx.moveTo(Math.cos(angle) * radius * 0.35, Math.sin(angle) * radius * 0.35);
            ctx.lineTo(Math.cos(angle) * radius * 0.95, Math.sin(angle) * radius * 0.95);
            ctx.stroke();
          }

          if (p.label) {
            ctx.rotate(-rotation);
            ctx.font = `bold ${Math.max(10, radius * 0.32)}px monospace`;
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText(p.label, 0, 1);
          }

          ctx.restore();
          ctx.shadowBlur = 0;
        } else if (p.kind === 'glyph' && p.label) {
          ctx.font = 'bold 11px monospace';
          ctx.textAlign = 'center';
          ctx.fillStyle = p.color;
          ctx.shadowColor = '#000';
          ctx.shadowBlur = 6;
          ctx.fillText(p.label, p.x, p.y);
          ctx.shadowBlur = 0;
        } else if (p.kind === 'beam') {
          ctx.beginPath();
          ctx.moveTo(p.x, p.y);
          ctx.lineTo(p.endX ?? p.x, p.endY ?? p.y);
          ctx.strokeStyle = p.color;
          ctx.lineWidth = (p.lineWidth || p.size) * Math.max(0.2, p.life);
          ctx.shadowColor = p.color;
          ctx.shadowBlur = 14;
          ctx.stroke();
          ctx.shadowBlur = 0;
        } else if (p.kind === 'hex' || p.kind === 'ray') {
          const sides = p.sides || (p.kind === 'hex' ? 6 : 3);
          const progress = 1 - p.life;
          const radius = p.size + ((p.maxSize || p.size * 3) - p.size) * progress;
          const rotation = (p.rotation || 0) + progress * Math.PI;
          ctx.beginPath();
          for (let i = 0; i < sides; i++) {
            const angle = rotation + (i / sides) * Math.PI * 2;
            const x = p.x + Math.cos(angle) * radius;
            const y = p.y + Math.sin(angle) * radius;
            if (i === 0) ctx.moveTo(x, y);
            else ctx.lineTo(x, y);
          }
          ctx.closePath();
          ctx.strokeStyle = p.color;
          ctx.lineWidth = p.lineWidth || 2;
          ctx.shadowColor = p.color;
          ctx.shadowBlur = 10;
          ctx.stroke();
          ctx.shadowBlur = 0;
        } else if (p.kind === 'scanline') {
          const width = clampVisualSize(p.width, 80, canvas.width * 0.3);
          const height = clampVisualSize(p.height, 2, canvas.height * 0.08);
          ctx.save();
          ctx.translate(p.x, p.y);
          ctx.rotate(p.rotation || 0);
          ctx.fillStyle = p.color;
          ctx.shadowColor = p.color;
          ctx.shadowBlur = 8;
          ctx.fillRect(-width / 2, -height / 2, width, height);
          ctx.restore();
          ctx.shadowBlur = 0;
        } else if (p.kind === 'ghost') {
          const width = clampVisualSize(p.width, 30, canvas.width * 0.22);
          const height = clampVisualSize(p.height, 18, canvas.height * 0.16);
          ctx.save();
          ctx.translate(p.x, p.y);
          ctx.rotate(p.rotation || 0);
          ctx.strokeStyle = p.color;
          ctx.lineWidth = p.lineWidth || 2;
          ctx.setLineDash([4, 8]);
          ctx.strokeRect(-width / 2, -height / 2, width, height);
          ctx.setLineDash([]);
          ctx.restore();
        } else if (p.kind === 'shard') {
          const rotation = p.rotation || 0;
          const length = p.size * (1.5 + (1 - p.life) * 2);
          ctx.save();
          ctx.translate(p.x, p.y);
          ctx.rotate(rotation);
          ctx.beginPath();
          ctx.moveTo(0, -length);
          ctx.lineTo(length * 0.35, length * 0.35);
          ctx.lineTo(0, length * 0.2);
          ctx.lineTo(-length * 0.35, length * 0.35);
          ctx.closePath();
          ctx.fillStyle = p.color;
          ctx.shadowColor = p.color;
          ctx.shadowBlur = 10;
          ctx.fill();
          ctx.restore();
          ctx.shadowBlur = 0;
        } else if (p.kind === 'trail') {
          ctx.save();
          ctx.translate(p.x, p.y);
          ctx.rotate(p.rotation || 0);
          const width = clampVisualSize(p.width, 90, canvas.width * 0.28) * p.life;
          const height = clampVisualSize(p.height, p.size, canvas.height * 0.08);
          const gradient = ctx.createLinearGradient(-width / 2, 0, width / 2, 0);
          gradient.addColorStop(0, 'rgba(34, 211, 238, 0)');
          gradient.addColorStop(0.35, p.color);
          gradient.addColorStop(1, 'rgba(59, 130, 246, 0)');
          ctx.fillStyle = gradient;
          ctx.fillRect(-width / 2, -height / 2, width, height);
          ctx.restore();
        } else {
          ctx.arc(p.x, p.y, Math.max(0.2, p.size * Math.max(0, p.life)), 0, Math.PI * 2);
          ctx.fillStyle = p.color;
          ctx.fill();
        }
        ctx.globalAlpha = 1;
      });

      // Draw Robots
      activeUnits.forEach(robot => {
        // Dibujamos incluso si la vida es <= 0 si están en reparación (para que no desaparezcan)
        if (robot.currentHealth <= 0 && robot.state !== 'RESPAWNING') return;

        // Sueño de máquina (Fantasmas/ecos tácticos de simulaciones)
        const isDowntime = !waveManagerRef.current.isWaveActive;
        if (isDowntime && robot.team === 'player' && Math.random() < 0.05) {
            ctx.save();
            ctx.translate(robot.x + (Math.random()-0.5)*30, robot.y + (Math.random()-0.5)*30);
            ctx.rotate(robot.angle + (Math.random()-0.5) * Math.PI/2);
            ctx.globalAlpha = 0.2;
            ctx.fillStyle = 'rgba(0, 255, 255, 0.05)';
            ctx.fillRect(-robot.radius, -robot.radius, robot.radius*2, robot.radius*2);
            ctx.strokeStyle = 'cyan';
            ctx.lineWidth = 1;
            ctx.strokeRect(-robot.radius, -robot.radius, robot.radius*2, robot.radius*2);
            
            // Phantom movement line
            ctx.beginPath();
            ctx.moveTo(0,0);
            ctx.lineTo((Math.random()-0.5)*50, (Math.random()-0.5)*50);
            ctx.strokeStyle = 'rgba(0, 255, 255, 0.3)';
            ctx.setLineDash([2, 5]);
            ctx.stroke();
            ctx.restore();
        }

        // Hide Reaction Ring (Debug Visual) unless selected
        const isSelected = selectedRobotId === robot.id;
        const brain = brainsRef.current.get(robot.classId);
        if (brain && isSelected) {
          const panic = brain.weights.panicLevel;
          const r = Math.floor(panic * 255);
          const g = Math.floor((1 - panic) * 255);
          
          ctx.beginPath();
          ctx.arc(robot.x, robot.y, brain.weights.bestDodgeDistance, 0, Math.PI * 2);
          ctx.strokeStyle = `rgba(${r}, ${g}, 0, 0.15)`; // Subtle
          ctx.lineWidth = 1;
          if (panic > 0.7) ctx.setLineDash([2, 4]); // Dashed if panicking
          else ctx.setLineDash([]);
          ctx.stroke();
          ctx.setLineDash([]);
        }

        // Removed Line of Sight Debug for a cleaner look

        // Decrement flash timer
        if (robot.damageFlashTimer && robot.damageFlashTimer > 0) {
          robot.damageFlashTimer--;
        }

        const isFlashing = robot.damageFlashTimer && robot.damageFlashTimer > 0;
        const flashIntensity = isFlashing ? (robot.damageFlashTimer || 0) / 20 : 0;

        if (isSelected) {
          ctx.save();
          // 1. Biological/Neural Halo instead of rigid RTS brackets
          const glowIntensity = 0.5 + Math.sin(Date.now() / 150) * 0.3;
          ctx.beginPath();
          for(let i=0; i<8; i++) {
             const angle = (i/8) * Math.PI * 2 + (Date.now()/2000);
             const dist = robot.radius * 2.5 + Math.sin(Date.now() / 200 + i) * 3;
             const px = robot.x + Math.cos(angle) * dist;
             const py = robot.y + Math.sin(angle) * dist;
             if(i===0) ctx.moveTo(px, py);
             else ctx.lineTo(px, py);
          }
          ctx.closePath();
          ctx.strokeStyle = `rgba(250, 204, 21, ${glowIntensity})`; 
          ctx.lineWidth = 2;
          ctx.shadowBlur = 15;
          ctx.shadowColor = '#facc15';
          ctx.stroke();
          
          // Selection pointer (Biological eye marker above)
          const bounce = Math.sin(Date.now() / 150) * 6;
          ctx.beginPath();
          ctx.ellipse(robot.x, robot.y - robot.radius - 20 + bounce, 4, 8, 0, 0, Math.PI * 2);
          ctx.fillStyle = '#facc15';
          ctx.fill();
          ctx.restore();
        }

        // Draw Social Bonds (Líneas de Resonancia) - Global Coordinates
        if (robot.socialMemory) {
          (Object.values(robot.socialMemory) as SocialBond[]).forEach(bond => {
            if (bond.trust > 0.4) {
              const target = activeUnits.find(u => u.id === bond.targetId && u.currentHealth > 0);
              if (target) {
                ctx.save();
                ctx.beginPath();
                // Organic curved link instead of straight line
                ctx.moveTo(robot.x, robot.y);
                const midX = (robot.x + target.x) / 2 + Math.sin(Date.now()/300 + robot.id.charCodeAt(0)) * 20;
                const midY = (robot.y + target.y) / 2 + Math.cos(Date.now()/300 + target.id.charCodeAt(0)) * 20;
                ctx.quadraticCurveTo(midX, midY, target.x, target.y);
                const isHiveNode = (robot.hiveCompatibility || 0) > 0.5 || (target.hiveCompatibility || 0) > 0.5;
                ctx.strokeStyle = isHiveNode ? `rgba(251, 191, 36, ${bond.trust * 0.5})` : `rgba(45, 212, 191, ${bond.trust * 0.3})`;
                ctx.lineWidth = 1 + bond.trust * 3;
                
                // Animated pulse along the line
                ctx.setLineDash([4, 12]);
                ctx.lineDashOffset = -Date.now() / 30;
                ctx.stroke();
                ctx.restore();
              }
            }
          });
        }

        const proceduralBody = updateProceduralBody(robot, robot.isDashing ? 1.35 : 1);
        const fractalBodyPlan = resolveFractalBodyVisualPlan(robot);
        const fractalRenderBudget = resolveFractalBodyRenderBudget({
          activeUnitCount: activeUnits.length,
          projectileCount: projectilesRef.current.length,
          particleCount: particlesRef.current.length,
          isPlayerUnit: robot.team === 'player',
          isSelected,
        });
        drawFractalUnitBody(ctx, robot, proceduralBody, Date.now(), fractalBodyPlan, fractalRenderBudget);

        // Add glitch/shake effect to the robot model itself when damaged
        let rx = 0;
        let ry = 0;
        
        // Efecto de glitcheo constante si estamos "en resonancia" (fusión de enjambre)
        const isResonant = (robot.resonanceScore || 0) > 0;
        
        // Stress overload visual feedback
        const stressLevel = getStressLevel(robot);
        const stressDoctrine = getStressDoctrine(robot);
        const stressColor = getStressColor(stressDoctrine);
        const ghostDodgeTimer = (robot as any).ghostDodgeTimer || 0;
        if (ghostDodgeTimer > 0) {
           const echoAlpha = Math.min(0.5, ghostDodgeTimer / 18);
           rx += (GlobalRNG.random() - 0.5) * 4;
           ry += (GlobalRNG.random() - 0.5) * 4;
           ctx.save();
           ctx.globalAlpha = echoAlpha;
           ctx.strokeStyle = stressColor;
           ctx.lineWidth = 2;
           ctx.beginPath();
           ctx.arc(
             robot.x - Math.cos(robot.angle) * 12,
             robot.y - Math.sin(robot.angle) * 12,
             robot.radius * 1.4,
             0,
             Math.PI * 2
           );
           ctx.stroke();
           ctx.restore();
        } else if (stressLevel > 0.35) {
           rx += (GlobalRNG.random() - 0.5) * (stressLevel * 2);
           ry += (GlobalRNG.random() - 0.5) * (stressLevel * 2);
        }

        // --- COGNITIVE SIGNATURE VISUAL OVERRIDES ---
        const sig = robot.cognitiveSignature;
        if (sig === 'BERSERK') {
          rx += (GlobalRNG.random() - 0.5) * 2;
          ry += (GlobalRNG.random() - 0.5) * 2;
        } else if (sig === 'GLITCHED') {
          if (ghostDodgeTimer > 0 || GlobalRNG.random() < 0.12) {
            rx += (GlobalRNG.random() - 0.5) * 4;
            ry += (GlobalRNG.random() - 0.5) * 4;
          }
        }

        if (isFlashing) {
          rx = (GlobalRNG.random() - 0.5) * flashIntensity * 6;
          ry = (GlobalRNG.random() - 0.5) * flashIntensity * 6;
        } else if (isResonant) {
          rx = (GlobalRNG.random() - 0.5) * 3;
          ry = (GlobalRNG.random() - 0.5) * 3;
        }

        const isHunting = !!robot.currentTargetId;
        const patrolWobble = isHunting ? 0 : Math.sin(Date.now() / 400) * 0.15;

        ctx.save();
        ctx.translate(robot.x + rx, robot.y + ry);
        ctx.rotate(robot.angle + patrolWobble);

        // Scale if Boss
        if (robot.isBoss) {
            ctx.scale(2.5, 2.5);
            ctx.shadowBlur = 15;
            ctx.shadowColor = robot.color;
        }
        
        // Aura de Resonancia (Organismo colectivo)
        const inHiveMode = isResonant || (robot.hiveCompatibility || 0) > 0.5;
        if (inHiveMode) {
           ctx.beginPath();
           const auraRadius = robot.radius * 1.8 + Math.sin(Date.now() / (100 + robot.id.charCodeAt(0))) * 4;
           // Amoeba-like aura, instead of perfect circle
           for(let i=0; i<6; i++) {
               const a = (i/6) * Math.PI * 2;
               const dist = auraRadius + Math.sin(Date.now()/200 + i*2)*2;
               const px = Math.cos(a)*dist;
               const py = Math.sin(a)*dist;
               if(i===0) ctx.moveTo(px, py);
               else ctx.lineTo(px, py);
           }
           ctx.closePath();
           
           // Softer if just hive compatibility, stronger if actively resonant
           const alphaFill = isResonant ? 0.08 : 0.03;
           ctx.fillStyle = `rgba(${robot.team === 'enemy' ? '255,0,0' : '251,191,36'}, ${alphaFill})`;
           ctx.fill();
           
           if (isResonant) {
               ctx.strokeStyle = `rgba(${robot.team === 'enemy' ? '255,0,0' : '251,191,36'}, 0.2)`;
               ctx.lineWidth = 1;
               ctx.setLineDash([1, 8]);
               ctx.lineDashOffset = Date.now()/100;
               ctx.stroke();
               ctx.setLineDash([]);
           }
        }

        const isInactive = robot.state !== 'ACTIVE';
        const baseColor = isFlashing ? '#ffffff' : (isInactive ? '#4b5563' : robot.color); 
        const strokeColor = isFlashing ? '#ef4444' : (isInactive ? '#9ca3af' : '#ffffff');
        
        ctx.globalAlpha = isInactive ? 0.3 : 1.0; 
        
        // Pulsating bio-glow instead of static shadow.
        const pulse = isHunting ? (Math.sin(Date.now() / 120) * 5 + 8) : 0;
        if (stressLevel > 0) {
            ctx.shadowBlur = 8 + stressLevel * 14;
            ctx.shadowColor = stressColor;
        } else {
            ctx.shadowBlur = isFlashing ? 20 + (flashIntensity * 10) : (isInactive ? 0 : pulse);
            ctx.shadowColor = isFlashing ? '#ef4444' : (isInactive || !isHunting ? 'transparent' : robot.color);
        }

        if (!fractalBodyPlan.hideLegacyChassis) {
          // 1. Draw Locomotion (Bottom Layer) biological/mechanical fusion
          ctx.fillStyle = '#4B5563';
          ctx.strokeStyle = '#1F2937';
          ctx.lineWidth = 1;
          
          if (robot.locomotionType === 'tracks') {
            // Heavy treads
            ctx.fillRect(-robot.radius, -robot.radius - 4, robot.radius * 2.2, 5);
            ctx.strokeRect(-robot.radius, -robot.radius - 4, robot.radius * 2.2, 5);
            ctx.fillRect(-robot.radius, robot.radius - 1, robot.radius * 2.2, 5);
            ctx.strokeRect(-robot.radius, robot.radius - 1, robot.radius * 2.2, 5);
          } else if (robot.locomotionType === 'thrusters') {
            // Agil energy jets
            ctx.beginPath();
            ctx.moveTo(-robot.radius - 2, 0);
            ctx.lineTo(-robot.radius - 10, -5);
            ctx.lineTo(-robot.radius - 10, 5);
            ctx.closePath();
            ctx.fill();
            ctx.stroke();
            if (getEffectiveSpeed(robot) > 0 && !robot.isDashing) {
              ctx.fillStyle = '#10b981'; // Bio-energy thrust
              ctx.beginPath();
              ctx.moveTo(-robot.radius - 10, -3);
              ctx.lineTo(-robot.radius - 20 - GlobalRNG.random() * 8, 0);
              ctx.lineTo(-robot.radius - 10, 3);
              ctx.fill();
            }
          } else if (robot.locomotionType === 'bipedal') {
            // Insect-like/bipedal legs
            ctx.beginPath();
            ctx.moveTo(-2, -robot.radius);
            ctx.lineTo(-8, -robot.radius - 6);
            ctx.lineTo(-2, -robot.radius - 8);
            ctx.moveTo(-2, robot.radius);
            ctx.lineTo(-8, robot.radius + 6);
            ctx.lineTo(-2, robot.radius + 8);
            ctx.stroke();
          }
        }

        // 2. Draw Chassis (Middle Layer) - STRONG SILHOUETTES
        const teamThemeColor = robot.team === 'player' ? '#22d3ee' : '#f87171';
        let outlineColor = isHunting ? (robot.team === 'player' ? '#ffffff' : '#ff0000') : (robot.team === 'player' ? teamThemeColor : strokeColor);
        
        // Stress overload reads as a controlled combat aura in the arena.
        if (stressLevel > 0.25 && GlobalRNG.random() < 0.08) {
            outlineColor = stressColor;
        }

        ctx.fillStyle = robot.isInvulnerable ? '#a8a29e' : (robot.team === 'player' ? baseColor : robot.color); 
        ctx.strokeStyle = robot.isInvulnerable ? '#78716c' : outlineColor;
        ctx.lineWidth = isFlashing ? 4 : (robot.isInvulnerable ? 3 : (isHunting ? 3 : 2));

        // Let's remove the predictive hunting line as it's too geometry/debug heavy.
        
        // Core glow for player units
        if (robot.team === 'player' && robot.state === 'ACTIVE') {
          ctx.shadowBlur = 10;
          ctx.shadowColor = teamThemeColor;
        }

        let bobOffset = 0;
        if (robot.locomotionType === 'bipedal' && !robot.isInvulnerable) {
          bobOffset = Math.sin(Date.now() / 150 + robot.id.charCodeAt(0)) * 2;
        }

        ctx.save();
        ctx.translate(0, bobOffset);
        ctx.save();
        if (fractalBodyPlan.hideLegacyChassis) {
          ctx.globalAlpha = 0;
          ctx.shadowBlur = 0;
        }

        ctx.beginPath();
        if (robot.chassisType === 'light') {
          // SLEEK DART / TRIANGLE for light/agile units
          ctx.moveTo(robot.radius * 1.5, 0); // Point forward
          ctx.lineTo(-robot.radius * 0.8, -robot.radius * 1.2);
          ctx.lineTo(-robot.radius * 0.4, 0);
          ctx.lineTo(-robot.radius * 0.8, robot.radius * 1.2);
          ctx.closePath();
        } else if (robot.chassisType === 'heavy') {
          // MASSIVE HEXAGON for tanks
          for (let i = 0; i < 6; i++) {
            const angle = (Math.PI / 3) * i;
            const px = Math.cos(angle) * robot.radius * 1.4;
            const py = Math.sin(angle) * robot.radius * 1.4;
            if (i === 0) ctx.moveTo(px, py);
            else ctx.lineTo(px, py);
          }
          ctx.closePath();
        } else {
          // OCTAGON / ROTATED SQUARE for standard/balanced units
          ctx.moveTo(robot.radius, 0);
          ctx.lineTo(robot.radius * 0.5, robot.radius * 0.8);
          ctx.lineTo(-robot.radius * 0.5, robot.radius * 0.8);
          ctx.lineTo(-robot.radius, 0);
          ctx.lineTo(-robot.radius * 0.5, -robot.radius * 0.8);
          ctx.lineTo(robot.radius * 0.5, -robot.radius * 0.8);
          ctx.closePath();
        }
        ctx.fill();
        ctx.stroke();

        // 3. Signature Specific Overlays
        if ((robot as any).isInfectedHusk) {
          ctx.strokeStyle = '#84cc16';
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.moveTo(-robot.radius * 0.9, -robot.radius * 0.4);
          ctx.lineTo(robot.radius * 0.2, -robot.radius * 0.9);
          ctx.lineTo(robot.radius * 0.85, 0);
          ctx.lineTo(-robot.radius * 0.25, robot.radius * 0.8);
          ctx.stroke();
          ctx.fillStyle = '#bef264';
          ctx.beginPath();
          ctx.arc(robot.radius * 0.15, 0, robot.radius * 0.28, 0, Math.PI * 2);
          ctx.fill();
        } else if (sig === 'PARASITE') {
           // Spider/Parasite legs reaching out
           ctx.strokeStyle = '#a855f7'; // Purple
           ctx.lineWidth = 1.5;
           ctx.beginPath();
           for(let i=0; i<8; i++) {
              const angle = (i/8) * Math.PI * 2;
              const legWobble = Math.sin(Date.now()/50 + i) * 3;
              ctx.moveTo(0,0);
              ctx.lineTo(Math.cos(angle)* (robot.radius + 6 + legWobble), Math.sin(angle)*(robot.radius + 6 + legWobble));
           }
           ctx.stroke();
        } else if (sig === 'COLLECTIVE' || (robot.hiveCompatibility || 0) > 0.5) {
           // Pulsing neural core
           ctx.fillStyle = '#facc15';
           ctx.beginPath();
           ctx.arc(0, 0, (robot.radius * 0.4) + Math.sin(Date.now()/150)*2, 0, Math.PI * 2);
           ctx.fill();
        } else if (sig === 'BERSERK') {
          // Jagged maw/spikes
          ctx.beginPath();
          ctx.moveTo(robot.radius * 0.8, -robot.radius * 0.5);
          ctx.lineTo(robot.radius * 1.5, -robot.radius * 0.8);
          ctx.lineTo(robot.radius, 0);
          ctx.lineTo(robot.radius * 1.5, robot.radius * 0.8);
          ctx.lineTo(robot.radius * 0.8, robot.radius * 0.5);
          ctx.fillStyle = '#ef4444';
          ctx.fill();
        } else if (sig === 'GLITCHED') {
          if (GlobalRNG.random() < 0.2) {
            ctx.fillStyle = ghostDodgeTimer > 0 ? '#22d3ee' : '#60a5fa';
            ctx.fillRect((GlobalRNG.random() - 0.5) * 30, (GlobalRNG.random() - 0.5) * 30, 6, 2);
          }
        }

        // 4. Modulos de Comportamiento Integrados orgánicamente
        // En vez de orbitar simétricamente, se ven como "nódulos/quistes" fusionados al chasis
        if (robot.behaviors && robot.behaviors.length > 0) {
          robot.behaviors.forEach((b, i) => {
            const nodeAngle = (i * Math.PI * 2 / robot.behaviors!.length) - Math.PI/4;
            const dist = robot.radius * 0.7;
            const bx = Math.cos(nodeAngle) * dist;
            const by = Math.sin(nodeAngle) * dist;

            ctx.save();
            ctx.translate(bx, by);
            ctx.beginPath();
            const color = b.type === 'MELEE' ? '#ef4444' : 
                           b.type === 'SUPPORT' ? '#10b981' : 
                           b.type === 'SUMMONER' ? '#3b82f6' : 
                           b.type === 'PARASITE' ? '#a855f7' : '#fbbf24';
            
            ctx.fillStyle = color;
            ctx.arc(0, 0, 2.5, 0, Math.PI * 2);
            ctx.shadowBlur = 5;
            ctx.shadowColor = color;
            ctx.fill();
            ctx.restore();
          });
        }

        // Infection Visuals (entropy) and controlled stress circuitry.
        if ((robot.currentEntropy || 0) > 0.4 || stressLevel > 0.45) {
           ctx.save();
           ctx.globalAlpha = (robot.currentEntropy || 0) > 0.4
             ? robot.currentEntropy || 0
             : stressLevel * 0.45;
           ctx.strokeStyle = (robot.currentEntropy || 0) > 0.4 ? '#a855f7' : stressColor;
           ctx.lineWidth = 1;
           ctx.beginPath();
           // Draw fractured web over the unit
           ctx.moveTo(-robot.radius, Math.random()*robot.radius);
           ctx.lineTo(robot.radius*Math.random(), -robot.radius);
           ctx.lineTo(robot.radius, Math.random()*robot.radius);
           ctx.stroke();
           ctx.restore();
        }

        // Draw rock texture if invulnerable
        if (robot.isInvulnerable) {
          ctx.strokeStyle = '#57534e';
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.moveTo(-robot.radius * 0.5, -robot.radius * 0.5);
          ctx.lineTo(robot.radius * 0.2, -robot.radius * 0.8);
          ctx.moveTo(robot.radius * 0.3, robot.radius * 0.4);
          ctx.lineTo(-robot.radius * 0.6, robot.radius * 0.2);
          ctx.stroke();
        }

        // ── Efectos visuales de habilidades activas ──────────────────────────

        ctx.restore();

        // Phase Barrier: hexágono protector índigo
        if ((robot as any).phaseShieldActive) {
          drawActiveShieldSurface(
            ctx,
            robot,
            'phase',
            (robot as any).phaseShieldHp || 0,
            100,
            '#818cf8',
            '#c4b5fd',
            1.88,
            Date.now(),
          );
        }

        if ((robot as any).nanoShieldActive) {
          drawActiveShieldSurface(
            ctx,
            robot,
            'nano',
            (robot as any).nanoShieldHp || 0,
            Math.max(1, (robot as any).nanoShieldMaxHp || 20),
            '#2dd4bf',
            '#ccfbf1',
            1.48,
            Date.now(),
          );
        }

        // Thermal Camo: transparencia + distorsión
        if ((robot as any).thermalCamoTimer > 0) {
          const camoAlpha = 0.15 + Math.sin(Date.now() / 100) * 0.05;
          ctx.globalAlpha = camoAlpha;
          // Redraw chassis con alpha bajo (ya está dibujado, solo añadir shimmer)
          ctx.beginPath();
          ctx.arc(0, 0, robot.radius * 1.3, 0, Math.PI * 2);
          ctx.strokeStyle = 'rgba(71, 85, 105, 0.5)';
          ctx.lineWidth = 1;
          ctx.stroke();
          ctx.globalAlpha = 1;
        }

        // Kinetic Overload: aura naranja pulsante
        if ((robot as any).kineticOverloadTimer > 0) {
          const pulse = 0.5 + Math.sin(Date.now() / 80) * 0.3;
          ctx.beginPath();
          ctx.arc(0, 0, robot.radius * (1.4 + pulse * 0.3), 0, Math.PI * 2);
          ctx.strokeStyle = `rgba(245, 158, 11, ${pulse * 0.7})`;
          ctx.lineWidth = 2;
          ctx.shadowBlur = 12;
          ctx.shadowColor = '#f59e0b';
          ctx.stroke();
          ctx.shadowBlur = 0;
        }

        // Adaptive Fury: llamas rojas
        if ((robot as any).furyTimer > 0) {
          ctx.beginPath();
          ctx.arc(0, 0, robot.radius * 1.5, 0, Math.PI * 2);
          ctx.strokeStyle = `rgba(249, 115, 22, ${0.3 + Math.sin(Date.now() / 60) * 0.2})`;
          ctx.lineWidth = 3;
          ctx.shadowBlur = 15;
          ctx.shadowColor = '#f97316';
          ctx.stroke();
          ctx.shadowBlur = 0;
        }

        // Slow Field: anillo cian alrededor del lanzador
        if ((robot as any).slowFieldActive) {
          ctx.beginPath();
          ctx.arc(0, 0, 200 / (robot.isBoss ? 2.5 : 1), 0, Math.PI * 2);
          ctx.strokeStyle = `rgba(14, 165, 233, ${0.1 + Math.sin(Date.now() / 200) * 0.05})`;
          ctx.lineWidth = 1;
          ctx.setLineDash([4, 8]);
          ctx.stroke();
          ctx.setLineDash([]);
        }

        // Gravity Well: espiral de atracción
        if ((robot as any).gravityWellActive) {
          ctx.save();
          ctx.rotate(Date.now() / 300);
          for (let i = 0; i < 3; i++) {
            const a = (i / 3) * Math.PI * 2;
            ctx.beginPath();
            ctx.arc(Math.cos(a) * robot.radius * 2, Math.sin(a) * robot.radius * 2, 3, 0, Math.PI * 2);
            ctx.fillStyle = '#a855f7';
            ctx.fill();
          }
          ctx.restore();
        }

        // Stasis Shield: hexágono cian
        if ((robot as any).stasisShieldActive) {
          drawActiveShieldSurface(
            ctx,
            robot,
            'stasis',
            (robot as any).stasisShieldHp || 0,
            Math.max(60, (robot as any).stasisShieldSource === 'stress' ? 70 : 60),
            '#22d3ee',
            '#a5f3fc',
            1.72,
            Date.now(),
          );
        }

        // Overclock: chispas eléctricas violetas
        if ((robot as any).overclockTimer > 0) {
          const pulse = 0.4 + Math.sin(Date.now() / 60) * 0.3;
          ctx.beginPath();
          ctx.arc(0, 0, robot.radius * (1.3 + pulse * 0.2), 0, Math.PI * 2);
          ctx.strokeStyle = `rgba(139, 92, 246, ${pulse * 0.8})`;
          ctx.lineWidth = 2;
          ctx.shadowBlur = 10;
          ctx.shadowColor = '#8b5cf6';
          ctx.stroke();
          ctx.shadowBlur = 0;
        }

        // Nano Repair: cúpula rosa de curación
        if ((robot as any).nanoRepairTimer > 0) {
          ctx.beginPath();
          ctx.arc(0, 0, 150 / (robot.isBoss ? 2.5 : 1), 0, Math.PI * 2);
          ctx.strokeStyle = `rgba(236, 72, 153, ${0.08 + Math.sin(Date.now() / 150) * 0.04})`;
          ctx.lineWidth = 1;
          ctx.setLineDash([3, 6]);
          ctx.stroke();
          ctx.setLineDash([]);
        }

        drawAreaControlSurface(ctx, robot, Date.now());
        drawControlAffectedSurface(ctx, robot, Date.now());
        drawOffenseImpactSurface(ctx, robot, Date.now());
        drawMobilityPulseSurface(ctx, robot, Date.now());
        drawRepairPulseSurface(ctx, robot, Date.now());

        ctx.restore(); // Restores from the bobOffset save

        if (!fractalBodyPlan.hideLegacyChassis) {
          // 3. Draw Weapon (Top Layer) - Integrated into body better
          ctx.fillStyle = isFlashing ? '#ffffff' : '#d1d5db';
          if (stressLevel > 0.5 && stressDoctrine === 'damage') ctx.fillStyle = '#f97316';
          
          if (robot.weaponType === 'blaster') {
            ctx.fillRect(robot.radius * 0.8, -3, 8, 2);
            ctx.fillRect(robot.radius * 0.8, 1, 8, 2);
          } else if (robot.weaponType === 'plasma') {
            // Short wide nozzle
            ctx.fillRect(robot.radius * 0.5, -4, 6, 8);
            ctx.fillStyle = '#3B82F6';
            ctx.fillRect(robot.radius * 0.5 + 2, -2, 6, 4);
          } else if (robot.weaponType === 'gauss') {
            // Long sniper barrel
            ctx.fillRect(robot.radius * 0.4, -1.5, 20, 3);
          } else {
            ctx.fillRect(robot.radius * 0.5, -2, 10, 4);
          }
        }

        ctx.shadowBlur = 0;
        ctx.restore(); // Restores from the robot translate/rotate save at 1486

        // Draw selection name/label above the robot
        if (robot.team === 'player' || isSelected) {
           ctx.save();
           
           let prefixes = [];
           if (getStressLevel(robot) > 0.45) prefixes.push('OVR');
           if ((robot.evasion && robot.evasion >= 1.0) || (robot.aggressiveness && robot.aggressiveness >= 1.0)) prefixes.push('VET');
           
           const prefixStr = prefixes.length > 0 ? `[${prefixes.join('|')}] ` : '';
           const nameText = prefixStr + robot.name.toUpperCase();
           
           ctx.font = `bold ${isSelected ? '11px' : '9px'} font-mono`;
           const textWidth = ctx.measureText(nameText).width;
           
           // Background for name
           ctx.fillStyle = 'rgba(0,0,0,0.6)';
           ctx.fillRect(robot.x - textWidth/2 - 4, robot.y - robot.radius - 40, textWidth + 8, 14);
           
           ctx.textAlign = 'center';
           ctx.fillStyle = isSelected ? '#facc15' : 'rgba(255,255,255,0.9)';
           if (prefixes.includes('OVR')) ctx.fillStyle = getStressColor(getStressDoctrine(robot));
           if (prefixes.includes('VET')) ctx.fillStyle = '#fde047'; // yellow-300
           
           ctx.fillText(nameText, robot.x, robot.y - robot.radius - 29);
           ctx.restore();
        }

        // Health bar (Floating above robot)
        const hpPercent = Math.max(0, robot.currentHealth / getEffectiveHealthMax(robot));
        const barWidth = robot.team === 'player' ? 50 : 40;
        const barHeight = robot.team === 'player' ? 5 : 4;
        
        ctx.fillStyle = 'rgba(239, 68, 68, 0.3)'; // Dark red background
        ctx.fillRect(robot.x - barWidth/2, robot.y - robot.radius - 20, barWidth, barHeight);
        
        ctx.fillStyle = robot.team === 'player' ? '#22d3ee' : '#ef4444'; // Cyan for player, Red for enemy
        ctx.fillRect(robot.x - barWidth/2, robot.y - robot.radius - 20, barWidth * hpPercent, barHeight);

        // Tactical Line for selected unit
        if (isSelected && robot.currentTargetId) {
          const target = activeUnits.find(u => u.id === robot.currentTargetId && u.currentHealth > 0);
          if (target) {
            ctx.save();
            ctx.beginPath();
            ctx.moveTo(robot.x, robot.y);
            ctx.lineTo(target.x, target.y);
            ctx.strokeStyle = 'rgba(250, 204, 21, 0.3)';
            ctx.lineWidth = 1;
            ctx.setLineDash([5, 5]);
            ctx.stroke();
            
            // Draw a small "Target" label at the target
            ctx.font = 'bold 8px font-mono';
            ctx.fillStyle = '#facc15';
            ctx.fillText('TARGET ACQUIRED', target.x, target.y - target.radius - 10);
            ctx.restore();
          }
        }

        // Selection Pulse/Ping -> Biological Expansion
        if (isSelected) {
          const pulse = (Date.now() % 1500) / 1500;
          ctx.beginPath();
          const pRadius = robot.radius * (1.5 + pulse * 2);
          for(let i=0; i<8; i++) {
             const angle = (i/8) * Math.PI * 2;
             const px = robot.x + Math.cos(angle) * (pRadius + Math.sin(pulse*10 + i)*2);
             const py = robot.y + Math.sin(angle) * (pRadius + Math.cos(pulse*10 + i)*2);
             if(i===0) ctx.moveTo(px, py);
             else ctx.lineTo(px, py);
          }
          ctx.closePath();
          ctx.strokeStyle = `rgba(250, 204, 21, ${(1 - pulse) * 0.4})`;
          ctx.lineWidth = 1;
          ctx.stroke();
        }

        // OVR bar (Only for players)
        if (robot.team === 'player') {
          const ovrCap = Math.max(100, robot.maxEnergy || 100);
          const ovrPercent = Math.max(0, Math.min(1, (robot.overload || 0) / ovrCap));
          ctx.fillStyle = 'rgba(168, 85, 247, 0.3)'; // Purple background
          ctx.fillRect(robot.x - barWidth/2, robot.y - robot.radius - 14, barWidth, 3);
          ctx.fillStyle = '#a855f7'; // Purple foreground
          ctx.fillRect(robot.x - barWidth/2, robot.y - robot.radius - 14, barWidth * ovrPercent, 3);
        }
      });

      // Draw Floating Texts
      floatingTextsRef.current.forEach(ft => {
        ctx.save();
        ctx.globalAlpha = ft.life;
        ctx.fillStyle = ft.color;
        ctx.font = `bold ${ft.fontSize ?? 12}px monospace`;
        ctx.textAlign = 'center';
        ctx.shadowColor = '#000';
        ctx.shadowBlur = 4;
        ctx.fillText(ft.text, ft.x, ft.y);
        ctx.restore();
      });

      ctx.restore(); // Restore from focus camera + screen shake

      // Draw Global Red Flash Overlay
      if (globalRedFlash > 0) {
        ctx.fillStyle = `rgba(239, 68, 68, ${(globalRedFlash / 20).toFixed(2)})`;
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        globalRedFlash--;
      }

      // 4. Update Game State / Wave
      const aliveUnits = activeUnits.filter(u => u.state === 'ACTIVE' || u.state === 'RESPAWNING');
      const aliveTeams = new Set(aliveUnits.map(u => u.team));
      
      // Check Game Over (Multiplayer only)
      if (isMultiplayer && aliveTeams.size <= 1) {
        isGameOverRef.current = true;
        const winningTeam = aliveTeams.size === 1 ? Array.from(aliveTeams)[0] : 'None';
        const winnerName = aliveUnits.length > 0 ? aliveUnits[0].name : 'Empate';
        onGameOverRef.current(winnerName, (winningTeam as string) || 'None', activeUnits.map(u => ({ ...u })));
        return;
      }

      // Check for player death
      const playersAlive = activeUnits.filter(u => u.team === 'player' && u.currentHealth > 0).length;
      if (playersAlive === 0 && waveManagerRef.current.isWaveActive) {
          waveManagerRef.current.destroy();
          isGameOverRef.current = true;
          onGameOverRef.current('La Colmena', 'enemy', activeUnits.map(u => ({ ...u })));
          return;
      }

      // Throttle React state updates
      const currentNow = Date.now();
      if (currentNow - lastUpdateRef.current > 100) {
        onStatsUpdateRef.current(activeUnits.map(u => ({ ...u })));
        lastUpdateRef.current = currentNow;
      }
      } catch (error) {
        recoverArenaLoop(error);
        resetCanvasState(ctx);
      } finally {
        if (!isGameOverRef.current) {
          requestRef.current = requestAnimationFrame(gameLoop);
        }
      }
    };

    requestRef.current = requestAnimationFrame(gameLoop);

    const handleAudioInit = () => {
      AudioEcology.init();
      AudioEcology.resume();
    };
    window.addEventListener('pointerdown', handleAudioInit, { once: true });
    window.addEventListener('keydown', handleAudioInit, { once: true });

    // Audio Ecology continuous update (throttled)
    const audioInterval = setInterval(() => {
       AudioEcology.updateEcology(activeUnitsRef.current);
    }, 100);

    return () => {
      waveManagerRef.current.destroy();
      window.removeEventListener('resize', resizeCanvas);
      window.removeEventListener('trigger-dash', handleTriggerDash);
      window.removeEventListener('trigger-ability', handleTriggerAbility);
      window.removeEventListener('trigger-role-test', handleTriggerRoleTest);
      window.removeEventListener('pointerdown', handleAudioInit);
      window.removeEventListener('keydown', handleAudioInit);
      if (requestRef.current) cancelAnimationFrame(requestRef.current);
      if (socket) socket.disconnect();
      clearInterval(audioInterval);
    };
  }, [isMultiplayer, roomId]);

  return (
    <div className="relative w-full h-full">
      <div className="relative w-full h-full bg-black overflow-hidden">
        {/* Robot Status Bar */}
        <div className="absolute top-20 right-6 z-20 flex flex-col gap-2 pointer-events-auto">
          {activeUnitsRef.current.filter(u => u.team !== 'enemy').map((robot) => (
            <div 
              key={`status-bar-${robot.id}`}
              onClick={() => {
                toggleFocusedUnit(robot.id);
              }}
              className={`px-3 py-1.5 rounded-sm border text-[9px] font-mono transition-all backdrop-blur-md cursor-pointer hover:bg-white/10 flex flex-col gap-1 ${
                focusedUnitId === robot.id
                  ? 'border-amber-300/70 bg-amber-400/15 text-amber-100 shadow-[0_0_18px_rgba(251,191,36,0.22)]'
                  : selectedRobotId === robot.id ? 'border-cyan-500/50 bg-cyan-900/20 text-cyan-300' : 'border-slate-700 bg-slate-900/60 text-slate-400'
              }`}
            >
              <div className="flex justify-between items-center gap-4">
                <span className="font-black tracking-widest uppercase">{robot.name}</span>
                <span className={robot.state === 'ACTIVE' ? 'text-cyan-500' : 'text-amber-500 animate-pulse'}>
                  {robot.state === 'ACTIVE' ? 'OP' : `RST(${Math.ceil(robot.respawnTimer || 0)}s)`}
                </span>
              </div>
              {/* Stress overload signal */}
              <div className="h-0.5 w-full bg-slate-800 overflow-hidden relative">
                 {getStressLevel(robot) > 0.45 && (
                   <div className="absolute inset-0 bg-cyan-400/25 animate-pulse" />
                 )}
                 <div className="h-full bg-cyan-500/50" style={{ width: `${Math.max(0, robot.currentHealth / robot.health) * 100}%` }} />
              </div>
            </div>
          ))}
        </div>

        <canvas
          ref={canvasRef}
          onClick={(e) => {
            const canvas = canvasRef.current;
            if (!canvas) return;
            const rect = canvas.getBoundingClientRect();
            const screenPoint = {
              x: (e.clientX - rect.left) * (canvas.width / Math.max(1, rect.width)),
              y: (e.clientY - rect.top) * (canvas.height / Math.max(1, rect.height)),
            };
            const worldPoint = screenToWorldPoint({
              screen: screenPoint,
              viewport: { width: canvas.width, height: canvas.height },
              camera: focusCameraRef.current.zoom > 0
                && focusCameraRef.current.x > 0
                && focusCameraRef.current.y > 0
                ? focusCameraRef.current
                : createDefaultFocusCamera({ width: canvas.width, height: canvas.height }),
            });
            
            const clickedUnit = findFocusableUnitAt({
              point: worldPoint,
              units: activeUnitsRef.current,
            });

            if (clickedUnit) {
              toggleFocusedUnit(clickedUnit.id);
            } else {
              focusedUnitIdRef.current = null;
              setFocusedUnitId(null);
              onSelectRobot(null);
            }
          }}
          className="block w-full h-full cursor-crosshair"
        />
      </div>

      {/* Botón de audio */}
      <div className="absolute top-4 right-4 z-30 pointer-events-auto">
        <button
          onClick={() => {
            AudioEcology.init();
            AudioEcology.resume();
            setIsAudioMuted(AudioEcology.toggleMute());
          }}
          className={`flex items-center justify-center w-8 h-8 rounded-sm font-bold transition-all border ${
            isAudioMuted
              ? 'bg-black/80 border-red-900/50 text-red-500 hover:bg-slate-900'
              : 'bg-black/80 border-cyan-900/50 text-cyan-500 hover:bg-slate-900'
          }`}
          title={isAudioMuted ? 'Audio Off' : 'Audio On'}
        >
          {isAudioMuted ? '🔇' : '🔊'}
        </button>
      </div>
    </div>
  );
});

export default Arena;
