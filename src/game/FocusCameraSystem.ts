export interface FocusCameraState {
  x: number;
  y: number;
  zoom: number;
}

export interface ViewportSize {
  width: number;
  height: number;
}

export interface Point2D {
  x: number;
  y: number;
}

export interface FocusableUnit {
  id: string;
  x: number;
  y: number;
  radius?: number;
  currentHealth?: number;
}

export interface UpdateFocusCameraInput {
  camera: FocusCameraState;
  viewport: ViewportSize;
  target: Point2D | null;
  focusZoom?: number;
  normalZoom?: number;
  smoothing?: number;
}

export interface ScreenToWorldInput {
  screen: Point2D;
  viewport: ViewportSize;
  camera: FocusCameraState;
}

export interface FindFocusableUnitInput<T extends FocusableUnit> {
  point: Point2D;
  units: T[];
  hitScale?: number;
}

function finiteOr(value: number | undefined, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

function lerp(from: number, to: number, t: number): number {
  return from + (to - from) * t;
}

export function createDefaultFocusCamera(viewport: ViewportSize): FocusCameraState {
  return {
    x: finiteOr(viewport.width, 0) / 2,
    y: finiteOr(viewport.height, 0) / 2,
    zoom: 1,
  };
}

export function resolveNextFocusedUnitId(currentFocusedId: string | null, clickedUnitId: string | null): string | null {
  if (!clickedUnitId) return null;
  return currentFocusedId === clickedUnitId ? null : clickedUnitId;
}

export function updateFocusCamera({
  camera,
  viewport,
  target,
  focusZoom = 1.82,
  normalZoom = 1,
  smoothing = 0.1,
}: UpdateFocusCameraInput): FocusCameraState {
  const t = clamp(smoothing, 0, 1);
  const fallback = createDefaultFocusCamera(viewport);
  const targetX = target ? finiteOr(target.x, fallback.x) : fallback.x;
  const targetY = target ? finiteOr(target.y, fallback.y) : fallback.y;
  const targetZoom = target ? clamp(focusZoom, 1, 2.4) : clamp(normalZoom, 0.5, 1.4);

  return {
    x: lerp(finiteOr(camera.x, fallback.x), targetX, t),
    y: lerp(finiteOr(camera.y, fallback.y), targetY, t),
    zoom: lerp(finiteOr(camera.zoom, 1), targetZoom, t),
  };
}

export function screenToWorldPoint({ screen, viewport, camera }: ScreenToWorldInput): Point2D {
  const zoom = Math.max(0.1, finiteOr(camera.zoom, 1));
  return {
    x: finiteOr(camera.x, viewport.width / 2) + (screen.x - viewport.width / 2) / zoom,
    y: finiteOr(camera.y, viewport.height / 2) + (screen.y - viewport.height / 2) / zoom,
  };
}

export function findFocusableUnitAt<T extends FocusableUnit>({
  point,
  units,
  hitScale = 2,
}: FindFocusableUnitInput<T>): T | null {
  let closest: T | null = null;
  let closestDistance = Infinity;

  for (const unit of units) {
    if ((unit.currentHealth ?? 1) <= 0) continue;
    const radius = Math.max(10, finiteOr(unit.radius, 10)) * hitScale;
    const distance = Math.hypot(unit.x - point.x, unit.y - point.y);
    if (distance <= radius && distance < closestDistance) {
      closest = unit;
      closestDistance = distance;
    }
  }

  return closest;
}
