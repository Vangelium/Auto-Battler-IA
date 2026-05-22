import type {
  ConsciousnessFragment,
  LineageId,
  MemoryAnchor,
  NoegenesisLineageState,
  NoegenesisMemoryEvent,
  NoegenesisMemoryState,
  NoegenesisStorageLike,
} from './NoegenesisTypes';

export const NOEGENESIS_STORAGE_KEYS = {
  consciousnessPool: 'consciousnessPool',
  genesisReconstruction: 'genesisReconstruction',
  recentNoegenesisEvents: 'recentNoegenesisEvents',
  registeredDeathEvents: 'noegenesisRegisteredDeathEvents',
  memoryAnchors: 'noegenesisMemoryAnchors',
  lineages: 'noegenesisLineages',
};

const MAX_POOL_SIZE = 160;
const MAX_RECENT_EVENTS = 24;
const MAX_REGISTERED_DEATHS = 500;
const MAX_MEMORY_ANCHORS = 80;

export function getNoegenesisStorage(storage?: NoegenesisStorageLike): NoegenesisStorageLike | undefined {
  if (storage) return storage;

  try {
    const candidate = (globalThis as typeof globalThis & { localStorage?: NoegenesisStorageLike }).localStorage;
    return candidate;
  } catch {
    return undefined;
  }
}

function readJson<T>(key: string, fallback: T, storage?: NoegenesisStorageLike): T {
  const target = getNoegenesisStorage(storage);
  if (!target) return fallback;

  try {
    const raw = target.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function writeJson(key: string, value: unknown, storage?: NoegenesisStorageLike): void {
  const target = getNoegenesisStorage(storage);
  if (!target) return;

  try {
    target.setItem(key, JSON.stringify(value));
  } catch {
    // Persistence failure must never interrupt combat.
  }
}

function normalizeLineages(value: unknown): Record<LineageId, NoegenesisLineageState> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return {};
  return value as Record<LineageId, NoegenesisLineageState>;
}

export class ConsciousnessPool {
  static emptyState(now = Date.now()): NoegenesisMemoryState {
    return {
      consciousnessPool: [],
      genesisReconstruction: 0,
      recentNoegenesisEvents: [],
      registeredDeathEvents: [],
      memoryAnchors: [],
      lineages: {},
      updatedAt: now,
    };
  }

  static loadState(storage?: NoegenesisStorageLike): NoegenesisMemoryState {
    const fallback = ConsciousnessPool.emptyState();
    const pool = readJson<ConsciousnessFragment[]>(
      NOEGENESIS_STORAGE_KEYS.consciousnessPool,
      [],
      storage,
    );
    const events = readJson<NoegenesisMemoryEvent[]>(
      NOEGENESIS_STORAGE_KEYS.recentNoegenesisEvents,
      [],
      storage,
    );
    const registeredDeathEvents = readJson<string[]>(
      NOEGENESIS_STORAGE_KEYS.registeredDeathEvents,
      [],
      storage,
    );
    const memoryAnchors = readJson<MemoryAnchor[]>(
      NOEGENESIS_STORAGE_KEYS.memoryAnchors,
      [],
      storage,
    );
    const lineages = readJson<Record<LineageId, NoegenesisLineageState>>(
      NOEGENESIS_STORAGE_KEYS.lineages,
      {},
      storage,
    );
    const genesisReconstruction = Number(readJson<number | string>(
      NOEGENESIS_STORAGE_KEYS.genesisReconstruction,
      0,
      storage,
    ));

    return {
      consciousnessPool: Array.isArray(pool) ? pool.slice(0, MAX_POOL_SIZE) : fallback.consciousnessPool,
      genesisReconstruction: Number.isFinite(genesisReconstruction)
        ? Math.min(100, Math.max(0, genesisReconstruction))
        : fallback.genesisReconstruction,
      recentNoegenesisEvents: Array.isArray(events) ? events.slice(0, MAX_RECENT_EVENTS) : fallback.recentNoegenesisEvents,
      registeredDeathEvents: Array.isArray(registeredDeathEvents)
        ? registeredDeathEvents.slice(0, MAX_REGISTERED_DEATHS)
        : fallback.registeredDeathEvents,
      memoryAnchors: Array.isArray(memoryAnchors)
        ? memoryAnchors.slice(0, MAX_MEMORY_ANCHORS)
        : fallback.memoryAnchors,
      lineages: normalizeLineages(lineages),
      updatedAt: Date.now(),
    };
  }

  static saveState(state: NoegenesisMemoryState, storage?: NoegenesisStorageLike): void {
    writeJson(
      NOEGENESIS_STORAGE_KEYS.consciousnessPool,
      state.consciousnessPool.slice(0, MAX_POOL_SIZE),
      storage,
    );
    writeJson(
      NOEGENESIS_STORAGE_KEYS.genesisReconstruction,
      Math.min(100, Math.max(0, state.genesisReconstruction)),
      storage,
    );
    writeJson(
      NOEGENESIS_STORAGE_KEYS.recentNoegenesisEvents,
      state.recentNoegenesisEvents.slice(0, MAX_RECENT_EVENTS),
      storage,
    );
    writeJson(
      NOEGENESIS_STORAGE_KEYS.registeredDeathEvents,
      state.registeredDeathEvents.slice(0, MAX_REGISTERED_DEATHS),
      storage,
    );
    writeJson(
      NOEGENESIS_STORAGE_KEYS.memoryAnchors,
      state.memoryAnchors.slice(0, MAX_MEMORY_ANCHORS),
      storage,
    );
    writeJson(NOEGENESIS_STORAGE_KEYS.lineages, state.lineages, storage);
  }

  static withFragment(
    state: NoegenesisMemoryState,
    fragment: ConsciousnessFragment,
    event: NoegenesisMemoryEvent,
    deathEventId: string,
  ): NoegenesisMemoryState {
    const alreadyHasFragment = state.consciousnessPool.some(existing => existing.id === fragment.id);
    const pool = alreadyHasFragment
      ? state.consciousnessPool
      : [fragment, ...state.consciousnessPool].slice(0, MAX_POOL_SIZE);

    const lineage = state.lineages[fragment.sourceLineageId] ?? {
      lineageId: fragment.sourceLineageId,
      fragmentCount: 0,
      lastFragmentAt: fragment.createdAt,
      traits: [],
    };
    const nextTraits = fragment.tacticalTrait && !lineage.traits.includes(fragment.tacticalTrait)
      ? [fragment.tacticalTrait, ...lineage.traits].slice(0, 8)
      : lineage.traits;

    return {
      ...state,
      consciousnessPool: pool,
      recentNoegenesisEvents: [event, ...state.recentNoegenesisEvents].slice(0, MAX_RECENT_EVENTS),
      registeredDeathEvents: [deathEventId, ...state.registeredDeathEvents].slice(0, MAX_REGISTERED_DEATHS),
      lineages: {
        ...state.lineages,
        [fragment.sourceLineageId]: {
          ...lineage,
          fragmentCount: lineage.fragmentCount + (alreadyHasFragment ? 0 : 1),
          lastFragmentAt: fragment.createdAt,
          traits: nextTraits,
        },
      },
      updatedAt: fragment.createdAt,
    };
  }
}
