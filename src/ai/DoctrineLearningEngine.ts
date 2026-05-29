import type { RobotState } from '../types';

export type DoctrineLearningOutcome =
  | 'setup_confirmed'
  | 'finisher_confirmed'
  | 'synergy_triggered'
  | 'blocked'
  | 'expired';

export interface DoctrineLearningEntry {
  score: number;
  attempts: number;
  successes: number;
  failures: number;
  lastUpdatedAt: number;
}

export interface DoctrineLearningMemory {
  version: 1;
  entries: Record<string, Record<string, DoctrineLearningEntry>>;
}

const STORAGE_KEY = 'noegenesis_doctrine_learning_v1';
const MIN_BIAS = -0.25;
const MAX_BIAS = 0.35;

let runtimeMemory: DoctrineLearningMemory | null = null;

function createEmptyMemory(): DoctrineLearningMemory {
  return { version: 1, entries: {} };
}

function clampBias(value: number): number {
  return Math.max(MIN_BIAS, Math.min(MAX_BIAS, value));
}

function hasStorage(): boolean {
  try {
    return typeof globalThis.localStorage !== 'undefined';
  } catch {
    return false;
  }
}

function loadMemory(): DoctrineLearningMemory {
  if (runtimeMemory) return runtimeMemory;

  if (!hasStorage()) {
    runtimeMemory = createEmptyMemory();
    return runtimeMemory;
  }

  try {
    const raw = globalThis.localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      runtimeMemory = createEmptyMemory();
      return runtimeMemory;
    }

    const parsed = JSON.parse(raw) as DoctrineLearningMemory;
    runtimeMemory = parsed?.version === 1 && parsed.entries ? parsed : createEmptyMemory();
  } catch {
    runtimeMemory = createEmptyMemory();
  }

  return runtimeMemory;
}

function saveMemory(memory: DoctrineLearningMemory): void {
  runtimeMemory = memory;
  if (!hasStorage()) return;

  try {
    globalThis.localStorage.setItem(STORAGE_KEY, JSON.stringify(memory));
  } catch {
    // Learning memory is helpful, not critical. Ignore storage failures.
  }
}

function getScopeKeys(robot: Pick<RobotState, 'classId' | 'soulId' | 'lineageId'>): Array<{ key: string; weight: number }> {
  const scopes: Array<{ key: string; weight: number }> = [];

  if (robot.soulId) scopes.push({ key: `soul:${robot.soulId}`, weight: 0.5 });
  if (robot.lineageId) scopes.push({ key: `lineage:${robot.lineageId}`, weight: 0.3 });
  scopes.push({ key: `class:${robot.classId}`, weight: 0.2 });

  return scopes;
}

function getDelta(outcome: DoctrineLearningOutcome): number {
  switch (outcome) {
    case 'setup_confirmed':
      return 0.015;
    case 'finisher_confirmed':
      return 0.035;
    case 'synergy_triggered':
      return 0.12;
    case 'blocked':
      return -0.08;
    case 'expired':
      return -0.1;
  }
}

function getBlankEntry(now: number): DoctrineLearningEntry {
  return {
    score: 0,
    attempts: 0,
    successes: 0,
    failures: 0,
    lastUpdatedAt: now,
  };
}

export function recordDoctrineOutcome(
  robot: Pick<RobotState, 'classId' | 'soulId' | 'lineageId'>,
  synergyId: string,
  outcome: DoctrineLearningOutcome,
  now = Date.now(),
): void {
  if (!robot || !synergyId) return;

  const memory = loadMemory();
  const delta = getDelta(outcome);

  getScopeKeys(robot).forEach(({ key }) => {
    const scopeEntries = memory.entries[key] ?? {};
    const entry = scopeEntries[synergyId] ?? getBlankEntry(now);

    entry.score = clampBias(entry.score + delta);
    entry.lastUpdatedAt = now;

    if (outcome === 'setup_confirmed' || outcome === 'finisher_confirmed') {
      entry.attempts += 1;
    }
    if (outcome === 'synergy_triggered') {
      entry.successes += 1;
    }
    if (outcome === 'blocked' || outcome === 'expired') {
      entry.failures += 1;
    }

    scopeEntries[synergyId] = entry;
    memory.entries[key] = scopeEntries;
  });

  saveMemory(memory);
}

export function getDoctrineLearningBias(
  robot: Pick<RobotState, 'classId' | 'soulId' | 'lineageId'>,
  synergyId: string,
): number {
  if (!robot || !synergyId) return 0;

  const memory = loadMemory();
  let weightedScore = 0;
  let totalWeight = 0;

  getScopeKeys(robot).forEach(({ key, weight }) => {
    const entry = memory.entries[key]?.[synergyId];
    if (!entry) return;

    weightedScore += entry.score * weight;
    totalWeight += weight;
  });

  if (totalWeight <= 0) return 0;
  return clampBias(weightedScore / totalWeight);
}

export function resetDoctrineLearningMemory(): void {
  runtimeMemory = createEmptyMemory();
  if (!hasStorage()) return;

  try {
    globalThis.localStorage.removeItem(STORAGE_KEY);
  } catch {
    // Ignore storage failures in tests or private browsing.
  }
}

export function getDoctrineLearningSnapshot(): DoctrineLearningMemory {
  return JSON.parse(JSON.stringify(loadMemory())) as DoctrineLearningMemory;
}
