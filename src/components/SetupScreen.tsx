import React, { useState, useMemo, useEffect, useRef } from 'react';
import { ROBOT_CONFIGS, SHOP_CATALOG } from '../constants';
import { RobotConfig, RobotBuild } from '../types';
import PartsSelectorModal from './PartsSelectorModal';
import { Play, Trash2, History, Copy, Save, Undo2, Zap, Activity } from 'lucide-react';
import IncubatorArena from './IncubatorArena';
import { buildRobot } from '../utils/buildRobot';
import { PARTS_DB } from '../data/partsData';
import { UnitIdentityManager, TRAIT_CATALOG, UnitIdentity } from '../utils/UnitIdentityManager';
import {
  generateViveroLog, ViveroLogEntry,
  computeViveroState, VIVERO_STATE_CONFIG,
  generateUnitBio
} from '../utils/NarrativeEngine';

interface SetupScreenProps {
  onDeploy: (units: RobotConfig[]) => void;
  dataShards: number;
  customConfigs: RobotConfig[];
  playerInventory: string[];
  onBuyItem: (itemId: string, price: number) => boolean;
  onOpenWorkshop: (baseConfig: RobotConfig) => void;
  onSaveCustomConfig: (config: RobotConfig, cost: number) => void;
  onDeleteCustomConfig: (id: string, refund: number) => void;
  onUpdateCustomConfig?: (config: RobotConfig) => void;
  onViewHistory?: () => void;
  sessionConfig: { robotId: string | null; gameMode: string };
  onChangeSessionConfig: (config: { robotId: string | null; gameMode: string }) => void;
}

