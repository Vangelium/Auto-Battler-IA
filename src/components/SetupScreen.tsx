import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  Plus, Play, Info, Trash2, Copy, Save, X, Cpu,
  Zap, Crosshair, BarChart3, Terminal, Activity,
  Dna, Microscope, AlertTriangle, ShieldCheck, Layers, Database,
  Lock, Check, Settings, RotateCw
} from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { RobotConfig, RobotState, WeaponTarjetKind, WeaponTarjetId } from '../types';
import { ROBOT_CONFIGS, SHOP_CATALOG, PROTECTIONS, WEAPONS, MOVEMENTS } from '../constants';
import { UnitIdentity, UnitIdentityManager, TRAIT_CATALOG } from '../utils/UnitIdentityManager';
import {
  ViveroLogEntry,
  generateViveroLog,
  computeViveroState
} from '../utils/NarrativeEngine';
import IncubatorArena from './IncubatorArena';
import PartsSelectorModal from './PartsSelectorModal';
import { PARTS_DB } from '../data/partsData';
import { applyPartsToConfig, normalizePartId } from '../utils/buildRobot';
import { readDoctrineReadoutForClass, type DoctrineSignalReadout } from '../ai/DoctrineReadout';
import {
  cycleWeaponTarjet,
  getWeaponReadout,
  installWeaponTarjet,
  getCompatibleTarjetsForFrame,
  resolveWeaponFrame,
  upgradeWeaponTarjetLevel,
  WEAPON_TARJETS,
} from '../game/WeaponTarjetEngine';
import {
  DeploymentSlotId,
  normalizeDeploymentSlots,
  readBrowserDeploymentSlots,
  writeDeploymentSlots,
} from '../utils/deploymentSlots';
import { ComboSynthesizer } from '../ai/ComboSynthesizer';
import type { ComboTacticalContext } from '../ai/ComboContextMemory';
import {
  COMBO_DOCTRINE_DIRECTIVE_LABELS,
  setComboDoctrineDirective,
  type ComboDoctrineDirectiveMode,
} from '../ai/DoctrineDirectiveEngine';
import { NoegenesisMemoryEngine } from '../systems/noegenesis/NoegenesisMemoryEngine';
import { FractalInheritanceEngine } from '../systems/noegenesis/FractalInheritanceEngine';
import type { AIReactionWeights, ComboDefinition } from '../types';
import type {
  ConsciousnessFragment,
  FractalStabilityReport,
  MemoryAnchor,
  NoegenesisMemoryEvent,
} from '../systems/noegenesis/NoegenesisTypes';

interface SetupScreenProps {
  onDeploy: (units: RobotConfig[]) => void;
  dataShards: number;
  customConfigs: RobotConfig[];
  playerInventory?: string[];
  onBuyItem?: (itemId: string, price: number) => boolean;
  onOpenWorkshop: (base: RobotConfig) => void;
  onSaveCustomConfig: (config: RobotConfig, cost: number) => void;
  onDeleteCustomConfig: (id: string, refund: number) => void;
  onUpdateCustomConfig: (config: RobotConfig) => void;
  onViewHistory: () => void;
  sessionConfig: { robotId: string | null; gameMode: 'duel' | 'chaos' | 'squad' };
  onChangeSessionConfig: (config: any) => void;
}

interface RobotBuild {
  parts: { sistema: string | null; arma: string | null; movimiento: string | null };
}

const MAX_DEPLOYMENT_SLOTS = 5;
const VIVERO_RELEASED_KEY = 'vivero_released_units';
const DOCTRINE_DIRECTIVE_MODES: ComboDoctrineDirectiveMode[] = ['auto', 'prefer', 'avoid'];
type ViveroPanel = 'units' | 'pool' | 'unit' | 'deploy' | null;

interface NoegenesisViveroSignal {
  event?: NoegenesisMemoryEvent;
  reconstruction: number;
  poolSize: number;
  fragments: ConsciousnessFragment[];
  latestFragment?: ConsciousnessFragment;
  memoryAnchors: MemoryAnchor[];
  fractalStability: FractalStabilityReport;
}

function readNoegenesisViveroSignal(): NoegenesisViveroSignal {
  const state = NoegenesisMemoryEngine.getState();
  const fractalStability = NoegenesisMemoryEngine.calculateFractalStability(state.memoryAnchors);
  return {
    event: state.recentNoegenesisEvents[0],
    reconstruction: state.genesisReconstruction,
    poolSize: state.consciousnessPool.length,
    fragments: state.consciousnessPool,
    latestFragment: state.consciousnessPool[0],
    memoryAnchors: state.memoryAnchors,
    fractalStability,
  };
}

function getUnitObservation(robot: RobotConfig, identity: UnitIdentity | null): string {
  const psychology = identity?.psychologicalState;
  if (robot.inheritedMemory) return 'Responde a una memoria antigua estabilizada por Noegenesis.';
  if (psychology?.dominantMood === 'TRAUMATIZED' || (psychology?.stress || 0) > 0.72) {
    return 'Presenta ruido cognitivo y busca patrones de resguardo.';
  }
  if ((robot.morale ?? psychology?.confidence ?? 1) < 0.35) return 'Mantiene operacion, pero su campo emocional esta bajo.';
  if (robot.chassisType === 'heavy') return 'Se ancla cerca del nucleo y protege la capa interior.';
  if (robot.chassisType === 'light') return 'Orbita con cautela y corrige rutas antes de exponerse.';
  return 'Patron estable. Noegenesis no detecta anomalia critica.';
}

