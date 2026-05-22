import { BattleSummary } from '../types';
import { getPlayerBattleUnitIds } from './battleSummaryFilters';
import { UnitIdentity, TRAIT_CATALOG } from './UnitIdentityManager';

// ============================================================
// NARRATIVE ENGINE — Convierte datos en historias
// "Lo que el jugador siente importa más que lo que el código hace."
// ============================================================

// ─────────────────────────────────────────────────────────────
// TITULARES DE BATALLA
// ─────────────────────────────────────────────────────────────

const QUICK_WIN_TITLES = [
  'Exterminación Relámpago',
  'Sin Tiempo para Rezar',
  'Barrida Quirúrgica',
  'Protocolo de Dominación',
];

const QUICK_LOSS_TITLES = [
  'Aniquilación Total',
  'Colapso en Cascada',
  'La Arena No Perdona',
  'Derrota Fulminante',
];

const LONG_WIN_TITLES = [
  'Guerra de Desgaste — Victoria',
  'Sobreviviente del Caos',
  'Última Unidad en Pie',
  'Victoria por Agotamiento',
];

const LONG_LOSS_TITLES = [
  'Guerra de Desgaste — Derrota',
  'Caída del Último Núcleo',
  'La Resistencia Falló',
  'Colapsó Bajo Presión',
];

const NORMAL_WIN_TITLES = [
  'Misión Ejecutada',
  'Supremacía Confirmada',
  'El Campo es Nuestro',
  'Protocolo Victorioso',
];

const NORMAL_LOSS_TITLES = [
  'Retirada Forzada',
  'Neutralizado en Combate',
  'Fallo Táctico',
  'Derrota Registrada',
];

function pickRandom<T>(arr: T[]): T {
  return arr[Math.floor(Math.random() * arr.length)];
}

export function generateBattleTitle(summary: BattleSummary, isWin: boolean): string {
  const duration = summary.durationSeconds;
  const isQuick = duration < 12;
  const isLong = duration > 60;

  if (isWin) {
    if (isQuick) return pickRandom(QUICK_WIN_TITLES);
    if (isLong)  return pickRandom(LONG_WIN_TITLES);
    return pickRandom(NORMAL_WIN_TITLES);
  } else {
    if (isQuick) return pickRandom(QUICK_LOSS_TITLES);
    if (isLong)  return pickRandom(LONG_LOSS_TITLES);
    return pickRandom(NORMAL_LOSS_TITLES);
  }
}

// ─────────────────────────────────────────────────────────────
// MOMENTOS CLAVE DE BATALLA
// ─────────────────────────────────────────────────────────────

export interface BattleMoment {
  icon: string;
  text: string;
  type: 'highlight' | 'danger' | 'info';
}

