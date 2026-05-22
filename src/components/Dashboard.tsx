import React, { useEffect, useState } from 'react';
import { Bug, FlaskConical, ListFilter, Skull, Swords, Users, X, Zap } from 'lucide-react';
import { AVAILABLE_ABILITIES } from '../ai/AbilityPool';
import { BaseAbility, LogMessage, RobotConfig, RobotState } from '../types';
import Arena from './Arena';

interface DashboardProps {
  activeUnitsConfig: RobotConfig[];
  logs: LogMessage[];
  activeUnitsStats: RobotState[];
  onLog: (msg: string, type: 'info' | 'combat' | 'learning') => void;
  onStatsUpdate: (units: RobotState[]) => void;
  onReward: (amount: number) => void;
  onGameOver: (winner: string, winningTeam: string, finalUnits?: RobotState[]) => void;
  onSaveConfig: (newConfig: RobotConfig, cost: number) => void;
  onPrestige: () => void;
  prestige: { count: number; bonusSlots: number; fragmentMultiplier: number };
  roomId?: string | null;
  isMultiplayer?: boolean;
  dataShards: number;
}

type LabResultStatus = 'ok' | 'error' | 'queued';
type RoleTestId = 'melee' | 'summoner' | 'parasite' | 'necrosis';

interface LabResult {
  id: string;
  abilityId: string;
  abilityName: string;
  unitName: string;
  targetName?: string;
  synergyName?: string;
  status: LabResultStatus;
  message: string;
}

function getAbilityTone(ability: BaseAbility) {
  if (ability.tags.includes('survival')) return 'border-emerald-500/30 text-emerald-200 hover:border-emerald-300';
  if (ability.tags.includes('burst')) return 'border-orange-500/30 text-orange-200 hover:border-orange-300';
  if (ability.tags.includes('control')) return 'border-violet-500/30 text-violet-200 hover:border-violet-300';
  if (ability.tags.includes('stealth')) return 'border-cyan-500/30 text-cyan-200 hover:border-cyan-300';
  if (ability.tags.includes('mobility')) return 'border-sky-500/30 text-sky-200 hover:border-sky-300';
  return 'border-slate-700 text-slate-200 hover:border-cyan-400';
}

const roleTests: Array<{
  id: RoleTestId;
  label: string;
  icon: React.ComponentType<{ size?: number; className?: string }>;
  tone: string;
}> = [
  { id: 'melee', label: 'Melee', icon: Swords, tone: 'border-red-500/30 text-red-200 hover:border-red-300' },
  { id: 'summoner', label: 'Summoner', icon: Users, tone: 'border-blue-500/30 text-blue-200 hover:border-blue-300' },
  { id: 'parasite', label: 'Parasito', icon: Bug, tone: 'border-lime-500/30 text-lime-200 hover:border-lime-300' },
  { id: 'necrosis', label: 'Necrosis', icon: Skull, tone: 'border-purple-500/30 text-purple-200 hover:border-purple-300' },
];

