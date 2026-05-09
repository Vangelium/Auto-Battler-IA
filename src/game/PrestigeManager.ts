import { GameSave } from '../types';

export const PRESTIGE_THRESHOLD = 100;

export function canActivatePrestige(wave: number): boolean {
    return wave >= PRESTIGE_THRESHOLD;
}

export function activatePrestige(saveData: GameSave): GameSave {
    const currentCount = saveData.prestige?.count || 0;
    const currentBonusSlots = saveData.prestige?.bonusSlots || 0;
    const currentMultiplier = saveData.prestige?.fragmentMultiplier || 1.0;

    return {
        ...saveData,
        wave: 1,
        prestige: {
            count: currentCount + 1,
            bonusSlots: currentBonusSlots + 1,
            fragmentMultiplier: currentMultiplier * 1.5,
        },
    };
}
