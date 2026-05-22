import assert from 'node:assert/strict';
import { test } from 'node:test';
import { NoegenesisMemoryEngine } from './NoegenesisMemoryEngine';
import { ConsciousnessPool } from './ConsciousnessPool';
import type { RobotState } from '../../types';
import type { ConsciousnessFragment, MemoryAnchor } from './NoegenesisTypes';

class MemoryStorage {
  private readonly data = new Map<string, string>();

  get length() {
    return this.data.size;
  }

  clear() {
    this.data.clear();
  }

  getItem(key: string) {
    return this.data.get(key) ?? null;
  }

  key(index: number) {
    return Array.from(this.data.keys())[index] ?? null;
  }

  removeItem(key: string) {
    this.data.delete(key);
  }

  setItem(key: string, value: string) {
    this.data.set(key, value);
  }
}

function makeUnit(overrides: Partial<RobotState> = {}): RobotState {
  return {
    id: 'player_veyr',
    classId: 'veyr',
    name: 'Veyr-03',
    health: 120,
    speed: 2,
    damage: 15,
    cooldown: 40,
    color: '#22d3ee',
    aggressiveness: 0.7,
    evasion: 0.35,
    radius: 14,
    team: 'player',
    x: 10,
    y: 20,
    angle: 0,
    currentHealth: 0,
    currentCooldown: 0,
    state: 'ACTIVE',
    behaviors: [],
    organs: [],
    energy: 70,
    maxEnergy: 100,
    resonanceLevel: 1,
    battleStats: {
      kills: 0,
      deaths: 1,
      damageDealt: 35,
      damageTaken: 180,
      abilitiesUsed: {},
    },
    recentActions: [],
    currentActionWindow: 0,
    lastKillsInWindow: 0,
    lastDamageDealtInWindow: 0,
    lastDamageTakenInWindow: 0,
    lastKnockbackDealtInWindow: 0,
    ...overrides,
  } as RobotState;
}

test('records one persistent player death fragment and advances the G core once', () => {
  const storage = new MemoryStorage();
  const unit = makeUnit({ trauma: 2, morale: 0.15 });

  const first = NoegenesisMemoryEngine.recordUnitDeath(unit, {
    storage,
    battleId: 'battle-red',
    deathEventId: 'death:battle-red:body-1',
    now: () => 1000,
    random: () => 0.12,
  });

  assert.equal(first.recorded, true);
  assert.equal(first.fragment?.eventType, 'death');
  assert.equal(first.fragment?.sourceSoulId, unit.soulId);
  assert.equal(first.fragment?.sourceLineageId, unit.lineageId);
  assert.ok(first.fragment?.genesisSignal);
  assert.equal(first.state.consciousnessPool.length, 1);
  assert.equal(first.state.recentNoegenesisEvents.length, 1);
  assert.ok(first.state.genesisReconstruction > 0);

  const second = NoegenesisMemoryEngine.recordUnitDeath(unit, {
    storage,
    battleId: 'battle-red',
    deathEventId: 'death:battle-red:body-1',
    now: () => 2000,
    random: () => 0.88,
  });

  assert.equal(second.recorded, false);
  assert.equal(second.reason, 'duplicate_death_event');
  assert.equal(second.state.consciousnessPool.length, 1);
  assert.equal(second.state.genesisReconstruction, first.state.genesisReconstruction);

  const reloaded = NoegenesisMemoryEngine.getState({ storage });
  assert.equal(reloaded.consciousnessPool.length, 1);
  assert.equal(reloaded.recentNoegenesisEvents[0].fragmentId, first.fragment?.id);
});

test('ignores enemy units and summons during the intimate memory phase', () => {
  const storage = new MemoryStorage();

  const enemy = NoegenesisMemoryEngine.recordUnitDeath(makeUnit({ team: 'enemy' }), {
    storage,
    battleId: 'battle-red',
  });
  const summon = NoegenesisMemoryEngine.recordUnitDeath(makeUnit({ isSummon: true, parentId: 'player_veyr' }), {
    storage,
    battleId: 'battle-red',
  });

  assert.equal(enemy.recorded, false);
  assert.equal(enemy.reason, 'ignored_non_player');
  assert.equal(summon.recorded, false);
  assert.equal(summon.reason, 'ignored_summon');
  assert.equal(NoegenesisMemoryEngine.getState({ storage }).consciousnessPool.length, 0);
});

