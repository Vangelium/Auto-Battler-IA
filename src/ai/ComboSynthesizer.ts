import { GlobalRNG } from "../shared/deterministicRNG";
import { RobotConfig, ComboDefinition, ComboStep, ComboTag } from '../types';
import { BASIC_COMBO_ACTIONS, BASIC_ACTION_OVR_COST, BasicComboAction } from './AbilityPool';

// ─────────────────────────────────────────────────────────────────────────────
// COMBO SYNTHESIZER
//
// Los combos son secuencias de ACCIONES BÁSICAS (shoot, dash, shield, emp,
// retreat, flank). NO usan habilidades del AbilityPool — esas tienen su propio
// sistema de cooldown gestionado por AdaptiveDecider.
//
// Esto garantiza que ComboExecutor siempre pueda ejecutar cualquier paso
// generado aquí, sin huecos de implementación.
// ─────────────────────────────────────────────────────────────────────────────

const PREFIXES = ['Táctico', 'Aura', 'Fénix', 'Sombra', 'Tormenta', 'Acero', 'Ciber', 'Eco', 'Furia', 'Espejo'];
const SUFFIXES = ['Veloz', 'Implacable', 'Eléctrica', 'Vanguardia', 'Defensiva', 'Fugaz', 'Viral', 'Letal'];

function generateComboName(): string {
  const prefix = PREFIXES[Math.floor(GlobalRNG.random() * PREFIXES.length)];
  const suffix = SUFFIXES[Math.floor(GlobalRNG.random() * SUFFIXES.length)];
  return `${prefix} ${suffix}`;
}

export class ComboSynthesizer {

  // Devuelve las acciones básicas permitidas según el chasis.
  // Chasis pesado no puede hacer dash/flank eficientemente.
  // Chasis ligero no tiene escudo.
  static allowedActionsForChassis(chassis?: string): BasicComboAction[] {
    switch (chassis) {
      case 'heavy':
        return ['shoot', 'shield', 'emp', 'retreat'];
      case 'light':
        return ['shoot', 'dash', 'flank', 'retreat', 'emp'];
      default: // standard
        return [...BASIC_COMBO_ACTIONS];
    }
  }

  static getOvrCost(action: BasicComboAction): number {
    return BASIC_ACTION_OVR_COST[action] ?? 10;
  }

  static generateTags(steps: BasicComboAction[]): ComboTag[] {
    const tags: Set<ComboTag> = new Set();
    if (steps.includes('shoot') || steps.includes('emp')) tags.add('burst');
    if (steps.includes('shield'))                          tags.add('survival');
    if (steps.includes('dash') || steps.includes('flank') || steps.includes('retreat')) tags.add('flank');
    if (steps.includes('emp'))                             tags.add('anti-swarm');
    if (steps.includes('dash') || steps.includes('flank')) tags.add('mobility');
    if (tags.size === 0) tags.add('survival');
    return Array.from(tags);
  }

  // Sinergias especiales entre pares de acciones
  static checkSynergyCombos(steps: BasicComboAction[]): {
    isSynergy: boolean;
    combinedName?: string;
    bonusTag?: ComboTag;
  } {
    // Flanqueo + disparo = emboscada
    if (steps.includes('flank') && steps.includes('shoot')) {
      return { isSynergy: true, combinedName: 'Emboscada Táctica', bonusTag: 'burst' };
    }
    // Escudo + disparo = contraataque
    if (steps.includes('shield') && steps.includes('shoot')) {
      return { isSynergy: true, combinedName: 'Contraataque Blindado', bonusTag: 'survival' };
    }
    // EMP + disparo = ejecución
    if (steps.includes('emp') && steps.includes('shoot')) {
      return { isSynergy: true, combinedName: 'Ejecución EMP', bonusTag: 'anti-swarm' };
    }
    // Dash + disparo = asalto relámpago
    if (steps.includes('dash') && steps.includes('shoot')) {
      return { isSynergy: true, combinedName: 'Asalto Relámpago', bonusTag: 'burst' };
    }
    return { isSynergy: false };
  }

