import type { BattleSummary, RobotState } from '../types';

const BASE_PLAYER_UNIT_IDS = new Set(['tank', 'agile', 'stalker', 'medic', 'balanced']);
const TRANSIENT_UNIT_PREFIXES = [
  'drone_',
  'husk_',
  'split_',
  'summon_',
  'minion_',
  'role_lab_enemy_',
];

export function isLikelyPlayerUnitId(id: string): boolean {
  const normalized = id.toLowerCase();
  if (normalized.startsWith('enemy') || normalized.includes('_enemy_')) return false;
  if (TRANSIENT_UNIT_PREFIXES.some(prefix => normalized.startsWith(prefix))) return false;

  return (
    normalized.startsWith('player') ||
    normalized.startsWith('custom') ||
    BASE_PLAYER_UNIT_IDS.has(normalized)
  );
}

export function isPlayerControlledBattleUnit(unit: RobotState): boolean {
  if (unit.isSummon || unit.parentId) return false;
  if (unit.team) return unit.team === 'player';
  return isLikelyPlayerUnitId(unit.id);
}

export function getPlayerBattleUnitIds(summary: BattleSummary): string[] {
  return Object.keys(summary.robotStats).filter(isLikelyPlayerUnitId);
}
