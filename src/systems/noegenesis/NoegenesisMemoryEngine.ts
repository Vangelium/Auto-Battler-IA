import type { RobotState } from '../../types';
import { ConsciousnessPool } from './ConsciousnessPool';
import { GenesisEchoEngine } from './GenesisEchoEngine';
import { GenesisReconstructionEngine } from './GenesisReconstructionEngine';
import type {
  BodyId,
  ConsciousnessFragment,
  FractalStabilityReport,
  LineageId,
  MemoryAnchor,
  NoegenesisMemoryEvent,
  NoegenesisMemoryState,
  NoegenesisStorageLike,
  SoulId,
} from './NoegenesisTypes';

interface EngineOptions {
  storage?: NoegenesisStorageLike;
  now?: () => number;
  random?: () => number;
}

interface RecordUnitDeathOptions extends EngineOptions {
  battleId?: string;
  deathEventId?: string;
}

interface AnchorFragmentOptions extends EngineOptions {
  fragmentId: string;
  targetSoulId: SoulId;
  targetLineageId?: LineageId;
  targetBodyId?: BodyId;
}

export type NoegenesisRecordReason =
  | 'recorded'
  | 'ignored_non_player'
  | 'ignored_summon'
  | 'duplicate_death_event';

export type NoegenesisAnchorReason =
  | 'anchored'
  | 'fragment_not_found'
  | 'duplicate_anchor';

export type NoegenesisSedationReason =
  | 'sedated'
  | 'already_stable'
  | 'no_active_anchors';

export interface NoegenesisRecordResult {
  recorded: boolean;
  reason: NoegenesisRecordReason;
  fragment?: ConsciousnessFragment;
  event?: NoegenesisMemoryEvent;
  state: NoegenesisMemoryState;
}

export interface NoegenesisAnchorResult {
  anchored: boolean;
  reason: NoegenesisAnchorReason;
  anchor?: MemoryAnchor;
  event?: NoegenesisMemoryEvent;
  stability: FractalStabilityReport;
  state: NoegenesisMemoryState;
}

export interface NoegenesisAnchorPreview {
  baseCost: number;
  saturationCost: number;
  totalCost: number;
  projectedStability: FractalStabilityReport;
}

export interface NoegenesisSedationResult {
  sedated: boolean;
  reason: NoegenesisSedationReason;
  sedatedAnchors: MemoryAnchor[];
  before: FractalStabilityReport;
  after: FractalStabilityReport;
  event?: NoegenesisMemoryEvent;
  state: NoegenesisMemoryState;
}

const RUNTIME_DEATH_LOCK = '__noegenesisDeathLock';
const FRACTAL_FRACTURE_THRESHOLD = 15;
const FRACTAL_RECOVERY_TARGET = 40;
const NORMAL_ANCHOR_COST = 10;
const ECHO_LEVEL_1_ANCHOR_COST = 25;
const SATURATION_COST_PER_EXTRA_ANCHOR = 5;

