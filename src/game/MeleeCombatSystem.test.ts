import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type { Particle, RobotState } from '../types';
import {
  getActiveMeleeBurstTargetId,
  hasMeleeStrikeCapability,
  hasActiveMeleeBurst,
  resolveMeleeStrikeProfile,
  usesMeleeAsPrimaryWeapon,
  tickMeleeBurstDamage,
  tickMeleeStrikeCooldown,
  tryApplyMeleeStrike,
} from './MeleeCombatSystem';

function makeRobot(overrides: Partial<RobotState> = {}): RobotState {
  return {
    id: 'unit-melee',
    name: 'Unidad Melee',
    classId: 'stalker',
    x: 100,
    y: 100,
    angle: 0,
    radius: 8,
    team: 'player',
    state: 'ACTIVE',
    health: 100,
    currentHealth: 100,
    speed: 1,
    damage: 24,
    cooldown: 60,
    currentCooldown: 0,
    color: '#f43f5e',
    aggressiveness: 0.6,
    evasion: 0.35,
    parts: { weapon: 'part_assassin_blade' },
    weaponFrame: {
      frameId: 'frame_plasma_edge',
      tarjetSlots: 2,
      installedTarjets: ['tarjet_edge_protocol', 'tarjet_kinetic_payload'],
    },
    weaponTarjets: ['tarjet_edge_protocol', 'tarjet_kinetic_payload'],
    behaviors: [],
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
    ...overrides,
  } as unknown as RobotState;
}

describe('MeleeCombatSystem', () => {
  it('detects melee capability from edge tarjets and blade frames', () => {
    assert.equal(hasMeleeStrikeCapability(makeRobot()), true);
    assert.equal(hasMeleeStrikeCapability(makeRobot({
      parts: { weapon: 'part_blaster' },
      weaponFrame: {
        frameId: 'frame_blaster_rapid',
        tarjetSlots: 2,
        installedTarjets: ['tarjet_stream_driver', 'tarjet_kinetic_payload'],
      },
      weaponTarjets: ['tarjet_stream_driver', 'tarjet_kinetic_payload'],
      behaviors: [],
    })), false);
  });

  it('treats blade frames as primary melee weapons that should not fire normal projectiles', () => {
    assert.equal(usesMeleeAsPrimaryWeapon(makeRobot()), true);
    assert.equal(usesMeleeAsPrimaryWeapon(makeRobot({
      parts: { weapon: 'part_blaster' },
      weaponFrame: {
        frameId: 'frame_blaster_rapid',
        tarjetSlots: 2,
        installedTarjets: ['tarjet_edge_protocol', 'tarjet_kinetic_payload'],
      },
      weaponTarjets: ['tarjet_edge_protocol', 'tarjet_kinetic_payload'],
    })), true);
    assert.equal(usesMeleeAsPrimaryWeapon(makeRobot({
      parts: { weapon: 'part_blaster' },
      weaponFrame: {
        frameId: 'frame_blaster_rapid',
        tarjetSlots: 2,
        installedTarjets: ['tarjet_stream_driver', 'tarjet_kinetic_payload'],
      },
      weaponTarjets: ['tarjet_stream_driver', 'tarjet_kinetic_payload'],
    })), false);
  });

  it('resolves melee as a short burst with a lower cooldown than ranged weapons', () => {
    const profile = resolveMeleeStrikeProfile(makeRobot({ cooldown: 60 }));

    assert.ok(profile);
    assert.equal(profile.slashCount, 3);
    assert.ok(profile.cooldownFrames < 24);
  });

  it('starts a melee burst without hidden instant damage and applies each cut visibly', () => {
    const attacker = makeRobot();
    const target = makeRobot({
      id: 'enemy-melee',
      team: 'enemy',
      x: 142,
      y: 100,
      currentHealth: 80,
      health: 80,
      parts: { weapon: 'part_blaster' },
      weaponTarjets: [],
    });
    const particles: Particle[] = [];

    const result = tryApplyMeleeStrike({
      attacker,
      target,
      particles,
      baseDamage: attacker.damage,
      now: 1000,
    });

    assert.equal(result.struck, true);
    assert.equal(result.cutCount, 3);
    assert.equal(result.damage, 0);
    assert.equal(target.currentHealth, 80);
    assert.equal(getActiveMeleeBurstTargetId(attacker), 'enemy-melee');
    assert.equal(hasActiveMeleeBurst(attacker), true);
    assert.ok((attacker as any).__meleeStrikeCooldown > 0);
    assert.equal(particles.filter(particle => particle.kind === 'beam').length, 0);

    let totalDamage = 0;
    for (let frame = 0; frame < 30 && hasActiveMeleeBurst(attacker); frame += 1) {
      const tick = tickMeleeBurstDamage({
        attacker,
        target,
        particles,
        now: 1001 + frame,
      });

      if (tick.struck) {
        assert.equal(tick.cutCount, 1);
        assert.ok(tick.damage > 0);
        totalDamage = Number((totalDamage + tick.damage).toFixed(2));
      }
    }

    assert.equal(hasActiveMeleeBurst(attacker), false);
    assert.ok(totalDamage > 0);
    assert.ok(totalDamage <= attacker.damage * 1.1);
    assert.equal(target.currentHealth, Number((80 - totalDamage).toFixed(2)));
    assert.equal(target.damageFlashTimer, 18);
    assert.equal(target.lastDamageTakenInWindow, totalDamage);
    assert.equal(attacker.lastDamageDealtInWindow, totalDamage);
    assert.ok(particles.filter(particle => particle.kind === 'beam').length >= result.cutCount);
  });

  it('does not draw a melee cut when no damage is applied', () => {
    const attacker = makeRobot();
    const target = makeRobot({
      id: 'enemy-far',
      team: 'enemy',
      x: 400,
      y: 100,
      currentHealth: 80,
      health: 80,
    });
    const particles: Particle[] = [];

    const result = tryApplyMeleeStrike({
      attacker,
      target,
      particles,
      baseDamage: attacker.damage,
      now: 1000,
    });

    assert.equal(result.struck, false);
    assert.equal(target.currentHealth, 80);
    assert.equal(particles.length, 0);
  });

  it('uses cooldown to prevent infinite melee damage every frame', () => {
    const attacker = makeRobot();
    const target = makeRobot({
      id: 'enemy-melee',
      team: 'enemy',
      x: 142,
      y: 100,
      currentHealth: 80,
      health: 80,
    });

    const first = tryApplyMeleeStrike({
      attacker,
      target,
      particles: [],
      baseDamage: attacker.damage,
    });
    const second = tryApplyMeleeStrike({
      attacker,
      target,
      particles: [],
      baseDamage: attacker.damage,
    });

    assert.equal(first.struck, true);
    assert.equal(second.struck, false);
    assert.equal(second.reason, 'cooldown');

    for (let frame = 0; frame < 30 && hasActiveMeleeBurst(attacker); frame += 1) {
      tickMeleeBurstDamage({
        attacker,
        target,
        particles: [],
        now: 1000 + frame,
      });
    }

    tickMeleeStrikeCooldown(attacker, 999);
    const third = tryApplyMeleeStrike({
      attacker,
      target,
      particles: [],
      baseDamage: attacker.damage,
    });
    assert.equal(third.struck, true);
  });
});
