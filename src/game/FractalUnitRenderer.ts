import type {
  ProceduralBodyState,
  ProceduralProfileId,
  RobotConfig,
  RobotState,
} from '../types';
import type {
  FractalBodyModuleKind,
  FractalBodyRenderBudget,
  FractalBodyVisualPlan,
} from './FractalBodyModules';
import {
  buildFractalHaloSegments,
  buildMerkabaTriangles,
  buildTriPlate,
  type FractalPoint,
} from './FractalSilhouetteGeometry';
import { getProfileGeometryGrammar } from './FractalSilhouetteGeometry';
import { getProceduralBodySpec } from './ProceduralBody';

export interface FractalRenderPose {
  x: number;
  y: number;
  angle: number;
  speed?: number;
  isDashing?: boolean;
  proceduralBody?: ProceduralBodyState;
  activeEvent?: string | null;
  eventTimer?: number;
}

function finiteOr(value: number | undefined, fallback: number): number {
  return Number.isFinite(value) ? value as number : fallback;
}

export function createFractalRenderRobot(config: RobotConfig, pose: FractalRenderPose): RobotState {
  const health = Math.max(1, finiteOr(config.health, 100));
  return {
    ...config,
    x: finiteOr(pose.x, 0),
    y: finiteOr(pose.y, 0),
    angle: finiteOr(pose.angle, 0),
    currentHealth: health,
    currentCooldown: 0,
    proceduralBody: pose.proceduralBody,
    state: 'ACTIVE',
    team: config.team || 'player',
    behaviors: config.behaviors || [],
    organs: config.organs || [],
    energy: health,
    maxEnergy: health,
    resonanceLevel: 0,
    isDashing: pose.isDashing || false,
    damageFlashTimer: pose.activeEvent === 'impact' ? Math.max(0, pose.eventTimer || 0) : 0,
    recentActions: [],
    currentActionWindow: 0,
    lastKillsInWindow: 0,
    lastDamageDealtInWindow: 0,
    lastDamageTakenInWindow: 0,
    lastKnockbackDealtInWindow: 0,
  };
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

function getTriPlateAspect(profile: ProceduralProfileId): number {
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

export function drawFractalUnitBody(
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
      drawFractalPolygon(
        ctx,
        buildTriPlate({
          x: segment.x,
          y: segment.y,
          radius: segmentRadius,
          angle: segmentAngle,
          aspect: getTriPlateAspect(body.profile),
        }),
        color,
        accent,
        body.profile === 'rigid_tank' ? 1.6 : 1.1,
      );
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
