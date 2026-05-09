import { BattleSummary } from '../types';

// ============================================================
// SISTEMA DE IDENTIDAD PERSISTENTE DE UNIDADES
// "Los robots no son configuraciones. Son entidades."
// ============================================================

export type DominantMood = 'CALM' | 'AGITATED' | 'TRAUMATIZED' | 'DOMINANT' | 'CURIOUS' | 'PARANOID' | 'ISOLATED';

export interface PsychologicalState {
  dominantMood: DominantMood;
  stress: number;           // 0.0 to 1.0
  confidence: number;       // 0.0 to 1.0
  aggressionResidual: number; // 0.0 to 1.0
  socialTolerance: number;  // 0.0 to 1.0
  lastArenaTrauma: number;  // Timestamp
  recoveryTimer: number;    // Timestamp when this mood expires
}

export interface WoundMemory {
  battleId: string;
  timestamp: number;
  description: string;      // "Eliminado por artillería Gauss en Zona Árida"
  killerClassId: string;
}

export interface UnitTrait {
  id: string;
  label: string;            // "Depredador", "Paranoide", etc.
  emoji: string;
  color: string;            // Tailwind text color class
  description: string;      // Tooltip / lore
}

export interface UnitIdentity {
  classId: string;
  technicalId: string;      // "AX-14"
  alias: string;            // "Mantis"
  battlesTotal: number;
  victories: number;
  totalKills: number;
  totalDeaths: number;
  favoriteAbilityId: string | null;
  favoriteAbilityName: string | null;
  nemesisClassId: string | null;
  traits: string[];         // Trait IDs
  woundMemories: WoundMemory[];
  evolutionLevel: number;   // 0-5
  lastBattleResult: 'win' | 'loss' | null;
  consecutiveLosses: number;
  consecutiveWins: number;
  killRecord: number;       // Most kills in a single battle
  lastUpdated: number;      // timestamp
  psychologicalState: PsychologicalState;
}

// ─────────────────────────────────────────────────────────────
// BANCO DE NOMBRES PROCEDURALES — formato: [ID TÉCNICO] "Alias"
// ─────────────────────────────────────────────────────────────

const TECHNICAL_PREFIXES = ['AX', 'KRV', 'VT', 'NX', 'HK', 'RT', 'ZX', 'MV', 'EC', 'BL', 'XT', 'GR'];
const TECHNICAL_NUMBERS = ['01', '03', '07', '09', '14', '17', '22', '29', '33', '44', '55', '66', '77', '88', '99'];

const ALIASES = [
  'Mantis', 'Reza', 'Corvus', 'Vértigo', 'Aguja',
  'Kira', 'Thanatos', 'Sombra', 'Nexus', 'Cipher',
  'Hecate', 'Vex', 'Omen', 'Pulse', 'Caos',
  'Zephyr', 'Ruin', 'Echo', 'Feral', 'Solaris',
  'Dusk', 'Breach', 'Forge', 'Specter', 'Aegis',
  'Nova', 'Blade', 'Grind', 'Venom', 'Kraken'
];

// ─────────────────────────────────────────────────────────────
// CATÁLOGO DE TRAITS PSICOLÓGICOS / CONDUCTUALES
// ─────────────────────────────────────────────────────────────

export const TRAIT_CATALOG: Record<string, UnitTrait> = {
  predator:       { id: 'predator',       label: 'Depredador',        emoji: '🩸', color: 'text-red-400',     description: 'Alta ratio de eliminaciones. No conoce la piedad.' },
  aggressive:     { id: 'aggressive',     label: 'Agresivo extremo',  emoji: '⚡', color: 'text-orange-400',  description: 'Carga primero, piensa después.' },
  survivor:       { id: 'survivor',       label: 'Superviviente',     emoji: '🛡', color: 'text-emerald-400', description: 'Ha sobrevivido cuando nadie esperaba que lo hiciera.' },
  paranoid:       { id: 'paranoid',       label: 'Paranoide',         emoji: '👁', color: 'text-yellow-400',  description: 'Evita el contacto directo. Siempre en movimiento.' },
  relentless:     { id: 'relentless',     label: 'Implacable',        emoji: '💀', color: 'text-gray-300',    description: 'Acumula derrota tras derrota y sigue volviendo.' },
  unstable:       { id: 'unstable',       label: 'Inestable',         emoji: '🔴', color: 'text-red-500',     description: 'Racha de derrotas. La IA muestra patrones de pánico.' },
  stalker:        { id: 'stalker',        label: 'Acechador',         emoji: '🌑', color: 'text-indigo-400',  description: 'Prefiere el flanqueo. Ataca desde ángulos inesperados.' },
  plasmaFanatic:  { id: 'plasmaFanatic',  label: 'Fanático del Plasma',emoji: '🔵', color: 'text-blue-400',   description: 'Abusa del cañón de plasma. Alta cadencia, alto riesgo.' },
  dasher:         { id: 'dasher',         label: 'Evasivo',           emoji: '💨', color: 'text-cyan-400',    description: 'El dash es su primera y última línea de defensa.' },
  swarmHunter:    { id: 'swarmHunter',    label: 'Cazador de enjambres',emoji: '🎯', color: 'text-green-400', description: 'Especialista contra grupos. Múltiples objetivos simultáneos.' },
  tacticalCoward: { id: 'tacticalCoward', label: 'Cobarde táctico',   emoji: '🐢', color: 'text-gray-400',   description: 'Retrocede cuando la situación se complica. Eficaz a largo plazo.' },
  veteran:        { id: 'veteran',        label: 'Veterano',          emoji: '⭐', color: 'text-amber-400',   description: 'Más de 10 batallas. El campo lo ha forjado.' },
  champion:       { id: 'champion',       label: 'Campeón',           emoji: '👑', color: 'text-yellow-300',  description: 'Racha de victorias. Domina el meta actual.' },
  shieldRunner:   { id: 'shieldRunner',   label: 'Escudero',          emoji: '🔒', color: 'text-violet-400',  description: 'Abusa de los escudos. Prioriza la defensa sobre el daño.' },
  overclocked:    { id: 'overclocked',    label: 'Overclockeado',     emoji: '🔥', color: 'text-rose-400',    description: 'Usa habilidades activas de forma agresiva y frecuente.' },
};

