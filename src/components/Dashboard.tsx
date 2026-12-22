import React, { useEffect, useRef, useState } from 'react';
import Arena from './Arena';
import Workshop from './Workshop';
import PrestigeModal from './PrestigeModal';
import { RobotConfig, RobotState, LogMessage } from '../types';
import { Activity, ShieldAlert, Cpu, LineChart as LineChartIcon, Swords, BarChart2, Terminal, X, ChevronRight, ChevronLeft, LayoutDashboard, Settings, ScrollText, Dna, BookOpen, Layers } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import AIVisualizer from './AIVisualizer';
import { getEffectiveHealthMax } from '../utils/robotStats';
import UnitDetailsModal from './UnitDetailsModal';
import { TacticalScribe } from '../ai/TacticalScribe';

interface DashboardProps {
  activeUnitsConfig: RobotConfig[];
  logs: LogMessage[];
  activeUnitsStats: RobotState[];
  onLog: (msg: string, type: 'info' | 'combat' | 'learning') => void;
  onStatsUpdate: (units: RobotState[]) => void;
  onReward: (amount: number) => void;
  onGameOver: (winner: string, winningTeam: string) => void;
  winner: string | null;
  onRestart: () => void;
  onSaveConfig: (newConfig: RobotConfig, cost: number) => void;
  onPrestige: () => void;
  prestige: { count: number, bonusSlots: number, fragmentMultiplier: number };
  roomId?: string | null;
  isMultiplayer?: boolean;
  dataShards: number;
}

type Tab = 'stats' | 'logs' | 'lab' | 'ai' | 'doctrines' | 'bio' | 'none';

