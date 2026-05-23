import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  buildFractalHaloSegments,
  buildMerkabaTriangles,
  buildTriPlate,
  getProfileGeometryGrammar,
} from './FractalSilhouetteGeometry';

function assertFinitePoint(point: { x: number; y: number }) {
  assert.equal(Number.isFinite(point.x), true);
  assert.equal(Number.isFinite(point.y), true);
}

describe('FractalSilhouetteGeometry', () => {
  it('builds triangular plates without circular geometry', () => {
    const plate = buildTriPlate({ x: 10, y: 20, radius: 8, angle: Math.PI / 4, aspect: 1.2 });

    assert.equal(plate.length, 3);
    plate.forEach(assertFinitePoint);
  });

  it('builds a merkaba as two opposing triangles', () => {
    const merkaba = buildMerkabaTriangles({ x: 0, y: 0, radius: 12, angle: 0 });

    assert.equal(merkaba.length, 2);
    assert.equal(merkaba.every(triangle => triangle.length === 3), true);
    merkaba.flat().forEach(assertFinitePoint);
  });

  it('builds a faceted halo as line segments instead of an arc primitive', () => {
    const segments = buildFractalHaloSegments({
      x: 50,
      y: 60,
      radius: 20,
      angleStart: 0,
      angleEnd: Math.PI,
      facets: 6,
    });

    assert.equal(segments.length, 6);
    segments.forEach(segment => {
      assertFinitePoint(segment.from);
      assertFinitePoint(segment.to);
    });
  });

  it('assigns a triangular/fractal grammar to every procedural profile', () => {
    const profiles = [
      'rigid_tank',
      'agile_serpent',
      'hover_medic',
      'swarm_overlord',
      'sniper_stabilizer',
      'control_antenna',
    ] as const;

    profiles.forEach(profile => {
      const grammar = getProfileGeometryGrammar(profile);
      assert.equal(grammar.segmentShape.includes('tri'), true);
      assert.equal(grammar.allowedPrimitives.every(shape => !shape.includes('circle')), true);
    });
  });
});
