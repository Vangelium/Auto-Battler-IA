import React, { useState, useCallback, useEffect } from 'react';
import { GameState, RobotConfig, RobotState, LogMessage } from './types';
import SetupScreen from './components/SetupScreen';
import Dashboard from './components/Dashboard';
import Workshop from './components/Workshop';
import { ROBOT_CONFIGS } from './constants';
import { Database, Cpu } from 'lucide-react';
import { BattleHistoryManager } from './utils/BattleHistoryManager';
import BattleHistoryPanel from './components/BattleHistoryPanel';
import { generateAdvice, AdviceTip } from './utils/AdviceEngine';
import PostBattleAdviceModal from './components/PostBattleAdviceModal';
import { UnitIdentityManager } from './utils/UnitIdentityManager';

let nextLogId = 0;

export default function App() {
  const [gameState, setGameState] = useState<GameState>('setup');
  const [activeUnitsConfig, setActiveUnitsConfig] = useState<RobotConfig[]>([]);
  
  const [logs, setLogs] = useState<LogMessage[]>([]);
  const [activeUnitsStats, setActiveUnitsStats] = useState<RobotState[]>([]);
  const [winner, setWinner] = useState<string | null>(null);
  const [lastSummary, setLastSummary] = useState<import('./types').BattleSummary | null>(null);
  const [battleKey, setBattleKey] = useState<number>(0);

  const [sessionConfig, setSessionConfig] = useState<{ robotId: string | null; gameMode: string }>({
    robotId: null,
    gameMode: 'duel'
  });
  const [showAdviceModal, setShowAdviceModal] = useState<boolean>(false);
  const [lastIsWin, setLastIsWin] = useState<boolean>(false);
  
  const [dataShards, setDataShards] = useState<number>(() => {
    const saved = localStorage.getItem('dataShards');
    return saved ? parseInt(saved, 10) : 500;
  });
  
  const [playerInventory, setPlayerInventory] = useState<string[]>(() => {
    const saved = localStorage.getItem('playerInventory');
    return saved ? JSON.parse(saved) : ['prot_light', 'wpn_fast', 'mov_treads'];
  });

  const [customConfigs, setCustomConfigs] = useState<RobotConfig[]>(() => {
    const savedCustom = localStorage.getItem('customBlueprints');
    if (savedCustom) {
      const parsed = JSON.parse(savedCustom);
      if (parsed.length > 0) return parsed;
    }
    // Si no hay datos, inicializamos con los 4 robots base como "custom" para que el jugador empiece con algo y pueda borrarlos.
    const initialConfigs = ROBOT_CONFIGS.map(c => ({
      ...c,
      id: `custom_${c.id}`,
      classId: `custom_${c.id}` // Nueva identidad
    }));
    localStorage.setItem('customBlueprints', JSON.stringify(initialConfigs));
    return initialConfigs;
  });

  const [workshopBaseConfig, setWorkshopBaseConfig] = useState<RobotConfig | null>(null);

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

  const handleDeploy = (units: RobotConfig[]) => {
    setActiveUnitsConfig(units);
    setLogs([]);
    setWinner(null);
    setBattleKey(prev => prev + 1);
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
    console.log('🤖 PROTOCOLO DE DESGUACE INICIADO');
    console.log('ID Objetivo:', id);
    console.log('Reembolso:', refund);

    setCustomConfigs(prev => {
      const updated = prev.filter(c => c.id !== id);
      console.log(`Estado Configs: ${prev.length} -> ${updated.length}`);
      localStorage.setItem('customBlueprints', JSON.stringify(updated));
      return updated;
    });

    setDataShards(prev => {
      const next = prev + refund;
      localStorage.setItem('dataShards', next.toString());
      return next;
    });

    // 🧹 Limpieza Profunda: Identidades Psicológicas
    try {
      const rawIdentities = localStorage.getItem('unit_identities');
      if (rawIdentities) {
        const parsed = JSON.parse(rawIdentities);
        let removedCount = 0;
        Object.keys(parsed).forEach(key => {
          if (key === id || parsed[key].robotId === id) {
            delete parsed[key];
            removedCount++;
          }
        });
        if (removedCount > 0) {
          localStorage.setItem('unit_identities', JSON.stringify(parsed));
          console.log(`🧹 ${removedCount} identidades purgadas.`);
        }
      }
    } catch (e) { console.error('Fallo purga identidades:', e); }

    // 🧹 Limpieza Profunda: Estado del Vivero
    try {
      const rawIncubator = localStorage.getItem('incubator_state');
      if (rawIncubator) {
        const parsed = JSON.parse(rawIncubator);
        if (parsed[id]) {
          delete parsed[id];
          localStorage.setItem('incubator_state', JSON.stringify(parsed));
          console.log('🧹 Estado del Vivero limpiado.');
        }
      }
    } catch (e) { console.error('Fallo purga vivero:', e); }
  };

  const handleUpdateCustomConfig = (updatedConfig: RobotConfig) => {
    setCustomConfigs(prev => {
      const next = prev.map(c => c.id === updatedConfig.id ? updatedConfig : c);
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

  const handleGameOver = useCallback((summary: import('./types').BattleSummary) => {
    setWinner(summary.winner);
    setLastSummary(summary);
    setGameState('gameover');
    BattleHistoryManager.saveBattle(summary);
    handleLog(`Simulación finalizada. Victoria: ${summary.winner} (${summary.winningTeam})`, 'info');

    const isWin = summary.winningTeam === 'team_blue' || summary.winningTeam === 'ffa_player';
    setLastIsWin(isWin);

    // Reward if a player-controlled team won
    if (isWin) {
      const reward = Math.floor(Math.random() * 50) + 50; // 50-100 shards
      setDataShards(prev => {
        const next = prev + reward;
        localStorage.setItem('dataShards', next.toString());
        return next;
      });
      handleLog(`Extracción completada: +${reward} Fragmentos de Datos`, 'info');
    } else {
      setShowAdviceModal(true);
    }

    // Save brains to localStorage for all units
    setActiveUnitsStats(prevStats => {
      prevStats.forEach(unit => {
        localStorage.setItem(`brain_${unit.classId}`, JSON.stringify({
          aggressiveness: unit.aggressiveness,
          evasion: unit.evasion
        }));
      });

      // 🧬 Actualizar identidad persistente de todas las unidades
      const unitClassMap: Record<string, string> = {};
      prevStats.forEach(unit => {
        unitClassMap[unit.id] = unit.classId;
      });
      UnitIdentityManager.updateAfterBattle(summary, unitClassMap);

      return prevStats;
    });

  }, [handleLog]);

  const handleRestart = () => {
    setGameState('setup');
    setActiveUnitsConfig([]);
    setActiveUnitsStats([]);
    setLogs([]);
    setWinner(null);
    setShowAdviceModal(false);
  };

  const handleRetryFromAdvice = () => {
    setShowAdviceModal(false);
    // Restart logic, but triggers deploy immediately?
    // Actually, handling retry cleanly means going back and deploying again with current session config.
    // It's tricky to trigger handleDeploy automatically before active units configs are empty. Wait, if sessionConfig is retained, we can just jump to SetupScreen which is armed and ready, but user clicks deploy. Or we can deploy immediately? For now let's just go back to SetupScreen because the user said "Cierra modal, lanza Arena directamente con la misma sessionConfig".
    // I will go to SetupScreen and let a flag trigger it, or simpler: SetupScreen is ready anyway. Let's pass a `autoDeploy` flag or just go back to SetupScreen for parity without complicating the code flow initially. Let's actually simulate the "launch" if we could...
    // To do it correctly we would generate active units again. SetupScreen does it.
    // We will just do a standard restart, user will click deploy. The requirements said: "[⚔️ Reintentar] → Cierra modal, lanza Arena directamente con la misma sessionConfig"
    // Since App has activeUnitsConfig, we can just reuse the SAME activeUnitsConfig! That's exactly "same session"!
    setActiveUnitsStats([]);
    setLogs([]);
    setWinner(null);
    setBattleKey(prev => prev + 1);
    setGameState('playing');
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
          onOpenWorkshop={(base) => {
            setWorkshopBaseConfig(base);
            setGameState('workshop');
          }}
          onSaveCustomConfig={handleSaveCustomConfig}
          onDeleteCustomConfig={handleDeleteCustomConfig}
          onUpdateCustomConfig={handleUpdateCustomConfig}
          onViewHistory={() => setGameState('history')}
          sessionConfig={sessionConfig}
          onChangeSessionConfig={setSessionConfig}
        />
        </main>
      </div>
    );
  }

  if (gameState === 'history') {
    return (
      <div className="min-h-screen bg-gray-950 text-gray-100 font-sans flex flex-col h-screen overflow-hidden">
        {renderHeader()}
        <main className="flex-1 overflow-y-auto custom-scrollbar">
          <BattleHistoryPanel onBack={() => setGameState('setup')} />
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
    <>
      <Dashboard
        key={battleKey}
        activeUnitsConfig={activeUnitsConfig}
        logs={logs}
        activeUnitsStats={activeUnitsStats}
        onLog={handleLog}
        onStatsUpdate={handleStatsUpdate}
        onGameOver={handleGameOver}
        winner={winner}
        summary={lastSummary}
        onRestart={handleRestart}
      />
      {showAdviceModal && lastSummary && (
        <PostBattleAdviceModal 
          summary={lastSummary}
          isWin={lastIsWin}
          onGoToGarage={handleRestart} 
          onRetry={handleRetryFromAdvice} 
        />
      )}
    </>
  );
}
