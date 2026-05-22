import type { FirePatternConfig, RobotConfig, WeaponTarjetId } from '../types';
import {
  composeFirePatternWithTarjets,
  getWeaponTarjet,
  resolveWeaponFrame,
  resolveWeaponTarjetIds,
} from './WeaponTarjetEngine';

export type WeaponDoctrine = 'precision' | 'suppression' | 'swarm' | 'burst' | 'balanced';

export interface WeaponDoctrineContext {
  distanceToTarget: number;
  enemyCount: number;
  incomingProjectiles?: number;
  hpPercent?: number;
}

export interface WeaponDoctrineDecision {
  doctrine: WeaponDoctrine;
  selectedTarjets: WeaponTarjetId[];
  reasonTags: string[];
}

type WeaponDoctrineConfig = Pick<RobotConfig, 'parts' | 'weaponFrame' | 'weaponTarjets'>;

function unique(ids: WeaponTarjetId[]): WeaponTarjetId[] {
  return [...new Set(ids)];
}

function findTarjetByKindOrTag(ids: WeaponTarjetId[], match: string): WeaponTarjetId | undefined {
  return ids.find(id => {
    const tarjet = getWeaponTarjet(id);
    return tarjet?.kind === match || tarjet?.tags?.includes(match);
  });
}

function findTarjetsByKind(ids: WeaponTarjetId[], kind: string): WeaponTarjetId[] {
  return ids.filter(id => getWeaponTarjet(id)?.kind === kind);
}

function capToSlots(ids: WeaponTarjetId[], slots: number): WeaponTarjetId[] {
  return unique(ids).slice(0, Math.max(0, slots));
}

export function selectWeaponDoctrine(config: WeaponDoctrineConfig, context: WeaponDoctrineContext): WeaponDoctrineDecision {
  const frame = resolveWeaponFrame(config);
  if (!frame) {
    return { doctrine: 'balanced', selectedTarjets: [], reasonTags: ['sin-frame'] };
  }

  const installed = resolveWeaponTarjetIds(config, frame);
  const payloadTarjets = findTarjetsByKind(installed, 'payload');
  const precisionTarjet = findTarjetByKindOrTag(installed, 'precision') ?? findTarjetByKindOrTag(installed, 'trajectory');
  const streamTarjet = findTarjetByKindOrTag(installed, 'stream') ?? findTarjetByKindOrTag(installed, 'suppression');
  const parallelTarjet = findTarjetByKindOrTag(installed, 'parallel');
  const burstTarjet = findTarjetByKindOrTag(installed, 'burst');
  const hpPercent = context.hpPercent ?? 1;
  const incomingProjectiles = context.incomingProjectiles ?? 0;
  const isFar = context.distanceToTarget >= 520;
  const isClose = context.distanceToTarget <= 180;
  const isPinned = incomingProjectiles >= 3 || hpPercent < 0.45;
  const isSwarm = context.enemyCount >= 4;
  const isHeavySwarm = context.enemyCount >= 6;

  if (isFar) {
    const selected = capToSlots([precisionTarjet, ...payloadTarjets].filter(Boolean) as WeaponTarjetId[], frame.tarjetSlots);
    return {
      doctrine: 'precision',
      selectedTarjets: selected,
      reasonTags: ['objetivo-lejano'],
    };
  }

  if (isSwarm && parallelTarjet) {
    const selected = isHeavySwarm && burstTarjet
      ? [parallelTarjet, burstTarjet, ...payloadTarjets]
      : [parallelTarjet, ...payloadTarjets];
    return {
      doctrine: 'swarm',
      selectedTarjets: capToSlots(selected, frame.tarjetSlots),
      reasonTags: isHeavySwarm ? ['enjambre-denso', 'salva-completa'] : ['enjambre'],
    };
  }

  if ((isPinned || isClose) && streamTarjet) {
    return {
      doctrine: 'suppression',
      selectedTarjets: capToSlots([streamTarjet, ...payloadTarjets], frame.tarjetSlots),
      reasonTags: isPinned ? ['bajo-presion'] : ['distancia-corta'],
    };
  }

  if (burstTarjet) {
    return {
      doctrine: 'burst',
      selectedTarjets: capToSlots([burstTarjet, ...payloadTarjets], frame.tarjetSlots),
      reasonTags: ['ventana-media'],
    };
  }

  return {
    doctrine: 'balanced',
    selectedTarjets: capToSlots([...payloadTarjets, precisionTarjet, parallelTarjet, streamTarjet].filter(Boolean) as WeaponTarjetId[], frame.tarjetSlots),
    reasonTags: ['rutina-base'],
  };
}

export function resolveWeaponFirePatternForContext(
  config: WeaponDoctrineConfig,
  context: WeaponDoctrineContext,
): FirePatternConfig | undefined {
  const frame = resolveWeaponFrame(config);
  if (!frame) return undefined;

  const decision = selectWeaponDoctrine(config, context);
  return composeFirePatternWithTarjets(frame.basePattern, decision.selectedTarjets);
}
