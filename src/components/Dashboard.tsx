import React, { useEffect, useRef, useState } from 'react';
import Arena from './Arena';
import { RobotConfig, RobotState, LogMessage, BattleSummary } from '../types';
import { Activity, ShieldAlert, Cpu, LineChart as LineChartIcon, BarChart3 } from 'lucide-react';
import AIVisualizer from './AIVisualizer';
import { PostBattleStats } from './PostBattleStats';

interface DashboardProps {
  activeUnitsConfig: RobotConfig[];
  logs: LogMessage[];
  activeUnitsStats: RobotState[];
  onLog: (msg: string, type: 'info' | 'combat' | 'learning') => void;
  onStatsUpdate: (units: RobotState[]) => void;
  onGameOver: (winner: string, winningTeam: string, summary?: BattleSummary) => void;
  winner: string | null;
  onRestart: () => void;
  lastBattleSummary?: BattleSummary | null;
}

export default function Dashboard({
  activeUnitsConfig,
  logs,
  activeUnitsStats,
  onLog,
  onStatsUpdate,
  onGameOver,
  winner,
  onRestart,
  lastBattleSummary
}: DashboardProps) {
  const logsEndRef = useRef<HTMLDivElement>(null);
  const [showVisualizer, setShowVisualizer] = useState(false);
  const [showPostBattleStats, setShowPostBattleStats] = useState(false);
  const [aiHistory, setAiHistory] = useState<{time: number, playerAgg: number, playerEva: number, enemyAgg: number, enemyEva: number}[]>([]);
  const startTimeRef = useRef<number>(Date.now());

  useEffect(() => {
    logsEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [logs]);

  // Track AI history (Simplified for multi-entity, tracking first player and first enemy)
  useEffect(() => {
    if (activeUnitsStats.length >= 2 && !winner) {
      const player = activeUnitsStats.find(u => u.id.startsWith('player'));
      const enemy = activeUnitsStats.find(u => u.id.startsWith('enemy'));
      
      if (player && enemy) {
        setAiHistory(prev => {
          const now = Date.now() - startTimeRef.current;
          if (prev.length > 0 && now - prev[prev.length - 1].time < 200) {
            return prev;
          }
          return [...prev, {
            time: now,
            playerAgg: player.aggressiveness,
            playerEva: player.evasion,
            enemyAgg: enemy.aggressiveness,
            enemyEva: enemy.evasion
          }];
        });
      }
    }
  }, [activeUnitsStats, winner]);

  const renderTelemetry = (title: string, stats: RobotState | null, isEnemy: boolean = false) => {
    if (!stats) return null;
    const hpPercent = Math.max(0, (stats.currentHealth / stats.health) * 100);
    const overloadPercent = Math.max(0, Math.min(100, stats.overload || 0));

    return (
      <div className={`flex-1 sm:w-48 p-1.5 sm:p-2 rounded-lg sm:rounded-xl backdrop-blur-md border ${isEnemy ? 'border-red-900/30 bg-red-950/40' : 'border-blue-900/30 bg-blue-950/40'} shadow-md`}>
        <h3 className="text-[9px] sm:text-[10px] font-bold uppercase tracking-wider mb-1 sm:mb-1.5 text-gray-300 flex items-center gap-1 truncate">
          {isEnemy ? <ShieldAlert size={12} className="text-red-400 flex-shrink-0" /> : <Activity size={12} className="text-blue-400 flex-shrink-0" />}
          <span className="truncate">{title} <span className="hidden sm:inline">({stats.name})</span></span>
        </h3>
        
        <div className="space-y-1 sm:space-y-1.5">
          <div>
            <div className="flex justify-between text-[7px] sm:text-[8px] mb-0.5">
              <span className="text-gray-400 hidden sm:inline">Integridad</span>
              <span className="text-gray-400 sm:hidden">HP</span>
              <span className="font-mono">{Math.ceil(stats.currentHealth)}</span>
            </div>
            <div className="w-full bg-gray-900/80 rounded-full h-1">
              <div 
                className={`h-1 rounded-full ${isEnemy ? 'bg-red-500' : 'bg-green-500'} shadow-[0_0_8px_currentColor]`} 
                style={{ width: `${hpPercent}%`, transition: 'width 0.2s ease-out' }}
              />
            </div>
          </div>

          {!isEnemy && (
            <div>
              <div className="flex justify-between text-[7px] sm:text-[8px] mb-0.5">
                <span className="text-purple-400 hidden sm:inline">Sobrecarga</span>
                <span className="text-purple-400 sm:hidden">OVR</span>
                <span className="font-mono text-purple-300">{Math.floor(overloadPercent)}%</span>
              </div>
              <div className="w-full bg-gray-900/80 rounded-full h-1">
                <div 
                  className="h-1 rounded-full bg-purple-500 shadow-[0_0_8px_currentColor]" 
                  style={{ width: `${overloadPercent}%`, transition: 'width 0.2s linear' }}
                />
              </div>
            </div>
          )}

          <div className="grid grid-cols-2 gap-1 sm:gap-2 pt-1 border-t border-gray-800/50">
            <div>
              <div className="text-[6px] sm:text-[7px] text-gray-500 uppercase">AGR</div>
              <div className="font-mono text-[8px] sm:text-[9px] text-orange-400">{stats.aggressiveness.toFixed(2)}</div>
            </div>
            <div>
              <div className="text-[6px] sm:text-[7px] text-gray-500 uppercase">EVA</div>
              <div className="font-mono text-[8px] sm:text-[9px] text-teal-400">{stats.evasion.toFixed(2)}</div>
            </div>
          </div>
        </div>
      </div>
    );
  };

  return (
    <div className="flex flex-col w-screen h-screen bg-gray-950 overflow-hidden font-sans text-gray-100">
      {/* Top HUD */}
      <div className="flex-none p-1 sm:p-2 z-10 flex flex-col sm:flex-row justify-between items-start gap-1 sm:gap-2 bg-gray-950/80 border-b border-gray-800/50 shadow-md">
        
        {/* Header / Title (Hidden on mobile) */}
        <div className="hidden sm:flex bg-gray-900/60 border border-gray-700/50 p-2 rounded-xl shadow-lg items-center gap-4">
          <h1 className="text-base font-bold tracking-tight text-transparent bg-clip-text bg-gradient-to-r from-blue-400 to-emerald-400 flex items-center gap-2">
            <Cpu size={16} className="text-indigo-400" />
            Auto-Battler IA
          </h1>
          <button
            onClick={() => setShowVisualizer(true)}
            className="flex items-center gap-1 px-2 py-1 bg-gray-800 hover:bg-gray-700 rounded-lg text-xs text-gray-300 transition-colors border border-gray-700"
          >
            <LineChartIcon size={14} className="text-purple-400" />
            Ver IA
          </button>
        </div>

        {/* Telemetry Widgets (Row on mobile, Row on desktop) */}
        <div className="flex flex-row gap-1 sm:gap-2 w-full sm:w-auto overflow-x-auto custom-scrollbar pb-1">
          {/* Mobile visualizer button */}
          <button
            onClick={() => setShowVisualizer(true)}
            className="sm:hidden flex items-center justify-center p-2 bg-gray-800 hover:bg-gray-700 rounded-lg text-gray-300 transition-colors border border-gray-700 shrink-0"
          >
            <LineChartIcon size={16} className="text-purple-400" />
          </button>
          
          {/* Render telemetry for up to 4 units to avoid clutter */}
          {activeUnitsStats.slice(0, 4).map(stats => (
            <React.Fragment key={stats.id}>
              {renderTelemetry(stats.name, stats, !stats.id.startsWith('player'))}
            </React.Fragment>
          ))}
        </div>
      </div>

      {/* Arena Container */}
      <div className="flex-1 relative min-h-0 bg-gray-900/20">
        <Arena
          activeUnitsConfig={activeUnitsConfig}
          onLog={onLog}
          onStatsUpdate={onStatsUpdate}
          onGameOver={onGameOver}
        />

        {/* AI Visualizer Overlay */}
        {showVisualizer && activeUnitsStats.length >= 2 && (
          <AIVisualizer 
            data={aiHistory} 
            onClose={() => setShowVisualizer(false)} 
            playerName={activeUnitsStats.find(u => u.id.startsWith('player'))?.name || 'Jugador'}
            enemyName={activeUnitsStats.find(u => u.id.startsWith('enemy'))?.name || 'Enemigo'}
          />
        )}

        {/* Game Over Overlay */}
        {winner && !showPostBattleStats && (
          <div className="absolute inset-0 z-50 bg-black/80 backdrop-blur-sm flex flex-col items-center justify-center p-4 text-center">
            <h2 className="text-3xl sm:text-5xl font-bold mb-2 sm:mb-4 text-white tracking-tight">Simulacion Terminada</h2>
            <p className="text-lg sm:text-2xl text-gray-300 mb-8 sm:mb-10">
              Victoria para: <span className="text-blue-400">{winner}</span>
            </p>
            <div className="flex flex-col sm:flex-row gap-4">
              {lastBattleSummary && (
                <button
                  onClick={() => setShowPostBattleStats(true)}
                  className="px-6 py-3 sm:px-8 sm:py-4 bg-cyan-600 hover:bg-cyan-500 text-white font-bold rounded-xl text-base sm:text-lg transition-colors shadow-[0_0_20px_rgba(8,145,178,0.4)] flex items-center justify-center gap-2"
                >
                  <BarChart3 size={20} />
                  Ver Estadisticas
                </button>
              )}
              <button
                onClick={onRestart}
                className="px-6 py-3 sm:px-8 sm:py-4 bg-blue-600 hover:bg-blue-500 text-white font-bold rounded-xl text-base sm:text-lg transition-colors shadow-[0_0_20px_rgba(37,99,235,0.4)]"
              >
                Volver al Ensamblaje
              </button>
            </div>
          </div>
        )}

        {/* Post Battle Stats Modal */}
        {showPostBattleStats && lastBattleSummary && (
          <PostBattleStats
            summary={lastBattleSummary}
            onClose={() => setShowPostBattleStats(false)}
          />
        )}
      </div>

      {/* Bottom HUD - Logs */}
      <div className="flex-none p-1 sm:p-2 z-10 bg-gray-950/80 border-t border-gray-800/50 shadow-[0_-4px_6px_-1px_rgba(0,0,0,0.1)] flex flex-col sm:flex-row gap-1 sm:gap-2 items-stretch h-24 sm:h-28">
        
        {/* Handler Override Button (Only for player_1) */}
        {activeUnitsStats.find(u => u.id === 'player_1') && (activeUnitsStats.find(u => u.id === 'player_1')?.overload || 0) >= 100 && !winner && (
          <button 
            onClick={() => window.dispatchEvent(new Event('trigger-dash'))}
            className="sm:w-48 bg-purple-600/80 hover:bg-purple-500 border border-purple-400/50 text-white font-bold py-1 px-2 rounded-lg shadow-[0_0_15px_rgba(168,85,247,0.5)] transition-all animate-pulse flex items-center justify-center gap-1 text-[10px] sm:text-xs uppercase tracking-widest shrink-0"
          >
            <Activity size={14} />
            Override: Dash
          </button>
        )}

        <div className="flex-1 bg-gray-900/60 border border-gray-700/50 rounded-lg p-1 sm:p-2 flex flex-col shadow-inner min-h-0">
          <h3 className="hidden sm:block text-[9px] font-bold text-gray-500 uppercase tracking-widest mb-1 shrink-0">Log del Sistema</h3>
          
          <div className="flex-1 overflow-y-auto space-y-0.5 font-mono text-[8px] sm:text-[9px] pr-1 custom-scrollbar break-words min-h-0">
            {logs.map((log) => {
              let colorClass = 'text-gray-400';
              if (log.type === 'combat') colorClass = 'text-red-400';
              if (log.type === 'learning') colorClass = 'text-emerald-400 font-bold';

              return (
                <div key={log.id} className="leading-relaxed flex gap-2">
                  <span className="text-gray-600 shrink-0">[{log.time}]</span>
                  <span className={`${colorClass} break-words flex-1`}>{log.message}</span>
                </div>
              );
            })}
            <div ref={logsEndRef} />
          </div>
        </div>
      </div>
    </div>
  );
}
