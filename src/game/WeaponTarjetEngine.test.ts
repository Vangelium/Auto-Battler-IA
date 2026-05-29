import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type { RobotConfig } from '../types';
import {
  composeFirePatternWithTarjets,
  cycleWeaponTarjet,
  getCompatibleTarjetsForFrame,
  getWeaponReadout,
  getWeaponFrameForPart,
  resolveWeaponFirePattern,
  resolveWeaponTarjetIds,
  installWeaponTarjet,
  getWeaponTarjetUpgradeCost,
  getWeaponTarjetUpgradeEffectLabels,
  upgradeWeaponTarjetLevel,
} from './WeaponTarjetEngine';
import { buildFirePatternShots } from './FirePatternEngine';

function makeConfig(overrides: Partial<RobotConfig> = {}): RobotConfig {
  return {
    id: 'unit-a',
    classId: 'test',
    name: 'Unidad de prueba',
    health: 100,
    speed: 1,
    damage: 30,
    cooldown: 40,
    color: '#22d3ee',
    aggressiveness: 0.5,
    evasion: 0.2,
    radius: 10,
    weaponType: 'blaster',
    parts: { weapon: 'part_blaster' },
    ...overrides,
  };
}

describe('WeaponTarjetEngine', () => {
  it('defines weapon frames with tarjet slots and default tarjets', () => {
    const frame = getWeaponFrameForPart('part_blaster');

    assert.ok(frame);
    assert.equal(frame.tarjetSlots, 2);
    assert.deepEqual(frame.defaultTarjets, ['tarjet_stream_driver', 'tarjet_kinetic_payload']);
  });

  it('limits installed tarjets to the weapon frame slot count', () => {
    const config = makeConfig({
      weaponTarjets: ['tarjet_parallel_triple', 'tarjet_burst_triplet', 'tarjet_kinetic_payload'],
    });

    assert.deepEqual(resolveWeaponTarjetIds(config), ['tarjet_parallel_triple', 'tarjet_burst_triplet']);
  });

  it('composes a fire pattern from tarjets instead of treating all bullets as generic', () => {
    const pattern = composeFirePatternWithTarjets(
      { mode: 'single', burstCount: 1, lanes: 1 },
      ['tarjet_parallel_triple', 'tarjet_burst_triplet'],
    );

    assert.equal(pattern.mode, 'burst');
    assert.equal(pattern.burstCount, 3);
    assert.equal(pattern.lanes, 3);
    assert.equal(pattern.damageMultiplier, 1.05);
  });

  it('resolves a weapon fire pattern that produces nine configured shots', () => {
    const config = makeConfig({
      parts: { weapon: 'part_kinetic_cannon' },
    });
    const pattern = resolveWeaponFirePattern(config);
    assert.ok(pattern);

    const shots = buildFirePatternShots({
      shooter: {
        ...config,
        x: 100,
        y: 100,
        angle: 0,
        currentHealth: 100,
        currentCooldown: 0,
        state: 'ACTIVE',
      } as any,
      pattern,
      angle: 0,
      speed: 10,
      damage: 45,
      color: '#f59e0b',
      radius: 4,
      life: 100,
      pierces: 0,
    });

    assert.equal(shots.length, 9);
    assert.equal(Number(shots.reduce((total, shot) => total + shot.damage, 0).toFixed(2)), 49.61);
  });

  it('builds a readout for the Vivero weapon panel', () => {
    const readout = getWeaponReadout(makeConfig({
      parts: { weapon: 'part_kinetic_cannon' },
      weaponType: 'gauss',
    }));

    assert.ok(readout);
    assert.equal(readout.frameName, 'Cañón Cinético Absoluto');
    assert.equal(readout.tarjetSlots, 3);
    assert.deepEqual(readout.tarjets.map(tarjet => tarjet.name), [
      'Triple Línea',
      'Ráfaga de Tres',
      'Carga Cinética',
    ]);
    assert.deepEqual(readout.doctrineLabels, [
      'Lejos: precisión',
      'Presión: cadencia',
      'Enjambre: saturación',
    ]);
  });

  it('offers ranged-compatible tarjets without melee protocols for a blaster frame', () => {
    const frame = getWeaponFrameForPart('part_blaster');
    assert.ok(frame);

    const compatible = getCompatibleTarjetsForFrame(frame);

    assert.ok(compatible.some(tarjet => tarjet.id === 'tarjet_parallel_triple'));
    assert.equal(compatible.some(tarjet => tarjet.id === 'tarjet_edge_protocol'), false);
  });

  it('cycles a tarjet slot while preserving the weapon slot count', () => {
    const nextLoadout = cycleWeaponTarjet(makeConfig(), 0);

    assert.equal(nextLoadout.weaponTarjets.length, 2);
    assert.notEqual(nextLoadout.weaponTarjets[0], 'tarjet_stream_driver');
    assert.equal(nextLoadout.weaponFrame.installedTarjets[0], nextLoadout.weaponTarjets[0]);
  });

  it('offers the new defensive shield tarjet for ranged weapons', () => {
    const frame = getWeaponFrameForPart('part_blaster');
    assert.ok(frame);
    const compatible = getCompatibleTarjetsForFrame(frame);
    assert.ok(compatible.some(tarjet => tarjet.id === 'tarjet_nanoshield_pulse'));
  });

  it('installs a tarjet directly in a specific slot and prevents duplication by swapping', () => {
    const config = makeConfig({
      weaponTarjets: ['tarjet_stream_driver', 'tarjet_kinetic_payload'],
    });

    const next1 = installWeaponTarjet(config, 0, 'tarjet_parallel_dual');
    assert.deepEqual(next1.weaponTarjets, ['tarjet_parallel_dual', 'tarjet_kinetic_payload']);

    const next2 = installWeaponTarjet(config, 0, 'tarjet_kinetic_payload');
    assert.deepEqual(next2.weaponTarjets, ['tarjet_kinetic_payload', 'tarjet_stream_driver']);
  });

  it('composes projectile behavior from trajectory tarjets', () => {
    const guided = resolveWeaponFirePattern({
      parts: { weapon: 'part_blaster' },
      weaponFrame: {
        frameId: 'frame_blaster_rapid',
        tarjetSlots: 2,
        installedTarjets: ['tarjet_guidance_shard', 'tarjet_kinetic_payload'],
      },
      weaponTarjets: ['tarjet_guidance_shard', 'tarjet_kinetic_payload'],
    });

    const explosive = resolveWeaponFirePattern({
      parts: { weapon: 'part_plasma' },
      weaponFrame: {
        frameId: 'frame_plasma_cannon',
        tarjetSlots: 2,
        installedTarjets: ['tarjet_fragmentation_core', 'tarjet_kinetic_payload'],
      },
      weaponTarjets: ['tarjet_fragmentation_core', 'tarjet_kinetic_payload'],
    });

    assert.equal(guided?.projectileBehavior?.kind, 'homing');
    assert.equal(explosive?.projectileBehavior?.kind, 'explosive');
  });

  it('merges homing and fragmentation when both tarjets are installed', () => {
    const pattern = resolveWeaponFirePattern({
      parts: { weapon: 'part_kinetic_cannon' },
      weaponFrame: {
        frameId: 'frame_kinetic_absolute',
        tarjetSlots: 3,
        installedTarjets: ['tarjet_guidance_shard', 'tarjet_fragmentation_core', 'tarjet_parallel_dual'],
      },
      weaponTarjets: ['tarjet_guidance_shard', 'tarjet_fragmentation_core', 'tarjet_parallel_dual'],
    });

    assert.equal(pattern?.projectileBehavior?.kind, 'homing_explosive');
    assert.equal(typeof pattern?.projectileBehavior?.seekRange, 'number');
    assert.equal(typeof pattern?.projectileBehavior?.explosionRadius, 'number');
  });

  it('composes a sustained beam behavior from prism link tarjets', () => {
    const pattern = resolveWeaponFirePattern({
      parts: { weapon: 'part_plasma' },
      weaponFrame: {
        frameId: 'frame_plasma_cannon',
        tarjetSlots: 2,
        installedTarjets: ['tarjet_prism_link', 'tarjet_kinetic_payload'],
      },
      weaponTarjets: ['tarjet_prism_link', 'tarjet_kinetic_payload'],
    });

    assert.equal(pattern?.projectileBehavior?.kind, 'beam');
    assert.equal(typeof pattern?.projectileBehavior?.beamDuration, 'number');
    assert.equal(typeof pattern?.projectileBehavior?.beamTickDamageScale, 'number');
  });

  it('upgrades an installed tarjet with data shards and stores the level on the config', () => {
    const config = makeConfig({
      weaponTarjets: ['tarjet_stream_driver', 'tarjet_kinetic_payload'],
    });
    const cost = getWeaponTarjetUpgradeCost(0);

    const result = upgradeWeaponTarjetLevel(config, 'tarjet_stream_driver', cost);

    assert.equal(result.ok, true);
    assert.equal(result.cost, cost);
    assert.equal(result.config.weaponTarjetUpgrades?.tarjet_stream_driver, 1);
  });

  it('uses tarjet upgrade levels to tune the resolved fire pattern softly', () => {
    const base = resolveWeaponFirePattern(makeConfig({
      weaponTarjets: ['tarjet_guidance_shard', 'tarjet_kinetic_payload'],
    }));
    const upgraded = resolveWeaponFirePattern(makeConfig({
      weaponTarjets: ['tarjet_guidance_shard', 'tarjet_kinetic_payload'],
      weaponTarjetUpgrades: { tarjet_guidance_shard: 3 },
    }));

    assert.ok(base?.projectileBehavior?.turnRate);
    assert.ok(upgraded?.projectileBehavior?.turnRate);
    assert.ok(upgraded.projectileBehavior.turnRate > base.projectileBehavior.turnRate);
    assert.ok((upgraded.damageMultiplier ?? 1) > (base.damageMultiplier ?? 1));
  });

  it('describes current and next tarjet upgrade effects for the Vivero', () => {
    const labels = getWeaponTarjetUpgradeEffectLabels('tarjet_prism_link', 2);

    assert.ok(labels.current.some(label => label.includes('+7.0% potencia')));
    assert.ok(labels.current.some(label => label.includes('Duracion +2')));
    assert.ok(labels.next.some(label => label.includes('+3.5% potencia')));
    assert.ok(labels.next.some(label => label.includes('Rango +14')));
  });

  it('includes upgrade effect labels in the weapon readout', () => {
    const readout = getWeaponReadout(makeConfig({
      weaponTarjets: ['tarjet_guidance_shard', 'tarjet_kinetic_payload'],
      weaponTarjetUpgrades: { tarjet_guidance_shard: 1 },
    }));

    const guided = readout?.tarjets.find(tarjet => tarjet.id === 'tarjet_guidance_shard');
    assert.ok(guided);
    assert.ok(guided.currentUpgradeEffects.some(label => label.includes('Alcance +14')));
    assert.ok(guided.nextUpgradeEffects.some(label => label.includes('Giro +0.008')));
  });
});
