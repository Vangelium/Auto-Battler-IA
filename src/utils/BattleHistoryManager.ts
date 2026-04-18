import { BattleSummary } from '../types';

const STORAGE_KEY = 'auto_battler_ai_history';
const MAX_HISTORY = 10;

export class BattleHistoryManager {
  static saveBattle(summary: BattleSummary): void {
    const history = this.getHistory();
    history.unshift(summary);
    if (history.length > MAX_HISTORY) {
      history.pop();
    }
    localStorage.setItem(STORAGE_KEY, JSON.stringify(history));
  }

  static getHistory(): BattleSummary[] {
    try {
      const data = localStorage.getItem(STORAGE_KEY);
      return data ? JSON.parse(data) : [];
    } catch (e) {
      console.error('Error parsing battle history', e);
      return [];
    }
  }

  static clearHistory(): void {
    localStorage.removeItem(STORAGE_KEY);
  }
}
