import { ConsciousnessPool, getNoegenesisStorage } from './ConsciousnessPool';
import type {
  ConsciousnessFragment,
  InheritedNoegenesisMemory,
  NoegenesisStorageLike,
} from './NoegenesisTypes';

interface FractalInheritanceOptions {
  storage?: NoegenesisStorageLike;
  now?: () => number;
  random?: () => number;
  avoidFragmentIds?: string[];
}

type InheritableUnit = {
  id: string;
  name: string;
  team?: string;
  inheritedMemory?: InheritedNoegenesisMemory;
  history?: { time: string; log: string }[];
};

const INHERITED_FRAGMENT_KEY = 'noegenesisInheritedFragmentIds';

function getNow(options?: FractalInheritanceOptions): number {
  return options?.now?.() ?? Date.now();
}

function getRandom(options?: FractalInheritanceOptions): number {
  return options?.random?.() ?? Math.random();
}

function readInheritedFragmentIds(storage?: NoegenesisStorageLike): string[] {
  const target = getNoegenesisStorage(storage);
  if (!target) return [];

  try {
    const raw = target.getItem(INHERITED_FRAGMENT_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed.filter((item): item is string => typeof item === 'string') : [];
  } catch {
    return [];
  }
}

function saveInheritedFragmentIds(ids: string[], storage?: NoegenesisStorageLike): void {
  const target = getNoegenesisStorage(storage);
  if (!target) return;

  try {
    target.setItem(INHERITED_FRAGMENT_KEY, JSON.stringify(ids.slice(0, 240)));
  } catch {
    // Inheritance persistence must never block unit creation.
  }
}

function chooseFragment(
  fragments: ConsciousnessFragment[],
  usedIds: Set<string>,
  random: number,
): ConsciousnessFragment | undefined {
  if (fragments.length === 0) return undefined;

  const eligible = fragments.filter(fragment => fragment.memoryText || fragment.tacticalTrait);
  if (eligible.length === 0) return undefined;

  const unused = eligible.filter(fragment => !usedIds.has(fragment.id));
  const source = unused.length > 0 ? unused : eligible;
  const index = Math.min(source.length - 1, Math.floor(Math.max(0, Math.min(0.99999, random)) * source.length));
  return source[index];
}

function getMemoryText(fragment: ConsciousnessFragment): string {
  return fragment.tacticalTrait || fragment.memoryText || 'Eco tactico residual';
}

function makeHistoryEntry(fragment: ConsciousnessFragment, inheritedAt: number) {
  const time = new Date(inheritedAt).toLocaleTimeString('es-ES', {
    hour12: false,
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });

  return {
    time,
    log: `HERENCIA NOEGENESIS: "${getMemoryText(fragment)}" DESDE ${fragment.sourceSoulId}`,
  };
}

export class FractalInheritanceEngine {
  static selectFragment(options?: FractalInheritanceOptions): ConsciousnessFragment | undefined {
    const state = ConsciousnessPool.loadState(options?.storage);
    const usedIds = new Set([
      ...readInheritedFragmentIds(options?.storage),
      ...(options?.avoidFragmentIds ?? []),
    ]);

    return chooseFragment(state.consciousnessPool, usedIds, getRandom(options));
  }

  static applyPassiveInheritance<T extends InheritableUnit>(
    unit: T,
    options?: FractalInheritanceOptions,
  ): T {
    if (unit.team === 'enemy' || unit.inheritedMemory) return unit;

    const fragment = FractalInheritanceEngine.selectFragment(options);
    if (!fragment) return unit;

    const inheritedAt = getNow(options);
    const inheritedMemory: InheritedNoegenesisMemory = {
      fragmentId: fragment.id,
      sourceSoulId: fragment.sourceSoulId,
      memoryText: getMemoryText(fragment),
      traumaTag: fragment.traumaTag,
      inheritedAt,
    };

    const usedIds = readInheritedFragmentIds(options?.storage);
    saveInheritedFragmentIds([fragment.id, ...usedIds.filter(id => id !== fragment.id)], options?.storage);

    return {
      ...unit,
      inheritedMemory,
      history: [...(unit.history ?? []), makeHistoryEntry(fragment, inheritedAt)].slice(-20),
    };
  }
}
