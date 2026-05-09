import React, { useState, useEffect, useMemo, useRef } from 'react';
import { 
  Plus, Play, Info, Trash2, Copy, Save, X, Cpu, 
  Zap, Crosshair, BarChart3, Terminal, Activity, 
  Dna, Microscope, AlertTriangle, ShieldCheck, Layers
} from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { RobotConfig, RobotState } from '../types';
import { SHOP_CATALOG, PROTECTIONS, WEAPONS, MOVEMENTS } from '../constants';
import { UnitIdentity, UnitIdentityManager, TRAIT_CATALOG } from '../utils/UnitIdentityManager';
import { 
  ViveroLogEntry, 
  generateViveroLog, 
  computeViveroState
} from '../utils/NarrativeEngine';
import IncubatorArena from './IncubatorArena';
import PartsSelectorModal from './PartsSelectorModal';
import { PARTS_DB } from '../data/partsData';

interface SetupScreenProps {
  onDeploy: (units: RobotConfig[]) => void;
  dataShards: number;
  customConfigs: RobotConfig[];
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
  const [identities, setIdentities] = useState<Record<string, UnitIdentity>>({});
  const [viveroLogs, setViveroLogs] = useState<ViveroLogEntry[]>([]);
  const logEndRef = useRef<HTMLDivElement>(null);

  const selectedRobot = useMemo(() => 
    customConfigs.find(r => r.id === selectedRobotId) || null, 
  [customConfigs, selectedRobotId]);

  const selectedIdentity = selectedRobot ? identities[selectedRobot.classId] : null;

  // --- Effects ---
  useEffect(() => {
    const raw = localStorage.getItem('unit_identities');
    if (raw) setIdentities(JSON.parse(raw));
  }, []);

  useEffect(() => {
    if (selectedRobot && !build) {
      setBuild({
        parts: {
          sistema: selectedRobot.parts?.system || null,
          arma: selectedRobot.parts?.weapon || null,
          movimiento: selectedRobot.parts?.movement || null
        }
      });
    }
  }, [selectedRobot, build]);

