import React from 'react';
import { PARTS_DB } from '../data/partsData';
import { Cpu, Crosshair, Wrench, AlertCircle } from 'lucide-react';

interface ActiveConfigPanelProps {
  robotName: string;
  tempParts: { system?: string; weapon?: string; movement?: string } | null;
  onSlotClick: (slot: 'SISTEMA' | 'ARMA' | 'MOVIMIENTO') => void;
}

export default function ActiveConfigPanel({ robotName, tempParts, onSlotClick }: ActiveConfigPanelProps) {
  if (!tempParts) {
    return (
      <div className="flex-1 flex flex-col items-center justify-center border-2 border-dashed border-gray-700 rounded-2xl p-8 bg-gray-900/30">
        <AlertCircle size={48} className="text-gray-600 mb-4" />
        <h3 className="text-xl font-bold text-gray-500">Ningún Robot Seleccionado</h3>
        <p className="text-sm text-gray-600 text-center mt-2 max-w-sm">
          Selecciona un robot del carrusel superior para ver y editar su configuración física.
        </p>
      </div>
    );
  }

  const renderPartCard = (slot: 'SISTEMA' | 'ARMA' | 'MOVIMIENTO', partId?: string) => {
    const part = partId ? PARTS_DB[partId] : null;
    const Icon = slot === 'SISTEMA' ? Cpu : slot === 'ARMA' ? Crosshair : Wrench;
    const borderColor = slot === 'SISTEMA' ? 'border-blue-500/50' : slot === 'ARMA' ? 'border-red-500/50' : 'border-yellow-500/50';
    const bgColor = slot === 'SISTEMA' ? 'bg-blue-900/20' : slot === 'ARMA' ? 'bg-red-900/20' : 'bg-yellow-900/20';
    const textColor = slot === 'SISTEMA' ? 'text-blue-400' : slot === 'ARMA' ? 'text-red-400' : 'text-yellow-400';

    return (
      <div 
        onClick={() => onSlotClick(slot)}
        className={`relative p-5 rounded-xl border-2 ${borderColor} ${bgColor} hover:brightness-125 transition-all cursor-pointer group flex flex-col h-full`}
      >
        <div className="flex items-center justify-between mb-3 border-b border-gray-700/50 pb-2">
          <div className="flex items-center gap-2">
            <Icon size={20} className={textColor} />
            <span className={`text-xs font-bold uppercase tracking-wider ${textColor}`}>{slot}</span>
          </div>
          {!part && <span className="text-xs bg-red-900/80 text-red-300 px-2 py-0.5 rounded-full font-bold">VACÍO</span>}
        </div>
        
        {part ? (
          <div className="flex-1 flex flex-col">
            <h4 className="font-bold text-white text-lg leading-tight mb-2">{part.name}</h4>
            <div className="mt-auto">
               <div className="text-xs bg-gray-950 px-2 py-1 rounded inline-block text-gray-300 border border-gray-800 mb-1">
                 Hab: <span className="text-emerald-400 font-bold">{part.activeAbility.name}</span>
               </div>
               <div className="flex gap-2 mt-1">
                 {Object.entries(part.stats).map(([k, v]) => (
                    <span key={k} className="text-[10px] uppercase font-mono text-gray-400">
                      {k}: <span className="text-white">{v}</span>
                    </span>
                 ))}
               </div>
            </div>
          </div>
        ) : (
          <div className="flex-1 flex items-center justify-center text-gray-500 py-6">
            Clic para equipar
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="flex-1 flex flex-col">
      <div className="mb-6 flex justify-between items-end border-b border-gray-800 pb-4">
        <div>
          <h2 className="text-sm font-bold text-gray-500 uppercase tracking-widest pl-1 mb-1">Entorno de Ensamblaje</h2>
          <h3 className="text-3xl font-bold text-white flex items-center gap-3">
             <span className="text-emerald-400">Editando:</span> {robotName}
          </h3>
        </div>
      </div>
      
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6 flex-1 min-h-[250px]">
        {renderPartCard('MOVIMIENTO', tempParts.movement)}
        {renderPartCard('ARMA', tempParts.weapon)}
        {renderPartCard('SISTEMA', tempParts.system)}
      </div>
      <p className="text-center text-sm text-gray-500 mt-6 animate-pulse">Haz clic en una ranura para cambiar la pieza equipada.</p>
    </div>
  );
}
