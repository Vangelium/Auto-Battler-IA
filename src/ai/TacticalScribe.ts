import { RobotState, ActionStep, EmergentCombo, TacticalPattern } from '../types';

const ABILITY_PURPOSE_MAP: Record<string, TacticalPattern> = {
  'teleport': 'engage',
  'dash': 'engage',
  'blink': 'engage',
  'shockwave': 'disrupt',
  'emp': 'disrupt',
  'quake': 'disrupt',
  'slam': 'execute',
  'plasma': 'execute',
  'blaster': 'execute',
  'shoot': 'harass',
  'retreat': 'escape',
  'defend': 'protect',
  'shield': 'protect',
  'overload': 'sacrifice',
  'dodge': 'escape',
  'flank': 'harass'
};

const DOCTRINE_PREFIXES = [
  'Protocolo', 'Octava', 'Sínodo', 'Rito', 'Efecto', 'Cisma', 'Danza', 'Reseña',
  'Eco', 'Velo', 'Pulso', 'Cero', 'Nexo'
];

const DOCTRINE_NOUNS = [
  'Venganza', 'Ceniza', 'Ruptura', 'Silencio', 'Colapso', 'Resonante', 'Vacío',
  'Mármol', 'Cromo', 'Esquirla', 'Plasma', 'Éter', 'Guerra'
];

const DOCTRINE_SUFFIXES = [
  'Inverso', 'Siniestro', 'Purgante', 'Radiante', 'Terminal', 'Crítico', 'Primal',
  'Sintético', 'Eterno', 'Glacial', 'Ígneo', 'Nodal'
];

export class TacticalScribe {
  private static discoveredCombos: EmergentCombo[] = [];
  private static STORAGE_KEY = 'TACTICAL_ARCHIVE_V1';

  static init() {
    try {
      const stored = localStorage.getItem(this.STORAGE_KEY);
      if (stored) {
        this.discoveredCombos = JSON.parse(stored).map((c: any) => ({
          ...c,
          structure: c.structure || c.sequence.map((id: string) => ABILITY_PURPOSE_MAP[id] || 'harass'),
          affinity: c.affinity || { berserker: 0, guardian: 0, evasive: 0, sniper: 0 }
        }));
        console.log(`[ARQUEOLOGÍA] ${this.discoveredCombos.length} doctrinas recuperadas de eras anteriores.`);
      }
    } catch (e) {
      console.warn('Error cargando archivo táctico:', e);
    }
  }

  private static persist() {
    try {
      localStorage.setItem(this.STORAGE_KEY, JSON.stringify(this.discoveredCombos));
    } catch (e) {
      console.warn('Error guardando archivo táctico:', e);
    }
  }

  static recordAction(robot: RobotState, abilityId: string, enemyCount: number) {
    if (!robot.recentActions) robot.recentActions = [];
    
    const step: ActionStep = {
      abilityId,
      timestamp: Date.now(),
      moodAtTime: robot.currentMood || 0,
      entropyAtTime: robot.tacticalEntropy || 0,
      enemyCountAtTime: enemyCount
    };

    robot.recentActions.push(step);
    
    if (robot.recentActions.length > 8) { // Longer history for better context
      robot.recentActions.shift();
    }
  }

  static generateDoctrineName(outcome: 'LEGEND' | 'CATASTROPHE'): string {
    const p = DOCTRINE_PREFIXES[Math.floor(Math.random() * DOCTRINE_PREFIXES.length)];
    const n = DOCTRINE_NOUNS[Math.floor(Math.random() * DOCTRINE_NOUNS.length)];
    const s = outcome === 'CATASTROPHE' 
      ? ['Fallido', 'Siniestro', 'Fragmentado', 'Hecatombe', 'Ruptura', 'Ciego'][Math.floor(Math.random()*6)]
      : DOCTRINE_SUFFIXES[Math.floor(Math.random() * DOCTRINE_SUFFIXES.length)];
    return `${p} ${n} ${s}`;
  }

