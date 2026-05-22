import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  DEPLOYMENT_SLOTS_STORAGE_KEY,
  normalizeDeploymentSlots,
  readDeploymentSlots,
  writeDeploymentSlots,
} from './deploymentSlots';

class MemoryStorage {
  private readonly data = new Map<string, string>();

  getItem(key: string) {
    return this.data.get(key) ?? null;
  }

  setItem(key: string, value: string) {
    this.data.set(key, value);
  }
}

test('restores deployment slots in the same saved order', () => {
  const storage = new MemoryStorage();
  const slots = ['custom_tank', 'custom_agile', null, 'custom_stalker', 'custom_balanced'];

  writeDeploymentSlots(slots, storage);

  assert.equal(storage.getItem(DEPLOYMENT_SLOTS_STORAGE_KEY), JSON.stringify(slots));
  assert.deepEqual(
    readDeploymentSlots(storage, ['custom_tank', 'custom_agile', 'custom_stalker', 'custom_balanced'], 5),
    slots,
  );
});

test('normalizes saved slots by removing missing units and duplicate assignments', () => {
  const normalized = normalizeDeploymentSlots(
    ['custom_tank', 'missing_unit', 'custom_tank', 'custom_stalker', 'custom_balanced', 'extra_unit'],
    ['custom_tank', 'custom_stalker', 'custom_balanced'],
    5,
  );

  assert.deepEqual(normalized, ['custom_tank', null, null, 'custom_stalker', 'custom_balanced']);
});
