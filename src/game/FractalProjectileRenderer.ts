import type { Projectile } from '../types';
import { getProjectileVisualProfile, type ProjectileVisualProfile } from './OffensiveVisualFeedback';
import {
  buildMerkabaTriangles,
  buildTriPlate,
  type FractalPoint,
} from './FractalSilhouetteGeometry';

export interface FractalProjectileRenderModel {
  angle: number;
  profile: ProjectileVisualProfile;
}

function finiteOr(value: number, fallback: number): number {
  return Number.isFinite(value) ? value : fallback;
}

export function createFractalProjectileRenderModel(projectile: Projectile): FractalProjectileRenderModel {
  const vx = finiteOr(projectile.vx, 0);
  const vy = finiteOr(projectile.vy, 0);
  const hasVelocity = Math.abs(vx) + Math.abs(vy) > 0.0001;
  return {
    angle: hasVelocity ? Math.atan2(vy, vx) : 0,
    profile: getProjectileVisualProfile(projectile),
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

export function drawFractalProjectileVisual(ctx: CanvasRenderingContext2D, projectile: Projectile): void {
  const { angle, profile } = createFractalProjectileRenderModel(projectile);

  ctx.save();
  ctx.translate(projectile.x, projectile.y);
  ctx.rotate(angle);
  ctx.fillStyle = profile.color;
  ctx.strokeStyle = profile.accent;
  ctx.lineWidth = Math.max(0.85, profile.width * 0.18);
  ctx.shadowBlur = Math.min(profile.glow, 14);
  ctx.shadowColor = profile.color;

  if (profile.geometry === 'tri_spear' || profile.geometry === 'tri_beam') {
    drawFractalPolygon(
      ctx,
      [
        { x: profile.length * 0.55, y: 0 },
        { x: -profile.length * 0.48, y: -profile.width * 0.62 },
        { x: -profile.length * 0.22, y: 0 },
        { x: -profile.length * 0.48, y: profile.width * 0.62 },
      ],
      profile.family === 'kinetic' ? 'rgba(146, 64, 14, 0.86)' : profile.color,
      profile.accent,
      Math.max(0.9, profile.width * 0.16),
    );
  } else if (profile.geometry === 'tri_merkaba') {
    buildMerkabaTriangles({ x: 0, y: 0, radius: profile.coreRadius, angle: 0 }).forEach(triangle => {
      drawFractalPolygon(ctx, triangle, profile.color, profile.accent, 1);
    });
  } else if (profile.geometry === 'tri_cluster') {
    for (let i = 0; i < 3; i += 1) {
      const offset = (i - 1) * profile.width * 0.55;
      drawFractalPolygon(
        ctx,
        buildTriPlate({
          x: -i * profile.width * 0.35,
          y: offset,
          radius: profile.coreRadius * (0.72 - i * 0.08),
          angle: 0,
          aspect: 1.35,
        }),
        profile.color,
        profile.accent,
        1,
      );
    }
  } else {
    drawFractalPolygon(
      ctx,
      buildTriPlate({ x: 0, y: 0, radius: profile.coreRadius, angle: 0, aspect: 1.55 }),
      profile.color,
      profile.accent,
      1,
    );
  }

  ctx.restore();
}
