import { GlobalRNG } from "../shared/deterministicRNG";
import { RobotConfig, ComboDefinition, ComboStep, ComboTag } from '../types';
import { AVAILABLE_ABILITIES } from './AbilityPool';

const PREFIXES = ['Táctico', 'Aura', 'Fénix', 'Sombra', 'Tormenta', 'Acero', 'Ciber', 'Eco', 'Furia', 'Espejo'];
const SUFFIXES = ['Veloz', 'Implacable', 'Eléctrica', 'Vanguardia', 'Defensiva', 'Fugaz', 'Viral', 'Letal'];

function generateComboName(): string {
  const prefix = PREFIXES[Math.floor(GlobalRNG.random() * PREFIXES.length)];
  const suffix = SUFFIXES[Math.floor(GlobalRNG.random() * SUFFIXES.length)];
  return `${prefix} ${suffix}`;
}

export class ComboSynthesizer {
  static allowedActionsForChassis(chassis?: string): string[] {
    const base = ['shoot', 'defend'];
    // Add dynamically registered abilities
    const abilityIds = AVAILABLE_ABILITIES.map(a => a.id);
    return [...base, ...abilityIds];
  }

  static getOvrCost(action: string): number {
    const ability = AVAILABLE_ABILITIES.find(a => a.id === action);
    if (ability) return ability.ovrCost;

    switch(action) {
      case 'dodge': return 10;
      case 'teleport': return 30;
      case 'phase_shift': return 25;
      case 'rock_shield': return 40;
      case 'energy_shield': return 35;
      case 'emp': return 50;
      case 'shoot': return 5;
      case 'defend': return 15;
      case 'dash': return 20;
      case 'retreat': return 10;
      default: return 10;
    }
  }

  static generateTags(steps: string[]): ComboTag[] {
    const tags: Set<ComboTag> = new Set();
    if (steps.includes('shoot') || steps.includes('emp')) tags.add('burst');
    if (steps.includes('rock_shield') || steps.includes('energy_shield') || steps.includes('defend')) tags.add('survival');
    if (steps.includes('dodge') || steps.includes('dash') || steps.includes('teleport') || steps.includes('phase_shift') || steps.includes('retreat')) tags.add('flank');
    if (steps.includes('emp')) tags.add('anti-swarm');
    
    // Merge ability tags
    for (const step of steps) {
      const ability = AVAILABLE_ABILITIES.find(a => a.id === step);
      if (ability) {
        ability.tags.forEach(t => tags.add(t));
      }
    }
    
    // Ensure at least one tag
    if (tags.size === 0) tags.add('survival');
    return Array.from(tags);
  }

  static checkSynergyCombos(stepNames: string[]): { isSynergy: boolean, combinedName?: string, bonusTag?: ComboTag } {
    if (stepNames.includes('grapple_hook') && stepNames.includes('kinetic_overload')) {
       return { isSynergy: true, combinedName: 'Impacto Aéreo', bonusTag: 'burst' };
    }
    if (stepNames.includes('holographic_decoy') && stepNames.includes('thermal_camo')) {
       return { isSynergy: true, combinedName: 'Fantasma Táctico', bonusTag: 'stealth' };
    }
    return { isSynergy: false };
  }

  static isValidCombination(steps: string[]): boolean {
    // Conflict rules
    if (steps.includes('rock_shield') && steps.includes('phase_shift')) return false;
    
    // Conflicting states for new abilities
    if (steps.includes('thermal_camo') && steps.includes('emergency_repair')) return false; // Can't repair while stealthed
    if (steps.includes('adaptive_fury') && steps.includes('emergency_repair')) return false; // Can't heal while enraging
    
    // Don't repeat the same non-shoot modifier sequentially
    for (let i = 0; i < steps.length - 1; i++) {
      if (steps[i] === steps[i+1] && steps[i] !== 'shoot') return false;
    }
    return true;
  }

  static synthesize(config: RobotConfig): ComboDefinition[] {
    const availableActions = this.allowedActionsForChassis(config.chassisType);
    const combos: ComboDefinition[] = [];

    // Synthesize randomly between 5 and 10 combos for this robot
    const numCombos = 5 + Math.floor(GlobalRNG.random() * 5);

    for (let i = 0; i < numCombos; i++) {
        let attempts = 0;
        let valid = false;
        let comboSteps: ComboStep[] = [];
        let totalCost = 0;

        while (!valid && attempts < 20) {
            attempts++;
            const numSteps = 2 + Math.floor(GlobalRNG.random() * 3); // 2 to 4 steps
            const stepNames: string[] = [];
            totalCost = 0;

            for (let j = 0; j < numSteps; j++) {
                const action = availableActions[Math.floor(GlobalRNG.random() * availableActions.length)];
                stepNames.push(action);
                totalCost += this.getOvrCost(action);
            }

            if (totalCost <= 100 && this.isValidCombination(stepNames)) {
                valid = true;
                comboSteps = stepNames.map(action => ({ action, ovrCost: this.getOvrCost(action) }));
            }
        }

        if (valid) {
            const stepsStrs = comboSteps.map(s => s.action);
            const synergy = this.checkSynergyCombos(stepsStrs);
            const tags = this.generateTags(stepsStrs);
            if (synergy.bonusTag && !tags.includes(synergy.bonusTag)) {
              tags.push(synergy.bonusTag);
            }
            
            combos.push({
                id: `combo_${Date.now()}_${GlobalRNG.random().toString(36).substring(2, 9)}`,
                name: synergy.isSynergy ? synergy.combinedName! : generateComboName(),
                steps: comboSteps,
                totalOvrCost: totalCost,
                tags: tags,
                isActive: true,
                isFavorite: false,
                learnedWeight: synergy.isSynergy ? 0.2 : 0, // Synergy gives small initial boost
                synergyScore: this.calculateSynergy(comboSteps, config) + (synergy.isSynergy ? 0.5 : 0)
            });
        }
    }

    return combos;
  }

  static calculateSynergy(steps: ComboStep[], config: RobotConfig): number {
      let score = 0;
      const stepNames = steps.map(s => s.action);
      
      // Bonus if light chassis uses dodge/teleport
      if (config.chassisType === 'light' && (stepNames.includes('dodge') || stepNames.includes('phase_shift'))) {
          score += 0.3;
      }
      // Bonus if heavy chassis uses rock_shield
      if (config.chassisType === 'heavy' && stepNames.includes('rock_shield')) {
          score += 0.3;
      }
      // Fast robot likes flanks
      if (config.speed >= 4 && stepNames.includes('teleport')) {
          score += 0.2;
      }

      return score;
  }

  static loadRegistry(classId: string, config?: RobotConfig): ComboDefinition[] {
    try {
        const key = `brain_${classId}_combos`;
        const stored = localStorage.getItem(key);
        if (stored) return JSON.parse(stored);
    } catch(e) {
        console.warn('Failed to load combos', e);
    }
    if (config) {
        const newlySynthesized = this.synthesize(config);
        this.saveRegistry(classId, newlySynthesized);
        return newlySynthesized;
    }
    return [];
  }

  static saveRegistry(classId: string, combos: ComboDefinition[]) {
      try {
          localStorage.setItem(`brain_${classId}_combos`, JSON.stringify(combos));
      } catch(e) {
          console.warn('Failed to save combos', e);
      }
  }
}
