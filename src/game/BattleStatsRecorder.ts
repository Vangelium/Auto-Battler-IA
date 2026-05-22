import { RobotState } from '../types';

export class BattleStatsRecorder {
  static ensure(unit: RobotState) {
    if (!unit.battleStats) {
      unit.battleStats = {
        kills: 0,
        deaths: 0,
        damageDealt: 0,
        damageTaken: 0,
        abilitiesUsed: {},
      };
    }
    return unit.battleStats;
  }

  static recordAbilityUse(unit: RobotState, abilityId: string) {
    const stats = BattleStatsRecorder.ensure(unit);
    stats.abilitiesUsed = stats.abilitiesUsed || {};
    stats.abilitiesUsed[abilityId] = (stats.abilitiesUsed[abilityId] || 0) + 1;
  }

  static recordDamage(attacker: RobotState, defender: RobotState, amount: number) {
    const safeAmount = Math.max(0, amount);
    if (safeAmount <= 0) return;

    BattleStatsRecorder.ensure(attacker).damageDealt += safeAmount;
    BattleStatsRecorder.ensure(defender).damageTaken += safeAmount;

    attacker.lastDamageDealtInWindow = (attacker.lastDamageDealtInWindow || 0) + safeAmount;
    defender.lastDamageTakenInWindow = (defender.lastDamageTakenInWindow || 0) + safeAmount;
  }

  static recordKill(unit: RobotState) {
    BattleStatsRecorder.ensure(unit).kills += 1;
    unit.lastKillsInWindow = (unit.lastKillsInWindow || 0) + 1;
  }

  static recordDeath(unit: RobotState) {
    BattleStatsRecorder.ensure(unit).deaths += 1;
  }
}
