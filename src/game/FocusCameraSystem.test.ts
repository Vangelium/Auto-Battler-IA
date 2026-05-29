import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  findFocusableUnitAt,
  resolveNextFocusedUnitId,
  screenToWorldPoint,
  updateFocusCamera,
} from './FocusCameraSystem';

describe('FocusCameraSystem', () => {
  it('toggles focus off when the player clicks the same unit twice', () => {
    assert.equal(resolveNextFocusedUnitId(null, 'unit-a'), 'unit-a');
    assert.equal(resolveNextFocusedUnitId('unit-a', 'unit-a'), null);
    assert.equal(resolveNextFocusedUnitId('unit-a', 'unit-b'), 'unit-b');
  });

  it('smoothly zooms toward the focused unit instead of jumping instantly', () => {
    const camera = updateFocusCamera({
      camera: { x: 400, y: 300, zoom: 1 },
      viewport: { width: 800, height: 600 },
      target: { x: 600, y: 220 },
      focusZoom: 1.8,
      smoothing: 0.25,
    });

    assert.ok(camera.x > 400);
    assert.ok(camera.x < 600);
    assert.ok(camera.y < 300);
    assert.ok(camera.y > 220);
    assert.ok(camera.zoom > 1);
    assert.ok(camera.zoom < 1.8);
  });

  it('returns to the viewport center when focus is cleared', () => {
    const camera = updateFocusCamera({
      camera: { x: 620, y: 240, zoom: 1.8 },
      viewport: { width: 800, height: 600 },
      target: null,
      focusZoom: 1.8,
      smoothing: 0.5,
    });

    assert.ok(camera.x < 620);
    assert.ok(camera.x > 400);
    assert.ok(camera.y > 240);
    assert.ok(camera.y < 300);
    assert.ok(camera.zoom < 1.8);
    assert.ok(camera.zoom > 1);
  });

  it('converts a clicked screen point into world space under zoom', () => {
    const world = screenToWorldPoint({
      screen: { x: 500, y: 300 },
      viewport: { width: 800, height: 600 },
      camera: { x: 600, y: 220, zoom: 2 },
    });

    assert.equal(world.x, 650);
    assert.equal(world.y, 220);
  });

  it('finds units using world-space hit testing and ignores dead units', () => {
    const clicked = findFocusableUnitAt({
      point: { x: 122, y: 102 },
      units: [
        { id: 'dead', x: 120, y: 100, radius: 14, currentHealth: 0 },
        { id: 'alive', x: 125, y: 100, radius: 10, currentHealth: 40 },
      ],
    });

    assert.equal(clicked?.id, 'alive');
  });
});