  static isValidCombination(steps: BasicComboAction[]): boolean {
    // No repetir la misma acción no-shoot consecutivamente
    for (let i = 0; i < steps.length - 1; i++) {
      if (steps[i] === steps[i + 1] && steps[i] !== 'shoot') return false;
    }
    // Shield y dash juntos no tienen sentido (invulnerable + moverse)
    if (steps.includes('shield') && steps.includes('dash')) return false;
    // Retreat y flank son contradictorios
    if (steps.includes('retreat') && steps.includes('flank')) return false;
    return true;
  }

  static synthesize(config: RobotConfig): ComboDefinition[] {
    const availableActions = this.allowedActionsForChassis(config.chassisType);
    const combos: ComboDefinition[] = [];
    const numCombos = 5 + Math.floor(GlobalRNG.random() * 4); // 5-8 combos

    for (let i = 0; i < numCombos; i++) {
      let attempts = 0;
      let valid = false;
      let comboSteps: ComboStep[] = [];
      let totalCost = 0;
      let stepNames: BasicComboAction[] = [];

      while (!valid && attempts < 20) {
        attempts++;
        const numSteps = 2 + Math.floor(GlobalRNG.random() * 2); // 2-3 pasos
        stepNames = [];
        totalCost = 0;

        for (let j = 0; j < numSteps; j++) {
          const action = availableActions[Math.floor(GlobalRNG.random() * availableActions.length)];
          stepNames.push(action);
          totalCost += this.getOvrCost(action);
        }

        if (totalCost <= 70 && this.isValidCombination(stepNames)) {
          valid = true;
          comboSteps = stepNames.map(action => ({
            action,
            ovrCost: this.getOvrCost(action),
          }));
        }
      }

      if (valid) {
        const synergy = this.checkSynergyCombos(stepNames);
        const tags = this.generateTags(stepNames);
        if (synergy.bonusTag && !tags.includes(synergy.bonusTag)) {
          tags.push(synergy.bonusTag);
        }

        combos.push({
          id: `combo_${Date.now()}_${GlobalRNG.random().toString(36).substring(2, 9)}`,
          name: synergy.isSynergy ? synergy.combinedName! : generateComboName(),
          steps: comboSteps,
          totalOvrCost: totalCost,
          tags,
          isActive: true,
          isFavorite: false,
          learnedWeight: synergy.isSynergy ? 0.2 : 0,
          synergyScore: this.calculateSynergy(comboSteps, config) + (synergy.isSynergy ? 0.5 : 0),
        });
      }
    }

    return combos;
  }

  static calculateSynergy(steps: ComboStep[], config: RobotConfig): number {
    let score = 0;
    const stepNames = steps.map(s => s.action) as BasicComboAction[];

    if (config.chassisType === 'light' && (stepNames.includes('dash') || stepNames.includes('flank'))) {
      score += 0.3;
    }
    if (config.chassisType === 'heavy' && stepNames.includes('shield')) {
      score += 0.3;
    }
    if (config.chassisType === 'standard' && stepNames.includes('emp')) {
      score += 0.2;
    }
    return score;
  }

  static loadRegistry(classId: string, config?: RobotConfig): ComboDefinition[] {
    try {
      const key = `brain_${classId}_combos`;
      const stored = localStorage.getItem(key);
      if (stored) {
        const parsed: ComboDefinition[] = JSON.parse(stored);
        // Migración: filtrar combos con pasos inválidos (de versiones anteriores)
        const valid = parsed.filter(c =>
          c.steps.every(s => BASIC_COMBO_ACTIONS.includes(s.action as BasicComboAction))
        );
        if (valid.length > 0) return valid;
      }
    } catch (e) {
      console.warn('Failed to load combos', e);
    }
    if (config) {
      const fresh = this.synthesize(config);
      this.saveRegistry(classId, fresh);
      return fresh;
    }
    return [];
  }

  static saveRegistry(classId: string, combos: ComboDefinition[]) {
    try {
      localStorage.setItem(`brain_${classId}_combos`, JSON.stringify(combos));
    } catch (e) {
      console.warn('Failed to save combos', e);
    }
  }
}
