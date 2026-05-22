import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type { Particle, RobotState } from '../types';
import { CombatFeedback } from './CombatFeedback';

function makeUnit(): RobotState {
  return {
    id: 'u1',
    name: 'Unidad',
    classId: 'test',
    x: 100,
    y: 120,
    vx: 0,
    vy: 0,
    angle: 0,
    radius: 18,
    health: 100,
    currentHealth: 100,
    speed: 1,
    damage: 10,
    cooldown: 30,
    currentCooldown: 0,
    color: '#22d3ee',
    aggressiveness: 0.5,
    evasion: 0.5,
    state: 'ACTIVE',
    team: 'player',
  } as unknown as RobotState;
}

describe('CombatFeedback', () => {
  it('renders ability sigils without text labels on the battlefield', () => {
    const particles: Particle[] = [];

    CombatFeedback.abilitySigil(particles, makeUnit(), 'emp_pulse');

    assert.ok(particles.some(p => p.kind === 'sigil'));
    assert.equal(particles.some(p => p.label), false);
  });

  it('turns glyph calls into visual pulses instead of readable debug text', () => {
    const particles: Particle[] = [];

    CombatFeedback.glyph(particles, makeUnit(), 'PULSO EMP', '#c4b5fd');

    assert.ok(particles.length > 0);
    assert.equal(particles.some(p => p.kind === 'glyph'), false);
    assert.equal(particles.some(p => p.label), false);
  });

  it('shows synergy as visual impact without floating text or label particles', () => {
    const particles: Particle[] = [];
    const floatingTexts: string[] = [];

    CombatFeedback.showSynergy({
      particles,
      addFloatingText: (_x, _y, text) => floatingTexts.push(text),
      feedback: {
        particleColor: '#f59e0b',
        particleCount: 4,
        particleSpeed: 2,
        glyphLabel: 'SINERGIA: CONTROL + BURST',
        glyphColor: '#fcd34d',
        floatingText: 'IMPLOSION',
        floatingColor: '#f59e0b',
        logTemplate: '[SINERGIA] {robot}',
      },
      x: 100,
      y: 120,
    });

    assert.equal(floatingTexts.length, 0);
    assert.equal(particles.some(p => p.kind === 'glyph'), false);
    assert.equal(particles.some(p => p.label), false);
  });
});