export default function SetupScreen({
  onDeploy,
  dataShards,
  customConfigs,
  onOpenWorkshop,
  onSaveCustomConfig,
  onDeleteCustomConfig,
  onUpdateCustomConfig,
  onViewHistory,
  sessionConfig,
  onChangeSessionConfig
}: SetupScreenProps) {
  // --- States ---
  const selectedRobotId = sessionConfig.robotId;
  const gameMode = sessionConfig.gameMode;
  const [activeModalSlot, setActiveModalSlot] = useState<'SISTEMA' | 'ARMA' | 'MOVIMIENTO' | null>(null);
  const [build, setBuild] = useState<RobotBuild | null>(null);
  const [deploymentSlots, setDeploymentSlots] = useState<DeploymentSlotId[]>(() =>
    readBrowserDeploymentSlots(customConfigs.map(robot => robot.id), MAX_DEPLOYMENT_SLOTS),
  );
  const [activeDeploymentSlot, setActiveDeploymentSlot] = useState(0);
  const [releasedViveroIds, setReleasedViveroIds] = useState<string[]>(() => {
    try {
      const raw = localStorage.getItem(VIVERO_RELEASED_KEY);
      return raw ? JSON.parse(raw) : [];
    } catch {
      return [];
    }
  });
  const [isViveroDropTarget, setIsViveroDropTarget] = useState(false);
  const [activeViveroPanel, setActiveViveroPanel] = useState<ViveroPanel>(null);
  const [identities, setIdentities] = useState<Record<string, UnitIdentity>>({});
  const [viveroLogs, setViveroLogs] = useState<ViveroLogEntry[]>([]);
  const [noegenesisSignal, setNoegenesisSignal] = useState<NoegenesisViveroSignal>(() =>
    readNoegenesisViveroSignal(),
  );
  const [selectedAnchorFragmentId, setSelectedAnchorFragmentId] = useState<string | null>(null);
  const [sutureFeedback, setSutureFeedback] = useState<'anchored' | 'sedated' | null>(null);
  const [activeTarjetSlotIndex, setActiveTarjetSlotIndex] = useState<number | null>(null);
  const [activeTarjetCategory, setActiveTarjetCategory] = useState<WeaponTarjetKind>('payload');
  const [doctrineEditorVersion, setDoctrineEditorVersion] = useState(0);
  const logEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setActiveTarjetSlotIndex(null);
  }, [selectedRobotId]);

  const selectedRobot = useMemo(() =>
    customConfigs.find(r => r.id === selectedRobotId) || null,
  [customConfigs, selectedRobotId]);

  const selectedIdentity = selectedRobot ? identities[selectedRobot.classId] : null;
  const deploymentUnits = useMemo(
    () => deploymentSlots.map(id => customConfigs.find(robot => robot.id === id) || null),
    [customConfigs, deploymentSlots],
  );
  const assignedDeploymentCount = deploymentUnits.filter(Boolean).length;
  const activeDeploymentUnit = deploymentUnits[activeDeploymentSlot];
  const releasedViveroIdSet = useMemo(() => new Set(releasedViveroIds), [releasedViveroIds]);
  const releasedViveroRobots = useMemo(
    () => customConfigs.filter(robot => releasedViveroIdSet.has(robot.id)),
    [customConfigs, releasedViveroIdSet],
  );

  // --- Effects ---
  useEffect(() => {
    const raw = localStorage.getItem('unit_identities');
    if (raw) setIdentities(JSON.parse(raw));
  }, []);

  useEffect(() => {
    setDeploymentSlots(prev => {
      const knownIds = new Set(customConfigs.map(robot => robot.id));
      const next = normalizeDeploymentSlots(prev, knownIds, MAX_DEPLOYMENT_SLOTS);

      if (selectedRobotId && knownIds.has(selectedRobotId) && next.every(id => id === null)) {
        next[0] = selectedRobotId;
      }

      return next.every((id, index) => id === prev[index]) ? prev : next;
    });
  }, [customConfigs, selectedRobotId]);

  useEffect(() => {
    writeDeploymentSlots(deploymentSlots);
  }, [deploymentSlots]);

  useEffect(() => {
    setReleasedViveroIds(prev => {
      const knownIds = new Set(customConfigs.map(robot => robot.id));
      const next = prev.filter(id => knownIds.has(id));
      if (next.length !== prev.length) {
        localStorage.setItem(VIVERO_RELEASED_KEY, JSON.stringify(next));
      }
      return next.length === prev.length ? prev : next;
    });
  }, [customConfigs]);

  useEffect(() => {
    if (selectedRobot && !build) {
      setBuild({
        parts: {
          sistema: normalizePartId(selectedRobot.parts?.system) || null,
          arma: normalizePartId(selectedRobot.parts?.weapon) || null,
          movimiento: normalizePartId(selectedRobot.parts?.movement) || null
        }
      });
    }
  }, [selectedRobot, build]);

  // Log auto-scroll
  useEffect(() => {
    logEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [viveroLogs]);

  useEffect(() => {
    const syncNoegenesisSignal = () => setNoegenesisSignal(readNoegenesisViveroSignal());
    syncNoegenesisSignal();
    const interval = window.setInterval(syncNoegenesisSignal, 5000);
    return () => window.clearInterval(interval);
  }, [customConfigs.length]);

  useEffect(() => {
    if (
      selectedAnchorFragmentId &&
      !noegenesisSignal.fragments.some(fragment => fragment.id === selectedAnchorFragmentId)
    ) {
      setSelectedAnchorFragmentId(null);
    }
  }, [noegenesisSignal.fragments, selectedAnchorFragmentId]);

  useEffect(() => {
    if (!sutureFeedback) return;
    const timeout = window.setTimeout(() => setSutureFeedback(null), 2400);
    return () => window.clearTimeout(timeout);
  }, [sutureFeedback]);

  // Narrative Simulation
  useEffect(() => {
    const idList = Object.values(identities) as UnitIdentity[];
    const state = computeViveroState(idList);

    const interval = setInterval(() => {
      const entry = generateViveroLog(idList, state === 'alert' || state === 'corrupted');
      setViveroLogs(prev => [...prev, entry].slice(-20));
    }, 12000 + Math.random() * 5000);

    // Initial logs
    if (viveroLogs.length === 0) {
      setViveroLogs(Array.from({ length: 3 }, () => generateViveroLog(idList)));
    }

    return () => clearInterval(interval);
  }, [identities]);

  // --- Handlers ---
  const setSelectedRobotId = (id: string | null) => {
    setBuild(null); // Reset build when changing robot
    onChangeSessionConfig({ ...sessionConfig, robotId: id });
  };

  const assignRobotToActiveSlot = (robotId: string) => {
    setDeploymentSlots(prev => prev.map((id, index) => {
      const existingSlot = prev.findIndex(slotId => slotId === robotId);
      const firstEmptySlot = prev.findIndex(slotId => slotId === null);
      const targetSlot = existingSlot >= 0
        ? existingSlot
        : prev[activeDeploymentSlot] === null
          ? activeDeploymentSlot
          : firstEmptySlot >= 0
            ? firstEmptySlot
            : activeDeploymentSlot;

      if (index === targetSlot) return robotId;
      return id === robotId ? null : id;
    }));
    setSelectedRobotId(robotId);
  };

  const handleSelectDeploymentSlot = (index: number) => {
    setActiveDeploymentSlot(index);
    const robotId = deploymentSlots[index];
    if (robotId) setSelectedRobotId(robotId);
  };

  const clearDeploymentSlot = (index: number) => {
    const clearedRobotId = deploymentSlots[index];
    const nextRobotId = deploymentSlots.find((id, slotIndex) => slotIndex !== index && id);

    setDeploymentSlots(prev => prev.map((id, slotIndex) => (slotIndex === index ? null : id)));

    if (clearedRobotId === selectedRobotId) {
      setSelectedRobotId(nextRobotId || null);
    }
  };

  const releaseRobotToVivero = (robotId: string) => {
    const robot = customConfigs.find(config => config.id === robotId);
    if (!robot) return;

    setReleasedViveroIds(prev => {
      const next = prev.includes(robotId) ? prev : [...prev, robotId];
      localStorage.setItem(VIVERO_RELEASED_KEY, JSON.stringify(next));
      return next;
    });
    setSelectedRobotId(robotId);
  };

  const handleRosterDragStart = (event: React.DragEvent<HTMLButtonElement>, robotId: string) => {
    event.dataTransfer.setData('application/x-autobattler-unit', robotId);
    event.dataTransfer.setData('text/plain', robotId);
    event.dataTransfer.effectAllowed = 'copy';
  };

  const handleViveroDrop = (event: React.DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    const robotId =
      event.dataTransfer.getData('application/x-autobattler-unit') ||
      event.dataTransfer.getData('text/plain');
    setIsViveroDropTarget(false);
    if (robotId) releaseRobotToVivero(robotId);
  };

  const handleSelectPart = (partId: string) => {
    if (!build || !activeModalSlot) return;
    const keyMap = { 'SISTEMA': 'sistema', 'ARMA': 'arma', 'MOVIMIENTO': 'movimiento' } as const;
    setBuild({
      ...build,
      parts: { ...build.parts, [keyMap[activeModalSlot]]: partId }
    });
    setActiveModalSlot(null);
  };

  const getRobotValue = (config: RobotConfig) => {
    const p = config.parts;
    const allParts = [...SHOP_CATALOG.protections, ...SHOP_CATALOG.weapons, ...SHOP_CATALOG.movements];
    let sum = 0;
    if (p?.system) sum += allParts.find(x => x.id === normalizePartId(p.system))?.cost || 0;
    if (p?.weapon) sum += allParts.find(x => x.id === normalizePartId(p.weapon))?.cost || 0;
    if (p?.movement) sum += allParts.find(x => x.id === normalizePartId(p.movement))?.cost || 0;
    return 100 + sum;
  };

  const handleSave = () => {
    if (!selectedRobot || !build) return;
    // Primero actualizar las piezas en el config
    const withParts: RobotConfig = {
      ...selectedRobot,
      parts: {
        system:   build.parts.sistema   || undefined,
        weapon:   build.parts.arma      || undefined,
        movement: build.parts.movimiento || undefined,
      },
    };
    // Luego aplicar stats y habilidades derivados de las piezas
    const updated = applyPartsToConfig(withParts);
    onUpdateCustomConfig(updated);
    setBuild(null); // Force re-sync
  };

  const handleClone = () => {
    if (!selectedRobot) return;
    const cost = Math.floor(getRobotValue(selectedRobot) * 0.8);
    if (dataShards < cost) return alert("Fragmentos insuficientes para clonaciÃ³n.");

    const newRobot: RobotConfig = {
      ...selectedRobot,
      id: `clone_${Date.now()}`,
      name: `${selectedRobot.name} (v${(selectedRobot.configVersion || 1) + 1})`,
      configVersion: (selectedRobot.configVersion || 1) + 1
    };
    onSaveCustomConfig(newRobot, cost);

    const firstEmptySlot = deploymentSlots.findIndex(id => id === null);
    const targetSlot = firstEmptySlot >= 0 ? firstEmptySlot : activeDeploymentSlot;
    setDeploymentSlots(prev => prev.map((id, index) => (index === targetSlot ? newRobot.id : id)));
    setActiveDeploymentSlot(targetSlot);
    setSelectedRobotId(newRobot.id);
  };

  const handleCreateEntity = () => {
    const base = ROBOT_CONFIGS[customConfigs.length % ROBOT_CONFIGS.length] || ROBOT_CONFIGS[0];
    const serial = `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    const draft: RobotConfig = {
      ...base,
      id: `custom_${base.id}_${serial}`,
      classId: `custom_${base.classId}_${serial}`,
      name: `${base.name} ${customConfigs.length + 1}`,
      configVersion: 0,
      history: [],
    };

    onOpenWorkshop(FractalInheritanceEngine.applyPassiveInheritance(draft));
  };

  const handleDesguazar = () => {
    if (!selectedRobot) return;
    const confirm = window.confirm(`Â¿Iniciar protocolo de desguace para ${selectedRobot.name}?`);
    if (!confirm) return;

    const refund = Math.floor(getRobotValue(selectedRobot) * 0.7);
    onDeleteCustomConfig(selectedRobot.id, refund);
    onChangeSessionConfig({ ...sessionConfig, robotId: null });
  };

  const handleDeploy = () => {
    const deployedUnits = deploymentSlots
      .map(id => customConfigs.find(robot => robot.id === id))
      .filter((robot): robot is RobotConfig => Boolean(robot))
      .map(robot => {
        const withPendingParts: RobotConfig = robot.id === selectedRobot?.id && build
          ? {
              ...robot,
              parts: {
                system: build.parts.sistema || robot.parts?.system,
                weapon: build.parts.arma || robot.parts?.weapon,
                movement: build.parts.movimiento || robot.parts?.movement,
              },
            }
          : robot;

        return applyPartsToConfig(withPendingParts);
      });

    if (deployedUnits.length === 0) {
      alert('Asigna al menos una unidad a los slots de despliegue.');
      return;
    }

    onDeploy(deployedUnits);
  };

  const handleAnchorSelectedFragment = () => {
    if (!selectedRobot || !anchorCandidate) return;

    const targetRobot: RobotConfig = { ...selectedRobot };
    const identity = NoegenesisMemoryEngine.ensureUnitIdentity(targetRobot);

    if (
      targetRobot.soulId !== selectedRobot.soulId ||
      targetRobot.lineageId !== selectedRobot.lineageId ||
      targetRobot.bodyId !== selectedRobot.bodyId
    ) {
      onUpdateCustomConfig(targetRobot);
    }

    NoegenesisMemoryEngine.anchorFragmentToUnit({
      fragmentId: anchorCandidate.id,
      targetSoulId: identity.soulId,
      targetLineageId: identity.lineageId,
      targetBodyId: identity.bodyId,
    });
    setSutureFeedback('anchored');
    setSelectedAnchorFragmentId(null);
    setActiveViveroPanel('unit');
    setNoegenesisSignal(readNoegenesisViveroSignal());
  };

  const handleSedateMemoryAnchors = () => {
    const result = NoegenesisMemoryEngine.sedateUnstableAnchors({
      targetStability: 40,
    });

    setNoegenesisSignal(readNoegenesisViveroSignal());
    setSelectedAnchorFragmentId(null);
    setActiveViveroPanel('pool');
    if (result.sedated) {
      setSutureFeedback('sedated');
    }
  };

  // --- Helpers ---
  const evoColors = ['text-gray-500', 'text-blue-400', 'text-emerald-400', 'text-amber-400', 'text-orange-400', 'text-red-400'];
  const latestNoegenesisFragment = noegenesisSignal.latestFragment;
  const noegenesisHeadline = noegenesisSignal.event?.genesisDelta
    ? noegenesisSignal.event.genesisDelta >= 0.15 ? 'Eco G detectado' : 'Memoria preservada'
    : latestNoegenesisFragment ? 'Memoria preservada' : 'Pool en silencio';
  const latestNoegenesisMemory =
    latestNoegenesisFragment?.genesisInterference ||
    latestNoegenesisFragment?.tacticalTrait ||
    latestNoegenesisFragment?.memoryText ||
    'No hay fragmentos recientes.';
  const noegenesisPanelItems = [
    noegenesisSignal.event
      ? {
          key: `event-${noegenesisSignal.event.id}`,
          title: noegenesisSignal.event.genesisInterference ? 'Interferencia reciente' : 'Evento reciente',
          body: noegenesisSignal.event.detail || noegenesisSignal.event.message,
        }
      : null,
    latestNoegenesisFragment
      ? {
          key: `fragment-${latestNoegenesisFragment.id}`,
          title: latestNoegenesisFragment.genesisInterference ? 'Eco en el Pool' : 'Fragmento fuente',
          body: [
            latestNoegenesisFragment.memoryText || latestNoegenesisFragment.tacticalTrait || 'Memoria no asignada',
            latestNoegenesisFragment.genesisInterference
              ? `Interferencia: "${latestNoegenesisFragment.genesisInterference}"`
              : null,
          ].filter(Boolean).join('\n'),
        }
      : null,
  ].filter((item): item is { key: string; title: string; body: string } => Boolean(item));
  const selectedWeaponPreview = selectedRobot
    ? applyPartsToConfig({
        ...selectedRobot,
        parts: {
          ...selectedRobot.parts,
          system: build?.parts.sistema || selectedRobot.parts?.system,
          weapon: build?.parts.arma || selectedRobot.parts?.weapon,
          movement: build?.parts.movimiento || selectedRobot.parts?.movement,
        },
      })
    : null;
  const selectedWeaponReadout = selectedWeaponPreview ? getWeaponReadout(selectedWeaponPreview) : null;
  const handleCycleWeaponTarjet = (slotIndex: number) => {
    if (!selectedRobot || !selectedWeaponPreview) return;

    const nextLoadout = cycleWeaponTarjet(selectedWeaponPreview, slotIndex);
    const updated = applyPartsToConfig({
      ...selectedWeaponPreview,
      weaponFrame: nextLoadout.weaponFrame,
      weaponTarjets: nextLoadout.weaponTarjets,
    });

    onUpdateCustomConfig(updated);
    setBuild(null);
    setActiveViveroPanel('unit');
  };

  const handleSelectWeaponTarjet = (slotIndex: number, tarjetId: WeaponTarjetId) => {
    if (!selectedRobot || !selectedWeaponPreview) return;

    const nextLoadout = installWeaponTarjet(selectedWeaponPreview, slotIndex, tarjetId);
    const updated = applyPartsToConfig({
      ...selectedWeaponPreview,
      weaponFrame: nextLoadout.weaponFrame,
      weaponTarjets: nextLoadout.weaponTarjets,
    });

    onUpdateCustomConfig(updated);
    setBuild(null);
    setActiveViveroPanel('unit');
    setActiveTarjetSlotIndex(null);
  };

  const handleUpgradeWeaponTarjet = (tarjetId: WeaponTarjetId) => {
    if (!selectedRobot || !selectedWeaponPreview) return;

    const result = upgradeWeaponTarjetLevel(selectedWeaponPreview, tarjetId, dataShards);
    if (!result.ok) {
      if (result.reason === 'insufficient_data') {
        alert(`Fragmentos insuficientes. Faltan ${Math.max(0, result.cost - dataShards).toLocaleString()} Datos.`);
      } else if (result.reason === 'max_level') {
        alert('Este Tarjet ya esta estabilizado al maximo.');
      }
      return;
    }

    const updated = applyPartsToConfig(result.config);
    onSaveCustomConfig(updated, result.cost);
    setBuild(null);
    setActiveViveroPanel('unit');
  };

  const handleSetDoctrineDirective = (
    comboId: string,
    context: ComboTacticalContext,
    mode: ComboDoctrineDirectiveMode,
  ) => {
    if (!selectedRobot || typeof localStorage === 'undefined') return;

    const key = `brain_${selectedRobot.classId}_matrix`;
    const baseWeights: AIReactionWeights = {
      bestDodgeDistance: 120,
      bestShieldDuration: 60,
      panicLevel: 0,
      reactionThreshold: 30,
      abilityLearnedWeights: {},
      comboContextWeights: {},
      comboDoctrineDirectives: {},
      aggressiveness: 0.5,
      evasion: 0.5,
    };

    try {
      const raw = localStorage.getItem(key);
      const stored = raw ? JSON.parse(raw) as Partial<AIReactionWeights> : {};
      const nextWeights: AIReactionWeights = {
        ...baseWeights,
        ...stored,
        abilityLearnedWeights: stored.abilityLearnedWeights || {},
        comboContextWeights: stored.comboContextWeights || {},
        comboDoctrineDirectives: stored.comboDoctrineDirectives || {},
      };

      setComboDoctrineDirective(nextWeights, comboId, context, mode);
      localStorage.setItem(key, JSON.stringify(nextWeights));
      setDoctrineEditorVersion(version => version + 1);
    } catch {
      const nextWeights = { ...baseWeights };
      setComboDoctrineDirective(nextWeights, comboId, context, mode);
      localStorage.setItem(key, JSON.stringify(nextWeights));
      setDoctrineEditorVersion(version => version + 1);
    }
  };
  const selectedObservation = selectedRobot ? getUnitObservation(selectedRobot, selectedIdentity) : '';
  const selectedCombos = useMemo(() => {
    if (!selectedRobot) return [];

    const directCombos = ((selectedRobot as RobotConfig & { combos?: ComboDefinition[] }).combos ?? []);
    let storedCombos: ComboDefinition[] = [];

    try {
      storedCombos = ComboSynthesizer.loadRegistry(selectedRobot.classId, selectedRobot);
    } catch {
      storedCombos = [];
    }

    const comboById = [...storedCombos, ...directCombos].reduce<Record<string, ComboDefinition>>((combos, combo) => {
      if (combo.id) combos[combo.id] = combo;
      return combos;
    }, {});

    return Object.values(comboById);
  }, [selectedRobot]);
  const selectedComboNames = useMemo(() => {
    return selectedCombos.reduce<Record<string, string>>((names, combo) => {
      if (combo.id && combo.name) names[combo.id] = combo.name;
      return names;
    }, {});
  }, [selectedCombos]);
  const selectedDoctrineReadout = useMemo(
    () => selectedRobot ? readDoctrineReadoutForClass(selectedRobot.classId, undefined, {
      comboNames: selectedComboNames,
      availableCombos: selectedCombos,
      maxSignals: 9,
    }) : null,
    [selectedRobot, selectedComboNames, selectedCombos, doctrineEditorVersion],
  );
  const selectedDoctrineSignalGroups = useMemo(() => {
    const groups = new Map<string, { comboId: string; comboName: string; signals: DoctrineSignalReadout[] }>();

    for (const signal of selectedDoctrineReadout?.signals ?? []) {
      const group = groups.get(signal.comboId) ?? {
        comboId: signal.comboId,
        comboName: signal.comboName,
        signals: [],
      };
      group.signals.push(signal);
      groups.set(signal.comboId, group);
    }

    return Array.from(groups.values());
  }, [selectedDoctrineReadout]);
  const selectedSoulId = selectedRobot?.soulId || 'S-pendiente';
  const selectedLineageId = selectedRobot?.lineageId || 'L-pendiente';
  const selectedBodyId = selectedRobot?.bodyId || 'CHS-pendiente';
  const selectedMemoryAnchors = selectedRobot?.soulId
    ? noegenesisSignal.memoryAnchors.filter(anchor => anchor.targetSoulId === selectedRobot.soulId)
    : [];
  const selectedActiveAnchors = selectedMemoryAnchors.filter(anchor => anchor.status === 'active');
  const isEligibleAnchorFragment = (fragment: ConsciousnessFragment, targetSoulId?: string) => {
    if (!targetSoulId) return true;
    return !noegenesisSignal.memoryAnchors.some(anchor =>
      anchor.fragmentId === fragment.id &&
      anchor.targetSoulId === targetSoulId &&
      anchor.status !== 'severed',
    );
  };
  const selectedAnchorFragment = selectedAnchorFragmentId
    ? noegenesisSignal.fragments.find(fragment => fragment.id === selectedAnchorFragmentId) ?? null
    : null;
  const latestAnchorCandidate = selectedRobot
    ? noegenesisSignal.fragments.find(fragment => isEligibleAnchorFragment(fragment, selectedRobot.soulId)) ?? null
    : null;
  const anchorCandidate = selectedRobot && selectedAnchorFragment && isEligibleAnchorFragment(selectedAnchorFragment, selectedRobot.soulId)
    ? selectedAnchorFragment
    : latestAnchorCandidate;
  const isSuturePrepared = Boolean(
    selectedAnchorFragment &&
    anchorCandidate?.id === selectedAnchorFragment.id &&
    selectedRobot,
  );
  const anchorPreview = selectedRobot && anchorCandidate
    ? NoegenesisMemoryEngine.previewAnchorStability({
        fragment: anchorCandidate,
        targetSoulId: selectedRobot.soulId || selectedSoulId,
        targetLineageId: selectedRobot.lineageId,
        targetBodyId: selectedRobot.bodyId,
        anchors: noegenesisSignal.memoryAnchors,
      })
    : null;
  const anchorPreviewCost = anchorPreview?.totalCost ?? 0;
  const anchorCandidateLabel =
    selectedAnchorFragment && anchorCandidate?.id === selectedAnchorFragment.id ? 'Fragmento preparado' : 'Fragmento sugerido';
  const anchorCandidateText =
    anchorCandidate?.genesisInterference ||
    anchorCandidate?.tacticalTrait ||
    anchorCandidate?.memoryText ||
    'Memoria no asignada';
  const visiblePoolFragments = noegenesisSignal.fragments.slice(0, 8);
  const fractalStability = noegenesisSignal.fractalStability;
  const stabilityTone = fractalStability.fractureWarning
    ? 'border-red-500/40 bg-red-500/10 text-red-200'
    : fractalStability.fractalStability < 40
      ? 'border-amber-500/35 bg-amber-500/10 text-amber-200'
      : 'border-emerald-500/25 bg-emerald-500/10 text-emerald-200';
  const showDevReloadSignal = Boolean(
    (import.meta as ImportMeta & { env?: { DEV?: boolean } }).env?.DEV,
  );
  const activePanelTitle =
    activeViveroPanel === 'units' ? 'Unidades del Vivero' :
    activeViveroPanel === 'pool' ? 'Pool de Conciencias' :
    activeViveroPanel === 'unit' ? 'Unidad Seleccionada' :
    activeViveroPanel === 'deploy' ? 'Despliegue' :
    'Nucleo';
  const activePanelSubtitle =
    activeViveroPanel === 'units' ? `${customConfigs.length} sujetos registrados / ${releasedViveroRobots.length} liberados` :
    activeViveroPanel === 'pool' ? `${noegenesisSignal.poolSize} fragmentos preservados` :
    activeViveroPanel === 'unit' ? selectedRobot ? `${selectedRobot.name} / ${selectedSoulId}` : 'Sin unidad seleccionada' :
    activeViveroPanel === 'deploy' ? `${assignedDeploymentCount} / ${MAX_DEPLOYMENT_SLOTS} slots preparados` :
    'Observacion directa de Noegenesis';
  const viveroTabs = [
    { id: 'units' as const, label: 'Unidades', icon: Cpu, count: customConfigs.length },
    { id: 'pool' as const, label: 'Pool', icon: Database, count: noegenesisSignal.poolSize },
    { id: 'unit' as const, label: 'Unidad', icon: Microscope, count: selectedRobot ? 1 : 0 },
    { id: 'deploy' as const, label: 'Despliegue', icon: Play, count: assignedDeploymentCount },
  ];

  return (
    <div
      data-vivero-screen="true"
      className="relative h-[100dvh] w-full overflow-hidden bg-cyber-black text-slate-200 font-sans selection:bg-cyan-500/30"
    >
      <div className="scanline-overlay" />
      <div className="scanline-moving" />

      <div
        data-vivero-dropzone="true"
        onDragEnter={(event) => {
          event.preventDefault();
          setIsViveroDropTarget(true);
        }}
        onDragOver={(event) => {
          event.preventDefault();
          event.dataTransfer.dropEffect = 'copy';
          setIsViveroDropTarget(true);
        }}
        onDragLeave={(event) => {
          if (event.currentTarget === event.target) setIsViveroDropTarget(false);
        }}
        onDrop={handleViveroDrop}
        className={`absolute inset-0 transition-all ${
          isViveroDropTarget ? 'shadow-[inset_0_0_80px_rgba(16,185,129,0.28)]' : ''
        } ${isSuturePrepared ? 'vivero-suture-field' : ''} ${sutureFeedback ? 'vivero-suture-confirmed' : ''}`}
      >
        <IncubatorArena
          robots={releasedViveroRobots}
          identities={identities}
          logs={viveroLogs}
          noegenesisEvent={noegenesisSignal.event}
          genesisReconstruction={noegenesisSignal.reconstruction}
          selectedRobotId={selectedRobotId}
          onSelectRobot={(id) => {
            setSelectedRobotId(id);
            if (id) setActiveViveroPanel('unit');
          }}
        />
        <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_center,transparent_0%,rgba(2,6,23,0.10)_54%,rgba(2,6,23,0.72)_100%)]" />
      </div>

      <AnimatePresence>
        {(isSuturePrepared || sutureFeedback) && (
          <motion.div
            initial={{ opacity: 0, y: -8, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -8, scale: 0.98 }}
            className="pointer-events-none absolute left-1/2 top-24 z-20 w-[min(520px,calc(100vw-2rem))] -translate-x-1/2 border border-fuchsia-400/25 bg-black/55 px-4 py-3 text-center shadow-[0_0_35px_rgba(217,70,239,0.18)] backdrop-blur-xl"
          >
            <div className="text-[9px] font-black uppercase tracking-[0.26em] text-fuchsia-300">
              {sutureFeedback === 'sedated'
                ? 'Anclajes sedados'
                : sutureFeedback === 'anchored'
                  ? 'Sutura estabilizada'
                  : 'Memoria en pinza'}
            </div>
            <div className="mt-1 truncate text-[11px] font-mono text-fuchsia-50">
              {sutureFeedback === 'sedated'
                ? 'Genesis durmio vinculos activos. La matriz recupera aire.'
                : sutureFeedback === 'anchored'
                  ? 'El tejido acepto el anclaje. La matriz vuelve a respirar.'
                  : anchorCandidateText}
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <header className="pointer-events-none absolute left-3 right-3 top-3 z-20 flex items-start justify-between gap-3 sm:left-5 sm:right-5 sm:top-5">
        <div className="pointer-events-auto max-w-[72vw] border border-cyan-500/20 bg-black/45 px-3 py-2 backdrop-blur-md sm:px-4">
          <div className="flex items-center gap-2">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-sm border border-cyan-400/40 bg-cyan-500 text-black">
              <Dna size={17} />
            </div>
            <div className="min-w-0">
              <h1 className="truncate text-sm font-black uppercase tracking-tight text-white sm:text-lg">
                Arquitecto de Nucleos
              </h1>
              <div className="truncate text-[9px] font-mono uppercase tracking-[0.18em] text-cyan-300/65">
                Noegenesis / Vivero activo
              </div>
              {showDevReloadSignal && (
                <div className="mt-1 w-fit border border-emerald-400/30 bg-emerald-500/10 px-2 py-0.5 text-[8px] font-mono uppercase tracking-[0.18em] text-emerald-300">
                  Recarga activa
                </div>
              )}
            </div>
          </div>
        </div>

        <div className="pointer-events-auto flex flex-col items-end gap-2 sm:flex-row sm:items-center">
          <button
            onClick={onViewHistory}
            className="hidden h-10 items-center gap-2 border border-white/10 bg-black/45 px-3 text-[10px] font-black uppercase tracking-widest text-slate-300 backdrop-blur-md transition hover:border-cyan-400/50 hover:text-cyan-300 sm:flex"
            title="Ver cronicas"
          >
            <Terminal size={14} /> Cronicas
          </button>
          <div className={`border px-3 py-2 text-right backdrop-blur-md ${stabilityTone}`}>
            <div className="text-[8px] font-mono uppercase tracking-[0.18em] opacity-70">
              Estabilidad
            </div>
            <div className="flex items-center gap-2 text-sm font-black sm:text-lg">
              {fractalStability.fractureWarning ? <AlertTriangle size={15} /> : <ShieldCheck size={15} />}
              {fractalStability.fractalStability.toFixed(0)}%
            </div>
          </div>
          <div className="border border-amber-500/20 bg-black/55 px-3 py-2 text-right backdrop-blur-md">
            <div className="text-[8px] font-mono uppercase tracking-[0.18em] text-amber-400/70">
              Datos
            </div>
            <div className="flex items-center gap-2 text-sm font-black text-amber-400 sm:text-lg">
              <Database size={15} /> {dataShards.toLocaleString()}
            </div>
          </div>
        </div>
      </header>

      <div className="pointer-events-none absolute bottom-24 left-3 right-3 z-10 flex flex-col gap-2 sm:bottom-6 sm:left-5 sm:right-auto sm:max-w-[360px] xl:left-auto xl:right-5 xl:max-w-[320px]">
        <div className="w-fit border border-cyan-500/20 bg-black/45 px-3 py-2 backdrop-blur-md">
          <div className="text-[9px] font-mono uppercase tracking-[0.18em] text-slate-500">
            Estado del Vivero
          </div>
          <div className="mt-1 flex items-center gap-2 text-[11px] font-black uppercase text-emerald-300">
            <Activity size={12} /> {releasedViveroRobots.length > 0 ? 'Operacional' : 'En espera'}
          </div>
        </div>
        <div className="hidden border border-fuchsia-500/20 bg-black/45 px-3 py-2 backdrop-blur-md sm:block">
          <div className="text-[9px] font-mono uppercase tracking-[0.18em] text-fuchsia-300/70">
            Noegenesis / Pool {noegenesisSignal.poolSize}
          </div>
          <div className="mt-1 truncate text-xs font-black uppercase text-fuchsia-100">
            {noegenesisHeadline}
          </div>
        </div>
      </div>

      {(isViveroDropTarget || releasedViveroRobots.length === 0) && (
        <div className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center px-6">
          <div className={`border px-5 py-4 text-center backdrop-blur-md ${
            isViveroDropTarget
              ? 'border-emerald-400 bg-emerald-500/15 text-emerald-200'
              : 'border-cyan-500/30 bg-black/55 text-cyan-300'
          }`}>
            <div className="text-[10px] font-black uppercase tracking-[0.24em]">
              {isViveroDropTarget ? 'Liberacion autorizada' : 'Vivero en espera'}
            </div>
            <div className="mt-1 text-[9px] font-mono uppercase text-slate-400">
              {isViveroDropTarget ? 'Suelta el nucleo sobre el habitat' : 'Abre Unidades y libera un sujeto'}
            </div>
          </div>
        </div>
      )}

      <nav className="absolute bottom-3 left-3 right-3 z-30 grid grid-cols-4 gap-2 rounded-sm border border-cyan-500/15 bg-black/70 p-2 backdrop-blur-xl xl:bottom-auto xl:left-5 xl:right-auto xl:top-1/2 xl:w-20 xl:-translate-y-1/2 xl:grid-cols-1">
        {viveroTabs.map(({ id, label, icon: Icon, count }) => {
          const isActive = activeViveroPanel === id;
          return (
            <button
              key={id}
              onClick={() => setActiveViveroPanel(isActive ? null : id)}
              className={`group flex min-h-14 flex-col items-center justify-center gap-1 border px-1 py-2 text-[9px] font-black uppercase tracking-tight transition ${
                isActive
                  ? 'border-cyan-400 bg-cyan-500/20 text-cyan-100 shadow-[0_0_18px_rgba(34,211,238,0.22)]'
                  : 'border-white/10 bg-slate-950/70 text-slate-400 hover:border-cyan-500/50 hover:text-cyan-300'
              }`}
            >
              <Icon size={17} />
              <span className="truncate">{label}</span>
              {count > 0 && <span className="font-mono text-[8px] text-slate-500">{count}</span>}
            </button>
          );
        })}
      </nav>

      <AnimatePresence>
        {activeViveroPanel && (
          <motion.aside
            key={activeViveroPanel}
            initial={{ opacity: 0, y: 42 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 42 }}
            transition={{ duration: 0.22, ease: 'easeOut' }}
            className="absolute bottom-28 left-3 right-3 z-40 min-h-[38dvh] max-h-[58dvh] overflow-hidden border border-cyan-500/20 bg-slate-950/82 shadow-[0_-18px_70px_rgba(0,0,0,0.55)] backdrop-blur-2xl sm:bottom-28 xl:bottom-6 xl:left-28 xl:right-auto xl:top-24 xl:min-h-0 xl:max-h-none xl:w-[390px]"
          >
            <div className="flex h-full max-h-[58dvh] flex-col xl:max-h-[calc(100dvh-7.5rem)]">
              <button
                onClick={() => setActiveViveroPanel(null)}
                className="mx-auto mt-2 h-1.5 w-16 rounded-full bg-cyan-400/35 xl:hidden"
                aria-label="Cerrar panel"
              />
              <div className="flex items-start justify-between gap-3 border-b border-white/10 px-4 py-3">
                <div className="min-w-0">
                  <div className="text-[10px] font-black uppercase tracking-[0.2em] text-cyan-300">
                    {activePanelTitle}
                  </div>
                  <div className="mt-1 truncate text-[10px] font-mono uppercase text-slate-500">
                    {activePanelSubtitle}
                  </div>
                </div>
                <button
                  onClick={() => setActiveViveroPanel(null)}
                  className="flex h-9 w-9 shrink-0 items-center justify-center border border-white/10 bg-black/40 text-slate-400 transition hover:border-red-500/40 hover:text-red-300"
                  aria-label="Cerrar panel"
                >
                  <X size={16} />
                </button>
              </div>

              <div className="flex-1 overflow-y-auto p-4 custom-scrollbar">
                {activeViveroPanel === 'units' && (
                  <div className="flex min-h-full flex-col gap-3">
                    <div className="border border-cyan-500/15 bg-cyan-500/5 p-3">
                      <div className="text-[9px] font-black uppercase tracking-[0.2em] text-cyan-300">
                        Configuracion de sujetos
                      </div>
                      <div className="mt-1 text-[10px] font-mono uppercase leading-relaxed text-slate-400">
                        Toca una unidad para abrir su ficha completa: doctrina, arma, memoria y ensamblaje usan el mismo HUD.
                      </div>
                    </div>
                    <div className="space-y-2">
                      {customConfigs.map(robot => {
                        const ident = identities[robot.classId];
                        const isSelected = robot.id === selectedRobotId;
                        const assignedSlotIndex = deploymentSlots.findIndex(id => id === robot.id);
                        const isReleasedInVivero = releasedViveroIdSet.has(robot.id);
                        const winRate = ident ? UnitIdentityManager.getWinRate(ident) : 0;

                        return (
                          <button
                            key={robot.id}
                            data-robot-id={robot.id}
                            draggable
                            onDragStart={(event) => handleRosterDragStart(event, robot.id)}
                            onDragEnd={() => setIsViveroDropTarget(false)}
                            onClick={() => {
                              assignRobotToActiveSlot(robot.id);
                              setBuild({
                                parts: {
                                  sistema: normalizePartId(robot.parts?.system) || '',
                                  arma: normalizePartId(robot.parts?.weapon) || '',
                                  movimiento: normalizePartId(robot.parts?.movement) || ''
                                }
                              });
                              setActiveViveroPanel('unit');
                            }}
                            className={`w-full border p-3 text-left transition ${
                              isSelected
                                ? 'border-cyan-400 bg-cyan-500/15 text-white'
                                : 'border-white/10 bg-black/40 text-slate-300 hover:border-cyan-500/50'
                            }`}
                          >
                            <div className="flex items-center gap-3">
                              <div className={`flex h-10 w-10 shrink-0 items-center justify-center border ${
                                isSelected ? 'border-cyan-300 bg-cyan-500/20 text-cyan-200' : 'border-slate-700 bg-slate-900 text-slate-500'
                              }`}>
                                {robot.id.includes('clone') ? <Copy size={17} /> : <Cpu size={17} />}
                              </div>
                              <div className="min-w-0 flex-1">
                                <div className="truncate text-xs font-black uppercase">{robot.name}</div>
                                <div className="mt-1 flex flex-wrap items-center gap-2 text-[9px] font-mono uppercase text-slate-500">
                                  <span>WR {(winRate * 100).toFixed(0)}%</span>
                                  {assignedSlotIndex >= 0 && <span className="text-cyan-300">S{assignedSlotIndex + 1}</span>}
                                  {isReleasedInVivero && <span className="text-emerald-300">Vivero</span>}
                                  {robot.inheritedMemory && <span className="text-fuchsia-300">Memoria</span>}
                                  <span className="text-violet-300">Doctrina</span>
                                </div>
                              </div>
                              <span className="hidden shrink-0 border border-violet-500/25 px-2 py-1 text-[8px] font-black uppercase text-violet-300 sm:inline-flex">
                                Configurar
                              </span>
                              <button
                                onClick={(event) => {
                                  event.stopPropagation();
                                  releaseRobotToVivero(robot.id);
                                }}
                                className="shrink-0 border border-emerald-500/30 px-2 py-1 text-[9px] font-black uppercase text-emerald-300"
                              >
                                Liberar
                              </button>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                    <button
                      className="mt-auto flex w-full items-center justify-center gap-2 border border-cyan-500/30 bg-cyan-500/10 py-4 text-xs font-black uppercase tracking-widest text-cyan-300 transition hover:border-cyan-400 hover:bg-cyan-500/20"
                      onClick={handleCreateEntity}
                    >
                      <Plus size={16} /> Nueva Entidad
                    </button>
                  </div>
                )}

                {activeViveroPanel === 'pool' && (
                  <div className="space-y-4">
                    <div className="border border-fuchsia-500/20 bg-fuchsia-500/5 p-4">
                      <div className="text-[9px] font-black uppercase tracking-[0.22em] text-fuchsia-300">
                        Senal actual
                      </div>
                      <div className="mt-2 text-lg font-black uppercase text-fuchsia-100">
                        {noegenesisHeadline}
                      </div>
                      <div className="mt-1 text-[11px] font-mono text-slate-400">
                        {latestNoegenesisMemory}
                      </div>
                    </div>
                    <div className="grid grid-cols-2 gap-3">
                      <div className="border border-white/10 bg-black/40 p-3">
                        <div className="text-[9px] font-mono uppercase text-slate-500">Fragmentos</div>
                        <div className="mt-1 text-2xl font-black text-white">{noegenesisSignal.poolSize}</div>
                      </div>
                      <div className="border border-fuchsia-500/20 bg-black/40 p-3">
                        <div className="text-[9px] font-mono uppercase text-slate-500">Nucleo G</div>
                        <div className="mt-1 text-2xl font-black text-fuchsia-200">{noegenesisSignal.reconstruction.toFixed(2)}%</div>
                      </div>
                      <div className={`col-span-2 border p-3 ${stabilityTone}`}>
                        <div className="text-[9px] font-mono uppercase opacity-70">Estabilidad Fractal</div>
                        <div className="mt-1 flex items-end justify-between gap-3">
                          <span className="text-2xl font-black">{fractalStability.fractalStability.toFixed(0)}%</span>
                          <span className="text-[9px] font-mono uppercase opacity-75">
                            {fractalStability.activeAnchorCount} anclajes / costo {fractalStability.totalStabilityCost.toFixed(0)}%
                          </span>
                        </div>
                        {fractalStability.fractureWarning && (
                          <div className="mt-2 text-[10px] font-mono leading-relaxed text-red-100/90">
                            Genesis advierte fractura: el tejido no sostendra estos vinculos despiertos por mucho tiempo.
                          </div>
                        )}
                        {fractalStability.activeAnchorCount > 0 && fractalStability.fractalStability < 40 && (
                          <button
                            type="button"
                            onClick={handleSedateMemoryAnchors}
                            className="mt-3 w-full border border-red-300/45 bg-red-300 px-3 py-2 text-[10px] font-black uppercase tracking-[0.18em] text-slate-950 shadow-[0_0_24px_rgba(248,113,113,0.22)] transition hover:bg-red-200"
                          >
                            Sedar anclajes inestables
                          </button>
                        )}
                      </div>
                    </div>
                    <div className="space-y-2">
                      <div className="flex items-center justify-between gap-3">
                        <div className="text-[10px] font-black uppercase tracking-widest text-slate-500">
                          Fragmentos suturables
                        </div>
                        {selectedAnchorFragment && (
                          <div className="text-[9px] font-mono uppercase text-fuchsia-300">
                            1 preparado
                          </div>
                        )}
                      </div>
                      {visiblePoolFragments.length === 0 ? (
                        <div className="border border-white/10 bg-black/30 p-3 text-[10px] font-mono uppercase text-slate-500">
                          El Pool aun no tiene memoria preservada.
                        </div>
                      ) : (
                        visiblePoolFragments.map(fragment => {
                          const isPrepared = selectedAnchorFragmentId === fragment.id;
                          const isAlreadyAnchoredToSelected = Boolean(
                            selectedRobot?.soulId && !isEligibleAnchorFragment(fragment, selectedRobot.soulId),
                          );
                          const fragmentLabel =
                            fragment.genesisInterference ||
                            fragment.tacticalTrait ||
                            fragment.memoryText ||
                            'Memoria no asignada';

                          return (
                            <button
                              key={fragment.id}
                              onClick={() => {
                                if (isAlreadyAnchoredToSelected) return;
                                setSelectedAnchorFragmentId(fragment.id);
                                setSutureFeedback(null);
                                setActiveViveroPanel('unit');
                              }}
                              disabled={isAlreadyAnchoredToSelected}
                              className={`w-full border p-3 text-left transition ${
                                isPrepared
                                  ? 'vivero-memory-prepared border-fuchsia-400 bg-fuchsia-500/15 text-fuchsia-100'
                                  : isAlreadyAnchoredToSelected
                                    ? 'cursor-not-allowed border-white/10 bg-slate-950/50 text-slate-600'
                                    : 'border-white/10 bg-black/35 text-slate-300 hover:border-fuchsia-400/50 hover:bg-fuchsia-500/10'
                              }`}
                            >
                              <div className="flex items-start justify-between gap-3">
                                <div className="min-w-0">
                                  <div className="truncate text-[10px] font-black uppercase">
                                    {fragmentLabel}
                                  </div>
                                  <div className="mt-1 truncate text-[9px] font-mono uppercase text-slate-500">
                                    Origen {fragment.sourceSoulId} / {fragment.sourceBodyId || 'CHS-desconocido'}
                                  </div>
                                </div>
                                <div className={`shrink-0 text-[9px] font-black uppercase ${
                                  fragment.genesisEchoLevel ? 'text-fuchsia-200' : 'text-cyan-300'
                                }`}>
                                  {isAlreadyAnchoredToSelected ? 'Ya anclado' : isPrepared ? 'Preparado' : 'Preparar'}
                                </div>
                              </div>
                            </button>
                          );
                        })
                      )}
                    </div>
                    <div className="space-y-2">
                      {noegenesisPanelItems.map(item => (
                        <div key={item.key} className="border border-white/10 bg-black/35 p-3">
                          <div className="text-[10px] font-black uppercase text-cyan-300">
                            {item.title}
                          </div>
                          <div className="mt-1 whitespace-pre-line text-[10px] font-mono leading-relaxed text-slate-300">
                            {item.body}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {activeViveroPanel === 'unit' && (
                  <div className="space-y-4">
                    {!selectedRobot ? (
                      <div className="flex min-h-56 flex-col items-center justify-center gap-3 text-center text-slate-500">
                        <Microscope size={42} className="opacity-30" />
                        <div className="text-xs font-mono uppercase tracking-widest">
                          Selecciona una unidad desde Unidades
                        </div>
                      </div>
                    ) : (
                      <AnimatePresence mode="wait">
                        {activeTarjetSlotIndex === null ? (
                          <motion.div
                            key="unit-details"
                            initial={{ opacity: 0, x: -10 }}
                            animate={{ opacity: 1, x: 0 }}
                            exit={{ opacity: 0, x: 10 }}
                            transition={{ duration: 0.15 }}
                            className="space-y-4"
                          >
                            <div className="flex items-start justify-between gap-3">
                              <div className="min-w-0">
                                <h3 className="truncate text-xl font-black uppercase text-white">{selectedRobot.name}</h3>
                                <div className="mt-1 truncate text-[10px] font-mono text-cyan-300/70">ID {selectedRobot.id}</div>
                              </div>
                              <div className="flex gap-2">
                                <button onClick={handleClone} className="border border-cyan-500/30 px-3 py-2 text-[10px] font-black uppercase text-cyan-300 cursor-pointer">
                                  <Copy size={13} className="inline" /> Clonar
                                </button>
                                <button onClick={handleDesguazar} className="border border-red-500/30 px-3 py-2 text-[10px] font-black uppercase text-red-300 cursor-pointer">
                                  <Trash2 size={13} className="inline" /> Desarmar
                                </button>
                              </div>
                            </div>

                            <div className="grid gap-2 text-[10px] font-mono uppercase text-slate-400">
                              <span className="truncate border border-cyan-500/10 bg-cyan-500/5 px-2 py-1 text-cyan-300/80">Soul {selectedSoulId}</span>
                              <span className="truncate border border-emerald-500/10 bg-emerald-500/5 px-2 py-1 text-emerald-300/75">Linaje {selectedLineageId}</span>
                              <span className="truncate border border-slate-500/10 bg-white/5 px-2 py-1 text-slate-300/75">Cuerpo {selectedBodyId}</span>
                            </div>

                            <div className="border border-cyan-500/10 bg-cyan-500/5 p-3">
                              <div className="text-[9px] font-black uppercase tracking-[0.2em] text-cyan-300/80">
                                Observacion del Vivero
                              </div>
                              <div className="mt-1 text-[11px] font-mono leading-relaxed text-slate-300">
                                {selectedObservation}
                              </div>
                            </div>

                            <div className="border border-violet-400/20 bg-violet-500/5 p-3">
                              <div className="flex items-center justify-between gap-3">
                                <div className="flex items-center gap-2 text-[9px] font-black uppercase tracking-[0.2em] text-violet-300">
                                  <Cpu size={13} />
                                  Nucleo Doctrinal
                                </div>
                                <span className="text-[9px] font-mono uppercase text-slate-500">
                                  {selectedDoctrineReadout?.hasSignals
                                    ? 'memoria activa'
                                    : selectedDoctrineReadout?.hasEditableSignals
                                      ? 'entrenamiento'
                                      : 'sin patron'}
                                </span>
                              </div>
                              <div className="mt-2 text-[10px] font-mono text-slate-400">
                                {selectedDoctrineReadout?.summary || 'Sin doctrina consolidada'}
                              </div>
                              <div className="mt-3 grid gap-2 sm:grid-cols-3">
                                {(selectedDoctrineReadout?.contexts || []).map(context => {
                                  const tone =
                                    context.polarity === 'trusted' ? 'border-emerald-400/25 bg-emerald-500/10 text-emerald-200' :
                                    context.polarity === 'penalized' ? 'border-rose-400/25 bg-rose-500/10 text-rose-200' :
                                    'border-slate-500/15 bg-slate-950/45 text-slate-400';
                                  return (
                                    <div key={context.context} className={`border p-2 ${tone}`}>
                                      <div className="flex items-center justify-between gap-2 text-[9px] font-black uppercase">
                                        <span>{context.label}</span>
                                        <span>{context.confidencePercent > 0 ? `${context.confidencePercent}%` : 'sin senal'}</span>
                                      </div>
                                      <div className="mt-1 text-[8px] font-mono uppercase tracking-[0.14em] opacity-80">
                                        {context.polarityLabel}
                                      </div>
                                      <div className="mt-1 h-1 overflow-hidden bg-black/35">
                                        <div
                                          className={`h-full ${
                                            context.polarity === 'trusted' ? 'bg-emerald-300' :
                                            context.polarity === 'penalized' ? 'bg-rose-300' :
                                            'bg-slate-500'
                                          }`}
                                          style={{ width: `${context.confidencePercent}%` }}
                                        />
                                      </div>
                                    </div>
                                  );
                                })}
                              </div>
                              {selectedDoctrineReadout?.hasEditableSignals && selectedDoctrineReadout.signals.length > 0 ? (
                                <div className="mt-3 grid gap-2">
                                  {selectedDoctrineSignalGroups.map(group => (
                                    <div key={group.comboId} className="border border-white/10 bg-black/35 px-2 py-2">
                                      <div className="flex items-center justify-between gap-2 border-b border-white/10 pb-1.5">
                                        <span className="truncate text-[9px] font-mono uppercase text-slate-300">
                                          {group.comboName}
                                        </span>
                                        <span className="shrink-0 text-[8px] font-black uppercase text-violet-300">
                                          {group.signals.length} contexto{group.signals.length === 1 ? '' : 's'}
                                        </span>
                                      </div>
                                      <div className="mt-2 grid gap-2">
                                        {group.signals.map(signal => (
                                          <div key={`${signal.comboId}-${signal.context}`} className="grid gap-1.5 border border-white/5 bg-slate-950/45 p-1.5">
                                            <div className="flex items-center justify-between gap-2">
                                              <span className="text-[8px] font-black uppercase tracking-[0.14em] text-slate-400">
                                                {signal.label}
                                              </span>
                                              <span className={`shrink-0 text-[8px] font-black uppercase ${
                                                signal.polarity === 'trusted' ? 'text-emerald-300' :
                                                signal.polarity === 'penalized' ? 'text-rose-300' :
                                                'text-slate-500'
                                              }`}>
                                                {signal.source === 'available'
                                                  ? 'Sin memoria'
                                                  : `${signal.polarityLabel} ${signal.confidencePercent}%`}
                                              </span>
                                            </div>
                                            <div className="grid grid-cols-3 gap-1">
                                              {DOCTRINE_DIRECTIVE_MODES.map(mode => {
                                                const isActive = signal.directiveMode === mode;
                                                const modeTone =
                                                  mode === 'prefer' ? 'border-emerald-400/25 text-emerald-200' :
                                                  mode === 'avoid' ? 'border-rose-400/25 text-rose-200' :
                                                  'border-slate-500/25 text-slate-300';
                                                const activeTone =
                                                  mode === 'prefer' ? 'bg-emerald-400/20' :
                                                  mode === 'avoid' ? 'bg-rose-400/20' :
                                                  'bg-cyan-400/15';
                                                return (
                                                  <button
                                                    key={mode}
                                                    type="button"
                                                    onClick={() => handleSetDoctrineDirective(signal.comboId, signal.context, mode)}
                                                    className={`border px-2 py-1 text-[8px] font-black uppercase tracking-[0.12em] transition ${modeTone} ${
                                                      isActive ? activeTone : 'bg-black/20 opacity-65 hover:opacity-100'
                                                    }`}
                                                  >
                                                    {COMBO_DOCTRINE_DIRECTIVE_LABELS[mode]}
                                                  </button>
                                                );
                                              })}
                                            </div>
                                          </div>
                                        ))}
                                      </div>
                                    </div>
                                  ))}
                                </div>
                              ) : (
                                <div className="mt-3 border border-slate-500/15 bg-black/35 p-2 text-[10px] font-mono uppercase leading-relaxed text-slate-500">
                                  Sin patrones activos. Equipa o estabiliza combos para abrir entrenamiento doctrinal.
                                </div>
                              )}
                            </div>

                            {selectedRobot.inheritedMemory && (
                              <div className="border border-fuchsia-500/20 bg-fuchsia-500/5 p-3">
                                <div className="text-[9px] font-black uppercase tracking-[0.2em] text-fuchsia-300">
                                  Noegenesis / Condensacion
                                </div>
                                <div className="mt-1 text-[11px] font-mono text-fuchsia-100">
                                  Fragmento: "{selectedRobot.inheritedMemory.memoryText}"
                                </div>
                                {selectedRobot.inheritedMemory.sourceSoulId && (
                                  <div className="mt-1 text-[10px] font-mono text-slate-500">
                                    Origen: {selectedRobot.inheritedMemory.sourceSoulId}
                                  </div>
                                )}
                              </div>
                            )}

                            <div className="border border-amber-400/20 bg-amber-500/5 p-3">
                              <div className="flex items-start justify-between gap-3">
                                <div className="min-w-0">
                                  <div className="flex items-center gap-2 text-[9px] font-black uppercase tracking-[0.2em] text-amber-300">
                                    <Crosshair size={13} />
                                    Matriz de Arma
                                  </div>
                                  <div className="mt-1 truncate text-sm font-black uppercase text-white">
                                    {selectedWeaponReadout?.frameName || 'Frame no sincronizado'}
                                  </div>
                                </div>
                                <div className="shrink-0 border border-amber-300/20 bg-black/35 px-2 py-1 text-[10px] font-black uppercase text-amber-200">
                                  {selectedWeaponReadout ? `${selectedWeaponReadout.usedSlots}/${selectedWeaponReadout.tarjetSlots}` : '0/0'} slots
                                </div>
                              </div>

                              <div className="mt-3 grid gap-2 sm:grid-cols-2">
                                {selectedWeaponReadout && selectedWeaponReadout.tarjets.length > 0 ? (
                                  selectedWeaponReadout.tarjets.map((tarjet, index) => (
                                    <div key={`${tarjet.id}-${index}`} className="border border-white/10 bg-slate-950/55 p-2">
                                      <div className="flex items-center justify-between gap-2">
                                        <span className="truncate text-[10px] font-black uppercase text-amber-100">
                                          S{index + 1} / {tarjet.name}
                                        </span>
                                        <span className="shrink-0 text-[8px] font-mono uppercase text-slate-500">
                                          {tarjet.kind} / NV {tarjet.level}
                                        </span>
                                      </div>
                                      <div className="mt-1 line-clamp-2 text-[10px] font-mono leading-snug text-slate-400">
                                        {tarjet.description}
                                      </div>
                                      <div className="mt-2 grid gap-2 sm:grid-cols-2">
                                        <div className="border border-amber-300/10 bg-black/30 p-2">
                                          <div className="text-[8px] font-black uppercase text-amber-300/70">
                                            Actual
                                          </div>
                                          <div className="mt-1 flex flex-wrap gap-1">
                                            {tarjet.currentUpgradeEffects.map(effect => (
                                              <span
                                                key={`current-${tarjet.id}-${effect}`}
                                                className="border border-white/10 bg-slate-950/70 px-1.5 py-0.5 text-[8px] font-mono uppercase text-slate-300"
                                              >
                                                {effect}
                                              </span>
                                            ))}
                                          </div>
                                        </div>
                                        <div className="border border-cyan-300/10 bg-cyan-500/5 p-2">
                                          <div className="text-[8px] font-black uppercase text-cyan-300/70">
                                            Siguiente
                                          </div>
                                          <div className="mt-1 flex flex-wrap gap-1">
                                            {tarjet.nextUpgradeEffects.map(effect => (
                                              <span
                                                key={`next-${tarjet.id}-${effect}`}
                                                className="border border-cyan-300/10 bg-black/40 px-1.5 py-0.5 text-[8px] font-mono uppercase text-cyan-100/80"
                                              >
                                                {effect}
                                              </span>
                                            ))}
                                          </div>
                                        </div>
                                      </div>
                                      <div className="mt-2 flex gap-1.5">
                                        <button
                                          type="button"
                                          onClick={() => {
                                            setActiveTarjetSlotIndex(index);
                                            setActiveTarjetCategory(tarjet.kind as WeaponTarjetKind);
                                          }}
                                          className="flex-1 flex items-center justify-center gap-1 border border-cyan-400/30 bg-cyan-950/40 px-2 py-1.5 text-[9px] font-black uppercase tracking-[0.12em] text-cyan-200 transition hover:border-cyan-300 hover:bg-cyan-400/20 cursor-pointer"
                                        >
                                          <Settings size={10} />
                                          Configurar
                                        </button>
                                        <button
                                          type="button"
                                          onClick={() => handleCycleWeaponTarjet(index)}
                                          title="Rotar secuencialmente"
                                          className="flex shrink-0 items-center justify-center border border-amber-400/30 bg-amber-950/30 px-2.5 py-1.5 text-amber-200 transition hover:border-amber-300 hover:bg-amber-400/20 cursor-pointer"
                                        >
                                          <RotateCw size={10} />
                                        </button>
                                      </div>
                                      <button
                                        type="button"
                                        onClick={() => handleUpgradeWeaponTarjet(tarjet.id)}
                                        disabled={tarjet.nextUpgradeCost === null || dataShards < tarjet.nextUpgradeCost}
                                        className={`mt-2 flex w-full items-center justify-between gap-2 border px-2 py-1.5 text-[9px] font-black uppercase tracking-[0.12em] transition ${
                                          tarjet.nextUpgradeCost === null
                                            ? 'cursor-not-allowed border-emerald-400/20 bg-emerald-500/10 text-emerald-200/70'
                                            : dataShards >= tarjet.nextUpgradeCost
                                              ? 'border-amber-300/35 bg-amber-400/10 text-amber-100 hover:border-amber-200 hover:bg-amber-300/20'
                                              : 'cursor-not-allowed border-white/10 bg-black/25 text-slate-600'
                                        }`}
                                      >
                                        <span>{tarjet.nextUpgradeCost === null ? 'Maximo' : 'Mejorar Tarjet'}</span>
                                        <span className="font-mono">
                                          {tarjet.nextUpgradeCost === null ? `NV ${tarjet.level}` : `${tarjet.nextUpgradeCost.toLocaleString()} Datos`}
                                        </span>
                                      </button>
                                    </div>
                                  ))
                                ) : (
                                  <div className="border border-white/10 bg-slate-950/55 p-2 text-[10px] font-mono uppercase text-slate-500">
                                    Sin Tarjets activos.
                                  </div>
                                )}
                              </div>

                              <div className="mt-3 border border-cyan-400/10 bg-cyan-500/5 p-2">
                                <div className="flex items-center gap-2 text-[9px] font-black uppercase tracking-[0.18em] text-cyan-300/80">
                                  <Layers size={12} />
                                  Doctrina de Uso
                                </div>
                                <div className="mt-2 flex flex-wrap gap-2">
                                  {(selectedWeaponReadout?.doctrineLabels || ['Lejos: precision', 'Presion: cadencia', 'Enjambre: saturacion']).map(label => (
                                    <span key={label} className="border border-cyan-300/10 bg-black/40 px-2 py-1 text-[9px] font-mono uppercase text-cyan-100/75">
                                      {label}
                                    </span>
                                  ))}
                                </div>
                              </div>
                            </div>

                            <div className={`border p-3 transition ${
                              isSuturePrepared
                                ? 'border-fuchsia-400/45 bg-fuchsia-500/10 shadow-[0_0_28px_rgba(217,70,239,0.16)]'
                                : 'border-fuchsia-500/20 bg-black/35'
                            }`}>
                              <div className="flex items-center justify-between gap-3">
                                <div>
                                  <div className="text-[9px] font-black uppercase tracking-[0.2em] text-fuchsia-300">
                                    Anclaje de Memoria
                                  </div>
                                  <div className="mt-1 text-[10px] font-mono uppercase text-slate-500">
                                    {selectedActiveAnchors.length > 0
                                      ? `${selectedActiveAnchors.length} sutura activa`
                                      : 'Ranura vacia'}
                                  </div>
                                </div>
                                <button
                                  onClick={handleAnchorSelectedFragment}
                                  disabled={!anchorCandidate}
                                  className={`shrink-0 border px-3 py-2 text-[10px] font-black uppercase transition cursor-pointer ${
                                    anchorCandidate
                                      ? 'border-fuchsia-300 bg-fuchsia-300 text-slate-950 shadow-[0_0_24px_rgba(217,70,239,0.28)] hover:bg-fuchsia-200'
                                      : 'cursor-not-allowed border-white/10 bg-slate-900 text-slate-600'
                                  }`}
                                >
                                  {anchorCandidate ? `Confirmar -${anchorPreviewCost}%` : 'Sin memoria'}
                                </button>
                              </div>

                              {selectedMemoryAnchors.length > 0 && (
                                <div className="mt-3 space-y-2">
                                  {selectedMemoryAnchors.slice(0, 3).map(anchor => {
                                    const source = noegenesisSignal.fragments.find(fragment => fragment.id === anchor.fragmentId);
                                    const isDormant = anchor.status === 'dormant';

                                    return (
                                      <div key={anchor.id} className="border border-white/10 bg-slate-950/60 p-2">
                                        <div className="flex items-center justify-between gap-2">
                                          <span className="truncate text-[10px] font-black uppercase text-slate-200">
                                            {source?.tacticalTrait || source?.memoryText || 'Memoria anclada'}
                                          </span>
                                          <span className={`text-[9px] font-mono uppercase ${isDormant ? 'text-slate-500' : 'text-fuchsia-300'}`}>
                                            {anchor.status}
                                          </span>
                                        </div>
                                        <div className="mt-1 text-[9px] font-mono text-slate-500">
                                          Costo base {anchor.stabilityCost}% / Origen {source?.sourceSoulId || 'desconocido'}
                                        </div>
                                      </div>
                                    );
                                  })}
                                </div>
                              )}

                              {anchorCandidate && anchorPreview && (
                                <div className="mt-3 border border-fuchsia-500/10 bg-fuchsia-500/5 p-2 text-[10px] font-mono leading-relaxed text-slate-300">
                                  <div className="text-[9px] font-black uppercase tracking-[0.18em] text-fuchsia-300">
                                    {anchorCandidateLabel}
                                  </div>
                                  <div className="mt-1">
                                    Fragmento: {anchorCandidateText}
                                  </div>
                                  <div className="suture-thread mt-3 h-1.5 border border-fuchsia-500/10 bg-slate-950">
                                    <div
                                      className={`h-full transition-all duration-500 ${
                                        anchorPreview.projectedStability.fractureWarning ? 'bg-red-400' : 'bg-fuchsia-300'
                                      }`}
                                      style={{
                                        width: `${Math.max(2, anchorPreview.projectedStability.fractalStability)}%`,
                                      }}
                                    />
                                  </div>
                                  <div className="mt-1 text-slate-500">
                                    Impacto proyectado -{anchorPreview.totalCost}% / Estabilidad tras sutura {anchorPreview.projectedStability.fractalStability.toFixed(0)}%
                                  </div>
                                  {anchorPreview.saturationCost > 0 && (
                                    <div className="mt-1 text-amber-300/80">
                                      Tension por memoria adicional: +{anchorPreview.saturationCost}%.
                                    </div>
                                  )}
                                </div>
                              )}
                            </div>

                            <div className="space-y-3">
                              <div className="text-[10px] font-black uppercase tracking-widest text-slate-500">
                                Ensamblaje
                              </div>
                              {(['SISTEMA', 'ARMA', 'MOVIMIENTO'] as const).map(slot => {
                                const keyMap = { SISTEMA: 'sistema', ARMA: 'arma', MOVIMIENTO: 'movimiento' } as const;
                                const partId = build?.parts[keyMap[slot]];
                                const part = partId ? PARTS_DB[partId] : null;

                                return (
                                  <button
                                    key={slot}
                                    onClick={() => setActiveModalSlot(slot)}
                                    className="flex w-full items-center justify-between border border-white/10 bg-black/40 p-3 text-left transition hover:border-cyan-500/50 cursor-pointer"
                                  >
                                    <span>
                                      <span className="block text-[9px] font-bold uppercase text-slate-500">{slot}</span>
                                      <span className="block text-sm font-black uppercase text-white">{part?.name || 'Vacio'}</span>
                                    </span>
                                    <span className="text-[10px] font-black uppercase text-cyan-300">Modificar</span>
                                  </button>
                                );
                              })}
                              <button
                                onClick={handleSave}
                                disabled={!build}
                                className={`w-full border-2 py-3 text-xs font-black uppercase tracking-widest transition cursor-pointer ${
                                  build
                                    ? 'border-cyan-400 bg-cyan-500 text-black shadow-[0_0_20px_rgba(34,211,238,0.3)]'
                                    : 'cursor-not-allowed border-transparent bg-slate-800 text-slate-600'
                                }`}
                              >
                                Estabilizar Configuracion
                              </button>
                            </div>
                          </motion.div>
                        ) : (
                          <motion.div
                            key="tarjet-drawer"
                            initial={{ opacity: 0, x: 15 }}
                            animate={{ opacity: 1, x: 0 }}
                            exit={{ opacity: 0, x: -15 }}
                            transition={{ duration: 0.2, ease: 'easeOut' }}
                            className="border border-cyan-500/20 bg-slate-950/80 p-4 relative space-y-4"
                          >
                            {/* Cabecera Premium */}
                            <div className="flex items-start justify-between border-b border-cyan-500/20 pb-3 mb-2">
                              <div>
                                <div className="flex items-center gap-2 text-[9px] font-black uppercase tracking-[0.2em] text-cyan-300">
                                  <Settings size={12} className="animate-spin-slow" />
                                  Ranura S{activeTarjetSlotIndex + 1}
                                </div>
                                <h3 className="text-base font-black uppercase text-white tracking-wider mt-1">
                                  CONFIGURAR TARJET
                                </h3>
                                <div className="text-[10px] font-mono text-slate-400 uppercase mt-0.5">
                                  {selectedWeaponReadout?.frameName || 'Sistema de Arma'}
                                </div>
                              </div>
                              <button
                                onClick={() => setActiveTarjetSlotIndex(null)}
                                className="border border-white/10 hover:border-red-500/40 bg-black/40 hover:bg-red-500/10 p-2 text-slate-400 hover:text-red-400 transition cursor-pointer"
                                title="Cerrar Selector"
                              >
                                <X size={14} />
                              </button>
                            </div>

                            {/* Selector de Categorías (Tabs Horizontales) */}
                            <div>
                              <div className="text-[9px] font-black uppercase tracking-widest text-slate-500 mb-1.5">
                                Filtrar por Categoría
                              </div>
                              <div className="flex flex-wrap gap-1">
                                {(() => {
                                  const frame = selectedWeaponPreview ? resolveWeaponFrame(selectedWeaponPreview) : null;
                                  const allowedKinds = frame
                                    ? (frame.tags?.includes('melee')
                                        ? new Set(['payload', 'melee', 'shield'])
                                        : new Set(['payload', 'pattern', 'trajectory', 'shield']))
                                    : new Set(['payload', 'pattern', 'trajectory', 'melee', 'shield']);

                                  const categories: { kind: WeaponTarjetKind; label: string }[] = [
                                    { kind: 'payload', label: 'Carga' },
                                    { kind: 'pattern', label: 'Patrón' },
                                    { kind: 'trajectory', label: 'Trayect.' },
                                    { kind: 'melee', label: 'Melee' },
                                    { kind: 'shield', label: 'Defensa' },
                                  ];

                                  return categories.map(({ kind, label }) => {
                                    const isCompatible = allowedKinds.has(kind);
                                    const isActive = activeTarjetCategory === kind;

                                    return (
                                      <button
                                        key={kind}
                                        disabled={!isCompatible}
                                        onClick={() => {
                                          if (isCompatible) {
                                            setActiveTarjetCategory(kind);
                                          }
                                        }}
                                        className={`flex-1 min-w-[64px] flex flex-col items-center justify-center py-2 px-1 border text-center transition cursor-pointer ${
                                          !isCompatible
                                            ? 'border-red-500/10 bg-red-950/5 text-red-500/40 cursor-not-allowed opacity-40'
                                            : isActive
                                              ? 'border-cyan-400 bg-cyan-950/45 text-cyan-200 shadow-[0_0_10px_rgba(34,211,238,0.15)] font-bold'
                                              : 'border-white/10 bg-black/30 text-slate-400 hover:border-slate-700 hover:text-slate-200'
                                        }`}
                                      >
                                        <span className="text-[10px] uppercase tracking-wider">{label}</span>
                                        <span className="text-[7.5px] font-mono uppercase mt-0.5 leading-none">
                                          {!isCompatible ? '🔒 Bloq' : kind}
                                        </span>
                                      </button>
                                    );
                                  });
                                })()}
                              </div>
                            </div>

                            {/* Lista de Tarjets de la categoría activa */}
                            <div className="space-y-3 max-h-[360px] overflow-y-auto pr-1">
                              {(() => {
                                const tarjets = Object.values(WEAPON_TARJETS).filter(t => t.kind === activeTarjetCategory);
                                const frame = selectedWeaponPreview ? resolveWeaponFrame(selectedWeaponPreview) : null;
                                const currentTarjets = selectedWeaponPreview?.weaponTarjets || selectedWeaponPreview?.weaponFrame?.installedTarjets || [];
                                const equippedIdInThisSlot = currentTarjets[activeTarjetSlotIndex] || null;

                                if (tarjets.length === 0) {
                                  return (
                                    <div className="border border-white/5 bg-black/20 p-4 text-center text-xs font-mono uppercase text-slate-500">
                                      No hay tarjets disponibles en esta categoría.
                                    </div>
                                  );
                                }

                                return tarjets.map(tarjet => {
                                  const isEquippedHere = equippedIdInThisSlot === tarjet.id;
                                  const otherSlotIndex = currentTarjets.indexOf(tarjet.id);
                                  const isEquippedElsewhere = otherSlotIndex >= 0 && otherSlotIndex !== activeTarjetSlotIndex;

                                  return (
                                    <div
                                      key={tarjet.id}
                                      className={`border p-3 transition-all ${
                                        isEquippedHere
                                          ? 'border-emerald-400 bg-emerald-950/20 shadow-[0_0_15px_rgba(52,211,153,0.1)]'
                                          : isEquippedElsewhere
                                            ? 'border-amber-500/30 bg-amber-950/10 opacity-80'
                                            : 'border-white/10 bg-black/40 hover:border-cyan-500/40'
                                      }`}
                                    >
                                      <div className="flex items-start justify-between gap-2">
                                        <div>
                                          <span className="text-[11px] font-black uppercase tracking-wider text-slate-100 flex items-center gap-1.5">
                                            {tarjet.name}
                                            {isEquippedHere && (
                                              <span className="inline-block px-1.5 py-0.5 text-[8px] font-bold uppercase tracking-wider bg-emerald-500 text-black">
                                                Activo
                                              </span>
                                            )}
                                            {isEquippedElsewhere && (
                                              <span className="inline-block px-1.5 py-0.5 text-[8px] font-bold uppercase tracking-wider bg-amber-500 text-black">
                                                En S{otherSlotIndex + 1}
                                              </span>
                                            )}
                                          </span>
                                          <p className="text-[10px] font-mono text-slate-400 leading-snug mt-1">
                                            {tarjet.description}
                                          </p>
                                        </div>
                                      </div>

                                      {/* Modificadores de disparo si aplican */}
                                      {tarjet.firePatternModifier && (
                                        <div className="mt-2.5 grid grid-cols-2 gap-1.5 border-t border-white/5 pt-2 text-[9px] font-mono">
                                          {tarjet.firePatternModifier.damageMultiplier !== undefined && (
                                            <div className="flex justify-between items-center bg-black/35 px-1.5 py-0.5">
                                              <span className="text-slate-500">Daño</span>
                                              <span className={tarjet.firePatternModifier.damageMultiplier >= 1 ? 'text-emerald-400' : 'text-amber-400'}>
                                                {tarjet.firePatternModifier.damageMultiplier >= 1 ? '+' : ''}
                                                {((tarjet.firePatternModifier.damageMultiplier - 1) * 100).toFixed(0)}%
                                              </span>
                                            </div>
                                          )}
                                          {tarjet.firePatternModifier.spread !== undefined && (
                                            <div className="flex justify-between items-center bg-black/35 px-1.5 py-0.5">
                                              <span className="text-slate-500">Dispersión</span>
                                              <span className={tarjet.firePatternModifier.spread <= 0 ? 'text-emerald-400' : 'text-amber-400'}>
                                                {tarjet.firePatternModifier.spread > 0 ? '+' : ''}
                                                {(tarjet.firePatternModifier.spread * 100).toFixed(1)}%
                                              </span>
                                            </div>
                                          )}
                                          {tarjet.firePatternModifier.lanes !== undefined && (
                                            <div className="flex justify-between items-center bg-black/35 px-1.5 py-0.5">
                                              <span className="text-slate-500">Líneas</span>
                                              <span className="text-cyan-400">
                                                {tarjet.firePatternModifier.lanes}
                                              </span>
                                            </div>
                                          )}
                                          {tarjet.firePatternModifier.burstCount !== undefined && (
                                            <div className="flex justify-between items-center bg-black/35 px-1.5 py-0.5">
                                              <span className="text-slate-500">Ráfaga</span>
                                              <span className="text-cyan-400">
                                                {tarjet.firePatternModifier.burstCount} disp
                                              </span>
                                            </div>
                                          )}
                                          {tarjet.firePatternModifier.cadenceFrames !== undefined && (
                                            <div className="flex justify-between items-center bg-black/35 px-1.5 py-0.5">
                                              <span className="text-slate-500">Cadencia (f)</span>
                                              <span className="text-cyan-400">
                                                {tarjet.firePatternModifier.cadenceFrames}
                                              </span>
                                            </div>
                                          )}
                                        </div>
                                      )}

                                      {/* Acción de instalación */}
                                      <div className="mt-3">
                                        {isEquippedHere ? (
                                          <div className="text-center py-1.5 border border-emerald-500/20 bg-emerald-500/5 text-[9px] font-black uppercase tracking-[0.16em] text-emerald-300">
                                            Instalado en este Slot
                                          </div>
                                        ) : isEquippedElsewhere ? (
                                          <button
                                            type="button"
                                            onClick={() => handleSelectWeaponTarjet(activeTarjetSlotIndex, tarjet.id)}
                                            className="w-full border border-amber-400/35 bg-amber-400/10 px-2 py-1.5 text-[9px] font-black uppercase tracking-[0.16em] text-amber-200 transition hover:border-amber-300 hover:bg-amber-400/20 cursor-pointer"
                                          >
                                            Intercambiar de Slot
                                          </button>
                                        ) : (
                                          <button
                                            type="button"
                                            onClick={() => handleSelectWeaponTarjet(activeTarjetSlotIndex, tarjet.id)}
                                            className="w-full border border-cyan-400/35 bg-cyan-400/10 px-2 py-1.5 text-[9px] font-black uppercase tracking-[0.16em] text-cyan-200 transition hover:border-cyan-300 hover:bg-cyan-400/20 cursor-pointer"
                                          >
                                            Equipar Tarjet
                                          </button>
                                        )}
                                      </div>
                                    </div>
                                  );
                                });
                              })()}
                            </div>

                            {/* Información de ayuda en la parte inferior */}
                            <div className="border border-cyan-500/10 bg-cyan-500/5 p-2 text-[9px] font-mono leading-relaxed text-cyan-200/60">
                              💡 Al equipar un Tarjet que ya está instalado en otro slot, se intercambiarán automáticamente sus posiciones para mantener la estabilidad del núcleo del arma.
                            </div>
                          </motion.div>
                        )}
                      </AnimatePresence>
                    )}
                  </div>
                )}

                {activeViveroPanel === 'deploy' && (
                  <div className="space-y-4">
                    <div className="grid grid-cols-5 gap-2">
                      {deploymentUnits.map((unit, index) => {
                        const isActiveSlot = activeDeploymentSlot === index;

                        return (
                          <div key={index} className="relative min-w-0">
                            <button
                              onClick={() => handleSelectDeploymentSlot(index)}
                              className={`h-16 w-full border px-2 text-left transition ${
                                isActiveSlot
                                  ? 'border-cyan-400 bg-cyan-500/20 text-cyan-100 shadow-[0_0_12px_rgba(34,211,238,0.25)]'
                                  : unit
                                    ? 'border-cyan-500/30 bg-black/50 text-slate-200 hover:border-cyan-400'
                                    : 'border-white/10 bg-black/30 text-slate-600 hover:border-cyan-500/40 hover:text-cyan-400'
                              }`}
                              title={unit ? unit.name : `Slot ${index + 1} vacante`}
                            >
                              <div className="text-[10px] font-black uppercase tracking-widest">S{index + 1}</div>
                              <div className="truncate text-[9px] font-mono uppercase">
                                {unit ? unit.name : 'Vacante'}
                              </div>
                            </button>
                            {unit && (
                              <button
                                onClick={(event) => {
                                  event.stopPropagation();
                                  clearDeploymentSlot(index);
                                }}
                                className="absolute -right-1.5 -top-1.5 flex h-5 w-5 items-center justify-center rounded-full border border-red-500/40 bg-black text-red-400 hover:bg-red-500 hover:text-black"
                                title={`Liberar slot ${index + 1}`}
                              >
                                <X size={11} />
                              </button>
                            )}
                          </div>
                        );
                      })}
                    </div>
                    <div className="border border-white/10 bg-black/35 p-3 text-[10px] font-mono uppercase text-slate-400">
                      {activeDeploymentUnit
                        ? `Slot ${activeDeploymentSlot + 1}: ${activeDeploymentUnit.name}`
                        : `Slot ${activeDeploymentSlot + 1}: selecciona una unidad desde Unidades`}
                      <div className="mt-1 text-[9px] text-emerald-300/70">
                        Formacion guardada automaticamente.
                      </div>
                    </div>
                    <button
                      onClick={handleDeploy}
                      disabled={assignedDeploymentCount === 0}
                      className={`w-full py-4 text-base font-black uppercase tracking-[0.18em] shadow-lg transition active:scale-95 ${
                        assignedDeploymentCount > 0
                          ? 'bg-cyan-500 text-black shadow-cyan-900/30 hover:bg-cyan-300'
                          : 'cursor-not-allowed bg-slate-800 text-slate-600 shadow-none'
                      }`}
                    >
                      <Play size={22} fill="currentColor" className="mr-2 inline" />
                      Desplegar {assignedDeploymentCount > 0 ? `x${assignedDeploymentCount}` : ''}
                    </button>
                  </div>
                )}
              </div>
            </div>
          </motion.aside>
        )}
      </AnimatePresence>

      <PartsSelectorModal
        isOpen={activeModalSlot !== null}
        activeSlot={activeModalSlot}
        currentPartId={build && activeModalSlot
          ? (build.parts as any)[activeModalSlot === 'SISTEMA' ? 'sistema' : activeModalSlot === 'ARMA' ? 'arma' : 'movimiento']
          : undefined}
        onSelectPart={handleSelectPart}
        onClose={() => setActiveModalSlot(null)}
      />

    </div>
  );
}
