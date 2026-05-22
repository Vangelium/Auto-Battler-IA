import React from 'react';
import { AdviceTip } from '../utils/AdviceEngine';
import type { NoegenesisMemoryEvent } from '../systems/noegenesis/NoegenesisTypes';

interface PostBattleAdviceModalProps {
  tips: AdviceTip[];
  noegenesisEvents?: NoegenesisMemoryEvent[];
  onReturnToGarage: () => void;
  onRetry?: () => void;
}

const CATEGORY_LABELS: Record<AdviceTip['category'], string> = {
  ability: 'Habilidades',
  parts: 'Piezas',
  survival: 'Supervivencia',
  tactics: 'Táctica',
};

export default function PostBattleAdviceModal({ tips, noegenesisEvents = [], onReturnToGarage, onRetry }: PostBattleAdviceModalProps) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm">
      <div className="w-full max-w-lg rounded-2xl border border-cyan-500/30 bg-gray-950 p-5 shadow-2xl sm:p-6">
        <h2 className="mb-2 text-xl font-black uppercase tracking-widest text-cyan-300">
          Informe Post-Batalla
        </h2>
        <p className="mb-5 text-sm text-gray-400">
          Lectura táctica generada a partir del rendimiento reciente.
        </p>

        {noegenesisEvents.length > 0 && (
          <div className="mb-4 rounded-xl border border-fuchsia-500/20 bg-fuchsia-500/5 p-4">
            <div className="mb-2 text-[10px] font-black uppercase tracking-[0.22em] text-fuchsia-300">
              NOEGENESIS
            </div>
            <div className="space-y-2">
              {noegenesisEvents.slice(0, 2).map(event => (
                <div key={event.id} className="text-sm text-gray-300">
                  <div className="font-mono text-xs text-fuchsia-200">{event.message}</div>
                  {event.detail && <div className="mt-1 whitespace-pre-line text-xs text-gray-500">{event.detail}</div>}
                </div>
              ))}
            </div>
          </div>
        )}

        <div className="mb-6 space-y-3">
          {tips.length === 0 ? (
            <div className="rounded-xl border border-gray-800 bg-gray-900/60 p-4 text-sm text-gray-400">
              No hay recomendaciones críticas para esta batalla.
            </div>
          ) : tips.map((tip) => (
            <div key={tip.id} className="rounded-xl border border-gray-800 bg-gray-900/70 p-4">
              <div className="mb-1 text-xs font-bold uppercase tracking-widest text-cyan-400">
                {CATEGORY_LABELS[tip.category]}
              </div>
              <div className="font-bold text-white">{tip.title}</div>
              <div className="mt-1 text-sm text-gray-400">{tip.body}</div>
            </div>
          ))}
        </div>

        <div className="flex gap-3">
          {onRetry && (
            <button
              onClick={onRetry}
              className="flex-1 rounded-xl border border-gray-700 bg-gray-900 px-4 py-3 text-sm font-bold uppercase tracking-widest text-gray-200 hover:bg-gray-800"
            >
              Reintentar
            </button>
          )}
          <button
            onClick={onReturnToGarage}
            className="flex-1 rounded-xl bg-cyan-500 px-4 py-3 text-sm font-black uppercase tracking-widest text-black hover:bg-cyan-400"
          >
            Volver al Vivero
          </button>
        </div>
      </div>
    </div>
  );
}
