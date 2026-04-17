import React, { useState } from 'react';
import { RobotConfig } from '../types';
import { ArrowLeft, Save, Sliders, Cpu, AlertTriangle, Plus } from 'lucide-react';

interface WorkshopProps {
  baseConfig: RobotConfig;
  dataShards: number;
  onSave: (newConfig: RobotConfig, cost: number) => void;
  onCancel: () => void;
}

export default function Workshop({ baseConfig, dataShards, onSave, onCancel }: WorkshopProps) {
  const [name, setName] = useState(`${baseConfig.name} Mk II`);
  const [addedHealth, setAddedHealth] = useState(0);
  const [addedSpeed, setAddedSpeed] = useState(0);
  const [addedDamage, setAddedDamage] = useState(0);

  // Cost calculation: 
  // 1 Health = 2 Shards
  // 0.1 Speed = 20 Shards
  // 1 Damage = 10 Shards
  const cost = (addedHealth * 2) + (Math.round(addedSpeed * 10) * 20) + (addedDamage * 10);

  const canAfford = dataShards >= cost;

  const handleSave = () => {
    if (!canAfford) return;
    
    const newConfig: RobotConfig = {
      ...baseConfig,
      id: `custom_${Date.now()}`,
      classId: `custom_${Date.now()}`, // New class ID so it gets its own brain
      name,
      health: baseConfig.health + addedHealth,
      speed: baseConfig.speed + addedSpeed,
      damage: baseConfig.damage + addedDamage,
      color: '#a855f7', // Purple for custom blueprints
      cost: cost,
    };
    
    onSave(newConfig, cost);
  };

  const StatButton = ({ onClick, label }: { onClick: () => void, label: string }) => (
    <button 
      onClick={onClick}
      className="bg-gray-800 hover:bg-gray-700 text-white px-3 py-1.5 rounded-lg text-xs font-bold border border-gray-700 transition-colors flex items-center gap-1"
    >
      <Plus size={12} /> {label}
    </button>
  );

  return (
    <div className="min-h-screen bg-[#0a0a0a] text-gray-100 flex flex-col items-center justify-center p-4 sm:p-8 font-sans relative overflow-hidden">
      <div className="absolute inset-0 z-0 opacity-20" style={{
        backgroundImage: 'linear-gradient(#171717 1px, transparent 1px), linear-gradient(90deg, #171717 1px, transparent 1px)',
        backgroundSize: '50px 50px'
      }}></div>

      <div className="max-w-2xl w-full z-10 bg-gray-900/80 backdrop-blur-xl border border-indigo-500/30 rounded-3xl p-6 sm:p-10 shadow-2xl">
        <div className="flex items-center justify-between mb-8">
          <button 
            onClick={onCancel}
            className="flex items-center gap-2 text-gray-400 hover:text-white transition-colors"
          >
            <ArrowLeft size={20} />
            Volver
          </button>
          <div className="flex items-center gap-2 bg-indigo-950/50 px-4 py-2 rounded-full border border-indigo-500/30">
            <Cpu size={18} className="text-indigo-400" />
            <span className="font-mono font-bold text-indigo-300">{dataShards} Fragmentos</span>
          </div>
        </div>

        <div className="text-center mb-10">
          <h1 className="text-3xl sm:text-4xl font-bold tracking-tight mb-2 text-transparent bg-clip-text bg-gradient-to-r from-purple-400 to-indigo-400 flex items-center justify-center gap-3">
            <Sliders size={32} className="text-purple-400" />
            Taller de Calibración
          </h1>
          <p className="text-gray-400">Mejora los parámetros del chasis base. Las mejoras son permanentes y aditivas.</p>
        </div>

        <div className="space-y-8">
          <div>
            <label className="block text-sm font-bold text-gray-400 uppercase tracking-widest mb-2">Nombre del Plano</label>
            <input 
              type="text" 
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full bg-gray-950 border border-gray-800 rounded-xl px-4 py-3 text-white focus:outline-none focus:border-purple-500 transition-colors"
            />
          </div>

          <div className="space-y-6 bg-gray-950/50 p-6 rounded-2xl border border-gray-800/50">
            {/* Health */}
            <div>
              <div className="flex justify-between items-center mb-3">
                <label className="text-sm font-bold text-gray-300">Salud (Integridad)</label>
                <div className="flex items-center gap-2">
                  <span className="text-gray-500 text-xs">Base: {baseConfig.health}</span>
                  <span className="font-mono text-blue-400 text-lg font-bold">{baseConfig.health + addedHealth}</span>
                </div>
              </div>
              <div className="flex gap-2">
                <StatButton onClick={() => setAddedHealth(p => p + 1)} label="1" />
                <StatButton onClick={() => setAddedHealth(p => p + 5)} label="5" />
                <StatButton onClick={() => setAddedHealth(p => p + 10)} label="10" />
              </div>
            </div>

            {/* Speed */}
            <div className="pt-4 border-t border-gray-800/50">
              <div className="flex justify-between items-center mb-3">
                <label className="text-sm font-bold text-gray-300">Velocidad (Motor)</label>
                <div className="flex items-center gap-2">
                  <span className="text-gray-500 text-xs">Base: {baseConfig.speed.toFixed(1)}</span>
                  <span className="font-mono text-yellow-400 text-lg font-bold">{(baseConfig.speed + addedSpeed).toFixed(1)}</span>
                </div>
              </div>
              <div className="flex gap-2">
                <StatButton onClick={() => setAddedSpeed(p => p + 0.1)} label="0.1" />
                <StatButton onClick={() => setAddedSpeed(p => p + 0.5)} label="0.5" />
                <StatButton onClick={() => setAddedSpeed(p => p + 1.0)} label="1.0" />
              </div>
            </div>

            {/* Damage */}
            <div className="pt-4 border-t border-gray-800/50">
              <div className="flex justify-between items-center mb-3">
                <label className="text-sm font-bold text-gray-300">Daño (Cañón)</label>
                <div className="flex items-center gap-2">
                  <span className="text-gray-500 text-xs">Base: {baseConfig.damage}</span>
                  <span className="font-mono text-red-400 text-lg font-bold">{baseConfig.damage + addedDamage}</span>
                </div>
              </div>
              <div className="flex gap-2">
                <StatButton onClick={() => setAddedDamage(p => p + 1)} label="1" />
                <StatButton onClick={() => setAddedDamage(p => p + 5)} label="5" />
                <StatButton onClick={() => setAddedDamage(p => p + 10)} label="10" />
              </div>
            </div>
          </div>

          <div className="pt-6 border-t border-gray-800/50 flex flex-col sm:flex-row items-center justify-between gap-4">
            <div className="flex flex-col">
              <span className="text-xs text-gray-500 uppercase tracking-widest font-bold">Costo de Mejoras</span>
              <span className={`text-2xl font-mono font-bold ${canAfford ? 'text-indigo-400' : 'text-red-500'}`}>
                {cost} FD
              </span>
            </div>
            
            <button
              onClick={handleSave}
              disabled={!canAfford || cost === 0}
              className={`w-full sm:w-auto px-8 py-4 rounded-xl font-bold flex items-center justify-center gap-2 transition-all ${
                canAfford && cost > 0
                  ? 'bg-purple-600 hover:bg-purple-500 text-white shadow-[0_0_20px_rgba(168,85,247,0.4)]' 
                  : 'bg-gray-800 text-gray-500 cursor-not-allowed'
              }`}
            >
              <Save size={20} />
              Guardar Plano
            </button>
          </div>
          
          {!canAfford && (
            <div className="flex items-center gap-2 text-red-400 text-sm justify-center">
              <AlertTriangle size={16} />
              <span>No tienes suficientes Fragmentos de Datos.</span>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
