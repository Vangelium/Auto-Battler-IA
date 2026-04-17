import React, { useState, useEffect } from 'react';
import { PROTECTIONS, WEAPONS, MOVEMENTS, ROBOT_CONFIGS, SHOP_CATALOG } from '../constants';
import { RobotConfig, LogicChain, ComboDefinition, LogicTrigger, LogicAction, LogicModifier } from '../types';
import { Shield, Zap, Target, Database, Trash2, Cpu, Sliders, Wrench, Save, AlertTriangle, ShoppingCart, Check, Star } from 'lucide-react';
import { ComboSynthesizer } from '../ai/ComboSynthesizer';

interface SetupScreenProps {
  onDeploy: (units: RobotConfig[]) => void;
  dataShards: number;
  customConfigs: RobotConfig[];
  playerInventory: string[];
  onBuyItem: (itemId: string, price: number) => boolean;
  onOpenWorkshop: (baseConfig: RobotConfig) => void;
  onSaveCustomConfig: (config: RobotConfig, cost: number) => void;
  onDeleteCustomConfig: (id: string, refund: number) => void;
}

export default function SetupScreen({ 
  onDeploy, 
  dataShards, 
  customConfigs, 
  playerInventory,
  onBuyItem,
  onOpenWorkshop,
  onSaveCustomConfig,
  onDeleteCustomConfig
}: SetupScreenProps) {
  const [activeTab, setActiveTab] = useState<'shop' | 'garage' | 'assemble' | 'logic'>('garage');
  const [gameMode, setGameMode] = useState<'duel' | 'chaos' | 'squad'>('duel');
  const [logicChains, setLogicChains] = useState<LogicChain[]>([
    { trigger: 'on_projectile_incoming', action: 'dodge', modifier: 'none' }
  ]);
  const [combos, setCombos] = useState<ComboDefinition[]>([]);
  
  // Assembly State
  const availableProtections = PROTECTIONS.filter(p => playerInventory.includes(p.id));
  const availableWeapons = WEAPONS.filter(w => playerInventory.includes(w.id));
  const availableMovements = MOVEMENTS.filter(m => playerInventory.includes(m.id));

  const [selectedProt, setSelectedProt] = useState(availableProtections[0] || PROTECTIONS[0]);
  const [selectedWpn, setSelectedWpn] = useState(availableWeapons[0] || WEAPONS[0]);
  const [selectedMov, setSelectedMov] = useState(availableMovements[0] || MOVEMENTS[0]);
  
  // Garage State
  const allConfigs = [...ROBOT_CONFIGS, ...customConfigs];
  const [selectedUnit, setSelectedUnit] = useState<RobotConfig | null>(null);
  const [savedBrains, setSavedBrains] = useState<Record<string, {aggressiveness: number, evasion: number, logicChains?: LogicChain[]}>>({});
  const [purchaseFeedback, setPurchaseFeedback] = useState<string | null>(null);
  const [customUnitName, setCustomUnitName] = useState('');

  const handleSelectUnit = (unit: RobotConfig) => {
    setSelectedUnit(unit);
    if (savedBrains[unit.classId]?.logicChains) {
        setLogicChains(savedBrains[unit.classId].logicChains!);
    } else if (unit.logicChains) {
        setLogicChains(unit.logicChains);
    }
    
    setCombos(ComboSynthesizer.loadRegistry(unit.classId, unit));
  };

  const updateLogicChains = (newChains: LogicChain[]) => {
    setLogicChains(newChains);
    if (selectedUnit) {
      const brainKey = `brain_${selectedUnit.classId}`;
      const existingBrain = savedBrains[selectedUnit.classId] || { aggressiveness: 0.5, evasion: 0.5 };
      const updatedBrain = { ...existingBrain, logicChains: newChains };
      localStorage.setItem(brainKey, JSON.stringify(updatedBrain));
      setSavedBrains(prev => ({ ...prev, [selectedUnit.classId]: updatedBrain }));
    }
  };

  useEffect(() => {
    loadBrains();
  }, [customConfigs]);

  const loadBrains = () => {
    const brains: Record<string, {aggressiveness: number, evasion: number, logicChains?: LogicChain[]}> = {};
    // Load brains for all configs
    allConfigs.forEach(c => {
      const saved = localStorage.getItem(`brain_${c.classId}`);
      if (saved) {
        try {
          brains[c.classId] = JSON.parse(saved);
        } catch (e) {
          console.error("Error parsing saved brain", e);
        }
      }
    });
    
    // Also load brains for potential custom assemblies
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (key && key.startsWith('brain_asm_')) {
        try {
          brains[key.replace('brain_', '')] = JSON.parse(localStorage.getItem(key)!);
        } catch (e) {}
      }
    }
    
    setSavedBrains(brains);
  };

  const handleClearMemory = (e: React.MouseEvent, classId: string) => {
    e.stopPropagation();
    localStorage.removeItem(`brain_${classId}`);
    localStorage.removeItem(`brain_${classId}_weights`);
    loadBrains();
  };

  const assemblyCost = (selectedProt?.cost || 0) + (selectedWpn?.cost || 0) + (selectedMov?.cost || 0);
  const canAffordAssembly = dataShards >= assemblyCost && selectedProt && selectedWpn && selectedMov;

  const generateAssembledConfig = (): RobotConfig | null => {
    if (!selectedProt || !selectedWpn || !selectedMov) return null;
    const classId = `asm_${selectedProt.id}_${selectedWpn.id}_${selectedMov.id}`;
    return {
      id: `asm_${Date.now()}`,
      classId,
      name: 'Unidad Ensamblada',
      health: selectedProt.health,
      radius: selectedProt.radius,
      color: selectedProt.color,
      damage: selectedWpn.damage,
      cooldown: selectedWpn.cooldown,
      speed: selectedMov.speed,
      aggressiveness: savedBrains[classId]?.aggressiveness ?? 0.5,
      evasion: savedBrains[classId]?.evasion ?? 0.5,
      cost: assemblyCost,
      chassisType: selectedProt.type,
      weaponType: selectedWpn.type,
      locomotionType: selectedMov.type
    };
  };

  const handleAssembleAndSave = () => {
    if (!canAffordAssembly) return;
    const newConfig = generateAssembledConfig();
    if (!newConfig) return;

    let finalName = customUnitName.trim();
    if (finalName === "") {
      const prefixes = ['Titan', 'Nexus', 'Vanguardia', 'Unidad', 'Prototipo'];
      finalName = `${prefixes[Math.floor(Math.random() * prefixes.length)]}-${Math.floor(Math.random() * 9999)}`;
    }
    newConfig.name = finalName;

    onSaveCustomConfig(newConfig, assemblyCost);
    setSelectedUnit(newConfig);
    setCustomUnitName('');
    setActiveTab('garage');
  };

  const spawnAdaptiveEnemy = (playerBudget: number, idSuffix: string, team: string): RobotConfig => {
    // Determine budget tier
    const isHighTier = playerBudget >= 300;
    const isMidTier = playerBudget >= 150 && playerBudget < 300;

    // Select parts based on tier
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
      color: '#ef4444', // Red for enemies
      damage: wpn.damage,
      cooldown: wpn.cooldown,
      speed: mov.speed,
      aggressiveness: 0.3 + Math.random() * 0.6, // Random between 0.3 and 0.9
      evasion: 0.3 + Math.random() * 0.6,
      chassisType: prot.type,
      weaponType: wpn.type,
      locomotionType: mov.type,
      team
    };
  };

  const handleDeploy = () => {
    if (!selectedUnit) return;
    
    const playerBudget = selectedUnit.cost || 100; // Default budget if not custom
    const unitsToDeploy: RobotConfig[] = [];

    // 1. Player Unit
    const playerConfig = {
      ...selectedUnit,
      id: 'player_1',
      team: gameMode === 'chaos' ? 'ffa_player' : 'team_blue',
      aggressiveness: savedBrains[selectedUnit.classId]?.aggressiveness ?? selectedUnit.aggressiveness,
      evasion: savedBrains[selectedUnit.classId]?.evasion ?? selectedUnit.evasion,
      logicChains: [...logicChains]
    };
    unitsToDeploy.push(playerConfig);

    // 2. Generate other units based on mode
    if (gameMode === 'duel') {
      unitsToDeploy.push(spawnAdaptiveEnemy(playerBudget, '1', 'team_red'));
    } else if (gameMode === 'chaos') {
      unitsToDeploy.push(spawnAdaptiveEnemy(playerBudget, '1', 'ffa_1'));
      unitsToDeploy.push(spawnAdaptiveEnemy(playerBudget, '2', 'ffa_2'));
      unitsToDeploy.push(spawnAdaptiveEnemy(playerBudget, '3', 'ffa_3'));
    } else if (gameMode === 'squad') {
      // Clones
      unitsToDeploy.push({ ...playerConfig, id: 'player_2', name: `${playerConfig.name} (Clon 1)` });
      unitsToDeploy.push({ ...playerConfig, id: 'player_3', name: `${playerConfig.name} (Clon 2)` });
      
      // Enemies
      unitsToDeploy.push(spawnAdaptiveEnemy(playerBudget, '1', 'team_red'));
      unitsToDeploy.push(spawnAdaptiveEnemy(playerBudget, '2', 'team_red'));
      unitsToDeploy.push(spawnAdaptiveEnemy(playerBudget, '3', 'team_red'));
    }

    onDeploy(unitsToDeploy);
  };

  const handleBuy = (itemId: string, price: number, name: string) => {
    const success = onBuyItem(itemId, price);
    if (success) {
      setPurchaseFeedback(`¡${name} adquirido!`);
      setTimeout(() => setPurchaseFeedback(null), 3000);
    }
  };

  return (
    <div className="w-full text-gray-100 flex flex-col items-center font-sans relative">
      <div className="max-w-5xl w-full z-10">
        <div className="text-center mb-8">
          <h1 className="text-4xl font-bold tracking-tight mb-2 text-transparent bg-clip-text bg-gradient-to-r from-blue-400 to-emerald-400">
            Gestión de Unidades
          </h1>
          <p className="text-gray-400 text-sm">
            Selecciona un modelo del garaje o ensambla uno nuevo desde cero.
          </p>
        </div>

        {/* Tabs */}
        <div className="flex flex-wrap justify-center gap-2 sm:gap-4 mb-8">
          <button 
            onClick={() => setActiveTab('shop')}
            className={`px-4 sm:px-6 py-2 sm:py-3 rounded-xl font-bold transition-all flex items-center gap-2 text-sm sm:text-base ${
              activeTab === 'shop' 
                ? 'bg-purple-600 text-white shadow-[0_0_15px_rgba(147,51,234,0.4)]' 
                : 'bg-gray-900 text-gray-400 hover:bg-gray-800 border border-gray-800'
            }`}
          >
            <ShoppingCart size={18} />
            Tienda
          </button>
          <button 
            onClick={() => setActiveTab('garage')}
            className={`px-4 sm:px-6 py-2 sm:py-3 rounded-xl font-bold transition-all flex items-center gap-2 text-sm sm:text-base ${
              activeTab === 'garage' 
                ? 'bg-blue-600 text-white shadow-[0_0_15px_rgba(37,99,235,0.4)]' 
                : 'bg-gray-900 text-gray-400 hover:bg-gray-800 border border-gray-800'
            }`}
          >
            <Database size={18} />
            Mi Garaje
          </button>
          <button 
            onClick={() => setActiveTab('assemble')}
            className={`px-4 sm:px-6 py-2 sm:py-3 rounded-xl font-bold transition-all flex items-center gap-2 text-sm sm:text-base ${
              activeTab === 'assemble' 
                ? 'bg-emerald-600 text-white shadow-[0_0_15px_rgba(16,185,129,0.4)]' 
                : 'bg-gray-900 text-gray-400 hover:bg-gray-800 border border-gray-800'
            }`}
          >
            <Wrench size={18} />
            Ensamblaje Modular
          </button>
          <button 
            onClick={() => setActiveTab('logic')}
            className={`px-4 sm:px-6 py-2 sm:py-3 rounded-xl font-bold transition-all flex items-center gap-2 text-sm sm:text-base ${
              activeTab === 'logic' 
                ? 'bg-cyan-600 text-white shadow-[0_0_15px_rgba(8,145,178,0.4)]' 
                : 'bg-gray-900 text-gray-400 hover:bg-gray-800 border border-gray-800'
            }`}
          >
            <Cpu size={18} />
            Lab Lógico
          </button>
          <button 
            onClick={() => setActiveTab('combos')}
            className={`px-4 sm:px-6 py-2 sm:py-3 rounded-xl font-bold transition-all flex items-center gap-2 text-sm sm:text-base ${
              activeTab === 'combos' 
                ? 'bg-amber-600 text-white shadow-[0_0_15px_rgba(217,119,6,0.4)]' 
                : 'bg-gray-900 text-gray-400 hover:bg-gray-800 border border-gray-800'
            }`}
          >
            <Zap size={18} />
            Arsenal de Combos
          </button>
        </div>

        {purchaseFeedback && (
          <div className="fixed top-24 left-1/2 -translate-x-1/2 bg-emerald-900/90 border border-emerald-500 text-emerald-100 px-6 py-3 rounded-xl shadow-[0_0_20px_rgba(16,185,129,0.3)] flex items-center gap-3 z-50 animate-in fade-in slide-in-from-top-4">
            <Check size={20} className="text-emerald-400" />
            <span className="font-bold">{purchaseFeedback}</span>
          </div>
        )}

        {activeTab === 'shop' && (
          <div className="space-y-8 mb-12">
            {/* Protections */}
            <div>
              <h3 className="text-xl font-bold mb-4 flex items-center gap-2 text-blue-400 border-b border-gray-800 pb-2">
                <Shield /> Chasis / Blindaje
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {SHOP_CATALOG.protections.filter(p => !playerInventory.includes(p.id)).map(p => (
                  <div key={p.id} className="bg-gray-900/50 p-4 rounded-xl border border-gray-800 flex flex-col justify-between hover:border-blue-500/50 transition-colors group">
                    <div>
                      <div className="font-bold text-lg mb-2 group-hover:text-blue-400 transition-colors">{p.name}</div>
                      <div className="flex gap-2 mb-4">
                        <span className="text-xs font-mono bg-blue-900/30 text-blue-300 px-2 py-1 rounded border border-blue-500/20">HP: {p.health}</span>
                        <span className="text-xs font-mono bg-indigo-900/30 text-indigo-300 px-2 py-1 rounded border border-indigo-500/20">RAD: {p.radius}</span>
                      </div>
                    </div>
                    <button
                      onClick={() => handleBuy(p.id, p.cost || 0, p.name)}
                      disabled={dataShards < (p.cost || 0)}
                      className={`w-full py-2 rounded-lg font-bold flex items-center justify-center gap-2 transition-colors ${
                        dataShards >= (p.cost || 0)
                          ? 'bg-purple-600/80 hover:bg-purple-500 text-white border border-purple-500/50'
                          : 'bg-gray-800 text-gray-500 cursor-not-allowed border border-gray-700'
                      }`}
                    >
                      <Database size={14} />
                      Comprar ({p.cost} FD)
                    </button>
                  </div>
                ))}
                {SHOP_CATALOG.protections.filter(p => !playerInventory.includes(p.id)).length === 0 && (
                  <div className="col-span-full text-center text-gray-500 py-4">Has adquirido todos los chasis disponibles.</div>
                )}
              </div>
            </div>

            {/* Weapons */}
            <div>
              <h3 className="text-xl font-bold mb-4 flex items-center gap-2 text-red-400 border-b border-gray-800 pb-2">
                <Target /> Sistema de Armas
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {SHOP_CATALOG.weapons.filter(w => !playerInventory.includes(w.id)).map(w => (
                  <div key={w.id} className="bg-gray-900/50 p-4 rounded-xl border border-gray-800 flex flex-col justify-between hover:border-red-500/50 transition-colors group">
                    <div>
                      <div className="font-bold text-lg mb-2 group-hover:text-red-400 transition-colors">{w.name}</div>
                      <div className="flex gap-2 mb-4">
                        <span className="text-xs font-mono bg-red-900/30 text-red-300 px-2 py-1 rounded border border-red-500/20">DMG: {w.damage}</span>
                        <span className="text-xs font-mono bg-orange-900/30 text-orange-300 px-2 py-1 rounded border border-orange-500/20">CD: {w.cooldown}</span>
                      </div>
                    </div>
                    <button
                      onClick={() => handleBuy(w.id, w.cost || 0, w.name)}
                      disabled={dataShards < (w.cost || 0)}
                      className={`w-full py-2 rounded-lg font-bold flex items-center justify-center gap-2 transition-colors ${
                        dataShards >= (w.cost || 0)
                          ? 'bg-purple-600/80 hover:bg-purple-500 text-white border border-purple-500/50'
                          : 'bg-gray-800 text-gray-500 cursor-not-allowed border border-gray-700'
                      }`}
                    >
                      <Database size={14} />
                      Comprar ({w.cost} FD)
                    </button>
                  </div>
                ))}
                {SHOP_CATALOG.weapons.filter(w => !playerInventory.includes(w.id)).length === 0 && (
                  <div className="col-span-full text-center text-gray-500 py-4">Has adquirido todas las armas disponibles.</div>
                )}
              </div>
            </div>

            {/* Movements */}
            <div>
              <h3 className="text-xl font-bold mb-4 flex items-center gap-2 text-yellow-400 border-b border-gray-800 pb-2">
                <Zap /> Locomoción
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {SHOP_CATALOG.movements.filter(m => !playerInventory.includes(m.id)).map(m => (
                  <div key={m.id} className="bg-gray-900/50 p-4 rounded-xl border border-gray-800 flex flex-col justify-between hover:border-yellow-500/50 transition-colors group">
                    <div>
                      <div className="font-bold text-lg mb-2 group-hover:text-yellow-400 transition-colors">{m.name}</div>
                      <div className="flex gap-2 mb-4">
                        <span className="text-xs font-mono bg-yellow-900/30 text-yellow-300 px-2 py-1 rounded border border-yellow-500/20">SPD: {m.speed.toFixed(2)}</span>
                      </div>
                    </div>
                    <button
                      onClick={() => handleBuy(m.id, m.cost || 0, m.name)}
                      disabled={dataShards < (m.cost || 0)}
                      className={`w-full py-2 rounded-lg font-bold flex items-center justify-center gap-2 transition-colors ${
                        dataShards >= (m.cost || 0)
                          ? 'bg-purple-600/80 hover:bg-purple-500 text-white border border-purple-500/50'
                          : 'bg-gray-800 text-gray-500 cursor-not-allowed border border-gray-700'
                      }`}
                    >
                      <Database size={14} />
                      Comprar ({m.cost} FD)
                    </button>
                  </div>
                ))}
                {SHOP_CATALOG.movements.filter(m => !playerInventory.includes(m.id)).length === 0 && (
                  <div className="col-span-full text-center text-gray-500 py-4">Has adquirido todos los sistemas de locomoción disponibles.</div>
                )}
              </div>
            </div>
          </div>
        )}

        {activeTab === 'garage' && (
          <div className="space-y-12 mb-12">
            {/* Loose Parts Section */}
            <div>
              <h3 className="text-2xl font-bold mb-6 flex items-center gap-2 text-gray-200 border-b border-gray-800 pb-2">
                <Wrench /> Piezas Sueltas
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {playerInventory.map(itemId => {
                  const p = SHOP_CATALOG.protections.find(x => x.id === itemId);
                  const w = SHOP_CATALOG.weapons.find(x => x.id === itemId);
                  const m = SHOP_CATALOG.movements.find(x => x.id === itemId);
                  
                  if (p) return (
                    <div key={p.id} className="bg-gray-900/50 p-4 rounded-xl border border-blue-900/50 flex items-center gap-4 hover:border-blue-500/50 transition-colors group">
                      <Shield className="text-blue-400 group-hover:scale-110 transition-transform" size={24} />
                      <div>
                        <div className="font-bold text-sm mb-1 group-hover:text-blue-400 transition-colors">{p.name}</div>
                        <div className="flex gap-2">
                          <span className="text-[10px] font-mono bg-blue-900/30 text-blue-300 px-1.5 py-0.5 rounded border border-blue-500/20">HP: {p.health}</span>
                          <span className="text-[10px] font-mono bg-indigo-900/30 text-indigo-300 px-1.5 py-0.5 rounded border border-indigo-500/20">RAD: {p.radius}</span>
                        </div>
                      </div>
                    </div>
                  );
                  if (w) return (
                    <div key={w.id} className="bg-gray-900/50 p-4 rounded-xl border border-red-900/50 flex items-center gap-4 hover:border-red-500/50 transition-colors group">
                      <Target className="text-red-400 group-hover:scale-110 transition-transform" size={24} />
                      <div>
                        <div className="font-bold text-sm mb-1 group-hover:text-red-400 transition-colors">{w.name}</div>
                        <div className="flex gap-2">
                          <span className="text-[10px] font-mono bg-red-900/30 text-red-300 px-1.5 py-0.5 rounded border border-red-500/20">DMG: {w.damage}</span>
                          <span className="text-[10px] font-mono bg-orange-900/30 text-orange-300 px-1.5 py-0.5 rounded border border-orange-500/20">CD: {w.cooldown}</span>
                        </div>
                      </div>
                    </div>
                  );
                  if (m) return (
                    <div key={m.id} className="bg-gray-900/50 p-4 rounded-xl border border-yellow-900/50 flex items-center gap-4 hover:border-yellow-500/50 transition-colors group">
                      <Zap className="text-yellow-400 group-hover:scale-110 transition-transform" size={24} />
                      <div>
                        <div className="font-bold text-sm mb-1 group-hover:text-yellow-400 transition-colors">{m.name}</div>
                        <div className="flex gap-2">
                          <span className="text-[10px] font-mono bg-yellow-900/30 text-yellow-300 px-1.5 py-0.5 rounded border border-yellow-500/20">SPD: {m.speed.toFixed(2)}</span>
                        </div>
                      </div>
                    </div>
                  );
                  return null;
                })}
                {playerInventory.length === 0 && (
                  <div className="col-span-full text-center text-gray-500 py-4">No tienes piezas sueltas. Visita la tienda.</div>
                )}
              </div>
            </div>

            {/* Assembled Units Section */}
            <div>
              <h3 className="text-2xl font-bold mb-6 flex items-center gap-2 text-gray-200 border-b border-gray-800 pb-2">
                <Database /> Unidades Ensambladas
              </h3>
              
              {/* Horizontal Carousel */}
              <div className="flex overflow-x-auto gap-4 pb-4 mb-8 snap-x">
                {allConfigs.map((config) => {
                  const hasSavedBrain = !!savedBrains[config.classId];
                  return (
                    <div
                      key={config.id}
                      onClick={() => {
                        setSelectedUnit(config);
                        const brain = savedBrains[config.classId];
                        if (brain && brain.logicChains) {
                          setLogicChains(brain.logicChains);
                        } else {
                          setLogicChains([{ trigger: 'on_projectile_incoming', action: 'dodge', modifier: 'none' }]);
                        }
                      }}
                      className={`flex-shrink-0 w-64 p-4 rounded-2xl border cursor-pointer transition-all duration-300 relative backdrop-blur-md flex flex-col items-center gap-3 snap-center ${
                        selectedUnit?.id === config.id
                          ? 'border-blue-500/50 bg-blue-950/20 shadow-[0_0_30px_rgba(59,130,246,0.15)] scale-105'
                          : 'border-gray-800/50 bg-gray-900/40 hover:border-gray-600/50 hover:bg-gray-900/60'
                      }`}
                    >
                      {hasSavedBrain && (
                        <div className="absolute -top-2 -right-2 bg-indigo-600 text-white p-1.5 rounded-full shadow-lg shadow-indigo-900/50">
                          <Database size={14} />
                        </div>
                      )}
                      <div className="w-12 h-12 rounded-full flex-shrink-0 shadow-[0_0_10px_currentColor]" style={{ backgroundColor: config.color, color: config.color }} />
                      <div className="text-center w-full">
                        <h3 className="text-lg font-bold tracking-tight truncate w-full">{config.name}</h3>
                        <div className="text-xs text-gray-400 mt-1">
                          HP: {config.health}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Selected Robot Panel */}
              {selectedUnit ? (() => {
                const config = selectedUnit;
                const hasSavedBrain = !!savedBrains[config.classId];
                const currentAgg = savedBrains[config.classId]?.aggressiveness ?? config.aggressiveness ?? 0.5;
                const currentEva = savedBrains[config.classId]?.evasion ?? config.evasion ?? 0.5;

                return (
                  <div className="bg-gray-900/80 backdrop-blur-md p-8 rounded-2xl border border-blue-500/30 shadow-[0_0_30px_rgba(59,130,246,0.1)] flex flex-col">
                    <h3 className="text-2xl font-bold mb-8 text-blue-400 flex items-center gap-2">
                      <Database />
                      Análisis de Unidad
                    </h3>
                    
                    <div className="flex flex-col md:flex-row gap-8 items-center md:items-start">
                      <div className="text-center md:w-1/3">
                        <div className="w-24 h-24 rounded-full mx-auto mb-4 shadow-[0_0_20px_currentColor]" style={{ backgroundColor: config.color, color: config.color }} />
                        <h4 className="text-3xl font-bold mb-2">{config.name}</h4>
                        {config.cost && (
                          <div className="text-sm text-gray-400 mb-4">Valor: {config.cost} FD</div>
                        )}
                        <button
                          onClick={handleDeploy}
                          className="w-full py-4 bg-blue-600 hover:bg-blue-500 text-white font-bold rounded-xl text-lg transition-all duration-200 shadow-[0_0_20px_rgba(37,99,235,0.4)] hover:shadow-[0_0_30px_rgba(37,99,235,0.6)] hover:-translate-y-1"
                        >
                          Desplegar en la Arena
                        </button>
                      </div>

                      <div className="flex-1 w-full grid grid-cols-1 sm:grid-cols-2 gap-6">
                        <div className="space-y-4">
                          <div className="bg-gray-950/50 p-4 rounded-xl border border-gray-800">
                            <div className="text-gray-400 text-sm mb-1">Salud Total</div>
                            <div className="font-mono font-bold text-blue-400 text-2xl">{config.health}</div>
                          </div>
                          <div className="bg-gray-950/50 p-4 rounded-xl border border-gray-800">
                            <div className="text-gray-400 text-sm mb-1">Daño Base</div>
                            <div className="font-mono font-bold text-red-400 text-2xl">{config.damage}</div>
                          </div>
                          <div className="bg-gray-950/50 p-4 rounded-xl border border-gray-800">
                            <div className="text-gray-400 text-sm mb-1">Velocidad</div>
                            <div className="font-mono font-bold text-yellow-400 text-2xl">{config.speed.toFixed(2)}</div>
                          </div>
                        </div>
                        
                        <div className="space-y-4">
                          <div className="bg-gray-950/50 p-4 rounded-xl border border-gray-800 h-full flex flex-col">
                            <p className="text-xs text-gray-500 uppercase tracking-widest font-bold mb-4">Estado del Cerebro (IA)</p>
                            {hasSavedBrain ? (
                              <div className="bg-indigo-900/30 border border-indigo-500/30 p-4 rounded-xl relative overflow-hidden flex-1 flex flex-col justify-between">
                                <div className="absolute top-0 right-0 bg-indigo-500 text-white text-[10px] font-bold px-2 py-1 rounded-bl-lg">
                                  MEMORIA CARGADA
                                </div>
                                <div className="flex justify-between text-sm font-mono mb-4">
                                  <div className="flex flex-col">
                                    <span className="text-gray-400 text-xs">Agresividad</span>
                                    <span className="text-orange-400 font-bold text-xl">{currentAgg.toFixed(2)}</span>
                                  </div>
                                  <div className="flex flex-col text-right">
                                    <span className="text-gray-400 text-xs">Evasión</span>
                                    <span className="text-teal-400 font-bold text-xl">{currentEva.toFixed(2)}</span>
                                  </div>
                                </div>
                                
                                {/* Learning Progress */}
                                {(() => {
                                  const savedWeights = localStorage.getItem(`brain_${config.classId}_weights`);
                                  if (savedWeights) {
                                    try {
                                      const data = JSON.parse(savedWeights);
                                      const usageCount = data.usageCount || {};
                                      const totalUses = Object.values(usageCount).reduce((a: any, b: any) => a + b, 0) as number;
                                      if (totalUses > 0) {
                                        return (
                                          <div className="mb-4 text-xs text-indigo-300">
                                            <div className="flex justify-between mb-1">
                                              <span>Experiencia (Usos)</span>
                                              <span>{totalUses}</span>
                                            </div>
                                            <div className="w-full bg-indigo-950 rounded-full h-1.5">
                                              <div className="bg-indigo-400 h-1.5 rounded-full" style={{ width: `${Math.min(100, (totalUses / 50) * 100)}%` }}></div>
                                            </div>
                                          </div>
                                        );
                                      }
                                    } catch(e) {}
                                  }
                                  return null;
                                })()}

                                <button 
                                  onClick={(e) => handleClearMemory(e, config.classId)}
                                  className="w-full py-2 bg-red-900/40 hover:bg-red-600/60 border border-red-500/30 text-red-200 text-xs font-bold uppercase tracking-widest rounded-lg flex items-center justify-center gap-2 transition-colors"
                                >
                                  <Trash2 size={14} />
                                  Borrar Memoria
                                </button>
                              </div>
                            ) : (
                              <div className="bg-gray-800/50 border border-gray-700 p-4 rounded-xl text-gray-400 text-sm text-center flex-1 flex flex-col justify-center">
                                <span className="mb-2">Cerebro Virgen (Valores por defecto)</span>
                                <div className="flex justify-center gap-6 font-mono text-sm">
                                  <span>AGR: {currentAgg.toFixed(2)}</span>
                                  <span>EVA: {currentEva.toFixed(2)}</span>
                                </div>
                              </div>
                            )}
                          </div>
                        </div>

                        {/* Workshop & Dismantle Buttons */}
                        <div className="col-span-1 sm:col-span-2 mt-4 space-y-2">
                          {hasSavedBrain && !config.id.startsWith('custom_') && !config.id.startsWith('asm_') && (
                            <button
                              onClick={() => onOpenWorkshop(config)}
                              className="w-full py-3 bg-purple-900/30 hover:bg-purple-600/50 border border-purple-500/30 text-purple-300 text-xs font-bold uppercase tracking-widest rounded-lg flex items-center justify-center gap-2 transition-colors"
                            >
                              <Sliders size={16} />
                              Taller de Calibración
                            </button>
                          )}

                          {(config.id.startsWith('custom_') || config.id.startsWith('asm_')) && (
                            <button
                              onClick={() => {
                                onDeleteCustomConfig(config.id, config.cost || 0);
                                setSelectedUnit(null);
                              }}
                              className="w-full py-3 bg-red-900/30 hover:bg-red-600/50 border border-red-500/30 text-red-300 text-xs font-bold uppercase tracking-widest rounded-lg flex items-center justify-center gap-2 transition-colors"
                            >
                              <Trash2 size={16} />
                              Desmantelar (+{config.cost || 0} FD)
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })() : (
                <div className="bg-gray-900/40 border border-gray-800/50 p-12 rounded-2xl text-center text-gray-500">
                  <Database className="mx-auto mb-4 opacity-50" size={48} />
                  <p className="text-lg">Selecciona una unidad del carrusel superior para ver sus detalles y desplegarla.</p>
                </div>
              )}
            </div>
          </div>
        )}

        {activeTab === 'assemble' && (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-8 mb-12">
            
            {/* Parts Selection */}
            <div className="lg:col-span-2 space-y-6">
              {/* Protections */}
              <div className="bg-gray-900/50 p-6 rounded-2xl border border-gray-800/50">
                <h3 className="text-lg font-bold mb-4 flex items-center gap-2"><Shield className="text-blue-400"/> Chasis / Blindaje</h3>
                {availableProtections.length > 0 ? (
                  <div className="grid grid-cols-3 gap-3">
                    {availableProtections.map(p => (
                      <div 
                        key={p.id} onClick={() => setSelectedProt(p)}
                        className={`p-3 rounded-xl border cursor-pointer text-center transition-all ${selectedProt.id === p.id ? 'border-blue-500 bg-blue-900/30' : 'border-gray-700 hover:border-gray-500 bg-gray-800/50'}`}
                      >
                        <div className="font-bold text-sm mb-2">{p.name}</div>
                        <div className="flex flex-wrap justify-center gap-1">
                          <span className="text-[10px] font-mono bg-blue-900/30 text-blue-300 px-1.5 py-0.5 rounded border border-blue-500/20">HP: {p.health}</span>
                          <span className="text-[10px] font-mono bg-indigo-900/30 text-indigo-300 px-1.5 py-0.5 rounded border border-indigo-500/20">RAD: {p.radius}</span>
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="text-gray-500 text-sm text-center py-4">No tienes chasis en tu inventario.</div>
                )}
              </div>

              {/* Weapons */}
              <div className="bg-gray-900/50 p-6 rounded-2xl border border-gray-800/50">
                <h3 className="text-lg font-bold mb-4 flex items-center gap-2"><Target className="text-red-400"/> Sistema de Armas</h3>
                {availableWeapons.length > 0 ? (
                  <div className="grid grid-cols-3 gap-3">
                    {availableWeapons.map(w => (
                      <div 
                        key={w.id} onClick={() => setSelectedWpn(w)}
                        className={`p-3 rounded-xl border cursor-pointer text-center transition-all ${selectedWpn.id === w.id ? 'border-red-500 bg-red-900/30' : 'border-gray-700 hover:border-gray-500 bg-gray-800/50'}`}
                      >
                        <div className="font-bold text-sm mb-2">{w.name}</div>
                        <div className="flex flex-wrap justify-center gap-1">
                          <span className="text-[10px] font-mono bg-red-900/30 text-red-300 px-1.5 py-0.5 rounded border border-red-500/20">DMG: {w.damage}</span>
                          <span className="text-[10px] font-mono bg-orange-900/30 text-orange-300 px-1.5 py-0.5 rounded border border-orange-500/20">CD: {w.cooldown}</span>
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="text-gray-500 text-sm text-center py-4">No tienes armas en tu inventario.</div>
                )}
              </div>

              {/* Movement */}
              <div className="bg-gray-900/50 p-6 rounded-2xl border border-gray-800/50">
                <h3 className="text-lg font-bold mb-4 flex items-center gap-2"><Zap className="text-yellow-400"/> Locomoción</h3>
                {availableMovements.length > 0 ? (
                  <div className="grid grid-cols-3 gap-3">
                    {availableMovements.map(m => (
                      <div 
                        key={m.id} onClick={() => setSelectedMov(m)}
                        className={`p-3 rounded-xl border cursor-pointer text-center transition-all ${selectedMov.id === m.id ? 'border-yellow-500 bg-yellow-900/30' : 'border-gray-700 hover:border-gray-500 bg-gray-800/50'}`}
                      >
                        <div className="font-bold text-sm mb-2">{m.name}</div>
                        <div className="flex flex-wrap justify-center gap-1">
                          <span className="text-[10px] font-mono bg-yellow-900/30 text-yellow-300 px-1.5 py-0.5 rounded border border-yellow-500/20">SPD: {m.speed.toFixed(2)}</span>
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="text-gray-500 text-sm text-center py-4">No tienes sistemas de locomoción en tu inventario.</div>
                )}
              </div>
            </div>

            {/* Preview Panel */}
            <div className="bg-gray-900/80 backdrop-blur-md p-6 rounded-2xl border border-emerald-500/30 shadow-[0_0_30px_rgba(16,185,129,0.1)] flex flex-col">
              <h3 className="text-xl font-bold mb-6 text-emerald-400 flex items-center gap-2">
                <Database />
                Análisis de Ensamblaje
              </h3>
              
              {selectedProt && selectedWpn && selectedMov ? (
                <div className="space-y-4 flex-1">
                  <div className="flex justify-between items-center bg-gray-950/50 p-3 rounded-lg border border-gray-800">
                    <span className="text-gray-400">Salud Total</span>
                    <span className="font-mono font-bold text-blue-400 text-lg">{selectedProt.health}</span>
                  </div>
                  <div className="flex justify-between items-center bg-gray-950/50 p-3 rounded-lg border border-gray-800">
                    <span className="text-gray-400">Daño Base</span>
                    <span className="font-mono font-bold text-red-400 text-lg">{selectedWpn.damage}</span>
                  </div>
                  <div className="flex justify-between items-center bg-gray-950/50 p-3 rounded-lg border border-gray-800">
                    <span className="text-gray-400">Velocidad</span>
                    <span className="font-mono font-bold text-yellow-400 text-lg">{selectedMov.speed.toFixed(1)}</span>
                  </div>
                  <div className="flex justify-between items-center bg-gray-950/50 p-3 rounded-lg border border-gray-800">
                    <span className="text-gray-400">Cadencia (CD)</span>
                    <span className="font-mono font-bold text-purple-400 text-lg">{selectedWpn.cooldown}</span>
                  </div>
                  
                  <div className="mt-6 pt-6 border-t border-gray-800">
                    <p className="text-xs text-gray-500 uppercase tracking-widest font-bold mb-2">Estado del Cerebro (IA)</p>
                    {savedBrains[`asm_${selectedProt.id}_${selectedWpn.id}_${selectedMov.id}`] ? (
                      <div className="bg-indigo-900/30 border border-indigo-500/30 p-3 rounded-lg">
                        <div className="text-indigo-300 text-sm font-bold mb-1">Memoria Encontrada</div>
                        <div className="flex justify-between text-xs font-mono">
                          <span className="text-orange-400">AGR: {savedBrains[`asm_${selectedProt.id}_${selectedWpn.id}_${selectedMov.id}`].aggressiveness.toFixed(2)}</span>
                          <span className="text-teal-400">EVA: {savedBrains[`asm_${selectedProt.id}_${selectedWpn.id}_${selectedMov.id}`].evasion.toFixed(2)}</span>
                        </div>
                      </div>
                    ) : (
                      <div className="bg-gray-800/50 border border-gray-700 p-3 rounded-lg text-gray-400 text-sm">
                        Cerebro Virgen (Nuevo)
                      </div>
                    )}
                  </div>
                </div>
              ) : (
                <div className="flex-1 flex items-center justify-center text-gray-500 text-center">
                  Selecciona un chasis, un arma y un sistema de locomoción para ver el análisis.
                </div>
              )}
            </div>
          </div>
        )}

        {activeTab === 'assemble' ? (
          <div className="flex flex-col items-center pb-12 w-full max-w-md mx-auto">
            <div className="w-full mb-6 relative">
              <input 
                type="text" 
                value={customUnitName}
                onChange={(e) => setCustomUnitName(e.target.value)}
                placeholder="Nombre de la Unidad (Opcional)"
                className="w-full bg-gray-900/80 border border-gray-700 text-white px-4 py-3 rounded-xl focus:outline-none focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500 transition-colors text-center text-lg"
              />
            </div>
            <div className="text-center mb-4">
              <span className="text-xs text-gray-500 uppercase tracking-widest font-bold">Costo de Ensamblaje</span>
              <div className={`text-2xl font-mono font-bold ${canAffordAssembly ? 'text-indigo-400' : 'text-red-500'}`}>
                {assemblyCost} FD
              </div>
            </div>
            <button
              onClick={handleAssembleAndSave}
              disabled={!canAffordAssembly}
              className={`w-full py-4 font-bold rounded-xl text-lg transition-all duration-200 flex items-center justify-center gap-2 ${
                canAffordAssembly
                  ? 'bg-emerald-600 hover:bg-emerald-500 text-white shadow-[0_0_20px_rgba(16,185,129,0.4)] hover:shadow-[0_0_30px_rgba(16,185,129,0.6)] hover:-translate-y-1'
                  : 'bg-gray-800 text-gray-500 cursor-not-allowed'
              }`}
            >
              <Save size={20} />
              Ensamblar y Guardar en Garaje
            </button>
            {!canAffordAssembly && (
              <div className="flex items-center gap-2 text-red-400 text-sm mt-3">
                <AlertTriangle size={16} />
                <span>No tienes suficientes Fragmentos de Datos.</span>
              </div>
            )}
          </div>
        ) : activeTab === 'logic' ? (
          <div className="flex flex-col items-center pb-12 w-full max-w-2xl mx-auto">
            <div className="w-full bg-gray-900/50 p-6 rounded-xl border border-gray-800 mb-6">
              <h2 className="text-xl font-bold text-cyan-400 mb-4 flex items-center gap-2">
                <Cpu size={24} />
                Laboratorio Lógico
              </h2>
              <p className="text-gray-400 text-sm mb-6">
                Programa el comportamiento de tu unidad. Las habilidades especiales consumen Sobrecarga (OVR).
              </p>
              
              <div className="space-y-4">
                {logicChains.map((chain, index) => (
                  <div key={index} className="flex flex-col sm:flex-row gap-3 items-center bg-gray-800/50 p-4 rounded-lg border border-gray-700">
                    <div className="flex-1 w-full">
                      <label className="block text-xs font-bold text-gray-500 mb-1 uppercase">Trigger (Condición)</label>
                      <select 
                        value={chain.trigger}
                        onChange={(e) => {
                          const newChains = [...logicChains];
                          newChains[index].trigger = e.target.value as LogicTrigger;
                          updateLogicChains(newChains);
                        }}
                        className="w-full bg-gray-900 border border-gray-600 rounded-lg p-2 text-sm text-white focus:border-cyan-500 focus:outline-none"
                      >
                        <option value="on_projectile_incoming">Proyectil Entrante</option>
                        <option value="on_low_health">Salud Crítica</option>
                      </select>
                    </div>
                    <div className="flex-1 w-full">
                      <label className="block text-xs font-bold text-gray-500 mb-1 uppercase">Action (Acción)</label>
                      <select 
                        value={chain.action}
                        onChange={(e) => {
                          const newChains = [...logicChains];
                          newChains[index].action = e.target.value as LogicAction;
                          updateLogicChains(newChains);
                        }}
                        className="w-full bg-gray-900 border border-gray-600 rounded-lg p-2 text-sm text-white focus:border-cyan-500 focus:outline-none"
                      >
                        <option value="dodge">Esquivar</option>
                        <option value="defend">Defender</option>
                      </select>
                    </div>
                    <div className="flex-1 w-full">
                      <label className="block text-xs font-bold text-gray-500 mb-1 uppercase">Modifier (Habilidad)</label>
                      <select 
                        value={chain.modifier}
                        onChange={(e) => {
                          const newChains = [...logicChains];
                          newChains[index].modifier = e.target.value as LogicModifier;
                          updateLogicChains(newChains);
                        }}
                        className="w-full bg-gray-900 border border-gray-600 rounded-lg p-2 text-sm text-white focus:border-cyan-500 focus:outline-none"
                      >
                        <option value="none">Ninguno</option>
                        <option value="teleport">Teletransporte (Coste: 30 OVR)</option>
                        <option value="rock_shield">Piel de Roca (Coste: 40 OVR)</option>
                      </select>
                    </div>
                    <button 
                      onClick={() => {
                        const newChains = logicChains.filter((_, i) => i !== index);
                        updateLogicChains(newChains);
                      }}
                      className="mt-5 p-2 bg-red-900/50 text-red-400 rounded-lg hover:bg-red-800/50 transition-colors"
                    >
                      <Trash2 size={18} />
                    </button>
                  </div>
                ))}
              </div>
              
              <button 
                onClick={() => updateLogicChains([...logicChains, { trigger: 'on_projectile_incoming', action: 'dodge', modifier: 'none' }])}
                className="mt-4 w-full py-3 border border-dashed border-gray-600 text-gray-400 rounded-lg hover:border-cyan-500 hover:text-cyan-400 transition-colors font-bold text-sm"
              >
                + Añadir Cadena Lógica
              </button>
            </div>
          </div>
        ) : activeTab === 'combos' ? (
          <div className="max-w-4xl mx-auto mb-12 animate-in fade-in slide-in-from-bottom-4">
            <div className="bg-gray-900/40 border border-gray-800/50 p-6 sm:p-8 rounded-3xl backdrop-blur-sm">
              <div className="flex items-center justify-between mb-8">
                <div>
                  <h2 className="text-2xl font-bold flex items-center gap-3 text-amber-400">
                    <Zap size={28} />
                    Arsenal de Combos
                  </h2>
                  <p className="text-gray-400 text-sm mt-2">
                    {selectedUnit ? `Combos sintetizados para ${selectedUnit.name}` : 'Selecciona una unidad en el garaje para ver sus combos.'}
                  </p>
                </div>
              </div>

              {selectedUnit ? (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {combos.map(combo => (
                    <div key={combo.id} className="bg-gray-800/50 p-4 rounded-xl border border-gray-700 hover:border-amber-500/50 transition-colors">
                      <div className="flex justify-between items-start mb-3">
                        <div className="flex items-center gap-2">
                          <h3 className="font-bold text-amber-300">{combo.name}</h3>
                          <button onClick={() => {
                              const newCombos = combos.map(c => c.id === combo.id ? {...c, isFavorite: !c.isFavorite} : c);
                              setCombos(newCombos);
                              ComboSynthesizer.saveRegistry(selectedUnit.classId, newCombos);
                          }}>
                            <Star size={16} fill={combo.isFavorite ? '#fbbf24' : 'none'} className={combo.isFavorite ? 'text-amber-400' : 'text-gray-500'} />
                          </button>
                        </div>
                        <div className="flex items-center gap-2">
                          <span className="text-xs font-mono bg-red-900/30 text-red-300 px-2 py-1 rounded border border-red-500/20">
                            {combo.totalOvrCost} OVR
                          </span>
                          <button 
                            onClick={() => {
                                const newCombos = combos.map(c => c.id === combo.id ? {...c, isActive: !c.isActive} : c);
                                setCombos(newCombos);
                                ComboSynthesizer.saveRegistry(selectedUnit.classId, newCombos);
                            }}
                            className={`px-3 py-1 rounded-lg text-xs font-bold transition-colors ${combo.isActive ? 'bg-amber-600 text-white' : 'bg-gray-700 text-gray-400'}`}
                          >
                            {combo.isActive ? 'ON' : 'OFF'}
                          </button>
                        </div>
                      </div>
                      
                      <div className="flex flex-wrap gap-2 mb-3">
                        {combo.tags.map(t => (
                          <span key={t} className="text-[10px] font-mono bg-blue-900/30 text-blue-300 px-1.5 py-0.5 rounded border border-blue-500/20">{t}</span>
                        ))}
                      </div>

                      <div className="flex items-center gap-1 text-sm overflow-x-auto pb-2">
                        {combo.steps.map((s, i) => (
                          <React.Fragment key={i}>
                            <span className="px-2 py-1 bg-gray-900 rounded border border-gray-700 shrink-0">{s.action}</span>
                            {i < combo.steps.length - 1 && <span className="text-gray-500 shrink-0">→</span>}
                          </React.Fragment>
                        ))}
                      </div>

                      <div className="mt-3 flex justify-between text-xs text-gray-400 border-t border-gray-700 pt-2">
                        <span>Peso Aprendido: {combo.learnedWeight.toFixed(1)}</span>
                        <span>Sinergia: {combo.synergyScore.toFixed(1)}</span>
                      </div>
                    </div>
                  ))}
                  {combos.length === 0 && (
                     <div className="col-span-full text-center py-8 text-gray-500">
                        No hay combos sintetizados.
                     </div>
                  )}
                </div>
              ) : (
                <div className="text-center py-12 text-gray-500">
                   Vuelve a la pestaña Garaje y selecciona una unidad.
                </div>
              )}
            </div>
          </div>
        ) : (
          <div className="flex flex-col items-center pb-12 w-full max-w-md mx-auto">
            {activeTab === 'garage' && selectedUnit && (
              <div className="w-full mb-6 bg-gray-900/50 p-4 rounded-xl border border-gray-800">
                <h3 className="text-sm font-bold text-gray-400 mb-3 uppercase tracking-wider text-center">Modo de Juego</h3>
                <div className="grid grid-cols-1 gap-2">
                  <button
                    onClick={() => setGameMode('duel')}
                    className={`p-3 rounded-lg border text-left transition-colors ${gameMode === 'duel' ? 'bg-blue-900/40 border-blue-500 text-white' : 'bg-gray-800/40 border-gray-700 text-gray-400 hover:border-gray-500'}`}
                  >
                    <div className="font-bold">Duelo (1v1)</div>
                    <div className="text-xs opacity-70">Tú vs 1 Enemigo Adaptativo</div>
                  </button>
                  <button
                    onClick={() => setGameMode('chaos')}
                    className={`p-3 rounded-lg border text-left transition-colors ${gameMode === 'chaos' ? 'bg-orange-900/40 border-orange-500 text-white' : 'bg-gray-800/40 border-gray-700 text-gray-400 hover:border-gray-500'}`}
                  >
                    <div className="font-bold">Caos (Deathmatch FFA)</div>
                    <div className="text-xs opacity-70">Tú vs 3 Enemigos (Todos contra todos)</div>
                  </button>
                  <button
                    onClick={() => setGameMode('squad')}
                    className={`p-3 rounded-lg border text-left transition-colors ${gameMode === 'squad' ? 'bg-purple-900/40 border-purple-500 text-white' : 'bg-gray-800/40 border-gray-700 text-gray-400 hover:border-gray-500'}`}
                  >
                    <div className="font-bold">Escuadrón (3v3)</div>
                    <div className="text-xs opacity-70">Tú + 2 Clones vs 3 Enemigos</div>
                  </button>
                </div>
              </div>
            )}
            
            <button
              onClick={handleDeploy}
              className="px-10 py-4 bg-blue-600 hover:bg-blue-500 text-white font-bold rounded-xl text-lg transition-all duration-200 shadow-[0_0_20px_rgba(37,99,235,0.4)] hover:shadow-[0_0_30px_rgba(37,99,235,0.6)] hover:-translate-y-1"
            >
              Desplegar en la Arena
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