  static evaluateRecentSequence(
    robot: RobotState, 
    kills: number, 
    damageDealt: number, 
    damageTaken: number, 
    knockbackDealt: number, 
    currentWave: number
  ): EmergentCombo | null {
    if (!robot.recentActions || robot.recentActions.length < 2) return null;
    
    const sequence = robot.recentActions.map(a => a.abilityId);
    const avgMood = robot.recentActions.reduce((sum, a) => sum + a.moodAtTime, 0) / robot.recentActions.length;
    const avgEntropy = robot.recentActions.reduce((sum, a) => sum + a.entropyAtTime, 0) / robot.recentActions.length;
    
    const sequenceKey = sequence.join('|');
    const alreadyExists = this.discoveredCombos.find(c => c.sequence.join('|') === sequenceKey);

    if (alreadyExists) {
      alreadyExists.usageCount++;
      alreadyExists.avgKills = (alreadyExists.avgKills * 0.9) + (kills * 0.1);
      this.persist();
      return null;
    }

    // --- Inferencia de Intención ---
    const aggression = (damageDealt / 20) + (kills * 2);
    const disruption = (knockbackDealt / 20);
    const sacrifice = (damageTaken > (robot.currentHealth + damageTaken) * 0.4) ? (aggression + disruption) : 0;
    const evasion = (damageTaken < 5 && robot.recentActions.some(a => a.abilityId === 'dash' || a.abilityId === 'teleport' || a.abilityId === 'dodge')) ? 5 : 0;
    
    const isLegendary = kills >= 2 || aggression > 10 || disruption > 15;
    const isCatastrophe = robot.currentHealth <= 0 && kills === 0 && damageTaken > 30;

    if (isLegendary || isCatastrophe) {
      const outcome = isLegendary ? 'LEGEND' : 'CATASTROPHE';
      const intentScores = { aggression, protection: 0, disruption, evasion, sacrifice };
      const structure = sequence.map(id => ABILITY_PURPOSE_MAP[id] || 'harass');
      const affinity = this.calculateAffinity(intentScores, structure);
      
      const newCombo: EmergentCombo = {
        id: `combo_${Date.now()}_${Math.floor(Math.random()*1000)}`,
        name: this.generateDoctrineName(outcome),
        sequence,
        structure,
        learnedWeight: isLegendary ? 0.2 : -0.5, 
        spectacleScore: (aggression * 2) + (disruption * 3) + (sacrifice * 5) + (evasion * 4),
        rarity: isCatastrophe ? 0.95 : Math.random(),
        affinity,
        usageCount: 1,
        avgKills: kills,
        avgSurvivalTimeAfter: isCatastrophe ? 0 : 45,
        outcome,
        intentScores,
        emotionalSignature: {
          minMood: avgMood < -0.3 ? -1 : undefined,
          maxMood: avgMood > 0.3 ? 1 : undefined,
          minEntropy: avgEntropy > 0.4 ? 0.4 : undefined
        },
        discoveredBy: robot.name,
        discoveryWave: currentWave,
        discoveredAt: Date.now(),
        tags: this.extractFunctionalTags(intentScores, outcome),
        isCanonized: false
      };

      this.discoveredCombos.push(newCombo);
      this.persist();
      return newCombo;
    }

    return null;
  }

  private static calculateAffinity(scores: any, structure: TacticalPattern[]): Record<string, number> {
    const affinity: Record<string, number> = {
      berserker: 0,
      guardian: 0,
      evasive: 0,
      sniper: 0
    };

    affinity.berserker = (scores.aggression * 0.4) + (scores.sacrifice * 0.4) + (structure.includes('engage') ? 0.2 : 0);
    affinity.guardian = (scores.protection * 0.6) + (scores.disruption * 0.4);
    affinity.evasive = (scores.evasion * 0.7) + (structure.includes('escape') ? 0.3 : 0);
    affinity.sniper = (scores.aggression * 0.3) + (scores.evasion * 0.5);

    for (let k in affinity) {
      affinity[k] = Math.min(1, affinity[k] / 20);
    }

    return affinity;
  }

  private static extractFunctionalTags(scores: any, outcome: string): string[] {
    const tags: string[] = [outcome.toLowerCase()];
    if (scores.aggression > 10) tags.push('berserker');
    if (scores.disruption > 12) tags.push('disruptor');
    if (scores.sacrifice > 15) tags.push('mártir');
    if (scores.evasion > 8) tags.push('evasivo');
    if (scores.aggression > 8 && scores.disruption > 8) tags.push('asalto-choque');
    return tags;
  }

  static canonize(comboId: string) {
    const combo = this.discoveredCombos.find(c => c.id === comboId);
    if (combo) {
      combo.isCanonized = !combo.isCanonized;
      this.persist();
    }
  }

  static getDiscoveredCombos() {
    return this.discoveredCombos;
  }
}

// Auto-init
if (typeof window !== 'undefined') {
  TacticalScribe.init();
}