function hashText(value: string): string {
  let hash = 2166136261;
  for (let index = 0; index < value.length; index += 1) {
    hash ^= value.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(36).toUpperCase().padStart(6, '0').slice(0, 6);
}

function makeId(prefix: string, seed: string, now: number, random: number): string {
  return `${prefix}-${hashText(`${seed}:${now}:${random.toFixed(5)}`)}`;
}

function getNow(options?: EngineOptions): number {
  return options?.now?.() ?? Date.now();
}

function getRandom(options?: EngineOptions): number {
  return options?.random?.() ?? Math.random();
}

function inferTacticalTrait(unit: RobotState): string {
  const stats = unit.battleStats;
  const damageTaken = stats?.damageTaken ?? 0;
  if (damageTaken > unit.health * 1.7) return 'Miedo al fuego pesado';
  if ((unit.morale ?? 1) < 0.25) return 'Pulso de supervivencia fallida';
  if ((unit.trauma ?? 0) >= 3) return 'Patron de retirada incompleto';
  if ((unit.evasion ?? 0) >= 0.75) return 'Ultima ruta de evasion';
  if ((unit.aggressiveness ?? 0) >= 1.2 || (stats?.kills ?? 0) >= 3) return 'Impulso depredador';
  if ((unit.organs?.length ?? 0) > 0) return 'Eco tactico residual';
  if (Object.keys(unit.socialMemory ?? {}).length > 0) return 'Rechazo al enjambre';
  return 'instinto de cobertura';
}

function inferTraumaTag(unit: RobotState): string {
  const damageTaken = unit.battleStats?.damageTaken ?? 0;
  if ((unit.trauma ?? 0) >= 3) return 'trauma_acumulado';
  if ((unit.morale ?? 1) < 0.25) return 'vinculo_roto';
  if (damageTaken > unit.health * 1.4) return 'fuego_pesado';
  return 'muerte_operativa';
}

function buildDeathEventId(unit: RobotState, identity: { bodyId: BodyId }, options?: RecordUnitDeathOptions): string {
  if (options?.deathEventId) return options.deathEventId;
  const battleId = options?.battleId ?? 'active_battle';
  const deathIndex = unit.battleStats?.deaths ?? 0;
  return `death:${battleId}:${identity.bodyId}:${deathIndex}`;
}

function getBattleGenesisGain(state: NoegenesisMemoryState, battleId?: string): number {
  if (!battleId) return 0;
  return state.consciousnessPool
    .filter(fragment => fragment.battleId === battleId)
    .reduce((total, fragment) => total + (fragment.genesisSignal ?? 0), 0);
}

function getNarrativeWeight(unit: RobotState, hadDeepIdentity: boolean, genesisSignal: number): number {
  let weight = genesisSignal;
  if (hadDeepIdentity) weight += 10;
  if ((unit.trauma ?? 0) >= 3) weight += 2;
  if ((unit.morale ?? 1) < 0.25) weight += 2;
  if ((unit.battleStats?.kills ?? 0) >= 3) weight += 1.5;
  if ((unit.battleStats?.damageTaken ?? 0) > unit.health * 1.7) weight += 1;
  return weight;
}

function roundPercent(value: number): number {
  return Math.round(value * 100) / 100;
}

function getAnchorBaseCost(fragment: ConsciousnessFragment): number {
  return fragment.genesisEchoLevel ? ECHO_LEVEL_1_ANCHOR_COST : NORMAL_ANCHOR_COST;
}

function formatGenesisSignalLine(genesisSignal: number): string {
  if (genesisSignal <= 0) return 'Eco G: traza detectada';
  return `Eco G: +${genesisSignal.toFixed(2)}%`;
}

export class NoegenesisMemoryEngine {
  static getState(options?: EngineOptions): NoegenesisMemoryState {
    return ConsciousnessPool.loadState(options?.storage);
  }

  static getRecentEvents(options?: EngineOptions & { since?: number; limit?: number }): NoegenesisMemoryEvent[] {
    const state = NoegenesisMemoryEngine.getState(options);
    const since = options?.since ?? 0;
    const limit = options?.limit ?? 6;
    return state.recentNoegenesisEvents
      .filter(event => event.createdAt >= since)
      .slice(0, limit);
  }

  static getPostBattleHighlights(options?: EngineOptions & { since?: number; limit?: number; battleId?: string }): NoegenesisMemoryEvent[] {
    const state = NoegenesisMemoryEngine.getState(options);
    const since = options?.since ?? 0;
    const limit = options?.limit ?? 2;
    const candidates = state.recentNoegenesisEvents
      .filter(event => event.createdAt >= since)
      .filter(event => !options?.battleId || event.battleId === options.battleId)
      .sort((left, right) => {
        const weightDelta = (right.narrativeWeight ?? 0) - (left.narrativeWeight ?? 0);
        if (weightDelta !== 0) return weightDelta;
        const signalDelta = (right.genesisDelta ?? 0) - (left.genesisDelta ?? 0);
        if (signalDelta !== 0) return signalDelta;
        return right.createdAt - left.createdAt;
      });

    const selected: NoegenesisMemoryEvent[] = [];
    const usedTraits = new Set<string>();
    const usedSouls = new Set<string>();
    const usedBodies = new Set<string>();

    for (const event of candidates) {
      const trait = event.tacticalTrait ?? event.message;
      const soulKey = event.sourceSoulId ?? '';
      const bodyKey = event.sourceBodyId ?? event.fragmentId ?? '';
      if (
        selected.length < limit &&
        !usedTraits.has(trait) &&
        (!soulKey || !usedSouls.has(soulKey)) &&
        (!bodyKey || !usedBodies.has(bodyKey))
      ) {
        selected.push(event);
        usedTraits.add(trait);
        if (soulKey) usedSouls.add(soulKey);
        if (bodyKey) usedBodies.add(bodyKey);
      }
      if (selected.length >= limit) break;
    }

    if (selected.length < limit) {
      for (const event of candidates) {
        const soulKey = event.sourceSoulId ?? '';
        const bodyKey = event.sourceBodyId ?? event.fragmentId ?? '';
        if (
          !selected.some(existing => existing.id === event.id) &&
          (!soulKey || !usedSouls.has(soulKey)) &&
          (!bodyKey || !usedBodies.has(bodyKey))
        ) {
          selected.push(event);
          if (soulKey) usedSouls.add(soulKey);
          if (bodyKey) usedBodies.add(bodyKey);
        }
        if (selected.length >= limit) break;
      }
    }

    return selected;
  }

  static getGenesisReconstruction(options?: EngineOptions): number {
    return NoegenesisMemoryEngine.getState(options).genesisReconstruction;
  }

  static calculateFractalStability(anchors: MemoryAnchor[] = []): FractalStabilityReport {
    const activeAnchors = anchors.filter(anchor => anchor.status === 'active');
    const anchorsBySoul = activeAnchors.reduce<Record<string, MemoryAnchor[]>>((acc, anchor) => {
      acc[anchor.targetSoulId] = [...(acc[anchor.targetSoulId] ?? []), anchor];
      return acc;
    }, {});
    const baseCost = activeAnchors.reduce((total, anchor) => total + Math.max(0, anchor.stabilityCost), 0);
    const saturationCost = Object.values(anchorsBySoul).reduce((total, soulAnchors) => {
      return total + Math.max(0, soulAnchors.length - 1) * SATURATION_COST_PER_EXTRA_ANCHOR;
    }, 0);
    const totalStabilityCost = roundPercent(baseCost + saturationCost);
    const fractalStability = roundPercent(Math.max(0, 100 - totalStabilityCost));

    return {
      fractalStability,
      totalStabilityCost,
      activeAnchorCount: activeAnchors.length,
      fractureWarning: fractalStability < FRACTAL_FRACTURE_THRESHOLD && activeAnchors.length > 0,
    };
  }

  static getFractalStability(options?: EngineOptions): FractalStabilityReport {
    return NoegenesisMemoryEngine.calculateFractalStability(
      NoegenesisMemoryEngine.getState(options).memoryAnchors,
    );
  }

  static previewAnchorStability(options: {
    fragment: ConsciousnessFragment;
    targetSoulId: SoulId;
    targetLineageId?: LineageId;
    targetBodyId?: BodyId;
    anchors?: MemoryAnchor[];
  }): NoegenesisAnchorPreview {
    const baseCost = getAnchorBaseCost(options.fragment);
    const activeAnchorsForSoul = (options.anchors ?? [])
      .filter(anchor => anchor.status === 'active' && anchor.targetSoulId === options.targetSoulId);
    const saturationCost = activeAnchorsForSoul.length > 0 ? SATURATION_COST_PER_EXTRA_ANCHOR : 0;
    const previewAnchor: MemoryAnchor = {
      id: 'anchor_preview',
      fragmentId: options.fragment.id,
      targetSoulId: options.targetSoulId,
      targetLineageId: options.targetLineageId,
      targetBodyId: options.targetBodyId,
      status: 'active',
      stabilityCost: baseCost,
      instabilityScore: baseCost,
      anchoredAt: 0,
      anchoredBy: 'player',
    };
    const projectedStability = NoegenesisMemoryEngine.calculateFractalStability([
      previewAnchor,
      ...(options.anchors ?? []),
    ]);

    return {
      baseCost,
      saturationCost,
      totalCost: roundPercent(baseCost + saturationCost),
      projectedStability,
    };
  }

  static checkMatrixFracture(currentStability: number, anchors: MemoryAnchor[]): boolean {
    return currentStability < FRACTAL_FRACTURE_THRESHOLD && anchors.some(anchor => anchor.status === 'active');
  }

  static sedateUnstableAnchors(options?: EngineOptions & {
    targetStability?: number;
    maxAnchors?: number;
  }): NoegenesisSedationResult {
    const state = NoegenesisMemoryEngine.getState(options);
    const before = NoegenesisMemoryEngine.calculateFractalStability(state.memoryAnchors);
    const targetStability = Math.min(
      100,
      Math.max(FRACTAL_FRACTURE_THRESHOLD, options?.targetStability ?? FRACTAL_RECOVERY_TARGET),
    );
    const activeAnchors = state.memoryAnchors.filter(anchor => anchor.status === 'active');

    if (activeAnchors.length === 0) {
      return {
        sedated: false,
        reason: 'no_active_anchors',
        sedatedAnchors: [],
        before,
        after: before,
        state,
      };
    }

    if (before.fractalStability >= targetStability) {
      return {
        sedated: false,
        reason: 'already_stable',
        sedatedAnchors: [],
        before,
        after: before,
        state,
      };
    }

    const rankedAnchors = [...activeAnchors].sort((left, right) => {
      const instabilityDelta = right.instabilityScore - left.instabilityScore;
      if (instabilityDelta !== 0) return instabilityDelta;
      const costDelta = right.stabilityCost - left.stabilityCost;
      if (costDelta !== 0) return costDelta;
      return right.anchoredAt - left.anchoredAt;
    });

    const sedatedIds = new Set<string>();
    let nextAnchors = state.memoryAnchors;
    let after = before;

    for (const anchor of rankedAnchors) {
      if (options?.maxAnchors && sedatedIds.size >= options.maxAnchors) break;

      sedatedIds.add(anchor.id);
      nextAnchors = nextAnchors.map(candidate =>
        candidate.id === anchor.id
          ? { ...candidate, status: 'dormant' as const, anchoredBy: 'genesis' as const }
          : candidate,
      );
      after = NoegenesisMemoryEngine.calculateFractalStability(nextAnchors);
      if (after.fractalStability >= targetStability) break;
    }

    const sedatedAnchors = nextAnchors.filter(anchor => sedatedIds.has(anchor.id));
    const now = getNow(options);
    const event: NoegenesisMemoryEvent = {
      id: `noe_evt_${hashText(`sedation:${now}:${sedatedAnchors.map(anchor => anchor.id).join('|')}`)}`,
      type: 'memory_absorbed',
      message: '[NOEGENESIS] Poda autonoma preventiva.',
      detail: [
        `Anclajes sedados: ${sedatedAnchors.length}`,
        `Estabilidad anterior: ${before.fractalStability.toFixed(2)}%`,
        `Estabilidad recuperada: ${after.fractalStability.toFixed(2)}%`,
        'Genesis durmio vinculos activos para proteger el tejido.',
      ].join('\n'),
      genesisReconstruction: state.genesisReconstruction,
      narrativeWeight: 6,
      createdAt: now,
    };
    const nextState: NoegenesisMemoryState = {
      ...state,
      memoryAnchors: nextAnchors,
      recentNoegenesisEvents: [event, ...state.recentNoegenesisEvents].slice(0, 24),
      updatedAt: now,
    };

    ConsciousnessPool.saveState(nextState, options?.storage);

    return {
      sedated: true,
      reason: 'sedated',
      sedatedAnchors,
      before,
      after,
      event,
      state: nextState,
    };
  }

  static getAnchorsForSoul(soulId: SoulId, options?: EngineOptions): MemoryAnchor[] {
    return NoegenesisMemoryEngine.getState(options).memoryAnchors
      .filter(anchor => anchor.targetSoulId === soulId);
  }

  static anchorFragmentToUnit(options: AnchorFragmentOptions): NoegenesisAnchorResult {
    const state = NoegenesisMemoryEngine.getState(options);
    const now = getNow(options);
    const fragment = state.consciousnessPool.find(candidate => candidate.id === options.fragmentId);

    if (!fragment) {
      return {
        anchored: false,
        reason: 'fragment_not_found',
        stability: NoegenesisMemoryEngine.calculateFractalStability(state.memoryAnchors),
        state,
      };
    }

    const duplicate = state.memoryAnchors.find(anchor =>
      anchor.fragmentId === options.fragmentId &&
      anchor.targetSoulId === options.targetSoulId &&
      anchor.status !== 'severed',
    );

    if (duplicate) {
      return {
        anchored: false,
        reason: 'duplicate_anchor',
        anchor: duplicate,
        stability: NoegenesisMemoryEngine.calculateFractalStability(state.memoryAnchors),
        state,
      };
    }

    const stabilityCost = getAnchorBaseCost(fragment);
    const anchor: MemoryAnchor = {
      id: `anchor_${hashText(`${options.fragmentId}:${options.targetSoulId}:${now}`)}`,
      fragmentId: options.fragmentId,
      targetSoulId: options.targetSoulId,
      targetLineageId: options.targetLineageId,
      targetBodyId: options.targetBodyId,
      status: 'active',
      stabilityCost,
      instabilityScore: stabilityCost,
      anchoredAt: now,
      anchoredBy: 'player',
    };
    const nextAnchors = [anchor, ...state.memoryAnchors];
    const stability = NoegenesisMemoryEngine.calculateFractalStability(nextAnchors);
    const event: NoegenesisMemoryEvent = {
      id: `noe_evt_${hashText(`${anchor.id}:anchor:${stability.fractalStability}`)}`,
      type: fragment.genesisEchoLevel ? 'genesis_echo' : 'memory_absorbed',
      message: '[NOEGENESIS] Sutura de memoria activa.',
      detail: [
        `Fragmento anclado: ${fragment.id}`,
        `SoulId receptor: ${options.targetSoulId}`,
        `Costo de estabilidad: -${stabilityCost.toFixed(0)}%`,
        `Estabilidad Fractal: ${stability.fractalStability.toFixed(2)}%`,
      ].join('\n'),
      fragmentId: fragment.id,
      sourceSoulId: fragment.sourceSoulId,
      sourceLineageId: fragment.sourceLineageId,
      sourceBodyId: fragment.sourceBodyId,
      tacticalTrait: fragment.tacticalTrait,
      genesisEchoLevel: fragment.genesisEchoLevel,
      genesisInterference: fragment.genesisInterference,
      genesisVoicePhase: fragment.genesisVoicePhase,
      genesisReconstruction: state.genesisReconstruction,
      narrativeWeight: fragment.genesisEchoLevel ? 8 : 4,
      createdAt: now,
    };
    const nextState: NoegenesisMemoryState = {
      ...state,
      memoryAnchors: nextAnchors,
      recentNoegenesisEvents: [event, ...state.recentNoegenesisEvents].slice(0, 24),
      updatedAt: now,
    };

    ConsciousnessPool.saveState(nextState, options.storage);

    return {
      anchored: true,
      reason: 'anchored',
      anchor,
      event,
      stability,
      state: nextState,
    };
  }

  static ensureUnitIdentity<T extends {
    id: string;
    classId?: string;
    name?: string;
    soulId?: SoulId;
    lineageId?: LineageId;
    bodyId?: BodyId;
  }>(unit: T, options?: EngineOptions): { soulId: SoulId; lineageId: LineageId; bodyId: BodyId } {
    const now = getNow(options);
    const random = getRandom(options);
    const classSeed = unit.classId || unit.id;
    const nameSeed = unit.name || unit.id;

    if (!unit.soulId) unit.soulId = makeId('S', `${unit.id}:${classSeed}:soul`, now, random);
    if (!unit.lineageId) unit.lineageId = makeId('L', `${classSeed}:lineage`, now, random);
    if (!unit.bodyId) unit.bodyId = makeId('CHS', `${unit.id}:${nameSeed}:body`, now, random);

    return {
      soulId: unit.soulId,
      lineageId: unit.lineageId,
      bodyId: unit.bodyId,
    };
  }

  static clearDeathLock(unit: RobotState): void {
    delete (unit as RobotState & Record<string, unknown>)[RUNTIME_DEATH_LOCK];
  }

  static recordUnitDeath(unit: RobotState, options?: RecordUnitDeathOptions): NoegenesisRecordResult {
    const state = NoegenesisMemoryEngine.getState(options);

    if (unit.team !== 'player') {
      return { recorded: false, reason: 'ignored_non_player', state };
    }
    if (unit.isSummon || unit.parentId) {
      return { recorded: false, reason: 'ignored_summon', state };
    }

    const hadDeepIdentity = Boolean(unit.soulId && unit.lineageId);
    const identity = NoegenesisMemoryEngine.ensureUnitIdentity(unit, options);
    const deathEventId = buildDeathEventId(unit, identity, options);
    const runtimeLock = (unit as RobotState & Record<string, unknown>)[RUNTIME_DEATH_LOCK];

    if (runtimeLock || state.registeredDeathEvents.includes(deathEventId)) {
      return { recorded: false, reason: 'duplicate_death_event', state };
    }

    const now = getNow(options);
    const tacticalTrait = inferTacticalTrait(unit);
    const traumaTag = inferTraumaTag(unit);
    const rawGenesisSignal = GenesisReconstructionEngine.calculateDeathSignal({
      eventType: 'death',
      trauma: unit.trauma,
      morale: unit.morale,
      damageTaken: unit.battleStats?.damageTaken,
      kills: unit.battleStats?.kills,
      hasDeepIdentity: hadDeepIdentity,
    });
    const genesisSignal = GenesisReconstructionEngine.applyBattleCap(
      rawGenesisSignal,
      getBattleGenesisGain(state, options?.battleId),
    );
    const narrativeWeight = getNarrativeWeight(unit, hadDeepIdentity, genesisSignal);
    const projectedGenesis = GenesisReconstructionEngine.advance(state.genesisReconstruction, genesisSignal);
    const echo = GenesisEchoEngine.evaluate({
      bodyId: identity.bodyId,
      soulId: identity.soulId,
      unitName: unit.name,
      tacticalTrait,
      genesisReconstruction: projectedGenesis,
      genesisSignal,
      narrativeWeight,
      trauma: unit.trauma,
      morale: unit.morale,
      kills: unit.battleStats?.kills,
      random: () => getRandom(options),
    });
    const fragment: ConsciousnessFragment = {
      id: `frag_${hashText(`${deathEventId}:${identity.soulId}:${now}`)}`,
      sourceSoulId: identity.soulId,
      sourceLineageId: identity.lineageId,
      sourceBodyId: identity.bodyId,
      sourceUnitId: unit.id,
      sourceUnitName: unit.name,
      sourceClassId: unit.classId,
      eventType: 'death',
      memoryText: `Memoria preservada de ${unit.name}: ${tacticalTrait}.`,
      tacticalTrait,
      traumaTag,
      genesisSignal,
      genesisEchoLevel: echo.echoLevel,
      genesisInterference: echo.interference,
      genesisVoicePhase: echo.voicePhase,
      battleId: options?.battleId,
      createdAt: now,
      metadata: {
        damageTaken: Math.round(unit.battleStats?.damageTaken ?? 0),
        kills: unit.battleStats?.kills ?? 0,
        morale: Number((unit.morale ?? 1).toFixed(2)),
        trauma: Number((unit.trauma ?? 0).toFixed(2)),
        genesisVoicePhase: echo.voicePhase,
        genesisEchoLineId: echo.lineId ?? null,
      },
    };
    const nextGenesis = projectedGenesis;
    const eventDetail = [
      `BodyId perdido: ${identity.bodyId}`,
      `SoulId preservado: ${identity.soulId}`,
      `Fragmento: "${tacticalTrait}"`,
      ...(echo.interference ? [`Interferencia: "${echo.interference}"`] : []),
      formatGenesisSignalLine(genesisSignal),
    ].join('\n');
    const event: NoegenesisMemoryEvent = {
      id: `noe_evt_${hashText(`${fragment.id}:${nextGenesis}`)}`,
      type: echo.shouldContaminate || genesisSignal >= 0.2 ? 'genesis_echo' : 'fragment_preserved',
      message: '[NOEGENESIS] Fragmento preservado.',
      detail: eventDetail,
      fragmentId: fragment.id,
      sourceSoulId: identity.soulId,
      sourceLineageId: identity.lineageId,
      sourceBodyId: identity.bodyId,
      tacticalTrait,
      genesisDelta: genesisSignal,
      genesisEchoLevel: echo.echoLevel,
      genesisInterference: echo.interference,
      genesisVoicePhase: echo.voicePhase,
      genesisReconstruction: nextGenesis,
      narrativeWeight: narrativeWeight + (echo.shouldContaminate ? 3 : 0),
      battleId: options?.battleId,
      createdAt: now,
    };

    const nextState = ConsciousnessPool.withFragment(
      {
        ...state,
        genesisReconstruction: nextGenesis,
      },
      fragment,
      event,
      deathEventId,
    );

    ConsciousnessPool.saveState(nextState, options?.storage);
    (unit as RobotState & Record<string, unknown>)[RUNTIME_DEATH_LOCK] = deathEventId;

    return {
      recorded: true,
      reason: 'recorded',
      fragment,
      event,
      state: nextState,
    };
  }
}
