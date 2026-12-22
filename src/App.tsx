import { GlobalRNG } from "./shared/deterministicRNG";
import React, { useState, useCallback, useEffect } from 'react';
import { GameState, RobotConfig, RobotState, LogMessage } from './types';
import SetupScreen from './components/SetupScreen';
import Dashboard from './components/Dashboard';
import Workshop from './components/Workshop';
import Tutorial from './components/Tutorial';
import { ROBOT_CONFIGS } from './constants';
import { Database, Cpu, BookOpen, RefreshCw } from 'lucide-react';
import { BattleHistoryManager } from './utils/BattleHistoryManager';
import BattleHistoryPanel from './components/BattleHistoryPanel';
import { generateAdvice, AdviceTip } from './utils/AdviceEngine';
import PostBattleAdviceModal from './components/PostBattleAdviceModal';
import { UnitIdentityManager } from './utils/UnitIdentityManager';
import { activatePrestige } from './game/PrestigeManager';
import ViveroExperimental from './components/ViveroExperimental';


let nextLogId = 0;

export default function App() {
  const [gameState, setGameState] = useState<GameState>(() => new URLSearchParams(window.location.search).get('vivero') === '1' ? 'vivero' : 'playing');
  const [activeUnitsConfig, setActiveUnitsConfig] = useState<RobotConfig[]>(ROBOT_CONFIGS);
  
  const searchParams = new URLSearchParams(window.location.search);
  const roomId = searchParams.get('room');
  const isMultiplayer = searchParams.get('multiplayer') === 'true';

  const [logs, setLogs] = useState<LogMessage[]>([]);
  const [activeUnitsStats, setActiveUnitsStats] = useState<RobotState[]>([]);
  const [winner, setWinner] = useState<string | null>(null);
  const [dataShards, setDataShards] = useState<number>(() => {
    const saved = localStorage.getItem('dataShards');
    return saved ? parseInt(saved, 10) : 2350;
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

  const [prestige, setPrestige] = useState(() => {
    const saved = localStorage.getItem('prestigeData');
    return saved ? JSON.parse(saved) : { count: 0, bonusSlots: 0, fragmentMultiplier: 1.0 };
  });

  const [workshopBaseConfig, setWorkshopBaseConfig] = useState<RobotConfig | null>(null);

  const [sessionConfig, setSessionConfig] = useState(() => {
    const saved = localStorage.getItem('sessionConfig');
    return saved ? JSON.parse(saved) : { robotId: null, gameMode: 'duel' };
  });

  useEffect(() => {
    localStorage.setItem('sessionConfig', JSON.stringify(sessionConfig));
  }, [sessionConfig]);

  const handleUpdateCustomConfig = (updated: RobotConfig) => {
    setCustomConfigs(prev => {
      const next = prev.map(c => c.id === updated.id ? updated : c);
      localStorage.setItem('customBlueprints', JSON.stringify(next));
      return next;
    });
  };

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
    
    // Almacenar configuración con versión incrementada para sincronizar con la Arena
    const updatedConfig = { 
      ...newConfig, 
      configVersion: (newConfig.configVersion || 0) + 1 
    };

    setCustomConfigs(prev => {
      const next = prev.map(c => c.id === updatedConfig.id ? updatedConfig : c);
      // Si no existe, agregarlo (aunque usualmente es una edición de uno existente en el lab)
      if (!next.find(c => c.id === updatedConfig.id)) {
        next.push(updatedConfig);
      }
      localStorage.setItem('customBlueprints', JSON.stringify(next));
      return next;
    });

    // Sincronizar unidades activas si están en combate
    setActiveUnitsConfig(prev => prev.map(c => c.id === updatedConfig.id ? updatedConfig : c));
    setActiveUnitsStats(prev => prev.map(s => s.id === updatedConfig.id ? { ...s, health: updatedConfig.health, speed: updatedConfig.speed, damage: updatedConfig.damage, name: updatedConfig.name } : s));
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

  const handleReward = useCallback((amount: number) => {
    setDataShards(prev => {
      const multiplier = prestige?.fragmentMultiplier || 1.0;
      const next = prev + Math.floor(amount * multiplier);
      localStorage.setItem('dataShards', next.toString());
      return next;
    });
  }, [prestige?.fragmentMultiplier]);

  const handleGameOver = useCallback((winName: string, winningTeam: string) => {
    setWinner(winName);
    setGameState('gameover');
    handleLog(`Simulación finalizada. Victoria: ${winName} (${winningTeam})`, 'info');

    // Reward if a player-controlled team won
    if (winningTeam === 'team_blue' || winningTeam === 'ffa_player') {
      const reward = Math.floor(GlobalRNG.random() * 50) + 50; // 50-100 shards
      setDataShards(prev => {
        const next = prev + reward;
        localStorage.setItem('dataShards', next.toString());
        return next;
      });
      handleLog(`Extracción completada: +${reward} Fragmentos de Datos`, 'info');
    }

    // Save brains to localStorage for all units
    setActiveUnitsStats(prevStats => {
      prevStats.forEach(unit => {
        localStorage.setItem(`brain_${unit.classId}`, JSON.stringify({
          aggressiveness: unit.aggressiveness,
          evasion: unit.evasion
        }));
      });

      // 🧬 Actualizar identidad persistente y métricas (Trauma/Moral)
      const unitClassMap: Record<string, string> = {};
      prevStats.forEach(unit => {
        unitClassMap[unit.id] = unit.classId;
      });

      // UPDATE customBlueprints with living metrics
      setCustomConfigs(prevConfigs => {
        const nextConfigs = [...prevConfigs];
        let changed = false;

        prevStats.forEach(unit => {
          if (unit.team === 'player' && !unit.isSummon) {
             const idx = nextConfigs.findIndex(c => c.id === unit.id);
             if (idx !== -1) {
                nextConfigs[idx] = {
                   ...nextConfigs[idx],
                   trauma: unit.trauma,
                   morale: unit.morale,
                   cognitiveSignature: unit.cognitiveSignature,
                   behaviors: unit.behaviors,
                   aggressiveness: unit.aggressiveness,
                   evasion: unit.evasion,
                };
                changed = true;
             }
          }
        });

        if (changed) {
           localStorage.setItem('customBlueprints', JSON.stringify(nextConfigs));
        }
        return changed ? nextConfigs : prevConfigs;
      });

      return prevStats;
    });

  }, [handleLog]);

  const handleRestart = () => {
    setGameState('setup');
    setActiveUnitsConfig([]);
    setActiveUnitsStats([]);
    setLogs([]);
    setWinner(null);
  };

  const handlePrestigeAction = () => {
    setPrestige(prev => {
      const next = {
        count: prev.count + 1,
        bonusSlots: prev.bonusSlots + 1,
        fragmentMultiplier: prev.fragmentMultiplier * 1.5
      };
      localStorage.setItem('prestigeData', JSON.stringify(next));
      return next;
    });
    // Restart game to wave 1 is handled inside the PrestigeModal confirm
    handleRestart();
  };

  const [showResetConfirm, setShowResetConfirm] = useState(false);

  const handleHardReset = () => {
    localStorage.clear();
    setDataShards(100);
    setPlayerInventory([]);
    setCustomConfigs([]);
    setGameState('setup');
    setActiveUnitsConfig([]);
    setLogs([]);
    setWinner(null);
    setShowResetConfirm(false);
  };

  const renderHeader = () => (
    <>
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
        <div className="flex items-center gap-2">
          <button
            onClick={() => setGameState('vivero')}
            className="flex items-center gap-2 rounded-xl border border-cyan-500/30 bg-cyan-500/10 px-3 py-2 text-xs font-bold text-cyan-300 transition-colors hover:bg-cyan-500/20"
            title="Abrir Vivero Experimental"
          >
            <Cpu size={16} /> <span className="hidden sm:inline">Vivero</span>
          </button>
          <button
            onClick={() => setShowResetConfirm(true)}
            className="flex items-center justify-center p-2 rounded-xl bg-gray-800 hover:bg-red-900/50 text-gray-300 hover:text-red-400 transition-colors border border-gray-700"
            title="Reiniciar todo el progreso"
          >
            <RefreshCw size={20} />
          </button>
          <button
            onClick={() => setGameState('tutorial')}
            className="flex items-center justify-center p-2 rounded-xl bg-gray-800 hover:bg-gray-700 text-gray-300 transition-colors border border-gray-700"
            title="Ver Tutorial"
          >
            <BookOpen size={20} className="text-blue-400" />
          </button>
          <div className="flex items-center gap-2 bg-gray-950 px-4 py-2 rounded-xl border border-gray-800 shadow-inner">
            <Database className="text-teal-400" size={16} />
            <span className="font-mono font-bold text-teal-400">{dataShards}</span>
            <span className="text-xs text-gray-500 uppercase tracking-widest hidden sm:inline">FD</span>
          </div>
        </div>
      </header>
      
      {showResetConfirm && (
        <div className="absolute inset-0 z-[100] bg-gray-950/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-gray-900 border border-red-900/50 p-6 rounded-3xl max-w-md w-full shadow-2xl flex flex-col items-center text-center relative overflow-hidden">
             <div className="absolute top-0 left-0 right-0 h-1 bg-gradient-to-r from-red-600 to-orange-500"></div>
             <div className="w-16 h-16 bg-red-900/30 text-red-500 rounded-full flex items-center justify-center mb-4 border border-red-500/20">
               <RefreshCw size={32} />
             </div>
             <h2 className="text-2xl font-bold text-white mb-2">Restablecer Progreso</h2>
             <p className="text-gray-400 mb-8 max-w-sm text-sm">
               Esto borrará tus Fragmentos de Datos, inventario y diseños personalizados de manera permanente. Esta acción no se puede deshacer. ¿Deseas continuar?
             </p>
             <div className="flex gap-4 w-full">
               <button onClick={() => setShowResetConfirm(false)} className="flex-1 px-4 py-3 rounded-xl font-bold text-gray-300 hover:text-white bg-gray-800 hover:bg-gray-700 transition-colors border border-gray-700">
                 Cancelar
               </button>
               <button onClick={handleHardReset} className="flex-1 px-4 py-3 rounded-xl font-bold text-white bg-red-600 hover:bg-red-500 transition-colors shadow-[0_0_15px_rgba(220,38,38,0.5)]">
                 Restablecer
               </button>
             </div>
          </div>
        </div>
      )}
    </>
  );

  if (gameState === 'vivero') {
    return <ViveroExperimental onExit={() => { window.history.replaceState({}, '', window.location.pathname); setGameState('setup'); }} />;
  }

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

  if (gameState === 'workshop' && workshopBaseConfig) {
    return (
      <div className="min-h-screen bg-gray-950 text-gray-100 font-sans flex flex-col h-screen overflow-hidden">
        {renderHeader()}
        <main className="flex-1 overflow-y-auto p-4 lg:p-8">
          <Workshop 
            baseConfig={workshopBaseConfig} 
            dataShards={dataShards} 
            prestige={prestige}
            onSave={handleSaveBlueprint}
            onCancel={() => setGameState('setup')}
          />
        </main>
      </div>
    );
  }

  if (gameState === 'tutorial') {
    return (
      <div className="min-h-screen bg-gray-950 text-gray-100 font-sans flex flex-col h-screen overflow-hidden">
        {renderHeader()}
        <main className="flex-1 overflow-y-auto relative">
          <Tutorial onClose={() => setGameState('setup')} />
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
      onReward={handleReward}
      onSaveConfig={handleSaveCustomConfig}
      onPrestige={handlePrestigeAction}
      prestige={prestige}
      onGameOver={handleGameOver}
      winner={winner}
      onRestart={handleRestart}
      roomId={roomId}
      isMultiplayer={isMultiplayer}
      dataShards={dataShards}
    />
  );
}