export function generateBattleMoments(summary: BattleSummary): BattleMoment[] {
  const moments: BattleMoment[] = [];
  const unitIds = getPlayerBattleUnitIds(summary);
  const synergyEvents = (summary.combatEvents ?? []).filter(event => event.type === 'synergy_triggered');

  if (synergyEvents.length > 0) {
    const lastSynergy = synergyEvents[synergyEvents.length - 1];
    moments.push({
      icon: '*',
      text: `Sinergia activada: ${lastSynergy.comboName || lastSynergy.comboId || 'evento desconocido'}`,
      type: 'highlight',
    });
  }

  // ¿Hubo un "carry"? (alguien con 2+ kills)
  const topKiller = unitIds
    .map(id => ({ id, kills: summary.robotStats[id].kills }))
    .sort((a, b) => b.kills - a.kills)[0];

  if (topKiller && topKiller.kills >= 2) {
    moments.push({
      icon: '🩸',
      text: `Núcleo ${topKiller.id.replace('player_', 'P-').replace('enemy_', 'E-')} ejecutó ${topKiller.kills} neutralizaciones`,
      type: 'highlight',
    });
  }

  // ¿Alguien recibió daño masivo y sobrevivió?
  const tanker = unitIds
    .map(id => ({
      id,
      ratio: summary.robotStats[id].damageTaken / Math.max(summary.robotStats[id].damageDealt, 1)
    }))
    .filter(u => u.ratio > 2)
    .sort((a, b) => b.ratio - a.ratio)[0];

  if (tanker) {
    moments.push({
      icon: '🛡',
      text: `Núcleo ${tanker.id.replace('player_', 'P-').replace('enemy_', 'E-')} absorbió daño extremo`,
      type: 'danger',
    });
  }

  // ¿Se usaron muchas habilidades?
  const abilityUser = unitIds
    .map(id => {
      const used = summary.robotStats[id].abilitiesUsed ?? {};
      const total = Object.values(used).reduce((a, b) => a + b, 0);
      return { id, total };
    })
    .sort((a, b) => b.total - a.total)[0];

  if (abilityUser && abilityUser.total >= 3) {
    moments.push({
      icon: '⚡',
      text: `Alta actividad de habilidades detectada: ${abilityUser.total} activaciones`,
      type: 'info',
    });
  }

  // Duración notable
  if (summary.durationSeconds < 10) {
    moments.push({ icon: '💥', text: 'Combate ultrarrápido — menos de 10 segundos', type: 'highlight' });
  } else if (summary.durationSeconds > 90) {
    moments.push({ icon: '⏳', text: 'Guerra prolongada — más de 90 segundos de combate', type: 'info' });
  }

  return moments.slice(0, 3);
}

// ─────────────────────────────────────────────────────────────
// LOG VIVO DEL VIVERO — mensajes conductuales en tiempo real
// ─────────────────────────────────────────────────────────────

export interface IncubatorEvent {
  robotId: string; // classId
  type: 'dash' | 'shield' | 'overheat' | 'shoot' | 'panic' | 'repair' | 'impact';
}

export interface ViveroLogEntry {
  id: number;
  timestamp: string;
  message: string;
  type: 'system' | 'behavioral' | 'warning' | 'evolution';
  event?: IncubatorEvent;
}

// Banco de plantillas conductuales por tipo de unidad/habilidad
const BEHAVIORAL_TEMPLATES = {
  tank: [
    { tmpl: (alias: string) => `[VIVERO] ${alias} completó ciclo de blindaje activo. Escudo nominal.`, event: 'shield' },
    { tmpl: (alias: string) => `[VIVERO] ${alias} ejecutó disparo perforante × simulacro. Alcance: crítico.`, event: 'shoot' },
    { tmpl: (alias: string) => `[VIVERO] ${alias} activó Modo Tanque durante prueba de resistencia.`, event: 'shield' },
    { tmpl: (alias: string) => `[VIVERO] ${alias} absorbe 3 impactos consecutivos en calibración de coraza.`, event: 'impact' },
    { tmpl: (alias: string) => `[VIVERO] ${alias} mantiene posición de cobertura bajo fuego simulado.`, event: 'shoot' },
  ],
  agile: [
    { tmpl: (alias: string) => `[VIVERO] ${alias} ejecutó Dash Burst antes del impacto estimado.`, event: 'dash' },
    { tmpl: (alias: string) => `[VIVERO] ${alias} mantuvo movimiento evasivo durante 12 segundos consecutivos.`, event: 'dash' },
    { tmpl: (alias: string) => `[VIVERO] ${alias} disparó Nova de Plasma en ángulo de flanqueo izquierdo.`, event: 'shoot' },
    { tmpl: (alias: string) => `[VIVERO] ${alias} esquivó 4 proyectiles durante simulación de enjambre.`, event: 'dash' },
    { tmpl: (alias: string) => `[VIVERO] ${alias} insiste en rutas de flanqueo agresivas. Patrón recurrente.`, event: 'dash' },
  ],
  balanced: [
    { tmpl: (alias: string) => `[VIVERO] ${alias} recalibró núcleo térmico tras sobrecarga de cadencia.`, event: 'repair' },
    { tmpl: (alias: string) => `[VIVERO] ${alias} activó Sobrecarga de Red. Cooldowns: −30% confirmado.`, event: 'overheat' },
    { tmpl: (alias: string) => `[VIVERO] ${alias} ejecutó Paso Evasivo durante simulación cuerpo a cuerpo.`, event: 'dash' },
    { tmpl: (alias: string) => `[VIVERO] ${alias} completó secuencia de entrenamiento mixta. Eficiencia: 87%.`, event: 'shoot' },
    { tmpl: (alias: string) => `[VIVERO] ${alias} realizó prueba de sostenibilidad en combate prolongado.`, event: 'repair' },
  ],
  system: [
    () => `[SYS] Ciclo de calibración de IA completado. Todos los núcleos operativos.`,
    () => `[SYS] Análisis de combate previo procesado. Pesos adaptativos ajustados.`,
    () => `[SYS] Entorno de entrenamiento activo. Simulaciones en progreso.`,
    () => `[SYS] Sincronización de memoria táctica completada.`,
    () => `[SYS] Protocolo de sparring interno iniciado. Duracion estimada: 60s.`,
  ],
  warning: [
    { tmpl: (alias: string) => `[ALERTA] ${alias} mostró patrones de pánico elevados durante simulación.`, event: 'panic' },
    { tmpl: (alias: string) => `[ALERTA] ${alias} registró racha de 3 derrotas. Inestabilidad detectada.`, event: 'panic' },
    { tmpl: (alias: string) => `[ALERTA] Sobretemperatura en núcleo de ${alias}. Enfriamiento activo.`, event: 'overheat' },
  ],
};

