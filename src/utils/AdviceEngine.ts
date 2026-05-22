import { BattleSummary } from '../types';
import { isLikelyPlayerUnitId } from './battleSummaryFilters';

export interface AdviceTip {
  id: string;
  title: string;
  body: string;
  category: 'parts' | 'tactics' | 'ability' | 'survival';
}

export function generateAdvice(summary: BattleSummary): AdviceTip[] {
  const playerIds = new Set(
    Object.keys(summary.robotStats).filter(isLikelyPlayerUnitId),
  );

  const playerStats = Object.entries(summary.robotStats)
    .filter(([id]) => playerIds.has(id))
    .map(([, stats]) => stats);

  const totals = playerStats.reduce(
    (acc, stats) => {
      acc.damageDealt += stats.damageDealt || 0;
      acc.damageTaken += stats.damageTaken || 0;
      acc.abilitiesUsed += Object.values(stats.abilitiesUsed || {}).reduce((sum, count) => sum + count, 0);
      return acc;
    },
    { damageDealt: 0, damageTaken: 0, abilitiesUsed: 0 },
  );

  const combatEvents = summary.combatEvents ?? [];
  const isPlayerEvent = (sourceId?: string) => (
    !sourceId || playerIds.has(sourceId) || isLikelyPlayerUnitId(sourceId)
  );
  const abilityEvents = combatEvents.filter(
    event => event.type === 'ability_used' && isPlayerEvent(event.sourceId),
  );
  const synergyEvents = combatEvents.filter(
    event => event.type === 'synergy_triggered' && isPlayerEvent(event.sourceId),
  );
  const distinctAbilityIds = new Set([
    ...abilityEvents.map(event => event.abilityId).filter(Boolean),
    ...playerStats.flatMap(stats => Object.keys(stats.abilitiesUsed || {})),
  ]);
  const recordedAbilityUses = Math.max(totals.abilitiesUsed, abilityEvents.length);
  const tips: AdviceTip[] = [];

  if (recordedAbilityUses >= 2 && distinctAbilityIds.size >= 2 && synergyEvents.length === 0) {
    tips.push({
      id: 'no-synergy-chain',
      title: 'Habilidades sin encadenar',
      body: 'Hubo activaciones, pero ninguna ventana de sinergia se completó. Prueba control + ráfaga, sigilo + movilidad o defensa + EMP en secuencia corta.',
      category: 'ability',
    });
  }

  if (recordedAbilityUses >= 3 && distinctAbilityIds.size <= 1 && synergyEvents.length === 0) {
    tips.push({
      id: 'single-ability-loop',
      title: 'Rutina de habilidad plana',
      body: 'La unidad repitió una misma habilidad sin abrir una segunda ventana táctica. Equipa otra pieza activa compatible para formar pares de control, movilidad o remate.',
      category: 'ability',
    });
  }

  if (synergyEvents.length > 0) {
    const names = Array.from(new Set(
      synergyEvents
        .map(event => event.comboName || event.comboId)
        .filter(Boolean),
    )).slice(0, 2);

    tips.push({
      id: 'synergy-confirmed',
      title: 'Sinergia confirmada',
      body: `Se detectó ${names.join(' / ')}. Conviene equipar piezas que repitan esa ventana táctica con más OVR y menos enfriamiento.`,
      category: 'tactics',
    });
  }

  if (totals.damageDealt < 80) {
    tips.push({
      id: 'low-damage',
      title: 'Falta presión ofensiva',
      body: 'Prueba un arma de mayor impacto o una pieza que habilite ráfagas para cerrar bajas antes de que la oleada escale.',
      category: 'parts',
    });
  }

  if (totals.damageTaken > totals.damageDealt) {
    tips.push({
      id: 'high-damage-taken',
      title: 'Demasiado daño recibido',
      body: 'Un sistema defensivo o movilidad con invulnerabilidad breve puede darle a la IA tiempo para reposicionarse.',
      category: 'survival',
    });
  }

  if (recordedAbilityUses === 0) {
    tips.push({
      id: 'no-abilities',
      title: 'Habilidades sin uso',
      body: 'Revisa que las piezas equipadas otorguen habilidades activas y que el coste de OVR no sea demasiado alto para la situación.',
      category: 'ability',
    });
  }

  if (summary.durationSeconds < 30) {
    tips.push({
      id: 'short-fight',
      title: 'Combate demasiado corto',
      body: 'Prioriza vida, escudos o control de área para que la unidad sobreviva lo suficiente y aprenda patrones útiles.',
      category: 'tactics',
    });
  }

  return tips.slice(0, 3);
}