// ─────────────────────────────────────────────────────────────
// DESCRIPCIONES DE HERIDAS (para wound memory)
// ─────────────────────────────────────────────────────────────

const WOUND_TEMPLATES = [
  (enemy: string) => `Eliminado por ${enemy} en combate directo`,
  (enemy: string) => `Neutralizado por fuego de ${enemy}`,
  (enemy: string) => `Destruido por ${enemy} tras largo desgaste`,
  (enemy: string) => `Caída crítica bajo artillería de ${enemy}`,
  (enemy: string) => `Interceptado y eliminado por ${enemy}`,
];

function getWoundDescription(killerClassId: string): string {
  const nameMap: Record<string, string> = {
    tank:     'artillería Gauss pesada',
    agile:    'francotirador ágil',
    balanced: 'unidad estándar',
  };
  const enemyName = nameMap[killerClassId] || `unidad ${killerClassId}`;
  const template = WOUND_TEMPLATES[Math.floor(Math.random() * WOUND_TEMPLATES.length)];
  return template(enemyName);
}

// ─────────────────────────────────────────────────────────────
// GENERACIÓN DE IDENTIDAD INICIAL
// ─────────────────────────────────────────────────────────────

function generateTechnicalId(classId: string, seed: number): string {
  const prefix = TECHNICAL_PREFIXES[seed % TECHNICAL_PREFIXES.length];
  const num = TECHNICAL_NUMBERS[(seed + classId.length) % TECHNICAL_NUMBERS.length];
  return `${prefix}-${num}`;
}

function generateAlias(classId: string, seed: number): string {
  return ALIASES[(seed * 7 + classId.charCodeAt(0)) % ALIASES.length];
}

// ─────────────────────────────────────────────────────────────
// CÁLCULO DE TRAITS PSICOLÓGICOS (emergentes desde el historial)
// ─────────────────────────────────────────────────────────────

function computeTraits(identity: UnitIdentity): string[] {
  const traits: string[] = [];
  const { battlesTotal, victories, totalKills, totalDeaths, consecutiveLosses, consecutiveWins, favoriteAbilityId } = identity;

  const winRatio = battlesTotal > 0 ? victories / battlesTotal : 0;
  const killRatio = battlesTotal > 0 ? totalKills / battlesTotal : 0;

  // Veterano: 10+ batallas
  if (battlesTotal >= 10) traits.push('veteran');

  // Campeón: racha de 3+ victorias
  if (consecutiveWins >= 3) traits.push('champion');

  // Inestable: racha de 3+ derrotas
  if (consecutiveLosses >= 3) traits.push('unstable');

  // Depredador: >1 kill promedio y >60% win rate
  if (killRatio > 1.0 && winRatio > 0.6) traits.push('predator');

  // Superviviente: alta ratio de muertes pero sigue activo
  if (totalDeaths > 5 && battlesTotal > 5 && winRatio > 0.3) traits.push('survivor');

  // Implacable: muchas muertes pero sigue volviendo
  if (totalDeaths > battlesTotal * 0.7 && battlesTotal >= 5) traits.push('relentless');

  // Cazador de enjambres: muchos kills en pocas batallas (modo chaos)
  if (identity.killRecord >= 3) traits.push('swarmHunter');

  // Traits basados en habilidad favorita
  if (favoriteAbilityId) {
    if (favoriteAbilityId.includes('dash') || favoriteAbilityId.includes('evasive')) traits.push('dasher');
    if (favoriteAbilityId.includes('plasma') || favoriteAbilityId.includes('nova')) traits.push('plasmaFanatic');
    if (favoriteAbilityId.includes('shield') || favoriteAbilityId.includes('stasis') || favoriteAbilityId.includes('phase')) traits.push('shieldRunner');
    if (favoriteAbilityId.includes('overclock') || favoriteAbilityId.includes('overheat')) traits.push('overclocked');
    if (favoriteAbilityId.includes('temporal') || favoriteAbilityId.includes('quantum')) traits.push('stalker');
  }

  // Cobarde táctico: win rate alto pero kills bajos
  if (winRatio > 0.6 && killRatio < 0.5 && battlesTotal >= 5) traits.push('tacticalCoward');

  // Agresivo extremo: muchos kills pero también muchas muertes
  if (killRatio > 0.8 && totalDeaths > totalKills * 0.5) traits.push('aggressive');

  // Paranoide: win rate bajo pero sobrevive mucho tiempo (pocas kills, pocas muertes)
  if (winRatio < 0.3 && killRatio < 0.3 && battlesTotal >= 5) traits.push('paranoid');

  return [...new Set(traits)].slice(0, 4); // Max 4 traits visibles
}

