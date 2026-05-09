import React, { useState, useEffect } from 'react';
import { BattleHistoryManager } from '../utils/BattleHistoryManager';
import { BattleSummary } from '../types';
import { generateBattleTitle, generateBattleMoments } from '../utils/NarrativeEngine';
import { ArrowLeft, Trash2, Trophy, Skull, Clock, Zap, Shield } from 'lucide-react';

interface Props {
  onBack: () => void;
}

export default function BattleHistoryPanel({ onBack }: Props) {
  const [history, setHistory] = useState<BattleSummary[]>([]);
  const [selected, setSelected] = useState<BattleSummary | null>(null);

  useEffect(() => {
    const h = BattleHistoryManager.getHistory();
    setHistory(h);
    if (h.length > 0) setSelected(h[0]);
  }, []);

  const handleClear = () => {
    if (confirm('¿Borrar todas las Crónicas de Guerra?')) {
      BattleHistoryManager.clearHistory();
      setHistory([]);
      setSelected(null);
    }
  };

  const isWin = (s: BattleSummary) => s.winningTeam === 'team_blue' || s.winningTeam === 'ffa_player';

  const formatDate = (ts: number) => new Date(ts).toLocaleDateString('es-ES', {
    month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit'
  });

  const formatDuration = (s: number) => `${Math.floor(s / 60)}m ${Math.floor(s % 60)}s`;

  return (
    <div className="w-full h-full flex flex-col bg-gray-950 text-gray-100">

      {/* HEADER */}
      <div className="flex items-center justify-between px-6 py-3 border-b border-gray-800">
        <div className="flex items-center gap-3">
          <button onClick={onBack}
            className="p-1.5 hover:bg-gray-800 rounded-lg text-gray-400 hover:text-white transition-colors">
            <ArrowLeft size={18} />
          </button>
          <div>
            <h1 className="text-2xl font-black tracking-widest uppercase bg-clip-text text-transparent bg-gradient-to-r from-amber-400 to-orange-400">
              CRÓNICAS
            </h1>
            <p className="text-xs text-gray-500 tracking-widest uppercase">Memoria Colectiva de Guerra</p>
          </div>
        </div>
        {history.length > 0 && (
          <button onClick={handleClear}
            className="flex items-center gap-1.5 px-3 py-1.5 bg-red-900/30 hover:bg-red-900/60 border border-red-500/30 text-red-400 rounded-lg text-xs font-bold transition-colors">
            <Trash2 size={13} /> Borrar todo
          </button>
        )}
      </div>

      {history.length === 0 ? (
        <div className="flex-1 flex flex-col items-center justify-center text-gray-600 gap-3">
          <div className="text-5xl">📜</div>
          <p className="text-sm">No hay crónicas registradas aún.</p>
          <p className="text-xs text-gray-700">Las batallas dejan huella. Despliega y combate.</p>
        </div>
      ) : (
        <div className="flex-1 flex min-h-0 overflow-hidden">

          {/* LEFT: Lista de batallas */}
          <div className="w-64 flex-none border-r border-gray-800 overflow-y-auto">
            {history.map((battle, idx) => {
              const win = isWin(battle);
              const title = generateBattleTitle(battle, win);
              const isActive = selected?.id === battle.id;
              return (
                <button key={battle.id} onClick={() => setSelected(battle)}
                  className={`w-full text-left px-4 py-3 border-b border-gray-800/60 transition-all ${isActive ? `border-l-2 ${win ? 'border-l-emerald-500 bg-emerald-500/5' : 'border-l-red-500 bg-red-500/5'}` : 'hover:bg-gray-800/40'}`}>
                  <div className="flex items-center gap-2 mb-1">
                    {win
                      ? <Trophy size={12} className="text-emerald-400 flex-none" />
                      : <Skull size={12} className="text-red-400 flex-none" />}
                    <span className={`text-xs font-black truncate ${win ? 'text-emerald-300' : 'text-red-300'}`}>
                      {title}
                    </span>
                  </div>
                  <div className="text-xs text-gray-600">{formatDate(battle.timestamp)}</div>
                  <div className="text-xs text-gray-600">{formatDuration(battle.durationSeconds)}</div>
                </button>
              );
            })}
          </div>

          {/* RIGHT: Detalle de la batalla seleccionada */}
          {selected && (() => {
            const win = isWin(selected);
            const title = generateBattleTitle(selected, win);
            const moments = generateBattleMoments(selected);
            const unitIds = Object.keys(selected.robotStats);
            return (
              <div className="flex-1 overflow-y-auto p-6">

                {/* Titular */}
                <div className={`mb-6 p-5 rounded-2xl border ${win ? 'bg-emerald-500/5 border-emerald-500/20' : 'bg-red-500/5 border-red-500/20'}`}>
                  <div className="flex items-center gap-3 mb-2">
                    {win ? <Trophy size={24} className="text-emerald-400" /> : <Skull size={24} className="text-red-400" />}
                    <h2 className={`text-2xl font-black tracking-tight ${win ? 'text-emerald-300' : 'text-red-300'}`}>
                      {title}
                    </h2>
                  </div>
                  <div className="flex items-center gap-4 text-sm text-gray-500">
                    <span className="flex items-center gap-1"><Clock size={13} /> {formatDuration(selected.durationSeconds)}</span>
                    <span>{formatDate(selected.timestamp)}</span>
                    <span className={`font-bold ${win ? 'text-emerald-400' : 'text-red-400'}`}>
                      {win ? '▲ VICTORIA' : '▼ DERROTA'}
                    </span>
                  </div>
                </div>

                {/* Momentos clave */}
                {moments.length > 0 && (
                  <div className="mb-6">
                    <h3 className="text-xs font-bold text-gray-500 uppercase tracking-widest mb-3 flex items-center gap-2">
                      <Zap size={12} className="text-amber-400" /> Momentos Clave
                    </h3>
                    <div className="space-y-2">
                      {moments.map((m, i) => (
                        <div key={i} className={`flex items-start gap-3 p-3 rounded-xl border ${
                          m.type === 'highlight' ? 'bg-amber-500/5 border-amber-500/20 text-amber-300' :
                          m.type === 'danger'    ? 'bg-red-500/5 border-red-500/20 text-red-300' :
                          'bg-gray-800/40 border-gray-700 text-gray-300'}`}>
                          <span className="text-lg leading-none">{m.icon}</span>
                          <span className="text-sm">{m.text}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Stats por unidad */}
                <div>
                  <h3 className="text-xs font-bold text-gray-500 uppercase tracking-widest mb-3 flex items-center gap-2">
                    <Shield size={12} className="text-blue-400" /> Registro de Unidades
                  </h3>
                  <div className="space-y-2">
                    {unitIds.map(uid => {
                      const s = selected.robotStats[uid];
                      const isPlayer = uid.startsWith('player');
                      return (
                        <div key={uid} className={`p-3 rounded-xl border ${isPlayer ? 'bg-blue-500/5 border-blue-500/20' : 'bg-gray-800/30 border-gray-700/50'}`}>
                          <div className="flex items-center justify-between mb-2">
                            <span className={`text-sm font-bold ${isPlayer ? 'text-blue-300' : 'text-gray-400'}`}>
                              {isPlayer ? '▶ ' : '◀ '}{uid}
                            </span>
                            <div className="flex gap-3 text-xs text-gray-500">
                              <span className="text-red-400 font-bold">{s.kills}K</span>
                              <span className="text-gray-500">{s.deaths}M</span>
                            </div>
                          </div>
                          <div className="grid grid-cols-2 gap-2 text-xs text-gray-600">
                            <span>DMG dado: <span className="text-orange-400 font-bold">{s.damageDealt.toFixed(0)}</span></span>
                            <span>DMG recv: <span className="text-blue-400 font-bold">{s.damageTaken.toFixed(0)}</span></span>
                          </div>
                          {Object.keys(s.abilitiesUsed ?? {}).length > 0 && (
                            <div className="mt-2 flex flex-wrap gap-1">
                              {Object.entries(s.abilitiesUsed ?? {}).map(([ab, count]) => (
                                <span key={ab} className="text-xs px-1.5 py-0.5 bg-violet-900/40 border border-violet-500/30 text-violet-300 rounded">
                                  {ab} ×{count}
                                </span>
                              ))}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            );
          })()}
        </div>
      )}
    </div>
  );
}