test('stores all battle fragments but exposes only two quiet highlights', () => {
  const storage = new MemoryStorage();

  for (let index = 0; index < 5; index += 1) {
    const unit = makeUnit({
      id: `player_${index}`,
      classId: `lineage_${index}`,
      name: `Unidad-${index}`,
      soulId: index === 0 ? 'S-VETERAN' : undefined,
      bodyId: `CHS-${index}`,
      lineageId: `L-${index}`,
      evasion: 0.2 + index * 0.18,
      trauma: index,
      morale: index === 4 ? 0.1 : 0.8,
      battleStats: {
        kills: index,
        deaths: 1,
        damageDealt: 40 * index,
        damageTaken: 120 + index * 160,
        abilitiesUsed: {},
      },
    });

    NoegenesisMemoryEngine.recordUnitDeath(unit, {
      storage,
      battleId: 'battle-quiet',
      deathEventId: `death:battle-quiet:CHS-${index}:1`,
      now: () => 3000 + index,
      random: () => 0.2 + index * 0.01,
    });
  }

  const state = NoegenesisMemoryEngine.getState({ storage });
  const highlights = NoegenesisMemoryEngine.getPostBattleHighlights({
    storage,
    since: 2500,
    limit: 2,
  });

  assert.equal(state.consciousnessPool.length, 5);
  assert.ok(state.genesisReconstruction <= 0.3);
  assert.equal(highlights.length, 2);
  assert.ok(highlights.some(event => event.sourceSoulId === 'S-VETERAN'));
});

