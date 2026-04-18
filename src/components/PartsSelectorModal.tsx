import React from 'react';
import { PARTS_DB } from '../data/partsData';
import { X } from 'lucide-react';

interface PartsSelectorModalProps {
  isOpen: boolean;
  activeSlot: 'SISTEMA' | 'ARMA' | 'MOVIMIENTO' | null;
  currentPartId?: string;
  onSelectPart: (partId: string) => void;
  onClose: () => void;
}

export default function PartsSelectorModal({ isOpen, activeSlot, currentPartId, onSelectPart, onClose }: PartsSelectorModalProps) {
  if (!isOpen || !activeSlot) return null;

  // Filter parts by the currently active slot
  const availableParts = Object.values(PARTS_DB).filter(part => part.slot === activeSlot);

  const slotColor = activeSlot === 'SISTEMA' ? 'text-blue-400 border-blue-500' : activeSlot === 'ARMA' ? 'text-red-400 border-red-500' : 'text-yellow-400 border-yellow-500';

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-in fade-in duration-200">
      <div 
        className={`bg-gray-900 border-2 rounded-2xl w-full max-w-4xl shadow-2xl overflow-hidden flex flex-col max-h-[85vh] ${slotColor}`}
      >
        <div className="p-4 border-b border-gray-800 flex justify-between items-center bg-gray-950">
          <h2 className="text-xl font-bold flex items-center gap-2">
            Catálogo de Hardware: <span className="text-white">{activeSlot}</span>
          </h2>
          <button onClick={onClose} className="p-2 text-gray-500 hover:text-white transition-colors bg-gray-800 rounded-lg">
            <X size={20} />
          </button>
        </div>

        <div className="p-6 overflow-y-auto custom-scrollbar">
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {availableParts.map(part => {
              const isEquipped = part.id === currentPartId;
              return (
                <div 
                  key={part.id}
                  onClick={() => { onSelectPart(part.id); onClose(); }}
                  className={`relative p-4 rounded-xl border transition-all cursor-pointer group flex flex-col h-full 
                    ${isEquipped ? 'bg-gray-800 border-white shadow-[0_0_15px_rgba(255,255,255,0.2)]' : 'bg-gray-800/40 border-gray-700 hover:border-gray-500 hover:bg-gray-700'}`}
                >
                  {isEquipped && (
                     <div className="absolute top-0 right-0 bg-white text-black text-[10px] font-bold px-2 py-0.5 rounded-bl-lg rounded-tr-xl">
                       EQUIPADO
                     </div>
                  )}
                  <h3 className="font-bold text-lg text-gray-100 mb-2">{part.name}</h3>
                  
                  <div className="flex gap-2 mb-3">
                    {Object.entries(part.stats).map(([k, v]) => (
                      <span key={k} className="text-xs font-mono bg-gray-950 text-emerald-400 px-2 py-0.5 rounded border border-gray-800">
                        {k.toUpperCase()}: {v}
                      </span>
                    ))}
                  </div>

                  <div className="mt-auto border-t border-gray-700/50 pt-3">
                     <div className="flex items-center justify-between mb-1">
                        <span className="text-[10px] font-bold bg-gray-700 px-1.5 py-0.5 rounded text-white">{part.activeAbility.type}</span>
                        {part.activeAbility.ovrCost && (
                          <span className="text-[10px] font-mono text-purple-400">Coste: {part.activeAbility.ovrCost} OVR</span>
                        )}
                     </div>
                     <h4 className="text-sm font-bold text-emerald-300">{part.activeAbility.name}</h4>
                     <p className="text-xs text-gray-400 mt-1 line-clamp-2" title={part.activeAbility.effect}>
                       {part.activeAbility.effect}
                     </p>
                  </div>
                </div>
              );
            })}
            
            {availableParts.length === 0 && (
              <div className="col-span-full py-12 text-center text-gray-500">
                No hay piezas disponibles en esta categoría.
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
