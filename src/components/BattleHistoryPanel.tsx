import React, { useState, useEffect } from 'react';
import { BattleHistoryManager } from '../utils/BattleHistoryManager';
import { BattleSummary } from '../types';
import PostBattleStats from './PostBattleStats';
import { ArrowLeft, Trash2, History } from 'lucide-react';

export default function BattleHistoryPanel({ onBack }: { onBack: () => void }) {
  const [history, setHistory] = useState<BattleSummary[]>([]);
  const [selectedMatch, setSelectedMatch] = useState<BattleSummary | null>(null);

  useEffect(() => {
    setHistory(BattleHistoryManager.getHistory());
  }, []);

  const clearHistory = () => {
    BattleHistoryManager.clearHistory();
    setHistory([]);
    setSelectedMatch(null);
  };

  return (
    <div className="w-full mx-auto p-4 lg:p-8 text-gray-100 flex flex-col min-h-full">
      <div className="flex justify-between items-center mb-6 border-b border-gray-800 pb-4 shrink-0">
        <div className="flex items-center gap-3">
          <button onClick={onBack} className="p-2 bg-gray-800 hover:bg-gray-700 rounded-lg text-gray-300 transition-colors">
            <ArrowLeft size={20} />
          </button>
          <h2 className="text-2xl font-bold flex items-center gap-2 text-transparent bg-clip-text bg-gradient-to-r from-blue-400 to-emerald-400">
             <History className="text-blue-400" size={24} /> Historial de Batallas
          </h2>
        </div>
        <button onClick={clearHistory} className="flex items-center gap-2 px-3 py-2 bg-rose-900/40 hover:bg-rose-800/60 text-rose-300 rounded-lg border border-rose-800/50 transition-colors text-sm">
          <Trash2 size={16} /> Limpiar
        </button>
      </div>

      <div className="flex-1 flex gap-6 overflow-hidden">
         {/* List */}
         <div className="w-1/3 flex flex-col gap-3 overflow-y-auto max-h-full pr-2 custom-scrollbar">
           {history.length === 0 ? (
              <p className="text-gray-500 text-sm text-center italic mt-10">No hay batallas registradas.</p>
           ) : history.map((match) => (
             <button
               key={match.id}
               onClick={() => setSelectedMatch(match)}
               className={`w-full text-left p-4 rounded-xl border transition-all ${
                  selectedMatch?.id === match.id ? 'bg-blue-900/30 border-blue-500 shadow-md transform scale-[1.02]' : 'bg-gray-900/60 border-gray-800 hover:bg-gray-800 hover:border-gray-700'
               }`}
             >
               <div className="text-xs text-gray-500 mb-2">{new Date(match.timestamp).toLocaleString('es-ES')}</div>
               <div className="flex justify-between items-center">
                  <span className="font-bold text-gray-200 truncate">{match.winner}</span>
                  <span className="text-xs font-mono text-blue-400 shrink-0">{match.durationSeconds.toFixed(0)}s</span>
               </div>
             </button>
           ))}
         </div>

         {/* Detail view */}
         <div className="flex-1 overflow-y-auto pr-2 custom-scrollbar border-l border-gray-800/50 pl-6">
            {selectedMatch ? (
               <PostBattleStats summary={selectedMatch} />
            ) : (
               <div className="h-full flex items-center justify-center text-gray-600 italic">
                  Selecciona una batalla para ver los detalles.
               </div>
            )}
         </div>
      </div>
    </div>
  );
}