test('visible death events carry body, soul, fragment, and a quiet echo value', () => {
  const storage = new MemoryStorage();
  const unit = makeUnit({
    bodyId: 'CHS-092',
    soulId: 'S-14A9',
    lineageId: 'L-NOX/03',
    battleStats: {
      kills: 0,
      deaths: 1,
      damageDealt: 0,
      damageTaken: 500,
      abilitiesUsed: {},
    },
  });

  const result = NoegenesisMemoryEngine.recordUnitDeath(unit, {
    storage,
    battleId: 'battle-identity',
    deathEventId: 'death:battle-identity:CHS-092:1',
    now: () => 9000,
    random: () => 0.5,
  });

  assert.equal(result.recorded, true);
  assert.match(result.event?.detail ?? '', /BodyId perdido: CHS-092/);
  assert.match(result.event?.detail ?? '', /SoulId preservado: S-14A9/);
  assert.match(result.event?.detail ?? '', /Fragmento: "/);
  assert.ok((result.event?.genesisDelta ?? 1) <= 0.2);
});

test('capped battle echoes read as traces instead of zero percent progress', () => {
  const storage = new MemoryStorage();
  storage.setItem('consciousnessPool', JSON.stringify([
    {
      id: 'frag-existing-cap',
      sourceSoulId: 'S-OLD',
      sourceLineageId: 'L-OLD',
      sourceUnitId: 'old-unit',
      sourceUnitName: 'Old Unit',
      eventType: 'death',
      genesisSignal: 0.3,
      battleId: 'battle-capped',
      createdAt: 1,
    },
  ]));
  const unit = makeUnit({
    bodyId: 'CHS-CAPPED',
    soulId: 'S-CAPPED',
    lineageId: 'L-CAPPED',
  });

  const result = NoegenesisMemoryEngine.recordUnitDeath(unit, {
    storage,
    battleId: 'battle-capped',
    deathEventId: 'death:battle-capped:CHS-CAPPED:1',
    now: () => 9500,
    random: () => 0.5,
  });

  assert.equal(result.recorded, true);
  assert.equal(result.event?.genesisDelta, 0);
  assert.doesNotMatch(result.event?.detail ?? '', /\+0\.00%/);
  assert.match(result.event?.detail ?? '', /Eco G: traza detectada/);
});

test('rare Genesis echo level 1 contaminates a preserved memory without changing combat data', () => {
  const storage = new MemoryStorage();
  storage.setItem('genesisReconstruction', '45');

  const unit = makeUnit({
    bodyId: 'CHS-ECHO',
    soulId: 'S-ECHO',
    lineageId: 'L-ECHO',
    trauma: 4,
    morale: 0.1,
    battleStats: {
      kills: 3,
      deaths: 1,
      damageDealt: 900,
      damageTaken: 800,
      abilitiesUsed: {},
    },
  });

  const result = NoegenesisMemoryEngine.recordUnitDeath(unit, {
    storage,
    battleId: 'battle-echo',
    deathEventId: 'death:battle-echo:CHS-ECHO:1',
    now: () => 12_000,
    random: () => 0.01,
  });

  assert.equal(result.recorded, true);
  assert.equal(result.event?.type, 'genesis_echo');
  assert.equal(result.event?.genesisEchoLevel, 1);
  assert.equal(result.fragment?.genesisEchoLevel, 1);
  assert.equal(result.fragment?.genesisVoicePhase, 'emergent_personality');
  assert.match(result.event?.detail ?? '', /Interferencia: "/);
  assert.ok(result.fragment?.genesisInterference);
  assert.equal(result.fragment?.eventType, 'death');
  assert.equal(result.fragment?.sourceSoulId, 'S-ECHO');
});

test('post-battle highlights do not repeat the same soul or body', () => {
  const storage = new MemoryStorage();

  const firstDeath = makeUnit({
    id: 'player_repeat',
    name: 'Veyr-Repetido',
    soulId: 'S-REPEAT',
    bodyId: 'CHS-REPEAT',
    lineageId: 'L-REPEAT',
    morale: 0.1,
    battleStats: {
      kills: 0,
      deaths: 1,
      damageDealt: 0,
      damageTaken: 500,
      abilitiesUsed: {},
    },
  });
  const secondDeath = makeUnit({
    id: 'player_repeat',
    name: 'Veyr-Repetido',
    soulId: 'S-REPEAT',
    bodyId: 'CHS-REPEAT',
    lineageId: 'L-REPEAT',
    trauma: 4,
    battleStats: {
      kills: 2,
      deaths: 2,
      damageDealt: 100,
      damageTaken: 700,
      abilitiesUsed: {},
    },
  });
  const otherUnit = makeUnit({
    id: 'player_other',
    name: 'Nox-Otro',
    soulId: 'S-OTHER',
    bodyId: 'CHS-OTHER',
    lineageId: 'L-OTHER',
    battleStats: {
      kills: 0,
      deaths: 1,
      damageDealt: 0,
      damageTaken: 240,
      abilitiesUsed: {},
    },
  });

  NoegenesisMemoryEngine.recordUnitDeath(firstDeath, {
    storage,
    battleId: 'battle-unique',
    deathEventId: 'death:battle-unique:CHS-REPEAT:1',
    now: () => 10_000,
    random: () => 0.2,
  });
  NoegenesisMemoryEngine.clearDeathLock(secondDeath);
  NoegenesisMemoryEngine.recordUnitDeath(secondDeath, {
    storage,
    battleId: 'battle-unique',
    deathEventId: 'death:battle-unique:CHS-REPEAT:2',
    now: () => 10_100,
    random: () => 0.21,
  });
  NoegenesisMemoryEngine.recordUnitDeath(otherUnit, {
    storage,
    battleId: 'battle-unique',
    deathEventId: 'death:battle-unique:CHS-OTHER:1',
    now: () => 10_200,
    random: () => 0.22,
  });

  const state = NoegenesisMemoryEngine.getState({ storage });
  const highlights = NoegenesisMemoryEngine.getPostBattleHighlights({
    storage,
    since: 9000,
    limit: 2,
  });

  assert.equal(state.consciousnessPool.length, 3);
  assert.equal(highlights.length, 2);
  assert.equal(new Set(highlights.map(event => event.sourceSoulId)).size, 2);
  assert.equal(new Set(highlights.map(event => event.sourceBodyId)).size, 2);
});

test('calculates fractal stability from active anchors and ignores dormant links', () => {
  const anchors: MemoryAnchor[] = [
    {
      id: 'anchor-normal',
      fragmentId: 'frag-normal',
      targetSoulId: 'S-1',
      status: 'active',
      stabilityCost: 10,
      instabilityScore: 10,
      anchoredAt: 1,
      anchoredBy: 'player',
    },
    {
      id: 'anchor-echo',
      fragmentId: 'frag-echo',
      targetSoulId: 'S-1',
      status: 'active',
      stabilityCost: 25,
      instabilityScore: 25,
      anchoredAt: 2,
      anchoredBy: 'player',
    },
    {
      id: 'anchor-dormant',
      fragmentId: 'frag-dormant',
      targetSoulId: 'S-2',
      status: 'dormant',
      stabilityCost: 25,
      instabilityScore: 25,
      anchoredAt: 3,
      anchoredBy: 'genesis',
    },
  ];

  const stability = NoegenesisMemoryEngine.calculateFractalStability(anchors);

  assert.equal(stability.activeAnchorCount, 2);
  assert.equal(stability.totalStabilityCost, 40);
  assert.equal(stability.fractalStability, 60);
  assert.equal(stability.fractureWarning, false);
});

test('anchors a pool fragment to a unit soul and persists fractal stability', () => {
  const storage = new MemoryStorage();
  const unit = makeUnit({
    soulId: 'S-TARGET',
    lineageId: 'L-TARGET',
    bodyId: 'CHS-TARGET',
  });
  const death = NoegenesisMemoryEngine.recordUnitDeath(unit, {
    storage,
    battleId: 'battle-anchor',
    deathEventId: 'death:battle-anchor:CHS-TARGET:1',
    now: () => 20_000,
    random: () => 0.9,
  });

  const result = NoegenesisMemoryEngine.anchorFragmentToUnit({
    fragmentId: death.fragment?.id ?? '',
    targetSoulId: 'S-TARGET',
    targetLineageId: 'L-TARGET',
    targetBodyId: 'CHS-TARGET',
    storage,
    now: () => 21_000,
  });

  assert.equal(result.anchored, true);
  assert.equal(result.anchor?.status, 'active');
  assert.equal(result.anchor?.stabilityCost, 10);
  assert.equal(result.stability.fractalStability, 90);
  assert.equal(NoegenesisMemoryEngine.getState({ storage }).memoryAnchors.length, 1);
});

test('previews suturing cost with saturation before anchoring a fragment', () => {
  const activeAnchor: MemoryAnchor = {
    id: 'anchor-existing',
    fragmentId: 'frag-existing',
    targetSoulId: 'S-TARGET',
    status: 'active',
    stabilityCost: 10,
    instabilityScore: 10,
    anchoredAt: 1,
    anchoredBy: 'player',
  };
  const echoFragment: ConsciousnessFragment = {
    id: 'frag-echo-preview',
    sourceSoulId: 'S-SOURCE',
    sourceLineageId: 'L-SOURCE',
    sourceBodyId: 'CHS-SOURCE',
    sourceUnitId: 'unit-source',
    sourceUnitName: 'Unidad Fuente',
    eventType: 'death',
    tacticalTrait: 'Eco tactico residual',
    genesisEchoLevel: 1,
    createdAt: 2,
  };

  const preview = NoegenesisMemoryEngine.previewAnchorStability({
    fragment: echoFragment,
    targetSoulId: 'S-TARGET',
    anchors: [activeAnchor],
  });

  assert.equal(preview.baseCost, 25);
  assert.equal(preview.saturationCost, 5);
  assert.equal(preview.totalCost, 30);
  assert.equal(preview.projectedStability.fractalStability, 60);
});

test('warns about matrix fracture below fifteen percent without pruning anchors yet', () => {
  const anchors: MemoryAnchor[] = Array.from({ length: 4 }, (_, index) => ({
    id: `anchor-${index}`,
    fragmentId: `frag-${index}`,
    targetSoulId: 'S-OVERLOAD',
    status: 'active',
    stabilityCost: 25,
    instabilityScore: 25,
    anchoredAt: index,
    anchoredBy: 'player',
  }));

  const stability = NoegenesisMemoryEngine.calculateFractalStability(anchors);

  assert.equal(stability.fractalStability, 0);
  assert.equal(stability.fractureWarning, true);
  assert.equal(NoegenesisMemoryEngine.checkMatrixFracture(stability.fractalStability, anchors), true);
  assert.equal(anchors.every(anchor => anchor.status === 'active'), true);
});

test('sedates unstable active anchors until fractal stability recovers without severing memories', () => {
  const storage = new MemoryStorage();
  const anchors: MemoryAnchor[] = Array.from({ length: 4 }, (_, index) => ({
    id: `anchor-overload-${index}`,
    fragmentId: `frag-overload-${index}`,
    targetSoulId: 'S-OVERLOAD',
    status: 'active',
    stabilityCost: 25,
    instabilityScore: 25,
    anchoredAt: index,
    anchoredBy: 'player',
  }));
  ConsciousnessPool.saveState({
    ...ConsciousnessPool.emptyState(10_000),
    memoryAnchors: anchors,
  }, storage);

  const result = NoegenesisMemoryEngine.sedateUnstableAnchors({
    storage,
    now: () => 11_000,
    targetStability: 40,
  });
  const saved = NoegenesisMemoryEngine.getState({ storage });

  assert.equal(result.sedated, true);
  assert.equal(result.sedatedAnchors.length, 2);
  assert.equal(result.after.fractalStability, 45);
  assert.equal(saved.memoryAnchors.filter(anchor => anchor.status === 'dormant').length, 2);
  assert.equal(saved.memoryAnchors.filter(anchor => anchor.status === 'severed').length, 0);
  assert.equal(saved.memoryAnchors.filter(anchor => anchor.status === 'active').length, 2);
  assert.equal(saved.recentNoegenesisEvents[0].message, '[NOEGENESIS] Poda autonoma preventiva.');
  assert.match(saved.recentNoegenesisEvents[0].detail ?? '', /Anclajes sedados: 2/);
});
