import type {
  ProceduralBodyState,
  ProceduralNode,
  ProceduralProfileId,
  RobotConfig,
  RobotState,
} from '../types';

export interface ProceduralBodySpec {
  profile: ProceduralProfileId;
  segmentCount: number;
  spacing: number;
  damping: number;
  stiffness: number;
  radiusScale: number;
  tailTaper: number;
  hoverAmplitude: number;
  orbitCount: number;
  jitter: number;
  widthScale: number;
  visualTags: string[];
}

const BODY_SPECS: Record<ProceduralProfileId, ProceduralBodySpec> = {
  rigid_tank: {
    profile: 'rigid_tank',
    segmentCount: 3,
    spacing: 11,
    damping: 0.62,
    stiffness: 0.86,
    radiusScale: 1.04,
    tailTaper: 0.14,
    hoverAmplitude: 0,
    orbitCount: 0,
    jitter: 0.08,
    widthScale: 1.2,
    visualTags: ['heavy', 'plate'],
  },
  agile_serpent: {
    profile: 'agile_serpent',
    segmentCount: 6,
    spacing: 10,
    damping: 0.78,
    stiffness: 0.72,
    radiusScale: 0.88,
    tailTaper: 0.11,
    hoverAmplitude: 0,
    orbitCount: 0,
    jitter: 0.12,
    widthScale: 0.86,
    visualTags: ['serpent', 'elastic'],
  },
  hover_medic: {
    profile: 'hover_medic',
    segmentCount: 4,
    spacing: 9,
    damping: 0.7,
    stiffness: 0.62,
    radiusScale: 0.74,
    tailTaper: 0.08,
    hoverAmplitude: 4.5,
    orbitCount: 0,
    jitter: 0.04,
    widthScale: 0.72,
    visualTags: ['hover', 'repair'],
  },
  swarm_overlord: {
    profile: 'swarm_overlord',
    segmentCount: 4,
    spacing: 12,
    damping: 0.68,
    stiffness: 0.64,
    radiusScale: 0.9,
    tailTaper: 0.1,
    hoverAmplitude: 2.5,
    orbitCount: 3,
    jitter: 0.09,
    widthScale: 0.95,
    visualTags: ['swarm', 'orbit'],
  },
  sniper_stabilizer: {
    profile: 'sniper_stabilizer',
    segmentCount: 5,
    spacing: 13,
    damping: 0.54,
    stiffness: 0.9,
    radiusScale: 0.58,
    tailTaper: 0.06,
    hoverAmplitude: 0,
    orbitCount: 0,
    jitter: 0.02,
    widthScale: 0.52,
    visualTags: ['stabilizer', 'precision', 'rail'],
  },
  control_antenna: {
    profile: 'control_antenna',
    segmentCount: 4,
    spacing: 10,
    damping: 0.66,
    stiffness: 0.68,
    radiusScale: 0.78,
    tailTaper: 0.08,
    hoverAmplitude: 1.5,
    orbitCount: 4,
    jitter: 0.05,
    widthScale: 0.76,
    visualTags: ['radar', 'antenna', 'sensor'],
  },
};

export function getProceduralBodySpec(profile: ProceduralProfileId): ProceduralBodySpec {
  return BODY_SPECS[profile];
}

export function resolveProceduralProfile(
  robot: Pick<RobotConfig, 'classId' | 'chassisType' | 'proceduralProfile' | 'robotAbilities' | 'weaponType'>,
): ProceduralProfileId {
  if (robot.proceduralProfile) return robot.proceduralProfile;

  const classId = (robot.classId || '').toLowerCase();
  const abilities = robot.robotAbilities || [];

  if (classId.includes('tank') || robot.chassisType === 'heavy') return 'rigid_tank';
  if (classId.includes('medic') || classId.includes('rescue') || classId.includes('support')) return 'hover_medic';
  if (classId.includes('sniper') || classId.includes('franco') || robot.weaponType === 'gauss') return 'sniper_stabilizer';
  if (
    classId.includes('control') ||
    classId.includes('controller') ||
    abilities.some(id => id.includes('gravity') || id.includes('emp') || id.includes('slow') || id.includes('field'))
  ) {
    return 'control_antenna';
  }
  if (
    classId.includes('summoner') ||
    classId.includes('swarm') ||
    classId.includes('hive') ||
    abilities.some(id => id.includes('spawn') || id.includes('hive') || id.includes('progeny'))
  ) {
    return 'swarm_overlord';
  }

  return 'agile_serpent';
}

function getRoot(robot: Pick<RobotState, 'x' | 'y' | 'angle'>, hoverOffset = 0) {
  return {
    x: Number.isFinite(robot.x) ? robot.x : 0,
    y: (Number.isFinite(robot.y) ? robot.y : 0) + hoverOffset,
    angle: Number.isFinite(robot.angle) ? robot.angle : 0,
  };
}