// ─────────────────────────────────────────────────────────────
// STORAGE KEY
// ─────────────────────────────────────────────────────────────

const STORAGE_PREFIX = 'unit_identity_';
const MAX_WOUNDS = 3;

// ─────────────────────────────────────────────────────────────
// MANAGER PRINCIPAL
// ─────────────────────────────────────────────────────────────

export class UnitIdentityManager {

  static getIdentity(classId: string): UnitIdentity {
    try {
      const raw = localStorage.getItem(STORAGE_PREFIX + classId);
      if (raw) {
        const id = JSON.parse(raw) as UnitIdentity;
        // Migración: Asegurar que las entidades existentes tengan estado psicológico
        if (!id.psychologicalState) {
          id.psychologicalState = {
            dominantMood: 'CALM', stress: 0, confidence: 0.5,
            aggressionResidual: 0, socialTolerance: 0.5, lastArenaTrauma: 0, recoveryTimer: 0
          };
        }
        return id;
      }
    } catch (_) { /* corrupt data, regenerate */ }

    // Crear identidad nueva
    const seed = classId.split('').reduce((acc, c) => acc + c.charCodeAt(0), 0);
    const newIdentity: UnitIdentity = {
      classId,
      technicalId: generateTechnicalId(classId, seed),
      alias: generateAlias(classId, seed),
      battlesTotal: 0,
      victories: 0,
      totalKills: 0,
      totalDeaths: 0,
      favoriteAbilityId: null,
      favoriteAbilityName: null,
      nemesisClassId: null,
      traits: [],
      woundMemories: [],
      evolutionLevel: 0,
      lastBattleResult: null,
      consecutiveLosses: 0,
      consecutiveWins: 0,
      killRecord: 0,
      lastUpdated: Date.now(),
      psychologicalState: {
        dominantMood: 'CALM',
        stress: 0,
        confidence: 0.5,
        aggressionResidual: 0,
        socialTolerance: 0.5,
        lastArenaTrauma: 0,
        recoveryTimer: 0
      }
    };
    return newIdentity;
  }

  static saveIdentity(identity: UnitIdentity): void {
    localStorage.setItem(STORAGE_PREFIX + identity.classId, JSON.stringify(identity));
  }