export default function Dashboard({
  activeUnitsConfig,
  activeUnitsStats,
  onLog,
  onStatsUpdate,
  onReward,
  onGameOver,
  roomId,
  isMultiplayer,
}: DashboardProps) {
  const [selectedRobotId, setSelectedRobotId] = useState<string | null>(null);
  const [waveState, setWaveState] = useState<'downtime' | 'active'>('active');
  const [currentWave, setCurrentWave] = useState(1);
  const [triggerWave, setTriggerWave] = useState(0);
  const [forceLabOvr, setForceLabOvr] = useState(true);
  const [showEquippedOnly, setShowEquippedOnly] = useState(false);
  const [labHistory, setLabHistory] = useState<LabResult[]>([]);
  const [isAbilityLabOpen, setIsAbilityLabOpen] = useState(false);
  const selectedState =
    activeUnitsStats.find(unit => unit.id === selectedRobotId) ||
    activeUnitsStats.find(unit => unit.team === 'player') ||
    null;
  const selectedTarget = selectedState?.currentTargetId
    ? activeUnitsStats.find(unit => unit.id === selectedState.currentTargetId)
    : null;
  const equippedAbilityIds = new Set(selectedState?.robotAbilities || []);
  const labAbilities = showEquippedOnly && equippedAbilityIds.size > 0
    ? AVAILABLE_ABILITIES.filter(ability => equippedAbilityIds.has(ability.id))
    : AVAILABLE_ABILITIES;

  useEffect(() => {
    const handleLabResult = (event: Event) => {
      const detail = (event as CustomEvent<Omit<LabResult, 'id'>>).detail;
      if (!detail) return;

      setLabHistory(prev => [
        {
          ...detail,
          id: `${Date.now()}_${detail.abilityId}`,
        },
        ...prev,
      ].slice(0, 7));
    };

    window.addEventListener('lab-ability-result', handleLabResult);
    return () => window.removeEventListener('lab-ability-result', handleLabResult);
  }, []);

  const triggerAbility = (abilityId: string) => {
    window.dispatchEvent(new CustomEvent('trigger-ability', {
      detail: {
        unitId: selectedRobotId || selectedState?.id,
        abilityId,
        force: forceLabOvr,
      },
    }));
  };

  const triggerSequence = (abilityIds: string[]) => {
    abilityIds.forEach((abilityId, index) => {
      window.setTimeout(() => triggerAbility(abilityId), index * 450);
    });
  };

  const triggerRoleTest = (role: RoleTestId) => {
    window.dispatchEvent(new CustomEvent('trigger-role-test', {
      detail: {
        unitId: selectedRobotId || selectedState?.id,
        role,
      },
    }));
  };

  const handleWaveStateChange = (state: 'downtime' | 'active', wave?: number) => {
    setWaveState(state);
    if (wave) setCurrentWave(wave);
  };

  return (
    <div className="relative flex h-screen w-screen overflow-hidden bg-gray-950 font-sans text-gray-100">
      <div className="absolute inset-0 z-0">
        <Arena
          activeUnitsConfig={activeUnitsConfig}
          onLog={onLog}
          onStatsUpdate={onStatsUpdate}
          onReward={onReward}
          onGameOver={onGameOver}
          onWaveChange={(completedWave) => setCurrentWave(completedWave + 1)}
          roomId={roomId}
          isMultiplayer={isMultiplayer}
          selectedRobotId={selectedRobotId}
          onSelectRobot={setSelectedRobotId}
          isSlowMotion={false}
          onWaveStateChange={handleWaveStateChange}
          triggerNextWave={triggerWave}
        />
      </div>

      <div className="absolute right-4 top-4 z-40 hidden rounded-2xl border border-cyan-500/20 bg-gray-950/85 px-4 py-3 text-right shadow-2xl backdrop-blur-xl sm:block">
        <div className="text-[10px] font-black uppercase tracking-widest text-cyan-300">
          Oleada {currentWave}
        </div>
        <div className={`mt-1 text-[11px] font-bold uppercase tracking-wider ${
          waveState === 'active' ? 'text-red-300' : 'text-emerald-300'
        }`}>
          {waveState === 'active' ? 'En combate' : 'Reagrupando'}
        </div>
        {waveState === 'downtime' && (
          <button
            onClick={() => setTriggerWave(currentWave)}
            className="mt-2 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3 py-1.5 text-[10px] font-black uppercase tracking-wider text-emerald-200 hover:bg-emerald-500/20"
          >
            Siguiente oleada
          </button>
        )}
      </div>

      {!isAbilityLabOpen && (
        <button
          type="button"
          onClick={() => setIsAbilityLabOpen(true)}
          className="absolute left-3 top-3 z-40 flex max-w-[calc(100vw-1.5rem)] items-center gap-2 rounded-xl border border-cyan-500/25 bg-gray-950/70 px-3 py-2 text-left shadow-xl backdrop-blur-md transition-colors hover:border-cyan-300 hover:bg-cyan-500/10 sm:left-4 sm:top-4"
          title="Abrir debug de habilidades"
        >
          <span className="rounded-lg bg-cyan-500/10 p-1.5 text-cyan-300">
            <FlaskConical size={15} />
          </span>
          <span className="min-w-0">
            <span className="block text-[10px] font-black uppercase tracking-widest text-cyan-300">
              Lab Habilidades
            </span>
            <span className="block truncate text-[9px] font-mono uppercase text-slate-500">
              {selectedState ? selectedState.name : 'Sin unidad'}
            </span>
          </span>
        </button>
      )}

      {isAbilityLabOpen && (
      <div className="absolute left-3 top-3 z-40 flex max-h-[calc(100dvh-1.5rem)] w-[340px] max-w-[calc(100vw-1.5rem)] flex-col rounded-2xl border border-cyan-500/20 bg-gray-950/85 p-3 shadow-2xl backdrop-blur-xl sm:left-4 sm:top-4 sm:w-[360px] sm:p-4">
        <div className="mb-3 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <div className="rounded-lg bg-cyan-500/10 p-2 text-cyan-300">
              <FlaskConical size={18} />
            </div>
            <div>
              <div className="text-xs font-black uppercase tracking-widest text-cyan-300">Debug de Habilidades</div>
              <div className="truncate text-[11px] text-gray-500">
                {selectedState ? `${selectedState.name}${selectedTarget ? ` -> ${selectedTarget.name}` : ''}` : 'Sin unidad activa'}
              </div>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={() => triggerSequence(['gravity_well', 'kinetic_burst'])}
              className="rounded-lg border border-amber-500/30 bg-amber-500/10 px-2 py-1 text-[10px] font-black uppercase tracking-wider text-amber-300 hover:bg-amber-500/20"
            >
              Combo
            </button>
            <button
              type="button"
              onClick={() => setIsAbilityLabOpen(false)}
              className="rounded-lg border border-slate-700 bg-slate-900/80 p-1.5 text-slate-400 transition-colors hover:border-cyan-400 hover:text-cyan-200"
              title="Cerrar debug de habilidades"
            >
              <X size={14} />
            </button>
          </div>
        </div>

        <div className="min-h-0 overflow-y-auto pr-1">
        <div className="mb-3 grid grid-cols-3 gap-2">
          <button
            onClick={() => setForceLabOvr(prev => !prev)}
            className={`rounded-lg border px-2 py-2 text-[10px] font-black uppercase tracking-wider transition-colors ${
              forceLabOvr
                ? 'border-fuchsia-500/40 bg-fuchsia-500/15 text-fuchsia-200'
                : 'border-slate-700 bg-slate-900/80 text-slate-400'
            }`}
          >
            {forceLabOvr ? 'OVR libre' : 'OVR real'}
          </button>
          <button
            onClick={() => setShowEquippedOnly(prev => !prev)}
            className={`flex items-center justify-center gap-1 rounded-lg border px-2 py-2 text-[10px] font-black uppercase tracking-wider transition-colors ${
              showEquippedOnly
                ? 'border-cyan-500/40 bg-cyan-500/15 text-cyan-200'
                : 'border-slate-700 bg-slate-900/80 text-slate-400'
            }`}
          >
            <ListFilter size={11} />
            {showEquippedOnly ? 'Equipo' : 'Todas'}
          </button>
          <button
            onClick={() => setLabHistory([])}
            className="rounded-lg border border-slate-700 bg-slate-900/80 px-2 py-2 text-[10px] font-black uppercase tracking-wider text-slate-400 hover:border-slate-500 hover:text-slate-200"
          >
            Limpiar
          </button>
        </div>

        <div className="mb-3 grid grid-cols-2 gap-2">
          <button onClick={() => triggerSequence(['gravity_well', 'kinetic_burst'])} className="rounded-lg border border-gray-700 bg-gray-900/80 px-2 py-2 text-[10px] font-bold text-gray-300 hover:border-amber-400 hover:text-amber-300">
            Implosion
          </button>
          <button onClick={() => triggerSequence(['stealth_field', 'dash_burst'])} className="rounded-lg border border-gray-700 bg-gray-900/80 px-2 py-2 text-[10px] font-bold text-gray-300 hover:border-cyan-400 hover:text-cyan-300">
            Emboscada
          </button>
          <button onClick={() => triggerSequence(['stasis_shield', 'emp_pulse'])} className="rounded-lg border border-gray-700 bg-gray-900/80 px-2 py-2 text-[10px] font-bold text-gray-300 hover:border-violet-400 hover:text-violet-300">
            Contra-Pulso
          </button>
          <button onClick={() => triggerSequence(['nano_repair', 'bio_resonance'])} className="rounded-lg border border-gray-700 bg-gray-900/80 px-2 py-2 text-[10px] font-bold text-gray-300 hover:border-emerald-400 hover:text-emerald-300">
            Colmena
          </button>
        </div>

        <div className="mb-3">
          <div className="mb-2 text-[9px] font-black uppercase tracking-widest text-slate-500">Debug de Roles</div>
          <div className="grid grid-cols-2 gap-2">
            {roleTests.map(role => {
              const Icon = role.icon;
              return (
                <button
                  key={role.id}
                  onClick={() => triggerRoleTest(role.id)}
                  className={`flex items-center justify-center gap-1.5 rounded-lg border bg-gray-900/70 px-2 py-2 text-[10px] font-black uppercase tracking-wider hover:bg-cyan-500/10 ${role.tone}`}
                >
                  <Icon size={12} />
                  {role.label}
                </button>
              );
            })}
          </div>
        </div>

        <div className="max-h-[30vh] overflow-y-auto pr-1">
          <div className="grid grid-cols-2 gap-2">
            {labAbilities.map(ability => (
              <button
                key={ability.id}
                onClick={() => triggerAbility(ability.id)}
                className={`flex min-h-[54px] flex-col justify-center gap-1 rounded-lg border bg-gray-900/70 px-2 py-2 text-left text-[10px] font-bold hover:bg-cyan-500/10 ${getAbilityTone(ability)}`}
                title={ability.id}
              >
                <span className="flex items-center gap-1.5">
                  <Zap size={12} className="flex-none text-cyan-400" />
                  <span className="truncate">{ability.name}</span>
                </span>
                <span className="flex items-center gap-1 text-[8px] font-black uppercase tracking-wider text-slate-500">
                  <span>{ability.ovrCost} OVR</span>
                  <span>{ability.type}</span>
                  {equippedAbilityIds.has(ability.id) && <span className="text-cyan-400">EQ</span>}
                </span>
              </button>
            ))}
          </div>
        </div>

        <div className="mt-3 max-h-24 overflow-y-auto rounded-xl border border-slate-800 bg-black/30 p-2">
          {labHistory.length === 0 ? (
            <div className="py-2 text-center text-[10px] font-bold uppercase tracking-wider text-slate-600">
              Sin pruebas registradas
            </div>
          ) : labHistory.map(item => (
            <div key={item.id} className="mb-1.5 last:mb-0 rounded-lg border border-slate-800 bg-slate-950/70 px-2 py-1.5">
              <div className="flex items-center justify-between gap-2 text-[10px] font-black uppercase tracking-wider">
                <span className={item.status === 'ok' ? 'text-emerald-300' : 'text-amber-300'}>
                  {item.abilityName}
                </span>
                <span className="text-slate-500">{item.unitName}</span>
              </div>
              <div className="mt-0.5 text-[10px] font-medium text-slate-400">
                {item.message}{item.synergyName ? ` / ${item.synergyName}` : ''}
              </div>
            </div>
          ))}
        </div>
        </div>
      </div>
      )}
    </div>
  );
}
