import React, { useState } from 'react';
import { RobotConfig, RobotState, StatBreakdown, SyntheticOrgan } from '../types';
import { ArrowLeft, Save, Sliders, Cpu, AlertTriangle, Plus, RefreshCw, Activity, BrainCircuit, Microscope, Info, TrendingUp, TrendingDown, Trash2 } from 'lucide-react';
import { getDamageBreakdown, getSpeedBreakdown, getHealthBreakdown } from '../utils/robotStats';
import { SYNTHETIC_ORGANS } from '../constants';

interface WorkshopProps {
  baseConfig: RobotConfig;
  liveInstance?: RobotState;
  dataShards: number;
  onSave: (newConfig: RobotConfig & { organs: SyntheticOrgan[] }, cost: number) => void;
  onCancel: () => void;
  isRespawning?: boolean;
  prestige?: { count: number, bonusSlots: number };
}

const TelemetryValue = ({ breakdown, label }: { breakdown: StatBreakdown, label: string }) => (
  <div className="bg-gray-900/50 p-3 rounded-xl border border-gray-800">
    <div className="flex justify-between items-center mb-1">
      <span className="text-[10px] text-gray-500 uppercase font-black tracking-wider">{label}</span>
      <span className="text-xs font-mono font-bold text-white">{breakdown.total.toFixed(1)}</span>
    </div>
    <div className="space-y-0.5 max-h-12 overflow-y-auto custom-scrollbar">
       {breakdown.factors.filter(f => f.type !== 'base').map((f, i) => (
         <div key={i} className="flex justify-between text-[8px] font-mono">
           <span className="text-gray-600 truncate mr-2">{f.name}</span>
           <span className={f.type === 'bonus' ? 'text-green-500' : 'text-red-500'}>
             {f.value > 0 ? '+' : ''}{f.value.toFixed(1)}
           </span>
         </div>
       ))}
    </div>
  </div>
);