export default function SetupScreen({
  onDeploy, dataShards, customConfigs, onSaveCustomConfig,
  onDeleteCustomConfig, onUpdateCustomConfig, onViewHistory,
  sessionConfig, onChangeSessionConfig
}: SetupScreenProps) {

  const robots = customConfigs;
  const selectedRobotId = sessionConfig.robotId;
  const gameMode = sessionConfig.gameMode as 'duel' | 'chaos' | 'squad';
  const setSelectedRobotId = (id: string | null) => onChangeSessionConfig({ ...sessionConfig, robotId: id });
  const setGameMode = (mode: 'duel' | 'chaos' | 'squad') => onChangeSessionConfig({ ...sessionConfig, gameMode: mode });

  const [build, setBuild] = useState<RobotBuild | null>(null);
  const [activeModalSlot, setActiveModalSlot] = useState<'SISTEMA' | 'ARMA' | 'MOVIMIENTO' | null>(null);

  // Identity system
  const [identities, setIdentities] = useState<Record<string, UnitIdentity>>({} as Record<string, UnitIdentity>);
  const [viveroLogs, setViveroLogs] = useState<ViveroLogEntry[]>([]);
  const logEndRef = useRef<HTMLDivElement>(null);

  const selectedRobot = robots.find(r => r.id === selectedRobotId) || null;
  const selectedIdentity = selectedRobot ? identities[selectedRobot.classId] : null;

  // Load identities
  useEffect(() => {
    const map: Record<string, UnitIdentity> = {};
    robots.forEach(r => { map[r.classId] = UnitIdentityManager.getIdentity(r.classId); });
    setIdentities(map);
  }, [robots]);

  // Vivero live log
  useEffect(() => {
    const idList = Object.values(identities) as UnitIdentity[];
    const state = computeViveroState(idList);

    let timeoutId: NodeJS.Timeout;

    const scheduleNextLog = () => {
      const delay = 8000 + Math.random() * 10000; // 8 to 18 segundos
      timeoutId = setTimeout(() => {
        const entry = generateViveroLog(idList, state === 'alert' || state === 'corrupted');
        setViveroLogs(prev => [...prev.slice(-29), entry]);
        scheduleNextLog();
      }, delay);
    };

    scheduleNextLog();

    // Seed initial logs (solo 2 para no saturar al entrar)
    if (viveroLogs.length === 0 && idList.length > 0) {
      const seeds = Array.from({ length: 2 }, () => generateViveroLog(idList));
      setViveroLogs(seeds);
    }

    return () => clearTimeout(timeoutId);
  }, [identities]);

  useEffect(() => {
    logEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [viveroLogs]);

  // Build sync
  useEffect(() => {
    if (selectedRobot) {
      const parts = {
        sistema: selectedRobot.parts?.system || null,
        arma: selectedRobot.parts?.weapon || null,
        movimiento: selectedRobot.parts?.movement || null
      };
      setBuild(buildRobot(selectedRobot.id, selectedRobot.name, parts));
    } else {
      setBuild(null);
    }
  }, [selectedRobotId, robots]);

  const hasUnsavedChanges = useMemo(() => {
    if (!selectedRobot || !build) return false;
    return (
      selectedRobot.parts?.system !== (build.parts.sistema || undefined) ||
      selectedRobot.parts?.weapon !== (build.parts.arma || undefined) ||
      selectedRobot.parts?.movement !== (build.parts.movimiento || undefined)
    );
  }, [selectedRobot, build]);

  const handleSelectPart = (partId: string) => {
    if (!build || !activeModalSlot) return;
    const keyMap = { 'SISTEMA': 'sistema', 'ARMA': 'arma', 'MOVIMIENTO': 'movimiento' } as const;
    const newParts = { ...build.parts, [keyMap[activeModalSlot]]: partId };
    setBuild(buildRobot(build.id, build.name, newParts));
  };

  const handleSave = () => {
    if (!selectedRobot || !build) return;
    const newParts = { system: build.parts.sistema || undefined, weapon: build.parts.arma || undefined, movement: build.parts.movimiento || undefined };
    if (onUpdateCustomConfig) onUpdateCustomConfig({ ...selectedRobot, parts: newParts });
  };

  const handleCancel = () => {
    if (selectedRobot) {
      const parts = { sistema: selectedRobot.parts?.system || null, arma: selectedRobot.parts?.weapon || null, movimiento: selectedRobot.parts?.movement || null };
      setBuild(buildRobot(selectedRobot.id, selectedRobot.name, parts));
    }
  };

  // Función auxiliar para calcular el valor total de las piezas de un robot
  const getRobotValue = (config: RobotConfig) => {
    if (!config.parts) return 0;
    const p = config.parts;
    const allParts = [...SHOP_CATALOG.protections, ...SHOP_CATALOG.weapons, ...SHOP_CATALOG.movements];
    let value = 0;
    if (p.system) value += allParts.find(x => x.id === p.system)?.cost || 0;
    if (p.weapon) value += allParts.find(x => x.id === p.weapon)?.cost || 0;
    if (p.movement) value += allParts.find(x => x.id === p.movement)?.cost || 0;
    return value;
  };

  const handleClone = () => {
    if (!selectedRobot) return;
    
    const cloneCost = getRobotValue(selectedRobot);
    if (dataShards < cloneCost) {
      alert(`❌ Fragmentos insuficientes. Necesitas ${cloneCost} para replicar las piezas de este robot.`);
      return;
    }

    const newConfig: RobotConfig = {
      ...selectedRobot,
      id: crypto.randomUUID(),
      classId: crypto.randomUUID(),
      name: `${selectedRobot.name} (Copia)`
    };
    onSaveCustomConfig(newConfig, cloneCost);
  };

  const handleDelete = () => {
    if (!selectedRobot) return;
    
    // Evitar borrar si solo queda uno
    if (customConfigs.length <= 1) {
      alert("⚠️ Protocolo de seguridad: No puedes desarmar tu última unidad.");
      return;
    }

    const scrapValue = getRobotValue(selectedRobot);
    
    if (window.confirm(`¿DESARMAR a ${selectedRobot.name}? Recuperarás ${scrapValue} Fragmentos de Datos.`)) {
      // Llamamos directamente a la prop onDeleteCustomConfig
      onDeleteCustomConfig(selectedRobot.id, scrapValue);
      setSelectedRobotId(null);
    }
  };

  const spawnAdaptiveEnemy = (budget: number, suffix: string, team: string): RobotConfig => {
    const hi = budget >= 300, mi = budget >= 150 && budget < 300;
    const prots = SHOP_CATALOG.protections.filter(p => hi ? p.cost >= 100 : mi ? p.cost <= 100 : p.cost <= 50);
    const wpns  = SHOP_CATALOG.weapons.filter(w => hi ? w.cost >= 100 : mi ? w.cost <= 100 : w.cost <= 50);
    const movs  = SHOP_CATALOG.movements.filter(m => hi ? m.cost >= 100 : mi ? m.cost <= 100 : m.cost <= 50);
    const prot = prots[Math.floor(Math.random() * prots.length)] || SHOP_CATALOG.protections[0];
    const wpn  = wpns[Math.floor(Math.random() * wpns.length)]   || SHOP_CATALOG.weapons[0];
    const mov  = movs[Math.floor(Math.random() * movs.length)]   || SHOP_CATALOG.movements[0];
    return {
      id: `enemy_${suffix}`, classId: `enemy_${prot.id}_${wpn.id}_${mov.id}`,
      name: `Adaptativo-${suffix}`, health: prot.health, radius: prot.radius,
      color: '#ef4444', damage: wpn.damage, cooldown: wpn.cooldown, speed: mov.speed,
      aggressiveness: 0.3 + Math.random() * 0.6, evasion: 0.3 + Math.random() * 0.6,
      chassisType: prot.type, weaponType: wpn.type, locomotionType: mov.type,
      team, enableLegacyLogicChains: false
    };
  };

  const handleDeployUnit = () => {
    if (!selectedRobot || !build) return;
    const playerConfig: RobotConfig = {
      ...selectedRobot, id: 'player_1',
      team: gameMode === 'chaos' ? 'ffa_player' : 'team_blue',
      parts: { system: build.parts.sistema || undefined, weapon: build.parts.arma || undefined, movement: build.parts.movimiento || undefined },
      health: build.derivedStats.hp, damage: build.derivedStats.dmg,
      evasion: build.derivedStats.eva, aggressiveness: build.derivedStats.agr,
      robotAbilities: build.abilities, enableLegacyLogicChains: false,
    };
    const budget = playerConfig.cost || 100;
    const units: RobotConfig[] = [playerConfig];
    if (gameMode === 'duel')        { units.push(spawnAdaptiveEnemy(budget, '1', 'team_red')); }
    else if (gameMode === 'chaos')  { units.push(spawnAdaptiveEnemy(budget,'1','ffa_1'), spawnAdaptiveEnemy(budget,'2','ffa_2'), spawnAdaptiveEnemy(budget,'3','ffa_3')); }
    else if (gameMode === 'squad')  {
      units.push({ ...playerConfig, id: 'player_2', name: `${playerConfig.name} (Clon 1)` });
      units.push({ ...playerConfig, id: 'player_3', name: `${playerConfig.name} (Clon 2)` });
      units.push(spawnAdaptiveEnemy(budget,'1','team_red'), spawnAdaptiveEnemy(budget,'2','team_red'), spawnAdaptiveEnemy(budget,'3','team_red'));
    }
    onDeploy(units);
  };

  const viveroState = computeViveroState(Object.values(identities));
  const stateConfig = VIVERO_STATE_CONFIG[viveroState];

  const logTypeStyle: Record<string, string> = {
    system:     'text-gray-400',
    behavioral: 'text-cyan-300',
    warning:    'text-orange-400',
    evolution:  'text-violet-400',
  };

  const evoColors = ['text-gray-400','text-blue-400','text-emerald-400','text-amber-400','text-orange-400','text-red-400'];
  const evoBars   = (lvl: number) => Array.from({length: 5}, (_, i) => (
    <div key={i} className={`h-1.5 flex-1 rounded-full ${i < lvl ? 'bg-violet-500' : 'bg-gray-700'}`} />
  ));

  return (
    <div className="w-full h-full flex flex-col text-gray-100 font-sans bg-gray-950">

      {/* ── VIVERO HEADER ─────────────────────────── */}
      <div className="flex items-center justify-between px-6 py-3 border-b border-gray-800">
        <div>
          <h1 className="text-2xl font-black tracking-widest uppercase bg-clip-text text-transparent bg-gradient-to-r from-emerald-400 to-cyan-400">
            VIVERO
          </h1>
          <p className="text-xs text-gray-500 tracking-widest uppercase">Incubadora Evolutiva</p>
        </div>

        {/* Estado del Vivero */}
        <div className={`flex items-center gap-2 px-3 py-1.5 rounded-lg border text-xs font-bold uppercase tracking-widest ${stateConfig.bgClass} ${stateConfig.borderClass}`}
          style={{ color: stateConfig.color }}>
          <span className={stateConfig.pulse ? 'animate-pulse' : ''}>●</span>
          {stateConfig.label}
        </div>

        {onViewHistory && (
          <button onClick={onViewHistory}
            className="flex items-center gap-2 px-3 py-1.5 bg-gray-900 border border-gray-700 hover:bg-gray-800 rounded-lg text-xs text-gray-400 transition-colors">
            <History size={13} /> CRÓNICAS
          </button>
        )}
      </div>

      {/* ── MAIN LAYOUT ───────────────────────────── */}
      <div className="flex-1 flex min-h-0 overflow-hidden">

        {/* LEFT: Roster de unidades */}
        <div className="w-52 flex-none border-r border-gray-800 flex flex-col overflow-y-auto">
          <div className="px-3 py-2 text-xs text-gray-500 uppercase tracking-widest border-b border-gray-800">
            Unidades ({robots.length})
          </div>
          {robots.map(robot => {
            const ident = identities[robot.classId];
            const isSelected = robot.id === selectedRobotId;
            const winRate = ident ? UnitIdentityManager.getWinRate(ident) : 0;
            const topTrait = ident?.traits[0] ? TRAIT_CATALOG[ident.traits[0]] : null;
            return (
              <button key={robot.id} onClick={() => setSelectedRobotId(selectedRobotId === robot.id ? null : robot.id)}
                className={`w-full text-left px-3 py-3 border-b border-gray-800/60 transition-all ${isSelected ? 'bg-cyan-500/10 border-l-2 border-l-cyan-500' : 'hover:bg-gray-800/50'}`}>
                <div className="flex items-center gap-2">
                  <div className="w-3 h-3 rounded-full flex-none" style={{ backgroundColor: robot.color, boxShadow: `0 0 6px ${robot.color}` }} />
                  <div className="flex-1 min-w-0">
                    <div className="text-xs font-bold text-white truncate">
                      {ident ? `${ident.technicalId}` : robot.name}
                    </div>
                    <div className="text-xs text-gray-500 truncate">
                      {ident ? `"${ident.alias}"` : '—'}
                    </div>
                  </div>
                </div>
                {ident && ident.battlesTotal > 0 && (
                  <div className="mt-1.5 flex items-center gap-1">
                    <div className="text-xs" style={{ color: stateConfig.color }}>{topTrait?.emoji || '·'}</div>
                    <div className="flex-1 h-1 bg-gray-700 rounded-full overflow-hidden">
                      <div className="h-full bg-emerald-500 rounded-full" style={{ width: `${winRate}%` }} />
                    </div>
                    <span className="text-xs text-gray-500">{winRate}%</span>
                  </div>
                )}
              </button>
            );
          })}
        </div>

        {/* CENTER: Ficha de identidad + slots */}
        <div className="flex-1 flex flex-col relative overflow-hidden">
          
          {/* Fondo vivo: Sandbox Pasivo */}
          <IncubatorArena robots={robots} identities={identities} logs={viveroLogs} />

          <div className="flex-1 overflow-y-auto z-10 flex flex-col pointer-events-none">
            {/* Wrapper que re-activa pointer events para el contenido interactivo */}
            <div className="pointer-events-auto h-full flex flex-col">
              {selectedRobot && build && selectedIdentity ? (
                <div className="p-5 flex flex-col gap-5 h-full">

                  {/* FICHA DE IDENTIDAD */}
                  <div className="bg-gray-900/80 backdrop-blur-md border border-gray-800 rounded-xl p-4 shadow-2xl">
                <div className="flex items-start justify-between mb-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <div className="w-4 h-4 rounded-full" style={{ backgroundColor: selectedRobot.color, boxShadow: `0 0 8px ${selectedRobot.color}` }} />
                      <span className="text-lg font-black text-white tracking-tight">{selectedIdentity.technicalId}</span>
                      <span className="text-lg text-gray-400 font-light">"{selectedIdentity.alias}"</span>
                    </div>
                    <p className="text-xs text-gray-500 mt-1">{generateUnitBio(selectedIdentity)}</p>
                  </div>
                  <div className="text-right">
                    <div className="text-xs text-gray-500 uppercase mb-1">Nivel Evo.</div>
                    <div className={`text-2xl font-black ${evoColors[selectedIdentity.evolutionLevel]}`}>
                      {selectedIdentity.evolutionLevel}
                    </div>
                  </div>
                </div>

                {/* Barra de evolución */}
                <div className="flex gap-1 mb-3">{evoBars(selectedIdentity.evolutionLevel)}</div>

                {/* Stats rápidos */}
                <div className="grid grid-cols-4 gap-2 text-center mb-3">
                  {[
                    { label: 'Batallas', val: selectedIdentity.battlesTotal, color: 'text-gray-300' },
                    { label: 'Victorias', val: selectedIdentity.victories,   color: 'text-emerald-400' },
                    { label: 'Kills',     val: selectedIdentity.totalKills,   color: 'text-red-400' },
                    { label: 'Win%',      val: `${UnitIdentityManager.getWinRate(selectedIdentity)}%`, color: 'text-cyan-400' },
                  ].map(s => (
                    <div key={s.label} className="bg-gray-800/50 rounded-lg p-2">
                      <div className={`text-base font-black ${s.color}`}>{s.val}</div>
                      <div className="text-xs text-gray-500">{s.label}</div>
                    </div>
                  ))}
                </div>

                {/* Traits psicológicos */}
                {selectedIdentity.traits.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 mb-3">
                    {selectedIdentity.traits.map(tid => {
                      const t = TRAIT_CATALOG[tid];
                      if (!t) return null;
                      return (
                        <span key={tid} className={`text-xs font-bold px-2 py-0.5 rounded-full bg-gray-800 border border-gray-700 ${t.color}`}>
                          {t.emoji} {t.label}
                        </span>
                      );
                    })}
                  </div>
                )}

                {/* Wound memory */}
                {selectedIdentity.woundMemories.length > 0 && (
                  <div className="border-t border-gray-800 pt-2">
                    <div className="text-xs text-gray-600 uppercase tracking-widest mb-1">Memoria de heridas</div>
                    {selectedIdentity.woundMemories.map((w, i) => (
                      <div key={i} className="text-xs text-gray-500 py-0.5">
                        <span className="text-red-500 mr-1">✕</span>{w.description}
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* SLOTS DE PIEZAS */}
              <div>
                <h2 className="text-xs font-bold text-gray-500 uppercase tracking-widest mb-2 flex items-center gap-2">
                  <Zap size={12} className="text-indigo-400" /> Configuración de Piezas
                </h2>
                <div className="grid grid-cols-3 gap-3">
                  {(['SISTEMA', 'ARMA', 'MOVIMIENTO'] as const).map(slot => {
                    const keyMap = { SISTEMA: 'sistema', ARMA: 'arma', MOVIMIENTO: 'movimiento' } as const;
                    const partId = build.parts[keyMap[slot]];
                    const part = partId ? PARTS_DB[partId] : null;
                    return (
                      <div key={slot} onClick={() => setActiveModalSlot(slot)}
                        className={`p-3 rounded-xl border cursor-pointer transition-all text-center ${part ? 'bg-gray-800/80 border-gray-600 hover:border-cyan-500/50' : 'bg-gray-900/50 border-gray-800 border-dashed hover:border-gray-600'}`}>
                        <div className="text-xs font-bold text-gray-500 uppercase mb-1">{slot}</div>
                        <div className={`text-sm font-bold ${part ? 'text-white' : 'text-gray-600'}`}>
                          {part ? part.name : 'Vacío'}
                        </div>
                        {part?.activeAbility && (
                          <div className="text-xs text-indigo-400 mt-1">{part.activeAbility.name}</div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* TELEMETRÍA */}
              <div className="bg-gray-900/50 border border-gray-800 rounded-xl p-4">
                <h2 className="text-xs font-bold text-gray-500 uppercase tracking-widest mb-3 flex items-center gap-2">
                  <Activity size={12} className="text-emerald-400" /> Telemetría de Combate
                </h2>
                <div className="grid grid-cols-4 gap-2">
                  {[
                    { k: 'HP',  v: build.derivedStats.hp.toFixed(0),  c: 'text-emerald-400' },
                    { k: 'DMG', v: build.derivedStats.dmg.toFixed(1), c: 'text-red-400' },
                    { k: 'EVA', v: build.derivedStats.eva.toFixed(2), c: 'text-blue-400' },
                    { k: 'AGR', v: build.derivedStats.agr.toFixed(2), c: 'text-orange-400' },
                  ].map(s => (
                    <div key={s.k} className="text-center bg-gray-800/40 rounded-lg p-2">
                      <div className={`font-mono font-black ${s.c}`}>{s.v}</div>
                      <div className="text-xs text-gray-500">{s.k}</div>
                    </div>
                  ))}
                </div>
              </div>

              {/* ACTION BAR */}
              <div className="mt-auto bg-gray-900/50 border border-gray-800 rounded-xl p-3 flex items-center gap-3 flex-wrap">
                <div className="flex items-center gap-2">
                  <span className="text-xs text-gray-500 uppercase">Modo:</span>
                  <select value={gameMode} onChange={e => setGameMode(e.target.value as any)}
                    className="bg-gray-800 border border-gray-700 text-white text-xs rounded-lg py-1.5 px-2 focus:outline-none focus:border-cyan-500">
                    <option value="duel">Duelo 1v1</option>
                    <option value="chaos">Caos Total</option>
                    <option value="squad">Pelotón 3v3</option>
                  </select>
                </div>
                <div className="flex gap-2 ml-auto flex-wrap">
                  {hasUnsavedChanges && (
                    <>
                      <button onClick={handleCancel} className="px-3 py-1.5 flex items-center gap-1.5 bg-gray-800 hover:bg-gray-700 text-gray-300 rounded-lg text-xs font-bold border border-gray-700">
                        <Undo2 size={13} /> Cancelar
                      </button>
                      <button onClick={handleSave} className="px-3 py-1.5 flex items-center gap-1.5 bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg text-xs font-bold shadow-[0_0_12px_rgba(16,185,129,0.3)]">
                        <Save size={13} /> Guardar
                      </button>
                    </>
                  )}
                  {!hasUnsavedChanges && (
                    <button 
                      onClick={handleClone} 
                      disabled={dataShards < getRobotValue(selectedRobot)}
                      className={`px-3 py-1.5 flex items-center gap-2 border rounded-lg transition-colors text-xs font-bold ${
                        dataShards < getRobotValue(selectedRobot) 
                        ? 'bg-gray-800/50 border-gray-700 text-gray-500 cursor-not-allowed' 
                        : 'bg-purple-900/30 hover:bg-purple-900/60 border-purple-500/30 text-purple-400'
                      }`}
                    >
                      <Copy size={13} /> Clonar ({getRobotValue(selectedRobot)})
                    </button>
                  )}
                  <button onClick={handleDelete} className="px-3 py-1.5 flex items-center gap-2 bg-red-900/30 hover:bg-red-900/60 border border-red-500/30 text-red-400 rounded-lg transition-colors text-xs font-bold">
                    <Trash2 size={13} /> DESARMAR
                  </button>
                  <button onClick={handleDeployUnit}
                    className="px-5 py-1.5 flex items-center gap-2 bg-blue-600 hover:bg-blue-500 text-white rounded-lg text-xs font-black shadow-[0_0_15px_rgba(37,99,235,0.5)] uppercase tracking-wider">
                    <Play size={14} /> Lanzar al Combate
                  </button>
                </div>
              </div>
            </div>
          ) : null}
          </div>
        </div>
      </div>

        {/* RIGHT: Log vivo del Vivero */}
        <div className="w-64 flex-none border-l border-gray-800 flex flex-col">
          <div className="px-3 py-2 border-b border-gray-800 flex items-center justify-between">
            <span className="text-xs text-gray-500 uppercase tracking-widest">Log del Vivero</span>
            <span className={`text-xs font-bold animate-pulse`} style={{ color: stateConfig.color }}>● LIVE</span>
          </div>
          <div className={`mx-2 mt-2 mb-1 px-2 py-1 rounded text-xs border ${stateConfig.bgClass} ${stateConfig.borderClass}`}
            style={{ color: stateConfig.color }}>
            {stateConfig.description}
          </div>
          <div className="flex-1 overflow-y-auto px-2 py-1 space-y-0.5 font-mono text-xs">
            {viveroLogs.map(entry => (
              <div key={entry.id} className={`py-0.5 leading-snug ${logTypeStyle[entry.type] || 'text-gray-400'}`}>
                <span className="text-gray-600 mr-1">{entry.timestamp}</span>
                {entry.message}
              </div>
            ))}
            <div ref={logEndRef} />
          </div>
        </div>

      </div>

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