function createSegment(rootX: number, rootY: number, angle: number, radius: number, distance: number): ProceduralNode {
  const x = rootX - Math.cos(angle) * distance;
  const y = rootY - Math.sin(angle) * distance;
  return {
    x,
    y,
    prevX: x,
    prevY: y,
    radius,
    angle,
  };
}

export function initProceduralBody(robot: RobotState): ProceduralBodyState {
  const profile = resolveProceduralProfile(robot);
  const spec = getProceduralBodySpec(profile);
  const root = getRoot(robot);
  const baseRadius = Math.max(3, robot.radius * spec.radiusScale);
  const segments = Array.from({ length: spec.segmentCount }, (_, index) =>
    createSegment(
      root.x,
      root.y,
      root.angle,
      Math.max(2, baseRadius * (1 - spec.tailTaper * index)),
      spec.spacing * index,
    ),
  );

  return {
    profile,
    segments,
    orbitingNodes: spec.orbitCount > 0
      ? Array.from({ length: spec.orbitCount }, (_, index) => ({
          angle: (index / spec.orbitCount) * Math.PI * 2,
          radius: robot.radius * (1.75 + index * 0.18),
          speed: 0.018 + index * 0.004,
          size: Math.max(2.5, robot.radius * 0.24),
        }))
      : undefined,
    hoverOffset: 0,
    age: 0,
    lastDamageFlash: 0,
  };
}

function updateVerletSegment(segment: ProceduralNode, damping: number): void {
  const vx = (segment.x - segment.prevX) * damping;
  const vy = (segment.y - segment.prevY) * damping;
  segment.prevX = segment.x;
  segment.prevY = segment.y;
  segment.x += vx;
  segment.y += vy;
}

function enforceDistance(anchor: ProceduralNode, follower: ProceduralNode, spacing: number, stiffness: number): void {
  const dx = follower.x - anchor.x;
  const dy = follower.y - anchor.y;
  const distance = Math.max(0.0001, Math.hypot(dx, dy));
  const targetX = anchor.x + (dx / distance) * spacing;
  const targetY = anchor.y + (dy / distance) * spacing;

  follower.x += (targetX - follower.x) * stiffness;
  follower.y += (targetY - follower.y) * stiffness;
  follower.angle = Math.atan2(follower.y - anchor.y, follower.x - anchor.x);
}

export function updateProceduralBody(robot: RobotState, dt = 1): ProceduralBodyState {
  const profile = resolveProceduralProfile(robot);
  if (!robot.proceduralBody || robot.proceduralBody.profile !== profile) {
    robot.proceduralBody = initProceduralBody(robot);
  }

  const body = robot.proceduralBody;
  const spec = getProceduralBodySpec(body.profile);
  body.age += Math.max(0.1, Math.min(3, dt));
  body.hoverOffset = spec.hoverAmplitude > 0 ? Math.sin(body.age * 0.075) * spec.hoverAmplitude : 0;
  body.lastDamageFlash = robot.damageFlashTimer || 0;

  const root = getRoot(robot, body.hoverOffset);
  const rootSegment = body.segments[0];
  rootSegment.prevX = rootSegment.x;
  rootSegment.prevY = rootSegment.y;
  rootSegment.x = root.x;
  rootSegment.y = root.y;
  rootSegment.angle = root.angle;

  const damagePulse = Math.min(1, (robot.damageFlashTimer || 0) / 20);
  for (let i = 1; i < body.segments.length; i += 1) {
    updateVerletSegment(body.segments[i], spec.damping);
    if (damagePulse > 0) {
      const wobble = Math.sin(body.age * 0.35 + i * 1.7) * damagePulse * 1.4;
      body.segments[i].x += Math.cos(root.angle + Math.PI / 2) * wobble;
      body.segments[i].y += Math.sin(root.angle + Math.PI / 2) * wobble;
    }
  }

  const iterations = body.profile === 'rigid_tank' ? 4 : 3;
  for (let pass = 0; pass < iterations; pass += 1) {
    rootSegment.x = root.x;
    rootSegment.y = root.y;
    const passStiffness = pass === iterations - 1 ? 1 : spec.stiffness;
    for (let i = 1; i < body.segments.length; i += 1) {
      enforceDistance(body.segments[i - 1], body.segments[i], spec.spacing, passStiffness);
    }
  }

  body.orbitingNodes?.forEach(node => {
    node.angle += node.speed * dt;
    if (!Number.isFinite(node.angle)) node.angle = 0;
  });

  return body;
}