export default function Workshop({ baseConfig, liveInstance, dataShards, onSave, onCancel, isRespawning, prestige }: WorkshopProps) {
  const [addedHealth, setAddedHealth] = useState(0);
  const [addedSpeed, setAddedSpeed] = useState(0);
  const [addedDamage, setAddedDamage] = useState(0);
  
  const [targetAgg, setTargetAgg] = useState(baseConfig.aggressiveness || 0.5);
  const [targetEva, setTargetEva] = useState(baseConfig.evasion || 0.5);
  const [organs, setOrgans] = useState<SyntheticOrgan[]>(liveInstance?.organs || []);

  // Sync state when switching units
  React.useEffect(() => {
    setAddedHealth(0);
    setAddedSpeed(0);
    setAddedDamage(0);
    setTargetAgg(baseConfig.aggressiveness || 0.5);
    setTargetEva(baseConfig.evasion || 0.5);
    setOrgans(liveInstance?.organs || []);
  }, [baseConfig, liveInstance]);

  const organBonuses = organs.reduce((acc, o) => {
    if (o.bonusStats) {
        Object.entries(o.bonusStats).forEach(([key, val]) => {
            acc[key] = (acc[key] || 0) + (val as number);
        });
    }
    return acc;
  }, {} as any);

  const cost = (addedHealth * 2) + (Math.round(addedSpeed * 10) * 20) + (addedDamage * 10) + 
      (Math.abs(targetAgg - (baseConfig.aggressiveness || 0.5)) * 100) +
      (Math.abs(targetEva - (baseConfig.evasion || 0.5)) * 100) +
      (organs.length * 50); // Organ cost
      
  const canAfford = dataShards >= cost;

  // Temporary synthetic state for calculating "What-if" effective stats
  const syntheticState: RobotState = liveInstance ? {
    ...liveInstance,
    health: baseConfig.health + addedHealth + (organBonuses.health || 0),
    speed: baseConfig.speed + addedSpeed + (organBonuses.speed || 0),
    damage: baseConfig.damage + addedDamage + (organBonuses.damage || 0),
    organs,
  } : {
    ...baseConfig,
    health: baseConfig.health + addedHealth + (organBonuses.health || 0),
    speed: baseConfig.speed + addedSpeed + (organBonuses.speed || 0),
    damage: baseConfig.damage + addedDamage + (organBonuses.damage || 0),
    x: 0, y: 0, angle: 0, currentHealth: baseConfig.health + addedHealth + (organBonuses.health || 0), currentCooldown: (baseConfig.cooldown || 0) + (organBonuses.cooldown || 0), state: 'ACTIVE',
    organs, 
    energy: 100 + (organBonuses.maxEnergy || 0), maxEnergy: 100 + (organBonuses.maxEnergy || 0), resonanceLevel: 1, recentActions: [], currentActionWindow: 0,
    lastKillsInWindow: 0, lastDamageDealtInWindow: 0, lastDamageTakenInWindow: 0, lastKnockbackDealtInWindow: 0
  } as RobotState;

  const dmgBreakdown = getDamageBreakdown(syntheticState);
  const spdBreakdown = getSpeedBreakdown(syntheticState);
  const hpBreakdown = getHealthBreakdown(syntheticState);

  const handleSave = () => {
    if (!canAfford) return;
    
    const newConfig: RobotConfig & { organs: SyntheticOrgan[] } = {
      ...baseConfig,
      health: baseConfig.health + addedHealth + (organBonuses.health || 0),
      speed: baseConfig.speed + addedSpeed + (organBonuses.speed || 0),
      damage: baseConfig.damage + addedDamage + (organBonuses.damage || 0),
      aggressiveness: targetAgg,
      evasion: targetEva,
      color: '#a855f7', 
      cost: cost,
      organs,
    };
    
    onSave(newConfig, cost);
  };

  const StatButton = ({ onClick, label }: { onClick: () => void, label: string }) => (
    <button 
      onClick={onClick}
      className="bg-gray-800 hover:bg-gray-700 hover:border-indigo-500 text-gray-200 px-3 py-1.5 rounded-lg text-[10px] font-bold border border-gray-700 transition-all flex items-center justify-center gap-1 active:scale-95"
    >
      <Plus size={10} /> {label}
    </button>
  );

  return (
    <div className="min-h-screen bg-[#0a0a0a] text-gray-100 flex flex-col items-center justify-center p-4 sm:p-8 font-sans relative overflow-hidden">
      <div className="absolute inset-0 z-0 opacity-20" style={{
        backgroundImage: 'linear-gradient(#171717 1px, transparent 1px), linear-gradient(90deg, #171717 1px, transparent 1px)',
        backgroundSize: '50px 50px'
      }}></div>

      <div className="max-w-4xl w-[95vw] h-[90vh] z-10 bg-gray-950/90 backdrop-blur-xl border border-indigo-500/30 rounded-3xl p-6 shadow-2xl flex flex-col">
        <div className="flex items-center justify-between mb-4 pb-4 border-b border-white/10">
          <button onClick={onCancel} className="flex items-center gap-2 text-gray-400 hover:text-white bg-gray-900 px-5 py-3 rounded-2xl text-sm font-bold">
            <ArrowLeft size={20} /> Salir
          </button>
          
          <div className="flex items-center gap-3 bg-indigo-950/50 px-6 py-3 rounded-2xl border border-indigo-500/30">
            <Cpu size={24} className="text-indigo-400" />
            <span className="font-mono font-bold text-indigo-200 text-lg tracking-wider">{dataShards}</span>
          </div>
        </div>

        {/* Main Content: Split into two big areas */}
        <div className="flex-1 grid grid-cols-1 md:grid-cols-2 gap-6 overflow-hidden">
          
          {/* Anatomy Panel */}
          <div className="bg-gray-900 rounded-3xl p-6 border border-white/5 flex flex-col">
            <h2 className="text-xl font-black text-emerald-400 mb-4 flex items-center gap-3">
              <Microscope size={24} /> Anatomía
            </h2>
            
            <div className="flex-1 overflow-y-auto pr-2 space-y-4">
              <div className="grid grid-cols-2 gap-3 mb-4">
                {[
                  {label: 'Blindaje', val: addedHealth, setter: setAddedHealth, delta: 1},
                  {label: 'Motriz', val: addedSpeed, setter: setAddedSpeed, delta: 0.1},
                  {label: 'Ofensiva', val: addedDamage, setter: setAddedDamage, delta: 1}
                ].map(s => (
                  <button 
                      key={s.label}
                      onClick={() => s.setter(p => parseFloat((p + s.delta).toFixed(1)))}
                      className="bg-black/40 p-4 rounded-2xl border border-white/5 text-left hover:bg-gray-800 transition"
                  >
                      <div className="text-[10px] text-gray-500 font-bold uppercase">{s.label}</div>
                      <div className="text-xl font-black text-white">+ {s.delta}</div>
                  </button>
                ))}
              </div>
              
              <div className="grid grid-cols-1 gap-3">
                {SYNTHETIC_ORGANS.map(o => {
                  const isInstalled = organs.some(i => i.id === o.id);
                  return (
                    <button 
                      key={o.id}
                      onClick={() => {
                        if (isInstalled) setOrgans(organs.filter(i => i.id !== o.id));
                        else if (organs.length < 4) setOrgans([...organs, o]);
                      }}
                      className={`p-4 rounded-2xl border flex items-center gap-4 ${isInstalled ? 'bg-emerald-900/40 border-emerald-500' : 'bg-gray-800 border-white/10'}`}
                    >
                      <div className={`w-12 h-12 rounded-xl flex items-center justify-center text-xl flex-shrink-0 ${isInstalled ? 'bg-emerald-500/20 text-emerald-400' : 'bg-gray-900 text-gray-500'}`}>
                        {o.type[0]}
                      </div>
                      <div className="flex-1 text-left">
                        <div className="font-bold text-white">{o.name}</div>
                        <div className="text-xs text-gray-400">{o.description}</div>
                      </div>
                      {isInstalled ? <Trash2 size={24} className="text-emerald-400" /> : <Plus size={24} className="text-gray-500" />}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Behavior Panel */}
          <div className="bg-gray-900 rounded-3xl p-6 border border-white/5 flex flex-col gap-6">
            <h2 className="text-xl font-black text-purple-400 flex items-center gap-3">
              <BrainCircuit size={24} /> Comportamiento
            </h2>
            
            <div className="space-y-6 flex-1">
              {/* Sliders with BIG controls */}
              {[
                {label: 'Agresividad (⚔️)', val: targetAgg, setter: setTargetAgg, color: 'accent-orange-500'},
                {label: 'Evasión (🛡️)', val: targetEva, setter: setTargetEva, color: 'accent-teal-500'}
              ].map(slider => (
                <div key={slider.label} className="space-y-3">
                  <div className="flex justify-between font-bold text-lg">{slider.label} <span className="font-mono text-white/50">{slider.val.toFixed(1)}</span></div>
                  <input type="range" min="0" max="2" step="0.1" value={slider.val} onChange={(e) => slider.setter(parseFloat(e.target.value))} className={`w-full h-4 bg-gray-950 rounded-full appearance-none cursor-pointer ${slider.color}`} />
                </div>
              ))}
            </div>

            <button
              onClick={handleSave}
              disabled={!canAfford || cost === 0}
              className={`w-full py-6 rounded-2xl font-black text-xl tracking-widest uppercase transition-all shadow-lg ${
                canAfford && cost > 0
                  ? 'bg-indigo-600 hover:bg-indigo-500 text-white'
                  : 'bg-gray-800 text-gray-600 cursor-not-allowed'
              }`}
            >
              {canAfford ? `Estabilizar (Costo: ${cost} FD)` : 'Fondos Insuficientes'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
