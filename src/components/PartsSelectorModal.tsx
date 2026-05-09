import React from 'react';
import { X, Shield, Crosshair, Zap, Cpu } from 'lucide-react';
import { SHOP_CATALOG } from '../constants';
import { PARTS_DB } from '../data/partsData';

interface PartsSelectorModalProps {
  isOpen: boolean;
  activeSlot: 'SISTEMA' | 'ARMA' | 'MOVIMIENTO' | null;
  currentPartId?: string;
  onSelectPart: (partId: string) => void;
  onClose: () => void;
}

export default function PartsSelectorModal({
  isOpen,
  activeSlot,
  currentPartId,
  onSelectPart,
  onClose
}: PartsSelectorModalProps) {
  if (!isOpen || !activeSlot) return null;

  const getSlotIcon = () => {
    switch (activeSlot) {
      case 'SISTEMA': return <Cpu className="text-purple-400" size={24} />;
      case 'ARMA': return <Crosshair className="text-red-400" size={24} />;
      case 'MOVIMIENTO': return <Zap className="text-blue-400" size={24} />;
      default: return null;
    }
  };

  const getAvailableParts = () => {
    switch (activeSlot) {
      case 'SISTEMA': return SHOP_CATALOG.protections; // Using protections as systems in this context
      case 'ARMA': return SHOP_CATALOG.weapons;
      case 'MOVIMIENTO': return SHOP_CATALOG.movements;
      default: return [];
    }
  };

  const parts = getAvailableParts();

  return (
    <div className="fixed inset-0 z-[200] flex items-center justify-center p-4 bg-black/80 backdrop-blur-md">
      <div className="bg-gray-900 border border-gray-700 w-full max-w-2xl rounded-3xl overflow-hidden shadow-2xl flex flex-col max-h-[80vh]">
        {/* Header */}
        <div className="p-6 border-b border-gray-800 flex items-center justify-between bg-gray-900/50">
          <div className="flex items-center gap-4">
            <div className="p-3 bg-gray-800 rounded-2xl border border-gray-700">
              {getSlotIcon()}
            </div>
            <div>
              <h2 className="text-xl font-bold text-white uppercase tracking-tight">Seleccionar {activeSlot}</h2>
              <p className="text-xs text-gray-500 font-mono">MODULO DE COMPONENTES BIOSINTETICOS</p>
            </div>
          </div>
          <button 
            onClick={onClose}
            className="p-2 bg-gray-800 hover:bg-gray-700 text-gray-400 hover:text-white rounded-full transition-all"
          >
            <X size={20} />
          </button>
        </div>

        {/* Content */}
        <div className="flex-1 overflow-y-auto p-6 grid grid-cols-1 sm:grid-cols-2 gap-4 custom-scrollbar">
          {parts.map((part) => {
            const isSelected = part.id === currentPartId;
            const fullPart = PARTS_DB[part.id];
            
            return (
              <button
                key={part.id}
                onClick={() => onSelectPart(part.id)}
                className={`flex flex-col p-4 rounded-2xl border transition-all text-left group relative overflow-hidden ${
                  isSelected 
                    ? 'bg-blue-600/20 border-blue-500 shadow-[0_0_20px_rgba(59,130,246,0.2)]' 
                    : 'bg-gray-800/40 border-gray-700 hover:border-gray-500 hover:bg-gray-800'
                }`}
              >
                {isSelected && (
                  <div className="absolute top-0 right-0 p-2 text-blue-400">
                    <Shield size={16} />
                  </div>
                )}
                
                <div className="flex items-center gap-3 mb-3">
                  <div 
                    className="w-10 h-10 rounded-xl flex items-center justify-center text-white"
                    style={{ backgroundColor: (part as any).color || '#4B5563' }}
                  >
                    {activeSlot[0]}
                  </div>
                  <div>
                    <div className="text-sm font-bold text-white group-hover:text-blue-300 transition-colors">{part.name}</div>
                    <div className="text-[10px] text-gray-500 font-mono uppercase">REF: {part.id.slice(0, 8)}</div>
                  </div>
                </div>

                <div className="mt-auto flex flex-wrap gap-2">
                   {fullPart?.health && (
                     <div className="px-2 py-1 bg-gray-950/50 rounded-lg text-[9px] font-mono text-emerald-400 border border-emerald-500/20">
                       HP +{fullPart.health}
                     </div>
                   )}
                   {fullPart?.damage && (
                     <div className="px-2 py-1 bg-gray-950/50 rounded-lg text-[9px] font-mono text-red-400 border border-red-500/20">
                       DMG +{fullPart.damage}
                     </div>
                   )}
                   {fullPart?.speed && (
                     <div className="px-2 py-1 bg-gray-950/50 rounded-lg text-[9px] font-mono text-blue-400 border border-blue-500/20">
                       SPD +{fullPart.speed}
                     </div>
                   )}
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
