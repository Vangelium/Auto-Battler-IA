import React, { useState, useEffect } from 'react';
import { BattleHistoryManager, BattleHistoryEntry } from '../utils/BattleHistoryManager';
import { PostBattleStats } from './PostBattleStats';
import { Clock, Trophy, Trash2, BarChart3, ChevronRight, AlertCircle } from 'lucide-react';

interface BattleHistoryPanelProps {
  onClose?: () => void;
}

export function BattleHistoryPanel({ onClose }: BattleHistoryPanelProps) {
  const [history, setHistory] = useState<BattleHistoryEntry[]>([]);
  const [selectedBattle, setSelectedBattle] = useState<BattleHistoryEntry | null>(null);
  const [showStats, setShowStats] = useState(false);

  useEffect(() => {
    loadHistory();
  }, []);

  const loadHistory = () => {
    setHistory(BattleHistoryManager.loadAll());
  };

  const handleDelete = (e: React.MouseEvent, battleId: string) => {
    e.stopPropagation();
    BattleHistoryManager.delete(battleId);
    loadHistory();
    if (selectedBattle?.id === battleId) {
      setSelectedBattle(null);
    }
  };

  const handleClearAll = () => {
    if (confirm('Eliminar todo el historial de batallas?')) {
      BattleHistoryManager.clear();
      loadHistory();
      setSelectedBattle(null);
    }
  };

  const handleViewStats = (entry: BattleHistoryEntry) => {
    setSelectedBattle(entry);
    setShowStats(true);
  };

  const getGameModeLabel = (mode: string) => {
    switch (mode) {
      case 'duel': return 'Duelo';
      case 'chaos': return 'Caos';
      case 'squad': return 'Escuadron';
      default: return mode;
    }
  };

  const getWinnerColor = (winner: string, playerUnit: string) => {
    if (winner === playerUnit || winner.includes('player')) {
      return 'text-emerald-400';
    }
    if (winner === 'Empate') {
      return 'text-yellow-400';
    }
    return 'text-red-400';
  };

  if (showStats && selectedBattle) {
    return (
      <PostBattleStats
        summary={selectedBattle.summary}
        onClose={() => setShowStats(false)}
      />
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-2xl font-bold text-transparent bg-clip-text bg-gradient-to-r from-cyan-400 to-blue-400">
            Historial de Batallas
          </h2>
          <p className="text-gray-400 text-sm mt-1">
            Analiza tus batallas pasadas y mejora tu estrategia
          </p>
        </div>
        {history.length > 0 && (
          <button
            onClick={handleClearAll}
            className="px-3 py-2 bg-red-900/30 hover:bg-red-900/50 text-red-400 rounded-lg text-sm font-medium transition-colors flex items-center gap-2 border border-red-500/30"
          >
            <Trash2 size={14} />
            Limpiar Todo
          </button>
        )}
      </div>

      {/* Empty State */}
      {history.length === 0 && (
        <div className="bg-gray-900/50 border border-gray-800 rounded-xl p-12 text-center">
          <AlertCircle className="mx-auto text-gray-600 mb-4" size={48} />
          <h3 className="text-xl font-bold text-gray-400 mb-2">Sin batallas registradas</h3>
          <p className="text-gray-500 text-sm max-w-md mx-auto">
            Completa una batalla para ver el analisis detallado de rendimiento, decisiones de IA y estadisticas aqui.
          </p>
        </div>
      )}

      {/* Battle List */}
      {history.length > 0 && (
        <div className="grid gap-3">
          {history.map((entry, index) => (
            <div
              key={entry.id}
              onClick={() => handleViewStats(entry)}
              className="bg-gray-900/50 border border-gray-800 hover:border-cyan-500/50 rounded-xl p-4 cursor-pointer transition-all group"
            >
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-4">
                  {/* Rank/Index */}
                  <div className="w-8 h-8 rounded-lg bg-gray-800 flex items-center justify-center text-gray-500 font-mono text-sm">
                    #{index + 1}
                  </div>

                  {/* Battle Info */}
                  <div>
                    <div className="flex items-center gap-2 mb-1">
                      <span className="font-bold text-gray-200">{entry.playerUnit}</span>
                      <span className="text-gray-600">vs</span>
                      <span className="text-xs px-2 py-0.5 rounded bg-gray-800 text-gray-400">
                        {getGameModeLabel(entry.gameMode)}
                      </span>
                    </div>
                    <div className="flex items-center gap-4 text-xs text-gray-500">
                      <span className="flex items-center gap-1">
                        <Clock size={12} />
                        {BattleHistoryManager.formatDate(entry.timestamp)}
                      </span>
                      <span>
                        Duracion: {BattleHistoryManager.formatDuration(entry.duration)}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-4">
                  {/* Winner */}
                  <div className="text-right">
                    <div className="text-xs text-gray-500 mb-0.5">Victoria</div>
                    <div className={`font-bold flex items-center gap-1 ${getWinnerColor(entry.winner, entry.playerUnit)}`}>
                      <Trophy size={14} />
                      {entry.winner}
                    </div>
                  </div>

                  {/* Actions */}
                  <div className="flex items-center gap-2">
                    <button
                      onClick={(e) => handleDelete(e, entry.id)}
                      className="p-2 rounded-lg bg-gray-800 hover:bg-red-900/30 text-gray-500 hover:text-red-400 transition-colors opacity-0 group-hover:opacity-100"
                      title="Eliminar"
                    >
                      <Trash2 size={14} />
                    </button>
                    <div className="p-2 rounded-lg bg-cyan-500/20 text-cyan-400 group-hover:bg-cyan-500/30 transition-colors">
                      <BarChart3 size={14} />
                    </div>
                    <ChevronRight className="text-gray-600 group-hover:text-cyan-400 transition-colors" size={20} />
                  </div>
                </div>
              </div>

              {/* Quick Stats Preview */}
              <div className="mt-3 pt-3 border-t border-gray-800/50 grid grid-cols-4 gap-4 text-xs">
                <div>
                  <span className="text-gray-500">Dano Total</span>
                  <div className="font-mono text-orange-400">
                    {Object.values(entry.summary.robotStats).reduce((sum, r) => sum + r.damageDealt, 0).toFixed(0)}
                  </div>
                </div>
                <div>
                  <span className="text-gray-500">Habilidades</span>
                  <div className="font-mono text-purple-400">
                    {entry.summary.decisionDistribution.abilities}
                  </div>
                </div>
                <div>
                  <span className="text-gray-500">Auto-Ataques</span>
                  <div className="font-mono text-gray-400">
                    {entry.summary.decisionDistribution.autoAttack}
                  </div>
                </div>
                <div>
                  <span className="text-gray-500">Eficiencia OVR</span>
                  <div className="font-mono text-cyan-400">
                    {entry.summary.ovrEfficiency.toFixed(2)}
                  </div>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
