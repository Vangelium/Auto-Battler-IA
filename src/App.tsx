import React, { useState, useCallback, useEffect } from 'react';
import { GameState, RobotConfig, RobotState, LogMessage, BattleSummary } from './types';
import SetupScreen from './components/SetupScreen';
import Dashboard from './components/Dashboard';
import Workshop from './components/Workshop';
import { ROBOT_CONFIGS } from './constants';
import { Database, Cpu } from 'lucide-react';
import { BattleHistoryManager } from './utils/BattleHistoryManager';

let nextLogId = 0;

export default function App() {
  const [gameState, setGameState] = useState<GameState>('setup');
  const [activeUnitsConfig, setActiveUnitsConfig] = useState<RobotConfig[]>([]);
  
  const [logs, setLogs] = useState<LogMessage[]>([]);
  const [activeUnitsStats, setActiveUnitsStats] = useState<RobotState[]>([]);
  const [winner, setWinner] = useState<string | null>(null);
  const [dataShards, setDataShards] = useState<number>(() => {
    const saved = localStorage.getItem('dataShards');
    return saved ? parseInt(saved, 10) : 500;
  });
  
  const [playerInventory, setPlayerInventory] = useState<string[]>(() => {
    const saved = localStorage.getItem('playerInventory');
    return saved ? JSON.parse(saved) : ['prot_light', 'wpn_fast', 'mov_treads'];
  });

  const [customConfigs, setCustomConfigs] = useState<RobotConfig[]>(() => {
    const saved = localStorage.getItem('customBlueprints');
    return saved ? JSON.parse(saved) : [];
  });

  const [workshopBaseConfig, setWorkshopBaseConfig] = useState<RobotConfig | null>(null);
  const [lastBattleSummary, setLastBattleSummary] = useState<BattleSummary | null>(null);
  const [currentGameMode, setCurrentGameMode] = useState<string>('duel');

  const handleBuyItem = (itemId: string, price: number) => {
    if (dataShards >= price && !playerInventory.includes(itemId)) {
      setDataShards(prev => {
        const next = prev - price;
        localStorage.setItem('dataShards', next.toString());
        return next;
      });
      setPlayerInventory(prev => {
        const next = [...prev, itemId];
        localStorage.setItem('playerInventory', JSON.stringify(next));
        return next;
      });
      return true;
    }
    return false;
  };

  const handleDeploy = (units: RobotConfig[], gameMode: string = 'duel') => {
    setActiveUnitsConfig(units);
    setLogs([]);
    setWinner(null);
    setLastBattleSummary(null);
    setCurrentGameMode(gameMode);
    setGameState('playing');
  };

  const handleOpenWorkshop = (baseConfig: RobotConfig) => {
    setWorkshopBaseConfig(baseConfig);
    setGameState('workshop');
  };

  const handleSaveCustomConfig = (newConfig: RobotConfig, cost: number) => {
    setDataShards(prev => {
      const next = prev - cost;
      localStorage.setItem('dataShards', next.toString());
      return next;
    });
    
    setCustomConfigs(prev => {
      const next = [...prev, newConfig];
      localStorage.setItem('customBlueprints', JSON.stringify(next));
      return next;
    });
  };

  const handleDeleteCustomConfig = (id: string, refund: number) => {
    setDataShards(prev => {
      const next = prev + refund;
      localStorage.setItem('dataShards', next.toString());
      return next;
    });
    
    setCustomConfigs(prev => {
      const next = prev.filter(c => c.id !== id);
      localStorage.setItem('customBlueprints', JSON.stringify(next));
      return next;
    });
  };

  const handleSaveBlueprint = (newConfig: RobotConfig, cost: number) => {
    handleSaveCustomConfig(newConfig, cost);
    setGameState('setup');
  };

  const handleLog = useCallback((message: string, type: 'info' | 'combat' | 'learning') => {
    const id = nextLogId++;
    setLogs(prev => {
      const newLog: LogMessage = {
        id,
        time: new Date().toLocaleTimeString('es-ES', { hour12: false, hour: '2-digit', minute: '2-digit', second: '2-digit' }),
        message,
        type
      };
      // Keep last 50 logs to prevent memory issues
      return [...prev, newLog].slice(-50);
    });
  }, []);

  const handleStatsUpdate = useCallback((units: RobotState[]) => {
    setActiveUnitsStats(units);
  }, []);

  const handleGameOver = useCallback((winName: string, winningTeam: string, summary?: BattleSummary) => {
    setWinner(winName);
    setGameState('gameover');
    handleLog(`Simulacion finalizada. Victoria: ${winName} (${winningTeam})`, 'info');

    // Save battle summary if provided
    if (summary) {
      setLastBattleSummary(summary);
      
      // Get player unit name for history
      const playerUnit = activeUnitsConfig.find(u => u.id.startsWith('player'))?.name || 'Desconocido';
      BattleHistoryManager.save(summary, playerUnit, currentGameMode);
    }

    // Reward if a player-controlled team won
    if (winningTeam === 'team_blue' || winningTeam === 'ffa_player') {
      const reward = Math.floor(Math.random() * 50) + 50; // 50-100 shards
      setDataShards(prev => {
        const next = prev + reward;
        localStorage.setItem('dataShards', next.toString());
        return next;
      });
      handleLog(`Extraccion completada: +${reward} Fragmentos de Datos`, 'info');
    }

    // Save brains to localStorage for all units
    setActiveUnitsStats(prevStats => {
      prevStats.forEach(unit => {
        localStorage.setItem(`brain_${unit.classId}`, JSON.stringify({
          aggressiveness: unit.aggressiveness,
          evasion: unit.evasion
        }));
      });
      return prevStats;
    });

  }, [handleLog, activeUnitsConfig, currentGameMode]);

  const handleRestart = () => {
    setGameState('setup');
    setActiveUnitsConfig([]);
    setActiveUnitsStats([]);
    setLogs([]);
    setWinner(null);
  };

  const renderHeader = () => (
    <header className="p-4 lg:p-6 border-b border-gray-800 flex justify-between items-center bg-gray-900/50 backdrop-blur-md sticky top-0 z-20">
      <div className="flex items-center gap-3">
        <div className="p-2 bg-blue-500/20 rounded-lg">
          <Cpu className="text-blue-400" size={24} />
        </div>
        <div>
          <h1 className="text-xl font-bold tracking-tight text-transparent bg-clip-text bg-gradient-to-r from-blue-400 to-emerald-400">
            Arquitecto de Núcleos
          </h1>
          <p className="text-xs text-gray-400 uppercase tracking-widest">Panel de Control</p>
        </div>
      </div>
      <div className="flex items-center gap-2 bg-gray-950 px-4 py-2 rounded-xl border border-gray-800 shadow-inner">
        <Database className="text-teal-400" size={16} />
        <span className="font-mono font-bold text-teal-400">{dataShards}</span>
        <span className="text-xs text-gray-500 uppercase tracking-widest hidden sm:inline">FD</span>
      </div>
    </header>
  );

  if (gameState === 'setup') {
    return (
      <div className="min-h-screen bg-gray-950 text-gray-100 font-sans flex flex-col h-screen overflow-hidden">
        {renderHeader()}
        <main className="flex-1 overflow-y-auto p-4 lg:p-8">
          <SetupScreen 
            onDeploy={handleDeploy} 
            dataShards={dataShards} 
            customConfigs={customConfigs}
            playerInventory={playerInventory}
            onBuyItem={handleBuyItem}
            onOpenWorkshop={handleOpenWorkshop}
            onSaveCustomConfig={handleSaveCustomConfig}
            onDeleteCustomConfig={handleDeleteCustomConfig}
          />
        </main>
      </div>
    );
  }

  if (gameState === 'workshop' && workshopBaseConfig) {
    return (
      <div className="min-h-screen bg-gray-950 text-gray-100 font-sans flex flex-col h-screen overflow-hidden">
        {renderHeader()}
        <main className="flex-1 overflow-y-auto p-4 lg:p-8">
          <Workshop 
            baseConfig={workshopBaseConfig} 
            dataShards={dataShards} 
            onSave={handleSaveBlueprint}
            onCancel={() => setGameState('setup')}
          />
        </main>
      </div>
    );
  }

  if (activeUnitsConfig.length === 0) return null;

  return (
    <Dashboard
      activeUnitsConfig={activeUnitsConfig}
      logs={logs}
      activeUnitsStats={activeUnitsStats}
      onLog={handleLog}
      onStatsUpdate={handleStatsUpdate}
      onGameOver={handleGameOver}
      winner={winner}
      onRestart={handleRestart}
      lastBattleSummary={lastBattleSummary}
    />
  );
}