  // Log auto-scroll
  useEffect(() => {
    logEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [viveroLogs]);

  // Narrative Simulation
  useEffect(() => {
    const idList = Object.values(identities);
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
    if (p?.system) sum += allParts.find(x => x.id === p.system)?.cost || 0;
    if (p?.weapon) sum += allParts.find(x => x.id === p.weapon)?.cost || 0;
    if (p?.movement) sum += allParts.find(x => x.id === p.movement)?.cost || 0;
    return 100 + sum;
  };

  const handleSave = () => {
    if (!selectedRobot || !build) return;
    const updated: RobotConfig = {
      ...selectedRobot,
      parts: {
        system: build.parts.sistema || undefined,
        weapon: build.parts.arma || undefined,
        movement: build.parts.movimiento || undefined
      }
    };
    onUpdateCustomConfig(updated);
    setBuild(null); // Force re-sync
  };

  const handleClone = () => {
    if (!selectedRobot) return;
    const cost = Math.floor(getRobotValue(selectedRobot) * 0.8);
    if (dataShards < cost) return alert("Fragmentos insuficientes para clonación.");

    const newRobot: RobotConfig = {
      ...selectedRobot,
      id: `clone_${Date.now()}`,
      name: `${selectedRobot.name} (v${(selectedRobot.configVersion || 1) + 1})`,
      configVersion: (selectedRobot.configVersion || 1) + 1
    };
    onSaveCustomConfig(newRobot, cost);
  };

  const handleDesguazar = () => {
    if (!selectedRobot) return;
    const confirm = window.confirm(`¿Iniciar protocolo de desguace para ${selectedRobot.name}?`);
    if (!confirm) return;

    const refund = Math.floor(getRobotValue(selectedRobot) * 0.7);
    onDeleteCustomConfig(selectedRobot.id, refund);
    setSelectedRobotId(null);
  };

  const handleDeploy = () => {
    if (!selectedRobot) return;
    onDeploy([selectedRobot]);
  };

  // --- Helpers ---
  const viveroState = computeViveroState(Object.values(identities));
  const stateConfig = VIVERO_STATE_CONFIG[viveroState];

  const evoColors = ['text-gray-500', 'text-blue-400', 'text-emerald-400', 'text-amber-400', 'text-orange-400', 'text-red-400'];

  return (
    <div className="flex flex-col lg:flex-row gap-6 h-full max-h-[calc(100vh-120px)] overflow-hidden">
      
      {/* --- Sidebar: Roster --- */}
      <aside className="w-full lg:w-80 flex flex-col gap-4 bg-gray-900/50 rounded-3xl border border-gray-800 p-4 overflow-hidden">
        <div className="flex items-center justify-between px-2 mb-2">
          <h2 className="text-xs font-black text-gray-500 uppercase tracking-widest flex items-center gap-2">
            <Layers size={14} /> Ecosistema Activo
          </h2>
          <span className="text-[10px] font-mono text-blue-500 bg-blue-500/10 px-2 py-0.5 rounded-full border border-blue-500/20">
            {customConfigs.length} ENTIDADES
          </span>
        </div>

        <div className="flex-1 overflow-y-auto space-y-2 pr-1 custom-scrollbar">
          {customConfigs.map(robot => {
            const ident = identities[robot.classId];
            const isSelected = robot.id === selectedRobotId;
            const winRate = ident ? UnitIdentityManager.getWinRate(ident) : 0;
            
            return (
              <button
                key={robot.id}
                onClick={() => setSelectedRobotId(robot.id)}
                className={`w-full group relative p-3 rounded-2xl border transition-all text-left overflow-hidden ${
                  isSelected 
                    ? 'bg-blue-600/10 border-blue-500 shadow-[0_0_15px_rgba(59,130,246,0.1)]' 
                    : 'bg-gray-800/40 border-gray-800 hover:border-gray-600'
                }`}
              >
                {/* Visual state indicator */}
                <div className={`absolute top-0 left-0 w-1 h-full ${isSelected ? 'bg-blue-500' : 'bg-transparent'}`} />
                
                <div className="flex items-center gap-3">
                  <div 
                    className="w-10 h-10 rounded-xl flex items-center justify-center text-white text-lg font-bold shadow-lg flex-shrink-0"
                    style={{ backgroundColor: robot.color }}
                  >
                    {robot.name[0]}
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="text-sm font-bold text-white truncate group-hover:text-blue-400 transition-colors">
                      {robot.name}
                    </div>
                    <div className="flex items-center gap-2 mt-1">
                      <div className="flex gap-0.5">
                        {Array.from({length: 5}).map((_, i) => (
                          <div 
                            key={i} 
                            className={`w-2.5 h-1 rounded-full ${i < (robot.configVersion || 1) ? evoColors[robot.configVersion || 1] || 'bg-blue-400' : 'bg-gray-800'}`} 
                          />
                        ))}
                      </div>
                      <span className="text-[8px] font-mono text-gray-500 uppercase tracking-tighter">
                        WR: {(winRate * 100).toFixed(0)}%
                      </span>
                    </div>
                  </div>
                </div>
              </button>
            );
          })}

          <button
            onClick={() => onOpenWorkshop(SHOP_CATALOG.protections[0] as any)} // Simplified new unit
            className="w-full p-4 rounded-2xl border-2 border-dashed border-gray-800 hover:border-emerald-500/50 hover:bg-emerald-500/5 text-gray-600 hover:text-emerald-400 transition-all flex items-center justify-center gap-2 font-bold uppercase text-xs"
          >
            <Plus size={16} /> Sintetizar Nueva Entidad
          </button>
        </div>
      </aside>

      {/* --- Main: Incubator & Config --- */}
      <main className="flex-1 flex flex-col gap-6 overflow-hidden">
        
        {/* Incubator Viewport */}
        <section className="relative h-2/5 min-h-[280px] bg-gray-950 rounded-[40px] border border-gray-800 overflow-hidden shadow-2xl group">
          <IncubatorArena 
            robots={customConfigs} 
            identities={identities} 
            logs={viveroLogs} 
          />
          
          {/* Overlay: UI Diegetica */}
          <div className="absolute inset-0 pointer-events-none p-6 flex flex-col justify-between">
            <div className="flex justify-between items-start">
              <div className="bg-gray-900/80 backdrop-blur-md px-4 py-2 rounded-2xl border border-white/5">
                <div className="flex items-center gap-2 text-[10px] font-black text-gray-400 uppercase tracking-widest">
                  <Activity size={12} className="text-blue-500 animate-pulse" /> Estado del Vivero
                </div>
                <div className={`text-lg font-black font-mono tracking-tighter ${stateConfig.color}`}>
                  {stateConfig.label}
                </div>
              </div>
              
              <div className="bg-gray-900/80 backdrop-blur-md px-4 py-2 rounded-2xl border border-white/5 text-right">
                <div className="text-[10px] font-black text-gray-400 uppercase tracking-widest">Resonancia Bio-Digital</div>
                <div className="text-lg font-black font-mono text-white">{(Math.random() * 100).toFixed(2)} MHz</div>
              </div>
            </div>

            {/* Terminal de Logs */}
            <div className="w-64 bg-gray-950/60 backdrop-blur-sm border border-white/5 rounded-2xl p-3 h-24 overflow-hidden relative">
              <div className="absolute top-0 left-0 right-0 h-4 bg-gradient-to-b from-gray-950/80 to-transparent z-10" />
              <div className="space-y-1">
                {viveroLogs.map((log, i) => (
                  <div key={i} className="text-[9px] font-mono leading-tight flex gap-2">
                    <span className="text-gray-600">[{log.time}]</span>
                    <span className={
                      log.type === 'behavior' ? 'text-blue-400' :
                      log.type === 'psychology' ? 'text-purple-400' :
                      log.type === 'environmental' ? 'text-amber-400' : 'text-gray-400'
                    }>
                      {log.message}
                    </span>
                  </div>
                ))}
                <div ref={logEndRef} />
              </div>
            </div>
          </div>
        </section>

        {/* Configuration Panel */}
        <section className="flex-1 bg-gray-900/50 rounded-3xl border border-gray-800 p-6 flex flex-col gap-6 overflow-hidden relative">
          <AnimatePresence mode="wait">
            {!selectedRobot ? (
              <motion.div 
                initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
                className="flex-1 flex flex-col items-center justify-center text-center p-8"
              >
                <Dna size={64} className="text-gray-800 mb-4 animate-pulse" />
                <h3 className="text-xl font-bold text-gray-400">Ninguna entidad seleccionada</h3>
                <p className="text-sm text-gray-600 max-w-xs mt-2">
                  Selecciona un organismo del roster lateral para iniciar el proceso de recalibración o despliegue técnico.
                </p>
              </motion.div>
            ) : (
              <motion.div 
                key={selectedRobot.id}
                initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -20 }}
                className="flex-1 flex flex-col gap-6 overflow-hidden"
              >
                {/* Header: Identity */}
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-4">
                    <div 
                      className="w-14 h-14 rounded-2xl flex items-center justify-center text-white text-3xl font-black shadow-2xl"
                      style={{ backgroundColor: selectedRobot.color }}
                    >
                      {selectedRobot.name[0]}
                    </div>
                    <div>
                      <h2 className="text-2xl font-black text-white tracking-tighter uppercase">{selectedRobot.name}</h2>
                      <div className="flex items-center gap-3 mt-1">
                        <span className="text-xs font-mono text-emerald-400 bg-emerald-500/10 px-2 py-0.5 rounded border border-emerald-500/20">
                          ID: {selectedRobot.id.slice(0, 8)}
                        </span>
                        <span className="text-xs font-bold text-gray-500">
                          GENERACIÓN {selectedRobot.configVersion || 1}
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="flex gap-2">
                    <button 
                      onClick={handleClone}
                      className="p-3 bg-gray-800 hover:bg-gray-700 text-gray-300 rounded-2xl border border-gray-700 transition-all flex items-center gap-2 text-xs font-bold uppercase"
                      title="Clonar Entidad"
                    >
                      <Copy size={16} /> <span className="hidden sm:inline">Clonar</span>
                    </button>
                    <button 
                      onClick={handleDesguazar}
                      className="p-3 bg-gray-800 hover:bg-red-900/20 text-gray-500 hover:text-red-400 rounded-2xl border border-gray-700 hover:border-red-500/30 transition-all flex items-center gap-2 text-xs font-bold uppercase"
                      title="Desguazar Entidad"
                    >
                      <Trash2 size={16} /> <span className="hidden sm:inline">Desarmar</span>
                    </button>
                  </div>
                </div>

                {/* Grid: Parts & Stats */}
                <div className="flex-1 grid grid-cols-1 md:grid-cols-2 gap-6 overflow-hidden">
                  
                  {/* Left: Components Selection */}
                  <div className="space-y-4 overflow-y-auto pr-2 custom-scrollbar">
                    <h3 className="text-[10px] font-black text-gray-500 uppercase tracking-widest flex items-center gap-2 mb-2">
                      <Cpu size={14} /> Módulos Biosintéticos
                    </h3>
                    
                    {(['SISTEMA', 'ARMA', 'MOVIMIENTO'] as const).map(slot => {
                      const keyMap = { SISTEMA: 'sistema', ARMA: 'arma', MOVIMIENTO: 'movimiento' } as const;
                      const partId = build?.parts[keyMap[slot]];
                      const part = partId ? PARTS_DB[partId] : null;
                      
                      return (
                        <button
                          key={slot}
                          onClick={() => setActiveModalSlot(slot)}
                          className="w-full group p-4 rounded-2xl bg-gray-950 border border-gray-800 hover:border-blue-500/50 transition-all flex items-center justify-between"
                        >
                          <div className="flex items-center gap-4">
                            <div className="w-12 h-12 bg-gray-900 rounded-xl flex items-center justify-center text-gray-500 group-hover:text-blue-400 border border-gray-800 group-hover:border-blue-500/30 transition-all">
                              {slot === 'SISTEMA' ? <Cpu size={24} /> : slot === 'ARMA' ? <Crosshair size={24} /> : <Zap size={24} />}
                            </div>
                            <div className="text-left">
                              <div className="text-[10px] text-gray-600 font-bold uppercase">{slot}</div>
                              <div className="text-sm font-bold text-white uppercase">{part?.name || 'VACIÓ'}</div>
                            </div>
                          </div>
                          <div className="text-[10px] font-mono text-blue-500 uppercase font-black opacity-0 group-hover:opacity-100 transition-opacity">
                            MODIFICAR
                          </div>
                        </button>
                      );
                    })}

                    <button
                      onClick={handleSave}
                      disabled={!build}
                      className={`w-full py-4 rounded-2xl font-black text-sm tracking-widest uppercase transition-all flex items-center justify-center gap-2 border-2 ${
                        build 
                          ? 'bg-blue-600 hover:bg-blue-500 text-white border-blue-400/50 shadow-[0_0_20px_rgba(59,130,246,0.3)]' 
                          : 'bg-gray-800 text-gray-600 border-transparent cursor-not-allowed'
                      }`}
                    >
                      <Save size={18} /> Estabilizar Configuración
                    </button>
                  </div>

                  {/* Right: Biological Context */}
                  <div className="bg-gray-950 rounded-3xl p-6 border border-gray-800 flex flex-col gap-6 overflow-y-auto custom-scrollbar">
                    <h3 className="text-[10px] font-black text-purple-400 uppercase tracking-widest flex items-center gap-2">
                      <Microscope size={14} /> Análisis de Sujeto
                    </h3>

                    {selectedIdentity ? (
                      <div className="space-y-6">
                        {/* Traits */}
                        <div className="space-y-3">
                          <div className="text-[9px] text-gray-600 font-bold uppercase">Rasgos Adaptativos</div>
                          <div className="flex flex-wrap gap-2">
                            {selectedIdentity.traits.map(tid => {
                              const t = TRAIT_CATALOG[tid];
                              return (
                                <span key={tid} className="px-3 py-1 bg-gray-900 border border-purple-500/30 text-purple-300 rounded-full text-[10px] font-bold">
                                  {t?.name || tid}
                                </span>
                              );
                            })}
                          </div>
                        </div>

                        {/* Psychological Bars */}
                        <div className="grid grid-cols-2 gap-6">
                          <div className="space-y-2">
                            <div className="flex justify-between text-[10px] font-mono">
                              <span className="text-gray-500 uppercase">Resilencia</span>
                              <span className="text-white">{(selectedIdentity.psychologicalState?.morale || 0.5).toFixed(1)}</span>
                            </div>
                            <div className="h-1.5 bg-gray-900 rounded-full overflow-hidden">
                              <div className="h-full bg-blue-500" style={{ width: `${(selectedIdentity.psychologicalState?.morale || 0.5) * 100}%` }} />
                            </div>
                          </div>
                          <div className="space-y-2">
                            <div className="flex justify-between text-[10px] font-mono">
                              <span className="text-gray-500 uppercase">Trauma</span>
                              <span className="text-white">{(selectedIdentity.psychologicalState?.traumaCount || 0)}</span>
                            </div>
                            <div className="h-1.5 bg-gray-900 rounded-full overflow-hidden">
                              <div className="h-full bg-red-500" style={{ width: `${Math.min(100, (selectedIdentity.psychologicalState?.traumaCount || 0) * 10)}%` }} />
                            </div>
                          </div>
                        </div>

                        <div className="bg-purple-900/10 border border-purple-500/20 p-4 rounded-2xl">
                          <div className="text-[9px] text-purple-400 font-bold uppercase mb-2">Comportamiento Dominante</div>
                          <div className="text-xs text-gray-300 italic font-mono">
                            "Muestra una predisposición hacia el {selectedIdentity.psychologicalState?.dominantMood?.toLowerCase() || 'equilibrio'} operacional tras {selectedIdentity.battleCount} simulaciones."
                          </div>
                        </div>
                      </div>
                    ) : (
                      <div className="flex-1 flex flex-col items-center justify-center text-center">
                        <Activity size={32} className="text-gray-800 mb-2" />
                        <span className="text-[10px] text-gray-600 uppercase font-bold">Sin Historial Evolutivo</span>
                      </div>
                    )}

                    <button 
                      onClick={handleDeploy}
                      className="mt-auto w-full py-5 rounded-2xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white font-black text-xl tracking-[0.2em] uppercase shadow-lg shadow-emerald-900/20 flex items-center justify-center gap-4 transition-all active:scale-95"
                    >
                      <Play size={24} fill="currentColor" /> Iniciar Combate
                    </button>
                  </div>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </section>
      </main>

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
