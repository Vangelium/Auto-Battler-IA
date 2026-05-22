import { BattleSummary } from '../types';

const STORAGE_KEY = 'battleHistory';
const MAX_HISTORY = 50;

export class BattleHistoryManager {
  static getHistory(): BattleSummary[] {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }

  static addSummary(summary: BattleSummary): void {
    const next = [summary, ...this.getHistory()].slice(0, MAX_HISTORY);
    localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  }

  static clearHistory(): void {
    localStorage.removeItem(STORAGE_KEY);
  }
}