export default function Dashboard({
  activeUnitsConfig,
  logs,
  activeUnitsStats,
  onLog,
  onStatsUpdate,
  onReward,
  onGameOver,
  winner,
  onRestart,
  onSaveConfig,
  onPrestige,
  prestige,
  roomId,
  isMultiplayer,
  dataShards
}: DashboardProps) {
  const logsEndRef = useRef<HTMLDivElement>(null);
  const [activeTab, setActiveTab] = useState<Tab>('none');
  const [selectedRobotId, setSelectedRobotId] = useState<string | null>(null);
  const [showUnitDetails, setShowUnitDetails] = useState(false);
  const [waveState, setWaveState] = useState<'downtime'|'active'>('active');
  const [triggerWave, setTriggerWave] = useState<number>(0);
  
  const selectedRobot = React.useMemo(() => {
    if (!selectedRobotId) return activeUnitsConfig[0] || null;
    const config = activeUnitsConfig.find(u => u.id === selectedRobotId);
    if (config) return config;
    const state = activeUnitsStats.find(s => s.id === selectedRobotId);
    if (state) {
      return { id: state.id, name: state.name || 'Unidad Hostil', health: state.health, speed: state.speed, damage: state.damage, color: state.team === 'enemy' ? '#ef4444' : '#3b82f6', team: state.team as any, aggressiveness: state.aggressiveness, evasion: state.evasion, configVersion: 1 } as RobotConfig;
    }
    return activeUnitsConfig[0] || null;
  }, [selectedRobotId, activeUnitsConfig, activeUnitsStats]);
  
  const [showPrestigeModal, setShowPrestigeModal] = useState(false);
  const [currentWave, setCurrentWave] = useState(1);
  const [aiHistory, setAiHistory] = useState<{time: number, playerAgg: number, playerEva: number, enemyAgg: number, enemyEva: number}[]>([]);
  const startTimeRef = useRef<number>(Date.now());

  const renderTelemetry = (title: string, stats: RobotState | null, isEnemy: boolean = false) => {
    if (!stats) return null;
    return (
      <div key={stats.id} className={`flex-1 p-3 rounded-xl backdrop-blur-md border ${isEnemy ? 'border-red-900/30 bg-red-950/40' : 'border-blue-900/30 bg-blue-950/40'} shadow-md`}>
        <h3 className={`text-[10px] font-bold uppercase tracking-wider mb-2 text-gray-300 flex items-center gap-1.5 truncate`}>
          {isEnemy ? <ShieldAlert size={12} className="text-red-400 flex-shrink-0" /> : <Activity size={12} className="text-blue-400 flex-shrink-0" />}
          <span className="truncate">{title} ({stats.name})</span>
        </h3>
      </div>
    );
  };

  return (
    <div className="relative flex w-screen h-screen bg-gray-950 overflow-hidden font-sans text-gray-100">
      <div className="absolute inset-0 z-0">
        <Arena
          activeUnitsConfig={activeUnitsConfig}
          onLog={onLog}
          onStatsUpdate={onStatsUpdate}
          onReward={onReward}
          onGameOver={onGameOver}
          onWaveChange={setCurrentWave}
          roomId={roomId}
          isMultiplayer={isMultiplayer}
          selectedRobotId={selectedRobotId}
          onSelectRobot={setSelectedRobotId}
          isSlowMotion={activeTab !== 'none'}
          onWaveStateChange={setWaveState}
          triggerNextWave={triggerWave}
        />
      </div>

      {/* Direct access to the real-combat experimental room */}
      <a href="?vivero=1" className="absolute left-6 bottom-6 z-30 rounded-xl border border-cyan-400/30 bg-slate-950/90 px-3 py-2 text-[10px] font-black uppercase tracking-wider text-cyan-300 shadow-xl backdrop-blur-xl hover:bg-cyan-950/80">
        Vivero experimental
      </a>

      {/* NAVIGATION SIDEBAR (LEFT) */}
      <div className="absolute left-6 top-6 bottom-6 z-20 w-16 flex flex-col gap-4">
        <div className="flex flex-col gap-2">
            {[
              { id: 'stats', icon: BarChart2, color: 'text-purple-400' },
              { id: 'logs', icon: Terminal, color: 'text-emerald-400' },
              { id: 'ai', icon: LineChartIcon, color: 'text-orange-400' },
              { id: 'doctrines', icon: ScrollText, color: 'text-yellow-400' },
              { id: 'bio', icon: Dna, color: 'text-pink-400' },
              { id: 'lab', icon: Cpu, color: 'text-blue-400' }
            ].map((item) => (
              <button
                key={item.id}
                onClick={() => setActiveTab(activeTab === item.id ? 'none' : (item.id as Tab))}
                className={`w-14 h-14 rounded-2xl flex items-center justify-center transition-all border ${
                  activeTab === item.id ? 'bg-gray-800 border-white/20' : 'bg-gray-900/60 border-white/5'
                }`}
              >
                <item.icon size={20} className={activeTab === item.id ? item.color : 'text-gray-400'} />
              </button>
            ))}
        </div>
      </div>

      {/* CONTEXT SIDEBAR (RIGHT) */}
      <AnimatePresence mode="wait">
        {activeTab !== 'none' && (
          <motion.div
            initial={{ x: 400, opacity: 0 }}
            animate={{ x: 0, opacity: 1 }}
            exit={{ x: 400, opacity: 0 }}
            className="absolute top-6 right-6 bottom-6 z-30 w-[400px] bg-gray-950/90 backdrop-blur-2xl border border-white/10 rounded-3xl p-6 flex flex-col overflow-hidden"
          >
            <div className="flex items-center justify-between mb-6 border-b border-white/5 pb-4">
               <h2 className="text-sm font-bold uppercase text-white">{activeTab}</h2>
               <button onClick={() => setActiveTab('none')} className="p-2 text-gray-500 hover:text-white"><X size={16} /></button>
            </div>
            
            <div className="flex-1 overflow-y-auto">
              {activeTab === 'lab' && selectedRobot && (
                <div className="h-full">
                  <div className="mb-4 flex gap-2 overflow-x-auto pb-2 px-2">
                    {activeUnitsConfig.filter(c => c.id !== 'enemy_template').map(config => (
                      <button 
                         key={config.id}
                         onClick={() => setSelectedRobotId(config.id)}
                         className={`px-4 py-2 rounded-xl text-[10px] font-black tracking-widest uppercase whitespace-nowrap transition-all border ${selectedRobot.id === config.id ? 'bg-blue-600 border-blue-400 text-white shadow-[0_0_15px_rgba(59,130,246,0.3)]' : 'bg-gray-900 border-white/5 text-gray-500 hover:text-gray-300'}`}
                      >
                         {config.name}
                      </button>
                    ))}
                  </div>
                  <Workshop 
                    baseConfig={selectedRobot} 
                    liveInstance={activeUnitsStats.find(u => u.id === selectedRobot.id)}
                    dataShards={dataShards}
                    prestige={prestige}
                    isRespawning={activeUnitsStats.find(u => u.id === selectedRobot.id)?.state === 'RESPAWNING'}
                    onSave={(newConfig, cost) => {
                      onSaveConfig(newConfig, cost);
                      onLog(`[LAB] Mejoras aplicadas a ${selectedRobot.name}`, 'info');
                    }}
                    onCancel={() => {}}
                  />
                </div>
              )}
              {activeTab === 'doctrines' && (
                <div className="space-y-6">
                  <div className="p-4 bg-yellow-500/10 border border-yellow-500/20 rounded-2xl mb-6">
                    <p className="text-[10px] text-yellow-200/70 font-mono leading-relaxed">
                      <span className="text-yellow-400 font-bold">ARQUEOLOGÍA TÁCTICA:</span> El archivo persiste entre eras. Has preservado {TacticalScribe.getDiscoveredCombos().filter(c => c.isCanonized).length} doctrinas para la posteridad.
                    </p>
                  </div>
                  
                  <div className="space-y-6">
                    {TacticalScribe.getDiscoveredCombos().length === 0 ? (
                      <div className="text-center py-10 opacity-30">
                        <Terminal size={48} className="mx-auto mb-4" />
                        <p className="text-xs uppercase tracking-widest">Esperando anomalías tácticas...</p>
                      </div>
                    ) : (
                      TacticalScribe.getDiscoveredCombos()
                        .sort((a, b) => b.discoveredAt - a.discoveredAt)
                        .map(combo => (
                        <div 
                          key={combo.id} 
                          className={`p-4 bg-gray-900/60 border rounded-2xl group transition-all ${
                            combo.outcome === 'CATASTROPHE' 
                              ? 'border-red-900/30 hover:border-red-500/30' 
                              : 'border-white/5 hover:border-yellow-500/30'
                          }`}
                        >
                          <div className="flex justify-between items-start mb-3">
                            <div>
                              <div className="flex items-center gap-2">
                                <h3 className={`text-sm font-bold uppercase tracking-tight ${combo.outcome === 'CATASTROPHE' ? 'text-red-400' : 'text-yellow-400'}`}>
                                  {combo.name}
                                </h3>
                                {combo.outcome === 'CATASTROPHE' && (
                                  <span className="px-1.5 py-0.5 bg-red-500/20 text-red-500 text-[6px] font-black rounded uppercase">Evento Fallido</span>
                                )}
                              </div>
                            </div>
                            <div className="text-right">
                              <div className="text-[10px] font-mono text-white">{Math.floor(combo.spectacleScore)}</div>
                              <div className="text-[7px] text-gray-500 uppercase font-bold">Espectáculo</div>
                            </div>
                          </div>
                          
                          <button 
                            onClick={() => {
                              TacticalScribe.canonize(combo.id);
                              onLog(`[ARCHIVO] Doctrina "${combo.name}" ${combo.isCanonized ? 'Preservada' : 'Desarchivada'}.`, 'info');
                            }}
                            className={`w-full py-2 rounded-xl text-[9px] font-black uppercase tracking-widest transition-all border ${
                              combo.isCanonized 
                                ? 'bg-yellow-500 border-yellow-400 text-black shadow-[0_0_15px_rgba(251,191,36,0.4)]' 
                                : 'bg-gray-800 border-white/10 text-gray-400'
                            }`}
                          >
                            {combo.isCanonized ? '✓ Preservado' : 'Preservar'}
                          </button>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              )}
              {activeTab === 'bio' && (
                <div className="space-y-6">
                  <div className="p-4 bg-pink-500/10 border border-pink-500/20 rounded-2xl">
                    <p className="text-[10px] text-pink-200/70 font-mono leading-relaxed">
                      <span className="text-pink-400 font-bold">ONTOLOGÍA SINTÉTICA:</span> Los robots no son herramientas, son organismos. Los órganos y fusions definen su rol evolutivo.
                    </p>
                  </div>

                  <div className="space-y-4">
                    {activeUnitsStats.filter(u => u.team === 'player').map(robot => (
                      <div key={robot.id} className="p-4 bg-gray-900/60 border border-white/5 rounded-2xl">
                        <div className="flex justify-between items-center mb-3">
                          <h3 className="font-bold uppercase text-white text-xs">{robot.name}</h3>
                          <span className={`px-2 py-0.5 rounded-full text-[7px] font-black uppercase ${robot.mergedFrom ? 'bg-purple-500 text-white' : 'bg-gray-800 text-gray-500'}`}>
                            {robot.mergedFrom ? 'Singularidad Fusa' : 'Organismo Base'}
                          </span>
                        </div>
                        <h4 className="text-[7px] text-gray-500 uppercase font-black">Órganos</h4>
                        <div className="grid grid-cols-2 gap-2 mt-2">
                            {robot.organs?.length > 0 ? robot.organs.map(organ => (
                              <div key={organ.id} className="p-2 bg-black/40 border border-white/5 rounded-xl">
                                <div className="text-[9px] font-bold text-pink-400 uppercase">{organ.name}</div>
                              </div>
                            )) : <div className="col-span-2 text-center text-[8px] text-gray-600"> Sin órganos detectados </div>}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
