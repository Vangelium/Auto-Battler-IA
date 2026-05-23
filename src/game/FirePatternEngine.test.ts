import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type { RobotState } from '../types';
import {
  buildFirePatternShots,
  resolveFirePattern,
} from './FirePatternEngine';

function makeShooter(overrides: Partial<RobotState> = {}): RobotState {
  return {
    id: 'unit-a',
    name: 'Unidad de prueba',
    classId: 'test',
    x: 100,
    y: 100,
    angle: 0,
    radius: 10,
    team: 'player',
    state: 'ACTIVE',
    health: 100,
    currentHealth: 100,
    speed: 1,
    damage: 30,
    cooldown: 40,
    currentCooldown: 0,
    color: '#22d3ee',
    aggressiveness: 0.5,
    evasion: 0.2,
    weaponType: 'blaster',
    ...overrides,
  } as unknown as RobotState;
}

describe('FirePatternEngine', () => {
  it('keeps a unit without firePattern as one immediate shot', () => {
    const shooter = makeShooter();
    const pattern = resolveFirePattern(shooter);

    const shots = buildFirePatternShots({
      shooter,
      pattern,
      angle: 0,
      speed: 12,
      damage: 30,
      color: '#22d3ee',
      radius: 4,
      life: 100,
      pierces: 0,
    });

    assert.equal(shots.length, 1);
    assert.equal(shots[0].delayFrames, 0);
    assert.equal(shots[0].damage, 30);
    assert.equal(shots[0].x, 110);
    assert.equal(shots[0].y, 100);
  });

  it('builds a three-shot burst with cadence and preserved total damage', () => {
    const shooter = makeShooter({
      firePattern: {
        mode: 'burst',
        burstCount: 3,
        lanes: 1,
        cadenceFrames: 4,
      },
    });

    const shots = buildFirePatternShots({
      shooter,
      pattern: resolveFirePattern(shooter),
      angle: 0,
      speed: 10,
      damage: 30,
      color: '#22d3ee',
      radius: 4,
      life: 100,
      pierces: 0,
    });

    assert.equal(shots.length, 3);
    assert.deepEqual(shots.map(shot => shot.delayFrames), [0, 4, 8]);
    assert.equal(shots.reduce((total, shot) => total + shot.damage, 0), 30);
  });

  it('can infer a visible stream pattern from the equipped blaster part', () => {
    const shooter = makeShooter({
      weaponType: 'blaster',
      parts: { weapon: 'part_blaster' },
    });

    const pattern = resolveFirePattern(shooter);
    const shots = buildFirePatternShots({
      shooter,
      pattern,
      angle: 0,
      speed: 10,
      damage: 30,
      color: '#22d3ee',
      radius: 4,
      life: 100,
      pierces: 0,
    });

    assert.equal(pattern.mode, 'stream');
    assert.equal(shots.length, 6);
    assert.deepEqual(shots.map(shot => shot.delayFrames), [0, 2, 4, 11, 13, 15]);
  });

  it('groups fast stream fire into finite packets instead of a flat line', () => {
    const shooter = makeShooter({
      firePattern: {
        mode: 'stream',
        burstCount: 8,
        lanes: 1,
        cadenceFrames: 2,
        spread: 0.03,
      },
    });

    const shots = buildFirePatternShots({
      shooter,
      pattern: resolveFirePattern(shooter),
      angle: 0,
      speed: 10,
      damage: 32,
      color: '#22d3ee',
      radius: 4,
      life: 100,
      pierces: 0,
    });

    assert.equal(shots.length, 8);
    assert.deepEqual(shots.map(shot => shot.delayFrames), [0, 2, 4, 11, 13, 15, 22, 24]);
    assert.equal(shots.reduce((total, shot) => total + shot.damage, 0), 32);
  });

  it('adds deterministic muzzle drift to fast stream fire so it reads as recoil', () => {
    const shooter = makeShooter({
      firePattern: {
        mode: 'stream',
        burstCount: 6,
        lanes: 1,
        cadenceFrames: 2,
        spread: 0.025,
      },
    });

    const shots = buildFirePatternShots({
      shooter,
      pattern: resolveFirePattern(shooter),
      angle: 0,
      speed: 10,
      damage: 30,
      color: '#22d3ee',
      radius: 4,
      life: 100,
      pierces: 0,
    });

    const uniqueYOrigins = new Set(shots.map(shot => shot.y));
    assert.ok(uniqueYOrigins.size > 2);
  });

  it('builds centered parallel lanes for multi-line weapons', () => {
    const shooter = makeShooter({
      firePattern: {
        mode: 'single',
        lanes: 3,
        laneSpacing: 8,
      },
    });

    const shots = buildFirePatternShots({
      shooter,
      pattern: resolveFirePattern(shooter),
      angle: 0,
      speed: 10,
      damage: 30,
      color: '#22d3ee',
      radius: 4,
      life: 100,
      pierces: 0,
    });

    assert.equal(shots.length, 3);
    assert.deepEqual(shots.map(shot => shot.y), [92, 100, 108]);
    assert.equal(shots.reduce((total, shot) => total + shot.damage, 0), 30);
  });

  it('can combine burst cadence with three parallel lanes', () => {
    const shooter = makeShooter({
      firePattern: {
        mode: 'burst',
        burstCount: 3,
        lanes: 3,
        laneSpacing: 7,
        cadenceFrames: 3,
      },
    });

    const shots = buildFirePatternShots({
      shooter,
      pattern: resolveFirePattern(shooter),
      angle: 0,
      speed: 10,
      damage: 45,
      color: '#22d3ee',
      radius: 4,
      life: 100,
      pierces: 0,
    });

    assert.equal(shots.length, 9);
    assert.equal(shots.filter(shot => shot.delayFrames === 0).length, 3);
    assert.equal(shots.filter(shot => shot.delayFrames === 3).length, 3);
    assert.equal(shots.filter(shot => shot.delayFrames === 6).length, 3);
    assert.equal(shots.reduce((total, shot) => total + shot.damage, 0), 45);
  });
});