let logCounter = 0;

function getTime(): string {
  return new Date().toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
}

export function generateViveroLog(
  identities: UnitIdentity[],
  forceWarning = false
): ViveroLogEntry {

  logCounter++;

  // Sistema aleatorio: 20% system, 60% behavioral, 10% warning, 10% evolution
  const roll = Math.random();

  if (forceWarning || (roll < 0.10 && identities.some(i => i.consecutiveLosses >= 2))) {
    const unstable = identities.find(i => i.consecutiveLosses >= 2);
    if (unstable) {
      const templates = BEHAVIORAL_TEMPLATES.warning;
      const def = templates[Math.floor(Math.random() * templates.length)];
      return {
        id: logCounter,
        timestamp: getTime(),
        message: def.tmpl(unstable.alias),
        type: 'warning',
        event: { robotId: unstable.classId, type: def.event as any }
      };
    }
  }

  if (roll < 0.25) {
    const templates = BEHAVIORAL_TEMPLATES.system;
    const tmpl = templates[Math.floor(Math.random() * templates.length)];
    return {
      id: logCounter,
      timestamp: getTime(),
      message: tmpl(),
      type: 'system',
    };
  }

  // Check for evolving unit
  if (roll > 0.90) {
    const evolving = identities.find(i => i.battlesTotal > 0 && i.battlesTotal % 5 === 0);
    if (evolving) {
      return {
        id: logCounter,
        timestamp: getTime(),
        message: `[EVOLUCIÓN] ${evolving.alias} alcanzó umbral de adaptación. Nivel ${evolving.evolutionLevel} confirmado.`,
        type: 'evolution',
        event: { robotId: evolving.classId, type: 'repair' }
      };
    }
  }

  // Behavioral (main case)
  if (identities.length === 0) {
    const templates = BEHAVIORAL_TEMPLATES.system;
    const tmpl = templates[Math.floor(Math.random() * templates.length)];
    return { id: logCounter, timestamp: getTime(), message: tmpl(), type: 'system' };
  }

  const unit = identities[Math.floor(Math.random() * identities.length)];
  const classType = unit.classId.includes('tank') ? 'tank'
    : unit.classId.includes('agile') ? 'agile'
    : 'balanced';

  const templates = BEHAVIORAL_TEMPLATES[classType as keyof typeof BEHAVIORAL_TEMPLATES] as any[];
  const def = templates[Math.floor(Math.random() * templates.length)];

  return {
    id: logCounter,
    timestamp: getTime(),
    message: def.tmpl(unit.alias),
    type: 'behavioral',
    event: { robotId: unit.classId, type: def.event }
  };
}

