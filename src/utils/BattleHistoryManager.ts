import { BattleSummary } from '../types';

const STORAGE_KEY = 'battleHistory';
const MAX_HISTORY_SIZE = 20; // Mantener últimas 20 batallas

export interface BattleHistoryEntry {
  id: string;
  timestamp: number;
  winner: string;
  duration: number;
  playerUnit: string;
  gameMode: string;
  summary: BattleSummary;
}

export class BattleHistoryManager {
  static save(summary: BattleSummary, playerUnit: string, gameMode: string): BattleHistoryEntry {
    const entry: BattleHistoryEntry = {
      id: summary.battleId,
      timestamp: summary.endTime,
      winner: summary.winner || 'Empate',
      duration: summary.durationMs,
      playerUnit,
      gameMode,
      summary
    };

    const history = this.loadAll();
    history.unshift(entry); // Añadir al principio
    
    // Mantener solo las últimas N batallas
    const trimmed = history.slice(0, MAX_HISTORY_SIZE);
    
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(trimmed));
    } catch (e) {
      console.error('Error saving battle history:', e);
      // Si hay error de espacio, eliminar la mitad más antigua
      const reduced = trimmed.slice(0, Math.floor(MAX_HISTORY_SIZE / 2));
      localStorage.setItem(STORAGE_KEY, JSON.stringify(reduced));
    }

    return entry;
  }

  static loadAll(): BattleHistoryEntry[] {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      return saved ? JSON.parse(saved) : [];
    } catch (e) {
      console.error('Error loading battle history:', e);
      return [];
    }
  }

  static getById(battleId: string): BattleHistoryEntry | null {
    const history = this.loadAll();
    return history.find(h => h.id === battleId) || null;
  }

  static delete(battleId: string): void {
    const history = this.loadAll().filter(h => h.id !== battleId);
    localStorage.setItem(STORAGE_KEY, JSON.stringify(history));
  }

  static clear(): void {
    localStorage.removeItem(STORAGE_KEY);
  }

  static formatDuration(ms: number): string {
    const seconds = Math.floor(ms / 1000);
    const minutes = Math.floor(seconds / 60);
    const remainingSeconds = seconds % 60;
    return `${minutes}:${remainingSeconds.toString().padStart(2, '0')}`;
  }

  static formatDate(timestamp: number): string {
    return new Date(timestamp).toLocaleDateString('es-ES', {
      day: '2-digit',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit'
    });
  }
}