  static getAllIdentities(): UnitIdentity[] {
    const identities: UnitIdentity[] = [];
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (key?.startsWith(STORAGE_PREFIX)) {
        try {
          const raw = localStorage.getItem(key);
          if (raw) identities.push(JSON.parse(raw));
        } catch (_) { /* skip corrupt */ }
      }
    }
    return identities;
  }

  /**
   * Actualiza la identidad de todas las unidades participantes
   * después de una batalla.
   */
  static updateAfterBattle(
    summary: BattleSummary,
    unitClassMap: Record<string, string>  // unitId → classId
  ): void {

    // Determinar qué classIds participaron
    const participantIds = Object.keys(summary.robotStats);

    participantIds.forEach(unitId => {
      const classId = unitClassMap[unitId];
      if (!classId) return;

      const identity = this.getIdentity(classId);
      const stats = summary.robotStats[unitId];
      if (!stats) return;

      const isWinner = summary.winner === unitId || summary.winningTeam === 'team_blue';
      const kills = stats.kills ?? 0;
      const deaths = stats.deaths ?? 0;

      // Actualizar métricas
      identity.battlesTotal += 1;
      identity.totalKills += kills;
      identity.totalDeaths += deaths;
      identity.lastBattleResult = isWinner ? 'win' : 'loss';

      if (isWinner) {
        identity.victories += 1;
        identity.consecutiveWins += 1;
        identity.consecutiveLosses = 0;
      } else {
        identity.consecutiveLosses += 1;
        identity.consecutiveWins = 0;
      }

      // Kill record
      if (kills > identity.killRecord) identity.killRecord = kills;

      // ============================================
      // PSICOLOGÍA RESIDUAL (Phase 2A)
      // ============================================
      let newMood: DominantMood = 'CALM';
      let recoveryDuration = 15 * 60 * 1000; // 15 minutos base

      if (isWinner) {
        if (kills >= 3) {
          newMood = 'DOMINANT';
          recoveryDuration = 25 * 60 * 1000;
        } else {
          newMood = 'AGITATED';
        }
      } else {
        if (identity.consecutiveLosses >= 3) {
          newMood = 'TRAUMATIZED';
          recoveryDuration = 40 * 60 * 1000; // Traumas duran más
          identity.psychologicalState.lastArenaTrauma = Date.now();
        } else if (deaths > 0 && kills === 0) {
          newMood = 'PARANOID';
        } else {
          newMood = 'ISOLATED';
        }
      }

      identity.psychologicalState = {
        dominantMood: newMood,
        stress: isWinner ? Math.max(0, identity.psychologicalState.stress - 0.2) : Math.min(1, identity.psychologicalState.stress + 0.3),
        confidence: isWinner ? Math.min(1, identity.psychologicalState.confidence + 0.2) : Math.max(0, identity.psychologicalState.confidence - 0.2),
        aggressionResidual: isWinner && kills > 0 ? 0.8 : 0.2,
        socialTolerance: isWinner ? 0.6 : 0.2,
        lastArenaTrauma: identity.psychologicalState.lastArenaTrauma,
        recoveryTimer: Date.now() + recoveryDuration
      };

      // Habilidad favorita (la más usada)
      if (stats.abilitiesUsed && Object.keys(stats.abilitiesUsed).length > 0) {
        const topAbility = Object.entries(stats.abilitiesUsed)
          .sort(([, a], [, b]) => b - a)[0];
        if (topAbility) {
          identity.favoriteAbilityId = topAbility[0];
          identity.favoriteAbilityName = topAbility[0]; // Se puede mapear a nombre legible
        }
      }

      // Wound memory (solo en derrotas)
      if (!isWinner && deaths > 0) {
        // Intentar identificar quién mató
        const killerKillEvents = participantIds
          .filter(id => id !== unitId)
          .map(id => ({ id, kills: summary.robotStats[id]?.kills ?? 0 }))
          .sort((a, b) => b.kills - a.kills);

        const killerId = killerKillEvents[0]?.id ?? 'unknown';
        const killerClassId = unitClassMap[killerId] ?? killerId;

        const wound: WoundMemory = {
          battleId: summary.id,
          timestamp: summary.timestamp,
          description: getWoundDescription(killerClassId),
          killerClassId,
        };

        identity.woundMemories = [wound, ...identity.woundMemories].slice(0, MAX_WOUNDS);
      }

      // Evolución level: 0 → 1 (5 batallas), 1 → 2 (15), 2 → 3 (30), 3 → 4 (50), 4 → 5 (75)
      const EVO_THRESHOLDS = [0, 5, 15, 30, 50, 75];
      for (let lvl = EVO_THRESHOLDS.length - 1; lvl >= 0; lvl--) {
        if (identity.battlesTotal >= EVO_THRESHOLDS[lvl]) {
          identity.evolutionLevel = lvl;
          break;
        }
      }

      // Recalcular traits
      identity.traits = computeTraits(identity);
      identity.lastUpdated = Date.now();

      this.saveIdentity(identity);
    });
  }

  /** Nombre completo formateado: AX-14 "Mantis" */
  static getDisplayName(identity: UnitIdentity): string {
    return `${identity.technicalId} "${identity.alias}"`;
  }

  /** Win rate como porcentaje */
  static getWinRate(identity: UnitIdentity): number {
    if (identity.battlesTotal === 0) return 0;
    return Math.round((identity.victories / identity.battlesTotal) * 100);
  }

  /** Descripción corta de la identidad */
  static getShortBio(identity: UnitIdentity): string {
    if (identity.battlesTotal === 0) return 'Sin historial de combate. Lista para el primer despliegue.';
    const winRate = this.getWinRate(identity);
    const topTrait = TRAIT_CATALOG[identity.traits[0]];
    const traitText = topTrait ? ` Tendencia: ${topTrait.label.toLowerCase()}.` : '';
    return `${identity.battlesTotal} batallas · ${identity.victories} victorias (${winRate}%).${traitText}`;
  }
}
