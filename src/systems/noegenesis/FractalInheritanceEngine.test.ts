import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ConsciousnessPool } from './ConsciousnessPool';
import { FractalInheritanceEngine } from './FractalInheritanceEngine';
import type { ConsciousnessFragment } from './NoegenesisTypes';
import type { RobotConfig } from '../../types';

class MemoryStorage {
  private readonly data = new Map<string, string>();

  getItem(key: string) {
    return this.data.get(key) ?? null;
  }

  removeItem(key: string) {
    this.data.delete(key);
  }

  setItem(key: string, value: string) {
    this.data.set(key, value);
  }
}

function makeFragment(id: string, trait: string, sourceSoulId = `S-${id}`): ConsciousnessFragment {
  return {
    id,
    sourceSoulId,
    sourceLineageId: `L-${id}`,
    sourceBodyId: `CHS-${id}`,
    sourceUnitId: `unit_${id}`,
    sourceUnitName: `Unidad ${id}`,
    eventType: 'death',
    memoryText: `Memoria preservada: ${trait}.`,
    tacticalTrait: trait,
    traumaTag: 'muerte_operativa',
    genesisSignal: 0.08,
    createdAt: 1000,
  };
}

function makeUnit(overrides: Partial<RobotConfig> = {}): RobotConfig {
  return {
    id: 'custom_new',
    classId: 'custom_new',
    name: 'Nueva Condensacion',
    health: 100,
    speed: 2,
    damage: 12,
    cooldown: 45,
    color: '#22d3ee',
    aggressiveness: 0.5,
    evasion: 0.3,
    radius: 12,
    history: [],
    ...overrides,
  };
}

function seedPool(storage: MemoryStorage, fragments: ConsciousnessFragment[]) {
  ConsciousnessPool.saveState({
    ...ConsciousnessPool.emptyState(1000),
    consciousnessPool: fragments,
  }, storage);
}

test('assigns one passive inherited memory without consuming the pool or changing stats', () => {
  const storage = new MemoryStorage();
  seedPool(storage, [makeFragment('frag_a', 'Instinto de cobertura', 'S-OLD')]);
  const unit = makeUnit({ health: 140, speed: 2.4, damage: 18 });

  const inherited = FractalInheritanceEngine.applyPassiveInheritance(unit, {
    storage,
    now: () => 5000,
    random: () => 0,
  });

  assert.equal(inherited.inheritedMemory?.fragmentId, 'frag_a');
  assert.equal(inherited.inheritedMemory?.sourceSoulId, 'S-OLD');
  assert.equal(inherited.inheritedMemory?.memoryText, 'Instinto de cobertura');
  assert.equal(inherited.health, 140);
  assert.equal(inherited.speed, 2.4);
  assert.equal(inherited.damage, 18);
  assert.equal(ConsciousnessPool.loadState(storage).consciousnessPool.length, 1);
  assert.match(inherited.history?.at(-1)?.log ?? '', /HERENCIA NOEGENESIS/);
});

test('prefers a different fragment for the next new unit when possible', () => {
  const storage = new MemoryStorage();
  seedPool(storage, [
    makeFragment('frag_a', 'Instinto de cobertura', 'S-A'),
    makeFragment('frag_b', 'Ultima ruta de evasion', 'S-B'),
  ]);

  const first = FractalInheritanceEngine.applyPassiveInheritance(makeUnit({ id: 'unit_a' }), {
    storage,
    now: () => 5000,
    random: () => 0,
  });
  const second = FractalInheritanceEngine.applyPassiveInheritance(makeUnit({ id: 'unit_b' }), {
    storage,
    now: () => 6000,
    random: () => 0,
  });

  assert.notEqual(first.inheritedMemory?.fragmentId, second.inheritedMemory?.fragmentId);
  assert.equal(ConsciousnessPool.loadState(storage).consciousnessPool.length, 2);
});

test('does not assign inherited memory to enemies or units that already inherited one', () => {
  const storage = new MemoryStorage();
  seedPool(storage, [makeFragment('frag_a', 'Eco tactico residual')]);

  const enemy = FractalInheritanceEngine.applyPassiveInheritance(makeUnit({ team: 'enemy' }), {
    storage,
  });
  const alreadyInherited = FractalInheritanceEngine.applyPassiveInheritance(makeUnit({
    inheritedMemory: {
      fragmentId: 'existing',
      sourceSoulId: 'S-EXISTING',
      memoryText: 'Memoria previa',
      inheritedAt: 1,
    },
  }), {
    storage,
  });

  assert.equal(enemy.inheritedMemory, undefined);
  assert.equal(alreadyInherited.inheritedMemory?.fragmentId, 'existing');
});
