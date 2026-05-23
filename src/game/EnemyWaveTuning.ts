export interface CompactWaveTuning {
  enemyCount: number;
  spawnInterval: number;
  spawnBatchSize: number;
  threatMultiplier: number;
  damageMultiplier: number;
  cooldownMultiplier: number;
  speedMultiplier: number;
}

interface ScaleEnemyArgs {
  baseHp: number;
  baseSpeed: number;
  baseDamage: number;
  baseCooldown: number;
  tuning: Pick<CompactWaveTuning, 'threatMultiplier' | 'damageMultiplier' | 'cooldownMultiplier' | 'speedMultiplier'>;
}

function clamp(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.max(min, Math.min(max, value));
}

export function buildCompactWaveTuning(wave: number, downtimeS = 0): CompactWaveTuning {
  const safeWave = Math.max(1, Math.floor(wave));
  const isBossWave = safeWave % 5 === 0;
  if (isBossWave) {
    return {
      enemyCount: 1,
      spawnInterval: 1.1,
      spawnBatchSize: 1,
      threatMultiplier: 2.5 + safeWave * 0.05,
      damageMultiplier: 1.35 + safeWave * 0.018,
      cooldownMultiplier: 0.92,
      speedMultiplier: 1,
    };
  }

  const downtimePressure = clamp(downtimeS / 180, 0, 1);
  const compactCount = Math.floor(5 + Math.pow(safeWave - 1, 0.92) * 1.12 + downtimePressure * 4);
  const enemyCount = clamp(compactCount, 5, downtimePressure > 0.5 ? 30 : 26);
  const oldPressureApprox = 8 * Math.pow(1.13, safeWave - 1);
  const removedBodyPressure = clamp(oldPressureApprox / Math.max(1, enemyCount), 1.05, 4.1);
  const threatMultiplier = clamp(1.05 + (removedBodyPressure - 1) * 0.42 + safeWave * 0.022, 1.12, 3.0);

  return {
    enemyCount,
    spawnInterval: clamp(1.45 - safeWave * 0.025, 0.55, 1.45),
    spawnBatchSize: safeWave >= 16 ? 3 : 2,
    threatMultiplier,
    damageMultiplier: clamp(1.02 + (removedBodyPressure - 1) * 0.18 + safeWave * 0.012, 1.08, 2.05),
    cooldownMultiplier: clamp(1 - safeWave * 0.006, 0.7, 0.96),
    speedMultiplier: clamp(1 + safeWave * 0.003, 1, 1.1),
  };
}

export function scaleEnemyForCompactWave({
  baseHp,
  baseSpeed,
  baseDamage,
  baseCooldown,
  tuning,
}: ScaleEnemyArgs) {
  return {
    hp: baseHp * tuning.threatMultiplier,
    speed: baseSpeed * tuning.speedMultiplier,
    damage: baseDamage * tuning.damageMultiplier,
    cooldown: clamp(baseCooldown * tuning.cooldownMultiplier, 42, baseCooldown),
  };
}
