import React, { useMemo } from 'react';
import { AdviceTip, generateAdvice } from '../utils/AdviceEngine';
import { AlertCircle, Wrench, Swords, ShieldAlert, Zap, Settings } from 'lucide-react';
import { BattleSummary } from '../types';

interface PostBattleAdviceModalProps {
  summary: BattleSummary;
  isWin: boolean;
  onGoToGarage: () => void;
  onRetry: () => void;
}

export default function PostBattleAdviceModal({ summary, isWin, onGoToGarage, onRetry }: PostBattleAdviceModalProps) {
  
  const tips = useMemo(() => generateAdvice(summary, isWin), [summary, isWin]);

  const getIconForCategory = (cat: string) => {
    switch (cat) {
      case 'pieza': return <Wrench size={16} className="text-blue-400" />;
      case 'habilidad': return <Zap size={16} className="text-purple-400" />;
      case 'tactica': return <Settings size={16} className="text-amber-400" />;
      default: return <ShieldAlert size={16} className="text-gray-400" />;
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md animate-in fade-in duration-300">
      <div className="bg-gray-900 border-2 border-red-900/50 rounded-2xl w-full max-w-lg shadow-2xl overflow-hidden flex flex-col">
        
        <div className="bg-red-900/20 p-6 flex flex-col items-center text-center border-b border-red-900/40">
          <div className="w-16 h-16 bg-red-900/50 rounded-full flex items-center justify-center mb-4 text-red-500 shadow-[0_0_20px_rgba(239,68,68,0.3)]">
            <AlertCircle size={32} />
          </div>
          <h2 className="text-2xl font-bold text-red-400 mb-2">Análisis de Derrota</h2>
          <p className="text-gray-400 text-sm">
            Nuestros sistemas telemétricos han detectado deficiencias operativas. Aquí tienes recomendaciones clave:
          </p>
        </div>

        <div className="p-6 space-y-4 max-h-[40vh] overflow-y-auto">
          {tips.length > 0 ? (
            tips.map(tip => (
              <div key={tip.id} className="bg-gray-800/60 p-4 rounded-xl border border-gray-700 flex gap-4 items-start">
                <div className="p-2 bg-gray-900 rounded-lg shrink-0">
                  {getIconForCategory(tip.category)}
                </div>
                <div>
                  <div className="text-[10px] font-bold uppercase tracking-wider text-gray-500 mb-1">
                    Consejo: {tip.category}
                  </div>
                  <p className="text-sm font-medium text-gray-200 leading-relaxed">
                    {tip.message}
                  </p>
                </div>
              </div>
            ))
          ) : (
            <div className="text-center text-sm text-gray-500 py-6 italic">
              El enemigo simplemente fue superior. Revisa tus tiempos y tácticas.
            </div>
          )}
        </div>

        <div className="p-6 border-t border-gray-800 bg-gray-950 flex gap-4">
          <button 
            onClick={onGoToGarage}
            className="flex-1 py-3 px-4 bg-gray-800 hover:bg-gray-700 text-white rounded-xl font-bold transition-all border border-gray-700 hover:border-gray-500 flex items-center justify-center gap-2"
          >
            <Wrench size={18} />
            Ir al Garaje
          </button>
          
          <button 
            onClick={onRetry}
            className="flex-1 py-3 px-4 bg-red-600 hover:bg-red-500 text-white rounded-xl font-bold transition-all shadow-[0_0_15px_rgba(220,38,38,0.3)] hover:shadow-[0_0_25px_rgba(220,38,38,0.5)] flex items-center justify-center gap-2"
          >
            <Swords size={18} />
            Reintentar
          </button>
        </div>

      </div>
    </div>
  );
}
