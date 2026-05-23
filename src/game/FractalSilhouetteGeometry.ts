import type { ProceduralProfileId } from '../types';

export interface FractalPoint {
  x: number;
  y: number;
}

export interface FractalSegment {
  from: FractalPoint;
  to: FractalPoint;
}

export interface TriPlateArgs {
  x: number;
  y: number;
  radius: number;
  angle: number;
  aspect?: number;
}

export interface FractalHaloArgs {
  x: number;
  y: number;
  radius: number;
  angleStart: number;
  angleEnd: number;
  facets: number;
}

export interface GeometryGrammar {
  segmentShape: 'tri_plate' | 'tri_spine' | 'tri_merkaba' | 'tri_swarm' | 'tri_rail' | 'tri_antenna';
  ornament: 'icosa_shell' | 'fractured_spine' | 'merkaba_satellites' | 'micro_triangles' | 'stabilizer_rail' | 'faceted_radar';
  allowedPrimitives: string[];
}

const PROFILE_GRAMMAR: Record<ProceduralProfileId, GeometryGrammar> = {
  rigid_tank: {
    segmentShape: 'tri_plate',
    ornament: 'icosa_shell',
    allowedPrimitives: ['triangle', 'tri_plate', 'broken_icosa_edge'],
  },
  agile_serpent: {
    segmentShape: 'tri_spine',
    ornament: 'fractured_spine',
    allowedPrimitives: ['triangle', 'tri_spine', 'sierpinski_sliver'],
  },
  hover_medic: {
    segmentShape: 'tri_merkaba',
    ornament: 'merkaba_satellites',
    allowedPrimitives: ['triangle', 'merkaba', 'tri_satellite'],
  },
  swarm_overlord: {
    segmentShape: 'tri_swarm',
    ornament: 'micro_triangles',
    allowedPrimitives: ['triangle', 'micro_triangle', 'fractured_constellation'],
  },
  sniper_stabilizer: {
    segmentShape: 'tri_rail',
    ornament: 'stabilizer_rail',
    allowedPrimitives: ['triangle', 'tri_prism', 'tri_rail'],
  },
  control_antenna: {
    segmentShape: 'tri_antenna',
    ornament: 'faceted_radar',
    allowedPrimitives: ['triangle', 'tri_antenna', 'faceted_arc'],
  },
};

export function getProfileGeometryGrammar(profile: ProceduralProfileId): GeometryGrammar {
  return PROFILE_GRAMMAR[profile];
}

export function buildTriPlate({ x, y, radius, angle, aspect = 1 }: TriPlateArgs): FractalPoint[] {
  const forward = Math.max(1, radius * aspect);
  const side = Math.max(0.8, radius * 0.72);
  return [
    {
      x: x + Math.cos(angle) * forward,
      y: y + Math.sin(angle) * forward,
    },
    {
      x: x + Math.cos(angle + Math.PI * 0.78) * side,
      y: y + Math.sin(angle + Math.PI * 0.78) * side,
    },
    {
      x: x + Math.cos(angle - Math.PI * 0.78) * side,
      y: y + Math.sin(angle - Math.PI * 0.78) * side,
    },
  ];
}

export function buildMerkabaTriangles(args: TriPlateArgs): FractalPoint[][] {
  return [
    buildTriPlate(args),
    buildTriPlate({ ...args, angle: args.angle + Math.PI }),
  ];
}

export function buildFractalHaloSegments({
  x,
  y,
  radius,
  angleStart,
  angleEnd,
  facets,
}: FractalHaloArgs): FractalSegment[] {
  const safeFacets = Math.max(1, Math.floor(facets));
  const points = Array.from({ length: safeFacets + 1 }, (_, index) => {
    const t = index / safeFacets;
    const angle = angleStart + (angleEnd - angleStart) * t;
    return {
      x: x + Math.cos(angle) * radius,
      y: y + Math.sin(angle) * radius,
    };
  });

  return Array.from({ length: safeFacets }, (_, index) => ({
    from: points[index],
    to: points[index + 1],
  }));
}