// ─────────────────────────────────────────────────────────────
// ESTADO DEL VIVERO (visual global basado en resultados recientes)
// ─────────────────────────────────────────────────────────────

export type ViveroState = 'stable' | 'alert' | 'calibrating' | 'corrupted' | 'thriving';

export function computeViveroState(identities: UnitIdentity[]): ViveroState {
  if (identities.length === 0) return 'stable';

  const totalConsecutiveLosses = identities.reduce((s, i) => s + i.consecutiveLosses, 0);
  const totalConsecutiveWins = identities.reduce((s, i) => s + i.consecutiveWins, 0);
  const hasEvolving = identities.some(i => i.battlesTotal > 0 && i.battlesTotal % 5 === 0);

  if (totalConsecutiveLosses >= 6) return 'corrupted';
  if (totalConsecutiveLosses >= 3) return 'alert';
  if (hasEvolving) return 'calibrating';
  if (totalConsecutiveWins >= 3) return 'thriving';
  return 'stable';
}

export const VIVERO_STATE_CONFIG: Record<ViveroState, {
  label: string;
  color: string;
  bgClass: string;
  borderClass: string;
  pulse: boolean;
  description: string;
}> = {
  stable:      { label: 'ESTABLE',       color: '#10b981', bgClass: 'bg-emerald-500/10', borderClass: 'border-emerald-500/30', pulse: false, description: 'Todos los sistemas operativos.' },
  thriving:    { label: 'ÓPTIMO',        color: '#f59e0b', bgClass: 'bg-amber-500/10',   borderClass: 'border-amber-500/40',   pulse: true,  description: 'Actividad intensa. Racha de victorias activa.' },
  calibrating: { label: 'CALIBRANDO',   color: '#8b5cf6', bgClass: 'bg-violet-500/10',  borderClass: 'border-violet-500/40',  pulse: true,  description: 'Evolución de unidad detectada. Ajuste en progreso.' },
  alert:       { label: 'ALERTA',        color: '#f97316', bgClass: 'bg-orange-500/10',  borderClass: 'border-orange-500/40',  pulse: true,  description: 'Derrotas consecutivas. IA mostrando inestabilidad.' },
  corrupted:   { label: 'CRÍTICO',       color: '#ef4444', bgClass: 'bg-red-500/10',     borderClass: 'border-red-500/40',     pulse: true,  description: 'Múltiples fallos críticos. Logs corruptos detectados.' },
};

// ─────────────────────────────────────────────────────────────
// TEXTO BIO PARA FICHA DE UNIDAD (en VIVERO)
// ─────────────────────────────────────────────────────────────

export function generateUnitBio(identity: UnitIdentity): string {
  if (identity.battlesTotal === 0) {
    return `${identity.technicalId} "${identity.alias}" no tiene historial de combate. Lista para el primer despliegue.`;
  }

  const winRate = identity.battlesTotal > 0
    ? Math.round((identity.victories / identity.battlesTotal) * 100)
    : 0;

  const topTrait = identity.traits[0] ? TRAIT_CATALOG[identity.traits[0]] : null;
  const traitText = topTrait ? ` Tendencia dominante: ${topTrait.label.toLowerCase()}.` : '';

  const wound = identity.woundMemories[0];
  const woundText = wound ? ` Última caída: ${wound.description}.` : '';

  return `${identity.technicalId} sobrevivió ${identity.battlesTotal} batallas · ${identity.totalKills} eliminaciones.${traitText}${woundText}`;
}
