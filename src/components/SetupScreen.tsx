import React, { useState, useMemo, useEffect } from 'react';
import { ROBOT_CONFIGS, SHOP_CATALOG } from '../constants';
import { RobotConfig, RobotBuild } from '../types';
import RobotCarousel from './RobotCarousel';
import PartsSelectorModal from './PartsSelectorModal';
import { Save, Undo2, Copy, Play, Trash2, History, Activity, Zap } from 'lucide-react';
import { buildRobot } from '../utils/buildRobot';
import { PARTS_DB } from '../data/partsData';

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
  onDeploy,
  dataShards,
  customConfigs,
  onSaveCustomConfig,
  onDeleteCustomConfig,
  onUpdateCustomConfig,
  onViewHistory,
  sessionConfig,
  onChangeSessionConfig
}: SetupScreenProps) {
  
  const robots = useMemo(() => [...ROBOT_CONFIGS, ...customConfigs], [customConfigs]);
  
  const selectedRobotId = sessionConfig.robotId;
  const gameMode = sessionConfig.gameMode as 'duel' | 'chaos' | 'squad';

  const setSelectedRobotId = (id: string | null) => onChangeSessionConfig({ ...sessionConfig, robotId: id });
  const setGameMode = (mode: 'duel' | 'chaos' | 'squad') => onChangeSessionConfig({ ...sessionConfig, gameMode: mode });

  const [build, setBuild] = useState<RobotBuild | null>(null);
  const [activeModalSlot, setActiveModalSlot] = useState<'SISTEMA' | 'ARMA' | 'MOVIMIENTO' | null>(null);

  const selectedRobot = robots.find(r => r.id === selectedRobotId) || null;

  // Sincronizar 'build' cuando cambia el robot seleccionado
  useEffect(() => {
    if (selectedRobot) {
      const parts = {
        sistema: selectedRobot.parts?.system || null,
        arma: selectedRobot.parts?.weapon || null,
        movimiento: selectedRobot.parts?.movement || null
      };
      const newBuild = buildRobot(selectedRobot.id, selectedRobot.name, parts);
      setBuild(newBuild);
      console.log("🔧 BUILD ACTIVO:", newBuild);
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

  const handleSelectRobot = (id: string) => {
    if (id !== selectedRobotId) {
      setSelectedRobotId(id);
    }
  };

  const handleSlotClick = (slot: 'SISTEMA' | 'ARMA' | 'MOVIMIENTO') => {
    setActiveModalSlot(slot);
  };

  const handleSelectPart = (partId: string) => {
    if (!build || !activeModalSlot) return;
    
    const keyMap = {
      'SISTEMA': 'sistema',
      'ARMA': 'arma',
      'MOVIMIENTO': 'movimiento'
    } as const;
    
    const newParts = {
      ...build.parts,
      [keyMap[activeModalSlot]]: partId
    };
    
    const updatedBuild = buildRobot(build.id, build.name, newParts);
    setBuild(updatedBuild);
    console.log("🔧 BUILD ACTIVO (Actualizado):", updatedBuild);
  };

  const handleSave = () => {
    if (!selectedRobot || !build) return;

    const newPartsConfig = {
      system: build.parts.sistema || undefined,
      weapon: build.parts.arma || undefined,
      movement: build.parts.movimiento || undefined
    };

    const isBaseConfig = !selectedRobot.id.startsWith('custom_');
    if (isBaseConfig) {
      // Auto-clone if trying to overwrite a base robot
      handleClone(selectedRobot.id, newPartsConfig);
    } else {
      // Overwrite custom config
      const updatedConfig = { ...selectedRobot, parts: newPartsConfig };
      if (onUpdateCustomConfig) {
        onUpdateCustomConfig(updatedConfig);
      }
    }
  };

  const handleCancel = () => {
    if (selectedRobot) {
      const parts = {
        sistema: selectedRobot.parts?.system || null,
        arma: selectedRobot.parts?.weapon || null,
        movimiento: selectedRobot.parts?.movement || null
      };
      setBuild(buildRobot(selectedRobot.id, selectedRobot.name, parts));
    }
  };

  const handleClone = (idToClone: string, overrideParts?: { system?: string; weapon?: string; movement?: string }) => {
    const robot = robots.find(r => r.id === idToClone);
    if (!robot) return;

    const parts = overrideParts || robot.parts;
    
    const newConfig: RobotConfig = {
      ...robot,
      id: `custom_${Date.now()}`,
      name: `${robot.name} (Clon)`,
      parts: parts
    };

    onSaveCustomConfig(newConfig, 0);
    setTimeout(() => {
      setSelectedRobotId(newConfig.id);
    }, 50);
  };

  const handleDelete = () => {
    if (!selectedRobot || !selectedRobot.id.startsWith('custom_')) return;
    if (confirm('¿Estás seguro de que quieres destruir permanentemente esta unidad personalizada?')) {
      onDeleteCustomConfig(selectedRobot.id, 0);
      setSelectedRobotId(null);
    }
  };

  const spawnAdaptiveEnemy = (playerBudget: number, idSuffix: string, team: string): RobotConfig => {
    const isHighTier = playerBudget >= 300;
    const isMidTier = playerBudget >= 150 && playerBudget < 300;

    const availableProts = SHOP_CATALOG.protections.filter(p => isHighTier ? p.cost >= 100 : (isMidTier ? p.cost <= 100 : p.cost <= 50));
    const availableWpns = SHOP_CATALOG.weapons.filter(w => isHighTier ? w.cost >= 100 : (isMidTier ? w.cost <= 100 : w.cost <= 50));
    const availableMovs = SHOP_CATALOG.movements.filter(m => isHighTier ? m.cost >= 100 : (isMidTier ? m.cost <= 100 : m.cost <= 50));

    const prot = availableProts[Math.floor(Math.random() * availableProts.length)] || SHOP_CATALOG.protections[0];
    const wpn = availableWpns[Math.floor(Math.random() * availableWpns.length)] || SHOP_CATALOG.weapons[0];
    const mov = availableMovs[Math.floor(Math.random() * availableMovs.length)] || SHOP_CATALOG.movements[0];

    const classId = `enemy_${prot.id}_${wpn.id}_${mov.id}`;
    
    return {
      id: `enemy_${idSuffix}`,
      classId,
      name: `Adaptativo-${idSuffix}`,
      health: prot.health,
      radius: prot.radius,
      color: '#ef4444',
      damage: wpn.damage,
      cooldown: wpn.cooldown,
      speed: mov.speed,
      aggressiveness: 0.3 + Math.random() * 0.6,
      evasion: 0.3 + Math.random() * 0.6,
      chassisType: prot.type,
      weaponType: wpn.type,
      locomotionType: mov.type,
      team,
      enableLegacyLogicChains: false
    };
  };

  const handleDeployUnit = () => {
    if (!selectedRobot || !build) return;

    // Conectar el Build directamente al config del jugador
    const playerConfig: RobotConfig = {
      ...selectedRobot,
      id: 'player_1',
      team: gameMode === 'chaos' ? 'ffa_player' : 'team_blue',
      parts: {
        system: build.parts.sistema || undefined,
        weapon: build.parts.arma || undefined,
        movement: build.parts.movimiento || undefined
      },
      health: build.derivedStats.hp,
      damage: build.derivedStats.dmg,
      evasion: build.derivedStats.eva,
      aggressiveness: build.derivedStats.agr,
      robotAbilities: build.abilities,
      enableLegacyLogicChains: false, // Forzar uso de nueva IA
    };

    const playerBudget = playerConfig.cost || 100;
    const unitsToDeploy: RobotConfig[] = [playerConfig];

    if (gameMode === 'duel') {
      unitsToDeploy.push(spawnAdaptiveEnemy(playerBudget, '1', 'team_red'));
    } else if (gameMode === 'chaos') {
      unitsToDeploy.push(spawnAdaptiveEnemy(playerBudget, '1', 'ffa_1'));
      unitsToDeploy.push(spawnAdaptiveEnemy(playerBudget, '2', 'ffa_2'));
      unitsToDeploy.push(spawnAdaptiveEnemy(playerBudget, '3', 'ffa_3'));
    } else if (gameMode === 'squad') {
      unitsToDeploy.push({ ...playerConfig, id: 'player_2', name: `${playerConfig.name} (Clon 1)` });
      unitsToDeploy.push({ ...playerConfig, id: 'player_3', name: `${playerConfig.name} (Clon 2)` });
      
      unitsToDeploy.push(spawnAdaptiveEnemy(playerBudget, '1', 'team_red'));
      unitsToDeploy.push(spawnAdaptiveEnemy(playerBudget, '2', 'team_red'));
      unitsToDeploy.push(spawnAdaptiveEnemy(playerBudget, '3', 'team_red'));
    }

    onDeploy(unitsToDeploy);
  };

  return (
    <div className="w-full text-gray-100 flex flex-col items-center font-sans relative h-full">
      <div className="w-full max-w-7xl flex flex-col h-full bg-gray-950">
        
        {/* TOP: Robot Carousel */}
        <div className="flex-none">
          <div className="flex justify-between items-center py-4 px-6 border-b border-gray-800">
            <h1 className="text-2xl font-bold tracking-tight text-transparent bg-clip-text bg-gradient-to-r from-blue-400 to-emerald-400">
              Garaje Modular
            </h1>
            {onViewHistory && (
               <button
                 onClick={onViewHistory}
                 className="flex items-center gap-2 px-4 py-2 bg-gray-900 border border-gray-700/50 hover:bg-gray-800 rounded-lg text-sm text-gray-300 transition-colors"
               >
                 <History size={16} className="text-blue-400" />
                 Historial
               </button>
            )}
          </div>
          <RobotCarousel 
            robots={robots}
            selectedRobotId={selectedRobotId}
            onSelectRobot={handleSelectRobot}
            onCloneRobot={(id) => handleClone(id)}
            onDeleteRobot={handleDelete}
            hasUnsavedChanges={hasUnsavedChanges}
          />
        </div>

        {/* CENTER LAYOUT - UI REQUERIDA */}
        <div className="flex-1 flex flex-col p-6 overflow-y-auto">
          {build ? (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              
              {/* SLOTS VISUALES */}
              <div className="md:col-span-2 space-y-4">
                <h2 className="text-lg font-bold text-gray-300 flex items-center gap-2">
                  <Zap className="text-indigo-400" size={20} />
                  Slots Visulaes
                </h2>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  {(['SISTEMA', 'ARMA', 'MOVIMIENTO'] as const).map(slot => {
                    const keyMap = { 'SISTEMA': 'sistema', 'ARMA': 'arma', 'MOVIMIENTO': 'movimiento' } as const;
                    const partId = build.parts[keyMap[slot]];
                    const part = partId ? PARTS_DB[partId] : null;

                    return (
                      <div 
                        key={slot}
                        onClick={() => handleSlotClick(slot)}
                        className={`p-4 rounded-xl border flex flex-col items-center justify-center text-center cursor-pointer transition-all ${
                          part 
                            ? 'bg-gray-800/80 border-gray-600 hover:border-gray-500 hover:bg-gray-700' 
                            : 'bg-gray-900/50 border-gray-800 border-dashed hover:border-gray-600'
                        }`}
                      >
                        <span className="text-xs font-bold text-gray-500 uppercase mb-2">[{slot}]</span>
                        <span className={`text-sm font-bold ${part ? 'text-white' : 'text-gray-600'}`}>
                          {part ? part.name : 'Vacío'}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* STATS Y HABILIDADES */}
              <div className="md:col-span-1 bg-gray-900/80 border border-gray-800 rounded-xl p-5 flex flex-col">
                <h2 className="text-lg font-bold flex items-center gap-2 text-white mb-4">
                  <Activity className="text-emerald-400" size={20} />
                  Telemetría
                </h2>
                
                <div className="space-y-2 mb-6">
                  <div className="flex justify-between bg-gray-800/50 p-2 rounded border border-gray-700/50">
                    <span className="text-sm font-bold text-gray-400">HP:</span>
                    <span className="font-mono text-emerald-400">{build.derivedStats.hp.toFixed(0)}</span>
                  </div>
                  <div className="flex justify-between bg-gray-800/50 p-2 rounded border border-gray-700/50">
                    <span className="text-sm font-bold text-gray-400">DMG:</span>
                    <span className="font-mono text-red-400">{build.derivedStats.dmg.toFixed(1)}</span>
                  </div>
                  <div className="flex justify-between bg-gray-800/50 p-2 rounded border border-gray-700/50">
                    <span className="text-sm font-bold text-gray-400">EVA:</span>
                    <span className="font-mono text-blue-400">{build.derivedStats.eva.toFixed(2)}</span>
                  </div>
                  <div className="flex justify-between bg-gray-800/50 p-2 rounded border border-gray-700/50">
                    <span className="text-sm font-bold text-gray-400">AGR:</span>
                    <span className="font-mono text-orange-400">{build.derivedStats.agr.toFixed(2)}</span>
                  </div>
                </div>

                <h3 className="text-sm font-bold text-gray-400 mb-3">Habilidades Activas:</h3>
                <div className="flex-1 space-y-2">
                  {build.abilities.length > 0 ? (
                    build.abilities.map(id => (
                      <span key={id} className="block text-xs font-bold text-purple-300 bg-purple-900/40 p-2 border border-purple-500/30 rounded">
                        {PARTS_DB[Object.keys(PARTS_DB).find(k => PARTS_DB[k]?.activeAbility?.id === id) || '']?.activeAbility.name || id}
                      </span>
                    ))
                  ) : (
                    <div className="text-xs text-gray-600 text-center py-4">Sin habilidades</div>
                  )}
                </div>
              </div>
            </div>
          ) : (
            <div className="flex-1 flex items-center justify-center text-gray-600">
              Selecciona un núcleo para comenzar el ensamblaje.
            </div>
          )}

          {/* ACTION BAR */}
          {selectedRobot && build && (
            <div className="mt-auto pt-6">
              <div className="bg-gray-900/50 border border-gray-800 rounded-xl p-4 flex flex-col sm:flex-row items-center gap-4 justify-between animate-in slide-in-from-bottom-4">
                <div className="flex items-center gap-3">
                  <span className="text-sm font-bold text-gray-500 uppercase">Modo:</span>
                  <select 
                    value={gameMode}
                    onChange={(e) => setGameMode(e.target.value as any)}
                    className="bg-gray-800 border border-gray-700 text-white text-sm rounded-lg py-1.5 px-3 focus:outline-none focus:border-emerald-500"
                  >
                    <option value="duel">Duelo 1v1</option>
                    <option value="chaos">Caos Total (FFA)</option>
                    <option value="squad">Pelotón 3v3</option>
                  </select>
                </div>

                <div className="flex gap-2 w-full sm:w-auto overflow-x-auto pb-1 sm:pb-0">
                    {hasUnsavedChanges && (
                      <>
                        <button onClick={handleCancel} className="px-4 py-2 flex items-center gap-2 bg-gray-800 hover:bg-gray-700 text-gray-300 rounded-lg text-sm transition-colors border border-gray-700 font-bold whitespace-nowrap">
                          <Undo2 size={16} /> Cancelar
                        </button>
                        <button onClick={handleSave} className="px-4 py-2 flex items-center gap-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg text-sm transition-colors font-bold shadow-[0_0_15px_rgba(16,185,129,0.3)] whitespace-nowrap">
                          <Save size={16} /> Guardar Cambios
                        </button>
                      </>
                    )}
                    {!hasUnsavedChanges && (
                      <button onClick={() => handleClone(selectedRobot.id)} className="px-4 py-2 flex items-center gap-2 bg-indigo-600/30 hover:bg-indigo-600/50 border border-indigo-500/50 text-indigo-300 rounded-lg text-sm transition-colors font-bold whitespace-nowrap">
                        <Copy size={16} /> Clonar
                      </button>
                    )}
                    {selectedRobot.id.startsWith('custom_') && (
                      <button onClick={handleDelete} className="px-3 py-2 flex items-center bg-red-900/30 hover:bg-red-900/60 border border-red-500/30 text-red-400 rounded-lg transition-colors ms-1 hidden sm:flex" title="Eliminar">
                        <Trash2 size={16} />
                      </button>
                    )}
                    <button onClick={handleDeployUnit} className="px-6 py-2 flex items-center gap-2 bg-blue-600 hover:bg-blue-500 text-white rounded-lg text-sm font-bold shadow-[0_0_15px_rgba(37,99,235,0.4)] ml-1 whitespace-nowrap">
                      <Play size={16} /> Desplegar
                    </button>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Modal */}
      <PartsSelectorModal
        isOpen={activeModalSlot !== null}
        activeSlot={activeModalSlot}
        currentPartId={
          build && activeModalSlot 
            ? (build.parts as any)[activeModalSlot === 'SISTEMA' ? 'sistema' : activeModalSlot === 'ARMA' ? 'arma' : 'movimiento'] 
            : undefined
        }
        onSelectPart={handleSelectPart}
        onClose={() => setActiveModalSlot(null)}
      />
    </div>
  );
}
