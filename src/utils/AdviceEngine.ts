import { BattleSummary } from '../types';

export interface AdviceTip {
  id: string;
  category: 'pieza' | 'tactica' | 'habilidad';
  message: string;
  suggestedPartId?: string;
}

export function generateAdvice(summary: BattleSummary, isWin: boolean): AdviceTip[] {
  const tips: AdviceTip[] = [];
  
  // Find player stats (assume id is 'player_1' or starts with 'player')
  const playerEntry = Object.entries(summary.robotStats).find(([id]) => id.startsWith('player'));
  if (!playerEntry) return tips;
  
  const [, playerStats] = playerEntry;

  const totalDamageDealt = playerStats.damageDealt || 0;
  const totalDamageReceived = playerStats.damageTaken || 0;
  
  const skillsUsedCount = Object.values(playerStats.abilitiesUsed || {}).reduce((acc, count) => acc + count, 0);

  if (totalDamageDealt < 50) {
    tips.push({
      id: 'low_dmg',
      category: 'pieza',
      message: "Tu output de daño es bajo. Prueba equipar Cañón de Plasma o Rifle Gauss.",
      suggestedPartId: "part_plasma"
    });
  }

  if (totalDamageReceived > 150) {
    tips.push({
      id: 'high_dmg_taken',
      category: 'pieza',
      message: "Recibiste mucho daño. Equípate Núcleo de Estasis (Escudo) u Orugas Pesadas (Modo Tanque).",
      suggestedPartId: "part_stasis"
    });
  }
  
  const ovrEfficiency = skillsUsedCount > 0 ? (totalDamageDealt / (skillsUsedCount * 25)) : 100;
  if (skillsUsedCount > 0 && ovrEfficiency < 1.0) {
    tips.push({
      id: 'bad_ovr',
      category: 'tactica',
      message: "Gastas Sobrecarga sin retorno. Reduce costes o usa Overclocker para optimizar CDs.",
      suggestedPartId: "part_overclocker"
    });
  }

  if (skillsUsedCount === 0) {
    tips.push({
      id: 'no_skills',
      category: 'habilidad',
      message: "No activaste habilidades innatas. Verifica que tengas OVR suficiente o activa Modo Autónomo."
    });
  }

  if (!isWin && summary.durationSeconds < 40) {
    tips.push({
      id: 'quick_death',
      category: 'tactica',
      message: "Eliminación rápida. Mejora HP con mejores Sistemas o prioriza evasión con Propulsores.",
      suggestedPartId: "part_propulsores"
    });
  }

  // Máximo 3 tips, priorizamos el de mayor impacto (es decir, los primeros evaluados que son básicos como sobrevivir)
  return tips.slice(0, 3);
}
